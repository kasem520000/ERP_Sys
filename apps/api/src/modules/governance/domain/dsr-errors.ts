import { DomainError } from "@erp/domain-core";

/**
 * PHASE-058 (W-140 — T-08, CR-28/G-01, dated 2026-12-09) DSR domain errors.
 * Codes are stable API contracts (ERROR_MODEL §4) — the HTTP layer maps
 * each to its status; A7-sensitive not-founds render identically for
 * unknown-vs-foreign ids (no existence disclosure). The family follows
 * the D-11 settled reading: intake → verification → fulfillment (access
 * export / erase / portability / rectification) with SLA clocks and the
 * full audit trail; THE ERASE FULFILLMENT IS ANONYMIZATION, NEVER
 * DELETION — INV-042's own letter (the postings + the balances survive,
 * the PII scrubs; a legal-held subject is untouched and the block is
 * recorded).
 *
 * This module NEVER posts (ledger-free by design — the DSR register gates
 * and records privacy actions, it never journals; the red line §6.3).
 */

export class DsrNotFoundError extends DomainError {
  constructor(id: string) {
    // A7 discipline: identical wording for unknown vs foreign ids.
    super("DSR_NOT_FOUND", `data subject request ${id} does not exist in this tenant`);
  }
}

/**
 * The subject-resolution floor: the polymorphic subject_ref must resolve
 * to a real row of the declared subject type in THIS tenant (A7 parity —
 * a foreign tenant's contact/employee never resolves; the USER subject
 * additionally requires a membership in this tenant — the register never
 * becomes a cross-tenant probe).
 */
export class DsrSubjectNotFoundError extends DomainError {
  constructor(subjectType: string, subjectRef: string) {
    super(
      "DSR_SUBJECT_NOT_FOUND",
      `the ${subjectType} subject ${subjectRef} does not exist in this tenant`,
    );
  }
}

/** The closed subject axis (PARTNER_CONTACT | EMPLOYEE | USER — the DB
 * CHECK's own service-side face). */
export class DsrSubjectTypeInvalidError extends DomainError {
  constructor(subjectType: string) {
    super(
      "DSR_SUBJECT_TYPE_INVALID",
      `the subject type ${subjectType} is not one of PARTNER_CONTACT | EMPLOYEE | USER`,
      { subjectType },
    );
  }
}

/** The closed request-type axis (ACCESS | ERASE | PORTABILITY |
 * RECTIFICATION — the DB CHECK's own service-side face). */
export class DsrRequestTypeInvalidError extends DomainError {
  constructor(requestType: string) {
    super(
      "DSR_REQUEST_TYPE_INVALID",
      `the request type ${requestType} is not one of ACCESS | ERASE | PORTABILITY | RECTIFICATION`,
      { requestType },
    );
  }
}

/**
 * The status ladder's typed refusal: INTAKE → VERIFIED → IN_PROGRESS →
 * FULFILLED | REJECTED | WITHDRAWN (never a silent skip — the ladder the
 * DB CHECK family pins; the readable error precedes the constraint).
 */
export class DsrStatusTransitionError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "DSR_STATUS_TRANSITION_INVALID",
      `a data subject request cannot move ${from} → ${to} (the ladder: INTAKE → VERIFIED → IN_PROGRESS → FULFILLED | REJECTED | WITHDRAWN; the terminals never re-open)`,
      { from, to },
    );
  }
}

/** The identity-verified floor: fulfillment requires verification (the
 * DB CHECK's own letter — the service renders the readable refusal). */
export class DsrIdentityNotVerifiedError extends DomainError {
  constructor() {
    super(
      "DSR_IDENTITY_NOT_VERIFIED",
      "the subject's identity must be verified before this request can be fulfilled",
    );
  }
}

/** The typed fulfillment floor: the fulfillment operation must match the
 * request's own type (an ACCESS request never fulfills through the erase
 * seam — the seam never guesses). */
export class DsrRequestTypeMismatchError extends DomainError {
  constructor(requestType: string, operation: string) {
    super(
      "DSR_REQUEST_TYPE_MISMATCH",
      `this fulfillment operation (${operation}) does not match the request's own type (${requestType})`,
      { requestType, operation },
    );
  }
}

/**
 * INV-042's supremacy at the DSR seam: a legal-held subject's erase is
 * BLOCKED and the block is recorded (the audit event + the register's
 * own notes) — the subject's rows stay untouched, never a silent skip.
 */
export class DsrLegalHoldError extends DomainError {
  constructor(subjectRef: string) {
    super(
      "DSR_LEGAL_HOLD",
      `the subject ${subjectRef} is under legal hold — the erase is blocked and the block is recorded (INV-042)`,
      { subjectRef },
    );
  }
}

/** The SLA window floor: the GDPR clock's own bounds (the documented
 * statutory default is 30 days; a tenant may tighten or extend within
 * 1–90 — never an invented default beyond the documented seed). */
export class DsrSlaInvalidError extends DomainError {
  constructor() {
    super(
      "DSR_SLA_INVALID",
      "the SLA window must be between 1 and 90 days (the GDPR Article 12 statutory default is 30)",
    );
  }
}

/** The reason floor: the honest terminals (REJECT · WITHDRAW) and the
 * legal-hold moves never land without their recorded reason. */
export class DsrReasonRequiredError extends DomainError {
  constructor(action: string) {
    super("DSR_REASON_REQUIRED", `a recorded reason is required to ${action}`, { action });
  }
}

/** The export deliverable's state floor: only a FULFILLED export request
 * (ACCESS/PORTABILITY) carries the artifact — the state conflict renders
 * typed, never a fabricated rebuild. */
export class DsrExportNotAvailableError extends DomainError {
  constructor() {
    super(
      "DSR_EXPORT_NOT_AVAILABLE",
      "this request carries no export artifact (it is not an export request, or it is not fulfilled yet)",
    );
  }
}

/** The rectification floor: the rectification fulfillment records what
 * was corrected and where (the owning modules' own edit surfaces do
 * the correction — the register records the evidence, never a second
 * write path). */
export class DsrRectificationDetailRequiredError extends DomainError {
  constructor() {
    super(
      "DSR_RECTIFICATION_DETAIL_REQUIRED",
      "the rectification fulfillment requires the recorded detail of what was corrected and where",
    );
  }
}

/** The terminal floor: a FULFILLED/REJECTED/WITHDRAWN request never
 * moves again (the frozen evidence law — the audit trail's own shape). */
export class DsrTerminalError extends DomainError {
  constructor(status: string) {
    super(
      "DSR_TERMINAL",
      `a ${status} data subject request is frozen evidence — it never moves again`,
      { status },
    );
  }
}
