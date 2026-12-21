import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-068 (W-320 — T-02, CR-44) · `allocation-schedule.spec` — THE
 * ALLOCATION-SCHEDULE ENGINE's unit battery (the unit law: no DB, no
 * Nest container — the combination-posting.spec precedent: the store
 * plane + the base-currency reader + the ambient-tenant probe faked,
 * the services constructed direct with the audit + posting mocks):
 *
 * - (i) THE RATABLY GRID — the amount split across the window's monthly
 *   period grid, Σ lines = the amount EXACTLY, **THE LAST-SLICE
 *   ROUNDING RESIDUE LAW** (rows 1…N−1 the quotient at 4dp HALF_UP, the
 *   last row the remainder — the 066 grants release-schedule convention
 *   mirrored EXACTLY) + the zero-slice floor;
 * - (ii) THE WEIGHTED GRIDS — BY_MILESTONES / BY_DELIVERABLES (the
 *   explicit weighted lines, the labels riding the line) and
 *   STRAIGHT_LINE_UNITS (the unit consumption pattern) — Σ EXACTLY +
 *   **THE COMPLETENESS TYPED REJECTION** + the same-month collision
 *   floor (the partial unique's own law surfaced BEFORE the SQL);
 * - (iii) THE PERIOD-RUN — each due slice posts ONCE through the
 *   standing PostingService (**THE D-04 MONOPOLY — the release shape:
 *   DR the register's debit account / CR its credit account, the
 *   INV-013 source key `allocation_schedule:{lineId}:release`) · the
 *   replay → **THE BR-117 TYPED REJECTION** (zero engine calls) · the
 *   concurrent double-fire → the graceful skip (the guarded UPDATE's
 *   raced loss, the billing-run SAVEPOINT pattern) · PENDING lines
 *   only;
 * - (iv) THE AMENDMENT — future-only (**THE BR-118 PAST-PERIOD
 *   REJECTION** with zero residue), the posted history immutable (the
 *   PENDING-only guarded UPDATE never touches a posted row), the
 *   re-grid's completeness, and the amendment posts NOTHING itself;
 * - (v) THE ROUTE REGISTRATION — the nine rows in ROUTE_PERMISSIONS +
 *   the standing count pin re-anchored in the SAME increment.
 */

// The mocked store plane (the combination-posting.spec shape): every
// function faked; the services' module-level imports bind here.
vi.mock("../infrastructure/allocation.store", () => ({
  insertSchedule: vi.fn(),
  findScheduleById: vi.fn(),
  findScheduleByCode: vi.fn(),
  listSchedules: vi.fn(),
  activateSchedule: vi.fn(),
  retireSchedule: vi.fn(),
  stampScheduleProgress: vi.fn(),
  insertLine: vi.fn(),
  listLines: vi.fn(),
  findLineByPeriod: vi.fn(),
  updatePendingLine: vi.fn(),
  markLinePosted: vi.fn(),
  listDuePendingSlices: vi.fn(),
}));

// The base-currency reader (the ambient-tenant probe — faked to the
// fixture tenant's own base, never a DB boot in the unit plane).
vi.mock("../../../infra/settings/setting-reader", () => ({
  ownTenantBaseCurrency: vi.fn().mockResolvedValue("SAR"),
}));

// The ambient tenant probe (the run's SAVEPOINT plane).
vi.mock("../../../infra/db/tenant-context", () => ({
  requireTenantContext: () => ({ tenantId: "68000000-0000-4000-8000-0000000000t1", tx: { execute: vi.fn() } }),
}));

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import * as store from "../infrastructure/allocation.store";
import {
  AllocationAmendmentService,
} from "../application/allocation-amendment-service";
import { AllocationPeriodRunService } from "../application/allocation-period-run-service";
import { AllocationScheduleService } from "../application/allocation-schedule-service";
import {
  buildRatablyGrid,
  buildUnitsGrid,
  buildWeightedGrid,
  clippedCalendarMonths,
  requireGridComplete,
  splitAcrossPeriods,
  sumExact,
  type AllocationLineInput,
} from "../domain/allocation/allocation-grid";
import {
  AmendmentAffectsPostedPeriodError,
  ScheduleGridIncompleteError,
  ScheduleInputInvalidError,
  ScheduleNotFoundError,
  SchedulePeriodAlreadyPostedError,
  ScheduleStatusInvalidError,
} from "../domain/allocation/allocation-errors";
import type {
  AllocationScheduleLineRow,
  AllocationScheduleRow,
} from "../infrastructure/allocation.store";

const AUTHOR = "68000000-0000-4000-8000-0000000000aa";
const SCHEDULE_ID = "68000000-0000-4000-8000-0000000000s1";
const SOURCE_DOC_ID = "68000000-0000-4000-8000-0000000000d1";
const LINE_1 = "68000000-0000-4000-8000-0000000000l1";
const LINE_2 = "68000000-0000-4000-8000-0000000000l2";
const LINE_3 = "68000000-0000-4000-8000-0000000000l3";
const JOURNAL_ID = "68000000-0000-4000-8000-0000000000j1";

const insertScheduleMock = vi.mocked(store.insertSchedule);
const findScheduleByIdMock = vi.mocked(store.findScheduleById);
const findScheduleByCodeMock = vi.mocked(store.findScheduleByCode);
const listLinesMock = vi.mocked(store.listLines);
const findLineByPeriodMock = vi.mocked(store.findLineByPeriod);
const insertLineMock = vi.mocked(store.insertLine);
const activateScheduleMock = vi.mocked(store.activateSchedule);
const retireScheduleMock = vi.mocked(store.retireSchedule);
const stampScheduleProgressMock = vi.mocked(store.stampScheduleProgress);
const updatePendingLineMock = vi.mocked(store.updatePendingLine);
const markLinePostedMock = vi.mocked(store.markLinePosted);
const listDuePendingSlicesMock = vi.mocked(store.listDuePendingSlices);

function scheduleRow(overrides?: Partial<AllocationScheduleRow>): AllocationScheduleRow {
  return {
    id: SCHEDULE_ID,
    code: "ALLOC-2026-01",
    name: "the 2026 support contract deferral",
    nameAr: "تأجيل عقد الدعم 2026",
    description: "the billed amount recognized ratably over the coverage window",
    sourceDocType: "SERVICE_CONTRACT",
    sourceDocId: SOURCE_DOC_ID,
    scheduleKind: "DEFERRED_REVENUE",
    rule: "RATABLY_OVER_PERIODS",
    amount: "10000.0000",
    startDate: "2026-01-01",
    endDate: "2026-03-31",
    currencyCode: "SAR",
    debitAccountId: "68000000-0000-4000-8000-0000000000a1",
    creditAccountId: "68000000-0000-4000-8000-0000000000a2",
    postedThrough: null,
    status: "ACTIVE",
    createdAt: "2026-12-21T00:00:00.000Z",
    updatedAt: "2026-12-21T00:00:00.000Z",
    version: 1,
    ...overrides,
  };
}

function lineRow(overrides?: Partial<AllocationScheduleLineRow>): AllocationScheduleLineRow {
  return {
    id: LINE_1,
    scheduleId: SCHEDULE_ID,
    periodKey: "2026-01",
    periodStart: "2026-01-01",
    periodEnd: "2026-01-31",
    sequence: 1,
    amount: "3333.3333",
    weight: null,
    units: null,
    label: null,
    labelAr: null,
    status: "PENDING",
    journalId: null,
    reversalJournalId: null,
    postedAt: null,
    ...overrides,
  };
}

/** The three-month ratably grid row factory (the residue law's own
 * shape: 10,000 → 3,333.3333 + 3,333.3333 + 3,333.3334). */
function ratablyLines(): AllocationScheduleLineRow[] {
  return [
    lineRow(),
    lineRow({
      id: LINE_2, periodKey: "2026-02", periodStart: "2026-02-01", periodEnd: "2026-02-28", sequence: 2,
    }),
    lineRow({
      id: LINE_3, periodKey: "2026-03", periodStart: "2026-03-01", periodEnd: "2026-03-31", sequence: 3,
      amount: "3333.3334",
    }),
  ];
}

/** The fresh services with the audit + posting mocks (the direct-
 * construction shape). */
function newServices() {
  const audit = { record: vi.fn() };
  const post = vi.fn();
  const posting = { post };
  return {
    audit,
    post,
    schedules: new AllocationScheduleService(audit as never),
    amendments: new AllocationAmendmentService(audit as never),
    runs: new AllocationPeriodRunService(audit as never, posting as never),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  insertLineMock.mockImplementation(async (input) =>
    lineRow({
      id: input.scheduleId === SCHEDULE_ID && input.sequence > 1
        ? [LINE_1, LINE_2, LINE_3][input.sequence - 1]!
        : LINE_1,
      periodKey: input.periodKey,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      sequence: input.sequence,
      amount: input.amount,
      weight: input.weight,
      units: input.units,
      label: input.label,
      labelAr: input.labelAr,
    }),
  );
  insertScheduleMock.mockImplementation(async (input) =>
    scheduleRow({
      code: input.code,
      rule: input.rule,
      amount: input.amount,
      startDate: input.startDate,
      endDate: input.endDate,
      scheduleKind: input.scheduleKind,
      status: "DRAFT",
      postedThrough: null,
    }),
  );
  findScheduleByCodeMock.mockResolvedValue(undefined);
  findScheduleByIdMock.mockResolvedValue(scheduleRow());
});

// -- (i) THE RATABLY GRID + THE RESIDUE LAW ------------------------------------

describe("PHASE-068 W-320 (i) — the ratably grid + the residue law", () => {
  it("splits the amount across the window's monthly period grid — Σ EXACTLY, the LAST slice absorbs the rounding residue (the grants release-schedule law mirrored)", () => {
    // 10,000 over 3 months: 3,333.3333 + 3,333.3333 + 3,333.3334.
    const grid = buildRatablyGrid({
      amount: "10000.0000",
      startDate: "2026-01-01",
      endDate: "2026-03-31",
    });
    expect(grid).toHaveLength(3);
    expect(grid.map((line) => line.amount)).toEqual(["3333.3333", "3333.3333", "3333.3334"]);
    expect(sumExact(grid.map((line) => line.amount))).toBe("10000.0000");
    // The residue lands on the LAST row — never a silent remainder.
    expect(grid[2]!.sequence).toBe(3);
    expect(grid.map((line) => line.periodKey)).toEqual(["2026-01", "2026-02", "2026-03"]);
  });

  it("the classic residue shape: 100 over 3 periods → 33.3333 / 33.3333 / 33.3334 (Σ EXACTLY)", () => {
    const shares = splitAcrossPeriods("100.0000", 3);
    expect(shares).toEqual(["33.3333", "33.3333", "33.3334"]);
    expect(sumExact(shares)).toBe("100.0000");
  });

  it("clips the calendar months to the term (the clippedCalendarMonths convention — the 019 contract-billing precedent)", () => {
    const months = clippedCalendarMonths("2026-01-15", "2026-02-10");
    expect(months).toEqual([
      { periodKey: "2026-01", periodStart: "2026-01-15", periodEnd: "2026-01-31" },
      { periodKey: "2026-02", periodStart: "2026-02-01", periodEnd: "2026-02-10" },
    ]);
  });

  it("the zero-slice floor: an amount too small for the window refuses typed (the engine never posts a zero journal — a stranded last slice OR a zero non-last quotient)", () => {
    // 0.0002 over 3: the quotients 0.0001 + 0.0001 strand a zero LAST
    // slice; 0.0001 over 3: the non-last quotients are zero themselves.
    expect(() => splitAcrossPeriods("0.0002", 3)).toThrow(ScheduleInputInvalidError);
    expect(() => splitAcrossPeriods("0.0001", 3)).toThrow(ScheduleInputInvalidError);
    expect(() => buildRatablyGrid({ amount: "0.0002", startDate: "2026-01-01", endDate: "2026-03-31" }))
      .toThrow(/zero slice/);
  });

  it("THE COMPLETENESS LAW: a grid whose Σ ≠ the amount is the typed SCHEDULE_GRID_INCOMPLETE refusal", () => {
    expect(() =>
      requireGridComplete(
        [
          { periodKey: "2026-01", periodStart: "2026-01-01", periodEnd: "2026-01-31", sequence: 1, amount: "5000.0000", weight: null, units: null, label: null, labelAr: null },
          { periodKey: "2026-02", periodStart: "2026-02-01", periodEnd: "2026-02-28", sequence: 2, amount: "4000.0000", weight: null, units: null, label: null, labelAr: null },
        ],
        "10000.0000",
        "the test fold",
      ),
    ).toThrow(ScheduleGridIncompleteError);
  });
});

// -- (ii) THE WEIGHTED GRIDS + THE COMPLETENESS REJECTION ----------------------

describe("PHASE-068 W-320 (ii) — the milestone/deliverable/units grids", () => {
  const milestoneLines: AllocationLineInput[] = [
    { label: "the contract signed", weight: "50", dueDate: "2026-01-31" },
    { label: "the platform live", weight: "30", dueDate: "2026-02-28" },
    { label: "the support handover", weight: "20", dueDate: "2026-03-31" },
  ];

  it("BY_MILESTONES: the weighted lines split the amount exactly — the labels ride the line, the residue on the last", () => {
    const grid = buildWeightedGrid({
      amount: "12000.0000",
      startDate: "2026-01-01",
      endDate: "2026-03-31",
      lines: milestoneLines,
      rule: "BY_MILESTONES",
    });
    expect(grid.map((line) => line.amount)).toEqual(["6000.0000", "3600.0000", "2400.0000"]);
    expect(grid.map((line) => line.label)).toEqual([
      "the contract signed",
      "the platform live",
      "the support handover",
    ]);
    expect(grid.map((line) => line.periodKey)).toEqual(["2026-01", "2026-02", "2026-03"]);
    expect(sumExact(grid.map((line) => line.amount))).toBe("12000.0000");
  });

  it("BY_MILESTONES: the rounding residue law — weights 1/1/1 over 1,000 → the last absorbs", () => {
    const grid = buildWeightedGrid({
      amount: "1000.0000",
      startDate: "2026-01-01",
      endDate: "2026-03-31",
      lines: [
        { label: "a", weight: "1", dueDate: "2026-01-31" },
        { label: "b", weight: "1", dueDate: "2026-02-28" },
        { label: "c", weight: "1", dueDate: "2026-03-31" },
      ],
      rule: "BY_MILESTONES",
    });
    expect(grid.map((line) => line.amount)).toEqual(["333.3333", "333.3333", "333.3334"]);
    expect(sumExact(grid.map((line) => line.amount))).toBe("1000.0000");
  });

  it("THE COMPLETENESS TYPED REJECTION: no explicit lines → SCHEDULE_GRID_INCOMPLETE; a missing weight → the typed input refusal", () => {
    expect(() =>
      buildWeightedGrid({
        amount: "12000.0000",
        startDate: "2026-01-01",
        endDate: "2026-03-31",
        lines: [],
        rule: "BY_DELIVERABLES",
      }),
    ).toThrow(ScheduleGridIncompleteError);
    expect(() =>
      buildWeightedGrid({
        amount: "12000.0000",
        startDate: "2026-01-01",
        endDate: "2026-03-31",
        lines: [{ label: "a deliverable", dueDate: "2026-01-31" }],
        rule: "BY_DELIVERABLES",
      }),
    ).toThrow(ScheduleInputInvalidError);
  });

  it("the same-month collision floor: two lines in one monthly period refuse typed (the partial unique's own law BEFORE the SQL, BR-117)", () => {
    expect(() =>
      buildWeightedGrid({
        amount: "12000.0000",
        startDate: "2026-01-01",
        endDate: "2026-03-31",
        lines: [
          { label: "a", weight: "50", dueDate: "2026-01-10" },
          { label: "b", weight: "50", dueDate: "2026-01-31" },
        ],
        rule: "BY_MILESTONES",
      }),
    ).toThrow(/ONE row per \(schedule, period\)/);
  });

  it("STRAIGHT_LINE_UNITS: amortizes by the unit consumption pattern — Σ EXACTLY, the units riding the line", () => {
    const grid = buildUnitsGrid({
      amount: "9000.0000",
      startDate: "2026-01-01",
      endDate: "2026-03-31",
      lines: [
        { label: "January consumption", units: "100", dueDate: "2026-01-31" },
        { label: "February consumption", units: "400", dueDate: "2026-02-28" },
        { label: "March consumption", units: "400", dueDate: "2026-03-31" },
      ],
    });
    expect(grid.map((line) => line.amount)).toEqual(["1000.0000", "4000.0000", "4000.0000"]);
    expect(grid.map((line) => line.units)).toEqual(["100", "400", "400"]);
    expect(sumExact(grid.map((line) => line.amount))).toBe("9000.0000");
  });
});

// -- the register service ------------------------------------------------------

describe("PHASE-068 W-320 — the register service (create + the ladder)", () => {
  it("THE AUTHORING ACT: the register row lands DRAFT + the generated grid PENDING, the completeness law proven at the floor", async () => {
    const { schedules, audit } = newServices();
    const result = await schedules.create(AUTHOR, {
      code: "ALLOC-2026-01",
      name: "the 2026 support contract deferral",
      description: "the billed amount recognized ratably over the coverage window",
      sourceDocType: "SERVICE_CONTRACT",
      sourceDocId: SOURCE_DOC_ID,
      scheduleKind: "DEFERRED_REVENUE",
      rule: "RATABLY_OVER_PERIODS",
      amount: "10000.0000",
      startDate: "2026-01-01",
      endDate: "2026-03-31",
      currencyCode: "SAR",
      debitAccountId: "68000000-0000-4000-8000-0000000000a1",
      creditAccountId: "68000000-0000-4000-8000-0000000000a2",
      lines: [],
    });
    expect(result.schedule.status).toBe("DRAFT");
    expect(insertScheduleMock).toHaveBeenCalledTimes(1);
    expect(insertLineMock).toHaveBeenCalledTimes(3);
    expect(result.lines.map((line) => line.status)).toEqual(["PENDING", "PENDING", "PENDING"]);
    expect(sumExact(result.lines.map((line) => line.amount ?? "0"))).toBe("10000.0000");
    expect(audit.record).toHaveBeenCalledTimes(1);
  });

  it("the register's uq (tenant, code) conflict refuses typed BEFORE the SQL", async () => {
    const { schedules } = newServices();
    findScheduleByCodeMock.mockResolvedValue(scheduleRow());
    await expect(
      schedules.create(AUTHOR, {
        code: "ALLOC-2026-01",
        name: "a duplicate",
        description: "the honest refusal",
        sourceDocType: "SERVICE_CONTRACT",
        sourceDocId: SOURCE_DOC_ID,
        scheduleKind: "DEFERRED_REVENUE",
        rule: "RATABLY_OVER_PERIODS",
        amount: "10000.0000",
        startDate: "2026-01-01",
        endDate: "2026-03-31",
        currencyCode: "SAR",
        debitAccountId: "68000000-0000-4000-8000-0000000000a1",
        creditAccountId: "68000000-0000-4000-8000-0000000000a2",
        lines: [],
      }),
    ).rejects.toThrow(/already exists in this tenant/);
    expect(insertScheduleMock).not.toHaveBeenCalled();
  });

  it("the authoring floors: a bad rule / kind / source type / degenerate account pair refuse typed with ZERO residue", async () => {
    const { schedules } = newServices();
    const base = {
      code: "ALLOC-2026-02",
      name: "the floors",
      description: "the honest refusals",
      sourceDocType: "SERVICE_CONTRACT",
      sourceDocId: SOURCE_DOC_ID,
      scheduleKind: "DEFERRED_REVENUE",
      amount: "10000.0000",
      startDate: "2026-01-01",
      endDate: "2026-03-31",
      currencyCode: "SAR",
      debitAccountId: "68000000-0000-4000-8000-0000000000a1",
      creditAccountId: "68000000-0000-4000-8000-0000000000a2",
      lines: [],
    };
    await expect(
      schedules.create(AUTHOR, { ...base, rule: "BY_VIBES" }),
    ).rejects.toThrow(ScheduleInputInvalidError);
    await expect(
      schedules.create(AUTHOR, { ...base, rule: "RATABLY_OVER_PERIODS", scheduleKind: "MAGIC" }),
    ).rejects.toThrow(ScheduleInputInvalidError);
    await expect(
      schedules.create(AUTHOR, { ...base, rule: "RATABLY_OVER_PERIODS", sourceDocType: "A_DREAM" }),
    ).rejects.toThrow(ScheduleInputInvalidError);
    const sameAccount = "68000000-0000-4000-8000-0000000000a1";
    await expect(
      schedules.create(AUTHOR, { ...base, rule: "RATABLY_OVER_PERIODS", creditAccountId: sameAccount }),
    ).rejects.toThrow(/degenerate/);
    expect(insertScheduleMock).not.toHaveBeenCalled();
  });

  it("THE ACTIVATION GATE: DRAFT → ACTIVE over a complete live grid; a non-DRAFT row refuses typed", async () => {
    const { schedules } = newServices();
    findScheduleByIdMock.mockResolvedValue(scheduleRow({ status: "DRAFT" }));
    listLinesMock.mockResolvedValue(ratablyLines());
    activateScheduleMock.mockResolvedValue(scheduleRow({ status: "ACTIVE" }));
    const activated = await schedules.activate(AUTHOR, SCHEDULE_ID);
    expect(activated.status).toBe("ACTIVE");
    expect(activateScheduleMock).toHaveBeenCalledWith(SCHEDULE_ID);

    findScheduleByIdMock.mockResolvedValue(scheduleRow({ status: "ACTIVE" }));
    await expect(schedules.activate(AUTHOR, SCHEDULE_ID)).rejects.toThrow(ScheduleStatusInvalidError);
  });

  it("THE RETIRED TERMINAL: an UPDATE never a delete (the store exposes no delete by construction — D-03)", async () => {
    const { schedules } = newServices();
    retireScheduleMock.mockResolvedValue(scheduleRow({ status: "RETIRED" }));
    const retired = await schedules.retire(AUTHOR, SCHEDULE_ID);
    expect(retired.status).toBe("RETIRED");
    expect(retireScheduleMock).toHaveBeenCalledTimes(1);
    // The D-03 floor is structural: the store plane exposes NO delete
    // function at all.
    expect(Object.keys(store).filter((key) => key.toLowerCase().includes("delete"))).toEqual([]);
    findScheduleByIdMock.mockResolvedValue(scheduleRow({ status: "COMPLETED" }));
    await expect(schedules.retire(AUTHOR, SCHEDULE_ID)).rejects.toThrow(ScheduleStatusInvalidError);
  });
});

// -- (iii) THE PERIOD-RUN + THE EXACTLY-ONCE LAW --------------------------------

describe("PHASE-068 W-320 (iii) — the period-run (BR-117, the exactly-once law)", () => {
  it("posts each due slice ONCE through the standing PostingService — THE D-04 MONOPOLY: the release shape DR the register's debit / CR its credit, the INV-013 source key on the LINE", async () => {
    const { runs, post } = newServices();
    listDuePendingSlicesMock.mockResolvedValue([
      { schedule: scheduleRow(), line: ratablyLines()[0]! },
      { schedule: scheduleRow({ id: "68000000-0000-4000-8000-0000000000s2", code: "ALLOC-2026-02" }), line: lineRow({ id: "68000000-0000-4000-8000-0000000000l9" }) },
    ]);
    markLinePostedMock.mockImplementation(async (input) => lineRow({ id: input.lineId, status: "POSTED", journalId: input.journalId, postedAt: "2026-12-21T00:00:00.000Z" }));
    listLinesMock.mockResolvedValue(
      ratablyLines().map((line, index) => (index === 0 ? { ...line, status: "POSTED" } : line)),
    );
    post.mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000101", idempotentReplay: false, status: "POSTED" });

    const result = await runs.runPeriod({ periodKey: "2026-01", actorId: AUTHOR });

    expect(result.posted).toHaveLength(2);
    expect(post).toHaveBeenCalledTimes(2);
    // THE RELEASE SHAPE: DR the register's debit account / CR its credit
    // account (the register's own routing — never a direct INSERT).
    const spec = post.mock.calls[0]![0] as Record<string, unknown>;
    expect(spec.source).toEqual({
      docType: "allocation_schedule",
      docId: LINE_1,
      operation: "release",
    });
    expect(spec.entryDate).toBe("2026-01-31");
    expect(spec.currency).toBe("SAR");
    const lines = spec.lines as Array<{ accountId: string; direction: string; amount: string }>;
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      accountId: "68000000-0000-4000-8000-0000000000a1",
      direction: "DEBIT",
      amount: "3333.3333",
    });
    expect(lines[1]).toMatchObject({
      accountId: "68000000-0000-4000-8000-0000000000a2",
      direction: "CREDIT",
      amount: "3333.3333",
    });
    // The POSTED flip + the journal link + the cursor advance.
    expect(markLinePostedMock).toHaveBeenCalledWith({ lineId: LINE_1, journalId: JOURNAL_ID });
    expect(stampScheduleProgressMock).toHaveBeenCalledWith({
      id: SCHEDULE_ID,
      periodKey: "2026-01",
      allLinesPosted: false,
    });
  });

  it("the replay at the selection plane is idempotent: an already-posted (schedule, period) pair is ABSENT from the PENDING scan", async () => {
    const { runs, post } = newServices();
    listDuePendingSlicesMock.mockResolvedValue([]);
    const result = await runs.runPeriod({ periodKey: "2026-01", actorId: AUTHOR });
    expect(result.posted).toHaveLength(0);
    expect(post).not.toHaveBeenCalled();
  });

  it("THE PER-SCHEDULE PERIOD ACT — the happy path posts the slice through the engine and flips the line", async () => {
    const { runs, post } = newServices();
    findLineByPeriodMock
      .mockResolvedValueOnce(ratablyLines()[0]!)
      .mockResolvedValue(
        lineRow({ status: "POSTED", journalId: JOURNAL_ID, postedAt: "2026-01-31T00:00:00.000Z" }),
      );
    markLinePostedMock.mockImplementation(async (input) =>
      lineRow({ id: input.lineId, status: "POSTED", journalId: input.journalId, postedAt: "2026-12-21T00:00:00.000Z" }),
    );
    listLinesMock.mockResolvedValue(ratablyLines().map((line, index) => (index === 0 ? { ...line, status: "POSTED" } : line)));
    post.mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000102", idempotentReplay: false, status: "POSTED" });
    findScheduleByIdMock.mockResolvedValue(scheduleRow({ status: "ACTIVE" }));

    const result = await runs.runSchedulePeriod(AUTHOR, SCHEDULE_ID, "2026-01");
    expect(post).toHaveBeenCalledTimes(1);
    expect(result.journalEntryId).toBe(JOURNAL_ID);
    expect(result.line.status).toBe("POSTED");
    expect(markLinePostedMock).toHaveBeenCalledWith({ lineId: LINE_1, journalId: JOURNAL_ID });
  });

  it("**THE BR-117 TYPED REPLAY REJECTION** — an already-POSTED (schedule, period) pair never re-posts: the typed refusal naming the standing journal, ZERO engine calls", async () => {
    const { runs, post } = newServices();
    findLineByPeriodMock.mockResolvedValue(
      lineRow({ status: "POSTED", journalId: JOURNAL_ID, postedAt: "2026-01-31T00:00:00.000Z" }),
    );
    await expect(runs.runSchedulePeriod(AUTHOR, SCHEDULE_ID, "2026-01")).rejects.toThrow(
      SchedulePeriodAlreadyPostedError,
    );
    expect(post).not.toHaveBeenCalled();
    expect(markLinePostedMock).not.toHaveBeenCalled();

    // A REVERSED slice is equally posted (the pair stands) — the same
    // typed refusal.
    findLineByPeriodMock.mockResolvedValue(
      lineRow({
        status: "REVERSED",
        journalId: JOURNAL_ID,
        reversalJournalId: "68000000-0000-4000-8000-0000000000j2",
        postedAt: "2026-01-31T00:00:00.000Z",
      }),
    );
    await expect(runs.runSchedulePeriod(AUTHOR, SCHEDULE_ID, "2026-01")).rejects.toThrow(
      SchedulePeriodAlreadyPostedError,
    );
    expect(post).not.toHaveBeenCalled();
  });

  it("**THE CONCURRENT DOUBLE-FIRE → THE GRACEFUL SKIP** — the guarded UPDATE's raced loss records the skip, never re-throws, never a second journal", async () => {
    const { runs, post } = newServices();
    listDuePendingSlicesMock.mockResolvedValue([{ schedule: scheduleRow(), line: ratablyLines()[0]! }]);
    post.mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000103", idempotentReplay: true, status: "POSTED" });
    // The sibling run won the guarded flip — markLinePosted matches
    // nothing (the row is no longer PENDING).
    markLinePostedMock.mockResolvedValue(undefined);

    const result = await runs.runPeriod({ periodKey: "2026-01", actorId: AUTHOR });
    expect(result.posted).toHaveLength(0);
    expect(result.skippedDuplicate).toHaveLength(1);
    expect(result.skippedDuplicate[0]!.lineId).toBe(LINE_1);
    expect(post).toHaveBeenCalledTimes(1); // the engine's own INV-013 convergence — ONE journal for the pair
    expect(stampScheduleProgressMock).not.toHaveBeenCalled();
  });

  it("PENDING lines only: a non-ACTIVE schedule refuses the per-schedule act typed; a period outside the grid refuses typed (never a fabricated slice)", async () => {
    const { runs, post } = newServices();
    findScheduleByIdMock.mockResolvedValue(scheduleRow({ status: "COMPLETED" }));
    await expect(runs.runSchedulePeriod(AUTHOR, SCHEDULE_ID, "2026-01")).rejects.toThrow(
      ScheduleStatusInvalidError,
    );
    expect(post).not.toHaveBeenCalled();

    findScheduleByIdMock.mockResolvedValue(scheduleRow({ status: "ACTIVE" }));
    findLineByPeriodMock.mockResolvedValue(undefined);
    await expect(runs.runSchedulePeriod(AUTHOR, SCHEDULE_ID, "2030-12")).rejects.toThrow(
      ScheduleInputInvalidError,
    );
    expect(post).not.toHaveBeenCalled();
  });

  it("the honest not-found: an unknown schedule is the 404-shaped typed refusal (A7 parity)", async () => {
    const { runs } = newServices();
    findScheduleByIdMock.mockResolvedValue(undefined);
    await expect(runs.runSchedulePeriod(AUTHOR, SCHEDULE_ID, "2026-01")).rejects.toThrow(
      ScheduleNotFoundError,
    );
  });

  it("THE BASE-CURRENCY LAW: a foreign-currency schedule refuses typed — never a guessed rate; a zero slice never posts a journal", async () => {
    const { runs, post } = newServices();
    const foreign = scheduleRow({ currencyCode: "USD" });
    listDuePendingSlicesMock.mockResolvedValue([{ schedule: foreign, line: ratablyLines()[0]! }]);
    const result = await runs.runPeriod({ periodKey: "2026-01", actorId: AUTHOR });
    expect(result.posted).toHaveLength(0);
    expect(result.errors).toHaveLength(1);
    expect(post).not.toHaveBeenCalled();

    // A zero slice is listed, never posted (the INVALID_AMOUNT class).
    listDuePendingSlicesMock.mockResolvedValue([
      { schedule: scheduleRow(), line: lineRow({ amount: "0.0000" }) },
    ]);
    const zero = await runs.runPeriod({ periodKey: "2026-01", actorId: AUTHOR });
    expect(zero.zeroSlices).toHaveLength(1);
    expect(post).not.toHaveBeenCalled();
  });
});

// -- (iv) THE AMENDMENT (BR-118 — future-only, the immutable posted grid) --------

describe("PHASE-068 W-320 (iv) — the amendment (BR-118, D-05)", () => {
  function postedFixture() {
    const lines = ratablyLines();
    lines[0] = { ...lines[0]!, status: "POSTED", journalId: JOURNAL_ID, postedAt: "2026-01-31T00:00:00.000Z" };
    return lines;
  }

  it("re-grids the UNPOSTED TAIL from the effective period — the posted history stays immutable (the posted row never touched)", async () => {
    const { amendments } = newServices();
    findScheduleByIdMock.mockResolvedValue(scheduleRow({ postedThrough: "2026-01" }));
    listLinesMock.mockResolvedValue(postedFixture());
    updatePendingLineMock.mockImplementation(async (lineId, values) =>
      lineRow({
        id: lineId,
        periodKey: lineId === LINE_3 ? "2026-03" : "2026-02",
        periodStart: lineId === LINE_3 ? "2026-03-01" : "2026-02-01",
        periodEnd: lineId === LINE_3 ? "2026-03-31" : "2026-02-28",
        sequence: lineId === LINE_3 ? 3 : 2,
        amount: values.amount,
        status: "PENDING",
      }),
    );

    const result = await amendments.amend(AUTHOR, SCHEDULE_ID, {
      effectivePeriod: "2026-02",
      amount: "13000.0000",
    });

    // The posted slice 3,333.3333 stays; the remaining 9,666.6667
    // splits ratably over the two tail periods — 9,666.6667 ÷ 2 rounds
    // to 4,833.3334 (HALF_UP), so the residue lands on the LAST row:
    // 4,833.3334 + 4,833.3333.
    expect(updatePendingLineMock).toHaveBeenCalledTimes(2);
    const touchedIds = updatePendingLineMock.mock.calls.map((call) => call[0]);
    expect(touchedIds).toEqual([LINE_2, LINE_3]);
    expect(touchedIds).not.toContain(LINE_1);
    const amounts = updatePendingLineMock.mock.calls.map((call) => call[1].amount);
    expect(amounts).toEqual(["4833.3334", "4833.3333"]);
    // Σ tail + Σ posted = the amended amount EXACTLY.
    const postedTotal = "3333.3333";
    expect(sumExact([postedTotal, ...amounts])).toBe("13000.0000");
    expect(result.amendedPeriods).toEqual(["2026-02", "2026-03"]);
  });

  it("**THE BR-118 PAST-PERIOD REJECTION** — an effective period at/inside the posted history refuses typed with ZERO residue (no row moves)", async () => {
    const { amendments } = newServices();
    findScheduleByIdMock.mockResolvedValue(scheduleRow({ postedThrough: "2026-01" }));
    listLinesMock.mockResolvedValue(postedFixture());
    await expect(
      amendments.amend(AUTHOR, SCHEDULE_ID, { effectivePeriod: "2026-01" }),
    ).rejects.toThrow(AmendmentAffectsPostedPeriodError);
    await expect(
      amendments.amend(AUTHOR, SCHEDULE_ID, { effectivePeriod: "2025-12" }),
    ).rejects.toThrow(AmendmentAffectsPostedPeriodError);
    expect(updatePendingLineMock).not.toHaveBeenCalled();
  });

  it("the raced amendment: a tail row that is no longer PENDING (a racing period-run won it) surfaces the BR-118 typed refusal — never a posted rewrite", async () => {
    const { amendments } = newServices();
    findScheduleByIdMock.mockResolvedValue(scheduleRow({ postedThrough: "2026-01" }));
    listLinesMock.mockResolvedValue(postedFixture());
    // The guarded UPDATE matches nothing — the row posted mid-flight.
    updatePendingLineMock.mockResolvedValue(undefined);
    await expect(
      amendments.amend(AUTHOR, SCHEDULE_ID, { effectivePeriod: "2026-02" }),
    ).rejects.toThrow(AmendmentAffectsPostedPeriodError);
  });

  it("the weighted amendment covers the tail periods EXACTLY — a foreign or uncovered period is the completeness refusal", async () => {
    const { amendments } = newServices();
    findScheduleByIdMock.mockResolvedValue(
      scheduleRow({ rule: "BY_MILESTONES", postedThrough: "2026-01" }),
    );
    listLinesMock.mockResolvedValue(postedFixture());
    await expect(
      amendments.amend(AUTHOR, SCHEDULE_ID, {
        effectivePeriod: "2026-02",
        rule: "BY_MILESTONES",
        lines: [
          { label: "the only milestone", weight: "1", dueDate: "2026-02-28" },
        ],
      }),
    ).rejects.toThrow(ScheduleGridIncompleteError);
    expect(updatePendingLineMock).not.toHaveBeenCalled();
  });

  it("the amendment's own amount floor: an amended amount fully covered by the posted slices refuses typed (the tail never strands)", async () => {
    const { amendments } = newServices();
    findScheduleByIdMock.mockResolvedValue(scheduleRow({ postedThrough: "2026-01" }));
    listLinesMock.mockResolvedValue(postedFixture());
    await expect(
      amendments.amend(AUTHOR, SCHEDULE_ID, { effectivePeriod: "2026-02", amount: "3000.0000" }),
    ).rejects.toThrow(ScheduleGridIncompleteError);
    expect(updatePendingLineMock).not.toHaveBeenCalled();
  });

  it("the amendment posts NOTHING itself (D-04 — the structural proof: the service carries no posting seam) and refuses a terminal register", async () => {
    const { amendments } = newServices();
    // D-04 structural: no PostingService dependency exists on the
    // amendment surface — the amendment computes, it never posts.
    expect(Object.keys(amendments)).not.toContain("posting");
    findScheduleByIdMock.mockResolvedValue(scheduleRow({ status: "COMPLETED" }));
    await expect(
      amendments.amend(AUTHOR, SCHEDULE_ID, { effectivePeriod: "2026-02" }),
    ).rejects.toThrow(ScheduleStatusInvalidError);
  });
});

// -- (v) THE ROUTE REGISTRATION + THE STANDING COUNT PIN ------------------------

describe("PHASE-068 W-320 (v) — the route registration + the standing count pin", () => {
  it("the nine rows ride the 0270-seeded keys split by the surface's own plane (matrix §3.44)", () => {
    const rows = ROUTE_PERMISSIONS.filter((rule) =>
      rule.path.startsWith("/api/v1/accounting/allocation-"),
    );
    expect(rows).toHaveLength(9);
    const byPath = new Map(rows.map((row) => [`${row.method} ${row.path}`, row.permission]));
    expect(byPath.get("POST /api/v1/accounting/allocation-schedules")).toBe("accounting.schedules.manage");
    expect(byPath.get("GET /api/v1/accounting/allocation-schedules")).toBe("accounting.allocation.read");
    expect(byPath.get("GET /api/v1/accounting/allocation-schedules/:id")).toBe("accounting.allocation.read");
    expect(byPath.get("GET /api/v1/accounting/allocation-schedules/:id/progress")).toBe("accounting.allocation.read");
    expect(byPath.get("POST /api/v1/accounting/allocation-schedules/:id/activate")).toBe("accounting.schedules.manage");
    expect(byPath.get("POST /api/v1/accounting/allocation-schedules/:id/retire")).toBe("accounting.schedules.manage");
    expect(byPath.get("POST /api/v1/accounting/allocation-schedules/:id/amend")).toBe("accounting.schedules.manage");
    expect(byPath.get("POST /api/v1/accounting/allocation-schedules/:id/run")).toBe("accounting.schedules.post");
    expect(byPath.get("POST /api/v1/accounting/allocation-runs")).toBe("accounting.schedules.post");
  });

  it("ROUTE_PERMISSIONS 1,982 (this wave's band)", () => {
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights — Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue, D-04 — the act computes and never posts] on accounting.schedules.manage + GET /api/v1/accounting/revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /api/v1/accounting/revenue-recognition/:id — THE FIVE-STEP READ with the D-15 048 progress-certificate reconciliation hook [the L2-15 output-method consistency, parallel-safe] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD: the deferred balance Σ scheduled − Σ released + the released-to-date + the remaining grid, the tie Σ released + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law]; the §2.2 liability balance report's + the W-330 board's + the W-331 deferred-prepaid-balances contract's own data plane, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route; the posting routing CR deferred-liability through the standing engine, D-04) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (THE AUTHORING ACT [the register row + the generated period grid — the completeness law Σ grid = amount EXACTLY] + THE SCHEDULE BOARD + the row read + the folded progress read on accounting.allocation.read · THE ACTIVATION GATE + THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + THE FUTURE-ONLY AMENDMENT [BR-118/D-05 — the effective period strictly after the posted-through cursor; the posted grid immutable; the amendment posts nothing itself] on accounting.schedules.manage · THE PER-SCHEDULE PERIOD ACT [the release slice through the standing PostingService, D-04; the replay the BR-117 typed rejection] + THE PERIOD-RUN TRIGGER [the tenant + period sweep, each due slice exactly once, the concurrent double-fire the graceful skip] on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-067 (W-311 — T-10, dated 2026-12-20): 1,963 → 1,973 — the XBRL family's ten routes — re-anchored in the SAME increment that adds the rows
  });
});
