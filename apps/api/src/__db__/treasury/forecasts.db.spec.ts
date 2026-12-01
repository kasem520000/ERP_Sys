import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { generateUuidV7 } from "@erp/domain-core";

import {
  ACTOR,
  APPROVER,
  ensureApprover,
  posting,
  setupAccountingFixture,
  su,
  withTenant,
} from "../accounting/fixtures";
import { JournalService } from "../../modules/accounting/application/journal-service";
import { PostingService } from "../../modules/accounting/application/posting-service";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PartnerSubledgerService } from "../../modules/partners/application/subledger-service";
import { PostingBudgetGuard } from "../../modules/budgeting/application/posting-guard";
import { AccountService } from "../../modules/treasury/application/account-service";
import { ReceiptService } from "../../modules/treasury/application/receipt-service";
import { SettlementCore } from "../../modules/treasury/application/fx-settlement";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { ForecastService } from "../../modules/treasury/application/forecast-service";
import { CashPositionService } from "../../modules/treasury/application/position-service";
import {
  ForecastInputInvalidError,
  ForecastStateError,
} from "../../modules/treasury/domain/treasury-errors";
import { BudgetVersionService } from "../../modules/budgeting/application/budget-version-service";
import { BudgetGridService } from "../../modules/budgeting/application/budget-grid-service";
import { ApprovalWorkflow } from "../../modules/budgeting/application/approval-workflow";
import { ConsumptionService } from "../../modules/budgeting/application/consumption-service";
import { listPeriodsOfYear } from "../../modules/budgeting/infrastructure/budgeting.store";

/**
 * PHASE-053 (W-59 — T-09/T-02, A-08/D-11) — THE FORECASTS + POSITION DB
 * SPEC (the acceptance #8 forecast arms over real PostgreSQL 16 through
 * the REAL services — the aging feeds' items seeded through the REAL
 * posting engine with partner stamps, the recurring schedule through the
 * REAL journal service, the budget through the REAL budgeting lifecycle,
 * the actuals through the REAL receipt service):
 *
 * - THE ASSEMBLY (the three feeds): the AR/AP aging open items land as
 *   INFLOW/OUTFLOW lines at their due dates (the modules' own open-items
 *   reads — the settled amounts' outstanding face), the recurring
 *   schedule's FIXED cash legs walk the machinery's own cadence, the
 *   ACTIVE budget's cash lines land at the fiscal period's end date; the
 *   per-currency conversion at the line's own rate; the RE_ENTER template
 *   and the non-cash budget/accrual lines honestly skipped (counted);
 * - THE MANUAL CLASS + THE FLOORS: the analyst's adjustment lands on a
 *   DRAFT; the out-of-horizon / non-positive / un-rated foreign-currency
 *   refusals typed (the horizon law, the magnitude law, the
 *   never-fabricated rate);
 * - THE FREEZE: FINAL is one-way — the manual line, the removal, and the
 *   variance read on the wrong side all refuse typed; a DRAFT removal
 *   works (the working-document class);
 * - THE VARIANCE: the FINAL snapshot's per-date forecast net vs the
 *   cash_movements' actual net — the per-date variance and the totals
 *   EXACT;
 * - THE POSITION (T-02): the per-account · per-currency drill-down — the
 *   posted plane (the append-only movements), the pending plane (the
 *   in-flight money documents split by value date), and the open items'
 *   face (per currency, base totals).
 */

const TENANT_W59 = "53535359-5359-4559-8559-535353545359";
const PARTNER_CUST = "bbbbbbbb-b059-4b59-8b59-bbbbbbbbbb01";
const PARTNER_SUPP = "bbbbbbbb-b059-4b59-8b59-bbbbbbbbbb02";
const AR_DOC_1 = "cccccccc-b059-4b59-8b59-cccccccccc01";
const AR_DOC_USD = "cccccccc-b059-4b59-8b59-cccccccccc02";
const AP_DOC_1 = "cccccccc-b059-4b59-8b59-cccccccccc03";

let suClient: Client;
let forecasts: ForecastService;
let positions: CashPositionService;
let journals: JournalService;
let treasuryAccounts: AccountService;
let receipts: ReceiptService;
let cashAccountId = "";
let cashGlId = "";
let revenueGlId = "";
let rentGlId = "";
let arControlId = "";
let apControlId = "";
let decemberPeriodId = "";

async function postArItem(
  docId: string,
  amount: string,
  entryDate: string,
  partnerId: string,
  currency = "SAR",
  rate?: string,
): Promise<string> {
  const result = await posting.post({
    source: { docType: "sales_invoice", docId, operation: "post" },
    entryDate,
    description: { en: `W59 AR item ${docId}`, ar: "بند مدين" },
    currency,
    ...(rate !== undefined ? { exchangeRate: rate } : {}),
    lines: [
      { accountId: arControlId, direction: "DEBIT", amount, partnerId },
      { accountId: revenueGlId, direction: "CREDIT", amount },
    ],
  });
  return result.journalEntryId;
}

async function postApItem(
  docId: string,
  amount: string,
  entryDate: string,
): Promise<string> {
  const result = await posting.post({
    source: { docType: "supplier_invoice", docId, operation: "post" },
    entryDate,
    description: { en: `W59 AP item ${docId}`, ar: "بند دائن" },
    currency: "SAR",
    lines: [
      { accountId: rentGlId, direction: "DEBIT", amount },
      { accountId: apControlId, direction: "CREDIT", amount, partnerId: PARTNER_SUPP },
    ],
  });
  return result.journalEntryId;
}

beforeAll(async () => {
  await setupAccountingFixture();
  await ensureApprover();
  suClient = await su();
  await suClient.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W59 (forecasts)', 'المستأجر التوقعات', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W59],
  );

  // The due-date faces ride the superuser plane AFTER the ambient tenant
  // transaction commits (the branch + the posted journals must be visible
  // to the foreign-key checks on the su connection).
  let branchId = "";
  let arJournal1 = "";
  let arJournalUsd = "";
  let apJournal1 = "";

  await withTenant(TENANT_W59, async () => {
    const { provisionCoaTemplate, seedMasterDataBasics } = await import(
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
    if (ar === undefined || ap === undefined || revenue === undefined || rent === undefined || cash === undefined) {
      throw new Error("W59 fixture purposes/accounts missing");
    }
    arControlId = ar.accountId;
    apControlId = ap.accountId;
    revenueGlId = revenue.id;
    rentGlId = rent.id;
    cashGlId = cash.id;
  });

  const audit = new AuditService(new DrizzleAuditStore());
  const guardedPosting = new PostingService(audit, new PartnerSubledgerService(), new PostingBudgetGuard(audit));
  journals = new JournalService(audit, guardedPosting);
  treasuryAccounts = new AccountService(audit);
  const settlement = new SettlementCore(audit, guardedPosting, new NumberingService(audit));
  receipts = new ReceiptService(audit, settlement);
  forecasts = new ForecastService(audit);
  positions = new CashPositionService();

  await withTenant(TENANT_W59, async () => {
    // The fiscal year + the December period (the budget feed's bucket).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const periods = new PeriodService(audit);
    const year = await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    const yearPeriods = await listPeriodsOfYear(year.id);
    const december = yearPeriods.find((period) => period.startDate === "2026-12-01");
    if (december === undefined) throw new Error("W59 December period missing");
    decemberPeriodId = december.id;

    // The branch (the source documents' shape requires one).
    const { insertBranch } = await import("../../modules/tenancy/infrastructure/tenancy.store");
    const branchRow = await insertBranch({
      code: "W59-HQ",
      name: "W59 Headquarters",
      nameAr: "المركز الرئيسي",
      address: null,
    });
    branchId = branchRow.id;

    // The partners + the cash account (the feeds' cash-leg detector).
    await suClient.query(
      `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, status) VALUES
         ($1, $2, 'CUSTOMER', 'W59-CUST', 'W59 Customer', 'عميل', 'ACTIVE'),
         ($3, $2, 'SUPPLIER', 'W59-SUPP', 'W59 Supplier', 'مورد', 'ACTIVE')
       ON CONFLICT (id, tenant_id) DO NOTHING`,
      [PARTNER_CUST, TENANT_W59, PARTNER_SUPP],
    );
    const opened = await treasuryAccounts.open({
      name: "W59 Main Cash",
      nameAr: "الصندوق الرئيسي",
      type: "CASH",
      accountId: cashGlId,
      branchId: null,
      currencyCode: "SAR",
      actorId: ACTOR,
    });
    cashAccountId = opened.id;

    // FEED 1 — the AR aging items (posted with partner stamps + the real
    // source-document due-date faces).
    arJournal1 = await postArItem(AR_DOC_1, "1000.0000", "2026-11-20", PARTNER_CUST);
    arJournalUsd = await postArItem(AR_DOC_USD, "100.0000", "2026-11-20", PARTNER_CUST, "USD", "3.75000000");
    // FEED 3a — the recurring schedule: a FIXED cash template + a RE_ENTER
    // template (the honest skip).
    await journals.createRecurring(ACTOR, {
      name: "W59 monthly cash collection",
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
    await journals.createRecurring(ACTOR, {
      name: "W59 re-enter utility accrual",
      template: {
        lines: [
          { accountId: rentGlId, direction: "DEBIT", amount: "150.0000" },
          { accountId: apControlId, direction: "CREDIT", amount: "150.0000" },
        ],
        amountPolicy: "RE_ENTER",
      },
      schedule: "MONTHLY",
      startDate: "2026-12-01",
      endDate: null,
      nextRunDate: "2026-12-05",
    });

    // FEED 3b — the budget schedule: the REAL lifecycle (create → grid →
    // submit → approve (SoD) → activate) with a cash line + a non-cash line.
    const budgetVersions = new BudgetVersionService(audit);
    const grid = new BudgetGridService(audit, new ConsumptionService());
    const approvals = new ApprovalWorkflow(audit);
    const budget = await budgetVersions.create(
      {
        fiscalYearId: year.id,
        scope: "ACCOUNTS",
        name: "W59 December plan",
        nameAr: "خطة ديسمبر",
        note: null,
        noteAr: null,
      },
      ACTOR,
    );
    await grid.replaceGrid(
      budget.id,
      [
        { fiscalPeriodId: decemberPeriodId, accountId: cashGlId, amount: "600.0000" },
        { fiscalPeriodId: decemberPeriodId, accountId: rentGlId, amount: "500.0000" },
      ],
      ACTOR,
    );
    await approvals.submit(budget.id, ACTOR);
    await approvals.approve(budget.id, APPROVER);
    await approvals.activate(budget.id, ACTOR);

    // FEED 2 — the AP aging item.
    apJournal1 = await postApItem(AP_DOC_1, "400.0000", "2026-11-20");

    // The actuals — a POSTED receipt (the variance arm's actual) + a DRAFT
    // receipt (the position arm's pending plane).
    const postedReceipt = await receipts.create({
      cashAccountId,
      partnerId: PARTNER_CUST,
      method: "CASH",
      payerName: "W59 Customer",
      currencyCode: "SAR",
      amount: "900.0000",
      exchangeRate: null,
      valueDate: "2026-12-10",
      reference: null,
      description: "W59 partial collection",
      descriptionAr: "تحصيل جزئي",
      actorId: ACTOR,
    });
    await receipts.post(postedReceipt.id, ACTOR);
    await receipts.create({
      cashAccountId,
      partnerId: PARTNER_CUST,
      method: "CASH",
      payerName: "W59 Customer",
      currencyCode: "SAR",
      amount: "300.0000",
      exchangeRate: null,
      valueDate: "2026-12-05",
      reference: null,
      description: "W59 pending collection",
      descriptionAr: "تحصيل معلق",
      actorId: ACTOR,
    });
  });

  // The due-date faces (the superuser plane — the branch + the posted
  // journals are committed by the ambient transaction above).
  await suClient.query(
    `INSERT INTO sales_invoices (id, tenant_id, branch_id, customer_id, kind, invoice_no, invoice_date,
                                  due_date, currency_code, posting_date, posted_by, posted_at, posted_journal_id, status)
     VALUES ($1, $2, $3, $4, 'CREDIT', 'W59-INV-001', '2026-11-20',
             '2026-12-10', 'SAR', '2026-11-20', $5, now(), $6, 'POSTED'),
            ($7, $2, $3, $4, 'CREDIT', 'W59-INV-002', '2026-11-20',
             '2026-12-20', 'USD', '2026-11-20', $5, now(), $8, 'POSTED')
     ON CONFLICT (id) DO NOTHING`,
    [generateUuidV7(), TENANT_W59, branchId, PARTNER_CUST, ACTOR, arJournal1, generateUuidV7(), arJournalUsd],
  );
  await suClient.query(
    `INSERT INTO supplier_invoices (id, tenant_id, branch_id, supplier_id, invoice_no, internal_no,
                                    invoice_date, due_date, currency_code, posting_date, posted_by, posted_at, posted_journal_id, status)
     VALUES ($1, $2, $3, $4, 'W59-SUP-001', 'W59-SUP-INT-001', '2026-11-20',
             '2026-12-15', 'SAR', '2026-11-20', $5, now(), $6, 'POSTED')
     ON CONFLICT (id) DO NOTHING`,
    [generateUuidV7(), TENANT_W59, branchId, PARTNER_SUPP, ACTOR, apJournal1],
  );
}, 240_000);

describe("PHASE-053 W-59 — THE ASSEMBLY (the three feeds, D-11)", () => {
  it("assembles the AR/AP aging + the recurring schedule + the budget grid into the bucket walk with the honest counts", async () => {
    const assembled = await withTenant(TENANT_W59, () =>
      forecasts.assemble(ACTOR, {
        name: "W59 December forecast",
        nameAr: "توقعات ديسمبر",
        asOf: "2026-12-01",
        horizonEnd: "2026-12-31",
        note: null,
      }),
    );
    expect(assembled.document.status).toBe("DRAFT");
    expect(assembled.document.baseCurrency).toBe("SAR");
    expect(assembled.counts.arAgingLines).toBe(2);
    expect(assembled.counts.apAgingLines).toBe(1);
    expect(assembled.counts.arUndated).toBe(0);
    expect(assembled.counts.apUndated).toBe(0);
    expect(assembled.counts.recurringOccurrences).toBe(1);
    expect(assembled.counts.recurringReenterSkipped).toBe(1);
    expect(assembled.counts.recurringNoCashLegs).toBe(0);
    expect(assembled.counts.budgetLines).toBe(1);
    expect(assembled.counts.budgetNonCashSkipped).toBe(1);
    expect(assembled.counts.discardedOutsideHorizon).toBe(0);

    const byKey = new Map(
      assembled.lines.map((line) => [`${line.sourceKind}:${line.bucketDate}:${line.currencyCode}`, line]),
    );
    const arSar = byKey.get("AR_AGING:2026-12-10:SAR")!;
    expect(arSar.direction).toBe("INFLOW");
    expect(arSar.amount).toBe("1000.0000");
    expect(arSar.baseAmount).toBe("1000.0000");
    expect(arSar.sourceRef).toBe(`sales_invoice:${AR_DOC_1}`);
    const arUsd = byKey.get("AR_AGING:2026-12-20:USD")!;
    expect(arUsd.amount).toBe("100.0000");
    expect(arUsd.baseAmount).toBe("375.0000");
    expect(arUsd.exchangeRate).toBe("3.75000000");
    const apSar = byKey.get("AP_AGING:2026-12-15:SAR")!;
    expect(apSar.direction).toBe("OUTFLOW");
    expect(apSar.amount).toBe("400.0000");
    const recurring = byKey.get("RECURRING:2026-12-01:SAR")!;
    expect(recurring.direction).toBe("INFLOW");
    expect(recurring.amount).toBe("200.0000");
    expect(recurring.note).toBe("W59 monthly cash collection");
    const budget = byKey.get("BUDGET:2026-12-31:SAR")!;
    expect(budget.direction).toBe("INFLOW");
    expect(budget.amount).toBe("600.0000");

    // THE BUCKET WALK (the fold's own arithmetic over the stored lines):
    // the opening balance is 0 (no movements on/before the as-of date).
    expect(assembled.openingBase).toBe("0.0000");
    expect(assembled.buckets.map((bucket) => [bucket.bucketDate, bucket.netBase, bucket.cumulativeBase])).toEqual([
      ["2026-12-01", "200.0000", "200.0000"],
      ["2026-12-10", "1000.0000", "1200.0000"],
      ["2026-12-15", "-400.0000", "800.0000"],
      ["2026-12-20", "375.0000", "1175.0000"],
      ["2026-12-31", "600.0000", "1775.0000"],
    ]);
  });
});

describe("PHASE-053 W-59 — THE MANUAL CLASS + THE INPUT FLOORS", () => {
  let forecastId = "";

  it("the analyst's adjustment lands on a DRAFT and walks the buckets", async () => {
    const assembled = await withTenant(TENANT_W59, () =>
      forecasts.assemble(ACTOR, {
        name: "W59 manual-adjustment forecast",
        asOf: "2026-12-01",
        horizonEnd: "2026-12-31",
      }),
    );
    forecastId = assembled.document.id;
    const manual = await withTenant(TENANT_W59, () =>
      forecasts.addManualLine(ACTOR, forecastId, {
        bucketDate: "2026-12-05",
        direction: "OUTFLOW",
        amount: "50.0000",
        note: "planned transfer",
      }),
    );
    expect(manual.sourceKind).toBe("MANUAL");
    expect(manual.baseAmount).toBe("50.0000");
  });

  it("THE HORIZON LAW: a manual line outside [asOf, horizonEnd] refuses typed", async () => {
    await expect(
      withTenant(TENANT_W59, () =>
        forecasts.addManualLine(ACTOR, forecastId, {
          bucketDate: "2027-01-15",
          direction: "INFLOW",
          amount: "10.0000",
        }),
      ),
    ).rejects.toBeInstanceOf(ForecastInputInvalidError);
  });

  it("THE MAGNITUDE LAW: a non-positive manual amount refuses typed", async () => {
    await expect(
      withTenant(TENANT_W59, () =>
        forecasts.addManualLine(ACTOR, forecastId, {
          bucketDate: "2026-12-06",
          direction: "INFLOW",
          amount: "0.0000",
        }),
      ),
    ).rejects.toBeInstanceOf(ForecastInputInvalidError);
  });

  it("THE NEVER-FABRICATED RATE: a foreign-currency manual line without its rate refuses typed", async () => {
    await expect(
      withTenant(TENANT_W59, () =>
        forecasts.addManualLine(ACTOR, forecastId, {
          bucketDate: "2026-12-06",
          direction: "INFLOW",
          amount: "10.0000",
          currencyCode: "USD",
        }),
      ),
    ).rejects.toBeInstanceOf(ForecastInputInvalidError);
  });
});

describe("PHASE-053 W-59 — THE FREEZE (FINAL is one-way; the working-document ladder)", () => {
  let frozenId = "";

  it("finalize freezes the snapshot; the wrong-side acts refuse typed; a DRAFT removal works", async () => {
    const assembled = await withTenant(TENANT_W59, () =>
      forecasts.assemble(ACTOR, {
        name: "W59 frozen forecast",
        asOf: "2026-12-01",
        horizonEnd: "2026-12-31",
        manual: [
          { bucketDate: "2026-12-05", direction: "OUTFLOW", amount: "50.0000" },
        ],
      }),
    );
    frozenId = assembled.document.id;

    // A SECOND DRAFT forecast (the wrong-side variance + the removal arms).
    const secondDraft = await withTenant(TENANT_W59, () =>
      forecasts.assemble(ACTOR, {
        name: "W59 removable draft",
        asOf: "2026-12-01",
        horizonEnd: "2026-12-31",
      }),
    );

    // THE VARIANCE ON A DRAFT refuses typed (finalize first).
    await expect(withTenant(TENANT_W59, () => forecasts.variance(secondDraft.document.id))).rejects.toBeInstanceOf(
      ForecastStateError,
    );

    // THE DRAFT REMOVAL works (the working-document class).
    await withTenant(TENANT_W59, () => forecasts.remove(ACTOR, secondDraft.document.id));
    await expect(
      withTenant(TENANT_W59, () => forecasts.get(secondDraft.document.id)),
    ).rejects.toMatchObject({ code: "FORECAST_NOT_FOUND" });

    // THE FREEZE.
    const frozen = await withTenant(TENANT_W59, () => forecasts.finalize(ACTOR, frozenId));
    expect(frozen.status).toBe("FINAL");
    await expect(withTenant(TENANT_W59, () => forecasts.finalize(ACTOR, frozenId))).rejects.toBeInstanceOf(
      ForecastStateError,
    );
    await expect(
      withTenant(TENANT_W59, () =>
        forecasts.addManualLine(ACTOR, frozenId, {
          bucketDate: "2026-12-06",
          direction: "INFLOW",
          amount: "10.0000",
        }),
      ),
    ).rejects.toBeInstanceOf(ForecastStateError);
    await expect(withTenant(TENANT_W59, () => forecasts.remove(ACTOR, frozenId))).rejects.toBeInstanceOf(
      ForecastStateError,
    );
  });
});

describe("PHASE-053 W-59 — THE VARIANCE (the frozen snapshot vs the actuals)", () => {
  it("compares the per-date forecast net against the cash_movements' actual net with the exact totals", async () => {
    const variance = await withTenant(TENANT_W59, () =>
      forecasts.list({ status: "FINAL" }).then((documents) => {
        const frozen = documents.find((document) => document.name === "W59 frozen forecast")!;
        return forecasts.variance(frozen.id);
      }),
    );
    expect(variance.document.status).toBe("FINAL");

    const byDate = new Map(variance.rows.map((row) => [row.bucketDate, row]));
    // The forecast's dates: 12-01 (recurring 200) · 12-05 (manual −50) ·
    // 12-10 (AR 1000 vs the posted receipt's actual 900) · 12-15 (AP −400)
    // · 12-20 (USD AR +375) · 12-31 (budget +600).
    expect(byDate.get("2026-12-01")).toMatchObject({
      forecastNetBase: "200.0000",
      actualNetBase: "0.0000",
      varianceBase: "200.0000",
    });
    expect(byDate.get("2026-12-05")).toMatchObject({
      forecastNetBase: "-50.0000",
      actualNetBase: "0.0000",
      varianceBase: "-50.0000",
    });
    expect(byDate.get("2026-12-10")).toMatchObject({
      forecastNetBase: "1000.0000",
      actualNetBase: "900.0000",
      varianceBase: "100.0000",
    });
    expect(byDate.get("2026-12-15")).toMatchObject({
      forecastNetBase: "-400.0000",
      actualNetBase: "0.0000",
      varianceBase: "-400.0000",
    });
    expect(byDate.get("2026-12-20")).toMatchObject({ forecastNetBase: "375.0000" });
    expect(byDate.get("2026-12-31")).toMatchObject({ forecastNetBase: "600.0000" });

    // Σ forecast = 200 − 50 + 1000 − 400 + 375 + 600 = 1725 · Σ actual = 900.
    expect(variance.totals.forecastNetBase).toBe("1725.0000");
    expect(variance.totals.actualNetBase).toBe("900.0000");
    expect(variance.totals.varianceBase).toBe("825.0000");
    expect(variance.totals.openingBase).toBe("0.0000");
    expect(variance.totals.forecastCumulativeBase).toBe("1725.0000");
    expect(variance.totals.actualCumulativeBase).toBe("900.0000");
  });
});

describe("PHASE-053 W-59 — THE POSITION (T-02 — the per-account · per-currency drill-down)", () => {
  it("reads the posted + pending planes and the open items' face with the exact figures", async () => {
    const snapshot = await withTenant(TENANT_W59, () => positions.cashPosition({ asOf: "2026-12-11" }));
    expect(snapshot.asOf).toBe("2026-12-11");
    expect(snapshot.baseCurrency).toBe("SAR");

    const account = snapshot.accounts.find((row) => row.id === cashAccountId)!;
    expect(account.type).toBe("CASH");
    expect(account.currencyCode).toBe("SAR");
    // THE POSTED PLANE: the 12-10 receipt's movement (900).
    expect(account.postedBalance).toBe("900.0000");
    expect(account.postedBase).toBe("900.0000");
    expect(account.postedByCurrency).toEqual([
      { currencyCode: "SAR", balance: "900.0000", baseBalance: "900.0000" },
    ]);
    // THE PENDING PLANE: the DRAFT receipt (300, due by the as-of date).
    expect(account.pendingIn).not.toBeNull();
    expect(account.pendingIn!.dueByAsOf).toBe("300.0000");
    expect(account.pendingIn!.baseDueByAsOf).toBe("300.0000");
    expect(account.pendingIn!.countDueByAsOf).toBe(1);
    expect(account.pendingOut).toBeNull();
    expect(account.expectedBase).toBe("1200.0000");

    // THE OPEN ITEMS' FACE (per currency, base totals).
    expect(snapshot.openItems.arOpen).toEqual([
      { currencyCode: "SAR", baseTotal: "1000.0000", itemCount: 1 },
      { currencyCode: "USD", baseTotal: "375.0000", itemCount: 1 },
    ]);
    expect(snapshot.openItems.apOpen).toEqual([
      { currencyCode: "SAR", baseTotal: "400.0000", itemCount: 1 },
    ]);

    expect(snapshot.totals.postedBase).toBe("900.0000");
    expect(snapshot.totals.pendingInBase).toBe("300.0000");
    expect(snapshot.totals.pendingOutBase).toBe("0.0000");
    expect(snapshot.totals.expectedBase).toBe("1200.0000");
    expect(snapshot.totals.arOpenBase).toBe("1375.0000");
    expect(snapshot.totals.apOpenBase).toBe("400.0000");
  });
});
