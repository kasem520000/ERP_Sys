import { Inject, Injectable } from "@nestjs/common";

import { AuditService } from "../../audit/api/audit";
import { withTenant } from "../../../infra/db/tenant-context";
import {
  SsoActiveConflictError,
  SsoAttributeMappingInvalidError,
  SsoClientIdRequiredError,
  SsoClientSecretInvalidError,
  SsoConfigNotFoundError,
  SsoDomainInvalidError,
  SsoJitDomainNotVerifiedError,
  SsoNameRequiredError,
  SsoProtocolInvalidError,
  SsoProtocolPayloadMismatchError,
  SsoSamlMetadataInvalidError,
  SsoStatusTransitionError,
  SsoVerifiedDomainRequiredError,
} from "../domain/sso-errors";
import {
  parseIdpMetadata,
  runSamlHarness,
  type SamlHarnessResult,
} from "../domain/saml-metadata";
import {
  runOidcHarness,
  validateDiscovery,
  type DiscoveryFetch,
  type OidcHarnessResult,
} from "../domain/oidc-discovery";
import { sealSecret } from "../infrastructure/secret-envelope";
import * as store from "../infrastructure/sso.store";

/**
 * PHASE-058 (W-134 — T-02, CR-28/H-20/IN-28, dated 2026-12-08): THE SSO
 * CONFIGURATION SERVICE — the register's lifecycle (D-01/D-02/D-03/D-04,
 * the master plan's settled readings, binding):
 *
 * - THE CREATE: SAML imports the IdP metadata XML (parsed + shape-validated
 *   AT SAVE — entityID, signing certificate, SSO endpoint; the DB CHECK
 *   enforces only presence, the SHAPE floor lives at this seam) and refuses
 *   a discovery URL; OIDC records the discovery URL (fetched + validated AT
 *   SAVE through openid-client — https only, issuer document complete) and
 *   refuses the metadata. The client secret is SEALED through the
 *   AES-256-GCM envelope (the 055/056 sealed-credential pattern) — never
 *   a plain column, never rendered on any read.
 *
 * - THE STATUS LADDER (D-01 — never a silent skip): DRAFT → VERIFIED rides
 *   ONLY the tenant's own test-this-configuration button (the harness: the
 *   SAML re-parse + the login-redirect construction; the OIDC discovery
 *   re-fetch + the PKCE authorization-URL construction — the phase doc §7's
 *   own mitigation); VERIFIED → ACTIVE requires the verified-domain floor
 *   (the JIT-provisioning-abuse mitigation — an unverified domain never
 *   provisions); ACTIVE → SUSPENDED is the honest terminal this register
 *   offers (there is NO delete — the grants block pins SELECT/INSERT/
 *   UPDATE only); SUSPENDED → ACTIVE re-enters through the same
 *   one-active-per-protocol conflict floor.
 *
 * - THE PAYLOAD-CHANGE RESET (the tested-artifact law): updating the SAML
 *   metadata or the OIDC discovery URL on a VERIFIED/ACTIVE configuration
 *   reverts it to DRAFT — the stored artifact is no longer the tested one,
 *   and the tenant re-runs the test button before the ladder reopens. A
 *   silent pass-through of an untested artifact is never shipped.
 *
 * - THE JIT FLOOR (D-04 — the three-way AND's own save-seam half): JIT
 *   rules enabled ⇒ the allowed-domains list is non-empty AND every entry
 *   is a VERIFIED domain of the same configuration; the login seam (W-135)
 *   re-checks the AND at runtime — the save seam refuses the
 *   misconfiguration before it can ever reach a login.
 *
 * This service NEVER posts (ledger-free by design — the register gates
 * authentication, it never journals; the red line §6.3).
 */

/** The closed set of attribute-mapping targets (the platform user fields
 * the IdP claims may map into — never an open string surface). */
const MAPPING_TARGET_FIELDS = new Set(["email", "fullName", "externalId"]);

const DOMAIN_SHAPE = /^(?=.{3,253}$)[a-z0-9]+([-.][a-z0-9]+)*\.[a-z]{2,}$/;

/** The validated verified-domains list (the lower-cased dotted-shape law —
 * the DB CHECK's documented service-side complement). */
function validateDomains(domains: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  for (const domain of domains) {
    if (!DOMAIN_SHAPE.test(domain)) {
      throw new SsoDomainInvalidError(domain);
    }
    if (seen.has(domain)) {
      throw new SsoDomainInvalidError(`${domain} (duplicated)`);
    }
    seen.add(domain);
  }
  return domains;
}

/** The attribute-mapping shape floor: `{ targetField: idpClaim }` — every
 * KEY must be in the closed set; the values are the IdP's own claim names
 * (free-form non-empty strings ≤200). */
function validateAttributeMapping(mapping: Record<string, unknown>): Record<string, string> {
  const validated: Record<string, string> = {};
  for (const [field, claim] of Object.entries(mapping)) {
    if (!MAPPING_TARGET_FIELDS.has(field)) {
      throw new SsoAttributeMappingInvalidError(field);
    }
    if (typeof claim !== "string" || claim.length === 0 || claim.length > 200) {
      throw new SsoAttributeMappingInvalidError(
        `${field} (the IdP claim name must be a non-empty string)`,
      );
    }
    validated[field] = claim;
  }
  return validated;
}

/** The JIT rules' normalized shape (D-04): enabled + allowedDomains +
 * defaultRole — the three-way AND's save-seam floor. */
export interface JitRules {
  readonly enabled: boolean;
  readonly allowedDomains: readonly string[];
  readonly defaultRole: string | null;
}

function validateJitRules(
  rules: Record<string, unknown>,
  verifiedDomains: readonly string[],
): JitRules {
  const enabled = rules.enabled === true;
  const allowedDomains = Array.isArray(rules.allowedDomains)
    ? rules.allowedDomains.filter((entry): entry is string => typeof entry === "string")
    : [];
  const defaultRole = typeof rules.defaultRole === "string" && rules.defaultRole.length > 0
    ? rules.defaultRole
    : null;
  if (enabled) {
    if (allowedDomains.length === 0) {
      throw new SsoJitDomainNotVerifiedError(
        "(the enabled JIT rules name no allowed domain — the allowlist is mandatory)",
      );
    }
    const verified = new Set(verifiedDomains);
    for (const domain of allowedDomains) {
      if (!verified.has(domain)) {
        throw new SsoJitDomainNotVerifiedError(domain);
      }
    }
  }
  return { enabled, allowedDomains, defaultRole };
}

/** The sealed envelope's stored shape (the 055/056 pattern — the column
 * carries the sealed triple, never the plaintext; the index signature
 * satisfies the store's jsonb input face). */
interface SealedEnvelopeColumn {
  readonly [key: string]: unknown;
  readonly envelope: string;
  readonly sealedAt: string;
}

function sealClientSecret(plaintext: string): SealedEnvelopeColumn {
  return { envelope: sealSecret(plaintext), sealedAt: new Date().toISOString() };
}

export interface CreateSsoConfigInput {
  readonly name: string;
  readonly nameAr: string | null;
  readonly protocol: "SAML" | "OIDC";
  readonly samlMetadata: string | null;
  readonly oidcDiscoveryUrl: string | null;
  readonly oidcClientId: string | null;
  readonly clientSecret: string | null;
  readonly attributeMapping: Record<string, unknown>;
  readonly jitRules: Record<string, unknown>;
  readonly verifiedDomains: readonly string[];
}

export interface UpdateSsoConfigPatch {
  readonly name?: string;
  readonly nameAr?: string | null;
  readonly samlMetadata?: string;
  readonly oidcDiscoveryUrl?: string;
  readonly oidcClientId?: string | null;
  readonly clientSecret?: string | null;
  readonly attributeMapping?: Record<string, unknown>;
  readonly jitRules?: Record<string, unknown>;
  readonly verifiedDomains?: readonly string[];
  readonly displayOrder?: number;
}

export type SsoTestResult =
  | { readonly protocol: "SAML"; readonly status: "VERIFIED"; readonly saml: SamlHarnessResult }
  | { readonly protocol: "OIDC"; readonly status: "VERIFIED"; readonly oidc: OidcHarnessResult };

/** The harness inputs the caller may override for the DB specs (the
 * customFetch hook rides the service seam; production always rides the
 * global fetch). */
export interface SsoHarnessOptions {
  readonly fetchImpl?: DiscoveryFetch;
  /** The SP entity id + the redirect base the harness constructs against
   * (defaults: the platform's own origin shape — the W-135 login seam's
   * own constants, overridable only at the harness seam, never from any
   * request body). */
  readonly spEntityId?: string;
  readonly redirectUri?: string;
}

const DEFAULT_SP_ENTITY_ID = "https://erp.platform/saml/metadata";
const DEFAULT_REDIRECT_URI = "https://erp.platform/api/v1/identity/sso/oidc/callback";

@Injectable()
export class SsoConfigService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  async list(tenantId: string): Promise<readonly store.SsoConfigRow[]> {
    return withTenant(tenantId, () => store.listConfigs());
  }

  async get(tenantId: string, id: string): Promise<store.SsoConfigRow> {
    return withTenant(tenantId, async () => {
      const row = await store.findConfigById(id);
      if (row === undefined) {
        throw new SsoConfigNotFoundError(id);
      }
      return row;
    });
  }

  async create(
    actorId: string | null,
    tenantId: string,
    input: CreateSsoConfigInput,
    harnessOptions?: SsoHarnessOptions,
  ): Promise<store.SsoConfigRow> {
    if (input.name.trim().length === 0) {
      throw new SsoNameRequiredError();
    }
    if (input.clientSecret !== null && input.clientSecret.length === 0) {
      throw new SsoClientSecretInvalidError(
        "an empty string is not a secret — omit the field when there is none",
      );
    }
    const verifiedDomains = validateDomains(input.verifiedDomains);
    const attributeMapping = validateAttributeMapping(
      Object.keys(input.attributeMapping ?? {}).length > 0
        ? input.attributeMapping
        : { email: "email" },
    );
    // The protocol-payload XOR floor (D-02/D-03 — the typed service face
    // of the DB CHECK; the readable error precedes the constraint).
    let samlMetadata: string | null = null;
    let oidcDiscoveryUrl: string | null = null;
    if (input.protocol === "SAML") {
      if (input.oidcDiscoveryUrl !== null) {
        throw new SsoProtocolPayloadMismatchError(
          "SAML",
          "a SAML configuration carries the IdP metadata XML, never a discovery URL",
        );
      }
      if (input.samlMetadata === null || input.samlMetadata.trim().length === 0) {
        throw new SsoProtocolPayloadMismatchError(
          "SAML",
          "the SAML metadata XML is required (import the IdP's metadata document)",
        );
      }
      parseIdpMetadata(input.samlMetadata); // parse + shape-validate AT SAVE (D-02)
      samlMetadata = input.samlMetadata;
    } else if (input.protocol === "OIDC") {
      if (input.samlMetadata !== null) {
        throw new SsoProtocolPayloadMismatchError(
          "OIDC",
          "an OIDC configuration carries the discovery URL, never SAML metadata",
        );
      }
      if (input.oidcDiscoveryUrl === null || input.oidcDiscoveryUrl.trim().length === 0) {
        throw new SsoProtocolPayloadMismatchError(
          "OIDC",
          "the OIDC discovery URL is required (the issuer's well-known document)",
        );
      }
      // Fetch + validate AT SAVE (D-03) — https only, the document complete.
      await validateDiscovery(input.oidcDiscoveryUrl, {
        fetchImpl: harnessOptions?.fetchImpl,
      });
      oidcDiscoveryUrl = input.oidcDiscoveryUrl;
    } else {
      throw new SsoProtocolInvalidError(String(input.protocol));
    }
    const jitRules = validateJitRules(input.jitRules ?? { enabled: false }, verifiedDomains);
    return withTenant(tenantId, async (tx) => {
      const id = await store.insertConfig(tx, {
        name: input.name.trim(),
        nameAr: input.nameAr,
        protocol: input.protocol,
        samlMetadata,
        oidcDiscoveryUrl,
        oidcClientId: input.oidcClientId,
        clientSecretEnvelope:
          input.clientSecret === null ? null : sealClientSecret(input.clientSecret),
        attributeMapping,
        jitRules: jitRules as unknown as Record<string, unknown>,
        verifiedDomains,
        displayOrder: 0,
        createdBy: actorId,
      });
      await this.audit.record({
        action: "sso_config.created",
        entityType: "sso_configuration",
        entityId: id,
        actorId: actorId ?? undefined,
        after: { protocol: input.protocol, name: input.name, verifiedDomains },
      });
      const row = await store.findConfigById(id);
      if (row === undefined) {
        throw new SsoConfigNotFoundError(id);
      }
      return row;
    });
  }

  async update(
    actorId: string | null,
    tenantId: string,
    id: string,
    patch: UpdateSsoConfigPatch,
    harnessOptions?: SsoHarnessOptions,
  ): Promise<store.SsoConfigRow> {
    if (patch.name !== undefined && patch.name.trim().length === 0) {
      throw new SsoNameRequiredError();
    }
    if (patch.clientSecret !== undefined && patch.clientSecret !== null && patch.clientSecret.length === 0) {
      throw new SsoClientSecretInvalidError(
        "an empty string is not a secret — pass null to clear it or omit the field to keep the sealed one",
      );
    }
    return withTenant(tenantId, async () => {
      const current = await store.findConfigById(id);
      if (current === undefined) {
        throw new SsoConfigNotFoundError(id);
      }
      // The re-validation floors on the PROVIDED fields (the same law as
      // the create seam — the update never loosens what the create pins).
      if (patch.samlMetadata !== undefined) {
        if (current.protocol !== "SAML") {
          throw new SsoProtocolPayloadMismatchError(
            "OIDC",
            "an OIDC configuration carries the discovery URL, never SAML metadata",
          );
        }
        parseIdpMetadata(patch.samlMetadata); // re-parsed at the update seam (D-02)
      }
      if (patch.oidcDiscoveryUrl !== undefined) {
        if (current.protocol !== "OIDC") {
          throw new SsoProtocolPayloadMismatchError(
            "SAML",
            "a SAML configuration carries the IdP metadata XML, never a discovery URL",
          );
        }
        await validateDiscovery(patch.oidcDiscoveryUrl, {
          fetchImpl: harnessOptions?.fetchImpl,
        });
      }
      const finalDomains = validateDomains(patch.verifiedDomains ?? current.verifiedDomains);
      const finalMapping = validateAttributeMapping(
        patch.attributeMapping ?? current.attributeMapping,
      );
      const finalJit = validateJitRules(
        patch.jitRules ??
          (current.jitRules as Record<string, unknown>) ??
          { enabled: false },
        finalDomains,
      );
      // THE TESTED-ARTIFACT LAW: a payload change on a VERIFIED/ACTIVE
      // configuration reverts it to DRAFT (the stored artifact is no
      // longer the tested one — the tenant re-runs the test button).
      const payloadChanged =
        patch.samlMetadata !== undefined || patch.oidcDiscoveryUrl !== undefined;
      const nextStatus =
        payloadChanged && current.status !== "DRAFT" && current.status !== "SUSPENDED"
          ? "DRAFT"
          : current.status;
      await store.updateConfig(id, {
        name: patch.name,
        nameAr: patch.nameAr,
        samlMetadata: patch.samlMetadata,
        oidcDiscoveryUrl: patch.oidcDiscoveryUrl,
        oidcClientId: patch.oidcClientId,
        clientSecretEnvelope:
          patch.clientSecret === undefined
            ? undefined
            : patch.clientSecret === null
              ? null
              : sealClientSecret(patch.clientSecret),
        attributeMapping: patch.attributeMapping === undefined ? undefined : finalMapping,
        jitRules: patch.jitRules === undefined ? undefined : (finalJit as unknown as Record<string, unknown>),
        verifiedDomains: patch.verifiedDomains === undefined ? undefined : finalDomains,
        displayOrder: patch.displayOrder,
        updatedBy: actorId,
      });
      if (nextStatus !== current.status) {
        await store.updateStatus(id, nextStatus, actorId);
      }
      await this.audit.record({
        action: "sso_config.updated",
        entityType: "sso_configuration",
        entityId: id,
        actorId: actorId ?? undefined,
        before: {
          name: current.name,
          status: current.status,
          verifiedDomains: current.verifiedDomains,
        },
        after: {
          name: patch.name ?? current.name,
          status: nextStatus,
          payloadChanged,
        },
      });
      const row = await store.findConfigById(id);
      if (row === undefined) {
        throw new SsoConfigNotFoundError(id);
      }
      return row;
    });
  }

  /**
   * THE TEST-THIS-CONFIGURATION BUTTON (D-01/D-02/D-03 — the ladder's only
   * DRAFT → VERIFIED driver): SAML re-parses the STORED metadata and
   * constructs the login redirect (the IdP/SP pair's own proof); OIDC
   * re-fetches the discovery document and constructs the PKCE
   * authorization URL. On success the configuration flips to VERIFIED —
   * and the verified-domain floor refuses typed when the register holds
   * none (the activation floor inherits it; the phase doc §7's own
   * mitigation at the seam).
   */
  async test(
    actorId: string | null,
    tenantId: string,
    id: string,
    harnessOptions?: SsoHarnessOptions,
  ): Promise<SsoTestResult> {
    return withTenant(tenantId, async () => {
      const current = await store.findConfigById(id);
      if (current === undefined) {
        throw new SsoConfigNotFoundError(id);
      }
      if (current.verifiedDomains.length === 0) {
        throw new SsoVerifiedDomainRequiredError(current.configNo);
      }
      if (current.status === "ACTIVE" || current.status === "SUSPENDED") {
        throw new SsoStatusTransitionError(
          current.status,
          "VERIFIED",
          "only a DRAFT or VERIFIED configuration runs the test (suspend is the honest terminal for a live one)",
        );
      }
      let result: SsoTestResult;
      if (current.protocol === "SAML") {
        const metadata = await store.readSamlMetadata(id);
        if (metadata === undefined) {
          throw new SsoSamlMetadataInvalidError("the stored metadata is absent");
        }
        result = {
          protocol: "SAML",
          status: "VERIFIED",
          saml: runSamlHarness({
            configNo: current.configNo,
            spEntityId: harnessOptions?.spEntityId ?? DEFAULT_SP_ENTITY_ID,
            xml: metadata,
          }),
        };
      } else {
        if (current.oidcDiscoveryUrl === null) {
          throw new SsoProtocolPayloadMismatchError(
            "OIDC",
            "the stored discovery URL is absent",
          );
        }
        if (current.oidcClientId === null || current.oidcClientId.length === 0) {
          throw new SsoClientIdRequiredError(current.configNo);
        }
        result = {
          protocol: "OIDC",
          status: "VERIFIED",
          oidc: await runOidcHarness({
            configNo: current.configNo,
            discoveryUrl: current.oidcDiscoveryUrl,
            clientId: current.oidcClientId,
            redirectUri: harnessOptions?.redirectUri ?? DEFAULT_REDIRECT_URI,
            fetchImpl: harnessOptions?.fetchImpl,
          }),
        };
      }
      await store.updateStatus(id, "VERIFIED", actorId);
      await this.audit.record({
        action: "sso_config.tested",
        entityType: "sso_configuration",
        entityId: id,
        actorId: actorId ?? undefined,
        after: { protocol: current.protocol, from: current.status, to: "VERIFIED" },
      });
      return result;
    });
  }

  /** VERIFIED → ACTIVE (the one-active-per-protocol conflict floor — the
   * incumbent renders in the typed refusal; the partial unique is the
   * backstop, never the only guard). */
  async activate(actorId: string | null, tenantId: string, id: string): Promise<store.SsoConfigRow> {
    return withTenant(tenantId, async (tx) => {
      const current = await store.findConfigById(id);
      if (current === undefined) {
        throw new SsoConfigNotFoundError(id);
      }
      if (current.status !== "VERIFIED") {
        throw new SsoStatusTransitionError(
          current.status,
          "ACTIVE",
          "only a VERIFIED configuration activates — run the test-this-configuration button first (the ladder: DRAFT → VERIFIED → ACTIVE)",
        );
      }
      const incumbent = await store.findActiveByProtocol(tx, current.protocol);
      if (incumbent !== undefined && incumbent.id !== id) {
        throw new SsoActiveConflictError(current.protocol, incumbent.configNo);
      }
      await store.updateStatus(id, "ACTIVE", actorId);
      await this.audit.record({
        action: "sso_config.activated",
        entityType: "sso_configuration",
        entityId: id,
        actorId: actorId ?? undefined,
        after: { protocol: current.protocol },
      });
      const row = await store.findConfigById(id);
      if (row === undefined) {
        throw new SsoConfigNotFoundError(id);
      }
      return row;
    });
  }

  /** ACTIVE → SUSPENDED (the honest terminal — this register has NO
   * delete; the row survives as evidence). */
  async suspend(actorId: string | null, tenantId: string, id: string): Promise<store.SsoConfigRow> {
    return withTenant(tenantId, async () => {
      const current = await store.findConfigById(id);
      if (current === undefined) {
        throw new SsoConfigNotFoundError(id);
      }
      if (current.status !== "ACTIVE") {
        throw new SsoStatusTransitionError(
          current.status,
          "SUSPENDED",
          "only an ACTIVE configuration suspends (the terminal this register offers)",
        );
      }
      await store.updateStatus(id, "SUSPENDED", actorId);
      await this.audit.record({
        action: "sso_config.suspended",
        entityType: "sso_configuration",
        entityId: id,
        actorId: actorId ?? undefined,
      });
      const row = await store.findConfigById(id);
      if (row === undefined) {
        throw new SsoConfigNotFoundError(id);
      }
      return row;
    });
  }

  /** SUSPENDED → ACTIVE (the same conflict floor as the activation). */
  async resume(actorId: string | null, tenantId: string, id: string): Promise<store.SsoConfigRow> {
    return withTenant(tenantId, async (tx) => {
      const current = await store.findConfigById(id);
      if (current === undefined) {
        throw new SsoConfigNotFoundError(id);
      }
      if (current.status !== "SUSPENDED") {
        throw new SsoStatusTransitionError(
          current.status,
          "ACTIVE",
          "only a SUSPENDED configuration resumes (suspend → resume is the re-entry pair)",
        );
      }
      const incumbent = await store.findActiveByProtocol(tx, current.protocol);
      if (incumbent !== undefined && incumbent.id !== id) {
        throw new SsoActiveConflictError(current.protocol, incumbent.configNo);
      }
      await store.updateStatus(id, "ACTIVE", actorId);
      await this.audit.record({
        action: "sso_config.resumed",
        entityType: "sso_configuration",
        entityId: id,
        actorId: actorId ?? undefined,
        after: { protocol: current.protocol },
      });
      const row = await store.findConfigById(id);
      if (row === undefined) {
        throw new SsoConfigNotFoundError(id);
      }
      return row;
    });
  }
}

export {
  buildAuthorizationUrl,
  buildPkcePair,
  freshNonce,
  freshState,
} from "../domain/oidc-discovery";
