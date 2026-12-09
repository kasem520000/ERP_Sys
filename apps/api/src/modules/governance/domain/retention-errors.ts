import { DomainError } from "@erp/domain-core";

/**
 * PHASE-058 (W-142 — T-10, CR-28/G-03, dated 2026-12-09) retention
 * domain errors. Codes are stable API contracts (ERROR_MODEL §4) — the
 * HTTP layer maps each to its status; A7-sensitive not-founds render
 * identically for unknown-vs-foreign ids (no existence disclosure).
 * The family follows the D-13 settled reading: the retention law
 * (INV-042 — the phase's highest-consequence risk): the journal-bearing
 * classes are pinned to ANONYMIZE at the validation seam (a typed
 * rejection on PURGE), the legal-hold override blocks BOTH actions and
 * the block is recorded, and the automation is a dry-run-first sweep.
 *
 * This module NEVER posts (ledger-free by design — the retention
 * register gates and records erasure policy, it never journals; the
 * red line §6.3).
 */

export class RetentionPolicyNotFoundError extends DomainError {
  constructor(id: string) {
    // A7 discipline: identical wording for unknown vs foreign ids.
    super("RETENTION_POLICY_NOT_FOUND", `retention policy ${id} does not exist in this tenant`);
  }
}

/**
 * THE INV-042 VALIDATION SEAM: the journal-bearing classes are pinned to
 * ANONYMIZE — a PURGE policy on any shipped class refuses TYPED, never
 * a silent fallback (the phase doc §7's own mitigation: "retention
 * automation destroying financial truth" — the typed refusal is the
 * first floor, the anonymization-only implementation the second).
 */
export class RetentionActionInvalidError extends DomainError {
  constructor(entityClass: string, action: string) {
    super(
      "RETENTION_ACTION_INVALID",
      `the ${entityClass} retention class is journal-bearing — only ANONYMIZE is legal (PURGE would destroy financial truth — INV-042)`,
      { entityClass, action },
    );
  }
}

/** The closed class catalog's floor (the entity_class the service
 * validates against the retention-eligible classes). */
export class RetentionClassInvalidError extends DomainError {
  constructor(entityClass: string) {
    super(
      "RETENTION_CLASS_INVALID",
      `the retention class ${entityClass} is not in the closed catalog (partner_contact | employee)`,
      { entityClass },
    );
  }
}

/** The period floor (months, 1..1200 — the DB CHECK's service face). */
export class RetentionPeriodInvalidError extends DomainError {
  constructor() {
    super(
      "RETENTION_PERIOD_INVALID",
      "the retention period must be between 1 and 1200 months",
    );
  }
}

/**
 * The one-policy-per-class floor (the (tenant, entity_class) UNIQUE's
 * service-side face — the incumbent's own number rides the typed
 * refusal).
 */
export class RetentionPolicyExistsError extends DomainError {
  constructor(entityClass: string, policyNo: string) {
    super(
      "RETENTION_POLICY_EXISTS",
      `a policy for the ${entityClass} class already exists (${policyNo}) — one policy per class per tenant`,
      { entityClass, policyNo },
    );
  }
}

/**
 * THE LEGAL-HOLD OVERRIDE (INV-042's supremacy at the retention seam): a
 * held policy's execution is BLOCKED — both actions — and the block is
 * RECORDED (the retention.blocked audit event commits in its own UoW;
 * the typed refusal renders after — the recorded block survives it).
 */
export class RetentionLegalHoldError extends DomainError {
  constructor(policyNo: string) {
    super(
      "RETENTION_LEGAL_HOLD",
      `the retention policy ${policyNo} is under legal hold — the execution is blocked and the block is recorded (INV-042)`,
      { policyNo },
    );
  }
}

/** The reason floor: the legal-hold moves never land without their
 * recorded reason. */
export class RetentionReasonRequiredError extends DomainError {
  constructor(action: string) {
    super("RETENTION_REASON_REQUIRED", `a recorded reason is required to ${action}`, { action });
  }
}
