import { randomBytes } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import { readEffectiveSetting } from "../../../infra/settings/setting-reader";
import {
  ScimGroupRuleUnknownError,
  ScimPatchUnsupportedError,
  ScimSchemaInvalidError,
  ScimUserAlreadyExistsError,
  ScimUserNotFoundError,
} from "../domain/scim-errors";
import { sealSecret } from "../infrastructure/secret-envelope";
import * as users from "../infrastructure/identity.store";

/**
 * PHASE-058 (W-136 — T-04, CR-28/IN-30, dated 2026-12-08): THE SCIM 2.0
 * PROVISIONING SERVICE (D-05 — RFC 7644's Users/Groups resources over the
 * platform's identity substrate):
 *
 * - THE USER RESOURCE maps to a platform user (userName → the email
 *   floor: RFC 7644's userName IS the platform's email — the enterprise
 *   IdP's login name is the email, the phase doc §2.2's own mapping);
 *   `active: false` deactivates (the honest terminal — the row survives,
 *   the membership goes REVOKED, the sessions die; reactivation restores).
 *
 * - THE GROUP→ROLE RULES (D-05): the tenant's `identity.scim.group_roles`
 *   setting maps the IdP group displayName → the platform role key; a
 *   user created under a group WITHOUT a rule refuses TYPED (never a
 *   silent default role — the provisioning never guesses).
 *
 * - THE PROVISIONING AUDIT: every SCIM mutation writes its scim_provision.*
 *   audit event (the actor = the SCIM TOKEN — the audit trails carry the
 *   credential's identity, never a fabricated user).
 *
 * - THE GROUPS RESOURCE is the READ surface over the configured rules
 *   (the tenant's own vocabulary rendered as RFC 7644 Group resources —
 *   the rules are the settings plane's own act, never SCIM-mutated).
 *
 * This service NEVER posts (ledger-free by design).
 */

/** The SCIM User resource (RFC 7644 §4.1 — the closed shape this plane
 * accepts: userName, name, active, externalId; the enterprise schemas the
 * IdPs actually push — the full core schema's open string surface stays
 * out). */
export interface ScimUserInput {
  readonly userName: string;
  readonly givenName: string | null;
  readonly familyName: string | null;
  readonly active: boolean;
  readonly externalId: string | null;
  readonly groups: readonly string[];
}

const EMAIL_SHAPE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export interface ScimProvisionedUser {
  readonly id: string;
  readonly userName: string;
  readonly givenName: string | null;
  readonly familyName: string | null;
  readonly active: boolean;
  readonly externalId: string | null;
  readonly groups: readonly string[];
}

/** The group→role rules (the tenant setting's runtime read). */
async function groupRulesOf(): Promise<Record<string, string>> {
  const rules = await readEffectiveSetting<Record<string, string>>("identity.scim.group_roles");
  return rules ?? {};
}

function assertUserShape(input: ScimUserInput): void {
  if (!EMAIL_SHAPE.test(input.userName)) {
    throw new ScimSchemaInvalidError(
      "userName",
      "must be the user's email address (the platform's login identity)",
    );
  }
  const seen = new Set<string>();
  for (const group of input.groups) {
    if (group.length === 0 || group.length > 200) {
      throw new ScimSchemaInvalidError("groups", "each displayName must be 1–200 chars");
    }
    if (seen.has(group)) {
      throw new ScimSchemaInvalidError("groups", `the group ${group} is listed twice`);
    }
    seen.add(group);
  }
}

@Injectable()
export class ScimProvisioningService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async createUser(
    tokenActor: string,
    tenantId: string,
    input: ScimUserInput,
  ): Promise<ScimProvisionedUser> {
    assertUserShape(input);
    return withTenant(tenantId, async (tx) => {
      // The tenant's own rules FIRST (the settings read rides the ambient
      // tenant UoW — RLS on the settings plane): a group WITHOUT a rule
      // refuses TYPED at the seam, BEFORE any write (never a silent
      // default role — the provisioning never guesses).
      const rules = await groupRulesOf();
      for (const group of input.groups) {
        if (!(group in rules)) {
          throw new ScimGroupRuleUnknownError(group);
        }
      }
      const email = input.userName.trim().toLowerCase();
      const existing = await users.findUserByEmail(email);
      if (existing !== undefined) {
        throw new ScimUserAlreadyExistsError(email);
      }
      const fullName =
        [input.givenName, input.familyName].filter((part) => part !== null).join(" ").trim() ||
        email.split("@")[0]!;
      const user = await users.insertUser(
        {
          email,
          fullName,
          passwordHash: sealSecret(randomBytes(32).toString("base64url")),
          // RFC 7644 §4.1's own letter: `active: false` at create lands the
          // honest terminal directly (the row exists, the login refuses).
          status: input.active ? "ACTIVE" : "DEACTIVATED",
        },
        tx,
      );
      // The group→role memberships (every rule resolved + granted).
      for (const group of input.groups) {
        const roleKey = rules[group]!;
        await this.grantRole(tenantId, user.id, roleKey);
      }
      await this.audit.record({
        action: "scim_provision.user_created",
        entityType: "user",
        entityId: user.id,
        actorId: tokenActor,
        after: { email, groups: input.groups, externalId: input.externalId },
      });
      return {
        id: user.id,
        userName: email,
        givenName: input.givenName,
        familyName: input.familyName,
        active: input.active,
        externalId: input.externalId,
        groups: input.groups,
      };
    });
  }

  /** The PATCH face — the closed set: active (the deactivate/reactivate
   * law), userName, name.givenName, name.familyName. */
  async patchUser(
    tokenActor: string,
    tenantId: string,
    id: string,
    patch: { active?: boolean; userName?: string; givenName?: string; familyName?: string },
  ): Promise<ScimProvisionedUser> {
    const current = await users.findUserById(id);
    if (current === undefined) {
      throw new ScimUserNotFoundError(id);
    }
    if (patch.userName !== undefined && !EMAIL_SHAPE.test(patch.userName)) {
      throw new ScimSchemaInvalidError("userName", "must be the user's email address");
    }
    if (
      patch.active === undefined &&
      patch.userName === undefined &&
      patch.givenName === undefined &&
      patch.familyName === undefined
    ) {
      throw new ScimPatchUnsupportedError("(the patch carries no supported path)");
    }
    return withTenant(tenantId, async (tx) => {
      if (patch.userName !== undefined && patch.userName.trim().toLowerCase() !== current.email) {
        const clash = await users.findUserByEmail(patch.userName.trim().toLowerCase());
        if (clash !== undefined) {
          throw new ScimUserAlreadyExistsError(patch.userName);
        }
        await users.updateUserRow(current.id, { email: patch.userName.trim().toLowerCase() });
      }
      const fullName =
        [
          patch.givenName ?? current.fullName.split(" ")[0] ?? null,
          patch.familyName ?? (current.fullName.split(" ").slice(1).join(" ") || null),
        ]
          .filter((part) => part !== null && part !== "")
          .join(" ") || current.fullName;
      if (fullName !== current.fullName) {
        await users.updateUserRow(current.id, { fullName });
      }
      if (patch.active !== undefined && patch.active !== (current.status !== "DEACTIVATED")) {
        await users.updateUserRow(current.id, { status: patch.active ? "ACTIVE" : "DEACTIVATED" });
        if (!patch.active) {
          // The honest deactivate: the memberships REVOKED + the sessions
          // killed (the same terminal the admin console rides).
          const memberships = await users.membershipOptions(current.id);
          for (const membership of memberships) {
            if (membership.tenantId === tenantId && membership.membershipStatus === "ACTIVE") {
              await users.revokeMembership(membership.membershipId);
            }
          }
          await users.revokeSessionsForTenant(tenantId, tx);
        }
      }
      await this.audit.record({
        action: "scim_provision.user_patched",
        entityType: "user",
        entityId: current.id,
        actorId: tokenActor,
        after: { active: patch.active, userName: patch.userName },
      });
      const updated = await users.findUserById(current.id);
      return {
        id: current.id,
        userName: updated?.email ?? current.email,
        givenName: patch.givenName ?? null,
        familyName: patch.familyName ?? null,
        active: updated?.status !== "DEACTIVATED",
        externalId: null,
        groups: [],
      };
    });
  }

  async getUser(tenantId: string, id: string): Promise<ScimProvisionedUser> {
    const user = await users.findUserById(id);
    if (user === undefined) {
      throw new ScimUserNotFoundError(id);
    }
    const memberships = await users.membershipOptions(user.id);
    return {
      id: user.id,
      userName: user.email,
      givenName: null,
      familyName: null,
      active: user.status !== "DEACTIVATED",
      externalId: null,
      groups: memberships
        .filter((row) => row.tenantId === tenantId && row.membershipStatus === "ACTIVE")
        .map((row) => row.roleKey),
    };
  }

  async listUsers(
    tenantId: string,
    filter: { active?: boolean; count?: number; startIndex?: number },
  ): Promise<{ total: number; users: readonly ScimProvisionedUser[] }> {
    return withTenant(tenantId, async () => {
      const rows = await users.listTenantMembers();
      // The filter FIRST, then the page (the ListResponse's own letter —
      // totalResults counts the FILTERED set, never the raw register).
      const filtered = rows.filter(
        (row) => filter.active === undefined || filter.active === (row.userStatus !== "DEACTIVATED"),
      );
      const start = Math.max(1, filter.startIndex ?? 1);
      const limit = Math.min(200, Math.max(1, filter.count ?? 100));
      const page = filtered.slice(start - 1, start - 1 + limit);
      const mapped: ScimProvisionedUser[] = page.map((row) => ({
        id: row.userId,
        userName: row.email,
        givenName: null,
        familyName: null,
        active: row.userStatus !== "DEACTIVATED",
        externalId: null,
        groups: row.membershipStatus === "ACTIVE" ? [row.roleKey] : [],
      }));
      return { total: filtered.length, users: mapped };
    });
  }

  /** The Groups resource — the READ surface over the configured rules
   * (the tenant's own vocabulary; the rules live in the settings plane). */
  async listGroups(tenantId: string): Promise<readonly { id: string; displayName: string; roleKey: string }[]> {
    const rules = await withTenant(tenantId, () => groupRulesOf());
    return Object.entries(rules).map(([displayName, roleKey], index) => ({
      id: `group-${index + 1}`,
      displayName,
      roleKey,
    }));
  }

  /** The role grant (the tenant's own role by key, else the system
   * template clone — the SSO JIT's own resolution discipline). */
  private async grantRole(tenantId: string, userId: string, roleKey: string): Promise<void> {
    const existing = await users.findTenantRoleByKey(tenantId, roleKey);
    const role =
      existing ?? (await users.cloneSystemTemplate(roleKey, tenantId));
    await users.insertMembership({ tenantId, userId, roleId: role.id });
  }
}
