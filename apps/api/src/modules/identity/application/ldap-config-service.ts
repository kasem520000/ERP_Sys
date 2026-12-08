import { randomBytes } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";
import { parseExpression } from "cron-parser";

import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import {
  LdapActiveConflictError,
  LdapAttributeMapInvalidError,
  LdapBindCredentialsInvalidError,
  LdapBindDnInvalidError,
  LdapConfigNotFoundError,
  LdapCronInvalidError,
  LdapFilterInvalidError,
  LdapGroupFilterInvalidError,
  LdapGroupRoleMapInvalidError,
  LdapHostInvalidError,
  LdapNameRequiredError,
  LdapSearchBaseInvalidError,
  LdapStatusTransitionError,
  LdapSyncEntryInvalidError,
} from "../domain/ldap-errors";
import {
  firstStringOf,
  ldapUrlOf,
  runLdapUserSearch,
  runLdapVerify,
  stringArrayOf,
  type LdapConnect,
  type LdapEntryLike,
} from "../domain/ldap-connection";
import { openSecret, sealSecret } from "../infrastructure/secret-envelope";
import * as store from "../infrastructure/ldap.store";
import * as users from "../infrastructure/identity.store";

/**
 * PHASE-058 (W-137 — T-05, CR-29/IN-29, dated 2026-12-08): THE LDAP
 * CONFIGURATION SERVICE — the connector's lifecycle (D-06, the master
 * plan's settled reading, binding):
 *
 * - THE CREATE: the connector profile lands DRAFT — a bare host (never
 *   a URL — the protocol rides use_ldaps, the port rides port), the
 *   bind DN + the credentials SEALED through the AES-256-GCM envelope
 *   (the 055/056 sealed-credential law — never a plain column, never
 *   rendered on any read), the search base, the user filter, the group
 *   filters, the group→role map, the attribute map (the closed target
 *   set — email · fullName · externalId), and the five-field sync
 *   schedule.
 *
 * - THE STATUS LADDER (never a silent skip — the sso register's own
 *   law): DRAFT → VERIFIED rides ONLY the tenant's own
 *   test-this-configuration button (the harness binds against the real
 *   directory + verifies the search base exists — a typo'd DN surfaces
 *   at the button, never at 3 AM in the cron); VERIFIED → ACTIVE (ONE
 *   ACTIVE connector per tenant — the partial unique's typed face);
 *   ACTIVE → SUSPENDED is the honest terminal (there is NO delete);
 *   SUSPENDED → ACTIVE re-enters through the same conflict floor.
 *
 * - THE TESTED-ARTIFACT LAW (the sso register's own): a profile change
 *   (host · port · use_ldaps · bind DN · search base · user filter) on a
 *   VERIFIED/ACTIVE connector reverts it to DRAFT — the stored artifact
 *   is no longer the tested one, and the tenant re-runs the test button
 *   before the ladder reopens.
 *
 * - THE SYNC (the acceptance #3 law): the scheduled pg-boss sweep and
 *   the tenant's own run-now button ride the SAME server-side
 *   implementation — bind (the sealed credentials opened server-side
 *   only), search the tenant's user filter (bounded), map the closed
 *   attribute set onto platform users (email is the linking key — the
 *   SCIM JIT class: an existing user links with the membership floor, a
 *   new user provisions with the never-guessable password hash), grant
 *   the group→role memberships (the memberOf axis ∩ the configured
 *   map — ADDITIVE-ONLY: the sync grants, never revokes — the admin
 *   console owns that terminal), write the ldap_sync.* audit events,
 *   and mark the per-config sync state (OK with the count · FAILED
 *   with the ACTIONABLE error text — the job console's own register).
 *   A failed config NEVER kills the sweep batch (the sweep's own
 *   per-config isolation).
 *
 * This service NEVER posts (ledger-free by design — the bridge maps
 * identity records, it never journals; the red line §6.3).
 */

/** The closed set of attribute-mapping targets (the platform user fields
 * the directory attributes may map into — the sso register's own law). */
const MAPPING_TARGET_FIELDS = new Set(["email", "fullName", "externalId"]);

const HOST_SHAPE = /^[a-zA-Z0-9]([a-zA-Z0-9.-]{0,251}[a-zA-Z0-9])?$/;

const DN_SHAPE = /^[a-zA-Z]+=[^,]+(,[a-zA-Z]+=[^,]+)*$/;

/** The default attribute sources when the tenant maps none (the
 * directory's own conventions — mail · cn · entryDN). */
const DEFAULT_ATTRIBUTE_MAP: Record<string, string> = {
  email: "mail",
  fullName: "cn",
};

function validateHost(host: string): string {
  if (!HOST_SHAPE.test(host)) {
    throw new LdapHostInvalidError(host);
  }
  return host;
}

function validateBindDn(dn: string): string {
  if (!/^cn=/i.test(dn) || !DN_SHAPE.test(dn) || dn.length > 1024) {
    throw new LdapBindDnInvalidError(dn);
  }
  return dn;
}

function validateSearchBase(base: string): string {
  if (base.length < 3 || base.length > 1024 || !DN_SHAPE.test(base)) {
    throw new LdapSearchBaseInvalidError(base);
  }
  return base;
}

function validateFilter(filter: string): string {
  // The balanced-parentheses shape floor (the light, readable refusal —
  // the directory remains the final judge at run time).
  let depth = 0;
  for (const char of filter) {
    if (char === "(") depth += 1;
    if (char === ")") {
      depth -= 1;
      if (depth < 0) break;
    }
  }
  if (depth !== 0 || filter.length === 0 || filter.length > 2000) {
    throw new LdapFilterInvalidError(filter);
  }
  return filter;
}

function validateCron(cron: string): string {
  // The DB CHECK's own five-field shape, validated with the readable
  // refusal first (the cron-parser try is the deeper floor).
  if (!/^([0-9*/,-]+ ){4}[0-9*/,-]+$/.test(cron)) {
    throw new LdapCronInvalidError(cron);
  }
  try {
    parseExpression(cron);
  } catch {
    throw new LdapCronInvalidError(cron);
  }
  return cron;
}

function validateGroupRoleMap(map: Record<string, unknown>): Record<string, string> {
  const validated: Record<string, string> = {};
  for (const [groupDn, roleKey] of Object.entries(map)) {
    if (!DN_SHAPE.test(groupDn) || groupDn.length > 1024) {
      throw new LdapGroupRoleMapInvalidError(`the group ${groupDn} is not a plausible distinguished name`);
    }
    if (typeof roleKey !== "string" || roleKey.length === 0 || roleKey.length > 100) {
      throw new LdapGroupRoleMapInvalidError(`the role key for ${groupDn} must be a non-empty string (≤100)`);
    }
    validated[groupDn] = roleKey;
  }
  return validated;
}

function validateGroupFilters(filters: readonly unknown[]): readonly string[] {
  const seen = new Set<string>();
  for (const entry of filters) {
    if (typeof entry !== "string" || !DN_SHAPE.test(entry) || entry.length > 1024) {
      throw new LdapGroupFilterInvalidError(`${JSON.stringify(entry)} is not a plausible group distinguished name`);
    }
    if (seen.has(entry)) {
      throw new LdapGroupFilterInvalidError(`${entry} is listed twice`);
    }
    seen.add(entry);
  }
  return filters as readonly string[];
}

function validateAttributeMap(map: Record<string, unknown>): Record<string, string> {
  const validated: Record<string, string> = {};
  for (const [field, source] of Object.entries(map)) {
    if (!MAPPING_TARGET_FIELDS.has(field)) {
      throw new LdapAttributeMapInvalidError(
        `${field} is not in the closed target set (email · fullName · externalId)`,
      );
    }
    if (typeof source !== "string" || source.length === 0 || source.length > 200) {
      throw new LdapAttributeMapInvalidError(
        `${field}'s directory attribute must be a non-empty string (≤200)`,
      );
    }
    validated[field] = source;
  }
  return validated;
}

/** The sealed envelope's stored shape (the sso register's own pattern). */
interface SealedEnvelopeColumn {
  readonly [key: string]: unknown;
  readonly envelope: string;
  readonly sealedAt: string;
}

function sealBindCredentials(plaintext: string): SealedEnvelopeColumn {
  return { envelope: sealSecret(plaintext), sealedAt: new Date().toISOString() };
}

/** Opens the sealed bind credentials (server-side only — the connector
 * job's own read; never rendered through the API surface). */
function openBindCredentials(envelope: Record<string, unknown>): string {
  const envelopeText = envelope.envelope;
  if (typeof envelopeText !== "string" || envelopeText.length === 0) {
    throw new LdapBindCredentialsInvalidError("the sealed envelope is malformed");
  }
  return openSecret(envelopeText);
}

export interface CreateLdapConfigInput {
  readonly name: string;
  readonly nameAr: string | null;
  readonly host: string;
  readonly port: number;
  readonly useLdaps: boolean;
  readonly bindDn: string;
  readonly bindPassword: string;
  readonly searchBase: string;
  readonly userFilter: string;
  readonly groupFilters: readonly string[];
  readonly groupRoleMap: Record<string, unknown>;
  readonly attributeMap: Record<string, unknown>;
  readonly syncCron: string;
}

export interface UpdateLdapConfigPatch {
  readonly name?: string;
  readonly nameAr?: string | null;
  readonly host?: string;
  readonly port?: number;
  readonly useLdaps?: boolean;
  readonly bindDn?: string;
  readonly bindPassword?: string;
  readonly searchBase?: string;
  readonly userFilter?: string;
  readonly groupFilters?: readonly string[];
  readonly groupRoleMap?: Record<string, unknown>;
  readonly attributeMap?: Record<string, unknown>;
  readonly syncCron?: string;
}

/** The sync options the caller may override (the connect seam rides the
 * service; production binds ldapts — the sso harness class). */
export interface LdapHarnessOptions {
  readonly connectImpl?: LdapConnect;
}

/** The per-entry sync outcome (the honest count the audit + the job
 * console render). */
export interface LdapSyncResult {
  readonly configNo: string;
  readonly inspected: number;
  readonly linked: number;
  readonly provisioned: number;
  readonly grantedRoles: number;
}

/** The due evaluation (the sweep's own question): has the config's own
 * cron fired since its last sync (or its creation)? Determined through
 * cron-parser — the next fire AFTER the anchor must be in the past. */
export function isSyncDue(syncCron: string, lastSyncAt: string | null, now = new Date()): boolean {
  const anchor = lastSyncAt === null ? null : new Date(lastSyncAt);
  let next: Date;
  try {
    const iterator = parseExpression(syncCron, { currentDate: anchor ?? now });
    next = iterator.next().toDate();
  } catch {
    // An unparsable stored cron (never creatable through the service
    // seam — the DB CHECK + the validation floor both refuse it) reads
    // as not-due: the sweep never crashes on a corrupt row.
    return false;
  }
  return next.getTime() <= now.getTime() && anchor !== null;
}

@Injectable()
export class LdapConfigService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async list(tenantId: string): Promise<readonly store.LdapConfigRow[]> {
    return withTenant(tenantId, () => store.listConfigs());
  }

  async get(tenantId: string, id: string): Promise<store.LdapConfigRow> {
    return withTenant(tenantId, async () => {
      const row = await store.findConfigById(id);
      if (row === undefined) {
        throw new LdapConfigNotFoundError(id);
      }
      return row;
    });
  }

  async create(
    actorId: string | null,
    tenantId: string,
    input: CreateLdapConfigInput,
  ): Promise<store.LdapConfigRow> {
    if (input.name.trim().length === 0 || input.name.length > 200) {
      throw new LdapNameRequiredError();
    }
    if (input.bindPassword.length === 0 || input.bindPassword.length > 2048) {
      throw new LdapBindCredentialsInvalidError(
        "an empty string is not a secret — the connector needs the bind password",
      );
    }
    const host = validateHost(input.host);
    const bindDn = validateBindDn(input.bindDn);
    const searchBase = validateSearchBase(input.searchBase);
    const userFilter = validateFilter(input.userFilter);
    const syncCron = validateCron(input.syncCron);
    const groupFilters = validateGroupFilters(input.groupFilters);
    const groupRoleMap = validateGroupRoleMap(input.groupRoleMap);
    const attributeMap = Object.keys(input.attributeMap).length > 0
      ? validateAttributeMap(input.attributeMap)
      : DEFAULT_ATTRIBUTE_MAP;
    return withTenant(tenantId, async (tx) => {
      const id = await store.insertConfig(tx, {
        name: input.name.trim(),
        nameAr: input.nameAr,
        host,
        port: input.port,
        useLdaps: input.useLdaps,
        bindDn,
        bindCredentialsEnvelope: sealBindCredentials(input.bindPassword),
        searchBase,
        userFilter,
        groupFilters,
        groupRoleMap,
        attributeMap,
        syncCron,
        createdBy: actorId,
      });
      await this.audit.record({
        action: "ldap_config.created",
        entityType: "ldap_configuration",
        entityId: id,
        actorId: actorId ?? undefined,
        after: { host, port: input.port, useLdaps: input.useLdaps, syncCron },
      });
      const row = await store.findConfigById(id);
      if (row === undefined) {
        throw new LdapConfigNotFoundError(id);
      }
      return row;
    });
  }

  async update(
    actorId: string | null,
    tenantId: string,
    id: string,
    patch: UpdateLdapConfigPatch,
  ): Promise<store.LdapConfigRow> {
    if (patch.name !== undefined && patch.name.trim().length === 0) {
      throw new LdapNameRequiredError();
    }
    if (patch.bindPassword !== undefined && (patch.bindPassword.length === 0 || patch.bindPassword.length > 2048)) {
      throw new LdapBindCredentialsInvalidError(
        "an empty string is not a secret — omit the field to keep the sealed one",
      );
    }
    return withTenant(tenantId, async () => {
      const current = await store.findConfigById(id);
      if (current === undefined) {
        throw new LdapConfigNotFoundError(id);
      }
      // The re-validation floors on the PROVIDED fields (the update never
      // loosens what the create pins).
      if (patch.host !== undefined) validateHost(patch.host);
      if (patch.bindDn !== undefined) validateBindDn(patch.bindDn);
      if (patch.searchBase !== undefined) validateSearchBase(patch.searchBase);
      if (patch.userFilter !== undefined) validateFilter(patch.userFilter);
      if (patch.syncCron !== undefined) validateCron(patch.syncCron);
      const finalGroupFilters =
        patch.groupFilters === undefined ? undefined : validateGroupFilters(patch.groupFilters);
      const finalGroupRoleMap =
        patch.groupRoleMap === undefined ? undefined : validateGroupRoleMap(patch.groupRoleMap);
      const finalAttributeMap =
        patch.attributeMap === undefined ? undefined : validateAttributeMap(patch.attributeMap);
      // THE TESTED-ARTIFACT LAW: a connector-profile change (host ·
      // port · LDAPS · bind DN · search base · user filter) on a
      // VERIFIED/ACTIVE configuration reverts it to DRAFT — the stored
      // artifact is no longer the tested one. The schedule + the maps
      // + the sealed credentials are NOT the tested artifact (the
      // schedule changes when the sync runs, not what it tests).
      const payloadChanged =
        patch.host !== undefined ||
        patch.port !== undefined ||
        patch.useLdaps !== undefined ||
        patch.bindDn !== undefined ||
        patch.searchBase !== undefined ||
        patch.userFilter !== undefined;
      const nextStatus =
        payloadChanged && current.status !== "DRAFT" && current.status !== "SUSPENDED"
          ? "DRAFT"
          : current.status;
      await store.updateConfig(id, {
        name: patch.name,
        nameAr: patch.nameAr,
        host: patch.host,
        port: patch.port,
        useLdaps: patch.useLdaps,
        bindDn: patch.bindDn,
        searchBase: patch.searchBase,
        userFilter: patch.userFilter,
        groupFilters: finalGroupFilters,
        groupRoleMap: finalGroupRoleMap,
        attributeMap: finalAttributeMap,
        syncCron: patch.syncCron,
        updatedBy: actorId,
      });
      if (patch.bindPassword !== undefined) {
        // The sealed-credential rotation (its own write through the SAME
        // ambient UoW — the column carries only the AES-256-GCM triple).
        await store.updateBindEnvelope(id, sealBindCredentials(patch.bindPassword!));
      }
      if (nextStatus !== current.status) {
        await store.updateStatus(id, nextStatus, actorId);
      }
      await this.audit.record({
        action: "ldap_config.updated",
        entityType: "ldap_configuration",
        entityId: id,
        actorId: actorId ?? undefined,
        before: { name: current.name, status: current.status, host: current.host },
        after: {
          name: patch.name ?? current.name,
          status: nextStatus,
          host: patch.host ?? current.host,
          payloadChanged,
          credentialsRotated: patch.bindPassword !== undefined,
        },
      });
      const row = await store.findConfigById(id);
      if (row === undefined) {
        throw new LdapConfigNotFoundError(id);
      }
      return row;
    });
  }

  /**
   * THE TEST-THIS-CONFIGURATION BUTTON (the ladder's only DRAFT →
   * VERIFIED driver — D-06: the harness binds against the real
   * directory + verifies the search base exists; every refusal renders
   * through the actionable-error law).
   */
  async test(
    actorId: string | null,
    tenantId: string,
    id: string,
    harnessOptions?: LdapHarnessOptions,
  ): Promise<{ configNo: string; url: string; baseExists: boolean; status: "VERIFIED" }> {
    return withTenant(tenantId, async () => {
      const current = await store.findConfigById(id);
      if (current === undefined) {
        throw new LdapConfigNotFoundError(id);
      }
      if (current.status === "ACTIVE" || current.status === "SUSPENDED") {
        throw new LdapStatusTransitionError(
          current.status,
          "VERIFIED",
          "only a DRAFT or VERIFIED connector runs the test (suspend is the honest terminal for a live one)",
        );
      }
      const envelope = await store.readBindEnvelope(id);
      if (envelope === null) {
        throw new LdapBindCredentialsInvalidError("the sealed bind credentials are absent");
      }
      const profile = {
        host: current.host,
        port: current.port,
        useLdaps: current.useLdaps,
        bindDn: current.bindDn,
        bindPassword: openBindCredentials(envelope),
        searchBase: current.searchBase,
        userFilter: current.userFilter,
      };
      const verdict = await runLdapVerify(profile, harnessOptions?.connectImpl);
      await store.updateStatus(id, "VERIFIED", actorId);
      await this.audit.record({
        action: "ldap_config.tested",
        entityType: "ldap_configuration",
        entityId: id,
        actorId: actorId ?? undefined,
        after: { url: verdict.url, baseExists: verdict.baseExists },
      });
      return {
        configNo: current.configNo,
        url: verdict.url,
        baseExists: verdict.baseExists,
        status: "VERIFIED" as const,
      };
    });
  }

  /** VERIFIED → ACTIVE (ONE ACTIVE connector per tenant). */
  async activate(
    actorId: string | null,
    tenantId: string,
    id: string,
  ): Promise<store.LdapConfigRow> {
    return withTenant(tenantId, async (tx) => {
      const current = await store.findConfigById(id);
      if (current === undefined) {
        throw new LdapConfigNotFoundError(id);
      }
      if (current.status !== "VERIFIED") {
        throw new LdapStatusTransitionError(
          current.status,
          "ACTIVE",
          "only a VERIFIED connector activates (run the test-this-configuration button first)",
        );
      }
      const incumbent = await store.findActiveConfig(tx);
      if (incumbent !== undefined && incumbent.id !== id) {
        throw new LdapActiveConflictError(incumbent.configNo);
      }
      await store.updateStatus(id, "ACTIVE", actorId);
      await this.audit.record({
        action: "ldap_config.activated",
        entityType: "ldap_configuration",
        entityId: id,
        actorId: actorId ?? undefined,
        before: { status: current.status },
        after: { status: "ACTIVE" },
      });
      const row = await store.findConfigById(id);
      if (row === undefined) {
        throw new LdapConfigNotFoundError(id);
      }
      return row;
    });
  }

  /** ACTIVE → SUSPENDED (the honest terminal — this register has NO
   * delete). */
  async suspend(
    actorId: string | null,
    tenantId: string,
    id: string,
  ): Promise<store.LdapConfigRow> {
    return withTenant(tenantId, async () => {
      const current = await store.findConfigById(id);
      if (current === undefined) {
        throw new LdapConfigNotFoundError(id);
      }
      if (current.status !== "ACTIVE" && current.status !== "VERIFIED") {
        throw new LdapStatusTransitionError(
          current.status,
          "SUSPENDED",
          "only a live connector suspends",
        );
      }
      await store.updateStatus(id, "SUSPENDED", actorId);
      await this.audit.record({
        action: "ldap_config.suspended",
        entityType: "ldap_configuration",
        entityId: id,
        actorId: actorId ?? undefined,
        before: { status: current.status },
        after: { status: "SUSPENDED" },
      });
      const row = await store.findConfigById(id);
      if (row === undefined) {
        throw new LdapConfigNotFoundError(id);
      }
      return row;
    });
  }

  /** SUSPENDED → ACTIVE (the same one-active conflict floor). */
  async resume(
    actorId: string | null,
    tenantId: string,
    id: string,
  ): Promise<store.LdapConfigRow> {
    return withTenant(tenantId, async (tx) => {
      const current = await store.findConfigById(id);
      if (current === undefined) {
        throw new LdapConfigNotFoundError(id);
      }
      if (current.status !== "SUSPENDED") {
        throw new LdapStatusTransitionError(
          current.status,
          "ACTIVE",
          "only a SUSPENDED connector resumes",
        );
      }
      const incumbent = await store.findActiveConfig(tx);
      if (incumbent !== undefined && incumbent.id !== id) {
        throw new LdapActiveConflictError(incumbent.configNo);
      }
      await store.updateStatus(id, "ACTIVE", actorId);
      await this.audit.record({
        action: "ldap_config.resumed",
        entityType: "ldap_configuration",
        entityId: id,
        actorId: actorId ?? undefined,
        before: { status: current.status },
        after: { status: "ACTIVE" },
      });
      const row = await store.findConfigById(id);
      if (row === undefined) {
        throw new LdapConfigNotFoundError(id);
      }
      return row;
    });
  }

  /**
   * THE SYNC — the server-side connector run (the scheduled sweep + the
   * tenant's own run-now button ride the SAME implementation; D-06).
   * The per-config isolation is the CALLER's law (the sweep's catch);
   * this method throws the typed failure after marking the register.
   */
  async sync(
    tenantId: string,
    id: string,
    harnessOptions?: LdapHarnessOptions,
  ): Promise<LdapSyncResult> {
    // The register read + the sealed-credential open (server-side only).
    const prepared = await withTenant(tenantId, async () => {
      const config = await store.findConfigById(id);
      if (config === undefined) {
        throw new LdapConfigNotFoundError(id);
      }
      if (config.status !== "ACTIVE") {
        throw new LdapStatusTransitionError(
          config.status,
          "SYNC",
          "only an ACTIVE connector syncs (the sweep reads the ACTIVE register only)",
        );
      }
      const sealed = await store.readBindEnvelope(id);
      if (sealed === null) {
        throw new LdapBindCredentialsInvalidError("the sealed bind credentials are absent");
      }
      return { config, bindPassword: openBindCredentials(sealed) };
    });
    const { config } = prepared;
    const profile = {
      host: config.host,
      port: config.port,
      useLdaps: config.useLdaps,
      bindDn: config.bindDn,
      bindPassword: prepared.bindPassword,
      searchBase: config.searchBase,
      userFilter: config.userFilter,
    };
    const url = ldapUrlOf(profile.host, profile.port, profile.useLdaps);
    // The mapped sources + the memberOf axis + the directory's own
    // conventions (mail · cn) — the closed set the ingest reads.
    const attributeMap = config.attributeMap as Record<string, string | undefined>;
    const sourceAttrs = [
      ...new Set([
        ...Object.values(attributeMap).filter((v): v is string => v !== undefined),
        "memberOf",
        "cn",
        "mail",
      ]),
    ];
    try {
      const entries = await runLdapUserSearch(
        profile,
        sourceAttrs,
        LDAP_SYNC_BOUND,
        harnessOptions?.connectImpl,
      );
      const result = await this.ingestEntries(tenantId, config, attributeMap, entries);
      await withTenant(tenantId, async () => {
        await store.markSyncOk(id);
        await this.audit.record({
          action: "ldap_sync.completed",
          entityType: "ldap_configuration",
          entityId: id,
          after: { ...result, url },
        });
      });
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await withTenant(tenantId, async () => {
        await store.markSyncFailed(id, message);
        await this.audit.record({
          action: "ldap_sync.failed",
          entityType: "ldap_configuration",
          entityId: id,
          after: { url, error: message },
        });
      }).catch(() => undefined);
      throw error;
    }
  }

  /** The ingest — the mapped entries onto platform users (the SCIM JIT
   * class: link-by-email, provision with the never-guessable hash, grant
   * the group→role memberships ADDITIVELY — never a revoke). */
  private async ingestEntries(
    tenantId: string,
    config: store.LdapConfigRow,
    attributeMap: Record<string, string | undefined>,
    entries: readonly LdapEntryLike[],
  ): Promise<LdapSyncResult> {
    let linked = 0;
    let provisioned = 0;
    let grantedRoles = 0;
    await withTenant(tenantId, async () => {
      for (const entry of entries) {
        const email = firstStringOf(entry[attributeMap.email ?? "mail"])?.trim().toLowerCase();
        if (email === undefined || email.length === 0 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
          throw new LdapSyncEntryInvalidError(entry.dn, "the mapped email attribute is absent or malformed");
        }
        const fullName =
          firstStringOf(entry[attributeMap.fullName ?? "cn"])?.trim() || email.split("@")[0]!;
        const memberOf = stringArrayOf(entry.memberOf);
        const existing = await users.findUserByEmail(email);
        let userId: string;
        if (existing !== undefined) {
          userId = existing.id;
          linked += 1;
        } else {
          const created = await users.insertUser({
            email,
            fullName,
            passwordHash: sealSecret(randomBytes(32).toString("base64url")),
            status: "ACTIVE",
          });
          userId = created.id;
          provisioned += 1;
        }
        // The group→role grants (the memberOf axis ∩ the configured map
        // — additive only, idempotent per run).
        for (const groupDn of memberOf) {
          const roleKey = config.groupRoleMap[groupDn];
          if (roleKey === undefined) continue;
          const memberships = await users.membershipOptions(userId);
          const alreadyGranted = memberships.some(
            (row) =>
              row.tenantId === tenantId &&
              row.roleKey === roleKey &&
              row.membershipStatus === "ACTIVE",
          );
          if (alreadyGranted) continue;
          await this.grantRole(tenantId, userId, roleKey);
          grantedRoles += 1;
        }
      }
    });
    return {
      configNo: config.configNo,
      inspected: entries.length,
      linked,
      provisioned,
      grantedRoles,
    };
  }

  /** The role grant (the tenant's own role by key, else the system
   * template clone — the SCIM provisioning's own resolution). */
  private async grantRole(tenantId: string, userId: string, roleKey: string): Promise<void> {
    const existing = await users.findTenantRoleByKey(tenantId, roleKey);
    const role = existing ?? (await users.cloneSystemTemplate(roleKey, tenantId));
    await users.insertMembership({ tenantId, userId, roleId: role.id });
  }
}

/** The per-run bound (the bounded-job law — the scorecard sweep's own
 * letter: a huge directory never floods a single run). */
const LDAP_SYNC_BOUND = 500;
