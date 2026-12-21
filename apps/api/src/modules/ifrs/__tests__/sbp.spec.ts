import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildSbpRemeasurementLines,
  buildSbpVestingSliceLines,
  computeSbpGrantFairValue,
  computeSbpRemeasurement,
  computeSbpVestingSchedule,
  G86_PURPOSES,
  SBP_RECOGNIZE_OPERATION_PREFIX,
  SBP_REMEASURE_OPERATION_PREFIX,
  SBP_SETTLEMENT_TYPES,
  SBP_SOURCE_TYPE,
  SbpService,
  sbpRecognizeOperation,
  sbpRemeasureOperation,
} from "../application/sbp-service";
import {
  SbpConditionAlreadyMetError,
  SbpConditionUnknownError,
  SbpEmployeeNotFoundError,
  SbpEquitySettledRemeasureError,
  SbpForfeitureFlipsRecognitionError,
  SbpGrantCodeConflictError,
  SbpGrantEvidenceRequiredError,
  SbpGrantInputInvalidError,
  SbpGrantNotFoundError,
  SbpGrantStatusInvalidError,
  SbpModelInputInvalidError,
  SbpPlanCodeConflictError,
  SbpPlanNotFoundError,
  SbpPlanRetiresInFlightError,
  SbpPlanStatusInvalidError,
  SbpRemeasurementAmountInvalidError,
  SbpRemeasurementDateInvalidError,
  SbpRemeasurementEvidenceRequiredError,
  SbpRemeasurementNoOpError,
  SbpScheduleCompleteError,
  SbpScheduleSeqInvalidError,
  SbpSettlementInvalidError,
  SbpVestingConditionsInvalidError,
  SbpVestingIncompleteError,
} from "../domain/ifrs-errors";
import type { SbpGrantRow, SbpPlanRow } from "../infrastructure/sbp.store";
import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";

/**
 * PHASE-067 (W-306 — T-05, CR-43, L2-07/IFRS 2) · `sbp.spec` — THE
 * SHARE-BASED-PAYMENTS family's unit battery (the unit law: no DB, no
 * Nest container — the contingent-consideration.spec precedent: the
 * store plane + the base-currency reader faked, the service constructed
 * direct with the audit + posting mocks):
 *
 * - (i) THE PURE SCHEDULE — the D-06 contract's own rows (the
 *   straight-line split with the remainder on the last row, the monthly
 *   vesting dates, the grant's own fair value);
 * - (ii) **THE G-86 LINE SHAPE** — the vesting slice's own two legs (DR
 *   SBP_EXPENSE / CR SBP_EQUITY_RESERVE [the equity-settled class] · CR
 *   SBP_LIABILITY [the cash-settled class]; Σ DR == Σ CR EXACTLY — both
 *   legs the SAME slice amount);
 * - (iii) **THE D-05 MODEL-INPUTS PACK** — the grant-date fair value's
 *   worksheet floor (every input carries its name, its value, and its
 *   cited evidence — an un-evidenced input is the typed refusal, zero
 *   writes; no fabricated prices ever post);
 * - (iv) THE ISSUANCE FLOORS — the plan's ACTIVE register, the employee
 *   link, the units/fair-value/date shapes, the code conflicts, the
 *   source-evidence law, the vesting window;
 * - (v) **THE MANUAL LADDER** — the recognition step (the single-use
 *   recognize_{seq} key through the standing engine + the DRAFT →
 *   ACTIVE flip on the first slice) + the second slice + the explicit
 *   seq + the schedule-complete refusal + the terminal refusals;
 * - (vi) THE VESTING-CONDITION TRACKING — the append-only ladder + the
 *   unknown-condition + the already-met floors;
 * - (vii) THE VESTING ACT — the incomplete refusal + the happy VESTED
 *   terminal (the complete schedule + every condition met);
 * - (viii) **THE FORFEITURE LAW** — the reversal of the remaining
 *   schedule (the unvested posted slices reverse through the engine;
 *   the VESTED slices NEVER reverse — zero residue; the unposted rows
 *   close) + the DRAFT refusal;
 * - (ix) **THE CASH-SETTLED REMEASUREMENT** — the liability through P&L
 *   (the remeasure_{seq} ladder) + **THE IFRS 2.13 EQUITY REFUSAL**
 *   (the equity-settled class NEVER remeasured — the typed refusal with
 *   ZERO residue, firing BEFORE the input floors) + the D-05 evidence
 *   law + the no-op + the amount/date floors;
 * - (x) THE SURFACE READS — the boards + the schedule view (the
 *   posted/pending rows + the conditions + the cash-settled liability
 *   fold) + the honest not-founds;
 * - (xi) THE STANDING COUNT PIN (this wave's own site).
 */

// The mocked store plane (the contingent-consideration.spec shape):
// every function faked; the service's module-level import binds here.
vi.mock("../infrastructure/sbp.store", () => ({
  insertSbpPlan: vi.fn(),
  findSbpPlanById: vi.fn(),
  findSbpPlanByCode: vi.fn(),
  listSbpPlans: vi.fn(),
  markSbpPlanActive: vi.fn(),
  markSbpPlanRetired: vi.fn(),
  insertSbpGrant: vi.fn(),
  findSbpGrantById: vi.fn(),
  findSbpGrantByCode: vi.fn(),
  listSbpGrants: vi.fn(),
  markSbpGrantActive: vi.fn(),
  markSbpGrantVested: vi.fn(),
  markSbpGrantForfeited: vi.fn(),
  markSbpGrantRetired: vi.fn(),
  appendSbpConditionMet: vi.fn(),
  listPostedSbpSlices: vi.fn(),
  foldSbpLiability: vi.fn(),
  listSbpRemeasurementRuns: vi.fn(),
  findSbpEmployee: vi.fn(),
}));

// The base-currency reader (the ambient-tenant probe — faked to the
// fixture tenant's own base, never a DB boot in the unit plane).
vi.mock("../../../infra/settings/setting-reader", () => ({
  ownTenantBaseCurrency: vi.fn().mockResolvedValue("SAR"),
}));

import * as store from "../infrastructure/sbp.store";

const findSbpPlanByIdMock = vi.mocked(store.findSbpPlanById);
const findSbpPlanByCodeMock = vi.mocked(store.findSbpPlanByCode);
const listSbpPlansMock = vi.mocked(store.listSbpPlans);
const markSbpPlanRetiredMock = vi.mocked(store.markSbpPlanRetired);
const insertSbpPlanMock = vi.mocked(store.insertSbpPlan);
const findSbpGrantByIdMock = vi.mocked(store.findSbpGrantById);
const findSbpGrantByCodeMock = vi.mocked(store.findSbpGrantByCode);
const listSbpGrantsMock = vi.mocked(store.listSbpGrants);
const markSbpGrantActiveMock = vi.mocked(store.markSbpGrantActive);
const markSbpGrantVestedMock = vi.mocked(store.markSbpGrantVested);
const markSbpGrantForfeitedMock = vi.mocked(store.markSbpGrantForfeited);
const markSbpGrantRetiredMock = vi.mocked(store.markSbpGrantRetired);
const appendSbpConditionMetMock = vi.mocked(store.appendSbpConditionMet);
const listPostedSbpSlicesMock = vi.mocked(store.listPostedSbpSlices);
const foldSbpLiabilityMock = vi.mocked(store.foldSbpLiability);
const findSbpEmployeeMock = vi.mocked(store.findSbpEmployee);

const ACTOR = "67060000-0000-4000-8000-0000000000aa";
const PLAN_ID = "67060000-0000-4000-8000-0000000000p1";
const GRANT_ID = "67060000-0000-4000-8000-0000000000g1";
const EMPLOYEE_ID = "67060000-0000-4000-8000-0000000000e1";
const JOURNAL_ID = "67060000-0000-4000-8000-0000000000j1";

/** The frozen equity-settled plan fixture (4 monthly slices over
 * 10,000 units × 12.500000 = the 125,000 grant-date fair value — each
 * slice 31,250 exactly). */
function planRow(overrides?: Partial<SbpPlanRow>): SbpPlanRow {
  return {
    id: PLAN_ID,
    code: "SBP-PLAN-01",
    name: "the employee share option plan",
    nameAr: "خطة خيارات الأسهم للموظفين",
    description: "the equity-settled plan over a 4-month vesting period",
    settlementType: "EQUITY_SETTLED",
    vestingMonths: 4,
    vestingConditions: [
      { type: "SERVICE", description: "4 months of continuous service" },
      { type: "PERFORMANCE", description: "the EBITDA target of the year" },
    ],
    status: "ACTIVE",
    createdBy: ACTOR,
    version: 2,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
    ...overrides,
  };
}

/** The frozen grant fixture (issued 2026-03-01; the vesting window
 * 2026-03-01 → 2026-07-01). */
function grantRow(overrides?: Partial<SbpGrantRow>): SbpGrantRow {
  return {
    id: GRANT_ID,
    code: "SBP-GRANT-01",
    planId: PLAN_ID,
    employeeId: EMPLOYEE_ID,
    grantDate: "2026-03-01",
    units: "10000.0000",
    fairValuePerUnit: "12.500000",
    modelInputs: [
      {
        name: "share price at grant date",
        value: "12.500000",
        evidence: "the Tadawul closing quote 2026-03-01",
      },
      {
        name: "expected volatility",
        value: "0.280000",
        evidence: "the 3-year historical volatility study 2026-02",
      },
    ],
    sourceEvidence: "the board resolution 2026-07 (the grant minutes)",
    vestingStartDate: "2026-03-01",
    vestingEndDate: "2026-07-01",
    conditionsMet: [],
    status: "ACTIVE",
    createdBy: ACTOR,
    version: 1,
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
    service: new SbpService(audit as never, { post } as never),
  };
}

/** The standing green-path mock posture: the ACTIVE plan + the ACTIVE
 * grant + zero posted slices. */
function greenPath(harness: ReturnType<typeof newService>) {
  findSbpPlanByIdMock.mockResolvedValue(planRow());
  findSbpGrantByIdMock.mockResolvedValue(grantRow());
  listPostedSbpSlicesMock.mockResolvedValue([]);
  harness.post.mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000301" });
}

const ISSUE_INPUT = {
  code: "SBP-GRANT-01",
  planId: PLAN_ID,
  employeeId: EMPLOYEE_ID,
  grantDate: "2026-03-01",
  units: "10000.0000",
  fairValuePerUnit: "12.500000",
  modelInputs: [
    {
      name: "share price at grant date",
      value: "12.500000",
      evidence: "the Tadawul closing quote 2026-03-01",
    },
    {
      name: "expected volatility",
      value: "0.280000",
      evidence: "the 3-year historical volatility study 2026-02",
    },
  ],
  evidence: "the board resolution 2026-07 (the grant minutes)",
};

const REMEASURE_INPUT = {
  measurementDate: "2026-04-30",
  newFairValue: "12000.0000",
  evidence: "the cash-settled liability revaluation study 2026-04",
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("PHASE-067 W-306 (i) — THE PURE SCHEDULE (the D-06 contract's own rows)", () => {
  it("the straight-line split — Σ rows = the grant's fair value EXACTLY (the remainder on the last row)", () => {
    const rows = computeSbpVestingSchedule({
      grantDate: "2026-03-01",
      units: "10000.0000",
      fairValuePerUnit: "12.500000",
      vestingMonths: 4,
    });
    expect(rows).toHaveLength(4);
    expect(computeSbpGrantFairValue("10000.0000", "12.500000")).toBe("125000.0000");
    for (const row of rows) {
      expect(row.amount).toBe("31250.0000");
    }
    expect(
      rows.reduce((sum, row) => sum + Number(row.amount), 0),
    ).toBe(125_000);
  });

  it("the remainder law — a fair value that does not divide evenly carries the remainder on the LAST row", () => {
    const rows = computeSbpVestingSchedule({
      grantDate: "2026-03-01",
      units: "1000.0000",
      fairValuePerUnit: "1.000100",
      vestingMonths: 3,
    });
    // 1000 × 1.0001 = 1000.10 → three slices of 333.3667 (HALF_UP) + the
    // last-row remainder 333.3666 (Σ EXACTLY 1000.10, never a rounding
    // drift — the Decimal-exact computation, never a hand-fabricated
    // figure)
    expect(rows[0]!.amount).toBe("333.3667");
    expect(rows[1]!.amount).toBe("333.3667");
    expect(rows[2]!.amount).toBe("333.3666");
    expect(
      rows.reduce((sum, row) => sum + Number(row.amount), 0),
    ).toBeCloseTo(1_000.1, 10);
  });

  it("the monthly vesting dates — the grant date's own anniversaries, day-clamped (2026-01-31 + 1 month = 2026-02-28)", () => {
    const rows = computeSbpVestingSchedule({
      grantDate: "2026-01-31",
      units: "12000.0000",
      fairValuePerUnit: "1.000000",
      vestingMonths: 2,
    });
    expect(rows[0]!.periodStart).toBe("2026-01-31");
    expect(rows[0]!.vestingDate).toBe("2026-02-28");
    expect(rows[1]!.periodStart).toBe("2026-02-28");
    expect(rows[1]!.vestingDate).toBe("2026-03-31");
  });

  it("the contract's own vocabulary + source keys (the 068 seam's documented shape)", () => {
    expect(SBP_SOURCE_TYPE).toBe("sbp_grant");
    expect(sbpRecognizeOperation(1)).toBe("recognize_1");
    expect(SBP_RECOGNIZE_OPERATION_PREFIX).toBe("recognize_");
    expect(sbpRemeasureOperation(2)).toBe("remeasure_2");
    expect(SBP_REMEASURE_OPERATION_PREFIX).toBe("remeasure_");
    expect(SBP_SETTLEMENT_TYPES).toEqual(["EQUITY_SETTLED", "CASH_SETTLED"]);
    expect(G86_PURPOSES).toEqual({
      sbpExpense: "SBP_EXPENSE",
      sbpEquityReserve: "SBP_EQUITY_RESERVE",
      sbpLiability: "SBP_LIABILITY",
      sbpRemeasurementPnl: "SBP_REMEASUREMENT_PNL",
    });
  });
});

describe("PHASE-067 W-306 (ii) — THE G-86 LINE SHAPE (the vesting slice's own two legs)", () => {
  const schedule = computeSbpVestingSchedule({
    grantDate: "2026-03-01",
    units: "10000.0000",
    fairValuePerUnit: "12.500000",
    vestingMonths: 4,
  });

  it("THE EQUITY-SETTLED CLASS — DR the SBP expense / CR the SBP equity reserve (the G-86 shape)", () => {
    const lines = buildSbpVestingSliceLines(
      { code: "SBP-GRANT-01" },
      { settlementType: "EQUITY_SETTLED" },
      schedule[0]!,
    );
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      purpose: "SBP_EXPENSE",
      direction: "DEBIT",
      amount: "31250.0000",
    });
    expect(lines[1]).toMatchObject({
      purpose: "SBP_EQUITY_RESERVE",
      direction: "CREDIT",
      amount: "31250.0000",
    });
    // Σ DR == Σ CR EXACTLY (both legs the SAME slice amount)
    expect(lines[0]!.amount).toBe(lines[1]!.amount);
    // bilingual memos on every leg
    expect(lines[0]!.memo?.en).toContain("SBP-GRANT-01");
    expect(lines[0]!.memo?.ar).toContain("المدفوعات");
    expect(lines[1]!.memo?.ar).toContain("احتياطي");
  });

  it("THE CASH-SETTLED CLASS — DR the SBP expense / CR the SBP liability", () => {
    const lines = buildSbpVestingSliceLines(
      { code: "SBP-GRANT-01" },
      { settlementType: "CASH_SETTLED" },
      schedule[1]!,
    );
    expect(lines[0]).toMatchObject({
      purpose: "SBP_EXPENSE",
      direction: "DEBIT",
      amount: "31250.0000",
    });
    expect(lines[1]).toMatchObject({
      purpose: "SBP_LIABILITY",
      direction: "CREDIT",
      amount: "31250.0000",
    });
  });

  it("THE REMEASUREMENT LINE SHAPE — the INCREASE arm charges the LOSS (DR P&L / CR the liability); the DECREASE arm credits the GAIN", () => {
    const increase = buildSbpRemeasurementLines(
      { code: "SBP-CASH-01" },
      computeSbpRemeasurement({ currentCarrying: "10000.0000", newFairValue: "12000.0000" }),
    );
    expect(increase).toHaveLength(2);
    expect(increase[0]).toMatchObject({
      purpose: "SBP_REMEASUREMENT_PNL",
      direction: "DEBIT",
      amount: "2000.0000",
    });
    expect(increase[1]).toMatchObject({
      purpose: "SBP_LIABILITY",
      direction: "CREDIT",
      amount: "2000.0000",
    });
    const decrease = buildSbpRemeasurementLines(
      { code: "SBP-CASH-01" },
      computeSbpRemeasurement({ currentCarrying: "12000.0000", newFairValue: "9000.0000" }),
    );
    expect(decrease[0]).toMatchObject({
      purpose: "SBP_LIABILITY",
      direction: "DEBIT",
      amount: "3000.0000",
    });
    expect(decrease[1]).toMatchObject({
      purpose: "SBP_REMEASUREMENT_PNL",
      direction: "CREDIT",
      amount: "3000.0000",
    });
  });

  it("THE PURE REMEASUREMENT FOLD — the INCREASE/DECREASE/UNCHANGED arms", () => {
    const up = computeSbpRemeasurement({ currentCarrying: "10000.0000", newFairValue: "12000.0000" });
    expect(up).toMatchObject({
      previousCarrying: "10000.0000",
      newFairValue: "12000.0000",
      delta: "2000.0000",
      direction: "INCREASE",
      pnlEffect: "LOSS",
      currentCarrying: "12000.0000",
    });
    const down = computeSbpRemeasurement({ currentCarrying: "12000.0000", newFairValue: "9000.0000" });
    expect(down).toMatchObject({ delta: "-3000.0000", direction: "DECREASE", pnlEffect: "GAIN" });
    const flat = computeSbpRemeasurement({ currentCarrying: "10000.0000", newFairValue: "10000.0000" });
    expect(flat).toMatchObject({ direction: "UNCHANGED", pnlEffect: "NONE" });
  });
});

describe("PHASE-067 W-306 (iii) — THE D-05 MODEL-INPUTS PACK (the grant-date fair value's worksheet law)", () => {
  it("an input without its cited evidence refuses typed with ZERO writes", async () => {
    const harness = newService();
    findSbpPlanByIdMock.mockResolvedValue(planRow());
    findSbpEmployeeMock.mockResolvedValue({ id: EMPLOYEE_ID, code: "EMP-001", name: "the employee" });
    findSbpGrantByCodeMock.mockResolvedValue(undefined);
    await expect(
      harness.service.issueGrant(
        {
          ...ISSUE_INPUT,
          modelInputs: [
            { name: "share price at grant date", value: "12.500000", evidence: "   " },
          ],
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(SbpModelInputInvalidError);
    expect(store.insertSbpGrant).not.toHaveBeenCalled();
    expect(harness.post).not.toHaveBeenCalled();
  });

  it("an empty worksheet refuses typed (the fair value is sourced, never guessed)", async () => {
    const harness = newService();
    findSbpPlanByIdMock.mockResolvedValue(planRow());
    findSbpEmployeeMock.mockResolvedValue({ id: EMPLOYEE_ID, code: "EMP-001", name: "the employee" });
    await expect(
      harness.service.issueGrant({ ...ISSUE_INPUT, modelInputs: [] }, ACTOR),
    ).rejects.toBeInstanceOf(SbpModelInputInvalidError);
    expect(store.insertSbpGrant).not.toHaveBeenCalled();
  });

  it("a non-canonical input value refuses typed", async () => {
    const harness = newService();
    findSbpPlanByIdMock.mockResolvedValue(planRow());
    findSbpEmployeeMock.mockResolvedValue({ id: EMPLOYEE_ID, code: "EMP-001", name: "the employee" });
    await expect(
      harness.service.issueGrant(
        {
          ...ISSUE_INPUT,
          modelInputs: [
            { name: "share price at grant date", value: "12.5.0", evidence: "the quote" },
          ],
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(SbpModelInputInvalidError);
  });

  it("the grant's own source evidence is required (a blank citation refuses typed)", async () => {
    const harness = newService();
    findSbpPlanByIdMock.mockResolvedValue(planRow());
    findSbpEmployeeMock.mockResolvedValue({ id: EMPLOYEE_ID, code: "EMP-001", name: "the employee" });
    await expect(
      harness.service.issueGrant({ ...ISSUE_INPUT, evidence: "  " }, ACTOR),
    ).rejects.toBeInstanceOf(SbpGrantEvidenceRequiredError);
    expect(store.insertSbpGrant).not.toHaveBeenCalled();
  });
});

describe("PHASE-067 W-306 (iv) — THE ISSUANCE FLOORS", () => {
  it("a grant on a DRAFT plan refuses typed (the plan's grants issue only on the ACTIVE register)", async () => {
    const harness = newService();
    findSbpPlanByIdMock.mockResolvedValue(planRow({ status: "DRAFT" }));
    await expect(harness.service.issueGrant(ISSUE_INPUT, ACTOR)).rejects.toBeInstanceOf(
      SbpPlanStatusInvalidError,
    );
    expect(store.insertSbpGrant).not.toHaveBeenCalled();
  });

  it("an unknown employee link refuses typed (the payroll register's own row)", async () => {
    const harness = newService();
    findSbpPlanByIdMock.mockResolvedValue(planRow());
    findSbpEmployeeMock.mockResolvedValue(undefined);
    await expect(harness.service.issueGrant(ISSUE_INPUT, ACTOR)).rejects.toBeInstanceOf(
      SbpEmployeeNotFoundError,
    );
  });

  it("a taken grant code refuses typed (the uq floor)", async () => {
    const harness = newService();
    findSbpPlanByIdMock.mockResolvedValue(planRow());
    findSbpEmployeeMock.mockResolvedValue({ id: EMPLOYEE_ID, code: "EMP-001", name: "the employee" });
    findSbpGrantByCodeMock.mockResolvedValue(grantRow());
    await expect(harness.service.issueGrant(ISSUE_INPUT, ACTOR)).rejects.toBeInstanceOf(
      SbpGrantCodeConflictError,
    );
  });

  it("the units/fair-value/date floors (positive units, non-negative ≤6dp fair value, a real ISO date)", async () => {
    const harness = newService();
    findSbpPlanByIdMock.mockResolvedValue(planRow());
    findSbpEmployeeMock.mockResolvedValue({ id: EMPLOYEE_ID, code: "EMP-001", name: "the employee" });
    findSbpGrantByCodeMock.mockResolvedValue(undefined);
    await expect(
      harness.service.issueGrant({ ...ISSUE_INPUT, units: "0.0000" }, ACTOR),
    ).rejects.toBeInstanceOf(SbpGrantInputInvalidError);
    await expect(
      harness.service.issueGrant({ ...ISSUE_INPUT, units: "1.00001" }, ACTOR),
    ).rejects.toBeInstanceOf(SbpGrantInputInvalidError);
    await expect(
      harness.service.issueGrant({ ...ISSUE_INPUT, fairValuePerUnit: "-1.000000" }, ACTOR),
    ).rejects.toBeInstanceOf(SbpGrantInputInvalidError);
    await expect(
      harness.service.issueGrant({ ...ISSUE_INPUT, grantDate: "2026-02-30" }, ACTOR),
    ).rejects.toBeInstanceOf(SbpGrantInputInvalidError);
  });

  it("the plan authoring floors — the closed settlement vocabulary + the conditions ladder + the code conflicts", async () => {
    const harness = newService();
    await expect(
      harness.service.createPlan(
        {
          code: "SBP-PLAN-02",
          name: "the plan",
          description: "the description",
          settlementType: "BOTH_SETTLED",
          vestingMonths: 4,
          vestingConditions: [{ type: "SERVICE", description: "the service" }],
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(SbpSettlementInvalidError);
    await expect(
      harness.service.createPlan(
        {
          code: "SBP-PLAN-02",
          name: "the plan",
          description: "the description",
          settlementType: "EQUITY_SETTLED",
          vestingMonths: 4,
          vestingConditions: [],
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(SbpVestingConditionsInvalidError);
    findSbpPlanByCodeMock.mockResolvedValue(planRow());
    await expect(
      harness.service.createPlan(
        {
          code: "SBP-PLAN-01",
          name: "the plan",
          description: "the description",
          settlementType: "EQUITY_SETTLED",
          vestingMonths: 4,
          vestingConditions: [{ type: "SERVICE", description: "the service" }],
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(SbpPlanCodeConflictError);
    expect(insertSbpPlanMock).not.toHaveBeenCalled();
  });

  it("the retire-act in-flight floor — a plan with live grants never strands them", async () => {
    const harness = newService();
    findSbpPlanByIdMock.mockResolvedValue(planRow());
    listSbpPlansMock.mockResolvedValue([
      { ...planRow(), grantCount: 2, inFlightCount: 1 },
    ]);
    await expect(harness.service.retirePlan(PLAN_ID, ACTOR)).rejects.toBeInstanceOf(
      SbpPlanRetiresInFlightError,
    );
    expect(markSbpPlanRetiredMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-067 W-306 (v) — THE MANUAL LADDER (the D-06 recognition steps)", () => {
  it("the first slice posts ONE journal with the single-use recognize_1 key + flips the grant DRAFT → ACTIVE in the SAME transaction", async () => {
    const harness = newService();
    findSbpPlanByIdMock.mockResolvedValue(planRow());
    findSbpGrantByIdMock.mockResolvedValue(grantRow({ status: "DRAFT" }));
    listPostedSbpSlicesMock.mockResolvedValue([]);
    harness.post.mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000301" });
    markSbpGrantActiveMock.mockResolvedValue(grantRow({ status: "ACTIVE", version: 2 }));
    const result = await harness.service.recognizeGrant(GRANT_ID, {}, ACTOR);
    expect(result.row).toMatchObject({ seq: 1, vestingDate: "2026-04-01", amount: "31250.0000" });
    expect(result.journalEntryId).toBe(JOURNAL_ID);
    expect(result.entryNo).toBe("JE-2026-000301");
    expect(result.grant.status).toBe("ACTIVE");
    expect(harness.post).toHaveBeenCalledTimes(1);
    const spec = harness.post.mock.calls[0]![0] as {
      source: { docType: string; docId: string; operation: string };
      entryDate: string;
      reference: string;
      currency: string;
      lines: { purpose: string; direction: string; amount: string }[];
    };
    expect(spec.source).toEqual({
      docType: "sbp_grant",
      docId: GRANT_ID,
      operation: "recognize_1",
    });
    expect(spec.entryDate).toBe("2026-04-01");
    expect(spec.reference).toBe("SBP-GRANT-01");
    expect(spec.currency).toBe("SAR");
    // THE G-86 LINE SHAPE (equity-settled): DR expense / CR equity reserve
    expect(spec.lines).toHaveLength(2);
    expect(spec.lines[0]).toMatchObject({
      purpose: "SBP_EXPENSE",
      direction: "DEBIT",
      amount: "31250.0000",
    });
    expect(spec.lines[1]).toMatchObject({
      purpose: "SBP_EQUITY_RESERVE",
      direction: "CREDIT",
      amount: "31250.0000",
    });
    // the flip rides the SAME ambient transaction
    expect(markSbpGrantActiveMock).toHaveBeenCalledTimes(1);
    // the audit row
    expect(harness.audit.record).toHaveBeenCalledTimes(1);
    const audit = harness.audit.record.mock.calls[0]![0] as {
      action: string;
      entityId: string;
      after: Record<string, unknown>;
    };
    expect(audit.action).toBe("ifrs.sbp_grant_recognized");
    expect(audit.entityId).toBe(GRANT_ID);
    expect(audit.after).toMatchObject({ seq: 1, amount: "31250.0000", status: "ACTIVE" });
  });

  it("the second slice — the explicit seq arm (recognize_2 posts the row 2 slice at the caller's own date)", async () => {
    const harness = newService();
    greenPath(harness);
    listPostedSbpSlicesMock.mockResolvedValue([
      { entryId: JOURNAL_ID, entryNo: "JE-2026-000301", entryDate: "2026-04-01", seq: 1, amount: "31250.0000" },
    ]);
    const result = await harness.service.recognizeGrant(
      GRANT_ID,
      { seq: 2, date: "2026-04-15" },
      ACTOR,
    );
    expect(result.row).toMatchObject({ seq: 2, amount: "31250.0000" });
    const spec = harness.post.mock.calls[0]![0] as {
      source: { operation: string };
      entryDate: string;
      lines: { purpose: string; direction: string; amount: string }[];
    };
    expect(spec.source.operation).toBe("recognize_2");
    expect(spec.entryDate).toBe("2026-04-15");
    expect(spec.lines[0]).toMatchObject({ purpose: "SBP_EXPENSE", direction: "DEBIT" });
    expect(spec.lines[1]).toMatchObject({
      purpose: "SBP_EQUITY_RESERVE",
      direction: "CREDIT",
    });
  });

  it("the schedule-complete refusal — every row posted closes the ladder (typed, zero residue)", async () => {
    const harness = newService();
    greenPath(harness);
    listPostedSbpSlicesMock.mockResolvedValue([1, 2, 3, 4].map((seq) => ({
      entryId: JOURNAL_ID,
      entryNo: `JE-2026-00030${String(seq)}`,
      entryDate: "2026-04-01",
      seq,
      amount: "31250.0000",
    })));
    await expect(harness.service.recognizeGrant(GRANT_ID, {}, ACTOR)).rejects.toBeInstanceOf(
      SbpScheduleCompleteError,
    );
    expect(harness.post).not.toHaveBeenCalled();
  });

  it("the explicit seq's own floor + the terminal refusals (FORFEITED never re-enters; VESTED is complete)", async () => {
    const harness = newService();
    greenPath(harness);
    await expect(
      harness.service.recognizeGrant(GRANT_ID, { seq: 5 }, ACTOR),
    ).rejects.toBeInstanceOf(SbpScheduleSeqInvalidError);
    await expect(
      harness.service.recognizeGrant(GRANT_ID, { seq: 0 }, ACTOR),
    ).rejects.toBeInstanceOf(SbpScheduleSeqInvalidError);
    findSbpGrantByIdMock.mockResolvedValue(grantRow({ status: "FORFEITED" }));
    await expect(harness.service.recognizeGrant(GRANT_ID, {}, ACTOR)).rejects.toBeInstanceOf(
      SbpGrantStatusInvalidError,
    );
    expect(harness.post).not.toHaveBeenCalled();
  });
});

describe("PHASE-067 W-306 (vi) — THE VESTING-CONDITION TRACKING (the append-only ladder)", () => {
  it("the recorded fact lands on the conditions_met ladder", async () => {
    const harness = newService();
    greenPath(harness);
    appendSbpConditionMetMock.mockResolvedValue(
      grantRow({ conditionsMet: [{ condition: "the EBITDA target of the year", metAt: "2026-06-30" }] }),
    );
    const updated = await harness.service.meetGrantCondition(
      GRANT_ID,
      { condition: "the EBITDA target of the year" },
      ACTOR,
    );
    expect(updated.conditionsMet).toHaveLength(1);
    expect(appendSbpConditionMetMock).toHaveBeenCalledWith(GRANT_ID, [
      { condition: "the EBITDA target of the year", metAt: expect.any(String) },
    ]);
    expect(harness.audit.record).toHaveBeenCalledTimes(1);
  });

  it("a condition not on the plan's ladder refuses typed (never a free-text condition)", async () => {
    const harness = newService();
    greenPath(harness);
    await expect(
      harness.service.meetGrantCondition(GRANT_ID, { condition: "a made-up condition" }, ACTOR),
    ).rejects.toBeInstanceOf(SbpConditionUnknownError);
    expect(appendSbpConditionMetMock).not.toHaveBeenCalled();
  });

  it("an already-met condition refuses typed (the append-only discipline)", async () => {
    const harness = newService();
    greenPath(harness);
    findSbpGrantByIdMock.mockResolvedValue(
      grantRow({ conditionsMet: [{ condition: "the EBITDA target of the year", metAt: "2026-06-30" }] }),
    );
    await expect(
      harness.service.meetGrantCondition(GRANT_ID, { condition: "the EBITDA target of the year" }, ACTOR),
    ).rejects.toBeInstanceOf(SbpConditionAlreadyMetError);
  });
});

describe("PHASE-067 W-306 (vii) — THE VESTING ACT (the state machine's positive terminal)", () => {
  it("the incomplete schedule refuses typed (naming the unposted rows + the unmet conditions)", async () => {
    const harness = newService();
    greenPath(harness);
    listPostedSbpSlicesMock.mockResolvedValue([
      { entryId: JOURNAL_ID, entryNo: "JE-1", entryDate: "2026-04-01", seq: 1, amount: "31250.0000" },
    ]);
    await expect(harness.service.vestGrant(GRANT_ID, {}, ACTOR)).rejects.toBeInstanceOf(
      SbpVestingIncompleteError,
    );
  });

  it("the complete schedule + every condition met flips the grant VESTED (no journal — the expense rode the schedule's own journals)", async () => {
    const harness = newService();
    greenPath(harness);
    listPostedSbpSlicesMock.mockResolvedValue([1, 2, 3, 4].map((seq) => ({
      entryId: JOURNAL_ID,
      entryNo: `JE-2026-00030${String(seq)}`,
      entryDate: "2026-04-01",
      seq,
      amount: "31250.0000",
    })));
    findSbpGrantByIdMock.mockResolvedValue(
      grantRow({ conditionsMet: [{ condition: "the EBITDA target of the year", metAt: "2026-06-30" }] }),
    );
    markSbpGrantVestedMock.mockResolvedValue(grantRow({ status: "VESTED", version: 3 }));
    const vested = await harness.service.vestGrant(GRANT_ID, {}, ACTOR);
    expect(vested.status).toBe("VESTED");
    expect(harness.post).not.toHaveBeenCalled();
    expect(harness.audit.record).toHaveBeenCalledTimes(1);
  });
});

describe("PHASE-067 W-306 (viii) — THE FORFEITURE LAW (the reversal of the remaining schedule)", () => {
  it("the unvested posted slices reverse through the engine; the VESTED slices NEVER reverse (zero residue); the unposted rows close", async () => {
    const harness = newService();
    greenPath(harness);
    // slice 1 posted AT its vesting date 2026-04-01 (VESTED at the forfeit
    // date); slice 2 posted EARLY at 2026-04-15 (its vesting date
    // 2026-05-01 is in the future — the unvested arm)
    listPostedSbpSlicesMock.mockResolvedValue([
      { entryId: JOURNAL_ID, entryNo: "JE-2026-000301", entryDate: "2026-04-01", seq: 1, amount: "31250.0000" },
      { entryId: JOURNAL_ID, entryNo: "JE-2026-000302", entryDate: "2026-04-15", seq: 2, amount: "31250.0000" },
    ]);
    markSbpGrantForfeitedMock.mockResolvedValue(grantRow({ status: "FORFEITED", version: 2 }));
    const result = await harness.service.forfeitGrant(
      GRANT_ID,
      { forfeitDate: "2026-04-15" },
      ACTOR,
    );
    expect(result.reversalTotal).toBe("31250.0000");
    expect(result.vestedSlicesKept).toBe(1);
    expect(result.unpostedRowsClosed).toBe(2);
    expect(result.grant.status).toBe("FORFEITED");
    // ONE reversal journal — DR the equity reserve / CR the expense at
    // the UNVESTED slice's amount (the vested slice's journal untouched)
    expect(harness.post).toHaveBeenCalledTimes(1);
    const spec = harness.post.mock.calls[0]![0] as {
      source: { docType: string; docId: string; operation: string };
      entryDate: string;
      lines: { purpose: string; direction: string; amount: string }[];
    };
    expect(spec.source).toEqual({ docType: "sbp_grant", docId: GRANT_ID, operation: "forfeit" });
    expect(spec.entryDate).toBe("2026-04-15");
    expect(spec.lines).toHaveLength(2);
    expect(spec.lines[0]).toMatchObject({
      purpose: "SBP_EQUITY_RESERVE",
      direction: "DEBIT",
      amount: "31250.0000",
    });
    expect(spec.lines[1]).toMatchObject({
      purpose: "SBP_EXPENSE",
      direction: "CREDIT",
      amount: "31250.0000",
    });
    // the flip lands with the journal in the SAME ambient transaction
    expect(markSbpGrantForfeitedMock).toHaveBeenCalledTimes(1);
    expect(harness.audit.record).toHaveBeenCalledTimes(1);
  });

  it("the cash-settled forfeiture reverses on the LIABILITY leg (DR the liability / CR the expense)", async () => {
    const harness = newService();
    greenPath(harness);
    findSbpPlanByIdMock.mockResolvedValue(planRow({ settlementType: "CASH_SETTLED" }));
    listPostedSbpSlicesMock.mockResolvedValue([
      { entryId: JOURNAL_ID, entryNo: "JE-2026-000301", entryDate: "2026-03-20", seq: 1, amount: "31250.0000" },
    ]);
    markSbpGrantForfeitedMock.mockResolvedValue(grantRow({ status: "FORFEITED", version: 2 }));
    const result = await harness.service.forfeitGrant(GRANT_ID, { forfeitDate: "2026-03-25" }, ACTOR);
    expect(result.reversalTotal).toBe("31250.0000");
    const spec = harness.post.mock.calls[0]![0] as {
      lines: { purpose: string; direction: string }[];
    };
    expect(spec.lines[0]).toMatchObject({ purpose: "SBP_LIABILITY", direction: "DEBIT" });
    expect(spec.lines[1]).toMatchObject({ purpose: "SBP_EXPENSE", direction: "CREDIT" });
  });

  it("the honest zero-reversal arm — every posted slice already VESTED: the terminal flip alone, ZERO journals", async () => {
    const harness = newService();
    greenPath(harness);
    listPostedSbpSlicesMock.mockResolvedValue([1, 2].map((seq) => ({
      entryId: JOURNAL_ID,
      entryNo: `JE-2026-00030${String(seq)}`,
      entryDate: "2026-04-01",
      seq,
      amount: "31250.0000",
    })));
    markSbpGrantForfeitedMock.mockResolvedValue(grantRow({ status: "FORFEITED", version: 2 }));
    const result = await harness.service.forfeitGrant(
      GRANT_ID,
      { forfeitDate: "2026-06-30" },
      ACTOR,
    );
    expect(result.reversalTotal).toBe("0.0000");
    expect(result.vestedSlicesKept).toBe(2);
    expect(harness.post).not.toHaveBeenCalled();
    expect(markSbpGrantForfeitedMock).toHaveBeenCalledTimes(1);
  });

  it("the DRAFT arm refuses typed — nothing posted to reverse (the close-out is the retire act)", async () => {
    const harness = newService();
    greenPath(harness);
    findSbpGrantByIdMock.mockResolvedValue(grantRow({ status: "DRAFT" }));
    await expect(
      harness.service.forfeitGrant(GRANT_ID, {}, ACTOR),
    ).rejects.toBeInstanceOf(SbpForfeitureFlipsRecognitionError);
    expect(harness.post).not.toHaveBeenCalled();
    expect(markSbpGrantForfeitedMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-067 W-306 (ix) — THE CASH-SETTLED REMEASUREMENT (the W-305 ladder verbatim)", () => {
  function cashGreenPath(harness: ReturnType<typeof newService>) {
    findSbpPlanByIdMock.mockResolvedValue(planRow({ settlementType: "CASH_SETTLED" }));
    findSbpGrantByIdMock.mockResolvedValue(grantRow({ code: "SBP-CASH-01" }));
    foldSbpLiabilityMock.mockResolvedValue({ carrying: "10000.0000", runCount: 0 });
    harness.post.mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000401" });
  }

  it("the happy run — the liability through P&L with the single-use remeasure_1 key + the cited evidence on the journal's own narrative", async () => {
    const harness = newService();
    cashGreenPath(harness);
    const result = await harness.service.remeasureGrant(GRANT_ID, REMEASURE_INPUT, ACTOR);
    expect(result.seq).toBe(1);
    expect(result.computation).toMatchObject({
      previousCarrying: "10000.0000",
      newFairValue: "12000.0000",
      delta: "2000.0000",
      direction: "INCREASE",
      pnlEffect: "LOSS",
      currentCarrying: "12000.0000",
    });
    const spec = harness.post.mock.calls[0]![0] as {
      source: { docType: string; docId: string; operation: string };
      entryDate: string;
      description: { en: string };
      lines: { purpose: string; direction: string; amount: string }[];
    };
    expect(spec.source).toEqual({
      docType: "sbp_grant",
      docId: GRANT_ID,
      operation: "remeasure_1",
    });
    expect(spec.entryDate).toBe("2026-04-30");
    expect(spec.lines[0]).toMatchObject({
      purpose: "SBP_REMEASUREMENT_PNL",
      direction: "DEBIT",
      amount: "2000.0000",
    });
    expect(spec.lines[1]).toMatchObject({
      purpose: "SBP_LIABILITY",
      direction: "CREDIT",
      amount: "2000.0000",
    });
    expect(spec.description.en).toContain("the cash-settled liability revaluation study 2026-04");
    expect(harness.audit.record).toHaveBeenCalledTimes(1);
  });

  it("the second run — the remeasure_2 ladder (the DECREASE arm: DR the liability / CR the P&L gain)", async () => {
    const harness = newService();
    cashGreenPath(harness);
    foldSbpLiabilityMock.mockResolvedValue({ carrying: "12000.0000", runCount: 1 });
    const result = await harness.service.remeasureGrant(
      GRANT_ID,
      {
        measurementDate: "2026-06-30",
        newFairValue: "9000.0000",
        evidence: "the half-year revaluation study 2026-06",
      },
      ACTOR,
    );
    expect(result.seq).toBe(2);
    expect(result.computation.delta).toBe("-3000.0000");
    expect(result.computation.pnlEffect).toBe("GAIN");
    const spec = harness.post.mock.calls[0]![0] as {
      source: { operation: string };
      lines: { purpose: string; direction: string; amount: string }[];
    };
    expect(spec.source.operation).toBe("remeasure_2");
    expect(spec.lines[0]).toMatchObject({
      purpose: "SBP_LIABILITY",
      direction: "DEBIT",
      amount: "3000.0000",
    });
    expect(spec.lines[1]).toMatchObject({
      purpose: "SBP_REMEASUREMENT_PNL",
      direction: "CREDIT",
      amount: "3000.0000",
    });
  });

  it("**THE IFRS 2.13 LAW** — an equity-settled grant NEVER remeasures: the typed refusal with ZERO engine calls, firing BEFORE the input floors", async () => {
    const harness = newService();
    greenPath(harness); // the standing fixture is EQUITY_SETTLED
    await expect(
      harness.service.remeasureGrant(GRANT_ID, REMEASURE_INPUT, ACTOR),
    ).rejects.toBeInstanceOf(SbpEquitySettledRemeasureError);
    const failure = new SbpEquitySettledRemeasureError({ grantId: GRANT_ID, code: "SBP-GRANT-01" });
    expect(failure.message).toContain("NEVER remeasured");
    expect(failure.message).toContain("IFRS 2.13");
    expect(failure.message).toContain("لا تُعاد قياسها");
    // even a malformed attempt on an equity-settled grant refuses on the LAW
    await expect(
      harness.service.remeasureGrant(
        GRANT_ID,
        { measurementDate: "not-a-date", newFairValue: "-1", evidence: "  " },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(SbpEquitySettledRemeasureError);
    expect(harness.post).not.toHaveBeenCalled();
    expect(harness.audit.record).not.toHaveBeenCalled();
  });

  it("the D-05 evidence law + the no-op + the amount/date floors at the remeasurement plane", async () => {
    const harness = newService();
    cashGreenPath(harness);
    await expect(
      harness.service.remeasureGrant(GRANT_ID, { ...REMEASURE_INPUT, evidence: "   " }, ACTOR),
    ).rejects.toBeInstanceOf(SbpRemeasurementEvidenceRequiredError);
    await expect(
      harness.service.remeasureGrant(
        GRANT_ID,
        { ...REMEASURE_INPUT, newFairValue: "10000.0000" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(SbpRemeasurementNoOpError);
    await expect(
      harness.service.remeasureGrant(GRANT_ID, { ...REMEASURE_INPUT, newFairValue: "-1.0000" }, ACTOR),
    ).rejects.toBeInstanceOf(SbpRemeasurementAmountInvalidError);
    await expect(
      harness.service.remeasureGrant(GRANT_ID, { ...REMEASURE_INPUT, measurementDate: "2026-02-30" }, ACTOR),
    ).rejects.toBeInstanceOf(SbpRemeasurementDateInvalidError);
    expect(harness.post).not.toHaveBeenCalled();
  });
});

describe("PHASE-067 W-306 (x) — THE SURFACE READS (the boards + the schedule view + the not-founds)", () => {
  it("the schedule view carries the posted/pending rows + the conditions tracking + the cash-settled liability fold", async () => {
    const harness = newService();
    findSbpPlanByIdMock.mockResolvedValue(planRow({ settlementType: "CASH_SETTLED" }));
    findSbpGrantByIdMock.mockResolvedValue(
      grantRow({ conditionsMet: [{ condition: "the EBITDA target of the year", metAt: "2026-06-30" }] }),
    );
    listPostedSbpSlicesMock.mockResolvedValue([
      { entryId: JOURNAL_ID, entryNo: "JE-2026-000301", entryDate: "2026-04-01", seq: 1, amount: "31250.0000" },
    ]);
    foldSbpLiabilityMock.mockResolvedValue({ carrying: "31250.0000", runCount: 1 });
    const view = await harness.service.grantSchedule(GRANT_ID);
    expect(view).toMatchObject({
      grantCode: "SBP-GRANT-01",
      planCode: "SBP-PLAN-01",
      settlementType: "CASH_SETTLED",
      grantFairValue: "125000.0000",
      recognizedTotal: "31250.0000",
      remainingTotal: "93750.0000",
      complete: false,
      liabilityCarrying: "31250.0000",
      remeasurementRunCount: 1,
    });
    expect(view.rows).toHaveLength(4);
    expect(view.rows[0]).toMatchObject({ seq: 1, posted: true, entryNo: "JE-2026-000301" });
    expect(view.rows[1]).toMatchObject({ seq: 2, posted: false, entryNo: null });
    expect(view.conditions).toEqual([
      { type: "SERVICE", description: "4 months of continuous service", met: false, metAt: null },
      {
        type: "PERFORMANCE",
        description: "the EBITDA target of the year",
        met: true,
        metAt: "2026-06-30",
      },
    ]);
  });

  it("the equity-settled schedule view carries NO liability fold", async () => {
    const harness = newService();
    greenPath(harness);
    const view = await harness.service.grantSchedule(GRANT_ID);
    expect(view.liabilityCarrying).toBeNull();
    expect(view.remeasurementRunCount).toBe(0);
  });

  it("the boards read the store's own register listings", async () => {
    const harness = newService();
    listSbpPlansMock.mockResolvedValue([{ ...planRow(), grantCount: 1, inFlightCount: 1 }]);
    const plans = await harness.service.listPlans();
    expect(plans).toHaveLength(1);
    expect(plans[0]).toMatchObject({ code: "SBP-PLAN-01", inFlightCount: 1 });
    listSbpGrantsMock.mockResolvedValue([]);
    expect(await harness.service.listGrants()).toEqual([]);
  });

  it("the honest not-founds (A7 parity — the plan + the grant planes)", async () => {
    const harness = newService();
    findSbpPlanByIdMock.mockResolvedValue(undefined);
    listSbpPlansMock.mockResolvedValue([]);
    await expect(harness.service.plan(PLAN_ID)).rejects.toBeInstanceOf(SbpPlanNotFoundError);
    await expect(harness.service.issueGrant(ISSUE_INPUT, ACTOR)).rejects.toBeInstanceOf(
      SbpPlanNotFoundError,
    );
    findSbpGrantByIdMock.mockResolvedValue(undefined);
    await expect(harness.service.grantSchedule(GRANT_ID)).rejects.toBeInstanceOf(SbpGrantNotFoundError);
    await expect(harness.service.recognizeGrant(GRANT_ID, {}, ACTOR)).rejects.toBeInstanceOf(
      SbpGrantNotFoundError,
    );
    await expect(harness.service.forfeitGrant(GRANT_ID, {}, ACTOR)).rejects.toBeInstanceOf(
      SbpGrantNotFoundError,
    );
  });

  it("the DRAFT-only retire terminal + the recognized grant's honest refusal", async () => {
    const harness = newService();
    findSbpGrantByIdMock.mockResolvedValue(grantRow({ status: "DRAFT" }));
    markSbpGrantRetiredMock.mockResolvedValue(grantRow({ status: "RETIRED", version: 2 }));
    const retired = await harness.service.retireGrant(GRANT_ID, ACTOR);
    expect(retired.status).toBe("RETIRED");
    findSbpGrantByIdMock.mockResolvedValue(grantRow({ status: "ACTIVE" }));
    await expect(harness.service.retireGrant(GRANT_ID, ACTOR)).rejects.toBeInstanceOf(
      SbpGrantStatusInvalidError,
    );
  });
});

describe("PHASE-067 W-306 (xi) — the standing count pin (the twelfth site — this wave's own)", () => {
  it("ROUTE_PERMISSIONS 1,920 → 1,934 (+14 — this wave's SBP plans/grants family)", () => {
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the posted grid immutable, the unposted tail alone re-grids, the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-311 — T-10, dated 2026-12-20): 1,963 → 1,973 — the XBRL family's ten routes (the taxonomy mapping register's six [THE AUTHORING ACT — the statement line → taxonomy concept, ONE concept per line + THE MAPPING BOARD + the single row read + the DRAFT-only content correction + THE ACTIVE GATE + THE RETIRED TERMINAL] + THE TAGGED-FACT GENERATION RUN + THE RUN-HISTORY BOARD + the single run read on ifrs.xbrl.manage + THE EXPORT ACT [the D-09/BR-116 export-blocked law] on ifrs.xbrl.export + the family flag ifrs.structured_reporting) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-310 — T-09, dated 2026-12-20): 1,957 → 1,963 — the NCI family's six routes (THE OWNERSHIP FORMALIZATION ACT [the three 0264 §3 additive columns — the NCI percentage + the D-05 ownership evidence citation + the formalization date; the DR-006 complement law + the partial-goodwill consistency gate] + THE REVOKE ACT [the honest NULLs — never a fabricated zero] + THE OWNERSHIP BOARD + the single row read + THE NCI SHARE OF PROFIT AND EQUITY [the consolidated split over the 034 machinery's own folds, additive-only] + THE PARTIAL-GOODWILL CONSISTENCY BOARD on ifrs.nci.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-309 — T-08, dated 2026-12-20): 1,949 → 1,957 — the hyperinflation family's eight routes (the index-series register's five [THE AUTHORING ACT — the cited official designation D-08 + the cited official-statistics source D-05 · THE INDEX BOARD · the single series read · THE DESIGNATION ACT — the one-active-per-currency supersede ladder · the RETIRED terminal] + THE BOUNDED RESTATEMENT RUN ACT [the D-08/BR-115 designation gate + the G-88 net-monetary gain/loss posting through the engine] + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.hyperinflation.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-308 — T-07, dated 2026-12-20): 1,942 → 1,949 — the actuarial-assumptions family's seven routes (the versioned sourced register's three [THE AUTHORING ACT — every rate SOURCED, D-05 · THE VERSION-WALK BOARD · the ACTIVE version read] + THE ONE-ACTIVE SUPERSEDE ACT + the RETIRED terminal + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.actuarial.manage + the family flag ifrs.ownership; the ±sensitivity WRITE rides the W-307 valuation run act's own route) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-307 — T-06, dated 2026-12-20): 1,934 → 1,942 — the DB-plans family's eight routes (the plan register's six [authoring/board/read/activate/close/retire] + THE VALUATION RUN ACT [the G-87 shape: the service cost + the net interest in P&L, the remeasurements in the equity reserve] + THE POSITION VIEW [the read-only payroll EOS reconciliation, D-16] on ifrs.db-plans.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-306 — T-05, dated 2026-12-20): 1,920 → 1,934 — the SBP plans/grants family's fourteen routes (the plan register's five [authoring/board/read/activate/retire] + the grant register's nine [issuance/board/schedule-view/THE D-06 MANUAL-FALLBACK RECOGNITION LADDER STEP/conditions-met/vest/forfeit-the-remaining-schedule-reversal/cash-settled remeasure/DRAFT-only retire] on ifrs.sbp.manage + the family flag ifrs.ownership — the G-86 vesting-slice shape through the standing engine; the equity class NEVER remeasured, IFRS 2.13) — re-anchored in the SAME increment that adds the rows
  });
});
