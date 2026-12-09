import { DomainError } from "@erp/domain-core";

/**
 * PHASE-058 (W-146 — T-13b, CR-46 L1-13/L1-17/L1-19, dated 2026-12-09)
 * v3.1-register domain errors. Codes are stable API contracts (ERROR_MODEL
 * §4) — the HTTP layer maps each to its status; A7-sensitive not-founds
 * render identically for unknown-vs-foreign ids (no existence disclosure).
 * The family follows the D-18 settled reading: the signing-authority
 * matrix (the consolidated role × document type × ceiling surface, the
 * L1-13 residual), the board-resolutions register (L1-17), and the
 * contractual-compliance register (L1-19) — consolidated into this phase
 * by the v3.1/CR-46 scope extension.
 *
 * This module NEVER posts (ledger-free by design — the registers gate and
 * record governance evidence, they never journal; the red line §6.3).
 */

// -- the signing-authority matrix (L1-13) --------------------------------

export class AuthorityRuleNotFoundError extends DomainError {
  constructor(id: string) {
    // A7 discipline: identical wording for unknown vs foreign ids.
    super("AUTHORITY_RULE_NOT_FOUND", `signing-authority rule ${id} does not exist in this tenant`);
  }
}

/** The role/document shapes (the lowercase identifier shapes the 0186
 * CHECKs pin — the service's typed face). */
export class AuthorityShapeInvalidError extends DomainError {
  constructor(field: string, value: string) {
    super(
      "AUTHORITY_SHAPE_INVALID",
      `the authority rule's ${field} ${value} must be a lowercase identifier (letters, digits, underscores; 2..64)`,
      { field, value },
    );
  }
}

/** The effective window floor: effective_to >= effective_from. */
export class AuthorityWindowInvalidError extends DomainError {
  constructor() {
    super(
      "AUTHORITY_WINDOW_INVALID",
      "the authority window must be an ordered date pair (effective_to >= effective_from)",
    );
  }
}

/** The ceiling floor (numeric >= 0 — the wire-string money class). */
export class AuthorityCeilingInvalidError extends DomainError {
  constructor(ceiling: string) {
    super(
      "AUTHORITY_CEILING_INVALID",
      `the amount ceiling ${ceiling} must be a non-negative decimal amount`,
      { ceiling },
    );
  }
}

/** THE DELEGATION FLOOR (the time-boxed delegation of authority): the
 * delegator + the delegatee are role keys, the scope is a document-type
 * key or '*', and the expiry is STRICTLY in the future (a
 * lapsed-on-arrival delegation is a fabricated authority). */
export class AuthorityDelegationInvalidError extends DomainError {
  constructor(reason: string) {
    super("AUTHORITY_DELEGATION_INVALID", `the delegation of authority is invalid: ${reason}`, {
      reason,
    });
  }
}

/**
 * THE TYPED REJECTION AT E-SIGNATURE TIME (D-17/D-18's own carrier — the
 * acceptance #8 law): a signature request outside the matrix is a typed
 * rejection — the readable explanation carries the role, the document
 * type, and the matrix's own coverage.
 */
export class AuthorityOutsideMatrixError extends DomainError {
  constructor(roleKey: string, documentType: string) {
    super(
      "AUTHORITY_OUTSIDE_MATRIX",
      `the signer's role ${roleKey} holds no active signing authority for the document type ${documentType} in this tenant's matrix — the signature request is outside the signing-authority matrix (L1-13)`,
      { roleKey, documentType },
    );
  }
}

// -- the board resolutions (L1-17) ----------------------------------------

export class ResolutionNotFoundError extends DomainError {
  constructor(id: string) {
    super("RESOLUTION_NOT_FOUND", `board resolution ${id} does not exist in this tenant`);
  }
}

/** The resolutions ladder: DRAFT → ADOPTED | RESIDED (the rescission
 * terminal); the illegal moves refuse typed with the readable ladder. */
export class ResolutionStatusTransitionError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "RESOLUTION_STATUS_TRANSITION_INVALID",
      `the resolution status ${from} cannot move to ${to} (the ladder: DRAFT → ADOPTED | RESIDED; ADOPTED → RESIDED)`,
      { from, to },
    );
  }
}

/** The effective-date floor: effective_date >= meeting_date (the 0186
 * CHECK's service face). */
export class ResolutionDatesInvalidError extends DomainError {
  constructor() {
    super(
      "RESOLUTION_DATES_INVALID",
      "the resolution's effective date must fall on or after the meeting date",
    );
  }
}

/** THE APPEND-ONLY AMENDMENT FLOOR: the amendment text is required — an
 * amendment ADDS its entry, never a silent rewrite. */
export class ResolutionAmendmentRequiredError extends DomainError {
  constructor() {
    super(
      "RESOLUTION_AMENDMENT_REQUIRED",
      "an amendment requires its recorded text (the history is append-only — an amendment adds its entry, never a rewrite)",
    );
  }
}

// -- the contract obligations (L1-19) --------------------------------------

export class ObligationNotFoundError extends DomainError {
  constructor(id: string) {
    super("OBLIGATION_NOT_FOUND", `contract obligation ${id} does not exist in this tenant`);
  }
}

/** The closed family catalog (SERVICE | PURCHASING | SUBCONTRACTOR —
 * the 038/048 families). */
export class ObligationFamilyInvalidError extends DomainError {
  constructor(family: string) {
    super(
      "OBLIGATION_FAMILY_INVALID",
      `the contract family ${family} is not in the closed catalog (SERVICE | PURCHASING | SUBCONTRACTOR)`,
      { family },
    );
  }
}

/**
 * THE DUE/RECURRENCE CLOSED SHAPE (the 0186 CHECK pins jsonb-object only
 * — the service seam is the typed validation): a ONE_OFF obligation
 * carries `{kind: 'ONE_OFF', due: date}`; a RECURRING obligation carries
 * `{kind: 'RECURRING', everyDays: 7..3650, next: date}` — the next due
 * axis the alert sweep reads.
 */
export class ObligationDueRuleInvalidError extends DomainError {
  constructor(reason: string) {
    super("OBLIGATION_DUE_RULE_INVALID", `the due rule is invalid: ${reason}`, { reason });
  }
}

/** The status ladder: ACTIVE → FULFILLED | BREACHED | TERMINATED |
 * EXPIRED — the honest terminals; every illegal move refuses typed. */
export class ObligationStatusTransitionError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "OBLIGATION_STATUS_TRANSITION_INVALID",
      `the obligation status ${from} cannot move to ${to} (the ladder: ACTIVE → FULFILLED | BREACHED | TERMINATED | EXPIRED)`,
      { from, to },
    );
  }
}

/** The penalty pair floor (exposure + currency together or neither —
 * the 0186 CHECK's service face). */
export class ObligationPenaltyInvalidError extends DomainError {
  constructor() {
    super(
      "OBLIGATION_PENALTY_INVALID",
      "the penalty exposure and its currency are a pair (both set or both absent)",
    );
  }
}
