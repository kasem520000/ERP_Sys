import { beforeAll, describe, expect, it } from "vitest";

import {
  fullContext,
  newRunService,
  postRemainingGoldenEntries,
  setupReportingFixture,
  TENANT_R,
  withTenant,
  type ReportingFixture,
} from "./fixtures";
import { registrySnapshot } from "../../modules/reporting/registry";
import type { ReportResult } from "../../modules/reporting/application/contract";

/**
 * PHASE-013 reporting golden tests (REPORTING_ARCHITECTURE §7;
 * FINANCIAL_REPORT_RULES §1–§11): the four statements over the pinned
 * four-entry golden book — every §11 assertion PASSes, the exact-decimal
 * figures pin (AR 880, net income 900, BS difference 0, Δ cash 10200), the
 * registry snapshot stays at 76 (50 core + 18 industry + 3 fixed-assets + 5
 * notes/installments, PHASE-027), and two runs at a
 * fixed asOf produce byte-identical rows/totals/assertions
 * (REPORT_RECONCILIATION §2 reproducibility).
 */

let fx: ReportingFixture;

beforeAll(async () => {
  fx = await setupReportingFixture();
  // Complete the golden book (idempotent fixed source keys — replay no-op).
  await postRemainingGoldenEntries(TENANT_R);
});

function runReport(
  reportKey: string,
  params: Record<string, unknown>,
): Promise<{ runId: string; result?: ReportResult; status: string }> {
  return withTenant(TENANT_R, () =>
    newRunService().run({ reportKey, params, ctx: fullContext() }),
  );
}

describe("trial balance golden (§2 + §11)", () => {
  it("all assertions PASS; AR closes at 880; period debit == credit", async () => {
    const outcome = await runReport("financial.trial-balance", {
      dateFrom: "2026-01-01",
      dateTo: "2026-01-31",
      locale: "en",
    });
    expect(outcome.status).toBe("SUCCEEDED");
    const result = outcome.result!;
    expect(result.rows.length).toBeGreaterThan(0);
    for (const assertion of result.assertions) {
      expect(assertion.status, assertion.id).toBe("PASS");
    }
    expect(result.assertions.map((a) => a.id).sort()).toEqual([
      "tb-closing-net-zero",
      "tb-debits-equal-credits",
    ]);

    // AR control (1130): 1380 debited, 500 collected → closing debit 880.
    const arRow = result.rows.find((row) => row.key === fx.accounts.arControl);
    expect(arRow).toBeDefined();
    expect(arRow!.values.closingDebit).toBe("880.0000");
    expect(arRow!.values.closingCredit).toBe("0.0000");

    const totals = new Map(result.totals.map((total) => [total.id, total.amount]));
    expect(totals.get("periodDebit")).toBe("12180.0000");
    expect(totals.get("periodCredit")).toBe("12180.0000");
    expect(totals.get("closingDebit")).toBe("11380.0000");
    expect(totals.get("closingCredit")).toBe("11380.0000");
  });
});

describe("income statement golden (§3 + §11)", () => {
  it("net income 1200 − 300 = 900 with both cross-statement ties PASS", async () => {
    const outcome = await runReport("financial.income-statement", {
      dateFrom: "2026-01-01",
      dateTo: "2026-01-31",
      locale: "en",
    });
    const result = outcome.result!;
    const totals = new Map(result.totals.map((total) => [total.id, total.amount]));
    expect(totals.get("netRevenue")).toBe("1200.0000");
    expect(totals.get("grossProfit")).toBe("1200.0000"); // no COGS in the golden book
    expect(totals.get("netIncome")).toBe("900.0000");
    expect(totals.get("ytdNetIncome")).toBe("900.0000");
    expect(result.assertions.find((a) => a.id === "is-tb-tie")?.status).toBe("PASS");
    expect(result.assertions.find((a) => a.id === "is-net-equals-bs-current-result")?.status).toBe(
      "PASS",
    );
  });
});

describe("balance sheet golden (§4 + §11)", () => {
  it("assets 11080 = liabilities 180 + equity 10900; difference exactly zero", async () => {
    const outcome = await runReport("financial.balance-sheet", {
      asOfDate: "2026-01-31",
      locale: "en",
    });
    const result = outcome.result!;
    const totals = new Map(result.totals.map((total) => [total.id, total.amount]));
    expect(totals.get("totalAssets")).toBe("11080.0000");
    expect(totals.get("totalLiabilities")).toBe("180.0000");
    expect(totals.get("totalEquity")).toBe("10900.0000");
    expect(totals.get("balanceCheck")).toBe("0.0000");
    for (const assertion of result.assertions) {
      expect(assertion.status, assertion.id).toBe("PASS");
    }
    expect(result.assertions.find((a) => a.id === "bs-current-year-once")?.status).toBe("PASS");
    // The current-year line is presented exactly once (900, composed of a
    // zero closing component + the live YTD component).
    const currentYearRow = result.rows.find((row) => row.key === "equity:current-year");
    expect(currentYearRow?.values.amount).toBe("900.0000");
  });
});

describe("cash flow golden (§5 + INV-019)", () => {
  it("computed net change ties to the actual Δ cash (10200)", async () => {
    const outcome = await runReport("financial.cash-flow", {
      dateFrom: "2026-01-01",
      dateTo: "2026-01-31",
      locale: "en",
    });
    const result = outcome.result!;
    const totals = new Map(result.totals.map((total) => [total.id, total.amount]));
    expect(totals.get("computedChange")).toBe("10200.0000");
    expect(totals.get("actualCashDelta")).toBe("10200.0000");
    expect(totals.get("cashTie")).toBe("0.0000");
    const tie = result.assertions.find((a) => a.id === "cf-cash-tie");
    expect(tie?.status).toBe("PASS");
    expect(tie?.compared).toEqual({ left: "10200.0000", right: "10200.0000" });
  });
});

describe("registry snapshot", () => {
  it("exposes exactly the 148 frozen contracts (50 core + 18 industry + 3 fixed assets + 5 notes/installments + 2 budgeting + 5 payroll + 4 consolidation + 1 tax.e-invoicing-log + 2 sourcing + 2 returns/collections + 1 delivery log + 4 manufacturing + 2 planning + 4 WMS intelligence + 3 hr + 4 talent + 4 projects + 4 cmms + 4 quality + 4 trade + 2 workflow + 8 accounting/treasury depth + 5 tax-compliance + 2 api-platform + 3 payments/integrations + 2 analytics)", () => {
    const snapshot = registrySnapshot(newRunService().contracts());
    expect(snapshot).toHaveLength(177)  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): 174 → 177 (+3 accrual & recurring-commerce: accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure — the THREE 068 data-source modules register at their own consecutive slots 76…78, the window 75 → 78 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-067 (W-312 — T-11, dated 2026-12-20): 169 → 174 (+5 ifrs ownership disclosure: ifrs.combination-note · ifrs.sbp.expense · ifrs.db-plan-position · ifrs.nci.statement · ifrs.xbrl.validation — the FIVE 067 ifrs data-source modules register at their own consecutive slots 71…75, the window 70 → 75 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-066 (W-295 — T-09, dated 2026-12-19): 164 → 169 (+5 ifrs disclosure: ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — the FIVE ifrs data-source modules register at 66…70, the window 65 → 70; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-065 (W-282, dated 2026-12-18): re-anchored 160 → 164 — the four growth report contracts (W-274/W-275), the W-189 all-pin-sites law honored at the gates wave // PHASE-064 (W-263 — T-15, dated 2026-12-18): 159 → 160 (+1 ai: ai.activity-report — the ai data-source module registers; the window 62 → 63) // PHASE-063 (W-241 — T-11, dated 2026-12-15): 157 → 159 (+2 localization: localization.yemen-sales-tax + localization.yemen-zakat-al-mal — the Yemen worksheets under the D-09 verification discipline; ALL PIN SITES TOGETHER at the wave, the W-237 law; this reader's copy extended in the SAME increment) // PHASE-063 (W-237 — T-07, dated 2026-12-15): 156 → 157 (+1 localization: localization.season-comparison — the season-over-season analytics over the season_packs history; ALL PIN SITES TOGETHER at the wave, the W-157 law; this reader's copy extended in the SAME increment) // PHASE-061 (W-195 — T-03, dated 2026-12-13): 154 → 155 (+1 pos: pos.loyalty-activity — ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class) PHASE-060 (W-185 — T-12, dated 2026-12-12): 153 → 154 (+1 sales pipeline-forecast: sales.pipeline-forecast — the 060 quartet's SECOND contract, ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class); // PHASE-060 (W-179 — T-06, dated 2026-12-12): 152 → 153 (+1 sales rebates: sales.rebate-accruals — this reader's copy extended in the SAME increment, the W-134 mirror class); // // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): 150 → 152 (+2 platform-ops: quota-usage, backup-history) — this reader's copy updated at the claim site; // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): 148 → 150 (+2 governance: dsr-register, fraud-case-summary); // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): 146 → 148 (+2 analytics: schedule-deliveries, kpi-snapshot-history); // PHASE-056 (W-111 — D-16, dated 2026-12-07): 143 → 146 (+3 payments/integrations: billing.payment-links, integrations.store-imports, integrations.shipments); // PHASE-055 (W-93 — D-16, dated 2026-12-06): 141 → 143 (+2 api-platform: platform.api-usage, platform.webhook-deliveries); // PHASE-054 (W-80, T-16, dated 2026-12-05): 136 → 141 (+5 tax-compliance: provision-summary, withholding-statement, calendar-obligations, multi-year-statement, transfer-pricing-extract); // PHASE-053 (W-64, T-15, dated 2026-12-04): 128 → 136 (+8 accounting/treasury depth: segment-pnl, cash-flow-indirect, fx-revaluation, dimension-analysis, cash-flow-forecast, cash-position, guarantees-register, netting-statement); PHASE-052 (W-49, T-14, dated 2026-11-28): 126 → 128 (+2 workflow: pending-approvals, sla-aging); PHASE-051 (W-40, T-15, dated 2026-11-26): 122 → 126 (+4 trade: lc-register, customs-declaration-register, shipment-status, duty-drawback-status); PHASE-050 (W-30, T-17, dated 2026-11-23): 118 → 122 (+4 quality: ncr-register, capa-status, calibration-due, complaints-summary); PHASE-049 (W-22, T-16, dated 2026-11-22): 114 → 118 (+4 cmms: maintenance-costs, maintenance-backlog, meter-readings, expiry-register) // PHASE-061 (W-197 — T-05, dated 2026-12-13): 155 → 156 (+1 pos retail: pos.gift-card-liability — the gift-card liability roll with the G-78 GL-vs-register tie; ALL PIN SITES TOGETHER at the wave, the W-185 law; this reader's copy extended in the SAME increment);
    const ids = new Set(snapshot.map((row) => row.id));
    expect(ids.size).toBe(177)  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): 174 → 177 (+3 accrual & recurring-commerce: accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure — the THREE 068 data-source modules register at their own consecutive slots 76…78, the window 75 → 78 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-067 (W-312 — T-11, dated 2026-12-20): 169 → 174 (+5 ifrs ownership disclosure: ifrs.combination-note · ifrs.sbp.expense · ifrs.db-plan-position · ifrs.nci.statement · ifrs.xbrl.validation — the FIVE 067 ifrs data-source modules register at their own consecutive slots 71…75, the window 70 → 75 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-066 (W-295 — T-09, dated 2026-12-19): 164 → 169 (+5 ifrs disclosure: ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — the FIVE ifrs data-source modules register at 66…70, the window 65 → 70; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-065 (W-282, dated 2026-12-18): re-anchored 160 → 164 — the four growth report contracts (W-274/W-275), the W-189 all-pin-sites law honored at the gates wave // PHASE-064 (W-263 — T-15, dated 2026-12-18): 159 → 160 (+1 ai: ai.activity-report — the ai data-source module registers; the window 62 → 63) // PHASE-063 (W-241 — T-11, dated 2026-12-15): 157 → 159 (+2 localization: localization.yemen-sales-tax + localization.yemen-zakat-al-mal — the Yemen worksheets under the D-09 verification discipline; ALL PIN SITES TOGETHER at the wave, the W-237 law; this reader's copy extended in the SAME increment) // PHASE-063 (W-237 — T-07, dated 2026-12-15): 156 → 157 (+1 localization: localization.season-comparison — the season-over-season analytics over the season_packs history; ALL PIN SITES TOGETHER at the wave, the W-157 law; this reader's copy extended in the SAME increment) // PHASE-061 (W-195 — T-03, dated 2026-12-13): 154 → 155 (+1 pos: pos.loyalty-activity — ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class) PHASE-060 (W-185 — T-12, dated 2026-12-12): 153 → 154 (+1 sales pipeline-forecast: sales.pipeline-forecast — the 060 quartet's SECOND contract, ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class); // PHASE-060 (W-179 — T-06, dated 2026-12-12): 152 → 153 (+1 sales rebates: sales.rebate-accruals — this reader's copy extended in the SAME increment, the W-134 mirror class); // // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): 150 → 152 (+2 platform-ops: quota-usage, backup-history) — this reader's copy updated at the claim site; // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): 148 → 150 (+2 governance: dsr-register, fraud-case-summary); // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): 146 → 148 (+2 analytics: schedule-deliveries, kpi-snapshot-history); // PHASE-056 (W-111 — D-16, dated 2026-12-07): 143 → 146 (+3 payments/integrations: billing.payment-links, integrations.store-imports, integrations.shipments); // PHASE-055 (W-93 — D-16, dated 2026-12-06): 141 → 143 (+2 api-platform: platform.api-usage, platform.webhook-deliveries); // PHASE-054 (W-80, T-16, dated 2026-12-05): 136 → 141 (+5 tax-compliance: provision-summary, withholding-statement, calendar-obligations, multi-year-statement, transfer-pricing-extract); // PHASE-053 (W-64, T-15, dated 2026-12-04): 128 → 136 (+8 accounting/treasury depth: segment-pnl, cash-flow-indirect, fx-revaluation, dimension-analysis, cash-flow-forecast, cash-position, guarantees-register, netting-statement); PHASE-052 (W-49, T-14, dated 2026-11-28): 126 → 128 (+2 workflow: pending-approvals, sla-aging); PHASE-051 (W-40, T-15, dated 2026-11-26): 122 → 126 (+4 trade: lc-register, customs-declaration-register, shipment-status, duty-drawback-status); PHASE-050 (W-30, T-17, dated 2026-11-23): 118 → 122 (+4 quality: ncr-register, capa-status, calibration-due, complaints-summary); PHASE-049 (W-22, T-16, dated 2026-11-22): 114 → 118 (+4 cmms: maintenance-costs, maintenance-backlog, meter-readings, expiry-register) // PHASE-061 (W-197 — T-05, dated 2026-12-13): 155 → 156 (+1 pos retail: pos.gift-card-liability — the gift-card liability roll with the G-78 GL-vs-register tie; ALL PIN SITES TOGETHER at the wave, the W-185 law; this reader's copy extended in the SAME increment);
  });
});

describe("reproducibility (REPORT_RECONCILIATION §2)", () => {
  it("two runs at a fixed asOf are byte-identical in rows, totals and assertions", async () => {
    const asOf = new Date(Date.now() + 60_000).toISOString(); // safely after every posting
    const params = { dateFrom: "2026-01-01", dateTo: "2026-01-31", asOf, locale: "en" };
    // Fresh RunService per run → both executions recompute (no cache carry).
    const first = (await runReport("financial.trial-balance", params)).result!;
    const second = (await runReport("financial.trial-balance", params)).result!;
    expect(second.freshness.asOf).toBe(asOf);
    expect(JSON.stringify(second.rows)).toBe(JSON.stringify(first.rows));
    expect(JSON.stringify(second.totals)).toBe(JSON.stringify(first.totals));
    expect(JSON.stringify(second.assertions)).toBe(JSON.stringify(first.assertions));
    expect(JSON.stringify(second.groups)).toBe(JSON.stringify(first.groups));
    // The envelope's echo carries the frozen asOf — deterministic too.
    expect(JSON.stringify(second.paramsEcho)).toBe(JSON.stringify(first.paramsEcho));
  });
});
