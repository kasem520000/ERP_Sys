import { DomainError } from "@erp/domain-core";

/**
 * PHASE-054 (W-78 — T-13, X-09/D-15): the Egypt ETA submission family —
 * the mirror of the ZATCA-2 typed family over the 0150 `eta_submissions`
 * register (the provider-swap law: the same pipeline shape, activation a
 * constructor swap never a rework). Codes are stable API contracts
 * (ERROR_MODEL §4); every guard FAILS CLOSED — a compliance path never
 * degrades silently into an uncompliant document.
 */

/**
 * THE GATE — the documented stub's explicit UNVERIFIED refusal naming
 * the unmet gate items (DR-003's own evaluation-pack checklist: the
 * official API documentation review, the certificate-enrollment
 * confirmation, the scope-approving decision record, the verification
 * log's ETA rows). The live submission is NEVER attempted while the
 * regime stays unverified: never a partial submission, never a guessed
 * wire format, never a fabricated acceptance — DR-003's DEFERRED
 * recommendation stands, and no ETA integration claim is made anywhere.
 */
export class EtaRegimeUnverifiedError extends DomainError {
  constructor(details: { unmetGateItems: readonly string[] }) {
    super(
      "ETA_REGIME_UNVERIFIED",
      `the Egypt ETA submission is refused: the regime's verification gate is NOT passed — the unmet items are ${details.unmetGateItems.join("; ")} (DR-003 OPEN — the DEFERRED recommendation stands; the live wire never fires, never a partial submission)`,
      { unmetGateItems: details.unmetGateItems },
    );
  }
}

/**
 * The pipeline's own floors — the document floor (only a POSTED invoice
 * with an issued number; the tenant's EG VAT registration must resolve
 * REGISTERED — an authority-bound document never carries a guessed
 * identification) + the ladder refusals (only a REJECTED row chains a
 * resubmission via retry_of; a live row never re-submits; a FAILED row
 * is RE-DRIVEN on the SAME row — the stored artifact retransmitted) +
 * the one-live law + the shape floors (the submission_no derivation) +
 * the not-found (A7: unknown == foreign, typed identically).
 */
export class EtaSubmissionStateError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("ETA_SUBMISSION_STATE_INVALID", message, details);
  }
}
