import { beforeEach, describe, expect, it, vi } from "vitest";

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import {
  AssetExtensionsService,
  HFS_CRITERION_CODES,
  hfsAmountFloor,
  hfsCriteriaFloor,
  hfsCriteriaGap,
  hfsEvidenceFloor,
  hfsOneYearAfter,
  ipModelFloor,
} from "../application/asset-extensions-service";
import {
  AssetExtensionNotFoundError,
  HfsAmountInvalidError,
  HfsClockExpiredError,
  HfsCriteriaIncompleteError,
  HfsCriteriaInvalidError,
  HfsEvidenceRequiredError,
  HfsReversalCapExceededError,
  HfsRemeasureNoOpError,
  HfsStatusInvalidError,
  IpFairValueNotAllowedError,
  IpModelInvalidError,
  IpModelReelectionError,
} from "../domain/ifrs-errors";
import type { AssetExtensionRow } from "../infrastructure/asset-extensions.store";

/**
 * PHASE-066 (W-289 — T-04, CR-42, L2-03/IFRS 5 + L2-04/IAS 40) ·
 * `asset-extensions.spec` — THE ASSET-EXTENSIONS SERVICE's unit battery
 * (the unit law: no DB, no Nest container — the grants.spec +
 * related-party.spec precedents: the store planes + the base-currency
 * reader + the fixed-assets read models faked, the service constructed
 * direct with the audit + posting + revaluation mocks):
 *
 * - (i) **THE IFRS 5 CRITERIA CHECKLIST GATE** (the closed vocabulary's
 *   pure floor + the completeness derivation: every criterion present
 *   AND met or the typed refusal with ZERO writes; unknown codes,
 *   duplicates, and malformed shapes refuse typed — never a
 *   best-effort parse);
 * - (ii) **THE LOWER-OF MEASUREMENT** (the FVLCTS input floors + the
 *   no-op refusal: a remeasurement at or above the carrying posts
 *   nothing, refuses typed);
 * - (iii) **THE BR-112 REVERSAL CAP** (the recovery limited to the
 *   prior write-down — the above-cap recovery REFUSES typed, never a
 *   silent clamp; the in-cap recovery posts the mirror journal);
 * - (iv) **THE WITHIN-A-YEAR CLOCK** (the pure one-year date math +
 *   the stale-clock typed refusal);
 * - (v) **THE D-05 EVIDENCE LAW** (absent/blank evidence refuses typed
 *   — no fair value without its cited source, zero writes);
 * - (vi) **THE HFS STATUS LADDER** (an unclassified asset never
 *   remeasures; the declassification returns the asset to
 *   held-and-used; the WITHDRAWN terminal never re-classifies);
 * - (vii) **THE IAS 40 ELECTION LAW** (the closed fair_value/cost
 *   vocabulary + THE RE-ELECTION REFUSAL — the election is once per
 *   property, IAS 40.30's own law; THE FV-MODEL LAW — the fair-value
 *   update rides the 026 machinery on a fair_value-model property
 *   ONLY);
 * - (viii) THE ROUTES REGISTRY (the nine rows ride the 0253-seeded
 *   keys).
 */

// The mocked ifrs store plane (the grants.spec shape): every function
// faked; the service's module-level import binds here.
vi.mock("../infrastructure/asset-extensions.store", () => ({
  findAssetExtension: vi.fn(),
  listHfsAssets: vi.fn(),
  listIpAssets: vi.fn(),
  classifyAssetHfs: vi.fn(),
  touchAssetHfsRemeasured: vi.fn(),
  updateAssetHfsCostsToSell: vi.fn(),
  declassifyAssetHfs: vi.fn(),
  electAssetIpModel: vi.fn(),
  hfsNetWriteDown: vi.fn(),
  countPostedHfsActs: vi.fn(),
  rentalIncomeTotal: vi.fn(),
  ipTransfersIn: vi.fn(),
}));

// The fixed-assets read models (the register's own NBV/accumulated
// folds + the current-basis contract — consumed never re-implemented).
vi.mock("../../fixed_assets/infrastructure/fixed-assets.store", () => ({
  findAssetById: vi.fn(),
  assetAccumulated: vi.fn(),
  assetNbv: vi.fn(),
  findLastPostedRevaluation: vi.fn(),
}));
vi.mock("../../fixed_assets/application/current-basis", () => ({
  currentBasis: vi.fn(),
}));

// The purpose-resolution read (the engine's account_purposes seam).
vi.mock("../../accounting/infrastructure/accounting.store", () => ({
  findActivePurpose: vi.fn(),
}));

// The base-currency reader (the ambient-tenant probe — faked to the
// fixture tenant's own base, never a DB boot in the unit plane).
vi.mock("../../../infra/settings/setting-reader", () => ({
  ownTenantBaseCurrency: vi.fn().mockResolvedValue("SAR"),
}));

import * as store from "../infrastructure/asset-extensions.store";
import * as faStore from "../../fixed_assets/infrastructure/fixed-assets.store";
import { currentBasis } from "../../fixed_assets/application/current-basis";
import { findActivePurpose } from "../../accounting/infrastructure/accounting.store";

const findAssetExtensionMock = vi.mocked(store.findAssetExtension);
const classifyAssetHfsMock = vi.mocked(store.classifyAssetHfs);
const declassifyAssetHfsMock = vi.mocked(store.declassifyAssetHfs);
const electAssetIpModelMock = vi.mocked(store.electAssetIpModel);
const hfsNetWriteDownMock = vi.mocked(store.hfsNetWriteDown);
const countPostedHfsActsMock = vi.mocked(store.countPostedHfsActs);
const findAssetByIdMock = vi.mocked(faStore.findAssetById);
const currentBasisMock = vi.mocked(currentBasis);
const findActivePurposeMock = vi.mocked(findActivePurpose);

const ACTOR = "28900000-0000-4000-8000-0000000000aa";
const ASSET_ID = "28900000-0000-4000-8000-0000000000d1";
const ADJUSTMENT_ACCOUNT = "28900000-0000-4000-8000-0000000000c1";

/** The fixture asset row (the ifrs-plane projection). */
function assetRow(overrides?: Partial<AssetExtensionRow>): AssetExtensionRow {
  return {
    id: ASSET_ID,
    code: "W289-ASSET-01",
    name: "The held-for-sale fixture asset",
    nameAr: "أصل الاختبار",
    status: "ACTIVE",
    cost: "12000.0000",
    hfsStatus: "HELD_FOR_SALE",
    hfsCriteria: { items: [] },
    hfsCostsToSell: "500.0000",
    hfsClassifiedAt: "2026-01-15T10:00:00.000Z",
    hfsRemeasuredAt: null,
    isInvestmentProperty: false,
    ipModel: null,
    ...overrides,
  };
}

/** The complete IFRS 5 checklist (all six criteria met). */
const COMPLETE_CHECKLIST = {
  items: HFS_CRITERION_CODES.map((code) => ({ code, met: true })),
};

/** The fresh service with the audit + posting + revaluation mocks (the
 * direct-construction shape — the engine seam faked, never re-run). */
function newService() {
  const audit = { record: vi.fn() };
  const post = vi.fn();
  const revaluations = { createDraft: vi.fn(), post: vi.fn() };
  return {
    audit,
    post,
    revaluations,
    service: new AssetExtensionsService(
      audit as never,
      { post } as never,
      revaluations as never,
    ),
  };
}

/** The standard measurement input: FVLCTS below the 10,000 carrying
 * (fairValue 9,000 − costs 500 = 8,500 → a 1,500 write-down). */
const MEASURE_INPUT = {
  fairValue: "9000.0000",
  costsToSell: "500.0000",
  actDate: "2026-02-01",
  evidence: "the W-289 fixture: the broker's letter 2026/9912",
} as const;

/** Wire the common fixture folds: the register basis (12,000 gross −
 * 2,000 accumulated = 10,000 carrying) + the engine's net write-down
 * (the caller's own override). */
function wireCarrying(netWriteDown: string): void {
  findAssetByIdMock.mockResolvedValue({
    id: ASSET_ID,
    code: "W289-ASSET-01",
    categoryId: "cat",
    acquisitionDate: "2025-06-01",
    cost: "12000.0000",
    salvageValue: "0.0000",
    openingAccumulated: "2000.0000",
    status: "ACTIVE",
  } as never);
  currentBasisMock.mockResolvedValue({ grossValue: "12000.0000", accumulated: "2000.0000" });
  findActivePurposeMock.mockResolvedValue({
    accountId: ADJUSTMENT_ACCOUNT,
    purposeKey: "HFS_VALUATION_ADJUSTMENT",
  } as never);
  hfsNetWriteDownMock.mockResolvedValue(netWriteDown);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("PHASE-066 W-289 (i) — the IFRS 5 criteria checklist gate", () => {
  it("the closed vocabulary's pure floor parses the complete checklist", () => {
    const parsed = hfsCriteriaFloor(COMPLETE_CHECKLIST);
    expect(parsed.items).toHaveLength(6);
    const gap = hfsCriteriaGap(parsed);
    expect(gap.complete).toBe(true);
    expect(gap.missing).toEqual([]);
    expect(gap.unmet).toEqual([]);
  });

  it("unknown codes, duplicates, and malformed shapes refuse typed — never a best-effort parse", () => {
    expect(() => hfsCriteriaFloor({ items: [{ code: "ON_A_WHIM", met: true }] })).toThrow(
      HfsCriteriaInvalidError,
    );
    expect(() =>
      hfsCriteriaFloor({
        items: [
          { code: "COMMITTED_TO_SELL", met: true },
          { code: "COMMITTED_TO_SELL", met: true },
        ],
      }),
    ).toThrow(HfsCriteriaInvalidError);
    expect(() => hfsCriteriaFloor({ items: [{ code: "COMMITTED_TO_SELL", met: "yes" }] })).toThrow(
      HfsCriteriaInvalidError,
    );
    expect(() => hfsCriteriaFloor([])).toThrow(HfsCriteriaInvalidError);
    expect(() => hfsCriteriaFloor("nope")).toThrow(HfsCriteriaInvalidError);
  });

  it("THE COMPLETENESS DERIVATION: a missing criterion and an unmet criterion each surface in the gap", () => {
    const missingOne = hfsCriteriaFloor({
      items: HFS_CRITERION_CODES.filter((code) => code !== "EXPECTED_WITHIN_ONE_YEAR").map(
        (code) => ({ code, met: true }),
      ),
    });
    expect(hfsCriteriaGap(missingOne)).toEqual({
      missing: ["EXPECTED_WITHIN_ONE_YEAR"],
      unmet: [],
      complete: false,
    });
    const unmetOne = hfsCriteriaFloor({
      items: HFS_CRITERION_CODES.map((code) => ({
        code,
        met: code !== "MARKETED_REASONABLY",
      })),
    });
    expect(hfsCriteriaGap(unmetOne)).toEqual({
      missing: [],
      unmet: ["MARKETED_REASONABLY"],
      complete: false,
    });
  });

  it("THE CLASSIFICATION ACT refuses typed unless the checklist is COMPLETE — zero writes", async () => {
    const { service } = newService();
    findAssetExtensionMock.mockResolvedValue(assetRow({ hfsStatus: null }));
    await expect(
      service.classifyHeldForSale(
        ASSET_ID,
        {
          criteria: { items: [{ code: "COMMITTED_TO_SELL", met: true }] },
          costsToSell: "500.0000",
          evidence: "the W-289 fixture: the board's sale resolution 2026/07",
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HfsCriteriaIncompleteError);
    await expect(
      service.classifyHeldForSale(
        ASSET_ID,
        {
          criteria: { items: HFS_CRITERION_CODES.map((code) => ({ code, met: false })) },
          costsToSell: "500.0000",
          evidence: "the W-289 fixture: the board's sale resolution 2026/07",
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HfsCriteriaIncompleteError);
    expect(classifyAssetHfsMock).not.toHaveBeenCalled();
  });

  it("the complete checklist + the evidence law classify cleanly (the row stamps HELD_FOR_SALE)", async () => {
    const { service } = newService();
    findAssetExtensionMock.mockResolvedValue(assetRow({ hfsStatus: null }));
    classifyAssetHfsMock.mockResolvedValue(assetRow({}));
    const row = await service.classifyHeldForSale(
      ASSET_ID,
      {
        criteria: COMPLETE_CHECKLIST,
        costsToSell: "500.0000",
        evidence: "the W-289 fixture: the board's sale resolution 2026/07",
      },
      ACTOR,
    );
    expect(row.hfsStatus).toBe("HELD_FOR_SALE");
    expect(classifyAssetHfsMock).toHaveBeenCalledWith({
      assetId: ASSET_ID,
      criteria: { items: COMPLETE_CHECKLIST.items.map((item) => ({ code: item.code, met: true })) },
      costsToSell: "500.0000",
    });
  });

  it("an already-classified asset never re-classifies; a terminal asset never classifies", async () => {
    const { service } = newService();
    findAssetExtensionMock.mockResolvedValue(assetRow({}));
    await expect(
      service.classifyHeldForSale(
        ASSET_ID,
        { criteria: COMPLETE_CHECKLIST, costsToSell: "0", evidence: "x" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HfsStatusInvalidError);
    findAssetExtensionMock.mockResolvedValue(assetRow({ hfsStatus: "WITHDRAWN" }));
    await expect(
      service.classifyHeldForSale(
        ASSET_ID,
        { criteria: COMPLETE_CHECKLIST, costsToSell: "0", evidence: "x" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HfsStatusInvalidError);
    findAssetExtensionMock.mockResolvedValue(assetRow({ hfsStatus: null, status: "DISPOSED" }));
    await expect(
      service.classifyHeldForSale(
        ASSET_ID,
        { criteria: COMPLETE_CHECKLIST, costsToSell: "0", evidence: "x" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HfsStatusInvalidError);
    expect(classifyAssetHfsMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-289 (ii) — the lower-of measurement (the FVLCTS floors + the no-op refusal)", () => {
  it("the amount floors refuse the malformed + the negative FVLCTS (never a guessed default)", () => {
    expect(hfsAmountFloor("9000.0000", "fairValue")).toBe("9000.0000");
    expect(() => hfsAmountFloor("9000.12345", "fairValue")).toThrow(HfsAmountInvalidError);
    expect(() => hfsAmountFloor("-1", "fairValue")).toThrow(HfsAmountInvalidError);
    expect(() => hfsAmountFloor("abc", "fairValue")).toThrow(HfsAmountInvalidError);
  });

  it("a fair value at or below zero refuses typed (a real fair value — a leg to stand on)", async () => {
    const { service } = newService();
    findAssetExtensionMock.mockResolvedValue(assetRow({}));
    await expect(
      service.remeasureHeldForSale(ASSET_ID, { ...MEASURE_INPUT, fairValue: "0" }, ACTOR),
    ).rejects.toBeInstanceOf(HfsAmountInvalidError);
    await expect(
      service.remeasureHeldForSale(ASSET_ID, { ...MEASURE_INPUT, fairValue: "100.0000" }, ACTOR),
    ).rejects.toBeInstanceOf(HfsAmountInvalidError);
  });

  it("a remeasurement at or above the carrying REFUSES typed (the no-op law — the recovery rides the reverse act)", async () => {
    const { service } = newService();
    findAssetExtensionMock.mockResolvedValue(assetRow({}));
    wireCarrying("0.0000");
    await expect(
      service.remeasureHeldForSale(
        ASSET_ID,
        { ...MEASURE_INPUT, fairValue: "10500.0000" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HfsRemeasureNoOpError);
    await expect(
      service.remeasureHeldForSale(
        ASSET_ID,
        { ...MEASURE_INPUT, fairValue: "10500.0000" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HfsRemeasureNoOpError);
  });

  it("the write-down posts through the engine seam at carrying − FVLCTS (the 0255 purpose pair)", async () => {
    const { service, post } = newService();
    findAssetExtensionMock.mockResolvedValue(assetRow({}));
    wireCarrying("0.0000");
    countPostedHfsActsMock.mockResolvedValue(0);
    post.mockResolvedValue({
      journalEntryId: "je-1",
      entryNo: "JE-2026-000001",
      idempotentReplay: false,
    });
    const result = await service.remeasureHeldForSale(ASSET_ID, MEASURE_INPUT, ACTOR);
    expect(result.writeDown).toBe("1500.0000");
    expect(post).toHaveBeenCalledTimes(1);
    const spec = (post.mock.calls[0] as unknown as [{ lines: { purpose: string; direction: string; amount: string }[] }])[0];
    expect(
      spec.lines.map((line) => ({
        purpose: line.purpose,
        direction: line.direction,
        amount: line.amount,
      })),
    ).toEqual([
      { purpose: "HFS_WRITE_DOWN_LOSS", direction: "DEBIT", amount: "1500.0000" },
      { purpose: "HFS_VALUATION_ADJUSTMENT", direction: "CREDIT", amount: "1500.0000" },
    ]);
    expect(result.entryNo).toBe("JE-2026-000001");
  });

  it("an unclassified asset never remeasures (the ladder, zero writes)", async () => {
    const { service, post } = newService();
    findAssetExtensionMock.mockResolvedValue(assetRow({ hfsStatus: null }));
    await expect(
      service.remeasureHeldForSale(ASSET_ID, MEASURE_INPUT, ACTOR),
    ).rejects.toBeInstanceOf(HfsStatusInvalidError);
    expect(post).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-289 (iii) — the BR-112 reversal cap (limited to the prior write-down)", () => {
  it("the above-cap recovery REFUSES typed — never a silent clamp (zero writes)", async () => {
    const { service, post } = newService();
    findAssetExtensionMock.mockResolvedValue(assetRow({}));
    // the prior write-down: 1,500 standing; the recovery request: fair
    // value 12,300 − costs 500 = 11,800 FVLCTS vs the 8,500 carrying →
    // a 3,300 recovery — ABOVE the 1,500 cap.
    wireCarrying("1500.0000");
    await expect(
      service.reverseHeldForSale(
        ASSET_ID,
        { ...MEASURE_INPUT, fairValue: "12300.0000" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HfsReversalCapExceededError);
    expect(post).not.toHaveBeenCalled();
  });

  it("a recovery with NO prior write-down refuses typed (the cap is zero)", async () => {
    const { service } = newService();
    findAssetExtensionMock.mockResolvedValue(assetRow({}));
    wireCarrying("0.0000");
    // FVLCTS 10,500 vs the 10,000 carrying → a 500 recovery — ABOVE
    // the zero cap (no prior write-down stands to reverse).
    await expect(
      service.reverseHeldForSale(
        ASSET_ID,
        { ...MEASURE_INPUT, fairValue: "11000.0000" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HfsReversalCapExceededError);
  });

  it("the in-cap recovery posts the mirror journal (DR adjustment · CR loss at the recovery)", async () => {
    const { service, post } = newService();
    findAssetExtensionMock.mockResolvedValue(assetRow({}));
    // the prior write-down: 1,500 standing; the recovery request: fair
    // value 9,700 − costs 500 = 9,200 FVLCTS vs the 8,500 carrying → a
    // 700 recovery — WITHIN the 1,500 cap.
    wireCarrying("1500.0000");
    countPostedHfsActsMock.mockResolvedValue(1);
    post.mockResolvedValue({
      journalEntryId: "je-2",
      entryNo: "JE-2026-000002",
      idempotentReplay: false,
    });
    const result = await service.reverseHeldForSale(
      ASSET_ID,
      { ...MEASURE_INPUT, fairValue: "9700.0000" },
      ACTOR,
    );
    expect(result.reversal).toBe("700.0000");
    const spec = (post.mock.calls[0] as unknown as [{ lines: { purpose: string; direction: string; amount: string }[] }])[0];
    expect(
      spec.lines.map((line) => ({
        purpose: line.purpose,
        direction: line.direction,
        amount: line.amount,
      })),
    ).toEqual([
      { purpose: "HFS_VALUATION_ADJUSTMENT", direction: "DEBIT", amount: "700.0000" },
      { purpose: "HFS_WRITE_DOWN_LOSS", direction: "CREDIT", amount: "700.0000" },
    ]);
  });

  it("a reverse act at or below the carrying refuses typed (the no-op law — the write-down direction rides the remeasure act)", async () => {
    const { service } = newService();
    findAssetExtensionMock.mockResolvedValue(assetRow({}));
    wireCarrying("0.0000");
    await expect(
      service.reverseHeldForSale(ASSET_ID, MEASURE_INPUT, ACTOR),
    ).rejects.toBeInstanceOf(HfsRemeasureNoOpError);
  });
});

describe("PHASE-066 W-289 (iv) — the within-a-year clock (IFRS 5.8)", () => {
  it("the pure one-year math day-clamps (never a roll into March)", () => {
    expect(hfsOneYearAfter("2026-01-15")).toBe("2027-01-15");
    expect(hfsOneYearAfter("2024-02-29")).toBe("2025-02-28");
    expect(hfsOneYearAfter("2026-12-31")).toBe("2027-12-31");
  });

  it("a measurement act dated past one year from the classification REFUSES typed — re-affirm or declassify", async () => {
    const { service, post } = newService();
    findAssetExtensionMock.mockResolvedValue(
      assetRow({ hfsClassifiedAt: "2026-01-15T10:00:00.000Z" }),
    );
    wireCarrying("0.0000");
    await expect(
      service.remeasureHeldForSale(
        ASSET_ID,
        { ...MEASURE_INPUT, actDate: "2027-02-01" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HfsClockExpiredError);
    await expect(
      service.reverseHeldForSale(ASSET_ID, { ...MEASURE_INPUT, actDate: "2027-02-01" }, ACTOR),
    ).rejects.toBeInstanceOf(HfsClockExpiredError);
    expect(post).not.toHaveBeenCalled();
  });

  it("the boundary day itself passes (the sale completes within one year)", async () => {
    const { service, post } = newService();
    findAssetExtensionMock.mockResolvedValue(
      assetRow({ hfsClassifiedAt: "2026-01-15T10:00:00.000Z" }),
    );
    wireCarrying("0.0000");
    countPostedHfsActsMock.mockResolvedValue(0);
    post.mockResolvedValue({
      journalEntryId: "je-3",
      entryNo: "JE-2026-000003",
      idempotentReplay: false,
    });
    const result = await service.remeasureHeldForSale(
      ASSET_ID,
      { ...MEASURE_INPUT, actDate: "2027-01-15" },
      ACTOR,
    );
    expect(result.writeDown).toBe("1500.0000");
  });
});

describe("PHASE-066 W-289 (v) — the D-05 evidence law (no fair value without its cited source)", () => {
  it("absent/blank evidence refuses typed — zero writes", async () => {
    expect(() => hfsEvidenceFloor("   ", "W289-ASSET-01")).toThrow(HfsEvidenceRequiredError);
    expect(() => hfsEvidenceFloor(null, "W289-ASSET-01")).toThrow(HfsEvidenceRequiredError);
    const { service } = newService();
    findAssetExtensionMock.mockResolvedValue(assetRow({}));
    wireCarrying("0.0000");
    await expect(
      service.remeasureHeldForSale(ASSET_ID, { ...MEASURE_INPUT, evidence: "  " }, ACTOR),
    ).rejects.toBeInstanceOf(HfsEvidenceRequiredError);
    findAssetExtensionMock.mockResolvedValue(assetRow({ hfsStatus: null }));
    await expect(
      service.classifyHeldForSale(
        ASSET_ID,
        { criteria: COMPLETE_CHECKLIST, costsToSell: "500.0000", evidence: "" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(HfsEvidenceRequiredError);
    expect(classifyAssetHfsMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-289 (vi) — the HFS status ladder (the declassification + the not-found)", () => {
  it("the declassification returns the asset to held-and-used (WITHDRAWN, the guarded terminal)", async () => {
    const { service } = newService();
    findAssetExtensionMock.mockResolvedValue(assetRow({}));
    declassifyAssetHfsMock.mockResolvedValue(assetRow({ hfsStatus: "WITHDRAWN" }));
    const row = await service.declassifyHeldForSale(
      ASSET_ID,
      { reason: "the buyer withdrew — the criteria failed" },
      ACTOR,
    );
    expect(row.hfsStatus).toBe("WITHDRAWN");
    expect(declassifyAssetHfsMock).toHaveBeenCalledWith(ASSET_ID);
  });

  it("an unclassified asset never declassifies; the blank reason refuses typed", async () => {
    const { service } = newService();
    findAssetExtensionMock.mockResolvedValue(assetRow({ hfsStatus: null }));
    await expect(
      service.declassifyHeldForSale(ASSET_ID, { reason: "the criteria failed" }, ACTOR),
    ).rejects.toBeInstanceOf(HfsStatusInvalidError);
    findAssetExtensionMock.mockResolvedValue(assetRow({}));
    await expect(
      service.declassifyHeldForSale(ASSET_ID, { reason: "   " }, ACTOR),
    ).rejects.toBeInstanceOf(HfsCriteriaInvalidError);
  });

  it("the honest not-found (A7 parity — unknown and foreign render identically)", async () => {
    const { service } = newService();
    findAssetExtensionMock.mockResolvedValue(undefined);
    await expect(
      service.declassifyHeldForSale(ASSET_ID, { reason: "x" }, ACTOR),
    ).rejects.toBeInstanceOf(AssetExtensionNotFoundError);
  });
});

describe("PHASE-066 W-289 (vii) — the IAS 40 election law (the vocabulary + the re-election + the FV model)", () => {
  it("the closed fair_value/cost vocabulary refuses typed at the seam, zero writes", () => {
    expect(() => ipModelFloor("fair_value")).not.toThrow();
    expect(() => ipModelFloor("cost")).not.toThrow();
    expect(() => ipModelFloor("FAIR_VALUE")).toThrow(IpModelInvalidError);
    expect(() => ipModelFloor("revaluation")).toThrow(IpModelInvalidError);
  });

  it("the election lands the class flag + the model ONCE; the RE-ELECTION REFUSES typed (IAS 40.30)", async () => {
    const { service } = newService();
    findAssetExtensionMock.mockResolvedValue(assetRow({ isInvestmentProperty: false }));
    electAssetIpModelMock.mockResolvedValue(
      assetRow({ isInvestmentProperty: true, ipModel: "fair_value" }),
    );
    const row = await service.electInvestmentProperty(
      ASSET_ID,
      { model: "fair_value", evidence: "the lease register: the property is rented out" },
      ACTOR,
    );
    expect(row.ipModel).toBe("fair_value");
    expect(electAssetIpModelMock).toHaveBeenCalledWith({ assetId: ASSET_ID, model: "fair_value" });

    // the re-election — ANY second election on an already-elected
    // property refuses typed, never a silent flip.
    findAssetExtensionMock.mockResolvedValue(
      assetRow({ isInvestmentProperty: true, ipModel: "fair_value" }),
    );
    await expect(
      service.electInvestmentProperty(ASSET_ID, { model: "fair_value" }, ACTOR),
    ).rejects.toBeInstanceOf(IpModelReelectionError);
    await expect(
      service.electInvestmentProperty(ASSET_ID, { model: "cost" }, ACTOR),
    ).rejects.toBeInstanceOf(IpModelReelectionError);
    expect(electAssetIpModelMock).toHaveBeenCalledTimes(1);
  });

  it("THE FV-MODEL LAW — the fair-value update rides the 026 machinery on a fair_value property ONLY", async () => {
    const { service, revaluations } = newService();
    findAssetExtensionMock.mockResolvedValue(assetRow({ isInvestmentProperty: true, ipModel: "cost" }));
    await expect(
      service.updateInvestmentPropertyFairValue(
        ASSET_ID,
        {
          revaluationDate: "2026-03-01",
          newGrossValue: "13000.0000",
          newAccumulated: "2000.0000",
          reason: "the annual fair-value update (IAS 40)",
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(IpFairValueNotAllowedError);
    findAssetExtensionMock.mockResolvedValue(assetRow({ isInvestmentProperty: false }));
    await expect(
      service.updateInvestmentPropertyFairValue(
        ASSET_ID,
        {
          revaluationDate: "2026-03-01",
          newGrossValue: "13000.0000",
          newAccumulated: "2000.0000",
          reason: "the annual fair-value update (IAS 40)",
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(IpFairValueNotAllowedError);
    expect(revaluations.createDraft).not.toHaveBeenCalled();

    // the fair_value property rides the STANDING machinery verbatim
    // (draft + post in one act — never a second revaluation path).
    findAssetExtensionMock.mockResolvedValue(
      assetRow({ isInvestmentProperty: true, ipModel: "fair_value" }),
    );
    revaluations.createDraft.mockResolvedValue({ id: "rv-1" });
    revaluations.post.mockResolvedValue({
      revaluation: {
        id: "rv-1",
        status: "POSTED",
        newGrossValue: "13000.0000",
        newAccumulated: "2000.0000",
        delta: "1000.0000",
        journalEntryId: "je-4",
      },
      journalEntryId: "je-4",
      idempotentReplay: false,
    });
    const result = await service.updateInvestmentPropertyFairValue(
      ASSET_ID,
      {
        revaluationDate: "2026-03-01",
        newGrossValue: "13000.0000",
        newAccumulated: "2000.0000",
        reason: "the annual fair-value update (IAS 40)",
      },
      ACTOR,
    );
    expect(result.journalEntryId).toBe("je-4");
    expect(revaluations.createDraft).toHaveBeenCalledWith(
      expect.objectContaining({ assetId: ASSET_ID, newGrossValue: "13000.0000" }),
    );
    expect(revaluations.post).toHaveBeenCalledWith("rv-1", ACTOR);
  });
});

describe("PHASE-066 W-289 (viii) — the routes registry (the ledger rows)", () => {
  it("ROUTE_PERMISSIONS carries the NINE asset-extensions rows on the 0253-seeded keys", () => {
    const rows = ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/ifrs/assets"));
    expect(rows).toHaveLength(9);
    expect(rows.map((rule) => `${rule.method} ${rule.path} → ${rule.permission}`)).toEqual([
      "GET /api/v1/ifrs/assets/held-for-sale → ifrs.held-for-sale.manage",
      "POST /api/v1/ifrs/assets/:id/hfs/classify → ifrs.held-for-sale.manage",
      "POST /api/v1/ifrs/assets/:id/hfs/remeasure → ifrs.held-for-sale.manage",
      "POST /api/v1/ifrs/assets/:id/hfs/reverse → ifrs.held-for-sale.manage",
      "POST /api/v1/ifrs/assets/:id/hfs/declassify → ifrs.held-for-sale.manage",
      "GET /api/v1/ifrs/assets/investment-property → ifrs.investment-property.manage",
      "POST /api/v1/ifrs/assets/:id/investment-property/elect → ifrs.investment-property.manage",
      "POST /api/v1/ifrs/assets/:id/investment-property/fair-value → ifrs.investment-property.manage",
      "GET /api/v1/ifrs/assets/investment-property/disclosure → ifrs.disclosures.read",
    ]);
    // the standing count pin re-anchored in the SAME increment (the
    // jofotara.spec site carries the dated note — 1,836 → 1,845).
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the posted grid immutable, the unposted tail alone re-grids, the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-311 — T-10, dated 2026-12-20): 1,963 → 1,973 — the XBRL family's ten routes (the taxonomy mapping register's six [THE AUTHORING ACT — the statement line → taxonomy concept, ONE concept per line + THE MAPPING BOARD + the single row read + the DRAFT-only content correction + THE ACTIVE GATE + THE RETIRED TERMINAL] + THE TAGGED-FACT GENERATION RUN + THE RUN-HISTORY BOARD + the single run read on ifrs.xbrl.manage + THE EXPORT ACT [the D-09/BR-116 export-blocked law] on ifrs.xbrl.export + the family flag ifrs.structured_reporting) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-310 — T-09, dated 2026-12-20): 1,957 → 1,963 — the NCI family's six routes (THE OWNERSHIP FORMALIZATION ACT [the three 0264 §3 additive columns — the NCI percentage + the D-05 ownership evidence citation + the formalization date; the DR-006 complement law + the partial-goodwill consistency gate] + THE REVOKE ACT [the honest NULLs — never a fabricated zero] + THE OWNERSHIP BOARD + the single row read + THE NCI SHARE OF PROFIT AND EQUITY [the consolidated split over the 034 machinery's own folds, additive-only] + THE PARTIAL-GOODWILL CONSISTENCY BOARD on ifrs.nci.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-309 — T-08, dated 2026-12-20): 1,949 → 1,957 — the hyperinflation family's eight routes (the index-series register's five [THE AUTHORING ACT — the cited official designation D-08 + the cited official-statistics source D-05 · THE INDEX BOARD · the single series read · THE DESIGNATION ACT — the one-active-per-currency supersede ladder · the RETIRED terminal] + THE BOUNDED RESTATEMENT RUN ACT [the D-08/BR-115 designation gate + the G-88 net-monetary gain/loss posting through the engine] + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.hyperinflation.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-308 — T-07, dated 2026-12-20): 1,942 → 1,949 — the actuarial-assumptions family's seven routes (the versioned sourced register's three [THE AUTHORING ACT — every rate SOURCED, D-05 · THE VERSION-WALK BOARD · the ACTIVE version read] + THE ONE-ACTIVE SUPERSEDE ACT + the RETIRED terminal + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.actuarial.manage + the family flag ifrs.ownership; the ±sensitivity WRITE rides the W-307 valuation run act's own route) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-307 — T-06, dated 2026-12-20): 1,934 → 1,942 — the DB-plans family's eight routes (the plan register's six [authoring/board/read/activate/close/retire] + THE VALUATION RUN ACT [the G-87 shape: the service cost + the net interest in P&L, the remeasurements in the equity reserve] + THE POSITION VIEW [the read-only payroll EOS reconciliation, D-16] on ifrs.db-plans.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-306 — T-05, dated 2026-12-20): 1,920 → 1,934 — the SBP plans/grants family's fourteen routes (the plan register's five [authoring/board/read/activate/retire] + the grant register's nine [issuance/board/schedule-view/THE D-06 MANUAL-FALLBACK RECOGNITION LADDER STEP/conditions-met/vest/forfeit-the-remaining-schedule-reversal/cash-settled remeasure/DRAFT-only retire] on ifrs.sbp.manage + the family flag ifrs.ownership — the G-86 vesting-slice shape through the standing engine; the equity class NEVER remeasured, IFRS 2.13) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-305 — T-04, dated 2026-12-20): 1,917 → 1,920 — the contingent-consideration family's three routes (the register board + the instrument/runs read + THE REMEASUREMENT ACT [POST /api/v1/ifrs/contingent-consideration/:combinationId/remeasure — the liability-class P&L remeasurement through the standing engine; the equity class NEVER remeasured, IFRS 3.32] all on ifrs.combinations.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-304 — T-03, dated 2026-12-20): 1,916 → 1,917 — the combination posting-engine act (POST /api/v1/ifrs/combinations/:id/post on ifrs.combinations.manage — the G-85 acquisition journal through the standing engine + the D-07 goodwill landing into the 066 register + the D-10 acquisition-time consolidation entry into the 034 machinery + the BR-114 completeness refusal + the idempotence law) — re-anchored in the SAME increment that adds the row // PHASE-067 (W-303 — T-02, dated 2026-12-19): 1,907 → 1,916 — the IFRS 3 combination family's nine routes (the acquisition register authoring/board/row/patch/retire + the PPA worksheet line + the correction reversal + the worksheet read on ifrs.combinations.manage; THE SoD APPROVAL ACT on the OWNER-ONLY ifrs.combinations.approve — the 0265-seeded keys' first consumers) — re-anchored in the SAME increment that adds the rows // PHASE-066 (W-294 — T-13, dated 2026-12-19): 1,898 → 1,907 — the ECL engine family's nine routes (the evidenced-rate register + the BR-113 worksheet read + the run ledger + the provisions-family movement schedule feed, all on ifrs.ecl.manage — the 0253-seeded key's first consumers) — re-anchored in the SAME increment that adds the rows // PHASE-066 (W-293 — T-08, dated 2026-12-19): 1,890 → 1,898 — the going-concern assessment family's eight routes (the IAS 1 assessment template at period close with the completion gate + the D-16 material-uncertainty drafting surface + the 058 risk-register linkage + the close board probe; the ifrs.going-concern.manage key seeded at 0253, this wave its first consumer — the drafting surface + the close probe ride the 0253-seeded ifrs.disclosures.read) — re-anchored in the SAME increment that adds the rows. The W-292 re-anchor: 1,871 → 1,890 (+19, the provisions + contingencies family).
  });
});
