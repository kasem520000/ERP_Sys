import type { ReportContract } from "../application/contract";

/**
 * PHASE-013 · the report-contract registry (REPORTING_ARCHITECTURE §2):
 * every code-defined contract, assembled. The module's boot hook
 * (ReportingModule.onModuleInit) validates the full set — a malformed
 * contract fails startup; the meta-tests assert the failure modes.
 * Registered rows are the PHASE-013 set of REPORT_CATALOG §1–§7 whose
 * data phases (003–012) are delivered (§13 readiness matrix).
 */

import {
  posSalesByTerminalContract,
  posSalesByHourContract,
  posLoyaltyActivityContract,
  posGiftCardLiabilityContract,
  treasuryShiftCashReconciliationContract,
} from "./industry/pos";
import {
  trialBalanceContract,
  generalLedgerContract,
  incomeStatementContract,
  balanceSheetContract,
  cashFlowContract,
  journalRegisterContract,
  costCentersContract,
} from "./financial/statements";
import { fiscalClosePackContract } from "./financial/close-pack";
import {
  arAgingContract,
  apAgingContract,
  partnerStatementContract,
  supplierStatementContract,
  arAllocationsContract,
  partnerBalancesContract,
} from "./operational/ar-ap";
import {
  salesByItemContract,
  salesByCustomerContract,
  salesByRepContract,
  salesByPaymentMethodContract,
  salesByBranchContract,
  salesDocumentFlowContract,
  salesProfitabilityContract,
} from "./operational/sales";
import {
  purchasingBySupplierContract,
  purchasingByItemContract,
  purchasingGrniContract,
  purchasingPoStatusContract,
  purchasingMatchingExceptionsContract,
} from "./operational/purchasing";
import {
  inventoryStockOnHandContract,
  inventoryMovementContract,
  inventoryValuationContract,
  inventoryExpiryContract,
  inventoryCountVarianceContract,
  inventoryTransferLogContract,
  inventorySerialTrackingContract,
  inventorySlowMovingContract,
} from "./operational/inventory";
import {
  salesDailyRevenueContract,
  inventoryReorderAlertsContract,
} from "./operational/dashboard";
import {
  treasuryDailyCashContract,
  treasuryReceiptsRegisterContract,
  treasuryPaymentsRegisterContract,
  treasuryPettyCashContract,
  treasuryExpensesContract,
  treasuryShiftsContract,
  treasuryBankReconContract,
  treasuryFxDifferencesContract,
  taxVatReturnContract,
  taxSummaryByTreatmentContract,
  taxEInvoicingLogContract,
  platformAuditTrailContract,
  platformUserActivityContract,
  platformReportRunsContract,
  platformSubscriptionUsageContract,
} from "./operational/treasury-tax-platform";
// PHASE-054 (W-80 — T-16, dated 2026-12-05) · the tax-compliance
// contracts (the registry's tax-compliance folder): the five compliance
// report contracts over the 0152-seeded keys.
import { taxProvisionSummaryContract } from "./tax-compliance/provision-summary.contract";
import { taxWithholdingStatementContract } from "./tax-compliance/withholding-statement.contract";
import { taxCalendarObligationsContract } from "./tax-compliance/calendar-obligations.contract";
import { taxMultiYearStatementContract } from "./tax-compliance/multi-year-statement.contract";
import { taxTransferPricingExtractContract } from "./tax-compliance/transfer-pricing-extract.contract";
import {
  inventoryExpiryListContract,
  groceryExpiryWriteoffContract,
  retailImeiRegisterContract,
} from "./industry/industry";
import {
  automotiveJobCardProfitabilityContract,
  automotiveVehicleServiceHistoryContract,
  distributionRepSettlementContract,
  distributionRouteVisitComplianceContract,
  distributionVanStockBalancesContract,
  salesDiscountEffectivenessContract,
  salesCommissionsDueContract,
} from "./industry/phase017";
import {
  manufacturingProductionCostContract,
  manufacturingBatchGenealogyContract,
  manufacturingQcInspectionLogContract,
} from "./industry/phase018";
import {
  servicesContractRevenueScheduleContract,
  servicesTimeBillingSummaryContract,
} from "./industry/phase019";
import { fixedAssetsAssetRegisterContract } from "./fixed-assets/asset-register.contract";
import { fixedAssetsDepreciationScheduleContract } from "./fixed-assets/depreciation-schedule.contract";
import { fixedAssetsMovementsContract } from "./fixed-assets/movements.contract";
import { fixedAssetsMaintenanceCostsContract } from "./fixed-assets/maintenance-costs.contract";
import { fixedAssetsMaintenanceBacklogContract } from "./fixed-assets/maintenance-backlog.contract";
import { fixedAssetsMeterReadingsContract } from "./fixed-assets/meter-readings.contract";
import { fixedAssetsExpiryRegisterContract } from "./fixed-assets/expiry-register.contract";
import { notesMaturityCalendarContract } from "./notes/maturity-calendar.contract";
import { notesAgingContract } from "./notes/aging.contract";
import { notesDishonoredRegisterContract } from "./notes/dishonored-register.contract";
import { installmentsScheduleContract } from "./installments/schedule.contract";
import { installmentsAgingContract } from "./installments/aging.contract";
// PHASE-028/029 (restored lineage) · the budgeting + payroll sets.
import { budgetingBudgetVsActualContract } from "./budgeting/budget-vs-actual.contract";
import { budgetingVarianceAnalysisContract } from "./budgeting/variance-analysis.contract";
import { payrollRegisterContract } from "./payroll/register.contract";
import { payrollCostSummaryContract } from "./payroll/cost-summary.contract";
import { payrollEosProvisionContract } from "./payroll/eos-provision.contract";
// PHASE-046 (W-6, T-13 — D-12): the two compliance contracts — the
// statutory-summary fold (the three-way statutory-totals-tie) and the
// EOSB liability view (the standing-model eosb-provision-tie).
import { payrollStatutorySummaryContract } from "./payroll/statutory-summary.contract";
import { payrollEosbLiabilityContract } from "./payroll/eosb-liability.contract";
// PHASE-034 · the consolidation set (REPORT_CATALOG §10 — the four
// contracts that assert INV-026 in the footer and block exports on
// failure; statements read the completed run's immutable snapshots).
import { consolidationConsolidatedTbContract } from "./consolidation/consolidated-tb.contract";
import { consolidationConsolidatedIsContract } from "./consolidation/consolidated-is.contract";
import { consolidationConsolidatedBsContract } from "./consolidation/consolidated-bs.contract";
import { consolidationEliminationsLogContract } from "./consolidation/eliminations-log.contract";
// PHASE-038 · the sourcing set (REPORT_CATALOG §3 additions — the award
// matrix rendered verbatim from the frozen snapshot and the supplier
// scorecard list).
import {
  purchasingRfqAwardMatrixContract,
  purchasingSupplierScorecardContract,
} from "./operational/sourcing";
// PHASE-039 · the returns + collections set (REPORT_CATALOG §3 additions —
// the unified RMA register over both families and the dunning status
// worklist).
import {
  salesRmaRegisterContract,
  salesDunningStatusContract,
} from "./operational/returns-dunning";
// PHASE-060 (W-179 — T-06) · the rebate-accruals register (REPORT_CATALOG
// §3 addition — the volume-rebate accruals per agreement × period with the
// G-75 GL tie as its block-on-fail assertion).
import { salesRebateAccrualsContract } from "./operational/rebates";
// PHASE-060 (W-185 — T-12) · the pipeline-forecast register (REPORT_CATALOG
// §3 addition — the per-period sales-forecast snapshots with the INV-043
// by-stage-fold consistency tie as its block-on-fail assertion).
import { salesPipelineForecastContract } from "./operational/pipeline-forecast";
// PHASE-041 · the communications set (REPORT_CATALOG §7 addition — the
// outbound delivery log over the send ledger).
import { communicationOutboundDeliveryLogContract } from "./communication/outbound-delivery-log.contract";
// PHASE-042 · the manufacturing-execution set (REPORT_CATALOG §9 additions —
// work-center utilization/OEE, the downtime analysis, the rework cost
// register, the cost-variance rollup).
import { manufacturingWorkCenterUtilizationContract } from "./manufacturing/work-center-utilization.contract";
import { manufacturingDowntimeAnalysisContract } from "./manufacturing/downtime-analysis.contract";
import { manufacturingReworkCostContract } from "./manufacturing/rework-cost.contract";
import { manufacturingCostVarianceContract } from "./manufacturing/cost-variance.contract";
// PHASE-044 · the WMS intelligence set (REPORT_CATALOG §4 additions — the
// bin-contents register, the cycle-count variance register, the ABC
// classification, the slow-movement intelligence view).
import {
  inventoryAbcClassificationContract,
  inventoryBinContentsContract,
  inventoryCycleCountVarianceContract,
  inventorySlowMovementContract,
} from "./operational/wms";
// PHASE-043 · the MRP & planning set (REPORT_CATALOG additions — the MRP
// exceptions view (the data-readiness defects + the run residuals) and the
// ATP/CTP position register with the BR-080 exclusion evidence).
import { manufacturingMrpExceptionsContract } from "./manufacturing/mrp-exceptions.contract";
import { manufacturingAtpPositionContract } from "./manufacturing/atp-position.contract";
// PHASE-045 · the hr set (REPORT_CATALOG §9's PHASE-045 rows — the
// workforce registers: the attendance register with the derivation's
// verdicts + minute facts, the leave balance cells with the INV-031
// render-time cap re-check, and the overtime folds with BR-084's
// feeding law as first-class columns).
import { hrAttendanceRegisterContract } from "./hr/attendance-register.contract";
import { hrLeaveBalancesContract } from "./hr/leave-balances.contract";
import { hrOvertimeSummaryContract } from "./hr/overtime-summary.contract";
// PHASE-047 (W-6, T-15) · the talent set (REPORT_CATALOG §9's PHASE-047
// rows — the four report contracts, registry 106 → 110): the appraisal
// cycle results (BR-090's manager-outcomes-only posture, the W-4 bridge
// precedent), the recruitment funnel (BR-088's FIXED ladder as count
// columns — counts only, the applicants' personal data never ships), the
// training completions (the once-stamped completed_at + the result
// vocabulary), and the document expiry register (the tenant's configured
// sweep windows as the band source — red line 5's DATA law; the document
// number never ships, amendment A-4).
import { hrPerformanceCycleResultsContract } from "./hr/performance-cycle-results.contract";
import { hrRecruitmentPipelineContract } from "./hr/recruitment-pipeline.contract";
import { hrTrainingCompletionsContract } from "./hr/training-completions.contract";
import { hrDocumentExpiryContract } from "./hr/document-expiry.contract";
// PHASE-048 (W-14 — T-17, dated 2026-11-22) · the projects set
// (REPORT_CATALOG §9's PHASE-048 rows — the four report contracts,
// registry 110 → 114): every contract reads the W-9…W-12 engines'
// own outputs VERBATIM (zero parallel computation — D-15's law) and
// rides the module's own read keys (the §12 convention, matrix §3.26).
import { projectsEvmSummaryContract } from "./projects/evm-summary.contract";
import { projectsContractProgressContract } from "./projects/contract-progress.contract";
import { projectsRetentionStatementContract } from "./projects/retention-statement.contract";
import { projectFieldserviceSlaContract } from "./projects/fieldservice-sla.contract";
// PHASE-050 (W-30 — T-17, dated 2026-11-23) · the quality set
// (REPORT_CATALOG §9's PHASE-050 rows — the four report contracts,
// registry 118 → 122): every contract reads the quality module's own
// registers VERBATIM (zero parallel computation — D-18's law; the BR-103
// gate fold and the sweep's own probe shape compose the engines' own
// reads) and rides the module's own read key (the §12 convention,
// matrix §3.28 — quality.view).
import { qualityNcrRegisterContract } from "./quality/ncr-register.contract";
import { qualityCapaStatusContract } from "./quality/capa-status.contract";
import { qualityCalibrationDueContract } from "./quality/calibration-due.contract";
import { qualityComplaintsSummaryContract } from "./quality/complaints-summary.contract";
// PHASE-051 (W-40 — T-15, dated 2026-11-26) · the trade set
// (REPORT_CATALOG §9's PHASE-051 rows — the four report contracts,
// registry 122 → 126): every contract reads the trade module's own
// registers VERBATIM (zero parallel computation — D-18's law; the
// duty/VAT line fold the completion act rides + the sweep's own
// effective-config band fold are the engines' own reads) and rides
// the module's own read keys (the §12 convention, matrix §3.29 —
// trade.lc.view · trade.customs.view · trade.shipments.view ·
// trade.view).
import { tradeLcRegisterContract } from "./trade/lc-register.contract";
import { tradeCustomsDeclarationRegisterContract } from "./trade/customs-declaration-register.contract";
import { tradeShipmentStatusContract } from "./trade/shipment-status.contract";
import { tradeDutyDrawbackStatusContract } from "./trade/duty-drawback-status.contract";

// PHASE-052 (W-49 — T-14, dated 2026-11-28) · the workflow set
// (REPORT_CATALOG's PHASE-052 rows — the two report contracts, registry
// 126 → 128, ALL PIN SITES TOGETHER per D-15/D-18): every contract reads
// the workflow module's own reads VERBATIM (zero parallel computation —
// the inbox's pointer-step APPROVAL query with the aging figures the
// DB's own clock computes; the escalation plane's awaiting-steps read +
// the sweep's own escalation_events counts) and rides the module's own
// keys (the §12 convention, matrix §3.30 — workflow.inbox.act ·
// workflow.escalation.manage).
import { workflowPendingApprovalsContract } from "./workflow/pending-approvals.contract";
import { workflowSlaAgingContract } from "./workflow/sla-aging.contract";
import { platformApiUsageContract } from "./api_platform/api-usage.contract";
import { platformWebhookDeliveriesContract } from "./api_platform/webhook-deliveries.contract";
import { billingPaymentLinksContract } from "./payments_integrations/payment-links.contract";
import { integrationsStoreImportsContract } from "./payments_integrations/store-imports.contract";
import { integrationsShipmentsContract } from "./payments_integrations/shipments.contract";

// PHASE-053 (W-64 — T-15, dated 2026-12-04) · the accounting-depth set
// (REPORT_CATALOG's PHASE-053 rows — the four accounting contracts over
// the W-53…W-58 engines' own reads, zero parallel computation: the
// segment machinery's own windows through the W-55 engine + the W-58
// BookClause; the dimension engine's own stamping folded inside the
// SQL; the fx runs register with the runs' own lines; the netting
// register's own applications with the G-69 header figures) + the
// treasury-depth set (the four treasury contracts over the W-56…W-61
// engines' own reads: the forecast assembly's own buckets; the
// position service's own faces; the guarantees register's own rows;
// the netting applications through the accounting-depth surface) —
// registry 128 → 136, ALL PIN SITES TOGETHER per D-15/D-17, riding the
// modules' own keys (the §12 convention — accounting.journal_entries.view
// · accounting.revaluation.run · accounting.netting.manage ·
// treasury.forecasts.manage · treasury.position.view ·
// treasury.guarantees.manage).
import { accountingSegmentPnlContract } from "./accounting-depth/segment-pnl.contract";
import { accountingCashFlowIndirectContract } from "./accounting-depth/cash-flow-indirect.contract";
import { accountingFxRevaluationContract } from "./accounting-depth/fx-revaluation.contract";
import { accountingDimensionAnalysisContract } from "./accounting-depth/dimension-analysis.contract";
import { treasuryCashFlowForecastContract } from "./treasury-depth/cash-flow-forecast.contract";
import { treasuryCashPositionContract } from "./treasury-depth/cash-position.contract";
import { treasuryGuaranteesRegisterContract } from "./treasury-depth/guarantees-register.contract";
import { treasuryNettingStatementContract } from "./treasury-depth/netting-statement.contract";
import { analyticsScheduleDeliveriesContract } from "./analytics/schedule-deliveries.contract";
import { analyticsKpiSnapshotHistoryContract } from "./analytics/kpi-snapshot-history.contract";
import { governanceDsrRegisterContract } from "./governance/dsr-register.contract";
import { governanceFraudCaseSummaryContract } from "./governance/fraud-case-summary.contract";
// PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): the platform-ops pair
// (REPORT_CATALOG's PHASE-059 rows; registry 150 → 152 — ALL PIN SITES
// TOGETHER, the W-148 pattern): the quota register's own row with the
// utilization bands folded in SQL + the backup + recorded-drill register
// with the drift record — the registers' own reads, zero parallel
// computation.
import { platformBackupHistoryContract } from "./platform_ops/backup-history.contract";
import { platformQuotaUsageContract } from "./platform_ops/quota-usage.contract";
// PHASE-063 (W-237 — T-07, dated 2026-12-15): the ONE 063 report contract
// (REPORT_CATALOG's PHASE-063 row; the registry 156 → 157 — ALL PIN SITES
// TOGETHER at the wave, the W-157 pattern): the season-over-season analytics
// surface over the season_packs history — the localization data-source
// module's registration (the §13 window 61 → 62 declared in the same
// increment per the master plan §0b's own letter).
import { localizationSeasonComparisonContract } from "./localization/season-comparison.contract";
// PHASE-063 (W-241 — T-11, dated 2026-12-15): the Yemen pair (REPORT_CATALOG's
// PHASE-063 rows; the registry 157 → 159 — ALL PIN SITES TOGETHER at the wave,
// the W-237 pattern): the two Yemen-market worksheet contracts under the
// D-09 verification discipline (computation shapes over the tenant's own
// posted book; every rate + the nisab threshold a REQUIRED caller input,
// echoed REQUIRES_VERIFICATION — no defaults, no fabricated authority
// rates) — both riding the 0231-seeded country-pack family key
// localization.country-packs.manage (the §12 reuse rule, NO new key).
import { localizationYemenSalesTaxContract } from "./localization/yemen-sales-tax.contract";
import { localizationYemenZakatAlMalContract } from "./localization/yemen-zakat-al-mal.contract";
// PHASE-064 (W-263 — T-15, dated 2026-12-18): the ONE 064 activity report
// (REPORT_CATALOG's PHASE-064 row; the registry 159 → 160 — ALL PIN SITES
// TOGETHER at the wave, the W-241 Yemen pattern): the tenant-admin review
// of the AI family's own three registers over a period (the append-only
// audit ledger + the staged-suggestions register + the append-only cost
// ledger folded per feature and period with the grand total, every fold
// inside the SQL) — the ai data-source module's registration (the §13
// window 62 → 63 declared in the same increment per the master plan
// §0b's own letter), riding the 0234-seeded owner key ai.audit.view
// (D-11's own letter: NO new permission key — the one-key precedent;
// the drift stays 477 = 477).
import { aiActivityReportContract } from "./ai/activity-report.contract";
// PHASE-065 (W-274 — T-07, dated 2026-12-18): the FIRST PLATFORM-PLANE
// PAIR (REPORT_CATALOG's PHASE-065 rows; the registry 160 → 162 — ALL
// PIN SITES TOGETHER at the wave, the W-263 pattern; the §13 window
// 63 → 65 declared in the same increment per the master plan §0b's own
// letter "the window 63 → 65" — the growth data-source module registers
// over the 0243 platform-guarded definer folds): the revenue overview
// (the MRR/ARR fold + THE D-15 RECONCILIATION TIE — the block-on-fail
// growth.mrr-tie: the fold's aggregate must tie EXACTLY to the raw
// line-by-line dominant-currency invoice sum, a mixed-currency month
// refused) and the churn/cohorts board (the current-state churn ladder
// + the signup cohorts with the retained-MRR fold at the window's
// anchor — the churn reading disclosed at the 0243 fold's own
// COMMENT), both riding the 0239-seeded growth.analytics.view key
// (NO new key — the drift 483 unchanged) + the contract shape's OWN
// plane: "platform" marker (D-14 — the run path executes in the
// operator's session through the @PlatformScope console route, the
// platform.quota-usage precedent's platformDriven exemption class).
import { growthRevenueOverviewContract } from "./growth/revenue-overview.contract";
import { growthChurnCohortsContract } from "./growth/churn-cohorts.contract";
// PHASE-065 (W-275 — T-08, dated 2026-12-18): THE ADOPTION PAIR (the
// platform-plane pair's second wave; the registry 162 → 164 — ALL
// PIN SITES TOGETHER at the wave, the W-263/W-274 pattern; the §13
// window 65 STANDING — the growth data-source module registered at
// W-274, the new contracts ride the SAME module over the 0244
// platform-guarded adoption fold + the W-273 health board read):
// the feature-adoption board (the 0244 usage_events fold — per
// (module, event_key): the event count + the distinct active
// tenants + the dominant plan_key dim at occurrence, the half-open
// [from, to+1) UTC window disclosed at the function's own COMMENT)
// and the customer-health board (the W-273 advisory register's own
// board read — the three documented axes + the band ladder + the
// closed risk-flag vocabulary, the bounded register law's LIMIT 200
// disclosed; ADVISORY ONLY — never an entitlement, never a billing
// input, never a suspension trigger, D-13), both riding the
// 0239-seeded growth.analytics.view key (NO new key — the drift 483
// unchanged) + the contract shape's own plane: "platform" marker
// (D-14 — the run path executes in the operator's session through
// the @PlatformScope console route, the platform.quota-usage
// precedent's platformDriven exemption class).
import { growthFeatureAdoptionContract } from "./growth/feature-adoption.contract";
import { growthCustomerHealthContract } from "./growth/customer-health.contract";
// PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19) · the IFRS
// compliance disclosure pack (REPORT_CATALOG's PHASE-066 rows; the
// registry 164 → 169 — ALL PIN SITES TOGETHER at the wave, the W-275
// pattern; the §13 window 65 → 70 declared in the same increment per
// the master plan §0b's own letter "the window 65 → 70" — the FIVE
// ifrs data-source modules register at their own consecutive slots
// 66…70): the FIVE disclosure contracts over the ifrs module's own
// registers — the related-party disclosure (the W-287 derivation
// VERBATIM: the relation graph + the 054 TP extract's per-partner-
// year folds + the standing partner_balances read) · the provision
// movements (the tenant-wide provision_movements walk BESIDE the
// EclService.movementSchedule feed — the §2.10 linkage, never a
// second provisions ledger) · the impairment summary (the append-
// only result-row ledger's own walk with the target briefs) · the
// going-concern assessment (the register's own walk with the period
// brief + the D-16 disclosure-shape law re-proven) · the ECL matrix
// (the BR-113 worksheet + the COMPLETED runs' matrix snapshots, every
// rate's citation riding) — ALL FIVE tenant-plane (the D-11 plane-
// marker law) and riding the 0253-seeded ifrs.disclosures.read key
// (matrix §3.42: OWNER + ACCOUNTANT + VIEWER — the D-10 law; NO new
// key — the drift 494 unchanged).
import { ifrsRelatedPartyDisclosureContract } from "./ifrs/related-party-disclosure.contract";
import { ifrsProvisionMovementsContract } from "./ifrs/provision-movements.contract";
import { ifrsImpairmentSummaryContract } from "./ifrs/impairment-summary.contract";
import { ifrsGoingConcernContract } from "./ifrs/going-concern.contract";
import { ifrsEclMatrixContract } from "./ifrs/ecl-matrix.contract";
// PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20): the FIVE ownership
// disclosure contracts — the 067 registers' own read surfaces (the
// W-295 disclosure-pack pattern verbatim).
import { ifrsCombinationNoteContract } from "./ifrs/combination-note.contract";
import { ifrsSbpExpenseContract } from "./ifrs/sbp-expense.contract";
import { ifrsDbPlanPositionContract } from "./ifrs/db-plan-position.contract";
import { ifrsNciStatementContract } from "./ifrs/nci-statement.contract";
import { ifrsXbrlValidationContract } from "./ifrs/xbrl-validation.contract";
// PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): the THREE accrual &
// recurring-commerce contracts over the W-320…W-328 engines' own
// registers (the registry 174 → 177; the window 75 → 78 declared — the
// three 068 data-source modules register at their own consecutive
// slots 76…78).
import { accountingDeferredPrepaidBalancesContract } from "./accrual/deferred-prepaid-balances.contract";
import { salesRecurringBillingRegisterContract } from "./accrual/recurring-billing-register.contract";
import { salesRpoDisclosureContract } from "./accrual/rpo-disclosure.contract";

export const REPORT_CONTRACTS: readonly ReportContract[] = Object.freeze([
  // §1 financial statements
  trialBalanceContract,
  generalLedgerContract,
  incomeStatementContract,
  balanceSheetContract,
  cashFlowContract,
  fiscalClosePackContract,
  journalRegisterContract,
  costCentersContract,
  // §2 AR/AP
  arAgingContract,
  apAgingContract,
  partnerStatementContract,
  supplierStatementContract,
  arAllocationsContract,
  partnerBalancesContract,
  // §3 sales & purchasing
  salesByItemContract,
  salesByCustomerContract,
  salesByRepContract,
  salesByPaymentMethodContract,
  salesByBranchContract,
  salesDocumentFlowContract,
  salesProfitabilityContract,
  purchasingBySupplierContract,
  purchasingByItemContract,
  purchasingGrniContract,
  purchasingPoStatusContract,
  purchasingMatchingExceptionsContract,
  // §4 inventory
  inventoryStockOnHandContract,
  inventoryMovementContract,
  inventoryValuationContract,
  inventoryExpiryContract,
  inventoryCountVarianceContract,
  inventoryTransferLogContract,
  inventorySerialTrackingContract,
  inventorySlowMovingContract,
  // PHASE-044 · the WMS intelligence set
  inventoryBinContentsContract,
  inventoryCycleCountVarianceContract,
  inventoryAbcClassificationContract,
  inventorySlowMovementContract,
  // §3+§4 dashboard-binding additions (PHASE-014 §2.7; REPORT_CATALOG §14)
  salesDailyRevenueContract,
  inventoryReorderAlertsContract,
  // §5 treasury
  treasuryDailyCashContract,
  treasuryReceiptsRegisterContract,
  treasuryPaymentsRegisterContract,
  treasuryPettyCashContract,
  treasuryExpensesContract,
  treasuryShiftsContract,
  treasuryBankReconContract,
  treasuryFxDifferencesContract,
  // §6 tax
  taxVatReturnContract,
  taxSummaryByTreatmentContract,
  // §6 tax — PHASE-035 T-06 (audit EVAL-F-6): the documented-but-missing
  // 86th contract, registry 85 → 86.
  taxEInvoicingLogContract,
  // §6 tax — PHASE-054 (W-80 — T-16, dated 2026-12-05): the compliance
  // pack's five contracts, registry 136 → 141.
  taxProvisionSummaryContract,
  taxWithholdingStatementContract,
  taxCalendarObligationsContract,
  taxMultiYearStatementContract,
  taxTransferPricingExtractContract,
  // §7 platform
  platformAuditTrailContract,
  platformUserActivityContract,
  platformReportRunsContract,
  platformSubscriptionUsageContract,
  // §8 industry (industries/reports/README PHASE-015 rows — the keys the
  // retail/grocery/restaurant template manifests pin verbatim)
  inventoryExpiryListContract,
  groceryExpiryWriteoffContract,
  retailImeiRegisterContract,
  // §8 industry (industries/reports/README PHASE-016 rows — the POS set
  // the Z report reconciles against)
  posSalesByTerminalContract,
  posSalesByHourContract,
  treasuryShiftCashReconciliationContract,
  // PHASE-061 (W-195 — T-03, dated 2026-12-13): the loyalty activity
  // report (REPORT_CATALOG's PHASE-061 row; the registry 154 → 155 — ALL
  // PIN SITES TOGETHER at the wave, the W-134 mirror class honored; the
  // §13 window 60 → 61 declared in the same increment — the W-179
  // widening precedent): the per-day enrollment + point-flow folds over
  // the 0212 registers + the G-77 per-account ledger tie as the
  // block-on-fail assertion.
  posLoyaltyActivityContract,
  // PHASE-061 (W-197 — T-05, dated 2026-12-13): the §8 industry retail
  // set's SECOND PHASE-061 row (REPORT_CATALOG §8; the registry
  // 155 → 156 — ALL PIN SITES TOGETHER at the wave, the W-185 law): the
  // gift-card liability roll — the ACTIVE cards' outstanding balances +
  // the window flows, with the G-78 GL-vs-register tie as the
  // block-on-fail assertion (the period-close read the close checklist's
  // own review item verifies against).
  posGiftCardLiabilityContract,
  // §8 industry (industries/reports/README PHASE-017 rows — the automotive
  // workshop + van-sales distribution + commissions set)
  automotiveJobCardProfitabilityContract,
  automotiveVehicleServiceHistoryContract,
  distributionRepSettlementContract,
  distributionRouteVisitComplianceContract,
  distributionVanStockBalancesContract,
  salesDiscountEffectivenessContract,
  salesCommissionsDueContract,
  // §9 industry (industries/reports/README PHASE-018 rows — the
  // manufacturing set)
  manufacturingProductionCostContract,
  manufacturingBatchGenealogyContract,
  manufacturingQcInspectionLogContract,
  // §10 industry (industries/reports/README PHASE-019 rows — the
  // professional-services services set)
  servicesContractRevenueScheduleContract,
  servicesTimeBillingSummaryContract,
  // §9 financial depth (REPORT_CATALOG §9 PHASE-026 rows — the fixed-assets
  // set: the as-of register with the fa-cost-tie/fa-accum-tie block-on-fail
  // checks, the remaining depreciation schedule, the movements register
  // with journal provenance)
  fixedAssetsAssetRegisterContract,
  fixedAssetsDepreciationScheduleContract,
  fixedAssetsMovementsContract,
  // §9 financial depth — PHASE-049 rows (REPORT_CATALOG §9's PHASE-049
  // additions; W-22, T-16, dated 2026-11-22): the CMMS set — the
  // work-order cost register with the LIVE INV-034 tie (the GL
  // maintenance-expense debit vs the order's own source legs, plus the
  // no-posting-before-completion arm), the maintenance backlog (the
  // overdue ACTIVE plans by their OWN next-due date + the open orders,
  // the days derived from the database's CURRENT_DATE), the meter
  // readings log (the engine's own rows with the source vocabulary +
  // the JOB work-order link check), and the fleet expiry register
  // (R-10's engine read verbatim — the four chips + the single
  // designated-odometer binding) — every figure the engines' own,
  // zero parallel computation; the §12 module-register key reuse
  // (assets.maintenance.view ×2 · assets.meters.view ·
  // assets.expiry.view).
  fixedAssetsMaintenanceCostsContract,
  fixedAssetsMaintenanceBacklogContract,
  fixedAssetsMeterReadingsContract,
  fixedAssetsExpiryRegisterContract,
  // §9 financial depth — PHASE-027 rows (REPORT_CATALOG §9): the
  // notes/installments set — the as-of maturity calendar with the
  // inv024-custody-tie block-on-fail check, the notes aging with the
  // notes-open-tie/notes-payable-tie footer ties, the dishonored register
  // with its G-26 provenance check, one plan's installment schedule with
  // the schedule-sum-tie/lines-count-tie checks, and the installments aging
  // with the installments-inv016-tie sanity
  notesMaturityCalendarContract,
  notesAgingContract,
  notesDishonoredRegisterContract,
  installmentsScheduleContract,
  installmentsAgingContract,
  // §9 financial depth — PHASE-028 rows (REPORT_CATALOG §9): the
  // budgeting set — budget vs actual (the ACTIVE version baseline vs the
  // dimension-grouped GL actuals per period, the budget-ledger-tie
  // block-on-fail check folding to the trial balance) and the variance
  // analysis (the period trend + top over/under lines + threshold
  // highlighting, the same ledger tie)
  budgetingBudgetVsActualContract,
  budgetingVarianceAnalysisContract,
  // §payroll — PHASE-029 rows (REPORT_CATALOG §payroll): the payroll set —
  // the register (per-employee gross/deductions/net with the INV-025 +
  // G-29 journal tie), the cost summary (cost center × project × period
  // with the per-period ledger tie), and the EOS provision (accruals,
  // settlements, balances with the GL fold)
  payrollRegisterContract,
  payrollCostSummaryContract,
  payrollEosProvisionContract,
  // §payroll — PHASE-046 rows (REPORT_CATALOG §payroll; W-6, T-13 — D-12):
  // the statutory-summary (per period × profile row: base, shares, capped
  // counts, the frozen accrued/remitted liability — the three-way
  // statutory-totals-tie) and the EOSB liability (per employee: service
  // years, tier days, entitlement, the standing provision, settled, the
  // delta — the standing-model eosb-provision-tie)
  payrollStatutorySummaryContract,
  payrollEosbLiabilityContract,
  // §10 consolidation (REPORT_CATALOG §10 PHASE-034 rows — the
  // consolidated-statement set: TB/IS/BS with the inv026 headline
  // block-on-fail assertion + the TB balance tie, and the eliminations
  // log with the eliminations-journal-tie INV-006 chain check; group
  // views over the completed run's immutable snapshots — never live
  // member books)
  consolidationConsolidatedTbContract,
  consolidationConsolidatedIsContract,
  consolidationConsolidatedBsContract,
  consolidationEliminationsLogContract,
  // §purchasing sourcing (REPORT_CATALOG §3 PHASE-038 rows): the frozen
  // award matrix (the evidence contract — the stored snapshot renders
  // verbatim, never recomputed) and the supplier scorecard (P-04's
  // rolling-window scores with the sample decomposition).
  purchasingRfqAwardMatrixContract,
  purchasingSupplierScorecardContract,
  // §sales returns + collections (REPORT_CATALOG §3 PHASE-039 rows): the
  // unified RMA register (customer 0055 + supplier 0059 families with
  // their completion documents and cycle days) and the dunning status
  // worklist (overdue items × ladder step × fee register × referrals).
  salesRmaRegisterContract,
  salesDunningStatusContract,
  // §sales rebates (REPORT_CATALOG §3 PHASE-060 row — W-179): the
  // volume-rebate accrual register per agreement × period (the
  // append-only version fingerprints, the settlement links) with the
  // G-75 liability tie (Σ the OPEN rows = the REBATE_ACCRUAL GL
  // balance — block-on-fail).
  salesRebateAccrualsContract,
  // §sales pipeline-forecast (REPORT_CATALOG §3 PHASE-060 row — W-185):
  // the per-period sales-forecast snapshot register (the append-only
  // weighted + baseline freezes) with the INV-043 consistency tie (the
  // live weighted total = the by-stage fold to the decimal —
  // block-on-fail).
  salesPipelineForecastContract,
  // §7 platform additions — PHASE-041 (REPORT_CATALOG §7 row): the outbound
  // delivery log (every send a row: status, provider, ref, cost, attempts).
  communicationOutboundDeliveryLogContract,
  // §9 industry additions — PHASE-042 (REPORT_CATALOG §9 rows — the
  // manufacturing-execution set): work-center utilization & OEE, the
  // downtime analysis by reason, the rework cost register (G-41/BR-069),
  // and the cost-variance rollup (setup/usage/rate + yield).
  manufacturingWorkCenterUtilizationContract,
  manufacturingDowntimeAnalysisContract,
  manufacturingReworkCostContract,
  manufacturingCostVarianceContract,
  manufacturingMrpExceptionsContract,
  manufacturingAtpPositionContract,
  // §9 workforce — PHASE-045 rows (REPORT_CATALOG §9's PHASE-045
  // additions): the hr set — the attendance register (punch sessions +
  // the derived day verdicts with the status-vocabulary +
  // session-shape block-on-fail checks), the leave balances (per-year
  // cells with the leave-inv031-balance-cap render-time re-check), and
  // the overtime summary (per-employee/rule folds with BR-084's feeding
  // split — the pre-approval-required pending hours surface as the
  // never-fed exception column).
  hrAttendanceRegisterContract,
  hrLeaveBalancesContract,
  hrOvertimeSummaryContract,
  // §9 workforce — PHASE-047 rows (REPORT_CATALOG §9's PHASE-047
  // additions; W-6, T-15): the talent set — the appraisal cycle results
  // (the manager-outcomes-only posture with the BR-090 block-on-fail
  // check), the recruitment funnel (the stage-total tie over the FIXED
  // ladder), the training completions (the completion-shape check), and
  // the document expiry register (the band-vocabulary check over the
  // tenant's configured thresholds).
  hrPerformanceCycleResultsContract,
  hrRecruitmentPipelineContract,
  hrTrainingCompletionsContract,
  hrDocumentExpiryContract,
  // §10 projects — PHASE-048 rows (REPORT_CATALOG §9's PHASE-048
  // additions; W-14, T-17, dated 2026-11-22): the projects set — the
  // EVM summary (the W-10 snapshot's own figures + the INV-033
  // block-on-fail tie), the contract progress (the W-11 certificates
  // register + the BR-093 ceiling card's own read, with BR-092's pair
  // re-check), the retention statement (the whole ledger verbatim,
  // NO amount totals by design — the W-13 print law), and the
  // field-service SLA posture (the pure single-clock readout, nothing
  // recorded — the no-fabricated-target check).
  projectsEvmSummaryContract,
  projectsContractProgressContract,
  projectsRetentionStatementContract,
  projectFieldserviceSlaContract,
  // §9 quality — PHASE-050 rows (REPORT_CATALOG §9's PHASE-050 additions;
  // W-30, T-17, dated 2026-11-23): the QMS set — the NCR register (the
  // module's own rows with the item/partner briefs; quantities never
  // summed across unlike units), the CAPA status (the BR-103 gate's own
  // verdict figures through the same fold the close act rides), the
  // calibration due window (the sweep's own probe shape — the effective
  // thresholds ladder folded into disjoint bands), and the complaints
  // summary (the register's own grouped counts, counts only) — every
  // figure the quality module's own, zero parallel computation.
  qualityNcrRegisterContract,
  qualityCapaStatusContract,
  qualityCalibrationDueContract,
  qualityComplaintsSummaryContract,
  // §9 trade — PHASE-051 rows (REPORT_CATALOG §9's PHASE-051 additions;
  // registry 122 → 126): every figure the trade module's own, zero
  // parallel computation.
  tradeLcRegisterContract,
  tradeCustomsDeclarationRegisterContract,
  tradeShipmentStatusContract,
  tradeDutyDrawbackStatusContract,
  // PHASE-052 (W-49 — T-15's canon numbering, dated 2026-11-28): the workflow pair
  workflowPendingApprovalsContract,
  workflowSlaAgingContract,
  // PHASE-055 (W-93 — D-16, dated 2026-12-06): the api-platform pair
  // (REPORT_CATALOG's PHASE-055 rows; registry 141 → 143 — ALL PIN SITES
  // TOGETHER): the W-85 counters' ledger windows + the W-88 delivery
  // ledger's outcome register — every figure the ledgers' own read,
  // zero parallel computation.
  platformApiUsageContract,
  platformWebhookDeliveriesContract,
  // PHASE-056 (W-111 — D-16, dated 2026-12-07): the payments + integrations
  // trio (REPORT_CATALOG's PHASE-056 rows; registry 143 → 146 — ALL PIN
  // SITES TOGETHER, the W-93 pattern): the registers' own reads, zero
  // parallel computation (the link register + the ledger counts · the
  // staging register + the match ladder's own face · the carrier register
  // + the append-only milestone counts).
  billingPaymentLinksContract,
  integrationsStoreImportsContract,
  integrationsShipmentsContract,
  // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): the analytics pair
  // (REPORT_CATALOG's PHASE-057 rows; registry 146 → 148 — ALL PIN SITES
  // TOGETHER, the W-111 pattern): the F-7 closure's delivery audit log +
  // the KPI trend export — the registers' own reads, zero parallel
  // computation.
  analyticsScheduleDeliveriesContract,
  analyticsKpiSnapshotHistoryContract,
  // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): the governance pair
  // (REPORT_CATALOG's PHASE-058 rows; registry 148 → 150 — ALL PIN SITES
  // TOGETHER, the W-128 pattern): the DSR register export with the SLA
  // aging + the fraud case queue summary — the registers' own reads,
  // zero parallel computation (the evidence payloads never selected).
  governanceDsrRegisterContract,
  governanceFraudCaseSummaryContract,
  // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): the platform-ops pair
  // (REPORT_CATALOG's PHASE-059 rows; registry 150 → 152 — ALL PIN SITES
  // TOGETHER, the W-148 pattern): the registers' own reads, zero parallel
  // computation (the quota register's own row with the utilization bands
  // folded in SQL · the backup + recorded-drill register with the drift
  // record + the SQL-extracted restore/verify timings).
  platformQuotaUsageContract,
  platformBackupHistoryContract,
  // PHASE-063 (W-237 — T-07, dated 2026-12-15): the season-comparison
  // report (REPORT_CATALOG's PHASE-063 row; the registry 156 → 157 — ALL
  // PIN SITES TOGETHER at the wave, the W-157 pattern; the §13 window
  // 61 → 62 declared in the same increment — the localization
  // data-source module registers per the master plan §0b's own letter):
  // the season-over-season analytics surface over the season_packs history
  // — one row per pack with the register's own window/budget/profile folds
  // paired with the previous pack of the SAME kind (the LAG fold inside
  // the SQL), permission the family's single 0231-seeded key
  // localization.seasons.manage (NO new key — the sales.rebates precedent).
  localizationSeasonComparisonContract,
  // PHASE-063 (W-241 — T-11, dated 2026-12-15): the Yemen pair (REPORT_CATALOG's
  // PHASE-063 rows; the registry 157 → 159 — ALL PIN SITES TOGETHER at the
  // wave, the W-237 pattern): the sales-tax + zakat-al-mal worksheets under
  // the D-09 verification discipline — the computation shapes over the
  // tenant's own posted book with every rate + the nisab threshold a
  // REQUIRED caller input echoed REQUIRES_VERIFICATION (no defaults, no
  // fabricated authority rates), the zakat below-nisab arm rendering the
  // honest 0.0000, permission the family's single 0231-seeded key
  // localization.country-packs.manage (NO new key — the sales.rebates
  // precedent; the §13 window 62 standing — the worksheets' data sources
  // ride the already-registered accounting + tenancy modules).
  localizationYemenSalesTaxContract,
  localizationYemenZakatAlMalContract,
  // PHASE-053 (W-64 — T-15, dated 2026-12-04): the accounting-depth +
  // treasury-depth sets (REPORT_CATALOG's PHASE-053 rows; registry
  // 128 → 136 — ALL PIN SITES TOGETHER, the D-15 pattern): every figure
  // the engines' own reads (zero parallel computation) + the block-on-fail
  // ties (cashflow-inv019-tie · fx-g68-zero-sum · netting-g69-zero-sum).
  accountingSegmentPnlContract,
  accountingCashFlowIndirectContract,
  accountingFxRevaluationContract,
  accountingDimensionAnalysisContract,
  treasuryCashFlowForecastContract,
  treasuryCashPositionContract,
  treasuryGuaranteesRegisterContract,
  treasuryNettingStatementContract,
  // PHASE-064 (W-263 — T-15, dated 2026-12-18): the activity report
  // (REPORT_CATALOG's PHASE-064 row; the registry 159 → 160 — ALL PIN
  // SITES TOGETHER at the wave, the W-241 Yemen pattern; the §13 window
  // 62 → 63 declared in the same increment — the ai data-source module
  // registers per the master plan §0b's own letter): the tenant-admin
  // review of the AI family's own three registers over a period — the
  // bounded audit ledger (with the FULL in-window count) + the bounded
  // staged-suggestions register + the per-(feature, period) cost folds
  // with the grand total, the disposition closed-set law over the read
  // rows, permission the 0234-seeded owner key ai.audit.view (D-11 — NO
  // new key, the sales.rebates one-key precedent; drift 477 = 477).
  aiActivityReportContract,
  // PHASE-065 (W-274 — T-07, dated 2026-12-18): the revenue pair —
  // THE FIRST PLATFORM-PLANE CONTRACTS (the registry 160 → 162, ALL
  // PIN SITES TOGETHER at the wave): growth.revenue-overview (the
  // MRR/ARR fold + the D-15 reconciliation tie) + growth.churn-cohorts
  // (the churn ladder + the signup cohorts); every figure the 0243
  // definer folds' own through the platform-scope UoW (the D-04 law).
  growthRevenueOverviewContract,
  growthChurnCohortsContract,
  // PHASE-065 (W-275 — T-08, dated 2026-12-18): the adoption pair —
  // the platform-plane pair's second wave (the registry 162 → 164,
  // ALL PIN SITES TOGETHER at the wave): growth.feature-adoption
  // (the 0244 usage_events fold with the dominant plan dim) +
  // growth.customer-health (the W-273 advisory board read, bounded
  // 200 — the same growth.analytics.view key, the same growth
  // data-source module at the window 65 standing); every figure the
  // definer fold's own or the register's own through the
  // platform-scope UoW (the D-04 law).
  growthFeatureAdoptionContract,
  growthCustomerHealthContract,
  // PHASE-066 (W-295 — T-09, dated 2026-12-19): the IFRS compliance
  // disclosure pack — the FIVE disclosure contracts (the registry
  // 164 → 169, ALL PIN SITES TOGETHER at the wave; the window 65 → 70
  // declared — the five ifrs data-source modules register at 66…70):
  // all tenant-plane, all on ifrs.disclosures.read, every figure the
  // ifrs module's own registers + derivations (the DATA-SLOT law).
  ifrsRelatedPartyDisclosureContract,
  ifrsProvisionMovementsContract,
  ifrsImpairmentSummaryContract,
  ifrsGoingConcernContract,
  ifrsEclMatrixContract,
  // PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20): the IFRS-ownership
  // disclosure pack — the FIVE 067 report contracts over the module's
  // own registers (the registry 169 → 174, ALL PIN SITES TOGETHER at the
  // wave; the window 70 → 75 declared — the five 067 ifrs data-source
  // modules register at 71…75): all tenant-plane, all on
  // ifrs.disclosures.read (NO new key), every figure the ifrs module's
  // own registers + services (the DATA-SLOT law).
  ifrsCombinationNoteContract,
  ifrsSbpExpenseContract,
  ifrsDbPlanPositionContract,
  ifrsNciStatementContract,
  ifrsXbrlValidationContract,
  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): the accrual &
  // recurring-commerce pack — the THREE 068 report contracts over the
  // W-320…W-328 engines' own registers and folds (the registry
  // 174 → 177, ALL PIN SITES TOGETHER at the wave; the window 75 → 78
  // declared — the three 068 data-source modules register at their own
  // consecutive slots 76…78): all tenant-plane, every one on its own
  // family's 0270-seeded read key (NO new key), every figure the
  // engines' own folds (the DATA-SLOT law).
  accountingDeferredPrepaidBalancesContract,
  salesRecurringBillingRegisterContract,
  salesRpoDisclosureContract,
]);

export { validateRegistry, registrySnapshot, searchRegistrySnapshot } from "./runtime";
