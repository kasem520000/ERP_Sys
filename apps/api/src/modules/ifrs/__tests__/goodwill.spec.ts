import { beforeEach, describe, expect, it, vi } from "vitest";

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import {
  GoodwillService,
  goodwillAnnualDateFloor,
  goodwillAmountFloor,
  goodwillCodeFloor,
  goodwillReasonFloor,
} from "../application/goodwill-service";
import {
  GoodwillAccumulatedReadOnlyError,
  GoodwillAllocationReasonRequiredError,
  GoodwillAllocationStateError,
  GoodwillAnnualTestScheduleInvalidError,
  GoodwillAnnualTestStateError,
  GoodwillCodeConflictError,
  GoodwillCodeInvalidError,
  GoodwillNotFoundError,
  GoodwillStatusInvalidError,
} from "../domain/ifrs-errors";
import type {
  GoodwillAllocationRow,
  GoodwillRow,
  InsertGoodwillInput,
} from "../infrastructure/goodwill.store";
import type { CguRow } from "../infrastructure/cgu.store";

/**
 * PHASE-066 (W-291 — T-06, CR-42, L2-05/IFRS 3) ·
 * `goodwill.spec` — THE GOODWILL REGISTER SERVICE's unit battery (the
 * unit law: no DB, no Nest container — the impairment.spec precedent:
 * the store planes + the CGU read faked, the service constructed
 * direct with the audit mock):
 *
 * - (i) the pure floors (the code shape, the gross-amount shape, the
 *   allocation rationale law, the annual-test due-date calendar
 *   floor);
 * - (ii) **THE AUTHORING ACT** (the DRAFT-CGU refusal — the D-15 gate;
 *   the code conflict; the row lands DRAFT with its FIRST allocation
 *   window OPEN; **THE READ-ONLY FOLD REFUSAL** — a create act
 *   carrying the accumulated figure refuses typed with ZERO writes,
 *   never a fabricated opening balance);
 * - (iii) **THE STATUS LADDER** (the DRAFT-only metadata edit; the
 *   activate act's CGU re-validation; the RETIRED terminal; the
 *   read-only fold refusal on the edit plane);
 * - (iv) **THE D-15 REALLOCATION ACT** (the ACTIVE-row floor, the
 *   DRAFT-CGU floor, the no-op refusal, the window close ONCE + the
 *   pointer move + the successor insert — the append-only window
 *   model);
 * - (v) **THE SCHEDULING ACT** (the calendar floor; the ACTIVE-only
 *   floor);
 * - (vi) **THE EMPTY-CAPABLE ANNUAL SWEEP (D-07's own proof)** — the
 *   annual test over zero goodwill COMPLETES with the explicit EMPTY
 *   result (the register scope + the CGU scope) with the honest zero
 *   aggregate, never a fabricated balance; the NOT_DUE + DUE states;
 * - (vii) **THE READ-ONLY TIE CHECK** with the W-290 machinery (the
 *   register's accumulated vs the engine's posted fold — a divergence
 *   surfaces, never auto-repaired);
 * - (viii) THE ROUTES REGISTRY (the twelve rows on the 0253-seeded
 *   keys, the D-15 membership split) + the standing count pin.
 */

// The tenant-context seal (the register-scope sweep's audit act carries
// the ambient tenant's OWN uuid — the trade-expiry-sweep pattern; the
// unit spec fakes the context, never a DB).
const tenantContextMock = vi.hoisted(() => ({
  requireTenantContext: () => ({
    tenantId: "29100000-0000-4000-8000-0000000000t1",
  }),
}));
vi.mock("../../../infra/db/tenant-context", () => tenantContextMock);

// The mocked goodwill store plane (the impairment.spec shape): every
// function faked; the service's module-level import binds here.
vi.mock("../infrastructure/goodwill.store", () => ({
  insertGoodwill: vi.fn(),
  findGoodwillByCode: vi.fn(),
  findGoodwillById: vi.fn(),
  listGoodwill: vi.fn(),
  updateGoodwill: vi.fn(),
  activateGoodwill: vi.fn(),
  retireGoodwill: vi.fn(),
  scheduleGoodwillAnnualTest: vi.fn(),
  moveGoodwillCgu: vi.fn(),
  insertGoodwillAllocation: vi.fn(),
  findGoodwillAllocationById: vi.fn(),
  findCurrentAllocationForGoodwill: vi.fn(),
  listGoodwillAllocationHistory: vi.fn(),
  closeGoodwillWindow: vi.fn(),
}));

// The CGU register read (the D-15 gate's own probe).
vi.mock("../infrastructure/cgu.store", () => ({
  findCguById: vi.fn(),
}));

// The W-290 impairment store's reconciliation probe (the read-only
// engine fold — consumed never re-implemented).
vi.mock("../infrastructure/impairment.store", () => ({
  goodwillEngineAccumulated: vi.fn(),
}));

import * as store from "../infrastructure/goodwill.store";
import * as cguStore from "../infrastructure/cgu.store";
import { goodwillEngineAccumulated } from "../infrastructure/impairment.store";

const insertGoodwillMock = vi.mocked(store.insertGoodwill);
const findGoodwillByCodeMock = vi.mocked(store.findGoodwillByCode);
const findGoodwillByIdMock = vi.mocked(store.findGoodwillById);
const listGoodwillMock = vi.mocked(store.listGoodwill);
const updateGoodwillMock = vi.mocked(store.updateGoodwill);
const activateGoodwillMock = vi.mocked(store.activateGoodwill);
const retireGoodwillMock = vi.mocked(store.retireGoodwill);
const scheduleMock = vi.mocked(store.scheduleGoodwillAnnualTest);
const moveGoodwillCguMock = vi.mocked(store.moveGoodwillCgu);
const insertAllocationMock = vi.mocked(store.insertGoodwillAllocation);
const closeGoodwillWindowMock = vi.mocked(store.closeGoodwillWindow);
const cguFindByIdMock = vi.mocked(cguStore.findCguById);
const engineFoldMock = vi.mocked(goodwillEngineAccumulated);

const ACTOR = "29100000-0000-4000-8000-0000000000aa";
const APPROVER = "29100000-0000-4000-8000-0000000000bb";
const CGU_ID = "29100000-0000-4000-8000-0000000000c1";
const CGU2_ID = "29100000-0000-4000-8000-0000000000c2";
const GW_ID = "29100000-0000-4000-8000-0000000000g1";
const WINDOW_ID = "29100000-0000-4000-8000-0000000000w1";

/** The fixture CGU row (the D-15-approved unit — the register's own
 * landing zone). */
function cguRow(overrides?: Partial<CguRow>): CguRow {
  return {
    id: CGU_ID,
    code: "W291-CGU-01",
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

/** The fixture goodwill row (the register's own projection). */
function goodwillRow(overrides?: Partial<GoodwillRow>): GoodwillRow {
  return {
    id: GW_ID,
    code: "W291-GW-01",
    description: "The fixture goodwill row (the tenant's own recorded figure)",
    cguId: CGU_ID,
    cguCode: "W291-CGU-01",
    grossAmount: "3000.0000",
    accumulatedImpairment: "0.0000",
    carrying: "3000.0000",
    nextAnnualTestAt: null,
    status: "ACTIVE",
    createdBy: ACTOR,
    version: 1,
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
    ...overrides,
  };
}

function windowRow(overrides?: Partial<GoodwillAllocationRow>): GoodwillAllocationRow {
  return {
    id: WINDOW_ID,
    goodwillId: GW_ID,
    goodwillCode: "W291-GW-01",
    cguId: CGU_ID,
    cguCode: "W291-CGU-01",
    effectiveFrom: "2026-12-20T00:00:00.000Z",
    effectiveTo: null,
    reason: "the fixture allocation",
    createdBy: ACTOR,
    version: 1,
    createdAt: "2026-12-20T00:00:00.000Z",
    ...overrides,
  };
}

/** The fresh service with the audit mock (the direct-construction
 * shape — the store planes faked, never re-run). */
function newService() {
  const audit = { record: vi.fn() };
  return { audit, service: new GoodwillService(audit as never) };
}

/** Wire the D-15-approved CGU (the register's landing zone). */
function wireActiveCgu(): void {
  cguFindByIdMock.mockResolvedValue(cguRow());
}

beforeEach(() => {
  vi.clearAllMocks();
  insertGoodwillMock.mockImplementation(async (input: InsertGoodwillInput) =>
    goodwillRow({
      ...input,
      cguCode: "W291-CGU-01",
      status: "DRAFT",
    }),
  );
  insertAllocationMock.mockResolvedValue(windowRow());
});

describe("PHASE-066 W-291 (i) — the pure floors", () => {
  it("the code shape floor trims + validates (the ^[A-Z0-9._-]{2,40}$ class)", () => {
    expect(goodwillCodeFloor("  W291-GW-01 ")).toBe("W291-GW-01");
    expect(() => goodwillCodeFloor("w")).toThrow(GoodwillCodeInvalidError);
    expect(() => goodwillCodeFloor("")).toThrow(GoodwillCodeInvalidError);
    expect(() => goodwillCodeFloor("TOO_LONG_FOR_THE_REGISTER_CODE_SHAPE_9999")).toThrow(
      GoodwillCodeInvalidError,
    );
  });

  it("the gross-amount floor (the non-negative ≤4dp canonical wire shape)", () => {
    expect(goodwillAmountFloor("3000.0000")).toBe("3000.0000");
    expect(goodwillAmountFloor("0")).toBe("0");
    expect(() => goodwillAmountFloor("-1.0000")).toThrow();
    expect(() => goodwillAmountFloor("3000.00001")).toThrow();
  });

  it("THE ALLOCATION RATIONALE LAW — no membership change without its documented reason", () => {
    expect(goodwillReasonFloor("the board study groups the unit", "GW", "CGU")).toBe(
      "the board study groups the unit",
    );
    expect(() => goodwillReasonFloor("   ", "W291-GW-01", "W291-CGU-01")).toThrow(
      GoodwillAllocationReasonRequiredError,
    );
    expect(() => goodwillReasonFloor(undefined, "W291-GW-01", "W291-CGU-01")).toThrow(
      GoodwillAllocationReasonRequiredError,
    );
  });

  it("THE ANNUAL-TEST CALENDAR FLOOR — a real calendar date, never a best-effort parse", () => {
    expect(goodwillAnnualDateFloor("2027-06-30")).toBe("2027-06-30");
    expect(goodwillAnnualDateFloor("2028-02-29")).toBe("2028-02-29");
    expect(() => goodwillAnnualDateFloor("2027-02-30")).toThrow(
      GoodwillAnnualTestScheduleInvalidError,
    );
    expect(() => goodwillAnnualDateFloor("2027-13-01")).toThrow(
      GoodwillAnnualTestScheduleInvalidError,
    );
    expect(() => goodwillAnnualDateFloor("30/06/2027")).toThrow(
      GoodwillAnnualTestScheduleInvalidError,
    );
  });
});

describe("PHASE-066 W-291 (ii) — THE AUTHORING ACT (the register's own D-07 law)", () => {
  it("the row lands DRAFT with its FIRST allocation window OPEN + the REQUIRED rationale on it", async () => {
    const { service, audit } = newService();
    wireActiveCgu();
    findGoodwillByCodeMock.mockResolvedValue(undefined);
    const row = await service.createGoodwill(
      {
        code: "W291-GW-01",
        description: "the acquired brand synergy (the tenant's own recorded figure)",
        cguId: CGU_ID,
        grossAmount: "3000.0000",
        reason: "the board study BS-2026/12 allocates the brand synergy to the plant unit",
      },
      ACTOR,
    );
    expect(row.status).toBe("DRAFT");
    expect(row.accumulatedImpairment).toBe("0.0000");
    // THE FIRST WINDOW (the initial membership IS a membership change —
    // its trail rides the append-only ledger).
    expect(insertGoodwillMock).toHaveBeenCalledWith({
      code: "W291-GW-01",
      description: "the acquired brand synergy (the tenant's own recorded figure)",
      cguId: CGU_ID,
      grossAmount: "3000.0000",
      createdBy: ACTOR,
    });
    expect(insertAllocationMock).toHaveBeenCalledWith({
      goodwillId: row.id,
      cguId: CGU_ID,
      reason: "the board study BS-2026/12 allocates the brand synergy to the plant unit",
      createdBy: ACTOR,
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ifrs.goodwill_created", entityId: row.id }),
    );
  });

  it("THE READ-ONLY FOLD REFUSAL: a create act carrying the accumulated figure refuses typed with ZERO writes — never a fabricated opening balance", async () => {
    const { service } = newService();
    wireActiveCgu();
    findGoodwillByCodeMock.mockResolvedValue(undefined);
    await expect(
      service.createGoodwill(
        {
          code: "W291-GW-02",
          description: "the probe row",
          cguId: CGU_ID,
          grossAmount: "1000.0000",
          reason: "the probe allocation",
          accumulatedImpairment: "250.0000",
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(GoodwillAccumulatedReadOnlyError);
    expect(insertGoodwillMock).not.toHaveBeenCalled();
    expect(insertAllocationMock).not.toHaveBeenCalled();
  });

  it("THE D-15 GATE: a DRAFT unit never carries goodwill; the code conflict refuses typed", async () => {
    const { service } = newService();
    cguFindByIdMock.mockResolvedValue(cguRow({ status: "DRAFT" }));
    await expect(
      service.createGoodwill(
        {
          code: "W291-GW-03",
          description: "the probe row",
          cguId: CGU_ID,
          grossAmount: "1000.0000",
          reason: "the probe allocation",
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(GoodwillAllocationStateError);
    cguFindByIdMock.mockResolvedValue(undefined);
    await expect(
      service.createGoodwill(
        {
          code: "W291-GW-03",
          description: "the probe row",
          cguId: CGU_ID,
          grossAmount: "1000.0000",
          reason: "the probe allocation",
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(GoodwillAllocationStateError);
    expect(insertGoodwillMock).not.toHaveBeenCalled();
    // the code conflict (the honest conflict typed at the service).
    wireActiveCgu();
    findGoodwillByCodeMock.mockResolvedValue(goodwillRow());
    await expect(
      service.createGoodwill(
        {
          code: "W291-GW-01",
          description: "the conflicting row",
          cguId: CGU_ID,
          grossAmount: "500.0000",
          reason: "the probe allocation",
        },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(GoodwillCodeConflictError);
  });
});

describe("PHASE-066 W-291 (iii) — the status ladder (the tested population's own gates)", () => {
  it("the DRAFT-only metadata edit; an ACTIVE row's facts are frozen; the fold never edits", async () => {
    const { service } = newService();
    findGoodwillByIdMock.mockResolvedValue(goodwillRow());
    await expect(
      service.updateGoodwill(GW_ID, { description: "an edit on an ACTIVE row" }, ACTOR),
    ).rejects.toBeInstanceOf(GoodwillStatusInvalidError);
    expect(updateGoodwillMock).not.toHaveBeenCalled();
    // THE READ-ONLY FOLD REFUSAL on the edit plane — ZERO writes.
    findGoodwillByIdMock.mockResolvedValue(goodwillRow({ status: "DRAFT" }));
    await expect(
      service.updateGoodwill(
        GW_ID,
        { description: "the draft edit", accumulatedImpairment: "100.0000" },
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(GoodwillAccumulatedReadOnlyError);
    expect(updateGoodwillMock).not.toHaveBeenCalled();
    // the honest DRAFT edit.
    updateGoodwillMock.mockResolvedValue(
      goodwillRow({ status: "DRAFT", description: "the draft edit", version: 2 }),
    );
    const updated = await service.updateGoodwill(
      GW_ID,
      { description: "the draft edit" },
      ACTOR,
    );
    expect(updated.description).toBe("the draft edit");
    expect(updateGoodwillMock).toHaveBeenCalledWith(GW_ID, { description: "the draft edit" });
  });

  it("the activate act re-validates the CURRENT CGU (a retired unit never carries a fresh activation)", async () => {
    const { service } = newService();
    findGoodwillByIdMock.mockResolvedValue(goodwillRow({ status: "DRAFT" }));
    cguFindByIdMock.mockResolvedValue(cguRow({ status: "RETIRED" }));
    await expect(service.activateGoodwill(GW_ID, ACTOR)).rejects.toBeInstanceOf(
      GoodwillAllocationStateError,
    );
    expect(activateGoodwillMock).not.toHaveBeenCalled();
    cguFindByIdMock.mockResolvedValue(cguRow());
    activateGoodwillMock.mockResolvedValue(goodwillRow({ status: "ACTIVE", version: 2 }));
    const activated = await service.activateGoodwill(GW_ID, ACTOR);
    expect(activated.status).toBe("ACTIVE");
    // the DRAFT row is the only activation source (the ladder).
    findGoodwillByIdMock.mockResolvedValue(goodwillRow({ status: "RETIRED" }));
    await expect(service.activateGoodwill(GW_ID, ACTOR)).rejects.toBeInstanceOf(
      GoodwillStatusInvalidError,
    );
  });

  it("the RETIRED terminal: only an ACTIVE row retires, and never re-enters", async () => {
    const { service } = newService();
    findGoodwillByIdMock.mockResolvedValue(goodwillRow({ status: "DRAFT" }));
    await expect(service.retireGoodwill(GW_ID, APPROVER)).rejects.toBeInstanceOf(
      GoodwillStatusInvalidError,
    );
    findGoodwillByIdMock.mockResolvedValue(goodwillRow());
    retireGoodwillMock.mockResolvedValue(goodwillRow({ status: "RETIRED", version: 2 }));
    const retired = await service.retireGoodwill(GW_ID, APPROVER);
    expect(retired.status).toBe("RETIRED");
    // a retired row never re-enters (the second retire refuses typed).
    findGoodwillByIdMock.mockResolvedValue(retired);
    await expect(service.retireGoodwill(GW_ID, APPROVER)).rejects.toBeInstanceOf(
      GoodwillStatusInvalidError,
    );
  });

  it("the honest not-found (A7 parity) + the listing vocabulary floor", async () => {
    const { service } = newService();
    findGoodwillByIdMock.mockResolvedValue(undefined);
    await expect(service.getGoodwill(GW_ID)).rejects.toBeInstanceOf(GoodwillNotFoundError);
    await expect(service.listGoodwill({ status: "POSTED" })).rejects.toBeInstanceOf(
      GoodwillStatusInvalidError,
    );
    expect(listGoodwillMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-291 (iv) — THE D-15 REALLOCATION ACT (the append-only window model)", () => {
  it("the window close ONCE + the pointer move + the successor insert (one act, one trail)", async () => {
    const { service, audit } = newService();
    findGoodwillByIdMock.mockResolvedValue(goodwillRow());
    cguFindByIdMock.mockResolvedValue(
      cguRow({ id: CGU2_ID, code: "W291-CGU-02", name: "The logistics unit" }),
    );
    const closed = windowRow({
      cguId: CGU_ID,
      cguCode: "W291-CGU-01",
      effectiveTo: "2026-12-21T00:00:00.000Z",
    });
    closeGoodwillWindowMock.mockResolvedValue(closed);
    moveGoodwillCguMock.mockResolvedValue(
      goodwillRow({ cguId: CGU2_ID, cguCode: "W291-CGU-02", version: 2 }),
    );
    insertAllocationMock.mockResolvedValue(
      windowRow({
        cguId: CGU2_ID,
        cguCode: "W291-CGU-02",
        reason: "the 2026 reorganization moves the brand synergy to the logistics unit",
      }),
    );
    const allocation = await service.allocateGoodwillToCgu(
      GW_ID,
      { cguId: CGU2_ID, reason: "the 2026 reorganization moves the brand synergy to the logistics unit" },
      APPROVER,
    );
    expect(closeGoodwillWindowMock).toHaveBeenCalledWith(GW_ID);
    expect(moveGoodwillCguMock).toHaveBeenCalledWith(GW_ID, CGU2_ID);
    expect(allocation.cguId).toBe(CGU2_ID);
    expect(allocation.effectiveTo).toBeNull();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ifrs.goodwill_cgu_allocated" }),
    );
  });

  it("the honest floors: the ACTIVE-row floor, the DRAFT-CGU floor, the no-op refusal, the reason law", async () => {
    const { service } = newService();
    // a DRAFT row never moves between units.
    findGoodwillByIdMock.mockResolvedValue(goodwillRow({ status: "DRAFT" }));
    wireActiveCgu();
    await expect(
      service.allocateGoodwillToCgu(GW_ID, { cguId: CGU_ID, reason: "the probe" }, APPROVER),
    ).rejects.toBeInstanceOf(GoodwillAllocationStateError);
    // only an ACTIVE unit takes the membership (the D-15 gate).
    findGoodwillByIdMock.mockResolvedValue(goodwillRow());
    cguFindByIdMock.mockResolvedValue(cguRow({ id: CGU2_ID, status: "RETIRED" }));
    await expect(
      service.allocateGoodwillToCgu(GW_ID, { cguId: CGU2_ID, reason: "the probe" }, APPROVER),
    ).rejects.toBeInstanceOf(GoodwillAllocationStateError);
    // the no-op same-CGU re-allocation refuses typed, never a silent re-stamp.
    cguFindByIdMock.mockResolvedValue(cguRow());
    await expect(
      service.allocateGoodwillToCgu(GW_ID, { cguId: CGU_ID, reason: "the no-op probe" }, APPROVER),
    ).rejects.toBeInstanceOf(GoodwillAllocationStateError);
    // the reason law.
    cguFindByIdMock.mockResolvedValue(cguRow({ id: CGU2_ID, code: "W291-CGU-02" }));
    await expect(
      service.allocateGoodwillToCgu(GW_ID, { cguId: CGU2_ID, reason: "  " }, APPROVER),
    ).rejects.toBeInstanceOf(GoodwillAllocationReasonRequiredError);
    expect(closeGoodwillWindowMock).not.toHaveBeenCalled();
    expect(moveGoodwillCguMock).not.toHaveBeenCalled();
    expect(insertAllocationMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-291 (v) — THE SCHEDULING ACT (the tenant sets the cadence)", () => {
  it("next_annual_test_at lands on the ACTIVE row — the tenant's own cadence, never a default", async () => {
    const { service, audit } = newService();
    findGoodwillByIdMock.mockResolvedValue(goodwillRow());
    scheduleMock.mockResolvedValue(goodwillRow({ nextAnnualTestAt: "2027-06-30", version: 2 }));
    const scheduled = await service.scheduleAnnualTest(GW_ID, "2027-06-30", ACTOR);
    expect(scheduled.nextAnnualTestAt).toBe("2027-06-30");
    expect(scheduleMock).toHaveBeenCalledWith(GW_ID, "2027-06-30");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "ifrs.goodwill_annual_test_scheduled" }),
    );
  });

  it("the ACTIVE-only floor (a DRAFT row has not entered the tested population; a RETIRED row has left it)", async () => {
    const { service } = newService();
    findGoodwillByIdMock.mockResolvedValue(goodwillRow({ status: "DRAFT" }));
    await expect(service.scheduleAnnualTest(GW_ID, "2027-06-30", ACTOR)).rejects.toBeInstanceOf(
      GoodwillAnnualTestStateError,
    );
    findGoodwillByIdMock.mockResolvedValue(goodwillRow({ status: "RETIRED" }));
    await expect(service.scheduleAnnualTest(GW_ID, "2027-06-30", ACTOR)).rejects.toBeInstanceOf(
      GoodwillAnnualTestStateError,
    );
    // the calendar floor rides the scheduling act verbatim.
    findGoodwillByIdMock.mockResolvedValue(goodwillRow());
    await expect(service.scheduleAnnualTest(GW_ID, "2027-02-30", ACTOR)).rejects.toBeInstanceOf(
      GoodwillAnnualTestScheduleInvalidError,
    );
    expect(scheduleMock).not.toHaveBeenCalled();
  });
});

describe("PHASE-066 W-291 (vi) — THE EMPTY-CAPABLE ANNUAL SWEEP (D-07's own proof)", () => {
  it("THE ANNUAL TEST OVER ZERO GOODWILL COMPLETES WITH THE EXPLICIT EMPTY RESULT — the honest zero aggregate, never a fabricated balance", async () => {
    const { service, audit } = newService();
    listGoodwillMock.mockResolvedValue([]);
    const sweep = await service.runAnnualSweep({}, ACTOR);
    expect(sweep.outcome).toBe("EMPTY");
    expect(sweep.scope).toBe("REGISTER");
    expect(sweep.inScope).toBe(0);
    expect(sweep.due).toEqual([]);
    expect(sweep.goodwillCarrying).toBe("0.0000");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ifrs.goodwill_annual_sweep_run",
        after: expect.objectContaining({ outcome: "EMPTY", goodwillCarrying: "0.0000" }),
      }),
    );
  });

  it("THE CGU SCOPE'S OWN EMPTY: a unit carrying zero goodwill completes with the explicit EMPTY result", async () => {
    const { service } = newService();
    wireActiveCgu();
    listGoodwillMock.mockResolvedValue([]);
    const sweep = await service.runAnnualSweep({ cguId: CGU_ID }, ACTOR);
    expect(sweep.outcome).toBe("EMPTY");
    expect(sweep.scope).toBe("CGU");
    expect(sweep.cguId).toBe(CGU_ID);
    expect(sweep.cguCode).toBe("W291-CGU-01");
    expect(sweep.goodwillCarrying).toBe("0.0000");
    // the D-15 gate: a DRAFT unit's sweep never runs.
    cguFindByIdMock.mockResolvedValue(cguRow({ status: "DRAFT" }));
    await expect(service.runAnnualSweep({ cguId: CGU_ID }, ACTOR)).rejects.toBeInstanceOf(
      GoodwillAllocationStateError,
    );
  });

  it("the NOT_DUE + DUE states: the never-scheduled rows carry their honest NULL; the due subset surfaces for the W-290 worksheet acts", async () => {
    const { service } = newService();
    // one unscheduled row + one scheduled-future row → NOT_DUE at the
    // asOf probe.
    listGoodwillMock.mockResolvedValue([
      goodwillRow(),
      goodwillRow({ id: "29100000-0000-4000-8000-0000000000g2", code: "W291-GW-02", nextAnnualTestAt: "2027-06-30" }),
    ]);
    const notDue = await service.runAnnualSweep({ asOf: "2027-01-01" }, ACTOR);
    expect(notDue.outcome).toBe("NOT_DUE");
    expect(notDue.inScope).toBe(2);
    expect(notDue.due).toEqual([]);
    expect(notDue.goodwillCarrying).toBe("6000.0000");
    // at the later asOf the scheduled row is DUE (the honest overdue
    // record); the unscheduled row stays honestly NULL-unscheduled.
    const due = await service.runAnnualSweep({ asOf: "2027-12-31" }, ACTOR);
    expect(due.outcome).toBe("DUE");
    expect(due.due).toHaveLength(1);
    expect(due.due[0]!.code).toBe("W291-GW-02");
    expect(due.due[0]!.carrying).toBe("3000.0000");
    // the due view agrees with the sweep's due fold.
    const dueView = await service.annualTestDue({ asOf: "2027-12-31" });
    expect(dueView.map((row) => row.code)).toEqual(["W291-GW-02"]);
    const dueViewNone = await service.annualTestDue({ asOf: "2027-01-01" });
    expect(dueViewNone).toEqual([]);
  });
});

describe("PHASE-066 W-291 (vii) — THE READ-ONLY TIE CHECK (the W-290 machinery reconciliation)", () => {
  it("the register's accumulated ties the engine's posted fold; a divergence surfaces, never auto-repaired", async () => {
    const { service } = newService();
    listGoodwillMock.mockResolvedValue([goodwillRow({ accumulatedImpairment: "1250.0000", carrying: "1750.0000" })]);
    engineFoldMock.mockResolvedValue("1250.0000");
    const tied = await service.reconcileImpairmentEngine();
    expect(tied.allTied).toBe(true);
    expect(tied.rows[0]).toMatchObject({
      code: "W291-GW-01",
      registerAccumulated: "1250.0000",
      engineAccumulated: "1250.0000",
      tied: true,
    });
    // the divergence surfaces honestly — the check NEVER writes.
    engineFoldMock.mockResolvedValue("900.0000");
    const diverged = await service.reconcileImpairmentEngine();
    expect(diverged.allTied).toBe(false);
    expect(diverged.rows[0]!.tied).toBe(false);
    expect(listGoodwillMock).toHaveBeenCalledTimes(2);
    expect(engineFoldMock).toHaveBeenCalledWith(GW_ID);
  });
});

describe("PHASE-066 W-291 (viii) — the routes registry (the D-15 membership split)", () => {
  it("ROUTE_PERMISSIONS carries the TWELVE goodwill rows on the 0253-seeded keys", () => {
    const rows = ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/ifrs/goodwill"));
    expect(rows).toHaveLength(12);
    expect(rows.map((rule) => `${rule.method} ${rule.path} → ${rule.permission}`)).toEqual([
      "POST /api/v1/ifrs/goodwill → ifrs.goodwill.manage",
      "GET /api/v1/ifrs/goodwill → ifrs.goodwill.manage",
      "GET /api/v1/ifrs/goodwill/annual-test/due → ifrs.goodwill.manage",
      "POST /api/v1/ifrs/goodwill/annual-test/run → ifrs.goodwill.manage",
      "GET /api/v1/ifrs/goodwill/reconciliation → ifrs.goodwill.manage",
      "GET /api/v1/ifrs/goodwill/:id → ifrs.goodwill.manage",
      "PATCH /api/v1/ifrs/goodwill/:id → ifrs.goodwill.manage",
      "POST /api/v1/ifrs/goodwill/:id/activate → ifrs.goodwill.manage",
      "POST /api/v1/ifrs/goodwill/:id/retire → ifrs.impairment.approve",
      "POST /api/v1/ifrs/goodwill/:id/allocate → ifrs.impairment.approve",
      "POST /api/v1/ifrs/goodwill/:id/annual-test/schedule → ifrs.goodwill.manage",
      "GET /api/v1/ifrs/goodwill/:id/allocations → ifrs.goodwill.manage",
    ]);
    // the standing count pin re-anchored in the SAME increment (the
    // jofotara.spec site carries the dated note — 1,859 → 1,871).
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the posted grid immutable, the unposted tail alone re-grids, the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-311 — T-10, dated 2026-12-20): 1,963 → 1,973 — the XBRL family's ten routes (the taxonomy mapping register's six [THE AUTHORING ACT — the statement line → taxonomy concept, ONE concept per line + THE MAPPING BOARD + the single row read + the DRAFT-only content correction + THE ACTIVE GATE + THE RETIRED TERMINAL] + THE TAGGED-FACT GENERATION RUN + THE RUN-HISTORY BOARD + the single run read on ifrs.xbrl.manage + THE EXPORT ACT [the D-09/BR-116 export-blocked law] on ifrs.xbrl.export + the family flag ifrs.structured_reporting) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-310 — T-09, dated 2026-12-20): 1,957 → 1,963 — the NCI family's six routes (THE OWNERSHIP FORMALIZATION ACT [the three 0264 §3 additive columns — the NCI percentage + the D-05 ownership evidence citation + the formalization date; the DR-006 complement law + the partial-goodwill consistency gate] + THE REVOKE ACT [the honest NULLs — never a fabricated zero] + THE OWNERSHIP BOARD + the single row read + THE NCI SHARE OF PROFIT AND EQUITY [the consolidated split over the 034 machinery's own folds, additive-only] + THE PARTIAL-GOODWILL CONSISTENCY BOARD on ifrs.nci.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-309 — T-08, dated 2026-12-20): 1,949 → 1,957 — the hyperinflation family's eight routes (the index-series register's five [THE AUTHORING ACT — the cited official designation D-08 + the cited official-statistics source D-05 · THE INDEX BOARD · the single series read · THE DESIGNATION ACT — the one-active-per-currency supersede ladder · the RETIRED terminal] + THE BOUNDED RESTATEMENT RUN ACT [the D-08/BR-115 designation gate + the G-88 net-monetary gain/loss posting through the engine] + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.hyperinflation.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-308 — T-07, dated 2026-12-20): 1,942 → 1,949 — the actuarial-assumptions family's seven routes (the versioned sourced register's three [THE AUTHORING ACT — every rate SOURCED, D-05 · THE VERSION-WALK BOARD · the ACTIVE version read] + THE ONE-ACTIVE SUPERSEDE ACT + the RETIRED terminal + THE APPEND-ONLY RUN-HISTORY BOARD + the single run read on ifrs.actuarial.manage + the family flag ifrs.ownership; the ±sensitivity WRITE rides the W-307 valuation run act's own route) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-307 — T-06, dated 2026-12-20): 1,934 → 1,942 — the DB-plans family's eight routes (the plan register's six [authoring/board/read/activate/close/retire] + THE VALUATION RUN ACT [the G-87 shape: the service cost + the net interest in P&L, the remeasurements in the equity reserve] + THE POSITION VIEW [the read-only payroll EOS reconciliation, D-16] on ifrs.db-plans.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-306 — T-05, dated 2026-12-20): 1,920 → 1,934 — the SBP plans/grants family's fourteen routes (the plan register's five [authoring/board/read/activate/retire] + the grant register's nine [issuance/board/schedule-view/THE D-06 MANUAL-FALLBACK RECOGNITION LADDER STEP/conditions-met/vest/forfeit-the-remaining-schedule-reversal/cash-settled remeasure/DRAFT-only retire] on ifrs.sbp.manage + the family flag ifrs.ownership — the G-86 vesting-slice shape through the standing engine; the equity class NEVER remeasured, IFRS 2.13) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-305 — T-04, dated 2026-12-20): 1,917 → 1,920 — the contingent-consideration family's three routes (the register board + the instrument/runs read + THE REMEASUREMENT ACT [POST /api/v1/ifrs/contingent-consideration/:combinationId/remeasure — the liability-class P&L remeasurement through the standing engine; the equity class NEVER remeasured, IFRS 3.32] all on ifrs.combinations.manage + the family flag ifrs.ownership) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-304 — T-03, dated 2026-12-20): 1,916 → 1,917 — the combination posting-engine act (POST /api/v1/ifrs/combinations/:id/post on ifrs.combinations.manage — the G-85 acquisition journal through the standing engine + the D-07 goodwill landing into the 066 register + the D-10 acquisition-time consolidation entry into the 034 machinery + the BR-114 completeness refusal + the idempotence law) — re-anchored in the SAME increment that adds the row // PHASE-067 (W-303 — T-02, dated 2026-12-19): 1,907 → 1,916 — the IFRS 3 combination family's nine routes (the acquisition register authoring/board/row/patch/retire + the PPA worksheet line + the correction reversal + the worksheet read on ifrs.combinations.manage; THE SoD APPROVAL ACT on the OWNER-ONLY ifrs.combinations.approve — the 0265-seeded keys' first consumers) — re-anchored in the SAME increment that adds the rows // PHASE-066 (W-294 — T-13, dated 2026-12-19): 1,898 → 1,907 — the ECL engine family's nine routes (the evidenced-rate register + the BR-113 worksheet read + the run ledger + the provisions-family movement schedule feed, all on ifrs.ecl.manage — the 0253-seeded key's first consumers) — re-anchored in the SAME increment that adds the rows // PHASE-066 (W-293 — T-08, dated 2026-12-19): 1,890 → 1,898 — the going-concern assessment family's eight routes (the IAS 1 assessment template at period close with the completion gate + the D-16 material-uncertainty drafting surface + the 058 risk-register linkage + the close board probe; the ifrs.going-concern.manage key seeded at 0253, this wave its first consumer — the drafting surface + the close probe ride the 0253-seeded ifrs.disclosures.read) — re-anchored in the SAME increment that adds the rows. The W-292 re-anchor: 1,871 → 1,890 (+19, the provisions + contingencies family).
  });
});
