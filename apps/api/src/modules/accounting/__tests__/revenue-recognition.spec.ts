import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-068 (W-322 — T-04, CR-44) · `revenue-recognition` — THE IFRS-15
 * FIVE-STEP OPERATIONAL LAYER's unit battery (the unit law: no DB, no
 * Nest container — the allocation-schedule.spec precedent: the store
 * planes + the base-currency reader + the ambient-tenant probe + the
 * contract-existence probe faked, the services constructed direct with
 * the audit + posting mocks):
 *
 * - (i) **THE FIVE-STEP AUTHORING** — step 1 the contract (the source
 *   link floored REAL — the typed not-found) · step 2 the obligations
 *   (the obligation-labeled grid lines; the over-time window itself on
 *   the ratably rule) · step 3 the transaction price · step 4 the
 *   allocation (the weights — Σ the slices = the price EXACTLY, the
 *   residue law, the incompleteness typed rejection) · step 5 the
 *   recognition (the act computes and NEVER posts) · the account pair
 *   (the contract-asset/unearned clearing position DR / revenue CR —
 *   the purpose resolution fail-closed) · the base-currency law;
 * - (ii) **THE RECOGNITION ENTRY SHAPE** — the standing period-run
 *   posts the slice DR the contract position / CR revenue through the
 *   PostingService mock (the W-320 pattern — D-04, never a new posting
 *   path): the over-time slice AND the milestone slice (the §6.3
 *   criterion «milestone and over-time schedules recognize per rule»)
 *   + the BR-117 replay refusal at the recognition kind;
 * - (iii) **THE PINNED AMENDMENT TEST** (the §6.3 criterion «amendments
 *   shift future slices only — posted history immutable»): a posted
 *   slice shifts NOTHING; the future slices re-grid; Σ tail + Σ posted
 *   = the amended price EXACTLY; the BR-118 past-period refusal with
 *   zero residue;
 * - (iv) **THE D-15 048 INTERFACE HOOK** — the progress-certificate
 *   input contract (the interface's presence/shape) + the output-method
 *   consistency: a tie renders the reconciled view, a disagreement the
 *   typed refusal naming BOTH figures, the shape/identity floors, and
 *   the parallel-safe default (no certificate → the schedule's own
 *   grid stands);
 * - (v) **THE BOARD + THE ROUTE REGISTRATION** — the kind-filtered
 *   recognition board fold + the three rows on the 0270-seeded keys +
 *   the standing count pin re-anchored in the SAME increment.
 */

// The mocked store planes (the allocation-schedule.spec shape): every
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

// The step-1 contract probe (the sales-store existence check — faked
// to the fixture contract; the ic-trade-service cross-module precedent).
vi.mock("../../sales/infrastructure/sales.store", () => ({
  findContractExists: vi.fn(),
}));

// The purpose-resolution plane (the revenue CR side's fail-closed
// default — SERVICE_REVENUE).
vi.mock("../infrastructure/accounting.store", () => ({
  findActivePurpose: vi.fn(),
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
import * as salesStore from "../../sales/infrastructure/sales.store";
import * as accountingStore from "../infrastructure/accounting.store";
import { AllocationScheduleService } from "../application/allocation-schedule-service";
import { AllocationAmendmentService } from "../application/allocation-amendment-service";
import { AllocationPeriodRunService } from "../application/allocation-period-run-service";
import {
  RevenueRecognitionService,
  reconcileProgressCertificate,
  type RecognitionProgressCertificate,
} from "../application/revenue-recognition-service";
import { sumExact } from "../domain/allocation/allocation-grid";
import {
  AmendmentAffectsPostedPeriodError,
  ProgressCertificateMismatchError,
  RecognitionContractNotFoundError,
  ScheduleGridIncompleteError,
  ScheduleInputInvalidError,
  SchedulePeriodAlreadyPostedError,
  ScheduleStatusInvalidError,
} from "../domain/allocation/allocation-errors";
import { PostingError } from "../domain/posting-engine/posting-errors";
import type {
  AllocationScheduleLineRow,
  AllocationScheduleRow,
} from "../infrastructure/allocation.store";

const AUTHOR = "68000000-0000-4000-8000-0000000000aa";
const CONTRACT_ID = "68000000-0000-4000-8000-0000000000k1";
const SCHEDULE_ID = "68000000-0000-4000-8000-0000000000s1";
const LINE_1 = "68000000-0000-4000-8000-0000000000l1";
const LINE_2 = "68000000-0000-4000-8000-0000000000l2";
const LINE_3 = "68000000-0000-4000-8000-0000000000l3";
const LINE_4 = "68000000-0000-4000-8000-0000000000l4";
const CONTRACT_ASSET_ACCOUNT = "68000000-0000-4000-8000-0000000000a1";
const REVENUE_ACCOUNT = "68000000-0000-4000-8000-0000000000a2";
const JOURNAL_ID = "68000000-0000-4000-8000-0000000000j1";

const insertScheduleMock = vi.mocked(store.insertSchedule);
const findScheduleByIdMock = vi.mocked(store.findScheduleById);
const findScheduleByCodeMock = vi.mocked(store.findScheduleByCode);
const listSchedulesMock = vi.mocked(store.listSchedules);
const listLinesMock = vi.mocked(store.listLines);
const findLineByPeriodMock = vi.mocked(store.findLineByPeriod);
const insertLineMock = vi.mocked(store.insertLine);
const stampScheduleProgressMock = vi.mocked(store.stampScheduleProgress);
const updatePendingLineMock = vi.mocked(store.updatePendingLine);
const markLinePostedMock = vi.mocked(store.markLinePosted);
const listDuePendingSlicesMock = vi.mocked(store.listDuePendingSlices);
const findContractExistsMock = vi.mocked(salesStore.findContractExists);
const findPurposeMock = vi.mocked(accountingStore.findActivePurpose);

/** One REVENUE_RECOGNITION register row (the 0267 shape — kind
 * REVENUE_RECOGNITION, source SERVICE_CONTRACT, the contract-position
 * → revenue account pair). */
function scheduleRow(overrides?: Partial<AllocationScheduleRow>): AllocationScheduleRow {
  return {
    id: SCHEDULE_ID,
    code: "REC-2026-01",
    name: "the annual platform support recognition",
    nameAr: "اعتراف إيراد دعم المنصة السنوي",
    description: "the transaction price recognized over the service window",
    sourceDocType: "SERVICE_CONTRACT",
    sourceDocId: CONTRACT_ID,
    scheduleKind: "REVENUE_RECOGNITION",
    rule: "RATABLY_OVER_PERIODS",
    amount: "10000.0000",
    startDate: "2026-01-01",
    endDate: "2026-03-31",
    currencyCode: "SAR",
    debitAccountId: CONTRACT_ASSET_ACCOUNT,
    creditAccountId: REVENUE_ACCOUNT,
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

/** The three-month over-time grid (10,000 ratably — the residue law:
 * 3,333.3333 + 3,333.3333 + 3,333.3334). */
function ratablyLines3(): AllocationScheduleLineRow[] {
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

/** The four-month over-time grid (10,000 over 4 × 2,500 — the 048 tie
 * fixture: one posted slice = exactly 0.25 measured progress). */
function overTimeLines4(): AllocationScheduleLineRow[] {
  const keys: [string, string, string][] = [
    ["2026-01", "2026-01-01", "2026-01-31"],
    ["2026-02", "2026-02-01", "2026-02-28"],
    ["2026-03", "2026-03-01", "2026-03-31"],
    ["2026-04", "2026-04-01", "2026-04-30"],
  ];
  return keys.map(([periodKey, periodStart, periodEnd], index) =>
    lineRow({
      id: [LINE_1, LINE_2, LINE_3, LINE_4][index]!,
      periodKey,
      periodStart,
      periodEnd,
      sequence: index + 1,
      amount: "2500.0000",
    }),
  );
}

/** The three-obligation milestone grid (12,000 by explicit weights
 * 50/30/20 → 6,000 + 3,600 + 2,400 — the obligation labels ride the
 * lines). */
function milestoneLines(): AllocationScheduleLineRow[] {
  return [
    lineRow({ amount: "6000.0000", weight: "50", label: "the contract signed", labelAr: "توقيع العقد", sequence: 1 }),
    lineRow({
      id: LINE_2, periodKey: "2026-02", periodStart: "2026-02-01", periodEnd: "2026-02-28",
      sequence: 2, amount: "3600.0000", weight: "30", label: "the platform live", labelAr: "إطلاق المنصة",
    }),
    lineRow({
      id: LINE_3, periodKey: "2026-03", periodStart: "2026-03-01", periodEnd: "2026-03-31",
      sequence: 3, amount: "2400.0000", weight: "20", label: "the support handover", labelAr: "تسليم الدعم",
    }),
  ];
}

/** The five-step authoring input factory (the over-time default). */
function authorInput(overrides?: Partial<Parameters<RevenueRecognitionService["author"]>[1]>) {
  return {
    code: "REC-2026-01",
    name: "the annual platform support recognition",
    nameAr: "اعتراف إيراد دعم المنصة السنوي",
    description: "the transaction price recognized over the service window",
    contractId: CONTRACT_ID,
    rule: "RATABLY_OVER_PERIODS",
    transactionPrice: "10000.0000",
    obligations: [],
    startDate: "2026-01-01",
    endDate: "2026-03-31",
    currencyCode: "SAR",
    contractAssetAccountId: CONTRACT_ASSET_ACCOUNT,
    ...overrides,
  };
}

/** The fresh services with the audit + posting mocks (the direct-
 * construction shape — the recognition service rides the REAL standing
 * AllocationScheduleService over the mocked store plane: never a
 * second authoring path). */
function newServices() {
  const audit = { record: vi.fn() };
  const post = vi.fn();
  const posting = { post };
  const schedules = new AllocationScheduleService(audit as never);
  return {
    audit,
    post,
    schedules,
    recognition: new RevenueRecognitionService(schedules),
    amendments: new AllocationAmendmentService(audit as never),
    runs: new AllocationPeriodRunService(audit as never, posting as never),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  insertLineMock.mockImplementation(async (input) =>
    lineRow({
      id: [LINE_1, LINE_2, LINE_3, LINE_4][input.sequence - 1] ?? LINE_1,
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
      debitAccountId: input.debitAccountId,
      creditAccountId: input.creditAccountId,
      status: "DRAFT",
      postedThrough: null,
    }),
  );
  findScheduleByCodeMock.mockResolvedValue(undefined);
  findScheduleByIdMock.mockResolvedValue(scheduleRow());
  findContractExistsMock.mockResolvedValue(true);
  findPurposeMock.mockImplementation(async (purposeKey: string) =>
    purposeKey === "SERVICE_REVENUE"
      ? { id: "p1", purposeKey, accountId: REVENUE_ACCOUNT, activeFrom: "2026-01-01", activeTo: null }
      : undefined,
  );
});

// -- (i) THE FIVE-STEP AUTHORING -------------------------------------------------

describe("PHASE-068 W-322 (i) — the five-step authoring act", () => {
  it("THE OVER-TIME PATH: one REVENUE_RECOGNITION schedule over the real contract through the STANDING create (never a second authoring path) — the ratably grid, the residue law, the contract-position → revenue pair", async () => {
    const { recognition } = newServices();
    const result = await recognition.author(AUTHOR, authorInput());
    expect(insertScheduleMock).toHaveBeenCalledTimes(1);
    const register = insertScheduleMock.mock.calls[0]![0];
    expect(register.scheduleKind).toBe("REVENUE_RECOGNITION");
    expect(register.sourceDocType).toBe("SERVICE_CONTRACT");
    expect(register.sourceDocId).toBe(CONTRACT_ID);
    expect(register.amount).toBe("10000.0000");
    expect(register.debitAccountId).toBe(CONTRACT_ASSET_ACCOUNT);
    expect(register.creditAccountId).toBe(REVENUE_ACCOUNT); // the SERVICE_REVENUE default purpose
    expect(register.rule).toBe("RATABLY_OVER_PERIODS");
    expect(result.schedule.status).toBe("DRAFT");
    // The ratably grid — Σ EXACTLY, the LAST slice absorbs the residue.
    expect(result.lines.map((line) => line.amount)).toEqual(["3333.3333", "3333.3333", "3333.3334"]);
    expect(result.lines.map((line) => line.status)).toEqual(["PENDING", "PENDING", "PENDING"]);
    expect(sumExact(result.lines.map((line) => line.amount ?? "0"))).toBe("10000.0000");
    // THE STEP-2 VIEW: the over-time window IS the single obligation.
    expect(result.obligations).toHaveLength(1);
    expect(result.obligations[0]!.weight).toBe("1");
    expect(result.obligations[0]!.duePeriod).toBeNull();
    expect(result.obligations[0]!.allocatedAmount).toBe("10000.0000");
    // THE STEP-5 LAW: the act computes and NEVER posts (no posting seam).
    expect(Object.keys(recognition)).not.toContain("posting");
  });

  it("THE MILESTONE PATH: the obligation-labeled lines allocate the price across the obligations — the explicit weights, Σ = the price EXACTLY (the completeness law at the allocation plane)", async () => {
    const { recognition } = newServices();
    const result = await recognition.author(
      AUTHOR,
      authorInput({
        code: "REC-2026-02",
        rule: "BY_MILESTONES",
        transactionPrice: "12000.0000",
        obligations: [
          { label: "the contract signed", labelAr: "توقيع العقد", weight: "50", dueDate: "2026-01-31" },
          { label: "the platform live", labelAr: "إطلاق المنصة", weight: "30", dueDate: "2026-02-28" },
          { label: "the support handover", labelAr: "تسليم الدعم", weight: "20", dueDate: "2026-03-31" },
        ],
      }),
    );
    expect(insertLineMock).toHaveBeenCalledTimes(3);
    // STEP 2 + STEP 4 — the obligations are the labeled grid lines and
    // the weights carry the allocation.
    expect(result.obligations.map((obligation) => obligation.allocatedAmount)).toEqual([
      "6000.0000",
      "3600.0000",
      "2400.0000",
    ]);
    expect(result.obligations.map((obligation) => obligation.label)).toEqual([
      "the contract signed",
      "the platform live",
      "the support handover",
    ]);
    expect(result.obligations.map((obligation) => obligation.weight)).toEqual(["50", "30", "20"]);
    expect(result.obligations.map((obligation) => obligation.duePeriod)).toEqual([
      "2026-01",
      "2026-02",
      "2026-03",
    ]);
    // THE COMPLETENESS LAW: Σ the allocation = the transaction price EXACTLY.
    expect(sumExact(result.obligations.map((obligation) => obligation.allocatedAmount))).toBe("12000.0000");
  });

  it("THE DELIVERABLES PATH + THE RESIDUE LAW: weights 1/1/1 over 1,000 → the LAST obligation absorbs the residue (Σ EXACTLY)", async () => {
    const { recognition } = newServices();
    const result = await recognition.author(
      AUTHOR,
      authorInput({
        code: "REC-2026-03",
        rule: "BY_DELIVERABLES",
        transactionPrice: "1000.0000",
        obligations: [
          { label: "the discovery report", weight: "1", dueDate: "2026-01-31" },
          { label: "the build handover", weight: "1", dueDate: "2026-02-28" },
          { label: "the acceptance", weight: "1", dueDate: "2026-03-31" },
        ],
      }),
    );
    expect(result.obligations.map((obligation) => obligation.allocatedAmount)).toEqual([
      "333.3333",
      "333.3333",
      "333.3334",
    ]);
    expect(sumExact(result.obligations.map((obligation) => obligation.allocatedAmount))).toBe("1000.0000");
  });

  it("THE INCOMPLETENESS TYPED REJECTION + THE OBLIGATION FLOORS: no obligations → SCHEDULE_GRID_INCOMPLETE; a missing weight / a missing due date / a zero weight → the typed input refusal — ZERO authoring residue", async () => {
    const { recognition } = newServices();
    const base = authorInput({ code: "REC-2026-04", rule: "BY_MILESTONES", transactionPrice: "12000.0000" });
    await expect(
      recognition.author(AUTHOR, { ...base, obligations: [] }),
    ).rejects.toThrow(ScheduleGridIncompleteError);
    await expect(
      recognition.author(AUTHOR, {
        ...base,
        obligations: [{ label: "the only milestone", dueDate: "2026-01-31" }],
      }),
    ).rejects.toThrow(/allocation weight/);
    await expect(
      recognition.author(AUTHOR, {
        ...base,
        obligations: [{ label: "the only milestone", weight: "100" }],
      }),
    ).rejects.toThrow(/due date/);
    await expect(
      recognition.author(AUTHOR, {
        ...base,
        obligations: [{ label: "the only milestone", weight: "0", dueDate: "2026-01-31" }],
      }),
    ).rejects.toThrow(/weight must be > 0/);
    expect(insertScheduleMock).not.toHaveBeenCalled();
  });

  it("THE STEP-1 CONTRACT FLOOR: an unknown/foreign contract refuses typed (A7 parity) — the recognition never authors over a contract this tenant cannot see", async () => {
    const { recognition } = newServices();
    findContractExistsMock.mockResolvedValue(false);
    await expect(
      recognition.author(AUTHOR, authorInput({ contractId: "68000000-0000-4000-8000-0deadbeef01" })),
    ).rejects.toThrow(RecognitionContractNotFoundError);
    expect(insertScheduleMock).not.toHaveBeenCalled();
  });

  it("THE THREE-PATTERN LADDER: STRAIGHT_LINE_UNITS refuses typed (the prepaid amortization pattern, not a recognition pattern); an over-time act with obligation labels refuses (the window IS the single obligation — sibling obligations author sibling schedules)", async () => {
    const { recognition } = newServices();
    await expect(
      recognition.author(AUTHOR, authorInput({ rule: "STRAIGHT_LINE_UNITS" })),
    ).rejects.toThrow(/not a recognition pattern/);
    await expect(
      recognition.author(
        AUTHOR,
        authorInput({
          rule: "RATABLY_OVER_PERIODS",
          obligations: [{ label: "a slice of the window", weight: "50", dueDate: "2026-01-31" }],
        }),
      ),
    ).rejects.toThrow(/over-time .RATABLY_OVER_PERIODS. schedule carries the satisfaction window itself/);
    expect(insertScheduleMock).not.toHaveBeenCalled();
  });

  it("THE BASE-CURRENCY LAW: a foreign-currency transaction price refuses typed at authoring — the slices post at the tenant's base, never a guessed rate", async () => {
    const { recognition } = newServices();
    await expect(
      recognition.author(AUTHOR, authorInput({ currencyCode: "USD" })),
    ).rejects.toThrow(/base currency/);
    expect(insertScheduleMock).not.toHaveBeenCalled();
  });

  it("THE ACCOUNT FLOORS: the degenerate pair refuses (the register's own floor); the revenue purpose resolves fail-closed (PURPOSE_NOT_MAPPED); an explicit revenue account bypasses the purpose; a foreign purpose refuses typed", async () => {
    const { recognition } = newServices();
    // The degenerate pair — the contract position and the revenue
    // account must differ (0267's own ck).
    await expect(
      recognition.author(AUTHOR, authorInput({ revenueAccountId: CONTRACT_ASSET_ACCOUNT })),
    ).rejects.toThrow(/degenerate/);
    // The fail-closed purpose resolution (SERVICE_REVENUE unmapped).
    findPurposeMock.mockResolvedValue(undefined);
    await expect(recognition.author(AUTHOR, authorInput())).rejects.toThrow(PostingError);
    expect(insertScheduleMock).not.toHaveBeenCalled();
    // An explicit revenue account wins over the purpose.
    findPurposeMock.mockClear();
    const explicit = await recognition.author(
      AUTHOR,
      authorInput({ revenueAccountId: "68000000-0000-4000-8000-0000000000a9" }),
    );
    expect(explicit.schedule.creditAccountId).toBe("68000000-0000-4000-8000-0000000000a9");
    // A foreign purpose refuses typed.
    await expect(
      recognition.author(
        AUTHOR,
        authorInput({ revenuePurpose: "MYSTERY_REVENUE", revenueAccountId: undefined }),
      ),
    ).rejects.toThrow(ScheduleInputInvalidError);
  });
});

// -- (ii) THE RECOGNITION ENTRY SHAPE (the §6.3 criterion: per rule) ----------------

describe("PHASE-068 W-322 (ii) — the recognition entry shape (D-04: the standing engine, never a new posting path)", () => {
  it("THE OVER-TIME SLICE: the standing period-run posts DR the contract position / CR revenue — the INV-013 source key on the LINE, the entry date the period end", async () => {
    const { runs, post } = newServices();
    listDuePendingSlicesMock.mockResolvedValue([{ schedule: scheduleRow(), line: ratablyLines3()[0]! }]);
    markLinePostedMock.mockImplementation(async (input) =>
      lineRow({ id: input.lineId, status: "POSTED", journalId: input.journalId, postedAt: "2026-12-21T00:00:00.000Z" }),
    );
    listLinesMock.mockResolvedValue(
      ratablyLines3().map((line, index) => (index === 0 ? { ...line, status: "POSTED" } : line)),
    );
    post.mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000201", idempotentReplay: false, status: "POSTED" });

    const result = await runs.runPeriod({ periodKey: "2026-01", actorId: AUTHOR });
    expect(result.posted).toHaveLength(1);
    const spec = post.mock.calls[0]![0] as Record<string, unknown>;
    expect(spec.source).toEqual({ docType: "allocation_schedule", docId: LINE_1, operation: "release" });
    expect(spec.entryDate).toBe("2026-01-31");
    expect(spec.currency).toBe("SAR");
    const lines = spec.lines as Array<{ accountId: string; direction: string; amount: string }>;
    expect(lines).toHaveLength(2);
    // THE RECOGNITION ENTRY SHAPE: DR the contract-asset/unearned
    // clearing position / CR revenue.
    expect(lines[0]).toMatchObject({
      accountId: CONTRACT_ASSET_ACCOUNT,
      direction: "DEBIT",
      amount: "3333.3333",
    });
    expect(lines[1]).toMatchObject({
      accountId: REVENUE_ACCOUNT,
      direction: "CREDIT",
      amount: "3333.3333",
    });
    expect(markLinePostedMock).toHaveBeenCalledWith({ lineId: LINE_1, journalId: JOURNAL_ID });
    expect(stampScheduleProgressMock).toHaveBeenCalledWith({
      id: SCHEDULE_ID,
      periodKey: "2026-01",
      allLinesPosted: false,
    });
  });

  it("THE MILESTONE SLICE: a BY_MILESTONES schedule's due obligation posts the same recognition shape at its explicit weight (the §6.3 criterion — milestone schedules recognize per rule)", async () => {
    const { runs, post } = newServices();
    listDuePendingSlicesMock.mockResolvedValue([
      {
        schedule: scheduleRow({ rule: "BY_MILESTONES", amount: "12000.0000" }),
        line: milestoneLines()[1]!,
      },
    ]);
    markLinePostedMock.mockImplementation(async (input) =>
      lineRow({ id: input.lineId, status: "POSTED", journalId: input.journalId, postedAt: "2026-12-21T00:00:00.000Z" }),
    );
    listLinesMock.mockResolvedValue(
      milestoneLines().map((line, index) => (index === 1 ? { ...line, status: "POSTED" } : line)),
    );
    post.mockResolvedValue({ journalEntryId: JOURNAL_ID, entryNo: "JE-2026-000202", idempotentReplay: false, status: "POSTED" });

    const result = await runs.runPeriod({ periodKey: "2026-02", actorId: AUTHOR });
    expect(result.posted).toHaveLength(1);
    expect(result.posted[0]!.amount).toBe("3600.0000");
    const spec = post.mock.calls[0]![0] as { lines: Array<{ accountId: string; direction: string; amount: string }> };
    expect(spec.lines[0]).toMatchObject({
      accountId: CONTRACT_ASSET_ACCOUNT,
      direction: "DEBIT",
      amount: "3600.0000",
    });
    expect(spec.lines[1]).toMatchObject({
      accountId: REVENUE_ACCOUNT,
      direction: "CREDIT",
      amount: "3600.0000",
    });
  });

  it("THE BR-117 REPLAY REFUSAL AT THE RECOGNITION KIND: an already-posted (schedule, period) pair never re-posts — the typed rejection naming the standing journal, ZERO engine calls", async () => {
    const { runs, post } = newServices();
    findLineByPeriodMock.mockResolvedValue(
      lineRow({ status: "POSTED", journalId: JOURNAL_ID, postedAt: "2026-01-31T00:00:00.000Z" }),
    );
    await expect(runs.runSchedulePeriod(AUTHOR, SCHEDULE_ID, "2026-01")).rejects.toThrow(
      SchedulePeriodAlreadyPostedError,
    );
    expect(post).not.toHaveBeenCalled();
    expect(markLinePostedMock).not.toHaveBeenCalled();
  });
});

// -- (iii) THE PINNED AMENDMENT TEST (the §6.3 criterion) ---------------------------

describe("PHASE-068 W-322 (iii) — THE PINNED AMENDMENT TEST (§6.3: amendments shift future slices only — posted history immutable)", () => {
  function postedFixture(): AllocationScheduleLineRow[] {
    const lines = ratablyLines3();
    lines[0] = { ...lines[0]!, status: "POSTED", journalId: JOURNAL_ID, postedAt: "2026-01-31T00:00:00.000Z" };
    return lines;
  }

  it("**PINNED** — a posted slice shifts NOTHING (the immutable posted grid); the future slices re-grid; Σ tail + Σ posted = the amended price EXACTLY", async () => {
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

    // THE POSTED SLICE SHIFTS NOTHING — the PENDING-only guarded UPDATE
    // never touches LINE_1 (its journal + amount stand forever).
    expect(updatePendingLineMock).toHaveBeenCalledTimes(2);
    const touchedIds = updatePendingLineMock.mock.calls.map((call) => call[0]);
    expect(touchedIds).toEqual([LINE_2, LINE_3]);
    expect(touchedIds).not.toContain(LINE_1);
    // THE FUTURE SLICES RE-GRID: the remaining 9,666.6667 splits over
    // the tail — 4,833.3334 + 4,833.3333 (the residue on the LAST).
    const amounts = updatePendingLineMock.mock.calls.map((call) => call[1].amount);
    expect(amounts).toEqual(["4833.3334", "4833.3333"]);
    // Σ tail + Σ posted = the amended transaction price EXACTLY.
    expect(sumExact(["3333.3333", ...amounts])).toBe("13000.0000");
    expect(result.amendedPeriods).toEqual(["2026-02", "2026-03"]);
  });

  it("**THE BR-118 PAST-PERIOD REFUSAL** — an effective period at/inside the posted history refuses typed with ZERO residue (no row moves)", async () => {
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

  it("the amendment posts NOTHING itself (the D-04 structural proof) and refuses a terminal register", async () => {
    const { amendments } = newServices();
    expect(Object.keys(amendments)).not.toContain("posting");
    findScheduleByIdMock.mockResolvedValue(scheduleRow({ status: "COMPLETED" }));
    await expect(
      amendments.amend(AUTHOR, SCHEDULE_ID, { effectivePeriod: "2026-02" }),
    ).rejects.toThrow(ScheduleStatusInvalidError);
  });
});

// -- (iv) THE D-15 048 INTERFACE HOOK (the output-method consistency) ----------------

describe("PHASE-068 W-322 (iv) — the D-15 048 interface hook (parallel-safe, never a blocker)", () => {
  function tieFixture() {
    const lines = overTimeLines4();
    lines[0] = { ...lines[0]!, status: "POSTED", journalId: JOURNAL_ID, postedAt: "2026-01-31T00:00:00.000Z" };
    return lines;
  }

  it("THE INTERFACE'S PRESENCE + SHAPE: the five-step read renders the IFRS-15 view — step 1 the contract, step 2 the obligations, step 3 the price, step 4 the allocation tie, step 5 the recognition fold + the certificate's reconciled view", async () => {
    const { recognition } = newServices();
    findScheduleByIdMock.mockResolvedValue(
      scheduleRow({ endDate: "2026-04-30", postedThrough: "2026-01" }),
    );
    listLinesMock.mockResolvedValue(tieFixture());

    const view = await recognition.fiveStep(SCHEDULE_ID, { periodKey: "2026-01", measuredProgress: "0.25" });
    // STEP 1 — the contract (the source link).
    expect(view.contract).toEqual({ sourceDocType: "SERVICE_CONTRACT", contractId: CONTRACT_ID });
    // STEP 2 — the over-time window is the single obligation.
    expect(view.obligations).toHaveLength(1);
    expect(view.obligations[0]!.periodKey).toBeNull();
    expect(view.obligations[0]!.allocatedAmount).toBe("10000.0000");
    // STEP 3 — the transaction price.
    expect(view.transactionPrice).toBe("10000.0000");
    // STEP 4 — the allocation tie.
    expect(view.allocation.totalAllocated).toBe("10000.0000");
    expect(view.allocation.ties).toBe(true);
    // STEP 5 — the recognition fold + THE 048 RECONCILED VIEW.
    expect(view.recognition.recognizedToDate).toBe("2500.0000");
    expect(view.recognition.remaining).toBe("7500.0000");
    expect(view.recognition.nextPeriodKey).toBe("2026-02");
    expect(view.recognition.progressCertificate).toEqual({
      periodKey: "2026-01",
      measuredProgress: "0.25",
      impliedRecognized: "2500.0000",
      recognizedToDate: "2500.0000",
    });
  });

  it("the five-step view over a milestone schedule: the obligations ARE the labeled/weighted grid lines (the plan's own binding)", async () => {
    const { recognition } = newServices();
    findScheduleByIdMock.mockResolvedValue(
      scheduleRow({ rule: "BY_MILESTONES", amount: "12000.0000" }),
    );
    listLinesMock.mockResolvedValue(milestoneLines());
    const view = await recognition.fiveStep(SCHEDULE_ID);
    expect(view.obligations.map((obligation) => obligation.label)).toEqual([
      "the contract signed",
      "the platform live",
      "the support handover",
    ]);
    expect(view.obligations.map((obligation) => obligation.weight)).toEqual(["50", "30", "20"]);
    expect(view.allocation.totalAllocated).toBe("12000.0000");
    expect(view.recognition.progressCertificate).toBeNull(); // parallel-safe: no certificate, the grid stands
    // A non-recognition schedule refuses the five-step view typed.
    findScheduleByIdMock.mockResolvedValue(
      scheduleRow({ scheduleKind: "DEFERRED_REVENUE" }),
    );
    await expect(recognition.fiveStep(SCHEDULE_ID)).rejects.toThrow(ScheduleInputInvalidError);
  });

  it("**THE OUTPUT-METHOD CONSISTENCY REFUSAL** — a certificate that disagrees with the recognized-to-date refuses typed naming BOTH figures (the recognition NEVER auto-adjusts)", async () => {
    const { recognition } = newServices();
    findScheduleByIdMock.mockResolvedValue(
      scheduleRow({ endDate: "2026-04-30", postedThrough: "2026-01" }),
    );
    listLinesMock.mockResolvedValue(tieFixture());
    await expect(
      recognition.fiveStep(SCHEDULE_ID, { periodKey: "2026-01", measuredProgress: "0.4" }),
    ).rejects.toThrow(ProgressCertificateMismatchError);
    await expect(
      recognition.fiveStep(SCHEDULE_ID, { periodKey: "2026-01", measuredProgress: "0.4" }),
    ).rejects.toThrow(/3,?333\.3333|2500\.0000|4000\.0000/);
  });

  it("THE SHAPE + IDENTITY FLOORS: a foreign schedule id, a foreign contract, an out-of-grid period, and an out-of-range progress each refuse typed (the pure hook — no store, no posting)", () => {
    const schedule = { id: SCHEDULE_ID, sourceDocId: CONTRACT_ID, amount: "10000.0000" };
    const lines = tieFixture();
    const certificate: RecognitionProgressCertificate = {
      contractId: CONTRACT_ID,
      obligationScheduleId: SCHEDULE_ID,
      periodKey: "2026-01",
      measuredProgress: "0.25",
    };
    // The tie stands on the pure hook alone.
    expect(reconcileProgressCertificate({ certificate, schedule, lines }).impliedRecognized).toBe("2500.0000");
    // A foreign obligation schedule.
    expect(() =>
      reconcileProgressCertificate({
        certificate: { ...certificate, obligationScheduleId: "68000000-0000-4000-8000-0deadbeef02" },
        schedule,
        lines,
      }),
    ).toThrow(ProgressCertificateMismatchError);
    // A foreign contract.
    expect(() =>
      reconcileProgressCertificate({
        certificate: { ...certificate, contractId: "68000000-0000-4000-8000-0deadbeef03" },
        schedule,
        lines,
      }),
    ).toThrow(ProgressCertificateMismatchError);
    // A period outside the schedule's own grid.
    expect(() =>
      reconcileProgressCertificate({
        certificate: { ...certificate, periodKey: "2030-01" },
        schedule,
        lines,
      }),
    ).toThrow(ProgressCertificateMismatchError);
    // An out-of-range measured progress.
    expect(() =>
      reconcileProgressCertificate({
        certificate: { ...certificate, measuredProgress: "1.25" },
        schedule,
        lines,
      }),
    ).toThrow(ProgressCertificateMismatchError);
  });
});

// -- (v) THE BOARD + THE ROUTE REGISTRATION -----------------------------------------

describe("PHASE-068 W-322 (v) — the recognition board + the route registration + the standing count pin", () => {
  it("THE RECOGNITION BOARD: the kind-filtered scan (REVENUE_RECOGNITION rows only) + the per-schedule step-5 fold with the tie re-proven per row", async () => {
    const { recognition } = newServices();
    listSchedulesMock.mockResolvedValue([
      scheduleRow({ endDate: "2026-04-30", postedThrough: "2026-01" }),
      scheduleRow({
        id: "68000000-0000-4000-8000-0000000000s2",
        code: "REC-2026-05",
        status: "COMPLETED",
        postedThrough: "2026-04",
      }),
    ]);
    listLinesMock.mockResolvedValue(overTimeLines4());
    const board = await recognition.board({ contractId: CONTRACT_ID, limit: 50 });
    expect(listSchedulesMock).toHaveBeenCalledWith(
      expect.objectContaining({ scheduleKind: "REVENUE_RECOGNITION", sourceDocId: CONTRACT_ID, limit: 50 }),
    );
    expect(board).toHaveLength(2);
    expect(board[0]!.recognizedToDate).toBe("0.0000"); // no posted slice in this fixture
    expect(board[0]!.remaining).toBe("10000.0000");
    expect(board[0]!.obligationsCount).toBe(1); // the over-time window
    // The tie re-proven per row (the standing progress fold).
    expect(sumExact([board[0]!.recognizedToDate, board[0]!.remaining])).toBe("10000.0000");
  });

  it("the three rows ride the 0270-seeded keys split by the surface's own plane (the authoring on manage · the reads on allocation.read)", () => {
    const rows = ROUTE_PERMISSIONS.filter((rule) =>
      rule.path.startsWith("/api/v1/accounting/revenue-recognition"),
    );
    expect(rows).toHaveLength(3);
    const byPath = new Map(rows.map((row) => [`${row.method} ${row.path}`, row.permission]));
    expect(byPath.get("POST /api/v1/accounting/revenue-recognition")).toBe("accounting.schedules.manage");
    expect(byPath.get("GET /api/v1/accounting/revenue-recognition")).toBe("accounting.allocation.read");
    expect(byPath.get("GET /api/v1/accounting/revenue-recognition/:id")).toBe("accounting.allocation.read");
  });

  it("ROUTE_PERMISSIONS 1,986 (this wave's band)", () => {
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-323 — T-05, dated 2026-12-21): 1,986 → 1,987 — the prepaid-expense family's ONE route (GET /api/v1/accounting/prepaid-balances — THE PER-SUPPLIER COVERAGE BALANCE FOLD: the prepaid balance Σ scheduled − Σ amortized + the amortized-to-date + the remaining grid, the tie Σ amortized + Σ remaining = the schedule amount EXACTLY re-proven per schedule at the read [the W-320 completeness law], on accounting.allocation.read + the family flag accounting.accrual_engine; the prepaid authoring rides the standing supplier-invoice line fields — no new authoring route; the posting routing DR prepaid-asset through the standing engine at supplier-invoice post + the amortization slices DR expense / CR prepaid per period through the W-320 period-run — D-04, no route of their own) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-322 — T-04, dated 2026-12-21): 1,983 → 1,986 — the IFRS-15 five-step recognition family's THREE routes (POST /api/v1/accounting/revenue-recognition — THE FIVE-STEP AUTHORING ACT [step 1 the contract link floored real · step 2 the obligation-labeled grid lines, the over-time window itself the single obligation on the ratably rule · step 3 the transaction price · step 4 the weights, Σ the slices = the price EXACTLY the completeness law · step 5 the standing period-run posts DR the contract-asset/unearned clearing position / CR revenue per slice, D-04 — the act computes and never posts; the base-currency law refuses a foreign-currency price at authoring] on accounting.schedules.manage + GET /revenue-recognition — THE RECOGNITION BOARD [the REVENUE_RECOGNITION register rows + the per-schedule step-5 fold, the tie re-proven per row] + GET /revenue-recognition/:id — THE FIVE-STEP READ [the IFRS-15 alignment view + the D-15 048 progress-certificate reconciliation hook — the L2-15 output-method consistency, a tie renders the reconciled view, a disagreement the typed PROGRESS_CERTIFICATE_MISMATCH refusal; parallel-safe, never a blocker] on accounting.allocation.read; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-321 — T-03, dated 2026-12-21): 1,982 → 1,983 — the deferred-revenue family's ONE route (GET /api/v1/accounting/deferred-balances — THE PER-CUSTOMER/CONTRACT LIABILITY BALANCE FOLD, on accounting.allocation.read + the family flag accounting.accrual_engine; the deferral authoring rides the standing invoice-line fields — no new authoring route) — re-anchored in the SAME increment that adds the row // PHASE-068 (W-320 — T-02, dated 2026-12-21): 1,973 → 1,982 — the allocation-schedule engine family's nine routes (the authoring/activation/retire/amend on accounting.schedules.manage · the board/row/progress reads on accounting.allocation.read · the runs on accounting.schedules.post; the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows
  });
});
