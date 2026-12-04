import type { EInvoicingAdapter, SubmissionOutcome, SubmissionPayload } from "../../domain/adapter-port";

/**
 * PHASE-054 (W-78 — T-13, X-09/D-15): the Egypt ETA adapter in its
 * honest DOCUMENTED-STUB mode — the production wiring the pipeline's
 * gated client rides (the mirror of the ZATCA seam: the transport is
 * the versioned ADAPTER PORT, never a wire protocol).
 *
 * THE GATE DISCIPLINE (DR-003 — "Egypt ETA Scope at GA", status OPEN
 * with the DEFERRED recommendation; RISK-007): the evaluation pack
 * (official API documentation review + certificate-enrollment process
 * confirmation) could not run without external access, and the
 * no-fabrication hard rule (compliance-matrix README) forbids any
 * implementation against unverified official specifications. This stub
 * therefore REFUSES every live submission with the structured
 * UNVERIFIED outcome naming the unmet gate items — and NO ETA wire
 * format is encoded anywhere in this file (not even a "plausible"
 * one — NO-FABRICATION §4 rule 1, the fake-eta harness's own law).
 *
 * THE PROVIDER-SWAP LAW (D-15): `eta_submissions` mirrors the ZATCA
 * pipeline shape — activation is a CONSTRUCTOR SWAP at the client's
 * transport seam, never a pipeline rework. When the verification
 * protocol completes and DR-003 approves scope, a verified wire
 * adapter replaces this stub at the wiring site and flips
 * `regimeVerified` — the pipeline above the port is unchanged.
 */

/**
 * The unmet gate items every refusal names (DR-003's own checklist —
 * the evaluation-pack gates + the verification log's ETA rows; the
 * W-78 letter: "the documented stub refusing live submission until
 * the verification log's ETA rows turn VERIFIED, DR-003 standing").
 */
export const ETA_UNMET_GATE_ITEMS: readonly { item: string; status: "NOT_VERIFIED" }[] = [
  {
    item:
      "GATE-1 official ETA API documentation review archived (the evaluation pack — eg.md REQUIRES_VERIFICATION)",
    status: "NOT_VERIFIED",
  },
  {
    item:
      "GATE-2 certificate-enrollment process confirmation (the ETA portal taxpayer credentials — eg.md REQUIRES_VERIFICATION)",
    status: "NOT_VERIFIED",
  },
  {
    item:
      "GATE-3 the scope-approving decision record (DR-003 OPEN — the e-invoice vs e-receipt split stays decided by record, never by assumption)",
    status: "NOT_VERIFIED",
  },
  {
    item:
      "GATE-4 the verification log's ETA rows turned VERIFIED (compliance-matrix eg.md — every ETA row REQUIRES_VERIFICATION today)",
    status: "NOT_VERIFIED",
  },
];

/** The refusal outcome — the ONLY result submit() ever returns. */
export function etaStubRefusal(payload?: Partial<SubmissionPayload>): SubmissionOutcome {
  return {
    status: "FAILED",
    authorityReference: null,
    payloadDigest: null,
    error: {
      code: "UNVERIFIED_REGIME",
      adapterId: "eta",
      note: "the Egypt ETA adapter is the documented stub — live submission refuses until the verification log's ETA rows turn VERIFIED (DR-003 standing, the DEFERRED recommendation)",
      phase: "054",
      unmetGateItems: ETA_UNMET_GATE_ITEMS.map((gate) => gate.item),
      decisionRecord: "docs/decisions/compliance/DR-003-egypt-eta-scope.md (OPEN — recommendation DEFERRED)",
      countryCode: payload?.countryCode ?? null,
    },
  };
}

/**
 * The Egypt ETA production adapter — the declared-unverified stub.
 * `regimeVerified` stays FALSE: the RISK-005/007 gate binds every
 * submission path, and the pipeline's client reads THIS flag as the
 * gate's own state (never a guess).
 */
export class EtaStubAdapter implements EInvoicingAdapter {
  readonly id = "eta";
  readonly supportedCountries: readonly string[] = ["EG"];
  readonly regimeVerified = false;

  /**
   * ALWAYS the documented refusal. Never a wire call, never a guessed
   * format, never an acceptance claim — the honest stub until DR-003's
   * gates close (then: a TRANSPORT SWAP, never this file flipping).
   */
  async submit(payload: SubmissionPayload): Promise<SubmissionOutcome> {
    return etaStubRefusal(payload);
  }
}
