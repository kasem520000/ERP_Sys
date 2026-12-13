import { DomainError } from "@erp/domain-core";

/**
 * PHASE-061 (W-199 — T-07, D-07) the external-POS token plane's domain
 * errors. Codes are stable API contracts (ERROR_MODEL §4) — the HTTP
 * layer maps each to its status; A7-sensitive not-founds render
 * identically for unknown-vs-foreign ids (no existence disclosure).
 * The credential-plane refusals mirror the 055 api-keys family
 * verbatim (the ApiKey*Error shape — the same classes, the POS plane's
 * own codes).
 *
 * THE RED LINE: this module NEVER posts (ledger-free by design — the
 * tokens gate, they never journal; the 055 INV-040 note's own class).
 */

export class PosTokenNotFoundError extends DomainError {
  constructor(id: string) {
    // A7 discipline: identical wording for unknown vs foreign ids.
    super("POS_TOKEN_NOT_FOUND", `pos token ${id} does not exist in this tenant`);
  }
}

/** The generic credential refusal — no existence disclosure at the
 * credential plane (the A7 discipline; unknown and foreign tokens
 * render identically — the ApiKeyInvalidError class verbatim). */
export class PosTokenInvalidError extends DomainError {
  constructor() {
    super("POS_TOKEN_INVALID", "the presented pos token is invalid");
  }
}

/** The push endpoint's presentation refusal — no token on the request. */
export class PosTokenRequiredError extends DomainError {
  constructor() {
    super(
      "POS_TOKEN_REQUIRED",
      "the external pos order push requires a token (Authorization: Bearer pos_live_…)",
    );
  }
}

/** The revocation floor — a revoked token never resolves active again
 * (frozen evidence — the ApiKeyRevokedError class verbatim). */
export class PosTokenRevokedError extends DomainError {
  constructor(id: string) {
    super("POS_TOKEN_REVOKED", `pos token ${id} is revoked — the credential is refused`, { id });
  }
}

/** The expiry floor — a lapsed token refuses typed at every later
 * resolution (EXPIRED is the runtime reading of a lapsed expires_at —
 * the 0214 register's own ladder). */
export class PosTokenExpiredError extends DomainError {
  constructor(id: string, expiredAt: string) {
    super("POS_TOKEN_EXPIRED", `pos token ${id} expired at ${expiredAt} — the credential is refused`, {
      id,
      expiredAt,
    });
  }
}

/** The scope enforcement floor — the route's required scope is named in
 * the payload (the ApiKeyScopeRequiredError class verbatim; the scope
 * vocabulary is the 0214 register's seeded set: orders:push |
 * catalog:read). */
export class PosTokenScopeRequiredError extends DomainError {
  constructor(tokenId: string, requiredScope: string) {
    super(
      "POS_TOKEN_SCOPE_REQUIRED",
      `this route requires the scope ${requiredScope} — the presented token does not carry it`,
      { tokenId, requiredScope },
    );
  }
}

/** The per-token rate-limit floor (D-07 — the numeric window the 0214
 * column carries): the 429 typed envelope with the window-reset
 * semantics — the retryAfterSeconds carried in the details AND as the
 * property (the Retry-After header rides the error filter's
 * retryAfterOf mapping — the ApiKeyRateLimitedError precedent). */
export class PosTokenRateLimitedError extends DomainError {
  constructor(
    readonly tokenId: string,
    readonly retryAfterSeconds: number,
  ) {
    super(
      "POS_TOKEN_RATE_LIMITED",
      `the presented pos token exceeded its per-minute rate limit — retry after ${retryAfterSeconds} seconds`,
      { tokenId, retryAfterSeconds },
    );
  }
}

// -- the token-admin validation floors (the 055 shape family) ----------------

export class PosTokenNameRequiredError extends DomainError {
  constructor() {
    super("POS_TOKEN_NAME_REQUIRED", "the token name is required");
  }
}

export class PosTokenScopesRequiredError extends DomainError {
  constructor() {
    super("POS_TOKEN_SCOPES_REQUIRED", "at least one scope is required");
  }
}

/** The seeded-vocabulary floor (the 0214 header's own letter: "the scope
 * set (matrix keys — orders:push | catalog:read, validated at the
 * service against the seeded vocabulary)") — an unknown scope refuses
 * typed, never a silent drop. */
export class PosTokenScopeUnknownError extends DomainError {
  constructor(scope: string) {
    super(
      "POS_TOKEN_SCOPE_UNKNOWN",
      `the scope ${scope} is not part of the pos token vocabulary (orders:push | catalog:read)`,
      { scope },
    );
  }
}

/** The rotation pair law (D-07: the rotation issues the successor +
 * revokes the old in ONE act) — a non-ACTIVE token never rotates (the
 * ApiKeyRotationPairError class verbatim). */
export class PosTokenRotationPairError extends DomainError {
  constructor(id: string) {
    super("POS_TOKEN_ROTATION_PAIR", `pos token ${id} is not active — rotation refused`, { id });
  }
}

// -- the external order-push payload contract's typed refusals ----------------

/** The terminal-ref resolution floor — the external system's configured
 * terminal ref (the terminal CODE) resolves to exactly one terminal;
 * unknown/foreign/inactive render IDENTICALLY (the A7 no-existence
 * oracle — never a probe surface). */
export class PosExternalTerminalUnknownError extends DomainError {
  constructor(terminalRef: string) {
    super(
      "POS_EXTERNAL_TERMINAL_UNKNOWN",
      `the terminal ${terminalRef} does not resolve to an active terminal in this tenant`,
      { terminalRef },
    );
  }
}

/** The customer-ref resolution floor (the same A7 class — the payload's
 * optional customer CODE resolves through the partner register). */
export class PosExternalCustomerUnknownError extends DomainError {
  constructor(customerRef: string) {
    super(
      "POS_EXTERNAL_CUSTOMER_UNKNOWN",
      `the customer ${customerRef} does not resolve to a partner in this tenant`,
      { customerRef },
    );
  }
}

/** The barcode resolution floor (D-07: "items/barcodes/qty/prices OR
 * the resolved item refs") — a barcode that resolves to no item refuses
 * typed with the barcode named (never a silent line drop). */
export class PosExternalBarcodeUnknownError extends DomainError {
  constructor(barcode: string) {
    super("POS_EXTERNAL_BARCODE_UNKNOWN", `the barcode ${barcode} does not resolve to an item`, {
      barcode,
    });
  }
}

/** The order-payload shape floor — the lines/payments/receipt-number
 * contract (the PosTenderInvalidError class's own 422 family). */
export class PosExternalOrderInvalidError extends DomainError {
  constructor(reason: string) {
    super("POS_EXTERNAL_ORDER_INVALID", reason);
  }
}
