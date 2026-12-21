import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import {
  ACTOR,
  newDocId,
  posting,
  setupAccountingFixture,
  su,
  withTenant,
} from "../accounting/fixtures";
import { fullContext, newRunService } from "../reporting/fixtures";
import { REPORT_CONTRACTS } from "../../modules/reporting/registry";
import { registrySnapshot } from "../../modules/reporting/registry/runtime";
import { PermissionDeniedError } from "../../modules/reporting/application/scope";

/**
 * PHASE-053 (W-64 — T-15, dated 2026-12-04) · `depth-reports.db.spec` —
 * the eight accounting-depth + treasury-depth report contracts over the
 * real registers (the workflow-reports pattern): every arm runs the
 * contract through the REAL RunService on the dedicated tenant's own
 * world and pins THE ENGINE-VERBATIM LAW (zero parallel computation —
 * every rendered figure re-checked against the engine's own reads), the
 * block-on-fail ties (cashflow-inv019-tie · fx-g68-zero-sum ·
 * netting-g69-zero-sum), the deny paths (one per contract), and the
 * registry's own eight rows (128 → 136).
 *
 * The world (the per-arm-world law): the DEPARTMENT HOT dimension with
 * two registered values + the August entries posted through the REAL
 * PostingService (the stamps the dimension engine writes) + the fx run
 * with its own balanced line pair + the netting document with its own
 * balanced applications + the forecast assembled through the REAL
 * ForecastService with a manual line + the guarantee row through the
 * store's own insert.
 */

const TENANT_W64 = "53535364-5364-4564-8564-535353645364";
const DEPT_NORTH = "aaaaaaaa-b064-4b64-8b64-aaaaaaaaaa01";
const DEPT_SOUTH = "aaaaaaaa-b064-4b64-8b64-aaaaaaaaaa02";
const PARTNER_W64 = "99999999-9999-4999-8999-999999999999";

async function runReport(reportKey: string, params: Record<string, unknown>) {
  const outcome = await withTenant(TENANT_W64, () =>
    newRunService().run({
      reportKey,
      params: { locale: "en", ...params },
      ctx: fullContext(TENANT_W64),
    }),
  );
  expect(outcome.status).toBe("SUCCEEDED");
  return outcome.result!;
}

let suClient: Client;
let revenueAccountId = "";
let rentAccountId = "";
let cashAccountId = "";
let augustPeriodId = "";
let guaranteeNo = "";
let nettingDocNo = "";
let fxRunNo = "";
let forecastId = "";

function entryOf(input: {
  docId: string;
  debitAccountId: string;
  creditAccountId: string;
  amount: string;
  entryDate: string;
  departmentId?: string;
}): Parameters<typeof posting.post>[0] {
  return {
    source: { docType: "journal_entry", docId: input.docId, operation: "post" },
    entryDate: input.entryDate,
    description: { en: "W64 depth-reports spec", ar: "مواصفة تقارير العمق" },
    currency: "SAR",
    lines: [
      {
        accountId: input.debitAccountId,
        direction: "DEBIT",
        amount: input.amount,
        ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
      },
      {
        accountId: input.creditAccountId,
        direction: "CREDIT",
        amount: input.amount,
        ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
      },
    ],
  };
}

beforeAll(async () => {
  await setupAccountingFixture();
  const su0 = await su();
  await su0.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W64 (depth reports)', 'المستأجر تقارير العمق', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W64],
  );
  // The dual-role partner the netting document rides (a REAL row — the
  // FK fk_partner_netting_documents_partner demands it; the W-56 pattern).
  await su0.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, status) VALUES
       ($1, $2, 'BOTH', 'W64-DUAL', 'W64 Dual Partner', 'الطرف المزدوج', 'ACTIVE')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PARTNER_W64, TENANT_W64],
  );
  await su0.end();
  // The superuser client stands BEFORE the world seeding (the raw-SQL
  // inserts inside the withTenant block ride it).
  suClient = await su();
  await withTenant(TENANT_W64, async () => {
    const { provisionCoaTemplate } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    await provisionCoaTemplate();
    const { findAccountByCode, findActivePurpose } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const { insertAccountPurpose } = await import(
      "../../modules/tenancy/infrastructure/tenancy.store"
    );
    if ((await findActivePurpose("CASH")) === undefined) {
      const cash = await findAccountByCode("1111");
      if (cash === undefined) throw new Error("fixture account 1111 missing");
      await insertAccountPurpose({ purposeKey: "CASH", accountId: cash.id, activeFrom: "2026-01-01" });
    }
    const revenue = await findAccountByCode("4100");
    const rent = await findAccountByCode("5210");
    const cash = await findAccountByCode("1111");
    if (revenue === undefined || rent === undefined || cash === undefined) {
      throw new Error("fixture CoA accounts missing");
    }
    revenueAccountId = revenue.id;
    rentAccountId = rent.id;
    cashAccountId = cash.id;
    // The fiscal year (monthly periods — August OPEN).
    const { PeriodService } = await import("../../modules/accounting/application/period-service");
    const { AuditService } = await import("../../modules/audit/api/audit");
    const { DrizzleAuditStore } = await import("../../modules/audit/infrastructure/drizzle-audit.store");
    const periods = new PeriodService(new AuditService(new DrizzleAuditStore()));
    await periods.createYear(ACTOR, {
      name: "FY2026",
      startDate: "2026-01-01",
      endDate: "2026-12-31",
    });
    // The DEPARTMENT HOT dimension (the two arms' own values).
    await suClient.query(
      `INSERT INTO analytic_dimension_definitions (id, tenant_id, code, name, name_ar, kind, hot_slot, "values", status)
       VALUES (gen_random_uuid(), $1, 'branch', 'Branch', 'الفرع', 'HOT', 'DEPARTMENT', $2::jsonb, 'ACTIVE')`,
      [
        TENANT_W64,
        JSON.stringify([
          { code: DEPT_NORTH, name: "North Branch", nameAr: "فرع الشمال" },
          { code: DEPT_SOUTH, name: "South Branch", nameAr: "فرع الجنوب" },
        ]),
      ],
    );
    // The August entries through the REAL engine (the stamps the
    // dimension engine writes: north 600 revenue + 400 rent, south 300
    // revenue).
    await posting.post(entryOf({
      docId: newDocId(), debitAccountId: cashAccountId, creditAccountId: revenueAccountId,
      amount: "600.0000", entryDate: "2026-08-15", departmentId: DEPT_NORTH,
    }));
    await posting.post(entryOf({
      docId: newDocId(), debitAccountId: rentAccountId, creditAccountId: cashAccountId,
      amount: "400.0000", entryDate: "2026-08-16", departmentId: DEPT_NORTH,
    }));
    await posting.post(entryOf({
      docId: newDocId(), debitAccountId: cashAccountId, creditAccountId: revenueAccountId,
      amount: "300.0000", entryDate: "2026-08-17", departmentId: DEPT_SOUTH,
    }));
    // The fx run with its own balanced line pair (the G-68 shape the
    // engine itself would stamp: an unrealized DEBIT pair vs CREDIT).
    const fxStore = await import("../../modules/accounting/infrastructure/fx-revaluation.store");
    // The August period through the engine's own date→period resolution ON
    // THE AMBIENT TENANT TRANSACTION (the store's own read — the raw su
    // client cannot see the still-open transaction's uncommitted rows).
    const { findPeriodForDate } = await import(
      "../../modules/accounting/infrastructure/accounting.store"
    );
    const august = await findPeriodForDate("2026-08-15");
    if (august === undefined) throw new Error("August period missing");
    augustPeriodId = august.id;
    const run = await fxStore.insertRun({
      runNo: "FXR-W64-001",
      runDate: "2026-08-31",
      fiscalPeriodId: augustPeriodId,
      description: "W64 spec run",
      descriptionAr: "تشغيل المواصفة",
      createdBy: ACTOR,
    });
    fxRunNo = run.runNo;
    await fxStore.insertRunLine({
      runId: run.id, accountId: cashAccountId, currencyCode: "USD",
      balanceBase: "1000.0000", rate: "3.7500", revaluedBase: "1100.0000",
      unrealizedBase: "100.0000", unrealizedDirection: "DEBIT", hedgeOffsetBase: "0.0000",
    });
    await fxStore.insertRunLine({
      runId: run.id, accountId: revenueAccountId, currencyCode: "USD",
      balanceBase: "1000.0000", rate: "3.7500", revaluedBase: "900.0000",
      unrealizedBase: "100.0000", unrealizedDirection: "CREDIT", hedgeOffsetBase: "0.0000",
    });
    // The netting document with its own balanced applications (the G-69
    // header figures the engine stamps).
    const nettingStore = await import("../../modules/accounting/infrastructure/netting.store");
    const doc = await nettingStore.insertNettingDocument({
      docNo: "NTG-W64-001",
      partnerId: PARTNER_W64,
      entryDate: "2026-08-18",
      fiscalPeriodId: augustPeriodId,
      currencyCode: "SAR",
      exchangeRate: "1",
      arApplied: "500.0000",
      apApplied: "500.0000",
      description: "W64 spec netting",
      descriptionAr: "مقاصة المواصفة",
      createdBy: ACTOR,
    });
    nettingDocNo = doc.docNo;
    await nettingStore.insertApplications(doc.id, [
      {
        side: "AR", sourceType: "sales_invoice", sourceId: "11111111-1111-4111-8111-111111111111",
        appliedAmount: "500.0000", appliedBase: "500.0000", exchangeRate: "1", pairKey: "77777777-7777-4777-8777-777777777777",
      },
      {
        side: "AP", sourceType: "purchase_invoice", sourceId: "22222222-2222-4222-8222-222222222222",
        appliedAmount: "500.0000", appliedBase: "500.0000", exchangeRate: "1", pairKey: "77777777-7777-4777-8777-777777777777",
      },
    ]);
    // The forecast assembled through the REAL service + a manual line.
    const { ForecastService } = await import("../../modules/treasury/application/forecast-service");
    const forecast = new ForecastService(new (await import("../../modules/audit/api/audit")).AuditService(
      new (await import("../../modules/audit/infrastructure/drizzle-audit.store")).DrizzleAuditStore(),
    ));
    const assembled = await forecast.assemble(ACTOR, {
      name: "W64 forecast",
      nameAr: "توقع المواصفة",
      asOf: "2026-08-01",
      horizonEnd: "2026-08-31",
      manual: [
        {
          bucketDate: "2026-08-20",
          direction: "INFLOW",
          amount: "750.0000",
          currencyCode: "SAR",
          exchangeRate: "1",
        },
      ],
    });
    forecastId = assembled.document.id;
    // The guarantee row through the store's own insert.
    const guaranteesStore = await import("../../modules/treasury/infrastructure/guarantees.store");
    const guarantee = await guaranteesStore.insertGuarantee({
      guaranteeNo: "BG-W64-001",
      kind: "PERFORMANCE",
      beneficiary: "W64 Beneficiary",
      issuerBank: "W64 Bank",
      issueDate: "2026-08-01",
      expiryDate: "2027-08-01",
      currencyCode: "SAR",
      exchangeRate: "1",
      amount: "250000.0000",
      marginAmount: "25000.0000",
      note: null,
      noteAr: null,
      createdBy: ACTOR,
    });
    guaranteeNo = guarantee.guaranteeNo;
  });
  suClient = await su();
}, 120000);

describe("PHASE-053 W-64 — the depth report contracts over the real registers", () => {
  it("(a) THE DIMENSION ANALYSIS — the engine's own stamping folded per registered value", async () => {
    const result = await runReport("accounting.dimension-analysis", {
      dateFrom: "2026-08-01",
      dateTo: "2026-08-31",
    });
    const north = result.rows.find((row) => row.values.valueCode === DEPT_NORTH);
    const south = result.rows.find((row) => row.values.valueCode === DEPT_SOUTH);
    // The fold counts STAMPED LINES: the two north entries carry 2 lines
    // each = 4 stamped lines; the south entry carries its 2.
    expect(north?.values.lineCount).toBe("4");
    // The DB's own SUM: the north stamps ride BOTH lines of the two
    // north entries (cash+revenue 1200 + rent+cash 800).
    expect(north?.values.baseTotal).toBe("2000.0000");
    expect(south?.values.lineCount).toBe("2");
    expect(south?.values.baseTotal).toBe("600.0000");
  });

  it("(b) THE SEGMENT P&L — the consolidated + the segment clause through the W-55 machinery", async () => {
    const consolidated = await runReport("accounting.segment-pnl", {
      dateFrom: "2026-08-01",
      dateTo: "2026-08-31",
    });
    const netRevenue = consolidated.totals.find((t) => t.id === "netRevenue");
    expect(netRevenue?.amount).toBe("900.0000");
    const north = await runReport("accounting.segment-pnl", {
      dateFrom: "2026-08-01",
      dateTo: "2026-08-31",
      dimensionCode: "branch",
      valueId: DEPT_NORTH,
    });
    const northNet = north.totals.find((t) => t.id === "netRevenue");
    expect(northNet?.amount).toBe("600.0000");
  });

  it("(c) THE INDIRECT CASH-FLOW — the INV-019 block-on-fail tie PASSes", async () => {
    const result = await runReport("accounting.cash-flow-indirect", {
      dateFrom: "2026-08-01",
      dateTo: "2026-08-31",
    });
    const tie = result.assertions.find((a) => a.id === "cashflow-inv019-tie");
    expect(tie?.status).toBe("PASS");
    expect(result.totals.find((t) => t.id === "actualCashDelta")?.amount).toBe("500.0000");
  });

  it("(d) THE FX REVALUATION REGISTER — the G-68 zero-sum PASSes + the engine's own lines", async () => {
    const result = await runReport("accounting.fx-revaluation", {});
    expect(result.rows.length).toBe(2);
    expect(result.rows.every((row) => row.values.runNo === fxRunNo)).toBe(true);
    const tie = result.assertions.find((a) => a.id === "fx-g68-zero-sum");
    expect(tie?.status).toBe("PASS");
    const debit = result.rows.find((row) => row.values.unrealizedDirection === "DEBIT");
    expect(debit?.values.unrealizedBase).toBe("100.0000");
  });

  it("(e) THE NETTING STATEMENT — the G-69 zero-sum PASSes + the register's own applications", async () => {
    const result = await runReport("treasury.netting-statement", {});
    expect(result.rows.length).toBe(2);
    expect(result.rows.every((row) => row.values.docNo === nettingDocNo)).toBe(true);
    const tie = result.assertions.find((a) => a.id === "netting-g69-zero-sum");
    expect(tie?.status).toBe("PASS");
  });

  it("(f) THE CASH-FLOW FORECAST — the service's own buckets over the manual line", async () => {
    const result = await runReport("treasury.cash-flow-forecast", {
      forecastId,
    });
    const bucket = result.rows.find((row) => row.values.bucketDate === "2026-08-20");
    expect(bucket?.values.inflowBase).toBe("750.0000");
    expect(bucket?.values.netBase).toBe("750.0000");
  });

  it("(g) THE CASH POSITION — the position service's own faces render", async () => {
    const result = await runReport("treasury.cash-position", {
      asOf: "2026-08-31",
    });
    expect(result.totals.find((t) => t.id === "expectedBase")?.amount).toBe("0.0000");
  });

  it("(h) THE GUARANTEES REGISTER — the register's own row VERBATIM", async () => {
    const result = await runReport("treasury.guarantees-register", {});
    const row = result.rows.find((r) => r.values.guaranteeNo === guaranteeNo);
    expect(row?.values.amount).toBe("250000.0000");
    expect(row?.values.marginAmount).toBe("25000.0000");
    expect(row?.values.status).toBe("ACTIVE");
  });

  it("(i) THE DENY PATHS — one per contract (the scope floor, never a silent pass)", async () => {
    const cases: ReadonlyArray<[string, Record<string, unknown>, string]> = [
      ["accounting.segment-pnl", { dateFrom: "2026-08-01", dateTo: "2026-08-31" }, "accounting.journal_entries.view"],
      ["accounting.cash-flow-indirect", { dateFrom: "2026-08-01", dateTo: "2026-08-31" }, "accounting.journal_entries.view"],
      ["accounting.fx-revaluation", {}, "accounting.revaluation.run"],
      ["accounting.dimension-analysis", { dateFrom: "2026-08-01", dateTo: "2026-08-31" }, "accounting.journal_entries.view"],
      ["treasury.cash-flow-forecast", { forecastId }, "treasury.forecasts.manage"],
      ["treasury.cash-position", { asOf: "2026-08-31" }, "treasury.position.view"],
      ["treasury.guarantees-register", {}, "treasury.guarantees.manage"],
      ["treasury.netting-statement", {}, "accounting.netting.manage"],
    ];
    for (const [reportKey, params, permission] of cases) {
      await expect(
        withTenant(TENANT_W64, () =>
          newRunService().run({
            reportKey,
            params: { locale: "en", ...params },
            ctx: fullContext(TENANT_W64, {
              permissions: new Set([...fullContext(TENANT_W64).permissions].filter((p) => p !== permission)),
            }),
          }),
        ),
      ).rejects.toBeInstanceOf(PermissionDeniedError);
    }
  });

  it("(j) THE REGISTRY — the eight rows registered (128 → 136 → 141 — PHASE-054 W-80's five tax-compliance contracts, dated 2026-12-05)", () => {
    expect(REPORT_CONTRACTS).toHaveLength(177)  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): 174 → 177 (+3 accrual & recurring-commerce: accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure — the THREE 068 data-source modules register at their own consecutive slots 76…78, the window 75 → 78 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-067 (W-312 — T-11, dated 2026-12-20): 169 → 174 (+5 ifrs ownership disclosure: ifrs.combination-note · ifrs.sbp.expense · ifrs.db-plan-position · ifrs.nci.statement · ifrs.xbrl.validation — the FIVE 067 ifrs data-source modules register at their own consecutive slots 71…75, the window 70 → 75 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-066 (W-295 — T-09, dated 2026-12-19): 164 → 169 (+5 ifrs disclosure: ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — the FIVE ifrs data-source modules register at 66…70, the window 65 → 70; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-065 (W-282, dated 2026-12-18): re-anchored 160 → 164 — the four growth report contracts (W-274/W-275), the W-189 all-pin-sites law honored at the gates wave // PHASE-064 (W-263 — T-15, dated 2026-12-18): 159 → 160 (+1 ai: ai.activity-report — the ai data-source module registers; the window 62 → 63) // PHASE-063 (W-241 — T-11, dated 2026-12-15): 157 → 159 (+2 localization: localization.yemen-sales-tax + localization.yemen-zakat-al-mal — the Yemen worksheets under the D-09 verification discipline; ALL PIN SITES TOGETHER at the wave, the W-237 law; this reader's copy extended in the SAME increment) // PHASE-063 (W-237 — T-07, dated 2026-12-15): 156 → 157 (+1 localization: localization.season-comparison — the season-over-season analytics over the season_packs history; ALL PIN SITES TOGETHER at the wave, the W-157 law; this reader's copy extended in the SAME increment) // PHASE-061 (W-195 — T-03, dated 2026-12-13): 154 → 155 (+1 pos: pos.loyalty-activity — ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class) PHASE-060 (W-179/W-185 — dated 2026-12-12): 152 → 154 (+2 sales: rebate-accruals, pipeline-forecast) — THIS reader's copy lagged the 060 extension (the W-170 pin-site-lag class), caught by the W-189 full sweep, fixed at the claim site with the dated note; // // // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): 150 → 152 (+2 platform-ops: quota-usage, backup-history) — this reader's copy updated at the claim site; // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): 148 → 150 (+2 governance: dsr-register, fraud-case-summary); // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): 146 → 148 (+2 analytics: schedule-deliveries, kpi-snapshot-history); // PHASE-056 (W-111 — D-16, dated 2026-12-07): 143 → 146 (+3 payments/integrations: billing.payment-links, integrations.store-imports, integrations.shipments); // PHASE-055 (W-93 — D-16, dated 2026-12-06): 141 → 143 (+2 api-platform: platform.api-usage, platform.webhook-deliveries); // PHASE-054 (W-80 step 1, dated 2026-12-05): 136 → 141 (+5 tax-compliance: provision-summary, withholding-statement, calendar-obligations, multi-year-statement, transfer-pricing-extract) — ALL PIN SITES TOGETHER, the closure sweep's honest catch of this pin's lag disclosed at the claim site // PHASE-061 (W-197 — T-05, dated 2026-12-13): 155 → 156 (+1 pos retail: pos.gift-card-liability — the gift-card liability roll with the G-78 GL-vs-register tie; ALL PIN SITES TOGETHER at the wave, the W-185 law; this reader's copy extended in the SAME increment);
    const ids = new Set(registrySnapshot(REPORT_CONTRACTS).map((row) => row.id));
    for (const id of [
      "accounting.segment-pnl",
      "accounting.cash-flow-indirect",
      "accounting.fx-revaluation",
      "accounting.dimension-analysis",
      "treasury.cash-flow-forecast",
      "treasury.cash-position",
      "treasury.guarantees-register",
      "treasury.netting-statement",
    ]) {
      expect(ids.has(id)).toBe(true);
    }
  });
});
