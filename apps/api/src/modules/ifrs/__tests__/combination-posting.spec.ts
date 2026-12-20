import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildAcquisitionJournalLines,
  CombinationPostingService,
  COMBINATION_POSTING_OPERATION,
  COMBINATION_POSTING_SOURCE_TYPE,
  computeCombinationEntry,
  G85_PURPOSES,
} from "../application/combination-posting-service";
import {
  CombinationAlreadyPostedError,
  CombinationConsolidationStateError,
  CombinationCurrencyUnsupportedError,
  CombinationNotFoundError,
  CombinationPostingInputError,
  CombinationStatusInvalidError,
  PpaAllocationIncompleteError,
} from "../domain/ifrs-errors";
import type { CombinationRow, PpaAllocationRow } from "../infrastructure/combination.store";

/**
 * PHASE-067 (W-304 — T-03, CR-43, L2-06/IFRS 3) ·
 * `combination-posting.spec` — THE COMBINATION POSTING ENGINE's unit
 * battery (the unit law: no DB, no Nest container — the ecl.spec
 * precedent: the store planes + the base-currency reader + the 034
 * machinery's elimination store faked, the engine constructed direct
 * with the audit + posting + goodwill mocks):
 *
 * - (i) THE PURE FOLD — the consideration vs the net identifiable
 *   assets: **THE FULL ARM** (the whole difference: goodwill =
 *   consideration − NIA) · **THE PARTIAL ARM** (the NCI % respected:
 *   goodwill = consideration − the acquirer's share; the NCI leg the
 *   EXACT complement) · **THE BARGAIN ARM** (the negative difference —
 *   IFRS 3.34's gain) — Decimal-exact at 4dp, never a JS float;
 * - (ii) **THE G-85 LINE SHAPE** — the acquisition entry's own legs
 *   (each its own purpose, zero legs omitted, Σ DR == Σ CR EXACTLY);
 * - (iii) THE STATUS FLOORS + **THE IDEMPOTENCE LAW** (a COMPLETED
 *   combination never re-posts — the typed refusal naming the journal
 *   link, ZERO engine calls);
 * - (iv) **THE BR-114 COMPLETENESS REFUSAL PACK** — the incomplete
 *   allocation (the empty ledger · the all-reversed fold · a floating
 *   REQUIRES_VERIFICATION line · the fold-count mismatch) refuses typed
 *   with ZERO residue;
 * - (v) THE BASE-CURRENCY LAW (a non-base acquisition currency refuses
 *   typed — never a guessed rate);
 * - (vi) THE CONSOLIDATION PRECONDITIONS (the parties share ONE ACTIVE
 *   group; the acquisition date sits in an OPEN period) — the typed
 *   refusals with ZERO engine calls;
 * - (vii) **THE HAPPY PATH** — the goodwill landing through the 066
 *   register's OWN service (the derived GW-{code}, the gross at the
 *   goodwill, the D-15 reason) + the G-85 journal through the standing
 *   engine (the INV-013 source key + the acquisition-date entryDate)
 *   + the D-10 acquisition-time elimination document (the
 *   INVESTMENT_EQUITY kind + the CONSOLIDATION_ADJUSTMENT lines + the
 *   member pair) + the COMPLETED flip with BOTH links + the audit row;
 * - (viii) THE BARGAIN ARM PATH — no goodwill landing (a bargain
 *   purchase creates no goodwill; goodwill_recordId stays null) + the
 *   P&L gain line;
 * - (ix) THE POSTING INPUT FLOORS (the acquiring CGU required on the
 *   goodwill arm; the derived goodwill-code shape).
 */

// The mocked store plane (the ecl.spec shape): every function faked;
// the engine's module-level import binds here.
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
}));

// The base-currency reader (the ambient-tenant probe — faked to the
// fixture tenant's own base, never a DB boot in the unit plane).
vi.mock("../../../infra/settings/setting-reader", () => ({
  ownTenantBaseCurrency: vi.fn().mockResolvedValue("SAR"),
}));

// The 034 machinery's own elimination register (the D-10 additive
// write — the engine's ONLY consolidation seam, faked at the unit
// plane).
vi.mock("../../consolidation/infrastructure/consolidation.store", () => ({
  insertElimination: vi.fn(),
}));

import * as store from "../infrastructure/combination.store";
import { insertElimination } from "../../consolidation/infrastructure/consolidation.store";

const findCombinationByIdMock = vi.mocked(store.findCombinationById);
const completeCombinationMock = vi.mocked(store.completeCombination);
const findGroupEntityByIdMock = vi.mocked(store.findGroupEntityById);
const findOpenPeriodByDateMock = vi.mocked(store.findOpenPeriodByDate);
const listPpaLinesWithVerificationMock = vi.mocked(store.listPpaLinesWithVerification);
const foldPpaTotalsMock = vi.mocked(store.foldPpaTotals);
const insertEliminationMock = vi.mocked(insertElimination);

const AUTHOR = "67040000-0000-4000-8000-0000000000aa";
const APPROVER = "67040000-0000-4000-8000-0000000000bb";
const ACQUIRER = "67040000-0000-4000-8000-0000000000c1";
const ACQUIREE = "67040000-0000-4000-8000-0000000000c2";
const COMBINATION_ID = "67040000-0000-4000-8000-0000000000d1";
const LINE_ID = "67040000-0000-4000-8000-0000000000e1";
const CGU_ID = "67040000-0000-4000-8000-0000000000f1";
const GROUP_ID = "67040000-0000-4000-8000-0000000000g1";
const MEMBER_1 = "67040000-0000-4000-8000-0000000000m1";
const MEMBER_2 = "67040000-0000-4000-8000-0000000000m2";
const PERIOD_ID = "67040000-0000-4000-8000-0000000000p1";
const JOURNAL_ID = "67040000-0000-4000-8000-0000000000j1";
const GOODWILL_ID = "67040000-0000-4000-8000-0000000000w1";

/** THE FROZEN SEEDED FIXTURE (the W-303 db-spec golden re-seeded here):
 * assets 4,700,000 · liabilities 1,000,000 · net identifiable assets
 * 3,700,000 · consideration 10,500,000 (cash 8,000,000 + equity
 * 2,000,000 + other 0 + contingent 500,000). */
const FOLD = {
  assetsFv: "4700000.0000",
  liabilitiesFv: "1000000.0000",
  netIdentifiableAssets: "3700000.0000",
  originalCount: 3,
  reversedCount: 0,
};

function combinationRow(overrides?: Partial<CombinationRow>): CombinationRow {
  return {
    id: COMBINATION_ID,
    code: "BC-2026-01",
    acquirerEntityId: ACQUIRER,
    acquireeEntityId: ACQUIREE,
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
    approvedBy: APPROVER,
    approvedAt: "2026-07-02T00:00:00.000Z",
    journalId: null,
    goodwillRecordId: null,
    status: "APPROVED",
    createdBy: AUTHOR,
    version: 2,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
    ...overrides,
  };
}

function ppaLineRow(
  overrides?: Partial<PpaAllocationRow & { requiresVerification?: boolean }>,
): PpaAllocationRow & { requiresVerification?: boolean } {
  return {
    id: LINE_ID,
    combinationId: COMBINATION_ID,
    lineKind: "ORIGINAL",
    reversesLineId: null,
    assetLiabilityType: "ASSET",
    description: "the acquiree's PPE at fair value",
    carryingAmount: "3000000.0000",
    fairValue: "4200000.0000",
    sourceEvidence: "the independent appraisal report 2026-06",
    createdBy: AUTHOR,
    version: 1,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
    requiresVerification: false,
    ...overrides,
  };
}

/** The fresh engine with the audit + posting + goodwill mocks (the
 * direct-construction shape — the 066 register's own service faked at
 * the seam, its floors proven in its own battery). */
function newEngine() {
  const audit = { record: vi.fn() };
  const post = vi.fn();
  const createGoodwill = vi.fn();
  return {
    audit,
    post,
    createGoodwill,
    engine: new CombinationPostingService(audit as never, { post } as never, {
      createGoodwill,
    } as never),
  };
}

/** The engine's own post result shape. */
function posted() {
  return { journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000101" };
}

function groupEntity(overrides?: Partial<store.GroupEntityRef>): store.GroupEntityRef {
  return {
    id: ACQUIRER,
    groupId: GROUP_ID,
    memberTenantId: MEMBER_1,
    ownershipPercent: "100.0000",
    status: "ACTIVE",
    ...overrides,
  };
}

function completedRow(overrides?: Partial<CombinationRow>): CombinationRow {
  return combinationRow({
    status: "COMPLETED",
    journalId: JOURNAL_ID,
    goodwillRecordId: GOODWILL_ID,
    version: 3,
    ...overrides,
  });
}

/** The standing green-path mock posture: a COMPLETE verified worksheet +
 * the shared ACTIVE group + the OPEN period (the harness's own posting +
 * goodwill mocks carry the green defaults too). */
function greenPath(harness: ReturnType<typeof newEngine>) {
  findCombinationByIdMock.mockResolvedValue(combinationRow());
  foldPpaTotalsMock.mockResolvedValue(FOLD);
  listPpaLinesWithVerificationMock.mockResolvedValue([
    ppaLineRow({ id: "l1" }),
    ppaLineRow({ id: "l2", assetLiabilityType: "ASSET", fairValue: "500000.0000", description: "the receivables" }),
    ppaLineRow({ id: "l3", assetLiabilityType: "LIABILITY", fairValue: "1000000.0000", description: "the bank loan" }),
  ] as never);
  findGroupEntityByIdMock.mockImplementation(async (entityId: string) =>
    groupEntity(
      entityId === ACQUIRER
        ? { id: ACQUIRER, memberTenantId: MEMBER_1 }
        : { id: ACQUIREE, memberTenantId: MEMBER_2 },
    ),
  );
  findOpenPeriodByDateMock.mockResolvedValue({
    id: PERIOD_ID,
    name: "FY2026-H2",
    startDate: "2026-07-01",
    endDate: "2026-12-31",
    status: "OPEN",
  });
  harness.createGoodwill.mockResolvedValue({
    id: GOODWILL_ID,
    code: "GW-BC-2026-01",
    description: "the landed goodwill",
    cguId: CGU_ID,
    cguCode: "CGU-01",
    grossAmount: "6800000.0000",
    accumulatedImpairment: "0.0000",
    carrying: "6800000.0000",
    nextAnnualTestAt: null,
    status: "DRAFT",
    createdBy: AUTHOR,
    version: 1,
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  });
  harness.post.mockResolvedValue(posted());
  insertEliminationMock.mockResolvedValue({ id: "67040000-0000-4000-8000-0000000000x1" } as never);
  completeCombinationMock.mockResolvedValue(completedRow());
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("PHASE-067 W-304 (i) — THE PURE FOLD (the consideration vs the net identifiable assets)", () => {
  it("THE FULL ARM — the whole difference: goodwill = consideration − net identifiable assets", () => {
    const computation = computeCombinationEntry({
      cashConsideration: "8000000.0000",
      equityConsideration: "2000000.0000",
      otherConsideration: "0.0000",
      contingentConsiderationFv: "500000.0000",
      assetsFv: FOLD.assetsFv,
      liabilitiesFv: FOLD.liabilitiesFv,
      netIdentifiableAssets: FOLD.netIdentifiableAssets,
      nciPercentageAtAcquisition: null,
      goodwillMethod: null,
    });
    expect(computation.considerationTotal).toBe("10500000.0000");
    expect(computation.netIdentifiableAssets).toBe("3700000.0000");
    expect(computation.arm).toBe("FULL");
    expect(computation.acquirerShareOfNetAssets).toBe("3700000.0000");
    expect(computation.nciShare).toBe("0.0000");
    expect(computation.goodwill).toBe("6800000.0000");
    expect(computation.bargainPurchaseGain).toBe("0.0000");
  });

  it("THE FULL ARM with a present NCI — the FULL election keeps the whole-difference shape (the NCI-at-fair-value input is not carried by the 0260 header — the W-310 presentation owns the split)", () => {
    const computation = computeCombinationEntry({
      cashConsideration: "10500000.0000",
      equityConsideration: "0.0000",
      otherConsideration: "0.0000",
      contingentConsiderationFv: "0.0000",
      assetsFv: FOLD.assetsFv,
      liabilitiesFv: FOLD.liabilitiesFv,
      netIdentifiableAssets: FOLD.netIdentifiableAssets,
      nciPercentageAtAcquisition: "20.00",
      goodwillMethod: "FULL",
    });
    expect(computation.arm).toBe("FULL");
    expect(computation.goodwill).toBe("6800000.0000");
    expect(computation.nciShare).toBe("0.0000");
  });

  it("THE PARTIAL ARM — the NCI % respected: goodwill = consideration − the acquirer's share; the NCI leg the EXACT complement", () => {
    const computation = computeCombinationEntry({
      cashConsideration: "8000000.0000",
      equityConsideration: "2000000.0000",
      otherConsideration: "0.0000",
      contingentConsiderationFv: "500000.0000",
      assetsFv: FOLD.assetsFv,
      liabilitiesFv: FOLD.liabilitiesFv,
      netIdentifiableAssets: FOLD.netIdentifiableAssets,
      nciPercentageAtAcquisition: "20.00",
      goodwillMethod: "PARTIAL",
    });
    expect(computation.arm).toBe("PARTIAL");
    // the acquirer's 80% share: 3,700,000 × 0.80 = 2,960,000
    expect(computation.acquirerShareOfNetAssets).toBe("2960000.0000");
    // the NCI leg is the EXACT complement (the last row absorbs the
    // rounding remainder — Σ DR == Σ CR EXACTLY)
    expect(computation.nciShare).toBe("740000.0000");
    expect(
      Number(computation.acquirerShareOfNetAssets) + Number(computation.nciShare),
    ).toBe(Number(computation.netIdentifiableAssets));
    // goodwill = 10,500,000 − 2,960,000 = 7,540,000
    expect(computation.goodwill).toBe("7540000.0000");
    expect(computation.bargainPurchaseGain).toBe("0.0000");
  });

  it("THE COMPLEMENT LAW at an awkward fraction — the NCI leg absorbs the rounding remainder exactly", () => {
    const computation = computeCombinationEntry({
      cashConsideration: "2500000.0000",
      equityConsideration: "0.0000",
      otherConsideration: "0.0000",
      contingentConsiderationFv: "0.0000",
      assetsFv: "3700000.0001",
      liabilitiesFv: "0.0000",
      netIdentifiableAssets: "3700000.0001",
      nciPercentageAtAcquisition: "33.33",
      goodwillMethod: "PARTIAL",
    });
    // 3,700,000.0001 × 66.67% = 2,466,790.0001 (4dp HALF_UP), the NCI
    // leg the exact complement — never a rounding residual
    expect(computation.acquirerShareOfNetAssets).toBe("2466790.0001");
    expect(computation.nciShare).toBe("1233210.0000");
    expect(
      Number(computation.acquirerShareOfNetAssets) + Number(computation.nciShare),
    ).toBe(Number(computation.netIdentifiableAssets));
  });

  it("THE BARGAIN ARM — the negative difference: IFRS 3.34's gain, never a negative goodwill", () => {
    const computation = computeCombinationEntry({
      cashConsideration: "2500000.0000",
      equityConsideration: "0.0000",
      otherConsideration: "0.0000",
      contingentConsiderationFv: "0.0000",
      assetsFv: FOLD.assetsFv,
      liabilitiesFv: FOLD.liabilitiesFv,
      netIdentifiableAssets: FOLD.netIdentifiableAssets,
      nciPercentageAtAcquisition: null,
      goodwillMethod: null,
    });
    expect(computation.arm).toBe("FULL");
    expect(computation.goodwill).toBe("0.0000");
    expect(computation.bargainPurchaseGain).toBe("1200000.0000");
    expect(computation.difference).toBe("-1200000.0000");
  });

  it("THE PARTIAL BARGAIN ARM — the gain measured on the acquirer-share basis, the NCI leg unchanged", () => {
    const computation = computeCombinationEntry({
      cashConsideration: "2500000.0000",
      equityConsideration: "0.0000",
      otherConsideration: "0.0000",
      contingentConsiderationFv: "0.0000",
      assetsFv: FOLD.assetsFv,
      liabilitiesFv: FOLD.liabilitiesFv,
      netIdentifiableAssets: FOLD.netIdentifiableAssets,
      nciPercentageAtAcquisition: "20.00",
      goodwillMethod: "PARTIAL",
    });
    expect(computation.acquirerShareOfNetAssets).toBe("2960000.0000");
    expect(computation.nciShare).toBe("740000.0000");
    // 2,960,000 − 2,500,000 = 460,000 gain
    expect(computation.bargainPurchaseGain).toBe("460000.0000");
    expect(computation.goodwill).toBe("0.0000");
  });

  it("THE ZERO-DIFFERENCE ARM — the consideration equals the net assets exactly: no goodwill, no gain", () => {
    const computation = computeCombinationEntry({
      cashConsideration: "3700000.0000",
      equityConsideration: "0.0000",
      otherConsideration: "0.0000",
      contingentConsiderationFv: "0.0000",
      assetsFv: FOLD.assetsFv,
      liabilitiesFv: FOLD.liabilitiesFv,
      netIdentifiableAssets: FOLD.netIdentifiableAssets,
      nciPercentageAtAcquisition: null,
      goodwillMethod: null,
    });
    expect(computation.difference).toBe("0.0000");
    expect(computation.goodwill).toBe("0.0000");
    expect(computation.bargainPurchaseGain).toBe("0.0000");
  });
});

describe("PHASE-067 W-304 (ii) — THE G-85 LINE SHAPE (the acquisition entry's own legs)", () => {
  it("THE FULL ARM — every leg its own purpose, zero legs omitted, Σ DR == Σ CR EXACTLY", () => {
    const combination = combinationRow();
    const computation = computeCombinationEntry({
      cashConsideration: combination.cashConsideration,
      equityConsideration: combination.equityConsideration,
      otherConsideration: combination.otherConsideration,
      contingentConsiderationFv: combination.contingentConsiderationFv,
      assetsFv: FOLD.assetsFv,
      liabilitiesFv: FOLD.liabilitiesFv,
      netIdentifiableAssets: FOLD.netIdentifiableAssets,
      nciPercentageAtAcquisition: null,
      goodwillMethod: null,
    });
    const lines = buildAcquisitionJournalLines(combination, computation);
    expect(lines.map((line) => `${line.direction} ${line.purpose} ${line.amount}`)).toEqual([
      `DEBIT ${G85_PURPOSES.acquisitionAssets} 4700000.0000`,
      `CREDIT ${G85_PURPOSES.acquisitionLiabilities} 1000000.0000`,
      `DEBIT ${G85_PURPOSES.goodwill} 6800000.0000`,
      `CREDIT ${G85_PURPOSES.considerationCash} 8000000.0000`,
      `CREDIT ${G85_PURPOSES.considerationEquity} 2000000.0000`,
      `CREDIT ${G85_PURPOSES.contingentConsideration} 500000.0000`,
    ]);
    // the zero other-consideration leg never posts (the honest omission)
    expect(lines.some((line) => line.purpose === G85_PURPOSES.considerationOther)).toBe(false);
    // Σ DR == Σ CR EXACTLY (4,700,000 + 6,800,000 == 1,000,000 + 8,000,000 + 2,000,000 + 500,000)
    const debits = lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credits = lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debits).toBe(11_500_000);
    expect(credits).toBe(11_500_000);
  });

  it("THE PARTIAL ARM — the NCI_EQUITY leg rides the entry and the goodwill is the share-adjusted difference", () => {
    const combination = combinationRow({
      nciPercentageAtAcquisition: "20.00",
      goodwillMethod: "PARTIAL",
    });
    const computation = computeCombinationEntry({
      cashConsideration: combination.cashConsideration,
      equityConsideration: combination.equityConsideration,
      otherConsideration: combination.otherConsideration,
      contingentConsiderationFv: combination.contingentConsiderationFv,
      assetsFv: FOLD.assetsFv,
      liabilitiesFv: FOLD.liabilitiesFv,
      netIdentifiableAssets: FOLD.netIdentifiableAssets,
      nciPercentageAtAcquisition: combination.nciPercentageAtAcquisition,
      goodwillMethod: combination.goodwillMethod,
    });
    const lines = buildAcquisitionJournalLines(combination, computation);
    expect(lines.map((line) => `${line.direction} ${line.purpose} ${line.amount}`)).toEqual([
      `DEBIT ${G85_PURPOSES.acquisitionAssets} 4700000.0000`,
      `CREDIT ${G85_PURPOSES.acquisitionLiabilities} 1000000.0000`,
      `DEBIT ${G85_PURPOSES.goodwill} 7540000.0000`,
      `CREDIT ${G85_PURPOSES.considerationCash} 8000000.0000`,
      `CREDIT ${G85_PURPOSES.considerationEquity} 2000000.0000`,
      `CREDIT ${G85_PURPOSES.contingentConsideration} 500000.0000`,
      `CREDIT ${G85_PURPOSES.nciEquity} 740000.0000`,
    ]);
    const debits = lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credits = lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debits).toBe(12_240_000);
    expect(credits).toBe(12_240_000);
  });

  it("THE BARGAIN ARM — the P&L gain line replaces the goodwill leg", () => {
    const combination = combinationRow({
      cashConsideration: "2500000.0000",
      equityConsideration: "0.0000",
      contingentConsiderationFv: "0.0000",
      contingentClass: null,
      contingentEvidence: null,
    });
    const computation = computeCombinationEntry({
      cashConsideration: combination.cashConsideration,
      equityConsideration: combination.equityConsideration,
      otherConsideration: combination.otherConsideration,
      contingentConsiderationFv: combination.contingentConsiderationFv,
      assetsFv: FOLD.assetsFv,
      liabilitiesFv: FOLD.liabilitiesFv,
      netIdentifiableAssets: FOLD.netIdentifiableAssets,
      nciPercentageAtAcquisition: null,
      goodwillMethod: null,
    });
    const lines = buildAcquisitionJournalLines(combination, computation);
    expect(lines.map((line) => `${line.direction} ${line.purpose} ${line.amount}`)).toEqual([
      `DEBIT ${G85_PURPOSES.acquisitionAssets} 4700000.0000`,
      `CREDIT ${G85_PURPOSES.acquisitionLiabilities} 1000000.0000`,
      `CREDIT ${G85_PURPOSES.bargainPurchaseGain} 1200000.0000`,
      `CREDIT ${G85_PURPOSES.considerationCash} 2500000.0000`,
    ]);
    expect(lines.some((line) => line.purpose === G85_PURPOSES.goodwill)).toBe(false);
    const debits = lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credits = lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debits).toBe(4_700_000);
    expect(credits).toBe(4_700_000);
  });

  it("the G-85 purpose set — the nine legs of the acquisition entry (the tenant's own mapping surface)", () => {
    expect(G85_PURPOSES).toEqual({
      acquisitionAssets: "ACQUISITION_ASSETS",
      acquisitionLiabilities: "ACQUISITION_LIABILITIES",
      goodwill: "GOODWILL",
      bargainPurchaseGain: "BARGAIN_PURCHASE_GAIN",
      considerationCash: "CONSIDERATION_CASH",
      considerationEquity: "CONSIDERATION_EQUITY",
      considerationOther: "CONSIDERATION_OTHER",
      contingentConsideration: "CONTINGENT_CONSIDERATION",
      nciEquity: "NCI_EQUITY",
    });
  });
});

describe("PHASE-067 W-304 (iii) — the status floors + THE IDEMPOTENCE LAW", () => {
  it("the unknown id is the honest typed not-found (A7 parity)", async () => {
    const { engine } = newEngine();
    findCombinationByIdMock.mockResolvedValue(undefined);
    await expect(
      engine.postCombination(COMBINATION_ID, { cguId: CGU_ID }, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationNotFoundError);
  });

  it("only an APPROVED combination posts — DRAFT and RETIRED refuse typed (the SoD approval floor precedes the engine)", async () => {
    const { engine } = newEngine();
    findCombinationByIdMock.mockResolvedValue(combinationRow({ status: "DRAFT", approvedBy: null, approvedAt: null }));
    await expect(
      engine.postCombination(COMBINATION_ID, { cguId: CGU_ID }, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationStatusInvalidError);
    findCombinationByIdMock.mockResolvedValue(combinationRow({ status: "RETIRED" }));
    await expect(
      engine.postCombination(COMBINATION_ID, { cguId: CGU_ID }, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationStatusInvalidError);
    expect(foldPpaTotalsMock).not.toHaveBeenCalled();
  });

  it("THE IDEMPOTENCE REFUSAL: a COMPLETED combination never re-posts — the typed refusal naming the standing journal link, ZERO engine calls", async () => {
    const { engine, post, createGoodwill } = newEngine();
    findCombinationByIdMock.mockResolvedValue(completedRow());
    await expect(
      engine.postCombination(COMBINATION_ID, { cguId: CGU_ID }, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationAlreadyPostedError);
    expect(foldPpaTotalsMock).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
    expect(createGoodwill).not.toHaveBeenCalled();
    expect(insertEliminationMock).not.toHaveBeenCalled();
    expect(completeCombinationMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-067 W-304 (iv) — THE BR-114 COMPLETENESS REFUSAL PACK (the incomplete allocation → the typed refusal, ZERO residue)", () => {
  it("the empty worksheet ledger refuses typed (the originalCount − reversedCount mismatch: no live lines at all)", async () => {
    const { engine, post, createGoodwill } = newEngine();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    foldPpaTotalsMock.mockResolvedValue({
      assetsFv: "0.0000",
      liabilitiesFv: "0.0000",
      netIdentifiableAssets: "0.0000",
      originalCount: 0,
      reversedCount: 0,
    });
    listPpaLinesWithVerificationMock.mockResolvedValue([] as never);
    await expect(
      engine.postCombination(COMBINATION_ID, { cguId: CGU_ID }, AUTHOR),
    ).rejects.toBeInstanceOf(PpaAllocationIncompleteError);
    expect(post).not.toHaveBeenCalled();
    expect(createGoodwill).not.toHaveBeenCalled();
    expect(insertEliminationMock).not.toHaveBeenCalled();
    expect(completeCombinationMock).not.toHaveBeenCalled();
  });

  it("the all-reversed worksheet refuses typed (every ORIGINAL negated — the fold sums an empty allocation)", async () => {
    const { engine, post } = newEngine();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    foldPpaTotalsMock.mockResolvedValue({
      assetsFv: "0.0000",
      liabilitiesFv: "0.0000",
      netIdentifiableAssets: "0.0000",
      originalCount: 2,
      reversedCount: 2,
    });
    const line = ppaLineRow({ id: "l1", requiresVerification: false });
    const reversal = ppaLineRow({
      id: "rv1",
      lineKind: "REVERSAL",
      reversesLineId: "l1",
    });
    listPpaLinesWithVerificationMock.mockResolvedValue([line, reversal] as never);
    await expect(
      engine.postCombination(COMBINATION_ID, { cguId: CGU_ID }, AUTHOR),
    ).rejects.toBeInstanceOf(PpaAllocationIncompleteError);
    expect(post).not.toHaveBeenCalled();
  });

  it("a live line still REQUIRES_VERIFICATION (a fair value the approver never saw) refuses typed — the measurement period must complete first", async () => {
    const { engine, post } = newEngine();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    foldPpaTotalsMock.mockResolvedValue(FOLD);
    listPpaLinesWithVerificationMock.mockResolvedValue([
      ppaLineRow({ id: "l1", requiresVerification: false }),
      ppaLineRow({ id: "l2", fairValue: "500000.0000", requiresVerification: true }),
    ] as never);
    await expect(
      engine.postCombination(COMBINATION_ID, { cguId: CGU_ID }, AUTHOR),
    ).rejects.toBeInstanceOf(PpaAllocationIncompleteError);
    expect(post).not.toHaveBeenCalled();
    expect(completeCombinationMock).not.toHaveBeenCalled();
  });

  it("the fold's live count that does not reconcile with the ledger's live ORIGINAL lines refuses typed (the defensive arm)", async () => {
    const { engine } = newEngine();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    // the fold claims one live line; the ledger carries two
    foldPpaTotalsMock.mockResolvedValue({ ...FOLD, originalCount: 2, reversedCount: 1 });
    listPpaLinesWithVerificationMock.mockResolvedValue([
      ppaLineRow({ id: "l1", requiresVerification: false }),
      ppaLineRow({ id: "l2", fairValue: "500000.0000", requiresVerification: false }),
    ] as never);
    await expect(
      engine.postCombination(COMBINATION_ID, { cguId: CGU_ID }, AUTHOR),
    ).rejects.toBeInstanceOf(PpaAllocationIncompleteError);
  });
});

describe("PHASE-067 W-304 (v) — THE BASE-CURRENCY LAW (never a guessed rate)", () => {
  it("a non-base acquisition currency refuses typed", async () => {
    const { engine, post } = newEngine();
    findCombinationByIdMock.mockResolvedValue(combinationRow({ currencyCode: "USD" }));
    foldPpaTotalsMock.mockResolvedValue({ ...FOLD, originalCount: 1, reversedCount: 0 });
    listPpaLinesWithVerificationMock.mockResolvedValue([ppaLineRow()] as never);
    await expect(
      engine.postCombination(COMBINATION_ID, { cguId: CGU_ID }, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationCurrencyUnsupportedError);
    expect(post).not.toHaveBeenCalled();
  });
});

describe("PHASE-067 W-304 (vi) — THE CONSOLIDATION PRECONDITIONS (the 034 machinery's own register shape)", () => {
  it("the parties in DIFFERENT consolidation groups refuse typed — the acquisition-time entry pairs members of ONE group", async () => {
    const { engine, post, createGoodwill } = newEngine();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    foldPpaTotalsMock.mockResolvedValue({ ...FOLD, originalCount: 1, reversedCount: 0 });
    listPpaLinesWithVerificationMock.mockResolvedValue([ppaLineRow()] as never);
    findGroupEntityByIdMock.mockImplementation(async (entityId: string) =>
      groupEntity(
        entityId === ACQUIRER
          ? { id: ACQUIRER, memberTenantId: MEMBER_1, groupId: GROUP_ID }
          : { id: ACQUIREE, memberTenantId: MEMBER_2, groupId: "67040000-0000-4000-8000-0000000000g2" },
      ),
    );
    await expect(
      engine.postCombination(COMBINATION_ID, { cguId: CGU_ID }, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationConsolidationStateError);
    expect(post).not.toHaveBeenCalled();
    expect(createGoodwill).not.toHaveBeenCalled();
  });

  it("a REMOVED party refuses typed (a removed member cannot pair)", async () => {
    const { engine } = newEngine();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    foldPpaTotalsMock.mockResolvedValue({ ...FOLD, originalCount: 1, reversedCount: 0 });
    listPpaLinesWithVerificationMock.mockResolvedValue([ppaLineRow()] as never);
    findGroupEntityByIdMock.mockImplementation(async (entityId: string) =>
      groupEntity(
        entityId === ACQUIRER
          ? { id: ACQUIRER, memberTenantId: MEMBER_1 }
          : { id: ACQUIREE, memberTenantId: MEMBER_2, status: "REMOVED" },
      ),
    );
    await expect(
      engine.postCombination(COMBINATION_ID, { cguId: CGU_ID }, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationConsolidationStateError);
  });

  it("no OPEN bookkeeping period covering the acquisition date refuses typed (the entry's own fiscal anchor)", async () => {
    const { engine } = newEngine();
    findCombinationByIdMock.mockResolvedValue(combinationRow());
    foldPpaTotalsMock.mockResolvedValue({ ...FOLD, originalCount: 1, reversedCount: 0 });
    listPpaLinesWithVerificationMock.mockResolvedValue([ppaLineRow()] as never);
    findGroupEntityByIdMock.mockImplementation(async (entityId: string) =>
      groupEntity(
        entityId === ACQUIRER
          ? { id: ACQUIRER, memberTenantId: MEMBER_1 }
          : { id: ACQUIREE, memberTenantId: MEMBER_2 },
      ),
    );
    findOpenPeriodByDateMock.mockResolvedValue(undefined);
    await expect(
      engine.postCombination(COMBINATION_ID, { cguId: CGU_ID }, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationConsolidationStateError);
  });
});

describe("PHASE-067 W-304 (vii) — THE HAPPY PATH (the full arm: the landing + the journal + the consolidation entry + the flip)", () => {
  it("posts ONE journal through the standing engine, lands the goodwill into the 066 register, adds the D-10 elimination, and flips to COMPLETED with both links", async () => {
    const harness = newEngine();
    const { engine, audit, post, createGoodwill } = harness;
    greenPath(harness);
    const result = await engine.postCombination(COMBINATION_ID, { cguId: CGU_ID }, AUTHOR);
    // THE D-07 GOODWILL LANDING — the 066 register's own service with
    // the derived code + the gross at the goodwill + the D-15 reason
    expect(createGoodwill).toHaveBeenCalledTimes(1);
    expect(createGoodwill).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "GW-BC-2026-01",
        cguId: CGU_ID,
        grossAmount: "6800000.0000",
      }),
      AUTHOR,
    );
    const landing = (createGoodwill as ReturnType<typeof vi.fn>).mock.calls[0]![0] as {
      reason: string;
      description: string;
    };
    expect(landing.description).toContain("BC-2026-01");
    expect(landing.reason).toContain("the business combination BC-2026-01");
    // THE G-85 JOURNAL — the INV-013 source key + the acquisition-date
    // entryDate + the base currency + the exact line shape
    expect(post).toHaveBeenCalledTimes(1);
    const spec = (post as ReturnType<typeof vi.fn>).mock.calls[0]![0] as { source: unknown; entryDate: string; reference: string; currency: string; lines: { direction: string; purpose: string; amount: string }[] };
    expect(spec.source).toEqual({
      docType: COMBINATION_POSTING_SOURCE_TYPE,
      docId: COMBINATION_ID,
      operation: COMBINATION_POSTING_OPERATION,
    });
    expect(COMBINATION_POSTING_SOURCE_TYPE).toBe("business_combination");
    expect(COMBINATION_POSTING_OPERATION).toBe("post");
    expect(spec.entryDate).toBe("2026-07-01");
    expect(spec.reference).toBe("BC-2026-01");
    expect(spec.currency).toBe("SAR");
    expect(spec.lines.map((line: { direction: string; purpose: string; amount: string }) => `${line.direction} ${line.purpose} ${line.amount}`)).toEqual([
      `DEBIT ${G85_PURPOSES.acquisitionAssets} 4700000.0000`,
      `CREDIT ${G85_PURPOSES.acquisitionLiabilities} 1000000.0000`,
      `DEBIT ${G85_PURPOSES.goodwill} 6800000.0000`,
      `CREDIT ${G85_PURPOSES.considerationCash} 8000000.0000`,
      `CREDIT ${G85_PURPOSES.considerationEquity} 2000000.0000`,
      `CREDIT ${G85_PURPOSES.contingentConsideration} 500000.0000`,
    ]);
    // THE D-10 ACQUISITION-TIME ELIMINATION — the machinery's own
    // register shape (the INVESTMENT_EQUITY kind + the member pair +
    // the CONSOLIDATION_ADJUSTMENT lines, balanced)
    expect(insertEliminationMock).toHaveBeenCalledTimes(1);
    const elimination = insertEliminationMock.mock.calls[0]![0] as { kind: string; groupId: string; fiscalPeriodId: string; memberATenantId: string; memberBTenantId: string; lines: unknown };
    expect(elimination.kind).toBe("INVESTMENT_EQUITY");
    expect(elimination.groupId).toBe(GROUP_ID);
    expect(elimination.fiscalPeriodId).toBe(PERIOD_ID);
    expect(elimination.memberATenantId).toBe(MEMBER_2);
    expect(elimination.memberBTenantId).toBe(MEMBER_1);
    const eliminationLines = elimination.lines as { direction: string; amount: string; purposeKey: string }[];
    const eliminationDebits = eliminationLines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const eliminationCredits = eliminationLines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(eliminationDebits).toBe(10_500_000);
    expect(eliminationCredits).toBe(10_500_000);
    expect(eliminationLines.every((line) => line.purposeKey === "CONSOLIDATION_ADJUSTMENT")).toBe(true);
    // THE FLIP — the guarded UPDATE with BOTH links
    expect(completeCombinationMock).toHaveBeenCalledWith(COMBINATION_ID, JOURNAL_ID, GOODWILL_ID);
    // THE RESULT + THE AUDIT TRAIL
    expect(result.combination.status).toBe("COMPLETED");
    expect(result.combination.journalId).toBe(JOURNAL_ID);
    expect(result.combination.goodwillRecordId).toBe(GOODWILL_ID);
    expect(result.goodwillRecordId).toBe(GOODWILL_ID);
    expect(result.journalEntryId).toBe(JOURNAL_ID);
    expect(result.entryNo).toBe("JE-2026-000101");
    expect(result.computation.goodwill).toBe("6800000.0000");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ifrs.combination_posted",
        entityType: "business_combination",
        entityId: COMBINATION_ID,
      }),
    );
  });

  it("the supplied goodwillCode overrides the derived default; the derived overflow refuses typed (carry goodwillCode)", async () => {
    const harness = newEngine();
    const { engine, post, createGoodwill } = harness;
    greenPath(harness);
    // a 40-character combination code overflows GW-{code} past the
    // register's varchar(40) shape — the caller supplies the code
    findCombinationByIdMock.mockResolvedValue(
      combinationRow({ code: "BC-2026-0000000000000000000000000000009" }),
    );
    await expect(
      engine.postCombination(COMBINATION_ID, { cguId: CGU_ID }, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationPostingInputError);
    expect(post).not.toHaveBeenCalled();
    // the supplied code lands
    const result = await engine.postCombination(
      COMBINATION_ID,
      { cguId: CGU_ID, goodwillCode: "GW-SHORT" },
      AUTHOR,
    );
    expect(result.combination.status).toBe("COMPLETED");
    expect(createGoodwill).toHaveBeenCalledWith(
      expect.objectContaining({ code: "GW-SHORT" }),
      AUTHOR,
    );
  });

  it("THE MISSING CGU on the goodwill arm refuses typed (the D-07 landing requires the acquiring CGU)", async () => {
    const harness = newEngine();
    const { engine, post } = harness;
    greenPath(harness);
    await expect(engine.postCombination(COMBINATION_ID, {}, AUTHOR)).rejects.toBeInstanceOf(
      CombinationPostingInputError,
    );
    await expect(
      engine.postCombination(COMBINATION_ID, { cguId: "  " }, AUTHOR),
    ).rejects.toBeInstanceOf(CombinationPostingInputError);
    expect(post).not.toHaveBeenCalled();
  });
});

describe("PHASE-067 W-304 (viii) — THE BARGAIN ARM PATH (no goodwill landing, the P&L gain line)", () => {
  it("a bargain purchase posts the gain journal with NO goodwill row (goodwill_recordId stays null)", async () => {
    const harness = newEngine();
    const { engine, post, createGoodwill } = harness;
    greenPath(harness);
    findCombinationByIdMock.mockResolvedValue(
      combinationRow({
        cashConsideration: "2500000.0000",
        equityConsideration: "0.0000",
        contingentConsiderationFv: "0.0000",
        contingentClass: null,
        contingentEvidence: null,
      }),
    );
    completeCombinationMock.mockResolvedValue(
      completedRow({ goodwillRecordId: null }),
    );
    const result = await engine.postCombination(COMBINATION_ID, {}, AUTHOR);
    // a bargain purchase creates NO goodwill — the landing never fires
    expect(createGoodwill).not.toHaveBeenCalled();
    expect(result.goodwillRecordId).toBeNull();
    const spec = (post as ReturnType<typeof vi.fn>).mock.calls[0]![0] as { lines: { direction: string; purpose: string; amount: string }[] };
    expect(spec.lines.map((line: { direction: string; purpose: string; amount: string }) => `${line.direction} ${line.purpose} ${line.amount}`)).toEqual([
      `DEBIT ${G85_PURPOSES.acquisitionAssets} 4700000.0000`,
      `CREDIT ${G85_PURPOSES.acquisitionLiabilities} 1000000.0000`,
      `CREDIT ${G85_PURPOSES.bargainPurchaseGain} 1200000.0000`,
      `CREDIT ${G85_PURPOSES.considerationCash} 2500000.0000`,
    ]);
    // the flip carries the NULL goodwill link
    expect(completeCombinationMock).toHaveBeenCalledWith(COMBINATION_ID, JOURNAL_ID, null);
    // the acquisition-time elimination still lands (the gross-up
    // shape: DR the net assets / CR the consideration + CR the gain)
    const elimination = insertEliminationMock.mock.calls[0]![0] as { lines: unknown[] };
    expect(elimination.lines).toHaveLength(3);
    expect(result.computation.bargainPurchaseGain).toBe("1200000.0000");
  });
});
