import { describe, expect, it } from "vitest";

import { validateRegistry, registrySnapshot, REPORT_CONTRACTS } from "../../reporting/registry";

/**
 * PHASE-034 T8 · the consolidation-contract registry validation (the
 * sandbox-runnable slice of the reporting-unit meta-tests — the full unit
 * suite's export legs need the live harness (exceljs), exactly as recorded
 * in the PHASE-033 completion report; THIS file imports only the registry,
 * so the four new contracts' boot validation runs everywhere):
 *
 * - the 85-contract registry (76 base + the two PHASE-028 budgeting
 *   rows + the three PHASE-029 payroll rows from the restored lineage +
 *   the four §10 consolidation rows — the restoration merge's union)
 *   validates against the known-permission catalog (a malformed contract
 *   fails startup — REPORT_CONTRACT §2);
 * - the consolidation ids/permissions are exactly the REPORT_CATALOG §10
 *   pins (verbatim keys — the §J reconciliation rule);
 * - every consolidated statement carries the INV-026 headline assertion
 *   with onFailure block-export + the group-view note; the eliminations
 *   log carries the journal-chain tie and drills only to the parent's
 *   books;
 * - statements' data sources name the consolidation module (the §13
 *   readiness matrix's module↔phase cross-check shape).
 */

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
  // PHASE-054 (W-80 step 1, T-16, dated 2026-12-05): the five tax-compliance
  // report contracts' permissions (the 0152-seeded keys — the W-81 closure
  // sweep's honest catch of this local copy's lag, fixed at the claim site).
  "tax.provisions.view",
  "tax.withholding.manage",
  "tax.calendar.view",
  "tax.transfer_pricing.view",
  "platform.audit.read",
  "platform.users.read",
  "platform.reporting.read",
  "platform.tenants.read",
  "manufacturing.costing.read",
  "manufacturing.genealogy.read",
  "manufacturing.qc.manage",
  // PHASE-042 (0065 seed): the OEE reports' key
  "manufacturing.oee.read",
  // PHASE-044 (0071 seed, matrix §3.21): the WMS intelligence report keys.
  "inventory.wms.locations",
  "inventory.cycle_counts",
  "inventory.abc",
  // PHASE-043 (0078 seed, matrix §3.22): the planning reports' key — both
  // manufacturing.mrp-exceptions and manufacturing.atp-position ride it.
  "manufacturing.mrp",
  // PHASE-045 (0086 seed, matrix §3.23): the hr report keys — the three
  // workforce registers ride the module's own read keys.
  "hr.attendance",
  "hr.leave",
  "hr.overtime",
  // PHASE-047 (0098 §1 seed, matrix §3.25 — W-6, T-15): the talent report
  // keys — the four contracts ride the module's own read keys.
  "hr.performance.view",
  "hr.recruitment.view",
  "hr.training.view",
  "hr.documents.manage",
  // PHASE-048 (0103 §1 seed, matrix §3.26 — W-14, T-17, dated
  // 2026-11-22): the projects report keys — the four contracts ride the
  // module's own read keys.
  "projects.evm.view",
  "projects.contracting.view",
  "projects.fieldservice.view",
  "crm.contracts.manage",
  "fixed_assets.reports.view",
  // PHASE-049 (0108 §1 seed, matrix §3.27 — W-22, T-16, dated
  // 2026-11-22): the CMMS report keys (the same §12 convention — the
  // four contracts ride the module's own read keys).
  "assets.maintenance.view",
  "assets.meters.view",
  "assets.expiry.view",
  // PHASE-050 (0116 §5a seed, matrix §3.28 — W-30, T-17, dated
  // 2026-11-23): the quality report key (the same §12 convention —
  // the four contracts ride the module's own finance-read key).
  "quality.view",
  // PHASE-051 (0122 §5 seed, matrix §3.29 — W-40, T-15, dated
  // 2026-11-26): the trade report keys (the same §12 convention — the
  // four contracts ride the module's own read keys the /trade routes
  // ride).
  "trade.lc.view",
  "trade.customs.view",
  "trade.shipments.view",
  "trade.view",
  // PHASE-052 (0130 §5 seed, matrix §3.30 — W-49, T-14, dated
  // 2026-11-28): the workflow report keys (the same §12 convention).
  "workflow.inbox.act",
  "workflow.escalation.manage",
  // PHASE-055 (W-93 — D-16, dated 2026-12-06): the api-platform report
  // keys (the same §12 convention — the two contracts ride the module's
  // own keys the api-platform routes ride).
  "api.usage.view",
  "api.deliveries.view",
  // PHASE-056 (W-111 — D-16, dated 2026-12-07): the payments + integrations
  // report keys (the same §12 convention — the three contracts ride the
  // modules' own keys the W-110 boards + the routes ride).
  "billing.payment_links.manage",
  "integrations.staging.manage",
  "integrations.carriers.manage",
  // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): the platform-ops report
  // keys (the same §12 convention — the two contracts ride the 0195-seeded
  // platform.* keys the consoles + the evidence exports ride; the 0060 law:
  // platform_admin ONLY, never tenant-assignable). THE W-146 LAW AT THE
  // CLAIM SITE: this reader's catalog copy lagged the registry widening at
  // the first battery run (the battery's own catch, fixed in this same
  // increment — every reader copy travels with the writer).
  "platform.quotas",
  "platform.backups",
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
  // PHASE-060 (W-185 — T-12, dated 2026-12-12): the pipeline-forecast
  // contract's key (the same §12 convention — the contract rides the
  // 0206-seeded sales.forecasts key the forecast console + the FOUR
  // session-plane routes ride; the W-134 mirror class: this reader's
  // copy extends in the SAME increment as the contract).
  "sales.forecasts",
  // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): the governance report
  // keys (the same §12 convention — the two contracts ride the 0187-seeded
  // module keys the governance boards + the session-plane routes ride).
  "governance.dsr",
  "governance.fraud",
  // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): the analytics report
  // keys (the same §12 convention — the two contracts ride the 0179-seeded
  // module keys the analytics boards + the session-plane routes ride).
  "analytics.schedules",
  "analytics.kpi_engine",
  // PHASE-053 (0142 §1 seed, matrix §3.30 — W-64, T-15, dated
  // 2026-12-04): the accounting-depth + treasury-depth report keys
  // (the same §12 convention — the eight contracts ride the modules'
  // own keys the routes ride).
  "accounting.journal_entries.view",
  "accounting.revaluation.run",
  "accounting.netting.manage",
  "treasury.forecasts.manage",
  "treasury.position.view",
  "treasury.guarantees.manage",
  "notes.notes.view",
  "installments.plans.view",
  // PHASE-028/029 (restored lineage, migrations 0042/0043 seeds): the
  // budgeting + payroll report keys ride their own .reports.view grants.
  "budgeting.reports.view",
  "payroll.reports.view",
  // PHASE-034 (0041 seed): the consolidation keys (§3.15)
  "consolidation.reports.view",
  // PHASE-063 (W-241 — T-11, dated 2026-12-15): the Yemen pair's key (the
  // same §12 convention — BOTH contracts ride the 0231-seeded
  // country-pack family key the /localization/jofotara routes ride;
  // NO new key — the sales.rebates one-key precedent; the W-189
  // boot-set-lag class honored: this copy extends in the SAME increment
  // as the contracts, brought to EXACT parity with the ReportingModule
  // boot set — the surplus route key consolidation.eliminations.create
  // (never a report key) dropped with the same move).
  "localization.country-packs.manage",
  // PHASE-038 (0051 seed, matrix §3.16): the sourcing report keys.
  "purchasing.rfqs.read",
  // PHASE-039 (0056 seed): the returns + collections report keys.
  "sales.rma.read",
  "sales.dunning.manage",
  // PHASE-041 (0064 seed): the communications report key.
  "communication.outbox.read",
  // PHASE-064 (W-263 — T-15, dated 2026-12-18): the activity report's key
  // (the §12 module-register convention — the contract rides the
  // 0234-seeded ai.audit.view owner key the audit + cost-ledger review
  // plane rides; NO new key — D-11's own letter, the sales.rebates
  // one-key precedent; the W-134 mirror class: this reader's copy extends
  // in the SAME increment as the contract).
  "ai.audit.view",
  // PHASE-065 (W-282, dated 2026-12-18): the six 0239 growth keys added —
  // the catalog lag caught by the full battery (the W-226 discipline);
  // of the six, growth.analytics.view is the ONE report key — ALL FOUR
  // growth contracts (the W-274/W-275 pairs) ride it (the §12
  // module-register convention, the sales.rebates one-key precedent; the
  // other five are route keys, never report keys — the W-241
  // exact-parity law at this very catalog, the surplus-key drop
  // precedent). This reader's copy lagged the W-274/W-275 registry
  // widening — the W-146 law at the claim site: every reader copy
  // travels with the writer.
  "growth.analytics.view",
  // PHASE-066 (W-295 — T-09, dated 2026-12-19): the FIVE ifrs disclosure
  // contracts' key (the same §12 convention — ALL FIVE contracts ride
  // the 0253-seeded ifrs.disclosures.read key, matrix §3.42: OWNER +
  // ACCOUNTANT + VIEWER, the D-10 law; NO new key — the sales.rebates
  // one-key precedent; the W-146 law at the claim site: this reader copy
  // travels with the writer — the third arm of the boot-set catch [a],
  // repaired in the SAME increment).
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

const CONSOLIDATION_IDS = [
  "consolidation.consolidated-tb",
  "consolidation.consolidated-is",
  "consolidation.consolidated-bs",
  "consolidation.eliminations-log",
] as const;

describe("PHASE-034 · the consolidation report contracts (REPORT_CATALOG §10)", () => {
  it("the 86-contract registry validates against the known-permission catalog", () => {
    const result = validateRegistry([...REPORT_CONTRACTS], { knownPermissions: KNOWN_PERMISSIONS });
    expect(result.errors).toEqual([]);
    expect(result.count).toBe(177)  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): 174 → 177 (+3 accrual & recurring-commerce: accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure — the THREE 068 data-source modules register at their own consecutive slots 76…78, the window 75 → 78 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-067 (W-312 — T-11, dated 2026-12-20): 169 → 174 (+5 ifrs ownership disclosure: ifrs.combination-note · ifrs.sbp.expense · ifrs.db-plan-position · ifrs.nci.statement · ifrs.xbrl.validation — the FIVE 067 ifrs data-source modules register at their own consecutive slots 71…75, the window 70 → 75 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-066 (W-295 — T-09, dated 2026-12-19): 164 → 169 (+5 ifrs disclosure: ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — the FIVE ifrs data-source modules register at 66…70, the window 65 → 70; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-065 (W-282, dated 2026-12-18): re-anchored 160 → 164 — the four growth report contracts (W-274/W-275), the W-189 all-pin-sites law honored at the gates wave // PHASE-064 (W-263 — T-15, dated 2026-12-18): 159 → 160 (+1 ai: ai.activity-report — the ai data-source module registers; the window 62 → 63) // PHASE-063 (W-241 — T-11, dated 2026-12-15): 157 → 159 (+2 localization: localization.yemen-sales-tax + localization.yemen-zakat-al-mal — the Yemen worksheets under the D-09 verification discipline; ALL PIN SITES TOGETHER at the wave, the W-237 law; this reader's copy extended in the SAME increment) // PHASE-063 (W-237 — T-07, dated 2026-12-15): 156 → 157 (+1 localization: localization.season-comparison — the season-over-season analytics over the season_packs history; ALL PIN SITES TOGETHER at the wave, the W-157 law; this reader's copy extended in the SAME increment) // PHASE-061 (W-195 — T-03, dated 2026-12-13): 154 → 155 (+1 pos: pos.loyalty-activity — ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class) PHASE-060 (W-185 — T-12, dated 2026-12-12): 153 → 154 (+1 sales pipeline-forecast: sales.pipeline-forecast — the 060 quartet's SECOND contract, ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class); // PHASE-060 (W-179 — T-06, dated 2026-12-12): 152 → 153 (+1 sales rebates: sales.rebate-accruals — this reader's copy extended in the SAME increment, the W-134 mirror class); // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): 150 → 152 (+2 platform-ops: quota-usage, backup-history); // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): 148 → 150 (+2 governance: dsr-register, fraud-case-summary); // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): 146 → 148 (+2 analytics: schedule-deliveries, kpi-snapshot-history); // PHASE-056 (W-111 — D-16, dated 2026-12-07): 143 → 146 (+3 payments/integrations: billing.payment-links, integrations.store-imports, integrations.shipments); // PHASE-055 (W-93 — D-16, dated 2026-12-06): 141 → 143 (+2 api-platform: platform.api-usage, platform.webhook-deliveries); // PHASE-054 (W-80 step 1, dated 2026-12-05): 136 → 141 (+5 tax-compliance) — the W-81 closure sweep's honest catch of this pin's lag, fixed at the claim site; PHASE-053 (W-64, T-15, dated 2026-12-04): 128 → 136 (+8 accounting/treasury depth: segment-pnl, cash-flow-indirect, fx-revaluation, dimension-analysis, cash-flow-forecast, cash-position, guarantees-register, netting-statement); PHASE-052 (W-49, T-14, dated 2026-11-28): 126 → 128 (+2 workflow: pending-approvals, sla-aging); PHASE-051 (W-40, T-15, dated 2026-11-26): 122 → 126 (+4 trade: lc-register, customs-declaration-register, shipment-status, duty-drawback-status); PHASE-050 (W-30, T-17, dated 2026-11-23): 118 → 122 (+4 quality: ncr-register, capa-status, calibration-due, complaints-summary); PHASE-049 (W-22, T-16, dated 2026-11-22): 114 → 118 (+4 cmms: maintenance-costs, maintenance-backlog, meter-readings, expiry-register); PHASE-048 (W-14, T-17, dated 2026-11-22): 110 → 114 (+4 projects) // PHASE-061 (W-197 — T-05, dated 2026-12-13): 155 → 156 (+1 pos retail: pos.gift-card-liability — the gift-card liability roll with the G-78 GL-vs-register tie; ALL PIN SITES TOGETHER at the wave, the W-185 law; this reader's copy extended in the SAME increment);
  });

  it("the four §10 keys are registered verbatim with consolidation.reports.view", () => {
    const snapshot = registrySnapshot(REPORT_CONTRACTS);
    expect(snapshot).toHaveLength(177)  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): 174 → 177 (+3 accrual & recurring-commerce: accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure — the THREE 068 data-source modules register at their own consecutive slots 76…78, the window 75 → 78 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-067 (W-312 — T-11, dated 2026-12-20): 169 → 174 (+5 ifrs ownership disclosure: ifrs.combination-note · ifrs.sbp.expense · ifrs.db-plan-position · ifrs.nci.statement · ifrs.xbrl.validation — the FIVE 067 ifrs data-source modules register at their own consecutive slots 71…75, the window 70 → 75 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-066 (W-295 — T-09, dated 2026-12-19): 164 → 169 (+5 ifrs disclosure: ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — the FIVE ifrs data-source modules register at 66…70, the window 65 → 70; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-065 (W-282, dated 2026-12-18): re-anchored 160 → 164 — the four growth report contracts (W-274/W-275), the W-189 all-pin-sites law honored at the gates wave // PHASE-064 (W-263 — T-15, dated 2026-12-18): 159 → 160 (+1 ai: ai.activity-report — the ai data-source module registers; the window 62 → 63) // PHASE-063 (W-241 — T-11, dated 2026-12-15): 157 → 159 (+2 localization: localization.yemen-sales-tax + localization.yemen-zakat-al-mal — the Yemen worksheets under the D-09 verification discipline; ALL PIN SITES TOGETHER at the wave, the W-237 law; this reader's copy extended in the SAME increment) // PHASE-063 (W-237 — T-07, dated 2026-12-15): 156 → 157 (+1 localization: localization.season-comparison — the season-over-season analytics over the season_packs history; ALL PIN SITES TOGETHER at the wave, the W-157 law; this reader's copy extended in the SAME increment) // PHASE-061 (W-195 — T-03, dated 2026-12-13): 154 → 155 (+1 pos: pos.loyalty-activity — ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class) PHASE-060 (W-185 — T-12, dated 2026-12-12): 153 → 154 (+1 sales pipeline-forecast: sales.pipeline-forecast — the 060 quartet's SECOND contract, ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class); // PHASE-060 (W-179 — T-06, dated 2026-12-12): 152 → 153 (+1 sales rebates: sales.rebate-accruals — this reader's copy extended in the SAME increment, the W-134 mirror class); // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): 150 → 152 (+2 platform-ops: quota-usage, backup-history); // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): 148 → 150 (+2 governance: dsr-register, fraud-case-summary); // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): 146 → 148 (+2 analytics: schedule-deliveries, kpi-snapshot-history); // PHASE-056 (W-111 — D-16, dated 2026-12-07): 143 → 146 (+3 payments/integrations: billing.payment-links, integrations.store-imports, integrations.shipments); // PHASE-055 (W-93 — D-16, dated 2026-12-06): 141 → 143 (+2 api-platform: platform.api-usage, platform.webhook-deliveries); // PHASE-054 (W-80 step 1, T-16, dated 2026-12-05): 136 → 141 (+5 tax-compliance: provision-summary, withholding-statement, calendar-obligations, multi-year-statement, transfer-pricing-extract) — the W-81 closure sweep's honest catch of this pin's lag, fixed at the claim site; PHASE-053 (W-64, T-15, dated 2026-12-04): 128 → 136 (+8 accounting/treasury depth: segment-pnl, cash-flow-indirect, fx-revaluation, dimension-analysis, cash-flow-forecast, cash-position, guarantees-register, netting-statement); PHASE-052 (W-49, T-14, dated 2026-11-28): 126 → 128 (+2 workflow: pending-approvals, sla-aging); PHASE-051 (W-40, T-15, dated 2026-11-26): 122 → 126 (+4 trade: lc-register, customs-declaration-register, shipment-status, duty-drawback-status); PHASE-050 (W-30, T-17, dated 2026-11-23): 118 → 122 (+4 quality: ncr-register, capa-status, calibration-due, complaints-summary); PHASE-049 (W-22, T-16, dated 2026-11-22): 114 → 118 (+4 cmms: maintenance-costs, maintenance-backlog, meter-readings, expiry-register) // PHASE-061 (W-197 — T-05, dated 2026-12-13): 155 → 156 (+1 pos retail: pos.gift-card-liability — the gift-card liability roll with the G-78 GL-vs-register tie; ALL PIN SITES TOGETHER at the wave, the W-185 law; this reader's copy extended in the SAME increment);
    for (const id of CONSOLIDATION_IDS) {
      const row = snapshot.find((entry) => entry.id === id);
      expect(row, `${id} must be registered`).toBeDefined();
      expect(row!.requiredPermission).toBe("consolidation.reports.view");
    }
  });

  it("every consolidated statement asserts INV-026 block-on-fail + the group-view label", () => {
    for (const id of CONSOLIDATION_IDS.slice(0, 3)) {
      const contract = REPORT_CONTRACTS.find((entry) => entry.id === id)!;
      const inv026 = contract.assertions.find(
        (assertion) => assertion.id === "inv026-consolidated-equals-members-minus-eliminations",
      );
      expect(inv026, `${id} must carry the inv026 headline assertion`).toBeDefined();
      expect(inv026!.onFailure).toBe("block-export");
      expect(inv026!.invariant).toBe("INV-026");
      // The group-view labeling rides the contract description (every
      // output renders the bilingual description header — group views
      // never replace member statutory books, ADR-0018).
      expect(contract.description.en.toLowerCase()).toContain("consolidat");
    }
    const log = REPORT_CONTRACTS.find((entry) => entry.id === "consolidation.eliminations-log")!;
    const tie = log.assertions.find((assertion) => assertion.id === "eliminations-journal-tie");
    expect(tie).toBeDefined();
    expect(tie!.onFailure).toBe("block-export");
    expect(tie!.invariant).toBe("INV-006");
  });

  it("statements read snapshots — the consolidation module is the declared source", () => {
    for (const id of CONSOLIDATION_IDS) {
      const contract = REPORT_CONTRACTS.find((entry) => entry.id === id)!;
      const consolidationSource = contract.dataSources.find(
        (dataSource) => dataSource.module === "consolidation",
      );
      expect(consolidationSource, `${id} must name the consolidation module`).toBeDefined();
      expect(consolidationSource!.tables).toContain("consolidation_runs");
    }
  });

  it("the eliminations-log drills ONLY into the parent's books (journal route)", () => {
    const log = REPORT_CONTRACTS.find((entry) => entry.id === "consolidation.eliminations-log")!;
    expect(log.drillTargets).toHaveLength(1);
    expect(log.drillTargets[0]!.route).toContain("source=consolidation_elimination");
  });

  it("exports: statements PDF·XLSX·CSV per the catalog rows; the log XLSX·CSV", () => {
    for (const id of CONSOLIDATION_IDS.slice(0, 3)) {
      const contract = REPORT_CONTRACTS.find((entry) => entry.id === id)!;
      expect([...contract.exportFormats].sort()).toEqual(["csv", "pdf", "xlsx"]);
    }
    const log = REPORT_CONTRACTS.find((entry) => entry.id === "consolidation.eliminations-log")!;
    expect([...log.exportFormats].sort()).toEqual(["csv", "xlsx"]);
  });
});
