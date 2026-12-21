import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildRemeasurementJournalLines,
  computeContingentRemeasurement,
  ContingentConsiderationService,
  CONTINGENT_REMEASUREMENT_PNL_PURPOSE,
  CONTINGENT_REMEASURE_OPERATION_PREFIX,
  CONTINGENT_REMEASURE_SOURCE_TYPE,
  contingentRemeasureOperation,
} from "../application/contingent-consideration-service";
import { G85_PURPOSES } from "../application/combination-posting-service";
import {
  CombinationCurrencyUnsupportedError,
  CombinationNotFoundError,
  CombinationStatusInvalidError,
  ContingentConsiderationAbsentError,
  ContingentConsiderationAmountInvalidError,
  ContingentConsiderationDateInvalidError,
  ContingentConsiderationEquityClassError,
  ContingentConsiderationEvidenceRequiredError,
  ContingentConsiderationNoOpError,
} from "../domain/ifrs-errors";
import type { CombinationRow } from "../infrastructure/combination.store";
import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";

/**
 * PHASE-067 (W-305 — T-04, CR-43, L2-06/IFRS 3) ·
 * `contingent-consideration.spec` — THE CONTINGENT CONSIDERATION's unit
 * battery (the unit law: no DB, no Nest container — the
 * combination-posting.spec precedent: the store plane + the base-currency
 * reader faked, the service constructed direct with the audit + posting
 * mocks):
 *
 * - (i) THE PURE FOLD — the current carrying vs the new fair value:
 *   the INCREASE arm (the fair value up — the remeasurement LOSS
 *   charged) · the DECREASE arm (the GAIN credited) · the UNCHANGED arm
 *   (the no-op the service refuses);
 * - (ii) THE REMEASUREMENT LINE SHAPE — the run's own two legs (the
 *   liability leg on the G-85 set's OWN CONTINGENT_CONSIDERATION
 *   purpose, the P&L leg on the W-305 purpose; Σ DR == Σ CR EXACTLY —
 *   both legs the SAME |delta|);
 * - (iii) **THE EQUITY-REFUSAL PACK** — an equity-classified instrument
 *   NEVER remeasures (the IFRS 3.32 law — the typed refusal with ZERO
 *   engine calls, firing BEFORE the input floors so even a malformed
 *   attempt refuses on the law);
 * - (iv) **THE EVIDENCE-REQUIRED PACK** — no new fair value without its
 *   cited source (blank/over-long — the typed refusal, zero engine
 *   calls);
 * - (v) THE INPUT FLOORS — the canonical amount + the ISO measurement
 *   date + the absent instrument + the COMPLETED precondition + the
 *   base-currency law;
 * - (vi) THE NO-OP REFUSAL — a zero journal never posts;
 * - (vii) THE HAPPY PATH — the carrying fold the starting point, the
 *   single-use remeasure_1 key through the standing engine, the audit
 *   row, the result's own numbers;
 * - (viii) THE SECOND RUN — the remeasure_2 ladder (the grants
 *   release_{seq} pattern);
 * - (ix) THE SURFACE READS — the board + the instrument read (the
 *   REQUIRES_VERIFICATION posture on the unapproved arm) + the honest
 *   not-founds;
 * - (x) THE STANDING COUNT PIN (this wave's own site).
 */

// The mocked store plane (the combination-posting.spec shape): every
// function faked; the service's module-level import binds here.
vi.mock("../infrastructure/combination.store", () => ({
  insertCombination: vi.fn(),
  findCombinationByCode: vi.fn(),
  findCombinationById: vi.fn(),
  listCombinations: vi.fn(),
  updateCombination: vi.fn(),
  approveCombination: vi.fn(),
  retireCombination: vi.fn(),
  completeCombination: vi.fn(),
  groupEntityExists: vi.fn(),
  findGroupEntityById: vi.fn(),
  findOpenPeriodByDate: vi.fn(),
  insertPpaLine: vi.fn(),
  findPpaLineById: vi.fn(),
  listPpaLines: vi.fn(),
  listPpaLinesWithVerification: vi.fn(),
  findReversalForLine: vi.fn(),
  foldPpaTotals: vi.fn(),
  listContingentConsiderationBoard: vi.fn(),
  foldContingentCarrying: vi.fn(),
  listContingentRemeasurementRuns: vi.fn(),
}));

// The base-currency reader (the ambient-tenant probe — faked to the
// fixture tenant's own base, never a DB boot in the unit plane).
vi.mock("../../../infra/settings/setting-reader", () => ({
  ownTenantBaseCurrency: vi.fn().mockResolvedValue("SAR"),
}));

import * as store from "../infrastructure/combination.store";

const findCombinationByIdMock = vi.mocked(store.findCombinationById);
const foldContingentCarryingMock = vi.mocked(store.foldContingentCarrying);
const listContingentRemeasurementRunsMock = vi.mocked(store.listContingentRemeasurementRuns);
const listContingentConsiderationBoardMock = vi.mocked(store.listContingentConsiderationBoard);

const AUTHOR = "67050000-0000-4000-8000-0000000000aa";
const COMBINATION_ID = "67050000-0000-4000-8000-0000000000d1";
const JOURNAL_ID = "67050000-0000-4000-8000-0000000000j1";

/** The frozen seeded instrument (the W-304 db-spec golden's own contingent
 * arm re-seeded here: the acquisition-date fair value 500,000 classified
 * LIABILITY — the posted G-85 contingent leg). */
function combinationRow(overrides?: Partial<CombinationRow>): CombinationRow {
  return {
    id: COMBINATION_ID,
    code: "BC-2026-01",
    acquirerEntityId: "67050000-0000-4000-8000-0000000000c1",
    acquireeEntityId: "67050000-0000-4000-8000-0000000000c2",
    acquisitionDate: "2026-07-01",
    description: "the acquisition of the acquiree",
    cashConsideration: "8000000.0000",
    equityConsideration: "2000000.0000",
    otherConsideration: "0.0000",
    contingentConsiderationFv: "500000.0000",
    contingentClass: "LIABILITY",
    contingentEvidence: "the earn-out agreement §4.2",
    currencyCode: "SAR",
    nciPercentageAtAcquisition: null,
    goodwillMethod: null,
    sourceEvidence: "the SPA signed 2026-06-30",
    approvedBy: "67050000-0000-4000-8000-0000000000bb",
    approvedAt: "2026-07-02T00:00:00.000Z",
    journalId: JOURNAL_ID,
    goodwillRecordId: "67050000-0000-4000-8000-0000000000w1",
    status: "COMPLETED",
    createdBy: AUTHOR,
    version: 3,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
    ...overrides,
  };
}

/** The fresh service with the audit + posting mocks (the
 * direct-construction shape). */
function newService() {
  const audit = { record: vi.fn() };
  const post = vi.fn();
  return {
    audit,
    post,
    service: new ContingentConsiderationService(audit as never, { post } as never),
  };
}

/** The standing green-path mock posture: a COMPLETED liability-class
 * instrument + the un-remeasured carrying fold (500,000, zero runs). */
function greenPath(harness: ReturnType<typeof newService>) {
  findCombinationByIdMock.mockResolvedValue(combinationRow());
  foldContingentCarryingMock.mockResolvedValue({
    acquisitionDateFv: "500000.0000",
    currentCarrying: "500000.0000",
    runCount: 0,
  });
  listContingentRemeasurementRunsMock.mockResolvedValue([]);
  harness.post.mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000201" });
}

const REMEASURE_INPUT = {
  measurementDate: "2026-09-30",
  newFairValue: "650000.0000",
  evidence: "the earn-out revaluation study 2026-09",
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("PHASE-067 W-305 (i) — THE PURE FOLD (the carrying vs the new fair value)", () => {
  it("THE INCREASE ARM — the fair value up: the movement + the remeasurement LOSS charged to P&L", () => {
    const computation = computeContingentRemeasurement({
      currentCarrying: "500000.0000",
      newFairValue: "650000.0000",
    });
    expect(computation.previousCarrying).toBe("500000.0000");
    expect(computation.newFairValue).toBe("650000.0000");
    expect(computation.delta).toBe("150000.0000");
    expect(computation.direction).toBe("INCREASE");
    expect(computation.pnlEffect).toBe("LOSS");
    expect(computation.currentCarrying).toBe("650000.0000");
  });

  it("THE DECREASE ARM — the fair value down: the movement − the remeasurement GAIN credited", () => {
    const computation = computeContingentRemeasurement({
      currentCarrying: "500000.0000",
      newFairValue: "420000.0000",
    });
    expect(computation.delta).toBe("-80000.0000");
    expect(computation.direction).toBe("DECREASE");
    expect(computation.pnlEffect).toBe("GAIN");
    expect(computation.currentCarrying).toBe("420000.0000");
  });

  it("THE UNCHANGED ARM — the zero movement is the no-op arm (the service's own typed refusal)", () => {
    const computation = computeContingentRemeasurement({
      currentCarrying: "500000.0000",
      newFairValue: "500000.0000",
    });
    expect(computation.delta).toBe("0.0000");
    expect(computation.direction).toBe("UNCHANGED");
    expect(computation.pnlEffect).toBe("NONE");
  });

  it("the full-release arm — a settled-at-zero instrument folds the whole carrying down", () => {
    const computation = computeContingentRemeasurement({
      currentCarrying: "500000.0000",
      newFairValue: "0.0000",
    });
    expect(computation.delta).toBe("-500000.0000");
    expect(computation.direction).toBe("DECREASE");
    expect(computation.pnlEffect).toBe("GAIN");
  });
});

describe("PHASE-067 W-305 (ii) — THE REMEASUREMENT LINE SHAPE (the run's own two legs)", () => {
  it("THE INCREASE ARM — DR the P&L remeasurement loss / CR the contingent-consideration liability (the G-85 set's own purpose)", () => {
    const lines = buildRemeasurementJournalLines(
      { code: "BC-2026-01" },
      computeContingentRemeasurement({ currentCarrying: "500000.0000", newFairValue: "650000.0000" }),
    );
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      purpose: CONTINGENT_REMEASUREMENT_PNL_PURPOSE,
      direction: "DEBIT",
      amount: "150000.0000",
    });
    expect(lines[1]).toMatchObject({
      purpose: G85_PURPOSES.contingentConsideration,
      direction: "CREDIT",
      amount: "150000.0000",
    });
    // Σ DR == Σ CR EXACTLY (both legs the SAME |delta|)
    expect(lines[0]!.amount).toBe(lines[1]!.amount);
    // bilingual memos on every leg
    expect(lines[0]!.memo?.en).toContain("BC-2026-01");
    expect(lines[0]!.memo?.ar).toContain("BC-2026-01");
    expect(lines[1]!.memo?.ar).toContain("البدل المشروط");
  });

  it("THE DECREASE ARM — DR the liability / CR the P&L remeasurement gain", () => {
    const lines = buildRemeasurementJournalLines(
      { code: "BC-2026-01" },
      computeContingentRemeasurement({ currentCarrying: "500000.0000", newFairValue: "420000.0000" }),
    );
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      purpose: G85_PURPOSES.contingentConsideration,
      direction: "DEBIT",
      amount: "80000.0000",
    });
    expect(lines[1]).toMatchObject({
      purpose: CONTINGENT_REMEASUREMENT_PNL_PURPOSE,
      direction: "CREDIT",
      amount: "80000.0000",
    });
  });

  it("THE W-305 PURPOSE KEY — the P&L leg's own accounting class (the tenant's own mapping surface)", () => {
    expect(CONTINGENT_REMEASUREMENT_PNL_PURPOSE).toBe("CONTINGENT_REMEASUREMENT_PNL");
    // the source key's own shape band (the 0011 CHECKs honor both)
    expect(CONTINGENT_REMEASURE_SOURCE_TYPE).toBe("contingent_consideration");
    expect(contingentRemeasureOperation(1)).toBe("remeasure_1");
    expect(CONTINGENT_REMEASURE_OPERATION_PREFIX).toBe("remeasure_");
  });
});

describe("PHASE-067 W-305 (iii) — THE EQUITY-REFUSAL PACK (the IFRS 3.32 law)", () => {
  it("an equity-classified instrument NEVER remeasures — the typed refusal with ZERO engine calls", async () => {
    const harness = newService();
    findCombinationByIdMock.mockResolvedValue(
      combinationRow({ contingentClass: "EQUITY", contingentConsiderationFv: "300000.0000" }),
    );
    await expect(
      harness.service.remeasure(COMBINATION_ID, REMEASURE_INPUT, AUTHOR),
    ).rejects.toBeInstanceOf(ContingentConsiderationEquityClassError);
    const failure = new ContingentConsiderationEquityClassError({
      combinationId: COMBINATION_ID,
      code: "BC-2026-01",
    });
    expect(failure.message).toContain("NEVER remeasured");
    expect(failure.message).toContain("IFRS 3.32");
    expect(failure.message).toContain("لا يُعاد قياسه");
    // ZERO residue — the engine + the audit never fire
    expect(harness.post).not.toHaveBeenCalled();
    expect(harness.audit.record).not.toHaveBeenCalled();
  });

  it("the law fires BEFORE the input floors — even a malformed attempt on an equity-class instrument refuses on the law", async () => {
    const harness = newService();
    findCombinationByIdMock.mockResolvedValue(
      combinationRow({ contingentClass: "EQUITY", contingentConsiderationFv: "300000.0000" }),
    );
    await expect(
      harness.service.remeasure(
        COMBINATION_ID,
        { measurementDate: "not-a-date", newFairValue: "-1", evidence: "  " },
        AUTHOR,
      ),
    ).rejects.toBeInstanceOf(ContingentConsiderationEquityClassError);
    expect(harness.post).not.toHaveBeenCalled();
  });
});

describe("PHASE-067 W-305 (iv) — THE EVIDENCE-REQUIRED PACK (the D-05 law at the remeasurement plane)", () => {
  it("a blank citation refuses typed with ZERO engine calls", async () => {
    const harness = newService();
    greenPath(harness);
    await expect(
      harness.service.remeasure(COMBINATION_ID, { ...REMEASURE_INPUT, evidence: "   " }, AUTHOR),
    ).rejects.toBeInstanceOf(ContingentConsiderationEvidenceRequiredError);
    expect(harness.post).not.toHaveBeenCalled();
    expect(harness.audit.record).not.toHaveBeenCalled();
  });

  it("an over-long citation (over 2,000 characters) refuses typed", async () => {
    const harness = newService();
    greenPath(harness);
    await expect(
      harness.service.remeasure(
        COMBINATION_ID,
        { ...REMEASURE_INPUT, evidence: "x".repeat(2_001) },
        AUTHOR,
      ),
    ).rejects.toBeInstanceOf(ContingentConsiderationEvidenceRequiredError);
    expect(harness.post).not.toHaveBeenCalled();
  });
});

describe("PHASE-067 W-305 (v) — THE INPUT FLOORS + THE PRECONDITIONS", () => {
  it("a negative fair value refuses typed", async () => {
    const harness = newService();
    greenPath(harness);
    await expect(
      harness.service.remeasure(COMBINATION_ID, { ...REMEASURE_INPUT, newFairValue: "-1.0000" }, AUTHOR),
    ).rejects.toBeInstanceOf(ContingentConsiderationAmountInvalidError);
  });

  it("a five-decimal fair value refuses typed (numeric(19,4), never a JS float)", async () => {
    const harness = newService();
    greenPath(harness);
    await expect(
      harness.service.remeasure(COMBINATION_ID, { ...REMEASURE_INPUT, newFairValue: "1.00001" }, AUTHOR),
    ).rejects.toBeInstanceOf(ContingentConsiderationAmountInvalidError);
  });

  it("a non-ISO measurement date refuses typed", async () => {
    const harness = newService();
    greenPath(harness);
    await expect(
      harness.service.remeasure(COMBINATION_ID, { ...REMEASURE_INPUT, measurementDate: "2026/09/30" }, AUTHOR),
    ).rejects.toBeInstanceOf(ContingentConsiderationDateInvalidError);
  });

  it("an impossible calendar date refuses typed (the round-trip proof)", async () => {
    const harness = newService();
    greenPath(harness);
    await expect(
      harness.service.remeasure(COMBINATION_ID, { ...REMEASURE_INPUT, measurementDate: "2026-02-30" }, AUTHOR),
    ).rejects.toBeInstanceOf(ContingentConsiderationDateInvalidError);
  });

  it("an unposted combination refuses typed (the remeasurement adjusts the POSTED acquisition entry's contingent leg)", async () => {
    const harness = newService();
    findCombinationByIdMock.mockResolvedValue(combinationRow({ status: "APPROVED", journalId: null }));
    await expect(
      harness.service.remeasure(COMBINATION_ID, REMEASURE_INPUT, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationStatusInvalidError);
    expect(harness.post).not.toHaveBeenCalled();
  });

  it("a combination without a contingent consideration refuses typed (no instrument to remeasure)", async () => {
    const harness = newService();
    findCombinationByIdMock.mockResolvedValue(
      combinationRow({
        status: "COMPLETED",
        contingentConsiderationFv: "0.0000",
        contingentClass: null,
        contingentEvidence: null,
      }),
    );
    await expect(
      harness.service.remeasure(COMBINATION_ID, REMEASURE_INPUT, AUTHOR),
    ).rejects.toBeInstanceOf(ContingentConsiderationAbsentError);
  });

  it("the unknown combination is the honest not-found (A7 parity)", async () => {
    const harness = newService();
    findCombinationByIdMock.mockResolvedValue(undefined);
    await expect(
      harness.service.remeasure(COMBINATION_ID, REMEASURE_INPUT, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationNotFoundError);
  });

  it("THE BASE-CURRENCY LAW — a non-base instrument currency refuses typed (never a guessed rate)", async () => {
    const harness = newService();
    findCombinationByIdMock.mockResolvedValue(combinationRow({ currencyCode: "USD" }));
    await expect(
      harness.service.remeasure(COMBINATION_ID, REMEASURE_INPUT, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationCurrencyUnsupportedError);
    expect(harness.post).not.toHaveBeenCalled();
  });
});

describe("PHASE-067 W-305 (vi) — THE NO-OP REFUSAL (a zero journal never posts)", () => {
  it("a new fair value equal to the current carrying refuses typed with ZERO engine calls", async () => {
    const harness = newService();
    greenPath(harness);
    await expect(
      harness.service.remeasure(COMBINATION_ID, { ...REMEASURE_INPUT, newFairValue: "500000.0000" }, AUTHOR),
    ).rejects.toBeInstanceOf(ContingentConsiderationNoOpError);
    expect(harness.post).not.toHaveBeenCalled();
    expect(harness.audit.record).not.toHaveBeenCalled();
  });
});

describe("PHASE-067 W-305 (vii) — THE HAPPY PATH (the liability-class remeasurement through the standing engine)", () => {
  it("the run posts ONE journal: the carrying fold the starting point, the single-use remeasure_1 key, the audit row, the result's own numbers", async () => {
    const harness = newService();
    greenPath(harness);
    const result = await harness.service.remeasure(COMBINATION_ID, REMEASURE_INPUT, AUTHOR);
    // the computation's own numbers (the frozen instrument: 500,000 → 650,000)
    expect(result.computation.previousCarrying).toBe("500000.0000");
    expect(result.computation.newFairValue).toBe("650000.0000");
    expect(result.computation.delta).toBe("150000.0000");
    expect(result.computation.direction).toBe("INCREASE");
    expect(result.computation.pnlEffect).toBe("LOSS");
    expect(result.computation.currentCarrying).toBe("650000.0000");
    expect(result.seq).toBe(1);
    expect(result.journalEntryId).toBe(JOURNAL_ID);
    expect(result.entryNo).toBe("JE-2026-000201");
    // ONE journal per run through the standing engine — the source key's
    // own shape (the grants release_{seq} ladder)
    expect(harness.post).toHaveBeenCalledTimes(1);
    const spec = harness.post.mock.calls[0]![0] as {
      source: { docType: string; docId: string; operation: string };
      entryDate: string;
      reference: string;
      currency: string;
      lines: { purpose: string; direction: string; amount: string }[];
    };
    expect(spec.source).toEqual({
      docType: "contingent_consideration",
      docId: COMBINATION_ID,
      operation: "remeasure_1",
    });
    expect(spec.entryDate).toBe("2026-09-30");
    expect(spec.reference).toBe("BC-2026-01");
    expect(spec.currency).toBe("SAR");
    expect(spec.lines).toHaveLength(2);
    expect(spec.lines[0]).toMatchObject({
      purpose: "CONTINGENT_REMEASUREMENT_PNL",
      direction: "DEBIT",
      amount: "150000.0000",
    });
    expect(spec.lines[1]).toMatchObject({
      purpose: "CONTINGENT_CONSIDERATION",
      direction: "CREDIT",
      amount: "150000.0000",
    });
    // the cited evidence rides the journal's own narrative (the D-05
    // auditability trail)
    const description = (harness.post.mock.calls[0]![0] as { description: { en: string } })
      .description.en;
    expect(description).toContain("the earn-out revaluation study 2026-09");
    // the audit row (the run's own durable evidence trail)
    expect(harness.audit.record).toHaveBeenCalledTimes(1);
    const audit = harness.audit.record.mock.calls[0]![0] as {
      action: string;
      entityId: string;
      after: Record<string, unknown>;
    };
    expect(audit.action).toBe("ifrs.contingent_consideration_remeasured");
    expect(audit.entityId).toBe(COMBINATION_ID);
    expect(audit.after).toMatchObject({
      seq: 1,
      delta: "150000.0000",
      pnlEffect: "LOSS",
      currentCarrying: "650000.0000",
      evidence: "the earn-out revaluation study 2026-09",
    });
  });
});

describe("PHASE-067 W-305 (viii) — THE SECOND RUN (the remeasure_{seq} ladder)", () => {
  it("the next run posts on remeasure_2 — the carrying fold feeds the prior runs' netted figure", async () => {
    const harness = newService();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    foldContingentCarryingMock.mockResolvedValue({
      acquisitionDateFv: "500000.0000",
      currentCarrying: "650000.0000",
      runCount: 1,
    });
    harness.post.mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000202" });
    const result = await harness.service.remeasure(COMBINATION_ID, {
      measurementDate: "2026-12-31",
      newFairValue: "600000.0000",
      evidence: "the earn-out year-end study 2026-12",
    }, AUTHOR);
    expect(result.seq).toBe(2);
    expect(result.computation.previousCarrying).toBe("650000.0000");
    expect(result.computation.delta).toBe("-50000.0000");
    expect(result.computation.direction).toBe("DECREASE");
    expect(result.computation.pnlEffect).toBe("GAIN");
    const spec = harness.post.mock.calls[0]![0] as {
      source: { operation: string };
      lines: { purpose: string; direction: string; amount: string }[];
    };
    expect(spec.source.operation).toBe("remeasure_2");
    expect(spec.lines[0]).toMatchObject({
      purpose: "CONTINGENT_CONSIDERATION",
      direction: "DEBIT",
      amount: "50000.0000",
    });
    expect(spec.lines[1]).toMatchObject({
      purpose: "CONTINGENT_REMEASUREMENT_PNL",
      direction: "CREDIT",
      amount: "50000.0000",
    });
  });
});

describe("PHASE-067 W-305 (ix) — THE SURFACE READS (the register board + the instrument)", () => {
  it("the board reads the store's own register listing", async () => {
    const harness = newService();
    listContingentConsiderationBoardMock.mockResolvedValue([
      {
        combinationId: COMBINATION_ID,
        code: "BC-2026-01",
        acquisitionDate: "2026-07-01",
        status: "COMPLETED",
        contingentClass: "LIABILITY",
        currencyCode: "SAR",
        acquisitionDateFv: "500000.0000",
        contingentEvidence: "the earn-out agreement §4.2",
        currentCarrying: "650000.0000",
        runCount: 1,
        requiresVerification: false,
      },
    ]);
    const board = await harness.service.listContingentConsiderations();
    expect(board).toHaveLength(1);
    expect(board[0]).toMatchObject({
      code: "BC-2026-01",
      contingentClass: "LIABILITY",
      acquisitionDateFv: "500000.0000",
      currentCarrying: "650000.0000",
      runCount: 1,
      requiresVerification: false,
    });
  });

  it("the instrument read carries the fold + the runs + the REQUIRES_VERIFICATION posture (an unapproved combination floats)", async () => {
    const harness = newService();
    findCombinationByIdMock.mockResolvedValue(
      combinationRow({
        status: "DRAFT",
        approvedBy: null,
        approvedAt: null,
        journalId: null,
        goodwillRecordId: null,
      }),
    );
    foldContingentCarryingMock.mockResolvedValue({
      acquisitionDateFv: "500000.0000",
      currentCarrying: "500000.0000",
      runCount: 0,
    });
    listContingentRemeasurementRunsMock.mockResolvedValue([]);
    const instrument = await harness.service.contingentConsideration(COMBINATION_ID);
    expect(instrument).toMatchObject({
      combinationId: COMBINATION_ID,
      code: "BC-2026-01",
      contingentClass: "LIABILITY",
      acquisitionDateFv: "500000.0000",
      contingentEvidence: "the earn-out agreement §4.2",
      currentCarrying: "500000.0000",
      runCount: 0,
      requiresVerification: true,
    });
    expect(instrument.runs).toHaveLength(0);
  });

  it("the instrument read lists the posted runs over the engine's OWN journals", async () => {
    const harness = newService();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    foldContingentCarryingMock.mockResolvedValue({
      acquisitionDateFv: "500000.0000",
      currentCarrying: "600000.0000",
      runCount: 2,
    });
    listContingentRemeasurementRunsMock.mockResolvedValue([
      {
        entryId: "67050000-0000-4000-8000-0000000000r1",
        entryNo: "JE-2026-000201",
        entryDate: "2026-09-30",
        operation: "remeasure_1",
        movement: "150000.0000",
        description: "the run's narrative",
      },
      {
        entryId: "67050000-0000-4000-8000-0000000000r2",
        entryNo: "JE-2026-000202",
        entryDate: "2026-12-31",
        operation: "remeasure_2",
        movement: "-50000.0000",
        description: "the second run's narrative",
      },
    ]);
    const instrument = await harness.service.contingentConsideration(COMBINATION_ID);
    expect(instrument.runCount).toBe(2);
    expect(instrument.runs.map((run) => `${run.operation} ${run.movement}`)).toEqual([
      "remeasure_1 150000.0000",
      "remeasure_2 -50000.0000",
    ]);
  });

  it("the instrument read on a combination without a contingent consideration is the honest absent-instrument refusal", async () => {
    const harness = newService();
    findCombinationByIdMock.mockResolvedValue(
      combinationRow({ contingentConsiderationFv: "0.0000", contingentClass: null }),
    );
    await expect(harness.service.contingentConsideration(COMBINATION_ID)).rejects.toBeInstanceOf(
      ContingentConsiderationAbsentError,
    );
  });

  it("the instrument read on an unknown combination is the honest not-found (A7 parity)", async () => {
    const harness = newService();
    findCombinationByIdMock.mockResolvedValue(undefined);
    await expect(harness.service.contingentConsideration(COMBINATION_ID)).rejects.toBeInstanceOf(
      CombinationNotFoundError,
    );
  });
});

describe("PHASE-067 W-305 (x) — the standing count pin (the eleventh site — this wave's own)", () => {
  it("ROUTE_PERMISSIONS 1,917 → 1,920 (+3 — this wave's contingent-consideration family)", () => {
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the posted grid immutable, the unposted tail alone re-grids, the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-311 — T-10, dated 2026-12-20): 1,963 → 1,973 — the XBRL family's ten routes (the taxonomy mapping register's six [THE AUTHORING ACT — the statement line → taxonomy concept, ONE concept per line + THE MAPPING BOARD + the single row read + the DRAFT-only content correction + THE ACTIVE GATE + THE RETIRED TERMINAL] + THE TAGGED-FACT GENERATION RUN + THE RUN-HISTORY BOARD + the single run read on ifrs.xbrl.manage + THE EXPORT ACT [the D-09/BR-116 export-blocked law] on ifrs.xbrl.export + the family flag ifrs.structured_reporting) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-310 — T-09, dated 2026-12-20): 1,957 → 1,963 — the NCI family's six routes (THE OWNERSHIP FORMALIZATION ACT [the three 0264 §3 additive columns — the NCI percentage + the D-05 ownership evidence citation + the formalization date; the DR-006 complement law + the partial-goodwill consistency gate] + THE REVOKE ACT [the honest NULLs — never a fabricated zero] + THE OWNERSHIP BOARD + the single row read + THE NCI SHARE OF PROFIT AND EQUITY [the consolidated split over the 034 machinery's own folds, additive-only] + THE PARTIAL-GOODWILL CONSISTENCY BOARD on ifrs.nci.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-309 — T-08, dated 2026-12-20): 1,949 → 1,957 — the hyperinflation family's eight routes (the index-series register's five [THE AUTHORING ACT — the cited official designation D-08 + the cited official-statistics source D-05 · THE INDEX BOARD · the single series read · THE DESIGNATION ACT — the one-active-per-currency supersede ladder · the RETIRED terminal] + THE BOUNDED RESTATEMENT RUN ACT [the D-08/BR-115 designation gate + the G-88 net-monetary gain/loss posting through the engine] + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.hyperinflation.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-308 — T-07, dated 2026-12-20): 1,942 → 1,949 — the actuarial-assumptions family's seven routes (the versioned sourced register's three [THE AUTHORING ACT — every rate SOURCED, D-05 · THE VERSION-WALK BOARD · the ACTIVE version read] + THE ONE-ACTIVE SUPERSEDE ACT + the RETIRED terminal + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.actuarial.manage + the family flag ifrs.ownership; the ±sensitivity WRITE rides the W-307 valuation run act's own route) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-307 — T-06, dated 2026-12-20): 1,934 → 1,942 — the DB-plans family's eight routes (the plan register's six [authoring/board/read/activate/close/retire] + THE VALUATION RUN ACT [the G-87 shape: the service cost + the net interest in P&L, the remeasurements in the equity reserve] + THE POSITION VIEW [the read-only payroll EOS reconciliation, D-16] on ifrs.db-plans.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-306 — T-05, dated 2026-12-20): 1,920 → 1,934 — the SBP plans/grants family's fourteen routes (the plan register's five [authoring/board/read/activate/retire] + the grant register's nine [issuance/board/schedule-view/THE D-06 MANUAL-FALLBACK RECOGNITION LADDER STEP/conditions-met/vest/forfeit-the-remaining-schedule-reversal/cash-settled remeasure/DRAFT-only retire] on ifrs.sbp.manage + the family flag ifrs.ownership — the G-86 vesting-slice shape through the standing engine; the equity class NEVER remeasured, IFRS 2.13) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-305 — T-04, dated 2026-12-20): 1,917 → 1,920 — the contingent-consideration family's three routes (the register board + the instrument/runs read + THE REMEASUREMENT ACT [POST /api/v1/ifrs/contingent-consideration/:combinationId/remeasure — the liability-class P&L remeasurement through the standing engine; the equity class NEVER remeasured, IFRS 3.32] all on ifrs.combinations.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-304 — T-03, dated 2026-12-20): 1,916 → 1,917 — the combination posting-engine act (POST /api/v1/ifrs/combinations/:id/post on ifrs.combinations.manage — the G-85 acquisition journal through the standing engine + the D-07 goodwill landing into the 066 register + the D-10 acquisition-time consolidation entry into the 034 machinery + the BR-114 completeness refusal + the idempotence law) — re-anchored in the SAME increment that adds the row
  });
});
