import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { ensureTestDb, superuserClient } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PostingBudgetGuard } from "../../modules/budgeting/application/posting-guard";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { TaxResolverService } from "../../modules/tax/application/tax-resolver-service";
import { SalesInvoiceService } from "../../modules/sales/application/invoices";
import { AccountService } from "../../modules/treasury/application/account-service";
import { DunningService } from "../../modules/sales/application/dunning";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import type { EmailService } from "../../modules/notifications/application/email-service";
import { TaskService } from "../../modules/crm/application/task-service";
import { CreditScoringService } from "../../modules/crm/application/credit-scoring-service";
import * as scoreStore from "../../modules/crm/infrastructure/credit-score.store";
import { CreditScoreNotFoundError } from "../../modules/crm/domain/crm-errors";

/**
 * PHASE-060 (W-187 — T-14, dated 2026-12-12) ·
 * `credit-scoring.db.spec` — THE CREDIT-SCORING ENGINE (the acceptance #8's
 * own proof: «automated triggers (aging/exposure thresholds) create review
 * tasks with score-class changes audited; the surface complements — never
 * duplicates — the dunning ladder from PHASE-039» — D-15's letter), against
 * the REAL embedded PostgreSQL through the REAL posting engine (the AR
 * subledger items), the REAL TaskService (the crm_tasks substrate), and the
 * REAL DunningService.recordReview (the 039 flip path):
 *
 * - S1 **THE FACTOR FOLD + THE TRIGGER LAWS**: on a mixed fixture (an
 *   on-time-settled invoice + a late-settled one + a current open one + a
 *   61-90-day-aged open one, against a 10,000 limit) the compute lands the
 *   EXACT score (49 = 40×0.2 + 30×0.7 + 30×(1−1/3)), the class D, the exact
 *   factors bundle (the on-time 0.2, the exposure 0.3, the aging buckets),
 *   the THREE named triggers (AGED_PAST_60_DAYS · ON_TIME_BELOW_FLOOR ·
 *   CLASS_D), the append-only score row + its audit event, ONE review task
 *   on the crm_tasks substrate (relatedType PARTNER, the standing prefix),
 *   the score row's reviewTaskId link, and THE CLASS FLIP through the 039
 *   path (the partner row flipped, the sales.credit_review_recorded audit
 *   event, the blocked-class collections notification — D is the default
 *   blocked class).
 * - S2 **THE DEDUPE LAW + THE NO-FLIP LAW**: the second compute (nothing
 *   changed) mints the SECOND score row (append-only history) but NO
 *   second task (the OPEN-standing probe dedupes; the row links the SAME
 *   task) and NO second review event (derived D == standing D — the flip
 *   rides only on a CHANGE; the register row itself is the record).
 * - S3 **THE RE-ARM**: completing the standing task re-arms the trigger —
 *   the third compute mints a NEW review task (the completed one no longer
 *   dedupes), the newest row links it.
 * - S4 **THE RENORMALIZATION LAWS**: a partner with no invoice history and
 *   no limit renders BOTH factors null — the score renormalizes over the
 *   aging factor alone (30/30 → 100, class A), NO trigger fires, NO task
 *   mints, and the A-flip still rides the 039 path (never a second write).
 * - S5 **THE A7 + THE ISOLATION FLOOR**: an unknown partner id renders the
 *   typed not-found; the SAME partner id under ANOTHER tenant renders the
 *   IDENTICAL not-found (RLS — no existence disclosure); the register +
 *   history reads return ZERO rows cross-tenant.
 * - S6 **THE SWEEP**: the bounded workset (the CUSTOMERs with posted-credit
 *   invoice activity — the no-history partner NEVER enters it) + the
 *   idempotence: the sweep's recompute scores the partner, links the
 *   STANDING task, and flips NOTHING (derived == standing — the sweep is a
 *   converging nightly pass, never a flip machine).
 */

const TENANT_CR = "66185660-6600-4600-8660-661856601877";
const TENANT_OTHER = "66185660-6600-4600-8660-661856601878";
const ACTOR_CR = "66185660-0000-4600-8660-0000000000c7";
const PARTNER_CR = "66185660-0000-4600-8660-0000000000d7";
const PARTNER_NA = "66185660-0000-4600-8660-0000000000d8";

const audit = new AuditService(new DrizzleAuditStore());
const posting = new PostingService(audit, new PartnerSubledgerService(), new PostingBudgetGuard(audit));
const inbox = new InboxService();
const email = { enqueue: async () => undefined } as unknown as EmailService;
const tasks = new TaskService(audit, inbox, email);
const salesInvoices = new SalesInvoiceService(audit, posting, new NumberingService(audit), new TaxResolverService());
const dunning = new DunningService(audit, posting, inbox, salesInvoices);
const scoring = new CreditScoringService(audit, tasks, dunning);

let su: Client;
let branchId = "";
let arControlId = "";
/** The TREASURY register row (the receipts' cash_account_id FK). */
let cashAccountId = "";
/** The GL cash account (the posting legs' target — INV-004 leaf). */
let cashGlId = "";

/** The 15th day of the month `offset` months from the spec clock (UTC). */
function monthDay(offset: number): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 15))
    .toISOString()
    .slice(0, 10);
}

/** The 20th of the current month — the spec's as-of anchor. */
function asOfDate(): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 20))
    .toISOString()
    .slice(0, 10);
}

function plusDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** A REAL posted AR subledger item anchored on the given invoice id (the
 * forecasting spec's postArItem idiom — the posting engine writes the
 * partner-bearing DEBIT row). Returns the journal entry's id — the
 * subledger row ids are read AFTER the UoW commits (a superuser read
 * inside the ambient transaction cannot see uncommitted rows). */
async function postArItem(invoiceId: string, amount: string, entryDate: string): Promise<string> {
  const result = await posting.post({
    source: { docType: "sales_invoice", docId: invoiceId, operation: "post" },
    entryDate,
    description: { en: `W187 AR item ${invoiceId}`, ar: "بند مدين" },
    currency: "SAR",
    lines: [
      { accountId: arControlId, direction: "DEBIT", amount, partnerId: PARTNER_CR },
      { accountId: cashGlId, direction: "CREDIT", amount },
    ],
  });
  return result.journalEntryId;
}

/** The direct-SQL POSTED invoice row anchored on the posted journal (the
 * forecasting spec's seedInvoice idiom — the fixture's own register). */
async function seedInvoice(invoiceId: string, invoiceDate: string, dueDate: string, journalId: string, total: string): Promise<void> {
  await su.query(
    `INSERT INTO sales_invoices (id, tenant_id, branch_id, customer_id, kind,
                                  invoice_no, invoice_date, due_date, currency_code, status,
                                  posting_date, posted_by, posted_at, posted_journal_id,
                                  total_net, total_tax, total_gross)
     VALUES ($1, $2, $3, $4, 'CREDIT', $5, $6::date, $7::date, 'SAR', 'POSTED',
             $6::date, $8::uuid, now(), $9::uuid, $10::numeric, 0, $10::numeric)
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [invoiceId, TENANT_CR, branchId, PARTNER_CR, `W187-${invoiceId.slice(-12)}`, invoiceDate, dueDate, ACTOR_CR, journalId, total],
  );
}

/** A direct-SQL POSTED receipt (the fold reads status + value_date only). */
async function seedReceipt(receiptId: string, valueDate: string, amount: string): Promise<void> {
  await su.query(
    `INSERT INTO receipts (id, tenant_id, status, receipt_no, cash_account_id, partner_id,
                           method, payer_name, currency_code, amount, value_date, allocated_amount,
                           fx_gain_loss, posted_journal_id, posted_by, posted_at)
     VALUES ($1, $2, 'POSTED', $3, $4, $5, 'CASH', 'W187 Payer', 'SAR', $6::numeric, $7::date, $6::numeric,
             0, gen_random_uuid(), $8::uuid, now())
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [receiptId, TENANT_CR, `RCV-W187-${receiptId.slice(-12)}`, cashAccountId, PARTNER_CR, amount, valueDate, ACTOR_CR],
  );
}

async function seedAllocation(receiptId: string, openItemId: string, amount: string): Promise<void> {
  await su.query(
    `INSERT INTO treasury_allocations (id, tenant_id, receipt_id, open_item_id, amount)
     VALUES (gen_random_uuid(), $1, $2, $3, $4::numeric)`,
    [TENANT_CR, receiptId, openItemId, amount],
  );
}

async function countRows(sqlText: string, params: unknown[]): Promise<number> {
  const rows = await su.query<{ n: number }>(sqlText, params);
  return rows.rows[0]?.n ?? 0;
}

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();

  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W187 (credit scoring)', 'مستأجر التقييم الائتماني', 'SAR', 'SA', 'Asia/Riyadh'),
       ($2, 'Tenant W187B (isolation)', 'مستأجر العزل', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_CR, TENANT_OTHER],
  );
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status) VALUES
       ($1, 'w187-actor@fixture.test', 'W187 Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [ACTOR_CR],
  );

  await withTenant(TENANT_CR, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics, insertBranch } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const { findActivePurpose, findAccountByCode } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const ar = await findActivePurpose("AR_CONTROL");
    const cashGl = await findAccountByCode("1111");
    if (ar === undefined || cashGl === undefined) {
      throw new Error("W187 fixture accounts missing");
    }
    arControlId = ar.accountId;
    cashGlId = cashGl.id;
    // The receipts' cash_account_id rides the TREASURY register (the
    // cash_accounts table — the fixtures' own AccountService discipline),
    // anchored on the 1111 GL cash account.
    const treasuryAccounts = new AccountService(audit);
    const cash = await treasuryAccounts.open({
      name: "W187 Cash",
      nameAr: "صندوق W187",
      type: "CASH",
      accountId: cashGl.id,
      branchId: null,
      currencyCode: "SAR",
      actorId: ACTOR_CR,
    });
    cashAccountId = cash.id;
    const branchRow = await insertBranch({
      code: "W187-HQ",
      name: "W187 Headquarters",
      nameAr: "المركز الرئيسي",
      address: null,
    });
    branchId = branchRow.id;

    // The fiscal years covering the factor window (the forecasting
    // spec's own discipline — the posting engine's PERIOD_NOT_FOUND
    // floor rides the createYear-covered months).
    const { PeriodService } = await import(
      "../../modules/accounting/application/period-service"
    );
    const periods = new PeriodService(audit);
    const nowYear = new Date().getUTCFullYear();
    for (const year of new Set([nowYear - 1, nowYear])) {
      try {
        await periods.createYear(ACTOR_CR, {
          name: `FY${year}`,
          startDate: `${year}-01-01`,
          endDate: `${year}-12-31`,
        });
      } catch {
        // A re-run against a persisted database may already carry the
        // year — the fixture set's ON CONFLICT discipline.
      }
    }
  });

  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, status, credit_limit) VALUES
       ($1, $2, 'CUSTOMER', 'W187-CR', 'W187 Credit Customer', 'عميل التقييم', 'ACTIVE', 10000),
       ($3, $2, 'CUSTOMER', 'W187-NA', 'W187 No-Activity Customer', 'عميل بلا نشاط', 'ACTIVE', NULL)
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PARTNER_CR, TENANT_CR, PARTNER_NA],
  );

  // The four-invoice factor fixture (all inside the 365-day lookback from
  // the 20th of the current month):
  // - A: 1,000 settled ON TIME (the receipt lands five days before due);
  // - B: 1,000 settled LATE (the receipt lands a month past due);
  // - C: 2,000 open, CURRENT (due ~the 25th of THIS month — after asOf);
  // - D: 1,000 open, AGED 61-90 (due the 25th of three months back —
  //   84..88 days past due at the 20th, solidly inside the bucket).
  const invA = "66185660-0000-4600-8660-0000000000e1";
  const invB = "66185660-0000-4600-8660-0000000000e2";
  const invC = "66185660-0000-4600-8660-0000000000e3";
  const invD = "66185660-0000-4600-8660-0000000000e4";

  const entryA = monthDay(-2);
  const entryC = monthDay(-1);
  const entryD = monthDay(-3);
  const journalIds = await withTenant(TENANT_CR, async () => {
    const jA = await postArItem(invA, "1000.0000", entryA);
    const jB = await postArItem(invB, "1000.0000", entryA);
    const jC = await postArItem(invC, "2000.0000", entryC);
    const jD = await postArItem(invD, "1000.0000", entryD);
    return [jA, jB, jC, jD] as const;
  });
  // The committed-register reads (the su reads ride AFTER the UoW).
  await seedInvoice(invA, entryA, plusDays(entryA, 10), journalIds[0], "1000.0000");
  await seedInvoice(invB, entryA, plusDays(entryA, 10), journalIds[1], "1000.0000");
  await seedInvoice(invC, entryC, plusDays(entryC, 40), journalIds[2], "2000.0000");
  await seedInvoice(invD, entryD, plusDays(entryD, 10), journalIds[3], "1000.0000");

  // The receipts + allocations (the fold reads status + value_date only).
  const receiptA = "66185660-0000-4600-8660-0000000000aa";
  const receiptB = "66185660-0000-4600-8660-0000000000ab";
  await seedReceipt(receiptA, plusDays(entryA, 5), "1000.0000"); // on time
  await seedReceipt(receiptB, monthDay(-1), "1000.0000"); // late
  await seedAllocation(receiptA, await openItemOf(su, TENANT_CR, invA), "1000.0000");
  await seedAllocation(receiptB, await openItemOf(su, TENANT_CR, invB), "1000.0000");
});

async function openItemOf(client: Client, tenantId: string, invoiceId: string): Promise<string> {
  const rows = await client.query<{ id: string }>(
    `SELECT id FROM partner_subledger_entries
      WHERE tenant_id = $1 AND source_type = 'sales_invoice' AND source_id = $2 AND direction = 'DEBIT'
      LIMIT 1`,
    [tenantId, invoiceId],
  );
  return rows.rows[0]!.id;
}

afterAll(async () => {
  await su.end();
  await closeDb();
});

describe("PHASE-060 W-187 the credit-scoring engine (T-14 — D-15)", () => {
  it("S1: the factor fold lands the EXACT score + class + factors; the trigger laws mint ONE review task; the class flip rides the 039 path", async () => {
    const asOf = asOfDate();
    const outcome = await withTenant(TENANT_CR, () =>
      scoring.compute({ partnerId: PARTNER_CR, asOf, actorId: ACTOR_CR }),
    );

    // The derivation: 40×0.2 + 30×(1−0.3) + 30×(1−1/3) = 8 + 21 + 20 = 49.
    expect(outcome.derivation.score).toBe(49);
    expect(outcome.derivation.scoreClass).toBe("D");
    expect(outcome.score.score).toBe(49);
    expect(outcome.score.scoreClass).toBe("D");
    expect(outcome.score.partnerId).toBe(PARTNER_CR);
    // The factors bundle — exact.
    expect(outcome.derivation.factors.onTimeRatio).toBe(0.2);
    expect(outcome.derivation.factors.invoiced).toBe("5000.0000");
    expect(outcome.derivation.factors.settled).toBe("2000.0000");
    expect(outcome.derivation.factors.settledOnTime).toBe("1000.0000");
    expect(outcome.derivation.factors.openArBase).toBe("3000.0000");
    expect(outcome.derivation.factors.exposureRatio).toBe(0.3);
    expect(outcome.derivation.factors.aging).toEqual({
      current: "2000.0000",
      d1_30: "0.0000",
      d31_60: "0.0000",
      d61_90: "1000.0000",
      over90: "0.0000",
    });
    expect(outcome.derivation.factors.weights).toEqual({
      paymentBehavior: 40,
      exposure: 30,
      aging: 30,
      renormalizedOver: 100,
    });
    // The THREE named triggers (exposure 0.3 < 0.9 never fires).
    expect(outcome.derivation.factors.triggers).toEqual([
      "AGED_PAST_60_DAYS",
      "ON_TIME_BELOW_FLOOR",
      "CLASS_D",
    ]);
    // The flip happened (NULL → D) through the 039 path.
    expect(outcome.classFlipped).toBe(true);

    // ONE review task on the crm_tasks substrate.
    expect(outcome.reviewTaskId).not.toBeNull();
    const taskRows = await su.query<{ id: string; related_type: string; related_id: string; status: string; title: string }>(
      `SELECT id, related_type, related_id, status, title FROM crm_tasks
        WHERE tenant_id = $1 AND related_id = $2`,
      [TENANT_CR, PARTNER_CR],
    );
    expect(taskRows.rows).toHaveLength(1);
    expect(taskRows.rows[0]).toMatchObject({
      related_type: "PARTNER",
      status: "OPEN",
    });
    expect(taskRows.rows[0]!.title).toContain("Credit review — W187-CR");
    // The score row links the task (the register's own column).
    expect(outcome.score.reviewTaskId).toBe(taskRows.rows[0]!.id);

    // THE CLASS FLIP — through the 039 path (never a second write): the
    // partner row flipped + the review event + the blocked-class
    // collections notification (D = the default blocked class).
    const partner = await su.query<{ credit_score_class: string }>(
      `SELECT credit_score_class FROM partners WHERE tenant_id = $1 AND id = $2`,
      [TENANT_CR, PARTNER_CR],
    );
    expect(partner.rows[0]!.credit_score_class).toBe("D");
    expect(
      await countRows(
        `SELECT count(*)::int AS n FROM audit_events
          WHERE tenant_id = $1 AND action = 'sales.credit_review_recorded' AND entity_id = $2`,
        [TENANT_CR, PARTNER_CR],
      ),
    ).toBe(1);
    expect(
      await countRows(
        `SELECT count(*)::int AS n FROM audit_events
          WHERE tenant_id = $1 AND action = 'sales.credit_score_computed' AND entity_id = $2`,
        [TENANT_CR, PARTNER_CR],
      ),
    ).toBe(1);
    expect(
      await countRows(
        `SELECT count(*)::int AS n FROM notifications
          WHERE tenant_id = $1 AND dedupe_key = $2`,
        [TENANT_CR, `credit-class-blocked:${PARTNER_CR}:D`],
      ),
    ).toBe(1);
  });

  it("S2: the dedupe law — the second compute mints the history row but NEVER a second task; the no-flip law — derived == standing flips nothing", async () => {
    const asOf = asOfDate();
    const second = await withTenant(TENANT_CR, () =>
      scoring.compute({ partnerId: PARTNER_CR, asOf, actorId: ACTOR_CR }),
    );
    expect(second.derivation.score).toBe(49);
    expect(second.classFlipped).toBe(false);

    // The append-only history: TWO rows now.
    const history = await withTenant(TENANT_CR, () => scoring.history(PARTNER_CR, 10));
    expect(history).toHaveLength(2);

    // Still ONE task (the OPEN-standing probe deduped); the newest row
    // links the SAME standing task.
    const taskCount = await countRows(
      `SELECT count(*)::int AS n FROM crm_tasks WHERE tenant_id = $1 AND related_id = $2`,
      [TENANT_CR, PARTNER_CR],
    );
    expect(taskCount).toBe(1);
    expect(second.score.reviewTaskId).toBe(history[1]!.reviewTaskId);
    expect(second.score.reviewTaskId).toBe(history[0]!.reviewTaskId);

    // The review event count is UNCHANGED (no flip → no recordReview).
    expect(
      await countRows(
        `SELECT count(*)::int AS n FROM audit_events
          WHERE tenant_id = $1 AND action = 'sales.credit_review_recorded' AND entity_id = $2`,
        [TENANT_CR, PARTNER_CR],
      ),
    ).toBe(1);
  });

  it("S3: the re-arm — completing the standing task lets the next triggered compute mint a NEW review task", async () => {
    const standing = await withTenant(TENANT_CR, () => scoreStore.openCreditReviewTaskId(PARTNER_CR));
    expect(standing).not.toBeNull();
    await withTenant(TENANT_CR, () => tasks.complete(standing!, ACTOR_CR));

    const asOf = asOfDate();
    const third = await withTenant(TENANT_CR, () =>
      scoring.compute({ partnerId: PARTNER_CR, asOf, actorId: ACTOR_CR }),
    );
    expect(third.derivation.factors.triggers.length).toBeGreaterThan(0);
    expect(third.reviewTaskId).not.toBeNull();
    expect(third.reviewTaskId).not.toBe(standing);

    const taskCount = await countRows(
      `SELECT count(*)::int AS n FROM crm_tasks WHERE tenant_id = $1 AND related_id = $2`,
      [TENANT_CR, PARTNER_CR],
    );
    expect(taskCount).toBe(2);
    expect(third.score.reviewTaskId).toBe(third.reviewTaskId);
  });

  it("S4: the renormalization laws — no history + no limit renders both factors null; NO trigger fires; the A-flip still rides the 039 path", async () => {
    const asOf = asOfDate();
    const outcome = await withTenant(TENANT_CR, () =>
      scoring.compute({ partnerId: PARTNER_NA, asOf, actorId: ACTOR_CR }),
    );
    expect(outcome.derivation.score).toBe(100);
    expect(outcome.derivation.scoreClass).toBe("A");
    expect(outcome.derivation.factors.onTimeRatio).toBeNull();
    expect(outcome.derivation.factors.exposureRatio).toBeNull();
    expect(outcome.derivation.factors.weights).toEqual({
      paymentBehavior: null,
      exposure: null,
      aging: 30,
      renormalizedOver: 30,
    });
    expect(outcome.derivation.factors.triggers).toEqual([]);
    expect(outcome.reviewTaskId).toBeNull();
    expect(outcome.classFlipped).toBe(true);

    // The no-activity partner flipped to A through the 039 path.
    const partner = await su.query<{ credit_score_class: string }>(
      `SELECT credit_score_class FROM partners WHERE tenant_id = $1 AND id = $2`,
      [TENANT_CR, PARTNER_NA],
    );
    expect(partner.rows[0]!.credit_score_class).toBe("A");
    // NO blocked-class notification (A is not the blocked class).
    expect(
      await countRows(
        `SELECT count(*)::int AS n FROM notifications
          WHERE tenant_id = $1 AND dedupe_key = $2`,
        [TENANT_CR, `credit-class-blocked:${PARTNER_NA}:A`],
      ),
    ).toBe(0);
  });

  it("S5: the A7 + the isolation floor — unknown == foreign on the compute; cross-tenant reads return ZERO rows", async () => {
    const asOf = asOfDate();
    // Unknown id — the typed not-found.
    await expect(
      withTenant(TENANT_CR, () =>
        scoring.compute({ partnerId: "66185660-0000-4600-8660-0000000000ff", asOf, actorId: ACTOR_CR }),
      ),
    ).rejects.toBeInstanceOf(CreditScoreNotFoundError);
    // The SAME partner id under ANOTHER tenant — the IDENTICAL not-found
    // (RLS: no existence disclosure).
    await expect(
      withTenant(TENANT_OTHER, () =>
        scoring.compute({ partnerId: PARTNER_CR, asOf, actorId: ACTOR_CR }),
      ),
    ).rejects.toBeInstanceOf(CreditScoreNotFoundError);
    // The register + the history read ZERO rows cross-tenant.
    const register = await withTenant(TENANT_OTHER, () => scoring.register(200));
    expect(register).toHaveLength(0);
    const history = await withTenant(TENANT_OTHER, () => scoring.history(PARTNER_CR, 10));
    expect(history).toHaveLength(0);
    // Under the owning tenant, the register carries BOTH partners with
    // the 039 profile join.
    const own = await withTenant(TENANT_CR, () => scoring.register(200));
    expect(own).toHaveLength(2);
    const crRow = own.find((row) => row.partnerId === PARTNER_CR)!;
    expect(crRow.creditScoreClass).toBe("D");
    expect(crRow.creditLimit).toBe("10000.0000");
    expect(crRow.score).toBe(49);
    const naRow = own.find((row) => row.partnerId === PARTNER_NA)!;
    expect(naRow.creditScoreClass).toBe("A");
    expect(naRow.creditLimit).toBeNull();
  });

  it("S6: the sweep — the workset bound (the no-activity partner NEVER enters); the recompute converges (no second flip, the standing task linked)", async () => {
    const asOf = asOfDate();
    // The workset: ONLY the partner with posted-credit activity.
    const workset = await withTenant(TENANT_CR, () => scoreStore.customersWithCreditActivity(200));
    expect(workset).toContain(PARTNER_CR);
    expect(workset).not.toContain(PARTNER_NA);

    const before = await withTenant(TENANT_CR, () => scoring.history(PARTNER_CR, 10));
    const sweep = await withTenant(TENANT_CR, () => scoring.sweep({ asOf }));
    expect(sweep.scanned).toBe(1);
    expect(sweep.scored).toBe(1);
    expect(sweep.triggers).toBe(1);
    expect(sweep.flips).toBe(0); // derived D == standing D — the idempotence

    // The sweep minted the FOURTH history row, linked the STANDING task
    // (still exactly TWO tasks), and flipped nothing.
    const after = await withTenant(TENANT_CR, () => scoring.history(PARTNER_CR, 10));
    expect(after).toHaveLength(before.length + 1);
    expect(after[0]!.reviewTaskId).not.toBeNull();
    expect(
      await countRows(
        `SELECT count(*)::int AS n FROM crm_tasks WHERE tenant_id = $1 AND related_id = $2`,
        [TENANT_CR, PARTNER_CR],
      ),
    ).toBe(2);
    expect(
      await countRows(
        `SELECT count(*)::int AS n FROM audit_events
          WHERE tenant_id = $1 AND action = 'sales.credit_review_recorded' AND entity_id = $2`,
        [TENANT_CR, PARTNER_CR],
      ),
    ).toBe(1);
  });
});
