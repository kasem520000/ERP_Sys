/**
 * PHASE-057 (W-116 — T-01, CR-27; the governed dataset registry, D-01…D-03 of
 * the master plan): the DATASETS catalog — the code-level, reviewed-like-code
 * whitelist the report builder assembles EVERY query from (the phase doc §2.1:
 * "The registry is code, reviewed like code; no new table").
 *
 * THE LAWS (each binding, proven by specs in __tests__ and src/__db__):
 *
 * 1. THE RAW-SQL BAN (the assembly law, D-02): the builder API accepts ONLY
 *    structured picks — dataset id + dimension ids + measure ids + typed
 *    filters. Every id is validated against this registry (unknown → typed
 *    400 `analytics/unknown-*`); every VALUE rides a bound parameter ($1…$n)
 *    — a value string is never interpolated into SQL text. The builder UI
 *    never emits SQL.
 * 2. THE DATA-SLOT LAW: every dataset reads the OWNING module's canonical
 *    registers verbatim (sales_invoices, partner_subledger_entries,
 *    stock_moves, journal_lines, …) — no parallel copies, no recomputed
 *    contradictions of the reconciliation ledgers (G-73's tie, INV-041's
 *    ladder). The AR/AP open-item expressions reuse the
 *    `arOpenItemsAsOf`/`apOpenItemsAsOf` settled-lateral shape verbatim.
 * 3. THE OA-06 BUDGET LAW (D-03): each dataset declares
 *    {maxEstimatedCost, statementTimeoutMs}; the executor runs EXPLAIN first
 *    and fails closed with `analytics/budget-exceeded` naming the budget,
 *    then executes under SET LOCAL statement_timeout.
 * 4. TENANT SCOPING: every query runs inside `withTenant` (the RLS session
 *    GUC) — tenant isolation is the database's (A1–A10), never a parameter.
 *    Row-scoping refinements (branch/warehouse/status) are declared FILTERS.
 *
 * The contribution contract (ANALYTICS_DATASETS.md — D-23) governs every
 * future dataset addition: whitelist review + EXPLAIN evidence at review
 * time.
 */

/** A bilingual (AR-first) label — the registry is bilingual by law. */
export interface BilingualLabel {
  readonly ar: string;
  readonly en: string;
}

/** The dimension/measure/filter value types (the wire discipline). */
export type DatasetFieldType =
  | "date"
  | "uuid"
  | "text"
  | "numeric"
  | "integer"
  | "boolean";

/** The filter operators the assembler supports (per-filter whitelist). */
export type FilterOperator =
  | "eq"
  | "neq"
  | "in"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "between"
  | "is_null"
  | "not_null";

/** An allowed JOIN in the dataset's join graph (dimensions declare needs). */
export interface DatasetJoin {
  /** Join id (referenced by dimensions/measures/filters via requiresJoins). */
  readonly id: string;
  /** Mandatory joins are always included (scope conditions may depend on them). */
  readonly mandatory?: boolean;
  /** The full JOIN clause fragment (always composite-tenant safe: joins on
   * business keys; tenant isolation rides RLS, never the join predicate). */
  readonly sql: string;
}

/**
 * A DIMENSION — a whitelisted grouping expression. Dimensions may declare a
 * hierarchy group + level: free drill-down walks a hierarchy downward
 * (level N+1 of the same group) by RE-RUNNING with the finer dimension —
 * always through the whitelist, never client SQL (D-12).
 */
export interface DatasetDimension {
  readonly id: string;
  readonly label: BilingualLabel;
  /** The SQL expression (may reference bound filter params as `$<filterId>`). */
  readonly expr: string;
  readonly dataType: DatasetFieldType;
  /** Join requirements (the assembler adds only needed joins). */
  readonly requiresJoins?: readonly string[];
  /** Hierarchy group (e.g. "time", "item") — drill-down = level + 1. */
  readonly hierarchyGroup?: string;
  readonly hierarchyLevel?: number;
  /** Drill-through route (PP-21): the owning module's screen + param map. */
  readonly drillRoute?: {
    readonly route: string;
    /** The target route's query-param name for this dimension's value. */
    readonly param: string;
  };
}

/** A MEASURE — a whitelisted aggregate. Money aggregates cast ::text (the
 * ADR-0009 wire law: major-unit strings, rendered verbatim, never float). */
export interface DatasetMeasure {
  readonly id: string;
  readonly label: BilingualLabel;
  readonly expr: string;
  readonly requiresJoins?: readonly string[];
}

/** A FILTER — a whitelisted, typed, operator-scoped parameter. */
export interface DatasetFilterSpec {
  readonly id: string;
  readonly label: BilingualLabel;
  readonly expr: string;
  readonly valueType: DatasetFieldType;
  readonly operators: readonly FilterOperator[];
  readonly required?: boolean;
  readonly requiresJoins?: readonly string[];
  /** The default operator surfaced by the builder (must be in operators). */
  readonly defaultOperator?: FilterOperator;
}

/** The OA-06 budget declaration (D-03). */
export interface DatasetBudget {
  /** Max EXPLAIN estimated total cost (arbitrary PG cost units). */
  readonly maxEstimatedCost: number;
  /** The per-run statement timeout (SET LOCAL statement_timeout, ms). */
  readonly statementTimeoutMs: number;
}

/** One governed dataset (the full whitelist contract). */
export interface AnalyticsDataset {
  readonly id: string;
  readonly title: BilingualLabel;
  readonly description: BilingualLabel;
  /** The FROM fragment with the root alias (e.g. `FROM sales_invoices i`). */
  readonly baseFrom: string;
  readonly joins: readonly DatasetJoin[];
  /**
   * MANDATORY row-scope conditions — always applied, never user-controllable
   * (the per-dataset row scoping the phase doc §2.1 requires: e.g. the
   * AR_CONTROL/AP_CONTROL purpose-account pins and the POS channel pin).
   * Tenant scoping itself rides the RLS session GUC (law 4 above).
   */
  readonly scopeConditions: readonly string[];
  readonly dimensions: readonly DatasetDimension[];
  readonly measures: readonly DatasetMeasure[];
  readonly filters: readonly DatasetFilterSpec[];
  readonly budget: DatasetBudget;
  /**
   * The owning module (the DATA-SLOT provenance — mirrored in
   * ANALYTICS_DATASETS.md's contribution table).
   */
  readonly sourceModule: string;
}

const MONTH_EXPR = (dateExpr: string) => `to_char(${dateExpr}, 'YYYY-MM')`;
const QUARTER_EXPR = (dateExpr: string) => `to_char(${dateExpr}, 'YYYY"Q"Q')`;
const YEAR_EXPR = (dateExpr: string) => `to_char(${dateExpr}, 'YYYY')`;

/** The time hierarchy dimensions every period dataset carries (D-12 drill). */
function timeDimensions(
  dateExpr: string,
  requiresJoins?: readonly string[],
): readonly DatasetDimension[] {
  return [
    {
      id: "year",
      label: { ar: "السنة", en: "Year" },
      expr: YEAR_EXPR(dateExpr),
      dataType: "text",
      requiresJoins,
      hierarchyGroup: "time",
      hierarchyLevel: 1,
    },
    {
      id: "quarter",
      label: { ar: "الربع", en: "Quarter" },
      expr: QUARTER_EXPR(dateExpr),
      dataType: "text",
      requiresJoins,
      hierarchyGroup: "time",
      hierarchyLevel: 2,
    },
    {
      id: "month",
      label: { ar: "الشهر", en: "Month" },
      expr: MONTH_EXPR(dateExpr),
      dataType: "text",
      requiresJoins,
      hierarchyGroup: "time",
      hierarchyLevel: 3,
    },
    {
      id: "day",
      label: { ar: "اليوم", en: "Day" },
      expr: `to_char(${dateExpr}, 'YYYY-MM-DD')`,
      dataType: "text",
      requiresJoins,
      hierarchyGroup: "time",
      hierarchyLevel: 4,
    },
  ];
}

/** The shared status/branch filter builders (the common row-scope set). */
function statusFilter(expr: string): DatasetFilterSpec {
  return {
    id: "status",
    label: { ar: "الحالة", en: "Status" },
    expr,
    valueType: "text",
    operators: ["eq", "neq", "in"],
    defaultOperator: "eq",
  };
}

function branchFilter(expr: string): DatasetFilterSpec {
  return {
    id: "branch",
    label: { ar: "الفرع", en: "Branch" },
    expr,
    valueType: "uuid",
    operators: ["eq", "in"],
    defaultOperator: "eq",
  };
}

// ---------------------------------------------------------------------------
// The ~10 core datasets (the phase doc §2.1) — every one reads the owning
// module's canonical registers (the DATA-SLOT law above).
// ---------------------------------------------------------------------------

const salesDataset: AnalyticsDataset = {
  id: "sales",
  title: { ar: "المبيعات", en: "Sales" },
  description: {
    ar: "تحليلات فواتير المبيعات حسب الفترة والفرع والعميل والقناة",
    en: "Sales-invoice analytics by period, branch, customer and channel",
  },
  sourceModule: "sales",
  baseFrom: "FROM sales_invoices i",
  scopeConditions: [],
  joins: [
    {
      id: "branches",
      sql: "JOIN branches b ON b.id = i.branch_id AND b.tenant_id = i.tenant_id",
    },
    {
      id: "partners",
      sql: "JOIN partners p ON p.id = i.customer_id AND p.tenant_id = i.tenant_id",
    },
  ],
  dimensions: [
    ...timeDimensions("i.invoice_date"),
    {
      id: "branch",
      label: { ar: "الفرع", en: "Branch" },
      expr: "b.name",
      dataType: "text",
      requiresJoins: ["branches"],
      drillRoute: { route: "/sales/invoices", param: "branch" },
    },
    {
      id: "customer",
      label: { ar: "العميل", en: "Customer" },
      expr: "p.name",
      dataType: "text",
      requiresJoins: ["partners"],
      drillRoute: { route: "/sales/invoices", param: "customer" },
    },
    {
      id: "customer_code",
      label: { ar: "رمز العميل", en: "Customer code" },
      expr: "p.code",
      dataType: "text",
      requiresJoins: ["partners"],
    },
    {
      id: "channel",
      label: { ar: "القناة", en: "Channel" },
      expr: "i.channel",
      dataType: "text",
      drillRoute: { route: "/sales/invoices", param: "channel" },
    },
    {
      id: "status",
      label: { ar: "الحالة", en: "Status" },
      expr: "i.status",
      dataType: "text",
    },
    {
      id: "currency",
      label: { ar: "العملة", en: "Currency" },
      expr: "i.currency_code",
      dataType: "text",
    },
    // PHASE-060 (W-178 — T-05, D-05): the REP axis — the invoiced totals
    // per rep read the INVOICE'S OWN sales_rep_id (the commissions'
    // own POSTED attribution axis — 0018's fk_sales_invoices_rep; never
    // an order join: the invoice carries its rep directly). The uuid
    // dimension shape (the eq/in filter below rides the same expression).
    {
      id: "rep",
      label: { ar: "مندوب المبيعات", en: "Sales rep" },
      expr: "i.sales_rep_id",
      dataType: "uuid",
      drillRoute: { route: "/sales/invoices", param: "rep" },
    },
  ],
  measures: [
    {
      id: "invoice_count",
      label: { ar: "عدد الفواتير", en: "Invoice count" },
      expr: "COUNT(*)::int",
    },
    {
      id: "net_total",
      label: { ar: "إجمالي الصافي", en: "Net total" },
      expr: "SUM(i.total_net)::text",
    },
    {
      id: "tax_total",
      label: { ar: "إجمالي الضريبة", en: "Tax total" },
      expr: "SUM(i.total_tax)::text",
    },
    {
      id: "gross_total",
      label: { ar: "الإجمالي الإجمالي", en: "Gross total" },
      expr: "SUM(i.total_gross)::text",
    },
    {
      id: "cogs_total",
      label: { ar: "تكلفة المبيعات", en: "COGS total" },
      expr: "SUM(i.cogs_value)::text",
    },
    {
      id: "margin",
      label: { ar: "هامش الربح", en: "Margin" },
      expr: "(SUM(i.total_net) - SUM(i.cogs_value))::text",
    },
  ],
  filters: [
    {
      id: "date_from",
      label: { ar: "من تاريخ", en: "Date from" },
      expr: "i.invoice_date",
      valueType: "date",
      operators: ["gte", "gt"],
      defaultOperator: "gte",
    },
    {
      id: "date_to",
      label: { ar: "إلى تاريخ", en: "Date to" },
      expr: "i.invoice_date",
      valueType: "date",
      operators: ["lte", "lt"],
      defaultOperator: "lte",
    },
    branchFilter("i.branch_id"),
    {
      id: "customer",
      label: { ar: "العميل", en: "Customer" },
      expr: "i.customer_id",
      valueType: "uuid",
      operators: ["eq", "in"],
      defaultOperator: "eq",
    },
    statusFilter("i.status"),
    {
      id: "channel",
      label: { ar: "القناة", en: "Channel" },
      expr: "i.channel",
      valueType: "text",
      operators: ["eq", "in", "neq"],
      defaultOperator: "eq",
    },
    // PHASE-060 (W-178 — T-05, D-05): the REP filter — the targets'
    // vs-actual aggregation picks the rep lane through the whitelist
    // (the bound-parameter law; never client SQL).
    {
      id: "rep",
      label: { ar: "مندوب المبيعات", en: "Sales rep" },
      expr: "i.sales_rep_id",
      valueType: "uuid",
      operators: ["eq", "in", "is_null", "not_null"],
      defaultOperator: "eq",
    },
  ],
  budget: { maxEstimatedCost: 4000, statementTimeoutMs: 15000 },
};

const salesByItemDataset: AnalyticsDataset = {
  id: "sales_by_item",
  title: { ar: "المبيعات حسب الصنف", en: "Sales by item" },
  description: {
    ar: "أداء الأصناف عبر بنود فواتير المبيعات",
    en: "Item performance over sales-invoice lines",
  },
  sourceModule: "sales",
  baseFrom: "FROM sales_invoice_lines l",
  scopeConditions: [],
  joins: [
    {
      id: "invoice",
      sql: "JOIN sales_invoices i ON i.id = l.invoice_id AND i.tenant_id = l.tenant_id",
    },
    {
      id: "items",
      sql: "JOIN items it ON it.id = l.item_id AND it.tenant_id = l.tenant_id",
    },
    {
      id: "categories",
      sql: "LEFT JOIN item_categories c ON c.id = it.category_id AND c.tenant_id = it.tenant_id",
    },
  ],
  dimensions: [
    ...timeDimensions("i.invoice_date", ["invoice"]),
    {
      id: "item_category",
      label: { ar: "فئة الصنف", en: "Item category" },
      expr: "COALESCE(c.name, '—')",
      dataType: "text",
      requiresJoins: ["categories"],
      hierarchyGroup: "item",
      hierarchyLevel: 1,
    },
    {
      id: "item",
      label: { ar: "الصنف", en: "Item" },
      expr: "it.name",
      dataType: "text",
      requiresJoins: ["items"],
      hierarchyGroup: "item",
      hierarchyLevel: 2,
      drillRoute: { route: "/inventory/items", param: "q" },
    },
    {
      id: "item_sku",
      label: { ar: "رمز الصنف", en: "Item SKU" },
      expr: "it.sku",
      dataType: "text",
      requiresJoins: ["items"],
      drillRoute: { route: "/inventory/items", param: "q" },
    },
    {
      id: "branch",
      label: { ar: "الفرع", en: "Branch" },
      expr: "COALESCE(i.branch_id::text, '—')",
      dataType: "text",
      requiresJoins: ["invoice"],
    },
  ],
  measures: [
    {
      id: "line_count",
      label: { ar: "عدد البنود", en: "Line count" },
      expr: "COUNT(*)::int",
    },
    {
      id: "qty_total",
      label: { ar: "إجمالي الكمية", en: "Qty total" },
      expr: "SUM(l.qty)::text",
    },
    {
      id: "net_total",
      label: { ar: "إجمالي الصافي", en: "Net total" },
      expr: "SUM(l.net_amount)::text",
    },
    {
      id: "tax_total",
      label: { ar: "إجمالي الضريبة", en: "Tax total" },
      expr: "SUM(l.tax_amount)::text",
    },
    {
      id: "avg_unit_price",
      label: { ar: "متوسط سعر الوحدة", en: "Avg unit price" },
      expr: "AVG(l.unit_price)::text",
    },
  ],
  filters: [
    {
      id: "date_from",
      label: { ar: "من تاريخ", en: "Date from" },
      expr: "i.invoice_date",
      valueType: "date",
      operators: ["gte", "gt"],
      defaultOperator: "gte",
      requiresJoins: ["invoice"],
    },
    {
      id: "date_to",
      label: { ar: "إلى تاريخ", en: "Date to" },
      expr: "i.invoice_date",
      valueType: "date",
      operators: ["lte", "lt"],
      defaultOperator: "lte",
      requiresJoins: ["invoice"],
    },
    {
      id: "item",
      label: { ar: "الصنف", en: "Item" },
      expr: "l.item_id",
      valueType: "uuid",
      operators: ["eq", "in", "is_null", "not_null"],
      defaultOperator: "eq",
    },
    {
      id: "invoice_status",
      label: { ar: "حالة الفاتورة", en: "Invoice status" },
      expr: "i.status",
      valueType: "text",
      operators: ["eq", "in"],
      defaultOperator: "eq",
      requiresJoins: ["invoice"],
    },
    branchFilter("i.branch_id"),
  ],
  budget: { maxEstimatedCost: 6000, statementTimeoutMs: 15000 },
};

/**
 * PHASE-060 (W-185 — T-12; D-13): the pipeline dataset — THE KPI FEED
 * surface of INV-043's five. The 057 KPI engine reads its KPIs through
 * this governed dataset (the DATA-SLOT law: the KPI's value is the
 * dataset's OWN aggregation, never a parallel computation); the
 * `weighted_value` measure carries the pipeline store's derivation
 * VERBATIM (Σ value × (probability_override else stage default) — the
 * SAME expression `weightedPipelineByStage`/`weightedPipelineTotal` run),
 * and the OPEN-stage exclusion rides the MANDATORY scope condition —
 * the WON/LOST stages excluded identically on every surface (the INV-043
 * consistency suite proves the decimal parity: the store's flat fold
 * equals this measure's grand total over the same rows).
 */
const salesPipelineDataset: AnalyticsDataset = {
  id: "sales_pipeline",
  title: { ar: "خط أنابيب فرص البيع", en: "Sales pipeline" },
  description: {
    ar: "تحليلات فرص البيع المفتوحة حسب المرحلة والمالك والعميل وشهر الإغلاق المتوقع — القيمة المرجحة (INV-043)",
    en: "Open-opportunity analytics by stage, owner, customer and expected-close month — the weighted value (INV-043)",
  },
  sourceModule: "crm",
  // The stage join is STRUCTURAL, not optional: every measure needs the
  // ladder's probability default + the OPEN-kind scope — so it rides the
  // baseFrom (the assembler includes optional joins only when a selected
  // dimension requires them; the weighted grand total must never lose
  // its ladder — the C1 honest catch of the W-185 suite's first run).
  baseFrom:
    "FROM opportunities o JOIN sales_pipeline_stages s ON s.id = o.stage_id AND s.tenant_id = o.tenant_id",
  scopeConditions: ["s.kind = 'OPEN'"],
  joins: [],
  dimensions: [
    ...timeDimensions("o.expected_close_date"),
    {
      id: "stage",
      label: { ar: "المرحلة", en: "Stage" },
      expr: "s.name",
      dataType: "text",
    },
    {
      id: "owner",
      label: { ar: "المالك", en: "Owner" },
      expr: "o.owner_user_id",
      dataType: "uuid",
    },
    {
      id: "partner",
      label: { ar: "العميل", en: "Customer" },
      expr: "o.partner_id",
      dataType: "uuid",
    },
    {
      id: "currency",
      label: { ar: "العملة", en: "Currency" },
      expr: "o.currency_code",
      dataType: "text",
    },
  ],
  measures: [
    {
      id: "opportunity_count",
      label: { ar: "عدد الفرص", en: "Opportunity count" },
      expr: "COUNT(*)::int",
    },
    {
      id: "pipeline_value",
      label: { ar: "إجمالي القيمة", en: "Pipeline value" },
      expr: "SUM(o.value)::text",
    },
    {
      id: "weighted_value",
      label: { ar: "القيمة المرجحة", en: "Weighted value" },
      expr:
        "SUM(o.value * (COALESCE(o.probability_override, s.probability_default) / 100.0))::text",
    },
  ],
  filters: [
    {
      id: "stage",
      label: { ar: "المرحلة", en: "Stage" },
      expr: "o.stage_id",
      valueType: "uuid",
      operators: ["eq", "in"],
      defaultOperator: "eq",
    },
    {
      id: "owner",
      label: { ar: "المالك", en: "Owner" },
      expr: "o.owner_user_id",
      valueType: "uuid",
      operators: ["eq", "in"],
      defaultOperator: "eq",
    },
    {
      id: "partner",
      label: { ar: "العميل", en: "Customer" },
      expr: "o.partner_id",
      valueType: "uuid",
      operators: ["eq", "in"],
      defaultOperator: "eq",
    },
  ],
  budget: { maxEstimatedCost: 1500, statementTimeoutMs: 10000 },
};

/**
 * The AR/AP open-item settled-lateral — the shape from
 * `arOpenItemsAsOf`/`apOpenItemsAsOf` verbatim (the DATA-SLOT law: the same
 * computation the owning module's aging queries run, never a parallel
 * formula). The `$as_of` token in aging expressions is the bound as-of
 * filter's parameter (the named-param rewrite below), so bucket computation
 * recomputes deterministically per as-of.
 */
const OPEN_ITEM_SETTLED_LATERAL = `
    LEFT JOIN LATERAL (
      SELECT SUM(a.amount) AS total FROM treasury_allocations a
      WHERE a.open_item_id = s.id
        AND ((a.receipt_id IS NOT NULL AND EXISTS (SELECT 1 FROM receipts r
                 WHERE r.id = a.receipt_id AND r.status = 'POSTED'))
          OR (a.payment_id IS NOT NULL AND EXISTS (SELECT 1 FROM payments p
                 WHERE p.id = a.payment_id AND p.status = 'POSTED'))
          OR (a.note_id IS NOT NULL))
    ) settled ON true`;

function agingBucketExpr(dueExpr: string): string {
  return `CASE
      WHEN ($as_of::date - COALESCE(${dueExpr}, s.entry_date)) <= 0 THEN 'not_due'
      WHEN ($as_of::date - COALESCE(${dueExpr}, s.entry_date)) <= 30 THEN '1_30'
      WHEN ($as_of::date - COALESCE(${dueExpr}, s.entry_date)) <= 60 THEN '31_60'
      WHEN ($as_of::date - COALESCE(${dueExpr}, s.entry_date)) <= 90 THEN '61_90'
      ELSE '90_plus' END`;
}

const AR_DUE_EXPR =
  "CASE WHEN i.id IS NOT NULL THEN i.due_date WHEN cn.id IS NOT NULL THEN cn.note_date ELSE NULL END";

const arAgingDataset: AnalyticsDataset = {
  id: "ar_aging",
  title: { ar: "أعمار الذمم المدينة", en: "AR aging" },
  description: {
    ar: "أعمار الذمم المدينة المفتوحة كما في تاريخ محدد (نفس حساب أعمار وحدة المبيعات)",
    en: "Open AR aging at an as-of date (the sales module's own aging computation)",
  },
  sourceModule: "sales",
  baseFrom: "FROM partner_subledger_entries s",
  joins: [
    {
      id: "gl_line",
      sql: "JOIN journal_lines l ON l.id = s.journal_line_id AND l.tenant_id = s.tenant_id",
    },
    {
      id: "partners",
      sql: "JOIN partners p ON p.id = s.partner_id AND p.tenant_id = s.tenant_id",
    },
    {
      id: "settled",
      sql: OPEN_ITEM_SETTLED_LATERAL,
      mandatory: true,
    },
    {
      id: "invoice",
      sql: "LEFT JOIN sales_invoices i ON i.posted_journal_id = s.journal_entry_id AND i.tenant_id = s.tenant_id",
    },
    {
      id: "credit_note",
      sql: "LEFT JOIN credit_notes cn ON cn.posted_journal_id = s.journal_entry_id AND cn.tenant_id = s.tenant_id",
    },
  ],
  scopeConditions: [
    "l.account_id = (SELECT account_id FROM account_purposes WHERE purpose_key = 'AR_CONTROL' AND active_to IS NULL LIMIT 1)",
    "s.direction = 'DEBIT'",
    "(s.amount - COALESCE(settled.total, 0)) > 0",
  ],
  dimensions: [
    {
      id: "bucket",
      label: { ar: "شريحة العمر", en: "Aging bucket" },
      expr: agingBucketExpr(AR_DUE_EXPR),
      dataType: "text",
      requiresJoins: ["settled", "invoice", "credit_note"],
    },
    {
      id: "customer",
      label: { ar: "العميل", en: "Customer" },
      expr: "p.name",
      dataType: "text",
      requiresJoins: ["partners"],
      drillRoute: { route: "/partners", param: "q" },
    },
    {
      id: "customer_code",
      label: { ar: "رمز العميل", en: "Customer code" },
      expr: "p.code",
      dataType: "text",
      requiresJoins: ["partners"],
    },
    {
      id: "currency",
      label: { ar: "العملة", en: "Currency" },
      expr: "s.currency_code",
      dataType: "text",
    },
  ],
  measures: [
    {
      id: "open_count",
      label: { ar: "عدد البنود المفتوحة", en: "Open item count" },
      expr: "COUNT(*)::int",
    },
    {
      id: "outstanding_total",
      label: { ar: "إجمالي المستحق", en: "Outstanding total" },
      expr: "SUM(s.amount - COALESCE(settled.total, 0))::text",
      requiresJoins: ["settled"],
    },
  ],
  filters: [
    {
      id: "as_of",
      label: { ar: "كما في تاريخ", en: "As of" },
      expr: "s.entry_date",
      valueType: "date",
      operators: ["lte"],
      required: true,
      defaultOperator: "lte",
    },
    {
      id: "customer",
      label: { ar: "العميل", en: "Customer" },
      expr: "s.partner_id",
      valueType: "uuid",
      operators: ["eq", "in"],
      defaultOperator: "eq",
    },
  ],
  budget: { maxEstimatedCost: 25000, statementTimeoutMs: 20000 },
};

const apAgingDataset: AnalyticsDataset = {
  id: "ap_aging",
  title: { ar: "أعمار الذمم الدائنة", en: "AP aging" },
  description: {
    ar: "أعمار الذمم الدائنة المفتوحة كما في تاريخ محدد",
    en: "Open AP aging at an as-of date",
  },
  sourceModule: "purchasing",
  baseFrom: "FROM partner_subledger_entries s",
  joins: [
    {
      id: "gl_line",
      sql: "JOIN journal_lines l ON l.id = s.journal_line_id AND l.tenant_id = s.tenant_id",
    },
    {
      id: "partners",
      sql: "JOIN partners p ON p.id = s.partner_id AND p.tenant_id = s.tenant_id",
    },
    {
      id: "settled",
      sql: OPEN_ITEM_SETTLED_LATERAL,
      mandatory: true,
    },
    {
      id: "supplier_invoice",
      sql: "LEFT JOIN supplier_invoices si ON si.posted_journal_id = s.journal_entry_id AND si.tenant_id = s.tenant_id",
    },
  ],
  scopeConditions: [
    "l.account_id = (SELECT account_id FROM account_purposes WHERE purpose_key = 'AP_CONTROL' AND active_to IS NULL LIMIT 1)",
    "s.direction = 'CREDIT'",
    "(s.amount - COALESCE(settled.total, 0)) > 0",
  ],
  dimensions: [
    {
      id: "bucket",
      label: { ar: "شريحة العمر", en: "Aging bucket" },
      expr: agingBucketExpr("CASE WHEN si.id IS NOT NULL THEN si.due_date ELSE NULL END"),
      dataType: "text",
      requiresJoins: ["settled", "supplier_invoice"],
    },
    {
      id: "supplier",
      label: { ar: "المورّد", en: "Supplier" },
      expr: "p.name",
      dataType: "text",
      requiresJoins: ["partners"],
      drillRoute: { route: "/purchasing/orders", param: "q" },
    },
    {
      id: "currency",
      label: { ar: "العملة", en: "Currency" },
      expr: "s.currency_code",
      dataType: "text",
    },
  ],
  measures: [
    {
      id: "open_count",
      label: { ar: "عدد البنود المفتوحة", en: "Open item count" },
      expr: "COUNT(*)::int",
    },
    {
      id: "outstanding_total",
      label: { ar: "إجمالي المستحق", en: "Outstanding total" },
      expr: "SUM(s.amount - COALESCE(settled.total, 0))::text",
      requiresJoins: ["settled"],
    },
  ],
  filters: [
    {
      id: "as_of",
      label: { ar: "كما في تاريخ", en: "As of" },
      expr: "s.entry_date",
      valueType: "date",
      operators: ["lte"],
      required: true,
      defaultOperator: "lte",
    },
    {
      id: "supplier",
      label: { ar: "المورّد", en: "Supplier" },
      expr: "s.partner_id",
      valueType: "uuid",
      operators: ["eq", "in"],
      defaultOperator: "eq",
    },
  ],
  budget: { maxEstimatedCost: 25000, statementTimeoutMs: 20000 },
};

const inventoryStockDataset: AnalyticsDataset = {
  id: "inventory_stock",
  title: { ar: "المخزون", en: "Inventory stock" },
  description: {
    ar: "الكميات والقيم المتاحة حسب الصنف والمستودع من سجل حركات المخزون",
    en: "On-hand quantities and values by item and warehouse from the stock-moves ledger",
  },
  sourceModule: "inventory",
  baseFrom: "FROM stock_moves m",
  scopeConditions: [],
  joins: [
    {
      id: "items",
      sql: "JOIN items it ON it.id = m.item_id AND it.tenant_id = m.tenant_id",
    },
    {
      id: "categories",
      sql: "LEFT JOIN item_categories c ON c.id = it.category_id AND c.tenant_id = it.tenant_id",
    },
    {
      id: "warehouses",
      sql: "JOIN warehouses w ON w.id = m.warehouse_id AND w.tenant_id = m.tenant_id",
    },
  ],
  dimensions: [
    {
      id: "item_category",
      label: { ar: "فئة الصنف", en: "Item category" },
      expr: "COALESCE(c.name, '—')",
      dataType: "text",
      requiresJoins: ["categories"],
      hierarchyGroup: "item",
      hierarchyLevel: 1,
    },
    {
      id: "item",
      label: { ar: "الصنف", en: "Item" },
      expr: "it.name",
      dataType: "text",
      requiresJoins: ["items"],
      hierarchyGroup: "item",
      hierarchyLevel: 2,
      drillRoute: { route: "/inventory/items", param: "q" },
    },
    {
      id: "item_sku",
      label: { ar: "رمز الصنف", en: "Item SKU" },
      expr: "it.sku",
      dataType: "text",
      requiresJoins: ["items"],
      drillRoute: { route: "/inventory/items", param: "q" },
    },
    {
      id: "warehouse",
      label: { ar: "المستودع", en: "Warehouse" },
      expr: "w.name",
      dataType: "text",
      requiresJoins: ["warehouses"],
      drillRoute: { route: "/inventory/stock", param: "warehouse" },
    },
  ],
  measures: [
    {
      id: "onhand_qty",
      label: { ar: "الكمية المتاحة", en: "On-hand qty" },
      expr: "SUM(CASE WHEN m.direction = 'IN' THEN m.qty ELSE -m.qty END)::text",
    },
    {
      id: "stock_value",
      label: { ar: "قيمة المخزون", en: "Stock value" },
      expr: "SUM(CASE WHEN m.direction = 'IN' THEN m.value_amount ELSE -m.value_amount END)::text",
    },
    {
      id: "move_count",
      label: { ar: "عدد الحركات", en: "Move count" },
      expr: "COUNT(*)::int",
    },
  ],
  filters: [
    {
      id: "item",
      label: { ar: "الصنف", en: "Item" },
      expr: "m.item_id",
      valueType: "uuid",
      operators: ["eq", "in"],
      defaultOperator: "eq",
    },
    {
      id: "warehouse",
      label: { ar: "المستودع", en: "Warehouse" },
      expr: "m.warehouse_id",
      valueType: "uuid",
      operators: ["eq", "in"],
      defaultOperator: "eq",
    },
    {
      id: "moved_until",
      label: { ar: "الحركات حتى تاريخ", en: "Moves until" },
      expr: "m.moved_at",
      valueType: "date",
      operators: ["lte"],
      defaultOperator: "lte",
    },
    {
      id: "move_kind",
      label: { ar: "نوع الحركة", en: "Move kind" },
      expr: "m.move_kind",
      valueType: "text",
      operators: ["eq", "in"],
      defaultOperator: "eq",
    },
  ],
  budget: { maxEstimatedCost: 8000, statementTimeoutMs: 15000 },
};

const glMovementsDataset: AnalyticsDataset = {
  id: "gl_movements",
  title: { ar: "حركات الأستاذ العام", en: "GL movements" },
  description: {
    ar: "تحليلات بنود القيود حسب الحساب ومركز التكلفة والفترة والاتجاه",
    en: "Journal-line analytics by account, cost center, period and direction",
  },
  sourceModule: "accounting",
  baseFrom: "FROM journal_lines l",
  scopeConditions: [],
  joins: [
    {
      id: "entries",
      sql: "JOIN journal_entries j ON j.id = l.journal_entry_id AND j.tenant_id = l.tenant_id",
    },
    {
      id: "accounts",
      sql: "JOIN accounts a ON a.id = l.account_id AND a.tenant_id = l.tenant_id",
    },
    {
      id: "cost_centers",
      sql: "LEFT JOIN branches cc ON cc.id = l.cost_center_id AND cc.tenant_id = l.tenant_id",
    },
  ],
  dimensions: [
    ...timeDimensions("j.entry_date", ["entries"]),
    {
      id: "account",
      label: { ar: "الحساب", en: "Account" },
      expr: "a.name",
      dataType: "text",
      requiresJoins: ["accounts"],
      drillRoute: { route: "/accounting/journals", param: "q" },
    },
    {
      id: "account_code",
      label: { ar: "رمز الحساب", en: "Account code" },
      expr: "a.code",
      dataType: "text",
      requiresJoins: ["accounts"],
    },
    {
      id: "direction",
      label: { ar: "الاتجاه", en: "Direction" },
      expr: "l.direction",
      dataType: "text",
    },
    {
      id: "cost_center",
      label: { ar: "مركز التكلفة", en: "Cost center" },
      expr: "COALESCE(cc.name, '—')",
      dataType: "text",
      requiresJoins: ["cost_centers"],
    },
  ],
  measures: [
    {
      id: "line_count",
      label: { ar: "عدد البنود", en: "Line count" },
      expr: "COUNT(*)::int",
    },
    {
      id: "amount_total",
      label: { ar: "إجمالي المبلغ", en: "Amount total" },
      expr: "SUM(l.amount)::text",
    },
    {
      id: "base_amount_total",
      label: { ar: "إجمالي المبلغ بالأساس", en: "Base amount total" },
      expr: "SUM(l.base_amount)::text",
    },
  ],
  filters: [
    {
      id: "date_from",
      label: { ar: "من تاريخ", en: "Date from" },
      expr: "j.entry_date",
      valueType: "date",
      operators: ["gte", "gt"],
      defaultOperator: "gte",
      requiresJoins: ["entries"],
    },
    {
      id: "date_to",
      label: { ar: "إلى تاريخ", en: "Date to" },
      expr: "j.entry_date",
      valueType: "date",
      operators: ["lte", "lt"],
      defaultOperator: "lte",
      requiresJoins: ["entries"],
    },
    {
      id: "account",
      label: { ar: "الحساب", en: "Account" },
      expr: "l.account_id",
      valueType: "uuid",
      operators: ["eq", "in"],
      defaultOperator: "eq",
    },
    {
      id: "status",
      label: { ar: "حالة القيد", en: "Entry status" },
      expr: "j.status",
      valueType: "text",
      operators: ["eq", "in"],
      defaultOperator: "eq",
      requiresJoins: ["entries"],
    },
  ],
  budget: { maxEstimatedCost: 6000, statementTimeoutMs: 15000 },
};

const posDataset: AnalyticsDataset = {
  id: "pos_sales",
  title: { ar: "مبيعات نقاط البيع", en: "POS sales" },
  description: {
    ar: "تحليلات فواتير قناة نقاط البيع حسب الفترة والفرع والطرفية والنوع",
    en: "POS-channel invoice analytics by period, branch, terminal and order type",
  },
  sourceModule: "pos",
  baseFrom: "FROM sales_invoices i",
  scopeConditions: ["i.channel = 'POS'"],
  joins: [
    {
      id: "branches",
      sql: "JOIN branches b ON b.id = i.branch_id AND b.tenant_id = i.tenant_id",
    },
    {
      id: "terminals",
      sql: "LEFT JOIN pos_terminals t ON t.id = i.pos_terminal_id AND t.tenant_id = i.tenant_id",
    },
  ],
  dimensions: [
    ...timeDimensions("i.invoice_date"),
    {
      id: "branch",
      label: { ar: "الفرع", en: "Branch" },
      expr: "b.name",
      dataType: "text",
      requiresJoins: ["branches"],
    },
    {
      id: "terminal",
      label: { ar: "الطرفية", en: "Terminal" },
      expr: "COALESCE(t.name, '—')",
      dataType: "text",
      requiresJoins: ["terminals"],
    },
    {
      id: "order_type",
      label: { ar: "نوع الطلب", en: "Order type" },
      expr: "COALESCE(i.order_type, '—')",
      dataType: "text",
    },
    {
      id: "status",
      label: { ar: "الحالة", en: "Status" },
      expr: "i.status",
      dataType: "text",
    },
  ],
  measures: [
    {
      id: "invoice_count",
      label: { ar: "عدد الفواتير", en: "Invoice count" },
      expr: "COUNT(*)::int",
    },
    {
      id: "net_total",
      label: { ar: "إجمالي الصافي", en: "Net total" },
      expr: "SUM(i.total_net)::text",
    },
    {
      id: "gross_total",
      label: { ar: "الإجمالي الإجمالي", en: "Gross total" },
      expr: "SUM(i.total_gross)::text",
    },
    {
      id: "avg_basket",
      label: { ar: "متوسط السلة", en: "Avg basket" },
      expr: "AVG(i.total_gross)::text",
    },
  ],
  filters: [
    {
      id: "date_from",
      label: { ar: "من تاريخ", en: "Date from" },
      expr: "i.invoice_date",
      valueType: "date",
      operators: ["gte", "gt"],
      defaultOperator: "gte",
    },
    {
      id: "date_to",
      label: { ar: "إلى تاريخ", en: "Date to" },
      expr: "i.invoice_date",
      valueType: "date",
      operators: ["lte", "lt"],
      defaultOperator: "lte",
    },
    branchFilter("i.branch_id"),
    statusFilter("i.status"),
  ],
  budget: { maxEstimatedCost: 4000, statementTimeoutMs: 15000 },
};

const purchasingDataset: AnalyticsDataset = {
  id: "purchasing",
  title: { ar: "المشتريات", en: "Purchasing" },
  description: {
    ar: "تحليلات أوامر الشراء حسب الفترة والمورّد والفرع والحالة",
    en: "Purchase-order analytics by period, supplier, branch and status",
  },
  sourceModule: "purchasing",
  baseFrom: "FROM purchase_orders o",
  scopeConditions: [],
  joins: [
    {
      id: "partners",
      sql: "JOIN partners p ON p.id = o.supplier_id AND p.tenant_id = o.tenant_id",
    },
    {
      id: "branches",
      sql: "JOIN branches b ON b.id = o.branch_id AND b.tenant_id = o.tenant_id",
    },
  ],
  dimensions: [
    ...timeDimensions("o.order_date"),
    {
      id: "supplier",
      label: { ar: "المورّد", en: "Supplier" },
      expr: "p.name",
      dataType: "text",
      requiresJoins: ["partners"],
      drillRoute: { route: "/purchasing/orders", param: "q" },
    },
    {
      id: "supplier_code",
      label: { ar: "رمز المورّد", en: "Supplier code" },
      expr: "p.code",
      dataType: "text",
      requiresJoins: ["partners"],
    },
    {
      id: "branch",
      label: { ar: "الفرع", en: "Branch" },
      expr: "b.name",
      dataType: "text",
      requiresJoins: ["branches"],
    },
    {
      id: "status",
      label: { ar: "الحالة", en: "Status" },
      expr: "o.status",
      dataType: "text",
    },
  ],
  measures: [
    {
      id: "order_count",
      label: { ar: "عدد الأوامر", en: "Order count" },
      expr: "COUNT(*)::int",
    },
    {
      id: "net_total",
      label: { ar: "إجمالي الصافي", en: "Net total" },
      expr: "SUM(o.total_net)::text",
    },
    {
      id: "tax_total",
      label: { ar: "إجمالي الضريبة", en: "Tax total" },
      expr: "SUM(o.total_tax)::text",
    },
    {
      id: "gross_total",
      label: { ar: "الإجمالي الإجمالي", en: "Gross total" },
      expr: "SUM(o.total_gross)::text",
    },
  ],
  filters: [
    {
      id: "date_from",
      label: { ar: "من تاريخ", en: "Date from" },
      expr: "o.order_date",
      valueType: "date",
      operators: ["gte", "gt"],
      defaultOperator: "gte",
    },
    {
      id: "date_to",
      label: { ar: "إلى تاريخ", en: "Date to" },
      expr: "o.order_date",
      valueType: "date",
      operators: ["lte", "lt"],
      defaultOperator: "lte",
    },
    {
      id: "supplier",
      label: { ar: "المورّد", en: "Supplier" },
      expr: "o.supplier_id",
      valueType: "uuid",
      operators: ["eq", "in"],
      defaultOperator: "eq",
    },
    branchFilter("o.branch_id"),
    statusFilter("o.status"),
  ],
  budget: { maxEstimatedCost: 4000, statementTimeoutMs: 15000 },
};

const supplierInvoicesDataset: AnalyticsDataset = {
  id: "supplier_invoices",
  title: { ar: "فواتير المورّدين", en: "Supplier invoices" },
  description: {
    ar: "تحليلات فواتير المورّدين حسب الفترة والمورّد والحالة",
    en: "Supplier-invoice analytics by period, supplier and status",
  },
  sourceModule: "purchasing",
  baseFrom: "FROM supplier_invoices si",
  scopeConditions: [],
  joins: [
    {
      id: "partners",
      sql: "JOIN partners p ON p.id = si.supplier_id AND p.tenant_id = si.tenant_id",
    },
  ],
  dimensions: [
    ...timeDimensions("si.invoice_date"),
    {
      id: "supplier",
      label: { ar: "المورّد", en: "Supplier" },
      expr: "p.name",
      dataType: "text",
      requiresJoins: ["partners"],
      drillRoute: { route: "/purchasing/invoices", param: "q" },
    },
    {
      id: "status",
      label: { ar: "الحالة", en: "Status" },
      expr: "si.status",
      dataType: "text",
    },
    {
      id: "currency",
      label: { ar: "العملة", en: "Currency" },
      expr: "si.currency_code",
      dataType: "text",
    },
  ],
  measures: [
    {
      id: "invoice_count",
      label: { ar: "عدد الفواتير", en: "Invoice count" },
      expr: "COUNT(*)::int",
    },
    {
      id: "net_total",
      label: { ar: "إجمالي الصافي", en: "Net total" },
      expr: "SUM(si.total_net)::text",
    },
    {
      id: "gross_total",
      label: { ar: "الإجمالي الإجمالي", en: "Gross total" },
      expr: "SUM(si.total_gross)::text",
    },
  ],
  filters: [
    {
      id: "date_from",
      label: { ar: "من تاريخ", en: "Date from" },
      expr: "si.invoice_date",
      valueType: "date",
      operators: ["gte", "gt"],
      defaultOperator: "gte",
    },
    {
      id: "date_to",
      label: { ar: "إلى تاريخ", en: "Date to" },
      expr: "si.invoice_date",
      valueType: "date",
      operators: ["lte", "lt"],
      defaultOperator: "lte",
    },
    {
      id: "supplier",
      label: { ar: "المورّد", en: "Supplier" },
      expr: "si.supplier_id",
      valueType: "uuid",
      operators: ["eq", "in"],
      defaultOperator: "eq",
    },
    statusFilter("si.status"),
  ],
  budget: { maxEstimatedCost: 3000, statementTimeoutMs: 15000 },
};

const treasuryReceiptsDataset: AnalyticsDataset = {
  id: "treasury_receipts",
  title: { ar: "المقبوضات", en: "Treasury receipts" },
  description: {
    ar: "تحليلات المقبوضات حسب الفترة والطريقة والشريك",
    en: "Receipt analytics by period, method and partner",
  },
  sourceModule: "treasury",
  baseFrom: "FROM receipts rct",
  scopeConditions: [],
  joins: [
    {
      id: "partners",
      sql: "JOIN partners p ON p.id = rct.partner_id AND p.tenant_id = rct.tenant_id",
    },
  ],
  dimensions: [
    ...timeDimensions("rct.value_date"),
    {
      id: "method",
      label: { ar: "طريقة الدفع", en: "Method" },
      expr: "rct.method",
      dataType: "text",
    },
    {
      id: "partner",
      label: { ar: "الشريك", en: "Partner" },
      expr: "p.name",
      dataType: "text",
      requiresJoins: ["partners"],
    },
    {
      id: "status",
      label: { ar: "الحالة", en: "Status" },
      expr: "rct.status",
      dataType: "text",
    },
  ],
  measures: [
    {
      id: "receipt_count",
      label: { ar: "عدد المقبوضات", en: "Receipt count" },
      expr: "COUNT(*)::int",
    },
    {
      id: "amount_total",
      label: { ar: "إجمالي المبلغ", en: "Amount total" },
      expr: "SUM(rct.amount)::text",
    },
    {
      id: "allocated_total",
      label: { ar: "إجمالي المخصص", en: "Allocated total" },
      expr: "SUM(rct.allocated_amount)::text",
    },
  ],
  filters: [
    {
      id: "date_from",
      label: { ar: "من تاريخ", en: "Date from" },
      expr: "rct.value_date",
      valueType: "date",
      operators: ["gte", "gt"],
      defaultOperator: "gte",
    },
    {
      id: "date_to",
      label: { ar: "إلى تاريخ", en: "Date to" },
      expr: "rct.value_date",
      valueType: "date",
      operators: ["lte", "lt"],
      defaultOperator: "lte",
    },
    {
      id: "method",
      label: { ar: "طريقة الدفع", en: "Method" },
      expr: "rct.method",
      valueType: "text",
      operators: ["eq", "in"],
      defaultOperator: "eq",
    },
    statusFilter("rct.status"),
  ],
  budget: { maxEstimatedCost: 3000, statementTimeoutMs: 15000 },
};

const paymentLinksDataset: AnalyticsDataset = {
  id: "payment_links",
  title: { ar: "روابط الدفع", en: "Payment links" },
  description: {
    ar: "تحليلات روابط الدفع حسب الحالة والمزوّد والفترة (سجل المرحلة 056)",
    en: "Payment-link analytics by status, provider and period (the 056 register)",
  },
  sourceModule: "payments",
  baseFrom: "FROM payment_links pl",
  scopeConditions: [],
  joins: [],
  dimensions: [
    ...timeDimensions("pl.created_at::date"),
    {
      id: "status",
      label: { ar: "الحالة", en: "Status" },
      expr: "pl.status",
      dataType: "text",
    },
    {
      id: "provider",
      label: { ar: "المزوّد", en: "Provider" },
      expr: "pl.provider_id",
      dataType: "text",
    },
    {
      id: "currency",
      label: { ar: "العملة", en: "Currency" },
      expr: "pl.currency_code",
      dataType: "text",
    },
  ],
  measures: [
    {
      id: "link_count",
      label: { ar: "عدد الروابط", en: "Link count" },
      expr: "COUNT(*)::int",
    },
    {
      id: "amount_total",
      label: { ar: "إجمالي المبلغ", en: "Amount total" },
      expr: "SUM(pl.amount)::text",
    },
    {
      id: "refunded_total",
      label: { ar: "إجمالي المسترد", en: "Refunded total" },
      expr: "SUM(COALESCE(pl.refunded_amount, 0))::text",
    },
  ],
  filters: [
    {
      id: "date_from",
      label: { ar: "من تاريخ", en: "Date from" },
      expr: "pl.created_at::date",
      valueType: "date",
      operators: ["gte", "gt"],
      defaultOperator: "gte",
    },
    {
      id: "date_to",
      label: { ar: "إلى تاريخ", en: "Date to" },
      expr: "pl.created_at::date",
      valueType: "date",
      operators: ["lte", "lt"],
      defaultOperator: "lte",
    },
    statusFilter("pl.status"),
    {
      id: "provider",
      label: { ar: "المزوّد", en: "Provider" },
      expr: "pl.provider_id",
      valueType: "text",
      operators: ["eq", "in"],
      defaultOperator: "eq",
    },
  ],
  budget: { maxEstimatedCost: 2000, statementTimeoutMs: 10000 },
};

/**
 * PHASE-059 (W-167 — T-15, CR-29/PL-12, D-17, dated 2026-12-11): THE
 * OPS FINOPS DATASET — the tenant's OWN cost-allocation plane through
 * the governed picks (the phase doc §2 item 13's letter: «cost
 * allocation views per tenant/module, ingesting cloud billing exports
 * joined to the quota usage counters»). The DATA-SLOT law holds: the
 * root register is platform_ops' own 0194 ingestion register, the quota
 * join the W-157 counters' own row — never a parallel copy, never a
 * recomputed allocation (the SHARED pool's split is the OPERATOR
 * console's own documented formula — platform.finops — and never a
 * dataset-recomputed contradiction; this dataset reads ONLY the
 * tenant-labeled lines the RLS session GUC itself scopes).
 *
 * THE TENANT-SCOPING LAW (0194 §4's RLS policy): the dataset runs
 * inside withTenant like every governed dataset — the tenant GUC sees
 * exactly its own labeled lines; the NULL-tenant platform-shared lines
 * are invisible to the tenant plane by the register's own policy (the
 * audit-ledger platform-rows shape) and belong to the operator board.
 */
const opsFinopsDataset: AnalyticsDataset = {
  id: "ops_finops",
  title: { ar: "تكاليف التشغيل المخصصة", en: "Allocated FinOps costs" },
  description: {
    ar: "تحليلات التكاليف المخصصة حسب الفترة والخدمة والوحدة مع محاور الاستخدام",
    en: "Allocated cost analytics by period, service and module with the usage axes",
  },
  sourceModule: "platform_ops",
  baseFrom: "FROM finops_cost_records fcr",
  scopeConditions: [],
  joins: [
    {
      id: "quotas",
      // The W-157 counters' own row (ONE per tenant — 0194's strict
      // unique; the composite-tenant-safe join law).
      sql: "JOIN tenant_quotas tq ON tq.tenant_id = fcr.tenant_id",
      mandatory: false,
    },
  ],
  dimensions: [
    {
      id: "billing_period",
      label: { ar: "فترة الفوترة", en: "Billing period" },
      expr: "fcr.billing_period",
      dataType: "text",
      hierarchyGroup: "time",
      hierarchyLevel: 1,
    },
    {
      id: "service",
      label: { ar: "الخدمة السحابية", en: "Cloud service" },
      expr: "fcr.service",
      dataType: "text",
    },
    {
      id: "module",
      label: { ar: "الوحدة", en: "Module" },
      expr: "fcr.module",
      dataType: "text",
    },
    {
      id: "source",
      label: { ar: "مصدر التصدير", en: "Export source" },
      expr: "fcr.source",
      dataType: "text",
    },
  ],
  measures: [
    {
      id: "cost_total",
      label: { ar: "إجمالي التكلفة", en: "Cost total" },
      expr: "SUM(fcr.cost_amount)::text",
    },
    {
      id: "cost_lines",
      label: { ar: "عدد البنود", en: "Cost lines" },
      expr: "COUNT(*)::int",
    },
    {
      id: "storage_used",
      label: { ar: "التخزين المستخدم (بايت)", en: "Storage used (bytes)" },
      expr: "MAX(tq.storage_bytes_used)::text",
      requiresJoins: ["quotas"],
    },
    {
      id: "documents_used",
      label: { ar: "المستندات المستخدمة", en: "Documents used" },
      expr: "MAX(tq.document_count_used)::int",
      requiresJoins: ["quotas"],
    },
  ],
  filters: [
    {
      id: "billing_period",
      label: { ar: "فترة الفوترة", en: "Billing period" },
      expr: "fcr.billing_period",
      valueType: "text",
      operators: ["eq", "in", "gte", "lte"],
      defaultOperator: "eq",
    },
    {
      id: "service",
      label: { ar: "الخدمة", en: "Service" },
      expr: "fcr.service",
      valueType: "text",
      operators: ["eq", "in"],
      defaultOperator: "eq",
    },
    {
      id: "module",
      label: { ar: "الوحدة", en: "Module" },
      expr: "fcr.module",
      valueType: "text",
      operators: ["eq", "in", "is_null", "not_null"],
      defaultOperator: "eq",
    },
  ],
  // The review-time EXPLAIN evidence (the heaviest legal pick — all
  // dimensions grouped, all measures aggregated — over the 200-row
  // reference fleet) rode 16.46 estimated cost at the W-167 review:
  // the register rides the ix_finops_records_tenant_period index and
  // the quota join the uq_tenant_quotas_tenant unique — the 1,500
  // budget holds with two orders of magnitude of headroom. The
  // evidence log lives in the wave's envelope
  // (ops-finops-explain-w167.log).
  budget: { maxEstimatedCost: 1500, statementTimeoutMs: 10000 },
};

/**
 * THE REGISTRY — frozen, code-reviewed, additive. The catalog order is the
 * builder's display order. Adding a dataset requires the contribution
 * contract (ANALYTICS_DATASETS.md): whitelist review + EXPLAIN evidence at
 * review time.
 */
export const DATASETS: readonly AnalyticsDataset[] = Object.freeze([
  salesDataset,
  salesByItemDataset,
  // PHASE-060 (W-185 — T-12, dated 2026-12-12): the pipeline dataset —
  // INV-043's KPI-feed surface (the weighted-value measure carrying the
  // pipeline store's derivation verbatim; the OPEN-only scope condition).
  salesPipelineDataset,
  arAgingDataset,
  apAgingDataset,
  inventoryStockDataset,
  glMovementsDataset,
  posDataset,
  purchasingDataset,
  supplierInvoicesDataset,
  treasuryReceiptsDataset,
  paymentLinksDataset,
  opsFinopsDataset,
]);

const DATASET_INDEX: ReadonlyMap<string, AnalyticsDataset> = new Map(
  DATASETS.map((dataset) => [dataset.id, dataset]),
);

/** Registry lookup (unknown id → undefined; the caller fails typed). */
export function findDataset(id: string): AnalyticsDataset | undefined {
  return DATASET_INDEX.get(id);
}
