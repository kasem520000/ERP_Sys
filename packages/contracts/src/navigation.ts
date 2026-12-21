/**
 * @erp/contracts — navigation payload (PHASE-005 T8; NAVIGATION_MODEL §2).
 *
 * The NavItem registry is BINDING data: sidebar, command menu, mobile tabs
 * and the shortcut registry all consume it — never hard-coded listeners in
 * screens. Resolution is SERVER-ONLY (BR-039): an item renders iff
 * entitlement(featureKey) AND permission(user, branch) resolve true; the
 * client renders the derived payload and never decides visibility. Routes
 * without grants are opaque (404-equivalent — no feature-existence leak).
 *
 * Registry scope at PHASE-005: groups ship in binding order (1–10, the v2.0
 * set — the phase doc's "9" predates the HR & Payroll expansion group).
 * Items whose consuming phases have not shipped yet (sales invoices →
 * PHASE-013, journal entries → PHASE-007, payroll → PHASE-029, …) land with
 * their phases, which add their items + catalog entries in the same PR
 * (DESIGN_SYSTEM §4.3 / NAVIGATION_MODEL handoff rule). Groups with zero
 * visible children never render — that is the rule working as designed.
 */

export interface Bilingual {
  ar: string;
  en: string;
}

export type NavGroupId =
  | "home"
  | "sales"
  | "crm"
  // PHASE-061 (W-203 — T-13, D-14): the POS & Retail depth family — the
  // seventeenth group (the loyalty + gift-card + hardware consoles; the
  // CASHIER screens stay on the retail template's L9 groups, audit §21
  // untouched).
  | "pos"
  | "purchasing"
  | "inventory"
  | "manufacturing"
  | "accounting"
  | "treasury"
  | "tax"
  | "reports"
  | "analytics"
  | "partners"
  | "settings"
  | "hr"
  | "governance"
  // PHASE-060 (W-180 — T-07, D-01): the pricing shell — the sixteenth group.
  | "pricing"
  // PHASE-064 (W-252 — T-04, D-12): the AI family — the EIGHTEENTH group
  // (الذكاء الاصطناعي — the copilot + the upcoming OCR queue, the
  // suggestions review, the settings, the audit surfaces; the plan's own
  // NAV budget: five items at their waves, THIS wave the first — the
  // copilot).
  | "ai"
  // PHASE-066 (W-297 — T-11, D-12): the IFRS Advanced Compliance family —
  // the NINETEENTH group (الامتثال المتقدم — the registers + the tests +
  // the disclosure pack + the ECL board; the plan's own D-12 bind: ONE
  // IFRS compliance workspace section, the count bound at this wave's
  // authoring — TEN rows, one per 0253-seeded family surface).
  | "ifrs"
  // PHASE-067 (W-313 — T-12, D-15): the ownership & structured-reporting
  // family — the TWENTIETH group (الملكية والتقارير المنظمة — the
  // combination register + the SBP console + the DB-plan position + the
  // actuarial board + the hyperinflation runs + the NCI ownership + the
  // XBRL layer; the plan's own D-15 bind: ONE ownership &
  // structured-reporting workspace section, the count bound at this
  // wave's authoring — SEVEN rows, one per 0265-seeded family surface).
  | "ownership"
  // PHASE-068 (W-330 — T-12, D-12): the accrual & recurring-commerce
  // family — the TWENTY-FIRST group (الاستحقاق والتجارة المتكررة — the
  // allocation-schedule workspace + the deferred/prepaid balances +
  // the accrual templates & the close checklist + the recurring
  // invoice templates & runs + the customer standing orders + the
  // subscriptions & usage board + the contract balances/RPO; the
  // plan's own D-12 bind: ONE accrual & recurring-commerce workspace
  // section, the count bound at this wave's authoring — SEVEN rows,
  // one per 0267…0270-seeded family surface).
  | "accrual";

export type ArchetypeId =
  | "dashboard"
  | "list-search"
  | "create-edit"
  | "wizard"
  | "document-detail"
  | "transaction-entry"
  | "report"
  | "settings"
  | "point-of-sale"
  | "generic-detail"
  | "onboarding";

export const ARCHETYPE_IDS: readonly ArchetypeId[] = [
  "dashboard",
  "list-search",
  "create-edit",
  "wizard",
  "document-detail",
  "transaction-entry",
  "report",
  "settings",
  "point-of-sale",
  "generic-detail",
  "onboarding",
];

export const NAV_GROUP_IDS: readonly NavGroupId[] = [
  "home",
  "sales",
  "crm",
  "pos",
  "purchasing",
  "inventory",
  "manufacturing",
  "accounting",
  "treasury",
  "tax",
  "reports",
  "analytics",
  "partners",
  "settings",
  "hr",
  "governance",
  "pricing",
  "ai",
  "ifrs",
  "ownership",
  "accrual",
];

export function isArchetypeId(value: string): value is ArchetypeId {
  return (ARCHETYPE_IDS as readonly string[]).includes(value);
}

export function isNavGroupId(value: string): value is NavGroupId {
  return (NAV_GROUP_IDS as readonly string[]).includes(value);
}

export interface NavItem {
  /** Stable id ('sales.invoices') — shortcuts & deep links key on it. */
  id: string;
  parentGroup: NavGroupId;
  label: Bilingual;
  /** Registry icon name (Lucide vocabulary via @erp/ui's icons registry). */
  icon: string;
  /** Locale-agnostic route; locale lives in the URL prefix. */
  route: string;
  /** Entitlement key (module.feature_name); absent = core, always present. */
  featureKey?: string;
  /** Minimum permission to see the item (module.entity.action). */
  permission?: string;
  branchScoped: boolean;
  archetype: ArchetypeId;
  shortcut?: string;
  order: number;
}

export interface NavGroup {
  id: NavGroupId;
  label: Bilingual;
  icon: string;
}

export interface ResolvedNavGroup {
  id: NavGroupId;
  label: Bilingual;
  icon: string;
  items: NavItem[];
}

export interface ResolvedNavigation {
  groups: ResolvedNavGroup[];
  shortcuts: Record<string, NavItem>;
}

/** Sidebar groups — BINDING order (NAVIGATION_MODEL §1, v2.0 10-group set;
 * PHASE-042 T-13 adds the manufacturing execution group after inventory —
 * production consumes what inventory stocks; PHASE-054 W-79 (D-16) adds
 * the tax & compliance group after treasury — the compliance surfaces
 * consume what the ledgers post, the same producer → consumer adjacency
 * the 042 insertion pinned; PHASE-057 W-127 (D-19) adds the BI & analytics
 * group after reports — the analytics surfaces ride the governed datasets
 * the reporting family feeds, the same adjacency). */
export const NAV_GROUPS: readonly NavGroup[] = [
  { id: "home", label: { ar: "الرئيسية", en: "Home" }, icon: "home" },
  { id: "sales", label: { ar: "المبيعات", en: "Sales" }, icon: "receipt" },
  // PHASE-060 (W-176 — T-03, D-01): the FIFTEENTH group — the CRM depth
  // family (the opportunity pipeline board + the campaigns at their wave).
  // Inserted after sales — the producer→consumer adjacency the 058
  // governance insertion pinned: the opportunities feed the sales orders
  // (the source-lead + partner links), the pipeline is the sales office's
  // own intake plane. The crm.depth feature key + the 0206-seeded
  // crm.* permission keys gate every item; the LEAD board at
  // /crm/pipeline stays where it always was (the industry template's L9
  // groups + the crumbs fallback — audit §21 untouched).
  { id: "crm", label: { ar: "إدارة العملاء", en: "CRM" }, icon: "user-plus" },
  // PHASE-061 (W-203 — T-13, D-14): THE SEVENTEENTH GROUP — the POS &
  // Retail depth family (the loyalty + gift-card back-office consoles +
  // the hardware settings panel). Inserted after crm at position 4 — the
  // producer→consumer adjacency: the POS consoles read what partners/items
  // define and feed what the checkout consumes. The `pos.retail_suite`
  // feature key (the 0215-seeded flag, BUSINESS+ENTERPRISE — the F1 law)
  // + the 0215-seeded pos.loyalty / pos.gift_cards / pos.hardware keys
  // gate every item; the CASHIER screens (counter/floor/reconciliation/
  // terminals) stay on the retail template's L9 groups — audit §21
  // untouched, never a NAV_ITEMS row.
  { id: "pos", label: { ar: "نقاط البيع", en: "POS & Retail" }, icon: "store" },
  { id: "purchasing", label: { ar: "المشتريات", en: "Purchasing" }, icon: "truck" },
  { id: "inventory", label: { ar: "المخزون", en: "Inventory" }, icon: "boxes" },
  {
    id: "manufacturing",
    label: { ar: "الإنتاج والتصنيع", en: "Manufacturing" },
    icon: "layers",
  },
  { id: "accounting", label: { ar: "المحاسبة", en: "Accounting" }, icon: "ledger" },
  { id: "treasury", label: { ar: "الخزينة", en: "Treasury" }, icon: "banknote" },
  { id: "tax", label: { ar: "الضرائب والامتثال", en: "Tax & compliance" }, icon: "landmark" },
  // PHASE-066 (W-297 — T-11, D-12): THE NINETEENTH GROUP — the IFRS
  // Advanced Compliance family (الامتثال المتقدم — the measurement/
  // provision registers + the tests + the disclosure pack + the ECL
  // board). Inserted after tax — the same producer → consumer adjacency
  // the 054 tax insertion pinned: the IFRS measurement surfaces READ
  // what the ledgers post (fixed assets, AR aging, journals, the 054 TP
  // extracts) and FEED what the reports family renders (the five
  // disclosure contracts ride the standing report engine — the W-295
  // D-11 family). The `scroll` glyph is an EXISTING NON-DIRECTIONAL
  // registry icon (the governance.resolutions row's own glyph class),
  // tested AR+EN like every nav icon.
  { id: "ifrs", label: { ar: "الامتثال المتقدم", en: "IFRS compliance" }, icon: "scroll" },
  // PHASE-067 (W-313 — T-12, D-15): THE TWENTIETH GROUP — the ownership
  // & structured-reporting family (الملكية والتقارير المنظمة — the
  // IFRS 3 combination register + the IFRS 2 SBP console + the IAS 19
  // DB-plan position + the actuarial assumption board + the IAS 29
  // hyperinflation runs + the IFRS 10 NCI ownership register + the XBRL
  // structured-reporting layer). Inserted after ifrs — the same
  // producer → consumer adjacency the 066 insertion pinned: the
  // ownership family READS what the measurement family posts (the
  // 066 goodwill register is the combinations' landing zone) and FEEDS
  // what the reports family renders (the five 067 disclosure contracts
  // ride the standing report engine — the W-312 pack). The `shapes`
  // glyph is an EXISTING NON-DIRECTIONAL registry icon, tested AR+EN
  // like every nav icon.
  {
    id: "ownership",
    label: { ar: "الملكية والتقارير المنظمة", en: "Ownership & structured reporting" },
    icon: "shapes",
  },
  // PHASE-068 (W-330 — T-12, D-12): THE TWENTY-FIRST GROUP — the accrual
  // & recurring-commerce family (الاستحقاق والتجارة المتكررة — the
  // allocation-schedule workspace + the deferred/prepaid balances + the
  // accrual templates & the close checklist + the recurring invoice
  // templates & runs + the customer standing orders + the subscriptions
  // & usage board + the contract balances/RPO). Inserted after ownership
  // — the same producer → consumer adjacency the 066/067 insertions
  // pinned: the accrual family READS what the operating modules post
  // (sales invoices, supplier invoices, service contracts — the
  // W-320…W-328 engines' own registers) and FEEDS what the reports
  // family renders (the three 068 report contracts ride the standing
  // report engine — the W-330 pack). The `hourglass` glyph is an
  // EXISTING NON-DIRECTIONAL registry icon, tested AR+EN like every
  // nav icon.
  {
    id: "accrual",
    label: { ar: "الاستحقاق والتجارة المتكررة", en: "Accrual & recurring commerce" },
    icon: "hourglass",
  },
  { id: "reports", label: { ar: "التقارير", en: "Reports" }, icon: "bar-chart" },
  {
    id: "analytics",
    label: { ar: "التحليلات وذكاء الأعمال", en: "BI & Analytics" },
    icon: "pie-chart",
  },
  // PHASE-058 (W-147 — T-14, D-21): the FOURTEENTH group — the
  // governance suite (the oversight family over the whole operating plane:
  // the audit/risk/fraud registers, the SoD + authority matrices, the
  // e-signature + resolutions + obligations registers, the privacy
  // DSR/consent/retention surfaces). Inserted after analytics — the
  // same producer → consumer adjacency the 057 insertion pinned: the
  // governance boards READ the operating modules' registers (the
  // DATA-SLOT law), never re-derive them.
  {
    id: "governance",
    label: { ar: "الحوكمة والامتثال", en: "Governance & compliance" },
    icon: "gavel",
  },
  { id: "partners", label: { ar: "الجهات", en: "Partners" }, icon: "users" },
  { id: "settings", label: { ar: "الإعدادات", en: "Settings" }, icon: "settings" },
  { id: "hr", label: { ar: "الموظفون والرواتب", en: "HR & Payroll" }, icon: "users-round" },
  // PHASE-060 (W-180 — T-07, D-01): THE SIXTEENTH GROUP — the pricing
  // shell (the contract price agreements + the formula rules + the channel
  // registry; the W-180 delivery carries the agreements item, the W-182
  // delivery carries the channels item — the W-188 wave carries the
  // remaining rules console only).
  { id: "pricing", label: { ar: "التسعير", en: "Pricing" }, icon: "scale" },
  // PHASE-064 (W-252 — T-04, D-12): THE EIGHTEENTH GROUP — the AI family
  // (الذكاء الاصطناعي — the fifth Wave-4 pillar, CR-34's own
  // register-recorded reversal of the documented non-goal #9). Inserted
  // LAST — the AI surfaces READ the operating modules' registers through
  // the whitelisted tools (the DATA-SLOT law the 058 governance insertion
  // pinned) and assist the human acts under INV-045's four clauses; the
  // family's items land at their own waves (the copilot THIS wave; the OCR
  // queue, the suggestions review, the settings + audit at theirs). The
  // `sparkles` glyph is a NON-DIRECTIONAL registry icon (one-line review
  // entry, tested AR+EN like every nav icon).
  { id: "ai", label: { ar: "الذكاء الاصطناعي", en: "AI" }, icon: "sparkles" },
];

/**
 * Registry — shipped items (routes that exist today): PHASE-005 admin
 * surfaces + PHASE-006 master data (partners/inventory groups). Business
 * items join their phases (see module doc). Feature keys are the exact
 * FEATURE_CATALOG strings; permissions the exact seeded matrix keys.
 */
export const NAV_ITEMS: readonly NavItem[] = [
  // home group — T19-WEB (PHASE-014): the owner/CEO dashboard moved to its
  // own /dashboard route (PAGE_ARCHETYPES §1, NAVIGATION_MODEL §5 landing
  // pages) and is now entitlement-gated (reporting.dashboards, FEATURE_CATALOG
  // §reporting) + permission-gated (the workspace runs reporting.reports.run
  // reports); "/" stays the home tiles page and redirects entitled users to
  // /dashboard server-side. The notifications inbox is the second home item —
  // self-plane (SESSION_ROUTES, matrix carries no key), so it renders for
  // every member and is never feature-gated.
  {
    id: "home.dashboard",
    parentGroup: "home",
    label: { ar: "لوحة المعلومات", en: "Dashboard" },
    icon: "home",
    route: "/dashboard",
    featureKey: "reporting.dashboards",
    permission: "reporting.reports.run",
    branchScoped: false,
    archetype: "dashboard",
    shortcut: "g h",
    order: 10,
  },
  {
    id: "notifications.inbox",
    parentGroup: "home",
    label: { ar: "الإشعارات", en: "Notifications" },
    icon: "inbox",
    route: "/notifications",
    branchScoped: false,
    archetype: "list-search",
    order: 20,
  },
  // home group — PHASE-052 (W-48 — T-13, OA-04): the workflow family's
  // two home surfaces. The approvals inbox is NAVIGATION_MODEL §1's own
  // "approvals queue (if approver)" member — the PENDING work with the
  // aging indicators and the quick actions (the permission key is the
  // 0130-seeded matrix §3.30 inbox key; the flag the D-04 base unit —
  // an unentitled tenant never sees the surface). The tasks lane is the
  // self plane's own landing (the tasks routes are SESSION_ROUTES — the
  // actor law is the engine's own floor, so no permission key; the
  // composable `workflow.tasks` unit gates it).
  {
    id: "workflow.approvals",
    parentGroup: "home",
    label: { ar: "صندوق الموافقات", en: "Approvals inbox" },
    icon: "circle-check",
    route: "/workflow/approvals",
    featureKey: "workflow.engine",
    permission: "workflow.inbox.act",
    branchScoped: false,
    archetype: "list-search",
    order: 35,
  },
  {
    id: "workflow.tasks",
    parentGroup: "home",
    label: { ar: "مهامي", en: "My tasks" },
    icon: "calendar-check",
    route: "/workflow/tasks",
    featureKey: "workflow.tasks",
    branchScoped: false,
    archetype: "list-search",
    order: 40,
  },
  // home group — PHASE-059 (W-164 — T-12, D-13): the system-health panel —
  // the tenant plane's self-scoped read (SESSION_ROUTES, the BR-039
  // derived-only law: every tenant member reads their own aggregate; NO
  // permission key, NO feature gate — the notifications.inbox precedent,
  // the matrix §3.35's own letter). The honest aggregates only: queue
  // depths + the oldest job lag + the active published incident notices +
  // the caller's own quota usage — never another tenant's data.
  {
    id: "home.system-health",
    parentGroup: "home",
    label: { ar: "حالة النظام", en: "System health" },
    icon: "activity",
    route: "/system-health",
    branchScoped: false,
    archetype: "dashboard",
    order: 45,
  },
  // home group — PHASE-062 (W-221 — T-13, D-12): the guidance family's
  // two home surfaces — the in-app changelog (TB-22 — "what's new") and
  // the help center (TB-17/UX-03). Both are SESSION-PLANE reads (the
  // 0228 least-privilege floor's own letter: the guidance layer rides
  // the session plane — core UX, never new permission walls, never a
  // feature gate: the accessibility floor renders for EVERY tenant).
  {
    id: "home.whats-new",
    parentGroup: "home",
    label: { ar: "ما الجديد", en: "What's new" },
    icon: "sparkles",
    route: "/whats-new",
    branchScoped: false,
    archetype: "list-search",
    order: 50,
  },
  {
    id: "home.help",
    parentGroup: "home",
    label: { ar: "مركز المساعدة", en: "Help center" },
    icon: "help-circle",
    route: "/help",
    branchScoped: false,
    archetype: "settings",
    order: 55,
  },
  // sales group — PHASE-012 (T13-UI): the quote-to-cash chain. Quotes and
  // orders share ONE workspace (/sales/quotes); deliveries, invoices and
  // credit notes are separate transaction-entry screens; /sales/ar carries
  // the aging/statement/open-items views (the receipts money leg rides the
  // treasury group's existing surface). Feature keys are the exact
  // FEATURE_CATALOG §9 strings; permissions the exact seeded matrix keys the
  // sales controller enforces on every route (matrix §3.2).
  {
    id: "sales.quotes",
    parentGroup: "sales",
    label: { ar: "عروض الأسعار وأوامر البيع", en: "Quotations & orders" },
    icon: "file-text",
    route: "/sales/quotes",
    featureKey: "sales.quotations",
    permission: "sales.quotations.view",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 10,
  },
  {
    id: "sales.deliveries",
    parentGroup: "sales",
    label: { ar: "سندات التسليم", en: "Delivery notes" },
    icon: "boxes",
    route: "/sales/deliveries",
    featureKey: "sales.deliveries",
    permission: "sales.deliveries.view",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 20,
  },
  {
    id: "sales.invoices",
    parentGroup: "sales",
    label: { ar: "فواتير البيع", en: "Sales invoices" },
    icon: "receipt",
    route: "/sales/invoices",
    featureKey: "sales.invoices",
    permission: "sales.invoices.view",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 30,
  },
  {
    id: "sales.credit_notes",
    parentGroup: "sales",
    label: { ar: "الإشعارات الدائنة", en: "Credit notes" },
    icon: "file-minus",
    route: "/sales/credit-notes",
    featureKey: "sales.credit_notes",
    permission: "sales.credit_notes.view",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 40,
  },
  {
    id: "sales.ar",
    parentGroup: "sales",
    label: { ar: "حسابات العملاء", en: "Receivables" },
    icon: "ledger",
    route: "/sales/ar",
    featureKey: "sales.receivables_aging",
    permission: "sales.invoices.view",
    branchScoped: false,
    archetype: "list-search",
    order: 50,
  },
  // PHASE-060 (W-176 — T-03, D-01): the opportunity pipeline board —
  // the CRM group's FIRST item. The `crm.depth` feature key (0206-seeded,
  // template-composable) + the `crm.opportunities` permission key
  // (0206-seeded, matrix §3.36) gate it; the board's weighted header is
  // INV-043's shared derivation. The LEAD board at /crm/pipeline is
  // untouched (audit §21) — the two boards coexist (the leads feed the
  // opportunities through the source-lead link).
  {
    id: "crm.opportunities",
    parentGroup: "crm",
    label: { ar: "فرص البيع", en: "Opportunity pipeline" },
    icon: "route",
    route: "/crm/opportunities",
    featureKey: "crm.depth",
    permission: "crm.opportunities",
    branchScoped: false,
    archetype: "dashboard",
    order: 10,
  },
  // PHASE-060 (W-177 — T-04, D-04): the campaigns console — the CRM
  // group's second item. The `crm.depth` feature key + the 0206-seeded
  // `crm.campaigns` permission key gate it. The register + the
  // LEAD|PARTNER attribution members + the memo costs (never
  // auto-posted — the honest boundary) + the ROI read (the documented
  // 30-day attribution window). NAV_ITEMS 180 → 181.
  {
    id: "crm.campaigns",
    parentGroup: "crm",
    label: { ar: "الحملات التسويقية", en: "Campaigns" },
    icon: "pie-chart",
    route: "/crm/campaigns",
    featureKey: "crm.depth",
    permission: "crm.campaigns",
    branchScoped: false,
    archetype: "list-search",
    order: 20,
  },
  // pos group — PHASE-061 (W-203 — T-13, D-14): THE SEVENTEENTH GROUP's
  // THREE rows — the POS & Retail depth family's back-office consoles
  // (D-14: the loyalty admin + the gift-card register + the hardware
  // settings panel; the e-receipt defaults + the api-token admin + the
  // scale rules ride the hardware panel's tabs). The 0215-seeded
  // `pos.retail_suite` flag + the 0215-seeded pos.* permission keys gate
  // every row; NAV_ITEMS 188 → 191 · NAV_GROUPS 16 → 17.
  {
    id: "pos.loyalty",
    parentGroup: "pos",
    label: { ar: "برامج الولاء", en: "Loyalty programs" },
    icon: "stamp",
    route: "/pos/loyalty",
    featureKey: "pos.retail_suite",
    permission: "pos.loyalty",
    branchScoped: false,
    archetype: "list-search",
    order: 10,
  },
  {
    id: "pos.gift_cards",
    parentGroup: "pos",
    label: { ar: "بطاقات الهدايا", en: "Gift cards" },
    icon: "wallet-cards",
    route: "/pos/gift-cards",
    featureKey: "pos.retail_suite",
    permission: "pos.gift_cards",
    branchScoped: false,
    archetype: "list-search",
    order: 20,
  },
  {
    id: "pos.hardware",
    parentGroup: "pos",
    label: { ar: "عتاد نقاط البيع", en: "POS hardware" },
    icon: "printer",
    route: "/pos/hardware",
    featureKey: "pos.retail_suite",
    permission: "pos.hardware",
    branchScoped: false,
    archetype: "settings",
    order: 30,
  },
  // PHASE-027 (wave F): installment plans — the v2.0 registry row
  // `sales.installment-plans` (NAVIGATION_MODEL §1.1): featureKey the
  // FEATURE_CATALOG `installments.plans` string; permission the exact
  // seeded §3.13 viewer key. Plan creation runs as the §9 wizard under the
  // module route (the fixed-assets one-item-many-screens shape).
  {
    id: "sales.installment-plans",
    parentGroup: "sales",
    label: { ar: "خطة الأقساط", en: "Installment plans" },
    icon: "wallet-cards",
    route: "/installments",
    featureKey: "installments.plans",
    permission: "installments.plans.view",
    branchScoped: false,
    archetype: "list-search",
    order: 40,
  },
  // PHASE-017 (T6): the workshop job-card workspace — a sales-module
  // document (بطاقة عمل); pruned for tenants without the feature key.
  {
    id: "sales.job_cards",
    parentGroup: "sales",
    label: { ar: "بطاقات العمل", en: "Job cards" },
    icon: "wrench",
    route: "/job-cards",
    featureKey: "sales.job_cards",
    permission: "sales.job_cards.manage",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 55,
  },
  // PHASE-017 (T12): commission runs + per-rep rules.
  {
    id: "sales.commissions",
    parentGroup: "sales",
    label: { ar: "العمولات", en: "Commissions" },
    icon: "percent",
    route: "/sales/commissions",
    featureKey: "sales.commissions",
    permission: "sales.commissions.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 60,
  },
  // PHASE-039 returns & collections rows (matrix §3.2/§3.3; the seeded
  // 0055/0056/0059 keys): the customer RMA + warranty workspace (the
  // warranties ride the returns screen as its second tab) and the dunning
  // engine's collections workspace (letters/policies/actions/credit
  // reviews/agencies).
  {
    id: "sales.returns",
    parentGroup: "sales",
    label: { ar: "مرتجعات البيع", en: "Sales returns" },
    icon: "undo-2",
    route: "/sales/returns",
    featureKey: "sales.rma",
    permission: "sales.rma.read",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 70,
  },
  {
    id: "sales.dunning",
    parentGroup: "sales",
    label: { ar: "التحصيل والمطالبات", en: "Collections & dunning" },
    icon: "hourglass",
    route: "/sales/dunning",
    featureKey: "sales.dunning",
    permission: "sales.dunning.manage",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 80,
  },
  // PHASE-060 (W-178 — T-05, D-06): the territories console — the
  // geographic/rule tree + the partner/rep assignment windows (THE
  // OVERLAP LAW at the service layer). The `crm.depth` feature key +
  // the 0206-seeded `sales.territories` permission key gate it.
  // NAV_ITEMS 181 → 182.
  {
    id: "sales.territories",
    parentGroup: "sales",
    label: { ar: "مناطق البيع", en: "Territories" },
    icon: "map-pin",
    route: "/sales/territories",
    featureKey: "crm.depth",
    permission: "sales.territories",
    branchScoped: false,
    archetype: "list-search",
    order: 85,
  },
  // PHASE-060 (W-178 — T-05, D-05): the sales-targets console — the
  // REP|TEAM|TERRITORY × period register with the vs-actual read through
  // the 057 dataset law (the governed sales dataset through the
  // executor — never raw SQL at the surface; the honest N/A records
  // render for the unresolved rep lane + the team axis).
  // NAV_ITEMS 182 → 183.
  {
    id: "sales.targets",
    parentGroup: "sales",
    label: { ar: "أهداف المبيعات", en: "Sales targets" },
    icon: "bar-chart",
    route: "/sales/targets",
    featureKey: "crm.depth",
    permission: "sales.targets",
    branchScoped: false,
    archetype: "dashboard",
    order: 90,
  },
  // PHASE-060 (W-185 — T-12, D-13): the sales-forecast console — the
  // weighted pipeline (INV-043's shared derivation) beside the
  // trailing-closed-months history baseline + the per-period snapshot
  // register (the 0202 append-only table). The `crm.depth` feature key
  // + the 0206-seeded `sales.forecasts` permission key gate it.
  // NAV_ITEMS 185 → 186.
  {
    id: "sales.forecasts",
    parentGroup: "sales",
    label: { ar: "توقعات المبيعات", en: "Sales forecast" },
    icon: "trending-up",
    route: "/sales/forecasts",
    featureKey: "crm.depth",
    permission: "sales.forecasts",
    branchScoped: false,
    archetype: "dashboard",
    order: 95,
  },
  // PHASE-060 (W-180 — T-07, D-08): the contract price agreements
  // console — the register + THE RESOLUTION PRECEDENCE ENGINE's probe
  // (the full trace preview: agreement > channel price > the BR-003
  // chain). The `crm.depth` feature key + the 0206-seeded
  // `pricing.agreements` permission key gate it. NAV_ITEMS 183 → 184;
  // the group count 15 (the pricing shell's FIRST item).
  {
    id: "pricing.agreements",
    parentGroup: "pricing",
    label: { ar: "اتفاقيات الأسعار", en: "Price agreements" },
    icon: "receipt-text",
    route: "/pricing/agreements",
    featureKey: "crm.depth",
    permission: "pricing.agreements",
    branchScoped: false,
    archetype: "list-search",
    order: 10,
  },
  // PHASE-060 (W-182 — T-09, D-01/D-10): the governed sales-channel
  // registry console — the pricing shell's THIRD item (the W-188 wave
  // carries the remaining rules console). The `crm.depth` feature key +
  // the 0206-seeded `sales.channels` permission key gate it.
  // NAV_ITEMS 184 → 185.
  {
    id: "pricing.channels",
    parentGroup: "pricing",
    label: { ar: "قنوات البيع", en: "Sales channels" },
    icon: "store",
    route: "/pricing/channels",
    featureKey: "crm.depth",
    permission: "sales.channels",
    branchScoped: false,
    archetype: "list-search",
    order: 20,
  },
  // PHASE-060 (W-188 — T-15, D-09): the formula-rules console — the
  // price-list formula register (the W-181 API's own web plane: the
  // rules CRUD + THE PREVIEW — the parity law's surface) — the pricing
  // shell's THIRD item, the remaining screen of the wave ledger's own
  // row. The `crm.depth` feature key + the 0206-seeded `pricing.rules`
  // permission key gate it. NAV_ITEMS 187 → 188.
  {
    id: "pricing.rules",
    parentGroup: "pricing",
    label: { ar: "قواعد الصيغ", en: "Formula rules" },
    icon: "calculator",
    route: "/pricing/rules",
    featureKey: "crm.depth",
    permission: "pricing.rules",
    branchScoped: false,
    archetype: "list-search",
    order: 30,
  },
  // settings group — the PHASE-003/004 admin surfaces (real routes today)
  {
    id: "settings.users",
    parentGroup: "settings",
    label: { ar: "المستخدمون", en: "Users" },
    icon: "users",
    route: "/users",
    featureKey: "platform.users_roles",
    permission: "identity.users.view",
    branchScoped: false,
    archetype: "list-search",
    order: 10,
  },
  {
    id: "settings.roles",
    parentGroup: "settings",
    label: { ar: "الأدوار", en: "Roles" },
    icon: "shield",
    route: "/roles",
    featureKey: "platform.users_roles",
    permission: "identity.users.view",
    branchScoped: false,
    archetype: "list-search",
    order: 20,
  },
  {
    id: "settings.branches",
    parentGroup: "settings",
    label: { ar: "الفروع", en: "Branches" },
    icon: "building",
    route: "/branches",
    featureKey: "platform.branches",
    permission: "tenancy.branches.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 30,
  },
  {
    id: "settings.tenant",
    parentGroup: "settings",
    label: { ar: "إعدادات المنشأة", en: "Workspace settings" },
    icon: "settings",
    route: "/settings",
    permission: "tenancy.settings.manage",
    branchScoped: false,
    archetype: "settings",
    order: 40,
  },
  {
    id: "settings.sessions",
    parentGroup: "settings",
    label: { ar: "الجلسات", en: "Sessions" },
    icon: "lock",
    route: "/sessions",
    permission: "identity.sessions.revoke",
    branchScoped: false,
    archetype: "list-search",
    order: 50,
  },
  {
    id: "settings.mfa",
    parentGroup: "settings",
    label: { ar: "التحقق بخطوتين", en: "Two-factor auth" },
    icon: "shield",
    route: "/mfa",
    permission: "identity.mfa.manage",
    branchScoped: false,
    archetype: "settings",
    order: 60,
  },
  {
    id: "settings.support",
    parentGroup: "settings",
    label: { ar: "جلسات الدعم", en: "Support sessions" },
    icon: "mail",
    route: "/support-sessions",
    permission: "tenancy.settings.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 70,
  },
  // PHASE-024 T8: the tenant-admin audit review console — permission-gated
  // only (no featureKey), the settings.support/platform.audit declaration
  // rule; the cross-tenant console stays at platform/audit.
  {
    id: "settings.audit",
    parentGroup: "settings",
    label: { ar: "سجل التدقيق", en: "Audit review" },
    icon: "file-text",
    route: "/audit",
    permission: "audit.view",
    branchScoped: false,
    archetype: "list-search",
    order: 75,
  },
  // PHASE-040 T-08 (§2.8): the data import & migration hub — the seven-kind
  // toolkit wizard (COA, opening balances, fixed assets, employees, price
  // lists, contracts, budget grids), saved mappings, and the IN-26
  // QuickBooks/Odoo/Excel-generic adapter templates. The plan gate is
  // migration 0060 §8's platform.data_migration grant (business +
  // enterprise — the 0051 tier-4 precedent); the permission is the seeded
  // configuration.imports.manage (matrix §3.18).
  {
    id: "settings.imports",
    parentGroup: "settings",
    label: { ar: "استيراد البيانات والترحيل", en: "Data import & migration" },
    icon: "file-up",
    route: "/settings/imports",
    featureKey: "platform.data_migration",
    permission: "configuration.imports.manage",
    branchScoped: false,
    archetype: "wizard",
    order: 80,
  },
  // PHASE-041 T-10 (§2.2/§2.8): the communications hub — the settings back
  // office (message templates channel×locale×module + provider selection/
  // credentials/market senders + the tenant-default preference matrix).
  // The route rides communication.templates.manage (matrix §3.19) under the
  // ALL-plans communication.outbound feature (the SANDBOX defaults show
  // honestly on every plan; paid provider selections fail closed
  // server-side). The unified inbox is the second home item — a workspace
  // surface (UX-14/IN-16) gated by communication.inbox.read.
  {
    id: "settings.communication",
    parentGroup: "settings",
    label: { ar: "مركز الاتصالات", en: "Communications" },
    icon: "send",
    route: "/settings/communication",
    featureKey: "communication.outbound",
    permission: "communication.templates.manage",
    branchScoped: false,
    archetype: "settings",
    order: 85,
  },
  {
    id: "communication.inbox",
    parentGroup: "home",
    label: { ar: "صندوق الاتصالات الموحد", en: "Communications inbox" },
    icon: "inbox",
    route: "/communication/inbox",
    permission: "communication.inbox.read",
    branchScoped: false,
    archetype: "list-search",
    order: 30,
  },
  // partners group — PHASE-006 master data (T11): partner directory + the
  // opening-balance DRAFT capture console. Feature keys are the exact
  // FEATURE_CATALOG strings; permissions the exact seeded matrix keys.
  {
    id: "partners.directory",
    parentGroup: "partners",
    label: { ar: "دليل الجهات", en: "Partner directory" },
    icon: "users",
    route: "/partners",
    featureKey: "partners.directory",
    permission: "partners.view",
    branchScoped: false,
    archetype: "list-search",
    shortcut: "g p",
    order: 10,
  },
  {
    id: "partners.opening_balances",
    parentGroup: "partners",
    label: { ar: "الأرصدة الافتتاحية", en: "Opening balances" },
    icon: "ledger",
    route: "/opening-balances",
    featureKey: "partners.directory",
    permission: "partners.view",
    branchScoped: false,
    archetype: "list-search",
    order: 20,
  },
  // PHASE-017 (T5): the per-partner vehicle registry (سجل المركبات).
  {
    id: "partners.vehicles",
    parentGroup: "partners",
    label: { ar: "المركبات", en: "Vehicles" },
    icon: "car",
    route: "/vehicles",
    featureKey: "partners.directory",
    permission: "partners.vehicles.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 30,
  },
  // PHASE-060 (W-187 — T-14, D-15): the credit-scoring console — the
  // latest score per partner (the three documented factors) + the 039
  // credit-risk profile + the append-only history + the trigger laws'
  // review tasks (the crm_tasks substrate). The `crm.depth` feature key
  // + the 0206-seeded `partners.credit_scoring` permission key gate it.
  // NAV_ITEMS 186 → 187.
  {
    id: "partners.credit",
    parentGroup: "partners",
    label: { ar: "التقييم الائتماني", en: "Credit scoring" },
    icon: "shield",
    route: "/partners/credit",
    featureKey: "crm.depth",
    permission: "partners.credit_scoring",
    branchScoped: false,
    archetype: "dashboard",
    order: 40,
  },
  // inventory group — PHASE-006 master data (T11): item master + price lists
  // + bulk import/export. Sub-routes (/new, /[id]) launch from the lists.
  {
    id: "items.item_master",
    parentGroup: "inventory",
    label: { ar: "الأصناف", en: "Items" },
    icon: "boxes",
    route: "/inventory/items",
    featureKey: "items.item_master",
    permission: "items.view",
    branchScoped: false,
    archetype: "list-search",
    shortcut: "g i",
    order: 10,
  },
  {
    id: "items.price_lists",
    parentGroup: "inventory",
    label: { ar: "قوائم الأسعار", en: "Price lists" },
    icon: "banknote",
    route: "/inventory/price-lists",
    featureKey: "items.price_lists",
    permission: "items.view",
    branchScoped: false,
    archetype: "list-search",
    order: 20,
  },
  {
    id: "items.import_export",
    parentGroup: "inventory",
    label: { ar: "استيراد وتصدير", en: "Import & export" },
    icon: "file-check",
    route: "/inventory/import",
    featureKey: "items.import_export",
    permission: "items.import.run",
    branchScoped: false,
    archetype: "wizard",
    order: 30,
  },
  // inventory group — PHASE-010 (T14-UI): warehousing + the stock ledger
  // surfaces. Feature keys are the exact FEATURE_CATALOG strings
  // (inventory.*); permissions the exact seeded matrix keys the inventory
  // controller enforces on every route (matrix §3.5).
  {
    id: "inventory.warehouses",
    parentGroup: "inventory",
    label: { ar: "المستودعات", en: "Warehouses" },
    icon: "building",
    route: "/inventory/warehouses",
    featureKey: "inventory.multi_warehouse",
    permission: "inventory.stock.view",
    branchScoped: false,
    archetype: "list-search",
    order: 40,
  },
  {
    id: "inventory.stock",
    parentGroup: "inventory",
    label: { ar: "الأرصدة المتوفرة", en: "Stock on hand" },
    icon: "boxes",
    route: "/inventory/stock",
    featureKey: "inventory.stock_ledger",
    permission: "inventory.stock.view",
    branchScoped: false,
    archetype: "list-search",
    order: 50,
  },
  {
    id: "inventory.moves",
    parentGroup: "inventory",
    label: { ar: "حركات المخزون", en: "Stock movements" },
    icon: "arrow-left-right",
    route: "/inventory/moves",
    featureKey: "inventory.stock_ledger",
    permission: "inventory.moves.view",
    branchScoped: false,
    archetype: "list-search",
    order: 60,
  },
  {
    id: "inventory.transfers",
    parentGroup: "inventory",
    label: { ar: "تحويلات المخزون", en: "Stock transfers" },
    icon: "truck",
    route: "/inventory/transfers",
    featureKey: "inventory.stock_transfers",
    permission: "inventory.transfers.view",
    branchScoped: false,
    archetype: "list-search",
    order: 70,
  },
  {
    id: "inventory.counts",
    parentGroup: "inventory",
    label: { ar: "جرد المخزون", en: "Stock counting" },
    icon: "check",
    route: "/inventory/counting",
    featureKey: "inventory.stock_counts",
    permission: "inventory.counts.view",
    branchScoped: false,
    archetype: "wizard",
    order: 80,
  },
  // PHASE-035 (T-02/T-03): the batch/expiry and serial surfaces (audit
  // EVAL-F-1) — the backing API (GET/POST /inventory/batches, /serials)
  // shipped in PHASE-010/018 but no screen ever registered, so tracking
  // tenants reached batches/serials only as columns on the movements list.
  // Feature keys = the exact FEATURE_CATALOG capabilities (batch_tracking /
  // serial_tracking — business+enterprise); permissions = the exact seeded
  // keys the controller enforces on the list routes (inventory.moves.view;
  // the manage actions stay inventory.tracking.manage inside the screens).
  {
    id: "inventory.batches",
    parentGroup: "inventory",
    label: { ar: "الدفعات والصلاحية", en: "Batches & expiry" },
    icon: "calendar-clock",
    route: "/inventory/batches",
    featureKey: "inventory.batch_tracking",
    permission: "inventory.moves.view",
    branchScoped: false,
    archetype: "list-search",
    order: 90,
  },
  {
    id: "inventory.serials",
    parentGroup: "inventory",
    label: { ar: "الأرقام التسلسلية", en: "Serial numbers" },
    icon: "barcode",
    route: "/inventory/serials",
    featureKey: "inventory.serial_tracking",
    permission: "inventory.moves.view",
    branchScoped: false,
    archetype: "list-search",
    order: 100,
  },
  // PHASE-035 (T-04): the inventory-adjustments read surface (audit
  // EVAL-F-2): a dedicated list over the existing adjustment journal flow
  // (previously reachable only through stock counts). READ surface only —
  // posting stays in the count wizard (design intent preserved; the phase
  // doc records it). Rides the stock-ledger capability like stock/moves;
  // permission = the seeded key the list route enforces.
  {
    id: "inventory.adjustments",
    parentGroup: "inventory",
    label: { ar: "تسويات المخزون", en: "Stock adjustments" },
    icon: "arrow-left-right",
    route: "/inventory/adjustments",
    featureKey: "inventory.stock_ledger",
    permission: "inventory.stock.view",
    branchScoped: false,
    archetype: "list-search",
    order: 110,
  },
  // PHASE-044 (T-16): the WMS surfaces (§2.17) — the location tree, the
  // pick waves, the cycle-count workspace, ABC, and the quarantine board.
  // Feature keys = the exact FEATURE_CATALOG strings seeded in 0071 §3
  // (business + enterprise; the distribution/wholesale templates require
  // them by default); permissions = the exact seeded matrix keys the wms
  // controller enforces on every route (0071 §1).
  {
    id: "inventory.locations",
    parentGroup: "inventory",
    label: { ar: "مواقع المستودع", en: "Warehouse locations" },
    icon: "map-pin",
    route: "/inventory/locations",
    featureKey: "inventory.wms",
    permission: "inventory.wms.locations",
    branchScoped: false,
    archetype: "list-search",
    order: 120,
  },
  {
    id: "inventory.pick_waves",
    parentGroup: "inventory",
    label: { ar: "موجات الانتقاء", en: "Pick waves" },
    icon: "route",
    route: "/inventory/pick-waves",
    featureKey: "inventory.picking",
    permission: "inventory.wms.picking",
    branchScoped: false,
    archetype: "list-search",
    order: 130,
  },
  {
    id: "inventory.cycle_counts",
    parentGroup: "inventory",
    label: { ar: "الجرد الدوري", en: "Cycle counts" },
    icon: "calendar-check",
    route: "/inventory/cycle-counts",
    featureKey: "inventory.cycle_counts",
    permission: "inventory.cycle_counts",
    branchScoped: false,
    archetype: "wizard",
    order: 140,
  },
  {
    id: "inventory.abc",
    parentGroup: "inventory",
    label: { ar: "تصنيف ABC", en: "ABC classification" },
    icon: "bar-chart",
    route: "/inventory/abc",
    featureKey: "inventory.abc",
    permission: "inventory.abc",
    branchScoped: false,
    archetype: "report",
    order: 150,
  },
  {
    id: "inventory.quarantine",
    parentGroup: "inventory",
    label: { ar: "لوحة الحجر الصحي", en: "Quarantine board" },
    icon: "shield",
    route: "/inventory/quarantine",
    featureKey: "inventory.quarantine",
    permission: "inventory.quarantine",
    branchScoped: false,
    archetype: "list-search",
    order: 160,
  },
  // accounting group — PHASE-007 surfaces (matrix §3.1; archetype ids per
  // PAGE_ARCHETYPES; permission = the exact seeded keys).
  {
    id: "accounting.chart_of_accounts",
    parentGroup: "accounting",
    label: { ar: "دليل الحسابات", en: "Chart of accounts" },
    icon: "list-ordered",
    route: "/accounting/accounts",
    featureKey: "accounting.chart_of_accounts",
    permission: "accounting.accounts.view",
    branchScoped: false,
    archetype: "create-edit",
    order: 10,
  },
  {
    id: "accounting.journal_entries",
    parentGroup: "accounting",
    label: { ar: "قيود اليومية", en: "Journal entries" },
    icon: "file-text",
    route: "/accounting/journals",
    featureKey: "accounting.journal_entries",
    permission: "accounting.journal_entries.view",
    branchScoped: false,
    archetype: "transaction-entry",
    shortcut: "g j",
    order: 20,
  },
  {
    id: "accounting.general_ledger",
    parentGroup: "accounting",
    label: { ar: "دفتر الأستاذ العام", en: "General ledger" },
    icon: "book-check",
    route: "/accounting/gl",
    featureKey: "accounting.general_ledger",
    permission: "accounting.journal_entries.view",
    branchScoped: false,
    archetype: "list-search",
    order: 30,
  },
  {
    id: "accounting.fiscal_calendar",
    parentGroup: "accounting",
    label: { ar: "الفترات المالية", en: "Fiscal calendar" },
    icon: "calendar",
    route: "/accounting/periods",
    featureKey: "accounting.fiscal_calendar",
    permission: "accounting.journal_entries.view",
    branchScoped: false,
    archetype: "list-search",
    order: 40,
  },
  // PHASE-053 (W-63 — T-12's web half, PP-09): the closing checklist
  // console — the tenant's own persisted close plan per period (the
  // verify/waive acts + THE CLOSE ACT driving the standing machinery)
  // + the group-close orchestration board (A-04). The permission is
  // the W-52-seeded period close/compare plane's own key; the flag is
  // the fiscal-calendar unit (the close rides the calendar).
  {
    id: "accounting.closing",
    parentGroup: "accounting",
    label: { ar: "إغلاق الفترات", en: "Period close" },
    icon: "clipboard-check",
    route: "/accounting/closing",
    featureKey: "accounting.fiscal_calendar",
    permission: "accounting.periods.compare",
    branchScoped: false,
    archetype: "list-search",
    order: 45,
  },
  // PHASE-053 (W-63 — T-13): the analytic-dimensions admin — the
  // definitions register (the HOT/BAG XOR law, the EMPLOYEE slot's
  // employees-registry value source) + the INV-038 configuration
  // surface (the per-account required-dimensions the posting engine
  // enforces at 6c). The flag/permission are the W-52-seeded plane's
  // own pair (accounting.dimensions / accounting.dimensions.manage).
  {
    id: "accounting.dimensions",
    parentGroup: "accounting",
    label: { ar: "الأبعاد التحليلية", en: "Analytic dimensions" },
    icon: "shapes",
    route: "/accounting/dimensions",
    featureKey: "accounting.dimensions",
    permission: "accounting.dimensions.manage",
    branchScoped: false,
    archetype: "create-edit",
    order: 46,
  },
  // PHASE-053 (W-63 — T-13): the partner-netting document UI — the
  // dual-role partner's AR/AP open items (the subledger's own grouping
  // + the register's remaining), the pairs builder (the G-69 zero-sum
  // header figures) and the approval-gated lifecycle (submit → approve
  // → the paired posting).
  {
    id: "accounting.netting",
    parentGroup: "accounting",
    label: { ar: "مقاصة الذمم", en: "Partner netting" },
    icon: "arrow-left-right",
    route: "/accounting/netting",
    featureKey: "accounting.netting",
    permission: "accounting.netting.manage",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 47,
  },
  // PHASE-053 (W-63 — T-13): the intercompany voucher UI — the paired
  // per-tenant vouchers (G-70 — mirrored and sign-inverted, zero
  // cross-tenant writes) + the counterparty inbox (the trade links:
  // propose → match (the tenant's own tolerance DATA) → in-transit →
  // received) + the clearance statement (كشف المقاصة).
  {
    id: "accounting.intercompany",
    parentGroup: "accounting",
    label: { ar: "الحسابات بين الشركات", en: "Intercompany" },
    icon: "git-compare-arrows",
    route: "/accounting/intercompany",
    featureKey: "accounting.intercompany",
    permission: "accounting.intercompany.manage",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 48,
  },
  // PHASE-053 (W-63 — T-13 + the book picker): the financial-statements
  // board — the segment picker (the ACTIVE dimensions with their
  // registered values; the consolidated default) + the book picker
  // (IFRS the default base — the NULL tag IS the IFRS pillar; ZAKAT =
  // base + the tenant-authored reconciling entries) over the segment
  // P&L · the indirect cash-flow · the one-click period compare.
  {
    id: "accounting.statements",
    parentGroup: "accounting",
    label: { ar: "القوائم المالية", en: "Financial statements" },
    icon: "bar-chart",
    route: "/accounting/statements",
    featureKey: "accounting.dualbook",
    permission: "accounting.journal_entries.view",
    branchScoped: false,
    archetype: "list-search",
    order: 49,
  },
  {
    id: "accounting.approvals",
    parentGroup: "accounting",
    label: { ar: "الاعتمادات", en: "Approvals" },
    icon: "circle-check",
    route: "/accounting/approvals",
    featureKey: "accounting.approvals",
    permission: "accounting.journal_entries.approve",
    branchScoped: false,
    archetype: "list-search",
    order: 50,
  },
  {
    id: "accounting.exchange_rates",
    parentGroup: "accounting",
    label: { ar: "أسعار الصرف", en: "Exchange rates" },
    icon: "banknote",
    route: "/accounting/rates",
    featureKey: "accounting.multi_currency",
    permission: "accounting.journal_entries.view",
    branchScoped: false,
    archetype: "list-search",
    order: 60,
  },
  // PHASE-026 (T13-UI): fixed assets & depreciation. The v2.0 registry row
  // `accounting.fixed-assets` (NAVIGATION_MODEL §1.1): featureKey is the
  // FEATURE_CATALOG §19 `fixed_assets.register` string; permission the exact
  // seeded §3.11 viewer key. One top-level item — the sub-surfaces
  // (categories, depreciation runs, disposals, reports) are in-screen tabs
  // under the module route, the manufacturing decision-8 precedent.
  {
    id: "accounting.fixed-assets",
    parentGroup: "accounting",
    label: { ar: "الأصول الثابتة", en: "Fixed assets" },
    icon: "building",
    route: "/fixed-assets",
    featureKey: "fixed_assets.register",
    permission: "fixed_assets.assets.view",
    branchScoped: false,
    archetype: "list-search",
    order: 70,
  },
  // PHASE-049 (W-20 — T-13): the maintenance board — the work-order board
  // + the plans admin + the checklist entry (the 048 board patterns; the
  // data-slot shape immune to the 045 Tabs defect). Feature key the exact
  // D-16 composable unit `assets.maintenance` (0108-seeded; the four
  // composing templates ride it); permission the W-16 viewer key the
  // board's primary read enforces (matrix §3.27). The meters / transfers /
  // scan surfaces (W-21) ride the same /assets route tree through their
  // own registry rows.
  {
    id: "assets.maintenance",
    parentGroup: "accounting",
    label: { ar: "الصيانة", en: "Maintenance" },
    icon: "settings",
    route: "/assets/maintenance",
    featureKey: "assets.maintenance",
    permission: "assets.maintenance.view",
    branchScoped: false,
    archetype: "list-search",
    order: 71,
  },
  // PHASE-049 (W-21 — T-14): the meters board — the meters register + the
  // readings log + the R-10 odometer designation + the fleet register (the
  // four expiry columns with SQL-derived days). Feature key the D-16
  // composable unit `assets.maintenance` (the composable unit the meters
  // ride — the same key as the W-20 board, 0108-seeded); permission the
  // W-18 viewer key the primary read enforces (matrix §3.27).
  {
    id: "assets.meters",
    parentGroup: "accounting",
    label: { ar: "عدادات الأصول", en: "Asset meters" },
    icon: "clock",
    route: "/assets/meters",
    featureKey: "assets.maintenance",
    permission: "assets.meters.view",
    branchScoped: false,
    archetype: "list-search",
    order: 72,
  },
  // PHASE-049 (W-21 — T-14): the transfers board — the approval ladder
  // (DRAFT → SUBMITTED → APPROVED/REJECTED) with the G-61 NBV
  // reclassification verdict on approval. Feature key the exact composable
  // unit `assets.transfer`; permission the W-18 viewer key the primary read
  // enforces (matrix §3.27).
  {
    id: "assets.transfers",
    parentGroup: "accounting",
    label: { ar: "نقل الأصول", en: "Asset transfers" },
    icon: "arrow-left-right",
    route: "/assets/transfers",
    featureKey: "assets.transfer",
    permission: "assets.transfer.view",
    branchScoped: false,
    archetype: "list-search",
    order: 73,
  },
  // PHASE-049 (W-21 — T-14): the QR scan surface + the tags admin (one
  // route carries both — the resolver and the tag register). Feature key
  // the composable unit `assets.maintenance` (the maintenance plane's own
  // unit); permission the scan resolution route's viewer key.
  {
    id: "assets.scan",
    parentGroup: "accounting",
    label: { ar: "مسح البطاقات", en: "Scan tags" },
    icon: "qr-code",
    route: "/assets/scan",
    featureKey: "assets.maintenance",
    permission: "assets.maintenance.view",
    branchScoped: false,
    archetype: "list-search",
    order: 74,
  },
  // PHASE-028 (T9): budgets — the period-column planning grid. The v2.0
  // registry row `accounting.budgets` (NAVIGATION_MODEL §1.1; ED-12):
  // featureKey the exact FEATURE_CATALOG `budgeting.budgets` string;
  // permission the exact seeded §3.13 viewer key. The register / workspace /
  // import / reports surfaces navigate through the module route tree (the
  // fixed-assets one-item-many-screens decision-8 precedent).
  {
    id: "accounting.budgets",
    parentGroup: "accounting",
    label: { ar: "الموازنات", en: "Budgets" },
    icon: "bar-chart",
    route: "/budgeting",
    featureKey: "budgeting.budgets",
    permission: "budgeting.budgets.view",
    branchScoped: false,
    archetype: "list-search",
    order: 80,
  },
  // PHASE-063 (W-236 — T-06, D-15): the season packs board — the seasonal
  // register's own surface (the plan's NAV budget's first of the +3:
  // المواسم / Season packs, group 8 المحاسبة — the budgets adjacency).
  // FeatureKey the exact W-230 closed-catalog family flag
  // `localization.seasons` (BUSINESS+ENTERPRISE, the F1 law); permission
  // the family's single 0231-seeded management key
  // `localization.seasons.manage` (the sales.rebates one-key precedent —
  // one key for the whole family's acts). The pack detail surfaces ride
  // the same /accounting/season-packs route tree (the one-item-many-
  // screens shape; the registry row's own route is the board).
  {
    id: "localization.seasons",
    parentGroup: "accounting",
    label: { ar: "المواسم", en: "Season packs" },
    icon: "calendar-days",
    route: "/accounting/season-packs",
    featureKey: "localization.seasons",
    permission: "localization.seasons.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 81,
  },
  // PHASE-063 (W-239 — T-09, D-15): the islamic finance board — the
  // murabaha/tawarruq family's own surface (the plan's NAV budget's
  // second of the +3: التمويل الإسلامي / Islamic finance, group 8
  // المحاسبة — the budgets/seasons adjacency). FeatureKey the exact
  // W-230 closed-catalog family flag `localization.islamic_finance`
  // (the 0231 underscore spelling; BUSINESS+ENTERPRISE, the F1 law);
  // permission the family's AUTHORING key
  // `localization.islamic-finance.manage` (the register read's own
  // floor — the TWO financial acts ride the SoD poster key at the
  // api's RequirePermissions, never a nav row). The contract card
  // surfaces ride the same /accounting/islamic-finance route tree
  // (the one-item-many-screens shape; the registry row's own route is
  // the board).
  {
    id: "localization.islamic-finance",
    parentGroup: "accounting",
    label: { ar: "التمويل الإسلامي", en: "Islamic finance" },
    icon: "landmark",
    route: "/accounting/islamic-finance",
    featureKey: "localization.islamic_finance",
    permission: "localization.islamic-finance.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 82,
  },
  // PHASE-048 (W-12 — T-14): the projects WBS board — the tree with the
  // dependencies and the BR-095 leaf-recomputed %-complete rollup, the
  // Gantt-ish timeline, and the EVM tab (the engine's own figures
  // rendered verbatim). Feature key the exact D-16 composable unit
  // `projects.wbs`; permission the W-8 viewer key the WBS routes enforce
  // (matrix §3.26). The contracting + fieldservice boards (W-13) ride
  // the same /projects route tree through their own registry rows.
  {
    id: "projects.wbs_board",
    parentGroup: "accounting",
    label: { ar: "لوحة هيكل تجزئة العمل", en: "Projects WBS board" },
    icon: "list-ordered",
    route: "/projects",
    featureKey: "projects.wbs",
    permission: "projects.wbs.view",
    branchScoped: false,
    archetype: "list-search",
    order: 90,
  },
  // PHASE-048 (W-13 — T-15): the projects contracting screen — the
  // certificates + retention + change orders + subcontracts tabs (the
  // W-11/W-10 engines' own figures rendered verbatim). Feature key the
  // exact D-16 composable unit `projects.contracting`; permission the
  // W-8 seeded viewer key the contracting routes enforce (matrix §3.26)
  // — the screen renders for contracting-only sessions (its pool read
  // rides the plane's own key).
  {
    id: "projects.contracting",
    parentGroup: "accounting",
    label: { ar: "تعاقدات المشاريع", en: "Projects contracting" },
    icon: "file-check",
    route: "/projects/contracting",
    featureKey: "projects.contracting",
    permission: "projects.contracting.view",
    branchScoped: false,
    archetype: "list-search",
    order: 91,
  },
  // PHASE-048 (W-13 — T-16): the field-service dispatch board — the
  // service orders' visits on one board (the status machine's own
  // stamps + the pause flag + THE SINGLE CLOCK's evaluation, BR-096).
  // Feature key the exact D-16 composable unit `projects.fieldservice`;
  // permission the W-8 seeded viewer key the fieldservice routes enforce
  // (matrix §3.26).
  {
    id: "projects.fieldservice",
    parentGroup: "accounting",
    label: { ar: "لوحة الخدمة الميدانية", en: "Field service board" },
    icon: "calendar-clock",
    route: "/projects/fieldservice",
    featureKey: "projects.fieldservice",
    permission: "projects.fieldservice.view",
    branchScoped: false,
    archetype: "list-search",
    order: 92,
  },
  // purchasing group — PHASE-011 (T13-UI): the procure-to-pay chain.
  // Feature keys are the exact FEATURE_CATALOG §9 strings; permissions the
  // exact seeded matrix keys the purchasing controller enforces (matrix
  // §3.3). Payments ride the treasury group's existing surface.
  {
    id: "purchasing.orders",
    parentGroup: "purchasing",
    label: { ar: "أوامر الشراء", en: "Purchase orders" },
    icon: "truck",
    route: "/purchasing/orders",
    featureKey: "purchasing.orders",
    permission: "purchasing.purchase_orders.view",
    branchScoped: false,
    archetype: "transaction-entry",
    shortcut: "g o",
    order: 10,
  },
  // PHASE-038 sourcing rows (matrix §3.16; FEATURE_CATALOG §9 additions —
  // the tier-4 financial-depth grants): the negotiation loop in front of
  // the PO + the collaboration layer.
  {
    id: "purchasing.rfqs",
    parentGroup: "purchasing",
    label: { ar: "طلبات عروض الأسعار", en: "RFQs & sourcing" },
    icon: "file-check",
    route: "/purchasing/rfq",
    featureKey: "purchasing.rfqs",
    permission: "purchasing.rfqs.read",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 15,
  },
  {
    id: "purchasing.blanket_orders",
    parentGroup: "purchasing",
    label: { ar: "الاتفاقيات الإطارية", en: "Blanket agreements" },
    icon: "book-check",
    route: "/purchasing/blanket-orders",
    featureKey: "purchasing.blanket_orders",
    permission: "purchasing.rfqs.read",
    branchScoped: false,
    archetype: "list-search",
    order: 16,
  },
  // manufacturing group — PHASE-042 (T-13; matrix §3.20): the manufacturing
  // execution surfaces. Until now these screens rode the industry manifests
  // + FALLBACK_CRUMBS; the routing/work-center/costing phase promotes them
  // to first-class registry rows. Feature keys are the exact 0066 §8
  // plan-grant strings (manufacturing.work_centers / manufacturing.routing /
  // manufacturing.shopfloor / manufacturing.downtime /
  // manufacturing.standard_costs); permissions mirror the route-permissions
  // rows the five controllers enforce verbatim.
  {
    id: "manufacturing.work_centers",
    parentGroup: "manufacturing",
    label: { ar: "مراكز العمل", en: "Work centers" },
    icon: "building",
    route: "/manufacturing/work-centers",
    featureKey: "manufacturing.work_centers",
    permission: "manufacturing.work_centers.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 10,
  },
  {
    id: "manufacturing.routings",
    parentGroup: "manufacturing",
    label: { ar: "مسارات الإنتاج", en: "Routings" },
    icon: "list-ordered",
    route: "/manufacturing/routings",
    featureKey: "manufacturing.routing",
    permission: "manufacturing.routings.manage",
    branchScoped: false,
    archetype: "create-edit",
    order: 20,
  },
  {
    id: "manufacturing.shopfloor",
    parentGroup: "manufacturing",
    label: { ar: "طرفية أرضية المصنع", en: "Shop-floor terminal" },
    icon: "barcode",
    route: "/manufacturing/shopfloor",
    featureKey: "manufacturing.shopfloor",
    permission: "manufacturing.shopfloor.execute",
    branchScoped: false,
    archetype: "point-of-sale",
    order: 30,
  },
  {
    id: "manufacturing.downtime",
    parentGroup: "manufacturing",
    label: { ar: "سجل التوقفات", en: "Downtime log" },
    icon: "hourglass",
    route: "/manufacturing/downtime",
    featureKey: "manufacturing.downtime",
    permission: "manufacturing.downtime.log",
    branchScoped: false,
    archetype: "list-search",
    order: 40,
  },
  {
    id: "manufacturing.standard_costs",
    parentGroup: "manufacturing",
    label: { ar: "التكاليف المعيارية", en: "Standard costs" },
    icon: "banknote",
    route: "/manufacturing/standard-costs",
    featureKey: "manufacturing.standard_costs",
    permission: "manufacturing.standard_costs.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 50,
  },
  // PHASE-043 (T-15; matrix §3.20): the planning surfaces — the MRP engine
  // + suggestions board (manufacturing.mrp) and the master production
  // schedule (manufacturing.mps). Feature keys are the exact 0066 §8
  // plan-grant strings; permissions mirror the route-permissions rows the
  // mrp/mps controllers enforce verbatim. The frozen-fence override key
  // manufacturing.mps.frozen_edit stays DATA-DEPENDENT (resolved per
  // request by the service — never a static row here).
  {
    id: "manufacturing.mrp",
    parentGroup: "manufacturing",
    label: { ar: "تخطيط الاحتياجات", en: "MRP" },
    icon: "calendar-clock",
    route: "/manufacturing/mrp",
    featureKey: "manufacturing.mrp",
    permission: "manufacturing.mrp",
    branchScoped: false,
    archetype: "list-search",
    order: 60,
  },
  {
    id: "manufacturing.mps",
    parentGroup: "manufacturing",
    label: { ar: "الجدول الزمني للإنتاج", en: "Master schedule" },
    icon: "calendar-check",
    route: "/manufacturing/mps",
    featureKey: "manufacturing.mps",
    permission: "manufacturing.mps",
    branchScoped: false,
    archetype: "list-search",
    order: 70,
  },
  // PHASE-050 (W-29 — T-15, dated 2026-11-23): the QMS screens — the six
  // quality surfaces (NCR / CAPA / calibration / SPC / complaints + the COA
  // register & print), the manufacturing-adjacent family (production
  // consumes what quality releases). Feature keys are the exact D-04 module
  // keys (`quality` for the five register screens; the SPC screen rides the
  // `quality.spc` composable unit); permissions mirror the
  // route-permissions rows the quality controllers enforce verbatim
  // (quality.view / quality.spc.view). Icons come from the CLOSED Lucide
  // registry set only (the suggested shield-alert/ruler/line-chart/
  // message-square-warning are NOT in the registry — the closest registry
  // names used instead, non-directional one-line review entries: a warning
  // triangle, a settings gear, a clock, a column chart, an inbox, a checked
  // document).
  {
    id: "quality.ncr",
    parentGroup: "manufacturing",
    label: { ar: "حالات عدم المطابقة", en: "Nonconformities" },
    icon: "warning",
    route: "/quality/ncr",
    featureKey: "quality",
    permission: "quality.view",
    branchScoped: false,
    archetype: "list-search",
    order: 75,
  },
  {
    id: "quality.capa",
    parentGroup: "manufacturing",
    label: { ar: "الإجراءات التصحيحية", en: "Corrective actions" },
    icon: "settings",
    route: "/quality/capa",
    featureKey: "quality",
    permission: "quality.view",
    branchScoped: false,
    archetype: "list-search",
    order: 76,
  },
  {
    id: "quality.calibration",
    parentGroup: "manufacturing",
    label: { ar: "معايرة الأجهزة", en: "Instrument calibration" },
    icon: "clock",
    route: "/quality/calibration",
    featureKey: "quality",
    permission: "quality.view",
    branchScoped: false,
    archetype: "list-search",
    order: 77,
  },
  {
    id: "quality.spc",
    parentGroup: "manufacturing",
    label: { ar: "خرائط المراقبة", en: "Control charts" },
    icon: "bar-chart",
    route: "/quality/spc",
    featureKey: "quality.spc",
    permission: "quality.spc.view",
    branchScoped: false,
    archetype: "list-search",
    order: 78,
  },
  {
    id: "quality.complaints",
    parentGroup: "manufacturing",
    label: { ar: "شكاوى العملاء", en: "Customer complaints" },
    icon: "inbox",
    route: "/quality/complaints",
    featureKey: "quality",
    permission: "quality.view",
    branchScoped: false,
    archetype: "list-search",
    order: 79,
  },
  {
    id: "quality.coa",
    parentGroup: "manufacturing",
    label: { ar: "شهادات التحليل", en: "Certificates of analysis" },
    icon: "file-check",
    route: "/quality/coa",
    featureKey: "quality",
    permission: "quality.view",
    branchScoped: false,
    archetype: "list-search",
    order: 80,
  },
  {
    id: "purchasing.supplier_scorecards",
    parentGroup: "purchasing",
    label: { ar: "تقييم الموردين", en: "Supplier scorecards" },
    icon: "bar-chart",
    route: "/purchasing/supplier-scorecards",
    featureKey: "purchasing.supplier_scorecards",
    permission: "purchasing.rfqs.read",
    branchScoped: false,
    archetype: "list-search",
    order: 17,
  },
  {
    id: "purchasing.capex",
    parentGroup: "purchasing",
    label: { ar: "الشراء الرأسمالي", en: "CAPEX requests" },
    icon: "landmark",
    route: "/purchasing/capex-requests",
    featureKey: "purchasing.capex_requests",
    permission: "purchasing.capex.read",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 18,
  },
  {
    id: "purchasing.goods_receipts",
    parentGroup: "purchasing",
    label: { ar: "سندات الاستلام", en: "Goods receipts" },
    icon: "boxes",
    route: "/purchasing/receipts",
    featureKey: "purchasing.goods_receipts",
    permission: "purchasing.goods_receipts.view",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 20,
  },
  {
    id: "purchasing.supplier_invoices",
    parentGroup: "purchasing",
    label: { ar: "فواتير الموردين", en: "Supplier invoices" },
    icon: "file-text",
    route: "/purchasing/invoices",
    featureKey: "purchasing.supplier_invoices",
    permission: "purchasing.supplier_invoices.view",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 30,
  },
  {
    id: "purchasing.debit_notes",
    parentGroup: "purchasing",
    label: { ar: "الإشعارات المدينة", en: "Debit notes" },
    icon: "file-minus",
    route: "/purchasing/debit-notes",
    featureKey: "purchasing.debit_notes",
    permission: "purchasing.debit_notes.view",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 40,
  },
  // PHASE-051 (W-39 — T-14, D-17, 2026-11-25): the foreign-trade family's
  // five rows ride the PURCHASING group (the trade module composes on
  // purchasing.landed_costs — D-04's own dependency; the import leg is
  // procurement's own foreign-trade face). THE FLAG-GATING: trade.lc on
  // the LC row + trade.customs on the customs row (the two composable
  // plane units) + the whole-module `trade` key on the shipments board,
  // the Incoterms reference page and the certificates print surface.
  // THE PERMISSION KEYS mirror the route-permissions rows verbatim (the
  // 0122 §5 ten-key seed — no new key minted). The ⌘K palette inherits
  // the rows through resolveNavigation (OA-04).
  {
    id: "trade.lc",
    parentGroup: "purchasing",
    label: { ar: "الاعتمادات المستندية", en: "Letters of credit" },
    icon: "landmark",
    route: "/trade/lc",
    featureKey: "trade.lc",
    permission: "trade.lc.view",
    branchScoped: false,
    archetype: "list-search",
    order: 21,
  },
  {
    id: "trade.customs",
    parentGroup: "purchasing",
    label: { ar: "التصريحات الجمركية", en: "Customs declarations" },
    icon: "shield",
    route: "/trade/customs",
    featureKey: "trade.customs",
    permission: "trade.customs.view",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 22,
  },
  {
    id: "trade.shipments",
    parentGroup: "purchasing",
    label: { ar: "تتبع الشحنات", en: "Shipment tracking" },
    icon: "route",
    route: "/trade/shipments",
    featureKey: "trade",
    permission: "trade.shipments.view",
    branchScoped: false,
    archetype: "list-search",
    order: 23,
  },
  {
    id: "trade.incoterms",
    parentGroup: "purchasing",
    label: { ar: "مصطلحات التجارة", en: "Incoterms" },
    icon: "book-check",
    route: "/trade/incoterms",
    featureKey: "trade",
    permission: "trade.view",
    branchScoped: false,
    archetype: "list-search",
    order: 24,
  },
  {
    id: "trade.certificates",
    parentGroup: "purchasing",
    label: { ar: "شهادات المنشأ والمطابقة", en: "Certificates of origin" },
    icon: "file-check",
    route: "/trade/certificates",
    featureKey: "trade",
    permission: "trade.view",
    branchScoped: false,
    archetype: "list-search",
    order: 25,
  },
  // PHASE-052 (W-48 — the honest +1 over the declared NAV +3, disclosed
  // at the wave's README): the drawback claims board — the FOURTH bound
  // detail surface (the engine's own docDetailPath law points the
  // assignee at /trade/drawbacks?doc=…; the 051 web plane (W-39)
  // delivered the LC/customs/shipments screens engine-only for the
  // drawback claims, so this row makes the workflow plane's contract
  // honest). The whole-module `trade` flag + the register read key
  // (trade.view) — the W-39 precedent verbatim.
  {
    id: "trade.drawbacks",
    parentGroup: "purchasing",
    label: { ar: "طلبات استرداد الرسوم", en: "Duty drawback claims" },
    icon: "banknote",
    route: "/trade/drawbacks",
    featureKey: "trade",
    permission: "trade.view",
    branchScoped: false,
    archetype: "list-search",
    order: 26,
  },
  // PHASE-039 supplier returns (matrix §3.3; the seeded 0059 keys): the RTV
  // authorizations REQUESTED → approve → ship → credit (G-38).
  {
    id: "purchasing.returns",
    parentGroup: "purchasing",
    label: { ar: "مرتجعات الموردين", en: "Supplier returns" },
    icon: "corner-up-left",
    route: "/purchasing/returns",
    featureKey: "purchasing.rma",
    permission: "purchasing.rma.read",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 45,
  },
  {
    id: "purchasing.ap",
    parentGroup: "purchasing",
    label: { ar: "حسابات الموردين", en: "Payables" },
    icon: "ledger",
    route: "/purchasing/ap",
    featureKey: "purchasing.supplier_invoices",
    permission: "purchasing.supplier_invoices.view",
    branchScoped: false,
    archetype: "list-search",
    order: 50,
  },
  // treasury group — PHASE-008 surfaces (matrix §3.4; archetype ids per
  // PAGE_ARCHETYPES; feature keys are the exact FEATURE_CATALOG strings,
  // permissions the exact seeded matrix keys — the treasury controller
  // enforces the same keys on every route).
  {
    id: "treasury.accounts",
    parentGroup: "treasury",
    label: { ar: "الحسابات النقدية", en: "Cash accounts" },
    icon: "banknote",
    route: "/treasury/accounts",
    featureKey: "treasury.accounts",
    permission: "treasury.accounts.view",
    branchScoped: false,
    archetype: "list-search",
    order: 10,
  },
  {
    id: "treasury.receipts",
    parentGroup: "treasury",
    label: { ar: "سندات القبض", en: "Receipts" },
    icon: "receipt",
    route: "/treasury/receipts",
    featureKey: "treasury.receipts_disbursements",
    permission: "sales.receipts.view",
    branchScoped: false,
    archetype: "transaction-entry",
    shortcut: "g r",
    order: 20,
  },
  {
    id: "treasury.payments",
    parentGroup: "treasury",
    label: { ar: "سندات الصرف", en: "Payments" },
    icon: "send",
    route: "/treasury/payments",
    featureKey: "treasury.receipts_disbursements",
    permission: "purchasing.payments.view",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 30,
  },
  {
    id: "treasury.expenses",
    parentGroup: "treasury",
    label: { ar: "المصروفات", en: "Expenses" },
    icon: "file-check",
    route: "/treasury/expenses",
    featureKey: "treasury.expenses",
    permission: "treasury.expenses.view",
    branchScoped: false,
    archetype: "list-search",
    order: 40,
  },
  {
    id: "treasury.transfers",
    parentGroup: "treasury",
    label: { ar: "التحويلات النقدية", en: "Cash transfers" },
    icon: "arrow-left-right",
    route: "/treasury/transfers",
    featureKey: "treasury.cash_transfers",
    permission: "treasury.transfers.create",
    branchScoped: false,
    archetype: "list-search",
    order: 50,
  },
  {
    id: "treasury.shifts",
    parentGroup: "treasury",
    label: { ar: "ورديات الصندوق", en: "Cashier shifts" },
    icon: "clock",
    route: "/treasury/shifts",
    featureKey: "treasury.cashier_shifts",
    permission: "treasury.shifts.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 60,
  },
  {
    id: "treasury.bank_reconciliation",
    parentGroup: "treasury",
    label: { ar: "التسوية البنكية", en: "Bank reconciliation" },
    icon: "landmark",
    route: "/treasury/bank-rec",
    featureKey: "treasury.bank_reconciliation",
    permission: "treasury.bank_reconciliation.manage",
    branchScoped: false,
    archetype: "wizard",
    order: 70,
  },
  // PHASE-027 (wave F): cheques & notes + the PDC maturity calendar — the
  // v2.0 registry rows `treasury.cheques-notes` / `treasury.pdc-calendar`
  // (NAVIGATION_MODEL §1.1): featureKeys the exact FEATURE_CATALOG
  // `notes.received` / `notes.pdc_calendar` strings; permissions the exact
  // seeded §3.12 viewer key. The register/detail/calendar/reports surfaces
  // navigate through the in-page tab strip (one-item-many-screens, the
  // fixed-assets decision-8 precedent).
  {
    id: "treasury.cheques-notes",
    parentGroup: "treasury",
    label: { ar: "الشيكات والأوراق التجارية", en: "Cheques & notes" },
    icon: "receipt-text",
    route: "/notes",
    featureKey: "notes.received",
    permission: "notes.notes.view",
    branchScoped: false,
    archetype: "list-search",
    order: 45,
  },
  {
    id: "treasury.pdc-calendar",
    parentGroup: "treasury",
    label: { ar: "تقويم الاستحقاق", en: "Maturity calendar" },
    icon: "calendar-clock",
    route: "/notes/calendar",
    featureKey: "notes.pdc_calendar",
    permission: "notes.notes.view",
    branchScoped: false,
    archetype: "dashboard",
    order: 46,
  },
  // PHASE-053 (W-63 — T-14): the cash-flow forecast board — the DRAFT
  // working documents assembled from the three feeds (AR/AP aging ·
  // recurring · budget schedules) with the MANUAL adjustments, THE
  // FREEZE (FINAL one-way) and THE VARIANCE (the frozen snapshot vs
  // the cash_movements actuals).
  {
    id: "treasury.forecasts",
    parentGroup: "treasury",
    label: { ar: "توقعات التدفق النقدي", en: "Cash-flow forecasts" },
    icon: "hourglass",
    route: "/treasury/forecasts",
    featureKey: "treasury.forecasts",
    permission: "treasury.forecasts.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 80,
  },
  // PHASE-053 (W-63 — T-14): the daily cash-position board — the
  // per-account drill-down with the per-currency posted balances + the
  // pending in/out planes (the in-flight documents' expected base) +
  // the AR/AP open-items face.
  {
    id: "treasury.position",
    parentGroup: "treasury",
    label: { ar: "المركز النقدي", en: "Cash position" },
    icon: "banknote",
    route: "/treasury/position",
    featureKey: "treasury.position",
    permission: "treasury.position.view",
    branchScoped: false,
    archetype: "dashboard",
    order: 90,
  },
  // PHASE-053 (W-63 — T-14): the bank-guarantees register —
  // issue/expiry/margin tracking with the expiry alerts (the treasury
  // notifications category's own sweep) and the release/cancel acts.
  {
    id: "treasury.guarantees",
    parentGroup: "treasury",
    label: { ar: "الضمانات البنكية", en: "Bank guarantees" },
    icon: "file-check",
    route: "/treasury/guarantees",
    featureKey: "treasury.guarantees",
    permission: "treasury.guarantees.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 100,
  },
  // PHASE-053 (W-63 — T-14): the vault registers — the safes with the
  // custody assignment + the multi-currency cash boxes (the balances
  // per currency per box with the decimal discipline preserved) + the
  // vault transactions' own ledger.
  {
    id: "treasury.vaults",
    parentGroup: "treasury",
    label: { ar: "الخزائن والصناديق", en: "Vaults & boxes" },
    icon: "building",
    route: "/treasury/vaults",
    featureKey: "treasury.vaults",
    permission: "treasury.vaults.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 110,
  },
  // treasury group — PHASE-056 (W-110 — T-15, D-15, dated 2026-12-06): the
  // payments family's money-in pair. The payment-links board is the
  // hosted-checkout rail (the invoice → link → collection surface — the
  // receipts family's own adjacency, the money-in rail the 056 objective
  // names); the payment webhook console is the provider-events ledger's own
  // face (the 055 delivery console pattern — the append-evidence register:
  // the inbound events, the signature floors' own records, the posted
  // receipt's own join). The feature keys are the 0169-seeded flags
  // (billing.payment_links); the permissions are the 0169-seeded matrix rows
  // (billing.payment_links.manage — owner + accountant per the 0142
  // finance-plane class).
  {
    id: "treasury.payment_links",
    parentGroup: "treasury",
    label: { ar: "روابط الدفع", en: "Payment links" },
    icon: "link",
    route: "/billing/payment-links",
    featureKey: "billing.payment_links",
    permission: "billing.payment_links.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 115,
  },
  {
    id: "treasury.payment_webhooks",
    parentGroup: "treasury",
    label: { ar: "سجل أحداث الدفع", en: "Payment events" },
    icon: "inbox",
    route: "/billing/payment-webhooks",
    featureKey: "billing.payment_links",
    permission: "billing.payment_links.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 116,
  },
  // settings group — PHASE-009 tax surfaces (T15-UI): the tax engine's
  // admin screens. Permission-gated only (no featureKey — the tax engine is
  // core); the codes/registrations managers need their manage keys while the
  // packs viewer rides the returns-view family (apply is gated in-screen by
  // tax.codes.manage).
  {
    id: "settings.tax_codes",
    parentGroup: "settings",
    label: { ar: "الرموز الضريبية", en: "Tax codes" },
    icon: "receipt",
    route: "/settings/tax/codes",
    permission: "tax.codes.manage",
    branchScoped: false,
    archetype: "settings",
    order: 100,
  },
  {
    id: "settings.tax_registrations",
    parentGroup: "settings",
    label: { ar: "التسجيلات الضريبية", en: "Tax registrations" },
    icon: "shield",
    route: "/settings/tax/registrations",
    permission: "tax.registrations.manage",
    branchScoped: false,
    archetype: "settings",
    order: 110,
  },
  {
    id: "settings.tax_packs",
    parentGroup: "settings",
    label: { ar: "حزم الولايات القضائية", en: "Jurisdiction packs" },
    icon: "landmark",
    route: "/settings/tax/packs",
    permission: "tax.returns.view",
    branchScoped: false,
    archetype: "settings",
    order: 120,
  },
  // settings group — WEB-036 (PHASE-036): the custom-fields extensibility
  // manager (/settings/custom-fields: definitions, picklists, form layouts).
  // The plan gate is migration 0049's platform.custom_fields grant
  // (business + enterprise); the read key is the seeded matrix's
  // configuration.custom_fields.read (matrix §3.8 — accountant + owner; the
  // in-screen writes gate on configuration.custom_fields.manage).
  {
    id: "settings.custom_fields",
    parentGroup: "settings",
    label: { ar: "الحقول المخصصة", en: "Custom fields" },
    icon: "layers",
    route: "/settings/custom-fields",
    featureKey: "platform.custom_fields",
    permission: "configuration.custom_fields.read",
    branchScoped: false,
    archetype: "settings",
    order: 125,
  },
  // settings group — PHASE-052 (W-48 — T-13, OA-04): the workflow chain
  // editor (D-14's form-first shape — the ordered steps, the branch
  // conditions, the SLA, the assignee rules; the visual ordering, never
  // the free canvas). The manage key is the 0130-seeded matrix §3.30 row;
  // the flag the D-04 composable editor plane `workflow.definitions`.
  {
    id: "settings.workflows",
    parentGroup: "settings",
    label: { ar: "سير العمل والموافقات", en: "Workflows" },
    icon: "list-ordered",
    route: "/settings/workflows",
    featureKey: "workflow.definitions",
    permission: "workflow.definitions.manage",
    branchScoped: false,
    archetype: "settings",
    order: 127,
  },
  // settings group — PHASE-055 (W-91 — T-11, D-15, dated 2026-12-05): the
  // public API platform's two settings screens — the API-key manager (the
  // issue dialog with the show-once reveal, the rotation pair, the
  // revocation, the scope picker, the allowlist editor, the usage panel)
  // and the webhooks console (the endpoints board + the delivery console:
  // the per-endpoint history, the payload viewer, the manual resend, the
  // secret rotation). The feature keys are the 0158-seeded flags
  // (platform.api.keys / platform.api.webhooks — D-04's four-flag family);
  // the permissions are the 0158-seeded matrix rows (api.keys.manage /
  // api.webhooks.manage — the W-84 namespace law: the keys ship as api.*).
  {
    id: "settings.api_keys",
    parentGroup: "settings",
    label: { ar: "مفاتيح الـ API", en: "API keys" },
    icon: "lock",
    route: "/settings/api-keys",
    featureKey: "platform.api.keys",
    permission: "api.keys.manage",
    branchScoped: false,
    archetype: "settings",
    order: 128,
  },
  {
    id: "settings.webhooks",
    parentGroup: "settings",
    label: { ar: "الويب هوكس", en: "Webhooks" },
    icon: "send",
    route: "/settings/webhooks",
    featureKey: "platform.api.webhooks",
    permission: "api.webhooks.manage",
    branchScoped: false,
    archetype: "settings",
    order: 129,
  },
  // settings group — T19-WEB (PHASE-014): the owner billing home (plan card,
  // usage meters, billing history, trial countdown). NAVIGATION_MODEL §1 lists
  // "subscription" under settings; NO featureKey on purpose — billing must
  // stay reachable to pay (the resolving action in read-only grace and
  // suspension-adjacent states); permission is the exact seeded matrix key
  // (tenancy.subscription.manage, migration 0004 §3.9).
  {
    id: "billing.home",
    parentGroup: "settings",
    label: { ar: "الفواتير والاشتراك", en: "Billing & subscription" },
    icon: "banknote",
    route: "/billing",
    permission: "tenancy.subscription.manage",
    branchScoped: false,
    archetype: "dashboard",
    order: 130,
  },
  // settings group — PHASE-056 (W-110 — T-15, D-15, dated 2026-12-06): the
  // integrations family's two admin boards (the 055 api-platform precedent:
  // the integration-admin class's own consoles under settings). The
  // channels board is the commerce connections register (the OAuth
  // connect/refresh/disconnect + the honest health state —
  // Salla/Zid/Shopify/WooCommerce); the carriers board is the shipment rail
  // (the rate quotes, the label generation, the tracking milestones —
  // Aramex/SMSA/DHL). The feature keys are the 0169-seeded flags
  // (integrations.commerce / integrations.carriers); the permissions are
  // the 0169-seeded matrix rows (integrations.channels.manage /
  // integrations.carriers.manage — owner-only per the 0158
  // integration-admin class).
  {
    id: "settings.integrations_channels",
    parentGroup: "settings",
    label: { ar: "قنوات المتاجر", en: "Store channels" },
    icon: "share",
    route: "/integrations/channels",
    featureKey: "integrations.commerce",
    permission: "integrations.channels.manage",
    branchScoped: false,
    archetype: "settings",
    order: 131,
  },
  {
    id: "settings.integrations_carriers",
    parentGroup: "settings",
    label: { ar: "شركات الشحن", en: "Carriers" },
    icon: "truck",
    route: "/integrations/carriers",
    featureKey: "integrations.carriers",
    permission: "integrations.carriers.manage",
    branchScoped: false,
    archetype: "settings",
    order: 132,
  },
  // settings group — PHASE-058 (W-147 — T-14, D-21, dated 2026-12-09): the
  // identity-federation admin family's three consoles (the 055/056
  // integration-admin class under settings). The feature key is the
  // 0187-seeded flag identity.enterprise_sso (template-composable,
  // enterprise-first); the permissions are the 0187-seeded matrix rows
  // (matrix §3.34 — identity.sso / identity.scim / identity.ldap). The SSO
  // console is the configuration register (the SAML metadata import / the
  // OIDC discovery + the test-this-configuration ladder); the SCIM console
  // is the token register (the hashed-at-rest discipline, the
  // shown-exactly-once issuance); the LDAP console is the connector
  // profile + the server-side sync surfaces.
  {
    id: "settings.federation_sso",
    parentGroup: "settings",
    label: { ar: "تسجيل الدخول الموحد", en: "SSO (SAML/OIDC)" },
    icon: "fingerprint",
    route: "/settings/sso",
    featureKey: "identity.enterprise_sso",
    permission: "identity.sso",
    branchScoped: false,
    archetype: "settings",
    order: 133,
  },
  {
    id: "settings.federation_scim",
    parentGroup: "settings",
    label: { ar: "رموز SCIM", en: "SCIM tokens" },
    icon: "key-round",
    route: "/settings/scim",
    featureKey: "identity.enterprise_sso",
    permission: "identity.scim",
    branchScoped: false,
    archetype: "settings",
    order: 134,
  },
  {
    id: "settings.federation_ldap",
    parentGroup: "settings",
    label: { ar: "جسر LDAP", en: "LDAP bridge" },
    icon: "network",
    route: "/settings/ldap",
    featureKey: "identity.enterprise_sso",
    permission: "identity.ldap",
    branchScoped: false,
    archetype: "settings",
    order: 135,
  },
  // PHASE-062 (W-211 — T-03, D-04): the white-label branding studio —
  // the tenant's own logo/colors/login configuration (TB-03, the audit's
  // «biggest wasted revenue opportunity»); plan-gated by
  // platform.theming.branding (CR-36 f) + the owner's own key
  // platform.branding.manage (matrix §3.38).
  {
    id: "settings.branding",
    parentGroup: "settings",
    label: { ar: "الهوية البصرية", en: "Branding studio" },
    icon: "palette",
    route: "/settings/branding",
    featureKey: "platform.theming.branding",
    permission: "platform.branding.manage",
    branchScoped: false,
    archetype: "settings",
    order: 137,
  },
  // PHASE-062 (W-218 — T-10, D-09): the print studio console — the
  // tenant's document-design home (the template designer + THE PAYSLIP
  // TEMPLATE (FD-23) + the watermark/DRAFT stamps (FD-24) + the batch
  // print (FD-25) + the reprint-with-reason register (FD-26) + the PDF
  // export (FD-27) + the barcode label designer (FD-29)); plan-gated by
  // ux.print_studio (CR-36 f) + the 0228-seeded ux.print-templates.manage
  // key (the nav gates discovery; the reads ride the session plane).
  {
    id: "settings.printing",
    parentGroup: "settings",
    label: { ar: "استوديو الطباعة", en: "Print studio" },
    icon: "printer",
    route: "/settings/printing",
    featureKey: "ux.print_studio",
    permission: "ux.print-templates.manage",
    branchScoped: false,
    archetype: "settings",
    order: 138,
  },
  // PHASE-059 (W-168 — T-16, D-19, dated 2026-12-11): the tenant
  // session-plane IP allowlist's settings row — the owner's own
  // security surface over the 0200 register (the exact-match law:
  // empty = allow-all, never CIDR; the whole-list PUT replacement with
  // the before/after pair audited). The permission is the 0200-seeded
  // matrix row (tenancy.ip_allowlist.manage — the 0158 integration-
  // admin class: owner only; the allowlist is the lockout plane,
  // hence its own key, never folded into tenancy.settings.manage).
  // Deliberately NO featureKey (the D-19 letter gates the plane on the
  // tenant's OWN choice — the register stays empty until the owner
  // opts in; a flag would hide the surface without disabling the law).
  {
    id: "settings.ip_allowlist",
    parentGroup: "settings",
    label: { ar: "قائمة عناوين IP للجلسات", en: "Session IP allowlist" },
    icon: "shield",
    route: "/settings/ip-allowlist",
    permission: "tenancy.ip_allowlist.manage",
    branchScoped: false,
    archetype: "settings",
    order: 136,
  },
  // reports group — PHASE-013 (T-WEB): the report workspace (archetype §7)
  // over the report-contract registry — the catalog, run/poll surface, saved
  // parameter views (client-side), exports and print preview. The workspace
  // itself needs reporting.reports.run; the per-report catalog rows are
  // permission-filtered against each snapshot row's requiredPermission, and
  // the export buttons additionally need reporting.reports.export (gated
  // in-workspace). Permission-gated only (no featureKey — the workspace
  // degrades to its honest error states per surface).
  {
    id: "reports.workspace",
    parentGroup: "reports",
    label: { ar: "تقارير المنشأة", en: "Reports" },
    icon: "bar-chart",
    route: "/reports",
    permission: "reporting.reports.run",
    branchScoped: false,
    archetype: "report",
    order: 5,
  },
  // reports group — PHASE-009 (T15-UI): the VAT return workspace is the
  // group's first shipped item (tax.vat_return in REPORT_CATALOG).
  {
    id: "reports.vat_return",
    parentGroup: "reports",
    label: { ar: "الإقرار الضريبي", en: "VAT return" },
    icon: "file-check",
    route: "/reports/vat-return",
    permission: "tax.returns.view",
    branchScoped: false,
    archetype: "list-search",
    order: 10,
  },
  // PHASE-035 (T-05): the consolidated-statements entry (audit EVAL-F-3) —
  // the five PHASE-034 /consolidation pages shipped reachable only via the
  // rental_logistics template's injected nav, so a template-less tenant
  // never saw القوائم الموحدة. CORE item (template-independent) per
  // NAVIGATION_MODEL §1.1: featureKey = the granted consolidation.reports
  // capability (0041 §plan-grants), permission = the seeded
  // consolidation.reports.view the pages enforce.
  {
    id: "reports.consolidated",
    parentGroup: "reports",
    label: { ar: "القوائم الموحدة", en: "Consolidated statements" },
    icon: "layers",
    route: "/consolidation",
    featureKey: "consolidation.reports",
    permission: "consolidation.reports.view",
    branchScoped: false,
    archetype: "report",
    order: 15,
  },
  // -- PHASE-057 (W-127 — T-12, D-19): the BI & Analytics group's five
  // boards — the 0179-seeded six-key set's own surfaces (NAV_ITEMS
  // 151 → 156; NAVIGATION_MODEL §1.16 rides the W-128 docs wave). The
  // featureKey is the phase's own template-composable flag
  // (analytics.self_service — 0179 §2); the permissions are the exact
  // seeded keys the boards' pages read (the owner-template class). The
  // KPI surface rides the dashboards board (W-124 — the tiles + the
  // catalog), so the D-19 kpis row's slot carries the comparison
  // surface (W-125's shipped page — no dead nav link; disclosed in the
  // W-127 evidence envelope). ⌘K + the sidebar + the mobile tabs all
  // consume this registry (OA-04).
  {
    id: "analytics.builder",
    parentGroup: "analytics",
    label: { ar: "منشئ التقارير", en: "Report builder" },
    icon: "shapes",
    route: "/analytics/builder",
    featureKey: "analytics.self_service",
    permission: "analytics.report_builder",
    branchScoped: false,
    archetype: "create-edit",
    order: 10,
  },
  {
    id: "analytics.dashboards",
    parentGroup: "analytics",
    label: { ar: "لوحات المعلومات", en: "Dashboards" },
    icon: "bar-chart",
    route: "/analytics/dashboards",
    featureKey: "analytics.self_service",
    permission: "analytics.dashboards",
    branchScoped: false,
    archetype: "dashboard",
    order: 20,
  },
  {
    id: "analytics.compare",
    parentGroup: "analytics",
    label: { ar: "سطح المقارنة", en: "Comparison surface" },
    icon: "git-compare-arrows",
    route: "/analytics/compare",
    featureKey: "analytics.self_service",
    permission: "analytics.report_builder",
    branchScoped: false,
    archetype: "report",
    order: 30,
  },
  {
    id: "analytics.schedules",
    parentGroup: "analytics",
    label: { ar: "الجدولة والتسليم", en: "Schedules & delivery" },
    icon: "calendar-clock",
    route: "/analytics/schedules",
    featureKey: "analytics.self_service",
    permission: "analytics.schedules",
    branchScoped: false,
    archetype: "list-search",
    order: 40,
  },
  {
    id: "analytics.alerts",
    parentGroup: "analytics",
    label: { ar: "تنبيهات التقارير", en: "Report alerts" },
    icon: "alert",
    route: "/analytics/alerts",
    featureKey: "analytics.self_service",
    permission: "analytics.alerts",
    branchScoped: false,
    archetype: "list-search",
    order: 50,
  },
  // platform plane (ops tenant only): PERMISSION-gated only, no featureKey —
  // entitlements are a tenant-plane concept (matrix §3.10; the same rule the
  // FeatureEntitlementsGuard applies to platform routes).
  {
    id: "platform.console",
    parentGroup: "settings",
    label: { ar: "منصة العمليات", en: "Platform console" },
    icon: "building",
    route: "/platform",
    permission: "platform.tenants.view",
    branchScoped: false,
    archetype: "list-search",
    order: 80,
  },
  {
    id: "platform.audit",
    parentGroup: "settings",
    label: { ar: "سجل المنصة", en: "Platform audit" },
    icon: "file-text",
    route: "/platform/audit",
    permission: "platform.audit.view",
    branchScoped: false,
    archetype: "list-search",
    order: 90,
  },
  {
    id: "platform.devices",
    parentGroup: "settings",
    label: { ar: "الأجهزة", en: "Devices" },
    icon: "shield",
    route: "/platform/devices",
    permission: "identity.devices.manage",
    featureKey: "offline.device_management",
    branchScoped: false,
    archetype: "list-search",
    order: 92,
  },
  {
    id: "platform.sync-health",
    parentGroup: "settings",
    label: { ar: "صحة المزامنة", en: "Sync health" },
    icon: "bar-chart",
    route: "/platform/sync-health",
    permission: "sync.settings.manage",
    featureKey: "offline.sync_protocol",
    branchScoped: false,
    archetype: "report",
    order: 94,
  },
  {
    id: "platform.sync-reconciliation",
    parentGroup: "settings",
    label: { ar: "تسوية المزامنة", en: "Sync reconciliation" },
    icon: "arrow-left-right",
    route: "/platform/sync-reconciliation",
    permission: "sync.devices.revoke",
    featureKey: "offline.sync_protocol",
    branchScoped: false,
    archetype: "list-search",
    order: 96,
  },
  // PHASE-025 T9d: the SLO / error-budget dashboard (MONITORING §5 — the
  // six finalized SLOs + SLOBurn alerts from the in-process substrate).
  // Platform plane, permission-gated only (no featureKey — the matrix
  // §3.10 rule): platform.audit.view, the same existing key the
  // GET /api/v1/platform/slo route requires.
  {
    id: "platform.slo",
    parentGroup: "settings",
    label: { ar: "مؤشرات مستوى الخدمة", en: "Service SLOs" },
    icon: "bar-chart",
    route: "/platform/slo",
    permission: "platform.audit.view",
    branchScoped: false,
    archetype: "report",
    order: 98,
  },
  // PHASE-059 (W-159 — T-07, CR-29/PL-05, dated 2026-12-10): the
  // background-jobs console — the operator's board over pg-boss (the
  // queue board + the dead-letter inspection + the audited retry act).
  // D-07's own letter carries BOTH gates: the `platform.ops_console`
  // ENTITLEMENT key (0195 §2 — business+enterprise; the documented
  // entitlement/authorization divergence at matrix §3.35/§3.10: the
  // API plane is permission-gated — FeatureEntitlementsGuard returns
  // true early on @PlatformScope routes — while the WEB plane resolves
  // the feature key against the operator's plan) + the
  // 0195-seeded `platform.jobs` permission key (platform_admin only —
  // the 0060 law).
  {
    id: "platform.jobs",
    parentGroup: "settings",
    label: { ar: "وحدة المهام في الخلفية", en: "Background jobs" },
    icon: "layers",
    route: "/platform/jobs",
    permission: "platform.jobs",
    featureKey: "platform.ops_console",
    branchScoped: false,
    archetype: "list-search",
    order: 99,
  },
  // PHASE-059 (W-161 — T-09, CR-29/PL-08, D-09): the sandbox lifecycle
  // console's nav row — the operator's board over the 0060 SANDBOX plane
  // (the live state + the expiry axes + the auto-expiry sweep's evidence
  // badges). The W-159 precedent's own gates carried verbatim: the
  // `platform.ops_console` ENTITLEMENT key + the 0195-seeded
  // `platform.sandboxes` permission key (platform_admin only — the 0060
  // law). The 040 provisioning plane stands untouched — this row points
  // at the EXPIRY board, never a second provisioning surface.
  {
    id: "platform.sandboxes",
    parentGroup: "settings",
    label: { ar: "الصناديق المعزولة", en: "Sandbox tenants" },
    icon: "boxes",
    route: "/platform/sandboxes",
    permission: "platform.sandboxes",
    featureKey: "platform.ops_console",
    branchScoped: false,
    archetype: "list-search",
    order: 100,
  },
  // PHASE-059 (W-162 — T-10, CR-29/PL-19, D-10): the status ops console's
  // nav row — the operator's board over the 0193 trust registers (the
  // components' uptime + the SLA publication + the incidents feed's
  // manual entry + the lifecycle ladder). The W-159 precedent's own
  // gates carried verbatim: the `platform.ops_console` ENTITLEMENT key +
  // the 0195-seeded `platform.status` permission key (platform_admin
  // only — the 0060 law). The PUBLIC /status page (the marketing
  // group) is ungated — this row points at the OPS console only.
  {
    id: "platform.status",
    parentGroup: "settings",
    label: { ar: "حالة المنصة والتشغيل", en: "Platform status ops" },
    icon: "activity",
    route: "/platform/status",
    permission: "platform.status",
    featureKey: "platform.ops_console",
    branchScoped: false,
    archetype: "list-search",
    order: 101,
  },
  // PHASE-059 (W-163 — T-11, CR-29/PL-20, D-11/D-12): the support agent
  // workspace + the KB authoring console's nav rows (the W-159 precedent's
  // dual gates carried verbatim: the platform.ops_console ENTITLEMENT key
  // + the 0195-seeded platform.support / platform.kb permission keys —
  // platform_admin only, the 0060 law). The PUBLIC /support + /kb pages
  // (the marketing group) are ungated — these rows point at the CONSOLES
  // only.
  {
    id: "platform.support",
    parentGroup: "settings",
    label: { ar: "الدعم — مساحة الوكيل", en: "Support workspace" },
    icon: "inbox",
    route: "/platform/support",
    permission: "platform.support",
    featureKey: "platform.ops_console",
    branchScoped: false,
    archetype: "list-search",
    order: 102,
  },
  {
    id: "platform.kb",
    parentGroup: "settings",
    label: { ar: "تحرير قاعدة المعرفة", en: "KB authoring" },
    icon: "book-check",
    route: "/platform/kb",
    permission: "platform.kb",
    featureKey: "platform.ops_console",
    branchScoped: false,
    archetype: "list-search",
    order: 103,
  },
  // PHASE-059 (W-167 — T-15, CR-29/PL-12, dated 2026-12-11): the FinOps
  // console's nav row — the operator's board over the 0194 cloud-billing
  // ingestion register (the allocation views per tenant/module — the
  // shared pool split by the documented four-axis-mean formula — + the
  // CSV ingestion act + the evidence page). The W-159 precedent's own
  // gates carried verbatim: the `platform.ops_console` ENTITLEMENT key
  // + the 0195-seeded `platform.finops` permission key (platform_admin
  // only — the 0060 law).
  {
    id: "platform.finops",
    parentGroup: "settings",
    label: { ar: "تكاليف التشغيل — FinOps", en: "FinOps costs" },
    icon: "banknote",
    route: "/platform/finops",
    permission: "platform.finops",
    featureKey: "platform.ops_console",
    branchScoped: false,
    archetype: "list-search",
    order: 104,
  },
  // PHASE-059 (W-167 — T-15, CR-29/PL-17/TB-33): the cold-storage
  // archival console's nav row — the operator's board over the 0194
  // policy register (the per-class cold bundles, the artifact
  // discipline, the restore-from-archive runbook path). The W-159
  // precedent's own gates carried verbatim: the `platform.ops_console`
  // ENTITLEMENT key + the 0195-seeded `platform.archival` permission
  // key (platform_admin only — the 0060 law). THE ARCHIVAL LAW rides
  // the surface: the cold archive is an ADDITIONAL copy — no act
  // deletes (the INV-042 discipline).
  {
    id: "platform.archival",
    parentGroup: "settings",
    label: { ar: "الأرشفة الباردة", en: "Cold archival" },
    icon: "archive",
    route: "/platform/archival",
    permission: "platform.archival",
    featureKey: "platform.ops_console",
    branchScoped: false,
    archetype: "list-search",
    order: 105,
  },
  // PHASE-065 (W-274 — T-07, D-12/D-14, dated 2026-12-18): the growth
  // ANALYTICS console's nav row — the operator's revenue dashboards
  // (the MRR/ARR overview board with THE D-15 RECONCILIATION BADGE +
  // the churn/cohorts board), the FIRST PLATFORM-PLANE report pair
  // rendered through the reporting engine on the platform console
  // (D-14: the @PlatformScope console route drives the engine with the
  // operator's own session + the platformDriven exemption). The
  // W-159 precedent's own dual gates carried verbatim: the
  // `platform.ops_console` ENTITLEMENT key + the 0239-seeded
  // `growth.analytics.view` permission key (matrix §3.41:
  // platform_admin template ONLY — the 0060 law). The `trending-up`
  // glyph is an EXISTING registry icon (non-directional — the
  // sales-forecasts row's own glyph, tested AR+EN like every nav
  // icon). NAV_ITEMS 203 → 204 (this wave's ONE row — the master
  // plan's D-12 budget's first landing; the partners/campaigns/
  // referrals/feedback/trust rows ride their own waves).
  {
    id: "platform.growth-analytics",
    parentGroup: "settings",
    label: { ar: "تحليلات النمو — الإيرادات", en: "Growth analytics" },
    icon: "trending-up",
    route: "/platform/growth",
    permission: "growth.analytics.view",
    featureKey: "platform.ops_console",
    branchScoped: false,
    archetype: "dashboard",
    order: 106,
  },
  // PHASE-065 (W-276 — T-09, dated 2026-12-18): the campaigns console's
  // nav row — the operator's authoring + delivery board over the
  // announcement campaigns (the D-16 law: the 062 substrate + the 041
  // outbox only, never a second notification engine). The 059
  // platform-console dual gates carried verbatim.
  {
    id: "platform.growth-campaigns",
    parentGroup: "settings",
    label: { ar: "حملات الإعلانات", en: "Announcement campaigns" },
    icon: "megaphone",
    route: "/platform/growth/campaigns",
    permission: "growth.campaigns.manage",
    featureKey: "platform.ops_console",
    branchScoped: false,
    archetype: "list-search",
    order: 107,
  },
  // PHASE-065 (W-277 — T-10, CR-35/D-17, dated 2026-12-18): the trust
  // content console's nav row — the owner sign-off gate over the trust
  // center + the legal library + the public changelog feed (the D-12
  // budget's trust row; the W-278 changelog authoring act joins this
  // same console). The 059 platform-console dual gates carried
  // verbatim: the `platform.ops_console` ENTITLEMENT key + the
  // 0239-seeded `platform.trust.manage` permission key (matrix §3.41:
  // platform_admin template ONLY — the 0060 law). The PUBLIC /trust
  // page (the marketing group) is ungated — this row points at the
  // CONSOLE only. NAV_ITEMS 205 → 206 (this wave's ONE row; the
  // partners/referrals/feedback rows ride their own waves per the
  // D-12 budget).
  {
    id: "platform.trust",
    parentGroup: "settings",
    label: { ar: "الثقة والمحتوى العام", en: "Trust & public content" },
    icon: "shield",
    route: "/platform/trust",
    permission: "platform.trust.manage",
    featureKey: "platform.ops_console",
    branchScoped: false,
    archetype: "list-search",
    order: 108,
  },
  // PHASE-065 (W-279 — T-12, CR-35/D-19, dated 2026-12-18): the
  // feedback moderation console's nav row — the operator's queue over
  // the 0238 feature_requests register (the status ladder + the spam
  // hide under growth.feedback.moderate; the PUBLIC voting board rides
  // the marketing group, ungated). The 059 platform-console dual gates
  // carried verbatim: the `platform.ops_console` ENTITLEMENT key + the
  // 0239-seeded `growth.feedback.moderate` permission key (matrix
  // §3.41: platform_admin template ONLY — the 0060 law). NAV_ITEMS
  // 206 → 207 (this wave's ONE row — the D-12 budget's fifth landing;
  // the partners/referrals console rows ride their own waves).
  {
    id: "platform.feedback",
    parentGroup: "settings",
    label: { ar: "لوحة الاقتراحات — الإشراف", en: "Feedback moderation" },
    icon: "message-square",
    route: "/platform/feedback",
    permission: "growth.feedback.moderate",
    featureKey: "platform.ops_console",
    branchScoped: false,
    archetype: "list-search",
    order: 109,
  },
  // PHASE-065 (W-281 — T-14, D-12 THE NAV BIND, dated 2026-12-18): the
  // growth-plane family's CLOSING pair — the partner program console
  // (the reseller accounts + the attribution links with the RECORDED
  // consent + the commission statements — the W-270 API's own web
  // seat) and the referrals console (the cross-tenant referral-code
  // register + the generate act — the W-269 engine's deferred console
  // wave). Both rows ride the 059 platform-console dual gates carried
  // verbatim: the `platform.ops_console` ENTITLEMENT key + the
  // 0239-seeded permission keys (growth.partners.manage ·
  // growth.referrals.manage — matrix §3.41: platform_admin template
  // ONLY, the 0060 law). The `users` + `link` glyphs are EXISTING
  // registry icons (non-directional; the partners group's own glyph
  // class and the attribution link's own shape; tested AR+EN like
  // every nav icon). NAV_ITEMS 207 → 209 — THE D-12 BUDGET'S CLOSURE
  // (the master plan's own count lands here; the growth family is
  // complete). NAV_GROUPS 18 UNCHANGED — both rows ride the existing
  // settings group (the console family's own parent since W-274).
  {
    id: "platform.partners",
    parentGroup: "settings",
    label: { ar: "برنامج الشركاء", en: "Partner program" },
    icon: "users",
    route: "/platform/partners",
    permission: "growth.partners.manage",
    featureKey: "platform.ops_console",
    branchScoped: false,
    archetype: "list-search",
    order: 110,
  },
  {
    id: "platform.referrals",
    parentGroup: "settings",
    label: { ar: "برنامج الإحالات", en: "Referral program" },
    icon: "link",
    route: "/platform/referrals",
    permission: "growth.referrals.manage",
    featureKey: "platform.ops_console",
    branchScoped: false,
    archetype: "list-search",
    order: 111,
  },
  // PHASE-029 (T11): the payroll module fills the pre-registered `hr` group
  // (NAVIGATION_MODEL §1 group 10 — الموظفون والرواتب / HR & Payroll; the
  // group row shipped at PHASE-013 with zero items, waiting for this
  // phase). Four items — employees (PII-restricted reads), salary
  // structures, payroll runs, employee loans — featureKeys the exact
  // FEATURE_CATALOG §22 strings; permissions the exact seeded §3.14 keys
  // (payroll.employees.view is the sensitivity-critical restricted read).
  {
    id: "hr.employees",
    parentGroup: "hr",
    label: { ar: "الموظفون", en: "Employees" },
    icon: "users",
    route: "/payroll",
    featureKey: "payroll.employees",
    permission: "payroll.employees.view",
    branchScoped: true,
    archetype: "list-search",
    order: 10,
  },
  {
    id: "hr.salary_structures",
    parentGroup: "hr",
    label: { ar: "هياكل الرواتب", en: "Salary structures" },
    icon: "layers",
    route: "/payroll/structures",
    featureKey: "payroll.salary_structures",
    permission: "payroll.employees.view",
    branchScoped: false,
    archetype: "settings",
    order: 20,
  },
  {
    id: "hr.runs",
    parentGroup: "hr",
    label: { ar: "مسيرات الرواتب", en: "Payroll runs" },
    icon: "file-text",
    route: "/payroll/runs",
    featureKey: "payroll.runs",
    permission: "payroll.runs.view",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 30,
  },
  {
    id: "hr.loans",
    parentGroup: "hr",
    label: { ar: "سلف الموظفين", en: "Employee loans" },
    icon: "wallet-cards",
    route: "/payroll/loans",
    featureKey: "payroll.loans",
    permission: "payroll.employees.view",
    branchScoped: false,
    archetype: "list-search",
    order: 40,
  },
  // PHASE-045 (T-15): the HR operational core's four screens — the
  // attendance register (with the device-import wizard), the leave
  // screen, the shifts/roster editor, and the employee self-service
  // tabs. The three management items ride the exact 0086-seeded keys
  // (feature + permission, matrix §3.23); the SELF-SERVICE item is the
  // runtime-granted plane's nav shape: featureKey on the hr core's
  // presence signal (the three keys travel together on plans and
  // templates) and NO permission key — hr.self_service is
  // SELF_SCOPE_KEYS runtime-granted to EVERY authenticated user (the
  // 0086 seed note; the ownership boundary is the identity bridge, not
  // a template grant), and effectivePermissions never carries it — a
  // permission-gated item would render for owners only and hide the
  // tab from the employees it exists for. Unlinked accounts click
  // through to the honest not-linked state (the page's own law).
  {
    id: "hr.attendance",
    parentGroup: "hr",
    label: { ar: "الحضور والغياب", en: "Attendance" },
    icon: "clock",
    route: "/hr/attendance",
    featureKey: "hr.attendance",
    permission: "hr.attendance",
    branchScoped: false,
    archetype: "list-search",
    order: 50,
  },
  {
    id: "hr.leave",
    parentGroup: "hr",
    label: { ar: "الإجازات", en: "Leave" },
    icon: "calendar-check",
    route: "/hr/leave",
    featureKey: "hr.leave",
    permission: "hr.leave",
    branchScoped: false,
    archetype: "list-search",
    order: 60,
  },
  {
    id: "hr.shifts",
    parentGroup: "hr",
    label: { ar: "الورديات وجدول التشغيل", en: "Shifts & roster" },
    icon: "calendar-clock",
    route: "/hr/shifts",
    featureKey: "hr.shifts",
    permission: "hr.shifts",
    branchScoped: false,
    archetype: "settings",
    order: 70,
  },
  {
    id: "hr.self",
    parentGroup: "hr",
    label: { ar: "الخدمة الذاتية", en: "Self-service" },
    icon: "calendar",
    route: "/hr/self",
    featureKey: "hr.attendance",
    branchScoped: false,
    archetype: "list-search",
    order: 80,
  },
  // PHASE-046 (W-5, T-10/T-11/T-12 — D-16): the payroll compliance web
  // plane's two surfaces. The compliance screen (three tabs: contribution
  // profiles / PIT brackets / EOSB tiers — verification badges + the verify
  // act riding its OWN owner-only key at the API) and the EOSB screen (the
  // calculations register + the BR-087 reconciliation + the G-54 true-up
  // trigger). featureKeys the exact FEATURE_CATALOG §22 strings seeded in
  // 0092 §2 (payroll.statutory · payroll.eosb — business + enterprise, the
  // 0043/0086 plan-grant pattern); permissions the exact §3.24 management
  // keys (the verify act itself never rides a nav row — the screen
  // runtime-checks payroll.statutory.verify and hides the button without
  // it; the true-up trigger rides payroll.runs.post at the API, the ledger
  // act on the ledger key). Orders 90/100: the live next slots of the hr
  // group (10–80 taken by 029/045).
  {
    id: "hr.statutory_profiles",
    parentGroup: "hr",
    label: { ar: "الملفات القانونية", en: "Statutory profiles" },
    icon: "shield",
    route: "/payroll/statutory-profiles",
    featureKey: "payroll.statutory",
    permission: "payroll.statutory",
    branchScoped: false,
    archetype: "list-search",
    order: 90,
  },
  {
    id: "hr.eosb",
    parentGroup: "hr",
    label: { ar: "نهاية الخدمة", en: "End of service (EOSB)" },
    icon: "landmark",
    route: "/payroll/eosb",
    featureKey: "payroll.eosb",
    permission: "payroll.eosb",
    branchScoped: false,
    archetype: "settings",
    order: 100,
  },
  // PHASE-047 (W-1 — D-10/D-11, the talent layer's four surfaces): the
  // rows register with the FOUNDATION (the keys + feature flags seed in
  // 0098 — the one-increment law); the SCREENS land with W-5 (the plan's
  // wave ordering — a granted tenant sees the nav rows as soon as its
  // plan carries the flags, the pages follow). featureKeys the FOUR
  // FEATURE FLAGS (the single-segment composable units, 0098 §2/§3 —
  // NOT the permission keys: the flags gate the capability, the
  // permissions grant the authority, matrix §3.25's divergence note);
  // permissions the exact §3.25 view keys. Orders 110–140: the live
  // next slots of the hr group (10–100 taken by 029/045/046).
  {
    id: "hr.performance",
    parentGroup: "hr",
    label: { ar: "الأداء والتقييم", en: "Performance" },
    icon: "gauge",
    route: "/hr/performance",
    featureKey: "hr.performance",
    permission: "hr.performance.view",
    branchScoped: false,
    archetype: "list-search",
    order: 110,
  },
  {
    id: "hr.recruitment",
    parentGroup: "hr",
    label: { ar: "التوظيف والتعيين", en: "Recruitment" },
    icon: "user-plus",
    route: "/hr/recruitment",
    featureKey: "hr.recruitment",
    permission: "hr.recruitment.view",
    branchScoped: false,
    archetype: "list-search",
    order: 120,
  },
  {
    id: "hr.training",
    parentGroup: "hr",
    label: { ar: "التدريب والشهادات", en: "Training & certifications" },
    icon: "graduation-cap",
    route: "/hr/training",
    featureKey: "hr.training",
    permission: "hr.training.view",
    branchScoped: false,
    archetype: "list-search",
    order: 130,
  },
  {
    id: "hr.org-structure",
    parentGroup: "hr",
    label: { ar: "الهيكل التنظيمي", en: "Org structure" },
    icon: "network",
    route: "/hr/org-structure",
    featureKey: "hr.org",
    permission: "hr.org.view",
    branchScoped: false,
    archetype: "settings",
    order: 140,
  },
  // PHASE-054 (W-79 — T-14/T-15, D-16): the tax & compliance web plane's
  // TEN surfaces — the corporate pack (provisions · declarations · equity
  // EPS · excise · stamp), the WHT rules engine, the obligations calendar,
  // the SAF-T-style audit-file wizard, and the gated e-invoicing rails
  // (ZATCA Phase-2 + Egypt ETA). featureKeys the SIX 0152-seeded flags
  // (tax.corporate · tax.withholding · tax.calendar · tax.audit_file ·
  // tax.zatca_phase2 · tax.eta — business + enterprise, starter none);
  // permissions the exact 0152-seeded matrix keys (§3.7 — the view keys
  // gate the rows, the run/file/manage keys gate the acts in-page; the
  // ZATCA/ETA trio stays owner-only). The transfer-pricing extracts ride
  // W-80's report contracts — no route yet, no row (the honest pin
  // against the route table).
  {
    id: "tax.provisions",
    parentGroup: "tax",
    label: { ar: "الاحتياطي الضريبي", en: "Tax provisions" },
    icon: "calculator",
    route: "/tax/provisions",
    featureKey: "tax.corporate",
    permission: "tax.provisions.view",
    branchScoped: false,
    archetype: "transaction-entry",
    order: 10,
  },
  {
    id: "tax.declarations",
    parentGroup: "tax",
    label: { ar: "الإقرارات الضريبية", en: "Tax declarations" },
    icon: "file-check",
    route: "/tax/declarations",
    featureKey: "tax.corporate",
    permission: "tax.declarations.view",
    branchScoped: false,
    archetype: "list-search",
    order: 20,
  },
  {
    id: "tax.equity",
    parentGroup: "tax",
    label: { ar: "رأس المال وربح السهم", en: "Equity & EPS" },
    icon: "pie-chart",
    route: "/tax/equity",
    featureKey: "tax.corporate",
    permission: "tax.provisions.view",
    branchScoped: false,
    archetype: "list-search",
    order: 30,
  },
  {
    id: "tax.withholding",
    parentGroup: "tax",
    label: { ar: "ضريبة الاستقطاع", en: "Withholding tax" },
    icon: "scissors",
    route: "/tax/withholding",
    featureKey: "tax.withholding",
    permission: "tax.withholding.manage",
    branchScoped: false,
    archetype: "settings",
    order: 40,
  },
  {
    id: "tax.excise",
    parentGroup: "tax",
    label: { ar: "الضريبة الانتقائية", en: "Excise" },
    icon: "flask-conical",
    route: "/tax/excise",
    featureKey: "tax.corporate",
    permission: "tax.excise.manage",
    branchScoped: false,
    archetype: "settings",
    order: 50,
  },
  {
    id: "tax.stamp",
    parentGroup: "tax",
    label: { ar: "رسوم الدمغة", en: "Stamp duty" },
    icon: "stamp",
    route: "/tax/stamp",
    featureKey: "tax.corporate",
    permission: "tax.stamp.manage",
    branchScoped: false,
    archetype: "settings",
    order: 60,
  },
  {
    id: "tax.calendar",
    parentGroup: "tax",
    label: { ar: "التقويم الضريبي", en: "Tax calendar" },
    icon: "calendar-days",
    route: "/tax/calendar",
    featureKey: "tax.calendar",
    permission: "tax.calendar.view",
    branchScoped: false,
    archetype: "dashboard",
    order: 70,
  },
  {
    id: "tax.audit_file",
    parentGroup: "tax",
    label: { ar: "ملف التدقيق", en: "Audit file (SAF-T)" },
    icon: "folder-output",
    route: "/tax/audit-file",
    featureKey: "tax.audit_file",
    permission: "tax.audit_file.export",
    branchScoped: false,
    archetype: "wizard",
    order: 80,
  },
  {
    id: "tax.zatca",
    parentGroup: "tax",
    label: { ar: "فوترة ZATCA — المرحلة الثانية", en: "ZATCA Phase-2" },
    icon: "shield-check",
    route: "/tax/zatca",
    featureKey: "tax.zatca_phase2",
    permission: "tax.zatca.submit",
    branchScoped: false,
    archetype: "dashboard",
    order: 90,
  },
  {
    id: "tax.eta",
    parentGroup: "tax",
    label: { ar: "هيئة الضرائب المصرية", en: "Egypt ETA" },
    icon: "pyramid",
    route: "/tax/eta",
    featureKey: "tax.eta",
    permission: "tax.eta.manage",
    branchScoped: false,
    archetype: "dashboard",
    order: 100,
  },
  // PHASE-063 (W-242 — T-12, D-15): the Jordan e-invoicing gate board —
  // the plan's NAV budget's third of the +3: فوترة الأردن JoFotara /
  // Jordan e-invoicing, group 10 الضرائب والامتثال (the ZATCA Phase-2 +
  // Egypt ETA adjacency — the gated e-invoicing rails' own row). The
  // surface is the stub's HONEST gate readout (the api's ONLY status
  // surface while the GATE law holds: GET /localization/jofotara/gate —
  // the four unmet gate items + the owner-driven live path, rendered
  // verbatim; the clearance act ALWAYS refuses typed). FeatureKey the
  // exact W-230 closed-catalog family flag `localization.jofotara`
  // (BUSINESS+ENTERPRISE, the F1 law; stub-gated — an unflagged tenant
  // gets the typed feature refusal, never a half-family); permission the
  // country-pack family's single 0231-seeded key
  // `localization.country-packs.manage` (the §12 module-register reuse —
  // consumed never re-registered, NO new key; the drift stays 472 = 472).
  {
    id: "localization.jofotara",
    parentGroup: "tax",
    label: { ar: "فوترة الأردن — JoFotara", en: "Jordan e-invoicing (JoFotara)" },
    icon: "receipt-text",
    route: "/tax/jofotara",
    featureKey: "localization.jofotara",
    permission: "localization.country-packs.manage",
    branchScoped: false,
    archetype: "dashboard",
    order: 110,
  },
  // governance group — PHASE-058 (W-147 — T-14, D-21, dated 2026-12-09):
  // the governance suite's eleven boards (the 054/055 DATA-SLOT board
  // conventions — the register rows render VERBATIM, zero client-side
  // recomputation). The feature key is the 0187-seeded flag governance.suite
  // (template-composable, enterprise-first); the permissions are the
  // 0187-seeded matrix rows (matrix §3.34 — the governance.* keys). Orders
  // 10–110 within the FOURTEENTH group: the oversight plane reads the
  // operating modules' registers (the DATA-SLOT law), never re-derives.
  {
    id: "governance.audit",
    parentGroup: "governance",
    label: { ar: "التدقيق الداخلي", en: "Internal audit" },
    icon: "clipboard-check",
    route: "/governance/audit",
    featureKey: "governance.suite",
    permission: "governance.audit",
    branchScoped: false,
    archetype: "list-search",
    order: 10,
  },
  {
    id: "governance.risk",
    parentGroup: "governance",
    label: { ar: "سجل المخاطر", en: "Risk register" },
    icon: "alert",
    route: "/governance/risk",
    featureKey: "governance.suite",
    permission: "governance.risk",
    branchScoped: false,
    archetype: "list-search",
    order: 20,
  },
  {
    id: "governance.fraud",
    parentGroup: "governance",
    label: { ar: "محرك الاحتيال", en: "Fraud engine" },
    icon: "siren",
    route: "/governance/fraud",
    featureKey: "governance.suite",
    permission: "governance.fraud",
    branchScoped: false,
    archetype: "list-search",
    order: 30,
  },
  {
    id: "governance.sod",
    parentGroup: "governance",
    label: { ar: "مصفوفة تضارب الصلاحيات", en: "Separation of duties" },
    icon: "shield",
    route: "/governance/sod",
    featureKey: "governance.suite",
    permission: "governance.sod",
    branchScoped: false,
    archetype: "list-search",
    order: 40,
  },
  {
    id: "governance.signatures",
    parentGroup: "governance",
    label: { ar: "التوقيعات الإلكترونية", en: "E-signatures" },
    icon: "file-signature",
    route: "/governance/signatures",
    featureKey: "governance.suite",
    permission: "governance.signatures",
    branchScoped: false,
    archetype: "list-search",
    order: 50,
  },
  {
    id: "governance.authority",
    parentGroup: "governance",
    label: { ar: "مصفوفة صلاحيات التوقيع", en: "Signing authority" },
    icon: "scale",
    route: "/governance/authority",
    featureKey: "governance.suite",
    permission: "governance.authority",
    branchScoped: false,
    archetype: "list-search",
    order: 60,
  },
  {
    id: "governance.resolutions",
    parentGroup: "governance",
    label: { ar: "قرارات مجلس الإدارة", en: "Board resolutions" },
    icon: "scroll",
    route: "/governance/resolutions",
    featureKey: "governance.suite",
    permission: "governance.resolutions",
    branchScoped: false,
    archetype: "list-search",
    order: 70,
  },
  {
    id: "governance.contracts",
    parentGroup: "governance",
    label: { ar: "التزامات العقود", en: "Contract obligations" },
    icon: "file-check",
    route: "/governance/contracts",
    featureKey: "governance.suite",
    permission: "governance.contracts",
    branchScoped: false,
    archetype: "list-search",
    order: 80,
  },
  {
    id: "governance.dsr",
    parentGroup: "governance",
    label: { ar: "طلبات أصحاب البيانات", en: "Data subject requests" },
    icon: "user-cog",
    route: "/governance/dsr",
    featureKey: "governance.suite",
    permission: "governance.dsr",
    branchScoped: false,
    archetype: "list-search",
    order: 90,
  },
  {
    id: "governance.consent",
    parentGroup: "governance",
    label: { ar: "سجل الموافقات", en: "Consent register" },
    icon: "book-check",
    route: "/governance/consent",
    featureKey: "governance.suite",
    permission: "governance.consent",
    branchScoped: false,
    archetype: "list-search",
    order: 100,
  },
  {
    id: "governance.retention",
    parentGroup: "governance",
    label: { ar: "سياسات الاحتفاظ", en: "Retention policies" },
    icon: "hourglass",
    route: "/governance/retention",
    featureKey: "governance.suite",
    permission: "governance.retention",
    branchScoped: false,
    archetype: "list-search",
    order: 110,
  },
  // PHASE-064 (W-252 — T-04, D-12): the AI copilot board — the family's
  // FIRST item (the plan's NAV budget's first of the +5: المساعد الذكي /
  // AI Copilot, the EIGHTEENTH group الذكاء الاصطناعي). FeatureKey the
  // W-248-registered closed-catalog flag `ai.copilot` (default OFF,
  // BUSINESS+ENTERPRISE, the F1 underscore law); permission the family's
  // 0234-seeded surface key `ai.copilot.use` — and the DUAL-SCOPING LAW
  // rides the tool loop beyond it (every tool call re-checks the acting
  // user's OWN data permissions, INV-045 clause (3)). The board is the
  // chat surface over POST /api/v1/ai/copilot/ask (the questions + the
  // tool-backed answer cards with the source links + the refusal cards).
  {
    id: "ai.copilot",
    parentGroup: "ai",
    label: { ar: "المساعد الذكي", en: "AI Copilot" },
    icon: "sparkles",
    route: "/ai/copilot",
    featureKey: "ai.copilot",
    permission: "ai.copilot.use",
    branchScoped: false,
    archetype: "dashboard",
    order: 10,
  },
  // PHASE-064 (W-254 — T-07, D-12, dated 2026-12-17): THE OCR REVIEW
  // BOARD — the AI family's SECOND item (the plan's NAV budget's second
  // of the +5): فواتير الموردين الواردة / Supplier invoice OCR — the
  // review queue over the staged ai_suggestions (type
  // ocr_invoice_draft): the supplier-match PROPOSAL card + the overall
  // confidence per row, the review drawer with THE FIELD-LEVEL
  // CONFIDENCE HIGHLIGHTING (each field's confidence < 0.8 → the amber
  // highlight + the badge; ≥ 0.8 → the green badge), the editable
  // fields (the supplier picker [the proposal + a manual id] · the
  // invoice no/date/due/currency · the lines editor with the expense
  // account per line), and the accept/reject/dismiss acts — the accept
  // creates the AP DRAFT through the EXISTING SupplierInvoiceService
  // under the confirming user's identity (INV-045's no-auto-write floor
  // proven at the W-253 DB spec; posting rides the existing AP flow).
  // featureKey the W-248-registered closed-catalog flag `ai.ocr`
  // (default OFF, BUSINESS+ENTERPRISE, the F1 underscore law);
  // permission the family's 0234-seeded surface key `ai.ocr.use`. The
  // `file-up` glyph is an EXISTING registry icon (the imports-hub's own
  // document-upload glyph — non-directional, tested AR+EN like every
  // nav icon; the registry carries no file-scan glyph, the task's own
  // existing-icon fallback). NAV_ITEMS 199 → 200.
  {
    id: "ai.ocr",
    parentGroup: "ai",
    label: { ar: "فواتير الموردين الواردة", en: "Supplier invoice OCR" },
    icon: "file-up",
    route: "/ai/ocr",
    featureKey: "ai.ocr",
    permission: "ai.ocr.use",
    branchScoped: false,
    archetype: "list-search",
    order: 20,
  },
  // PHASE-064 (W-263 — T-15, dated 2026-12-18): THE SUGGESTIONS REVIEW
  // BOARD — the AI family's THIRD item (the plan's NAV budget's third of
  // the +5): مراجعة الاقتراحات / Suggestions review — the shared review
  // plane over GET /api/v1/ai/suggestions?type=&status= (EVERY staged
  // type: gl_account · bank_match · reorder_recommendation ·
  // ocr_invoice_draft) with the resolve act (POST
  // /ai/suggestions/:id/resolve {status, note?}) under the reviewing
  // user's identity — the review-pair law (only pending rows transition;
  // the recorded row IS the deterministic loop's learning signal, D-05 +
  // D-06). featureKey the W-248-registered closed-catalog flag
  // `ai.suggest` (default OFF, BUSINESS+ENTERPRISE, the F1 underscore
  // law — the family flag the shared GET/resolve routes ride);
  // permission the 0234-seeded review key `ai.suggestions.review`. The
  // `clipboard-check` glyph is an EXISTING registry icon
  // (non-directional, tested AR+EN like every nav icon). NAV_ITEMS
  // 200 → 203 (this wave lands the family's remaining THREE rows).
  {
    id: "ai.suggestions",
    parentGroup: "ai",
    label: { ar: "مراجعة الاقتراحات", en: "Suggestions review" },
    icon: "clipboard-check",
    route: "/ai/suggestions",
    featureKey: "ai.suggest",
    permission: "ai.suggestions.review",
    branchScoped: false,
    archetype: "list-search",
    order: 30,
  },
  // PHASE-064 (W-263 — T-15, dated 2026-12-18): THE AI SETTINGS — the
  // AI family's FOURTH item: إعدادات الذكاء الاصطناعي / AI settings —
  // the owner's control plane over GET/PUT /api/v1/ai/settings (the
  // opt-in toggle DEFAULT OFF — INV-045's own floor; the provider
  // select from the model-adapter registry — scripted/http-openai, the
  // apiKey WRITE-ONLY and SEALED at the api, never returned; the
  // monthly cost cap + the alert threshold + the currency; the
  // no-training ack the live provider demands). NO featureKey — the
  // plan's own reading at W-250: the settings are the owner's control
  // plane (an unentitled tenant configures but never uses: the flags +
  // the opt_in + the cap stand together, INV-045's three floors);
  // permission the 0234-seeded owner key `ai.settings.manage`. The
  // `settings` glyph is the settings group's own EXISTING registry
  // icon (non-directional). NAV_ITEMS 200 → 203.
  {
    id: "ai.settings",
    parentGroup: "ai",
    label: { ar: "إعدادات الذكاء الاصطناعي", en: "AI settings" },
    icon: "settings",
    route: "/ai/settings",
    permission: "ai.settings.manage",
    branchScoped: false,
    archetype: "create-edit",
    order: 40,
  },
  // PHASE-064 (W-263 — T-15, dated 2026-12-18): THE AI AUDIT — the AI
  // family's FIFTH item (the plan's NAV budget's last of the +5):
  // تدقيق الذكاء الاصطناعي / AI audit — the audit view over the trio
  // GET /api/v1/ai/audit/summary (the month-to-date spend) +
  // /audit/interactions?limit=50 (the append-only ledger: every model
  // call's actor, feature, provider/model, tokens, disposition +
  // outcome — INV-045 clause (3)) + /audit/costs?period= (the
  // per-period cost ledger — clause (4)). NO featureKey — the audit
  // reads ride their own permission only (the one-key law, the
  // W-250 controller's own disclosed reading); permission the
  // 0234-seeded owner key `ai.audit.view`. The `activity` glyph is an
  // EXISTING registry icon (non-directional, tested AR+EN like every
  // nav icon). NAV_ITEMS 200 → 203.
  {
    id: "ai.audit",
    parentGroup: "ai",
    label: { ar: "تدقيق الذكاء الاصطناعي", en: "AI audit" },
    icon: "activity",
    route: "/ai/audit",
    permission: "ai.audit.view",
    branchScoped: false,
    archetype: "list-search",
    order: 50,
  },
  // PHASE-066 (W-297 — T-11, D-12, dated 2026-12-20): THE IFRS
  // COMPLIANCE FAMILY — the NINETEENTH group's TEN rows (the D-12 bind:
  // ONE IFRS compliance workspace section — the registers + the tests +
  // the disclosure pack + the ECL board — the count bound at THIS
  // wave's authoring: NAV_ITEMS 209 → 219 · NAV_GROUPS 18 → 19). Every
  // row rides the 0253-seeded family keys (matrix §3.42) under its own
  // feature flag: the NINE measurement surfaces ride `ifrs.measurements`
  // (business + enterprise — the F1 law) and the disclosure pack rides
  // `ifrs.disclosures` (enterprise only). The group sits after tax —
  // the producer → consumer adjacency: the family reads what the
  // ledgers post and feeds what the reports render.
  {
    id: "ifrs.related-parties",
    parentGroup: "ifrs",
    label: { ar: "الأطراف ذات العلاقة", en: "Related parties" },
    icon: "network",
    route: "/ifrs/related-parties",
    featureKey: "ifrs.measurements",
    permission: "ifrs.related-parties.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 10,
  },
  {
    id: "ifrs.grants",
    parentGroup: "ifrs",
    label: { ar: "المنح الحكومية", en: "Government grants" },
    icon: "stamp",
    route: "/ifrs/grants",
    featureKey: "ifrs.measurements",
    permission: "ifrs.grants.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 20,
  },
  {
    id: "ifrs.held-for-sale",
    parentGroup: "ifrs",
    label: { ar: "الأصول المحتفظ بها للبيع", en: "Held for sale" },
    icon: "archive",
    route: "/ifrs/held-for-sale",
    featureKey: "ifrs.measurements",
    permission: "ifrs.held-for-sale.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 30,
  },
  {
    id: "ifrs.investment-property",
    parentGroup: "ifrs",
    label: { ar: "العقارات الاستثمارية", en: "Investment property" },
    icon: "building",
    route: "/ifrs/investment-property",
    featureKey: "ifrs.measurements",
    permission: "ifrs.investment-property.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 40,
  },
  {
    id: "ifrs.impairment",
    parentGroup: "ifrs",
    label: { ar: "الإضمحلال ووحدات توليد النقد", en: "Impairment & CGUs" },
    icon: "flask-conical",
    route: "/ifrs/impairment",
    featureKey: "ifrs.measurements",
    permission: "ifrs.impairment.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 50,
  },
  {
    id: "ifrs.goodwill",
    parentGroup: "ifrs",
    label: { ar: "الشهرة", en: "Goodwill" },
    icon: "pyramid",
    route: "/ifrs/goodwill",
    featureKey: "ifrs.measurements",
    permission: "ifrs.goodwill.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 60,
  },
  {
    id: "ifrs.provisions",
    parentGroup: "ifrs",
    label: { ar: "المخصصات والأحداث الطارئة", en: "Provisions & contingencies" },
    icon: "shield",
    route: "/ifrs/provisions",
    featureKey: "ifrs.measurements",
    permission: "ifrs.provisions.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 70,
  },
  {
    id: "ifrs.going-concern",
    parentGroup: "ifrs",
    label: { ar: "افتراض الاستمرارية", en: "Going concern" },
    icon: "activity",
    route: "/ifrs/going-concern",
    featureKey: "ifrs.measurements",
    permission: "ifrs.going-concern.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 80,
  },
  {
    id: "ifrs.ecl",
    parentGroup: "ifrs",
    label: { ar: "الخسائر الائتمانية المتوقعة", en: "Expected credit losses" },
    icon: "percent",
    route: "/ifrs/ecl",
    featureKey: "ifrs.measurements",
    permission: "ifrs.ecl.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 90,
  },
  // The disclosure pack — the FIVE report contracts' rendering surface
  // (ifrs.related-party-disclosure · ifrs.provision-movements ·
  // ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix —
  // D-11): the ONLY row on the `ifrs.disclosures` ENTERPRISE flag (the
  // 0253-seeded entitlement; the read rides the VIEWER-template key
  // ifrs.disclosures.read — the 0142 §1 viewer law).
  {
    id: "ifrs.disclosures",
    parentGroup: "ifrs",
    label: { ar: "حزمة الإفصاحات", en: "Disclosure pack" },
    icon: "file-text",
    route: "/ifrs/disclosures",
    featureKey: "ifrs.disclosures",
    permission: "ifrs.disclosures.read",
    branchScoped: false,
    archetype: "report",
    order: 100,
  },
  // PHASE-067 (W-313 — T-12, D-15, dated 2026-12-20): THE OWNERSHIP &
  // STRUCTURED-REPORTING FAMILY — the TWENTIETH group's SEVEN rows (the
  // D-15 bind: ONE ownership & structured-reporting workspace section —
  // the combination register + the SBP console + the DB-plan position +
  // the actuarial board + the hyperinflation runs + the NCI ownership +
  // the XBRL layer — the count bound at THIS wave's authoring:
  // NAV_ITEMS 219 → 226 · NAV_GROUPS 19 → 20). The SIX ownership rows
  // ride the 0265-seeded `ifrs.ownership` flag (ENTERPRISE only — the
  // closed-catalog registration, the F1 law) + their 0265-seeded
  // `ifrs.*.manage` keys (matrix §3.43: OWNER + ACCOUNTANT — the D-12
  // tenant-plane accountant-work law); the XBRL row rides the
  // 0265-seeded `ifrs.structured_reporting` flag (ENTERPRISE only). The
  // boards render the W-303…W-312 engines' figures VERBATIM over the
  // EXISTING api family routes (the W-281/W-297 web-console precedent
  // — the boards never grow their own service lane); the group sits
  // after ifrs — the producer → consumer adjacency.
  {
    id: "ownership.combinations",
    parentGroup: "ownership",
    label: { ar: "اندماج الأعمال", en: "Business combinations" },
    icon: "git-compare-arrows",
    route: "/ifrs/combinations",
    featureKey: "ifrs.ownership",
    permission: "ifrs.combinations.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 10,
  },
  {
    id: "ownership.sbp",
    parentGroup: "ownership",
    label: { ar: "المدفوعات على أساس الأسهم", en: "Share-based payments" },
    icon: "stamp",
    route: "/ifrs/sbp",
    featureKey: "ifrs.ownership",
    permission: "ifrs.sbp.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 20,
  },
  {
    id: "ownership.db-plans",
    parentGroup: "ownership",
    label: { ar: "خطط المزايا المحددة", en: "Defined-benefit plans" },
    icon: "calculator",
    route: "/ifrs/db-plans",
    featureKey: "ifrs.ownership",
    permission: "ifrs.db-plans.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 30,
  },
  {
    id: "ownership.actuarial",
    parentGroup: "ownership",
    label: { ar: "الافتراضات الاكتوارية", en: "Actuarial assumptions" },
    icon: "gauge",
    route: "/ifrs/actuarial",
    featureKey: "ifrs.ownership",
    permission: "ifrs.actuarial.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 40,
  },
  {
    id: "ownership.hyperinflation",
    parentGroup: "ownership",
    label: { ar: "التضخم المفرط", en: "Hyperinflation" },
    icon: "trending-up",
    route: "/ifrs/hyperinflation",
    featureKey: "ifrs.ownership",
    permission: "ifrs.hyperinflation.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 50,
  },
  {
    id: "ownership.nci",
    parentGroup: "ownership",
    label: { ar: "الحصص غير المسيطرة", en: "Non-controlling interests" },
    icon: "pie-chart",
    route: "/ifrs/nci",
    featureKey: "ifrs.ownership",
    permission: "ifrs.nci.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 60,
  },
  {
    id: "ownership.xbrl",
    parentGroup: "ownership",
    label: { ar: "التقارير المنظمة (XBRL)", en: "Structured reporting (XBRL)" },
    icon: "barcode",
    route: "/ifrs/xbrl",
    featureKey: "ifrs.structured_reporting",
    permission: "ifrs.xbrl.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 70,
  },
  // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): THE ACCRUAL &
  // RECURRING-COMMERCE FAMILY — the TWENTY-FIRST group's SEVEN rows
  // (the D-12 bind: ONE accrual & recurring-commerce workspace section
  // — the allocation-schedule workspace + the deferred/prepaid balances
  // + the accrual templates & the close checklist + the recurring
  // invoice templates & runs + the customer standing orders + the
  // subscriptions & usage board + the contract balances/RPO — the
  // count bound at THIS wave's authoring: NAV_ITEMS 226 → 233 ·
  // NAV_GROUPS 20 → 21). The FOUR accounting-family rows (the
  // schedules + the balances + the accrual templates + the contract
  // balances) ride the 0270-seeded `accounting.accrual_engine` flag
  // (BUSINESS+ENTERPRISE — the closed-catalog registration, the F1 law)
  // on their 0270-seeded read keys; the recurring pair rides the
  // `sales.recurring_billing` flag + its manage keys; the
  // subscriptions row rides the `sales.subscriptions_depth` flag + the
  // `sales.usage.manage` key. The boards render the W-320…W-328
  // engines' figures VERBATIM over the EXISTING api family routes (the
  // W-281/W-297/W-313 web-console precedent — the boards never grow
  // their own service lane); the group sits after ownership — the
  // producer → consumer adjacency.
  {
    id: "accrual.schedules",
    parentGroup: "accrual",
    label: { ar: "جداول التخصيص", en: "Allocation schedules" },
    icon: "calendar-clock",
    route: "/accrual/schedules",
    featureKey: "accounting.accrual_engine",
    permission: "accounting.allocation.read",
    branchScoped: false,
    archetype: "list-search",
    order: 10,
  },
  {
    id: "accrual.balances",
    parentGroup: "accrual",
    label: { ar: "الأرصدة المؤجلة والمدفوعة مقدمًا", en: "Deferred & prepaid balances" },
    icon: "wallet-cards",
    route: "/accrual/balances",
    featureKey: "accounting.accrual_engine",
    permission: "accounting.allocation.read",
    branchScoped: false,
    archetype: "report",
    order: 20,
  },
  {
    id: "accrual.templates",
    parentGroup: "accrual",
    label: { ar: "قوالب الاستحقاق وقائمة الإقفال", en: "Accrual templates & close checklist" },
    icon: "clipboard-check",
    route: "/accrual/templates",
    featureKey: "accounting.accrual_engine",
    permission: "accounting.allocation.read",
    branchScoped: false,
    archetype: "list-search",
    order: 30,
  },
  {
    id: "accrual.recurring",
    parentGroup: "accrual",
    label: { ar: "الفواتير المتكررة", en: "Recurring invoices" },
    icon: "calendar-days",
    route: "/accrual/recurring",
    featureKey: "sales.recurring_billing",
    permission: "sales.recurring.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 40,
  },
  {
    id: "accrual.standing-orders",
    parentGroup: "accrual",
    label: { ar: "الأوامر الدائمة للعملاء", en: "Customer standing orders" },
    icon: "list-ordered",
    route: "/accrual/standing-orders",
    featureKey: "sales.recurring_billing",
    permission: "sales.standing-orders.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 50,
  },
  {
    id: "accrual.subscriptions",
    parentGroup: "accrual",
    label: { ar: "الاشتراكات والاستخدام", en: "Subscriptions & usage" },
    icon: "activity",
    route: "/accrual/subscriptions",
    featureKey: "sales.subscriptions_depth",
    permission: "sales.usage.manage",
    branchScoped: false,
    archetype: "list-search",
    order: 60,
  },
  {
    id: "accrual.contract-balances",
    parentGroup: "accrual",
    label: {
      ar: "أرصدة العقود والالتزامات المتبقية",
      en: "Contract balances & RPO",
    },
    icon: "scale",
    route: "/accrual/contract-balances",
    featureKey: "accounting.accrual_engine",
    permission: "sales.contract-balances.read",
    branchScoped: false,
    archetype: "report",
    order: 70,
  },
];

/**
 * Pure server-side resolver — the single implementation consumed by the API
 * endpoint (entitlements service + session permissions feed it). Group
 * visibility = entitlement AND ≥1 visible child; groups NEVER render empty;
 * order is the binding group order, items ordered by `order`.
 */
export function resolveNavigation(
  items: readonly NavItem[],
  session: {
    /** Active feature keys for the tenant (derived BR-039 payload). */
    featureKeys: ReadonlySet<string>;
    /** Resolved permission keys for the current user. */
    permissions: ReadonlySet<string>;
  },
): ResolvedNavigation {
  const shortcuts: Record<string, NavItem> = {};
  const groups: ResolvedNavGroup[] = [];
  for (const group of NAV_GROUPS) {
    const visible = items
      .filter((item) => {
        if (item.parentGroup !== group.id) return false;
        if (item.featureKey !== undefined && !session.featureKeys.has(item.featureKey)) return false;
        if (item.permission !== undefined && !session.permissions.has(item.permission)) return false;
        return true;
      })
      .sort((a, b) => a.order - b.order);
    // never an empty group (§2 binding rule)
    if (visible.length === 0) continue;
    for (const item of visible) {
      if (item.shortcut !== undefined) shortcuts[item.shortcut] = item;
    }
    groups.push({ id: group.id, label: group.label, icon: group.icon, items: visible });
  }
  return { groups, shortcuts };
}
