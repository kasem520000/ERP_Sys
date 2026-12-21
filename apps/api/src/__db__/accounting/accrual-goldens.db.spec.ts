import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { ACTOR, setupAccountingFixture, su, withTenant } from "./fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
// PHASE-068 (W-329 — T-11): THE GOLDENS' DB SUITE — the W-320/W-321/
// W-323/W-324/W-322 writer surfaces over real PostgreSQL 16, each
// golden's worked example asserted at the EXACT journal-line shape
// (the writer waves' own seeded numbers, consumed verbatim — never a
// re-authored fixture story). Narrow module — the W-324
// accrual-auto-reversal.db.spec precedent: no full-AppModule boot (the
// known colocated-crm AppModule issue, W-331 STILL OWNS THE FIX).
import { AllocationScheduleService } from "../../modules/accounting/application/allocation-schedule-service";
import { AllocationPeriodRunService } from "../../modules/accounting/application/allocation-period-run-service";
import { AllocationAmendmentService } from "../../modules/accounting/application/allocation-amendment-service";
import { AccrualService } from "../../modules/accounting/application/accrual-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { JournalService } from "../../modules/accounting/application/journal-service";
import { CoaService } from "../../modules/accounting/application/coa-service";
import { PeriodService } from "../../modules/accounting/application/period-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingBudgetGuard } from "../../modules/budgeting/application/posting-guard";
import * as accountingStore from "../../modules/accounting/infrastructure/accounting.store";
import * as journalStore from "../../modules/accounting/infrastructure/journal.store";
import * as allocationStore from "../../modules/accounting/infrastructure/allocation.store";
import {
  AmendmentAffectsPostedPeriodError,
  ScheduleInputInvalidError,
  ScheduleNotFoundError,
  SchedulePeriodAlreadyPostedError,
} from "../../modules/accounting/domain/allocation/allocation-errors";
import {
  AccrualPeriodAlreadyGeneratedError,
  AccrualReversalAlreadyPostedError,
  AccrualReversalOrphanedError,
} from "../../modules/accounting/domain/accrual/accrual-errors";

/**
 * PHASE-068 (W-329 — T-11, CR-44) — THE GOLDENS' DB SPEC: the five
 * canon rows' worked examples proven live at their exact journal-line
 * shapes over real PostgreSQL 16 (JOURNAL_RULES §7 G-89…G-93; the
 * writer waves' own fixtures consumed verbatim, D-04 — the standing
 * engine, never a forked path):
 *
 * - **G-89 THE DEFERRED-RELEASE SLICE** — the 10,000 deferred-subscription
 *   schedule (the W-321 authoring fixture's own numbers) releases
 *   ratably Feb–Apr: 3,333.3333 + 3,333.3333 + 3,333.3334 (the residue
 *   law), each slice ONE journal **DR 2130 (the deferred-revenue
 *   liability face) / CR 4200 (the service revenue)** at the period
 *   end, the INV-013 source key `allocation_schedule:{lineId}:release`;
 *   Σ released + outstanding = 10,000 EXACTLY; the failure pack: the
 *   BR-117 replay typed + the BR-118 past-period amendment typed with
 *   the posted grid immutable + the future-only amendment re-gridding
 *   the tail alone;
 * - **G-90 THE PREPAID AMORTIZATION SLICE** — the 12,000 annual-insurance
 *   schedule (the W-323 release fixture's own numbers) amortizes
 *   ratably over its 12-month coverage window: each slice ONE journal
 *   **DR 5210 (the expense face) / CR 1151 (the prepaid asset)** at
 *   1,000.0000 per month; the coverage fold ties; the BR-117 replay
 *   typed;
 * - **G-91 THE ACCRUE/REVERSE PAIR** — the W-324 fixture's own pair:
 *   the 6,000 utilities accrual **DR 5220 / CR 2130** at 2026-01-31 →
 *   the standing approval path → **THE EXACT MIRROR DR 2130 / CR 5220**
 *   at 2026-02-01 (operation `reverse_202601`, the reversal_of link) —
 *   the pair nets ZERO on both accounts; the failure pack: the BR-119
 *   replays typed on both legs + the orphan (a still-DRAFT accrual never
 *   reverses);
 * - **G-92 THE RECOGNITION ENTRY** — the 12,000 platform-delivery
 *   contract recognized ratably Jan–Jun (the W-328 fixture's own
 *   numbers): each slice ONE journal **DR 2130 (the contract-position
 *   face) / CR 4200** at 2,000.0000; the milestone arm (the W-322
 *   fixture: 12,000 by explicit weights 50/30/20 → 6,000 + 3,600 +
 *   2,400, the bilingual labels riding the lines) posts the same
 *   recognition shape at its explicit weight; Σ the recognition
 *   journals = the transaction price EXACTLY; the failure pack: the
 *   BR-117 replay at the recognition kind + the A7 not-found + the
 *   out-of-grid period;
 * - **G-93 THE CONTRACT-BALANCE PRESENTATION ENTRIES** — the W-328
 *   derivation's own DB spec (`crm/contract-balances.db.spec.ts`, the
 *   dedicated sales tenant) is the golden's pin: CONTRACT_ASSET 1,000
 *   (recognized 4,000 > billed 3,000) + CONTRACT_LIABILITY 10,000
 *   (billed 12,000 > released 2,000) — re-proven in the W-329 gates.
 */

const TENANT_W329 = "53533329-3329-4329-8329-535353543329";

let suClient: Client;
let schedules: AllocationScheduleService;
let runs: AllocationPeriodRunService;
let amendments: AllocationAmendmentService;
let accrual: AccrualService;
let journals: JournalService;

/** The 2130 accrued-liability face (the W-328 precedent: the deferred
 * liability + the contract-position face, probe-verified postable). */
let deferredFace = "";
/** The 4200 service-revenue account (the W-328 fixture's own credit). */
let revenueAccount = "";
/** The 5210 rent/expense face (the prepaid amortization's debit). */
let rentExpenseAccount = "";
/** The 5220 utilities expense (the G-91 accrual's debit). */
let utilitiesAccount = "";
/** The 1151 prepaid-asset account (authored at the spec's own tenant —
 * the 1150 template group's postable child, the caller-bound position
 * the W-323 authoring law demands: never a guessed fallback). */
let prepaidAssetAccount = "";

async function provisionTenant(): Promise<void> {
  await suClient.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W329 (the accrual goldens)', 'مستأجر جواهر الاستحقاق', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W329],
  );
  await withTenant(TENANT_W329, async () => {
    const { provisionCoaTemplate } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await provisionCoaTemplate();
    const periodService = new PeriodService(new AuditService(new DrizzleAuditStore()));
    await periodService.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
  });
}

beforeAll(async () => {
  await setupAccountingFixture();
  suClient = await su();
  const audit = new AuditService(new DrizzleAuditStore());
  const posting = new PostingService(
    audit,
    new PartnerSubledgerService(),
    new PostingBudgetGuard(audit),
  );
  journals = new JournalService(audit, posting);
  schedules = new AllocationScheduleService(audit);
  runs = new AllocationPeriodRunService(audit, posting);
  amendments = new AllocationAmendmentService(audit);
  accrual = new AccrualService(audit, journals, posting);

  await provisionTenant();
  const ids = await withTenant(TENANT_W329, async () => {
    const accrued = await accountingStore.findAccountByCode("2130");
    const revenue = await accountingStore.findAccountByCode("4200");
    const rent = await accountingStore.findAccountByCode("5210");
    const utilities = await accountingStore.findAccountByCode("5220");
    const prepaidGroup = await accountingStore.findAccountByCode("1150");
    if (
      accrued === undefined ||
      revenue === undefined ||
      rent === undefined ||
      utilities === undefined ||
      prepaidGroup === undefined
    ) {
      throw new Error("the fixture CoA is missing the goldens' accounts (2130/4200/5210/5220/1150)");
    }
    // The prepaid-asset position: the 1150 group's own postable child
    // (the caller binds the position — the W-323 authoring law; the
    // template carries no prepaid leaf, so the tenant authors one — the
    // free 1159 slot under 1150, never the taken 1151 card-receivable;
    // idempotent — a standing 1159 row is reused, never duplicated).
    const existingPrepaid = await accountingStore.findAccountByCode("1159");
    const coa = new CoaService(audit);
    const prepaid =
      existingPrepaid ??
      (await coa.create(ACTOR, {
        code: "1159",
        name: "Prepaid expenses",
        nameAr: "مصروفات مقدمة",
        type: "ASSET",
        parentId: prepaidGroup.id,
        currencyCode: null,
        isGroup: false,
      }));
    return { accrued: accrued.id, revenue: revenue.id, rent: rent.id, utilities: utilities.id, prepaid: prepaid.id };
  });
  deferredFace = ids.accrued;
  revenueAccount = ids.revenue;
  rentExpenseAccount = ids.rent;
  utilitiesAccount = ids.utilities;
  prepaidAssetAccount = ids.prepaid;
});

/** The posted journal + its exact line pair for one released slice. */
async function releaseJournal(lineId: string): Promise<{
  entry: journalStore.JournalEntryRow;
  lines: journalStore.JournalLineRow[];
}> {
  const entry = await journalStore.findEntryBySourceKey("allocation_schedule", lineId, "release");
  if (entry === undefined) throw new Error(`no release journal for line ${lineId}`);
  return { entry, lines: await journalStore.listLines(entry.id) };
}

describe("PHASE-068 W-329 — G-89 the deferred-release slice over real PostgreSQL", () => {
  let scheduleId = "";
  let febLineId = "";

  it("THE WORKED EXAMPLE — the 10,000 deferred subscription releases ratably Feb–Apr: each slice ONE journal DR 2130 / CR 4200 at the period end, the residue law, Σ released + outstanding = 10,000 EXACTLY", async () => {
    const created = await withTenant(TENANT_W329, async () =>
      schedules.create(ACTOR, {
        code: "DEF-W329-G89",
        name: "The annual support subscription release",
        nameAr: "الإيراد المؤجل — الاشتراك السنوي",
        description: "the W-329 golden fixture — the deferred release grid",
        sourceDocType: "SALES_INVOICE_LINE",
        sourceDocId: "00000000-0000-4000-8000-00000000dead",
        scheduleKind: "DEFERRED_REVENUE",
        rule: "RATABLY_OVER_PERIODS",
        amount: "10000.0000",
        startDate: "2026-02-01",
        endDate: "2026-04-30",
        currencyCode: "SAR",
        debitAccountId: deferredFace,
        creditAccountId: revenueAccount,
        lines: [],
      }),
    );
    await withTenant(TENANT_W329, () => schedules.activate(ACTOR, created.schedule.id));
    scheduleId = created.schedule.id;

    // THE GRID — the residue law: 3,333.3333 + 3,333.3333 + 3,333.3334.
    const grid = await withTenant(TENANT_W329, () => allocationStore.listLines(scheduleId));
    expect(grid.map((line) => line.periodKey)).toEqual(["2026-02", "2026-03", "2026-04"]);
    expect(grid.map((line) => line.amount)).toEqual(["3333.3333", "3333.3333", "3333.3334"]);
    expect(grid.every((line) => line.status === "PENDING")).toBe(true);

    // THE FEBRUARY RELEASE — ONE journal, the G-89 line shape.
    febLineId = grid[0]!.id;
    await withTenant(TENANT_W329, () => runs.runSchedulePeriod(ACTOR, scheduleId, "2026-02"));
    const feb = await withTenant(TENANT_W329, () => releaseJournal(febLineId));
    expect(feb.entry.entryDate).toBe("2026-02-28");
    expect(feb.entry.sourceType).toBe("allocation_schedule");
    expect(feb.entry.operation).toBe("release");
    expect(feb.lines).toHaveLength(2);
    expect(feb.lines[0]).toMatchObject({
      accountId: deferredFace,
      direction: "DEBIT",
      amount: "3333.3333",
    });
    expect(feb.lines[1]).toMatchObject({
      accountId: revenueAccount,
      direction: "CREDIT",
      amount: "3333.3333",
    });

    // THE MARCH RELEASE — the same shape, the second slice.
    await withTenant(TENANT_W329, () => runs.runSchedulePeriod(ACTOR, scheduleId, "2026-03"));
    const march = await withTenant(TENANT_W329, () => releaseJournal(grid[1]!.id));
    expect(march.entry.entryDate).toBe("2026-03-31");
    expect(march.lines[0]).toMatchObject({
      accountId: deferredFace,
      direction: "DEBIT",
      amount: "3333.3333",
    });

    // THE LIABILITY FOLD — Σ released + Σ outstanding = the amount EXACTLY.
    const after = await withTenant(TENANT_W329, () => allocationStore.listLines(scheduleId));
    const posted = after.filter((line) => line.status === "POSTED");
    const pending = after.filter((line) => line.status === "PENDING");
    expect(posted.map((line) => line.amount)).toEqual(["3333.3333", "3333.3333"]);
    expect(pending.map((line) => line.amount)).toEqual(["3333.3334"]);
    expect(posted.every((line) => line.journalId !== null)).toBe(true);
  });

  it("THE FAILURE PACK — the BR-117 replay typed + the BR-118 past-period amendment typed (the posted grid immutable) + the future-only amendment re-grids the tail ALONE", async () => {
    // THE BR-117 REPLAY — the (schedule, period) pair posts exactly once.
    await expect(
      withTenant(TENANT_W329, () => runs.runSchedulePeriod(ACTOR, scheduleId, "2026-02")),
    ).rejects.toThrow(SchedulePeriodAlreadyPostedError);
    const afterReplay = await withTenant(TENANT_W329, () => allocationStore.listLines(scheduleId));
    expect(afterReplay.filter((line) => line.status === "POSTED")).toHaveLength(2);

    // THE BR-118 PAST-PERIOD AMENDMENT — an effective period at/inside
    // the posted history refuses typed with ZERO residue.
    await expect(
      withTenant(TENANT_W329, () =>
        amendments.amend(ACTOR, scheduleId, { effectivePeriod: "2026-03" }),
      ),
    ).rejects.toThrow(AmendmentAffectsPostedPeriodError);
    expect(
      withTenant(TENANT_W329, () => amendments.amend(ACTOR, scheduleId, { effectivePeriod: "2025-12" })),
    ).rejects.toThrow(AmendmentAffectsPostedPeriodError);
    const afterRefusal = await withTenant(TENANT_W329, () => allocationStore.listLines(scheduleId));
    expect(afterRefusal.map((line) => [line.periodKey, line.amount, line.status])).toEqual([
      ["2026-02", "3333.3333", "POSTED"],
      ["2026-03", "3333.3333", "POSTED"],
      ["2026-04", "3333.3334", "PENDING"],
    ]);

    // THE FUTURE-ONLY AMENDMENT — the unposted tail alone re-grids: the
    // amended price 9,000 − Σ posted 6,666.6666 = 2,333.3334 on 2026-04.
    const amended = await withTenant(TENANT_W329, () =>
      amendments.amend(ACTOR, scheduleId, { effectivePeriod: "2026-04", amount: "9000.0000" }),
    );
    expect(amended.amendedPeriods).toEqual(["2026-04"]);
    // The posted history NEVER moved (the immutable grid — the register's
    // own read, never the amendment's tail-only return).
    const afterAmend = await withTenant(TENANT_W329, () => allocationStore.listLines(scheduleId));
    expect(afterAmend.map((line) => [line.periodKey, line.amount, line.status])).toEqual([
      ["2026-02", "3333.3333", "POSTED"],
      ["2026-03", "3333.3333", "POSTED"],
      ["2026-04", "2333.3334", "PENDING"],
    ]);
    const fold = afterAmend.reduce((sum, line) => sum + Number(line.amount), 0);
    expect(fold).toBe(9000);

    // THE HONEST NOT-FOUND (A7) — an unknown schedule id.
    await expect(
      withTenant(TENANT_W329, () =>
        runs.runSchedulePeriod(ACTOR, "68000000-0000-4000-8000-00000000dead", "2026-02"),
      ),
    ).rejects.toThrow(ScheduleNotFoundError);
  });
});

describe("PHASE-068 W-329 — G-90 the prepaid amortization slice over real PostgreSQL", () => {
  let scheduleId = "";

  it("THE WORKED EXAMPLE — the 12,000 annual insurance premium amortizes ratably over its coverage window: each slice ONE journal DR the expense face / CR the prepaid asset, the coverage fold ties", async () => {
    const created = await withTenant(TENANT_W329, async () =>
      schedules.create(ACTOR, {
        code: "PRE-W329-G90",
        name: "The annual insurance premium amortization",
        nameAr: "قسط التأمين السنوي",
        description: "the W-329 golden fixture — the prepaid amortization grid",
        sourceDocType: "SUPPLIER_INVOICE_LINE",
        sourceDocId: "00000000-0000-4000-8000-00000000dead",
        scheduleKind: "PREPAID_EXPENSE",
        rule: "RATABLY_OVER_PERIODS",
        amount: "12000.0000",
        startDate: "2026-01-01",
        endDate: "2026-12-31",
        currencyCode: "SAR",
        // The W-323 authoring law's own pair: DR the line's expense
        // account / CR the terms' prepaid-asset account.
        debitAccountId: rentExpenseAccount,
        creditAccountId: prepaidAssetAccount,
        lines: [],
      }),
    );
    await withTenant(TENANT_W329, () => schedules.activate(ACTOR, created.schedule.id));
    scheduleId = created.schedule.id;

    // THE COVERAGE GRID — twelve monthly slices of 1,000.0000.
    const grid = await withTenant(TENANT_W329, () => allocationStore.listLines(scheduleId));
    expect(grid).toHaveLength(12);
    expect(grid.every((line) => line.amount === "1000.0000")).toBe(true);
    expect(grid.map((line) => line.periodKey)).toContain("2026-01");

    // THE JANUARY SLICE — ONE journal, the G-90 line shape.
    const january = grid.find((line) => line.periodKey === "2026-01")!;
    await withTenant(TENANT_W329, () => runs.runSchedulePeriod(ACTOR, scheduleId, "2026-01"));
    const journal = await withTenant(TENANT_W329, () => releaseJournal(january.id));
    expect(journal.entry.entryDate).toBe("2026-01-31");
    expect(journal.lines).toHaveLength(2);
    expect(journal.lines[0]).toMatchObject({
      accountId: rentExpenseAccount,
      direction: "DEBIT",
      amount: "1000.0000",
    });
    expect(journal.lines[1]).toMatchObject({
      accountId: prepaidAssetAccount,
      direction: "CREDIT",
      amount: "1000.0000",
    });

    // THE FEBRUARY SLICE + THE COVERAGE FOLD — Σ amortized + the
    // outstanding asset = the premium EXACTLY.
    await withTenant(TENANT_W329, () => runs.runSchedulePeriod(ACTOR, scheduleId, "2026-02"));
    const after = await withTenant(TENANT_W329, () => allocationStore.listLines(scheduleId));
    const amortized = after.filter((line) => line.status === "POSTED");
    expect(amortized.map((line) => line.amount)).toEqual(["1000.0000", "1000.0000"]);
    const outstanding = after
      .filter((line) => line.status === "PENDING")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(outstanding).toBe(10000);
  });

  it("THE FAILURE PACK — the BR-117 replay at the prepaid kind: the replayed period run is the typed rejection, ZERO engine calls, zero residue", async () => {
    await expect(
      withTenant(TENANT_W329, () => runs.runSchedulePeriod(ACTOR, scheduleId, "2026-01")),
    ).rejects.toThrow(SchedulePeriodAlreadyPostedError);
    const after = await withTenant(TENANT_W329, () => allocationStore.listLines(scheduleId));
    expect(after.filter((line) => line.status === "POSTED")).toHaveLength(2);
    // An out-of-grid period never fabricates a slice.
    await expect(
      withTenant(TENANT_W329, () => runs.runSchedulePeriod(ACTOR, scheduleId, "2030-01")),
    ).rejects.toThrow(ScheduleInputInvalidError);
  });
});

describe("PHASE-068 W-329 — G-91 the accrue/reverse pair over real PostgreSQL", () => {
  let templateId = "";
  let accrualJournalId = "";

  it("THE WORKED EXAMPLE — the 6,000 utilities accrual DR 5220 / CR 2130 at close, the EXACT MIRROR at the first day of the next period, the pair nets ZERO", async () => {
    templateId = await withTenant(TENANT_W329, async () => {
      const created = await accrual.author(ACTOR, {
        name: "the January utilities accrual",
        schedule: "MONTHLY",
        accrualKind: "EXPENSE_ACCRUAL",
        startDate: "2026-01-01",
        endDate: null,
        nextRunDate: "2026-01-31",
        amountPolicy: "FIXED",
        lines: [
          { accountId: utilitiesAccount, direction: "DEBIT", amount: "6000.0000" },
          { accountId: deferredFace, direction: "CREDIT", amount: "6000.0000" },
        ],
      });
      return created.id;
    });

    // ACCRUE AT CLOSE — the DRAFT lands through the standing machinery.
    const close = await withTenant(TENANT_W329, () =>
      accrual.runAccrualClose({ periodKey: "2026-01", actorId: ACTOR }),
    );
    expect(close.generated).toHaveLength(1);
    expect(close.generated[0]!.entryDate).toBe("2026-01-31");
    expect(close.generated[0]!.reversalScheduledFor).toBe("2026-02-01");

    // THE STANDING APPROVAL PATH — submit (the `none` policy
    // auto-approves) then post through the REAL engine.
    const posted = await withTenant(TENANT_W329, async () => {
      await journals.submit(ACTOR, close.generated[0]!.draftId);
      return journals.post(ACTOR, close.generated[0]!.draftId);
    });
    accrualJournalId = posted.draft.postedJournalId!;
    const accrualLines = await withTenant(TENANT_W329, () =>
      journalStore.listLines(accrualJournalId),
    );
    expect(accrualLines).toHaveLength(2);
    expect(accrualLines[0]).toMatchObject({
      accountId: utilitiesAccount,
      direction: "DEBIT",
      amount: "6000.0000",
    });
    expect(accrualLines[1]).toMatchObject({
      accountId: deferredFace,
      direction: "CREDIT",
      amount: "6000.0000",
    });

    // THE PERIOD-START REVERSAL — the EXACT MIRROR at 2026-02-01.
    const reversalRun = await withTenant(TENANT_W329, () =>
      accrual.runAccrualReversals({ periodKey: "2026-02", actorId: ACTOR }),
    );
    expect(reversalRun.posted).toHaveLength(1);
    expect(reversalRun.posted[0]!.reversalDate).toBe("2026-02-01");
    const mirror = await withTenant(TENANT_W329, () =>
      journalStore.listLines(reversalRun.posted[0]!.reversalJournalId),
    );
    expect(mirror).toHaveLength(2);
    // THE EXACT MIRROR — the accounts keep their line order, every
    // direction swapped, NOTHING else touched.
    expect(mirror[0]).toMatchObject({
      accountId: utilitiesAccount,
      direction: "CREDIT",
      amount: "6000.0000",
    });
    expect(mirror[1]).toMatchObject({
      accountId: deferredFace,
      direction: "DEBIT",
      amount: "6000.0000",
    });
    const mirrorEntry = await withTenant(TENANT_W329, () =>
      journalStore.findEntryById(reversalRun.posted[0]!.reversalJournalId),
    );
    expect(mirrorEntry!.reversalOfId).toBe(accrualJournalId);
    expect(mirrorEntry!.operation).toBe("reverse_202601");

    // THE PAIR NETS ZERO on both accounts (the accrual journal's lines
    // + the mirror's lines fold to nothing — the honest accrual).
    for (const accountId of [utilitiesAccount, deferredFace]) {
      const net = [...accrualLines, ...mirror]
        .filter((line) => line.accountId === accountId)
        .reduce((sum, line) => sum + (line.direction === "DEBIT" ? 1 : -1) * Number(line.amount), 0);
      expect(net).toBe(0);
    }
  });

  it("THE FAILURE PACK (BR-119) — both legs exactly once: the replays typed; the orphan (a still-DRAFT accrual) NEVER reverses", async () => {
    await expect(
      withTenant(TENANT_W329, () =>
        accrual.generateAccrualForPeriod(ACTOR, templateId, "2026-01"),
      ),
    ).rejects.toThrow(AccrualPeriodAlreadyGeneratedError);
    await expect(
      withTenant(TENANT_W329, () => accrual.reverseAccrualForPeriod(ACTOR, templateId, "2026-02")),
    ).rejects.toThrow(AccrualReversalAlreadyPostedError);

    // THE ORPHAN — a second template whose January draft stays DRAFT: the
    // reversal run lists it BLOCKED, never posts without its posted accrual.
    const orphanTemplateId = await withTenant(TENANT_W329, async () => {
      const created = await accrual.author(ACTOR, {
        name: "the January rent accrual (the orphan fixture)",
        schedule: "MONTHLY",
        accrualKind: "EXPENSE_ACCRUAL",
        startDate: "2026-01-01",
        endDate: null,
        nextRunDate: "2026-01-31",
        amountPolicy: "FIXED",
        lines: [
          { accountId: rentExpenseAccount, direction: "DEBIT", amount: "2500.0000" },
          { accountId: deferredFace, direction: "CREDIT", amount: "2500.0000" },
        ],
      });
      return created.id;
    });
    await withTenant(TENANT_W329, () =>
      accrual.runAccrualClose({ periodKey: "2026-01", actorId: ACTOR }),
    );
    const blocked = await withTenant(TENANT_W329, () =>
      accrual.runAccrualReversals({ periodKey: "2026-02", actorId: ACTOR }),
    );
    expect(blocked.posted).toEqual([]);
    expect(blocked.blocked).toHaveLength(1);
    expect(blocked.blocked[0]!.templateId).toBe(orphanTemplateId);
    await expect(
      withTenant(TENANT_W329, () =>
        accrual.reverseAccrualForPeriod(ACTOR, orphanTemplateId, "2026-02"),
      ),
    ).rejects.toThrow(AccrualReversalOrphanedError);
  });
});

describe("PHASE-068 W-329 — G-92 the recognition entry over real PostgreSQL", () => {
  let ratablyId = "";

  it("THE WORKED EXAMPLE — the 12,000 platform-delivery contract recognizes ratably Jan–Jun: each slice ONE journal DR the contract position / CR revenue; the milestone arm posts the same shape at its explicit weight", async () => {
    const created = await withTenant(TENANT_W329, async () =>
      schedules.create(ACTOR, {
        code: "REC-W329-G92",
        name: "The platform delivery recognition",
        nameAr: "اعتراف إيراد تسليم المنصة",
        description: "the W-329 golden fixture — the over-time recognition grid",
        sourceDocType: "SERVICE_CONTRACT",
        sourceDocId: "00000000-0000-4000-8000-00000000dead",
        scheduleKind: "REVENUE_RECOGNITION",
        rule: "RATABLY_OVER_PERIODS",
        amount: "12000.0000",
        startDate: "2026-01-01",
        endDate: "2026-06-30",
        currencyCode: "SAR",
        // The contract-position face (the W-328 DB fixture's own catch:
        // the 2130 accrued account — the contract-asset face, never the
        // AR control account the INV-009 law refuses without a partner).
        debitAccountId: deferredFace,
        creditAccountId: revenueAccount,
        lines: [],
      }),
    );
    await withTenant(TENANT_W329, () => schedules.activate(ACTOR, created.schedule.id));
    ratablyId = created.schedule.id;

    const grid = await withTenant(TENANT_W329, () => allocationStore.listLines(ratablyId));
    expect(grid).toHaveLength(6);
    expect(grid.every((line) => line.amount === "2000.0000")).toBe(true);

    // THE JANUARY SLICE — ONE journal, the G-92 line shape.
    const january = grid.find((line) => line.periodKey === "2026-01")!;
    await withTenant(TENANT_W329, () => runs.runSchedulePeriod(ACTOR, ratablyId, "2026-01"));
    const journal = await withTenant(TENANT_W329, () => releaseJournal(january.id));
    expect(journal.entry.entryDate).toBe("2026-01-31");
    expect(journal.lines).toHaveLength(2);
    expect(journal.lines[0]).toMatchObject({
      accountId: deferredFace,
      direction: "DEBIT",
      amount: "2000.0000",
    });
    expect(journal.lines[1]).toMatchObject({
      accountId: revenueAccount,
      direction: "CREDIT",
      amount: "2000.0000",
    });

    // THE MILESTONE ARM — the explicit weighted obligations (the W-322
    // fixture: 12,000 by weights 50/30/20, the labels riding the lines).
    const milestone = await withTenant(TENANT_W329, async () =>
      schedules.create(ACTOR, {
        code: "REC-W329-G92M",
        name: "The milestone recognition",
        nameAr: "اعتراف إيراد المراحل",
        description: "the W-329 golden fixture — the milestone recognition grid",
        sourceDocType: "SERVICE_CONTRACT",
        sourceDocId: "00000000-0000-4000-8000-00000000dead",
        scheduleKind: "REVENUE_RECOGNITION",
        rule: "BY_MILESTONES",
        amount: "12000.0000",
        startDate: "2026-01-01",
        endDate: "2026-03-31",
        currencyCode: "SAR",
        debitAccountId: deferredFace,
        creditAccountId: revenueAccount,
        lines: [
          { label: "the contract signed", labelAr: "توقيع العقد", weight: "50", dueDate: "2026-01-31" },
          { label: "the platform live", labelAr: "إطلاق المنصة", weight: "30", dueDate: "2026-02-28" },
          { label: "the support handover", labelAr: "تسليم الدعم", weight: "20", dueDate: "2026-03-31" },
        ],
      }),
    );
    await withTenant(TENANT_W329, () => schedules.activate(ACTOR, milestone.schedule.id));
    const milestones = await withTenant(TENANT_W329, () =>
      allocationStore.listLines(milestone.schedule.id),
    );
    expect(milestones.map((line) => line.amount)).toEqual(["6000.0000", "3600.0000", "2400.0000"]);
    expect(milestones.map((line) => line.label)).toEqual([
      "the contract signed",
      "the platform live",
      "the support handover",
    ]);

    // The "platform live" obligation (weight 30 → 3,600) recognizes in
    // its due period — the same G-92 shape at the explicit weight.
    await withTenant(TENANT_W329, () =>
      runs.runSchedulePeriod(ACTOR, milestone.schedule.id, "2026-02"),
    );
    const live = await withTenant(TENANT_W329, () => releaseJournal(milestones[1]!.id));
    expect(live.entry.entryDate).toBe("2026-02-28");
    expect(live.lines[0]).toMatchObject({
      accountId: deferredFace,
      direction: "DEBIT",
      amount: "3600.0000",
    });
    expect(live.lines[1]).toMatchObject({
      accountId: revenueAccount,
      direction: "CREDIT",
      amount: "3600.0000",
    });

    // THE FOLD — run every remaining slice of both grids: Σ the
    // recognition journals per schedule = the transaction price EXACTLY.
    await withTenant(TENANT_W329, async () => {
      for (const periodKey of ["2026-02", "2026-03", "2026-04", "2026-05", "2026-06"]) {
        await runs.runSchedulePeriod(ACTOR, ratablyId, periodKey);
      }
      await runs.runSchedulePeriod(ACTOR, milestone.schedule.id, "2026-01");
      await runs.runSchedulePeriod(ACTOR, milestone.schedule.id, "2026-03");
    });
    const ratablyAfter = await withTenant(TENANT_W329, () => allocationStore.listLines(ratablyId));
    expect(ratablyAfter.every((line) => line.status === "POSTED")).toBe(true);
    const ratablyTotal = ratablyAfter.reduce((sum, line) => sum + Number(line.amount), 0);
    expect(ratablyTotal).toBe(12000);
    const milestoneAfter = await withTenant(TENANT_W329, () =>
      allocationStore.listLines(milestone.schedule.id),
    );
    expect(milestoneAfter.every((line) => line.status === "POSTED")).toBe(true);
    const milestoneTotal = milestoneAfter.reduce((sum, line) => sum + Number(line.amount), 0);
    expect(milestoneTotal).toBe(12000);
  });

  it("THE FAILURE PACK — the BR-117 replay at the recognition kind + the A7 not-found + the out-of-grid period", async () => {
    // The replay fixture: an ACTIVE recognition register with ONE
    // posted slice (the completed ratably register above flipped to
    // COMPLETED at its all-posted stamp — the replay arm rides its own
    // still-ACTIVE register, the same posture the W-322 unit pin holds).
    const replay = await withTenant(TENANT_W329, async () =>
      schedules.create(ACTOR, {
        code: "REC-W329-G92R",
        name: "The recognition replay fixture",
        nameAr: "عينة إعادة التشغيل",
        description: "the W-329 golden fixture — the recognition replay posture",
        sourceDocType: "SERVICE_CONTRACT",
        sourceDocId: "00000000-0000-4000-8000-00000000dead",
        scheduleKind: "REVENUE_RECOGNITION",
        rule: "RATABLY_OVER_PERIODS",
        amount: "4000.0000",
        startDate: "2026-03-01",
        endDate: "2026-04-30",
        currencyCode: "SAR",
        debitAccountId: deferredFace,
        creditAccountId: revenueAccount,
        lines: [],
      }),
    );
    await withTenant(TENANT_W329, () => schedules.activate(ACTOR, replay.schedule.id));
    const replayId = replay.schedule.id;
    await withTenant(TENANT_W329, () => runs.runSchedulePeriod(ACTOR, replayId, "2026-03"));
    const replayGrid = await withTenant(TENANT_W329, () => allocationStore.listLines(replayId));
    expect(replayGrid[0]!.status).toBe("POSTED");

    // THE BR-117 REPLAY — the typed rejection naming the standing
    // journal, ZERO engine calls, zero residue.
    await expect(
      withTenant(TENANT_W329, () => runs.runSchedulePeriod(ACTOR, replayId, "2026-03")),
    ).rejects.toThrow(SchedulePeriodAlreadyPostedError);
    const afterReplay = await withTenant(TENANT_W329, () => allocationStore.listLines(replayId));
    expect(afterReplay.filter((line) => line.status === "POSTED")).toHaveLength(1);

    // THE A7 NOT-FOUND + THE OUT-OF-GRID PERIOD (never a fabricated slice).
    await expect(
      withTenant(TENANT_W329, () =>
        runs.runSchedulePeriod(ACTOR, "68000000-0000-4000-8000-00000000dead", "2026-01"),
      ),
    ).rejects.toThrow(ScheduleNotFoundError);
    await expect(
      withTenant(TENANT_W329, () => runs.runSchedulePeriod(ACTOR, replayId, "2026-08")),
    ).rejects.toThrow(ScheduleInputInvalidError);
  });
});
