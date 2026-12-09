import { DomainError } from "@erp/domain-core";

/**
 * PHASE-058 (W-143 — T-11, CR-28/G-06, dated 2026-12-09) risk-register
 * domain errors. Codes are stable API contracts (ERROR_MODEL §4) — the
 * HTTP layer maps each to its status; A7-sensitive not-founds render
 * identically for unknown-vs-foreign ids (no existence disclosure). The
 * family follows the D-14 settled reading: the corporate-risk catalog
 * (L1-18's own home since v3.1/CR-46) — likelihood × impact on the 1..5
 * axes, the treatment ladder, the review cycle with the due axis feeding
 * the audit program.
 *
 * This module NEVER posts (ledger-free by design — the risk register
 * records the corporate-risk catalog, it never journals; the red line
 * §6.3).
 */

export class RiskEntryNotFoundError extends DomainError {
  constructor(id: string) {
    // A7 discipline: identical wording for unknown vs foreign ids.
    super("RISK_ENTRY_NOT_FOUND", `risk register entry ${id} does not exist in this tenant`);
  }
}

/** The 1..5 axes floor (the DB CHECK's service face — likelihood and
 * impact are each bounded). */
export class RiskAxesInvalidError extends DomainError {
  constructor(likelihood: number, impact: number) {
    super(
      "RISK_AXES_INVALID",
      `the risk axes must each be between 1 and 5 (got likelihood ${likelihood}, impact ${impact})`,
      { likelihood, impact },
    );
  }
}

/** The treatment ladder (MITIGATE | ACCEPT | TRANSFER | AVOID). */
export class RiskTreatmentInvalidError extends DomainError {
  constructor(treatment: string) {
    super(
      "RISK_TREATMENT_INVALID",
      `the risk treatment ${treatment} is not in the closed ladder (MITIGATE | ACCEPT | TRANSFER | AVOID)`,
      { treatment },
    );
  }
}

/** The review-cycle floor (7..3650 days — the DB CHECK's service face). */
export class RiskCycleInvalidError extends DomainError {
  constructor(days: number) {
    super(
      "RISK_CYCLE_INVALID",
      `the review cycle must be between 7 and 3650 days (got ${days})`,
      { days },
    );
  }
}

/** The category floor (the dotted lowercase shape the DB CHECK pins). */
export class RiskCategoryInvalidError extends DomainError {
  constructor(category: string) {
    super(
      "RISK_CATEGORY_INVALID",
      `the risk category ${category} must be a lowercase identifier (letters, digits, underscores; 2..64)`,
      { category },
    );
  }
}

/**
 * THE STATUS LADDER: OPEN → MITIGATED | CLOSED, and MITIGATED → CLOSED —
 * every illegal move refuses typed (the register's own recorded trail is
 * the evidence; a re-open after MITIGATED is a new review, never a silent
 * flip).
 */
export class RiskStatusTransitionError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "RISK_STATUS_TRANSITION_INVALID",
      `the risk status ${from} cannot move to ${to} (the ladder: OPEN → MITIGATED | CLOSED; MITIGATED → CLOSED)`,
      { from, to },
    );
  }
}
