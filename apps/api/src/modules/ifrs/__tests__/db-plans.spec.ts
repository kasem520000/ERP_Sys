import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildDbPlanPnlLines,
  buildDbPlanRemeasurementLines,
  computeDbPlanRun,
  dbCodeFloor,
  DB_CODE_SHAPE,
  DB_REMEASURE_OPERATION_PREFIX,
  DB_RUN_OPERATION_PREFIX,
  DB_SOURCE_TYPE,
  DbPlansService,
  dbPlanRemeasureOperation,
  dbPlanRunOperation,
  G87_PURPOSES,
} from "../application/db-plans-service";
import {
  DbPlanAssumptionsMissingError,
  DbPlanCodeConflictError,
  DbPlanCodeInvalidError,
  DbPlanCurrencyInvalidError,
  DbPlanCurrencyUnsupportedError,
  DbPlanInputInvalidError,
  DbPlanNotFoundError,
  DbPlanStatusInvalidError,
  DbRunCodeConflictError,
  DbRunCodeInvalidError,
  DbRunEvidenceRequiredError,
  DbRunInputInvalidError,
  DbRunNoOpError,
} from "../domain/ifrs-errors";
import type { ActuarialAssumptionRow, DbPlanRow } from "../infrastructure/db-plans.store";
import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";

/**
 * PHASE-067 (W-307 — T-06, CR-43, L2-08/IAS 19) · `db-plans.spec` — THE
 * DEFINED-BENEFIT family's unit battery (the unit law: no DB, no Nest
 * container — the sbp.spec precedent verbatim: the store plane + the
 * base-currency reader faked, the service constructed direct with the
 * audit + posting mocks):
 *
 * - (i) **THE PURE NET-DB-LIABILITY COMPUTATION** — the IAS 19 split law
 *   (the net interest = the discount rate × the opening liability,
 *   Decimal-exact; the remeasurement = the balancing actuarial gain/loss;
 *   the closing invariant: opening + service + interest + remeasurement
 *   == the measured closing DBO EXACTLY);
 * - (ii) **THE G-87 LINE SHAPE** — the service+interest journal (DR the
 *   service expense + DR the net-interest expense / CR the DB liability;
 *   Σ DR == Σ CR EXACTLY) + the remeasurement journal (DR/CREDIT **THE
 *   EQUITY RESERVE** — the OCI-style reserve, NEVER P&L);
 * - (iii) **THE D-05 EVIDENCE PACK** — no valuation run without its
 *   cited actuarial valuation report (the typed refusal, zero journals);
 * - (iv) THE PLAN REGISTER FLOORS — the benefit formula per plan (the
 *   register computes, it never advises), the presentation currency, the
 *   code conflicts, the wind-down ladder's honest refusals;
 * - (v) **THE VALUATION RUN ACT** — the happy ladder (the single-use
 *   run_{seq}/remeasure_{seq} keys through the standing engine + the
 *   append-only run row with the frozen assumptions snapshot + the
 *   missing-assumptions seam refusal + the single-currency law + the
 *   no-op + the status floors + the code conflicts);
 * - (vi) **THE POSITION VIEW + THE READ-ONLY PAYROLL EOS
 *   RECONCILIATION** (D-16 — the feed, never a duplication: the folds
 *   over the engine's OWN journals + the payroll register's OWN feed
 *   totals + the reconciliation delta);
 * - (vii) THE STANDING COUNT PIN (this wave's own site).
 */

// The mocked store plane (the sbp.spec shape): every function faked; the
// service's module-level import binds here.
vi.mock("../infrastructure/db-plans.store", () => ({
  insertDbPlan: vi.fn(),
  findDbPlanById: vi.fn(),
  findDbPlanByCode: vi.fn(),
  listDbPlans: vi.fn(),
  markDbPlanActive: vi.fn(),
  markDbPlanClosed: vi.fn(),
  markDbPlanRetired: vi.fn(),
  findActiveActuarialAssumption: vi.fn(),
  insertActuarialAssumption: vi.fn(),
  insertActuarialRun: vi.fn(),
  findActuarialRunByCode: vi.fn(),
  findLatestActuarialRun: vi.fn(),
  foldDbPlanPosition: vi.fn(),
  foldPayrollEosFeed: vi.fn(),
}));

// The base-currency reader (the ambient-tenant probe — faked to the
// fixture tenant's own base, never a DB boot in the unit plane).
vi.mock("../../../infra/settings/setting-reader", () => ({
  ownTenantBaseCurrency: vi.fn().mockResolvedValue("SAR"),
}));

import * as store from "../infrastructure/db-plans.store";

const findDbPlanByIdMock = vi.mocked(store.findDbPlanById);
const findDbPlanByCodeMock = vi.mocked(store.findDbPlanByCode);
const listDbPlansMock = vi.mocked(store.listDbPlans);
const markDbPlanActiveMock = vi.mocked(store.markDbPlanActive);
const markDbPlanClosedMock = vi.mocked(store.markDbPlanClosed);
const markDbPlanRetiredMock = vi.mocked(store.markDbPlanRetired);
const findActiveActuarialAssumptionMock = vi.mocked(store.findActiveActuarialAssumption);
const insertDbPlanMock = vi.mocked(store.insertDbPlan);
const insertActuarialRunMock = vi.mocked(store.insertActuarialRun);
const findActuarialRunByCodeMock = vi.mocked(store.findActuarialRunByCode);
const findLatestActuarialRunMock = vi.mocked(store.findLatestActuarialRun);
const foldDbPlanPositionMock = vi.mocked(store.foldDbPlanPosition);
const foldPayrollEosFeedMock = vi.mocked(store.foldPayrollEosFeed);

const ACTOR = "67070000-0000-4000-8000-0000000000aa";
const PLAN_ID = "67070000-0000-4000-8000-0000000000p1";
const RUN_ID = "67070000-0000-4000-8000-0000000000r1";
const ASM_ID = "67070000-0000-4000-8000-0000000000a1";
const JOURNAL_ID = "67070000-0000-4000-8000-0000000000j1";

/** The frozen plan fixture (the SAR DB plan; the benefit formula per
 * plan — the register computes, it never advises). */
function planRow(overrides?: Partial<DbPlanRow>): DbPlanRow {
  return {
    id: PLAN_ID,
    code: "DB-PLAN-01",
    name: "the end-of-service defined-benefit plan",
    nameAr: "خطة نهاية الخدمة ذات المنافع المحددة",
    description: "the fixture plan over the payroll EOS benefit base",
    benefitFormula: "one month of final salary per year of service",
    currencyCode: "SAR",
    status: "ACTIVE",
    createdBy: ACTOR,
    version: 2,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
    ...overrides,
  };
}

/** The frozen assumption fixture (the ACTIVE version — the W-307
 * computation consumes it READ-ONLY; the versioned register's authoring
 * act lands at W-308). */
function assumptionRow(overrides?: Partial<ActuarialAssumptionRow>): ActuarialAssumptionRow {
  return {
    id: ASM_ID,
    code: "DB-ASM-01",
    planId: PLAN_ID,
    effectiveFrom: "2026-01-01",
    discountRate: "0.050000",
    salaryGrowthRate: "0.040000",
    mortalityTable: "the Society of Actuaries 2012 table — KSA",
    turnoverRate: "0.080000",
    sourceEvidence: "the actuarial valuation report 2026-01",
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
    service: new DbPlansService(audit as never, { post } as never),
  };
}

/** The standing green-path mock posture: the ACTIVE SAR plan + the
 * ACTIVE assumption + the zero opening fold. */
function greenPath(harness: ReturnType<typeof newService>) {
  findDbPlanByIdMock.mockResolvedValue(planRow());
  findActiveActuarialAssumptionMock.mockResolvedValue(assumptionRow());
  foldDbPlanPositionMock.mockResolvedValue({
    liabilityCarrying: "0.0000",
    serviceRecognized: "0.0000",
    interestRecognized: "0.0000",
    reserveCarrying: "0.0000",
    runCount: 0,
    remeasureCount: 0,
  });
  findActuarialRunByCodeMock.mockResolvedValue(undefined);
  insertActuarialRunMock.mockResolvedValue({
    id: RUN_ID,
    code: "DB-RUN-01",
    planId: PLAN_ID,
    assumptionsId: ASM_ID,
    asOf: "2026-06-30",
    status: "COMPLETED",
    serviceCost: "100000.0000",
    netInterest: "0.0000",
    remeasurement: "0.0000",
    journalId: JOURNAL_ID,
    assumptionsSnapshot: {},
    sensitivityResults: [],
    createdBy: ACTOR,
    version: 1,
    createdAt: "2026-12-19T00:00:00.000Z",
    updatedAt: "2026-12-19T00:00:00.000Z",
  });
  harness.post.mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000401" });
}

const CREATE_INPUT = {
  code: "DB-PLAN-01",
  name: "the end-of-service defined-benefit plan",
  nameAr: "خطة نهاية الخدمة ذات المنافع المحددة",
  description: "the fixture plan over the payroll EOS benefit base",
  benefitFormula: "one month of final salary per year of service",
  currencyCode: "SAR",
};

/** The frozen first-run input (the opening zero — the plan's first
 * valuation: the service cost 100,000 measured over the payroll EOS
 * feed, the closing DBO 100,000 — no remeasurement yet). */
const RUN_INPUT = {
  code: "DB-RUN-01",
  asOf: "2026-06-30",
  serviceCost: "100000.0000",
  closingDbO: "100000.0000",
  evidence: "the actuarial valuation report 2026-06 (the actuary's measured figures)",
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("PHASE-067 W-307 (i) — THE PURE NET-DB-LIABILITY COMPUTATION (the IAS 19 split law)", () => {
  it("the net interest — the discount rate × the opening net DB liability, Decimal-exact at 4dp", () => {
    const up = computeDbPlanRun({
      openingDbLiability: "100000.0000",
      discountRate: "0.050000",
      serviceCost: "120000.0000",
      closingDbO: "250000.0000",
    });
    expect(up.netInterest).toBe("5000.0000");
    expect(up.pnlTotal).toBe("125000.0000");
    // the remeasurement residual — a LOSS (the liability grew beyond the
    // P&L components): 250,000 − 100,000 − 120,000 − 5,000
    expect(up.remeasurement).toBe("25000.0000");
    expect(up.remeasurementDirection).toBe("LOSS");
  });

  it("the GAIN arm — a closing DBO below the P&L-explained position credits the remeasurement", () => {
    const down = computeDbPlanRun({
      openingDbLiability: "250000.0000",
      discountRate: "0.050000",
      serviceCost: "60000.0000",
      closingDbO: "300000.0000",
    });
    // the interest 12,500; the residual 300,000 − 250,000 − 60,000 − 12,500
    expect(down.netInterest).toBe("12500.0000");
    expect(down.remeasurement).toBe("-22500.0000");
    expect(down.remeasurementDirection).toBe("GAIN");
  });

  it("the NONE arm + THE CLOSING INVARIANT — opening + service + interest + remeasurement == the measured closing DBO EXACTLY", () => {
    const flat = computeDbPlanRun({
      openingDbLiability: "100000.0000",
      discountRate: "0.050000",
      serviceCost: "100000.0000",
      closingDbO: "100000.0000",
    });
    expect(flat.netInterest).toBe("5000.0000");
    // 100,000 − 100,000 − 100,000 − 5,000 → the gain arm
    expect(flat.remeasurement).toBe("-105000.0000");
    const none = computeDbPlanRun({
      openingDbLiability: "0.0000",
      discountRate: "0.050000",
      serviceCost: "100000.0000",
      closingDbO: "100000.0000",
    });
    expect(none.netInterest).toBe("0.0000");
    expect(none.remeasurement).toBe("0.0000");
    expect(none.remeasurementDirection).toBe("NONE");
    for (const run of [flat, none]) {
      expect(
        Number(run.openingDbLiability) +
          Number(run.serviceCost) +
          Number(run.netInterest) +
          Number(run.remeasurement),
      ).toBeCloseTo(Number(run.closingDbO), 6);
    }
  });

  it("the fractional-rate Decimal-exactness — a 6dp rate over an odd base, never a JS float", () => {
    const odd = computeDbPlanRun({
      openingDbLiability: "123456.7890",
      discountRate: "0.043750",
      serviceCost: "1.0000",
      closingDbO: "130000.0000",
    });
    // 123,456.7890 × 0.043750 = 5,401.234513… → 5,401.2345 (HALF_UP at 4dp)
    // → the residual 130,000 − 123,456.7890 − 1 − 5,401.2345 = 1,140.9765
    expect(odd.netInterest).toBe("5401.2345");
    expect(odd.remeasurement).toBe("1140.9765");
    expect(odd.remeasurementDirection).toBe("LOSS");
  });

  it("the rate floor refuses a malformed discount rate typed", () => {
    expect(() =>
      computeDbPlanRun({
        openingDbLiability: "1.0000",
        discountRate: "abc",
        serviceCost: "1.0000",
        closingDbO: "2.0000",
      }),
    ).toThrow(DbRunInputInvalidError);
  });
});

describe("PHASE-067 W-307 (ii) — THE G-87 LINE SHAPE (the P&L journal + the remeasurement journal)", () => {
  it("THE SERVICE+INTEREST JOURNAL — DR the service expense + DR the net-interest expense / CR the DB liability (Σ DR == Σ CR EXACTLY)", () => {
    const computation = computeDbPlanRun({
      openingDbLiability: "100000.0000",
      discountRate: "0.050000",
      serviceCost: "120000.0000",
      closingDbO: "250000.0000",
    });
    const lines = buildDbPlanPnlLines({ code: "DB-PLAN-01" }, computation);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatchObject({
      purpose: "DB_SERVICE_EXPENSE",
      direction: "DEBIT",
      amount: "120000.0000",
    });
    expect(lines[1]).toMatchObject({
      purpose: "DB_NET_INTEREST_EXPENSE",
      direction: "DEBIT",
      amount: "5000.0000",
    });
    expect(lines[2]).toMatchObject({
      purpose: "DB_LIABILITY",
      direction: "CREDIT",
      amount: "125000.0000",
    });
    const debits = lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credits = lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debits).toBe(125_000);
    expect(credits).toBe(125_000);
    // bilingual memos on every leg
    expect(lines[0]!.memo?.en).toContain("DB-PLAN-01");
    expect(lines[0]!.memo?.ar).toContain("تكلفة الخدمة");
    expect(lines[2]!.memo?.ar).toContain("التزام");
  });

  it("THE SERVICE-ONLY ARM — a zero net interest never posts a zero leg (the two-line shape)", () => {
    const computation = computeDbPlanRun({
      openingDbLiability: "0.0000",
      discountRate: "0.050000",
      serviceCost: "100000.0000",
      closingDbO: "100000.0000",
    });
    const lines = buildDbPlanPnlLines({ code: "DB-PLAN-01" }, computation);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      purpose: "DB_SERVICE_EXPENSE",
      direction: "DEBIT",
      amount: "100000.0000",
    });
    expect(lines[1]).toMatchObject({
      purpose: "DB_LIABILITY",
      direction: "CREDIT",
      amount: "100000.0000",
    });
  });

  it("THE REMEASUREMENT JOURNAL — the LOSS arm DRs THE EQUITY RESERVE / CRs the liability; the GAIN arm the reverse (NEVER P&L)", () => {
    const loss = buildDbPlanRemeasurementLines(
      { code: "DB-PLAN-01" },
      computeDbPlanRun({
        openingDbLiability: "100000.0000",
        discountRate: "0.050000",
        serviceCost: "120000.0000",
        closingDbO: "250000.0000",
      }),
    );
    expect(loss).toHaveLength(2);
    expect(loss[0]).toMatchObject({
      purpose: "DB_REMEASUREMENT_RESERVE",
      direction: "DEBIT",
      amount: "25000.0000",
    });
    expect(loss[1]).toMatchObject({
      purpose: "DB_LIABILITY",
      direction: "CREDIT",
      amount: "25000.0000",
    });
    const gain = buildDbPlanRemeasurementLines(
      { code: "DB-PLAN-01" },
      computeDbPlanRun({
        openingDbLiability: "250000.0000",
        discountRate: "0.050000",
        serviceCost: "60000.0000",
        closingDbO: "300000.0000",
      }),
    );
    expect(gain).toHaveLength(2);
    expect(gain[0]).toMatchObject({
      purpose: "DB_LIABILITY",
      direction: "DEBIT",
      amount: "22500.0000",
    });
    expect(gain[1]).toMatchObject({
      purpose: "DB_REMEASUREMENT_RESERVE",
      direction: "CREDIT",
      amount: "22500.0000",
    });
    // **THE IAS 19 LAW**: neither remeasurement leg ever carries a P&L
    // expense purpose — the actuarial gains/losses land in the equity
    // reserve, never in profit or loss.
    for (const line of [...loss, ...gain]) {
      expect(line.purpose).not.toBe(G87_PURPOSES.dbServiceExpense);
      expect(line.purpose).not.toBe(G87_PURPOSES.dbNetInterestExpense);
    }
  });

  it("THE VOCABULARY PIN — the G-87 purposes + the single-use source keys (the release_{seq} house ladder)", () => {
    expect(G87_PURPOSES).toEqual({
      dbServiceExpense: "DB_SERVICE_EXPENSE",
      dbNetInterestExpense: "DB_NET_INTEREST_EXPENSE",
      dbLiability: "DB_LIABILITY",
      dbRemeasurementReserve: "DB_REMEASUREMENT_RESERVE",
    });
    expect(DB_SOURCE_TYPE).toBe("db_plan");
    expect(dbPlanRunOperation(1)).toBe("run_1");
    expect(DB_RUN_OPERATION_PREFIX).toBe("run_");
    expect(dbPlanRemeasureOperation(2)).toBe("remeasure_2");
    expect(DB_REMEASURE_OPERATION_PREFIX).toBe("remeasure_");
    expect(DB_CODE_SHAPE.test("DB-PLAN-01")).toBe(true);
    expect(dbCodeFloor(" DB-PLAN-01 ", "plan")).toBe("DB-PLAN-01");
    expect(() => dbCodeFloor("bad code!", "run")).toThrow(DbRunCodeInvalidError);
  });
});

describe("PHASE-067 W-307 (iii) — THE D-05 EVIDENCE PACK (no run without its cited valuation report)", () => {
  it("a valuation run without its cited source refuses typed — ZERO journals, ZERO run rows", async () => {
    const harness = newService();
    greenPath(harness);
    await expect(
      harness.service.runValuation(
        PLAN_ID,
        { ...RUN_INPUT, evidence: "   " },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(DbRunEvidenceRequiredError);
    expect(harness.post).not.toHaveBeenCalled();
    expect(insertActuarialRunMock).not.toHaveBeenCalled();
  });

  it("the amount floors refuse the malformed service cost / closing DBO / as-of date typed", async () => {
    const harness = newService();
    greenPath(harness);
    await expect(
      harness.service.runValuation(
        PLAN_ID,
        { ...RUN_INPUT, serviceCost: "-1.0000" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(DbRunInputInvalidError);
    await expect(
      harness.service.runValuation(
        PLAN_ID,
        { ...RUN_INPUT, closingDbO: "1,000.00" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(DbRunInputInvalidError);
    await expect(
      harness.service.runValuation(PLAN_ID, { ...RUN_INPUT, asOf: "2026-02-30" }, ACTOR),
    ).rejects.toBeInstanceOf(DbRunInputInvalidError);
    expect(harness.post).not.toHaveBeenCalled();
  });
});

describe("PHASE-067 W-307 (iv) — THE PLAN REGISTER FLOORS (the benefit formula per plan)", () => {
  it("the authoring act lands DRAFT with the benefit formula + the presentation currency", async () => {
    const harness = newService();
    findDbPlanByCodeMock.mockResolvedValue(undefined);
    insertDbPlanMock.mockResolvedValue(planRow({ status: "DRAFT", version: 1 }));
    const plan = await harness.service.createPlan(CREATE_INPUT, ACTOR);
    expect(plan.status).toBe("DRAFT");
    expect(insertDbPlanMock).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "DB-PLAN-01",
        benefitFormula: "one month of final salary per year of service",
        currencyCode: "SAR",
      }),
    );
  });

  it("the input floors — the code shape, the blank formula, the bad currency, the conflict", async () => {
    const harness = newService();
    await expect(
      harness.service.createPlan({ ...CREATE_INPUT, code: "bad code!" }, ACTOR),
    ).rejects.toBeInstanceOf(DbPlanCodeInvalidError);
    await expect(
      harness.service.createPlan({ ...CREATE_INPUT, benefitFormula: "   " }, ACTOR),
    ).rejects.toBeInstanceOf(DbPlanInputInvalidError);
    await expect(
      harness.service.createPlan({ ...CREATE_INPUT, name: "" }, ACTOR),
    ).rejects.toBeInstanceOf(DbPlanInputInvalidError);
    await expect(
      harness.service.createPlan({ ...CREATE_INPUT, currencyCode: "DOLLAR" }, ACTOR),
    ).rejects.toBeInstanceOf(DbPlanCurrencyInvalidError);
    findDbPlanByCodeMock.mockResolvedValue(planRow());
    await expect(harness.service.createPlan(CREATE_INPUT, ACTOR)).rejects.toBeInstanceOf(
      DbPlanCodeConflictError,
    );
  });

  it("the honest not-found + the wind-down ladder's refusals (the terminals are UPDATEs, never deletes)", async () => {
    const harness = newService();
    findDbPlanByIdMock.mockResolvedValue(undefined);
    listDbPlansMock.mockResolvedValue([]);
    await expect(harness.service.plan(PLAN_ID)).rejects.toBeInstanceOf(DbPlanNotFoundError);
    await expect(harness.service.activatePlan(PLAN_ID, ACTOR)).rejects.toBeInstanceOf(
      DbPlanNotFoundError,
    );
    // the ACTIVE plan: activate refuses, retire refuses (close first)
    findDbPlanByIdMock.mockResolvedValue(planRow());
    await expect(harness.service.activatePlan(PLAN_ID, ACTOR)).rejects.toBeInstanceOf(
      DbPlanStatusInvalidError,
    );
    await expect(harness.service.retirePlan(PLAN_ID, ACTOR)).rejects.toBeInstanceOf(
      DbPlanStatusInvalidError,
    );
    // the DRAFT plan: close refuses (activate first)
    findDbPlanByIdMock.mockResolvedValue(planRow({ status: "DRAFT" }));
    await expect(harness.service.closePlan(PLAN_ID, ACTOR)).rejects.toBeInstanceOf(
      DbPlanStatusInvalidError,
    );
    // the honest terminal ladder: the guarded DRAFT → ACTIVE → CLOSED →
    // RETIRED UPDATEs + the board read
    findDbPlanByIdMock.mockResolvedValue(planRow({ status: "DRAFT" }));
    markDbPlanActiveMock.mockResolvedValue(planRow());
    const active = await harness.service.activatePlan(PLAN_ID, ACTOR);
    expect(markDbPlanActiveMock).toHaveBeenCalledWith(PLAN_ID);
    expect(active.status).toBe("ACTIVE");
    findDbPlanByIdMock.mockResolvedValue(planRow());
    markDbPlanClosedMock.mockResolvedValue(planRow({ status: "CLOSED" }));
    const closed = await harness.service.closePlan(PLAN_ID, ACTOR);
    expect(markDbPlanClosedMock).toHaveBeenCalledWith(PLAN_ID);
    expect(closed.status).toBe("CLOSED");
    findDbPlanByIdMock.mockResolvedValue(planRow({ status: "CLOSED" }));
    markDbPlanRetiredMock.mockResolvedValue(planRow({ status: "RETIRED" }));
    const retired = await harness.service.retirePlan(PLAN_ID, ACTOR);
    expect(retired.status).toBe("RETIRED");
    listDbPlansMock.mockResolvedValue([{ ...planRow(), runCount: 2 }]);
    const board = await harness.service.listPlans();
    expect(board[0]!.runCount).toBe(2);
  });
});

describe("PHASE-067 W-307 (v) — THE VALUATION RUN ACT (the net-DB-liability computation)", () => {
  it("the happy first run — THE G-87 P&L JOURNAL through the standing engine (the single-use run_1 key) + the append-only run row with the frozen snapshot", async () => {
    const harness = newService();
    greenPath(harness);
    const result = await harness.service.runValuation(PLAN_ID, RUN_INPUT, ACTOR);
    // THE SERVICE+INTEREST JOURNAL — one journal per run, the source key
    // db_plan:{id}:run_1 (the release_{seq} house ladder, INV-013
    // single-use)
    expect(harness.post).toHaveBeenCalledTimes(1);
    const spec = harness.post.mock.calls[0]![0] as never as {
      source: { docType: string; docId: string; operation: string };
      entryDate: string;
      currency: string;
      lines: { purpose: string; direction: string; amount: string }[];
    };
    expect(spec.source).toEqual({
      docType: "db_plan",
      docId: PLAN_ID,
      operation: "run_1",
    });
    expect(spec.entryDate).toBe("2026-06-30");
    expect(spec.currency).toBe("SAR");
    expect(spec.lines).toHaveLength(2);
    expect(spec.lines[0]).toMatchObject({
      purpose: "DB_SERVICE_EXPENSE",
      direction: "DEBIT",
      amount: "100000.0000",
    });
    expect(spec.lines[1]).toMatchObject({
      purpose: "DB_LIABILITY",
      direction: "CREDIT",
      amount: "100000.0000",
    });
    // THE APPEND-ONLY RUN ROW — the COMPLETED status + the frozen
    // assumptions snapshot (the consumed ACTIVE version, read-only)
    expect(insertActuarialRunMock).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "DB-RUN-01",
        planId: PLAN_ID,
        assumptionsId: ASM_ID,
        asOf: "2026-06-30",
        serviceCost: "100000.0000",
        netInterest: "0.0000",
        remeasurement: "0.0000",
        journalId: JOURNAL_ID,
        assumptionsSnapshot: expect.objectContaining({
          assumptionsCode: "DB-ASM-01",
          discountRate: "0.050000",
          mortalityTable: "the Society of Actuaries 2012 table — KSA",
        }),
      }),
    );
    expect(result.run.status).toBe("COMPLETED");
    expect(result.pnlJournalEntryId).toBe(JOURNAL_ID);
    expect(result.remeasureJournalEntryId).toBeNull();
    expect(harness.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ifrs.db_plan_run_completed" }),
    );
  });

  it("the second run — the opening from the ENGINE'S OWN JOURNALS + BOTH G-87 journals (the run_2 + remeasure_2 single-use keys)", async () => {
    const harness = newService();
    greenPath(harness);
    // the first run moved the liability to 100,000 — the second run's
    // opening is the engine's OWN journal fold (never a second
    // derivation)
    foldDbPlanPositionMock.mockResolvedValue({
      liabilityCarrying: "100000.0000",
      serviceRecognized: "100000.0000",
      interestRecognized: "0.0000",
      reserveCarrying: "0.0000",
      runCount: 1,
      remeasureCount: 0,
    });
    const result = await harness.service.runValuation(
      PLAN_ID,
      {
        code: "DB-RUN-02",
        asOf: "2026-12-31",
        serviceCost: "120000.0000",
        closingDbO: "250000.0000",
        evidence: "the actuarial valuation report 2026-12",
      },
      ACTOR,
    );
    // BOTH G-87 journals post — the P&L arm (run_2) + the equity-reserve
    // arm (remeasure_1 — this plan's first remeasurement)
    expect(harness.post).toHaveBeenCalledTimes(2);
    const pnlSpec = harness.post.mock.calls[0]![0] as never as {
      source: { operation: string };
      lines: { purpose: string; direction: string; amount: string }[];
    };
    expect(pnlSpec.source.operation).toBe("run_2");
    expect(pnlSpec.lines).toHaveLength(3);
    expect(pnlSpec.lines[2]).toMatchObject({
      purpose: "DB_LIABILITY",
      direction: "CREDIT",
      amount: "125000.0000",
    });
    const reserveSpec = harness.post.mock.calls[1]![0] as never as {
      source: { operation: string };
      lines: { purpose: string; direction: string; amount: string }[];
    };
    expect(reserveSpec.source.operation).toBe("remeasure_1");
    expect(reserveSpec.lines[0]).toMatchObject({
      purpose: "DB_REMEASUREMENT_RESERVE",
      direction: "DEBIT",
      amount: "25000.0000",
    });
    expect(reserveSpec.lines[1]).toMatchObject({
      purpose: "DB_LIABILITY",
      direction: "CREDIT",
      amount: "25000.0000",
    });
    expect(result.computation).toMatchObject({
      openingDbLiability: "100000.0000",
      netInterest: "5000.0000",
      remeasurement: "25000.0000",
      remeasurementDirection: "LOSS",
    });
    expect(result.pnlJournalEntryId).toBe(JOURNAL_ID);
    expect(result.remeasureJournalEntryId).toBe(JOURNAL_ID);
  });

  it("THE ASSUMPTION-REGISTER SEAM — a plan with no ACTIVE assumption version refuses typed (never a guessed rate; the authoring act lands at W-308)", async () => {
    const harness = newService();
    greenPath(harness);
    findActiveActuarialAssumptionMock.mockResolvedValue(undefined);
    await expect(harness.service.runValuation(PLAN_ID, RUN_INPUT, ACTOR)).rejects.toBeInstanceOf(
      DbPlanAssumptionsMissingError,
    );
    expect(harness.post).not.toHaveBeenCalled();
    expect(insertActuarialRunMock).not.toHaveBeenCalled();
  });

  it("THE SINGLE-CURRENCY LAW — a plan presented in a non-base currency refuses typed (never a guessed rate)", async () => {
    const harness = newService();
    greenPath(harness);
    findDbPlanByIdMock.mockResolvedValue(planRow({ currencyCode: "USD" }));
    await expect(harness.service.runValuation(PLAN_ID, RUN_INPUT, ACTOR)).rejects.toBeInstanceOf(
      DbPlanCurrencyUnsupportedError,
    );
    expect(harness.post).not.toHaveBeenCalled();
  });

  it("THE NO-OP REFUSAL — a zero-movement run never posts (a zero journal never posts)", async () => {
    const harness = newService();
    greenPath(harness);
    await expect(
      harness.service.runValuation(
        PLAN_ID,
        { ...RUN_INPUT, serviceCost: "0.0000", closingDbO: "0.0000" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(DbRunNoOpError);
    expect(harness.post).not.toHaveBeenCalled();
    expect(insertActuarialRunMock).not.toHaveBeenCalled();
  });

  it("THE STATUS FLOORS — a DRAFT/CLOSED/RETIRED plan never runs + the run-code conflict + the honest not-found", async () => {
    const harness = newService();
    greenPath(harness);
    findDbPlanByIdMock.mockResolvedValue(planRow({ status: "DRAFT" }));
    await expect(harness.service.runValuation(PLAN_ID, RUN_INPUT, ACTOR)).rejects.toBeInstanceOf(
      DbPlanStatusInvalidError,
    );
    findDbPlanByIdMock.mockResolvedValue(planRow({ status: "CLOSED" }));
    await expect(harness.service.runValuation(PLAN_ID, RUN_INPUT, ACTOR)).rejects.toBeInstanceOf(
      DbPlanStatusInvalidError,
    );
    findDbPlanByIdMock.mockResolvedValue(planRow({ status: "RETIRED" }));
    await expect(harness.service.runValuation(PLAN_ID, RUN_INPUT, ACTOR)).rejects.toBeInstanceOf(
      DbPlanStatusInvalidError,
    );
    findDbPlanByIdMock.mockResolvedValue(undefined);
    await expect(harness.service.runValuation(PLAN_ID, RUN_INPUT, ACTOR)).rejects.toBeInstanceOf(
      DbPlanNotFoundError,
    );
    // the run-code conflict (the append-only ledger's own uq floor)
    findDbPlanByIdMock.mockResolvedValue(planRow());
    findActuarialRunByCodeMock.mockResolvedValue({
      id: RUN_ID,
      code: "DB-RUN-01",
      planId: PLAN_ID,
      assumptionsId: ASM_ID,
      asOf: "2026-06-30",
      status: "COMPLETED",
      serviceCost: "0.0000",
      netInterest: "0.0000",
      remeasurement: "0.0000",
      journalId: JOURNAL_ID,
      assumptionsSnapshot: {},
      sensitivityResults: [],
      createdBy: ACTOR,
      version: 1,
      createdAt: "2026-12-19T00:00:00.000Z",
      updatedAt: "2026-12-19T00:00:00.000Z",
    });
    await expect(harness.service.runValuation(PLAN_ID, RUN_INPUT, ACTOR)).rejects.toBeInstanceOf(
      DbRunCodeConflictError,
    );
    expect(harness.post).not.toHaveBeenCalled();
  });
});

describe("PHASE-067 W-307 (vi) — THE POSITION VIEW + THE READ-ONLY PAYROLL EOS RECONCILIATION (D-16)", () => {
  it("the folds over the engine's OWN journals + the payroll EOS feed's OWN totals + the reconciliation delta", async () => {
    const harness = newService();
    findDbPlanByIdMock.mockResolvedValue(planRow());
    foldDbPlanPositionMock.mockResolvedValue({
      liabilityCarrying: "250000.0000",
      serviceRecognized: "220000.0000",
      interestRecognized: "5000.0000",
      reserveCarrying: "25000.0000",
      runCount: 2,
      remeasureCount: 1,
    });
    findLatestActuarialRunMock.mockResolvedValue({
      id: RUN_ID,
      code: "DB-RUN-02",
      planId: PLAN_ID,
      assumptionsId: ASM_ID,
      asOf: "2026-12-31",
      status: "COMPLETED",
      serviceCost: "120000.0000",
      netInterest: "5000.0000",
      remeasurement: "25000.0000",
      journalId: JOURNAL_ID,
      assumptionsSnapshot: {},
      sensitivityResults: [],
      createdBy: ACTOR,
      version: 1,
      createdAt: "2026-12-19T00:00:00.000Z",
      updatedAt: "2026-12-19T00:00:00.000Z",
    });
    // **THE READ-ONLY PAYROLL EOS FEED** (the 029/046 registers' OWN
    // data — the feed, never a duplication: the eosb_calculations
    // register's latest row per employee)
    foldPayrollEosFeedMock.mockResolvedValue({
      employeeCount: 2,
      entitlementTotal: "175500.0000",
      provisionTotal: "130000.0000",
    });
    const view = await harness.service.planPosition(PLAN_ID);
    expect(view).toMatchObject({
      planCode: "DB-PLAN-01",
      benefitFormula: "one month of final salary per year of service",
      netDbLiability: "250000.0000",
      serviceRecognized: "220000.0000",
      interestRecognized: "5000.0000",
      remeasurementReserve: "25000.0000",
      runCount: 2,
      latestRun: {
        code: "DB-RUN-02",
        asOf: "2026-12-31",
        serviceCost: "120000.0000",
        netInterest: "5000.0000",
        remeasurement: "25000.0000",
      },
      payrollEosFeed: {
        employeeCount: 2,
        entitlementTotal: "175500.0000",
        provisionTotal: "130000.0000",
      },
      // the honest two-sided delta (never a forced equality)
      reconciliationDelta: "74500.0000",
    });
    // the probe NEVER writes (the read-only fold is the only payroll
    // touch — the D-16 feed law)
    expect(foldPayrollEosFeedMock).toHaveBeenCalledTimes(1);
  });

  it("the honest not-found on the position view + the zero-feed arm", async () => {
    const harness = newService();
    findDbPlanByIdMock.mockResolvedValue(undefined);
    await expect(harness.service.planPosition(PLAN_ID)).rejects.toBeInstanceOf(DbPlanNotFoundError);
    findDbPlanByIdMock.mockResolvedValue(planRow());
    foldDbPlanPositionMock.mockResolvedValue({
      liabilityCarrying: "0.0000",
      serviceRecognized: "0.0000",
      interestRecognized: "0.0000",
      reserveCarrying: "0.0000",
      runCount: 0,
      remeasureCount: 0,
    });
    findLatestActuarialRunMock.mockResolvedValue(undefined);
    foldPayrollEosFeedMock.mockResolvedValue({
      employeeCount: 0,
      entitlementTotal: "0",
      provisionTotal: "0",
    });
    const view = await harness.service.planPosition(PLAN_ID);
    expect(view.netDbLiability).toBe("0.0000");
    expect(view.latestRun).toBeNull();
    expect(view.payrollEosFeed.employeeCount).toBe(0);
    expect(view.reconciliationDelta).toBe("0.0000");
  });
});

describe("PHASE-067 W-307 (vii) — THE STANDING COUNT PIN", () => {
  it("the standing count pin (this wave's own site)", () => {
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the posted grid immutable, the unposted tail alone re-grids, the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-311 — T-10, dated 2026-12-20): 1,963 → 1,973 — the XBRL family's ten routes (the taxonomy mapping register's six [THE AUTHORING ACT — the statement line → taxonomy concept, ONE concept per line + THE MAPPING BOARD + the single row read + the DRAFT-only content correction + THE ACTIVE GATE + THE RETIRED TERMINAL] + THE TAGGED-FACT GENERATION RUN + THE RUN-HISTORY BOARD + the single run read on ifrs.xbrl.manage + THE EXPORT ACT [the D-09/BR-116 export-blocked law] on ifrs.xbrl.export + the family flag ifrs.structured_reporting) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-310 — T-09, dated 2026-12-20): 1,957 → 1,963 — the NCI family's six routes (THE OWNERSHIP FORMALIZATION ACT [the three 0264 §3 additive columns — the NCI percentage + the D-05 ownership evidence citation + the formalization date; the DR-006 complement law + the partial-goodwill consistency gate] + THE REVOKE ACT [the honest NULLs — never a fabricated zero] + THE OWNERSHIP BOARD + the single row read + THE NCI SHARE OF PROFIT AND EQUITY [the consolidated split over the 034 machinery's own folds, additive-only] + THE PARTIAL-GOODWILL CONSISTENCY BOARD on ifrs.nci.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-309 — T-08, dated 2026-12-20): 1,949 → 1,957 — the hyperinflation family's eight routes (the index-series register's five [THE AUTHORING ACT — the cited official designation D-08 + the cited official-statistics source D-05 · THE INDEX BOARD · the single series read · THE DESIGNATION ACT — the one-active-per-currency supersede ladder · the RETIRED terminal] + THE BOUNDED RESTATEMENT RUN ACT [the D-08/BR-115 designation gate + the G-88 net-monetary gain/loss posting through the engine] + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.hyperinflation.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-308 — T-07, dated 2026-12-20): 1,942 → 1,949 — the actuarial-assumptions family's seven routes (the versioned sourced register's three [THE AUTHORING ACT — every rate SOURCED, D-05 · THE VERSION-WALK BOARD · the ACTIVE version read] + THE ONE-ACTIVE SUPERSEDE ACT + the RETIRED terminal + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.actuarial.manage + the family flag ifrs.ownership; the ±sensitivity WRITE rides the W-307 valuation run act's own route) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-307 — T-06, dated 2026-12-20): 1,934 → 1,942 — the DB-plans family's eight routes (the plan register's six [authoring/board/read/activate/close/retire] + THE VALUATION RUN ACT [the net-DB-liability computation — the G-87 shape: the service cost + the net interest in P&L through the standing engine, the remeasurements in THE EQUITY RESERVE never P&L] + THE POSITION VIEW [the read-only payroll EOS reconciliation, D-16 — the feed, never a duplication] on ifrs.db-plans.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows
  });
});
