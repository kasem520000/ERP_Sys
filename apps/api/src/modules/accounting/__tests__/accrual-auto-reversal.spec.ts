import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-068 (W-324 — T-06, CR-44) · `accrual-auto-reversal` — THE
 * ACCRUE-AT-CLOSE / REVERSE-FIRST-DAY-NEXT-PERIOD PAIR's unit battery
 * (the unit law: no DB, no Nest container — the allocation-schedule.spec
 * precedent: the store planes faked, the service constructed direct
 * with the audit + the standing machinery's own mocks):
 *
 * - (i) **THE PAIR (BR-119/D-06)** — the accrual DRAFT generated at
 *   close THROUGH THE STANDING RECURRING MACHINERY (the standing create
 *   act with recurrence_id = the template — the approval path from
 *   DRAFT is the standing lifecycle, never re-implemented here) · the
 *   approval → posted floor (**THE ORPHAN REJECTION** — the reversal
 *   NEVER posts without its posted accrual) · the reversal posts
 *   exactly once at next-period start — **THE EXACT MIRROR** through
 *   the standing engine (Σ DR = Σ CR, legs swapped, the reversal_of
 *   linkage + the INV-013 source key + the pair stamp) · **THE REPLAY
 *   REJECTIONS** (both legs' typed exactly-once refusals, zero engine
 *   calls);
 * - (ii) **THE IDEMPOTENT GENERATION** — the (template, period)
 *   idempotence: the replay skip + the concurrent next-run claim loss
 *   the graceful skip (the contract_invoices pattern on the standing
 *   register) + the standing skip rules (locked period, not due);
 * - (iii) **THE PERIOD-START REVERSAL SWEEP** — every owed reversal
 *   posts exactly once paired with its POSTED accrual; the fresh
 *   orphans listed blocked; the concurrent INV-013 convergence the
 *   graceful skip;
 * - (iv) **THE CLOSE-CHECKLIST SECTION FOLD** — the «what released,
 *   what remains, what reverses tomorrow» board over seeded fixtures
 *   (§6.5);
 * - (v) THE ROUTE REGISTRATION + the standing count pin.
 */

vi.mock("../infrastructure/accrual.store", () => ({
  insertAccrualTemplate: vi.fn(),
  findAccrualTemplateById: vi.fn(),
  listAccrualTemplates: vi.fn(),
  findAccrualDraft: vi.fn(),
  claimAccrualRun: vi.fn(),
  listDueAccrualTemplates: vi.fn(),
  listAccrualPairsForReversal: vi.fn(),
  stampReversalPair: vi.fn(),
  listAccrualChecklistRows: vi.fn(),
  listOwedAccrualReversals: vi.fn(),
}));

// The period gate's own read (the standing skip rule).
vi.mock("../infrastructure/accounting.store", () => ({
  findPeriodForDate: vi.fn(),
  findRateForDate: vi.fn(),
}));

// The standing engine's own reads (the posted accrual's journal + the
// reversal leg's INV-013 source-key record).
vi.mock("../infrastructure/journal.store", () => ({
  findEntryBySourceKey: vi.fn(),
  findEntryById: vi.fn(),
  listLines: vi.fn(),
}));

import { ROUTE_PERMISSIONS } from "../../../infra/auth/route-permissions";
import * as store from "../infrastructure/accrual.store";
import * as accountingStore from "../infrastructure/accounting.store";
import * as journalStore from "../infrastructure/journal.store";
import { AccrualService } from "../application/accrual-service";
import {
  mirrorTemplateLines,
  nextMonthlyRun,
  nextPeriodFirstDay,
  priorMonthWindow,
  requireBalancedTemplateLines,
  reversalOperationOf,
} from "../domain/accrual/accrual-pair";
import type { AccrualPairRow } from "../infrastructure/accrual.store";
import {
  AccrualPeriodAlreadyGeneratedError,
  AccrualReversalAlreadyPostedError,
  AccrualReversalOrphanedError,
  AccrualTemplateInputInvalidError,
} from "../domain/accrual/accrual-errors";

const insertTemplateMock = vi.mocked(store.insertAccrualTemplate);
const findTemplateMock = vi.mocked(store.findAccrualTemplateById);
const findDraftMock = vi.mocked(store.findAccrualDraft);
const claimRunMock = vi.mocked(store.claimAccrualRun);
const listDueMock = vi.mocked(store.listDueAccrualTemplates);
const listPairsMock = vi.mocked(store.listAccrualPairsForReversal);
const stampPairMock = vi.mocked(store.stampReversalPair);
const checklistRowsMock = vi.mocked(store.listAccrualChecklistRows);
const owedReversalsMock = vi.mocked(store.listOwedAccrualReversals);
const findPeriodMock = vi.mocked(accountingStore.findPeriodForDate);
const findEntryBySourceKeyMock = vi.mocked(journalStore.findEntryBySourceKey);
const findEntryByIdMock = vi.mocked(journalStore.findEntryById);
const listLinesMock = vi.mocked(journalStore.listLines);

const ACTOR = "68000000-0000-4000-8000-0000000000aa";
const TEMPLATE_ID = "68000000-0000-4000-8000-0000000000t1";
const DRAFT_ID = "68000000-0000-4000-8000-0000000000d1";
const ACCRUAL_JOURNAL = "68000000-0000-4000-8000-0000000000j1";
const REVERSAL_JOURNAL = "68000000-0000-4000-8000-0000000000j2";
const EXPENSE_ACCOUNT = "68000000-0000-4000-8000-0000000000a1";
const LIABILITY_ACCOUNT = "68000000-0000-4000-8000-0000000000a2";

/** The accrual template's own balanced lines (Σ DR = Σ CR — the mirror
 * law's own floor). */
const TEMPLATE_LINES = [
  { accountId: EXPENSE_ACCOUNT, direction: "DEBIT" as const, amount: "6000.0000" },
  { accountId: LIABILITY_ACCOUNT, direction: "CREDIT" as const, amount: "6000.0000" },
];

function templateRow(overrides?: Partial<store.AccrualTemplateRow>): store.AccrualTemplateRow {
  return {
    id: TEMPLATE_ID,
    name: "the January utilities accrual",
    template: { lines: TEMPLATE_LINES, amountPolicy: "FIXED" },
    schedule: "MONTHLY",
    startDate: "2026-01-01",
    endDate: null,
    nextRunDate: "2026-01-31",
    lastRunAt: null,
    status: "ACTIVE",
    reversalMode: "AT_CLOSE",
    accrualKind: "EXPENSE_ACCRUAL",
    accrualJournalId: null,
    reversalJournalId: null,
    ...overrides,
  };
}

/** The fresh services with the audit + the standing machinery's own
 * mocks (the direct-construction shape — the accrual DRAFT lands
 * through the STANDING JournalService.create, the reversal through the
 * STANDING PostingService.post). */
function newServices() {
  const audit = { record: vi.fn() };
  const create = vi.fn();
  const post = vi.fn();
  const service = new AccrualService(
    audit as never,
    { create } as never,
    { post } as never,
  );
  return { audit, create, post, service };
}

beforeEach(() => {
  vi.clearAllMocks();
  findPeriodMock.mockResolvedValue({
    id: "68000000-0000-4000-8000-0000000000p1",
    fiscalYearId: "68000000-0000-4000-8000-0000000000y1",
    name: "2026-01",
    kind: "REGULAR",
    startDate: "2026-01-01",
    endDate: "2026-01-31",
    status: "OPEN",
    closedAt: null,
    reopenedAt: null,
    reopenReason: null,
  });
  findTemplateMock.mockResolvedValue(templateRow());
  findDraftMock.mockResolvedValue(undefined);
  claimRunMock.mockImplementation(async (id, _expected, advanced) =>
    templateRow({ id, nextRunDate: advanced, lastRunAt: "2026-01-31T22:00:00.000Z" }),
  );
  listDueMock.mockResolvedValue([templateRow()]);
  findEntryBySourceKeyMock.mockResolvedValue(undefined);
  findEntryByIdMock.mockImplementation(async (id: string) => ({
    id,
    entryNo: "JE-2026-000042",
    entryDate: "2026-01-31",
    fiscalPeriodId: "68000000-0000-4000-8000-0000000000f1",
    currencyCode: "SAR",
    exchangeRate: "1",
    status: "POSTED",
    sourceType: "journal_entry",
    sourceId: DRAFT_ID,
    operation: "post",
    reversalOfId: null,
    reversedById: null,
    description: "Accrual: the January utilities accrual",
    descriptionAr: null,
    postReason: null,
    postedAt: "2026-01-31T22:00:00.000Z",
    postedBy: ACTOR,
  }));
  listLinesMock.mockResolvedValue([
    {
      id: "68000000-0000-4000-8000-0000000000l1",
      journalEntryId: ACCRUAL_JOURNAL,
      lineNo: 1,
      accountId: EXPENSE_ACCOUNT,
      direction: "DEBIT",
      amount: "6000.0000",
      baseAmount: "6000.0000",
      partnerId: null,
      itemId: null,
      costCenterId: null,
      taxCodeId: null,
      projectId: null,
      departmentId: null,
      regionId: null,
      channelId: null,
      employeeId: null,
      dimensions: null,
      memo: null,
      memoAr: null,
    },
    {
      id: "68000000-0000-4000-8000-0000000000l2",
      journalEntryId: ACCRUAL_JOURNAL,
      lineNo: 2,
      accountId: LIABILITY_ACCOUNT,
      direction: "CREDIT",
      amount: "6000.0000",
      baseAmount: "6000.0000",
      partnerId: null,
      itemId: null,
      costCenterId: null,
      taxCodeId: null,
      projectId: null,
      departmentId: null,
      regionId: null,
      channelId: null,
      employeeId: null,
      dimensions: null,
      memo: null,
      memoAr: null,
    },
  ]);
});

// -- (0) THE PURE PAIR DOMAIN ---------------------------------------------------

describe("PHASE-068 W-324 (0) — the pure pair domain (the mirror + the calendar law + the INV-013 operation key)", () => {
  it("the mirror swaps every leg and touches NOTHING else — Σ DR = Σ CR by construction", () => {
    const mirrored = mirrorTemplateLines(TEMPLATE_LINES);
    expect(mirrored.map((line) => line.direction)).toEqual(["CREDIT", "DEBIT"]);
    expect(mirrored.map((line) => line.amount)).toEqual(["6000.0000", "6000.0000"]);
    expect(mirrored[0]!.accountId).toBe(EXPENSE_ACCOUNT);
    // The unbalanced template is the typed authoring refusal.
    expect(() =>
      requireBalancedTemplateLines([
        ...TEMPLATE_LINES,
        { accountId: EXPENSE_ACCOUNT, direction: "DEBIT", amount: "1.0000" },
      ]),
    ).toThrow(AccrualTemplateInputInvalidError);
  });

  it("the first day of the next period — the calendar law (incl. the year boundary) + the prior-month window + the clipped monthly cadence advance", () => {
    expect(nextPeriodFirstDay("2026-01-31")).toBe("2026-02-01");
    expect(nextPeriodFirstDay("2026-12-31")).toBe("2027-01-01");
    expect(nextPeriodFirstDay("2026-02-28")).toBe("2026-03-01");
    expect(priorMonthWindow("2026-02")).toEqual({
      periodKey: "2026-01",
      periodStart: "2026-01-01",
      periodEnd: "2026-01-31",
    });
    // THE CLIPPED MONTHLY CADENCE — exactly one accrual per calendar month
    // (the standing setUTCMonth helper would roll 2026-01-31 over to
    // 2026-03-03, skipping February entirely).
    expect(nextMonthlyRun("2026-01-31")).toBe("2026-02-28");
    expect(nextMonthlyRun("2026-02-28")).toBe("2026-03-28");
    expect(nextMonthlyRun("2026-12-31")).toBe("2027-01-31");
  });

  it("the INV-013 operation key — reverse_{YYYYMM}, the 0011 ck_journal_entries_operation_shape band (no colons, ≤ 30 chars)", () => {
    expect(reversalOperationOf("2026-01")).toBe("reverse_202601");
    expect(reversalOperationOf("2026-12")).toMatch(/^[a-z_][a-z0-9_]{1,29}$/);
  });
});

// -- (i) THE PAIR (BR-119) ------------------------------------------------------

describe("PHASE-068 W-324 (i) — the pair: accrue at close → the standing approval path → the first-day-next-period mirror", () => {
  it("the close-run generates the accrual DRAFT through the STANDING recurring machinery (recurrence_id = the template, the standing create act) + schedules the reversal for the first day of the next period", async () => {
    const { create, service } = newServices();
    create.mockResolvedValue({ id: DRAFT_ID, status: "DRAFT", entryDate: "2026-01-31" });

    const run = await service.runAccrualClose({ periodKey: "2026-01", actorId: ACTOR });

    expect(run.generated).toHaveLength(1);
    expect(run.generated[0]).toEqual({
      templateId: TEMPLATE_ID,
      templateName: "the January utilities accrual",
      draftId: DRAFT_ID,
      entryDate: "2026-01-31",
      reversalScheduledFor: "2026-02-01",
    });
    // THE STANDING CREATE — never a re-implemented draft act: the same
    // create the standing generate-due run rides.
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith(ACTOR, {
      entryDate: "2026-01-31",
      description: "Accrual: the January utilities accrual",
      descriptionAr: "استحقاق: the January utilities accrual",
      lines: TEMPLATE_LINES,
      recurrenceId: TEMPLATE_ID,
    });
    // THE NEXT-RUN CLAIM — the guarded advance (MONTHLY → 2026-02-28).
    expect(claimRunMock).toHaveBeenCalledWith(TEMPLATE_ID, "2026-01-31", "2026-02-28");
  });

  it("the authoring act floors the template (Σ DR = Σ CR + the MONTHLY cadence + the accrual-kind taxonomy) and lands the standing register row with the AT_CLOSE pair columns", async () => {
    const { service } = newServices();
    insertTemplateMock.mockResolvedValue(templateRow());

    const created = await service.author(ACTOR, {
      name: "the January utilities accrual",
      schedule: "MONTHLY",
      accrualKind: "EXPENSE_ACCRUAL",
      startDate: "2026-01-01",
      endDate: null,
      nextRunDate: "2026-01-31",
      amountPolicy: "FIXED",
      lines: TEMPLATE_LINES,
    });
    expect(created.id).toBe(TEMPLATE_ID);
    expect(insertTemplateMock).toHaveBeenCalledWith({
      name: "the January utilities accrual",
      template: { lines: TEMPLATE_LINES, amountPolicy: "FIXED" },
      schedule: "MONTHLY",
      startDate: "2026-01-01",
      endDate: null,
      nextRunDate: "2026-01-31",
      accrualKind: "EXPENSE_ACCRUAL",
    });

    // The unbalanced template is the typed authoring refusal.
    await expect(
      service.author(ACTOR, {
        name: "unbalanced",
        schedule: "MONTHLY",
        accrualKind: "OTHER",
        startDate: "2026-01-01",
        endDate: null,
        nextRunDate: "2026-01-31",
        amountPolicy: "FIXED",
        lines: [
          { accountId: EXPENSE_ACCOUNT, direction: "DEBIT", amount: "6000.0000" },
          { accountId: LIABILITY_ACCOUNT, direction: "CREDIT", amount: "5999.0000" },
        ],
      }),
    ).rejects.toThrow(AccrualTemplateInputInvalidError);
    // The cadence floor: the monthly accrual convention.
    await expect(
      service.author(ACTOR, {
        name: "quarterly",
        schedule: "QUARTERLY",
        accrualKind: "OTHER",
        startDate: "2026-01-01",
        endDate: null,
        nextRunDate: "2026-01-31",
        amountPolicy: "FIXED",
        lines: TEMPLATE_LINES,
      }),
    ).rejects.toThrow(AccrualTemplateInputInvalidError);
  });

  it("THE ACCRUAL-LEG REPLAY — the (template, period) pair generates exactly once: the replayed close act is the typed ACCRUAL_PERIOD_ALREADY_GENERATED rejection naming the standing draft (zero create calls)", async () => {
    const { create, service } = newServices();
    create.mockResolvedValue({ id: DRAFT_ID, status: "DRAFT", entryDate: "2026-01-31" });

    const first = await service.generateAccrualForPeriod(ACTOR, TEMPLATE_ID, "2026-01");
    expect(first.draftId).toBe(DRAFT_ID);

    // The replay: the standing draft names the typed rejection.
    findDraftMock.mockResolvedValue({
      id: DRAFT_ID,
      status: "PENDING_APPROVAL",
      entryDate: "2026-01-31",
      postedJournalId: null,
      description: "Accrual: the January utilities accrual",
      descriptionAr: null,
    });
    await expect(service.generateAccrualForPeriod(ACTOR, TEMPLATE_ID, "2026-01")).rejects.toThrow(
      AccrualPeriodAlreadyGeneratedError,
    );
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("THE ORPHAN — the reversal NEVER posts without its posted accrual: a still-DRAFT/PENDING_APPROVAL accrual is the typed ACCRUAL_REVERSAL_ORPHANED rejection (zero engine calls)", async () => {
    const { post, service } = newServices();
    findDraftMock.mockResolvedValue({
      id: DRAFT_ID,
      status: "PENDING_APPROVAL",
      entryDate: "2026-01-31",
      postedJournalId: null,
      description: null,
      descriptionAr: null,
    });

    await expect(service.reverseAccrualForPeriod(ACTOR, TEMPLATE_ID, "2026-02")).rejects.toThrow(
      AccrualReversalOrphanedError,
    );
    expect(post).not.toHaveBeenCalled();
    expect(findEntryByIdMock).not.toHaveBeenCalled();
  });

  it("the posted accrual's reversal act posts THE EXACT MIRROR at the first day of the next period through the standing engine — Σ DR = Σ CR, legs swapped, the reversal_of linkage + the INV-013 source key + the pair stamp", async () => {
    const { post, service } = newServices();
    findDraftMock.mockResolvedValue({
      id: DRAFT_ID,
      status: "POSTED",
      entryDate: "2026-01-31",
      postedJournalId: ACCRUAL_JOURNAL,
      description: null,
      descriptionAr: null,
    });
    post.mockResolvedValue({
      journalEntryId: REVERSAL_JOURNAL,
      entryNo: "JE-2026-000107",
      idempotentReplay: false,
      status: "POSTED",
    });

    const result = await service.reverseAccrualForPeriod(ACTOR, TEMPLATE_ID, "2026-02");

    expect(result).toEqual({
      templateId: TEMPLATE_ID,
      accrualPeriodKey: "2026-01",
      draftId: DRAFT_ID,
      reversalJournalId: REVERSAL_JOURNAL,
      reversalEntryNo: "JE-2026-000107",
      reversalDate: "2026-02-01",
    });
    expect(post).toHaveBeenCalledTimes(1);
    const [spec, options] = post.mock.calls[0]!;
    // THE INV-013 SOURCE KEY — the reversal leg's own exactly-once record.
    expect(spec.source).toEqual({
      docType: "recurring_journal",
      docId: TEMPLATE_ID,
      operation: "reverse_202601",
    });
    // THE FIRST DAY OF THE NEXT PERIOD.
    expect(spec.entryDate).toBe("2026-02-01");
    // THE EXACT MIRROR — legs swapped, amounts untouched: Σ DR = Σ CR.
    expect(spec.lines).toEqual([
      expect.objectContaining({ accountId: EXPENSE_ACCOUNT, direction: "CREDIT", amount: "6000.0000" }),
      expect.objectContaining({ accountId: LIABILITY_ACCOUNT, direction: "DEBIT", amount: "6000.0000" }),
    ]);
    const debit = spec.lines
      .filter((line: { direction: string }) => line.direction === "DEBIT")
      .reduce((sum: number, line: { amount: string }) => sum + Number(line.amount), 0);
    const credit = spec.lines
      .filter((line: { direction: string }) => line.direction === "CREDIT")
      .reduce((sum: number, line: { amount: string }) => sum + Number(line.amount), 0);
    expect(debit).toBe(credit);
    expect(debit).toBe(6000);
    // THE PAIR LINKAGE — the reversal_of stamp on the journals (D-04's
    // own seam) + the pair columns on the template row.
    expect(options).toEqual({ postedBy: ACTOR, reversalOfId: ACCRUAL_JOURNAL });
    expect(stampPairMock).toHaveBeenCalledWith({
      templateId: TEMPLATE_ID,
      accrualJournalId: ACCRUAL_JOURNAL,
      reversalJournalId: REVERSAL_JOURNAL,
    });
  });

  it("THE REVERSAL-LEG REPLAY — the reversal posts exactly once: the replayed reversal run is the typed ACCRUAL_REVERSAL_ALREADY_POSTED rejection naming the standing journal (zero engine calls)", async () => {
    const { post, service } = newServices();
    findDraftMock.mockResolvedValue({
      id: DRAFT_ID,
      status: "POSTED",
      entryDate: "2026-01-31",
      postedJournalId: ACCRUAL_JOURNAL,
      description: null,
      descriptionAr: null,
    });
    findEntryBySourceKeyMock.mockResolvedValue({
      id: REVERSAL_JOURNAL,
      entryNo: "JE-2026-000107",
      entryDate: "2026-02-01",
      fiscalPeriodId: "68000000-0000-4000-8000-0000000000f2",
      currencyCode: "SAR",
      exchangeRate: "1",
      status: "POSTED",
      sourceType: "recurring_journal",
      sourceId: TEMPLATE_ID,
      operation: "reverse_202601",
      reversalOfId: ACCRUAL_JOURNAL,
      reversedById: null,
      description: null,
      descriptionAr: null,
      postReason: null,
      postedAt: "2026-02-01T01:00:00.000Z",
      postedBy: ACTOR,
    });

    await expect(service.reverseAccrualForPeriod(ACTOR, TEMPLATE_ID, "2026-02")).rejects.toThrow(
      AccrualReversalAlreadyPostedError,
    );
    expect(post).not.toHaveBeenCalled();
    expect(stampPairMock).not.toHaveBeenCalled();
  });
});

// -- (ii) THE IDEMPOTENT GENERATION (the concurrent skip) ----------------------

describe("PHASE-068 W-324 (ii) — the idempotent generation (the concurrent skip, the contract_invoices pattern)", () => {
  it("the concurrent next-run claim loss is the graceful skip — the loser never creates a second draft", async () => {
    const { create, service } = newServices();
    // The guarded claim matches nothing — a sibling run holds the period.
    claimRunMock.mockResolvedValue(undefined);

    const run = await service.runAccrualClose({ periodKey: "2026-01", actorId: ACTOR });

    expect(run.generated).toEqual([]);
    expect(run.skippedDuplicate).toHaveLength(1);
    expect(run.skippedDuplicate[0]).toEqual({
      templateId: TEMPLATE_ID,
      templateName: "the January utilities accrual",
      periodKey: "2026-01",
      draftId: null,
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("the concurrent claim loss at the per-template act is the typed BR-119 rejection (the sibling owns the period)", async () => {
    const { service } = newServices();
    claimRunMock.mockResolvedValue(undefined);

    await expect(service.generateAccrualForPeriod(ACTOR, TEMPLATE_ID, "2026-01")).rejects.toThrow(
      AccrualPeriodAlreadyGeneratedError,
    );
  });

  it("the sweep's (template, period) scan skip — the sibling's standing draft is the graceful duplicate skip", async () => {
    const { create, service } = newServices();
    findDraftMock.mockResolvedValue({
      id: DRAFT_ID,
      status: "PENDING_APPROVAL",
      entryDate: "2026-01-31",
      postedJournalId: null,
      description: null,
      descriptionAr: null,
    });

    const run = await service.runAccrualClose({ periodKey: "2026-01", actorId: ACTOR });

    expect(run.generated).toEqual([]);
    expect(run.skippedDuplicate).toHaveLength(1);
    expect(run.skippedDuplicate[0]!.draftId).toBe(DRAFT_ID);
    expect(create).not.toHaveBeenCalled();
  });

  it("the standing skip rules ride — a LOCKED period and a not-due template never receive an accrual draft (the per-template act the typed input refusal)", async () => {
    const { create, service } = newServices();
    findPeriodMock.mockResolvedValue({
      id: "68000000-0000-4000-8000-0000000000p1",
      fiscalYearId: "68000000-0000-4000-8000-0000000000y1",
      name: "2026-01",
      kind: "REGULAR",
      startDate: "2026-01-01",
      endDate: "2026-01-31",
      status: "LOCKED",
      closedAt: "2026-02-01T00:00:00.000Z",
      reopenedAt: null,
      reopenReason: null,
    });

    const run = await service.runAccrualClose({ periodKey: "2026-01", actorId: ACTOR });
    expect(run.skipped).toHaveLength(1);
    expect(run.skipped[0]!.reason).toBe("period locked or missing");
    expect(create).not.toHaveBeenCalled();
    await expect(service.generateAccrualForPeriod(ACTOR, TEMPLATE_ID, "2026-01")).rejects.toThrow(
      AccrualTemplateInputInvalidError,
    );

    // The not-due template (the accrual act accrues THIS period only).
    findTemplateMock.mockResolvedValue(templateRow({ nextRunDate: "2026-03-15" }));
    listDueMock.mockResolvedValue([templateRow({ nextRunDate: "2026-03-15" })]);
    const late = await service.runAccrualClose({ periodKey: "2026-01", actorId: ACTOR });
    expect(late.skipped[0]!.reason).toContain("does not fall within 2026-01");
  });
});

// -- (iii) THE PERIOD-START REVERSAL SWEEP -------------------------------------

describe("PHASE-068 W-324 (iii) — the period-start reversal sweep (every owed reversal exactly once paired)", () => {
  function pairRow(overrides?: Partial<AccrualPairRow>): AccrualPairRow {
    return {
      templateId: TEMPLATE_ID,
      templateName: "the January utilities accrual",
      accrualKind: "EXPENSE_ACCRUAL",
      templateStatus: "ACTIVE",
      draftId: DRAFT_ID,
      draftStatus: "POSTED",
      entryDate: "2026-01-31",
      postedJournalId: ACCRUAL_JOURNAL,
      amount: "6000.0000",
      ...overrides,
    };
  }

  it("the sweep posts the owed reversal through the standing engine + lists the fresh orphan blocked (the reversal never posts without its posted accrual)", async () => {
    const { post, service } = newServices();
    listPairsMock.mockResolvedValue([
      pairRow(),
      pairRow({
        templateId: "68000000-0000-4000-8000-0000000000t2",
        templateName: "the January rent accrual",
        draftId: "68000000-0000-4000-8000-0000000000d2",
        draftStatus: "PENDING_APPROVAL",
        entryDate: "2026-01-31",
        postedJournalId: null,
        amount: "2500.0000",
      }),
    ]);
    post.mockResolvedValue({
      journalEntryId: REVERSAL_JOURNAL,
      entryNo: "JE-2026-000107",
      idempotentReplay: false,
      status: "POSTED",
    });

    const run = await service.runAccrualReversals({ periodKey: "2026-02", actorId: ACTOR });

    expect(run.posted).toHaveLength(1);
    expect(run.posted[0]).toEqual({
      templateId: TEMPLATE_ID,
      templateName: "the January utilities accrual",
      accrualPeriodKey: "2026-01",
      reversalJournalId: REVERSAL_JOURNAL,
      reversalEntryNo: "JE-2026-000107",
      reversalDate: "2026-02-01",
      amount: "6000.0000",
    });
    expect(run.blocked).toHaveLength(1);
    expect(run.blocked[0]).toEqual({
      templateId: "68000000-0000-4000-8000-0000000000t2",
      templateName: "the January rent accrual",
      accrualPeriodKey: "2026-01",
      draftStatus: "PENDING_APPROVAL",
      reason: "accrual still PENDING_APPROVAL",
    });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("the concurrent INV-013 convergence is the graceful skip — the engine returned the standing entry (idempotentReplay), never a second reversal leg", async () => {
    const { post, service } = newServices();
    listPairsMock.mockResolvedValue([pairRow()]);
    post.mockResolvedValue({
      journalEntryId: REVERSAL_JOURNAL,
      entryNo: "JE-2026-000107",
      idempotentReplay: true,
      status: "POSTED",
    });

    const run = await service.runAccrualReversals({ periodKey: "2026-02", actorId: ACTOR });

    expect(run.posted).toEqual([]);
    expect(run.skippedDuplicate).toHaveLength(1);
    expect(run.skippedDuplicate[0]).toEqual({
      templateId: TEMPLATE_ID,
      templateName: "the January utilities accrual",
      accrualPeriodKey: "2026-01",
      journalId: REVERSAL_JOURNAL,
    });
    // The convergent pair was ALREADY standing — the stamp never re-fires.
    expect(stampPairMock).not.toHaveBeenCalled();
  });
});

// -- (iv) THE CLOSE-CHECKLIST SECTION FOLD (the seeded fixtures) ---------------

describe("PHASE-068 W-324 (iv) — the close-checklist section fold (what released, what remains, what reverses tomorrow — over seeded fixtures)", () => {
  it("the accrual section renders the pending templates + the generated accruals (DRAFT/awaiting approval/posted) + the reversals scheduled for tomorrow's period + the overdue catch-up", async () => {
    const { service } = newServices();
    // The seeded register walk: the NEW template (no draft yet — pending),
    // the utilities template (its January draft POSTED), the rent
    // template (its January draft still DRAFT — awaiting approval).
    checklistRowsMock.mockResolvedValue([
      {
        templateId: "68000000-0000-4000-8000-0000000000t3",
        templateName: "the January phone accrual",
        accrualKind: "OTHER",
        templateStatus: "ACTIVE",
        nextRunDate: "2026-01-31",
        draftId: null,
        draftStatus: null,
        entryDate: null,
        postedJournalId: null,
        amount: null,
      },
      {
        templateId: TEMPLATE_ID,
        templateName: "the January utilities accrual",
        accrualKind: "EXPENSE_ACCRUAL",
        templateStatus: "ACTIVE",
        nextRunDate: "2026-02-28",
        draftId: DRAFT_ID,
        draftStatus: "POSTED",
        entryDate: "2026-01-31",
        postedJournalId: ACCRUAL_JOURNAL,
        amount: "6000.0000",
      },
      {
        templateId: "68000000-0000-4000-8000-0000000000t2",
        templateName: "the January rent accrual",
        accrualKind: "EXPENSE_ACCRUAL",
        templateStatus: "ACTIVE",
        nextRunDate: "2026-02-28",
        draftId: "68000000-0000-4000-8000-0000000000d2",
        draftStatus: "DRAFT",
        entryDate: "2026-01-31",
        postedJournalId: null,
        amount: "2500.0000",
      },
    ]);
    // The seeded owed reversals: the utilities pair (January's accrual —
    // reverses tomorrow, 2026-02-01) + the December insurance pair (a
    // MISSED run — its reversal date already passed: the overdue board).
    owedReversalsMock.mockResolvedValue([
      {
        templateId: TEMPLATE_ID,
        templateName: "the January utilities accrual",
        accrualKind: "EXPENSE_ACCRUAL",
        templateStatus: "ACTIVE",
        draftId: DRAFT_ID,
        draftStatus: "POSTED",
        entryDate: "2026-01-31",
        postedJournalId: ACCRUAL_JOURNAL,
        amount: "6000.0000",
      },
      {
        templateId: "68000000-0000-4000-8000-0000000000t4",
        templateName: "the December insurance accrual",
        accrualKind: "EXPENSE_ACCRUAL",
        templateStatus: "ACTIVE",
        draftId: "68000000-0000-4000-8000-0000000000d4",
        draftStatus: "POSTED",
        entryDate: "2025-12-15",
        postedJournalId: "68000000-0000-4000-8000-0000000000j9",
        amount: "1800.0000",
      },
    ]);

    const section = await service.closeChecklistSection("2026-01");

    // What remains: the pending template (due at the close, no draft yet).
    expect(section.pendingTemplates).toEqual([
      {
        templateId: "68000000-0000-4000-8000-0000000000t3",
        name: "the January phone accrual",
        accrualKind: "OTHER",
        nextRunDate: "2026-01-31",
      },
    ]);
    // What released / what remains: the generated accruals fold.
    expect(section.generated).toHaveLength(2);
    expect(section.generated[0]).toEqual({
      templateId: TEMPLATE_ID,
      name: "the January utilities accrual",
      accrualKind: "EXPENSE_ACCRUAL",
      draftId: DRAFT_ID,
      entryDate: "2026-01-31",
      draftStatus: "POSTED",
      postedJournalId: ACCRUAL_JOURNAL,
      amount: "6000.0000",
      reversalScheduledFor: "2026-02-01",
    });
    expect(section.generated[1]!.draftStatus).toBe("DRAFT");
    // What reverses tomorrow (the first day of the next period).
    expect(section.reversalDate).toBe("2026-02-01");
    expect(section.nextPeriodKey).toBe("2026-02");
    expect(section.reversalsTomorrow).toHaveLength(1);
    expect(section.reversalsTomorrow[0]).toEqual({
      templateId: TEMPLATE_ID,
      name: "the January utilities accrual",
      accrualKind: "EXPENSE_ACCRUAL",
      accrualPeriodKey: "2026-01",
      draftId: DRAFT_ID,
      accrualJournalId: ACCRUAL_JOURNAL,
      reversalDate: "2026-02-01",
      amount: "6000.0000",
    });
    // The overdue catch-up board (the missed December pair).
    expect(section.reversalsOverdue).toHaveLength(1);
    expect(section.reversalsOverdue[0]!.accrualPeriodKey).toBe("2025-12");
    expect(section.reversalsOverdue[0]!.reversalDate).toBe("2026-01-01");
    // The totals fold.
    expect(section.totals).toEqual({
      templates: 3,
      pending: 1,
      generated: 2,
      awaitingApproval: 1,
      posted: 1,
      reversalsTomorrow: 1,
      reversalsOverdue: 1,
    });
  });
});

// -- (v) THE ROUTE REGISTRATION + THE STANDING COUNT PIN ----------------------

describe("PHASE-068 W-324 (v) — the route registration + the standing count pin", () => {
  it("the accrual family's seven routes ride the 0270-seeded keys (consumed, never re-registered): the authoring on accounting.accruals.manage · the runs on accounting.schedules.post · the reads on accounting.allocation.read", () => {
    const expected: { method: string; path: string; permission: string }[] = [
      { method: "POST", path: "/api/v1/accounting/accruals", permission: "accounting.accruals.manage" },
      { method: "GET", path: "/api/v1/accounting/accruals", permission: "accounting.allocation.read" },
      { method: "GET", path: "/api/v1/accounting/accruals/close-checklist", permission: "accounting.allocation.read" },
      { method: "POST", path: "/api/v1/accounting/accruals/:id/generate", permission: "accounting.schedules.post" },
      { method: "POST", path: "/api/v1/accounting/accrual-runs", permission: "accounting.schedules.post" },
      { method: "POST", path: "/api/v1/accounting/accruals/:id/reverse", permission: "accounting.schedules.post" },
      { method: "POST", path: "/api/v1/accounting/accrual-reversal-runs", permission: "accounting.schedules.post" },
    ];
    for (const row of expected) {
      const registered = ROUTE_PERMISSIONS.filter(
        (rule) => rule.method === row.method && rule.path === row.path,
      );
      expect(registered).toHaveLength(1);
      expect(registered[0]).toEqual(row);
    }
    // The standing W-320/W-321/W-322/W-323 families are untouched.
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/accounting/allocation-"))).toHaveLength(9);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path === "/api/v1/accounting/deferred-balances")).toHaveLength(1);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path === "/api/v1/accounting/prepaid-balances")).toHaveLength(1);
    expect(ROUTE_PERMISSIONS.filter((rule) => rule.path.startsWith("/api/v1/accounting/revenue-recognition"))).toHaveLength(3);
  });

  it("ROUTE_PERMISSIONS 1,994 (this wave's band)", () => {
    expect(ROUTE_PERMISSIONS).toHaveLength(2_024); // PHASE-068 (W-328 — T-10, dated 2026-12-21): 2,020 → 2,024 — the IFRS-15 contract-balances family's FOUR routes (POST /api/v1/sales/contract-balance-runs — THE DERIVATION RUN [the bounded per-tenant computation at an as-of date: recognized = Σ the obligation schedules' POSTED slices through the as-of period {the W-322 REVENUE_RECOGNITION grids + the W-321 DEFERRED_REVENUE release grids — the L2-17 liability class's direct substrate} · billed = Σ the contract's POSTED invoices' net through the as-of date {the crm cluster's own billed fold, consumed read-only} · CONTRACT_ASSET recognized > billed {L2-14} · CONTRACT_LIABILITY billed > recognized {L2-17} · the zero case stamps NOTHING; the append-only computation stamps D-03 — the register IS the history, the reads idempotent per (contract, as-of); the D-15 048 progress certificates honored through the W-322 reconcileProgressCertificate hook — the output-method consistency L2-15, a disagreement the typed fail-closed refusal] on accounting.schedules.post + GET /api/v1/sales/contract-balances — THE BALANCE REGISTER BOARD + GET /contract-balances/:contractId — THE DERIVATION HISTORY WALK + GET /api/v1/sales/rpo-disclosure — THE RPO DISCLOSURE READ [the transaction price allocated to unsatisfied obligations with expected timing] on sales.contract-balances.read; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-327 — T-09, dated 2026-12-21): 2,014 → 2,020 — the subscription-depth family's SIX routes (POST /api/v1/sales/usage-events — THE METERED-USAGE INGESTION ACT [an UNRATED event lands: contract + the metered fee item + the event timestamp + the quantity/unit pair; NO price ever rides the event — an event can never self-rate] + GET /api/v1/sales/usage-events — THE REGISTER BOARD + THE UNRATED QUEUE [every UNRATED row its honest reason: awaiting the covering period's billing run · the covering plan line UNPRICED {the HOURLY amount-NULL shape} · no plan line covers the event · the covering line already INVOICED — late usage never re-rates a posted period] + GET /usage-events/:id — THE EVENT READ [the rated shape — the rated-line link + rated_at — or its queue reason] on sales.usage.manage · POST /api/v1/sales/contracts/:id/escalation — THE ESCALATION AUTHORING [one effective-dated clause per contract — FIXED_STEP a % or absolute step at each ANNUAL anniversary or PERIOD boundary · INDEXED the sourced user-supplied factor, never a fabricated index number; the act re-prices the PLANNED tail future-only, posted INVOICED history never rewritten — the D-05 law] + GET /contracts/:id/escalation — THE CLAUSE READ [the stored clause + the priced tail fold] + POST /api/v1/sales/contracts/:id/renew-with-repricing — THE RENEWAL WITH REPRICING [the shipped RENEWED contract-copy flow EXTENDED: the copy's prices = the old term's × the escalation ladder at the new term's start; the original's posted history untouched; the reprice-without-clause the TYPED refusal — never a guessed factor] on sales.subscriptions.manage; every route on the family flag sales.subscriptions_depth; THE RATING ACT itself rides the scheduled invoice's billing run [the plan's own binding: the run's due PLANNED schedule entry IS the priced plan line, its amount the unit price, the rated amount = quantity × the line's unit price; unrated usage queues, never a guess — D-07/BR-120; the audit events on every rating act]) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-326 — T-08, dated 2026-12-21): 2,004 → 2,014 — the customer standing-order family's TEN routes (POST /api/v1/sales/standing-orders — THE AUTHORING ACT [the register lands DRAFT: customer + the order template lines + cycle + the validity window + THE MAX-COMMITMENT CAP + price_locked + currency; the next-release cursor through the house clipped-calendar law — the W-325 recurring-cycle domain REUSED, never duplicated; the standing number STO- through the numbering reserve, the blanket BLK- mirror] + GET /api/v1/sales/standing-orders — THE REGISTER BOARD [the commitment-cap console walk] + GET /standing-orders/:id — the standing-order read [the register row + the commitment fold: the released + the remaining headroom] + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE [the suspend act] + POST /:id/resume + POST /:id/close — THE CLOSED TERMINAL [the expire act — the blanket close mirror, an UPDATE never a delete, D-03] + POST /:id/retire — THE RETIRED TERMINAL [D-03] + POST /:id/release — THE SINGLE-ORDER RELEASE RUN [the due periods fired THROUGH THE STANDARD ORDER AUTHORING SERVICE — SalesOrderService.create, a DRAFT that then follows the normal submit/approve/issue chain {the official SOR- number mints at issue, BR-029}; the replay's standing cursor the graceful SKIPPED verdict naming the released commitment; the over-release the TYPED rejection with the remaining headroom] + POST /api/v1/sales/standing-order-releases — THE TENANT SWEEP [the catch-up fires every missed period in order, each exactly once — the (standing order, period_key) idempotency via the register's OWN cursor binding {last_release_period_key + the GUARDED RELEASE CLAIM, the blanket releaseBlanketCommitment race-floor mirror}; the concurrent double-fire the loser's graceful skip {its draft discarded by the per-period SAVEPOINT, zero residue}; one order's over-release refusal never aborts the sweep — the headroom lands on that order's verdict board]) — every route on the family key sales.standing-orders.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-325 — T-07, dated 2026-12-21): 1,994 → 2,004 — the recurring-invoice family's TEN routes (POST /api/v1/sales/recurring-invoices — THE AUTHORING ACT [the register lands DRAFT: customer + lines payload {the same line shape the invoice authoring consumes, minus the one-shot links} + cycle + validity + currency; the next_run cursor through the house clipped-calendar law] + GET /api/v1/sales/recurring-invoices — THE REGISTER BOARD + GET /:id — the template read + its run history + POST /:id/activate — THE DRAFT → ACTIVE GATE + POST /:id/pause — THE PAUSE + POST /:id/resume + POST /:id/retire — THE RETIRED TERMINAL [an UPDATE never a delete, D-03] + POST /:id/run — THE SINGLE-TEMPLATE RUN [the due periods fired THROUGH THE STANDARD AUTHORING SERVICE — a DRAFT that then follows the normal posting/approval chain; the replay's standing rows the graceful SKIPPED verdicts naming their invoices] + POST /api/v1/sales/recurring-invoice-runs — THE TENANT SWEEP [the catch-up loop fires every missed period in order, each exactly once — the (template, period_key) idempotency via the runs-table partial unique uq_recurring_invoice_runs_tenant_period, one row per (template, period) EVER, the contract_invoices precedent generalized; the concurrent double-fire the constraint violation → the graceful skip; FAILED runs record the typed error + the cursor advances] + GET /api/v1/sales/recurring-invoice-runs — THE RUNS BOARD [the append-only ledger walk]) — every route on the family key sales.recurring.manage + the family flag sales.recurring_billing (the 0270-seeded keys CONSUMED, never re-registered — the drift 512 stays) — re-anchored in the SAME increment that adds the rows // PHASE-068 (W-324 — T-06, dated 2026-12-21): 1,987 → 1,994 — the accrual auto-reversal family's SEVEN routes (POST /api/v1/accounting/accruals — THE ACCRUAL-TEMPLATE AUTHORING ACT [a standing recurring_journals row carrying the 0267 §3 pair columns: reversal_mode AT_CLOSE + accrual_kind + the MONTHLY cadence + the balanced template lines — Σ DR = Σ CR, the mirror law's own floor] on accounting.accruals.manage + GET /api/v1/accounting/accruals — THE ACCRUAL REGISTER BOARD [the AT_CLOSE template walk + the pair state] + GET /api/v1/accounting/accruals/close-checklist — THE CLOSE-CHECKLIST SECTION READ [§2.9's «what released, what remains, what reverses tomorrow» fold: the pending templates · the generated accruals {DRAFT · awaiting approval · posted} · the reversals scheduled for tomorrow's period + the overdue catch-up] on accounting.allocation.read + POST /api/v1/accounting/accruals/:id/generate — THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT [the accrual DRAFT through the standing recurring machinery; it then rides the EXISTING approval path from DRAFT — the standing submit → approve → post lifecycle, never re-implemented; the replay the typed BR-119 rejection] + POST /api/v1/accounting/accrual-runs — THE CLOSE-RUN SWEEP [the tenant + period: every ACTIVE AT_CLOSE template due in the period generates its accrual DRAFT exactly once — the {template, period} idempotence scan + the next-run claim; the concurrent double-fire the graceful skip, the contract_invoices pattern] + POST /api/v1/accounting/accruals/:id/reverse — THE PER-TEMPLATE PERIOD-START REVERSAL ACT [the exact mirror of the prior-period accrual — debits ↔ credits, Σ DR = Σ CR — posted at the first day of the run period through the standing engine, D-04; the replay + the orphan the typed BR-119 rejections] + POST /api/v1/accounting/accrual-reversal-runs — THE PERIOD-START REVERSAL RUN [every owed reversal posts exactly once paired with its POSTED accrual — the engine's INV-013 source key `recurring_journal:{template}:reverse_{period}` the leg's own exactly-once record; the missed pairs stay caught by the through-history scan, never stranded; the fresh orphans listed blocked] on accounting.schedules.post; every route on the family flag accounting.accrual_engine) — re-anchored in the SAME increment that adds the rows
  });
});
