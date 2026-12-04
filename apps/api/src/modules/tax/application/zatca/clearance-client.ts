import type { EInvoicingAdapter, SubmissionOutcome, SubmissionPayload } from "../../domain/adapter-port";
import { ZATCA_UNMET_GATE_ITEMS } from "../../adapters/zatca/zatca-stub";
import { ZatcaRegimeUnverifiedError } from "../../domain/zatca/zatca-errors";

/**
 * PHASE-054 (W-77 — T-12, X-08/D-14): THE ZATCA-2 CLEARANCE/REPORTING
 * CLIENT — the live-call boundary under THE GATE discipline:
 *
 * - THE GATE (RISK-005; the letter of the standing stub, DR-001 OPEN):
 *   the client REFUSES the live call with the explicit UNVERIFIED error
 *   naming the unmet gate items (GATE-1…GATE-4 — the checklist carried
 *   VERBATIM from the Phase-1 stub's own record: the pinned spec/SDK,
 *   the exercised sandbox, the sample-invoice validation, the legal
 *   review). While the transport's `regimeVerified` stays false the wire
 *   NEVER fires — never a partial submission, never a guessed wire
 *   format, never a fabricated acceptance.
 *
 * - THE TRANSPORT SEAM (the versioned port — E_INVOICING_ARCHITECTURE
 *   §1): the client speaks the ADAPTER PORT, never any authority wire
 *   protocol (NO-FABRICATION §4 rule 2). The production wiring rides the
 *   honest declared-unverified transport (the Phase-1 stub — its
 *   `regimeVerified` is the gate's own state); the fake-authority
 *   harness (tests/authorities/fake-zatca) rides the same seam with
 *   `regimeVerified` flipped to drive the outcome matrix. A future
 *   verified wire adapter is a TRANSPORT SWAP at this constructor —
 *   never a pipeline rework.
 *
 * - THE ZERO-RESIDUE LAW: the refusal is thrown BEFORE the pipeline
 *   persists anything (no submission row, no artifact, no PIH/ICV
 *   counter consumed) — the caller sees the typed gate state, and the
 *   document's own floors stay independent of the regime's verification
 *   state.
 */

/** The transport port the client drives (the adapter seam — see above). */
export type Zatca2Transport = EInvoicingAdapter;

/** The unmet gate items named in every refusal (GATE-1…GATE-4, verbatim). */
export const ZATCA2_UNMET_GATE_ITEMS: readonly string[] = ZATCA_UNMET_GATE_ITEMS.map(
  (gate) => gate.item,
);

export class ZatcaClearanceClient {
  constructor(private readonly transport: Zatca2Transport) {}

  /** The gate's own state — the transport's verified flag, never a guess. */
  get regimeVerified(): boolean {
    return this.transport.regimeVerified === true;
  }

  /**
   * The clearance/reporting call: REFUSES typed while the regime is
   * unverified (the explicit UNVERIFIED error naming the unmet items);
   * otherwise drives the transport port. The payload's document bag
   * carries the submission's own facts (the mode, the signed artifact's
   * digest, the certificate serial, the Phase-1 PIH/ICV stamps) — the
   * wire format is the transport's own concern, never fabricated here.
   */
  async submit(payload: SubmissionPayload): Promise<SubmissionOutcome> {
    if (this.transport.regimeVerified !== true) {
      throw new ZatcaRegimeUnverifiedError({
        unmetGateItems: ZATCA2_UNMET_GATE_ITEMS,
        mode: String(payload.document.mode ?? "clearance"),
      });
    }
    return this.transport.submit(payload);
  }
}
