import type {
  EInvoicingAdapter,
  SubmissionOutcome,
  SubmissionPayload,
} from "../../../apps/api/src/modules/tax/domain/adapter-port";

/**
 * PHASE-023 T9/T11 — the Egypt ETA evaluation-track fake (RISK-007):
 * the evaluation harness proving the PORT fits ETA-shaped flows WITHOUT
 * any implementation claim. DR-003 (Egypt ETA scope) ships as the DEFERRED
 * draft: e-invoice vs e-receipt scope is DECIDED BY RECORD before any
 * adapter work — this fake is the evaluation evidence pack's executable
 * artifact, and it stays in tests/ forever until that record approves an
 * adapter (integrations README §3.2 evaluation gate).
 *
 * Same port-only discipline as fake-zatca: NO ETA wire format is encoded —
 * not even "plausible" ones (NO-FABRICATION §4 rule 1).
 *
 * PHASE-054 (W-78 — T-13, X-09/D-15): the harness gains the SCRIPTING
 * SURFACE (the fake-zatca harness's own mirror — the outcome matrix the
 * eta_submissions pipeline's DB spec drives: accept / reject with codes /
 * timeout-then-accept / poison). The evaluation-track DEFAULT stands
 * verbatim: `regimeVerified` defaults FALSE and the unverified refusal is
 * the DR-003-shaped bag — no implementation claim is made anywhere.
 */
export class FakeEtaAuthority implements EInvoicingAdapter {
  readonly id = "fake-eta";
  readonly supportedCountries: readonly string[] = ["EG"];
  /** Evaluation harness: defaults unverified (the DR-003 gate); the DB
   * spec's verified arms flip this AFTER simulating a passed gate. */
  regimeVerified: boolean;

  private readonly scripts = new Map<string, FakeEtaScript>();
  private readonly timeoutsSeen = new Map<string, number>();
  private readonly submissionsSeen: string[] = [];
  private counter = 0;

  constructor(regimeVerified = false) {
    this.regimeVerified = regimeVerified;
  }

  /** Script a submission source id's behavior (deterministic per run). */
  script(sourceId: string, script: FakeEtaScript): this {
    this.scripts.set(sourceId, script);
    return this;
  }

  /** How many submit calls reached the fake (dedupe assertions). */
  get submitCallCount(): number {
    return this.submissionsSeen.length;
  }

  get submittedSourceIds(): readonly string[] {
    return [...this.submissionsSeen];
  }

  async submit(payload: SubmissionPayload): Promise<SubmissionOutcome> {
    this.submissionsSeen.push(payload.sourceId);
    // The evaluation track refuses like any UNVERIFIED regime — the
    // harness proves the REFUSAL path is the honest default for EG until
    // DR-003 approves scope + the verification gate passes.
    if (!this.regimeVerified) {
      return {
        status: "FAILED",
        authorityReference: null,
        payloadDigest: null,
        error: {
          code: "UNVERIFIED_REGIME",
          adapterId: "fake-eta",
          note: "Egypt ETA is the evaluation track — the adapter ships only after official API documentation review, enrollment confirmation, and an approving decision record (RISK-007; DR-003 draft)",
          decisionRecord: "docs/decisions/compliance/DR-003-egypt-eta-scope.md (DRAFT — recommendation DEFERRED)",
        },
      };
    }
    const script = this.scripts.get(payload.sourceId) ?? { behavior: "accept" };
    const timeoutMatch = /^timeout-then-accept:(\d+)$/.exec(script.behavior);
    if (timeoutMatch !== null) {
      const required = Number(timeoutMatch[1]);
      const seen = (this.timeoutsSeen.get(payload.sourceId) ?? 0) + 1;
      this.timeoutsSeen.set(payload.sourceId, seen);
      if (seen <= required) {
        return {
          status: "FAILED",
          authorityReference: null,
          payloadDigest: null,
          error: { code: "AUTHORITY_TIMEOUT", note: `simulated timeout ${seen}/${required}` },
        };
      }
      return this.accepted();
    }
    switch (script.behavior) {
      case "reject":
        return {
          status: "REJECTED",
          authorityReference: null,
          payloadDigest: null,
          error: {
            code: "AUTHORITY_REJECTED",
            reasonCodes: script.rejectionCodes ?? ["ETA-SAMPLE-REJECT-1"],
            note: "simulated rejection with reason codes (user action required)",
          },
        };
      case "poison":
        return {
          status: "FAILED",
          authorityReference: null,
          payloadDigest: null,
          error: { code: "AUTHORITY_TIMEOUT", note: "poison message: always times out" },
        };
      default:
        return this.accepted();
    }
  }

  private accepted(): SubmissionOutcome {
    this.counter += 1;
    const uuid = `FAKE-ETA-UUID-${String(this.counter).padStart(6, "0")}`;
    return {
      status: "ACCEPTED",
      authorityReference: uuid,
      payloadDigest: null,
      error: null,
    };
  }
}

/** A scripted, deterministic behavior per submission source id. */
export interface FakeEtaScript {
  /** "accept" | "reject" | "timeout-then-accept:<n>" | "poison" */
  readonly behavior: string;
  readonly rejectionCodes?: readonly string[];
}
