import { beforeEach, describe, expect, it, vi } from "vitest";

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import {
  ACCUMULATED_IMPAIRMENT_PURPOSE,
  IMPAIRMENT_CODE_SHAPE,
  IMPAIRMENT_INDICATOR_CODES,
  IMPAIRMENT_LOSS_PURPOSE,
  IMPAIRMENT_SOURCE_TYPE,
  ImpairmentService,
  impairmentAmountFloor,
  impairmentChecklistFloor,
  impairmentChecklistGap,
  impairmentDiscountRateFloor,
  impairmentEvidenceFloor,
  lossAllocationLadder,
  recoverableOf,
  reversalAllocationLadder,
  viuOf,
} from "../application/impairment-service";
import { CguService, cguReasonFloor } from "../application/cgu-service";
import {
  AssetExtensionNotFoundError,
  CguAllocationReasonRequiredError,
  CguAllocationStateError,
  CguSodRefusedError,
  CguStatusInvalidError,
  ImpairmentAmountInvalidError,
  ImpairmentChecklistIncompleteError,
  ImpairmentChecklistInvalidError,
  ImpairmentEvidenceRequiredError,
  ImpairmentReversalCapExceededError,
  ImpairmentSodRefusedError,
  ImpairmentTestNotFoundError,
  ImpairmentTestStateError,
} from "../domain/ifrs-errors";
import type {
  ImpairmentTestRow,
  InsertTestInput,
} from "../infrastructure/impairment.store";
import type { AssetExtensionRow } from "../infrastructure/asset-extensions.store";

/**
 * PHASE-066 (W-290 — T-05, CR-42, L2-13/IAS 36) ·
 * `impairment.spec` — THE CGU + IMPAIRMENT SERVICE's unit battery (the
 * unit law: no DB, no Nest container — the asset-extensions.spec +
 * grants.spec precedents: the store planes + the base-currency reader
 * + the fixed-assets read models faked, the services constructed
 * direct with the audit + posting mocks):
 *
 * - (i) **THE IAS 36.12 INDICATOR CHECKLIST GATE** (the closed
 *   vocabulary's pure floor + the completeness derivation: every
 *   indicator recorded present/absent or the typed refusal with ZERO
 *   writes — the «no checklist» failure pack; unknown codes,
 *   duplicates, and malformed shapes refuse typed — never a
 *   best-effort parse);
 * - (ii) **THE RECOVERABLE AMOUNT** (the VIU discounting fold — the
 *   exact decimal present value of the documented projections; the
 *   FVCTS/VIU floors; **the HIGHER of the two legs**, IAS 36.6's own
 *   definition — at least one leg or the typed refusal);
 * - (iii) **THE CGU ALLOCATION LADDER** (IAS 36.104: goodwill FIRST,
 *   then the other assets pro-rata by carrying, Σ = the loss EXACTLY;
 *   the capped reversal ladder — never above any member's own
 *   accumulated balance, the above-cap recovery refuses typed);
 * - (iv) **THE D-05 EVIDENCE LAW** (no FVCTS figure and no VIU rate
 *   without its cited source — the typed refusal, zero writes);
 * - (v) **THE D-15 SoD APPROVAL GATE** (the CGU's own author never
 *   approves the definition; the worksheet's own author never posts
 *   the measurement — the W-287 SoD pattern at the IAS 36 plane);
 * - (vi) **THE POSTING ACT** (the G-81 loss journal through the
 *   engine seam — DR IMPAIRMENT_LOSS · CR ACCUMULATED_IMPAIRMENT at
 *   the loss, the source impairment_test:{worksheetId}:post; the
 *   COMPLETED fact row on the append-only ledger; the double-post
 *   guard; the no-loss completion WITHOUT a journal);
 * - (vii) **THE BR-109 CAPPED REVERSAL** (the G-82 mirror journal;
 *   the above-cap recovery REFUSES typed, never a silent clamp);
 * - (viii) THE TYPED REFUSALS + THE ROUTES REGISTRY (the target shape
 *   law, the honest not-found, the HFS/CGU-state floors, the fourteen
 *   rows on the 0253-seeded keys).
 */

// The mocked impairment store plane (the grants.spec shape): every
// function faked; the service's module-level import binds here.
vi.mock("../infrastructure/impairment.store", () => ({
  findTestByCode: vi.fn(),
  findTestById: vi.fn(),
  insertTest: vi.fn(),
  listTests: vi.fn(),
  findPostedFactForWorksheet: vi.fn(),
  countFactsForSource: vi.fn(),
  assetAccumulatedImpairment: vi.fn(),
  listActiveGoodwillForCgu: vi.fn(),
  adjustGoodwillAccumulated: vi.fn(),
  countPostedTestJournals: vi.fn(),
}));

// The CGU register store (the D-15 register + the allocation ledger).
vi.mock("../infrastructure/cgu.store", () => ({
  insertCgu: vi.fn(),
  findCguByCode: vi.fn(),
  findCguById: vi.fn(),
  listCgus: vi.fn(),
  updateCgu: vi.fn(),
  approveCgu: vi.fn(),
  retireCgu: vi.fn(),
  listCurrentAllocations: vi.fn(),
  findCurrentAllocationForAsset: vi.fn(),
  listAllocationHistory: vi.fn(),
  findAllocationById: vi.fn(),
  insertAllocation: vi.fn(),
  closeAssetWindow: vi.fn(),
}));

// The asset-extension read (the register's own projection).
vi.mock("../infrastructure/asset-extensions.store", () => ({
  findAssetExtension: vi.fn(),
}));

// The fixed-assets current-basis contract (consumed never
// re-implemented).
vi.mock("../../fixed_assets/application/current-basis", () => ({
  currentBasis: vi.fn(),
}));

// The base-currency reader (the ambient-tenant probe — faked to the
// fixture tenant's own base, never a DB boot in the unit plane).
vi.mock("../../../infra/settings/setting-reader", () => ({
  ownTenantBaseCurrency: vi.fn().mockResolvedValue("SAR"),
}));

import * as store from "../infrastructure/impairment.store";
import * as cguStore from "../infrastructure/cgu.store";
import { findAssetExtension } from "../infrastructure/asset-extensions.store";
import { currentBasis } from "../../fixed_assets/application/current-basis";
import type { CguAllocationRow, CguRow } from "../infrastructure/cgu.store";
import type { GoodwillImpairmentRow } from "../infrastructure/impairment.store";

const findTestByCodeMock = vi.mocked(store.findTestByCode);
const findTestByIdMock = vi.mocked(store.findTestById);
const insertTestMock = vi.mocked(store.insertTest);
const findPostedFactMock = vi.mocked(store.findPostedFactForWorksheet);
const countFactsMock = vi.mocked(store.countFactsForSource);
const assetAccumulatedMock = vi.mocked(store.assetAccumulatedImpairment);
const listGoodwillMock = vi.mocked(store.listActiveGoodwillForCgu);
const adjustGoodwillMock = vi.mocked(store.adjustGoodwillAccumulated);
const findAssetExtensionMock = vi.mocked(findAssetExtension);
const currentBasisMock = vi.mocked(currentBasis);
const cguFindByIdMock = vi.mocked(cguStore.findCguById);
const cguApproveMock = vi.mocked(cguStore.approveCgu);
const listCurrentAllocationsMock = vi.mocked(cguStore.listCurrentAllocations);

const ACTOR = "29000000-0000-4000-8000-0000000000aa";
const APPROVER = "29000000-0000-4000-8000-0000000000bb";
const ASSET_ID = "29000000-0000-4000-8000-0000000000d1";
const ASSET2_ID = "29000000-0000-4000-8000-0000000000d2";
const CGU_ID = "29000000-0000-4000-8000-0000000000c1";
const GW_ID = "29000000-0000-4000-8000-0000000000g1";
const WORKSHEET_ID = "29000000-0000-4000-8000-0000000000t1";
const FACT_ID = "29000000-0000-4000-8000-0000000000f1";

/** The fixture asset row (the ifrs-plane projection). */
function assetRow(id: string, code: string, overrides?: Partial<AssetExtensionRow>): AssetExtensionRow {
  return {
    id,
    code,
    name: `The ${code} fixture`,
    nameAr: "أصل الاختبار",
    status: "ACTIVE",
    cost: "12000.0000",
    hfsStatus: null,
    hfsCriteria: { items: [] },
    hfsCostsToSell: null,
    hfsClassifiedAt: null,
    hfsRemeasuredAt: null,
    isInvestmentProperty: false,
    ipModel: null,
    ...overrides,
  };
}

/** The fixture CGU row (the register's own projection). */
function cguRow(overrides?: Partial<CguRow>): CguRow {
  return {
    id: CGU_ID,
    code: "W290-CGU-01",
    name: "The plant cash-generating unit",
    nameAr: "وحدة توليد النقد",
    description: null,
    status: "ACTIVE",
    approvedBy: APPROVER,
    approvedAt: "2026-12-19T00:00:00.000Z",
    createdBy: ACTOR,
    version: 2,
    createdAt: "2026-12-18T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
    ...overrides,
  };
}

function allocationRow(assetId: string, overrides?: Partial<CguAllocationRow>): CguAllocationRow {
  return {
    id: `29000000-0000-4000-8000-${assetId.slice(-12)}`,
    assetId,
    assetCode: assetId === ASSET_ID ? "W290-ASSET-01" : "W290-ASSET-02",
    cguId: CGU_ID,
    cguCode: "W290-CGU-01",
    effectiveFrom: "2026-12-19T00:00:00.000Z",
    effectiveTo: null,
    reason: "the fixture allocation",
    createdBy: APPROVER,
    version: 1,
    createdAt: "2026-12-19T00:00:00.000Z",
    ...overrides,
  };
}

function goodwillRow(overrides?: Partial<GoodwillImpairmentRow>): GoodwillImpairmentRow {
  return {
    id: GW_ID,
    code: "W290-GW-01",
    description: "The fixture goodwill row (the W-291 register's shape)",
    grossAmount: "3000.0000",
    accumulatedImpairment: "0.0000",
    carrying: "3000.0000",
    status: "ACTIVE",
    ...overrides,
  };
}

/** The complete IAS 36.12 indicator checklist (the honest present/
 * absent record — two indicators firing, five recorded absent). */
const COMPLETE_CHECKLIST = {
  items: IMPAIRMENT_INDICATOR_CODES.map((code) => ({
    code,
    present: code === "MARKET_VALUE_DECLINE" || code === "OBSOLESCENCE_OR_DAMAGE",
  })),
};

/** The fixture test row (the append-only ledger's own projection). */
function testRow(overrides?: Partial<ImpairmentTestRow>): ImpairmentTestRow {
  return {
    id: WORKSHEET_ID,
    code: "W290-CGU-T1",
    testType: "CGU",
    assetId: null,
    cguId: CGU_ID,
    indicatorChecklist: COMPLETE_CHECKLIST,
    fvlctsAmount: "12500.0000",
    viuAmount: "9504.1322",
    recoverableAmount: "12500.0000",
    carryingAmount: "20000.0000",
    impairmentAmount: "7500.0000",
    reversalAmount: "0.0000",
    resultRows: { allocations: [] },
    status: "DRAFT",
    createdBy: ACTOR,
    version: 1,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
    ...overrides,
  };
}

/** The derived insert return (the append-only ledger's own INSERT —
 * the mock returns the row the store would hand back). */
function insertTestCapture(input: InsertTestInput): ImpairmentTestRow {
  return testRow({
    ...input,
    id: input.status === "DRAFT" ? WORKSHEET_ID : FACT_ID,
    version: 1,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
  });
}

/** The fresh services with the audit + posting mocks (the
 * direct-construction shape — the engine seam faked, never re-run). */
function newServices() {
  const audit = { record: vi.fn() };
  const post = vi.fn();
  return {
    audit,
    post,
    cgu: new CguService(audit as never),
    service: new ImpairmentService(audit as never, { post } as never),
  };
}

/** Wire the ASSET-plane carrying fold: register basis 12,000 − 2,000
 * accumulated = 10,000; the caller's own accumulated impairment. */
function wireAssetCarrying(accumulated: string): void {
  findAssetExtensionMock.mockResolvedValue(assetRow(ASSET_ID, "W290-ASSET-01"));
  currentBasisMock.mockResolvedValue({ grossValue: "12000.0000", accumulated: "2000.0000" });
  assetAccumulatedMock.mockResolvedValue(accumulated);
}

/** Wire the CGU-plane carrying fold: two members (10,000 + 7,000) +
 * one goodwill row (3,000) = 20,000 carrying at the act's moment. */
function wireCguCarrying(overrides?: {
  assetAccumulated?: Record<string, string>;
  goodwill?: GoodwillImpairmentRow[];
}): void {
  cguFindByIdMock.mockResolvedValue(cguRow());
  listCurrentAllocationsMock.mockResolvedValue([
    allocationRow(ASSET_ID),
    allocationRow(ASSET2_ID),
  ]);
  findAssetExtensionMock.mockImplementation(async (id: string) =>
    id === ASSET_ID
      ? assetRow(ASSET_ID, "W290-ASSET-01")
      : id === ASSET2_ID
        ? assetRow(ASSET2_ID, "W290-ASSET-02", { cost: "8000.0000" })
        : undefined,
  );
  currentBasisMock.mockImplementation(async (id: string) =>
    id === ASSET_ID
      ? { grossValue: "12000.0000", accumulated: "2000.0000" }
      : { grossValue: "8000.0000", accumulated: "1000.0000" },
  );
  const accumulated = overrides?.assetAccumulated ?? {
    [ASSET_ID]: "0.0000",
    [ASSET2_ID]: "0.0000",
  };
  assetAccumulatedMock.mockImplementation(async (id: string) => accumulated[id] ?? "0.0000");
  listGoodwillMock.mockResolvedValue(overrides?.goodwill ?? [goodwillRow()]);
}

beforeEach(() => {
  vi.clearAllMocks();
  insertTestMock.mockImplementation(async (input: InsertTestInput) => insertTestCapture(input));
});

describe("PHASE-066 W-290 (i) — the IAS 36.12 indicator checklist gate", () => {
  it("the closed vocabulary's pure floor parses the complete checklist (seven indicators)", () => {
    const parsed = impairmentChecklistFloor(COMPLETE_CHECKLIST);
    expect(parsed.items).toHaveLength(7);
    const gap = impairmentChecklistGap(parsed);
    expect(gap.complete).toBe(true);
    expect(gap.missing).toEqual([]);
    expect(gap.unrecorded).toEqual([]);
  });

  it("unknown codes, duplicates, malformed shapes, and a missing present flag refuse typed — never a best-effort parse", () => {
    expect(() =>
      impairmentChecklistFloor({ items: [{ code: "ON_A_WHIM", present: true }] }),
    ).toThrow(ImpairmentChecklistInvalidError);
    expect(() =>
      impairmentChecklistFloor({
        items: [
          { code: "MARKET_VALUE_DECLINE", present: true },
          { code: "MARKET_VALUE_DECLINE", present: false },
        ],
      }),
    ).toThrow(ImpairmentChecklistInvalidError);
    expect(() =>
      impairmentChecklistFloor({ items: [{ code: "MARKET_VALUE_DECLINE", present: "yes" }] }),
    ).toThrow(ImpairmentChecklistInvalidError);
    expect(() => impairmentChecklistFloor([])).toThrow(ImpairmentChecklistInvalidError);
    expect(() => impairmentChecklistFloor("nope")).toThrow(ImpairmentChecklistInvalidError);
  });

  it("THE COMPLETENESS DERIVATION: a missing indicator surfaces in the gap; the all-absent assessment is the honest complete record", () => {
    const missingOne = impairmentChecklistFloor({
      items: IMPAIRMENT_INDICATOR_CODES.filter((code) => code !== "WORSE_THAN_EXPECTED_PERFORMANCE").map(
        (code) => ({ code, present: false }),
      ),
    });
    expect(impairmentChecklistGap(missingOne)).toEqual({
      missing: ["WORSE_THAN_EXPECTED_PERFORMANCE"],
      unrecorded: [],
      complete: false,
    });
    // the annual-test discipline: recording every indicator ABSENT is
    // the tenant's honest assessment, never a required-present floor.
    const allAbsent = impairmentChecklistFloor({
      items: IMPAIRMENT_INDICATOR_CODES.map((code) => ({ code, present: false })),
    });
    expect(impairmentChecklistGap(allAbsent).complete).toBe(true);
  });

  it("THE «NO CHECKLIST» FAILURE PACK: an incomplete or absent checklist refuses typed with ZERO writes", async () => {
    const { service } = newServices();
    wireCguCarrying();
    await expect(
      service.createTest(
        {
          code: "W290-CGU-T1",
          testType: "CGU",
          cguId: CGU_ID,
          checklist: {
            items: IMPAIRMENT_INDICATOR_CODES.filter((code) => code !== "OBSOLESCENCE_OR_DAMAGE").map(
              (code) => ({ code, present: true }),
            ),
          },
          fvlcts: { amount: "12500.0000", evidence: "the W-290 fixture: the valuation report" },
          viu: null,
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ImpairmentChecklistIncompleteError);
    await expect(
      service.createTest(
        {
          code: "W290-CGU-T1",
          testType: "CGU",
          cguId: CGU_ID,
          checklist: undefined,
          fvlcts: { amount: "12500.0000", evidence: "the W-290 fixture: the valuation report" },
          viu: null,
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ImpairmentChecklistIncompleteError);
    expect(insertTestMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-290 (ii) — the recoverable amount (FVCTS vs VIU — the higher-of)", () => {
  it("THE VIU FOLD discounts the documented projections exactly (IAS 36.9's present value)", () => {
    expect(
      viuOf(
        [
          { period: 1, netCashFlow: "5000.0000" },
          { period: 2, netCashFlow: "6000.0000" },
        ],
        "0.1",
      ),
    ).toBe("9504.1322");
    expect(viuOf([{ period: 1, netCashFlow: "1100.0000" }], "0.1")).toBe("1000.0000");
  });

  it("the VIU floors: a negative present value, a bad period, a duplicate period, and a percent-shaped rate refuse typed", () => {
    expect(() =>
      viuOf(
        [
          { period: 1, netCashFlow: "-100.0000" },
          { period: 2, netCashFlow: "50.0000" },
        ],
        "0.1",
      ),
    ).toThrow(ImpairmentAmountInvalidError);
    expect(() => viuOf([{ period: 0, netCashFlow: "100.0000" }], "0.1")).toThrow(
      ImpairmentAmountInvalidError,
    );
    expect(() =>
      viuOf(
        [
          { period: 1, netCashFlow: "100.0000" },
          { period: 1, netCashFlow: "100.0000" },
        ],
        "0.1",
      ),
    ).toThrow(ImpairmentAmountInvalidError);
    expect(() => viuOf([], "0.1")).toThrow(ImpairmentAmountInvalidError);
    // THE DISCOUNT-RATE BAND: an annual decimal fraction, never a
    // percent figure — 8.75% entered as "8.75" refuses typed.
    expect(impairmentDiscountRateFloor("0.0875")).toBe("0.0875");
    expect(() => impairmentDiscountRateFloor("8.75")).toThrow(ImpairmentAmountInvalidError);
    expect(() => impairmentDiscountRateFloor("0")).toThrow(ImpairmentAmountInvalidError);
    expect(() => impairmentAmountFloor("-1", "fvlcts amount")).toThrow(ImpairmentAmountInvalidError);
    expect(() => impairmentAmountFloor("9000.12345", "fvlcts amount")).toThrow(
      ImpairmentAmountInvalidError,
    );
  });

  it("THE HIGHER-OF LAW (IAS 36.6): the recoverable amount is the higher of FVCTS and VIU; at least one leg or the typed refusal", () => {
    expect(() => recoverableOf(null, null)).toThrow(ImpairmentAmountInvalidError);
    expect(recoverableOf("12500.0000", null)).toEqual({
      recoverable: "12500.0000",
      basis: "FVCTS",
    });
    expect(recoverableOf(null, "9504.1322")).toEqual({ recoverable: "9504.1322", basis: "VIU" });
    // both legs entered — the VIU wins when it stands higher.
    expect(recoverableOf("9000.0000", "9504.1322")).toEqual({
      recoverable: "9504.1322",
      basis: "VIU",
    });
    expect(recoverableOf("12500.0000", "9504.1322")).toEqual({
      recoverable: "12500.0000",
      basis: "FVCTS",
    });
    expect(recoverableOf("9504.1322", "9504.1322")).toEqual({
      recoverable: "9504.1322",
      basis: "BOTH_EQUAL",
    });
  });

  it("THE WORKSHEET lands DRAFT with both legs entered and the FVCTS leg standing higher (NO posting — the D-05 worksheet mode)", async () => {
    const { service, post } = newServices();
    wireCguCarrying();
    findTestByCodeMock.mockResolvedValue(undefined);
    const row = await service.createTest(
      {
        code: "W290-CGU-T1",
        testType: "CGU",
        cguId: CGU_ID,
        checklist: COMPLETE_CHECKLIST,
        fvlcts: { amount: "12500.0000", evidence: "the W-290 fixture: the valuation report VR-2026/12" },
        viu: {
          projections: [
            { period: 1, netCashFlow: "5000.0000" },
            { period: 2, netCashFlow: "6000.0000" },
          ],
          discountRate: "0.1",
          evidence: "the W-290 fixture: the board-approved 053 forecast FC-2026/11",
        },
      },
      ACTOR,
    );
    expect(row.status).toBe("DRAFT");
    expect(insertTestMock).toHaveBeenCalledTimes(1);
    expect(insertTestMock).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "W290-CGU-T1",
        testType: "CGU",
        status: "DRAFT",
        carryingAmount: "20000.0000",
        fvlctsAmount: "12500.0000",
        viuAmount: "9504.1322",
        recoverableAmount: "12500.0000",
        impairmentAmount: "7500.0000",
      }),
    );
    // THE PROPOSED LADDER on the worksheet's own result rows (the
    // goodwill-first + the pro-rata math — (iii)'s own law).
    const captured = insertTestMock.mock.calls[0]![0] as InsertTestInput;
    expect(captured.resultRows.allocations).toEqual([
      { kind: "IMPAIRMENT_LOSS", goodwillId: GW_ID, goodwillCode: "W290-GW-01", amount: "3000.0000" },
      { kind: "IMPAIRMENT_LOSS", assetId: ASSET_ID, assetCode: "W290-ASSET-01", amount: "2647.0588" },
      { kind: "IMPAIRMENT_LOSS", assetId: ASSET2_ID, assetCode: "W290-ASSET-02", amount: "1852.9412" },
    ]);
    // the worksheet mode posts NOTHING (the completion is the
    // approver's own act).
    expect(post).not.toHaveBeenCalled();
  });

  it("the VIU leg wins when it stands higher (both legs entered, the higher-of decides the impairment)", async () => {
    const { service } = newServices();
    wireAssetCarrying("0.0000");
    findTestByCodeMock.mockResolvedValue(undefined);
    await service.createTest(
      {
        code: "W290-ASSET-T2",
        testType: "ASSET",
        assetId: ASSET_ID,
        checklist: COMPLETE_CHECKLIST,
        fvlcts: { amount: "9000.0000", evidence: "the W-290 fixture: the market letter" },
        viu: {
          projections: [
            { period: 1, netCashFlow: "5000.0000" },
            { period: 2, netCashFlow: "6000.0000" },
          ],
          discountRate: "0.1",
          evidence: "the W-290 fixture: the 053 forecast",
        },
      },
      ACTOR,
    );
    expect(insertTestMock).toHaveBeenCalledWith(
      expect.objectContaining({
        fvlctsAmount: "9000.0000",
        viuAmount: "9504.1322",
        recoverableAmount: "9504.1322",
        carryingAmount: "10000.0000",
        impairmentAmount: "495.8678",
      }),
    );
  });

  it("a no-loss measurement (recoverable ≥ carrying) lands the honest zero impairment with the empty ladder", async () => {
    const { service } = newServices();
    wireAssetCarrying("0.0000");
    findTestByCodeMock.mockResolvedValue(undefined);
    await service.createTest(
      {
        code: "W290-ASSET-T3",
        testType: "ASSET",
        assetId: ASSET_ID,
        checklist: COMPLETE_CHECKLIST,
        fvlcts: { amount: "10500.0000", evidence: "the W-290 fixture: the market letter" },
        viu: null,
      },
      ACTOR,
    );
    const captured = insertTestMock.mock.calls[0]![0] as InsertTestInput;
    expect(captured.impairmentAmount).toBe("0.0000");
    expect(captured.resultRows.allocations).toEqual([]);
  });
});

describe("PHASE-066 W-290 (iii) — the CGU allocation ladder (IAS 36.104)", () => {
  const ASSET_MEMBER = { kind: "ASSET" as const, id: ASSET_ID, code: "W290-ASSET-01", carrying: "10000.0000" };
  const ASSET2_MEMBER = { kind: "ASSET" as const, id: ASSET2_ID, code: "W290-ASSET-02", carrying: "7000.0000" };
  const GOODWILL_MEMBER = { kind: "GOODWILL" as const, id: GW_ID, code: "W290-GW-01", carrying: "3000.0000" };

  it("GOODWILL FIRST, then the other assets pro-rata by carrying — Σ allocations = the loss EXACTLY", () => {
    const rows = lossAllocationLadder("7500.0000", [GOODWILL_MEMBER], [ASSET_MEMBER, ASSET2_MEMBER]);
    expect(rows).toEqual([
      { kind: "IMPAIRMENT_LOSS", goodwillId: GW_ID, goodwillCode: "W290-GW-01", amount: "3000.0000" },
      { kind: "IMPAIRMENT_LOSS", assetId: ASSET_ID, assetCode: "W290-ASSET-01", amount: "2647.0588" },
      { kind: "IMPAIRMENT_LOSS", assetId: ASSET2_ID, assetCode: "W290-ASSET-02", amount: "1852.9412" },
    ]);
    const sum = rows.reduce((acc, row) => acc + Number.parseFloat(row.amount), 0);
    expect(sum).toBeCloseTo(7500, 10);
  });

  it("a loss the goodwill rung alone absorbs never reaches the assets (the standard's own order)", () => {
    const rows = lossAllocationLadder(
      "2000.0000",
      [
        GOODWILL_MEMBER,
        { kind: "GOODWILL", id: "29000000-0000-4000-8000-0000000000g2", code: "W290-GW-02", carrying: "1000.0000" },
      ],
      [ASSET_MEMBER, ASSET2_MEMBER],
    );
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.goodwillId !== undefined)).toBe(true);
    expect(rows[0]!.amount).toBe("1500.0000");
    expect(rows[1]!.amount).toBe("500.0000");
  });

  it("the honest floors: a negative loss and an unplaceable remainder refuse typed", () => {
    expect(() => lossAllocationLadder("-1.0000", [], [ASSET_MEMBER])).toThrow(
      ImpairmentAmountInvalidError,
    );
    expect(() =>
      lossAllocationLadder("1000.0000", [], [
        { kind: "ASSET", id: ASSET_ID, code: "W290-ASSET-01", carrying: "500.0000" },
      ]),
    ).toThrow(ImpairmentTestStateError);
  });

  it("THE CAPPED REVERSAL LADDER: never above any member's own accumulated balance; the above-cap recovery refuses typed", () => {
    const members = [
      { kind: "GOODWILL" as const, id: GW_ID, code: "W290-GW-01", carrying: "0.0000", accumulated: "3000.0000" },
      { kind: "ASSET" as const, id: ASSET_ID, code: "W290-ASSET-01", carrying: "7352.9412", accumulated: "2647.0588" },
      { kind: "ASSET" as const, id: ASSET2_ID, code: "W290-ASSET-02", carrying: "5147.0588", accumulated: "1852.9412" },
    ];
    const rows = reversalAllocationLadder("2500.0000", members);
    expect(rows).toEqual([
      { kind: "REVERSAL", goodwillId: GW_ID, goodwillCode: "W290-GW-01", amount: "1000.0000" },
      { kind: "REVERSAL", assetId: ASSET_ID, assetCode: "W290-ASSET-01", amount: "882.3529" },
      { kind: "REVERSAL", assetId: ASSET2_ID, assetCode: "W290-ASSET-02", amount: "617.6471" },
    ]);
    // the BR-109 typed refusal at the ladder's own plane: the
    // recovery above the Σ accumulated balance never clamps silently.
    expect(() => reversalAllocationLadder("7500.0001", members)).toThrow(
      ImpairmentReversalCapExceededError,
    );
    expect(() => reversalAllocationLadder("0.0000", members)).toThrow(ImpairmentTestStateError);
  });
});

describe("PHASE-066 W-290 (iv) — the D-05 evidence law (no measurement without its cited source)", () => {
  it("the pure floor: absent/blank/over-long evidence refuses typed; the trimmed citation stands", () => {
    expect(impairmentEvidenceFloor("  the valuation report VR-2026/12  ", "the FVCTS leg")).toBe(
      "the valuation report VR-2026/12",
    );
    expect(() => impairmentEvidenceFloor("   ", "the FVCTS leg")).toThrow(
      ImpairmentEvidenceRequiredError,
    );
    expect(() => impairmentEvidenceFloor(null, "the VIU leg")).toThrow(
      ImpairmentEvidenceRequiredError,
    );
    expect(() => impairmentEvidenceFloor("x".repeat(2_001), "the VIU leg")).toThrow(
      ImpairmentEvidenceRequiredError,
    );
  });

  it("THE WORKSHEET REFUSES without the cited source on EVERY provided leg — zero writes", async () => {
    const { service } = newServices();
    wireAssetCarrying("0.0000");
    findTestByCodeMock.mockResolvedValue(undefined);
    await expect(
      service.createTest(
        {
          code: "W290-ASSET-T4",
          testType: "ASSET",
          assetId: ASSET_ID,
          checklist: COMPLETE_CHECKLIST,
          fvlcts: { amount: "9000.0000", evidence: "   " },
          viu: null,
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ImpairmentEvidenceRequiredError);
    await expect(
      service.createTest(
        {
          code: "W290-ASSET-T4",
          testType: "ASSET",
          assetId: ASSET_ID,
          checklist: COMPLETE_CHECKLIST,
          fvlcts: null,
          viu: {
            projections: [{ period: 1, netCashFlow: "11000.0000" }],
            discountRate: "0.1",
            evidence: "",
          },
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ImpairmentEvidenceRequiredError);
    expect(insertTestMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-290 (v) — the D-15 SoD approval gate (the author never approves/posts their own act)", () => {
  it("THE CGU REGISTER: the authoring act lands DRAFT; the author's own approval REFUSES typed with ZERO residue", async () => {
    const { cgu } = newServices();
    cguFindByIdMock.mockResolvedValue(cguRow({ status: "DRAFT", approvedBy: null, approvedAt: null }));
    await expect(cgu.approveCgu(CGU_ID, ACTOR)).rejects.toBeInstanceOf(CguSodRefusedError);
    expect(cguApproveMock).not.toHaveBeenCalled();
    // a DIFFERENT actor holding ifrs.impairment.approve activates the
    // definition (the review pair stamps the act).
    cguApproveMock.mockResolvedValue(cguRow({}));
    const approved = await cgu.approveCgu(CGU_ID, APPROVER);
    expect(approved.status).toBe("ACTIVE");
    expect(approved.approvedBy).toBe(APPROVER);
    expect(approved.approvedAt).not.toBeNull();
  });

  it("the CGU ladder + the allocation floors refuse typed (the D-15 register law)", async () => {
    const { cgu } = newServices();
    // only a DRAFT row's metadata edits (an ACTIVE row's definition
    // facts are frozen behind the gate).
    cguFindByIdMock.mockResolvedValue(cguRow());
    await expect(
      cgu.updateCgu(CGU_ID, { name: "a renamed unit" }, ACTOR),
    ).rejects.toBeInstanceOf(CguStatusInvalidError);
    // a retired CGU never re-enters.
    await expect(cgu.approveCgu(CGU_ID, APPROVER)).rejects.toBeInstanceOf(CguStatusInvalidError);
    // only an ACTIVE unit takes allocations; no membership change
    // without its documented rationale.
    cguFindByIdMock.mockResolvedValue(cguRow({ status: "DRAFT" }));
    await expect(
      cgu.allocateAsset(CGU_ID, { assetId: ASSET_ID, reason: "a reason" }, APPROVER),
    ).rejects.toBeInstanceOf(CguAllocationStateError);
    cguFindByIdMock.mockResolvedValue(cguRow());
    findAssetExtensionMock.mockResolvedValue(assetRow(ASSET_ID, "W290-ASSET-01"));
    await expect(
      cgu.allocateAsset(CGU_ID, { assetId: ASSET_ID, reason: "   " }, APPROVER),
    ).rejects.toBeInstanceOf(CguAllocationReasonRequiredError);
    expect(cguReasonFloor("  the documented rationale  ", "W290-ASSET-01", "W290-CGU-01")).toBe(
      "the documented rationale",
    );
  });

  it("THE POSTING ACT: the worksheet's own author never posts it — zero residue", async () => {
    const { service, post } = newServices();
    findTestByIdMock.mockResolvedValue(testRow());
    wireCguCarrying();
    await expect(service.postTest(WORKSHEET_ID, ACTOR)).rejects.toBeInstanceOf(
      ImpairmentSodRefusedError,
    );
    expect(post).not.toHaveBeenCalled();
    expect(insertTestMock).not.toHaveBeenCalled();
  });

  it("the double-post guard: a worksheet posts exactly once (a re-test is a NEW worksheet)", async () => {
    const { service, post } = newServices();
    findTestByIdMock.mockResolvedValue(testRow());
    findPostedFactMock.mockResolvedValue(testRow({ id: FACT_ID, status: "COMPLETED", code: "W290-CGU-T1-P1" }));
    await expect(service.postTest(WORKSHEET_ID, APPROVER)).rejects.toBeInstanceOf(
      ImpairmentTestStateError,
    );
    expect(post).not.toHaveBeenCalled();
    expect(insertTestMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-290 (vi) — the posting act (the G-81 loss journal through the engine seam)", () => {
  it("THE LOSS JOURNAL: DR IMPAIRMENT_LOSS · CR ACCUMULATED_IMPAIRMENT at the loss, source impairment_test:{worksheetId}:post", async () => {
    const { service, post } = newServices();
    findTestByIdMock.mockResolvedValue(testRow());
    findPostedFactMock.mockResolvedValue(undefined);
    wireCguCarrying();
    adjustGoodwillMock.mockResolvedValue(goodwillRow({ accumulatedImpairment: "3000.0000", carrying: "0.0000" }));
    countFactsMock.mockResolvedValue(0);
    post.mockResolvedValue({ journalEntryId: "je-1", entryNo: "JE-2026-000001", idempotentReplay: false });

    const result = await service.postTest(WORKSHEET_ID, APPROVER);
    expect(result.impairment).toBe("7500.0000");
    expect(result.journalEntryId).toBe("je-1");
    expect(result.entryNo).toBe("JE-2026-000001");
    expect(post).toHaveBeenCalledTimes(1);
    const spec = post.mock.calls[0]![0] as unknown as {
      source: { docType: string; docId: string; operation: string };
      currency: string;
      lines: { purpose: string; direction: string; amount: string }[];
    };
    expect(spec.source).toEqual({ docType: IMPAIRMENT_SOURCE_TYPE, docId: WORKSHEET_ID, operation: "post" });
    expect(spec.currency).toBe("SAR");
    expect(
      spec.lines.map((line) => ({
        purpose: line.purpose,
        direction: line.direction,
        amount: line.amount,
      })),
    ).toEqual([
      { purpose: IMPAIRMENT_LOSS_PURPOSE, direction: "DEBIT", amount: "7500.0000" },
      { purpose: ACCUMULATED_IMPAIRMENT_PURPOSE, direction: "CREDIT", amount: "7500.0000" },
    ]);
    // THE COMPLETED FACT ROW on the append-only ledger + the goodwill
    // rung's own accumulated adjustment.
    expect(insertTestMock).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "W290-CGU-T1-P1",
        status: "COMPLETED",
        impairmentAmount: "7500.0000",
        resultRows: expect.objectContaining({
          sourceTestId: WORKSHEET_ID,
          journalEntryId: "je-1",
        }),
      }),
    );
    expect(adjustGoodwillMock).toHaveBeenCalledWith(GW_ID, "3000.0000");
  });

  it("the fresh re-derivation: the membership + carrying at the posting act's own moment (a no-loss measurement completes WITHOUT a journal)", async () => {
    const { service, post } = newServices();
    findTestByIdMock.mockResolvedValue(
      testRow({ recoverableAmount: "21000.0000", impairmentAmount: "0.0000", resultRows: { allocations: [] } }),
    );
    findPostedFactMock.mockResolvedValue(undefined);
    wireCguCarrying();
    const result = await service.postTest(WORKSHEET_ID, APPROVER);
    expect(result.impairment).toBe("0.0000");
    expect(result.journalEntryId).toBeNull();
    expect(post).not.toHaveBeenCalled();
    expect(insertTestMock).toHaveBeenCalledWith(
      expect.objectContaining({ status: "COMPLETED", impairmentAmount: "0.0000" }),
    );
  });
});

describe("PHASE-066 W-290 (vii) — the BR-109 capped reversal (the G-82 mirror journal)", () => {
  /** The ASSET-plane prior fact: carrying 8,500 (10,000 register −
   * 1,500 accumulated impairment) with the 1,500 cap standing. */
  function priorFact(overrides?: Partial<ImpairmentTestRow>): ImpairmentTestRow {
    return testRow({
      id: FACT_ID,
      code: "W290-ASSET-T1-P1",
      testType: "ASSET",
      assetId: ASSET_ID,
      cguId: null,
      fvlctsAmount: "8500.0000",
      viuAmount: null,
      recoverableAmount: "8500.0000",
      carryingAmount: "10000.0000",
      impairmentAmount: "1500.0000",
      status: "COMPLETED",
      createdBy: APPROVER,
      resultRows: { sourceTestId: WORKSHEET_ID, allocations: [] },
      ...overrides,
    });
  }

  it("the in-cap recovery posts the mirror journal (DR ACCUMULATED_IMPAIRMENT · CR IMPAIRMENT_LOSS)", async () => {
    const { service, post } = newServices();
    findTestByIdMock.mockResolvedValue(priorFact());
    wireAssetCarrying("1500.0000");
    countFactsMock.mockResolvedValue(0);
    post.mockResolvedValue({ journalEntryId: "je-2", entryNo: "JE-2026-000002", idempotentReplay: false });

    const result = await service.reverseTest(
      FACT_ID,
      { fvlcts: { amount: "9200.0000", evidence: "the W-290 fixture: the recovery valuation" }, viu: null },
      APPROVER,
    );
    expect(result.reversal).toBe("700.0000");
    expect(result.cap).toBe("1500.0000");
    const spec = post.mock.calls[0]![0] as unknown as {
      source: { docType: string; docId: string; operation: string };
      lines: { purpose: string; direction: string; amount: string }[];
    };
    expect(spec.source).toEqual({ docType: IMPAIRMENT_SOURCE_TYPE, docId: FACT_ID, operation: "reverse" });
    expect(
      spec.lines.map((line) => ({
        purpose: line.purpose,
        direction: line.direction,
        amount: line.amount,
      })),
    ).toEqual([
      { purpose: ACCUMULATED_IMPAIRMENT_PURPOSE, direction: "DEBIT", amount: "700.0000" },
      { purpose: IMPAIRMENT_LOSS_PURPOSE, direction: "CREDIT", amount: "700.0000" },
    ]);
    // the reversal fact is a NEW row on the append-only ledger.
    expect(insertTestMock).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "W290-ASSET-T1-P1-REV1",
        status: "COMPLETED",
        impairmentAmount: "0.0000",
        reversalAmount: "700.0000",
      }),
    );
  });

  it("the above-cap recovery REFUSES typed — never a silent clamp (zero residue)", async () => {
    const { service, post } = newServices();
    findTestByIdMock.mockResolvedValue(priorFact());
    wireAssetCarrying("1500.0000");
    await expect(
      service.reverseTest(
        FACT_ID,
        { fvlcts: { amount: "11800.0000", evidence: "the W-290 fixture: the recovery valuation" }, viu: null },
        APPROVER,
      ),
    ).rejects.toBeInstanceOf(ImpairmentReversalCapExceededError);
    expect(post).not.toHaveBeenCalled();
    expect(insertTestMock).not.toHaveBeenCalled();
  });

  it("a recovery with NO accumulated balance refuses typed (the cap is zero); a no-impairment-to-recover measurement refuses typed", async () => {
    const { service, post } = newServices();
    findTestByIdMock.mockResolvedValue(priorFact());
    wireAssetCarrying("0.0000");
    // recoverable 10,500 vs the 10,000 carrying → a 500 recovery —
    // ABOVE the zero cap (no prior loss stands to reverse).
    await expect(
      service.reverseTest(
        FACT_ID,
        { fvlcts: { amount: "10500.0000", evidence: "the W-290 fixture" }, viu: null },
        APPROVER,
      ),
    ).rejects.toBeInstanceOf(ImpairmentReversalCapExceededError);
    // the no-op law: recoverable at or below the carrying has no
    // recovery to reverse (the impairment direction's own
    // re-measurement is the fresh worksheet).
    await expect(
      service.reverseTest(
        FACT_ID,
        { fvlcts: { amount: "8500.0000", evidence: "the W-290 fixture" }, viu: null },
        APPROVER,
      ),
    ).rejects.toBeInstanceOf(ImpairmentTestStateError);
    expect(post).not.toHaveBeenCalled();
  });

  it("only a posted fact reverses: a DRAFT worksheet and a reversal fact both refuse typed", async () => {
    const { service, post } = newServices();
    findTestByIdMock.mockResolvedValue(testRow());
    await expect(
      service.reverseTest(
        WORKSHEET_ID,
        { fvlcts: { amount: "22000.0000", evidence: "the W-290 fixture" }, viu: null },
        APPROVER,
      ),
    ).rejects.toBeInstanceOf(ImpairmentTestStateError);
    findTestByIdMock.mockResolvedValue(
      priorFact({ reversalAmount: "700.0000", code: "W290-ASSET-T1-P1-REV1" }),
    );
    await expect(
      service.reverseTest(
        FACT_ID,
        { fvlcts: { amount: "22000.0000", evidence: "the W-290 fixture" }, viu: null },
        APPROVER,
      ),
    ).rejects.toBeInstanceOf(ImpairmentTestStateError);
    expect(post).not.toHaveBeenCalled();
    expect(insertTestMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-290 (viii) — the typed refusals + the routes registry", () => {
  it("THE EXACTLY-ONE-TARGET SHAPE LAW: an ASSET test carries its asset ref and no CGU ref; a CGU test the mirror", async () => {
    const { service } = newServices();
    wireAssetCarrying("0.0000");
    await expect(
      service.createTest(
        {
          code: "W290-ASSET-T5",
          testType: "ASSET",
          assetId: ASSET_ID,
          cguId: CGU_ID,
          checklist: COMPLETE_CHECKLIST,
          fvlcts: { amount: "9000.0000", evidence: "the W-290 fixture" },
          viu: null,
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ImpairmentTestStateError);
    await expect(
      service.createTest(
        {
          code: "W290-CGU-T5",
          testType: "CGU",
          cguId: null,
          checklist: COMPLETE_CHECKLIST,
          fvlcts: { amount: "9000.0000", evidence: "the W-290 fixture" },
          viu: null,
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ImpairmentTestStateError);
    // the code shapes: the house ^[A-Z0-9._-]{2,34}$ class + the uq
    // conflict floor.
    expect(IMPAIRMENT_CODE_SHAPE.test("W290-CGU-T1")).toBe(true);
    await expect(
      service.createTest(
        {
          code: "w290-lowercase",
          testType: "ASSET",
          assetId: ASSET_ID,
          checklist: COMPLETE_CHECKLIST,
          fvlcts: { amount: "9000.0000", evidence: "the W-290 fixture" },
          viu: null,
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ImpairmentAmountInvalidError);
    findTestByCodeMock.mockResolvedValue(testRow());
    await expect(
      service.createTest(
        {
          code: "W290-ASSET-T5",
          testType: "ASSET",
          assetId: ASSET_ID,
          checklist: COMPLETE_CHECKLIST,
          fvlcts: { amount: "9000.0000", evidence: "the W-290 fixture" },
          viu: null,
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ImpairmentTestStateError);
    expect(insertTestMock).not.toHaveBeenCalled();
  });

  it("the honest floors: an unknown id, an HFS asset, a disposed asset, and a DRAFT CGU all refuse typed", async () => {
    const { service } = newServices();
    findTestByCodeMock.mockResolvedValue(undefined);
    findTestByIdMock.mockResolvedValue(undefined);
    await expect(service.postTest(WORKSHEET_ID, APPROVER)).rejects.toBeInstanceOf(
      ImpairmentTestNotFoundError,
    );
    await expect(service.getTest(WORKSHEET_ID)).rejects.toBeInstanceOf(ImpairmentTestNotFoundError);
    // the IFRS 5 plane owns an HFS asset's measurement (the
    // held-and-used population is the IAS 36 plane's).
    findAssetExtensionMock.mockResolvedValue(assetRow(ASSET_ID, "W290-ASSET-01", { hfsStatus: "HELD_FOR_SALE" }));
    currentBasisMock.mockResolvedValue({ grossValue: "12000.0000", accumulated: "2000.0000" });
    await expect(
      service.createTest(
        {
          code: "W290-ASSET-T6",
          testType: "ASSET",
          assetId: ASSET_ID,
          checklist: COMPLETE_CHECKLIST,
          fvlcts: { amount: "9000.0000", evidence: "the W-290 fixture" },
          viu: null,
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ImpairmentTestStateError);
    findAssetExtensionMock.mockResolvedValue(assetRow(ASSET_ID, "W290-ASSET-01", { status: "DISPOSED" }));
    await expect(
      service.createTest(
        {
          code: "W290-ASSET-T6",
          testType: "ASSET",
          assetId: ASSET_ID,
          checklist: COMPLETE_CHECKLIST,
          fvlcts: { amount: "9000.0000", evidence: "the W-290 fixture" },
          viu: null,
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ImpairmentTestStateError);
    // only an ACTIVE (approved) unit tests.
    cguFindByIdMock.mockResolvedValue(cguRow({ status: "DRAFT" }));
    await expect(
      service.createTest(
        {
          code: "W290-CGU-T6",
          testType: "CGU",
          cguId: CGU_ID,
          checklist: COMPLETE_CHECKLIST,
          fvlcts: { amount: "9000.0000", evidence: "the W-290 fixture" },
          viu: null,
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ImpairmentTestStateError);
    // the unknown asset renders the honest not-found (A7 parity).
    findAssetExtensionMock.mockResolvedValue(undefined);
    await expect(
      service.createTest(
        {
          code: "W290-ASSET-T7",
          testType: "ASSET",
          assetId: ASSET_ID,
          checklist: COMPLETE_CHECKLIST,
          fvlcts: { amount: "9000.0000", evidence: "the W-290 fixture" },
          viu: null,
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(AssetExtensionNotFoundError);
    expect(insertTestMock).not.toHaveBeenCalled();
  });

  it("ROUTE_PERMISSIONS carries the FOURTEEN IAS 36 rows on the 0253-seeded keys (the D-10 SoD split)", () => {
    const rows = ROUTE_PERMISSIONS.filter(
      (rule) =>
        rule.path.startsWith("/api/v1/ifrs/cgus") ||
        rule.path.startsWith("/api/v1/ifrs/impairment-tests"),
    );
    expect(rows).toHaveLength(14);
    expect(rows.map((rule) => `${rule.method} ${rule.path} → ${rule.permission}`)).toEqual([
      "POST /api/v1/ifrs/cgus → ifrs.impairment.manage",
      "GET /api/v1/ifrs/cgus → ifrs.impairment.manage",
      "GET /api/v1/ifrs/cgus/:id → ifrs.impairment.manage",
      "PATCH /api/v1/ifrs/cgus/:id → ifrs.impairment.manage",
      "POST /api/v1/ifrs/cgus/:id/approve → ifrs.impairment.approve",
      "POST /api/v1/ifrs/cgus/:id/retire → ifrs.impairment.approve",
      "POST /api/v1/ifrs/cgus/:id/allocate → ifrs.impairment.approve",
      "POST /api/v1/ifrs/cgus/:id/deallocate → ifrs.impairment.approve",
      "GET /api/v1/ifrs/cgus/:id/allocations → ifrs.impairment.manage",
      "POST /api/v1/ifrs/impairment-tests → ifrs.impairment.manage",
      "GET /api/v1/ifrs/impairment-tests → ifrs.impairment.manage",
      "GET /api/v1/ifrs/impairment-tests/:id → ifrs.impairment.manage",
      "POST /api/v1/ifrs/impairment-tests/:id/post → ifrs.impairment.approve",
      "POST /api/v1/ifrs/impairment-tests/:id/reverse → ifrs.impairment.approve",
    ]);
    // the standing count pin re-anchored in the SAME increment (the
    // jofotara.spec site carries the dated note — 1,845 → 1,859).
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the posted grid immutable, the unposted tail alone re-grids, the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-311 — T-10, dated 2026-12-20): 1,963 → 1,973 — the XBRL family's ten routes (the taxonomy mapping register's six [THE AUTHORING ACT — the statement line → taxonomy concept, ONE concept per line + THE MAPPING BOARD + the single row read + the DRAFT-only content correction + THE ACTIVE GATE + THE RETIRED TERMINAL] + THE TAGGED-FACT GENERATION RUN + THE RUN-HISTORY BOARD + the single run read on ifrs.xbrl.manage + THE EXPORT ACT [the D-09/BR-116 export-blocked law] on ifrs.xbrl.export + the family flag ifrs.structured_reporting) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-310 — T-09, dated 2026-12-20): 1,957 → 1,963 — the NCI family's six routes (THE OWNERSHIP FORMALIZATION ACT [the three 0264 §3 additive columns — the NCI percentage + the D-05 ownership evidence citation + the formalization date; the DR-006 complement law + the partial-goodwill consistency gate] + THE REVOKE ACT [the honest NULLs — never a fabricated zero] + THE OWNERSHIP BOARD + the single row read + THE NCI SHARE OF PROFIT AND EQUITY [the consolidated split over the 034 machinery's own folds, additive-only] + THE PARTIAL-GOODWILL CONSISTENCY BOARD on ifrs.nci.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-309 — T-08, dated 2026-12-20): 1,949 → 1,957 — the hyperinflation family's eight routes (the index-series register's five [THE AUTHORING ACT — the cited official designation D-08 + the cited official-statistics source D-05 · THE INDEX BOARD · the single series read · THE DESIGNATION ACT — the one-active-per-currency supersede ladder · the RETIRED terminal] + THE BOUNDED RESTATEMENT RUN ACT [the D-08/BR-115 designation gate + the G-88 net-monetary gain/loss posting through the engine] + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.hyperinflation.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-308 — T-07, dated 2026-12-20): 1,942 → 1,949 — the actuarial-assumptions family's seven routes (the versioned sourced register's three [THE AUTHORING ACT — every rate SOURCED, D-05 · THE VERSION-WALK BOARD · the ACTIVE version read] + THE ONE-ACTIVE SUPERSEDE ACT + the RETIRED terminal + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.actuarial.manage + the family flag ifrs.ownership; the ±sensitivity WRITE rides the W-307 valuation run act's own route) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-307 — T-06, dated 2026-12-20): 1,934 → 1,942 — the DB-plans family's eight routes (the plan register's six [authoring/board/read/activate/close/retire] + THE VALUATION RUN ACT [the G-87 shape: the service cost + the net interest in P&L, the remeasurements in the equity reserve] + THE POSITION VIEW [the read-only payroll EOS reconciliation, D-16] on ifrs.db-plans.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-306 — T-05, dated 2026-12-20): 1,920 → 1,934 — the SBP plans/grants family's fourteen routes (the plan register's five [authoring/board/read/activate/retire] + the grant register's nine [issuance/board/schedule-view/THE D-06 MANUAL-FALLBACK RECOGNITION LADDER STEP/conditions-met/vest/forfeit-the-remaining-schedule-reversal/cash-settled remeasure/DRAFT-only retire] on ifrs.sbp.manage + the family flag ifrs.ownership — the G-86 vesting-slice shape through the standing engine; the equity class NEVER remeasured, IFRS 2.13) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-305 — T-04, dated 2026-12-20): 1,917 → 1,920 — the contingent-consideration family's three routes (the register board + the instrument/runs read + THE REMEASUREMENT ACT [POST /api/v1/ifrs/contingent-consideration/:combinationId/remeasure — the liability-class P&L remeasurement through the standing engine; the equity class NEVER remeasured, IFRS 3.32] all on ifrs.combinations.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-304 — T-03, dated 2026-12-20): 1,916 → 1,917 — the combination posting-engine act (POST /api/v1/ifrs/combinations/:id/post on ifrs.combinations.manage — the G-85 acquisition journal through the standing engine + the D-07 goodwill landing into the 066 register + the D-10 acquisition-time consolidation entry into the 034 machinery + the BR-114 completeness refusal + the idempotence law) — re-anchored in the SAME increment that adds the row // PHASE-067 (W-303 — T-02, dated 2026-12-19): 1,907 → 1,916 — the IFRS 3 combination family's nine routes (the acquisition register authoring/board/row/patch/retire + the PPA worksheet line + the correction reversal + the worksheet read on ifrs.combinations.manage; THE SoD APPROVAL ACT on the OWNER-ONLY ifrs.combinations.approve — the 0265-seeded keys' first consumers) — re-anchored in the SAME increment that adds the rows // PHASE-066 (W-294 — T-13, dated 2026-12-19): 1,898 → 1,907 — the ECL engine family's nine routes (the evidenced-rate register + the BR-113 worksheet read + the run ledger + the provisions-family movement schedule feed, all on ifrs.ecl.manage — the 0253-seeded key's first consumers) — re-anchored in the SAME increment that adds the rows // PHASE-066 (W-293 — T-08, dated 2026-12-19): 1,890 → 1,898 — the going-concern assessment family's eight routes (the IAS 1 assessment template at period close with the completion gate + the D-16 material-uncertainty drafting surface + the 058 risk-register linkage + the close board probe; the ifrs.going-concern.manage key seeded at 0253, this wave its first consumer — the drafting surface + the close probe ride the 0253-seeded ifrs.disclosures.read) — re-anchored in the SAME increment that adds the rows. The W-292 re-anchor: 1,871 → 1,890 (+19, the provisions + contingencies family).
  });

  it("the typed status ladder at the listing floor (the closed status vocabulary)", async () => {
    const { service } = newServices();
    await expect(service.listTests({ status: "POSTED" })).rejects.toBeInstanceOf(
      ImpairmentTestStateError,
    );
    await expect(service.listTests({ testType: "UNIT" })).rejects.toBeInstanceOf(
      ImpairmentTestStateError,
    );
    expect(store.listTests).not.toHaveBeenCalled();
  });
});
