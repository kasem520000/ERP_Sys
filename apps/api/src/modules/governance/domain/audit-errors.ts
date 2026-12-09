import { DomainError } from "@erp/domain-core";

/**
 * PHASE-058 (W-143 — T-11, CR-28/G-05+G-06, dated 2026-12-09) internal-audit
 * domain errors. Codes are stable API contracts (ERROR_MODEL §4) — the HTTP
 * layer maps each to its status; A7-sensitive not-founds render identically
 * for unknown-vs-foreign ids (no existence disclosure). The family follows
 * the D-14 settled reading: ONE register with the kind discriminator
 * (PROGRAM | ENGAGEMENT | FINDING), the depth-ladder shape floor (an
 * ENGAGEMENT's parent is a PROGRAM; a FINDING's parent is an ENGAGEMENT),
 * the finding fields belong to FINDINGs only, and the ladders
 * (program_status · finding_status) refuse their illegal moves typed.
 *
 * This module NEVER posts (ledger-free by design — the audit register
 * records the internal-audit evidence, it never journals; the red line
 * §6.3).
 */

export class AuditRecordNotFoundError extends DomainError {
  constructor(id: string) {
    // A7 discipline: identical wording for unknown vs foreign ids.
    super("AUDIT_RECORD_NOT_FOUND", `internal audit record ${id} does not exist in this tenant`);
  }
}

/**
 * THE DEPTH-LADDER FLOOR (the kind ↔ parent shape law — the 0184 CHECK's
 * service face): a PROGRAM has no parent; an ENGAGEMENT's parent is a
 * PROGRAM; a FINDING's parent is an ENGAGEMENT. Anything else refuses
 * typed, never a silent re-parent.
 */
export class AuditParentInvalidError extends DomainError {
  constructor(kind: string, parentKind: string) {
    super(
      "AUDIT_PARENT_INVALID",
      `an ${kind} requires a parent of the right kind (got ${parentKind}) — the depth ladder: PROGRAM → ENGAGEMENT → FINDING`,
      { kind, parentKind },
    );
  }
}

/** The create's own kind floor (the closed discriminator catalog). */
export class AuditKindInvalidError extends DomainError {
  constructor(kind: string) {
    super(
      "AUDIT_KIND_INVALID",
      `the internal audit kind ${kind} is not in the closed catalog (PROGRAM | ENGAGEMENT | FINDING)`,
      { kind },
    );
  }
}

/**
 * THE FINDING-FIELDS SHAPE (the kind ↔ fields law): the severity and the
 * finding_status belong to FINDINGs only; the period window belongs to
 * PROGRAMs only.
 */
export class AuditFieldsShapeError extends DomainError {
  constructor(kind: string, field: string) {
    super(
      "AUDIT_FIELDS_SHAPE",
      `the ${field} field belongs to a different internal-audit kind than ${kind} (the kind ↔ fields shape floor)`,
      { kind, field },
    );
  }
}

/** The severity floor (LOW | MEDIUM | HIGH | CRITICAL — the DB CHECK's
 * service face). */
export class AuditSeverityInvalidError extends DomainError {
  constructor(severity: string) {
    super(
      "AUDIT_SEVERITY_INVALID",
      `the finding severity ${severity} is not in the closed ladder (LOW | MEDIUM | HIGH | CRITICAL)`,
      { severity },
    );
  }
}

/** The period floor: the annual program window must be an ordered pair. */
export class AuditPeriodInvalidError extends DomainError {
  constructor() {
    super(
      "AUDIT_PERIOD_INVALID",
      "the program period must be an ordered date pair (period_end >= period_start)",
    );
  }
}

/**
 * THE PROGRAM LADDER: PLANNED → ACTIVE → COMPLETED | CANCELLED — every
 * illegal move refuses typed with the readable explanation (the acceptance
 * #6 family's own discipline — never a silent flip).
 */
export class AuditProgramStatusError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "AUDIT_PROGRAM_STATUS_INVALID",
      `the program status ${from} cannot move to ${to} (the ladder: PLANNED → ACTIVE → COMPLETED | CANCELLED)`,
      { from, to },
    );
  }
}

/**
 * THE FINDING LADDER: OPEN → IN_PROGRESS → CLOSED — the honest terminal
 * stamps closed_at; every illegal move refuses typed.
 */
export class AuditFindingStatusError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "AUDIT_FINDING_STATUS_INVALID",
      `the finding status ${from} cannot move to ${to} (the ladder: OPEN → IN_PROGRESS → CLOSED)`,
      { from, to },
    );
  }
}
