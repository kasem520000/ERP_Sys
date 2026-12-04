import { DomainError } from "@erp/domain-core";

/**
 * PHASE-037 · ZATCA Phase-1 domain errors. Codes are stable API contracts
 * (ERROR_MODEL §4); every guard here FAILS CLOSED — a compliance path
 * never degrades silently into an uncompliant document.
 */

/** The device row does not exist (A7-shaped: unknown vs foreign identical). */
export class ZatcaDeviceNotFoundError extends DomainError {
  constructor(id: string) {
    super("ZATCA_DEVICE_NOT_FOUND", `ZATCA device ${id} does not exist in this tenant`);
  }
}

/** INV-027: the chain walk broke (gap, tampered total/hash, or unknown digest version). */
export class ZatcaChainBrokenError extends DomainError {
  constructor(details: {
    deviceId: string;
    atIcv: number | null;
    reason: string;
    failures: readonly { icv: number | null; invoiceId: string; reason: string }[];
  }) {
    super(
      "ZATCA_CHAIN_BROKEN",
      `ZATCA chain verification failed on device ${details.deviceId} at ICV ${String(details.atIcv)}: ${details.reason}`,
      details,
    );
  }
}

/**
 * BR-060 (fail-closed): a KSA-VAT tenant cannot issue (post) or print a
 * SIMPLIFIED invoice without a QR payload. Zero residue — the guard runs
 * before any write/print side effect.
 */
export class ZatcaQrPayloadRequiredError extends DomainError {
  constructor(details: { invoiceId: string; surface: "post" | "print"; classification: string }) {
    super(
      "ZATCA_QR_PAYLOAD_REQUIRED",
      `BR-060: a ${details.classification} invoice (${details.invoiceId}) cannot be ${details.surface === "post" ? "issued" : "printed"} without a ZATCA QR payload — the KSA-VAT fail-closed guard rejected the operation`,
      details,
    );
  }
}

/**
 * BR-061 (honest vocabulary): the Phase-2 surface (clearance/reporting,
 * CSID lifecycle, UBL 2.1, XAdES) is explicitly NOT IMPLEMENTED — any
 * attempt to reach it gets this typed rejection, never a fake success.
 */
export class ZatcaPhase2NotImplementedError extends DomainError {
  constructor(operation: string) {
    super(
      "ZATCA_PHASE2_NOT_IMPLEMENTED",
      `${operation} is ZATCA Phase-2 (clearance/reporting) and is NOT IMPLEMENTED — staged for PHASE-054 (CSID + UBL 2.1 + XAdES); Phase-1 generation does not claim it (BR-061)`,
      { operation, phase: "054" },
    );
  }
}

/** The classification value is not the documented enum. */
export class ZatcaClassificationInvalidError extends DomainError {
  constructor(classification: string) {
    super(
      "ZATCA_CLASSIFICATION_INVALID",
      `invoice classification "${classification}" is not one of STANDARD|SIMPLIFIED`,
      { classification },
    );
  }
}

/** The backfill found an invoice it cannot stamp (missing posted_at, etc.). */
export class ZatcaBackfillStateError extends DomainError {
  constructor(message: string) {
    super("ZATCA_BACKFILL_STATE_INVALID", message);
  }
}

/**
 * PHASE-054 (W-75 — T-10, D-14): the UBL 2.1 generation's own shape
 * floors — only a POSTED, STAMPED (an enrolled device's Phase-1 chain
 * columns), STANDARD-classification invoice generates; the seller's SA
 * VAT registration must resolve (the same BR-060 honesty: an
 * authority-bound document never carries a guessed identification);
 * the SIMPLIFIED reporting profile refuses typed until W-77's
 * reporting flow.
 */
export class UblGenerationInvalidError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("UBL_GENERATION_INVALID", message, details);
  }
}

/**
 * PHASE-054 (W-76 — T-11, D-14): the CSID lifecycle's own floors — the
 * shape floors (the serial/PEM/window laws) + the ladder refusals (only
 * an ENROLLING row activates; only an ACTIVE row revokes) + the
 * not-found (A7: unknown == foreign, typed identically).
 */
export class CsidStateError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("ZATCA_CSID_STATE_INVALID", message, details);
  }
}

/**
 * PHASE-054 (W-77 — T-12, D-14): THE GATE — the clearance/reporting
 * client's explicit UNVERIFIED refusal naming the unmet gate items (the
 * GATE-1…GATE-4 checklist carried verbatim from the Phase-1 stub's own
 * record — RISK-005/DR-001 OPEN). The live wire call is NEVER attempted
 * while the regime stays unverified: never a partial submission, never a
 * guessed wire format, never a fabricated acceptance.
 */
export class ZatcaRegimeUnverifiedError extends DomainError {
  constructor(details: { unmetGateItems: readonly string[]; mode: string }) {
    super(
      "ZATCA_REGIME_UNVERIFIED",
      `the ZATCA-2 ${details.mode} call is refused: the regime's verification gate is NOT passed — the unmet items are ${details.unmetGateItems.join("; ")} (RISK-005; DR-001 OPEN — the live wire never fires, never a partial submission)`,
      { unmetGateItems: details.unmetGateItems, mode: details.mode },
    );
  }
}

/**
 * PHASE-054 (W-77 — T-12, D-14): the clearance/reporting pipeline's own
 * floors — the shape floors (the environment enum · the submission_no
 * derivation) + the ladder refusals (only a REJECTED row chains a
 * resubmission via retry_of; a live row never re-submits; a REJECTED row
 * is terminal for its row) + the hardened PIH/ICV counters (the one-live
 * law + the idempotent counter law — a FAILED row is RE-DRIVEN on the
 * SAME row, the counter never consumed twice) + the CSID enrollment
 * floor (the flag AND the state, both required) + the not-found (A7:
 * unknown == foreign, typed identically).
 */
export class ZatcaSubmissionStateError extends DomainError {
  constructor(message: string, details?: Readonly<Record<string, unknown>>) {
    super("ZATCA_SUBMISSION_STATE_INVALID", message, details);
  }
}
