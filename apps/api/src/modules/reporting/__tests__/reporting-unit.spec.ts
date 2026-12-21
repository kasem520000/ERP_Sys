import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { REPORT_CONTRACTS } from "../registry";
import { registrySnapshot, validateRegistry } from "../registry/runtime";
import { trialBalanceContract } from "../registry/financial/statements";
import { ReportCache } from "../application/cache";
import type { ReportResult } from "../application/contract";
import {
  assertContractPermission,
  intersectBranchScope,
  PermissionDeniedError,
} from "../application/scope";
import {
  assertionStatus,
  assertExact,
  bsCurrentYearOnce,
  cfCashTie,
  glEntryBalance,
  isTbTie,
  ledgerTie,
  tbClosingNetZero,
  tbDebitsEqualCredits,
} from "../application/assertions";
import { amountToWords } from "../application/export/tafqit";
import { renderCsv } from "../application/export/csv";
import { inspectWorkbook, renderXlsx } from "../application/export/xlsx";
import { pageFooterTemplate } from "@erp/ui/print";
import { Semaphore } from "../../../infra/concurrency/semaphore";

/**
 * PHASE-013 unit suite (REPORTING_ARCHITECTURE §2/§6, REPORT_RECONCILIATION
 * §1, PRINTING_AND_EXPORT §2/§4/§5): the registry meta-tests (boot
 * validation failure modes), the report cache (param canonicalization, TTL
 * semantics, event invalidation), scope intersection, the assertion engine,
 * tafqit fixtures, and the CSV/XLSX render contracts — all against pure
 * functions and direct constructions, no database (the statement math and
 * run lifecycle are proven by src/__db__/reporting/).
 */

// The known-permission catalog re-declared from ReportingModule (the boot
// rule asserts registry ↔ seeded-catalog parity; drift must fail here).
const KNOWN_PERMISSIONS: ReadonlySet<string> = new Set([
  "reporting.reports.run",
  "reporting.reports.export",
  "reporting.templates.manage",
  "reports.financial.tb.read",
  "reports.financial.gl.read",
  "reports.financial.is.read",
  "reports.financial.bs.read",
  "reports.financial.cf.read",
  "reports.financial.close.read",
  "reports.accounting.cost-centers.read",
  "accounting.journals.read",
  "reports.ar.aging.read",
  "reports.ap.aging.read",
  "sales.statements.read",
  "purchasing.statements.read",
  "reports.ar-alloc.read",
  "partners.balances.read",
  "reports.sales.by-item.read",
  "reports.sales.by-customer.read",
  "reports.sales.by-rep.read",
  "reports.sales.by-paymethod.read",
  "reports.sales.pipeline.read",
  "reports.sales.by-branch.read",
  "reports.sales.profitability.read",
  "reports.purchasing.by-supplier.read",
  "reports.purchasing.by-item.read",
  "reports.purchasing.grni.read",
  "purchasing.po.read",
  "reports.purchasing.matching.read",
  "inventory.stock.read",
  "inventory.moves.read",
  "inventory.valuation.read",
  "inventory.batches.read",
  "inventory.counts.read",
  "inventory.serials.read",
  "treasury.cash.read",
  "treasury.receipts.read",
  "treasury.payments.read",
  "treasury.petty.read",
  "treasury.expenses.read",
  "treasury.shifts.read",
  "treasury.bankrec.read",
  "reports.treasury.fx.read",
  "reports.tax.vat-return.read",
  "reports.tax.summary.read",
  // PHASE-035 T-06: the tax.e-invoicing-log permission (module-register
  // convention — the seeded key every e-invoicing route uses).
  "tax.einvoicing.manage",
  "platform.audit.read",
  "platform.users.read",
  "platform.reporting.read",
  "platform.tenants.read",
  // PHASE-018 (0026 seed): the manufacturing report keys
  "manufacturing.costing.read",
  "manufacturing.genealogy.read",
  "manufacturing.qc.manage",
  // PHASE-019 (0027 seed): the CRM services report key
  "crm.contracts.manage",
  // PHASE-026 (0037 seed): the fixed-assets report keys
  "fixed_assets.reports.view",
  // PHASE-049 (0108 §1 seed, matrix §3.27 — W-22, T-16, dated
  // 2026-11-22): the CMMS report keys (the same §12 convention —
  // the four contracts ride the module's own read keys the /assets
  // routes ride; the grants the fullContext actor needs to run them).
  "assets.maintenance.view",
  "assets.meters.view",
  "assets.expiry.view",
  // PHASE-050 (0116 §5a seed, matrix §3.28 — W-30, T-17, dated
  // 2026-11-23): the quality report key (the same §12 convention — the
  // four contracts ride the module's own finance-read key the /quality
  // routes ride; the grant the fullContext actor needs to run them).
  "quality.view",
  // PHASE-051 (0122 §5 seed, matrix §3.29 — W-40, T-15, dated
  // 2026-11-26): the trade report keys (the same §12 convention — the
  // four contracts ride the module's own read keys the /trade routes
  // ride).
  "trade.lc.view",
  "trade.customs.view",
  "trade.shipments.view",
  "trade.view",
  // PHASE-027 (0038 seed): the notes/installments report keys
  "notes.notes.view",
  "installments.plans.view",
  // PHASE-028/029 (0004 pre-seeded §3.13/§3.14, restored lineage): the budgeting/payroll report keys
  "budgeting.reports.view",
  "payroll.reports.view",
  // PHASE-034 (0041 seed): the consolidation report key (§3.15)
  "consolidation.reports.view",
  "consolidation.eliminations.create",
  // PHASE-038 (0051 seed, matrix §3.16): the sourcing report keys.
  "purchasing.rfqs.read",
  // PHASE-039 (0056 seed): the returns + collections report keys (the same
  // §12 module-register convention — both gate on their route permissions).
  "sales.rma.read",
  "sales.dunning.manage",
  // PHASE-041 (0064 seed): the communications report key.
  "communication.outbox.read",
  // PHASE-042 (0065 seed): the manufacturing-execution OEE report key (the
  // utilization + downtime-analysis contracts' read permission).
  "manufacturing.oee.read",
  // PHASE-044 (0071 seed, matrix §3.21): the WMS intelligence report keys
  // (bin-contents rides the locations key, the cycle-count variance the
  // cycle_counts key, the ABC classification the analysis-tier abc key;
  // slow-movement rides the existing stock read).
  "inventory.wms.locations",
  "inventory.cycle_counts",
  "inventory.abc",
  // PHASE-043 (0078 seed, matrix §3.22): the planning reports' key — both
  // mrp-exceptions and atp-position ride manufacturing.mrp.
  "manufacturing.mrp",
  // PHASE-045 (0086 seed, matrix §3.23): the hr report keys (the §12
  // module-register convention — the three workforce registers ride the
  // module's own read keys the /hr routes ride).
  "hr.attendance",
  "hr.leave",
  "hr.overtime",
  // PHASE-047 (0098 §1 seed, matrix §3.25 — W-6, T-15): the talent report
  // keys (the same §12 convention — the four contracts ride the module's
  // own read keys the /hr talent routes ride).
  "hr.performance.view",
  "hr.recruitment.view",
  "hr.training.view",
  "hr.documents.manage",
  // PHASE-048 (0103 §1 seed, matrix §3.26 — W-14, T-17, dated
  // 2026-11-22): the projects report keys (the same §12 convention —
  // the four contracts ride the module's own read keys the /projects
  // routes ride).
  "projects.evm.view",
  "projects.contracting.view",
  "projects.fieldservice.view",
  // PHASE-052 (0130 §5 seed, matrix §3.30 — W-49, T-14, dated
  // 2026-11-28): the workflow report keys (the same §12 convention —
  // the two contracts ride the module's own keys the workflow routes
  // ride).
  "workflow.inbox.act",
  "workflow.escalation.manage",
  // PHASE-055 (W-93 — D-16, dated 2026-12-06): the api-platform report
  // keys (the same §12 convention — the two contracts ride the module's
  // own keys the /settings api-platform planes ride).
  "api.usage.view",
  "api.deliveries.view",
  // PHASE-056 (W-111 — D-16, dated 2026-12-07): the payments + integrations
  // report keys (the same §12 convention — the three contracts ride the
  // modules' own keys the W-110 boards + the W-100/W-105/W-108 routes ride).
  "billing.payment_links.manage",
  "integrations.staging.manage",
  "integrations.carriers.manage",
  // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): the governance report
  // keys (the same §12 convention — the two contracts ride the 0187-seeded
  // module keys the governance boards + the session-plane routes ride).
  "governance.dsr",
  "governance.fraud",
  // PHASE-060 (W-179 — T-06, dated 2026-12-12): the rebate-accruals
  // contract's key (the same §12 convention — the contract rides the
  // 0206-seeded sales.rebates key the rebate console + the THIRTEEN
  // session-plane routes ride; the W-134 mirror class: this reader's
  // copy extends in the SAME increment as the contract).
  "sales.rebates",
  // PHASE-063 (W-237 — T-07, dated 2026-12-15): the season-comparison
  // contract key (the same §12 convention — the contract rides the
  // 0231-seeded localization.seasons.manage family key the twelve
  // /localization/season-packs routes ride; NO new key — the sales.rebates
  // one-key precedent; the W-134 mirror class: this reader's copy extends
  // in the SAME increment as the contract).
  "localization.seasons.manage",
  // PHASE-063 (W-241 — T-11, dated 2026-12-15): the Yemen pair's key (the
  // same §12 convention — BOTH contracts ride the 0231-seeded
  // country-pack family key the /localization/jofotara routes ride;
  // NO new key — the sales.rebates one-key precedent; the W-134 mirror
  // class: this reader's copy extends in the SAME increment as the
  // contracts).
  "localization.country-packs.manage",
  // PHASE-060 (W-185 — T-12, dated 2026-12-12): the pipeline-forecast
  // contract's key (the same §12 convention — the contract rides the
  // 0206-seeded sales.forecasts key the forecast console + the FOUR
  // session-plane routes ride; the W-134 mirror class: this reader's
  // copy extends in the SAME increment as the contract).
  "sales.forecasts",
  // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): the platform-ops
  // pair's keys (the same §12 convention — the two contracts ride the
  // 0195-seeded platform.* keys the consoles + the evidence exports
  // ride; the 0060 law: platform_admin ONLY, never tenant-assignable).
  "platform.quotas",
  "platform.backups",
  // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): the analytics report
  // keys (the same §12 convention — the two contracts ride the 0179-seeded
  // module keys the analytics boards + the session-plane routes ride).
  "analytics.schedules",
  "analytics.kpi_engine",
  // PHASE-053 (0142 §1 seed, matrix §3.30 — W-64, T-15, dated
  // 2026-12-04): the accounting-depth + treasury-depth report keys
  // (the same §12 module-register convention — the eight contracts
  // ride the modules' own keys the routes ride).
  "accounting.journal_entries.view",
  "accounting.revaluation.run",
  "accounting.netting.manage",
  "treasury.forecasts.manage",
  "treasury.position.view",
  "treasury.guarantees.manage",
  // PHASE-054 (W-80 — T-16): the tax-compliance report keys (0152 §1).
  "tax.provisions.view",
  "tax.withholding.manage",
  "tax.calendar.view",
  "tax.transfer_pricing.view",
  // PHASE-064 (W-263 — T-15, dated 2026-12-18): the activity report's key
  // (the §12 module-register convention — the contract rides the
  // 0234-seeded ai.audit.view owner key the audit + cost-ledger review
  // plane rides; NO new key — D-11's own letter, the sales.rebates
  // one-key precedent; the W-134 mirror class: this reader's copy extends
  // in the SAME increment as the contract).
  "ai.audit.view",
  // PHASE-065 (W-274 — T-07, dated 2026-12-18): the growth revenue pair's
  // key (the same §12 convention — BOTH contracts ride the
  // 0239-seeded growth.analytics.view key the growth console family
  // rides; NO new key; the W-134 mirror class: this reader's copy
  // extends in the SAME increment as the contracts).
  "growth.analytics.view",
  // PHASE-066 (W-295 — T-09, dated 2026-12-19): the FIVE ifrs disclosure
  // contracts' key (the same §12 convention — ALL FIVE contracts ride the
  // 0253-seeded ifrs.disclosures.read key, matrix §3.42: OWNER +
  // ACCOUNTANT + VIEWER, the D-10 law; NO new key — the sales.rebates
  // one-key precedent; the W-134 mirror class: this reader's copy extends
  // in the SAME increment as the contracts — the registry meta-test's own
  // catalog-lag arm of the boot-set catch [a], repaired in the SAME
  // increment).
  "ifrs.disclosures.read",
  // PHASE-068 (W-330 — T-12, dated 2026-12-21): the THREE accrual &
  // recurring-commerce contracts' keys (the same §12 convention — the
  // contracts ride the 0270-seeded family keys the accrual boards +
  // the family routes ride, matrix §3.44: accounting.allocation.read ·
  // sales.recurring.manage · sales.contract-balances.read; NO new key
  // at this web wave; the W-146/W-295 law at the claim site: this
  // reader copy travels with the writer — the catalog lag caught by the
  // W-330 completion gate [9c] run and repaired in the SAME increment).
  "accounting.allocation.read",
  "sales.recurring.manage",
  "sales.contract-balances.read",
]);

/** A minimal but type-complete stored envelope for cache/CSV/XLSX tests. */
function fakeResult(overrides: Partial<ReportResult> = {}): ReportResult {
  return {
    reportId: "financial.trial-balance",
    contractVersion: 1,
    runId: "018f0000-0000-7000-8000-000000000001",
    paramsEcho: { dateFrom: "2026-01-01", dateTo: "2026-01-31", locale: "en" },
    columns: [
      { id: "accountCode", label: { ar: "رمز الحساب", en: "Account code" }, type: "text" },
      { id: "accountName", label: { ar: "الحساب", en: "Account" }, type: "text" },
      {
        id: "periodDebit",
        label: { ar: "مدين الفترة", en: "Period debit" },
        type: "money",
        numeric: true,
      },
    ],
    groups: [{ key: "ASSET", label: { ar: "الأصول", en: "Assets" } }],
    rows: [
      {
        key: "a1",
        groupKey: "ASSET",
        values: { accountCode: "1111", accountName: 'Acme, "Ltd"', periodDebit: "10500.0000" },
      },
      {
        key: "a2",
        groupKey: "ASSET",
        values: { accountCode: "1130", accountName: "AR control", periodDebit: "1380.0000" },
      },
    ],
    totals: [
      { id: "periodDebit", label: { ar: "إجمالي مدين الفترة", en: "Total period debit" }, amount: "11880.0000", kind: "sum" },
      { id: "periodCredit", label: { ar: "إجمالي دائن الفترة", en: "Total period credit" }, amount: "11880.0000", kind: "check" },
    ],
    assertions: [
      { id: "tb-debits-equal-credits", status: "PASS", compared: { left: "11880.0000", right: "11880.0000" } },
      { id: "tb-closing-net-zero", status: "PASS", compared: { left: "11880.0000", right: "11880.0000" } },
    ],
    freshness: { computedAt: "2026-02-01T10:00:00.000Z", asOf: "2026-02-01T09:00:00.000Z", cacheState: "recomputed" },
    formatting: { baseCurrency: "SAR", numerals: "western", locale: "en" },
    ...overrides,
  };
}

describe("registry meta-tests (boot validation, §2)", () => {
  it("the 146 frozen contracts validate against the known-permission catalog", () => { // PHASE-052 (W-49, T-14, dated 2026-11-28): 126 → 128 (+2 workflow: pending-approvals, sla-aging); PHASE-049 (W-22, T-16, dated 2026-11-22): 114 → 118 (+4 cmms: maintenance-costs, maintenance-backlog, meter-readings, expiry-register); PHASE-048 (W-14, T-17, dated 2026-11-22): 110 → 114 (+4 projects)
    const result = validateRegistry([...REPORT_CONTRACTS], { knownPermissions: KNOWN_PERMISSIONS });
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.count).toBe(177)  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): 174 → 177 (+3 accrual & recurring-commerce: accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure — the THREE 068 data-source modules register at their own consecutive slots 76…78, the window 75 → 78 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-067 (W-312 — T-11, dated 2026-12-20): 169 → 174 (+5 ifrs ownership disclosure: ifrs.combination-note · ifrs.sbp.expense · ifrs.db-plan-position · ifrs.nci.statement · ifrs.xbrl.validation — the FIVE 067 ifrs data-source modules register at their own consecutive slots 71…75, the window 70 → 75 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-066 (W-295 — T-09, dated 2026-12-19): 164 → 169 (+5 ifrs disclosure: ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — the FIVE ifrs data-source modules register at 66…70, the window 65 → 70; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-065 (W-275 — T-08, dated 2026-12-18): 162 → 164 (+2 growth: growth.feature-adoption + growth.customer-health — the platform-plane pair's second wave [the same D-14 plane marker, the same growth.analytics.view key]; the growth data-source module STANDS at the window 65 — the 0244 adoption fold + the W-273 health board read — ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment) // PHASE-065 (W-274 — T-07, dated 2026-12-18): 160 → 162 (+2 growth: growth.revenue-overview + growth.churn-cohorts — THE FIRST PLATFORM-PLANE PAIR (D-14: the plane marker in the contract shape); the growth data-source module registers; the window 63 → 65 — ALL PIN SITES TOGETHER at the wave, the W-263 law; this reader's copy extended in the SAME increment) // PHASE-064 (W-263 — T-15, dated 2026-12-18): 159 → 160 (+1 ai: ai.activity-report — the ai data-source module registers; the window 62 → 63) // PHASE-063 (W-241 — T-11, dated 2026-12-15): 157 → 159 (+2 localization: localization.yemen-sales-tax + localization.yemen-zakat-al-mal — the Yemen worksheets under the D-09 verification discipline; ALL PIN SITES TOGETHER at the wave, the W-237 law; this reader's copy extended in the SAME increment) // PHASE-063 (W-237 — T-07, dated 2026-12-15): 156 → 157 (+1 localization: localization.season-comparison — the season-over-season analytics over the season_packs history; ALL PIN SITES TOGETHER at the wave, the W-157 law; this reader's copy extended in the SAME increment) // PHASE-061 (W-195 — T-03, dated 2026-12-13): 154 → 155 (+1 pos: pos.loyalty-activity — ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class) PHASE-060 (W-185 — T-12, dated 2026-12-12): 153 → 154 (+1 sales pipeline-forecast: sales.pipeline-forecast — the 060 quartet's SECOND contract, ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class); // // PHASE-060 (W-179 — T-06, dated 2026-12-12): 152 → 153 (+1 sales rebates: sales.rebate-accruals — this reader's copy extended in the SAME increment, the W-134 mirror class); // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): 150 → 152 (+2 platform-ops: quota-usage, backup-history) — this reader's copy updated at the claim site; // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): 148 → 150 (+2 governance: dsr-register, fraud-case-summary); // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): 146 → 148 (+2 analytics: schedule-deliveries, kpi-snapshot-history); // PHASE-056 (W-111 — D-16, dated 2026-12-07): 143 → 146 (+3 payments/integrations: billing.payment-links, integrations.store-imports, integrations.shipments); // PHASE-055 (W-93 — D-16, dated 2026-12-06): 141 → 143 (+2 api-platform: platform.api-usage, platform.webhook-deliveries); // PHASE-054 (W-80, T-16, dated 2026-12-05): 136 → 141 (+5 tax-compliance: provision-summary, withholding-statement, calendar-obligations, multi-year-statement, transfer-pricing-extract); // PHASE-052 (W-49, T-14, dated 2026-11-28): 126 → 128 (+2 workflow: pending-approvals, sla-aging); PHASE-051 (W-40, T-15, dated 2026-11-26): 122 → 126 (+4 trade: lc-register, customs-declaration-register, shipment-status, duty-drawback-status); PHASE-050 (W-30, T-17, dated 2026-11-23): 118 → 122 (+4 quality: ncr-register, capa-status, calibration-due, complaints-summary); PHASE-049 (W-22, T-16, dated 2026-11-22): 114 → 118 (+4 cmms: maintenance-costs, maintenance-backlog, meter-readings, expiry-register) // PHASE-061 (W-197 — T-05, dated 2026-12-13): 155 → 156 (+1 pos retail: pos.gift-card-liability — the gift-card liability roll with the G-78 GL-vs-register tie; ALL PIN SITES TOGETHER at the wave, the W-185 law; this reader's copy extended in the SAME increment);
  });

  it("snapshot exposes id + permission for navigation and includes the trial balance", () => {
    const snapshot = registrySnapshot(REPORT_CONTRACTS);
    expect(snapshot).toHaveLength(177)  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): 174 → 177 (+3 accrual & recurring-commerce: accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure — the THREE 068 data-source modules register at their own consecutive slots 76…78, the window 75 → 78 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-067 (W-312 — T-11, dated 2026-12-20): 169 → 174 (+5 ifrs ownership disclosure: ifrs.combination-note · ifrs.sbp.expense · ifrs.db-plan-position · ifrs.nci.statement · ifrs.xbrl.validation — the FIVE 067 ifrs data-source modules register at their own consecutive slots 71…75, the window 70 → 75 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-066 (W-295 — T-09, dated 2026-12-19): 164 → 169 (+5 ifrs disclosure: ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — the FIVE ifrs data-source modules register at 66…70, the window 65 → 70; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-065 (W-275 — T-08, dated 2026-12-18): 162 → 164 (+2 growth: growth.feature-adoption + growth.customer-health — the platform-plane pair's second wave [the same D-14 plane marker, the same growth.analytics.view key]; the growth data-source module STANDS at the window 65 — ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment) // PHASE-065 (W-274 — T-07, dated 2026-12-18): 160 → 162 (+2 growth: growth.revenue-overview + growth.churn-cohorts — THE FIRST PLATFORM-PLANE PAIR (D-14: the plane marker in the contract shape); the growth data-source module registers; the window 63 → 65 — ALL PIN SITES TOGETHER at the wave, the W-263 law; this reader's copy extended in the SAME increment) // PHASE-064 (W-263 — T-15, dated 2026-12-18): 159 → 160 (+1 ai: ai.activity-report — the ai data-source module registers; the window 62 → 63) // PHASE-063 (W-241 — T-11, dated 2026-12-15): 157 → 159 (+2 localization: localization.yemen-sales-tax + localization.yemen-zakat-al-mal — the Yemen worksheets under the D-09 verification discipline; ALL PIN SITES TOGETHER at the wave, the W-237 law; this reader's copy extended in the SAME increment) // PHASE-063 (W-237 — T-07, dated 2026-12-15): 156 → 157 (+1 localization: localization.season-comparison — the season-over-season analytics over the season_packs history; ALL PIN SITES TOGETHER at the wave, the W-157 law; this reader's copy extended in the SAME increment) // PHASE-061 (W-195 — T-03, dated 2026-12-13): 154 → 155 (+1 pos: pos.loyalty-activity — ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class) PHASE-060 (W-185 — T-12, dated 2026-12-12): 153 → 154 (+1 sales pipeline-forecast: sales.pipeline-forecast — the 060 quartet's SECOND contract, ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class); // PHASE-060 (W-179 — T-06, dated 2026-12-12): 152 → 153 (+1 sales rebates: sales.rebate-accruals — this reader's copy extended in the SAME increment, the W-134 mirror class); // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): 150 → 152 (+2 platform-ops: quota-usage, backup-history); // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): 148 → 150 (+2 governance: dsr-register, fraud-case-summary); // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): 146 → 148 (+2 analytics: schedule-deliveries, kpi-snapshot-history); // PHASE-056 (W-111 — D-16, dated 2026-12-07): 143 → 146 (+3 payments/integrations: billing.payment-links, integrations.store-imports, integrations.shipments); // PHASE-055 (W-93 — D-16, dated 2026-12-06): 141 → 143 (+2 api-platform: platform.api-usage, platform.webhook-deliveries); // PHASE-054 (W-80, T-16, dated 2026-12-05): 136 → 141 (+5 tax-compliance: provision-summary, withholding-statement, calendar-obligations, multi-year-statement, transfer-pricing-extract); // PHASE-052 (W-49, T-14, dated 2026-11-28): 126 → 128 (+2 workflow: pending-approvals, sla-aging); PHASE-051 (W-40, T-15, dated 2026-11-26): 122 → 126 (+4 trade: lc-register, customs-declaration-register, shipment-status, duty-drawback-status); PHASE-050 (W-30, T-17, dated 2026-11-23): 118 → 122 (+4 quality: ncr-register, capa-status, calibration-due, complaints-summary); PHASE-049 (W-22, T-16, dated 2026-11-22): 114 → 118 (+4 cmms: maintenance-costs, maintenance-backlog, meter-readings, expiry-register) // PHASE-061 (W-197 — T-05, dated 2026-12-13): 155 → 156 (+1 pos retail: pos.gift-card-liability — the gift-card liability roll with the G-78 GL-vs-register tie; ALL PIN SITES TOGETHER at the wave, the W-185 law; this reader's copy extended in the SAME increment);
    const tb = snapshot.find((row) => row.id === "financial.trial-balance");
    expect(tb).toBeDefined();
    expect(tb!.requiredPermission).toBe("reports.financial.tb.read");
    expect(tb!.version).toBe(1);
    expect(tb!.executionClass).toBe("inline");
  });

  it("a malformed contract (no dataSources) fails validation", () => {
    const malformed = { ...trialBalanceContract, dataSources: [] };
    const result = validateRegistry([malformed], { knownPermissions: KNOWN_PERMISSIONS });
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors.join("; ")).toContain("dataSources");
  });

  it("a duplicate report id fails validation with the duplicate named", () => {
    const result = validateRegistry([trialBalanceContract, { ...trialBalanceContract }], {
      knownPermissions: KNOWN_PERMISSIONS,
    });
    expect(result.ok).toBe(false);
    expect(result.errors.join("; ")).toContain("duplicate");
    expect(result.errors.join("; ")).toContain("financial.trial-balance");
  });

  it("an unknown required permission fails validation", () => {
    const rogue = { ...trialBalanceContract, requiredPermission: "reports.financial.nope.read" };
    const result = validateRegistry([rogue], { knownPermissions: KNOWN_PERMISSIONS });
    expect(result.ok).toBe(false);
    expect(result.errors.join("; ")).toContain("unknown permission");
    expect(result.errors.join("; ")).toContain("reports.financial.nope.read");
  });

  it("a financial contract missing a §11 minimum assertion fails with the id named", () => {
    const stripped = {
      ...trialBalanceContract,
      assertions: trialBalanceContract.assertions.filter((a) => a.id !== "tb-closing-net-zero"),
    };
    const result = validateRegistry([stripped], { knownPermissions: KNOWN_PERMISSIONS });
    expect(result.ok).toBe(false);
    expect(result.errors.join("; ")).toContain("tb-closing-net-zero");
    expect(result.errors.join("; ")).toContain("§11");
  });
});

describe("report cache (§6)", () => {
  let cache: ReportCache;

  beforeEach(() => {
    cache = new ReportCache();
  });
  afterEach(() => {
    cache.detach();
    vi.useRealTimers();
  });

  it("paramsHash is deterministic regardless of key order (nested too)", () => {
    const left = { a: 1, b: 2, nested: { x: "1.0000", y: [1, 2, { z: 3 }] } };
    const right = { nested: { y: [1, 2, { z: 3 }], x: "1.0000" }, b: 2, a: 1 };
    expect(ReportCache.paramsHash(left)).toBe(ReportCache.paramsHash(right));
    // Different content still hashes differently.
    expect(ReportCache.paramsHash({ a: 1, b: 3 })).not.toBe(ReportCache.paramsHash({ a: 1, b: 2 }));
  });

  it("cacheKey separates tenants for identical report params", () => {
    const parts = {
      reportId: "financial.trial-balance",
      contractVersion: 1,
      params: { dateFrom: "2026-01-01", dateTo: "2026-01-31", locale: "en" },
    };
    const keyA = ReportCache.cacheKey({ tenantId: "tenant-a", ...parts });
    const keyB = ReportCache.cacheKey({ tenantId: "tenant-b", ...parts });
    expect(keyA).not.toBe(keyB);
    // asOf participates in the params hash: current and as-of never share.
    const current = ReportCache.cacheKey({
      tenantId: "tenant-a",
      ...parts,
      params: { ...parts.params, asOf: null },
    });
    const frozen = ReportCache.cacheKey({
      tenantId: "tenant-a",
      ...parts,
      params: { ...parts.params, asOf: "2026-02-01T00:00:00.000Z" },
    });
    expect(current).not.toBe(frozen);
  });

  // PHASE-059 (W-158 — T-06, D-06): the cache rebacked behind the CachePort
  // — the get/set calls are now ASYNC (the port's own law) and get carries
  // the tenantId (the `report:{tenantId}:` namespace key). The §6 semantics
  // assertions stand verbatim (the reader-copy law: this spec traveled with
  // the reback in the same increment).
  it("entries expire after their TTL (as-of semantics use the declared TTL)", async () => {
    vi.useFakeTimers();
    const key = "k-ttl";
    await cache.setForTenant("t1", key, fakeResult(), 50);
    expect(await cache.get("t1", key)).toBeDefined();
    vi.advanceTimersByTime(60);
    expect(await cache.get("t1", key)).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it("'current' semantics cap the TTL at 60 s regardless of the declared TTL", async () => {
    vi.useFakeTimers();
    const key = "k-current";
    await cache.setForTenant("t1", key, fakeResult(), 120_000);
    vi.advanceTimersByTime(50_000);
    expect(await cache.get("t1", key, { semantics: "current" })).toBeDefined();
    vi.advanceTimersByTime(11_000); // 61 s total > the 60 s current cap
    expect(await cache.get("t1", key, { semantics: "current" })).toBeUndefined();
    // ... while as-of semantics honor the declared 120 s TTL.
    await cache.setForTenant("t1", key, fakeResult(), 120_000);
    vi.advanceTimersByTime(61_000);
    expect(await cache.get("t1", key, { semantics: "as-of" })).toBeDefined();
    expect(await cache.get("t1", key, { semantics: "current" })).toBeUndefined();
  });

  it("cacheTtlSeconds 0 means no caching", async () => {
    await cache.setForTenant("t1", "k-zero", fakeResult(), 0);
    expect(cache.size).toBe(0);
    expect(await cache.get("t1", "k-zero")).toBeUndefined();
  });

  it("ledger events drop exactly the affected tenant's entries", async () => {
    let listener: ((event: { type: string; tenantId: string }) => void) | undefined;
    cache.attachLedgerEvents((subscribe) => {
      listener = subscribe;
      return () => undefined;
    });
    expect(listener).toBeDefined();
    await cache.setForTenant("t1", "k1", fakeResult(), 60_000);
    await cache.setForTenant("t1", "k2", fakeResult(), 60_000);
    await cache.setForTenant("t2", "k3", fakeResult(), 60_000);
    expect(cache.size).toBe(3);
    listener!({ type: "journal.posted", tenantId: "t1" });
    expect(cache.size).toBe(1);
    expect(await cache.get("t2", "k3")).toBeDefined();
    listener!({ type: "period.locked", tenantId: "t2" });
    expect(cache.size).toBe(0);
  });

  it("invalidateTenantEntries returns the dropped count", async () => {
    await cache.setForTenant("t1", "k1", fakeResult(), 60_000);
    await cache.setForTenant("t1", "k2", fakeResult(), 60_000);
    await cache.setForTenant("t2", "k3", fakeResult(), 60_000);
    await expect(cache.invalidateTenantEntries("t1")).resolves.toBe(2);
    expect(cache.size).toBe(1);
  });
});

describe("scope intersection (§5)", () => {
  it("tenant-wide grants scope down to the requested branches without narrowing", () => {
    const scope = intersectBranchScope({ effectiveBranchIds: null }, { branchIds: ["a"] });
    expect(scope.branchIds).toEqual(["a"]);
    expect(scope.narrowed).toBe(false);
  });

  it("a branch-scoped user requesting all branches is intersected down to the grants", () => {
    const scope = intersectBranchScope({ effectiveBranchIds: ["a", "b"] }, { branchIds: undefined });
    expect(scope.branchIds).toEqual(["a", "b"]);
    expect(scope.narrowed).toBe(true);
  });

  it("a request beyond the grants is narrowed to the intersection", () => {
    const scope = intersectBranchScope({ effectiveBranchIds: ["a"] }, { branchIds: ["a", "c"] });
    expect(scope.branchIds).toEqual(["a"]);
    expect(scope.narrowed).toBe(true);
  });

  it("assertContractPermission denies without the grant and passes with it", () => {
    const ctx = {
      tenantId: "t1",
      userId: null,
      effectiveBranchIds: null,
      baseCurrency: "SAR",
      permissions: new Set<string>(),
    };
    expect(() => assertContractPermission(trialBalanceContract, ctx)).toThrowError(PermissionDeniedError);
    expect(() => assertContractPermission(trialBalanceContract, ctx)).toThrowError(
      /reports\.financial\.tb\.read/,
    );
    assertContractPermission(trialBalanceContract, {
      ...ctx,
      permissions: new Set(["reports.financial.tb.read"]),
    });
  });
});

describe("assertion engine (§1 — exact-decimal, tolerance 0)", () => {
  it("assertExact passes on exact equality and carries the compared values", () => {
    const pass = assertExact("check-x", "1.0000", "1.0000");
    expect(pass.status).toBe("PASS");
    expect(pass.compared).toEqual({ left: "1.0000", right: "1.0000" });
  });

  it("assertExact fails on any drift with the compared values persisted", () => {
    const fail = assertExact("check-x", "1.0000", "1.0001");
    expect(fail.status).toBe("FAIL");
    expect(fail.compared).toEqual({ left: "1.0000", right: "1.0001" });
  });

  it("assertionStatus aggregates: one FAIL makes the run FAIL", () => {
    expect(assertionStatus([{ id: "a", status: "PASS" }])).toBe("PASS");
    expect(assertionStatus([])).toBe("PASS");
    expect(
      assertionStatus([
        { id: "a", status: "PASS" },
        { id: "b", status: "FAIL" },
      ]),
    ).toBe("FAIL");
  });

  it("tb assertions compare the declared totals with the stable ids", () => {
    expect(tbDebitsEqualCredits("11880.0000", "11880.0000")).toMatchObject({
      id: "tb-debits-equal-credits",
      status: "PASS",
    });
    expect(tbDebitsEqualCredits("11880.0000", "11881.0000").status).toBe("FAIL");
    expect(tbClosingNetZero("0.0000", "0.0000")).toMatchObject({
      id: "tb-closing-net-zero",
      status: "PASS",
    });
    expect(tbClosingNetZero("10.0000", "0.0000").status).toBe("FAIL");
  });

  it("glEntryBalance passes on an empty unbalanced set and names the offenders otherwise", () => {
    const pass = glEntryBalance([]);
    expect(pass.id).toBe("gl-entry-balance");
    expect(pass.status).toBe("PASS");
    expect(pass.compared!.right).toBe("0.0000");
    const fail = glEntryBalance([{ entryNo: "JE-2026-000009", net: "5.0000" }]);
    expect(fail.status).toBe("FAIL");
    expect(fail.compared!.right).toContain("JE-2026-000009");
    expect(fail.detail!.en).toContain("Unbalanced entries: 1");
  });

  it("bsCurrentYearOnce composes closing + YTD and compares to the presented line", () => {
    expect(bsCurrentYearOnce("900.0000", "0.0000", "900.0000")).toMatchObject({
      id: "bs-current-year-once",
      status: "PASS",
    });
    expect(bsCurrentYearOnce("900.0000", "900.0000", "0.0000").status).toBe("PASS");
    expect(bsCurrentYearOnce("900.0000", "0.0000", "800.0000").status).toBe("FAIL");
  });

  it("isTbTie / cfCashTie / ledgerTie keep their §11 identities", () => {
    expect(
      isTbTie(
        [
          { id: "netRevenue", amount: "1200.0000" },
          { id: "expenses-total", amount: "300.0000" },
        ],
        [
          { id: "netRevenue", amount: "1200.0000" },
          { id: "expenses-total", amount: "300.0000" },
        ],
      ).status,
    ).toBe("PASS");
    expect(
      isTbTie(
        [
          { id: "netRevenue", amount: "1200.0000" },
          { id: "expenses-total", amount: "300.0000" },
        ],
        [
          { id: "netRevenue", amount: "1200.0000" },
          { id: "expenses-total", amount: "299.0000" },
        ],
      ).status,
    ).toBe("FAIL");
    expect(cfCashTie("10200.0000", "10200.0000")).toMatchObject({ id: "cf-cash-tie", status: "PASS" });
    expect(ledgerTie("ar-aging-total", "1000.0000", "1000.0000")).toMatchObject({
      id: "ar-aging-total",
      status: "PASS",
    });
  });
});

describe("tafqit fixtures (PRINTING_AND_EXPORT §2)", () => {
  it("SAR zero renders the canonical zero phrase", () => {
    expect(amountToWords("0.0000", "SAR", "ar")).toBe("صفر ريال سعودي");
  });

  it("SAR 12,500 — the documented example — reads ألفاً وخمسمائة مع المفرد", () => {
    // The docstring example: "اثنا عشر ألفاً وخمسمائة ريال سعودي" — hundreds
    // end the number, so the counted noun stays singular.
    expect(amountToWords("12500.0000", "SAR", "ar")).toBe("اثنا عشر ألفاً وخمسمائة ريال سعودي");
  });

  it("SAR 2,000.50 — dual thousands, 11–99 minor takes the singular هللة", () => {
    const words = amountToWords("2000.5000", "SAR", "ar");
    expect(words).toContain("ألفان");
    expect(words).toContain("ريال سعودي");
    expect(words).toContain("خمسون هللة");
    expect(words).not.toContain("هللات");
  });

  it("KWD 1.234 — 3-dp minor unit, noun-first singular major, singular فلس after 234", () => {
    const words = amountToWords("1.234", "KWD", "ar");
    expect(words).toContain("دينار كويتي واحد");
    expect(words).toContain("مائتان وأربعة وثلاثون فلس");
    expect(words).not.toContain("فلوس");
  });

  it("BHD 2.500 — the dual major form, hundreds-singular minor", () => {
    expect(amountToWords("2.500", "BHD", "ar")).toBe("ديناران بحرينيان وخمسمائة فلس");
  });

  it("OMR 10.250 — 3–10 takes the plural major, 250 takes the singular minor", () => {
    expect(amountToWords("10.250", "OMR", "ar")).toBe("عشرة ريالات عمانية ومائتان وخمسون بيسة");
  });

  it("SAR 15 — 11–99 keeps the accusative singular the original engine got right", () => {
    expect(amountToWords("15.0000", "SAR", "ar")).toBe("خمسة عشر ريالاً سعودياً");
  });

  it("SAR 3.05 — plural major and plural minor for the 3–10 band", () => {
    expect(amountToWords("3.0500", "SAR", "ar")).toBe("ثلاثة ريالات سعودية وخمس هللات");
  });

  it("negative amounts carry the سالب prefix with the same agreement", () => {
    const words = amountToWords("-125.5000", "SAR", "ar");
    expect(words.startsWith("سالب ")).toBe(true);
    expect(words).toContain("مائة وخمسة وعشرون ريالاً سعودياً");
    expect(words).toContain("خمسون هللة");
  });

  it("USD 100.25 in English", () => {
    expect(amountToWords("100.25", "USD", "en")).toBe("one hundred US dollars and twenty-five cents");
  });

  it("EUR 3.07 in English", () => {
    expect(amountToWords("3.07", "EUR", "en")).toBe("three euros and seven cents");
  });

  it("USD zero in English", () => {
    expect(amountToWords("0.00", "USD", "en")).toBe("zero US dollars");
  });
});

describe("CSV export contract (§5)", () => {
  it("renders UTF-8 BOM + locale header + RFC4180 quoting + CRLF + assertion footer", () => {
    const csv = renderCsv(fakeResult());
    const bytes = [...csv];
    expect(bytes.slice(0, 3)).toEqual([0xef, 0xbb, 0xbf]); // BOM (Excel Arabic)
    const text = csv.toString("utf8").slice(1); // strip the BOM for content checks
    // CRLF line endings everywhere.
    expect(text).toContain("\r\n");
    expect(text.split("\r\n")[0]).toBe("Account code,Account,Period debit");
    // RFC4180: the embedded comma/quote value is quoted with doubled quotes.
    expect(text).toContain('"Acme, ""Ltd"""');
    // Totals block then the self-describing footer with assertion ids.
    expect(text).toContain("Total period debit,11880.0000");
    expect(text).toContain("tb-debits-equal-credits,PASS");
    expect(text).toContain("tb-closing-net-zero,PASS");
    expect(text).toContain("as of,2026-02-01T09:00:00.000Z");
    expect(text).toContain("computed at,2026-02-01T10:00:00.000Z");
  });

  it("the header row follows the run locale", () => {
    const csv = renderCsv(
      fakeResult({ formatting: { baseCurrency: "SAR", numerals: "western", locale: "ar" } }),
    );
    const header = csv.toString("utf8").slice(1).split("\r\n")[0]!;
    expect(header).toBe("رمز الحساب,الحساب,مدين الفترة");
  });
});

describe("XLSX export contract (§4)", () => {
  it("locale ar → RTL sheet view, no formulas, single Report sheet", async () => {
    const buffer = await renderXlsx(
      fakeResult({ formatting: { baseCurrency: "SAR", numerals: "western", locale: "ar" } }),
    );
    const workbook = await inspectWorkbook(buffer);
    expect(workbook.rightToLeft).toBe(true);
    expect(workbook.formulas).toEqual([]);
    expect(workbook.sheetNames).toEqual(["Report"]);
  });

  it("locale en → LTR sheet view", async () => {
    const buffer = await renderXlsx(fakeResult());
    const workbook = await inspectWorkbook(buffer);
    expect(workbook.rightToLeft).toBe(false);
    expect(workbook.formulas).toEqual([]);
  });
});

describe("render pool + footer furniture (§3)", () => {
  it("the semaphore bounds concurrency at max and releases waiters in order", async () => {
    const semaphore = new Semaphore(2);
    const release1 = await semaphore.acquire();
    const release2 = await semaphore.acquire();
    expect(semaphore.inUse).toBe(2);
    let thirdAcquired = false;
    const third = semaphore.acquire().then((release) => {
      thirdAcquired = true;
      return release;
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(thirdAcquired).toBe(false); // still waiting — the pool is full
    release1();
    const release3 = await third;
    expect(thirdAcquired).toBe(true);
    expect(semaphore.inUse).toBe(2); // the waiter took the freed slot
    release2();
    release3();
    expect(semaphore.inUse).toBe(0);
  });

  it("the Chromium footer template carries the page-number placeholders per locale", () => {
    const ar = pageFooterTemplate("ar");
    expect(ar).toContain("صفحة");
    expect(ar).toContain('class="pageNumber"');
    expect(ar).toContain('class="totalPages"');
    const en = pageFooterTemplate("en");
    expect(en).toContain("Page");
    expect(en).toContain('class="pageNumber"');
  });
});
