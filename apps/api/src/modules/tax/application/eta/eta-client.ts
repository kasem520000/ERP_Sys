import type { EInvoicingAdapter, SubmissionPayload, SubmissionOutcome } from "../../domain/adapter-port";
import { ETA_UNMET_GATE_ITEMS } from "../../adapters/eta/eta-stub";
import { EtaRegimeUnverifiedError } from "../../domain/eta/eta-errors";

/**
 * PHASE-054 (W-78 — T-13, X-09/D-15): THE EGYPT ETA SUBMISSION CLIENT —
 * the live-call boundary under THE GATE discipline (the mirror of the
 * W-77 ZATCA-2 client — the provider-swap law's own seam):
 *
 * - THE GATE (DR-003 OPEN — the DEFERRED recommendation; RISK-007): the
 *   client REFUSES the live submission with the explicit UNVERIFIED
 *   error naming the unmet gate items (GATE-1…GATE-4 — the checklist
 *   carried VERBATIM from DR-003's own evaluation-pack letter: the API
 *   documentation review, the enrollment confirmation, the
 *   scope-approving record, the verification log's ETA rows). While the
 *   transport's `regimeVerified` stays false the wire NEVER fires —
 *   never a partial submission, never a guessed wire format, never a
 *   fabricated acceptance.
 *
 * - THE TRANSPORT SEAM (the versioned port — E_INVOICING_ARCHITECTURE
 *   §1): the client speaks the ADAPTER PORT, never any authority wire
 *   protocol (NO-FABRICATION §4 rule 2). The production wiring rides the
 *   honest declared-unverified transport (the documented stub — its
 *   `regimeVerified` is the gate's own state); the fake-eta harness
 *   (tests/authorities/fake-eta) rides the same seam with the flag
 *   flipped to drive the outcome matrix. A future verified wire adapter
 *   (after DR-003's gates close) is a TRANSPORT SWAP at this constructor
 *   — never a pipeline rework.
 *
 * - THE ZERO-RESIDUE LAW: the refusal is thrown BEFORE the pipeline
 *   persists anything (no submission row, no artifact) — the caller sees
 *   the typed gate state, and the document's own floors stay
 *   independent of the regime's verification state.
 */

/** The transport port the client drives (the adapter seam — see above). */
export type Eta2Transport = EInvoicingAdapter;

/** The unmet gate items named in every refusal (GATE-1…GATE-4, verbatim). */
export const ETA2_UNMET_GATE_ITEMS: readonly string[] = ETA_UNMET_GATE_ITEMS.map(
  (gate) => gate.item,
);

export class EtaSubmissionClient {
  constructor(private readonly transport: Eta2Transport) {}

  /** The gate's own state — the transport's verified flag, never a guess. */
  get regimeVerified(): boolean {
    return this.transport.regimeVerified === true;
  }

  /**
   * The submission call: REFUSES typed while the regime is unverified
   * (the explicit UNVERIFIED error naming the unmet items); otherwise
   * drives the transport port. The payload's document bag carries the
   * submission's own facts (the adapter-neutral document digest + the
   * tenant's EG registration) — the wire format is the transport's own
   * concern, never fabricated here.
   */
  async submit(payload: SubmissionPayload): Promise<SubmissionOutcome> {
    if (this.transport.regimeVerified !== true) {
      throw new EtaRegimeUnverifiedError({
        unmetGateItems: ETA2_UNMET_GATE_ITEMS,
      });
    }
    return this.transport.submit(payload);
  }
}
