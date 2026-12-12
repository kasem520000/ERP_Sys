import { DomainError } from "@erp/domain-core";

/**
 * PHASE-060 (W-186 — T-13, D-14, dated 2026-12-12): the customer-portal
 * domain errors. Codes are stable API contracts (ERROR_MODEL §4) — the
 * HTTP layer maps each to its status; A7-sensitive refusals render
 * identically for unknown-vs-foreign values (no existence oracle — the
 * purchasing P-05 class, the 058 SCIM credential plane's own discipline).
 *
 * THE ISOLATION LAW (D-14): the portal session is a SCOPED token plane —
 * NEVER a staff session, NEVER identity-inheritance. The credential-plane
 * refusals (the login + the session) render the SAME 401 shape for every
 * failure class (unknown token, malformed token, suspended account,
 * tampered/expired session) — the suspended account NEVER learns it was
 * suspended from the response (the staff console reads the ladder, not
 * the login oracle).
 */

// -- credential plane (the shape-uniform 401 family) --------------------------

/**
 * The LOGIN refusal — shape-uniform by construction: an unknown token,
 * a malformed token, and a SUSPENDED account render the IDENTICAL typed
 * rejection (the 0058 agency-callback discipline; the definer probe
 * never returns suspended rows, so the login cannot disclose the
 * difference even by timing side channels — one lookup, one verdict).
 */
export class PortalLoginInvalidError extends DomainError {
  constructor() {
    super(
      "PORTAL_LOGIN_INVALID",
      "the portal login token is invalid, expired, or suspended",
    );
  }
}

/**
 * The SESSION refusal — shape-uniform: a missing presentation, a
 * malformed token, a tampered signature, and an expired window render
 * the IDENTICAL typed rejection (the SCIM bearer class; the stateless
 * HMAC carries no revocation list — the 12h window + the account's
 * status re-check at EVERY resolution is the revocation floor).
 */
export class PortalSessionInvalidError extends DomainError {
  constructor() {
    super(
      "PORTAL_SESSION_INVALID",
      "the portal session token is missing, invalid, or expired",
    );
  }
}

// -- register plane (the admin console) ---------------------------------------

/** Unknown or foreign portal-account id (A7: no existence disclosure). */
export class PortalAccountNotFoundError extends DomainError {
  constructor(id: string) {
    super("PORTAL_ACCOUNT_NOT_FOUND", `portal account ${id} does not exist in this tenant`);
  }
}

/**
 * Account-level input validation (the invite shapes: the display-name
 * length, the email shape, the locale enum, the partner/contact
 * existence, the per-(partner,email) uniqueness) — the 422 class.
 */
export class PortalAccountInvalidError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("PORTAL_ACCOUNT_INVALID", message, details);
  }
}

/**
 * The status-ladder law (the 0205 §1 floors' service mirror): the
 * transitions run INVITED → ACTIVE → SUSPENDED with the documented
 * re-activation (SUSPENDED → ACTIVE); no transition ever re-enters
 * INVITED (the invite is minted ONCE — a fresh credential is a
 * rotation, never a status move); the suspended account's login stays
 * refused until the re-activation.
 */
export class PortalAccountStateError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("PORTAL_ACCOUNT_STATE", message, details);
  }
}

// -- dispute plane --------------------------------------------------------------

/**
 * The dispute submission's validation floors (the 059 submission class):
 * the honeypot trip is the bot's own typed refusal (never a DB row),
 * the message body + the invoice reference shapes are the 422 class.
 * The per-account limiter (5/hour) throws the identity plane's own
 * RateLimitedError — never a distinct code (the A7 floor).
 */
export class PortalDisputeInvalidError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("PORTAL_DISPUTE_INVALID", message, details);
  }
}
