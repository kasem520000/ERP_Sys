import type { z } from "zod";

/**
 * PHASE-013 · report contract types (REPORT_CONTRACT.md §1–§2, normative).
 * A report IS its contract: identity, parameters, scope, permission,
 * currency handling, data sources, aggregation, drill-down, exports,
 * localization, freshness, and reconciliation assertions. Contracts are
 * code-defined TypeScript modules (REPORTING_ARCHITECTURE §2) — tenants
 * save parameter sets, never new logic.
 */

export type Bilingual = { readonly ar: string; readonly en: string };

export type ReportCategory =
  | "financial"
  | "ar-ap"
  | "sales"
  | "purchasing"
  | "inventory"
  | "treasury"
  | "tax"
  | "platform"
  | "industry"
  | "hr" // PHASE-045: the workforce registers (attendance / leave balances / overtime)
  | "projects" // PHASE-048: the projects plane (WBS/EVM/contracting/field service — the four report contracts of the reports wave)
  | "quality" // PHASE-050 (W-30 — T-17, dated 2026-11-23): the QMS registers (the NCR register · the CAPA status · the calibration due window · the complaints summary)
  | "trade" // PHASE-051 (W-40 — T-15, dated 2026-11-26): the foreign-trade registers (the LC register · the customs declarations · the shipment statuses · the duty drawback claims)
  | "workflow" // PHASE-052 (W-49 — T-14, dated 2026-11-28): the workflow registers (the pending approvals at the tenant's breadth · the SLA aging + the escalation events)
  | "billing" // PHASE-056 (W-111 — D-16, dated 2026-12-07): the billing registers (the payment-links register with the ingestion-ledger counts)
  | "integrations" // PHASE-056 (W-111 — D-16, dated 2026-12-07): the integrations registers (the store-order staging · the carrier shipments with the append-only milestone counts)
  | "analytics" // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): the BI registers (the schedule-delivery audit log over report_schedules × report_runs.delivery · the KPI snapshot trend export)
  | "governance" // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): the governance registers (the data-subject-request register export with the SLA aging · the fraud case queue summary)
  | "ai" // PHASE-064 (W-263 — T-15, dated 2026-12-18): the AI family's own registers (the tenant-admin review of the interactions · suggestions · cost over a period)
  | "growth" // PHASE-065 (W-274 — T-07, dated 2026-12-18): the growth family's own registers (the MRR/ARR revenue overview with the D-15 reconciliation tie · the churn/cohorts fold — the first PLATFORM-PLANE pair, D-14)
  | "ifrs"; // PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19): the IFRS compliance disclosure pack (the FIVE disclosure contracts over the ifrs module's own registers — related parties · provisions + ECL movements · impairment · going concern · the ECL matrix — all tenant-plane)

export type DataSourceModule =
  | "accounting"
  | "sales"
  | "purchasing"
  | "inventory"
  | "treasury"
  | "tax"
  | "partners"
  | "audit"
  | "identity"
  | "tenancy"
  | "reporting"
  | "pos" // PHASE-016: the pos module query surface (Z-report contracts)
  | "distribution" // PHASE-017: the distribution query surface (settlements/van/routes)
  | "manufacturing" // PHASE-018: the manufacturing query surface (production cost/genealogy/QC)
  | "crm" // PHASE-019: the CRM query surface (contract revenue schedule / time billing)
  | "fixed_assets" // PHASE-026: the fixed_assets query surface (asset register/schedule/movements)
  | "notes" // PHASE-027: the notes query surface (maturity calendar / aging / dishonored register)
  | "installments" // PHASE-027: the installments query surface (schedule / aging)
  | "budgeting" // PHASE-028: the budgeting query surface (budget vs actual / variance analysis)
  | "payroll" // PHASE-029: the payroll query surface (register / cost summary / EOS provision)
  | "communication" // PHASE-041: the communication query surface (the outbound delivery log)
  | "consolidation" // PHASE-034: the consolidation query surface (consolidated TB/IS/BS + eliminations log over the completed run's immutable snapshots)
  | "hr" // PHASE-045: the hr query surface (attendance register / leave balances / overtime summary)
  | "projects" // PHASE-048 (W-14 — T-17, dated 2026-11-22): the projects query surface — the W-9…W-12 engines (WBS rollup · budgets/actuals + INV-033 · EVM · change orders · contracting registers · field service) read verbatim by the four projects contracts
  | "quality" // PHASE-050 (W-30 — T-17, dated 2026-11-23): the quality module's own registers (NCR/CAPA/complaints/calibration) read verbatim by the four quality contracts
  | "trade" // PHASE-051 (W-40 — T-15, dated 2026-11-26): the trade module's own registers (the LCs · the declarations + lines · the B/Ls + events · the drawback claims) read verbatim by the four trade contracts
  | "workflow" // PHASE-052 (W-49 — T-14, dated 2026-11-28): the workflow module's own reads (the inbox's pointer-step APPROVAL query · the escalation plane's awaiting-steps + events) read verbatim by the two workflow contracts
  | "api_platform" // PHASE-055 (W-93 — D-16, dated 2026-12-06): the api-platform module's own ledger reads (the W-85 usage counters' windows · the W-88 delivery ledger's outcome register) read verbatim by the two platform contracts
  | "payments_integrations" // PHASE-056 (W-111 — D-16, dated 2026-12-07): the payments + integrations registers' own reads (the W-100 link register · the W-105 staging register · the W-108 carrier register — the credential columns never selected) read verbatim by the three W-111 contracts
  | "analytics" // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): the analytics module's own registers (report_schedules × report_runs.delivery · kpi_definitions × kpi_snapshots) read verbatim by the two W-128 contracts — the DATA-SLOT law, zero parallel computation
  | "governance" // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): the governance module's own registers (data_subject_requests — the SLA aging band folded at the DB's own clock · fraud_cases × fraud_rules — the rule briefs joined from the rules register's own labels; the evidence payloads never selected) read verbatim by the two W-148 contracts — the DATA-SLOT law, zero parallel computation
  | "platform_ops" // PHASE-059 (W-157 — T-05, dated 2026-12-10): the platform-ops module's own registers (tenant_quotas — the utilization bands folded in SQL at the DB's own clock · tenant_backup_jobs — the recorded-drill evidence: the drift record + the SQL-extracted restore/verify timings) read verbatim by the two W-157 contracts — the DATA-SLOT law, zero parallel computation
  | "localization" // PHASE-063 (W-237 — T-07, dated 2026-12-15): the localization module's own registers (season_packs — the W-236 seasonal register · season_demand_profiles — the 043 demand feed) read verbatim by the season-comparison contract with the same-kind LAG comparison folded inside the query — the DATA-SLOT law, zero parallel computation
  | "ai" // PHASE-064 (W-263 — T-15, dated 2026-12-18): the ai module's own registers (ai_interactions — the append-only audit ledger · ai_suggestions — the D-05 staged-suggestions register · ai_cost_ledgers — the append-only cost ledger) read verbatim by the activity-report contract with the per-(feature, period) cost folds inside the query — the DATA-SLOT law, zero parallel computation
  | "growth" // PHASE-065 (W-274 — T-07, dated 2026-12-18): the growth module's own platform-guarded definer folds (erp.growth_mrr_fold + erp.growth_churn_cohorts_fold + erp.growth_revenue_reconcile — the 0243 slots over subscription_invoices · subscriptions · tenants) read verbatim by the two growth contracts through the platform-scope UoW — the DATA-SLOT law, zero parallel computation
  | "ifrs_related_party" // PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19): the ifrs module's related-party register (related_party_relations — the IAS 24 typed relation graph) + the W-287 disclosure derivation's own feeds (the 054 TP extract's per-partner-year folds over the partner-stamped CONTROL lines + the partners module's standing partner_balances read model) read verbatim by the ifrs.related-party-disclosure contract — the DATA-SLOT law, zero parallel computation
  | "ifrs_provisions" // PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19): the ifrs module's IAS 37 registers (provisions + the append-only provision_movements fact ledger with the engine's journal links) walked tenant-wide by the ifrs.provision-movements contract BESIDE the EclService.movementSchedule feed (the COMPLETED ecl_runs' charge/release lines with the engine's own journal entry nos — the §2.10 linkage, never a second provisions ledger)
  | "ifrs_impairment" // PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19): the ifrs module's IAS 36 registers (impairment_tests — the append-only result-row ledger · cgus · assets) read verbatim by the ifrs.impairment-summary contract with the target briefs joined from the registers' own rows — the DATA-SLOT law, zero parallel computation
  | "ifrs_going_concern" // PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19): the ifrs module's IAS 1 register (going_concern_assessments — the structured period-close assessment with the indicator checklist · the management evaluation · the evidence attachments · the conclusion ladder · the D-16 disclosure draft) + the fiscal_periods brief read verbatim by the ifrs.going-concern contract
  | "ifrs_ecl" // PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19): the ifrs module's IFRS 9 registers (ecl_rates — the BR-113 evidenced-rate register · ecl_runs — the append-only run ledger with the matrix snapshots) + the D-13 SQL-side aging fold's own join surfaces (partner_subledger_entries · journal_entries · journal_lines · sales_invoices · credit_notes · treasury_allocations) read verbatim by the ifrs.ecl-matrix contract through the module's own previewMatrix/listRuns reads — never a second aging derivation
  | "ifrs_combinations" // PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20): the ifrs module's IFRS 3 registers (business_combinations headers with the consideration breakdown + ppa_allocations — the W-304 posting engine's own fold + the 0260 contingent fields with the IFRS 3.32 class + the 066 goodwill register's own gross landing + the consolidation entry's own journal) read verbatim by the ifrs.combination-note contract through the module's own CombinationService/ContingentConsiderationService/GoodwillService reads — the DATA-SLOT law, zero parallel computation
  | "ifrs_sbp" // PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20): the ifrs module's IFRS 2 registers (sbp_plans + sbp_grants with the engine's OWN journal links) read verbatim by the ifrs.sbp.expense contract through the module's own SbpService.listGrants/grantSchedule reads (the recognized/remaining slice split + the cash-settled liability fold) — the DATA-SLOT law, zero parallel computation
  | "ifrs_db_plans" // PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20): the ifrs module's IAS 19 registers (db_plans + actuarial_assumptions — the versioned sourced register + actuarial_runs — the append-only run history + the read-only payroll EOS feed) read verbatim by the ifrs.db-plan-position contract through the module's own DbPlansService.planPosition + ActuarialService.activeAssumption reads — the DATA-SLOT law, zero parallel computation
  | "ifrs_nci" // PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20): the ifrs module's IFRS 10 registers (group_entities — the 0264 §3 additive ownership columns over the 034 machinery's own membership + the W-304 partial-goodwill consistency probe over the 066 register + the 034 snapshot presentation split) read verbatim by the ifrs.nci.statement contract through the module's own NciService reads — the DATA-SLOT law, zero parallel computation
  | "ifrs_xbrl" // PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20): the ifrs module's XBRL registers (xbrl_mappings — the statement line → taxonomy concept register + xbrl_tagged_facts_runs — the append-only run ledger with the frozen validation reports) read verbatim by the ifrs.xbrl.validation contract through the module's own XbrlService.runBoard read — the DATA-SLOT law, zero parallel computation
  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): the accrual &
  // recurring-commerce family's three data-source modules (the window
  // 75 → 78 declared — the modules register at their own consecutive
  // slots 76…78): the allocation + balance folds, the recurring-billing
  // register, and the contract-balance/RPO derivation — all read
  // verbatim by the THREE 068 report contracts through the family's
  // own engines' services + stores (the DATA-SLOT law, zero parallel
  // computation).
  | "accounting_accrual" // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): the accounting module's accrual surface (allocation_schedules + allocation_schedule_lines — the W-320/W-321/W-323 engines' own registers and balance folds over the linked deferred/prepaid invoice lines) read verbatim by the accounting.deferred-prepaid-balances contract through the stateless DeferredBalancesService/PrepaidBalancesService folds — the DATA-SLOT law, zero parallel computation
  | "sales_recurring" // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): the sales module's recurring-commerce surface (recurring_invoice_templates + recurring_invoice_runs — the W-325 engine's own register and append-only runs ledger) read verbatim by the sales.recurring-billing-register contract through the store's own listTemplates/listRuns reads — the DATA-SLOT law, zero parallel computation
  | "contract_balances"; // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): the contract-balances derivation surface (allocation_schedules + allocation_schedule_lines — the obligation grids + service_contracts + contract_balances — the W-328 stamps register) read verbatim by the sales.rpo-disclosure contract through the module's own ContractBalancesService.rpo fold — the DATA-SLOT law, zero parallel computation

export interface DataSourceDecl {
  readonly module: DataSourceModule;
  readonly service: string;
  readonly tables: readonly string[];
  readonly purpose: Bilingual;
}

export interface MeasureDecl {
  readonly id: string;
  readonly kind: "sum" | "count" | "balance" | "derived";
  readonly source?: string;
  readonly rounding?: string;
}

export interface DrillTargetDecl {
  readonly from: string;
  readonly route: string;
  readonly label: Bilingual;
  /** Permission required at the hop (checked at link generation, §4). */
  readonly permission: string;
}

export interface AssertionDecl {
  readonly id: string;
  readonly invariant?: string;
  readonly check: string;
  readonly onFailure: "block-export";
  readonly message: Bilingual;
}

export type ExecutionClass = "inline" | "job";

/** Contract-level metadata (REPORT_CONTRACT §1) + the executable runner. */
export interface ReportContract {
  readonly id: string;
  readonly version: number;
  readonly title: Bilingual;
  readonly category: ReportCategory;
  readonly description: Bilingual;

  /**
   * PHASE-065 (W-274 — T-07, D-14, dated 2026-12-18): THE CONTRACT
   * PLANE MARKER — which session plane the contract's run path
   * executes on. "tenant" (the default — the 160 existing contracts'
   * own plane: the session-plane reporting controller, the run row
   * landing in the caller's own tenant register) or "platform" (the
   * first platform-plane pair: the growth revenue dashboards, driven
   * through the @PlatformScope console route with the operator's own
   * session permission set + the platformDriven exemption — the
   * platform.quota-usage precedent's class; the folds read the fleet
   * through the platform-scope definer projections, the run row
   * landing in the platform tenant's register). Optional at the
   * shape level — the kit's defineReport materializes the "tenant"
   * default — and boot-validated to exactly the two values.
   */
  readonly plane?: "tenant" | "platform";

  /** Zod schema for the run parameters (validated before execution). */
  readonly parameters: z.ZodType<ReportParams>;

  readonly scopeRules: {
    readonly tenant: true;
    readonly branches: "required" | "optional" | "fixed-all";
    readonly warehouses?: "optional" | "required";
    readonly costCenters?: "optional";
    readonly dateRange: "required" | "optional";
    readonly asOf: "required" | "optional" | "forbidden";
  };

  readonly requiredPermission: string;

  readonly currencyHandling: {
    readonly presentation: "base" | "document" | "both";
    readonly method: "posted-rates";
  };

  readonly dataSources: readonly DataSourceDecl[];

  readonly aggregation: {
    readonly groupBy: readonly string[];
    readonly measures: readonly MeasureDecl[];
    readonly sorting: readonly { by: string; dir: "asc" | "desc" }[];
    readonly zeroSuppression: "rows" | "none";
  };

  readonly totals: {
    readonly rowTotals: boolean;
    readonly grandTotals: "sum" | "balance-check" | "none";
    readonly subTotalsByGroup: boolean;
  };

  readonly drillTargets: readonly DrillTargetDecl[];

  readonly exportFormats: readonly ("pdf" | "xlsx" | "csv")[];
  readonly printTemplate?: "a4-report" | "a4-document";

  readonly localization: {
    readonly numerals: "western";
    readonly direction: "per-run-locale";
    readonly labels: "registry-bilingual";
  };

  readonly freshness: {
    readonly semantics: "as-of" | "current";
    readonly cacheTtlSeconds: number;
    readonly invalidationEvents: readonly string[];
  };

  readonly assertions: readonly AssertionDecl[];

  /** Inline vs pg-boss job (REPORTING_ARCHITECTURE §3). */
  readonly executionClass: ExecutionClass;

  /**
   * The executable derivation (ADR-0011: read-only through module-owned
   * authorized query services — never raw cross-module SQL). Returns the
   * result content; the run service wraps it into the stored envelope.
   */
  readonly run: (ctx: RunContext, params: ReportParams) => Promise<ReportContent>;
}

/** Normalized run parameters (REPORT_CONTRACT §1 required keys). */
export interface ReportParams {
  readonly dateFrom?: string;
  readonly dateTo?: string;
  readonly asOf?: string | null;
  readonly asOfDate?: string;
  readonly period?: string;
  readonly branchIds?: readonly string[] | null;
  readonly warehouseIds?: readonly string[] | null;
  readonly partnerId?: string;
  readonly partnerIds?: readonly string[];
  /** PHASE-017 (industry): the vehicle of `automotive.vehicle_service_history`. */
  readonly vehicleId?: string;
  /** PHASE-018 (industry): the batch of `manufacturing.batch_genealogy`. */
  readonly batchId?: string;
  /** PHASE-019 (industry): the contract of `services.contract_revenue_schedule`. */
  readonly contractId?: string;
  /** PHASE-019 (industry): the project of `services.time_billing_summary`. */
  readonly projectId?: string;
  /** PHASE-026 (fixed assets): the category of the asset-register/schedule filters. */
  readonly categoryId?: string;
  /** PHASE-026 (fixed assets): the custodian of the asset-register filter. */
  readonly custodianUserId?: string;
  /** PHASE-026 (fixed assets): the depreciation method filter (schedule). */
  readonly method?: string;
  /** PHASE-026 (fixed assets): the movement kind filter (movements). */
  readonly movementKind?: string;
  /** PHASE-026 (fixed assets): the projection fiscal period (schedule). */
  readonly fiscalPeriodId?: string;
  /** PHASE-029 (payroll): the run of `payroll.register`. */
  readonly runId?: string;
  /** PHASE-027 (notes): the issuing-bank filter of the maturity calendar. */
  readonly bank?: string;
  /** PHASE-027 (notes): the free-text reason filter of the dishonored register. */
  readonly reason?: string;
  /** PHASE-027 (installments): the plan of `installments.schedule`. */
  readonly planId?: string;
  /** PHASE-028 (budgeting): the explicit budget of the variance contracts
   * (defaults to the ACTIVE version of (fiscalYearId, scope)). */
  readonly budgetId?: string;
  /** PHASE-028 (budgeting): the scope filter when no explicit budgetId
   * (ACCOUNTS / COST_CENTERS / PROJECTS / BRANCHES). */
  readonly scope?: string;
  /** PHASE-028 (budgeting): the variance-analysis warning threshold (int
   * percent — the highlighting cutoff, default 100). */
  readonly thresholdPercent?: number;
  readonly customerId?: string;
  readonly supplierId?: string;
  readonly itemId?: string;
  readonly customerIds?: readonly string[];
  readonly supplierIds?: readonly string[];
  readonly repIds?: readonly string[] | null;
  readonly categoryIds?: readonly string[];
  readonly fiscalYearId?: string;
  readonly jurisdiction?: string;
  readonly currency?: "base" | "document";
  /** PHASE-053 (W-64 — T-15, dated 2026-12-04): the segment clause of the
   * segment P&L / the indirect cash-flow (dimensionCode+valueId together —
   * both absent = the consolidated book). */
  readonly dimensionCode?: string;
  readonly valueId?: string;
  /** PHASE-053 (W-64 — T-15, dated 2026-12-04): the dual-book clause
   * (absent = IFRS, the ruling (د) — the NULL tag IS the IFRS pillar). */
  readonly book?: "IFRS" | "ZAKAT";
  /** PHASE-053 (W-64 — T-15, dated 2026-12-04): the forecast document of
   * `treasury.cash-flow-forecast`. */
  readonly forecastId?: string;
  /** PHASE-063 (W-241 — T-11, D-09, dated 2026-12-15): the Yemen
   * worksheets' REQUIRED caller-supplied rate/threshold inputs — every
   * rate and the nisab threshold are caller inputs under the D-09
   * verification discipline (no defaults, never fabricated authority
   * rates; the contracts' zod schemas enforce REQUIRED at run time —
   * a missing or malformed input is the typed param refusal, never a
   * silent default). */
  readonly salesRatePct?: string;
  readonly purchaseRatePct?: string;
  readonly zakatRatePct?: string;
  readonly nisabAmount?: string;
  readonly locale: "ar" | "en";
  readonly grouping?: string;
  readonly zeroSuppression?: boolean;
  readonly includeOpening?: boolean;
  readonly comparative?: "none" | "prior-period" | "prior-year";
  readonly buckets?: readonly string[];
  /** Days-to-expiry bucket edges (industry expiry list; default 7/30/60). */
  readonly bucketDays?: readonly number[];
  readonly status?: string;
  readonly sourceType?: string;
  readonly exceptionType?: string;
  readonly noSaleDays?: number;
  readonly varianceThreshold?: string;
  readonly countSessionId?: string;
  readonly serial?: string;
  readonly direction?: "sales" | "purchases" | "RECEIVED" | "ISSUED";
  readonly role?: "CUSTOMER" | "SUPPLIER";
  readonly dimension?: string;
  readonly action?: string;
  readonly onlyNegative?: boolean;
  readonly openOnly?: boolean;
  readonly accountId?: string;
  readonly accountIds?: readonly string[];
  readonly costCenterId?: string;
  readonly cashAccountId?: string;
  readonly userId?: string;
  readonly reportKey?: string;
  readonly runStatus?: string;
  readonly entryType?: string;
  readonly matchResult?: string;
  /** PHASE-038 (sourcing): the RFQ of `purchasing.rfq-award-matrix`. */
  readonly rfqId?: string;
  /** PHASE-045 (hr): the employee filter of the three hr registers. */
  readonly employeeId?: string;
  /** PHASE-045 (hr): the leave type of `hr.leave-balances`. */
  readonly leaveTypeId?: string;
  /** PHASE-045 (hr): the balance year of `hr.leave-balances`. */
  readonly year?: number;
  /** PHASE-045 (hr): the overtime tier filter of `hr.overtime-summary`. */
  readonly tier?: "WEEKDAY" | "WEEKEND" | "HOLIDAY";
  /** PHASE-045 (hr): the exceptions-only filter of `hr.attendance-register`. */
  readonly exceptionsOnly?: boolean;
  /** PHASE-047 (hr, W-6): the cycle of `hr.performance-cycle-results`. */
  readonly cycleId?: string;
  /** PHASE-047 (hr, W-6): the vacancy filter of `hr.recruitment-pipeline`. */
  readonly vacancyId?: string;
  /** PHASE-047 (hr, W-6): the program filter of `hr.training-completions`. */
  readonly programId?: string;
  /** PHASE-047 (hr, W-6): the expiry window of `hr.document-expiry`
   * (days ahead of today; the default is 30). */
  readonly daysAhead?: number;
  /** PHASE-047 (hr, W-6): the document kind filter of
   * `hr.document-expiry` (PASSPORT/IQAMA/VISA/CONTRACT/CERTIFICATE/
   * OTHER — the HR-10 vocabulary). */
  readonly kind?: string;
  /** PHASE-065 (W-275 — T-08): the adoption window of
   * `growth.feature-adoption` (ISO dates, from ≤ to — the 0244 fold
   * reads the half-open [from, to+1) UTC window over occurred_at,
   * the to-day covered in full). */
  readonly from?: string;
  readonly to?: string;
  /** PHASE-065 (W-275 — T-08): the board bound of
   * `growth.customer-health` (the W-273 board's own honest LIMIT —
   * int 1..200 at the contract's zod, the default 200). */
  readonly limit?: number;
  [key: string]: unknown;
}

/** Effective execution context (scope intersection applied, §3–§5). */
export interface RunContext {
  readonly tenantId: string;
  readonly userId: string | null;
  /** Effective branch scope AFTER intersection with grants (null = all). */
  readonly effectiveBranchIds: readonly string[] | null;
  readonly baseCurrency: string;
  readonly permissions: ReadonlySet<string>;
  readonly correlationId?: string;
  /**
   * PHASE-059 (W-157 — T-05, D-05): the platform console's own evidence
   * export marker — true when the run is the OPERATOR's act (the
   * platform.*-keyed reports driven through the console's export route):
   * the report-run quota seam exempts platform-driven runs (the operator
   * plane is never blocked by the tenant's budget and never consumes
   * it — the quota is the TENANT's own usage axis). Never set by the
   * session-plane reporting controller.
   */
  readonly platformDriven?: boolean;
}

/** Result content produced by a contract's run() (envelope minus chrome). */
export interface ReportContent {
  readonly columns: readonly ReportColumn[];
  readonly groups: readonly ReportGroup[];
  readonly rows: readonly ReportRow[];
  readonly totals: readonly ReportTotal[];
  /** Assertion results (executable checks — REPORT_RECONCILIATION §1). */
  readonly assertionResults: readonly AssertionResult[];
  /** Optional statement-level notes (e.g. the CF indirect-method limitation). */
  readonly notes?: readonly Bilingual[];
}

export interface ReportColumn {
  readonly id: string;
  readonly label: Bilingual;
  readonly type: "text" | "money" | "qty" | "date" | "status" | "link";
  readonly numeric?: boolean;
  readonly widthHint?: number;
}

export interface ReportGroup {
  readonly key: string;
  readonly label: Bilingual;
  readonly subtotal?: Record<string, string>;
}

export interface ReportRow {
  readonly key: string;
  readonly values: Record<string, string | number | null>;
  readonly groupKey?: string;
  readonly drillLinks?: readonly DrillLink[];
}

export interface DrillLink {
  readonly label: Bilingual;
  readonly route: string;
}

export interface ReportTotal {
  readonly id: string;
  readonly label: Bilingual;
  readonly amount: string;
  readonly kind: "sum" | "check";
}

export interface AssertionResult {
  readonly id: string;
  readonly status: "PASS" | "FAIL";
  readonly detail?: Bilingual;
  /** The exact compared values (persisted for audit review, §1.5). */
  readonly compared?: { readonly left: string; readonly right: string };
}

/** The stored runtime result envelope (REPORT_CONTRACT §2, normative). */
export interface ReportResult {
  readonly reportId: string;
  readonly contractVersion: number;
  readonly runId: string;
  readonly paramsEcho: Record<string, unknown>;
  readonly columns: readonly ReportColumn[];
  readonly groups: readonly ReportGroup[];
  readonly rows: readonly ReportRow[];
  readonly totals: readonly ReportTotal[];
  readonly assertions: readonly AssertionResult[];
  readonly freshness: {
    readonly computedAt: string;
    readonly asOf?: string | null;
    readonly cacheState: "fresh" | "stale" | "recomputed";
  };
  readonly formatting: {
    readonly baseCurrency: string;
    readonly numerals: "western";
    readonly locale: "ar" | "en";
  };
  readonly notes?: readonly Bilingual[];
}

/** Registry snapshot row (navigation + command menu, §2). */
export interface RegistrySnapshotRow {
  readonly id: string;
  readonly title: Bilingual;
  readonly category: ReportCategory;
  readonly requiredPermission: string;
  readonly version: number;
  readonly executionClass: ExecutionClass;
  readonly exportFormats: readonly string[];
  readonly semantics: "as-of" | "current";
}
