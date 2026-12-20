import { StatementQueries } from "../../accounting/application/statement-queries";
import { GlQueries } from "../../accounting/application/gl-queries";
import { ArQueriesService } from "../../sales/application/ar-queries";
import { ApQueriesService } from "../../purchasing/application/ap-queries";
import { SalesAnalyticsService } from "../../sales/application/sales-analytics";
import { ApAnalyticsService } from "../../purchasing/application/ap-analytics";
import { InventoryQueriesService } from "../../inventory/application/inventory-queries";
import { IndustryInventoryQueriesService } from "../../inventory/application/industry-queries";
import { PosQueriesService } from "../../pos/application/pos-queries";
import { AutomotiveQueriesService } from "./industry/automotive-queries";
import { DistributionQueriesService } from "./industry/distribution-queries";
import { ManufacturingQueriesService } from "./industry/manufacturing-queries";
import { CrmQueriesService } from "./industry/crm-queries";
import { FixedAssetsQueriesService } from "./fixed-assets/fixed-assets-queries";
import { CmmsQueriesService } from "./fixed-assets/cmms-queries";
import { NotesQueriesService } from "./notes/notes-queries";
import { InstallmentsQueriesService } from "./installments/installments-queries";
import { BudgetingQueriesService } from "./budgeting/budgeting-queries";
import { PayrollQueriesService } from "./payroll/payroll-queries";
import { ConsolidationQueriesService } from "./consolidation/consolidation-queries";
import { TreasuryQueriesService } from "../../treasury/application/treasury-queries";
import { SourcingQueriesService } from "./sourcing/sourcing-queries";
import { ReturnsDunningQueriesService } from "./sales/returns-dunning-queries";
import { RebatesQueriesService } from "./sales/rebates-queries";
import { PipelineForecastQueriesService } from "./sales/pipeline-forecast-queries";
import { PipelineService } from "../../crm/application/pipeline-service";
// The CRM module's forecast service — ALIASED: the locator's own
// `ForecastService` name is the TREASURY plane's (the 053 cash-flow
// forecast); the two families never meet.
import { ForecastService as CrmForecastService } from "../../crm/application/forecast-service";
import { CommunicationQueriesService } from "./communication/outbound-delivery-queries";
import { HrQueriesService } from "./hr/hr-queries";
import { ProjectActualsService } from "../../crm/application/project-actuals-service";
import { ProjectBudgetService } from "../../crm/application/project-budget-service";
import { EvmService } from "../../crm/application/evm-service";
import { ChangeOrderService } from "../../crm/application/change-order-service";
import { SubcontractService } from "../../crm/application/subcontract-service";
import { RetentionService } from "../../crm/application/retention-service";
import { ProgressBillingService } from "../../crm/application/progress-billing-service";
import { FieldserviceService } from "../../crm/application/fieldservice-service";
import { ServiceOrderPosting } from "../../crm/application/service-order-posting";
import { SalesInvoiceService } from "../../sales/application/invoices";
import { ReservationService } from "../../inventory/application/reservation-service";
import { InboxService } from "../../notifications/application/inbox-service";
import { TaxResolverService } from "../../tax/application/tax-resolver-service";
import { TaxStatementsService } from "../../tax/application/tax-statements-service";
// PHASE-054 (W-74 — R-05/IAS 33): the EPS query surface — the IAS 33
// weighted-average fold over the equity share register.
import { EpsService } from "../../tax/application/eps-service";
import { NumberingService } from "../../accounting/application/numbering-service";
import { PostingService } from "../../accounting/application/posting-service";
import { PartnerSubledgerService } from "../../partners/application/subledger-service";
import { ManufacturingExecutionQueriesService } from "./manufacturing/queries";
import { PlanningQueriesService } from "./manufacturing/planning-queries";
import { WmsQueriesService } from "./operational/wms-queries";
import { QualityReportQueriesService } from "./quality/quality-queries";
import { TradeReportQueriesService } from "./trade/trade-queries";
import { WorkflowReportQueriesService } from "./workflow/workflow-queries";
import { ApiPlatformReportQueriesService } from "./api_platform/api-platform-queries";
import { PaymentsIntegrationsReportQueriesService } from "./payments_integrations/payments-integrations-queries";
import { AnalyticsReportQueriesService } from "./analytics/analytics-queries";
import { GovernanceReportQueriesService } from "./governance/governance-queries";
// PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): the platform-ops query
// surface (the quota register's own row with the utilization bands folded
// in SQL · the backup + recorded-drill register with the drift record).
import { PlatformOpsReportQueriesService } from "./platform_ops/platform-ops-queries";
// PHASE-063 (W-237 — T-07, dated 2026-12-15): the localization query surface
// (the season register's own history with the budget-template Σ + the
// demand-profile folds + the same-kind LAG comparison folded in SQL — the
// season-comparison contract's own reads).
import { SeasonComparisonQueriesService } from "./localization/season-comparison-queries";
// PHASE-063 (W-241 — T-11, dated 2026-12-15): the Yemen worksheet query
// surface (the tenant's own posted-book base folds + the as-of balance
// folds + the jurisdiction provenance row — every figure inside the SQL,
// zero rates/thresholds in the query plane: the D-09 discipline's own
// letter; the two Yemen contracts' reads).
import { YemenWorksheetQueriesService } from "./localization/yemen-queries";
// PHASE-064 (W-263 — T-15, dated 2026-12-18): the ai query surface (the
// module's own three registers — the bounded audit ledger + the bounded
// staged suggestions + the per-(feature, period) cost folds with the
// grand total, all folded inside the SQL — the activity-report
// contract's own reads).
import { AiActivityQueriesService } from "./ai/activity-queries";
// PHASE-065 (W-274 — T-07, dated 2026-12-18): the growth query surface
// (the module's own 0243 platform-guarded definer folds — the MRR/ARR
// fold + the churn/cohorts fold + the D-15 reconciliation, read through
// the platform-scope UoW — the two growth revenue contracts' own reads).
import { GrowthRevenueQueriesService } from "./growth/growth-revenue-queries";
// PHASE-065 (W-275 — T-08, dated 2026-12-18): the growth adoption query
// surface (the 0244 platform-guarded definer fold over the usage_events
// telemetry register + the W-273 health board's own read through the
// growth module's HealthScoringService — the platform-scope UoW reads —
// the two growth adoption contracts' own reads).
import { GrowthAdoptionQueriesService } from "./growth/growth-adoption-queries";
// PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19): the ifrs disclosure
// query surface (the FIVE 066 disclosure contracts' own reads — the
// module's own related-party derivation · the provision walk BESIDE the
// ECL movement feed · the impairment register walk · the going-concern
// register walk · the ECL worksheet + run snapshots; the module services
// injected by the locator, the pipeline-forecast precedent).
import { IfrsDisclosureQueriesService } from "./ifrs/ifrs-disclosure-queries";
import { RelatedPartyService } from "../../ifrs/application/related-party-service";
import { EclService } from "../../ifrs/application/ecl-service";
import { ImpairmentService } from "../../ifrs/application/impairment-service";
import { GoingConcernService } from "../../ifrs/application/going-concern-service";
// PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20): the ownership
// disclosure query surface (the FIVE 067 report contracts' own reads —
// the module's own combination/PPA/contingent + goodwill registers ·
// the SBP plans/grants schedules · the DB-plan positions + the
// versioned actuarial assumptions · the NCI ownership/consistency/
// split reads · the XBRL run ledger; the module services injected by
// the locator, the W-295 disclosure precedent's own shape).
import { IfrsOwnershipDisclosureQueriesService } from "./ifrs/ownership-disclosure-queries";
import { CombinationService } from "../../ifrs/application/combination-service";
import { ContingentConsiderationService } from "../../ifrs/application/contingent-consideration-service";
import { GoodwillService } from "../../ifrs/application/goodwill-service";
import { SbpService } from "../../ifrs/application/sbp-service";
import { DbPlansService } from "../../ifrs/application/db-plans-service";
import { ActuarialService } from "../../ifrs/application/actuarial-service";
import { NciService } from "../../ifrs/application/nci-service";
import { XbrlService } from "../../ifrs/application/xbrl-service";
import { FilesService } from "../../files/application/files.service";
import { S3FilesStore } from "../../files/infrastructure/s3-files.store";
import { SegmentStatementsService } from "../../accounting/application/segment-statements.service";
import { ForecastService } from "../../treasury/application/forecast-service";
import { CashPositionService } from "../../treasury/application/position-service";
import { PartnerQueriesService } from "../../partners/application/partner-queries";
import { TaxQueriesService } from "../../tax/application/tax-queries";
import { UserQueriesService } from "../../identity/application/user-queries";
import { AuditService } from "../../audit/api/audit";
import { DrizzleAuditStore } from "../../audit/infrastructure/drizzle-audit.store";

/**
 * PHASE-013 · the reporting service locator: contracts are static modules,
 * so the module-owned authorized query services they consume are provided
 * through lazy singletons (direct construction — the same pattern the db
 * fixtures use; every service here is a stateless reader over the ambient
 * tenant transaction).
 */

export interface ReportingServices {
  statements: StatementQueries;
  gl: GlQueries;
  ar: ArQueriesService;
  ap: ApQueriesService;
  salesAnalytics: SalesAnalyticsService;
  apAnalytics: ApAnalyticsService;
  inventory: InventoryQueriesService;
  /** PHASE-015 · the industry-report query surface (expiry list, write-off register + GL tie, IMEI register). */
  industryInventory: IndustryInventoryQueriesService;
  /** PHASE-016 · the POS report query surface (by-terminal/by-hour + the shift cash tie-out). */
  posQueries: PosQueriesService;
  /** PHASE-017 · the automotive report query surface (job-card profitability + GL tie, vehicle history). */
  automotive: AutomotiveQueriesService;
  /** PHASE-017 · the distribution/commissions query surface (settlements + GL tie, route compliance, van stock + conservation tie, FOC effectiveness, commissions due + total tie). */
  distribution: DistributionQueriesService;
  /** PHASE-018 · the manufacturing query surface (production cost + materials GL tie, the batch-genealogy recall walk with sales doc numbers, the QC inspection log). */
  manufacturing: ManufacturingQueriesService;
  /** PHASE-019 · the CRM query surface (contract revenue schedule + revenue GL tie + the AR overdue open-item buckets, the time-billing summary). */
  crm: CrmQueriesService;
  /** PHASE-026 · the fixed_assets query surface (as-of asset register + fa-cost-tie/fa-accum-tie, depreciation schedule, movements with journal provenance). */
  fixedAssets: FixedAssetsQueriesService;
  /** PHASE-049 (W-22 — T-16, dated 2026-11-22) · the CMMS query surface
   * — the W-17…W-19 engines' own reads VERBATIM (the work-order
   * register with its own totals + the live INV-034 GL witness, the
   * backlog's active plans + open orders with the DB-derived day
   * counts, the meters + readings log, R-10's fleet-light register);
   * the registry query-service convention (the 042/044 pattern). */
  cmmsQueries: CmmsQueriesService;
  /** PHASE-027 · the notes query surface (as-of maturity calendar + inv024-custody-tie, aging + notes-open-tie/notes-payable-tie, the dishonored register with G-26 provenance). */
  notes: NotesQueriesService;
  /** PHASE-027 · the installments query surface (one plan's schedule + schedule-sum-tie/lines-count-tie, the aging with the installments-inv016-tie sanity). */
  installments: InstallmentsQueriesService;
  /** PHASE-028 · the budgeting query surface (budget vs actual + the budget-ledger-tie fold, the variance analysis with top over/under lines). */
  budgeting: BudgetingQueriesService;
  /** PHASE-029 · the payroll query surface (the register with the INV-025/journal tie, the cost summary with the per-period ledger tie, the EOS provision with the GL balance fold). */
  payroll: PayrollQueriesService;
  /** PHASE-034 · the consolidation query surface (the completed run's immutable snapshot → consolidated TB/IS/BS with the render-time INV-026 line-by-line re-check, the eliminations log with its journal-chain tie). Statements read snapshots — never live member books. */
  consolidation: ConsolidationQueriesService;
  /** PHASE-038 · the sourcing query surface (the frozen award matrix rendered verbatim from the stored snapshot, the scorecard list). */
  sourcing: SourcingQueriesService;
  /** PHASE-039 · the returns + collections query surface (the unified customer+supplier RMA register, the dunning status worklist). */
  returnsDunning: ReturnsDunningQueriesService;
  /** PHASE-060 (W-179 — T-06) · the rebate-accrual query surface (the
   * per-agreement × period accrual register + the G-75 GL tie — the
   * sales.rebate-accruals contract's own reads). */
  rebateQueries: RebatesQueriesService;
  /** PHASE-060 (W-185 — T-12) · the pipeline-forecast query surface (the
   * per-period snapshot register + the live weighted/baseline reads + the
   * INV-043 by-stage-fold consistency tie — the sales.pipeline-forecast
   * contract's own reads). */
  pipelineForecastQueries: PipelineForecastQueriesService;
  /** PHASE-041 · the communication query surface (the outbound delivery log over the send ledger). */
  communication: CommunicationQueriesService;
  /** PHASE-045 · the hr query surface (the attendance register with the
   * derived day verdicts, the per-year leave balance cells with the
   * INV-031 cap re-check, the overtime folds with BR-084's feeding split). */
  hr: HrQueriesService;
  /** PHASE-043 · the planning query surface (the MRP exceptions view + the
   * ATP/CTP positions with the BR-080 evidence). */
  planningQueries: PlanningQueriesService;
  /** PHASE-042 · the manufacturing-execution query surface (work-center
   * utilization/OEE, the downtime analysis, the rework cost register, the
   * cost-variance rollup). */
  manufacturingExecution: ManufacturingExecutionQueriesService;
  /** PHASE-044 · the WMS intelligence query surface (the bin-contents
   * register + the INV-029 fold, the cycle-count variance register, the
   * ABC classification, the slow-movement intelligence view). */
  wmsQueries: WmsQueriesService;
  treasury: TreasuryQueriesService;
  partners: PartnerQueriesService;
  tax: TaxQueriesService;
  /** PHASE-054 (W-72 — T-08, dated 2026-12-03) · the tax statements query
   * surface — the multi-year tax position folds (the POSTED CIT runs ·
   * the FILED/ARCHIVED declarations · the WHT certificates, per fiscal
   * year inside the SQL) + the transfer-pricing disclosure extracts (the
   * per-counterparty/value-band fold over the 053 dimension filters riding
   * the segment book picker law) — the reads the W-80 report contracts
   * consume (the DATA-SLOT law; stateless reader over the ambient tenant
   * transaction, the same direct-construction graph the 053 depth surface
   * builds). */
  taxStatements: TaxStatementsService;
  /** PHASE-054 (W-74 — R-05/IAS 33, dated 2026-12-04) · the EPS query
   * surface — the equity share register's own fold (the IAS 33
   * weighted-average computation over the tenant-entered movements — the
   * income-statement contract consumes epsForStatement with the
   * statement's OWN net-income figure verbatim, zero parallel
   * computation; stateless reader over the ambient tenant transaction,
   * the same direct-construction graph the tax statements surface
   * builds). */
  eps: EpsService;
  users: UserQueriesService;
  audit: AuditService;
  /** PHASE-048 (W-14 — T-17, dated 2026-11-22) · the projects query
   * surface — the W-9…W-12 engines the four projects contracts read
   * VERBATIM (zero parallel computation: every figure is the engine's
   * own string; stateless readers over the ambient tenant transaction,
   * the same direct-construction graph the db fixtures build). */
  projectsActuals: ProjectActualsService;
  projectsBudgets: ProjectBudgetService;
  projectsEvm: EvmService;
  projectsChangeOrders: ChangeOrderService;
  projectsSubcontracts: SubcontractService;
  projectsRetention: RetentionService;
  projectsBilling: ProgressBillingService;
  projectsFieldservice: FieldserviceService;
  /** PHASE-050 (W-30 — T-17, dated 2026-11-23) · the quality query
   * surface — the quality module's own registers (NCR/CAPA/complaints/
   * calibration) the four quality contracts read VERBATIM (zero parallel
   * computation: the BR-103 gate fold + the sweep's own probe shape are
   * the engines' own reads; stateless reader over the ambient tenant
   * transaction, the same direct-construction graph the 049 CMMS
   * surface builds). */
  qualityQueries: QualityReportQueriesService;
  /** PHASE-051 (W-40 — T-15, dated 2026-11-26) · the trade query
   * surface — the trade module's own registers (the LCs · the
   * declarations + lines · the B/Ls + events · the drawback claims)
   * the four trade contracts read VERBATIM (zero parallel
   * computation: the duty/VAT line fold the completion act rides +
   * the sweep's own effective-config band fold are the engines' own
   * reads; stateless reader over the ambient tenant transaction, the
   * same direct-construction graph the 049 CMMS / 050 quality
   * surfaces build). */
  tradeQueries: TradeReportQueriesService;
  /** PHASE-052 (W-49 — T-14, dated 2026-11-28) · the workflow query
   * surface — the inbox's pointer-step APPROVAL read at the tenant's
   * breadth with the aging figures the DB's own clock computes, and
   * the escalation plane's awaiting-steps read + the sweep's own
   * escalation_events counts (the registry query-service convention,
   * the 051 trade pattern verbatim). */
  workflowQueries: WorkflowReportQueriesService;
  /** PHASE-055 (W-93 — D-16, dated 2026-12-06) · the api-platform query
   * surface — the W-85 usage counters' ledger windows at the keys'
   * breadth + the W-88 delivery ledger's own outcome register at the
   * endpoints' breadth (the registry query-service convention, the
   * 052 workflow pattern verbatim — stateless reader over the ambient
   * tenant transaction, zero parallel computation). */
  apiPlatformQueries: ApiPlatformReportQueriesService;
  /** PHASE-056 (W-111 — D-16, dated 2026-12-07) · the payments + integrations
   * query surface — the three W-111 report contracts' own reads (the link
   * register + the staging register + the carrier register — stateless
   * reader over the ambient tenant transaction, zero parallel
   * computation; the credential columns never selected). */
  paymentsIntegrationsQueries: PaymentsIntegrationsReportQueriesService;
  /** PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08) · the analytics query
   * surface — the two W-128 report contracts' own reads (the schedule-
   * delivery audit log over report_schedules × report_runs.delivery + the
   * KPI snapshot trend export over kpi_definitions × kpi_snapshots —
   * stateless reader over the ambient tenant transaction, zero parallel
   * computation; the registers' own rows verbatim, the DATA-SLOT law). */
  analyticsQueries: AnalyticsReportQueriesService;
  /** PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09) · the governance query
   * surface — the two W-148 report contracts' own reads (the DSR register
   * export with the SLA aging band folded at the DB's own clock over
   * data_subject_requests + the fraud case queue summary over fraud_cases ×
   * fraud_rules — stateless reader over the ambient tenant transaction,
   * zero parallel computation; the registers' own rows verbatim, the
   * evidence payloads never selected — the DATA-SLOT law). */
  governanceQueries: GovernanceReportQueriesService;
  // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): the platform-ops
  // registers' own reads (the two W-157 contracts' surfaces).
  platformOpsQueries: PlatformOpsReportQueriesService;
  /** PHASE-063 (W-237 — T-07, dated 2026-12-15) · the localization query
   * surface — the season register's own history (the budget-template Σ +
   * the demand-profile folds + the same-kind season-over-season LAG
   * comparison, all folded inside the SQL; stateless, zero injected
   * dependencies — the registry query-service convention). */
  seasonComparisonQueries: SeasonComparisonQueriesService;
  /** PHASE-063 (W-241 — T-11, dated 2026-12-15) · the Yemen worksheet query
   * surface — the tenant's own posted-book folds (the sales-tax bases ·
   * the as-of zakat balances · the jurisdiction provenance row), all
   * folded inside the SQL with ZERO rates/thresholds in this plane (the
   * D-09 law: every rate + the nisab is a caller-supplied contract input,
   * echoed REQUIRES_VERIFICATION in the rendered output; stateless, zero
   * injected dependencies — the registry query-service convention). */
  yemenWorksheetQueries: YemenWorksheetQueriesService;
  /** PHASE-064 (W-263 — T-15, dated 2026-12-18) · the ai query surface —
   * the module's own three registers (the bounded audit ledger with the
   * full in-window count · the bounded staged-suggestions register · the
   * per-(feature, period) cost folds with the grand total, all inside
   * the SQL; stateless, zero injected dependencies — the registry
   * query-service convention, the 063 localization pattern verbatim). */
  aiActivityQueries: AiActivityQueriesService;
  /** PHASE-065 (W-274 — T-07, dated 2026-12-18) · the growth query surface
   * — the module's own 0243 platform-guarded definer folds (the MRR/ARR
   * fold over subscription_invoices · the churn/cohorts fold over
   * subscriptions × tenants · the D-15 line-by-line reconciliation; read
   * through the platform-scope UoW — the D-04 law, the health service's
   * platform-lane precedent; stateless, zero injected dependencies —
   * the registry query-service convention, the 064 ai pattern verbatim). */
  growthRevenueQueries: GrowthRevenueQueriesService;
  /** PHASE-065 (W-275 — T-08, dated 2026-12-18) · the growth adoption
   * query surface — the 0244 platform-guarded definer fold
   * (erp.growth_feature_adoption_fold over usage_events) + the W-273
   * health board's OWN read (HealthScoringService.board over
   * customer_health_scores through the growth store; both read through
   * the platform-scope UoW — the D-04 law; stateless, zero injected
   * dependencies — the registry query-service convention, the W-274
   * growth pattern verbatim). */
  growthAdoptionQueries: GrowthAdoptionQueriesService;
  /** PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19) · the ifrs
   * disclosure query surface — the FIVE 066 report contracts' own reads
   * (the W-287 related-party derivation VERBATIM · the tenant-wide
   * provision_movements walk BESIDE the EclService.movementSchedule
   * feed — the §2.10 linkage — · the module's own impairment +
   * going-concern register walks · the module's own ECL worksheet +
   * run-snapshot reads; the module services injected by the locator,
   * the pipeline-forecast precedent's own direct-construction graph). */
  ifrsDisclosureQueries: IfrsDisclosureQueriesService;
  /** PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20) · the ownership
   * disclosure query surface — the FIVE 067 report contracts' own reads
   * (the W-303/W-304/W-305 combination + PPA + contingent registers
   * walked with the 066 goodwill landing + the consolidation entry's
   * own journal · the W-306 SBP grants board with the schedule's own
   * recognized/remaining split · the W-307/W-308 DB-plan positions with
   * the versioned ACTIVE assumptions + the read-only payroll EOS feed ·
   * the W-310 NCI ownership register + the partial-goodwill consistency
   * probe + the 034 presentation split · the W-311 XBRL run ledger with
   * the export postures; the module services injected by the locator,
   * the W-295 disclosure precedent's own direct-construction graph). */
  ifrsOwnershipDisclosureQueries: IfrsOwnershipDisclosureQueriesService;
  /** PHASE-053 (W-64 — T-15, dated 2026-12-04) · the accounting-depth
   * query surface — the segment statements machinery (the W-55
   * engine the two segment contracts read VERBATIM, zero parallel
   * computation; stateless, zero injected dependencies) + the
   * dimension stamping fold + the fx runs register's own lines + the
   * netting register's own applications (the registry query-service
   * convention, the 052 workflow pattern verbatim). */
  segmentStatements: SegmentStatementsService;
  /** PHASE-053 (W-64 — T-15, dated 2026-12-04) · the treasury-depth
   * query surfaces — the forecast assembly's own buckets (the W-59
   * service's own fold) + the position service's own faces + the
   * guarantees register's own rows; stateless readers (the same
   * direct-construction graph the __db__ fixtures build). */
  forecasts: ForecastService;
  positions: CashPositionService;
}

let bundle: ReportingServices | undefined;

export function reportingServices(): ReportingServices {
  if (bundle === undefined) {
    bundle = {
      statements: new StatementQueries(),
      gl: new GlQueries(),
      ar: new ArQueriesService(),
      ap: new ApQueriesService(),
      salesAnalytics: new SalesAnalyticsService(),
      apAnalytics: new ApAnalyticsService(),
      inventory: new InventoryQueriesService(),
      industryInventory: new IndustryInventoryQueriesService(),
      posQueries: new PosQueriesService(),
      automotive: new AutomotiveQueriesService(),
      distribution: new DistributionQueriesService(),
      manufacturing: new ManufacturingQueriesService(),
      crm: new CrmQueriesService(),
      fixedAssets: new FixedAssetsQueriesService(),
      // PHASE-049 (W-22 — T-16, dated 2026-11-22): the CMMS engines —
      // the same direct-construction graph the __db__/cmms fixtures
      // build (audit + posting + numbering shared; the meters service
      // carries the plans service, the sweep the inbox).
      cmmsQueries: new CmmsQueriesService(),
      notes: new NotesQueriesService(),
      installments: new InstallmentsQueriesService(),
      budgeting: new BudgetingQueriesService(),
      payroll: new PayrollQueriesService(),
      consolidation: new ConsolidationQueriesService(),
      sourcing: new SourcingQueriesService(),
      returnsDunning: new ReturnsDunningQueriesService(),
      rebateQueries: new RebatesQueriesService(),
      // PHASE-060 (W-185 — T-12): the pipeline-forecast query surface — the
      // live reads ride the CRM module's own application services (the
      // projects locator precedent: PipelineService + the CRM forecast
      // service, the shared audit store beneath them).
      pipelineForecastQueries: (() => {
        const audit = new AuditService(new DrizzleAuditStore());
        const pipeline = new PipelineService(audit);
        return new PipelineForecastQueriesService(pipeline, new CrmForecastService(audit, pipeline));
      })(),
      communication: new CommunicationQueriesService(),
      hr: new HrQueriesService(),
      planningQueries: new PlanningQueriesService(),
      manufacturingExecution: new ManufacturingExecutionQueriesService(),
      wmsQueries: new WmsQueriesService(),
      treasury: new TreasuryQueriesService(),
      partners: new PartnerQueriesService(),
      tax: new TaxQueriesService(),
      // PHASE-054 (W-72 — T-08): the tax statements surface — stateless,
      // zero injected dependencies (the 053 depth pattern verbatim).
      taxStatements: new TaxStatementsService(),
      // PHASE-054 (W-74 — R-05/IAS 33): the EPS surface — the IAS 33
      // weighted-average fold over the equity share register (the
      // statement's own net-income figure rides in verbatim; stateless,
      // zero injected dependencies — the W-72 tax pattern verbatim).
      eps: new EpsService(new AuditService(new DrizzleAuditStore()), new StatementQueries()),
      users: new UserQueriesService(),
      audit: new AuditService(new DrizzleAuditStore()),
      // PHASE-048 (W-14 — T-17, dated 2026-11-22): the projects engines —
      // the same dependency graph the __db__/projects fixtures build
      // (audit + posting + numbering shared, actuals the root reader).
      projectsActuals: new ProjectActualsService(),
      projectsBudgets: new ProjectBudgetService(new AuditService(new DrizzleAuditStore()), new ProjectActualsService()),
      projectsChangeOrders: new ChangeOrderService(new AuditService(new DrizzleAuditStore()), new PostingService(new AuditService(new DrizzleAuditStore()), new PartnerSubledgerService())),
      projectsSubcontracts: new SubcontractService(new AuditService(new DrizzleAuditStore()), new PostingService(new AuditService(new DrizzleAuditStore()), new PartnerSubledgerService()), new ProjectActualsService()),
      projectsRetention: new RetentionService(new AuditService(new DrizzleAuditStore()), new PostingService(new AuditService(new DrizzleAuditStore()), new PartnerSubledgerService()), new ProjectActualsService()),
      projectsBilling: (() => {
        const audit = new AuditService(new DrizzleAuditStore());
        const posting = new PostingService(audit, new PartnerSubledgerService());
        return new ProgressBillingService(
          audit,
          posting,
          new NumberingService(audit),
          new ProjectActualsService(),
          new ChangeOrderService(audit, posting),
        );
      })(),
      projectsEvm: new EvmService(
        new ProjectBudgetService(new AuditService(new DrizzleAuditStore()), new ProjectActualsService()),
        new ProjectActualsService(),
      ),
      projectsFieldservice: (() => {
        const audit = new AuditService(new DrizzleAuditStore());
        const posting = new PostingService(audit, new PartnerSubledgerService());
        const numbering = new NumberingService(audit);
        const invoices = new SalesInvoiceService(audit, posting, numbering, new TaxResolverService());
        const postings = new ServiceOrderPosting(posting, invoices, new ReservationService(audit));
        return new FieldserviceService(audit, new InboxService(), postings);
      })(),
      // PHASE-050 (W-30 — T-17, dated 2026-11-23): the quality registers'
      // own reader (the same direct-construction graph the __db__/quality
      // fixtures build — the sweep engine's read surfaces only).
      qualityQueries: new QualityReportQueriesService(),
      // PHASE-051 (W-40 — T-15, dated 2026-11-26): the trade registers'
      // own reader (the same direct-construction graph the __db__/trade
      // fixtures build — the folds' read surfaces only, never the runs).
      tradeQueries: new TradeReportQueriesService(),
      // PHASE-052 (W-49 — T-14): the workflow reads' own reader (the same
      // direct-construction graph the __db__/workflow fixtures build).
      workflowQueries: new WorkflowReportQueriesService(),
      // PHASE-055 (W-93 — D-16): the api-platform ledger reads — stateless,
      // zero injected dependencies (the 052 workflow pattern verbatim).
      apiPlatformQueries: new ApiPlatformReportQueriesService(),
      // PHASE-056 (W-111 — D-16): the payments + integrations registers'
      // own reads — stateless, zero injected dependencies (the 052
      // workflow pattern verbatim).
      paymentsIntegrationsQueries: new PaymentsIntegrationsReportQueriesService(),
      // PHASE-057 (W-128 — T-13, D-15): the analytics registers' own reads
      // — stateless, zero injected dependencies (the 052 workflow pattern
      // verbatim).
      analyticsQueries: new AnalyticsReportQueriesService(),
      // PHASE-058 (W-148 — T-15, D-22): the governance registers' own reads
      // — stateless, zero injected dependencies (the 052 workflow pattern
      // verbatim).
      governanceQueries: new GovernanceReportQueriesService(),
      // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): the
      // platform-ops registers' own reads (stateless, zero injected
      // dependencies — the registry convention).
      platformOpsQueries: new PlatformOpsReportQueriesService(),
      // PHASE-063 (W-237 — T-07, dated 2026-12-15): the localization
      // registers' own reads (stateless, zero injected dependencies —
      // the registry convention).
      seasonComparisonQueries: new SeasonComparisonQueriesService(),
      // PHASE-063 (W-241 — T-11, dated 2026-12-15): the Yemen worksheets'
      // own reads (stateless, zero injected dependencies — the registry
      // convention).
      yemenWorksheetQueries: new YemenWorksheetQueriesService(),
      // PHASE-064 (W-263 — T-15, dated 2026-12-18): the ai registers' own
      // reads (stateless, zero injected dependencies — the registry
      // convention).
      aiActivityQueries: new AiActivityQueriesService(),
      // PHASE-065 (W-274 — T-07, dated 2026-12-18): the growth module's
      // own platform-guarded folds read through the platform-scope UoW
      // (stateless, zero injected dependencies — the registry convention).
      growthRevenueQueries: new GrowthRevenueQueriesService(),
      // PHASE-065 (W-275 — T-08, dated 2026-12-18): the growth module's
      // adoption fold + the W-273 health board read, both through the
      // platform-scope UoW (stateless, zero injected dependencies —
      // the registry convention).
      growthAdoptionQueries: new GrowthAdoptionQueriesService(),
      // PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19): the ifrs
      // disclosure surface — the module's own services composed by the
      // locator (the same direct-construction graph the __db__/ifrs
      // fixtures build: the related-party derivation over the 054 TP
      // extract feed + the ECL engine's own worksheet/run/movement
      // reads + the impairment + going-concern register walks).
      ifrsDisclosureQueries: (() => {
        const audit = new AuditService(new DrizzleAuditStore());
        const posting = new PostingService(audit, new PartnerSubledgerService());
        return new IfrsDisclosureQueriesService(
          new RelatedPartyService(audit, new TaxStatementsService()),
          new EclService(audit, posting),
          new ImpairmentService(audit, posting),
          new GoingConcernService(audit),
        );
      })(),
      // PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20): the ownership
      // disclosure surface — the module's own services composed by the
      // locator (the same direct-construction graph the __db__/ifrs
      // fixtures build: the combination + contingent + goodwill + SBP +
      // DB-plan + actuarial + NCI readers over the standing engine, the
      // XBRL service over the files module's own store — the export act
      // never rides the disclosure reads, the runBoard walk only).
      ifrsOwnershipDisclosureQueries: (() => {
        const audit = new AuditService(new DrizzleAuditStore());
        const posting = new PostingService(audit, new PartnerSubledgerService());
        return new IfrsOwnershipDisclosureQueriesService(
          new CombinationService(audit),
          new ContingentConsiderationService(audit, posting),
          new GoodwillService(audit),
          new SbpService(audit, posting),
          new DbPlansService(audit, posting),
          new ActuarialService(audit),
          new NciService(audit),
          new XbrlService(audit, new FilesService(new S3FilesStore())),
        );
      })(),
      // PHASE-053 (W-64 — T-15, dated 2026-12-04): the depth surfaces —
      // the same direct-construction graph the __db__ fixtures build
      // (the forecast service carries the audit; the position + segment
      // statements services are stateless).
      segmentStatements: new SegmentStatementsService(),
      forecasts: new ForecastService(new AuditService(new DrizzleAuditStore())),
      positions: new CashPositionService(),
    };
  }
  return bundle;
}
