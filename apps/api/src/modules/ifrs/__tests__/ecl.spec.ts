import { beforeEach, describe, expect, it, vi } from "vitest";

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import {
  EclService,
  ECL_BUCKETS,
  ECL_RUN_CODE_SHAPE,
  ECL_RUN_OPERATION,
  ECL_RUN_SOURCE_TYPE,
  computeEclMatrix,
  eclAsOfFloor,
  eclBucketFloor,
  eclEffectiveFromFloor,
  eclEvidenceFloor,
  eclLossRateFloor,
  eclRunCodeFloor,
} from "../application/ecl-service";
import {
  EclRateBucketInvalidError,
  EclRateConflictError,
  EclRateEffectiveInvalidError,
  EclRateEvidenceRequiredError,
  EclRateLossRateInvalidError,
  EclRateNotFoundError,
  EclRunAsOfInvalidError,
  EclRunCodeConflictError,
  EclRunCodeInvalidError,
  EclRunEvidenceMissingError,
  EclRunNoOpError,
  EclRunNotFoundError,
} from "../domain/ifrs-errors";
import type {
  EclBucket,
  EclMovementLine,
  EclRateRow,
  EclRunRow,
} from "../infrastructure/ecl.store";

/**
 * PHASE-066 (W-294 — T-13, CR-42/R-01) · `ecl.spec` — THE ECL ENGINE's
 * unit battery (the unit law: no DB, no Nest container — the
 * provisions.spec + going-concern.spec precedents: the store planes +
 * the base-currency reader faked, the service constructed direct with
 * the audit + posting mocks):
 *
 * - (i) THE PURE FLOORS (the run code shape, **THE D-13 CLOSED
 *   ar.aging BUCKET VOCABULARY**, the 0..100 six-decimal loss-rate
 *   band, **THE D-05/BR-113 EVIDENCE LAW**, the effective/as-of date
 *   floors);
 * - (ii) THE MATRIX COMPUTATION (the exposures × the evidenced rates
 *   → the per-bucket allowances + the total — Decimal-exact at 4dp
 *   HALF_UP, never a binary float);
 * - (iii) THE RATE REGISTER ACTS (the authoring act + the uq conflict
 *   + the D-05 refusal + the edit act with the evidence law
 *   re-firing + the not-found);
 * - (iv) THE WORKSHEET READ (the preview: the fold × the effective
 *   rates + the missing-evidence list + the standing/delta — ZERO
 *   journals by construction);
 * - (v) THE RUN ACT (the green CHARGE with **THE G-84 ONE-JOURNAL
 *   SHAPE** [DR ECL_EXPENSE · CR ECL_ALLOWANCE] + the INV-013
 *   `ecl_run:{id}:execute` key riding the 0011 operation band + the
 *   matrix snapshot; **THE BR-113 REFUSAL** — an exposed bucket
 *   without its evidenced rate refuses typed with ZERO journals and
 *   ZERO rows; **THE RELEASE PATH** [DR ECL_ALLOWANCE · CR
 *   ECL_EXPENSE]; **THE ZERO-DELTA NO-OP**; the code conflict; the
 *   blank-evidence belt);
 * - (vi) THE READS (the boards + the not-founds + the
 *   provisions-family movement schedule feed);
 * - (vii) THE ROUTES REGISTRY (the NINE rows on the 0253-seeded
 *   ifrs.ecl.manage key) + the standing count pin.
 */

// The mocked store plane (the provisions.spec shape): every function
// faked; the service's module-level import binds here.
vi.mock("../infrastructure/ecl.store", () => ({
  insertEclRate: vi.fn(),
  findEclRateById: vi.fn(),
  findEclRateByBucketEffective: vi.fn(),
  listEclRates: vi.fn(),
  updateEclRate: vi.fn(),
  effectiveRatesAsOf: vi.fn(),
  agingFoldAsOf: vi.fn(),
  insertEclRun: vi.fn(),
  findEclRunById: vi.fn(),
  findEclRunByCode: vi.fn(),
  listEclRuns: vi.fn(),
  sumStandingAllowance: vi.fn(),
  listEclMovements: vi.fn(),
}));

// The base-currency reader (the ambient-tenant probe — faked to the
// fixture tenant's own base, never a DB boot in the unit plane).
vi.mock("../../../infra/settings/setting-reader", () => ({
  ownTenantBaseCurrency: vi.fn().mockResolvedValue("SAR"),
}));

import * as store from "../infrastructure/ecl.store";

const insertEclRateMock = vi.mocked(store.insertEclRate);
const findEclRateByIdMock = vi.mocked(store.findEclRateById);
const findEclRateByBucketEffectiveMock = vi.mocked(store.findEclRateByBucketEffective);
const listEclRatesMock = vi.mocked(store.listEclRates);
const updateEclRateMock = vi.mocked(store.updateEclRate);
const effectiveRatesAsOfMock = vi.mocked(store.effectiveRatesAsOf);
const agingFoldAsOfMock = vi.mocked(store.agingFoldAsOf);
const insertEclRunMock = vi.mocked(store.insertEclRun);
const findEclRunByIdMock = vi.mocked(store.findEclRunById);
const findEclRunByCodeMock = vi.mocked(store.findEclRunByCode);
const listEclRunsMock = vi.mocked(store.listEclRuns);
const sumStandingAllowanceMock = vi.mocked(store.sumStandingAllowance);
const listEclMovementsMock = vi.mocked(store.listEclMovements);

const ACTOR = "29400000-0000-4000-8000-0000000000aa";
const RATE_ID = "29400000-0000-4000-8000-0000000000r1";
const RUN_ID = "29400000-0000-4000-8000-0000000000n1";

/** The engine's own post result shape. */
function posted(journalEntryId = "29400000-0000-4000-8000-0000000000j9") {
  return { journalEntryId, entryNo: "JE-0099" };
}

function rateRow(overrides?: Partial<EclRateRow>): EclRateRow {
  return {
    id: RATE_ID,
    bucket: "1_30",
    lossRate: "0.500000",
    sourceEvidence: "the W-294 fixture: the historical loss study 2026/09",
    effectiveFrom: "2026-01-01",
    createdBy: ACTOR,
    version: 1,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
    ...overrides,
  };
}

function runRow(overrides?: Partial<EclRunRow>): EclRunRow {
  return {
    id: RUN_ID,
    code: "ECL-Q2-2026",
    asOf: "2026-06-30",
    status: "COMPLETED",
    totalAllowance: "1180.0000",
    chargeAmount: "1180.0000",
    releaseAmount: "0.0000",
    journalId: "29400000-0000-4000-8000-0000000000j9",
    journalEntryNo: "JE-0099",
    journalOperation: "execute",
    journalEntryDate: "2026-06-30",
    matrixSnapshot: { buckets: [], standingAllowance: "0.0000" },
    createdBy: ACTOR,
    version: 1,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
    ...overrides,
  };
}

/** The full five-bucket evidenced matrix (the W-294 unit fixture). */
const FULL_MATRIX: EclRateRow[] = [
  rateRow({ id: "29400000-0000-4000-8000-0000000001a", bucket: "not_due", lossRate: "0.500000" }),
  rateRow({ id: "29400000-0000-4000-8000-0000000002a", bucket: "1_30", lossRate: "1.000000" }),
  rateRow({ id: "29400000-0000-4000-8000-0000000003a", bucket: "31_60", lossRate: "2.500000" }),
  rateRow({ id: "29400000-0000-4000-8000-0000000004a", bucket: "61_90", lossRate: "5.000000" }),
  rateRow({ id: "29400000-0000-4000-8000-0000000005a", bucket: "90_plus", lossRate: "20.000000" }),
];

/** The full five-bucket aging fold (the D-13 feed — every bucket
 * carrying exposure). */
const FULL_FOLD: { bucket: EclBucket; exposure: string; itemCount: number }[] = [
  { bucket: "not_due", exposure: "100000.0000", itemCount: 40 },
  { bucket: "1_30", exposure: "50000.0000", itemCount: 20 },
  { bucket: "31_60", exposure: "20000.0000", itemCount: 8 },
  { bucket: "61_90", exposure: "8000.0000", itemCount: 4 },
  { bucket: "90_plus", exposure: "2000.0000", itemCount: 1 },
];

/** The fresh service with the audit + posting mocks. */
function newService() {
  const audit = { record: vi.fn() };
  const post = vi.fn();
  return {
    audit,
    post,
    service: new EclService(audit as never, { post } as never),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  findEclRateByBucketEffectiveMock.mockResolvedValue(undefined);
  effectiveRatesAsOfMock.mockResolvedValue([]);
  agingFoldAsOfMock.mockResolvedValue([]);
  findEclRunByCodeMock.mockResolvedValue(undefined);
  sumStandingAllowanceMock.mockResolvedValue("0");
  listEclMovementsMock.mockResolvedValue([]);
  insertEclRunMock.mockImplementation(
    async (input) => runRow({ id: input.id, code: input.code, asOf: input.asOf }),
  );
});

describe("PHASE-066 W-294 (i) — the pure floors", () => {
  it("the run code shape floor trims + validates (the ^[A-Z0-9._-]{2,40}$ class)", () => {
    expect(ECL_RUN_CODE_SHAPE.test("ECL-Q2-2026")).toBe(true);
    expect(eclRunCodeFloor("  ECL-Q2-2026 ")).toBe("ECL-Q2-2026");
    expect(() => eclRunCodeFloor("ecl")).toThrow(EclRunCodeInvalidError);
    expect(() => eclRunCodeFloor("")).toThrow(EclRunCodeInvalidError);
    expect(() => eclRunCodeFloor("TOO_LONG_FOR_THE_ECL_RUN_CODE_SHAPE_99999")).toThrow(
      EclRunCodeInvalidError,
    );
  });

  it("THE D-13 CLOSED BUCKET VOCABULARY — the ar.aging machinery's OWN five, verbatim; the outsider refuses typed", () => {
    expect(ECL_BUCKETS).toEqual(["not_due", "1_30", "31_60", "61_90", "90_plus"]);
    for (const bucket of ECL_BUCKETS) {
      expect(eclBucketFloor(bucket)).toBe(bucket);
    }
    expect(() => eclBucketFloor("0_30")).toThrow(EclRateBucketInvalidError);
    expect(() => eclBucketFloor("not-due")).toThrow(EclRateBucketInvalidError);
    expect(() => eclBucketFloor("120_plus")).toThrow(EclRateBucketInvalidError);
  });

  it("the loss-rate band floor — 0..100 percent at most six decimals; never a guessed default", () => {
    expect(eclLossRateFloor("0.5")).toBe("0.500000");
    expect(eclLossRateFloor("20")).toBe("20.000000");
    expect(eclLossRateFloor("0")).toBe("0.000000");
    expect(eclLossRateFloor("100")).toBe("100.000000");
    expect(() => eclLossRateFloor("100.0000001")).toThrow(EclRateLossRateInvalidError);
    expect(() => eclLossRateFloor("-1")).toThrow(EclRateLossRateInvalidError);
    expect(() => eclLossRateFloor("101")).toThrow(EclRateLossRateInvalidError);
    expect(() => eclLossRateFloor("half")).toThrow(EclRateLossRateInvalidError);
  });

  it("THE D-05/BR-113 EVIDENCE FLOOR — no rate without its cited source", () => {
    expect(eclEvidenceFloor("the historical loss study 2026/09", "1_30")).toBe(
      "the historical loss study 2026/09",
    );
    expect(() => eclEvidenceFloor(null, "1_30")).toThrow(EclRateEvidenceRequiredError);
    expect(() => eclEvidenceFloor(undefined, "1_30")).toThrow(EclRateEvidenceRequiredError);
    expect(() => eclEvidenceFloor("   ", "1_30")).toThrow(EclRateEvidenceRequiredError);
    expect(() => eclEvidenceFloor("x".repeat(2_001), "1_30")).toThrow(EclRateEvidenceRequiredError);
  });

  it("the effective-from + as-of date floors — the shape + the real-calendar round-trip", () => {
    expect(eclEffectiveFromFloor("2026-01-01")).toBe("2026-01-01");
    expect(eclAsOfFloor("2026-06-30")).toBe("2026-06-30");
    expect(() => eclEffectiveFromFloor("2026-13-01")).toThrow(EclRateEffectiveInvalidError);
    expect(() => eclAsOfFloor("2026-02-30")).toThrow(EclRunAsOfInvalidError);
    expect(() => eclAsOfFloor("30/06/2026")).toThrow(EclRunAsOfInvalidError);
  });
});

describe("PHASE-066 W-294 (ii) — the matrix computation (the BR-113 worksheet's own arithmetic)", () => {
  it("the exposures × the evidenced rates → the per-bucket allowances + the total — Decimal-exact at 4dp HALF_UP", () => {
    const rates = new Map(
      FULL_MATRIX.map((row) => [
        row.bucket,
        { lossRate: row.lossRate, sourceEvidence: row.sourceEvidence },
      ]),
    );
    const { rows, totalAllowance } = computeEclMatrix(FULL_FOLD, rates);
    expect(rows).toHaveLength(5);
    // 100000 × 0.5% = 500 · 50000 × 1% = 500 · 20000 × 2.5% = 500 ·
    // 8000 × 5% = 400 · 2000 × 20% = 400 → Σ = 2300.
    expect(rows.map((row) => `${row.bucket} ${row.exposure} × ${row.lossRate}% = ${row.allowance}`)).toEqual([
      "not_due 100000.0000 × 0.500000% = 500.0000",
      "1_30 50000.0000 × 1.000000% = 500.0000",
      "31_60 20000.0000 × 2.500000% = 500.0000",
      "61_90 8000.0000 × 5.000000% = 400.0000",
      "90_plus 2000.0000 × 20.000000% = 400.0000",
    ]);
    expect(totalAllowance).toBe("2300.0000");
    // the evidence citation rides every row (the BR-113 trail).
    for (const row of rows) {
      expect(row.rateEvidence).toContain("loss study");
    }
  });

  it("the rounding is HALF_UP at 4dp + the buckets without rates are skipped honestly", () => {
    const rates = new Map([
      ["1_30" as const, { lossRate: "3.333333", sourceEvidence: "the study" }],
    ]);
    const { rows, totalAllowance } = computeEclMatrix(
      [{ bucket: "1_30", exposure: "100.0001" }],
      rates,
    );
    // 100.0001 × 3.333333% = 3.333336… → 3.3333 (HALF_UP at 4dp).
    expect(rows).toHaveLength(1);
    expect(rows[0]!.allowance).toBe("3.3333");
    expect(totalAllowance).toBe("3.3333");
  });
});

describe("PHASE-066 W-294 (iii) — the evidenced-rate register acts", () => {
  it("the authoring act lands the evidenced rate (the D-05 law enforced at the seam) + the audit row", async () => {
    const { service, audit } = newService();
    insertEclRateMock.mockResolvedValue(rateRow());
    const row = await service.createRate(ACTOR, {
      bucket: "1_30",
      lossRate: "0.5",
      sourceEvidence: "the historical loss study 2026/09",
      effectiveFrom: "2026-01-01",
    });
    expect(row.bucket).toBe("1_30");
    expect(row.lossRate).toBe("0.500000");
    expect(insertEclRateMock).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ifrs.ecl_rate_created", entityType: "ecl_rate" }),
    );
  });

  it("THE UQ FLOOR — the same bucket at the same effective date refuses typed (never a raw 23505)", async () => {
    const { service } = newService();
    findEclRateByBucketEffectiveMock.mockResolvedValue(rateRow());
    await expect(
      service.createRate(ACTOR, {
        bucket: "1_30",
        lossRate: "0.75",
        sourceEvidence: "the revised study",
        effectiveFrom: "2026-01-01",
      }),
    ).rejects.toThrow(EclRateConflictError);
    expect(insertEclRateMock).not.toHaveBeenCalled();
  });

  it("THE D-05 REFUSAL — the blank-evidence authoring refuses typed with ZERO writes", async () => {
    const { service } = newService();
    await expect(
      service.createRate(ACTOR, {
        bucket: "1_30",
        lossRate: "0.5",
        sourceEvidence: "   ",
        effectiveFrom: "2026-01-01",
      }),
    ).rejects.toThrow(EclRateEvidenceRequiredError);
    expect(insertEclRateMock).not.toHaveBeenCalled();
  });

  it("the edit act re-fires the evidence law + the not-found (A7 parity)", async () => {
    const { service } = newService();
    findEclRateByIdMock.mockResolvedValue(rateRow());
    updateEclRateMock.mockResolvedValue(rateRow({ lossRate: "0.750000", version: 2 }));
    const updated = await service.updateRate(ACTOR, RATE_ID, { lossRate: "0.75" });
    expect(updated.lossRate).toBe("0.750000");
    expect(updateEclRateMock).toHaveBeenCalledWith({ id: RATE_ID, lossRate: "0.750000", sourceEvidence: "the W-294 fixture: the historical loss study 2026/09" });

    findEclRateByIdMock.mockResolvedValue(undefined);
    await expect(service.updateRate(ACTOR, RATE_ID, { lossRate: "1" })).rejects.toThrow(
      EclRateNotFoundError,
    );
    await expect(service.getRate(RATE_ID)).rejects.toThrow(EclRateNotFoundError);
  });
});

describe("PHASE-066 W-294 (iv) — the worksheet read (the BR-113 preview)", () => {
  it("the preview surfaces the fold × the rates + the standing + the delta with ZERO journals", async () => {
    const { service, post } = newService();
    effectiveRatesAsOfMock.mockResolvedValue(FULL_MATRIX);
    agingFoldAsOfMock.mockResolvedValue(FULL_FOLD);
    const preview = await service.previewMatrix("2026-06-30");
    expect(preview.rows).toHaveLength(5);
    expect(preview.missingEvidence).toEqual([]);
    expect(preview.totalAllowance).toBe("2300.0000");
    expect(preview.standingAllowance).toBe("0.0000");
    expect(preview.projectedDelta).toBe("2300.0000");
    expect(post).not.toHaveBeenCalled();
    expect(insertEclRunMock).not.toHaveBeenCalled();
  });

  it("the missing-evidence list surfaces the exposed buckets WITHOUT their evidenced rates", async () => {
    const { service } = newService();
    effectiveRatesAsOfMock.mockResolvedValue(FULL_MATRIX.slice(0, 4)); // 90_plus missing
    agingFoldAsOfMock.mockResolvedValue(FULL_FOLD);
    const preview = await service.previewMatrix("2026-06-30");
    expect(preview.missingEvidence).toEqual(["90_plus"]);
    // the unexposed-but-missing bucket never enters the list (a
    // zero-exposure bucket needs no rate — the honest worksheet).
    agingFoldAsOfMock.mockResolvedValue(FULL_FOLD.slice(0, 4));
    const preview2 = await service.previewMatrix("2026-06-30");
    expect(preview2.missingEvidence).toEqual([]);
  });
});

describe("PHASE-066 W-294 (v) — the run act (the engine)", () => {
  it("THE GREEN CHARGE — ONE journal per run, the G-84 shape (DR ECL_EXPENSE · CR ECL_ALLOWANCE) + the INV-013 key + the matrix snapshot", async () => {
    const { service, post, audit } = newService();
    effectiveRatesAsOfMock.mockResolvedValue(FULL_MATRIX);
    agingFoldAsOfMock.mockResolvedValue(FULL_FOLD);
    post.mockResolvedValue(posted());
    const result = await service.runEcl(ACTOR, { code: "ECL-Q2-2026", asOf: "2026-06-30" });
    // ONE journal — the standing-engine seam, exactly once.
    expect(post).toHaveBeenCalledTimes(1);
    const spec = post.mock.calls[0]![0] as {
      source: { docType: string; docId: string; operation: string };
      lines: { purpose: string; direction: string; amount: string }[];
      currency: string;
    };
    expect(spec.source.docType).toBe(ECL_RUN_SOURCE_TYPE);
    expect(spec.source.operation).toBe(ECL_RUN_OPERATION);
    // THE 0011 OPERATION BAND: ^[a-z_][a-z0-9_]{1,29}$ — never a uuid
    // shape (the W-292 catch-[c] class avoided by construction).
    expect(spec.source.operation).toMatch(/^[a-z_][a-z0-9_]{1,29}$/);
    // the docId is the run row's own id — the row and the journal one UoW.
    expect(spec.source.docId).toBe(insertEclRunMock.mock.calls[0]![0].id);
    // THE G-84 CHARGE SHAPE at the delta vs the standing allowance.
    expect(spec.currency).toBe("SAR");
    expect(
      spec.lines.map((line) => ({ purpose: line.purpose, direction: line.direction, amount: line.amount })),
    ).toEqual([
      { purpose: "ECL_EXPENSE", direction: "DEBIT", amount: "2300.0000" },
      { purpose: "ECL_ALLOWANCE", direction: "CREDIT", amount: "2300.0000" },
    ]);
    // THE APPEND-ONLY RUN ROW: COMPLETED + the charge direction only.
    const insert = insertEclRunMock.mock.calls[0]![0];
    expect(insert.status).toBe("COMPLETED");
    expect(insert.chargeAmount).toBe("2300.0000");
    expect(insert.releaseAmount).toBe("0.0000");
    expect(insert.journalId).toBe(posted().journalEntryId);
    expect(insert.matrixSnapshot.buckets).toHaveLength(5);
    expect(insert.matrixSnapshot.standingAllowance).toBe("0.0000");
    expect(result.direction).toBe("ECL_CHARGE");
    expect(result.movement.kind).toBe("ECL_CHARGE");
    expect(result.movement.journalEntryNo).toBe("JE-0099");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ifrs.ecl_run_executed", entityType: "ecl_run" }),
    );
  });

  it("THE RELEASE PATH — the total below the standing allowance: DR ECL_ALLOWANCE · CR ECL_EXPENSE (the direction law: never both)", async () => {
    const { service, post } = newService();
    effectiveRatesAsOfMock.mockResolvedValue(FULL_MATRIX);
    agingFoldAsOfMock.mockResolvedValue(FULL_FOLD);
    sumStandingAllowanceMock.mockResolvedValue("3000.0000");
    post.mockResolvedValue(posted());
    const result = await service.runEcl(ACTOR, { code: "ECL-Q3-2026", asOf: "2026-09-30" });
    const spec = post.mock.calls[0]![0] as { lines: { purpose: string; direction: string }[] };
    expect(spec.lines.map((line) => ({ purpose: line.purpose, direction: line.direction }))).toEqual([
      { purpose: "ECL_ALLOWANCE", direction: "DEBIT" },
      { purpose: "ECL_EXPENSE", direction: "CREDIT" },
    ]);
    expect(result.direction).toBe("ECL_RELEASE");
    const insert = insertEclRunMock.mock.calls[0]![0];
    expect(insert.chargeAmount).toBe("0.0000");
    expect(insert.releaseAmount).toBe("700.0000");
  });

  it("THE BR-113 REFUSAL — an exposed bucket without its evidenced rate refuses typed with ZERO journals and ZERO rows", async () => {
    const { service, post } = newService();
    effectiveRatesAsOfMock.mockResolvedValue(FULL_MATRIX.slice(0, 4)); // 90_plus missing
    agingFoldAsOfMock.mockResolvedValue(FULL_FOLD);
    await expect(
      service.runEcl(ACTOR, { code: "ECL-REFUSED-1", asOf: "2026-06-30" }),
    ).rejects.toThrow(/90_plus/);
    await expect(
      service.runEcl(ACTOR, { code: "ECL-REFUSED-1", asOf: "2026-06-30" }),
    ).rejects.toThrow(EclRunEvidenceMissingError);
    expect(post).not.toHaveBeenCalled();
    expect(insertEclRunMock).not.toHaveBeenCalled();
  });

  it("THE D-05 BELT — a blank-evidence rate row is treated as NO rate (never a fabricated rate consumed)", async () => {
    const { service, post } = newService();
    effectiveRatesAsOfMock.mockResolvedValue([
      ...FULL_MATRIX.slice(0, 4),
      rateRow({ bucket: "90_plus", sourceEvidence: "   " }),
    ]);
    agingFoldAsOfMock.mockResolvedValue(FULL_FOLD);
    await expect(
      service.runEcl(ACTOR, { code: "ECL-REFUSED-2", asOf: "2026-06-30" }),
    ).rejects.toThrow(EclRunEvidenceMissingError);
    expect(post).not.toHaveBeenCalled();
  });

  it("THE ZERO-DELTA NO-OP — the computed allowance equals the standing allowance: the honest refusal, zero journals", async () => {
    const { service, post } = newService();
    effectiveRatesAsOfMock.mockResolvedValue(FULL_MATRIX);
    agingFoldAsOfMock.mockResolvedValue(FULL_FOLD);
    sumStandingAllowanceMock.mockResolvedValue("2300.0000");
    await expect(
      service.runEcl(ACTOR, { code: "ECL-NOOP-1", asOf: "2026-06-30" }),
    ).rejects.toThrow(EclRunNoOpError);
    expect(post).not.toHaveBeenCalled();
    expect(insertEclRunMock).not.toHaveBeenCalled();
  });

  it("the code conflict — a run row is a fact once written; its code its own forever", async () => {
    const { service, post } = newService();
    findEclRunByCodeMock.mockResolvedValue(runRow());
    effectiveRatesAsOfMock.mockResolvedValue(FULL_MATRIX);
    agingFoldAsOfMock.mockResolvedValue(FULL_FOLD);
    await expect(
      service.runEcl(ACTOR, { code: "ECL-Q2-2026", asOf: "2026-06-30" }),
    ).rejects.toThrow(EclRunCodeConflictError);
    expect(post).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-294 (vi) — the reads", () => {
  it("the boards + the run row + the not-found (A7 parity)", async () => {
    const { service } = newService();
    listEclRatesMock.mockResolvedValue(FULL_MATRIX);
    expect(await service.listRates()).toHaveLength(5);
    expect(await service.listRates("1_30")).toHaveLength(5);
    listEclRunsMock.mockResolvedValue([runRow()]);
    expect(await service.listRuns("COMPLETED")).toHaveLength(1);
    findEclRunByIdMock.mockResolvedValue(runRow());
    const row = await service.getRun(RUN_ID);
    expect(row.code).toBe("ECL-Q2-2026");
    findEclRunByIdMock.mockResolvedValue(undefined);
    await expect(service.getRun(RUN_ID)).rejects.toThrow(EclRunNotFoundError);
  });

  it("THE PROVISIONS-FAMILY MOVEMENT SCHEDULE FEED — the charge/release lines with the engine's own entry nos", async () => {
    const { service } = newService();
    const lines: EclMovementLine[] = [
      {
        runId: RUN_ID,
        runCode: "ECL-Q2-2026",
        asOf: "2026-06-30",
        kind: "ECL_CHARGE",
        amount: "2300.0000",
        totalAllowance: "2300.0000",
        journalId: "29400000-0000-4000-8000-0000000000j9",
        journalEntryNo: "JE-0099",
        journalEntryDate: "2026-06-30",
      },
    ];
    listEclMovementsMock.mockResolvedValue(lines);
    expect(await service.movementSchedule()).toEqual(lines);
    expect(listEclMovementsMock).toHaveBeenCalledTimes(1);
  });
});

describe("PHASE-066 W-294 (vii) — the routes registry (the 0253-seeded key's first consumers)", () => {
  it("ROUTE_PERMISSIONS carries the NINE ECL rows on ifrs.ecl.manage", () => {
    const rows = ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/ifrs/ecl"));
    expect(rows).toHaveLength(9);
    expect(rows.map((rule) => `${rule.method} ${rule.path} → ${rule.permission}`)).toEqual([
      "POST /api/v1/ifrs/ecl/rates → ifrs.ecl.manage",
      "GET /api/v1/ifrs/ecl/rates → ifrs.ecl.manage",
      "GET /api/v1/ifrs/ecl/rates/:id → ifrs.ecl.manage",
      "PATCH /api/v1/ifrs/ecl/rates/:id → ifrs.ecl.manage",
      "GET /api/v1/ifrs/ecl/preview → ifrs.ecl.manage",
      "POST /api/v1/ifrs/ecl/runs → ifrs.ecl.manage",
      "GET /api/v1/ifrs/ecl/runs → ifrs.ecl.manage",
      "GET /api/v1/ifrs/ecl/runs/:id → ifrs.ecl.manage",
      "GET /api/v1/ifrs/ecl/movements → ifrs.ecl.manage",
    ]);
  });

  it("the standing count pin (the tenth site — this wave's own)", () => {
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the posted grid immutable, the unposted tail alone re-grids, the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-311 — T-10, dated 2026-12-20): 1,963 → 1,973 — the XBRL family's ten routes (the taxonomy mapping register's six [THE AUTHORING ACT — the statement line → taxonomy concept, ONE concept per line + THE MAPPING BOARD + the single row read + the DRAFT-only content correction + THE ACTIVE GATE + THE RETIRED TERMINAL] + THE TAGGED-FACT GENERATION RUN + THE RUN-HISTORY BOARD + the single run read on ifrs.xbrl.manage + THE EXPORT ACT [the D-09/BR-116 export-blocked law] on ifrs.xbrl.export + the family flag ifrs.structured_reporting) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-310 — T-09, dated 2026-12-20): 1,957 → 1,963 — the NCI family's six routes (THE OWNERSHIP FORMALIZATION ACT [the three 0264 §3 additive columns — the NCI percentage + the D-05 ownership evidence citation + the formalization date; the DR-006 complement law + the partial-goodwill consistency gate] + THE REVOKE ACT [the honest NULLs — never a fabricated zero] + THE OWNERSHIP BOARD + the single row read + THE NCI SHARE OF PROFIT AND EQUITY [the consolidated split over the 034 machinery's own folds, additive-only] + THE PARTIAL-GOODWILL CONSISTENCY BOARD on ifrs.nci.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-309 — T-08, dated 2026-12-20): 1,949 → 1,957 — the hyperinflation family's eight routes (the index-series register's five [THE AUTHORING ACT — the cited official designation D-08 + the cited official-statistics source D-05 · THE INDEX BOARD · the single series read · THE DESIGNATION ACT — the one-active-per-currency supersede ladder · the RETIRED terminal] + THE BOUNDED RESTATEMENT RUN ACT [the D-08/BR-115 designation gate + the G-88 net-monetary gain/loss posting through the engine] + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.hyperinflation.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-308 — T-07, dated 2026-12-20): 1,942 → 1,949 — the actuarial-assumptions family's seven routes (the versioned sourced register's three [THE AUTHORING ACT — every rate SOURCED, D-05 · THE VERSION-WALK BOARD · the ACTIVE version read] + THE ONE-ACTIVE SUPERSEDE ACT + the RETIRED terminal + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.actuarial.manage + the family flag ifrs.ownership; the ±sensitivity WRITE rides the W-307 valuation run act's own route) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-307 — T-06, dated 2026-12-20): 1,934 → 1,942 — the DB-plans family's eight routes (the plan register's six [authoring/board/read/activate/close/retire] + THE VALUATION RUN ACT [the G-87 shape: the service cost + the net interest in P&L, the remeasurements in the equity reserve] + THE POSITION VIEW [the read-only payroll EOS reconciliation, D-16] on ifrs.db-plans.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-306 — T-05, dated 2026-12-20): 1,920 → 1,934 — the SBP plans/grants family's fourteen routes (the plan register's five [authoring/board/read/activate/retire] + the grant register's nine [issuance/board/schedule-view/THE D-06 MANUAL-FALLBACK RECOGNITION LADDER STEP/conditions-met/vest/forfeit-the-remaining-schedule-reversal/cash-settled remeasure/DRAFT-only retire] on ifrs.sbp.manage + the family flag ifrs.ownership — the G-86 vesting-slice shape through the standing engine; the equity class NEVER remeasured, IFRS 2.13) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-305 — T-04, dated 2026-12-20): 1,917 → 1,920 — the contingent-consideration family's three routes (the register board + the instrument/runs read + THE REMEASUREMENT ACT [POST /api/v1/ifrs/contingent-consideration/:combinationId/remeasure — the liability-class P&L remeasurement through the standing engine; the equity class NEVER remeasured, IFRS 3.32] all on ifrs.combinations.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-304 — T-03, dated 2026-12-20): 1,916 → 1,917 — the combination posting-engine act (POST /api/v1/ifrs/combinations/:id/post on ifrs.combinations.manage — the G-85 acquisition journal through the standing engine + the D-07 goodwill landing into the 066 register + the D-10 acquisition-time consolidation entry into the 034 machinery + the BR-114 completeness refusal + the idempotence law) — re-anchored in the SAME increment that adds the row // PHASE-067 (W-303 — T-02, dated 2026-12-19): 1,907 → 1,916 — the IFRS 3 combination family's nine routes (the acquisition register authoring/board/row/patch/retire + the PPA worksheet line + the correction reversal + the worksheet read on ifrs.combinations.manage; THE SoD APPROVAL ACT on the OWNER-ONLY ifrs.combinations.approve — the 0265-seeded keys' first consumers) — re-anchored in the SAME increment that adds the rows // PHASE-066 (W-294 — T-13, dated 2026-12-19): 1,898 → 1,907 — the ECL engine family's nine routes (the evidenced-rate register + the BR-113 worksheet read + the run ledger + the provisions-family movement schedule feed, all on ifrs.ecl.manage — the 0253-seeded key's first consumers) — re-anchored in the SAME increment that adds the rows // PHASE-066 (W-293 — T-08): 1,890 → 1,898 — the going-concern assessment family's eight routes // The W-292 re-anchor: 1,871 → 1,890 (+19, the provisions + contingencies family).
  });
});
