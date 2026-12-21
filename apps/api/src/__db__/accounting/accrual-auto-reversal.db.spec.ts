import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { ACTOR, setupAccountingFixture, su, withTenant } from "./fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { AccrualService } from "../../modules/accounting/application/accrual-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { JournalService } from "../../modules/accounting/application/journal-service";
import { PeriodService } from "../../modules/accounting/application/period-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingBudgetGuard } from "../../modules/budgeting/application/posting-guard";
import * as accrualStore from "../../modules/accounting/infrastructure/accrual.store";
import * as accountingStore from "../../modules/accounting/infrastructure/accounting.store";
import * as journalStore from "../../modules/accounting/infrastructure/journal.store";
import {
  AccrualPeriodAlreadyGeneratedError,
  AccrualReversalAlreadyPostedError,
  AccrualReversalOrphanedError,
} from "../../modules/accounting/domain/accrual/accrual-errors";

/**
 * PHASE-068 (W-324 — T-06, CR-44) — THE ACCRUAL AUTO-REVERSAL PAIR'S DB
 * SPEC (§6.5's own acceptance over real PostgreSQL 16: «the
 * accrue-at-close/reverse-next-period pair posts both legs exactly once
 * each; the close checklist section renders over seeded fixtures»):
 *
 * - **THE PAIR (BR-119)** — the accrual template (a standing
 *   recurring_journals row carrying the 0267 §3 AT_CLOSE columns) accrues
 *   at close: the DRAFT lands through the STANDING recurring machinery,
 *   rides the EXISTING approval path from DRAFT (submit → the `none`
 *   policy's auto-approve → post through the REAL engine), and the
 *   period-start reversal run posts the EXACT MIRROR at the first day
 *   of the next period (debits ↔ credits, Σ DR = Σ CR, the reversal_of
 *   linkage + the INV-013 source key + the pair stamp on the template
 *   row);
 * - **THE REPLAYS** — both legs exactly once: the replayed close run
 *   skips (the standing draft scan), the replayed reversal run finds
 *   nothing due (the NOT EXISTS selection plane), and the per-template
 *   acts refuse typed (ACCRUAL_PERIOD_ALREADY_GENERATED +
 *   ACCRUAL_REVERSAL_ALREADY_POSTED);
 * - **THE ORPHAN + THE CLOSE-CHECKLIST SECTION** — the reversal NEVER
 *   posts without its posted accrual (the still-DRAFT accrual is listed
 *   BLOCKED + the per-template act the typed ORPHAN rejection), and the
 *   close-checklist section renders over the seeded fixtures (the
 *   pending templates · the generated accruals [DRAFT · awaiting
 *   approval · posted] · the reversals scheduled for tomorrow's
 *   period).
 */

const TENANT_W324 = "53533324-3324-4324-8324-535353543324";

let suClient: Client;
let service: AccrualService;
let journals: JournalService;
let utilitiesAccount = "";
let accruedLiabilityAccount = "";

let utilitiesTemplateId = "";
let rentTemplateId = "";
let phoneTemplateId = "";
let toolsTemplateId = "";

async function provisionTenant(): Promise<void> {
  await suClient.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W324 (accrual auto-reversal)', 'مستأجر الاستحقاق والعكس التلقائي', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W324],
  );
  await withTenant(TENANT_W324, async () => {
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
  service = new AccrualService(audit, journals, posting);

  await provisionTenant();
  const ids = await withTenant(TENANT_W324, async () => {
    const utilities = await accountingStore.findAccountByCode("5220");
    const accrued = await accountingStore.findAccountByCode("2130");
    if (utilities === undefined || accrued === undefined) {
      throw new Error("the fixture CoA is missing the utilities/accrued-expenses accounts");
    }
    return { utilities: utilities.id, accrued: accrued.id };
  });
  utilitiesAccount = ids.utilities;
  accruedLiabilityAccount = ids.accrued;
});

/** Author one accrual template inside the W-324 tenant. */
async function authorTemplate(
  name: string,
  accrualKind: "EXPENSE_ACCRUAL" | "REVENUE_ACCRUAL" | "OTHER",
  debit: string,
  credit: string,
  amount: string,
): Promise<string> {
  return withTenant(TENANT_W324, async () => {
    const created = await service.author(ACTOR, {
      name,
      schedule: "MONTHLY",
      accrualKind,
      startDate: "2026-01-01",
      endDate: null,
      nextRunDate: "2026-01-31",
      amountPolicy: "FIXED",
      lines: [
        { accountId: debit, direction: "DEBIT", amount },
        { accountId: credit, direction: "CREDIT", amount },
      ],
    });
    return created.id;
  });
}

describe("PHASE-068 W-324 — the accrual auto-reversal pair (BR-119) over real PostgreSQL", () => {
  it("THE PAIR — accrue at close → the standing approval path → posted → the first-day-next-period mirror posts exactly once (the exact mirror, Σ DR = Σ CR, the pair stamp)", async () => {
    utilitiesTemplateId = await authorTemplate(
      "the January utilities accrual",
      "EXPENSE_ACCRUAL",
      utilitiesAccount,
      accruedLiabilityAccount,
      "6000.0000",
    );

    // ACCRUE AT CLOSE — the DRAFT lands through the standing machinery.
    const close = await withTenant(TENANT_W324, async () =>
      service.runAccrualClose({ periodKey: "2026-01", actorId: ACTOR }),
    );
    expect(close.generated).toHaveLength(1);
    expect(close.generated[0]!.entryDate).toBe("2026-01-31");
    expect(close.generated[0]!.reversalScheduledFor).toBe("2026-02-01");
    const draftId = close.generated[0]!.draftId;

    // THE STANDING APPROVAL PATH FROM DRAFT — submit (the `none`
    // policy auto-approves) then post through the REAL engine.
    const posted = await withTenant(TENANT_W324, async () => {
      await journals.submit(ACTOR, draftId);
      return journals.post(ACTOR, draftId);
    });
    expect(posted.draft.status).toBe("POSTED");
    expect(posted.draft.postedJournalId).not.toBeNull();
    const accrualJournalId = posted.draft.postedJournalId!;

    // THE PERIOD-START REVERSAL RUN — the first day of the next period.
    const reversalRun = await withTenant(TENANT_W324, async () =>
      service.runAccrualReversals({ periodKey: "2026-02", actorId: ACTOR }),
    );
    expect(reversalRun.posted).toHaveLength(1);
    expect(reversalRun.posted[0]!.accrualPeriodKey).toBe("2026-01");
    expect(reversalRun.posted[0]!.reversalDate).toBe("2026-02-01");
    expect(reversalRun.posted[0]!.reversalEntryNo).not.toBeNull();

    // THE EXACT MIRROR — the posted legs with every direction swapped
    // and NOTHING else touched (Σ DR = Σ CR).
    const mirror = await withTenant(TENANT_W324, async () => {
      const entry = await journalStore.findEntryById(reversalRun.posted[0]!.reversalJournalId);
      return { entry: entry!, lines: await journalStore.listLines(entry!.id) };
    });
    expect(mirror.entry.entryDate).toBe("2026-02-01");
    expect(mirror.entry.reversalOfId).toBe(accrualJournalId);
    expect(mirror.entry.sourceType).toBe("recurring_journal");
    // The engine's INV-013 operation component — the 0011
    // ck_journal_entries_operation_shape band `^[a-z_][a-z0-9_]{1,29}$`
    // (no colons, no hyphens — the domain's own `reverse_{YYYYMM}` shape).
    expect(mirror.entry.operation).toBe("reverse_202601");
    const accrualLines = await withTenant(TENANT_W324, async () =>
      journalStore.listLines(accrualJournalId),
    );
    expect(mirror.lines).toHaveLength(accrualLines.length);
    for (const line of accrualLines) {
      const counterpart = mirror.lines.find(
        (candidate) => candidate.accountId === line.accountId && candidate.amount === line.amount,
      );
      expect(counterpart).toBeDefined();
      expect(counterpart!.direction).toBe(line.direction === "DEBIT" ? "CREDIT" : "DEBIT");
    }
    const debit = mirror.lines
      .filter((line) => line.direction === "DEBIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    const credit = mirror.lines
      .filter((line) => line.direction === "CREDIT")
      .reduce((sum, line) => sum + Number(line.amount), 0);
    expect(debit).toBe(credit);
    expect(debit).toBe(6000);

    // THE PAIR STAMP — the template row's reversal_pair columns.
    const template = await withTenant(TENANT_W324, async () =>
      accrualStore.findAccrualTemplateById(utilitiesTemplateId),
    );
    expect(template!.accrualJournalId).toBe(accrualJournalId);
    expect(template!.reversalJournalId).toBe(reversalRun.posted[0]!.reversalJournalId);
  });

  it("THE REPLAYS (BR-119) — both legs exactly once: the replayed close run skips, the replayed reversal run finds nothing due, the per-template acts refuse typed", async () => {
    const closeReplay = await withTenant(TENANT_W324, async () =>
      service.runAccrualClose({ periodKey: "2026-01", actorId: ACTOR }),
    );
    expect(closeReplay.generated).toEqual([]);
    expect(closeReplay.skippedDuplicate).toHaveLength(1);
    expect(closeReplay.skippedDuplicate[0]!.draftId).not.toBeNull();

    const reversalReplay = await withTenant(TENANT_W324, async () =>
      service.runAccrualReversals({ periodKey: "2026-02", actorId: ACTOR }),
    );
    expect(reversalReplay.posted).toEqual([]);
    expect(reversalReplay.skippedDuplicate).toEqual([]);
    expect(reversalReplay.blocked).toEqual([]);

    await expect(
      withTenant(TENANT_W324, async () =>
        service.generateAccrualForPeriod(ACTOR, utilitiesTemplateId, "2026-01"),
      ),
    ).rejects.toMatchObject({ code: "ACCRUAL_PERIOD_ALREADY_GENERATED" });
    await expect(
      withTenant(TENANT_W324, async () =>
        service.reverseAccrualForPeriod(ACTOR, utilitiesTemplateId, "2026-02"),
      ),
    ).rejects.toMatchObject({ code: "ACCRUAL_REVERSAL_ALREADY_POSTED" });
    // The typed taxonomy classes (the unit spec's arms re-proven over
    // the real store).
    await withTenant(TENANT_W324, async () => {
      await expect(
        service.generateAccrualForPeriod(ACTOR, utilitiesTemplateId, "2026-01"),
      ).rejects.toThrow(AccrualPeriodAlreadyGeneratedError);
      await expect(
        service.reverseAccrualForPeriod(ACTOR, utilitiesTemplateId, "2026-02"),
      ).rejects.toThrow(AccrualReversalAlreadyPostedError);
    });
  });

  it("THE ORPHAN + THE CLOSE-CHECKLIST SECTION — the reversal never posts without its posted accrual; the section renders over the seeded fixtures (what released, what remains, what reverses tomorrow)", async () => {
    // A second accrual template whose January draft stays DRAFT (never
    // rides the approval path) — the orphan.
    rentTemplateId = await authorTemplate(
      "the January rent accrual",
      "EXPENSE_ACCRUAL",
      utilitiesAccount,
      accruedLiabilityAccount,
      "2500.0000",
    );
    const rentClose = await withTenant(TENANT_W324, async () =>
      service.runAccrualClose({ periodKey: "2026-01", actorId: ACTOR }),
    );
    expect(rentClose.generated).toHaveLength(1);
    const rentDraftId = rentClose.generated[0]!.draftId;

    // The reversal run lists the orphan BLOCKED (never posted without
    // its posted accrual); the per-template act refuses typed.
    const blockedRun = await withTenant(TENANT_W324, async () =>
      service.runAccrualReversals({ periodKey: "2026-02", actorId: ACTOR }),
    );
    expect(blockedRun.posted).toEqual([]);
    expect(blockedRun.blocked).toHaveLength(1);
    expect(blockedRun.blocked[0]!.templateId).toBe(rentTemplateId);
    expect(blockedRun.blocked[0]!.draftStatus).toBe("DRAFT");
    await expect(
      withTenant(TENANT_W324, async () =>
        service.reverseAccrualForPeriod(ACTOR, rentTemplateId, "2026-02"),
      ),
    ).rejects.toThrow(AccrualReversalOrphanedError);

    // A third template — its January draft rides the approval path to
    // POSTED (tomorrow's reversal); a fourth — authored, never run (the
    // pending template).
    phoneTemplateId = await authorTemplate(
      "the January phone accrual",
      "OTHER",
      utilitiesAccount,
      accruedLiabilityAccount,
      "1200.0000",
    );
    const phoneClose = await withTenant(TENANT_W324, async () =>
      service.runAccrualClose({ periodKey: "2026-01", actorId: ACTOR }),
    );
    expect(phoneClose.generated).toHaveLength(1);
    await withTenant(TENANT_W324, async () => {
      await journals.submit(ACTOR, phoneClose.generated[0]!.draftId);
      await journals.post(ACTOR, phoneClose.generated[0]!.draftId);
    });
    toolsTemplateId = await authorTemplate(
      "the January tools accrual",
      "OTHER",
      utilitiesAccount,
      accruedLiabilityAccount,
      "300.0000",
    );

    // THE CLOSE-CHECKLIST SECTION — the fold over the seeded fixtures.
    const section = await withTenant(TENANT_W324, async () =>
      service.closeChecklistSection("2026-01"),
    );
    expect(section.periodKey).toBe("2026-01");
    expect(section.nextPeriodKey).toBe("2026-02");
    expect(section.reversalDate).toBe("2026-02-01");
    // What remains: the pending template (authored, never run).
    expect(section.pendingTemplates.map((row) => row.templateId)).toEqual([toolsTemplateId]);
    // What released / what remains: the generated accruals fold.
    expect(section.generated).toHaveLength(3);
    const byTemplate = new Map(section.generated.map((row) => [row.templateId, row]));
    expect(byTemplate.get(utilitiesTemplateId)!.draftStatus).toBe("POSTED");
    expect(byTemplate.get(rentTemplateId)!.draftStatus).toBe("DRAFT");
    expect(byTemplate.get(phoneTemplateId)!.draftStatus).toBe("POSTED");
    expect(byTemplate.get(phoneTemplateId)!.reversalScheduledFor).toBe("2026-02-01");
    // What reverses tomorrow: the phone pair (the utilities pair
    // already reversed — the owed scan's NOT EXISTS excludes it).
    expect(section.reversalsTomorrow.map((row) => row.templateId)).toEqual([phoneTemplateId]);
    expect(section.reversalsTomorrow[0]!.reversalDate).toBe("2026-02-01");
    expect(section.reversalsTomorrow[0]!.accrualPeriodKey).toBe("2026-01");
    expect(section.reversalsOverdue).toEqual([]);
    // The totals fold ties.
    expect(section.totals).toEqual({
      templates: 4,
      pending: 1,
      generated: 3,
      awaitingApproval: 1,
      posted: 2,
      reversalsTomorrow: 1,
      reversalsOverdue: 0,
    });
    // The orphan draft never vanished from the register (the honest
    // surface — it awaits its approval).
    expect(rentDraftId).not.toBeNull();
  });
});
