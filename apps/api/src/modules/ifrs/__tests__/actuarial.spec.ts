import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  ACTUARIAL_ASSUMPTION_KINDS,
  ACTUARIAL_CODE_SHAPE,
  actuarialCodeFloor,
  actuarialRateFloor,
  ActuarialService,
  computeActuarialSensitivity,
  SENSITIVITY_DIRECTIONS,
  type ActuarialSensitivityInput,
} from "../application/actuarial-service";
import { computeDbPlanRun, DbPlansService } from "../application/db-plans-service";
import {
  ActuarialAssumptionCodeConflictError,
  ActuarialAssumptionCodeInvalidError,
  ActuarialAssumptionEvidenceRequiredError,
  ActuarialAssumptionInputInvalidError,
  ActuarialAssumptionNotFoundError,
  ActuarialAssumptionStatusInvalidError,
  ActuarialAssumptionVersionOrderError,
  ActuarialRunNotFoundError,
  ActuarialSensitivityEvidenceRequiredError,
  ActuarialSensitivityInputInvalidError,
  DbPlanNotFoundError,
  DbPlanStatusInvalidError,
} from "../domain/ifrs-errors";
import type {
  ActuarialAssumptionRow,
  ActuarialRunRow,
  DbPlanRow,
} from "../infrastructure/db-plans.store";
import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";

/**
 * PHASE-067 (W-308 — T-07, CR-43, L2-09/IAS 19) · `actuarial.spec` — THE
 * ACTUARIAL-ASSUMPTIONS family's unit battery (the unit law: no DB, no
 * Nest container — the db-plans.spec precedent verbatim: the store plane
 * + the base-currency reader faked, the services constructed direct with
 * the audit + posting mocks):
 *
 * - (i) **THE PURE ±SENSITIVITY FOLD** — every arm recomputed into a full
 *   plan-position estimate VIA THE W-307 COMPUTATION SURFACE ITSELF (the
 *   real `computeDbPlanRun` injected as the recompute seam — the
 *   read-only-reuse law asserted by number) + the floors (the vocabulary,
 *   the shapes, the symmetric ±pair law, the direction-consistency law,
 *   **THE D-05 EVIDENCE LAW** at the sensitivity plane);
 * - (ii) **THE VERSIONED SOURCED REGISTER** — the authoring act (lands
 *   DRAFT, every rate SOURCED — the D-05 typed refusal on the unsourced
 *   attempt, zero inserts) + the input floors + the code conflict + the
 *   plan's wind-down law;
 * - (iii) **THE ONE-ACTIVE SUPERSEDE LADDER** — the happy supersede (the
 *   prior ACTIVE retires, the DRAFT activates) + **THE SUPERSEDE ORDER
 *   LAW** (a strictly later effective_from) + the status floors + the
 *   concurrent belt + the RETIRED terminal;
 * - (iv) **THE BOARDS** — the version-walk board + the ACTIVE read + the
 *   append-only run-history board + the honest not-founds (A7);
 * - (v) **THE RUN ACT'S ±SENSITIVITY WRITE** — the W-307 valuation run
 *   act persists the disclosure with the run row at the fact's own birth
 *   (absent block → the honest `[]` posture; malformed block → the typed
 *   refusal with ZERO journals + ZERO run rows);
 * - (vi) THE STANDING COUNT PIN (this wave's own site).
 */

// The mocked store plane (the db-plans.spec shape — the 0262 trio's ONLY
// door, now carrying the W-308 authoring + board functions): every function
// faked; the services' module-level import binds here.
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
  insertActuarialAssumptionDraft: vi.fn(),
  findActuarialAssumptionById: vi.fn(),
  findActuarialAssumptionByCode: vi.fn(),
  listActuarialAssumptions: vi.fn(),
  supersedeActuarialAssumption: vi.fn(),
  retireActuarialAssumption: vi.fn(),
  insertActuarialRun: vi.fn(),
  findActuarialRunByCode: vi.fn(),
  findActuarialRunById: vi.fn(),
  findLatestActuarialRun: vi.fn(),
  listActuarialRuns: vi.fn(),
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
const findActiveActuarialAssumptionMock = vi.mocked(store.findActiveActuarialAssumption);
const insertActuarialAssumptionDraftMock = vi.mocked(store.insertActuarialAssumptionDraft);
const findActuarialAssumptionByIdMock = vi.mocked(store.findActuarialAssumptionById);
const findActuarialAssumptionByCodeMock = vi.mocked(store.findActuarialAssumptionByCode);
const listActuarialAssumptionsMock = vi.mocked(store.listActuarialAssumptions);
const supersedeActuarialAssumptionMock = vi.mocked(store.supersedeActuarialAssumption);
const retireActuarialAssumptionMock = vi.mocked(store.retireActuarialAssumption);
const insertActuarialRunMock = vi.mocked(store.insertActuarialRun);
const findActuarialRunByCodeMock = vi.mocked(store.findActuarialRunByCode);
const findActuarialRunByIdMock = vi.mocked(store.findActuarialRunById);
const listActuarialRunsMock = vi.mocked(store.listActuarialRuns);
const foldDbPlanPositionMock = vi.mocked(store.foldDbPlanPosition);

const ACTOR = "67080000-0000-4000-8000-0000000000aa";
const PLAN_ID = "67080000-0000-4000-8000-0000000000p1";
const ASM_ID = "67080000-0000-4000-8000-0000000000a1";
const ASM_V2_ID = "67080000-0000-4000-8000-0000000000a2";
const RUN_ID = "67080000-0000-4000-8000-0000000000r1";
const JOURNAL_ID = "67080000-0000-4000-8000-0000000000j1";

/** The frozen plan fixture (the ACTIVE SAR DB plan — the W-307 register's
 * own row, consumed read-only by this wave's authoring acts). */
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

/** The frozen v1 assumption fixture (the ACTIVE version). */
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

/** The frozen v2 assumption fixture (the superseding DRAFT). */
function draftV2Row(overrides?: Partial<ActuarialAssumptionRow>): ActuarialAssumptionRow {
  return assumptionRow({
    id: ASM_V2_ID,
    code: "DB-ASM-02",
    effectiveFrom: "2026-07-01",
    discountRate: "0.055000",
    salaryGrowthRate: "0.042000",
    turnoverRate: "0.075000",
    status: "DRAFT",
    ...overrides,
  });
}

/** The frozen run row (the append-only ledger's own head). */
function runRow(overrides?: Partial<ActuarialRunRow>): ActuarialRunRow {
  return {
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
    ...overrides,
  };
}

/** The fresh actuarial service with the audit mock (the direct-construction
 * shape — NO posting seam: the assumption register is a measurement-input
 * register, never a posting plane). */
function newActuarialService() {
  const audit = { record: vi.fn() };
  return {
    audit,
    service: new ActuarialService(audit as never),
  };
}

/** The fresh DB-plans service with the audit + posting mocks (the run
 * act's ±sensitivity write rides it — the W-307 shape). */
function newDbPlansHarness() {
  const audit = { record: vi.fn() };
  const post = vi.fn();
  return {
    audit,
    post,
    service: new DbPlansService(audit as never, { post } as never),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

// -- (i) the pure ±sensitivity fold -------------------------------------------

/** The frozen baseline (the run's own figures — the disclosure's anchor). */
const BASELINE = {
  discountRate: "0.050000",
  salaryGrowthRate: "0.040000",
  mortalityTable: "the Society of Actuaries 2012 table — KSA",
  turnoverRate: "0.080000",
  sourceEvidence: "the actuarial valuation report 2026-01",
  openingDbLiability: "100000.0000",
  serviceCost: "120000.0000",
  netInterest: "5000.0000",
  remeasurement: "25000.0000",
  closingDbO: "250000.0000",
};

/** The full honest ±table (the four assumption kinds × the two directions
 * — every arm carrying the actuary's MEASURED closing DBO under the
 * shift, the D-05 sourced figures). */
const FULL_SENSITIVITY: ActuarialSensitivityInput = {
  basis: "±1 percentage point on every rate assumption; the next-generation mortality table",
  evidence: "the actuarial valuation report 2026-06 — the sensitivity table",
  arms: [
    { kind: "DISCOUNT_RATE", direction: "UP", shiftedValue: "0.060000", measuredDbO: "242000.0000" },
    { kind: "DISCOUNT_RATE", direction: "DOWN", shiftedValue: "0.040000", measuredDbO: "260000.0000" },
    { kind: "SALARY_GROWTH", direction: "UP", shiftedValue: "0.050000", measuredDbO: "253000.0000" },
    { kind: "SALARY_GROWTH", direction: "DOWN", shiftedValue: "0.030000", measuredDbO: "247000.0000" },
    { kind: "MORTALITY", direction: "UP", shiftedValue: "the next-generation table — lighter mortality", measuredDbO: "255000.0000" },
    { kind: "MORTALITY", direction: "DOWN", shiftedValue: "the prior-generation table — heavier mortality", measuredDbO: "244000.0000" },
    { kind: "TURNOVER", direction: "UP", shiftedValue: "0.090000", measuredDbO: "248000.0000" },
    { kind: "TURNOVER", direction: "DOWN", shiftedValue: "0.070000", measuredDbO: "252000.0000" },
  ],
};

describe("PHASE-067 W-308 (i) — THE PURE ±SENSITIVITY FOLD (every shift a recomputed plan-position estimate)", () => {
  it("every arm recomputed VIA THE W-307 COMPUTATION SURFACE — the DISCOUNT_RATE arms shift the net interest itself, the other arms flow through the measured DBO", () => {
    const disclosure = computeActuarialSensitivity({
      planId: PLAN_ID,
      baseline: BASELINE,
      sensitivity: FULL_SENSITIVITY,
      recompute: computeDbPlanRun,
    });
    expect(disclosure.basis).toBe(FULL_SENSITIVITY.basis);
    expect(disclosure.evidence).toBe(FULL_SENSITIVITY.evidence);
    // the frozen baseline echo (the disclosure is self-contained)
    expect(disclosure.baseline).toEqual(BASELINE);
    expect(disclosure.arms).toHaveLength(8);
    // the DISCOUNT_RATE UP arm — the shifted rate × the same opening:
    // 100,000 × 6% = 6,000 (the engine's own computation); the residual
    // 242,000 − 100,000 − 120,000 − 6,000 = 16,000 (a LOSS)
    expect(disclosure.arms[0]).toMatchObject({
      kind: "DISCOUNT_RATE",
      direction: "UP",
      assumptionValue: "0.060000",
      measuredDbO: "242000.0000",
      netInterest: "6000.0000",
      remeasurement: "16000.0000",
      remeasurementDirection: "LOSS",
      closingPosition: "242000.0000",
      deltaNetInterest: "1000.0000",
      deltaRemeasurement: "-9000.0000",
    });
    // the DISCOUNT_RATE DOWN arm — 100,000 × 4% = 4,000; the residual
    // 260,000 − 100,000 − 120,000 − 4,000 = 36,000
    expect(disclosure.arms[1]).toMatchObject({
      netInterest: "4000.0000",
      remeasurement: "36000.0000",
      deltaNetInterest: "-1000.0000",
      deltaRemeasurement: "11000.0000",
    });
    // the SALARY_GROWTH arms — the engine's discount rate is UNCHANGED
    // (5% × 100,000 = 5,000); the shift flows through the measured DBO:
    // 253,000 − 100,000 − 120,000 − 5,000 = 28,000 / 22,000
    expect(disclosure.arms[2]).toMatchObject({
      netInterest: "5000.0000",
      remeasurement: "28000.0000",
      deltaNetInterest: "0.0000",
      deltaRemeasurement: "3000.0000",
    });
    expect(disclosure.arms[3]).toMatchObject({
      remeasurement: "22000.0000",
      deltaRemeasurement: "-3000.0000",
    });
    // the MORTALITY arms — the citation carries the shift, the measured
    // DBO carries the effect (30,000 / 19,000)
    expect(disclosure.arms[4]).toMatchObject({
      assumptionValue: "the next-generation table — lighter mortality",
      remeasurement: "30000.0000",
    });
    expect(disclosure.arms[5]).toMatchObject({ remeasurement: "19000.0000" });
    // the TURNOVER arms (23,000 / 27,000)
    expect(disclosure.arms[6]).toMatchObject({ remeasurement: "23000.0000" });
    expect(disclosure.arms[7]).toMatchObject({ remeasurement: "27000.0000" });
    // **THE READ-ONLY-REUSE LAW** — every arm's figures ARE the W-307
    // computation surface's own recompute for the same inputs (never a
    // second computation path)
    const up = computeDbPlanRun({
      openingDbLiability: "100000.0000",
      discountRate: "0.060000",
      serviceCost: "120000.0000",
      closingDbO: "242000.0000",
    });
    expect(disclosure.arms[0]!.netInterest).toBe(up.netInterest);
    expect(disclosure.arms[0]!.remeasurement).toBe(up.remeasurement);
    // **THE CLOSING INVARIANT** holds on every arm: opening + service +
    // interest + remeasurement == the measured DBO under the shift
    for (const arm of disclosure.arms) {
      expect(
        Number(BASELINE.openingDbLiability) +
          Number(BASELINE.serviceCost) +
          Number(arm.netInterest) +
          Number(arm.remeasurement),
      ).toBeCloseTo(Number(arm.closingPosition), 6);
    }
  });

  it("THE ±PAIR LAW — a lone direction is an incomplete disclosure; a duplicate arm refuses; the arm band is 2…8", () => {
    const loneUp: ActuarialSensitivityInput = {
      basis: FULL_SENSITIVITY.basis,
      evidence: FULL_SENSITIVITY.evidence,
      arms: [FULL_SENSITIVITY.arms[0]!],
    };
    expect(() =>
      computeActuarialSensitivity({
        planId: PLAN_ID,
        baseline: BASELINE,
        sensitivity: loneUp,
        recompute: computeDbPlanRun,
      }),
    ).toThrow(ActuarialSensitivityInputInvalidError);
    // a pair without its sibling direction (SALARY_GROWTH UP alone
    // beside the complete DISCOUNT_RATE pair)
    const halfPair: ActuarialSensitivityInput = {
      basis: FULL_SENSITIVITY.basis,
      evidence: FULL_SENSITIVITY.evidence,
      arms: [FULL_SENSITIVITY.arms[0]!, FULL_SENSITIVITY.arms[1]!, FULL_SENSITIVITY.arms[2]!],
    };
    expect(() =>
      computeActuarialSensitivity({
        planId: PLAN_ID,
        baseline: BASELINE,
        sensitivity: halfPair,
        recompute: computeDbPlanRun,
      }),
    ).toThrow(/SALARY_GROWTH .* BOTH its UP and its DOWN/s);
    // a duplicate arm refuses
    const duplicate: ActuarialSensitivityInput = {
      basis: FULL_SENSITIVITY.basis,
      evidence: FULL_SENSITIVITY.evidence,
      arms: [FULL_SENSITIVITY.arms[0]!, FULL_SENSITIVITY.arms[0]!],
    };
    expect(() =>
      computeActuarialSensitivity({
        planId: PLAN_ID,
        baseline: BASELINE,
        sensitivity: duplicate,
        recompute: computeDbPlanRun,
      }),
    ).toThrow(ActuarialSensitivityInputInvalidError);
    // nine arms refuse (the band's own ceiling: four kinds × two)
    const nine: ActuarialSensitivityInput = {
      basis: FULL_SENSITIVITY.basis,
      evidence: FULL_SENSITIVITY.evidence,
      arms: [...FULL_SENSITIVITY.arms, { kind: "MORTALITY", direction: "UP", shiftedValue: "x", measuredDbO: "1.0000" }],
    };
    expect(() =>
      computeActuarialSensitivity({
        planId: PLAN_ID,
        baseline: BASELINE,
        sensitivity: nine,
        recompute: computeDbPlanRun,
      }),
    ).toThrow(ActuarialSensitivityInputInvalidError);
  });

  it("THE DIRECTION-CONSISTENCY LAW + the shapes — an UP shift is numerically above the consumed baseline; the canonical floors refuse typed", () => {
    // an UP shift below the baseline (0.045 < 0.05) — the mislabeled
    // disclosure refuses typed
    const mislabeled: ActuarialSensitivityInput = {
      basis: FULL_SENSITIVITY.basis,
      evidence: FULL_SENSITIVITY.evidence,
      arms: [
        { kind: "DISCOUNT_RATE", direction: "UP", shiftedValue: "0.045000", measuredDbO: "242000.0000" },
        { kind: "DISCOUNT_RATE", direction: "DOWN", shiftedValue: "0.040000", measuredDbO: "260000.0000" },
      ],
    };
    expect(() =>
      computeActuarialSensitivity({
        planId: PLAN_ID,
        baseline: BASELINE,
        sensitivity: mislabeled,
        recompute: computeDbPlanRun,
      }),
    ).toThrow(/not above the consumed baseline/s);
    // the vocabulary floors (a bad kind + a bad direction)
    const badKind = {
      basis: FULL_SENSITIVITY.basis,
      evidence: FULL_SENSITIVITY.evidence,
      arms: [
        { kind: "INFLATION", direction: "UP" as const, shiftedValue: "0.060000", measuredDbO: "242000.0000" },
        { kind: "INFLATION" as never, direction: "DOWN" as const, shiftedValue: "0.040000", measuredDbO: "260000.0000" },
      ],
    } as unknown as ActuarialSensitivityInput;
    expect(() =>
      computeActuarialSensitivity({
        planId: PLAN_ID,
        baseline: BASELINE,
        sensitivity: badKind,
        recompute: computeDbPlanRun,
      }),
    ).toThrow(ActuarialSensitivityInputInvalidError);
    // the canonical shapes (a malformed rate + a malformed measured DBO +
    // a blank mortality citation)
    for (const malformed of [
      { kind: "DISCOUNT_RATE", direction: "UP", shiftedValue: "6 percent", measuredDbO: "242000.0000" },
      { kind: "DISCOUNT_RATE", direction: "DOWN", shiftedValue: "0.040000", measuredDbO: "242,000" },
      { kind: "MORTALITY", direction: "UP", shiftedValue: "   ", measuredDbO: "255000.0000" },
    ] as never as ActuarialSensitivityArmShaped[]) {
      expect(() =>
        computeActuarialSensitivity({
          planId: PLAN_ID,
          baseline: BASELINE,
          sensitivity: {
            basis: FULL_SENSITIVITY.basis,
            evidence: FULL_SENSITIVITY.evidence,
            arms: [malformed as never],
          },
          recompute: computeDbPlanRun,
        }),
      ).toThrow(ActuarialSensitivityInputInvalidError);
    }
  });

  it("**THE D-05 EVIDENCE LAW at the sensitivity plane** — no disclosure without its cited source; the basis floor refuses the blank", () => {
    expect(() =>
      computeActuarialSensitivity({
        planId: PLAN_ID,
        baseline: BASELINE,
        sensitivity: { ...FULL_SENSITIVITY, evidence: "   " },
        recompute: computeDbPlanRun,
      }),
    ).toThrow(ActuarialSensitivityEvidenceRequiredError);
    expect(() =>
      computeActuarialSensitivity({
        planId: PLAN_ID,
        baseline: BASELINE,
        sensitivity: { ...FULL_SENSITIVITY, basis: "  " },
        recompute: computeDbPlanRun,
      }),
    ).toThrow(ActuarialSensitivityInputInvalidError);
  });
});

/** A local alias for the malformed-arm fixtures (the shapes deliberately
 * wrong — the floors fire typed). */
type ActuarialSensitivityArmShaped = {
  kind: string;
  direction: string;
  shiftedValue: string;
  measuredDbO: string;
};

// -- (ii) the versioned sourced register (D-05) --------------------------------

const CREATE_INPUT = {
  code: "DB-ASM-02",
  effectiveFrom: "2026-07-01",
  discountRate: "0.055000",
  salaryGrowthRate: "0.042000",
  mortalityTable: "the Society of Actuaries 2012 table — KSA (the 2026 update)",
  turnoverRate: "0.075000",
  sourceEvidence: "the actuarial valuation report 2026-06",
};

describe("PHASE-067 W-308 (ii) — THE VERSIONED SOURCED REGISTER (the authoring act, D-05)", () => {
  it("the authoring act lands DRAFT with the four rates + the cited source", async () => {
    const harness = newActuarialService();
    findDbPlanByIdMock.mockResolvedValue(planRow());
    findActuarialAssumptionByCodeMock.mockResolvedValue(undefined);
    insertActuarialAssumptionDraftMock.mockResolvedValue(draftV2Row());
    const assumption = await harness.service.createAssumptionVersion(PLAN_ID, CREATE_INPUT, ACTOR);
    expect(assumption.status).toBe("DRAFT");
    expect(insertActuarialAssumptionDraftMock).toHaveBeenCalledWith(
      expect.objectContaining({
        code: "DB-ASM-02",
        planId: PLAN_ID,
        effectiveFrom: "2026-07-01",
        discountRate: "0.055000",
        salaryGrowthRate: "0.042000",
        mortalityTable: "the Society of Actuaries 2012 table — KSA (the 2026 update)",
        turnoverRate: "0.075000",
        sourceEvidence: "the actuarial valuation report 2026-06",
        createdBy: ACTOR,
      }),
    );
    expect(harness.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ifrs.actuarial_assumption_created" }),
    );
  });

  it("**THE D-05 SOURCED-RATE LAW** — an unsourced version refuses typed, ZERO inserts (no fabricated rates, ever)", async () => {
    const harness = newActuarialService();
    findDbPlanByIdMock.mockResolvedValue(planRow());
    findActuarialAssumptionByCodeMock.mockResolvedValue(undefined);
    await expect(
      harness.service.createAssumptionVersion(PLAN_ID, { ...CREATE_INPUT, sourceEvidence: "   " }, ACTOR),
    ).rejects.toBeInstanceOf(ActuarialAssumptionEvidenceRequiredError);
    expect(insertActuarialAssumptionDraftMock).not.toHaveBeenCalled();
  });

  it("the input floors — the code shape, the ISO date, the rate band, the citation band, the conflict", async () => {
    const harness = newActuarialService();
    findDbPlanByIdMock.mockResolvedValue(planRow());
    findActuarialAssumptionByCodeMock.mockResolvedValue(undefined);
    await expect(
      harness.service.createAssumptionVersion(PLAN_ID, { ...CREATE_INPUT, code: "bad code!" }, ACTOR),
    ).rejects.toBeInstanceOf(ActuarialAssumptionCodeInvalidError);
    await expect(
      harness.service.createAssumptionVersion(PLAN_ID, { ...CREATE_INPUT, effectiveFrom: "2026-02-30" }, ACTOR),
    ).rejects.toBeInstanceOf(ActuarialAssumptionInputInvalidError);
    await expect(
      harness.service.createAssumptionVersion(PLAN_ID, { ...CREATE_INPUT, effectiveFrom: "July 2026" }, ACTOR),
    ).rejects.toBeInstanceOf(ActuarialAssumptionInputInvalidError);
    // the rate band (0262 §2's own CHECK mirrored at the service floor)
    await expect(
      harness.service.createAssumptionVersion(PLAN_ID, { ...CREATE_INPUT, discountRate: "150.000000" }, ACTOR),
    ).rejects.toBeInstanceOf(ActuarialAssumptionInputInvalidError);
    await expect(
      harness.service.createAssumptionVersion(PLAN_ID, { ...CREATE_INPUT, turnoverRate: "abc" }, ACTOR),
    ).rejects.toBeInstanceOf(ActuarialAssumptionInputInvalidError);
    await expect(
      harness.service.createAssumptionVersion(PLAN_ID, { ...CREATE_INPUT, mortalityTable: "   " }, ACTOR),
    ).rejects.toBeInstanceOf(ActuarialAssumptionInputInvalidError);
    // the code conflict (versions are NEW rows under a new code)
    findActuarialAssumptionByCodeMock.mockResolvedValue(draftV2Row());
    await expect(
      harness.service.createAssumptionVersion(PLAN_ID, CREATE_INPUT, ACTOR),
    ).rejects.toBeInstanceOf(ActuarialAssumptionCodeConflictError);
    expect(insertActuarialAssumptionDraftMock).not.toHaveBeenCalled();
  });

  it("the plan floors — the honest not-found + the wind-down law (a CLOSED/RETIRED plan accepts no new versions)", async () => {
    const harness = newActuarialService();
    findDbPlanByIdMock.mockResolvedValue(undefined);
    await expect(
      harness.service.createAssumptionVersion(PLAN_ID, CREATE_INPUT, ACTOR),
    ).rejects.toBeInstanceOf(DbPlanNotFoundError);
    findDbPlanByIdMock.mockResolvedValue(planRow({ status: "CLOSED" }));
    await expect(
      harness.service.createAssumptionVersion(PLAN_ID, CREATE_INPUT, ACTOR),
    ).rejects.toBeInstanceOf(DbPlanStatusInvalidError);
    findDbPlanByIdMock.mockResolvedValue(planRow({ status: "RETIRED" }));
    await expect(
      harness.service.createAssumptionVersion(PLAN_ID, CREATE_INPUT, ACTOR),
    ).rejects.toBeInstanceOf(DbPlanStatusInvalidError);
    expect(insertActuarialAssumptionDraftMock).not.toHaveBeenCalled();
  });
});

// -- (iii) the one-active supersede ladder --------------------------------------

describe("PHASE-067 W-308 (iii) — THE ONE-ACTIVE SUPERSEDE LADDER", () => {
  it("the happy supersede — the prior ACTIVE version RETIRES (an UPDATE, never a delete) and the DRAFT activates on the same act", async () => {
    const harness = newActuarialService();
    findActuarialAssumptionByIdMock.mockResolvedValue(draftV2Row());
    findActiveActuarialAssumptionMock.mockResolvedValue(assumptionRow());
    supersedeActuarialAssumptionMock.mockResolvedValue(draftV2Row({ status: "ACTIVE", version: 2 }));
    const activated = await harness.service.activateAssumptionVersion(ASM_V2_ID, ACTOR);
    expect(activated.status).toBe("ACTIVE");
    // the two ordered statements on the same ambient transaction
    expect(supersedeActuarialAssumptionMock).toHaveBeenCalledWith(ASM_V2_ID, PLAN_ID);
    expect(harness.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ifrs.actuarial_assumption_activated",
        after: expect.objectContaining({
          superseded: expect.objectContaining({ code: "DB-ASM-01" }),
        }),
      }),
    );
  });

  it("the first activation — no prior ACTIVE version (the plan's first assumption set)", async () => {
    const harness = newActuarialService();
    findActuarialAssumptionByIdMock.mockResolvedValue(draftV2Row());
    findActiveActuarialAssumptionMock.mockResolvedValue(undefined);
    supersedeActuarialAssumptionMock.mockResolvedValue(draftV2Row({ status: "ACTIVE" }));
    const activated = await harness.service.activateAssumptionVersion(ASM_V2_ID, ACTOR);
    expect(activated.status).toBe("ACTIVE");
  });

  it("**THE SUPERSEDE ORDER LAW** — a superseding version carries a strictly later effective_from", async () => {
    const harness = newActuarialService();
    // the same effective_from as the ACTIVE version — refuses typed
    findActuarialAssumptionByIdMock.mockResolvedValue(draftV2Row({ effectiveFrom: "2026-01-01" }));
    findActiveActuarialAssumptionMock.mockResolvedValue(assumptionRow());
    await expect(harness.service.activateAssumptionVersion(ASM_V2_ID, ACTOR)).rejects.toBeInstanceOf(
      ActuarialAssumptionVersionOrderError,
    );
    // an EARLIER effective_from — refuses typed
    findActuarialAssumptionByIdMock.mockResolvedValue(draftV2Row({ effectiveFrom: "2025-12-31" }));
    await expect(harness.service.activateAssumptionVersion(ASM_V2_ID, ACTOR)).rejects.toBeInstanceOf(
      ActuarialAssumptionVersionOrderError,
    );
    expect(supersedeActuarialAssumptionMock).not.toHaveBeenCalled();
  });

  it("the status floors + the concurrent belt — an ACTIVE/RETIRED version never re-enters; a moved row refuses honestly", async () => {
    const harness = newActuarialService();
    findActuarialAssumptionByIdMock.mockResolvedValue(assumptionRow());
    await expect(harness.service.activateAssumptionVersion(ASM_ID, ACTOR)).rejects.toBeInstanceOf(
      ActuarialAssumptionStatusInvalidError,
    );
    findActuarialAssumptionByIdMock.mockResolvedValue(assumptionRow({ status: "RETIRED" }));
    await expect(harness.service.activateAssumptionVersion(ASM_ID, ACTOR)).rejects.toBeInstanceOf(
      ActuarialAssumptionStatusInvalidError,
    );
    findActuarialAssumptionByIdMock.mockResolvedValue(undefined);
    await expect(harness.service.activateAssumptionVersion(ASM_ID, ACTOR)).rejects.toBeInstanceOf(
      ActuarialAssumptionNotFoundError,
    );
    // the concurrent belt — the guarded UPDATE returns nothing (the row
    // moved between the read and the write): the honest typed refusal
    findActuarialAssumptionByIdMock.mockResolvedValue(draftV2Row());
    findActiveActuarialAssumptionMock.mockResolvedValue(assumptionRow());
    supersedeActuarialAssumptionMock.mockResolvedValue(undefined);
    await expect(harness.service.activateAssumptionVersion(ASM_V2_ID, ACTOR)).rejects.toBeInstanceOf(
      ActuarialAssumptionStatusInvalidError,
    );
  });

  it("the RETIRED terminal — a DRAFT retires directly, the ACTIVE version retires (the plan left honestly assumption-less), a RETIRED version never re-enters", async () => {
    const harness = newActuarialService();
    findActuarialAssumptionByIdMock.mockResolvedValue(draftV2Row());
    retireActuarialAssumptionMock.mockResolvedValue(draftV2Row({ status: "RETIRED" }));
    const retiredDraft = await harness.service.retireAssumptionVersion(ASM_V2_ID, ACTOR);
    expect(retiredDraft.status).toBe("RETIRED");
    expect(retireActuarialAssumptionMock).toHaveBeenCalledWith(ASM_V2_ID);
    findActuarialAssumptionByIdMock.mockResolvedValue(assumptionRow());
    retireActuarialAssumptionMock.mockResolvedValue(assumptionRow({ status: "RETIRED" }));
    const retiredActive = await harness.service.retireAssumptionVersion(ASM_ID, ACTOR);
    expect(retiredActive.status).toBe("RETIRED");
    findActuarialAssumptionByIdMock.mockResolvedValue(assumptionRow({ status: "RETIRED" }));
    await expect(harness.service.retireAssumptionVersion(ASM_ID, ACTOR)).rejects.toBeInstanceOf(
      ActuarialAssumptionStatusInvalidError,
    );
    findActuarialAssumptionByIdMock.mockResolvedValue(undefined);
    await expect(harness.service.retireAssumptionVersion(ASM_ID, ACTOR)).rejects.toBeInstanceOf(
      ActuarialAssumptionNotFoundError,
    );
  });
});

// -- (iv) the boards --------------------------------------------------------------

describe("PHASE-067 W-308 (iv) — THE BOARDS (the version walk + the ACTIVE read + the append-only run-history board)", () => {
  it("the version-walk board — the superseded versions stay visible with their RETIRED terminals, never deleted", async () => {
    const harness = newActuarialService();
    findDbPlanByIdMock.mockResolvedValue(planRow());
    listActuarialAssumptionsMock.mockResolvedValue([
      assumptionRow(),
      draftV2Row({ status: "RETIRED" }),
      draftV2Row({ status: "ACTIVE" }),
    ]);
    const board = await harness.service.assumptionBoard(PLAN_ID);
    expect(board).toHaveLength(3);
    expect(listActuarialAssumptionsMock).toHaveBeenCalledWith(PLAN_ID);
    // the ACTIVE read (null — the honest not-yet state)
    findActiveActuarialAssumptionMock.mockResolvedValue(undefined);
    expect(await harness.service.activeAssumption(PLAN_ID)).toBeNull();
    findActiveActuarialAssumptionMock.mockResolvedValue(assumptionRow());
    const active = await harness.service.activeAssumption(PLAN_ID);
    expect(active).toMatchObject({ code: "DB-ASM-01", status: "ACTIVE" });
    // the honest not-found on the plan plane
    findDbPlanByIdMock.mockResolvedValue(undefined);
    await expect(harness.service.assumptionBoard(PLAN_ID)).rejects.toBeInstanceOf(DbPlanNotFoundError);
    await expect(harness.service.activeAssumption(PLAN_ID)).rejects.toBeInstanceOf(DbPlanNotFoundError);
  });

  it("the run-history board — the append-only read (the frozen snapshot + the persisted ±sensitivity disclosure on every row) + the single run read", async () => {
    const harness = newActuarialService();
    findDbPlanByIdMock.mockResolvedValue(planRow());
    listActuarialRunsMock.mockResolvedValue([runRow()]);
    const board = await harness.service.runBoard(PLAN_ID);
    expect(board).toHaveLength(1);
    expect(listActuarialRunsMock).toHaveBeenCalledWith(PLAN_ID);
    findActuarialRunByIdMock.mockResolvedValue(runRow({ sensitivityResults: { basis: "±1pp" } }));
    const run = await harness.service.run(RUN_ID);
    expect(run.sensitivityResults).toMatchObject({ basis: "±1pp" });
    // the honest not-founds (A7: unknown and foreign render identically)
    findActuarialRunByIdMock.mockResolvedValue(undefined);
    await expect(harness.service.run(RUN_ID)).rejects.toBeInstanceOf(ActuarialRunNotFoundError);
    findDbPlanByIdMock.mockResolvedValue(undefined);
    await expect(harness.service.runBoard(PLAN_ID)).rejects.toBeInstanceOf(DbPlanNotFoundError);
  });
});

// -- (v) the run act's ±sensitivity write ----------------------------------------

/** The standing green-path mock posture for the W-307 run act (the
 * db-plans.spec greenPath class — the ACTIVE SAR plan + the ACTIVE
 * assumption + the zero opening fold). */
function greenRunPath(harness: ReturnType<typeof newDbPlansHarness>) {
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
  insertActuarialRunMock.mockResolvedValue(runRow());
  harness.post.mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000401" });
}

/** The minimal honest ±table for the first-run fixture (the opening zero:
 * the net-interest deltas are zero, the shifts flow through the measured
 * DBO into the remeasurement). */
const RUN_SENSITIVITY: ActuarialSensitivityInput = {
  basis: "±1 percentage point on the discount rate",
  evidence: "the actuarial valuation report 2026-06 — the sensitivity table",
  arms: [
    { kind: "DISCOUNT_RATE", direction: "UP", shiftedValue: "0.060000", measuredDbO: "98000.0000" },
    { kind: "DISCOUNT_RATE", direction: "DOWN", shiftedValue: "0.040000", measuredDbO: "102000.0000" },
  ],
};

describe("PHASE-067 W-308 (v) — THE RUN ACT'S ±SENSITIVITY WRITE (persisted with the run row at the fact's own birth)", () => {
  it("the run with the ±shift block persists the disclosure with the run row (the same single INSERT — never an edit)", async () => {
    const harness = newDbPlansHarness();
    greenRunPath(harness);
    await harness.service.runValuation(
      PLAN_ID,
      {
        code: "DB-RUN-01",
        asOf: "2026-06-30",
        serviceCost: "100000.0000",
        closingDbO: "100000.0000",
        evidence: "the actuarial valuation report 2026-06",
        sensitivity: RUN_SENSITIVITY,
      },
      ACTOR,
    );
    expect(insertActuarialRunMock).toHaveBeenCalledTimes(1);
    const insertCall = vi.mocked(insertActuarialRunMock).mock.calls[0]![0];
    expect(insertCall.sensitivityResults).toMatchObject({
      basis: "±1 percentage point on the discount rate",
      evidence: "the actuarial valuation report 2026-06 — the sensitivity table",
      baseline: expect.objectContaining({
        discountRate: "0.050000",
        openingDbLiability: "0.0000",
        serviceCost: "100000.0000",
        closingDbO: "100000.0000",
      }),
      arms: [
        // the opening zero: the net interest stays zero on both arms —
        // the shift flows through the measured DBO into the remeasurement
        expect.objectContaining({
          kind: "DISCOUNT_RATE",
          direction: "UP",
          netInterest: "0.0000",
          remeasurement: "-2000.0000",
          remeasurementDirection: "GAIN",
          closingPosition: "98000.0000",
          deltaRemeasurement: "-2000.0000",
        }),
        expect.objectContaining({
          direction: "DOWN",
          remeasurement: "2000.0000",
          remeasurementDirection: "LOSS",
          closingPosition: "102000.0000",
        }),
      ],
    });
  });

  it("the run WITHOUT the block keeps the honest `[]` posture (the field stays undefined)", async () => {
    const harness = newDbPlansHarness();
    greenRunPath(harness);
    await harness.service.runValuation(
      PLAN_ID,
      {
        code: "DB-RUN-01",
        asOf: "2026-06-30",
        serviceCost: "100000.0000",
        closingDbO: "100000.0000",
        evidence: "the actuarial valuation report 2026-06",
      },
      ACTOR,
    );
    const insertCall = vi.mocked(insertActuarialRunMock).mock.calls[0]![0];
    expect(insertCall.sensitivityResults).toBeUndefined();
  });

  it("the malformed ±block is the typed refusal with ZERO residue (zero journals, zero run rows)", async () => {
    const harness = newDbPlansHarness();
    greenRunPath(harness);
    await expect(
      harness.service.runValuation(
        PLAN_ID,
        {
          code: "DB-RUN-01",
          asOf: "2026-06-30",
          serviceCost: "100000.0000",
          closingDbO: "100000.0000",
          evidence: "the actuarial valuation report 2026-06",
          sensitivity: { ...RUN_SENSITIVITY, evidence: "   " },
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ActuarialSensitivityEvidenceRequiredError);
    await expect(
      harness.service.runValuation(
        PLAN_ID,
        {
          code: "DB-RUN-01",
          asOf: "2026-06-30",
          serviceCost: "100000.0000",
          closingDbO: "100000.0000",
          evidence: "the actuarial valuation report 2026-06",
          sensitivity: { ...RUN_SENSITIVITY, arms: [RUN_SENSITIVITY.arms[0]!] },
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(ActuarialSensitivityInputInvalidError);
    expect(harness.post).not.toHaveBeenCalled();
    expect(insertActuarialRunMock).not.toHaveBeenCalled();
  });
});

// -- (vi) the standing count pin ---------------------------------------------------

describe("PHASE-067 W-308 (vi) — THE STANDING COUNT PIN", () => {
  it("the standing count pin (this wave's own site)", () => {
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the posted grid immutable, the unposted tail alone re-grids, the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-311 — T-10, dated 2026-12-20): 1,963 → 1,973 — the XBRL family's ten routes (the taxonomy mapping register's six [THE AUTHORING ACT — the statement line → taxonomy concept, ONE concept per line + THE MAPPING BOARD + the single row read + the DRAFT-only content correction + THE ACTIVE GATE + THE RETIRED TERMINAL] + THE TAGGED-FACT GENERATION RUN + THE RUN-HISTORY BOARD + the single run read on ifrs.xbrl.manage + THE EXPORT ACT [the D-09/BR-116 export-blocked law] on ifrs.xbrl.export + the family flag ifrs.structured_reporting) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-310 — T-09, dated 2026-12-20): 1,957 → 1,963 — the NCI family's six routes (THE OWNERSHIP FORMALIZATION ACT [the three 0264 §3 additive columns — the NCI percentage + the D-05 ownership evidence citation + the formalization date; the DR-006 complement law + the partial-goodwill consistency gate] + THE REVOKE ACT [the honest NULLs — never a fabricated zero] + THE OWNERSHIP BOARD + the single row read + THE NCI SHARE OF PROFIT AND EQUITY [the consolidated split over the 034 machinery's own folds, additive-only] + THE PARTIAL-GOODWILL CONSISTENCY BOARD on ifrs.nci.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-309 — T-08, dated 2026-12-20): 1,949 → 1,957 — the hyperinflation family's eight routes (the index-series register's five [THE AUTHORING ACT — the cited official designation D-08 + the cited official-statistics source D-05 · THE INDEX BOARD · the single series read · THE DESIGNATION ACT — the one-active-per-currency supersede ladder · the RETIRED terminal] + THE BOUNDED RESTATEMENT RUN ACT [the D-08/BR-115 designation gate + the G-88 net-monetary gain/loss posting through the engine] + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.hyperinflation.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-308 — T-07, dated 2026-12-20): 1,942 → 1,949 — the actuarial-assumptions family's seven routes (the versioned sourced register's three [THE AUTHORING ACT — every rate SOURCED, D-05 · THE VERSION-WALK BOARD · the ACTIVE version read] + THE ONE-ACTIVE SUPERSEDE ACT + the RETIRED terminal + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.actuarial.manage + the family flag ifrs.ownership; the ±sensitivity WRITE rides the W-307 valuation run act's own route) — re-anchored in the SAME increment that adds the rows
    // the pure floors' vocabulary pins
    expect(ACTUARIAL_ASSUMPTION_KINDS).toEqual([
      "DISCOUNT_RATE",
      "SALARY_GROWTH",
      "MORTALITY",
      "TURNOVER",
    ]);
    expect(SENSITIVITY_DIRECTIONS).toEqual(["UP", "DOWN"]);
    expect(ACTUARIAL_CODE_SHAPE.test("DB-ASM-01")).toBe(true);
    expect(actuarialCodeFloor(" DB-ASM-01 ")).toBe("DB-ASM-01");
    expect(() => actuarialCodeFloor("bad code!")).toThrow(ActuarialAssumptionCodeInvalidError);
    expect(actuarialRateFloor(" 0.055000 ", "discount rate")).toBe("0.055000");
    expect(() => actuarialRateFloor("-0.01", "turnover rate")).toThrow(
      ActuarialAssumptionInputInvalidError,
    );
    expect(() => actuarialRateFloor("101.000000", "turnover rate")).toThrow(
      ActuarialAssumptionInputInvalidError,
    );
  });
});
