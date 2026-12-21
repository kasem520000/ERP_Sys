import { z } from "zod";

import type {
  ReportContract,
  RegistrySnapshotRow,
  ReportCategory,
  DataSourceModule,
} from "../application/contract";
import { ContractValidationError } from "../domain/reporting-errors";

/**
 * PHASE-013 T2 · the code-defined report-contract registry
 * (REPORTING_ARCHITECTURE §2): every contract is a TypeScript module
 * validated at boot against the REPORT_CONTRACT schema — a malformed
 * contract fails startup. Unique id + monotonic version; the snapshot
 * (id, bilingual title, category, permission) drives report navigation
 * and the command menu: a report without a registry entry is invisible
 * by construction.
 */

// ---------------------------------------------------------------------------
// Boot-validation schema (REPORT_CONTRACT §1). `parameters` and `run` are
// validated structurally (a zod schema instance / a function) — the deep
// behavioral checks (provenance, permission existence, phase readiness)
// are cross-checks below.
// ---------------------------------------------------------------------------

const bilingualSchema = z.object({
  ar: z.string().min(1),
  en: z.string().min(1),
});

const CATEGORIES: readonly ReportCategory[] = [
  "financial",
  "ar-ap",
  "sales",
  "purchasing",
  "inventory",
  "treasury",
  "tax",
  "platform",
  "industry",
  "hr", // PHASE-045: the workforce registers (attendance / leave balances / overtime)
  "projects", // PHASE-048 (W-14 — T-17, dated 2026-11-22): the projects plane (WBS/EVM/contracting/field service)
  "quality", // PHASE-050 (W-30 — T-17, dated 2026-11-23): the QMS registers (NCR/CAPA/calibration/complaints)
  "trade", // PHASE-051 (W-40 — T-15, dated 2026-11-26): the foreign-trade registers (LC/customs/shipments/drawback)
  "workflow", // PHASE-052 (W-49 — T-14, dated 2026-11-28): the workflow registers (the pending approvals at the tenant's breadth · the SLA aging + the escalation events)
  "billing", // PHASE-056 (W-111 — D-16, dated 2026-12-07): the billing registers (the payment-links register with the ingestion-ledger counts)
  "integrations", // PHASE-056 (W-111 — D-16, dated 2026-12-07): the integrations registers (the store-order staging · the carrier shipments with the append-only milestone counts)
  "analytics", // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): the BI registers (the schedule-delivery audit log · the KPI snapshot trend export)
  "governance", // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): the governance registers (the DSR register export with the SLA aging · the fraud case queue summary)
  "ai", // PHASE-064 (W-263 — T-15, dated 2026-12-18): the AI family's own registers (the tenant-admin review of the interactions · suggestions · cost over a period — the 058 governance category precedent's own shape)
  "growth", // PHASE-065 (W-274 — T-07, dated 2026-12-18): the growth family's own registers (the MRR/ARR revenue overview with the D-15 reconciliation tie · the churn/cohorts fold — the first PLATFORM-PLANE pair, D-14: the category's rows render on the platform console, never the tenant analytics area; PHASE-065 [W-275 — T-08, dated 2026-12-18]: the adoption pair joins — the feature-adoption fold over the usage_events telemetry register + the W-273 advisory health board read, the same platform plane)
  "ifrs", // PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19): the IFRS compliance disclosure pack — the FIVE disclosure contracts over the ifrs module's own registers (the related-party disclosure · the provision movements with the ECL lines · the impairment summary · the going-concern assessment · the ECL matrix), ALL tenant-plane (the D-11 letter: the plane marker law — no platform row in the family)
];

const SOURCE_MODULES: readonly DataSourceModule[] = [
  "accounting",
  "sales",
  "purchasing",
  "inventory",
  "treasury",
  "tax",
  "partners",
  "audit",
  "identity",
  "tenancy",
  "reporting",
  "pos", // PHASE-016: the pos module query surface (Z-report contracts)
  "distribution", // PHASE-017: the distribution query surface (settlements/van stock/routes)
  "manufacturing", // PHASE-018: the manufacturing query surface (production cost/genealogy/QC)
  "crm", // PHASE-019: the CRM query surface (contract revenue schedule / time billing)
  "fixed_assets", // PHASE-026: the fixed_assets query surface (asset register/schedule/movements)
  "notes", // PHASE-027: the notes query surface (maturity calendar / aging / dishonored register)
  "installments", // PHASE-027: the installments query surface (schedule / aging)
  "budgeting", // PHASE-028: the budgeting query surface (budget vs actual / variance analysis)
  "payroll", // PHASE-029: the payroll query surface (register / cost summary / EOS provision)
  "consolidation", // PHASE-034: the consolidation query surface (consolidated TB/IS/BS + eliminations log over the completed run's immutable snapshots)
  "communication", // PHASE-041: the communication query surface (the outbound delivery log)
  "hr", // PHASE-045: the hr query surface (attendance register / leave balances / overtime summary)
  "projects", // PHASE-048 (W-14 — T-17, dated 2026-11-22): the projects query surface (the W-9…W-12 engines the four projects contracts read verbatim — WBS rollup · budgets/actuals · EVM · change orders · contracting · field service)
  "quality", // PHASE-050 (W-30 — T-17, dated 2026-11-23): the quality query surface (the quality module's own registers the four quality contracts read verbatim — NCR · CAPA · calibration due · complaints)
  "trade", // PHASE-051 (W-40 — T-15, dated 2026-11-26): the trade query surface (the trade module's own registers the four trade contracts read verbatim — the LCs · the declarations + lines · the B/Ls + events · the drawback claims)
  "workflow", // PHASE-052 (W-49 — T-14, dated 2026-11-28): the workflow query surface (the workflow module's own reads the two workflow contracts read verbatim — the inbox's pointer-step APPROVAL query · the escalation plane's awaiting-steps + events)
  "api_platform", // PHASE-055 (W-93 — D-16, dated 2026-12-06): the api-platform ledger reads (the usage counters' windows · the webhook delivery outcomes — the surfaces the two platform contracts read verbatim)
  "payments_integrations", // PHASE-056 (W-111 — D-16, dated 2026-12-07): the payments + integrations register reads (the link register + the staging register + the carrier register — the surfaces the three W-111 contracts read verbatim; the credential columns never selected)
  "analytics", // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): the analytics registers' own reads (report_schedules × report_runs.delivery — the F-7 closure's evidence ledger · kpi_definitions × kpi_snapshots — the materialized trend values; the surfaces the two W-128 contracts read verbatim)
  "governance", // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): the governance registers' own reads (data_subject_requests — the SLA aging band folded at the DB's own clock · fraud_cases × fraud_rules — the rule briefs joined from the rules register's own labels; the evidence payloads never selected — the surfaces the two W-148 contracts read verbatim)
  "platform_ops", // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): the platform-ops registers' own reads (tenant_quotas — the utilization bands folded in SQL at the DB's own clock · tenant_backup_jobs — the recorded-drill evidence with the drift record + the SQL-extracted restore/verify timings; the surfaces the two W-157 contracts read verbatim)
  "localization", // PHASE-063 (W-237 — T-07, dated 2026-12-15): the localization registers' own reads (season_packs — the W-236 seasonal register with the budget-template lines + the Gregorian windows · season_demand_profiles — the 043 demand feed's per-(pack,item) uplift register; the surfaces the season-comparison contract reads verbatim with the same-kind LAG comparison folded inside the query)
  "ai", // PHASE-064 (W-263 — T-15, dated 2026-12-18): the ai module's own registers (ai_interactions — the append-only audit ledger of every model call · ai_suggestions — the D-05 staged-suggestions register · ai_cost_ledgers — the append-only cost ledger; the surfaces the activity-report contract reads verbatim with the per-(feature, period) cost folds inside the query)
  "growth", // PHASE-065 (W-274 — T-07, dated 2026-12-18): the growth module's own platform-guarded definer folds (erp.growth_mrr_fold — the MRR/ARR fold over subscription_invoices · erp.growth_churn_cohorts_fold — the churn + cohorts fold over subscriptions × tenants · erp.growth_revenue_reconcile — the D-15 line-by-line reconciliation; the 0243 slots the module's platform plane reads through the platform-scope UoW — the D-04 law; PHASE-065 [W-275 — T-08, dated 2026-12-18]: the module's plane widens over erp.growth_feature_adoption_fold — the 0244 adoption fold over usage_events — + the W-273 health board's own read over customer_health_scores, the same platform-scope class)
  "ifrs_related_party", // PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19): the ifrs module's related-party surface (related_party_relations — the IAS 24 typed relation graph + the 054 TP extract's per-partner-year folds over the partner-stamped CONTROL lines + the standing partner_balances read model) read verbatim by the ifrs.related-party-disclosure contract through the module's own RelatedPartyService.disclosure derivation — the DATA-SLOT law, zero parallel computation
  "ifrs_provisions", // PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19): the ifrs module's IAS 37 surface (provisions + the append-only provision_movements fact ledger with the engine's journal links, walked tenant-wide with the register's own briefs) BESIDE the EclService.movementSchedule feed (the COMPLETED ecl_runs' charge/release lines with the engine's own journal entry nos — the §2.10 linkage, never a second provisions ledger) — the ifrs.provision-movements contract's own surfaces
  "ifrs_impairment", // PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19): the ifrs module's IAS 36 surface (impairment_tests — the append-only result-row ledger read through the module's own ImpairmentService.listTests · the cgus + assets target briefs joined from the registers' own rows) — the ifrs.impairment-summary contract's own surface
  "ifrs_going_concern", // PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19): the ifrs module's IAS 1 surface (going_concern_assessments — the structured period-close assessment read through the module's own GoingConcernService.listAssessments + the fiscal_periods brief joined from the register's own row) — the ifrs.going-concern contract's own surface
  "ifrs_ecl", // PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19): the ifrs module's IFRS 9 surface (ecl_rates — the BR-113 evidenced-rate register + ecl_runs — the append-only run ledger with the matrix snapshots, both read through the module's own EclService.previewMatrix/listRuns/movementSchedule reads over the D-13 SQL-side aging fold) — the ifrs.ecl-matrix contract's own surface, never a second aging derivation
  "ifrs_combinations", // PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20): the ifrs module's IFRS 3 surface (business_combinations — the header register with the consideration breakdown + ppa_allocations — the W-304 posting engine's own fold + the 0260 contingent fields with the IFRS 3.32 class + the 066 goodwill register's gross landing + the consolidation entry's own journal entry) read verbatim by the ifrs.combination-note contract through the module's own CombinationService.worksheet + ContingentConsiderationService + GoodwillService reads — the DATA-SLOT law, zero parallel computation
  "ifrs_sbp", // PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20): the ifrs module's IFRS 2 surface (sbp_plans + sbp_grants with the engine's OWN journal links — the grants board with the posted-slice progress fold + the per-grant schedule's recognized/remaining split + the cash-settled liability fold) read verbatim by the ifrs.sbp.expense contract through the module's own SbpService.listGrants/grantSchedule reads — the DATA-SLOT law, zero parallel computation
  "ifrs_db_plans", // PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20): the ifrs module's IAS 19 surface (db_plans + actuarial_assumptions — the versioned sourced register's own ACTIVE read + actuarial_runs — the append-only run history + the read-only payroll EOS feed [D-16 — the feed, never a duplication]) read verbatim by the ifrs.db-plan-position contract through the module's own DbPlansService.planPosition + ActuarialService.activeAssumption reads — the DATA-SLOT law, zero parallel computation
  "ifrs_nci", // PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20): the ifrs module's IFRS 10 surface (group_entities — the 0264 §3 additive ownership columns over the 034 machinery's own membership, the honest NULLs rendering + the W-304 partial-goodwill consistency probe over the 066 register + the 034 snapshot presentation split) read verbatim by the ifrs.nci.statement contract through the module's own NciService.ownershipBoard/goodwillConsistencyBoard/consolidatedSplit reads — the DATA-SLOT law, zero parallel computation
  "ifrs_xbrl", // PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20): the ifrs module's XBRL surface (xbrl_mappings — the statement line → taxonomy concept register + xbrl_tagged_facts_runs — the append-only run ledger with the frozen validation reports and the 0264 §2 export-gate status) read verbatim by the ifrs.xbrl.validation contract through the module's own XbrlService.runBoard read — the DATA-SLOT law, zero parallel computation
  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): the accrual &
  // recurring-commerce family's three data-source modules — the window
  // 75 → 78 declared per the master plan §1 D-11's own number "the
  // window 75 → 78", the modules registering at their own consecutive
  // slots 76…78 (ALL PIN SITES TOGETHER at the wave — the W-189 law).
  "accounting_accrual", // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): the accounting module's accrual surface (allocation_schedules + allocation_schedule_lines — the W-320/W-321/W-323 engines' own registers and the linked deferred/prepaid invoice lines) read verbatim by the accounting.deferred-prepaid-balances contract through the stateless balance folds — the first of the three 068 registration slots (76).
  "sales_recurring", // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): the sales module's recurring-commerce surface (recurring_invoice_templates + recurring_invoice_runs — the W-325 engine's own register and append-only runs ledger) read verbatim by the sales.recurring-billing-register contract through the store's own listTemplates/listRuns reads — the second of the three 068 registration slots (77).
  "contract_balances", // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): the contract-balances derivation surface (the obligation grids over allocation_schedules + allocation_schedule_lines + service_contracts + contract_balances — the W-328 stamps register) read verbatim by the sales.rpo-disclosure contract through the module's own rpo fold — the third of the three 068 registration slots (78); the window's own head 78 per the master plan §1 D-11's own letter "the window 75 → 78".
];

const dataSourceSchema = z.object({
  module: z.enum(SOURCE_MODULES as [DataSourceModule, ...DataSourceModule[]]),
  service: z.string().min(1),
  tables: z.array(z.string().min(1)).min(1),
  purpose: bilingualSchema,
});

/**
 * Report keys: '<domain>.<subject>' in kebab-case (the core catalog,
 * REPORT_CATALOG §1) or snake_case (the industry catalog keys the template
 * manifests pin verbatim — `retail.imei_register`, industries/reports
 * §Catalog; PHASE-015). One separator style per segment run; the domain
 * and subject shapes are otherwise identical. PHASE-067 (W-312 — T-11,
 * D-14, dated 2026-12-20): the one-dot law WIDENS to the optional dotted
 * middle segment — '<domain>.<sub>.<subject>', at most two dots — because
 * the master plan §2 W-312 row's own report-key letters name
 * `ifrs.sbp.expense` · `ifrs.nci.statement` · `ifrs.xbrl.validation`
 * (the dotted sub-domain subject, the standard's own name preserved;
 * hyphenating it would blur IFRS 2/IFRS 10/XBRL's own terms). The
 * DECLARED widening at the wave, never a silent drift — the 169 standing
 * one-dot keys unchanged; the catch itself came from the [6a] re-anchor
 * meta-tests' boot validation refusing the three two-dot ids before any
 * spec-side run, fixed at the law itself (the W-189 all-pin-sites law
 * held: every authored pin, catalog row, and DB-spec assertion keeps the
 * master plan's own letters verbatim).
 */
const REPORT_KEY_PATTERN =
  /^[a-z0-9]+([_-][a-z0-9]+)*(\.[a-z0-9]+([_-][a-z0-9]+)*){1,2}$/;

const contractShapeSchema = z.object({
  id: z.string().regex(
    REPORT_KEY_PATTERN,
    "kebab- or snake-case '<domain>.<subject>' (optional dotted '<domain>.<sub>.<subject>')",
  ),
  version: z.number().int().min(1),
  title: bilingualSchema,
  category: z.enum(CATEGORIES as [ReportCategory, ...ReportCategory[]]),
  description: bilingualSchema,
  // PHASE-065 (W-274 — T-07, D-14, dated 2026-12-18): THE CONTRACT
  // PLANE MARKER — optional, exactly the two values ("tenant" the
  // implicit default the kit's defineReport materializes — the 160
  // existing contracts' own plane, unchanged; "platform" the first
  // platform-plane pair: the growth revenue dashboards driven through
  // the @PlatformScope console route). Boot-validated: any other value
  // fails startup (the meta-test pins the refusal).
  plane: z.enum(["tenant", "platform"]).optional(),
  parameters: z.custom<z.ZodType>((value) => value instanceof z.ZodType, {
    message: "parameters must be a zod schema",
  }),
  scopeRules: z.object({
    tenant: z.literal(true),
    branches: z.enum(["required", "optional", "fixed-all"]),
    warehouses: z.enum(["optional", "required"]).optional(),
    costCenters: z.enum(["optional"]).optional(),
    dateRange: z.enum(["required", "optional"]),
    asOf: z.enum(["required", "optional", "forbidden"]),
  }),
  requiredPermission: z.string().min(1),
  currencyHandling: z.object({
    presentation: z.enum(["base", "document", "both"]),
    method: z.literal("posted-rates"),
  }),
  dataSources: z.array(dataSourceSchema).min(1),
  aggregation: z.object({
    groupBy: z.array(z.string()),
    measures: z
      .array(
        z.object({
          id: z.string().min(1),
          kind: z.enum(["sum", "count", "balance", "derived"]),
          source: z.string().optional(),
          rounding: z.string().optional(),
        }),
      )
      .min(1),
    sorting: z.array(
      z.object({ by: z.string(), dir: z.enum(["asc", "desc"]) }),
    ),
    zeroSuppression: z.enum(["rows", "none"]),
  }),
  totals: z.object({
    rowTotals: z.boolean(),
    grandTotals: z.enum(["sum", "balance-check", "none"]),
    subTotalsByGroup: z.boolean(),
  }),
  drillTargets: z.array(
    z.object({
      from: z.string().min(1),
      route: z.string().min(1),
      label: bilingualSchema,
      permission: z.string().min(1),
    }),
  ),
  exportFormats: z
    .array(z.enum(["pdf", "xlsx", "csv"]))
    .min(1)
    .refine((formats) => new Set(formats).size === formats.length, {
      message: "duplicate export format",
    }),
  printTemplate: z.enum(["a4-report", "a4-document"]).optional(),
  localization: z.object({
    numerals: z.literal("western"),
    direction: z.literal("per-run-locale"),
    labels: z.literal("registry-bilingual"),
  }),
  freshness: z.object({
    semantics: z.enum(["as-of", "current"]),
    cacheTtlSeconds: z.number().int().min(0),
    invalidationEvents: z.array(z.string()),
  }),
  assertions: z.array(
    z.object({
      id: z.string().min(1),
      invariant: z.string().optional(),
      check: z.string().min(1),
      onFailure: z.literal("block-export"),
      message: bilingualSchema,
    }),
  ),
  executionClass: z.enum(["inline", "job"]),
  run: z.custom<(ctx: never, params: never) => Promise<unknown>>(
    (value) => typeof value === "function",
    { message: "run must be the executable derivation" },
  ),
});

/**
 * Data-readiness matrix (REPORT_CATALOG §13): the module → phase that made
 * its query services real. The registry refuses a contract whose declared
 * dataSources belong to a phase beyond PHASE-013's registration window
 * (phases 003–012 delivered; 013 = this engine; later phases = refused).
 */
const MODULE_DATA_PHASE: Readonly<Record<DataSourceModule, number>> = Object.freeze({
  accounting: 7,
  sales: 12,
  purchasing: 11,
  inventory: 10,
  treasury: 8,
  tax: 9,
  partners: 6,
  audit: 3,
  identity: 3,
  tenancy: 4,
  reporting: 13,
  pos: 61, // PHASE-061 (W-195 — T-03, dated 2026-12-13): the loyalty registers join the pos
  // query surface (the 0212 loyalty_programs/loyalty_accounts/loyalty_transactions —
  // the W-195 pos.loyalty-activity contract reads them verbatim); the module's
  // 016 surface (by-terminal/by-hour/shift tie) stands unchanged — the
  // DECLARED widening is the 061 registration phase of the loyalty contract
  // per the master plan §0b's own letter, never a silent count drift.
  distribution: 17, // PHASE-017: routes/visits/vans/settlements query surfaces
  manufacturing: 18, // PHASE-018: production cost / batch genealogy / QC query surfaces
  crm: 19, // PHASE-019: contract revenue schedule / time billing query surfaces
  fixed_assets: 26, // PHASE-026: asset register / depreciation schedule / movements query surfaces
  notes: 27, // PHASE-027: maturity calendar / aging / dishonored register query surfaces
  installments: 27, // PHASE-027: installment schedule / aging query surfaces
  budgeting: 28, // PHASE-028: budget vs actual / variance analysis query surfaces
  payroll: 29, // PHASE-029: register / cost-summary / eos-provision query surfaces
  consolidation: 34, // PHASE-034: consolidated TB/IS/BS + eliminations log over the completed run's immutable snapshots
  communication: 41, // PHASE-041: the outbound delivery log over the send ledger
  hr: 45, // PHASE-045: attendance register / leave balances / overtime summary query surfaces
  projects: 48, // PHASE-048 (W-14 — T-17, dated 2026-11-22): the projects engines (WBS rollup · budgets/actuals + INV-033 · EVM · change orders · contracting registers · field service — the query surfaces the four projects contracts read)
  quality: 50, // PHASE-050 (W-30 — T-17, dated 2026-11-23): the quality module's own registers (NCR/CAPA/complaints/calibration — the query surfaces the four quality contracts read verbatim)
  trade: 51, // PHASE-051 (W-40 — T-15, dated 2026-11-26): the trade module's own registers (the LCs · the declarations + lines · the B/Ls + events · the drawback claims — the query surfaces the four trade contracts read verbatim)
  workflow: 52, // PHASE-052 (W-49 — T-14, dated 2026-11-28): the workflow module's own reads (the inbox's pointer-step APPROVAL query · the escalation plane's awaiting-steps + events — the query surfaces the two workflow contracts read verbatim)
  api_platform: 55, // PHASE-055 (W-93 — D-16, dated 2026-12-06): the api-platform module's own ledger reads (the W-85 usage counters' windows · the W-88 delivery ledger's outcome register — the query surfaces the two platform contracts read verbatim)
  payments_integrations: 56, // PHASE-056 (W-111 — D-16, dated 2026-12-07): the payments + integrations registers' own reads (the W-100 link register + the W-105 staging register + the W-108 carrier register — the query surfaces the three W-111 contracts read verbatim; the credential columns never selected)
  analytics: 57, // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): the analytics module's own registers (report_schedules × report_runs.delivery — the F-7 evidence ledger the W-120 sweep writes · kpi_definitions × kpi_snapshots — the W-119 engine's materialized values; the query surfaces the two W-128 contracts read verbatim)
  governance: 58, // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): the governance module's own registers (data_subject_requests — the DSR register the W-140 intake/verification/fulfillment ladder writes · fraud_cases × fraud_rules — the W-143 engine's own case queue + rules register; the query surfaces the two W-148 contracts read verbatim — the evidence payloads never selected)
  platform_ops: 59, // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): the platform-ops module's own registers (tenant_quotas — the quota register the W-157 engine/seams/sweep writes · tenant_backup_jobs — the backup + recorded-drill register the W-154/W-156 machinery writes; the query surfaces the two W-157 contracts read verbatim)
  localization: 62, // PHASE-063 (W-237 — T-07, dated 2026-12-15): the localization
  // module's own registers (season_packs + season_demand_profiles — the 0229
  // slots the W-236 service writes) read verbatim by the season-comparison
  // contract; the module's data phase is the master plan §0b's own declared
  // data-source-module registration slot — the window 61 → 62 declared at
  // T-07's wave per the plan's own letter (the 060/061 widening precedent:
  // the declared registration phase, never a silent count drift).
  ai: 63, // PHASE-064 (W-263 — T-15, dated 2026-12-18): the ai module's own
  // registers (ai_interactions + ai_suggestions + ai_cost_ledgers — the
  // 0233 slots the module's services write) read verbatim by the
  // activity-report contract; the module's data phase is the master plan
  // §0b's own declared data-source-module registration slot — the window
  // 62 → 63 declared at T-15's wave per the plan's own letter (the
  // 060/061/063 widening precedent: the declared registration phase,
  // never a silent count drift).
  growth: 65, // PHASE-065 (W-274 — T-07, dated 2026-12-18): the growth
  // module's own platform-guarded definer folds (erp.growth_mrr_fold +
  // erp.growth_churn_cohorts_fold + erp.growth_revenue_reconcile — the
  // 0243 slots the module's platform plane reads through the
  // platform-scope UoW over subscription_invoices · subscriptions ·
  // tenants) read verbatim by the two growth contracts; the module's
  // data phase is the master plan §0b's own declared data-source-module
  // registration slot — the window 63 → 65 declared at T-07's wave per
  // the plan's own letter "the window 63 → 65" (the 060/061/063/064
  // widening precedent: the declared registration phase, never a
  // silent count drift; the +2 skip past 64 is the plan's own numbering
  // — 064's ai module registered at 63, the growth window widened
  // straight to the phase's own number 65).
  ifrs_related_party: 66, // PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19):
  // the ifrs module's related-party surface (related_party_relations —
  // the IAS 24 typed relation graph + the 054 TP extract's per-partner-
  // year folds + the standing partner_balances read model) read verbatim by
  // the ifrs.related-party-disclosure contract through the module's own
  // RelatedPartyService.disclosure derivation; the module's data phase is
  // the master plan §0b's own declared data-source-module registration slot
  // — the window 65 → 70 declared at T-09's wave per the plan's own letter
  // "the window 65 → 70" (the five ifrs disclosure surfaces register at
  // their own consecutive slots 66…70, the 060/063/064 widening precedent:
  // the declared registration phase, never a silent count drift).
  ifrs_provisions: 67, // PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19): the
  // ifrs module's IAS 37 surface (provisions + the append-only
  // provision_movements fact ledger walked tenant-wide BESIDE the
  // EclService.movementSchedule feed — the §2.10 linkage, never a second
  // provisions ledger) read verbatim by the ifrs.provision-movements
  // contract; the second of the five ifrs disclosure registration slots.
  ifrs_impairment: 68, // PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19): the
  // ifrs module's IAS 36 surface (impairment_tests — the append-only
  // result-row ledger read through the module's own ImpairmentService
  // + the cgus/assets target briefs joined from the registers' own rows)
  // read verbatim by the ifrs.impairment-summary contract; the third of
  // the five ifrs disclosure registration slots.
  ifrs_going_concern: 69, // PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19):
  // the ifrs module's IAS 1 surface (going_concern_assessments — the
  // structured period-close assessment read through the module's own
  // GoingConcernService.listAssessments + the fiscal_periods brief joined
  // from the register's own row) read verbatim by the ifrs.going-concern
  // contract; the fourth of the five ifrs disclosure registration slots.
  ifrs_ecl: 70, // PHASE-066 (W-295 — T-09, D-11, dated 2026-12-19): the ifrs
  // module's IFRS 9 surface (ecl_rates — the BR-113 evidenced-rate register
  // + ecl_runs — the append-only run ledger with the matrix snapshots, both
  // read through the module's own EclService.previewMatrix/listRuns reads
  // over the D-13 SQL-side aging fold) read verbatim by the ifrs.ecl-matrix
  // contract; the fifth of the five ifrs disclosure registration slots —
  // the window's own head 70 per the master plan §0b's own letter "the
  // window 65 → 70".
  ifrs_combinations: 71, // PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20):
  // the ifrs module's IFRS 3 surface (business_combinations headers + the
  // ppa_allocations fold + the 0260 contingent fields + the 066 goodwill
  // register's gross landing + the consolidation entry's own journal)
  // read verbatim by the ifrs.combination-note contract through the
  // module's own CombinationService.worksheet/ContingentConsiderationService/
  // GoodwillService reads; the first of the five 067 ownership disclosure
  // registration slots — the window 70 → 75 declared at T-11's wave per
  // the master plan §0b's own letter "the window 70 → 75" (the 060/063/
  // 064/065/066 widening precedent: the declared registration phase,
  // never a silent count drift).
  ifrs_sbp: 72, // PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20): the
  // ifrs module's IFRS 2 surface (sbp_plans + sbp_grants with the engine's
  // OWN journal links — the grants board + the per-grant schedule's
  // recognized/remaining split + the cash-settled liability fold) read
  // verbatim by the ifrs.sbp.expense contract; the second of the five
  // 067 ownership disclosure registration slots.
  ifrs_db_plans: 73, // PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20): the
  // ifrs module's IAS 19 surface (db_plans + the versioned actuarial
  // assumptions register's own ACTIVE read + the append-only run history
  // + the read-only payroll EOS feed [D-16]) read verbatim by the
  // ifrs.db-plan-position contract through the module's own
  // DbPlansService.planPosition computation; the third of the five 067
  // ownership disclosure registration slots.
  ifrs_nci: 74, // PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20): the
  // ifrs module's IFRS 10 surface (group_entities — the 0264 §3 additive
  // ownership columns over the 034 machinery's own membership + the
  // W-304 partial-goodwill consistency probe over the 066 register + the
  // 034 snapshot presentation split) read verbatim by the ifrs.nci.statement
  // contract through the module's own NciService reads; the fourth of the
  // five 067 ownership disclosure registration slots.
  ifrs_xbrl: 75, // PHASE-067 (W-312 — T-11, D-14, dated 2026-12-20): the
  // ifrs module's XBRL surface (xbrl_mappings — the statement line →
  // taxonomy concept register + xbrl_tagged_facts_runs — the append-only
  // run ledger with the frozen validation reports and the 0264 §2
  // export-gate status) read verbatim by the ifrs.xbrl.validation contract
  // through the module's own XbrlService.runBoard read; the fifth of the
  // five 067 ownership disclosure registration slots — the window's own
  // head 75 per the master plan §0b's own letter "the window 70 → 75".
  accounting_accrual: 76, // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21):
  // the accounting module's accrual surface (allocation_schedules +
  // allocation_schedule_lines — the W-320/W-321/W-323 engines' own
  // registers and balance folds over the linked deferred/prepaid invoice
  // lines) read verbatim by the accounting.deferred-prepaid-balances
  // contract through the stateless DeferredBalancesService +
  // PrepaidBalancesService folds; the first of the three 068 accrual
  // registration slots.
  sales_recurring: 77, // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21):
  // the sales module's recurring-commerce surface (recurring_invoice_templates
  // + recurring_invoice_runs — the W-325 engine's own register and the
  // append-only runs ledger) read verbatim by the
  // sales.recurring-billing-register contract through the store's own
  // listTemplates/listRuns reads; the second of the three 068 accrual
  // registration slots.
  contract_balances: 78, // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21):
  // the contract-balances derivation surface (the obligation grids over
  // allocation_schedules + allocation_schedule_lines + service_contracts +
  // contract_balances — the W-328 stamps register) read verbatim by the
  // sales.rpo-disclosure contract through the module's own
  // ContractBalancesService.rpo fold; the third of the three 068 accrual
  // registration slots — the window's own head 78 per the master plan §1
  // D-11's own letter "the window 75 → 78".
});

// PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): the window 75 → 78 —
// the THREE 068 accrual & recurring-commerce contracts register over the
// W-320…W-328 engines' own query surfaces (the accrual balance folds ·
// the recurring-billing register · the contract-balances/RPO derivation),
// the modules registering at their own consecutive slots 76…78 —
// declared, never silent (the W-312 widening precedent verbatim).
const REGISTERED_PHASE_WINDOW = 78; // PHASE-013 window, widened by the
// delivering phases that registered contracts over real query surfaces:
// 15 (industry reports) + 16 (the POS set) + 17 (distribution) + 18
// (manufacturing) + 19 (CRM) + 26 (fixed assets) + 27 (notes/installments) +
// 28 (budgeting — see MODULE_DATA_PHASE) + 29 (payroll — see
// MODULE_DATA_PHASE) + 34 (consolidation — see MODULE_DATA_PHASE) + 41
// (communication — see MODULE_DATA_PHASE) + 45 (hr — see
// MODULE_DATA_PHASE) + 48 (projects — see MODULE_DATA_PHASE; the W-14
// widening, dated 2026-11-22: the four projects contracts register over
// the PHASE-048 engine surfaces — declared, never silent) + 50 (quality
// — see MODULE_DATA_PHASE; the W-30 widening, dated 2026-11-23: the four
// quality contracts register over the PHASE-050 QMS registers —
// declared, never silent) + 51 (trade — see MODULE_DATA_PHASE; the W-40
// widening, dated 2026-11-26: the four trade contracts register over
// the PHASE-051 foreign-trade registers — declared, never silent) + 55
// (api_platform — see MODULE_DATA_PHASE; the W-93 widening, dated
// 2026-12-06: the two platform contracts register over the PHASE-055
// api-platform ledger reads — declared, never silent) + 56
// (payments_integrations — see MODULE_DATA_PHASE; the W-111 widening,
// dated 2026-12-07: the three W-111 contracts register over the
// PHASE-056 payments + integrations registers — declared, never
// silent) + 57 (analytics — see MODULE_DATA_PHASE; the W-128 widening,
// dated 2026-12-08: the two W-128 contracts register over the
// PHASE-057 analytics registers — declared, never silent) + 58
// (governance — see MODULE_DATA_PHASE; the W-148 widening, dated
// 2026-12-09: the two W-148 contracts register over the PHASE-058
// governance registers — declared, never silent) + 59 (platform_ops —
// see MODULE_DATA_PHASE; the W-157 widening, dated 2026-12-10: the
// two W-157 contracts register over the PHASE-059 platform-ops
// registers — declared, never silent) + 60 (the PHASE-060 declaration —
// the W-179 widening, dated 2026-12-12: the sales.rebate-accruals
// contract registers over the sales module's own 0203 rebate registers;
// the module itself is phase-ready since 12 — the widening is the
// DECLARED registration phase of the 060 contract quartet per the
// master plan §0b's own letter "window 59 → 60 declared", never a
// silent count drift) + 61 (the PHASE-061 declaration — the W-195
// widening, dated 2026-12-13: the pos.loyalty-activity contract
// registers over the pos module's own 0212 loyalty registers; the pos
// module's data phase itself widens 16 → 61 in MODULE_DATA_PHASE the
// same increment — the window and the module phase move TOGETHER,
// declared, never silent) + 62 (the PHASE-063 declaration — the W-237
// widening, dated 2026-12-15: the localization.season-comparison
// contract registers over the localization module's own 0229 season
// registers (season_packs + season_demand_profiles, the W-236
// delivery); the localization module's data phase itself registers
// at 62 in MODULE_DATA_PHASE the same increment — the master plan
// §0b's own letter "the window 61 → 62 (the data-source-module
// window, declared at T-07's wave)" and the W-237 row's own number,
// declared, never silent) + 63 (the PHASE-064 declaration — the W-263
// widening, dated 2026-12-18: the ai.activity-report contract registers
// over the ai module's own 0233 registers (ai_interactions +
// ai_suggestions + ai_cost_ledgers, the 064 family's own registers);
// the ai module's data phase itself registers at 63 in MODULE_DATA_PHASE
// the same increment — the master plan §0b's own letter "the window
// 62 → 63 (the ai data-source module registers at T-15's wave)" and
// the W-263 row's own number, declared, never silent) + 65 (the
// PHASE-065 declaration — the W-274 widening, dated 2026-12-18: the
// growth.revenue-overview + growth.churn-cohorts contracts register
// over the growth module's own 0243 platform-guarded definer folds
// (erp.growth_mrr_fold + erp.growth_churn_cohorts_fold +
// erp.growth_revenue_reconcile, read through the platform-scope UoW —
// the D-04 law); the growth module's data phase itself registers at 65
// in MODULE_DATA_PHASE the same increment — the master plan §0b's own
// letter "the window 63 → 65" and the W-274 row's own number,
// declared, never silent; the skip past 64 is the plan's own
// numbering — 064's ai module registered at 63, so the growth window
// widens straight to the phase's own number 65) + 70 (the PHASE-066
// declaration — the W-295 widening, dated 2026-12-19: the FIVE ifrs
// disclosure contracts register over the ifrs module's own registers
// (related_party_relations + the TP extract folds · provisions +
// provision_movements BESIDE the ECL movement feed · impairment_tests ·
// going_concern_assessments · ecl_rates + ecl_runs); the five ifrs
// data-source modules register at their own consecutive slots 66…70 in
// MODULE_DATA_PHASE the same increment — the master plan §0b's own
// letter "the window 65 → 70" and the W-295 row's own number, declared,
// never silent; ALL FIVE contracts tenant-plane per the D-11 plane-marker
// law, every one riding the 0253-seeded ifrs.disclosures.read key) + 75
// (the PHASE-067 declaration — the W-312 widening, dated 2026-12-20: the
// FIVE 067 ownership disclosure contracts register over the ifrs module's
// own 0260…0264 registers (business_combinations + ppa_allocations + the
// contingent fields + the 066 goodwill register's gross landing · sbp_plans
// + sbp_grants with the engine's OWN journal links · db_plans + the
// versioned actuarial assumptions register + the append-only run history +
// the read-only payroll EOS feed · group_entities — the 0264 §3 additive
// ownership columns + the W-304 partial-goodwill consistency probe + the
// 034 snapshot presentation split · xbrl_mappings + the append-only
// xbrl_tagged_facts_runs ledger with the frozen validation reports); the
// five 067 ifrs data-source modules register at their own consecutive
// slots 71…75 in MODULE_DATA_PHASE the same increment — the master plan
// §0b's own letter "the window 70 → 75" and the W-312 row's own number,
// declared, never silent; ALL FIVE contracts tenant-plane per the D-14
// plane-marker law, every one riding the 0253-seeded ifrs.disclosures.read
// key — NO new key).

/** Financial reports must carry the §11 minimum assertion set (§16 checklist). */
const FINANCIAL_MINIMUM_ASSERTIONS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  "financial.trial-balance": ["tb-debits-equal-credits", "tb-closing-net-zero"],
  "financial.general-ledger": ["gl-entry-balance"],
  "financial.income-statement": ["is-tb-tie"],
  "financial.balance-sheet": ["bs-tb-tie", "bs-current-year-once"],
  "financial.cash-flow": ["cf-cash-tie"],
});

/**
 * Validate one contract (shape + cross-checks). Throws ContractValidationError
 * with the precise reason — the boot path aggregates these into a single
 * startup failure listing every offender.
 */
export function validateContract(contract: ReportContract): void {
  const parsed = contractShapeSchema.safeParse(contract);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!;
    throw new ContractValidationError(
      contract.id ?? "<unknown>",
      `${issue.path.join(".") || "<root>"}: ${issue.message}`,
    );
  }
  // Cross-check: provenance tables must not be empty per source (§16).
  for (const source of contract.dataSources) {
    if (source.tables.length === 0) {
      throw new ContractValidationError(contract.id, `dataSource ${source.service} has no tables`);
    }
  }
  // Cross-check: phase readiness (§13) — no report before its data phase.
  for (const source of contract.dataSources) {
    const phase = MODULE_DATA_PHASE[source.module];
    if (phase === undefined || phase > REGISTERED_PHASE_WINDOW) {
      throw new ContractValidationError(
        contract.id,
        `dataSource module '${source.module}' is not phase-ready (§13 matrix)`,
      );
    }
  }
  // Cross-check: financial minimum assertion set (FINANCIAL_REPORT_RULES §11).
  const minimum = FINANCIAL_MINIMUM_ASSERTIONS[contract.id];
  if (minimum !== undefined) {
    const declared = new Set(contract.assertions.map((a: { id: string }) => a.id));
    for (const required of minimum) {
      if (!declared.has(required)) {
        throw new ContractValidationError(
          contract.id,
          `financial contract is missing required assertion '${required}' (§11 minimum set)`,
        );
      }
    }
  }
}

export interface RegistryValidationResult {
  readonly ok: boolean;
  readonly errors: readonly string[];
  readonly count: number;
}

/**
 * Validate a full set of contracts (boot): shape, unique ids, and — when
 * `options.knownPermissions` is provided — permission existence against the
 * seeded catalog. Returns instead of throwing so the boot path can report
 * every offender at once and the meta-tests can assert failure modes.
 */
export function validateRegistry(
  contracts: readonly ReportContract[],
  options: { knownPermissions?: ReadonlySet<string> } = {},
): RegistryValidationResult {
  const errors: string[] = [];
  const seen = new Map<string, number>();
  for (const contract of contracts) {
    try {
      validateContract(contract);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
      continue;
    }
    const previous = seen.get(contract.id);
    if (previous !== undefined) {
      errors.push(`duplicate report id '${contract.id}' (versions ${previous} and ${contract.version})`);
    } else {
      seen.set(contract.id, contract.version);
    }
    if (options.knownPermissions !== undefined) {
      if (!options.knownPermissions.has(contract.requiredPermission)) {
        errors.push(
          `report '${contract.id}' requires unknown permission '${contract.requiredPermission}' (matrix §12 rule)`,
        );
      }
    }
  }
  return { ok: errors.length === 0, errors, count: contracts.length };
}

/** Snapshot for navigation + the command menu (§2.3). */
export function registrySnapshot(
  contracts: readonly ReportContract[],
): readonly RegistrySnapshotRow[] {
  return contracts.map((contract) => ({
    id: contract.id,
    title: contract.title,
    category: contract.category,
    requiredPermission: contract.requiredPermission,
    version: contract.version,
    executionClass: contract.executionClass,
    exportFormats: [...contract.exportFormats],
    semantics: contract.freshness.semantics,
  }));
}

/**
 * PHASE-062 (W-219 — T-11, D-10): the ⌘K palette's REPORT arm — the
 * registry snapshot searched by TITLE with the searching user's OWN
 * grants filtering the result set AT THE SEAM (the existing
 * search-endpoint law's permission-scoped letter: a row the caller
 * cannot run never surfaces in their palette — the entitlement
 * vanishing, the OA-04 P3 arm). Pure: the callers are the reporting
 * controller (the session's effective permissions) + the spec.
 */
export function searchRegistrySnapshot(
  contracts: readonly ReportContract[],
  q: string,
  permissions: ReadonlySet<string>,
  limit = 10,
): readonly RegistrySnapshotRow[] {
  const term = q.trim().toLowerCase();
  return contracts
    .filter((contract) => permissions.has(contract.requiredPermission))
    .filter(
      (contract) =>
        term === "" ||
        contract.title.ar.toLowerCase().includes(term) ||
        contract.title.en.toLowerCase().includes(term) ||
        contract.id.toLowerCase().includes(term),
    )
    .slice(0, limit)
    .map((contract) => ({
      id: contract.id,
      title: contract.title,
      category: contract.category,
      requiredPermission: contract.requiredPermission,
      version: contract.version,
      executionClass: contract.executionClass,
      exportFormats: [...contract.exportFormats],
      semantics: contract.freshness.semantics,
    }));
}

/** Find a contract by id (null-safe lookup used by the runner). */
export function findContract(
  contracts: readonly ReportContract[],
  id: string,
): ReportContract | undefined {
  return contracts.find((contract) => contract.id === id);
}
