import { DomainError } from "@erp/domain-core";

/**
 * PHASE-058 (W-143 — T-11, CR-28/G-07, dated 2026-12-09) fraud-domain
 * errors. Codes are stable API contracts (ERROR_MODEL §4) — the HTTP layer
 * maps each to its status; A7-sensitive not-founds render identically for
 * unknown-vs-foreign ids (no existence disclosure). The family follows the
 * D-15 settled reading: THE DETERMINISTIC ENGINE ONLY (the 064 fence —
 * threshold + deviation-from-pattern heuristics over GL and user behavior;
 * no AI, no ML — the phase doc's own out-of-scope law), the params jsonb's
 * CLOSED shape validated at this seam, and the case queue's honest
 * terminal (the disposition is the case's own recorded end — no DELETE,
 * the 0184 grants' own law).
 *
 * This module NEVER posts (ledger-free by design — the engine reads the GL
 * and opens cases, it never journals; the red line §6.3).
 */

export class FraudRuleNotFoundError extends DomainError {
  constructor(id: string) {
    // A7 discipline: identical wording for unknown vs foreign ids.
    super("FRAUD_RULE_NOT_FOUND", `fraud rule ${id} does not exist in this tenant`);
  }
}

export class FraudCaseNotFoundError extends DomainError {
  constructor(id: string) {
    super("FRAUD_CASE_NOT_FOUND", `fraud case ${id} does not exist in this tenant`);
  }
}

/** The closed kind catalog (THRESHOLD | DEVIATION — the deterministic
 * pair; the 064 fence's own vocabulary). */
export class FraudRuleKindInvalidError extends DomainError {
  constructor(kind: string) {
    super(
      "FRAUD_RULE_KIND_INVALID",
      `the fraud rule kind ${kind} is not in the closed catalog (THRESHOLD | DEVIATION — deterministic only, no AI here)`,
      { kind },
    );
  }
}

/** The closed target catalog (GL | USER_BEHAVIOR). */
export class FraudRuleTargetInvalidError extends DomainError {
  constructor(target: string) {
    super(
      "FRAUD_RULE_TARGET_INVALID",
      `the fraud rule target ${target} is not in the closed catalog (GL | USER_BEHAVIOR)`,
      { target },
    );
  }
}

/**
 * THE PARAMS' CLOSED SHAPE (the 0184 CHECK pins jsonb-object only — this
 * seam is the typed validation): a THRESHOLD rule carries
 * `{ threshold: number > 0, windowHours?: 1..8760 }`; a DEVIATION rule
 * carries `{ windowHours: 1..8760, zScore: 0.1..10 }`. Anything else
 * refuses typed — never a silent default.
 */
export class FraudRuleParamsInvalidError extends DomainError {
  constructor(kind: string, reason: string) {
    super(
      "FRAUD_RULE_PARAMS_INVALID",
      `the ${kind} rule's params are invalid: ${reason}`,
      { kind, reason },
    );
  }
}

/** The schedule floor (the 5-field cron shape the DB CHECK pins). */
export class FraudRuleCronInvalidError extends DomainError {
  constructor(cron: string) {
    super(
      "FRAUD_RULE_CRON_INVALID",
      `the fraud rule schedule ${cron} is not a parsable 5-field cron expression`,
      { cron },
    );
  }
}

/** The severity floor (LOW | MEDIUM | HIGH | CRITICAL). */
export class FraudRuleSeverityInvalidError extends DomainError {
  constructor(severity: string) {
    super(
      "FRAUD_RULE_SEVERITY_INVALID",
      `the fraud severity ${severity} is not in the closed ladder (LOW | MEDIUM | HIGH | CRITICAL)`,
      { severity },
    );
  }
}

/**
 * THE CASE LADDER: OPEN → INVESTIGATING | DISPOSED · INVESTIGATING →
 * ESCALATED | DISPOSED · ESCALATED → DISPOSED — the investigation states
 * (the acceptance #6 law: the queue shows the states + the disposition);
 * every illegal move refuses typed.
 */
export class FraudCaseTransitionError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "FRAUD_CASE_TRANSITION_INVALID",
      `the fraud case status ${from} cannot move to ${to} (the ladder: OPEN → INVESTIGATING | DISPOSED; INVESTIGATING → ESCALATED | DISPOSED; ESCALATED → DISPOSED)`,
      { from, to },
    );
  }
}

/**
 * THE DISPOSITION FLOOR: the DISPOSED terminal requires its disposition
 * (SUBSTANTIATED | UNSUBSTANTIATED | POLICY_ACTION | ESCALATED_EXTERNAL) —
 * the honest terminal's own recorded verdict, never a silent close.
 */
export class FraudDispositionRequiredError extends DomainError {
  constructor() {
    super(
      "FRAUD_DISPOSITION_REQUIRED",
      "disposing a fraud case requires a disposition (SUBSTANTIATED | UNSUBSTANTIATED | POLICY_ACTION | ESCALATED_EXTERNAL)",
    );
  }
}

/** The disposition ladder itself. */
export class FraudDispositionInvalidError extends DomainError {
  constructor(disposition: string) {
    super(
      "FRAUD_DISPOSITION_INVALID",
      `the fraud case disposition ${disposition} is not in the closed ladder (SUBSTANTIATED | UNSUBSTANTIATED | POLICY_ACTION | ESCALATED_EXTERNAL)`,
      { disposition },
    );
  }
}

/** The case's own active-state floor: the assignment and the
 * investigation moves ride the ladder's own states. */
export class FraudCaseAssignedError extends DomainError {
  constructor(caseNo: string) {
    super(
      "FRAUD_CASE_ALREADY_ASSIGNED",
      `the fraud case ${caseNo} already carries an investigator (reassign through the same seam to move it)`,
      { caseNo },
    );
  }
}
