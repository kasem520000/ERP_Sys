import { DomainError } from "@erp/domain-core";

/**
 * PHASE-058 (W-136 — T-04, CR-28/IN-30, dated 2026-12-08): the SCIM 2.0
 * plane's typed error family (D-05 — the master plan's settled reading:
 * `/scim/v2` Users/Groups with `scim_tokens` bearer auth; the tokens are
 * SHA-256 hashed at rest, rotatable, last-used audited, revocable from
 * the console; the token NEVER appears in logs). Codes are stable API
 * contracts (RFC 7644 §3.12's own error shape wraps them at the wire —
 * the SCIM error envelope, never the platform envelope, rides the
 * /scim/v2 plane).
 *
 * This module NEVER posts (ledger-free by design — the provisioning plane
 * maps identity records, it never journals; the red line §6.3).
 */

/** The generic credential refusal — no existence disclosure at the
 * credential plane (unknown and foreign tokens render identically — the
 * A7 discipline at the bearer plane). */
export class ScimTokenInvalidError extends DomainError {
  constructor() {
    super("SCIM_TOKEN_INVALID", "the presented scim bearer token is invalid");
  }
}

export class ScimTokenRevokedError extends DomainError {
  constructor() {
    super("SCIM_TOKEN_REVOKED", "the presented scim bearer token is revoked — the credential is refused");
  }
}

export class ScimTokenExpiredError extends DomainError {
  constructor(expiredAt: string) {
    super("SCIM_TOKEN_EXPIRED", `the presented scim bearer token expired at ${expiredAt} — the credential is refused`, {
      expiredAt,
    });
  }
}

/** The presentation refusal — no Bearer token on the /scim/v2 request. */
export class ScimTokenRequiredError extends DomainError {
  constructor() {
    super("SCIM_TOKEN_REQUIRED", "the /scim/v2 plane requires a bearer token (Authorization: Bearer erp_scim_…)");
  }
}

/** The tenant-state floor (the suspended/sandbox readings — the same
 * floors the session plane enforces, at the bearer plane). */
export class ScimTenantRefusedError extends DomainError {
  constructor(cause: string) {
    super("SCIM_TENANT_REFUSED", `the scim plane is refused for this tenant: ${cause}`);
  }
}

/** RFC 7644's own shape violations — the resource document fails the
 * schema (the named attribute + the named cause). */
export class ScimSchemaInvalidError extends DomainError {
  constructor(attribute: string, cause: string) {
    super("SCIM_SCHEMA_INVALID", `the scim resource is invalid at ${attribute}: ${cause}`, {
      attribute,
      scimDetail: cause,
    });
  }
}

/** The A7 discipline on the resource plane: unknown and foreign user ids
 * render identically (RFC 7644: 404 with the SCIM error envelope). */
export class ScimUserNotFoundError extends DomainError {
  constructor(id: string) {
    super("SCIM_USER_NOT_FOUND", `resource ${id} does not exist in this tenant`);
  }
}

/** RFC 7644 §3.5.1: the userName/externalId conflict — a typed 409. */
export class ScimUserAlreadyExistsError extends DomainError {
  constructor(userName: string) {
    super("SCIM_USER_ALREADY_EXISTS", `a user with userName ${userName} already exists`, {
      userName,
    });
  }
}

/** The group→role rule floor (D-05): a group displayName without a
 * configured role mapping refuses typed (never a silent default role —
 * the provisioning never guesses). */
export class ScimGroupRuleUnknownError extends DomainError {
  constructor(displayName: string) {
    super(
      "SCIM_GROUP_RULE_UNKNOWN",
      `the group ${displayName} has no role rule configured — map it in the tenant's provisioning rules before assigning it`,
      { displayName },
    );
  }
}

/** The patch-op floor: only the declared PATCH paths are supported (the
 * closed set: active · name.givenName · name.familyName · userName —
 * RFC 7644's own filter grammar stays out of this wave's scope, recorded
 * in the phase docs). */
export class ScimPatchUnsupportedError extends DomainError {
  constructor(path: string) {
    super("SCIM_PATCH_UNSUPPORTED", `the patch path ${path} is not supported (the closed set: active · name.givenName · name.familyName · userName)`, {
      path,
    });
  }
}
