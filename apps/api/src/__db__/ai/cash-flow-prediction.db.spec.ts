import { beforeAll, describe, expect, it } from "vitest";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, superuserClient } from "../test-db";
import { sql } from "drizzle-orm";

import { requireTenantContext, withTenant } from "../../infra/db/tenant-context";
import type { TenantDb } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingBudgetGuard } from "../../modules/budgeting/application/posting-guard";
import { JournalService } from "../../modules/accounting/application/journal-service";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { SettlementCore } from "../../modules/treasury/application/fx-settlement";
import { ReceiptService } from "../../modules/treasury/application/receipt-service";
import { PaymentService } from "../../modules/treasury/application/payment-service";
import { PettyCashGuard } from "../../modules/treasury/application/petty-cash-service";
import { AllocationService } from "../../modules/treasury/application/allocation-service";
import { AccountService } from "../../modules/treasury/application/account-service";
import { CashFlowPredictionService } from "../../modules/ai/application/cash-flow-prediction-service";

/**
 * PHASE-064 (W-259 — T-11) · `cash-flow-prediction.db.spec` — THE
 * CASH-FLOW PREDICTION over the REAL services + the REAL data (D-06
 * THE DETERMINISTIC SUBSTRATE; the phase doc §2 item 4 + DF-31 — the
 * advisory panel's own substrate):
 *
 * - THE HISTORY: five settled AR invoices (posted through the REAL
 *   PostingService + the REAL ReceiptService [allocated + posted]) and
 *   five settled AP invoices (the REAL PaymentService) — the tenant's
 *   own payment behavior: the AR delay samples [0, 3, 5, 12, 20] →
 *   p25 3 · p50 5 · p75 12; the AP delay samples [1, 2, 2, 4, 6] →
 *   p25 2 · p50 2 · p75 4.
 * - THE OPEN ITEMS: one dated AR invoice (+ the undated one riding the
 *   due-NOW fallback) + one dated AP invoice + one ACTIVE FIXED
 *   recurring cash template (the machinery's own cadence).
 * - (i) THE CONFIDENCE BLOCK: the sample counts + the percentiles +
 *   the thick flags + the advisory marker.
 * - (ii) THE THREE SCENARIOS DIVERGE on the open AR item's week: the
 *   optimistic (+3) lands week 2026-12-07 · the median (+5) week
 *   2026-12-14 · the conservative (+12) week 2026-12-21 — the
 *   explicit confidence range; the AP (+2/+2/+4) stays in the
 *   2026-12-14 week in every scenario.
 * - (iii) THE UNDATED FALLBACK + THE RECURRING: both bucket in the
 *   as-of week (2026-11-30) in EVERY scenario (the recurring rides
 *   its own machinery date verbatim, never delay-calibrated).
 * - (iv) THE EPHEMERAL LAW: the prediction staged NOTHING (no
 *   ai_suggestions row, no ai_interactions row, no ai_cost_ledgers
 *   row — the D-06 proof) — ADVISORY ONLY.
 */
const TENANT_CF = "640a0000-0000-4000-8000-000000000001";
const CF_ACTOR = "640a0000-0000-4000-8000-000000000064";
const CF_CUST = "640a0000-0000-4000-8000-0000000000c1";
const CF_SUPP = "640a0000-0000-4000-8000-0000000000c2";

const audit = new AuditService(new DrizzleAuditStore());
const guardedPosting = new PostingService(
  audit,
  new PartnerSubledgerService(),
  new PostingBudgetGuard(audit),
);
const journals = new JournalService(audit, guardedPosting);
const settlement = new SettlementCore(audit, guardedPosting, new NumberingService(audit));
const receipts = new ReceiptService(audit, settlement);
const payments = new PaymentService(audit, settlement, new PettyCashGuard(audit));
const allocations = new AllocationService(audit);
const treasuryAccounts = new AccountService(audit);
const predictionService = new CashFlowPredictionService();

let suClient: Awaited<ReturnType<typeof superuserClient>>;

/** The ambient transaction (the stores' own local-helper pattern). */
function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("the fixture requires an ambient tenant scope");
  }
  return context.tx;
}
let arControlId = "";
let apControlId = "";
let revenueGlId = "";
let rentGlId = "";
let cashGlId = "";
let cashAccountId = "";
let branchId = "";


/** The posted sales-invoice face — the AMBIENT transaction (the whole
 * fixture rides one withTenant; the branch + the journal are visible
 * to the FK checks inside the same tx; the su plane cannot see the
 * uncommitted fixture — the W-59 su-plane lesson inverted for the
 * single-tx fixture). */
async function insertSalesInvoiceFace(
  docId: string,
  invoiceNo: string,
  dueDate: string | null,
  journalEntryId: string,
): Promise<void> {
  await tenantTx().execute(sql`
    INSERT INTO sales_invoices (id, tenant_id, branch_id, customer_id, kind, invoice_no, invoice_date,
                                due_date, currency_code, posting_date, posted_by, posted_at, posted_journal_id, status)
    VALUES (${docId}, erp.current_tenant_id(), ${branchId}, ${CF_CUST}, 'CREDIT', ${invoiceNo}, '2026-11-01',
            ${dueDate}, 'SAR', '2026-11-01', ${CF_ACTOR}, now(), ${journalEntryId}, 'POSTED')
    ON CONFLICT (id) DO NOTHING
  `);
}

/** The posted supplier-invoice face — the same ambient shape. */
async function insertSupplierInvoiceFace(
  docId: string,
  invoiceNo: string,
  internalNo: string,
  dueDate: string,
  journalEntryId: string,
): Promise<void> {
  await tenantTx().execute(sql`
    INSERT INTO supplier_invoices (id, tenant_id, branch_id, supplier_id, invoice_no, internal_no,
                                  invoice_date, due_date, currency_code, posting_date, posted_by, posted_at, posted_journal_id, status)
    VALUES (${docId}, erp.current_tenant_id(), ${branchId}, ${CF_SUPP}, ${invoiceNo}, ${internalNo}, '2026-11-01',
            ${dueDate}, 'SAR', '2026-11-01', ${CF_ACTOR}, now(), ${journalEntryId}, 'POSTED')
    ON CONFLICT (id) DO NOTHING
  `);
}

/** The posted AR journal + the settled invoice's face + the allocated
 * posted receipt — ONE delay sample (the settlement date − the due
 * date). */
async function settledArInvoice(dueDate: string, settledOn: string): Promise<void> {
  const docId = generateUuidV7();
  const posted = await guardedPosting.post({
    source: { docType: "sales_invoice", docId, operation: "post" },
    entryDate: "2026-11-01",
    description: { en: "CF settled AR item", ar: "بند مدين مسدَّد" },
    currency: "SAR",
    lines: [
      { accountId: arControlId, direction: "DEBIT", amount: "100.0000", partnerId: CF_CUST },
      { accountId: revenueGlId, direction: "CREDIT", amount: "100.0000" },
    ],
  });
  await insertSalesInvoiceFace(
    docId,
    `CF-AR-${dueDate}`,
    dueDate,
    posted.journalEntryId,
  );
  const openItems = await allocations.openItems({ side: "AR", limit: 500 });
  const item = openItems.find((row) => row.sourceId === docId);
  if (item === undefined) throw new Error(`the settled AR open item not found: ${docId}`);
  const receipt = await receipts.create({
    cashAccountId,
    partnerId: CF_CUST,
    method: "CASH",
    payerName: "CF Customer",
    currencyCode: "SAR",
    amount: "100.0000",
    exchangeRate: null,
    valueDate: settledOn,
    reference: null,
    description: "CF settled AR collection",
    descriptionAr: "تحصيل مسدَّد",
    actorId: CF_ACTOR,
  });
  await allocations.setAllocations({
    docType: "receipt",
    docId: receipt.id,
    allocations: [{ openItemId: item.id, amount: "100.0000" }],
    actorId: CF_ACTOR,
  });
  await receipts.post(receipt.id, CF_ACTOR);
}

/** The AP mirror — the tenant's own payment behavior. */
async function settledApInvoice(dueDate: string, settledOn: string): Promise<void> {
  const docId = generateUuidV7();
  const posted = await guardedPosting.post({
    source: { docType: "supplier_invoice", docId, operation: "post" },
    entryDate: "2026-11-01",
    description: { en: "CF settled AP item", ar: "بند دائن مسدَّد" },
    currency: "SAR",
    lines: [
      { accountId: rentGlId, direction: "DEBIT", amount: "100.0000" },
      { accountId: apControlId, direction: "CREDIT", amount: "100.0000", partnerId: CF_SUPP },
    ],
  });
  await insertSupplierInvoiceFace(
    docId,
    `CF-AP-${dueDate}`,
    `CF-AP-I-${dueDate}`,
    dueDate,
    posted.journalEntryId,
  );
  const openItems = await allocations.openItems({ side: "AP", limit: 500 });
  const item = openItems.find((row) => row.sourceId === docId);
  if (item === undefined) throw new Error(`the settled AP open item not found: ${docId}`);
  const payment = await payments.create({
    cashAccountId,
    partnerId: CF_SUPP,
    method: "CASH",
    payeeName: "CF Supplier",
    currencyCode: "SAR",
    amount: "100.0000",
    exchangeRate: null,
    valueDate: settledOn,
    reference: null,
    description: "CF settled AP payment",
    descriptionAr: "سداد مسدَّد",
    actorId: CF_ACTOR,
  });
  await allocations.setAllocations({
    docType: "payment",
    docId: payment.id,
    allocations: [{ openItemId: item.id, amount: "100.0000" }],
    actorId: CF_ACTOR,
  });
  await payments.post(payment.id, CF_ACTOR);
}

/** The OPEN (unsettled) AR/AP faces — the projection's targets. */
async function openArInvoice(docNo: string, amount: string, dueDate: string | null): Promise<void> {
  const docId = generateUuidV7();
  const posted = await guardedPosting.post({
    source: { docType: "sales_invoice", docId, operation: "post" },
    entryDate: "2026-11-25",
    description: { en: `CF open AR ${docNo}`, ar: "بند مدين مفتوح" },
    currency: "SAR",
    lines: [
      { accountId: arControlId, direction: "DEBIT", amount, partnerId: CF_CUST },
      { accountId: revenueGlId, direction: "CREDIT", amount },
    ],
  });
  await insertSalesInvoiceFace(docId, docNo, dueDate, posted.journalEntryId);
}

async function openApInvoice(docNo: string, amount: string, dueDate: string): Promise<void> {
  const docId = generateUuidV7();
  const posted = await guardedPosting.post({
    source: { docType: "supplier_invoice", docId, operation: "post" },
    entryDate: "2026-11-25",
    description: { en: `CF open AP ${docNo}`, ar: "بند دائن مفتوح" },
    currency: "SAR",
    lines: [
      { accountId: rentGlId, direction: "DEBIT", amount },
      { accountId: apControlId, direction: "CREDIT", amount, partnerId: CF_SUPP },
    ],
  });
  await insertSupplierInvoiceFace(docId, docNo, `${docNo}-I`, dueDate, posted.journalEntryId);
}

beforeAll(async () => {
  ensureTestDb();
  suClient = await superuserClient();
  await suClient.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'AI Cash-Flow (test)', 'توقع التدفق (فحص)', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_CF],
  );
  await suClient.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'cf-actor@testerp.local', 'AI Cash-Flow Actor', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [CF_ACTOR],
  );

  await withTenant(TENANT_CF, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics, insertBranch } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await seedMasterDataBasics();
    await provisionCoaTemplate();
    const { findAccountByCode, findActivePurpose } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const ar = await findActivePurpose("AR_CONTROL");
    const ap = await findActivePurpose("AP_CONTROL");
    const revenue = await findAccountByCode("4100");
    const rent = await findAccountByCode("5210");
    const cash = await findAccountByCode("1111");
    if (
      ar === undefined || ap === undefined || revenue === undefined ||
      rent === undefined || cash === undefined
    ) {
      throw new Error("CF fixture purposes/accounts missing");
    }
    arControlId = ar.accountId;
    apControlId = ap.accountId;
    revenueGlId = revenue.id;
    rentGlId = rent.id;
    cashGlId = cash.id;

    const branchRow = await insertBranch({
      code: "CF-HQ",
      name: "CF Headquarters",
      nameAr: "المركز الرئيسي",
      address: null,
    });
    branchId = branchRow.id;

    // The fiscal year + the REGULAR periods (the postings' own floor —
    // the posting engine refuses an uncovered date).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    await periods.createYear(CF_ACTOR, {
      name: "CF-FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });

    await suClient.query(
      `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, status) VALUES
         ($1, $2, 'CUSTOMER', 'CF-CUST', 'CF Customer', 'عميل', 'ACTIVE'),
         ($3, $2, 'SUPPLIER', 'CF-SUPP', 'CF Supplier', 'مورد', 'ACTIVE')
       ON CONFLICT (id, tenant_id) DO NOTHING`,
      [CF_CUST, TENANT_CF, CF_SUPP],
    );

    const opened = await treasuryAccounts.open({
      name: "CF Main Cash",
      nameAr: "الصندوق الرئيسي",
      type: "CASH",
      accountId: cashGlId,
      branchId: null,
      currencyCode: "SAR",
      actorId: CF_ACTOR,
    });
    cashAccountId = opened.id;

    // THE SETTLEMENT HISTORY — the AR delays [0, 3, 5, 12, 20] (the
    // due → settled pairs; every due date AFTER the invoice date per
    // the DDL's own CHECK) and the AP delays [1, 2, 2, 4, 6].
    await settledArInvoice("2026-11-02", "2026-11-02"); // 0
    await settledArInvoice("2026-11-03", "2026-11-06"); // 3
    await settledArInvoice("2026-11-05", "2026-11-10"); // 5
    await settledArInvoice("2026-11-08", "2026-11-20"); // 12
    await settledArInvoice("2026-11-10", "2026-11-30"); // 20
    await settledApInvoice("2026-11-02", "2026-11-03"); // 1
    await settledApInvoice("2026-11-04", "2026-11-06"); // 2
    await settledApInvoice("2026-11-06", "2026-11-08"); // 2
    await settledApInvoice("2026-11-08", "2026-11-12"); // 4
    await settledApInvoice("2026-11-10", "2026-11-16"); // 6

    // THE OPEN ITEMS — the projection's targets.
    await openArInvoice("CF-OPEN-AR-1", "1000.0000", "2026-12-10");
    // THE UNDATED AR ITEM: a posted AR debit WITHOUT a sales-invoice
    // face (the arOpenItemsAsOf read's own NULL-due-date shape — a
    // manual AR journal entry, never a source document; the
    // sales_invoices.due_date column is NOT NULL, so the undated
    // shape only arises faceless).
    await guardedPosting.post({
      source: { docType: "manual_ar", docId: generateUuidV7(), operation: "post" },
      entryDate: "2026-11-25",
      description: { en: "CF undated AR item", ar: "بند مدين بلا تاريخ استحقاق" },
      currency: "SAR",
      lines: [
        { accountId: arControlId, direction: "DEBIT", amount: "500.0000", partnerId: CF_CUST },
        { accountId: revenueGlId, direction: "CREDIT", amount: "500.0000" },
      ],
    });
    await openApInvoice("CF-OPEN-AP-1", "400.0000", "2026-12-15");

    // THE RECURRING cash template (the machinery's own cadence).
    await journals.createRecurring(CF_ACTOR, {
      name: "CF monthly cash collection",
      template: {
        lines: [
          { accountId: cashGlId, direction: "DEBIT", amount: "200.0000" },
          { accountId: revenueGlId, direction: "CREDIT", amount: "200.0000" },
        ],
        amountPolicy: "FIXED",
      },
      schedule: "MONTHLY",
      startDate: "2026-12-01",
      endDate: null,
      nextRunDate: "2026-12-01",
    });
  });
}, 240_000);

describe("PHASE-064 W-259 — the cash-flow prediction over the REAL services + the REAL data", () => {
  it("(i) THE CONFIDENCE BLOCK: the sample counts + the percentiles + the advisory marker", async () => {
    const prediction = await withTenant(TENANT_CF, () =>
      predictionService.predict({ asOf: "2026-12-01", horizonEnd: "2026-12-31" }),
    );
    expect(prediction.baseCurrency).toBe("SAR");
    expect(prediction.confidence.arSampleCount).toBe(5);
    expect(prediction.confidence.apSampleCount).toBe(5);
    expect(prediction.confidence.arDelay).toEqual({ p25: 3, p50: 5, p75: 12 });
    expect(prediction.confidence.apDelay).toEqual({ p25: 2, p50: 2, p75: 4 });
    expect(prediction.confidence.arThin).toBe(false);
    expect(prediction.confidence.apThin).toBe(false);
    expect(prediction.confidence.advisory).toBe(true);
  });

  it("(ii) THE THREE SCENARIOS DIVERGE on the open AR item's week — the explicit confidence range", async () => {
    const prediction = await withTenant(TENANT_CF, () =>
      predictionService.predict({ asOf: "2026-12-01", horizonEnd: "2026-12-31" }),
    );
    const [optimistic, median, conservative] = prediction.scenarios;
    // The delay mapping (the AR percentiles).
    expect(optimistic!.arDelayDays).toBe(3);
    expect(median!.arDelayDays).toBe(5);
    expect(conservative!.arDelayDays).toBe(12);
    // The open AR 1000 (due 2026-12-10): +3 → 2026-12-13 (week
    // 2026-12-07) · +5 → 2026-12-15 (week 2026-12-14) · +12 →
    // 2026-12-22 (week 2026-12-21) — the weeks DIVERGE.
    const inflowAt = (scenario: typeof optimistic, week: string): string =>
      scenario!.weeks.find((row) => row.weekStart === week)?.inflowBase ?? "0.0000";
    expect(inflowAt(optimistic, "2026-12-07")).toBe("1000.0000");
    expect(inflowAt(optimistic, "2026-12-14")).toBe("0.0000");
    expect(inflowAt(median, "2026-12-14")).toBe("1000.0000");
    expect(inflowAt(conservative, "2026-12-21")).toBe("1000.0000");
    expect(inflowAt(conservative, "2026-12-14")).toBe("0.0000");
    // The open AP 400 (due 2026-12-15): +2/+2/+4 → 2026-12-17/17/19 —
    // all inside the 2026-12-14 week in every scenario.
    for (const scenario of prediction.scenarios) {
      const week = scenario.weeks.find((row) => row.weekStart === "2026-12-14");
      expect(week?.outflowBase).toBe("400.0000");
    }
  });

  it("(iii) THE UNDATED FALLBACK + THE RECURRING ride the as-of week in EVERY scenario (the recurring never delay-calibrated)", async () => {
    const prediction = await withTenant(TENANT_CF, () =>
      predictionService.predict({ asOf: "2026-12-01", horizonEnd: "2026-12-31" }),
    );
    // 2026-12-01 is a Tuesday → the ISO week starts 2026-11-30.
    for (const scenario of prediction.scenarios) {
      const week = scenario.weeks.find((row) => row.weekStart === "2026-11-30");
      // The undated AR 500 (the due-NOW fallback) + the recurring 200.
      expect(week?.inflowBase).toBe("700.0000");
      expect(scenario.undatedFallback).toBe(1);
      // Nothing was forced outside the horizon.
      expect(scenario.excludedOutsideHorizon).toBe(0);
    }
  });

  it("(iv) THE EPHEMERAL LAW: the prediction staged NOTHING (the D-06 proof) — ADVISORY ONLY", async () => {
    await withTenant(TENANT_CF, () =>
      predictionService.predict({ asOf: "2026-12-01", horizonEnd: "2026-12-31" }),
    );
    const suggestions = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_suggestions WHERE tenant_id = $1`,
      [TENANT_CF],
    );
    expect(suggestions.rows[0]?.n).toBe("0");
    const interactions = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_interactions WHERE tenant_id = $1`,
      [TENANT_CF],
    );
    expect(interactions.rows[0]?.n).toBe("0");
    const costs = await suClient.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM ai_cost_ledgers WHERE tenant_id = $1`,
      [TENANT_CF],
    );
    expect(costs.rows[0]?.n).toBe("0");
  });
});
