import { DomainError } from "@erp/domain-core";

/**
 * PHASE-055 (W-83 — T-03, IN-20/H-21) API-platform domain errors. Codes are
 * stable API contracts (ERROR_MODEL §4) — the HTTP layer maps each to its
 * status; A7-sensitive not-founds render identically for unknown-vs-foreign
 * ids (no existence disclosure). INV-040 is the phase's only reserved id —
 * this module NEVER posts (ledger-free by design, red line §6.3).
 */

export class ApiKeyNotFoundError extends DomainError {
  constructor(id: string) {
    // A7 discipline: identical wording for unknown vs foreign ids.
    super("API_KEY_NOT_FOUND", `api key ${id} does not exist in this tenant`);
  }
}

/** The generic credential refusal — no existence disclosure at the
 * credential plane (the A7 discipline; unknown and foreign keys render
 * identically). */
export class ApiKeyInvalidError extends DomainError {
  constructor() {
    super("API_KEY_INVALID", "the presented api key is invalid");
  }
}

export class ApiKeyRevokedError extends DomainError {
  constructor(id: string) {
    super("API_KEY_REVOKED", `api key ${id} is revoked — the credential is refused`, { id });
  }
}

export class ApiKeyExpiredError extends DomainError {
  constructor(id: string, expiredAt: string) {
    super("API_KEY_EXPIRED", `api key ${id} expired at ${expiredAt} — the credential is refused`, {
      id,
      expiredAt,
    });
  }
}

export class ApiKeyRotationPairError extends DomainError {
  constructor(id: string) {
    super(
      "API_KEY_ROTATION_PAIR_INVALID",
      `api key ${id} is not in the rotation-pair shape (a rotated key is REVOKED with its successor linked in the SAME transaction)`,
      { id },
    );
  }
}

export class ApiScopeUnknownError extends DomainError {
  constructor(scope: string) {
    super(
      "API_SCOPE_UNKNOWN",
      `scope ${scope} is not in the permissions matrix — a key can never hold a scope outside it (INV-040's scope floor)`,
      { scope },
    );
  }
}

export class ApiScopePrivilegeFloorError extends DomainError {
  constructor(details: { scope: string }) {
    super(
      "API_SCOPE_PRIVILEGE_FLOOR",
      `scope ${details.scope} exceeds the issuing principal's own permissions — a key can never hold a scope its issuer lacks`,
      details,
    );
  }
}

export class ApiKeyScopesRequiredError extends DomainError {
  constructor() {
    super("API_KEY_SCOPES_REQUIRED", "an api key must carry at least one scope");
  }
}

export class ApiKeyNameRequiredError extends DomainError {
  constructor() {
    super("API_KEY_NAME_REQUIRED", "an api key must carry a display name");
  }
}
