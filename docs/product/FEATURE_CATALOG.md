# Feature Catalog

> **Status:** STABLE · **Owner:** Product & Platform Architecture · **Updated:** 2026-12-21 (PHASE-068 W-319 — the PHASE-068 pack: the THREE family flags `accounting.accrual_engine` · `sales.recurring_billing` · `sales.subscriptions_depth` — the 0270 §2 closed-catalog registration riding the same foundation increment; ALL THREE business + enterprise [STARTER the declared neutral zero — the tier-4 precedent, the phase doc §4's own letter]; ALL underscore segments at the FIRST authoring [the F1/0006 key-shape floor — the 0266 lesson: the phase doc §4's own hyphenated spellings never ship]; the separate-authorization posture disclosed — the NINE `accounting.*`/`sales.*` permission keys [matrix §3.44, no SoD key this family: the posting rides the standing accounting keys] gate the console acts, the flags gate the family surfaces; NO mobile surface this phase — the CR-36 g N/A-recorded row #49 lands at the W-331 gates wave) · 2026-12-20 (PHASE-067 W-315 — the PHASE-067 pack: the TWO family flags `ifrs.ownership` · `ifrs.structured_reporting` — the 0265 §2 closed-catalog registration documented at the phase's full-gates docs canon; BOTH ENTERPRISE ONLY [the phase doc §4's own letter]: the business/ownership family — combinations · SBP · DB plans · actuarial · hyperinflation · NCI — and the XBRL structured-reporting family; the `ifrs` module segment already the v3.1 IFRS depth plane's own addition [CR-42, W-286]; the separate-authorization posture disclosed — the NINE `ifrs.*` permission keys [matrix §3.43, the SoD split `ifrs.combinations.approve` OWNER only] gate the console acts, the flags gate the family surfaces; the FIVE 067 disclosure report contracts ride the STANDING `ifrs.disclosures` flag + the 066 read key — no new read key this family) · 2026-12-20 (PHASE-066 W-298 — the PHASE-066 pack: the TWO family flags `ifrs.measurements` · `ifrs.disclosures` — the 0253 §2 closed-catalog registration documented at the phase's full-gates docs canon; the measurement family BUSINESS + ENTERPRISE with STARTER the declared neutral zero, the disclosure-pack family ENTERPRISE ONLY; the `ifrs` module segment the v3.1 IFRS depth plane's own addition, CR-42; the separate-authorization posture disclosed — the ELEVEN `ifrs.*` permission keys [matrix §3.42] gate the console acts, the flags gate the family surfaces, both floors together) · 2026-12-18 (PHASE-065 W-281 — the PHASE-065 pack: the TWO family flags `growth.referrals` · `growth.tips` — the 0239 §2 closed-catalog registration documented at the phase's docs canon; BOTH granted ALL THREE PLANS (starter + business + enterprise — the public-plane reading, CR-35: "referrals and the voting board are public-plane features available to all plans unless the pricing table says otherwise"); the `growth` module segment is this pack's own module addition (the 056 `billing`/`integrations` + 063 `localization` + 064 `ai` horizontal-plane precedent); the growth capabilities' non-flag posture disclosed — the operator consoles skip feature gating entirely (the `platform.ops_console` entitlement, the 059 dual-gate precedent) and the voting/trust/changelog/legal public surfaces carry NO flag) · 2026-12-16 (PHASE-064 W-248 — the PHASE-064 pack: the THREE family flags `ai.copilot` · `ai.ocr` · `ai.suggest` — the 0234 §2 closed-catalog registration that rode the W-248 foundation increment; all three business + enterprise, STARTER the declared neutral zero (the F1 law); the dual default-OFF floor disclosed (INV-045 — the flags grant the entitlement while the tenant's own `ai_settings.opt_in` DEFAULT FALSE is the operational switch, BOTH floors together); the header-entry LAG REPAIRED here at W-281 in the same increment, disclosed — the §the PHASE-064 pack section itself landed with the 2026-12-16 foundation while the W-263 docs canon missed the header note) · 2026-12-15 (PHASE-063 W-242 — the PHASE-063 pack: the FIVE family flags `localization.hijri` (+ the `localization.hijri.prayer_hints` sub-flag) · `localization.tafqeet` · `localization.seasons` · `localization.islamic_finance` · `localization.jofotara` — the 0231 §2 closed-catalog registration documented at its owning docs wave; all five families business + enterprise, STARTER the declared neutral zero (the F1 law); the per-user rendering floor disclosed — the calendar mode, the numerals, and the Tafqeet print line ride the session plane on every plan, never a flag wall; the country-pack worksheets ride the EXISTING report-engine + tax-engine entitlements — no sixth flag) · 2026-12-14 (PHASE-062 W-225 — the PHASE-062 pack: the FOUR flags `ux.excellence_suite` · `ux.print_studio` · `platform.theming.branding` · `platform.theming.locales` — the 0228 §2 closed-catalog registration documented at its owning docs wave; all four business + enterprise, STARTER the declared neutral zero (the F1 law); the accessibility floor disclosed — dark mode, the core personalization planes, ⌘K, the realtime channel, the PWA shell, the guidance layer, saved views, and the column chooser ride NO flag, every plan, TB-13's own letter) · 2026-12-08 (PHASE-057 W-128 — `reporting.scheduled_reports` closed-with-code at its owning phase: the 0179 `analytics.self_service` plan grants + the W-120 cron delivery engine are the consumer the enterprise grant awaited — DR-035-01's own closure note executed. Earlier: 2026-11-10 PHASE-035 truth restoration — DR-035-01/02/03 · PHASE-036 `platform.custom_fields` · PHASE-038 +5 purchasing sourcing features · PHASE-039 +4 returns & collections features) · 2026-11-12 (PHASE-042 +6 manufacturing-execution features, §27) · 2026-11-12 (PHASE-044 +8 WMS & inventory-intelligence features, §4) · 2026-11-13 (PHASE-043 +3 planning features, §27)

The canonical, exhaustive registry of product features. Every feature has exactly one
**feature key** (`module.feature_name`). This file is the single source of truth referenced by:

- [SUBSCRIPTION_AND_ENTITLEMENTS.md](SUBSCRIPTION_AND_ENTITLEMENTS.md) — which plan grants which feature key.
- [CONFIGURATION_ENGINE.md](CONFIGURATION_ENGINE.md) — feature-dependency closure and conflict rules.
- [INDUSTRY_CATALOG.md](INDUSTRY_CATALOG.md) — which features each industry template emphasizes.
- [BUSINESS_RULES.md](BUSINESS_RULES.md) and [USER_JOURNEYS.md](USER_JOURNEYS.md) — rule and journey traceability.
- [../planning/MASTER_ROADMAP.md](../planning/MASTER_ROADMAP.md) — phase documents cite keys in their scope tables.

Modules mirror the bounded contexts in
[../architecture/MODULE_BOUNDARIES.md](../architecture/MODULE_BOUNDARIES.md). If a capability
is not listed here, it does not exist as an entitlement-bearing feature and adding it requires
the maintenance protocol in §25.

> **Permission key reconciliation note (normative).** Feature keys and permission keys
> (`module.resource.action`) are different identifiers serving different layers
> (entitlements vs authorization). The **canonical permission catalog is
> [../security/AUTHORIZATION_MATRIX.md](../security/AUTHORIZATION_MATRIX.md)** — where a
> permission column in this file drifts from it, AUTHORIZATION_MATRIX wins and this file
> must be corrected. Known reconciliations: POS permissions are the `pos.*` set
> (`pos.terminals.manage`, `pos.sales.sell`, `pos.shifts.manage`,
> `pos.receipts.print` — matrix §3.8, migration 0024) plus the reused
> `sales.pos_session.*` session keys (matrix §3.2) the pos module's shift and
> sync routes enforce; template administration is
> `configuration.templates.*` (not `industry.templates.*`); BOM is
> `manufacturing.boms.*`; settlements use `distribution.settlements.approve`;
> device management is `sync.devices.register/revoke` + `identity.devices.manage`.
> Blueprint v2.0 financial-depth modules own their permission homes directly —
> `fixed_assets.*`, `notes.*`, `installments.*`, `budgeting.*`, `payroll.*`,
> `consolidation.*` (matrix sections §3.11…§3.15) per
> [../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md) §K.
> Implementing phases must reconcile any drift in the same PR (per
> [../testing/REGRESSION_STRATEGY.md](../testing/REGRESSION_STRATEGY.md) §6 docs-drift check).

## 1. Feature key naming rules

1. **Format**: `module.feature_name` — lowercase module, a dot, then a `snake_case` feature
   name. Examples: `sales.invoices`, `inventory.multi_warehouse`, `pos.offline_queue`.
2. **Module segment** MUST be one of the 22 catalog modules below (which map 1:1 or as
   documented aggregates to the module catalog): `platform`, `accounting`, `partners`,
   `items`, `inventory`, `sales`, `purchasing`, `treasury`, `tax`, `reporting`, `crm`,
   `manufacturing`, `distribution`, `pos`, `offline`, `industry`, plus the Blueprint v2.0
   financial-depth modules `fixed_assets`, `notes`, `installments`, `budgeting`,
   `payroll`, `consolidation` (§19–§24, [../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md) §D).
3. **Feature segment** is a noun or noun-phrase describing the user-visible capability
   (`invoices`, `stock_counts`, `bank_reconciliation`) — never a verb, never a phase, never a
   screen name.
4. **Permission keys are a related but distinct namespace**: `module.entity.action`
   (e.g., `sales.invoices.post`, `accounting.journal_entries.create`, `pos.shifts.manage`).
   A feature key usually implies several permission keys; the mapping is seeded in the
   `permissions` table (see [../database/ENTITY_CATALOG.md](../database/ENTITY_CATALOG.md)) and
   consumed by role templates (`owner`, `accountant`, `sales`, `purchasing`, `warehouse`,
   `cashier`, `viewer`).
5. **Industry template IDs** use `industry.<template>` (e.g., `industry.retail`) — see
   [INDUSTRY_CATALOG.md](INDUSTRY_CATALOG.md). Template IDs are configuration artifacts, not
   feature keys, and never appear in entitlement tables directly; plan **add-ons** bundle
   feature keys instead.
6. Keys are immutable once shipped: renaming a key requires a decision record plus a
   migration of `entitlements` rows — prefer never.
7. **No orphan keys**: every key must appear in at least one plan or add-on in
   [SUBSCRIPTION_AND_ENTITLEMENTS.md](SUBSCRIPTION_AND_ENTITLEMENTS.md), and in at least one
   phase's scope.

## 2. Priority and phase legend

| Priority | Delivered by | Meaning |
|----------|--------------|---------|
| **MVP** | PHASE-006…014 (platform base PHASE-002…005) | Part of the Minimum Viable Commercial Release ([../planning/MASTER_ROADMAP.md](../planning/MASTER_ROADMAP.md) MVP gate) |
| **1** | PHASE-015…019 | Industry expansion, POS, manufacturing, CRM |
| **2** | PHASE-020…022 | Offline sync foundation and native clients |
| **3** | PHASE-023…025 | Integrations, enterprise hardening, GA-tier features |
| **4** | PHASE-026…034 | Blueprint v2.0 post-GA expansion — financial depth, industry expansion II, enterprise consolidation ([../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md) §B; MVP and GA gates unchanged — ED-01) |
| **5** | PHASE-035…065 | Blueprint v3.0 completeness program — the audit-gap closure waves, stages 12–15 ([../planning/COMPLETENESS_ROADMAP.md](../planning/COMPLETENESS_ROADMAP.md); phase ids immutable per CR-37; MVP and GA gates unchanged) |

Priority is derived from the delivering phase. Where [../PRODUCT_REQUIREMENTS.md](../PRODUCT_REQUIREMENTS.md)
groups a capability in a different tier (e.g., manufacturing at PHASE-018 is grouped with
tier-2 capabilities in FR-MFG-001), the phase-derived priority in this catalog is
authoritative for entitlement purposes. The **Phase** column is the first phase whose
acceptance criteria include the feature; a phase in parentheses (e.g., `006 (draft) / 007 (post)`)
marks a staged delivery.

## 3. Module: platform

Tenant lifecycle, administration, audit, notifications, and the commercial machinery. Backed
by the `tenancy`, `identity`, `audit`, `notifications`, and `files` modules.

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `platform.registration` | Registration · التسجيل | Public sign-up capturing business name (AR/EN), country, base currency, tax-registration status, and business activity; creates tenant + owner membership | MVP | 004 | public (rate-limited) | — |
| `platform.onboarding` | Onboarding wizard · معالج التهيئة الأولى | Guided setup producing the initial workspace: jurisdiction pack, CoA template, branches, numbering, terminology, opening-balance drafts | MVP | 004 (backend) / 014 (guided UX) | `platform.onboarding.manage` | `platform.registration` |
| `platform.tenant_lifecycle` | Tenant lifecycle · دورة حياة المستأجر | active / suspended / restored / offboarded states with per-transition audit; suspension kills sessions and rejects sync (see [../architecture/MULTI_TENANCY.md](../architecture/MULTI_TENANCY.md) §6) | MVP | 004 | `platform.tenants.manage` | `platform.registration` |
| `platform.branches` | Branch & warehouse registry · سجل الفروع والمستودعات | Register branches and their warehouses; per-branch codes feed numbering and scoping | MVP | 004 | `platform.branches.manage` | `platform.tenant_lifecycle` |
| `platform.users_roles` | Users, roles & invitations · المستخدمون والأدوار | Membership invitations, system role templates (owner, accountant, sales, purchasing, warehouse, cashier, viewer), branch-scoped membership | MVP | 003 / 004 | `platform.users.invite` | `platform.tenant_lifecycle` |
| `platform.audit_trail` | Audit trail · سجل التدقيق | Immutable `audit_events` with actor, time, before/after; filterable console per entity/actor/correlation id | MVP | 003 | `platform.audit.read` | — |
| `platform.entitlements` | Entitlement service · خدمة الاستحقاقات | Materializes effective feature grants per tenant (plan + add-ons + overrides); consumed server-side at module load and per action | MVP | 004 | `platform.entitlements.manage` | `platform.tenant_lifecycle` |
| `platform.subscriptions` | Subscriptions & billing · الاشتراك والفوترة | Plan assignment, checkout via payment-provider adapter with manual-invoicing fallback, renewal, dunning, plan-change history | MVP | 014 | `platform.subscriptions.manage` | `platform.entitlements` |
| `platform.payouts` | Refunds & payout reconciliation · الاستردادات وتسوية دفعات المزوّد | **SUBSTRATE SHIPPED 0035 — the platform feature surface is DEFERRED-059** ([DR-035-03](../decisions/product/DR-035-03-platform-payouts.md); the former "SHIPPED-PHASE-023" claim is retracted): migration 0035 delivered the payout/refund substrate — the provider refund call on the sandbox adapter port (audited `payment.refunded` billing event — the invoice stays PAID, history append-only) + payout-batch reconciliation (sync provider-reported gross/fee/net batches; compare against settled platform payments in the window → RECONCILED or DRIFT with detail, never auto-corrected; the runPayoutReconciliation job, pinned by the `__db__` job test) — but no grant array carries the `platform.payouts` key and no operator screen exists; the console surface lands with PHASE-059. Sandbox depth until [product/DR-002](../decisions/product/DR-002-payment-provider-selection.md) decides the provider — no production cutover claim | 3 | 059 (substrate 0035; DR-035-03; DR-002 OPEN) | `platform.subscriptions.manage` | `platform.subscriptions` |
| `platform.admin_console` | Platform admin console · وحدة تحكم المنصة | Internal staff console: tenant search, status changes, entitlement overrides, suspension, audit review — every action tenant-scoped + audited | MVP | 004 | `platform.admin.access` | `platform.entitlements` |
| `platform.support_access` | Support access · وصول الدعم | Time-boxed, reason-required, audited impersonation of a tenant user by platform staff; tenant-visible entry in audit trail | MVP | 004 | `platform.support.access` | `platform.admin_console` |
| `platform.support_review` | Support-access review report · تقرير مراجعة وصول الدعم | **SHIPPED PHASE-024** (T12; matrix §7): the platform review report over a window — every support session with its grant + end + proxied-read counts + the explicit gap list (expired-unclosed / zero-action / orphaned reads); platform-provided (never plan-metered — security tooling is not paywalled, the `platform.support_access` precedent) | MVP | 024 | `platform.support.access` | `platform.support_access` |
| `identity.mfa_policy` | MFA enforcement policy · سياسة إلزام المصادقة الثنائية | **SHIPPED PHASE-024** (T4; ADR-0015 §4): plan-level `mfa_required_role_keys` + the `identity.mfa.policy` tenant override (mode plan/custom), enforced at login (423 MFA_REQUIRED with `enrollmentRequired` until the 15-minute enrollment-bootstrap session completes) + admin-assisted reset (`identity.mfa.admin_reset`'s first route) + the WebAuthn decision record (DR-024-01: deferred post-GA); platform-provided (never plan-metered) | MVP | 024 | `tenancy.settings.manage` + `identity.mfa.admin_reset` | `platform.users_roles` |
| `audit.review_console` | Tenant audit review console · واجهة مراجعة سجل التدقيق للمستأجر | **SHIPPED PHASE-024** (T8): the tenant-admin audit review surface — actor/action/entity/correlation-id/time filters on `GET /audit/events`, the bounded audited CSV export (E-04), the correlation-id lookup, the web `/audit` screen (NAV gated `audit.view`); platform-provided (never plan-metered) | MVP | 024 | `audit.view` | `platform.audit_trail` |
| `platform.notifications` | Notifications · الإشعارات | In-app inbox + email at MVP; SMS/push adapters later. Event-driven (invoice.overdue, stock.below_reorder, einvoice failures, sync rejections). **Split note (PHASE-014): the billing-critical subset shipped 014** — in-app inbox + preferences + owner emails for limit warnings, subscription state changes, invoice.overdue, stock.below_reorder, reconciliation/assertion failures; **PHASE-015 generalized the in-app leg** (category domains widened to `stock` + `templates`: BR-019 reorder digests, template upgrade offers — never auto-applied); e-invoice/sync event integrations and SMS/push adapters remain with their owning phases (023/020+) | MVP | 003 (email) / 014 (billing-critical in-app) / 015 (generalized in-app) | `platform.notifications.manage` | — |
| `platform.files` | Attachments & files · المرفقات | Tenant-scoped file objects (receipts, contracts, exports) with signed URLs and upload validation | MVP | 002 (infra) / 006 (usage) | `platform.files.upload` | — |
| `platform.data_export` | Tenant data export · تصدير بيانات المستأجر | Full structured export (JSON + CSV per entity + document PDFs) used for offboarding and on-demand download | MVP | 014 | `platform.tenants.manage` | `platform.tenant_lifecycle` | *(marker corrected 004→014 per PHASE-004 §2: the export/offboarding flows land with the PHASE-014 billing/offboarding work; the `tenancy.export.request`/`tenancy.offboarding.execute` permissions exist in the PHASE-003 seed — corrected at PHASE-004 completion)* |
| `platform.custom_fields` | Custom fields & form designer · الحقول المخصصة ومصمم النماذج | Typed custom fields (TEXT/NUMBER/DATE/BOOLEAN/SELECT/MULTISELECT/REFERENCE) on the six first-wave entities (partners, items, sales invoices, purchase orders, employees, projects), tenant-managed picklists (قوائم القيم), and per-entity form layouts with role overrides (مصمم النماذج) — a tenant adds, validates and renders a field with zero code changes, zero migrations, zero deploys (migration `0049`; ADR-0019; BR-057/058/059); values injected into the entities' APIs via one reusable guard; the `/settings/custom-fields` manager is online-only; plan grants: **business + enterprise** (starter excluded — the tier-4 precedent, riding 0049's DATA-ONLY tail block, the 0048 convention) | 5 | 036 | `configuration.custom_fields.manage` (+ `configuration.custom_fields.read`, `configuration.form_layouts.manage`) | `platform.onboarding` |
| `platform.data_migration` | Data import & migration toolkit · استيراد البيانات والترحيل | **SHIPPED PHASE-040** (migrations `0060`/`0062`; CR-10, H-17, IN-26): the seven-kind import engine (COA, ACCOUNT_OPENING_BALANCES, FIXED_ASSETS, EMPLOYEES, PRICE_LISTS, CONTRACTS, BUDGETS) with the BR-066 dry-run → acknowledged-atomic-commit discipline (the zero-write preview, the mapping snapshot, the all-or-nothing worker, per-kind applies through the OWNING module's real services — no journal bypass), the bilingual per-row error reports (AR+EN, CSV export), the saved-mapping wizard (`import_mappings`, both directions — a map created for one file reuses on a second file with zero re-mapping), the QuickBooks/Odoo/Excel-generic migration adapters with DOCUMENTED column mappings + downloadable templates ([../migration/MIGRATION_ADAPTERS.md](../migration/MIGRATION_ADAPTERS.md)), and the `/settings/imports` hub; plan grants: **business + enterprise** (0060 §8 — the 0051 tier-4 precedent, starter excluded) | 4 | 040 | `configuration.imports.manage` | `platform.onboarding` |
| `platform.demo_data` | Demo-data loader · محمّل البيانات التجريبية | **SHIPPED PHASE-040** (migration `0060`; TB-19/TB-20): one click seeds a fresh tenant with realistic data per ANY of the 13 shipped industry templates — 10 customers + 5 suppliers (bilingual), 8 industry-flavored items, a price list, opening stock posted through the opening engine (G-16), 6 posted sales invoices (create→submit→approve→post, SoD via the synthetic demo approver pair), 3 receipts (three-step + SoD) — every journal through the posting engine so reports/dashboards light up with real GL data; idempotent re-run (zero-write no-op), a tenant with posted real documents refuses (typed), and the platform-plane SANDBOX provisioning (OA-05) rides it with a time-box/quota/one-time-owner-credential wrapper (migrations `0061`/`0063`); plan grants: **ALL plans** — the recorded trial-enablement decision (0060 §8: a trial tenant must be able to light up with demo data; that is the whole point of a trial) | 4 | 040 | `configuration.demo_data.manage` | `platform.onboarding` |

## 4. Module: accounting

The double-entry core. All features enforce the invariants in
[../accounting/ACCOUNTING_INVARIANTS.md](../accounting/ACCOUNTING_INVARIANTS.md); postings go
through the centralized engine ([ADR-0007](../architecture/ADR/ADR-0007-centralized-posting-engine.md)).

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `accounting.chart_of_accounts` | Chart of accounts · دليل الحسابات | Bilingual hierarchical CoA; leaf-only posting; system purpose mapping (AR_CONTROL, VAT_PAYABLE, …) onto tenant accounts | MVP | 007 | `accounting.coa.manage` | `platform.onboarding` |
| `accounting.fiscal_calendar` | Fiscal calendar · السنة والفترات المالية | Fiscal years, monthly periods, OPEN / SOFT_CLOSED / LOCKED states with audited transitions | MVP | 007 | `accounting.periods.manage` | — |
| `accounting.journal_entries` | Journal entries · قيود اليومية | Manual journals with drafts, templates, bilingual memos; posted entries immutable (INV-003), reversal-only correction (INV-014) | MVP | 007 | `accounting.journal_entries.create` | `accounting.chart_of_accounts` |
| `accounting.recurring_journals` | Recurring journals · القيود الدورية | Scheduled pg-boss generation of draft entries from recurrence definitions; never auto-posts | MVP | 007 | `accounting.recurring_journals.manage` | `accounting.journal_entries` |
| `accounting.approvals` | Approval workflows · اعتماد المستندات | Per-document-type policies: none / single / two-step / amount-threshold; self-approval blocked by default; preview equals posting | MVP | 007 | `accounting.approvals.configure` | `accounting.journal_entries` |
| `accounting.general_ledger` | General ledger · دفتر الأستاذ العام | GL listing with account drill-down to source documents; filters mirror GL report parameters | MVP | 007 | `accounting.gl.read` | `accounting.journal_entries` |
| `accounting.opening_balances` | Opening balances · الأرصدة الافتتاحية | Draft opening balances for accounts, partners, cash, and stock (PHASE-006 drafts); posted once via opening period (PHASE-007) | MVP | 006 (draft) / 007 (post) | `accounting.opening_balances.post` | `accounting.fiscal_calendar` |
| `accounting.multi_currency` | Multi-currency · تعدد العملات | Dated exchange-rate table, per-document rate override, realized FX differences at settlement, optional unrealized revaluation run | MVP | 007 | `accounting.multi_currency` | `accounting.journal_entries` |
| `accounting.cost_centers` | Cost centers · مراكز التكلفة | Analytical dimension on journal lines; basic tree at PHASE-007 | MVP | 007 | `accounting.cost_centers.manage` | `accounting.journal_entries` |
| `accounting.projects` | Projects dimension · المشاريع | Second analytical dimension linked to service contracts and job costing | 1 | 019 (shipped 2026-11-03) | `accounting.projects.manage` | `accounting.cost_centers` |
| `accounting.period_close` | Period close · إقفال الفترة | System-verified close checklist (subledgers, bank recs, recurring journals, FX, counts, VAT) → SOFT_CLOSED → LOCKED; monitored reopen | MVP | 007 | `accounting.period_close` | `accounting.fiscal_calendar` |
| `accounting.year_end_close` | Year-end close · إقفال السنة | Closing entry to retained earnings, reversible as a unit; prior-year statements immutable | MVP | 007 | `accounting.year_end_close` | `accounting.period_close` |
| `accounting.reconciliation` | Reconciliation health center · مساحة المطابقة | Scheduled + on-demand subledger↔control checks (AR, AP, inventory, WIP, cash, VAT, GRNI) with drift triage; flagship screen | MVP | 007 (jobs) / 013 (workspace) | `accounting.reconciliation.run` | `accounting.general_ledger` |
| `accounting.fixed_assets` | Fixed assets & depreciation · الأصول الثابتة | Asset register and depreciation schedules | 3 | 025 (scope review) | `accounting.fixed_assets.manage` | `accounting.chart_of_accounts` |

## 5. Module: partners

Unified party model (customers, suppliers, both) — [../accounting/RECEIVABLES_AND_PAYABLES.md](../accounting/RECEIVABLES_AND_PAYABLES.md).

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `partners.directory` | Partner directory · دليل جهات التعامل | Unified partners with bilingual names, tax numbers, contacts, addresses, kind (customer/supplier/both), status | MVP | 006 | `partners.manage` | `platform.onboarding` |
| `partners.credit_terms` | Credit terms · شروط الدفع | Payment terms (net 7/15/30/60/custom) assigned per partner; drive due dates | MVP | 006 | `partners.credit_terms.manage` | `partners.directory` |
| `partners.credit_management` | Credit management · إدارة الائتمان | Per-partner credit limit + overdue policy (block/warn/ignore) enforced at sales-document approval (BR-001) | MVP | 012 | `partners.credit.manage` | `partners.credit_terms` |
| `partners.statements` | Partner statements · كشوف الحسابات | Open items + activity with running balance and aging, bilingual RTL print, as-of determinism | MVP | 012 (data) / 013 (print) | `partners.statements.read` | `partners.directory` |
| `partners.personal_accounts` | Personal account views · الحسابات الشخصية | Shareable-documents-only mobile view of balance, invoices, receipts for the partner's own scope | 2 | 022 | customer-scoped token | `partners.statements` |
| `partners.customer_portal` | Customer self-service portal · بوابة العملاء | Web self-service: statements, invoice download, dispute messages | 3 | 060 (PLANNED — [DR-035-02](../decisions/product/DR-035-02-customer-portal.md)) | customer-scoped token | `partners.personal_accounts` |

## 6. Module: items

Item master data shared by all trading flows.

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `items.item_master` | Item master · بطاقة الصنف | Items (stock/service/composite) with bilingual names, category, default UoM, tax code, costing method, tracking flags, reorder defaults | MVP | 006 | `items.manage` | `platform.onboarding` |
| `items.categories` | Item categories · تصنيفات الأصناف | Hierarchical bilingual taxonomy; drives default tax codes and reporting | MVP | 006 | `items.categories.manage` | `items.item_master` |
| `items.units_of_measure` | Units of measure · وحدات القياس | UoM registry with conversion factors and per-UoM pricing/barcodes | MVP | 006 | `items.uom.manage` | `items.item_master` |
| `items.barcodes` | Barcodes · الباركود | Multiple barcodes per item, per UoM; consumed by POS scanning and count sheets | MVP | 006 | `items.barcodes.manage` | `items.item_master` |
| `items.price_lists` | Price lists · قوائم الأسعار | Sale/purchase price lists with validity, per-UoM prices, min-qty tiers; precedence per BR-003 | MVP | 006 | `items.price_lists.manage` | `items.item_master` |
| `items.import_export` | Import & export · الاستيراد والتصدير | XLSX/CSV import of partners, items, opening balances with dry-run validation and row-level error reports | MVP | 006 | `items.import` | `items.item_master`, `partners.directory` |
| `items.composite_products` | Composite products · المنتجات المركبة | Bundles and kits exploded into components at issue; recipe maintenance | 1 | 015 | `items.composites.manage` | `items.item_master`, `inventory.stock_ledger` |

## 7. Module: inventory

Stock ledger and valuation — accounting rules in
[../accounting/INVENTORY_ACCOUNTING.md](../accounting/INVENTORY_ACCOUNTING.md).

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `inventory.multi_warehouse` | Multi-warehouse stock · تعدد المستودعات | Stock per warehouse per branch; branch-level visibility rules; van warehouses appear at PHASE-017 | MVP | 010 | `inventory.warehouses.manage` | `platform.branches` |
| `inventory.stock_ledger` | Stock ledger · سجل حركة المخزون | Immutable `stock_moves` (receipt/issue/transfer/adjust) with reason, valuation, source document; atomic with journals (INV-018) | MVP | 010 | `inventory.read` | `items.item_master`, `inventory.multi_warehouse` |
| `inventory.valuation` | Valuation (WAC/FIFO) · تقييم المخزون | Weighted average (default) or FIFO layers per tenant, consistent per item; method switch = dated revaluation posting (INV-017) | MVP | 010 | `inventory.valuation.read` | `inventory.stock_ledger` |
| `inventory.batch_tracking` | Batch & expiry tracking · تتبع الدفعات والصلاحية | Batches/lots with expiry; FEFO issuing for expiry-enabled items; expiry write-off workflow | MVP | 010 | `inventory.batches.manage` | `inventory.stock_ledger` |
| `inventory.serial_tracking` | Serial & IMEI tracking · الأرقام التسلسلية ورمز الجهاز | Per-unit serials/IMEI with in_stock/sold/returned status; sale and return bind units | MVP | 010 | `inventory.serials.manage` | `inventory.stock_ledger` |
| `inventory.stock_counts` | Stock counts · جرد المخزون | Count sessions (full/partial, blind option), snapshot of system qty, variance review, adjustment posting (BR-015) | MVP | 010 | `inventory.counts.manage` | `inventory.stock_ledger` |
| `inventory.stock_transfers` | Stock transfers · تحويل المخزون | Warehouse-to-warehouse moves with IN_TRANSIT state (visible, not sellable); two-leg stock effect | MVP | 010 | `inventory.transfers.manage` | `inventory.stock_ledger` |
| `inventory.reservations` | Stock reservations · حجوزات المخزون | Reservation pool for confirmed orders with expiry; hard/soft reservation policies (soft availability check exists from PHASE-012) | 1 | 015 | `inventory.reservations.manage` | `inventory.stock_ledger`, `sales.orders` |
| `inventory.wms` | WMS location tree · شجرة مواقع المستودع | Zones/aisles/racks/bins with scan barcodes, zone types (PICKING/BULK/QUARANTINE/DOCK/STAGE), pick sequence, bin-level contents board with AVAILABLE/QUARANTINE/HOLD status, the INV-029 reconciliation probe, and LPN plates (bind/move-by-LPN) — PHASE-044 (migrations 0067–0073; `/inventory/locations`) | 1 | 044 | `inventory.wms.locations` | `inventory.multi_warehouse` |
| `inventory.putaway` | Directed putaway · التخزين الموجّه | Priority-ordered condition rules generating suggested PUTAWAY tasks on goods receipt; scan-confirmed structural moves with the typed wrong-bin rejection; the PP-12 BIN-LABEL-V1 print — PHASE-044 (`/purchasing/receipts` queue) | 1 | 044 | `inventory.wms.putaway` | `inventory.wms` |
| `inventory.picking` | Directed picking · الانتقاء الموجّه | Per-warehouse strategy (FIFO/FEFO/NEAREST + allow-partial), pick waves (PW-) grouping deliveries, scan-verified task confirms, the cluster route, and the delivery-post directedTakes integration — PHASE-044 (`/inventory/pick-waves`) | 1 | 044 | `inventory.wms.picking` | `inventory.wms` |
| `inventory.cycle_counts` | Cycle counting · الجرد الدوري | ABC-frequency schedules generating bin-aware count documents (DRAFT→COUNTED→VARIANCE_REVIEW→POSTED), recount + the BR-075 supervisor threshold, variance posting through G-13/G-14 with CYCLE_COUNT reasons — PHASE-044 (`/inventory/cycle-counts`) | 1 | 044 | `inventory.cycle_counts` | `inventory.wms`, `inventory.stock_counts` |
| `inventory.abc` | ABC classification · تصنيف ABC | The Pareto walk over consumption value/velocity with configurable thresholds; the latest generation drives count frequency and slotting hints — PHASE-044 (`/inventory/abc`) | 1 | 044 | `inventory.abc` | `inventory.wms` |
| `inventory.serial_ledger` | Serial-movement ledger · دفتر حركة التسلسلي | Append-only per-serial history (receive/putaway/pick/transfer/adjust/return/quarantine/kit/consignment events) with document references — the audit's "serials without movements" gap closed — PHASE-044 | 1 | 044 | `inventory.tracking.serial_ledger` | `inventory.serial_tracking` |
| `inventory.quarantine` | Quarantine & hold board · لوحة الحجر الصحي | AVAILABLE↔QUARANTINE/HOLD transitions with the G-43 policy-gated leg (BR-077), the three dispositions (RELEASE/RTV/SCRAP), and the PHASE-050 quality-hold integration point — PHASE-044 (`/inventory/quarantine`) | 1 | 044 | `inventory.quarantine` | `inventory.wms` |
| `inventory.consignment` | Consignment & VMI · مخزون الأمانة | Vendor-owned stock at bin level excluded from valuation and ATP (BR-076), receive/return structural legs, and the G-44 consumption settlement — PHASE-044 | 1 | 044 | `inventory.tracking.consignment` | `inventory.wms` |
| `inventory.reorder_levels` | Reorder levels · مستويات إعادة الطلب | Per-item-per-warehouse reorder points (fields from PHASE-010) with `stock.below_reorder` notifications and replenishment suggestions | 1 | 015 | `inventory.reorder.manage` | `inventory.stock_ledger`, `platform.notifications` |

## 8. Module: sales

Order-to-cash documents and receivables (job cards + commissions added by
**PHASE-017**, migration `0025_automotive_distribution.sql`; the former
CAPABILITY_MATRIX §3 intake key `sales.job_cards` is a full catalog row since 017 with
its plan grants per §25 step 3 — the CAPABILITY_MATRIX §2.6 reconciliation resolved:
job cards ship as a sales-module document with no contract dependency; PHASE-019
generalizes into `crm.service_orders`).

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `sales.quotations` | Quotations · عروض الأسعار | DRAFT → SENT → ACCEPTED (converts to order) / REJECTED / EXPIRED; no ledger effect | MVP | 012 | `sales.quotations.manage` | `items.price_lists`, `partners.directory` |
| `sales.orders` | Sales orders · أوامر البيع | Confirmed orders with line reservations policy, branch + warehouse targeting; source of deliveries and invoices | MVP | 012 | `sales.orders.manage` | `sales.quotations`, `inventory.stock_ledger` |
| `sales.deliveries` | Delivery notes · إشعارات التسليم | Goods-out documents posting COGS without AR; convert to invoice later | MVP | 012 | `sales.deliveries.manage` | `sales.orders`, `inventory.stock_ledger` |
| `sales.invoices` | Sales invoices · فواتير البيع | Cash/credit invoices with tax snapshot per line, auto-post policy for cash sales (BR-005), official numbering (BR-029) | MVP | 012 | `sales.invoices.post` | `sales.orders`, `tax.engine` |
| `sales.credit_notes` | Credit notes · الإشعارات الدائنة | Returns and corrections referencing invoices; stock re-entry at original cost; return-window policy (BR-004) | MVP | 012 | `sales.credit_notes.post` | `sales.invoices` |
| `sales.receipts` | Receipts · سندات القبض | Cash/bank/cheque receipts with FX rates; AR posting and settlement | MVP | 012 | `sales.receipts.post` | `treasury.accounts` |
| `sales.allocations` | Allocations · التخصيصات | Explicit receipt↔invoice allocations, FIFO suggestion, partial + on-account amounts (INV-016) | MVP | 012 | `sales.allocations.manage` | `sales.receipts`, `sales.invoices` |
| `sales.credit_limits` | Credit limits · حدود الائتمان | Credit-limit + overdue enforcement configuration at sales approval (block/warn/ignore) — see BR-001 | MVP | 012 | `sales.credit_limits.configure` | `partners.credit_management` |
| `sales.receivables_aging` | Receivables aging · أعمار الديون | Aging buckets from open items at as-of date; overdue notifications (invoice.overdue) | MVP | 012 | `sales.receivables.read` | `sales.invoices`, `sales.allocations` |
| `sales.reps` | Sales representatives · مندوبو المبيعات | Rep records with attribution on sales documents (PHASE-012) | MVP | 012 | `sales.reps.manage` | `partners.directory` |
| `sales.commissions` | Commissions · العمولات | **SHIPPED PHASE-017** — per-rep rules (flat or tiered bands; INVOICED/COLLECTED basis), runs with accrual posting at run time (DR commissions expense · CR accrued commissions — POSTING_ENGINE §4), exclusion note-lines for basis mismatches, payouts via treasury payments; commissions never modify an invoice or its VAT | 1 | 017 | `sales.commissions.manage` | `sales.reps` |
| `sales.discount_management` | Discounts & free goods · الخصومات والسلع المجانية | Line/document discounts with role ceilings (BR-002) and free-goods lines; PHASE-017 adds reason-coded zero-price FOC lines (BR-008 — `foc_reason_code` on invoice lines; full COGS, zero revenue) + the rule-based engine lives at `distribution.free_goods` | MVP | 012 → 017 (FOC reason codes) | `sales.discounts.apply` | `sales.invoices` |
| `sales.job_cards` | Job cards · بطاقات العمل | Workshop work order (parts + labor lines) DRAFT → IN_PROGRESS → COMPLETED → INVOICED + CANCELLED; diagnosis quotation, reservation/issue linkage (reserve vs issue-immediate COGS), warranty credit notes — **SHIPPED PHASE-017** (migration `0025`; `industry.automotive`'s REQUIRED capability) | 1 | 017 | `sales.job_cards.manage` | `sales.quotations`, `inventory.reservations` |
| `sales.commerce_channels` | Commerce channel staging · استيراد طلبات قنوات التجارة | **SHIPPED PHASE-023** (migration 0035): e-commerce channel order import through the `CommerceChannelPort` (the fake adapter ships first — no real channel claimed; `ShippingPort` reserved with a fake): upsert by natural key per (tenant, channel, channel order id) with Idempotency-Key batches (duplicate batches replay the recorded outcome); financial-field drift on re-import flags CONFLICT for explicit human resolution (KEEP_EXISTING / TAKE_INCOMING — ADR-0012, never last-write-wins) | 3 | 023 | `sales.commerce.manage` | `partners.directory` |
| `sales.rma` | Customer RMAs · مرتجعات البيع | **SHIPPED PHASE-039** (migration 0055; its purchasing mirror is `purchasing.rma`, 0059): the operational returns workflow (H-12/S-14) — REQUESTED → APPROVED (SoD creator ≠ approver, `RMA-{YYYY}-{SEQ:6}` reserved at approval) → RECEIVED → INSPECTED (disposition RESTOCK/SCRAP/REFUND — BR-064) → terminal completion auto-generating the credit note through the posting engine: restock re-shelves at the ORIGINAL issue cost (G-35), scrap writes off DR the tenant-mapped scrap-loss account · CR COGS (G-36, fail-closed), refund pays out AR relief + cash with the treasury movement (G-37); per-line qty bounded by invoiced − credited − open-RMA; the managed-warranty register rides the returns workspace as its second tab; plan grants: **business + enterprise** (0056 §10 — the tier-4 precedent, starter excluded) | 5 | 039 | `sales.rma.read` (+ `sales.rma.manage`, `sales.rma.approve`) | `sales.invoices` |
| `sales.warranties` | Managed warranties · الضمانات | **SHIPPED PHASE-039** (migration 0055): structured warranty terms (S-15) — typed jsonb `{durationMonths 1..120, coverage REPAIR/REPLACE/REFUND/LABOR_ONLY/PARTS_ONLY, basis INVOICE_DATE/DELIVERY_DATE, mileageLimitKm?}` replacing the free-text blob, start/end dates computed in whole UTC months (month-end clamped), and the daily 30/7/0-day expiry sweep notifying through category `warranties`; operational evidence only — no ledger legs; plan grants: **business + enterprise** (0056 §10) | 5 | 039 | `sales.warranties.manage` | `sales.invoices` |
| `sales.dunning` | Collections & dunning · التحصيل والمطالبات | **SHIPPED PHASE-039** (migrations 0056–0058): the escalating collections ladder (H-13/S-16, BR-065 monotonic — one step per sweep run, one letter per (invoice, step)) — step policies (days × channel × template, escalate, terminal-only agency referral), the letters register with deterministic bilingual snapshots (EMAIL live; WHATSAPP/SMS deferred post-041 through the channel port), the late-fee register (L1-12 — the fee invoice posts through the sales engine, STATUTORY_CAP is REQUIRES_VERIFICATION), logged collection actions with outcome codes, periodic partner credit reviews (L1-10 — classes A–D, the blocked class takes the BR-001 posture) and the collection-agency terminal layer (L1-11 — referrals with snapshotted commission terms, hashed callback tokens, the G-39 commission at settlement); includes the agencies/referrals workspace; plan grants: **business + enterprise** (0056 §10) | 5 | 039 | `sales.dunning.manage` (+ `sales.late-fees.manage`, `sales.collection-agencies.manage`) | `sales.invoices` |

## 9. Module: purchasing

Procure-to-pay documents and payables.

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `purchasing.requests` | Purchase requests · طلبات الشراء | Internal requisitions with approval routing to PO creation | MVP | 011 | `purchasing.requests.manage` | `items.item_master` |
| `purchasing.orders` | Purchase orders · أوامر الشراء | DRAFT → ISSUED → CLOSED with linked revisions; supplier, branch, expected date, approval thresholds (BR-010) | MVP | 011 | `purchasing.orders.manage` | `purchasing.requests`, `partners.directory` |
| `purchasing.goods_receipts` | Goods receipts · سندات استلام البضاعة | GRN posting stock + GRNI accrual; batch capture at receipt; landed-cost fields captured (full allocation at PHASE-015) | MVP | 011 | `purchasing.goods_receipts.manage` | `purchasing.orders`, `inventory.stock_ledger` |
| `purchasing.supplier_invoices` | Supplier invoices · فواتير الموردين | AP invoices clearing GRNI; supplier's own number recorded; match outcome before approval | MVP | 011 | `purchasing.supplier_invoices.post` | `purchasing.goods_receipts` |
| `purchasing.debit_notes` | Debit notes · الإشعارات المدينة | AP corrections mirroring supplier invoices | MVP | 011 | `purchasing.debit_notes.post` | `purchasing.supplier_invoices` |
| `purchasing.payments` | Payments · سندات الصرف | Supplier/payee payments with allocation to supplier invoices (mirror of receipts) | MVP | 011 | `purchasing.payments.post` | `treasury.accounts` |
| `purchasing.three_way_matching` | Three-way matching · المطابقة الثلاثية | Order ↔ receipt ↔ invoice consistency with tolerance rules and match outcomes recorded before approval (BR-009) | MVP | 011 | `purchasing.matching.review` | `purchasing.supplier_invoices` |
| `purchasing.landed_costs` | Landed costs · تكاليف الوصول | Freight/customs/insurance allocation by value or quantity into item cost; revalues layers before issue where possible (baseline allocation shipped 011; full workflow — UI + entitlement activation — 015) | 1 | 011 (baseline) / 015 (full workflow) | `purchasing.landed_costs.manage` | `purchasing.goods_receipts` |
| `purchasing.rfqs` | RFQs & sourcing · طلبات عروض الأسعار | The negotiation loop: RFQ rounds (open/invited), supplier quotes, the award matrix with the 3-bid rule (BR-062), award → PO/release | 1 (tier 4 depth) | 038 | `purchasing.rfqs.read` | `purchasing.orders` |
| `purchasing.blanket_orders` | Blanket agreements · الاتفاقيات الإطارية | Standing supplier agreements: validity windows, min/max commitments, price locks, releases with the generated PO | 1 | 038 | `purchasing.rfqs.read` | `purchasing.orders` |
| `purchasing.supplier_scorecards` | Supplier scorecards · تقييم الموردين | Rolling-window delivery/quality/price scorecards + the approved-vendor-per-item list | 1 | 038 | `purchasing.rfqs.read` | `purchasing.goods_receipts` |
| `purchasing.capex_requests` | CAPEX requests · طلبات الشراء الرأسمالي | Budget-checked capital requests with the 028 guard (advisory default) and SoD approval | 1 | 038 | `purchasing.capex.read` | `purchasing.requests` |
| `purchasing.supplier_portal` | Supplier portal (skeleton) · بوابة الموردين | The scoped quote-submission endpoint (the token IS the credential; audited, rate-limited) — the full portal lands in 060 | 1 | 038 | `purchasing.rfqs.manage` | `purchasing.rfqs` |
| `purchasing.rma` | Supplier returns (RTV) · مرتجعات الموردين | **SHIPPED PHASE-039** (migration 0059, the v3.2/R-03 mirror): the return-to-vendor workflow — REQUESTED → APPROVED (SoD creator ≠ approver, `SRTV-{YYYY}-{SEQ:6}` reserved at approval) → SHIPPED (goods out through the movement engine, no-negative-stock applies — the issues ride the `manual_issue` source with reason `SUPPLIER_RETURN`, the documented CHECK-domain deviation) → CREDITED, auto-generating the AP debit note POSTED against the G-38 journal (DR `AP_CONTROL` · CR the tenant-mapped purchase-returns account `purchasing.supplier_return_account`, fail-closed); per-line qty bounded by purchased − returned; plan grants: **business + enterprise** (0056 §10 — the tier-4 precedent, starter excluded) | 5 | 039 | `purchasing.rma.read` (+ `purchasing.rma.manage`) | `purchasing.orders` |

## 10. Module: treasury

Cash, banking, expenses, shifts.

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `treasury.accounts` | Cash & bank accounts · الحسابات النقدية والبنكية | CASH/BANK/PETTY accounts linked to GL accounts; the account ledger IS the movements (INV-019) | MVP | 008 | `treasury.accounts.manage` | `accounting.chart_of_accounts` |
| `treasury.receipts_disbursements` | Receipts & disbursements · سندات القبض والصرف | Generic money-in/out documents consumed by AR/AP flows with method, currency, and value date | MVP | 008 | `sales.receipts.post` (money-leg service is treasury-owned; document permission follows table ownership — matrix §1.1) | `treasury.accounts` |
| `treasury.petty_cash` | Petty cash · الصندوق النقدي الصغير | Small-cash fund with its own account, reimbursement cycle, and limits (BR-020) | MVP | 008 | `treasury.petty_cash.manage` | `treasury.accounts` |
| `treasury.cash_transfers` | Cash transfers · التحويلات النقدية | Account↔account transfers with charges; DRAFT → POSTED | MVP | 008 | `treasury.transfers.post` | `treasury.accounts` |
| `treasury.expenses` | Expenses & claims · المصروفات والمطالبات | Expense categories, claims with receipt attachments, approval policies, payout posting (BR-023) | MVP | 008 | `treasury.expenses.submit` | `treasury.accounts`, `platform.files` |
| `treasury.expense_categories` | Expense categories · تصنيفات المصروفات | Bilingual categories mapped to expense accounts with per-category approval policy | MVP | 008 | `treasury.expense_categories.manage` | `treasury.expenses` |
| `treasury.cashier_shifts` | Cashier shifts · وردية الصندوق | Opening float, sales capture, closing count, difference posting (BR-021); POS-grade shift UX at PHASE-016 | MVP | 008 | `treasury.shifts.manage` | `treasury.accounts` |
| `treasury.bank_reconciliation` | Bank reconciliation · التسوية البنكية | Statement import (per-bank format adapters), auto-match + manual match, unmatched aging, per-account period lock | MVP | 008 | `treasury.bank_reconciliation.manage` | `treasury.accounts` |
| `treasury.bank_statement_parking` | Parked statement lines · الصفوف المتوقفة من كشف الحساب | **SHIPPED PHASE-023** (migration 0035): unparseable statement rows park for manual mapping — raw cells verbatim, amounts NEVER guessed; resolution writes + links the mapped line, discard records why; two new format families (`csv-debit-credit`, `csv-with-balances` with advisory balance-drift warnings — never silent corrections) + the seeded format-family registry (no bank-specific attribution without verified documentation) | 3 | 023 | `treasury.bank_reconciliation.manage` | `treasury.bank_reconciliation` |
| `treasury.cheques` | Cheques · الشيكات | Cheque payment method with status tracking (received/deposited/cleared/bounced) — no bank integration (A-014); **PHASE-008 deferred the full lifecycle (the `method` enum reserves the CHEQUE value; no half lifecycle inside receipts — phase doc §2 out-of-scope note) and the chain TERMINATES at PHASE-027: cheques are delivered by the `notes` module (accounting DR-003, [../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md) ED-03 — register §D re-points this key with exactly that note; the receipts `method` value stays a payment-method flag with no custody semantics)** | 4 | 027 (delivered by `notes`) | `treasury.cheques.manage` | `treasury.receipts_disbursements` |

## 11. Module: tax

Treatment model and jurisdiction packs — [../localization/TAX_ENGINE.md](../localization/TAX_ENGINE.md).

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `tax.engine` | Tax engine · محرك الضريبة | Deterministic line→tax-lines resolution; treatments, snapshots at posting, summaries; no UI of its own | MVP | 009 | (internal; consumed via documents) | `accounting.journal_entries` |
| `tax.codes` | Tax codes · رموز الضريبة | Tenant tax codes binding items/lines to treatment + rate snapshot policy | MVP | 009 | `tax.codes.manage` | `tax.engine` |
| `tax.registrations` | Tax registrations · التسجيل الضريبي | Per-jurisdiction registration status; unregistered tenants compute `NOT_SUBJECT` cleanly | MVP | 009 | `tax.registrations.manage` | `tax.engine` |
| `tax.jurisdiction_packs` | Jurisdiction packs · حزم الدول | Versioned country packs: rates with effective dates, invoice requirements, numbering rules; includes no-VAT jurisdictions | MVP | 009 | platform-level (`tax.packs.apply`) | — |
| `tax.vat_return` | VAT return · الإقرار الضريبي | Per-period aggregation of tax summaries vs GL tax accounts (INV-012); ready-to-file gating; bilingual report | MVP | 009 | `tax.vat_return.read` | `tax.engine`, `accounting.general_ledger` |
| `tax.einvoicing_framework` | E-invoicing framework · إطار الفوترة الإلكترونية | **OPERATIONAL since PHASE-023** (migration `0035_external_integrations.sql`) — no longer architecture-only: the submission registry (1:N per adapter — one LIVE row per document × adapter; retry chains via `retry_of_submission_id`; sealed payload/response artifacts, AES-256-GCM via `EINVOICING_SECRET_KEY` falling back to `IDENTITY_SECRET_KEY`), the adapter-neutral state machine (PENDING → GENERATED → SIGNED → SUBMITTED → ACCEPTED/REJECTED → REPORTED with capped retries + dead-letter alerting; illegal transitions rejected in code), pg-boss sign/submit/poll/reconcile jobs, the S-10 certificate registry + CertExpiry 30/14/7 ladder, per-tenant rollout flags default OFF (enablement gate = provisioned ACTIVE certificate + jurisdiction pack), funnel monitoring + `EInvoiceRejectSpike`, and the NON_AUTHORITATIVE compliance-archive builder. Registry status is the sole source of authority truth (directive §12); no adapter capability ships without a passed verification gate | MVP | 009 (schema) / 023 (operational) | `tax.einvoicing.manage` | `tax.engine`, `sales.invoices` |
| `tax.einvoicing_zatca` | ZATCA (KSA) adapter · محول فاتورة (السعودية) | **SHIPPED PHASE-023 as the UNVERIFIED refuse-to-submit stub** — the verification gate is honestly NOT_VERIFIED (no external access; nothing fabricated): GATE-1 spec/SDK pin, GATE-2 sandbox, GATE-3 sample-invoice validation, GATE-4 legal review are all unmet and named in every refusal ([DR-001](../decisions/compliance/DR-001-zatca-scope-and-timing.md) OPEN — option C, generation features at launch + certified adapter as fast-follow, recommended). The REAL operational substrate it plugs into is live and proven by the fake-zatca scenario matrix (submit/accept/reject/timeout/retry/dead-letter) | 3 | 023 (stub; real adapter pending DR-001 + the verification gate) | `tax.einvoicing.submit` | `tax.einvoicing_framework` |
| `tax.einvoicing_eta` | ETA (Egypt) adapter · محول مصلحة الضرائب المصرية | Egypt e-invoice/e-receipt evaluation track: **evaluation deferred PHASE-023** — [DR-003](../decisions/compliance/DR-003-egypt-eta-scope.md) (Egypt ETA scope) ships as the DEFERRED draft (e-invoice vs e-receipt scope is decided by record before any adapter work — RISK-007); the fake-eta harness proves the port fits ETA-shaped flows with zero wire-format knowledge; the adapter itself is NOT_STARTED until an approving record + a passed verification gate | 3 | 023 (evaluation pack; adapter NOT_STARTED) | `tax.einvoicing.submit` | `tax.einvoicing_framework` |
| `tax.corporate` | Corporate compliance pack · حزمة الامتثال المؤسسي | **PHASE-054 (W-68/W-69/W-72/W-74/W-80)**: the CIT provision runs per jurisdiction profile (the rate-honesty floor — REQUIRES_VERIFICATION worksheet mode, G-71's balanced accrual postings) + the non-VAT declaration family (the Zakat worksheet's dual-book reads, the filing workflow prepare → verify → file → archive, INV-039's filed immutability) + the excise/stamp feeds + the multi-year tax position statements + the transfer-pricing extracts (the tenant-entered value ladder, data extracts only) + the INTANGIBLE class family on the asset register (the amortization-replaces-depreciation law + the indefinite-life impairment-tested skip, the F-10 consumed-from feed into the provision runs) + the equity share-movements register + the IAS 33 EPS computation (the time-weighted staircase + the income-statement lines) + the five report contracts (provision-summary · withholding-statement · calendar-obligations · multi-year-statement · transfer-pricing-extract) | 1 | 054 | `tax.provisions.run` · `tax.declarations.file` | `tax.engine` |
| `tax.withholding` | Withholding tax · ضريبة الاستقطاع | **PHASE-054 (W-70)**: the WHT rules engine — the most-specific-wins rule resolution (partner > jurisdiction+nature, ambiguity refused typed), the rule-matched deduction at the supplier-invoice posting's own seam, the certificate issuance with G-72's two floors (the WHT payable liability = Σ deducted, always) | 1 | 054 | `tax.withholding.manage` | `tax.engine` |
| `tax.calendar` | Tax calendar · تقويم الضرائب | **PHASE-054 (W-71)**: the jurisdiction-aware obligation definitions (the one-live floor per family/kind) + the materialized obligations tracker (the due dates from the period's own calendar; the completion ladder G-08 with the filed-declaration link) + the reminder ladder sweep (the disjoint 30/7/1 bands through the `tax` notifications category) | 1 | 054 | `tax.calendar.manage` | `tax.engine` |
| `tax.audit_file` | SAF-T-style audit file · ملف التدقيق بنمط SAF-T | **PHASE-054 (W-73)**: the audit-file export wizard — the structured XML generation per the documented schema map ([../localization/SAF-T-SCHEMA.md](../localization/SAF-T-SCHEMA.md): master files · transaction lines · tax details), the file face (stored + signed URL + sha256, schema validation in the test suite); a SAF-T-*style* map, never a national-conformance claim (the GATE discipline) | 1 | 054 | `tax.audit_file.export` | `tax.engine`, `accounting.general_ledger` |
| `tax.zatca_phase2` | ZATCA Phase-2 (FCA) · الفوترة السعودية المرحلة الثانية | **PHASE-054 (W-75…W-77 delivered)**: the B2B clearance/reporting pipeline — UBL 2.1 generation (the clearance + the reporting profiles bound by classification), XAdES-EPES signing, the CSID certificate lifecycle, the SUBMITTED → CLEARED/REPORTED status pipeline with the structured rejection triage + the resubmission chaining (retry_of) + the hardened PIH/ICV counters (the one-live law + the idempotent counter — a FAILED row re-driven on the same row) under the regimeVerified-gated client (the live call refuses with the explicit UNVERIFIED error naming the unmet gate items — zero residue while the regime stays unverified; the fake-authority harness arms prove the outcome matrix); **additionally gated on the per-tenant CSID enrollment state** (the flag AND the state, both required — the phase doc §4's own letter) | 1 | 054 | `tax.zatca.submit` | `tax.engine` |
| `tax.eta` | Egypt ETA adapter · محول هيئة الضرائب المصرية | **PHASE-054 (W-78 delivered)**: the Egypt ETA submission pipeline over the 0150 `eta_submissions` MIRROR register under the identical GATE discipline — the provider-swap law (activation = a constructor swap at the client's transport seam, never a pipeline rework): the status ladder SUBMITTED → ACCEPTED (the register's single acceptance channel — the e-invoice vs e-receipt split stays DR-003's DEFERRED record, never a guessed channel) with the structured rejection triage + the resubmission chaining (retry_of) + the one-live/re-drive laws; the DOCUMENTED STUB refuses live submission with the explicit UNVERIFIED error naming DR-003's unmet gate items until the verification log's ETA rows turn VERIFIED (zero residue — no row, no artifact); the stored artifact is the ADAPTER-NEUTRAL canonical submission document (NO ETA wire format fabricated — NO-FABRICATION); the fake-eta harness arms prove the outcome matrix | 2 | 054 | `tax.eta.manage` | `tax.engine` |

> **The W-73 dated note (2026-12-03 — the honest catch):** the six compliance-pack
> flags above were granted to the business/enterprise plans at the 0152 migration
> (W-67) WITHOUT this closed-catalog registration — the BR-040 closure reports
> unknown keys as missing themselves, so every business-plan tenant's merged
> configuration validation failed from W-67 until the W-73 battery's
> import-toolkit arm caught it; the registration landed with this note (the
> catalog's own sync rule: the key registration + the doc row in the same
> increment) — the closure-safe honest edges documented above.

## 12. Module: reporting

Report contract, statements, printing — rendering rules in the reporting workstream docs.

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `reporting.engine` | Report engine · محرك التقارير | Report contract registry (params, scopes, permissions, currency, drill-down, export, version) + run records | MVP | 013 | `reporting.run` | `accounting.general_ledger` |
| `reporting.financial_statements` | Financial statements · القوائم المالية | Trial balance, income statement, balance sheet, cash flow — reconciled, drillable, bilingual | MVP | 013 | `reporting.financials.read` | `reporting.engine` |
| `reporting.operational_reports` | Operational reports · التقارير التشغيلية | Stock on hand/movements/valuation/expiry, sales & purchase analysis, AR/AP aging, profitability | MVP | 013 (core) | `reporting.operational.read` | `reporting.engine` |
| `reporting.print_templates` | Print templates · قوالب الطباعة | Versioned bilingual RTL-correct templates: A4 documents, statements, 80/58 mm receipts | MVP | 013 | `reporting.print` | `reporting.engine` |
| `reporting.exports` | Exports · التصدير | PDF/XLSX/CSV export of any report run with tenant-scoped signed files | MVP | 013 | `reporting.export` | `reporting.engine` |
| `reporting.dashboards` | Dashboards · لوحات المعلومات | Role-appropriate KPI dashboards with drill-down (owner/CEO view at PHASE-014) | MVP | 014 | `reporting.dashboards.read` | `reporting.engine` |
| `reporting.scheduled_reports` | Scheduled reports · التقارير المجدولة | Scheduled generation + email delivery | 3 | 057 (DELIVERED — [DR-035-01](../decisions/product/DR-035-01-scheduled-reports.md) closed-with-code, 2026-12-08) | `analytics.schedules` | `reporting.exports`, `platform.notifications` |

## 13. Module: crm

Leads-to-contract pipeline and service delivery (PHASE-019; shipped 2026-11-03).

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `crm.leads` | Leads · العملاء المحتملون | Lead capture, status pipeline, source tracking, conversion to partner | 1 | 019 (shipped 2026-11-03) | `crm.leads.manage` | `partners.directory` |
| `crm.tasks_activities` | Tasks & activities · المهام والأنشطة | Follow-ups, calls, meetings linked to leads/partners/contracts | 1 | 019 (shipped 2026-11-03) | `crm.tasks.manage` + `crm.activities.manage` (migration 0027 seeds both) | `crm.leads` |
| `crm.service_contracts` | Service contracts · عقود الخدمة | Contract terms, coverage, billing schedule linked to partners | 1 | 019 (shipped 2026-11-03) | `crm.contracts.manage` | `partners.directory` |
| `crm.recurring_billing` | Recurring billing · الفوترة الدورية | Scheduled invoice generation from contract billing schedules; drafts → normal approval flow | 1 | 019 (shipped 2026-11-03) | `crm.contracts.bill` | `crm.service_contracts`, `sales.invoices` |
| `crm.service_orders` | Service orders · أوامر الخدمة | Service delivery documents (job cards) with parts consumption and labor lines | 1 | 019 (shipped 2026-11-03) | `crm.service_orders.manage` | `crm.service_contracts`, `inventory.stock_ledger` |

## 14. Module: manufacturing

Production execution + costing (PHASE-018; no MRP per [OQ-006](../ASSUMPTIONS_AND_OPEN_QUESTIONS.md)).

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `manufacturing.bom` | Bills of materials · قوائم المواد | Multi-level BOMs with scrap factors and versioning | 1 | 018 | `manufacturing.boms.manage` | `items.item_master` |
| `manufacturing.production_orders` | Production orders · أوامر الإنتاج | DRAFT → RELEASED → IN_PROGRESS → COMPLETED / CANCELLED; material consumption and FG receipt | 1 | 018 | `manufacturing.production_orders.view` | `manufacturing.bom`, `inventory.stock_ledger` |
| `manufacturing.wip` | Work in progress · تحت التشغيل | WIP account tracking per production order reconciling to GL (INV-010) | 1 | 018 | `manufacturing.production_orders.view` | `manufacturing.production_orders` |
| `manufacturing.costing` | Production costing · تكلفة الإنتاج | Actual costing of FG from consumed materials + recorded costs; variance to standard if used | 1 | 018 | `manufacturing.costing.read` | `manufacturing.wip` |
| `manufacturing.scrap` | Scrap · الهالك | Scrap reporting with reason codes posting to shrinkage | 1 | 018 | `manufacturing.production_orders.post` | `manufacturing.production_orders` |
| `manufacturing.batch_genealogy` | Batch genealogy · تسلسل الدفعات | Produced batch ↔ consumed batch linkage for traceability/recall | 1 | 018 | `manufacturing.genealogy.read` | `manufacturing.production_orders`, `inventory.batch_tracking` |
| `manufacturing.qc` | Quality control basics · أساسيات مراقبة الجودة | Inspections (pass/fail) on receipt and completion; failures route to scrap or return | 1 | 018 | `manufacturing.qc.manage` | `manufacturing.production_orders` |

## 15. Module: distribution

Van sales and field operations (**DELIVERED PHASE-017**, migration
`0025_automotive_distribution.sql`; online/back-office by design — offline van selling
arrives with the Android app, PHASE-022, on the PHASE-020 sync foundation).

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `distribution.routes` | Routes · خطوط المسار | Route definitions with day patterns and assigned customers per rep | 1 | 017 | `distribution.routes.manage` | `partners.directory`, `sales.reps` |
| `distribution.van_stock` | Van stock · مخزون السيارة | Vehicle warehouses stocked by transfer; rep accountability from issue to settlement | 1 | 017 | `distribution.van_stock.manage` | `inventory.multi_warehouse`, `inventory.stock_transfers` |
| `distribution.settlements` | Rep settlements · تسويات المندوبين | Day-end settlement: cash counted vs collected, invoices/returns reconciliation, variance disposition (BR-021 family) | 1 | 017 | `distribution.settlements.manage` | `distribution.van_stock`, `sales.invoices`, `sales.receipts` |
| `distribution.customer_tiers` | Customer tiers · فئات العملاء | Tier assignment driving price-list precedence and visit frequency | 1 | 017 | `distribution.tiers.manage` | `partners.directory` |
| `distribution.free_goods` | Free-goods policies · سياسات السلع المجانية | Rule-based free goods (buy X get Y, per-tier) applied on van/POS sales | 1 | 017 | `distribution.free_goods.manage` | `sales.discount_management` |

## 16. Module: pos

Point of sale (**DELIVERED PHASE-016**, migration `0024_pos_core.sql`; offline sale
queue is the scoped precursor of general sync — A-011; the two former intake keys
`pos.table_service` / `pos.kitchen_display` are full catalog rows since 016 with their
plan grants per §25 step 3).

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `pos.terminals` | Terminals · أجهزة نقاط البيع | Terminal registry per branch bound to devices; activate/deactivate | 1 | 016 | `pos.terminals.manage` | `platform.branches` |
| `pos.sales` | POS sale screen · شاشة البيع | Barcode-first fast sale flow, cash/card/cheque, cash customers, simplified invoices, returns | 1 | 016 | `pos.sales.sell` | `sales.invoices`, `items.barcodes` |
| `pos.shifts` | POS shifts · وردية الصندوق | Open shift with float, in-shift cash visibility, close count and variance posting | 1 | 016 | `pos.shifts.manage` | `treasury.cashier_shifts` |
| `pos.receipts` | Receipt printing · طباعة الإيصالات | 80 mm / 58 mm RTL-correct receipts with offline number when offline (BR-030) | 1 | 016 | `pos.receipts.print` | `pos.sales`, `reporting.print_templates` |
| `pos.barcode_scanning` | Barcode scanning · مسح الباركود | Keyboard-wedge and camera scanning; scale-barcode parsing for weighted goods | 1 | 016 | (capability of `pos.sales`) | `items.barcodes` |
| `pos.offline_queue` | Offline sale queue · قائمة البيع دون اتصال | Local completion of sales with `OFF-` numbering, honest pending-sync state, server-side reconciliation | 1 | 016 | (device capability) | `pos.sales`, `pos.shifts` |
| `pos.table_service` | Tables & floor plan · خريطة الطاولات | Floor plan with zones/tables, open checks, transfer/split, guest check; unpaid tables hold no ledger effect | 1 | 016 | `pos.sales.sell` | `pos.sales` |
| `pos.kitchen_display` | Kitchen tickets · تذاكر المطبخ | Kitchen ticket printing from open checks (screen KDS is a roadmap extension) | 1 | 016 | `pos.sales.sell` | `pos.table_service` |

## 17. Module: offline

General sync foundation and native clients (PHASE-020…022) —
[ADR-0012](../architecture/ADR/ADR-0012-offline-sync.md).

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `offline.sync_protocol` | Sync protocol · بروتوكول المزامنة | Outbox/inbox, idempotency keys, per-entity cursors, tombstones, per-entity conflict policies; server authoritative for postings | 2 | 020 (shipped 2026-11-04) | `sync.settings.manage` (admin plane; data plane device-scoped self) | `platform.users_roles` |
| `offline.device_management` | Device management · إدارة الأجهزة | Device registry, activation, revocation, last-seen, per-device sync state | 2 | 020 (shipped 2026-11-04) | `identity.devices.manage` + `sync.devices.register`/`sync.devices.revoke` (migration 0029 seeds the sync-plane keys) | `offline.sync_protocol` |
| `offline.desktop_app` | Desktop application · تطبيق سطح المكتب | Tauri shell (Windows first): offline web-ERP cache, auto-update, keychain, printer integration — **shipped 2026-11-04**: the exported shell subset (Offline Console with the 9 OFFLINE-DRAFT flows + full rejection UX + unlock screen), dual-profile SQLCipher store (DR-P21-02), signed minisign auto-update with staged rollout + crash gates, OS-keychain credentials, ESC-POS reprint-from-cache; evidence: `docs/implementation/phases/reports/PHASE-021-COMPLETION.md` + [../testing/SYNC_TESTS.md](../testing/SYNC_TESTS.md) §7 | 2 | 021 (shipped 2026-11-04) | (app install) | `offline.sync_protocol` |
| `offline.android_app` | Android application · تطبيق أندرويد | Expo app: personal accounts + field sales with offline cache and push — **shipped 2026-11-05**: the `@erp/mobile` runtime (ONE app, TWO capability experiences — `android-field` + `android-personal`, scoping at registration per ADR-0014) over the UNMODIFIED sync-core: the field flows (van sale capture with barcode + LOCAL-VALID pre-validation, collection, van load/unload, returns, count lines, route visits), the companion + personal read-cached homes, the FULL rejection UX (ParkedRejections), biometric/PIN unlock, the 128 MB byte-exact store with the §6.4 corruption drill, the FCM skeleton, staged rollout 10/50/100 + `minVersion` force-update; evidence: `docs/implementation/phases/reports/PHASE-022-COMPLETION.md` + [../testing/SYNC_TESTS.md](../testing/SYNC_TESTS.md) §7 | 2 | 022 (shipped 2026-11-05) | (app install) | `offline.sync_protocol`, `distribution.van_stock` |
| `offline.mobile_accounts` | Mobile account views · الحسابات على الجوال | Cached, authorized, shareable-only partner data on Android — **shipped 2026-11-05**: the `android-personal` device class — pull-only partner-scoped feeds (statements/sales_invoices/receipts/notifications, server-side scope proven against tampered pulls), as-of labels, ZERO write affordances (import-graph + host guard + render, three layers), ≤ 256 KB background pulls; the linked-partner registration surface validates the link against the registering identity's authorization; evidence: `docs/implementation/phases/reports/PHASE-022-COMPLETION.md` | 2 | 022 (shipped 2026-11-05) | customer-scoped token | `partners.personal_accounts`, `offline.android_app` |

## 18. Module: industry

The industry template engine (PHASE-015) — templates detailed in
[INDUSTRY_CATALOG.md](INDUSTRY_CATALOG.md).

**Cross-check (PHASE-030, shipped 2026-11-08): ZERO new feature keys.** The
wholesale + electronics templates compose **pre-granted keys only** (wholesale:
`items.price_lists`, `partners.credit_terms`, `partners.statements`,
`sales.credit_limits`, `notes.received`…; electronics: `inventory.serial_tracking`,
`crm.service_orders`, the `pos.*` set, trade-in via purchasing) — the
configuration-only phase constraint (INV-022) held: no key, plan grant, or route was
added, and the key count above is unchanged (the CI cross-checks are
`capability-matrix-reconciliation.spec.ts` + the drift gate 245=245). The nine new
typed workflow-**policy** keys live in the policy registry
([CONFIGURATION_ENGINE.md](CONFIGURATION_ENGINE.md) §4), not here.

**Cross-check (PHASE-031, shipped 2026-11-08): ZERO new feature keys again.** The
healthcare commercial shell composes **pre-granted keys only** (its claim chain:
`sales.invoices` + `notes.received` + `partners.statements` + `crm.service_orders` +
`inventory.batch_tracking` + `sales.credit_limits`) — the "configuration + light
extension" register pattern held: the single additive `sales_invoices.claim_ref`
column (migration 0042) carries no entitlement semantics, the `insurance_claim_billing`
capability is a CAPABILITY_MATRIX row over existing keys (NOT a catalog key), and no
plan grant, route, or permission key was added (drift stays 245=245). The six new typed
workflow-**policy** keys live in the policy registry
([CONFIGURATION_ENGINE.md](CONFIGURATION_ENGINE.md) §4), not here; the group_by_claim
report parameter rides existing contracts (register §J stays closed).

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `industry.template_engine` | Template engine · محرك قوالب الصناعة | Manifest schema, application at onboarding or later, versioned application records | 1 | 015 | `industry.templates.manage` | `platform.onboarding` |
| `industry.template_switching` | Template switching · تبديل القالب | Additive-only switch/extension with compatibility checks — never deletes tenant data (BR-038) | 1 | 015 | `industry.templates.switch` | `industry.template_engine` |
| `industry.terminology` | Terminology overrides · المصطلحات المخصصة | Per-template bilingual terminology (screen labels, document captions) layered over the glossary | 1 | 015 | `industry.terminology.manage` | `industry.template_engine` |
| `industry.addons` | Industry add-ons · إضافات الصناعة | Subscription add-on packs bundling template + feature keys per plan (see [SUBSCRIPTION_AND_ENTITLEMENTS.md](SUBSCRIPTION_AND_ENTITLEMENTS.md) §4); **015 scope: wired to entitlement resolution only** (plan/billing machinery is PHASE-014's) | 1 | 015 | (plan + entitlements) | `industry.template_engine` |

## 19. Module: fixed_assets

Asset register, categories, monthly depreciation runs, revaluation, and disposal
(PHASE-026; INV-023, goldens G-21…G-23) — fixed by
[../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md) §D/ED-02. All postings go through the
centralized engine with INV-013 idempotency.

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `fixed_assets.register` | Asset register · سجل الأصول | Asset records with code, category, acquisition date/cost, salvage value, useful life, depreciation method, branch, custodian, status (NBV floor at salvage — INV-023); **PHASE-054 (W-74)**: the INTANGIBLE class family — the category's `assetClass` TANGIBLE default | INTANGIBLE + the `indefiniteLife` flag (indefinite-only-on-INTANGIBLE typed floor, the 0151 CHECK the backstop) + the DRAFT-only impairment evidence rows (`asset_impairments`, the PHASE-066 testing landing) | 4 | 026 | `fixed_assets.assets.view/create/manage` | `accounting.chart_of_accounts` |
| `fixed_assets.categories` | Asset categories · تصنيفات الأصول | Categories defaulting useful life, method, and the asset / accumulated-depreciation / expense purpose accounts (BR-041) | 4 | 026 | `fixed_assets.assets.manage` | `fixed_assets.register` |
| `fixed_assets.acquisition` | Asset acquisition & capitalization · شراء ورسملة الأصول | Capitalization from GRN/purchase or direct entry posting golden G-21 into the category's asset account | 4 | 026 | `fixed_assets.assets.create` | `fixed_assets.categories` |
| `fixed_assets.depreciation` | Monthly depreciation runs · تشغيلات الإهلاك الشهرية | Period-locked batch runs (one journal per run, lines per asset) posting golden G-22 only via the engine — no manual asset journals (BR-042) | 4 | 026 | `fixed_assets.depreciation_runs.run/post` | `fixed_assets.acquisition`, `accounting.fiscal_calendar` |
| `fixed_assets.revaluation` | Revaluation · إعادة تقييم الأصول | Optional, audited revaluation; the delta posts to `REVALUATION_RESERVE` via the engine (BR-044) | 4 | 026 | `fixed_assets.assets.manage` (audited) | `fixed_assets.acquisition` |
| `fixed_assets.disposal` | Asset disposal · استبعاد الأصول | One-time SALE/SCRAP disposal locking the asset; gain/loss to `ASSET_DISPOSAL_GAIN`/`ASSET_DISPOSAL_LOSS` (golden G-23, BR-043) | 4 | 026 | `fixed_assets.disposals.approve` | `fixed_assets.depreciation` |
| `fixed_assets.reports` | Fixed-asset reports · تقارير الأصول الثابتة | Asset register, depreciation schedule, movements reports (`fixed_assets.asset-register`, `fixed_assets.depreciation-schedule`, `fixed_assets.movements`) | 4 | 026 | (reads under `fixed_assets.assets.view`) | `fixed_assets.depreciation` |

## 20. Module: notes

Cheques & promissory notes: received/issued custody, PDC maturity calendar, endorsement,
dishonor, discounting — **DELIVERED PHASE-027** (migration `0038_notes_installments.sql`,
shipped 2026-11-07; INV-024, goldens G-24…G-27). This module terminates the
v1.1 `treasury.cheques` deferral chain — the full PDC lifecycle is delivered here
([../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md) ED-03). Plan grants: the seven keys
join **business + enterprise** (the tier-4 financial-depth precedent — starter does NOT
get them).

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `notes.received` | Received notes · الأوراق التجارية المستلمة | Cheques/promissory notes received into custody against invoices (golden G-24 settles the open item via the `treasury_allocations.note_id` substrate); partner + maturity mandatory (BR-045) | 4 | 027 (shipped 2026-11-07) | `notes.notes.view/create` | `treasury.receipts_disbursements`, `sales.invoices` |
| `notes.issued` | Issued notes · الأوراق التجارية الصادرة | Notes issued to suppliers clearing AP (golden G-27) with the paid-at-maturity mirror | 4 | 027 (shipped 2026-11-07) | `notes.notes.view/create` | `treasury.receipts_disbursements`, `purchasing.supplier_invoices` |
| `notes.pdc_calendar` | PDC maturity calendar · تقويم الاستحقاق | Auto-derived post-dated calendar of all in-custody notes by maturity date (BR-045) — job-derived cached read model (daily sweep 2:20 UTC + on-event invalidation; staleness labeled >26 h, never silent); no new canonical entity | 4 | 027 (shipped 2026-11-07) | (reads under `notes.notes.view`) | `notes.received`, `notes.issued` |
| `notes.endorsement` | Endorsement · التظهير | Custody transfer without journal effect — journals only on collect/dishonor/return/discount (BR-047; `ck_note_events_journal_shape` enforces the no-journal shape) | 4 | 027 (shipped 2026-11-07) | `notes.notes.endorse` | `notes.received` |
| `notes.dishonor` | Dishonor handling · معالجة ارتجاع الأوراق التجارية | Reason-required dishonor restoring the AR open item exactly (the repoint-restore algebra); optional bank fee via `BANK_CHARGES` (golden G-26, BR-046); RETURN hands the note back pre-resolution — same restore, no reason/fee (`notes.notes.return`) | 4 | 027 (shipped 2026-11-07) | `notes.notes.record_dishonor` (+ `notes.notes.return`) | `notes.received` |
| `notes.discounting` | Note discounting · خصم الأوراق التجارية | Bank discounting before maturity; the discount charge posts to `NOTES_DISCOUNT_EXPENSE` (fee explicit, never netted) — base-currency notes only this phase (typed `NOTE_DISCOUNT_CURRENCY_UNSUPPORTED`, the honest deferral: collect or return instead) | 4 | 027 (shipped 2026-11-07) | `notes.notes.discount` | `notes.received` |
| `notes.reports` | Notes reports · تقارير الأوراق التجارية | Maturity calendar, aging, dishonored-register reports (`notes.maturity-calendar`, `notes.aging`, `notes.dishonored-register` — registry 71→76, as-of determinism via the custody-log reconstruction, block-on-fail RC-11 ties) | 4 | 027 (shipped 2026-11-07) | (reads under `notes.notes.view`) | `notes.pdc_calendar` |

## 21. Module: installments

Payment plans and due schedules over credit source documents — **DELIVERED PHASE-027**
(migration `0038_notes_installments.sql`, shipped 2026-11-07; golden G-28). Plan grants:
the five keys join **business + enterprise** (starter does NOT get them).

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `installments.plans` | Installment plans · خطط الأقساط | Plans over a source document (credit sales invoice or service contract) — plan total must equal source total (BR-048; status NULL = draft pre-activation); per-plan late-fee policy (BR-049) | 4 | 027 (shipped 2026-11-07) | `installments.plans.manage` | `sales.invoices`, `partners.credit_terms` |
| `installments.schedules` | Installment schedules · جداول الأقساط | Generated dues (WEEKLY…QUARTERLY) immutable after activation (BR-048); line statuses job-derived only by the daily sweep (WAIVED the sole manual transition) | 4 | 027 (shipped 2026-11-07) | (reads under `installments.plans.view`) | `installments.plans` |
| `installments.collections` | Installment collections · تحصيل الأقساط | Collection of due installments through receipts/allocations (`receipt_refs` attribution — plans never duplicate AR); waivers gated explicitly | 4 | 027 (shipped 2026-11-07) | `installments.lines.waive` (waiver); collections via `sales.receipts.post` | `installments.schedules`, `sales.receipts` |
| `installments.late_fees` | Late fees · رسوم التأخير | Per-plan policy (rate + cap + grace — PLACEHOLDER defaults, OQ-002 family) posting `LATE_FEE_INCOME` via the engine only (golden G-28); flat fees only — no interest computation or compounding path exists (DR-003) | 4 | 027 (shipped 2026-11-07) | (charge under `installments.plans.manage`; posting engine-only) | `installments.schedules` |
| `installments.reports` | Installment reports · تقارير الأقساط | Schedule and aging reports (`installments.schedule`, `installments.aging`) | 4 | 027 (shipped 2026-11-07) | (reads under `installments.plans.view`) | `installments.schedules` |

## 22. Module: budgeting

Versioned budgets by fiscal year over accounts/cost centers/projects/branches with
budget-vs-actual variance and **advisory** controls by default (PHASE-028,
[../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md) ED-04).

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `budgeting.budgets` | Budgets · الموازنات | Versioned budgets by fiscal year and scope; one ACTIVE version per (fiscal year, scope); revisions supersede, never edit (BR-050) | 4 | 028 | `budgeting.budgets.view/create/approve/activate` | `accounting.fiscal_calendar`, `accounting.chart_of_accounts` |
| `budgeting.cost_center_budgets` | Cost-center budgets · موازنات مراكز التكلفة | Budget lines scoped per cost center | 4 | 028 | (scope variant of `budgeting.budgets.create`) | `budgeting.budgets`, `accounting.cost_centers` |
| `budgeting.project_budgets` | Project budgets · موازنات المشاريع | Budget lines scoped per project | 4 | 028 | (scope variant of `budgeting.budgets.create`) | `budgeting.budgets`, `accounting.projects` |
| `budgeting.approvals` | Budget approvals · اعتماد الموازنات | DRAFT → PENDING_APPROVAL → ACTIVE lifecycle with explicit approval (approval-gated, SoD) | 4 | 028 | `budgeting.budgets.approve` | `budgeting.budgets` |
| `budgeting.controls` | Budget controls · ضوابط الموازنة | Budget-vs-actual checks at document approval — advisory by default; hard-block requires explicit tenant policy (BR-051) | 4 | 028 | `budgeting.budgets.activate` | `budgeting.approvals` |
| `budgeting.reports` | Budget reports · تقارير الموازنة | Budget-vs-actual and variance-analysis reports (`budgeting.budget-vs-actual`, `budgeting.variance-analysis`) | 4 | 028 | (reads under `budgeting.budgets.view`) | `budgeting.budgets`, `reporting.engine` |

## 23. Module: payroll

Payroll with **financial scope only**: employees, salary structures/components, monthly
runs, employee loans, end-of-service (EOS) provision (PHASE-029; INV-025, goldens
G-29…G-31). Attendance, leave, performance, and full HR remain non-goals; no
country-specific contribution rates are fabricated — components are tenant-configured
([../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md) ED-05).

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `payroll.employees` | Employees · الموظفون | Employee records (code, national_id — sensitive C-PII, hire/termination dates, contract type, basic salary, structure, branch/cost center, bank fields); reads permission-restricted | 4 | 029 | `payroll.employees.view/manage` (read-restricted) | `platform.branches` |
| `payroll.salary_structures` | Salary structures · هياكل الرواتب | Structures of components (ALLOWANCE/DEDUCTION/EMPLOYER_CONTRIBUTION; FIXED/PERCENT_OF_BASIC/PERCENT_OF_GROSS) with GL accounts and EOS-base flag | 4 | 029 | (under `payroll.employees.manage`) | `payroll.employees` |
| `payroll.runs` | Payroll runs · تشغيلات الرواتب | Monthly runs per fiscal period with frozen per-employee component snapshots; gross − deductions = net exactly (INV-025, golden G-29) | 4 | 029 | `payroll.runs.view/create/approve/post` | `payroll.salary_structures`, `accounting.fiscal_calendar` |
| `payroll.approvals` | Payroll approvals · اعتماد الرواتب | DRAFT → PENDING_APPROVAL → POSTED run approval (approval-gated, SoD) | 4 | 029 | `payroll.runs.approve` | `payroll.runs` |
| `payroll.loans` | Employee loans · سلف الموظفين | Loans with per-period deductions capped at a percent of net (default 25% — PLACEHOLDER, BR-054) | 4 | 029 | `payroll.loans.manage` | `payroll.employees`, `payroll.runs` |
| `payroll.eos_provision` | End-of-service provision · مخصص نهاية الخدمة | EOS accrual per tenant policy table — no jurisdiction rates fabricated (BR-055); settlement at termination per golden G-31 | 4 | 029 | (posts via `payroll.runs.post`) | `payroll.employees`, `payroll.runs` |
| `payroll.cost_allocation` | Payroll cost allocation · توزيع تكلفة الرواتب | Allocation of run expense to cost centers/projects/branches on run lines | 4 | 029 | (allocation on run lines under `payroll.runs.post`) | `payroll.runs`, `accounting.cost_centers` |
| `payroll.reports` | Payroll reports · تقارير الرواتب | Payroll register, cost summary, EOS-provision reports (`payroll.register`, `payroll.cost-summary`, `payroll.eos-provision`); sensitivity-critical reads | 4 | 029 | (reads under `payroll.runs.view`) | `payroll.runs` |
| `payroll.statutory` | Statutory compliance — GOSI/PIT · الامتثال القانوني — التأمينات والضريبة | The statutory contribution ROW-SETS per jurisdiction (GOSI's corrected schedule VERIFIED on KSA: pension 9%/9% · SANED 0.75%/0.75% · OH 0%/2% on ALL — Saudi employer 11.75%/employee 9.75%, non-Saudi OH-only) + the PIT bracket sets + the remittance-ready export, all under the REQUIRES_VERIFICATION discipline (BR-085 — only VERIFIED rows post; AE/EG/JO stay blocked until the owner's official confirmations) | 4 | 046 | `payroll.statutory`, `payroll.statutory.verify` (owner-only) | `payroll.runs` |
| `payroll.eosb` | EOSB automation — end of service · أتمتة نهاية الخدمة | The service-year tier computation (the KSA fold: 0–5 × 15 days + >5 × 30 days per year of service) + the delta-only provision true-up (BR-087 — G-54) + the entitlement/provision reconciliation; the G-31 settlement path untouched | 4 | 046 | `payroll.eosb` (the true-up POST rides `payroll.runs.post`) | `payroll.eos_provision` |

**PHASE-046 entitlements note (the market/jurisdiction dimension):** the plan tier grants the
CAPABILITY; the jurisdiction's VERIFIED profile set decides whether it posts — a
business-plan KSA tenant gets GOSI out of the box (the platform-carried citation is the
seed's verification record), while a business-plan AE/EG/JO tenant stays blocked until the
owner's official-schedule confirmations land as verified rows (the statutory verification
register records every open item). No plan tier fabricates a jurisdiction fact.

## 24. Module: consolidation

Multi-entity consolidation: a legal entity = a tenant; consolidation is a read-run over
member books + elimination entries posted via the engine in the parent's consolidation
books; **zero cross-tenant writes** (PHASE-034; INV-026, golden G-32,
[../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md) ED-10).

| Feature key | Name (EN · AR) | Description | Priority | Phase | Permission key | Depends on |
|---|---|---|---|---|---|---|
| `consolidation.groups` | Consolidation groups · مجموعات التوحيد | Groups owned by the parent tenant: member entities with ownership percent and include-from; group base currency | 4 | 034 | `consolidation.groups.manage` | `accounting.multi_currency`, `accounting.fiscal_calendar` |
| `consolidation.eliminations` | Elimination entries · قيود الاستبعاد | Intercompany eliminations (e.g., AR/AP pairs — golden G-32) posted as balanced journals in the consolidation books only; reversible only by counter-entry (BR-056) | 4 | 034 | `consolidation.eliminations.create/post` | `consolidation.groups` |
| `consolidation.runs` | Consolidation runs · تشغيلات التوحيد | Read-run over member books requiring closed member fiscal periods (BR-056); cross-tenant reads via an explicit, audited, read-only service — RLS never relaxed | 4 | 034 | `consolidation.runs.execute` | `consolidation.groups`, `consolidation.eliminations` |
| `consolidation.fx_translation` | FX translation · ترجمة العملات | Member statements translated to the group currency at dated FX rates (PHASE-007 rate table) | 4 | 034 | (part of `consolidation.runs.execute`) | `consolidation.runs`, `accounting.multi_currency` |
| `consolidation.reports` | Consolidated statements · القوائم الموحدة | Consolidated TB, income statement, balance sheet, eliminations log (`consolidation.consolidated-tb`, `consolidation.consolidated-is`, `consolidation.consolidated-bs`, `consolidation.eliminations-log`) | 4 | 034 | (reads under `consolidation.groups.manage`) | `consolidation.runs`, `reporting.financial_statements` |

## 25. Maintenance protocol

1. **Adding a feature**: decision record under [../decisions/](../decisions/) → add the row here
   (with all columns filled) → add to at least one plan/add-on in
   [SUBSCRIPTION_AND_ENTITLEMENTS.md](SUBSCRIPTION_AND_ENTITLEMENTS.md) → seed its permission
   keys → reference from the delivering phase document.
2. **Changing a phase**: update the Phase column here and in the phase document; the roadmap
   index is corrected in the same change.
3. **Deprecating a feature**: mark `deprecated` in the row (never delete — entitlements
   history must survive), remove from plans at the next plan revision, provide a migration
   note for tenants holding the entitlement.
4. **Completeness rule**: phase completion reports must list every feature key their phase
   delivers and confirm each exists in this catalog — orphan keys fail review.

## 26. Module: communication (PHASE-041)

The Communications Hub (CR-11 · H-22 · N-06…N-08 · IN-13…IN-18 · FD-30 · TB-23 · UX-14 ·
PP-13/PP-15). Every outbound send goes through the channel port (BR-067): no provider is
called outside it, and the SANDBOX default provider makes ZERO external calls until a real
provider is configured and credentialed. Numbering note: this section is appended AFTER the
§25 maintenance protocol (not before it) so existing "§25 protocol" references stay stable.

| Feature key | Feature (EN · AR) | Scope | Priority | Phase | Permission(s) | Depends on |
|------------|-------------------|-------|----------|-------|---------------|------------|
| `communication.templates` | Tenant message templates · قوالب رسائل المستأجر | **SHIPPED PHASE-041** (migration `0064`; FD-30 — the "no email_templates, strings in code" audit gap): channel × locale × module templates with typed variable declarations, tenant-editable, the builtin bilingual catalog as fallback (tenants start from working AR/EN defaults); the print-template variable documentation ships in DATA_DICTIONARY; plan grants: **ALL plans** (0064 §10 — base messaging substrate) | 4 | 041 | `communication.templates.manage` | — |
| `communication.outbound` | Outbound send ledger & pipeline · سجل الإرسال الخارجي ومساره | **SHIPPED PHASE-041** (migration `0064`): every send is a row — queue → provider → status transitions (QUEUED/SENT/DELIVERED/FAILED) with provider reference, cost, and bounded retries with backoff (attempts/max_attempts/next_attempt_at); the dunning letters (the 039/036 WHATSAPP/SMS QUEUED handoff) ride the source linkage; plan grants: **ALL plans** (over the SANDBOX default provider — BR-067) | 4 | 041 | `communication.outbox.read` | `communication.templates` |
| `communication.whatsapp` | WhatsApp Business Cloud channel · قناة واتساب للأعمال | **SHIPPED PHASE-041** (H-22/N-06/IN-13): template-message sends, per-market sender numbers (market → phone-number-id routing), approval-dependent behaviors REQUIRES_VERIFICATION-flagged; the SANDBOX adapter keeps tests hermetic; plan grants: **business + enterprise** (0064 §10 — the 0051 tier-4 precedent) | 3 | 041 | `communication.outbox.read` | `communication.outbound` |
| `communication.sms` | SMS providers · مزوّدو الرسائل القصيرة | **SHIPPED PHASE-041** (N-07/IN-14): Unifonic + Msegat + Twilio adapters behind the port, per-market selection; plan grants: **business + enterprise** | 3 | 041 | `communication.outbox.read` | `communication.outbound` |
| `communication.email_providers` | Verified email providers · مزوّدو البريد الموثَّقون | **SHIPPED PHASE-041** (N-08/IN-15): SMTP/SendGrid/SES/Mailgun environment-selectable abstraction with the DKIM/SPF/DMARC deliverability guide + per-environment verification checklist; plan grants: **business + enterprise** | 3 | 041 | `communication.outbox.read` | `communication.outbound` |
| `communication.calendar_integration` | Google/Outlook calendar + contacts sync · تكامل التقويم ومزامنة جهات الاتصال | **SHIPPED PHASE-041** (IN-17/IN-18): OAuth connect with minimal scopes (tokens sealed in the secret store), task/appointment event write, and opt-in two-way contacts sync with exact + fuzzy candidate review — never auto-merge; plan grants: **business + enterprise** | 3 | 041 | `communication.calendar.connect` | — |

## 27. Module: manufacturing — execution extension (PHASE-042)

The PHASE-042 manufacturing execution cluster (CR-12, scope extended by v3.1/CR-45
L2-12 · H-04 · M-02…M-19): work centers, versioned routings, the shop-floor
operation machine, rework orders, downtime logging, and the item standard-cost layer.
Numbering note: this section is appended AFTER the §25 maintenance protocol (with §26,
the communications module) so existing "§25 protocol" references stay stable. The
module's PHASE-018 rows stay in §14 — these six keys extend that family; the numbering
note for the migration slots (the phase doc's ≈0060…0066 planned numbers → the shipped
0065/0066, the 0064 D-1 precedent) is recorded in
[../security/AUTHORIZATION_MATRIX.md](../security/AUTHORIZATION_MATRIX.md) §3.20 and
[../product/BUSINESS_RULES.md](BUSINESS_RULES.md) BR-068…071.

| Feature key | Feature (EN · AR) | Scope | Priority | Phase | Permission(s) | Depends on |
|------------|-------------------|-------|----------|-------|---------------|------------|
| `manufacturing.work_centers` | Work centers · مراكز العمل | **SHIPPED PHASE-042** (migration 0065; M-03/H-04): per-shift capacity in hours + shifts/day, fixed + variable hourly cost rates in base currency, ACTIVE/INACTIVE status, and the cost-center analytics link — the planning datum of PHASE-043 and the denominator of the OEE views; plan grants: **business + enterprise** (0066 §8 — the 0026 manufacturing precedent, starter excluded) | 4 | 042 | `manufacturing.work_centers.manage` | — |
| `manufacturing.routing` | Routings · مسارات التشغيل | **SHIPPED PHASE-042** (M-02): versioned per item (DRAFT → ACTIVE → ARCHIVED, exactly one ACTIVE — the BOM discipline), sequenced operations with setup (per batch) + run (per unit) times, the work center, optional per-operation rate overrides, bilingual descriptions, and the inspection hook reserved for PHASE-050; release FREEZES the operation snapshot (BR-068 — later edits never move a live order); plan grants: **business + enterprise** | 4 | 042 | `manufacturing.routings.manage` | `items.item_master`, `manufacturing.work_centers` |
| `manufacturing.shopfloor` | Shop-floor execution · تنفيذ أرضية المصنع | **SHIPPED PHASE-042** (M-17/M-18): the release-frozen `production_order_operations` rows and the INV-028 sequence machine (PENDING → SETUP/RUNNING → PAUSED ↔ RUNNING → COMPLETED/SKIPPED — skip needs a distinct approver + reason), actual setup/run time capture, the G-40 conversion posting at frozen work-center rates, the `OP:<order>:<seq>:<action>` scan terminal (idempotent replays), statistical scrap with reason codes, and the per-operation setup/usage/rate variance records (BR-071); plan grants: **business + enterprise** | 4 | 042 | `manufacturing.shopfloor.execute` (order release/create rides the §14 production-orders keys) | `manufacturing.routing`, `manufacturing.work_centers` |
| `manufacturing.rework` | Rework orders · أوامر إعادة التشغيل | **SHIPPED PHASE-042** (M-14): create-from-defect referencing the defective batch/serial + the parent production order, own frozen routing standard, and the G-41 completion posting to `REWORK_EXPENSE` — never capitalized into the parent FG layer (BR-069); plan grants: **business + enterprise** | 4 | 042 | `manufacturing.rework_orders.manage` | `manufacturing.production_orders` |
| `manufacturing.downtime` | Downtime logging · تسجيل التوقفات | **SHIPPED PHASE-042** (M-15): reason-coded downtime records (the closed vocabulary) linked to the work center and an optional (order, operation) pair, the OEE availability input, and the policy-gated G-42 non-value posting (`manufacturing.downtime_posting`, default record-only — BR-070); plan grants: **business + enterprise** | 4 | 042 | `manufacturing.downtime.log` | `manufacturing.work_centers` |
| `manufacturing.standard_costs` | Standard costing · التكاليف المعيارية | **SHIPPED PHASE-042** (L2-12/CR-45, migration 0066): item standard costs by type (material/labor/overhead + overhead sub-splits), the low-level roll-up over BOM + routing (a missing component standard fails closed naming it), freeze/activate with effective dates (one ACTIVE — the BOM discipline), PPV at receipt through the GRN journal, and the optional stock revaluation on activate; PHASE-043's planning costing and WMS 044's standard valuation consume the frozen ACTIVE row; plan grants: **business + enterprise** | 4 | 042 | `manufacturing.standard_costs.manage` | `manufacturing.bom`, `manufacturing.routing` |
| `manufacturing.mrp` | MRP & planning brain · محرك تخطيط الاحتياجات | **SHIPPED PHASE-043** (CR-13, migrations 0074–0078; H-03/M-01/M-05…M-11/M-21/M-22/M-24/M-25): the deterministic net-requirements engine (bucketed DAY/WEEK netting with every term snapshotted — INV-030), low-level-code multi-level BOM explosion with phantom flattening + ordered substitution + by/co-product netting, expiry-aware supply qualification (M-10), lot-sizing rules (LOT_FOR_LOT / FIXED_ORDER_QTY / ORDER_MULTIPLE / PERIOD_SUPPLY), time fences, AUTO safety stock (z×σ×√LT), run snapshots + suggestion lifecycle (the idempotent one-click conversion through the 038/T38b/transfer paths — BR-079), ATP/CTP consumed by sales lines with the BR-080 hard exclusions, MTO linkage with the AVAILABILITY reservation (the soft model — wording corrected in place 2026-11-14, audit round 3) + the completion batch routing (G-49), the tolling round trip (G-48), the co-product joint allocation (G-47), and the reservation policy engine (I-14) over the 044 strategies; `/manufacturing/mrp` + `/manufacturing/mps` + the item-card planning tab; plan grants: **business + enterprise** (0078 §2) | 4 | 043 | `manufacturing.mrp` | `manufacturing.work_centers`, `manufacturing.bom`, `inventory.wms` |
| `manufacturing.mps` | Master production schedule · الجدول الزمني للإنتاج الرئيسي | **SHIPPED PHASE-043** (M-05, migration 0074): planned production quantities per (warehouse, item, bucket) — the demand override inside the frozen fence; edits inside the fence need the DISTINCT `manufacturing.mps.frozen_edit` permission + a reason of 1..300 chars riding the row (BR-078); the PeriodGrid bucket editor (`/manufacturing/mps`) with FIRMED toggles + the readiness panel; plan grants: **business + enterprise** | 4 | 043 | `manufacturing.mps` (+ `manufacturing.mps.frozen_edit` for the in-fence override) | `manufacturing.mrp` |
| `manufacturing.planning` | Item planning policies · سياسات تخطيط الصنف | **SHIPPED PHASE-043** (M-01/DF-24, migration 0074): the item card's planning tab — lead time, safety stock (manual value or the AUTO z×σ×√LT policy over the look-back window), the lot-sizing rule + its operand, and the frozen/slushy time fences; the planning-policy PATCH + the bill-of-resources rows + the rough-cut capacity check ride `manufacturing.planning_policies`; plan grants: **business + enterprise** | 4 | 043 | `manufacturing.planning_policies` | `manufacturing.mrp` |

food_manufacturing enablement (CR-36 (f), migration 0066 §9): the manufacturing-bearing
template's `required_feature_keys` gains all six keys (the manufacturing block:
`manufacturing.routing`, `manufacturing.work_centers`, `manufacturing.shopfloor`,
`manufacturing.rework`, `manufacturing.downtime`, `manufacturing.standard_costs`) — a
food-manufacturing tenant requires the execution keys by default; the docs manifest
mirror + the contracts verbatim transcription move with the seed (the byte/hash pins
re-anchored — the 039 re-pin procedure).

## 28. Module: hr (PHASE-045)

The HR core (CR-15, migrations `0080`–`0088`): shifts, rosters/rotations,
attendance with the device-agnostic import, overtime tiers, the leave family,
holiday calendars, and the employee ↔ user identity bridge — the operational
workforce truth feeding PHASE-046's payroll compliance engine as variable
lines. Numbering follows §27's precedent (appended after the maintenance
protocol so existing references stay stable). The three template-composable
keys are enabled on the workforce industry templates by migration 0088
(restaurant · automotive · food_manufacturing · healthcare — the matrix §3.23
note; business + enterprise plan grants since 0086 §2 — HR is not a starter
feature). Attendance, rosters, and overtime entries are NOT ledger documents
(the posting-canon note — the golden G-50/G-51 leave postings are the
family's only ledger surfaces).

| Feature key | Feature (EN · AR) | Scope | Priority | Phase | Permission(s) | Depends on |
|------------|-------------------|-------|----------|-------|---------------|------------|
| `hr.attendance` | Attendance core · نواة الحضور | **SHIPPED PHASE-045** (HR-01/H-05 operational, N-17): punch sessions (MANUAL/IMPORT/DEVICE sources, geo coordinates, BR-082's immutability window — check_out fills exactly once, corrections arrive as new rows), the DERIVED daily status (HOLIDAY > ON_LEAVE > ABSENT/MISSING_PUNCH/LATE/PRESENT with the exact minute facts — the roster shift's instants in the tenant's timezone, the night crossing on +1), the exception board (ABSENT/MISSING_PUNCH/LATE), the idempotent derive run, and the generic device import (the ZKTeco-style CSV adapter + configurable mapping, preview → dedupe → anomaly quarantine → commit with the file's sha256 fingerprint — the same file never commits twice); the `/hr/attendance` register + exception board + import wizard; plan grants: **business + enterprise** (0086 §2) | 4 | 045 | `hr.attendance` (register/derive/exception review) · `hr.attendance.import` (the import commit) | `payroll.employees` |
| `hr.leave` | Leave family · عائلة الإجازات | **SHIPPED PHASE-045** (HR-02): the type catalog (paid flag, the accrual policy — 0.00 until configured, BR-055; monthly grant + joiner proration; the carry-over cap), per-year balance cells (rows, not views — reconstructable; INV-031 at the approve boundary, BR-083's start-year charge), the request lifecycle with the simple approval (PENDING → APPROVED/REJECTED/CANCELLED — the full workflow engine is PHASE-052 by decision record), the accrual run + the rollover (the truncation audited), and the golden G-50 accrual posting + G-51 encashment (policy-gated, the payroll payout machinery); the `/hr/leave` board; plan grants: **business + enterprise** | 4 | 045 | `hr.leave` | `payroll.employees` |
| `hr.shifts` | Shifts & rosters · الورديات والجداول | **SHIPPED PHASE-045** (HR-04): shift templates (start/end, grace period, breaks, the night flag, bilingual), the employee × date roster grid (ONE row per cell — edits replace), the weekly rotation pattern generator (the chunked write — 200 employees × 92 days within the protocol limit), and the holiday calendars per jurisdiction (bilingual, feeding the absence derivation + the overtime HOLIDAY tier); the `/hr/shifts` roster editor; plan grants: **business + enterprise** | 4 | 045 | `hr.shifts` | `payroll.employees` |
| (the overtime + self-service planes ride the module's own keys) | Overtime engine + self-service · محرك الإضافي والخدمة الذاتية | **SHIPPED PHASE-045** (HR-03/HR-13): the overtime tier rules (WEEKDAY/WEEKEND/HOLIDAY — the holiday-calendar integration; NO fabricated weekend default, BR-055), the multiplier application in SQL numeric (BR-084's pre-approval feeding law + the per-day sanctionable cap), and the employee self-service tabs (own attendance calendar, own leave request + balance, own roster — `hr.self_service` runtime-granted to every linked account through the employee ↔ user bridge, the SoD-scoped read surface: HR data visibility rides HR permissions, never user administration) | 4 | 045 | `hr.overtime` · `hr.self_service` | `hr.attendance`, `hr.leave` |
| `hr.performance` | Performance & goals · الأداء والأهداف | **SHIPPED PHASE-047** (CR-17): the review cycles with the one-way CAS lifecycle (DRAFT→ACTIVE→CALIBRATION→CLOSED — a CLOSED cycle is immutable history), the review submission with **BR-089's weight-sum gate** (the goal set feeds a review only at exactly 100% — zero residue on refusal) and **BR-090's 360 aggregate** (the SELF/PEER/SUBORDINATE inputs visible only as per-relationship count/mean/min/max at the ≥ 3 threshold — never an attributed source; the posture holds at every bridge BY CONSTRUCTION), the calibration act, the cascading goals with the KRI triad, and the competency framework with the tenant's configurable 1–5 scale (BR-055 — the seeded AR/EN default is the one shipped default); the `/hr/performance` board (five tabs); plan gates: **business + enterprise + the four people-carrying templates** (0098 §2/§3) | 4 | 047 | `hr.performance.view` · `hr.performance.manage` · `hr.performance.review` · `hr.competency.manage` | `payroll.employees` |
| `hr.recruitment` | Recruitment · التوظيف | **SHIPPED PHASE-047**: the vacancy register (OPEN↔ON_HOLD/→FILLED/CANCELLED), **BR-088's monotonic applicant pipeline** (the FIXED stage ladder, forward-only moves + the ONE recorded REOPEN, the written-once hire link to the employee master), the panel interviews (one row per panelist per round with the OWN-slot scorecard), and the external bridges (the employment/org-snapshot exports; the applicant's personal data is PII-registered, amendment A-4 — never in exports); the `/hr/recruitment` board (three tabs) | 4 | 047 | `hr.recruitment.view` · `hr.recruitment.manage` · `hr.recruitment.interview` | `payroll.employees` |
| `hr.training` | Training & certifications · التدريب والشهادات | **SHIPPED PHASE-047**: the program catalog (cost is money — ADR-0009), the enrollment register (**the COMPLETED edge stamps completed_at with the result in the same write and never re-stamps**), the certification register (issuer + issue/expiry dates intact — the expiry sweep's probe), the expiry chips on every surface, and the training-completions import bridge with the row-level validation report; the `/hr/training` board (three tabs) | 4 | 047 | `hr.training.view` · `hr.training.manage` | `payroll.employees` |
| `hr.org` | Org structure · الهيكل التنظيمي | **SHIPPED PHASE-047** (D-09): the org-unit tree with the materialized path + the cycle-safe MOVE (every move through the guarded API — the pure detectCycle bound, the W-4 literal-prefix subtree rewrite), the position register (grades + reports_to with the same guard), the HR-10 document register (the Gulf compliance exposure as a scheduled alert product — the numbers masked except at the register's own plane, never in exports), and the daily hr-expiry-sweep (**BR-091's structural dedupe — the four-probe 30/7/0 bands, tenant-configurable DATA with fail-closed documented defaults, the explicit off switch**); the `/hr/org-structure` board (three tabs incl. the documents & alerts plane) + the employee 360 extension's placement card | 4 | 047 | `hr.org.view` · `hr.org.manage` · `hr.documents.manage` | `payroll.employees` |
| (the four talent reports ride the /reports workspace registry) | Talent reports · تقارير المواهب | **SHIPPED PHASE-047** (W-6): `hr.performance-cycle-results` (BR-090's manager-outcomes-only posture — the `performance-manager-only-source` block-on-fail check), `hr.recruitment-pipeline` (BR-088's FIXED ladder as COUNT-ONLY columns — the applicants' personal data never crosses into exports), `hr.training-completions` (the once-stamped completions + the result vocabulary), and `hr.document-expiry` (the band folded from the tenant's configured sweep thresholds — red line 5; the document number never ships); registry 106 → 110, all on the module's own keys (the §12 convention) | 4 | 047 | (reads under `hr.performance.view` / `hr.recruitment.view` / `hr.training.view` / `hr.documents.manage`) | `hr.performance`, `hr.recruitment`, `hr.training`, `hr.org` |

## 29. Module: projects (PHASE-048)

The Projects & Contracting world (CR-18, migrations `0100`–`0104`): the WBS
tree with **BR-095's leaf-recomputed rollup**, the budget cost-curve + the
four-leg actuals with **INV-033's to-the-cent GL reconciliation**, the EVM
engine (two EV disciplines + the forecast), the change-order gate (**BR-094**
+ G-58's exactly-once delta), the contracting core (subcontracts + the
retention ledger + progress billing with **BR-092/BR-093** + G-55…G-57 + the
in-transaction invoice + the advance amortization + the IAS-23 engine), and
field service (the dispatch board + **BR-096's pause-aware single clock**).
The three template-composable keys are the exact D-16 units, enabled on
business + enterprise + the three project-carrying industry templates
(professional_services · automotive · rental_logistics — migration 0103 §3);
the fourteen permission keys ride ROLES (0103 §1, matrix §3.26 — the
entitlement/authorization divergence, the 047 §3.25 precedent). The WBS tree,
budgets, allocations, EVM snapshots, and service visits are NOT ledger
documents (the posting-canon note — the goldens G-55…G-58 + the IAS-23
posting are the cluster's ledger surfaces; [../accounting/JOURNAL_RULES.md](../accounting/JOURNAL_RULES.md)
§7 note 18).

| Feature key | Feature (EN · AR) | Scope | Priority | Phase | Permission(s) | Depends on |
|------------|-------------------|-------|----------|-------|---------------|------------|
| `projects.wbs` | WBS board & budgeting · هيكل تجزئة العمل والموازنات | **SHIPPED PHASE-048** (CR-18): the WBS tree (parent + single-predecessor edges, milestones, weights, bilingual titles) with **BR-095's leaf-recomputed weighted %-complete rollup** (recomputed from the leaves on EVERY read, ONE rounding at the total, both cycle guards before every write — the API the only move path), the budget cost-curve (DRAFT→APPROVED→CLOSED, the one-approved law, the CELL law, the APPROVED curve alone feeding PV), the vs-actual rollup by cost type and node, **the four collectors + INV-033** (labor = approved time entries × snapshotted cost rates on the WBS dimension; materials = the WMS issue paths read-only with graceful degrade; subcontract = the approved certificates' nets — the sole actuals source; overhead = the tenant-configured distributor through the clearing account; the typed reconciliation refusing at ANY residual against the GL project dimension), the EVM tab (both EV disciplines — certificate-gated for customer billing, the weighted structural rollup for internal EV; **EV never exceeds the approved budget** — the typed refusal; CPI/SPI/EAC/ETC; the forecast surface), and the resource allocations (employee or asset × window × %, the over-allocation warning as a read signal); the `/projects` board (the tree + the Gantt-ish timeline + the EVM tab); plan gates: **business + enterprise + the three project-carrying templates** (0103 §2/§3) | 4 | 048 | `projects.wbs.view` · `projects.wbs.manage` · `projects.budget.view` · `projects.budget.manage` · `projects.allocation.manage` · `projects.change_order.view` · `projects.change_order.approve` · `projects.evm.view` | `accounting.projects` |
| `projects.contracting` | Contracting & retention · التعاقدات والاستقطاع | **SHIPPED PHASE-048** (the L2-15/L2-20 home): the sub contract register (the CAS lifecycles, the ACTIVATION opening the agreement's SUBCONTRACTOR retention row — the SAME ledger), the sub certificates (the APPROVED terminal; **BR-092 per agreement** — the retention/net pair DERIVED from the agreement's own %; the AP linkage + **G-55's hold** with the single-consumption 0104 stamp and the all-or-nothing rollback), the CUSTOMER retention register (the contract's commercial spine — ONE per project, the immutable value/currency/customer, the change-order gate the only re-planning path), **G-56's release** at final acceptance (the schedule's taking-over/defect-liability gates, the single-use CAS, both sides), the progress billing ladder (**BR-092** fail-closed without a register; **BR-093's ceiling at the statute's position** — one law three engines, the five-figure refusal, the re-baseline only through the REAL G-58 gate; **G-57's fused billing** with the in-transaction POSTED invoice; the ADVANCE applications posting as customer advances + the G-33-mirror amortization oldest-first), the IAS-23 borrowing-costs engine (the REQUIRES_VERIFICATION rate register, the window from the WBS schedule, the documented stop rules, the single-use POSTED scope rows), and multi-currency contracts through the existing FX discipline (the fail-closed missingFxRate); the `/projects/contracting` screen (four tabs on the data-slot shape — the engines' figures VERBATIM, display-only rounding, the typed refusals with their FULL payloads); plan gates: **business + enterprise + the three project-carrying templates** | 4 | 048 | `projects.contracting.view` · `projects.contracting.manage` · `projects.certificates.approve` · `projects.retention.manage` | `projects.wbs` |
| `projects.fieldservice` | Field service & SLA clocks · الخدمة الميدانية وساعات الاتفاقية | **SHIPPED PHASE-048** (PR-13/14/15): the service-visit dispatch board on the EXISTING service orders (the D-12 status machine NEW→SCHEDULED→DISPATCHED→IN_PROGRESS→COMPLETED→CLOSED as CAS writes with the stamp law in the 0103 CHECKs; the technician required from DISPATCHED), **THE SINGLE CLOCK SERVICE** — response (dispatched → first response) and resolution (dispatched → completed) clocks, both **PAUSE-AWARE** (the interval fold; the completed-while-paused window clamp; `is_paused` gated to IN_PROGRESS), **BR-096's escalation** on breach (deduplicated per visit per clock, only through the operator's per-visit evaluation surface — a report is NEVER the evaluation act; the SLA report is the PURE readout, freshness TTL 0), completion recording notes and parts (the service-order line issue path), and the W-13 presentation join (the parent order's own number + the technician's own names); the `/projects/fieldservice` board; plan gates: **business + enterprise + the three project-carrying templates** | 4 | 048 | `projects.fieldservice.view` · `projects.fieldservice.dispatch` | `crm.service_orders` |
| (the four projects reports ride the /reports workspace registry) | Projects reports · تقارير المشاريع | **SHIPPED PHASE-048** (W-14): `projects.evm-summary` (the EVM snapshot's own figures as the totals + **the `evm-ac-gl-tie` INV-033 block-on-fail assertion** — a residual blocks the export), `projects.contract-progress` (the certificates register + the BR-093 ceiling card's own read as the totals + the `br-092-pair-integrity` re-check), `projects.retention-statement` (the whole retention ledger verbatim — **NO amount totals BY DESIGN**, the row count the statement's only total), and `projects.fieldservice-sla` (the single clock's PURE readout — nothing recorded, the ms the engine's exact integers, the hours one display division, `sla-no-fabricated-target`); registry 110 → 114, all on the W-8 module keys (the §12 convention) | 4 | 048 | (reads under `projects.evm.view` / `projects.contracting.view` / `projects.fieldservice.view`) | `projects.wbs`, `projects.contracting`, `projects.fieldservice` |

## 30. Module: quality (PHASE-050)

The Quality Management System world (CR-20, migrations `0113`–`0116`, the approved
master plan's D-02 four slots): the per-item quality specifications with target/UCL/LCL
tolerances (the no-fabrication law: an unset tolerance is UNTOLERATED, never a
fabricated limit), the NCR/CAPA/complaints lifecycle with **BR-102's disposition-closure
gate** and **BR-103's effectiveness gate**, the **G-62** scrap write-off (the SCRAP
disposition posts the inventory write-off through the REAL engine on the
INVENTORY_SHRINKAGE pair — exactly once, fail-closed) and the **G-63** external quality
cost (DR QUALITY_EXPENSE · CR EXTERNAL_ACCRUAL), the calibration register with the
instrument-AS-asset binding (the 049 handoff) and the `quality-calibration-due` sweep
(W-26 — 30/7/0 on the expiry-sweep pattern), the supplier quality rolling fold behind
the documented 038 feed contract (the consumer reads, never re-computes), the COA/COC
certificates with **BR-104's tolerance gate** at generation and the frozen parameter
snapshot, the batch quality holds with the one-active-per-batch law (**INV-035/BR-101**:
the shared blocking validation service is the ONLY gate on every issue/ship path,
server-side only — W-28), the recall drill on the batch/serial ledger (the record
distinct from the live query), the management reviews with the frozen indicator pack,
and the HACCP-style hazard registers (template-composable, tenant-owned structure). The
two template-composable keys are the plan's D-04 binding shape — `quality` the
WHOLE-MODULE composable unit (the declared interpretation in the manifest schema) and
`quality.spc` the SPC plane's own unit — enabled on business + enterprise + the four
quality-carrying industry templates (food_manufacturing · agriculture · healthcare ·
electronics; the first two of those with `quality.spc`: food_manufacturing +
electronics — migration 0116 §5b/§5c); the ten permission keys ride ROLES (0116 §5a,
matrix §3.28 — the entitlement/authorization divergence, the 047/048/049 precedent).
STARTER GETS NEITHER FLAG — the declared neutral zero. The NCR/CAPA/hold/recall
registers are NOT ledger documents (the posting-canon note — the G-62/G-63 postings are
the cluster's ledger surfaces; the W-32 closure writes the canon rows in the ID_LEDGER's
reserved wordings).

| Feature key | Feature (EN · AR) | Scope | Priority | Phase | Permission(s) | Depends on |
|------------|-------------------|-------|----------|-------|---------------|------------|
| `quality` | Quality management — the QMS plane · إدارة الجودة | **IN PROGRESS PHASE-050** (CR-20, the W-24 foundation delivered 2026-11-22 — migrations 0113–0116 + every mirror; the service waves W-25…W-28, the web plane W-29): the per-item specifications (parameter/target/UCL/LCL — one-sided bands legal, an unset tolerance UNTOLERATED), the NCR register (**BR-102**: no closure without a disposition — the status/disposition XOR law at the DB floor; the SCRAP disposition firing **G-62** exactly once: DR INVENTORY_SHRINKAGE · CR the per-warehouse INVENTORY at the affected quantity's own value, the 044 valuation-ledger precedent, fail-closed PURPOSE_NOT_MAPPED, INV-013 single-use), the CAPA register (**BR-103**: no closure before the actions' due dates pass AND the effectiveness check is recorded — the refusal carrying the open figures), the complaints intake with the NCR link, the calibration register (the instrument IS an asset — the 049 asset card + the service-history timeline; the due date the `quality-calibration-due` sweep's anchor at W-26, the 0111 pattern extended; the external cost firing **G-63**: DR QUALITY_EXPENSE 5320 · CR EXTERNAL_ACCRUAL 2137, the 049 G-59 external leg's own shape), the supplier quality rolling fold (the 038 scorecards READ through the documented feed contract), the COA/COC generation (**BR-104**: blocked unless every parameter is within tolerance or carries an accepted-deviation NCR reference — the refusal naming the parameter and both figures; the frozen snapshot immutable once issued; the bilingual print at W-29 with the W-13/W-21 laws), the batch quality holds (**INV-035/BR-101**: one ACTIVE hold per batch — the partial unique; the shared blocking validation service the ONLY gate on every baseline issue/ship path, server-side only, the offline document rejected at sync reconciliation — OA-02 N/A-recorded; release requires the disposition-linked record), the recall drill (batch → where-used → customers on the existing batch/serial ledger — the record distinct from the live query, the OA-06 budget the acceptance criterion), the management reviews (the indicator pack frozen at the meeting — the engines' own reads, zero recomputation) and the HACCP hazard registers (the food-manufacturing template composes the surface; the tenant owns the critical-limits structure); the five `/quality/*` screens + the COA print + the hold banners land at W-29; plan gates: **business + enterprise + the four quality-carrying templates** (0116 §5b/§5c; **starter at the DECLARED NEUTRAL ZERO**) | 4 | 050 | `quality.view` · `quality.manage` · `quality.ncr.manage` · `quality.capa.manage` · `quality.calibration.manage` · `quality.complaints.manage` · `quality.coa.generate` · `quality.hold.manage` · `quality.recall.manage` | `items.item_master` |
| `quality.spc` | SPC — statistical process control · الضبط الإحصائي للعمليات | **IN PROGRESS PHASE-050** (CR-20, D-12 — the PURE module first with the property tests on pinned reference datasets at W-27, before any consumer): the per-parameter sample store (0113's `spc_measurements` — the samples draw from the specifications' parameters, **no parallel parameter source**), the computed X-bar/R control charts, Cp/Cpk process-capability indices and the out-of-control flagging (the formulas pinned in the phase report; the wrong-control-limits risk the phase doc §7's own), and the `/quality/spc` charts screen (W-29, the `quality.spc` feature plane); plan gates: **business + enterprise + food_manufacturing + electronics** (0116 §5b/§5c; **starter at the DECLARED NEUTRAL ZERO**) | 4 | 050 | `quality.spc.view` | `quality` |
| (the four quality reports ride the /reports workspace registry) | Quality reports · تقارير الجودة | **PLANNED PHASE-050** (W-30 — D-18): `quality.ncr-register` · `quality.capa-status` · `quality.calibration-due` · `quality.complaints-summary` — every contract reads the engines' outputs VERBATIM (zero parallel computation), the day counts derive from the DATABASE'S OWN CURRENT_DATE inside the statement (the derived-step clock law); registry 118 → 122 at W-30 with ALL pin sites together (the 048-W14 law); all on the module's own read keys (the §12 convention) | 4 | 050 | (reads under `quality.view` / `quality.calibration.manage`) | `quality` |

## 31. Module: trade (PHASE-051)

The Foreign Trade & Logistics world (CR-21, migrations `0119`–`0122`, the approved master plan's D-02
four slots): the letters of credit with the **G-64** margin/retirement postings (the margin deposit at
issuance — DR LC_MARGIN_DEPOSIT · CR the tenant's chosen bank account — reversed at settlement, the
amendments adjusting through the same pair on their own single-use keys; all through the REAL engine,
fail-closed until mapped), the documents checklist with the discrepancy notes (**BR-105**'s
`trade-expiry-sweep` at W-34 — the 30/14/7/1 ladder on the 0111 pattern, the SIXTH standing isolate),
the D/P + D/A documentary collections with the settlement linkage, the Incoterms registry with the
ownership matrix as registry data (**BR-106**'s mandatory selection on trade-flagged orders — the
owner's ruling: the trigger is the currency ≠ base OR the explicit import/export marker under the
`trade` flag), the multimodal bills of lading (THE SHIPMENT'S OWN ANCHOR — the declared
interpretation: the fourteen-table budget has no separate shipments table), the packing lists, the
frozen origin/conformity certificates (the 050 COA print laws — **D-13**: the `bi()` builder
EXCLUSIVELY, the snapshots VERBATIM, the REAL Chromium determinism both directions), the customs
declarations with the **G-65** duty allocation into the EXISTING landed costs (the REAL
LandedCostsService the ONLY allocator) and **INV-036**'s completeness gate (no allocation without a
COMPLETED declaration reference, zero residue), the HS starter registry with the accuracy disclaimer
(the tenant owns the final classification; no duty rates anywhere on the seeds), the bonded warehouse
moves (**G-66**: the no-duty in-bond transfers riding the REAL movement core, the release recognizing
the duty EXACTLY ONCE per **BR-107**), the duty drawback claims behind **BR-108**'s export-evidence
gate (no GL entry by design — the refund lands in treasury, 053's surface), and the shipment tracking
events driving the document-status monotone ladder (**D-14**'s pure fold with the property tests
FIRST). The three template-composable keys are the plan's D-04 binding shape — `trade` the
WHOLE-MODULE composable unit (the manifest schema's dated PHASE-051 amendment: exactly TWO whole-module
keys now, quality and trade) and `trade.lc`/`trade.customs` the planes' own units — enabled on
business + enterprise + the three trade-carrying industry templates (wholesale · distribution ·
electronics — migration 0122 §5b/§5c); the ten permission keys ride ROLES (0122 §5a, matrix §3.29 —
the entitlement/authorization divergence, the 047–050 precedent). STARTER GETS NONE OF THE THREE — the
declared neutral zero. The transport documents/certificates/collections/drawback claims are NOT ledger
documents (the posting-canon note — the G-64/G-65/G-66 postings are the cluster's ledger surfaces; the
W-42 closure writes the canon rows in the ID_LEDGER's reserved wordings).

| Feature key | Feature (EN · AR) | Scope | Priority | Phase | Permission(s) | Depends on |
|------------|-------------------|-------|----------|-------|---------------|------------|
| `trade` | Foreign trade & logistics — the trade plane · التجارة الخارجية والخدمات اللوجستية | **IN PROGRESS PHASE-051** (CR-21, the W-33 foundation delivered 2026-11-24 — migrations 0119–0122 + every mirror; the service waves W-34…W-38, the web plane W-39): the LC register (the **G-64** margin/retirement stamps at the floor: the deposit at issuance DR LC_MARGIN_DEPOSIT 1180 · CR the tenant's chosen bank account, reversed at settlement — INV-013 single-use, fail-closed until mapped; the fees ride the EXISTING financial-charges discipline, zero new machinery), the LC documents checklist with the discrepancy notes and the **BR-105** `trade-expiry-sweep` (W-34 — the 30/14/7/1 ladder, the structural dedupe, the typed settings surface; the sweep joins the standing isolate set as the SIXTH), the D/P + D/A documentary collections with the settlement linkage, the Incoterms registry (**BR-106**: with the `trade` flag enabled, an order whose currency ≠ the tenant's base currency OR carrying the explicit import/export marker posts WITH an incoterm — the typed refusal at the order's own posting; the risk-hint matrix renders from the registry row's own data), the multimodal B/Ls + packing lists (the tracking fold **D-14** driving the document-status monotone ladder), the frozen origin/conformity certificates (**D-13** — the 050 COA print laws carried VERBATIM: the `bi()` builder EXCLUSIVELY, the frozen snapshots, the REAL Chromium determinism both directions, the bilingual chamber format), the customs declarations with the **G-65** allocation through the REAL LandedCostsService (**INV-036**: DECLARATION_REQUIRED/DECLARATION_INCOMPLETE refusals with zero residue; every allocated duty tied to its declaration line), the HS starter registry (the accuracy disclaimer on every starter row — the tenant owns the final classification; a missing code is MISSING, never invented), the bonded moves (**G-66**: the no-duty in-bond floor; the duty-suspended stock BLOCKED from customer issue through THE SHARED GATE inside planIssue — the INV-035 choke point, the 050 §5 handoff; the release recognizing the duty EXACTLY ONCE per **BR-107**), the drawback claims (**BR-108**'s evidence gate; NO GL entry by design), and the shipment tracking events; the three `/trade/*` screens + the Incoterms reference page + the certificate print surface + the duty-suspended banners land at W-39; plan gates: **business + enterprise + the three trade-carrying templates** (0122 §5b/§5c; **starter at the DECLARED NEUTRAL ZERO**) | 4 | 051 | `trade.view` · `trade.collections.manage` · `trade.shipments.view` · `trade.shipments.manage` · `trade.drawback.manage` | `purchasing.landed_costs` |
| `trade.lc` | Letters of credit — the LC plane · الاعتمادات المستندية | **IN PROGRESS PHASE-051** (CR-21, D-05/D-09): the LC lifecycle API (issue → amend → the documents checklist → retire) with the **G-64** postings (W-34 — the margin/retirement pair + the amendment adjustments on their own single-use keys, INV-018 ONE ambient transaction) and the **BR-105** `trade-expiry-sweep` (the 30/14/7/1 expiry ladder + the discrepancy alerts, the pg-boss job on the 0111/calibration pattern — the SIXTH standing isolate the wave it ships); the pure folds FIRST (the lifecycle ladder · the checklist states · the amendment windows — the unit-first law); the `/trade/lc` screen at W-39; plan gates: **business + enterprise + wholesale · distribution · electronics** (0122 §5b/§5c; **starter at the DECLARED NEUTRAL ZERO**) | 4 | 051 | `trade.lc.view` · `trade.lc.manage` | `trade` |
| `trade.customs` | Customs — the customs plane · الجمارك | **IN PROGRESS PHASE-051** (CR-21, D-06/D-07/D-08/D-11): the declarations + lines API with the duty computation into the landed costs (W-37 — **G-65** through the REAL LandedCostsService VERBATIM, sourced from the declaration's own lines; **INV-036**'s completeness refusals with zero residue and the line-level tie), the HS registry extension, the bonded warehouse moves (W-38 — **G-66**'s no-duty in-bond transfers through the REAL movement core + THE SHARED GATE at planIssue blocking the duty-suspended stock from customer issue on every baseline path, the 050 hold-gate's own evidence shape + the release recognizing the duty EXACTLY ONCE per **BR-107**), the drawback claims (W-38 — **BR-108**'s export-evidence gate, no GL entry by design); the duty/VAT line fold a PURE module FIRST (the Decimal math — ADR-0009); the `/trade/customs` screen at W-39; plan gates: **business + enterprise + wholesale · distribution · electronics** (0122 §5b/§5c; **starter at the DECLARED NEUTRAL ZERO**) | 4 | 051 | `trade.customs.view` · `trade.customs.manage` · `trade.bonded.manage` | `trade` |
| (the four trade reports ride the /reports workspace registry) | Trade reports · تقارير التجارة | **PLANNED PHASE-051** (W-40 — D-18): `trade.lc-register` · `trade.customs-declaration-register` · `trade.shipment-status` · `trade.duty-drawback-status` — every contract reads the engines' outputs VERBATIM (zero parallel computation), the day counts derive from the DATABASE'S OWN CURRENT_DATE inside the statement (the derived-step clock law); registry 122 → 126 at W-40 with ALL pin sites together (the 048-W14 law); all on the module's own read keys (the §12 convention) | 4 | 051 | (reads under `trade.view` / `trade.customs.view` / `trade.shipments.view`) | `trade` |

## 32. Module: workflow (PHASE-052)

The Workflow & Approvals Engine (CR-22, migrations `0127`–`0131`, the approved master plan's
D-02/D-04): the tenant-configurable multi-step approval chains with conditional branching on
amount, department, and the PHASE-036 custom fields (the closed FOUR-member trigger registry —
manual journals · purchase orders · the 048 change orders · the 051 drawback claims; every doc
type outside keeps its behavior byte-identical), **G-67** the self-approval block through
delegation (directly or transitively — the typed refusal naming the chain and BOTH endpoints,
zero residue), **INV-037** the terminal-instance immutability (the frozen approval history —
PP-17's timeline renders it VERBATIM on every bound document), the delegation plane (the
absence windows re-routing PENDING steps at act time, the circularity refused at save), the
escalation plane (the SLA breach → the NOTIFY/REMINDER actions, the structural dedupe at the
floor, the nightly sweep — the SEVENTH standing isolate), the stateless-HMAC deep links (the
one-time approve/reject by email/mobile — the link authorizes, the session authenticates),
the document-linked TASK steps (the tasks ARE the step instances — no seventh table), the
rules-engine alerts (UX-13 — the bus consumer on the engine's own context assembly), the
approval inbox with the aging indicators, the `/settings/workflows` form-first chain editor,
the two report contracts (`workflow.pending-approvals` · `workflow.sla-aging`, the registry
126 → 128), the `approval_policies` bridge (the four-mode conversion with the completion law
and the compatibility mode — DR-052-01), and the outbound event bus (the seven lifecycle
topics — the 055 webhook platform's ingestion surface). **LEDGER-FREE BY DESIGN** (red line
§6.3: the engine GATES documents, it never posts — zero account purposes, zero CoA markers).

| key | Feature | Phase | Entitlement gate |
|-----|---------|-------|------------------|
| `workflow.engine` | The approval engine — the chains, the inbox, the timeline, the deep links | 052 | business + enterprise (STARTER at the declared neutral zero — a HORIZONTAL capability, plan-gated never template-gated) |
| `workflow.definitions` | The chain editor (`/settings/workflows`) | 052 | business + enterprise |
| `workflow.delegation` | The absence delegation plane | 052 | business + enterprise |
| `workflow.escalation` | The SLA escalation plane (the sweep, the reminders) | 052 | business + enterprise |
| `workflow.tasks` | The tasks lane (the TASK steps) | 052 | business + enterprise |

## PHASE-053 — the accounting-depth & treasury horizontal pack (the owner's approval dispatch §1a ruling (ب), 2026-11-30)

The twelve depth flags (the doc §4's eight + the four the v3.1/CR-46 + v3.2/CR-50 scope additions
carry) — seeded at migration 0142 on **business + enterprise** with **STARTER at the declared
neutral zero** (the 0130 pattern verbatim: a HORIZONTAL capability, plan-gated never
template-gated — the capabilities matrix carries zero template delta). The closed catalog's
dependency edges (feature-catalog.ts, the §5 same-PR law): every chain resolves inside the
business+enterprise grants. The `accounting.ic_trade` spelling is the F1 dated correction — the
plan's original `ic-trade` hyphen refused by the entitlements key-shape floor (0122's CHECK) at
W-52's first full-envelope run.

| key | Feature | Phase | Entitlement gate |
|-----|---------|-------|------------------|
| `accounting.dimensions` | The analytic dimensions — the definitions register, the HOT slots + the jsonb bag, INV-038's completeness at posting | 053 | business + enterprise |
| `accounting.revaluation` | The FX revaluation engine — the per-period runs, G-68, the auto-reversal pair, the hedges (default OFF) | 053 | business + enterprise |
| `accounting.netting` | The AR/AP netting for dual-role partners — G-69's paired applications | 053 | business + enterprise |
| `accounting.intercompany` | The intercompany vouchers — G-70's mirrored per-tenant legs, zero cross-tenant writes | 053 | business + enterprise |
| `accounting.dualbook` | The dual-book layer — the ZAKAT reconciling tag on adjusting journals (R-02, the ruling (د)) | 053 | business + enterprise |
| `accounting.ic_trade` | The IC trade links — the PO↔SO matching + the clearance statement (R-07) | 053 | business + enterprise |
| `treasury.forecasts` | The cash-flow forecasts — the AR/AP aging + recurring + budget assembly | 053 | business + enterprise |
| `treasury.position` | The daily cash position — the per-account · per-currency drill-down | 053 | business + enterprise |
| `treasury.guarantees` | The bank guarantees register with the expiry alerts | 053 | business + enterprise |
| `treasury.vaults` | The vault registers + the multi-currency boxes | 053 | business + enterprise |
| `treasury.travel` | The employee-spend family's travel plane — requests, advances, per-diem (L1-07) | 053 | business + enterprise |
| `treasury.cards` | The corporate-card program — the register + the statement-import riding the bank machinery (L1-09) | 053 | business + enterprise |
## PHASE-055 — the public API & webhooks horizontal pack (CR-25; the owner's launch dispatch §1a, 2026-12-05)

The four platform flags — seeded at migration 0158 (the data-only grants block) with
**STARTER at the declared neutral zero and NO industry-template manifest
enablements** (the 0130/0142/0152 pattern verbatim: a HORIZONTAL capability,
plan-gated never template-gated). The doc §4's own letter on the public flag's
default: **ON for the enterprise-tier row ONLY** (business carries it at the
declared neutral zero — a business tenant enables the public surface per-need
through the entitlements plane). The closed catalog's dependency edges
(`feature-catalog.ts`, the §5 same-PR law): `platform.api.public` and
`platform.api.bi_feeds` resolve through `platform.api.keys` — every chain lands
inside the business+enterprise grants. The `platform.api.bi_feeds` spelling is the
F1 underscore law (the 0152 `ic_trade` precedent's own class: the entitlements
key-shape floor admits the platform's underscore segments ONLY — the doc §4's
`platform.api.bi-feeds` renamed at every site with the dated note).

| key | Feature | Phase | Entitlement gate |
|-----|---------|-------|------------------|
| `platform.api.keys` | The tenant API-key register — the issue/rotate/revoke lifecycle (INV-040: the show-once raw + the SHA-256 at rest), the scope picker (the issuing principal's own set), the allowlist editor, the usage panel (`/settings/api-keys`) | 055 | business + enterprise |
| `platform.api.public` | The versioned public plane — `/api/public/v1/*` generated from the route registry, the served + published OpenAPI 3.1 document, the per-key rate limits + IP allowlists, the CDC streams twin | 055 | **enterprise ON by default** (business + starter at the declared neutral zero) |
| `platform.api.webhooks` | The OUTBOUND webhook engine — the eight `workflow.*` topics + the three CDC entity events, the HMAC-SHA256 signing, the backoff ladder (cap EIGHT, auto-disable), the delivery console with the manual resend (`/settings/webhooks`) | 055 | business + enterprise |
| `platform.api.bi_feeds` | The read-only BI feeds — the OData-subset + CSV dual face over partners · items · invoices · journal lines, GET only, the `bi.read` scoped-key class | 055 | business + enterprise |
## PHASE-056 — the payments & commerce integrations horizontal pack (CR-26; the owner's launch dispatch §1a, 2026-12-06)

The six flags — seeded at migration 0169 (the data-only grants block) with **all
plans at the declared neutral zero and NO industry-template manifest
enablements** (the 0130/0142/0152/0158 pattern verbatim: a HORIZONTAL
capability, plan-gated never template-gated; the template-composable letter
recorded — the retail/e-commerce templates may surface the rails later
through the entitlements plane, never through manifest enablements). The
closed catalog's dependency edges (`feature-catalog.ts`, the §5 same-PR law,
seeded in the same 0169 increment): `billing.payment_links` →
`sales.invoices` (the link rides a posted invoice) · `billing.bnpl` →
`billing.payment_links` (the fee entry rides the links rail's own event) ·
`integrations.commerce` → `sales.commerce_channels` (the connections ride the
PHASE-023 commerce channel plane) · `integrations.carriers` → `sales.invoices`
(carriers attach to invoices) · `integrations.marketplaces` →
`integrations.commerce` (the SP-API paths ride the staging pipeline) ·
`integrations.bank_feeds` → [] (the feeds ride the standing bank
reconciliation, no feature adjacency). The `billing.bnpl` spelling is the F1
underscore law (the platform's underscore segments only).

| key | Feature | Phase | Entitlement gate |
|-----|---------|-------|------------------|
| `billing.payment_links` | The payment-links rail — the invoice → hosted-checkout link lifecycle (ISSUED → PAID \| EXPIRED \| CANCELLED \| REFUNDED; the provider event's reflection, never a client), the payer redirect on the provider's hosted page, the 041-channel secure delivery, the refunds with the reversal journals through the ONE posting engine, the payment-webhook console (`/billing/payment-links` + `/billing/payment-webhooks`) | 056 | business + enterprise |
| `billing.bnpl` | The BNPL capture — the Tamara/Tabby-style installment plan recorded verbatim at capture (the provider's own fee, never a claimed tariff — the honesty floor), G-74's fee/cost entries through the ONE posting engine, the settlement statement tie (gross − fee = net) | 056 | business + enterprise (resolves through `billing.payment_links`) |
| `integrations.commerce` | The store-channel connections — the Salla/Zid/Shopify/WooCommerce OAuth exchanges with the tokens SEALED at rest (the AES-256-GCM envelope, shown once), the token refresh, the honest health floor, the store-order staging rail with the match ladder and the NEVER-AUTO-POST law, the fulfillment write-back (`/integrations/channels`) | 056 | business + enterprise |
| `integrations.carriers` | The carrier rail — the Aramex/SMSA/DHL rate quotes (the carrier's own response, never a fabricated tariff), the label creation, the append-only milestone ledger, the 041-channel milestone notifications (S-13 closed), the invoice shipment panel (`/integrations/carriers`) | 056 | business + enterprise |
| `integrations.marketplaces` | The marketplace ingestion — the Amazon SP-API + Noon partner-API documented paths (D-14: the connection models + the order-ingestion paths + the limitation notes; the placeholder-port law until verified partner credentials exist — no live connectors) | 056 | business + enterprise (documented paths; the ingestion follows the staging pipeline where the API permits) |
| `integrations.bank_feeds` | The aggregator bank feeds — the statement import into the EXISTING bank reconciliation (the `bank_feed_imports` register with the file-hash dedup; the lines land in the EXISTING `bank_statements`/`bank_statement_lines` through the EXISTING parser surfaces — no new engine) | 056 | business + enterprise |

## PHASE-057 — the BI & Analytics pack (CR-27; the owner's launch dispatch, 2026-12-07)

The ONE flag — seeded at migration 0179 §2 (the data-only grants block, the 0169
pattern verbatim) with **all plans at the declared neutral zero and NO
industry-template manifest enablements** (the 0130/0142/0152/0158/0169 pattern
verbatim: a HORIZONTAL capability, plan-gated never template-gated; the
template-composable letter recorded). The closed catalog's dependency edges
(`feature-catalog.ts`, the same-increment law): `analytics.self_service` → []
(the datasets are code-level — the DATASETS registry ships with the platform;
the scheduled delivery's CHANNELS ride the 041 hub's own surfaces, never a
feature edge here).

| key | Feature | Phase | Entitlement gate |
|-----|---------|-------|------------------|
| `analytics.self_service` | The BI self-service layer — the governed-dataset report builder (the dimension/measure picker over the code-level DATASETS registry — never raw SQL, every value a bound parameter; the pivot/cross-tab surfaces with the free drill-down and the drill-through to source documents), the drag-and-drop dashboards with their KPI tiles (the home strip included), the scheduled report delivery over the 041 channels with retry evidence (the honest F-7 closure — cron → run → artifact → email/WhatsApp), the report alerts with their dedupe windows, the KPI engine with its materialized snapshots and trend series, the side-by-side comparison with variance highlighting and what-if re-runs, the image/PDF/CSV export, and the scoped, expiring, read-only share tokens (`/analytics/*`) | 057 | business + enterprise |

## PHASE-058 — the Enterprise Identity & Governance pack (CR-28 + the v3.1/CR-46 extension; the owner's launch dispatch, 2026-12-08)

The TWO flags — seeded at migration 0187 §2 (the data-only grants block, the
0179 pattern verbatim) with **all plans at the declared neutral zero and NO
industry-template manifest enablements** (the standing pattern: HORIZONTAL
capabilities, plan-gated never template-gated; the template-composable letter
recorded). The closed catalog's dependency edges (`feature-catalog.ts`, the
same-increment law): `identity.enterprise_sso` → [] (the SSO login paths ride
the platform's own users-roles substrate — identity.mfa_policy's settings-plane
precedent, never a feature edge) · `governance.suite` → [] (the renewal/alert
dispatch rides the 041 hub's own surfaces — the channel-declaration law's own
class, never a feature edge here).

| key | Feature | Phase | Entitlement gate |
|-----|---------|-------|------------------|
| `identity.enterprise_sso` | The enterprise identity federation — the per-tenant SSO (SAML 2.0 metadata import with the strict signature-validation harness + OIDC discovery with mandatory PKCE; the tenant-resolved IdP redirect with JIT provisioning and the explicit account-linking policy — unverified domains are typed rejections), the SCIM 2.0 provisioning plane (Users + Groups with group→role rules, the hashed/rotatable/last-used-audited bearer tokens), the LDAP bridge (the server-side connector with the sealed bind credentials and the scheduled sync/verify), and the WebAuthn passkeys alongside TOTP with the tenant-enforced MFA policy ladder (`/settings/sso`, `/settings/scim`, `/settings/ldap`) | 058 | business + enterprise |
| `governance.suite` | The governance suite — the GDPR/CCPA data-subject-request register (intake → verification → export/erase with SLA clocks; the erase is INV-042 anonymization, never deletion), the marketing-consent register behind the send-suppression check, the retention policies with dry-run previews and the legal-hold override, the internal audit module (programs → engagements → findings with CAPA), the corporate-risk register with review cycles, the deterministic fraud-detection rules with the case queue, the real SoD matrix evaluated at role-grant time, the audit-grade e-signature (append-only evidence, hash-verified), the signing-authority matrix with time-boxed delegation, the board-resolutions register, and the contractual-compliance register with renewal alerts (`/governance/*`) | 058 | business + enterprise |

### PHASE-059 pack (W-153 — Platform Operations & Trust; migration 0195 §2)

The ONE flag — seeded at migration 0195 §2 (the data-only grants block, the
0187 pattern verbatim) with **all plans at the declared neutral zero and NO
industry-template manifest enablements** (the standing pattern: HORIZONTAL
capabilities, plan-gated never template-gated; the template-composable letter
recorded). The closed catalog's dependency edges (`feature-catalog.ts`, the
same-increment law): `platform.ops_console` → [] (the ops console extensions
ride the platform's own users-roles + notifications substrate — never a
feature edge here; the public trust surfaces — status, support, the knowledge
base — are UNGATED PUBLIC ROUTES, and the sandbox behavior is the 0060
tenant-kind plane, never a feature key — the phase doc §4's own letter).

| key | Feature | Phase | Entitlement gate |
|-----|---------|-------|------------------|
| `platform.ops_console` | The platform operations console extensions — the per-tenant backup/restore plane with the recorded drill evidence (H-19), the full-data export bundles with the versioned schema manifest (TB-32), the tenant quotas with the four canon axes and the BLOCK \| WARN overage policy, the background-jobs console over pg-boss (the audited retries + the dead-letter inspection), the support-ticket agent workspace, the public status operations with the SLA publication, the knowledge-base authoring with the bilingual pair law, the FinOps cost views, the cold-storage archival policies, and the sandbox lifecycle console (`/platform/*`) | 059 | business + enterprise |

### PHASE-060 pack (W-174 — Sales & CRM Depth; migration 0206 §2)

The TWO flags — seeded at migration 0206 §2 (the data-only grants block, the
0195 pattern verbatim) with **starter at the declared neutral zero and NO
industry-template manifest enablements** (the standing pattern: the
template-composable letter recorded). The closed catalog's dependency edges
(`feature-catalog.ts`, the same-increment law): `crm.depth` →
[partners.directory] (the pipeline/campaign/targets/territories family rides
the partner registers — the depth switch over the shipped CRM basics, never a
replacement) · `sales.customer_portal` → [platform.tenant_lifecycle,
partners.directory] (the 038 `purchasing.supplier_portal` precedent's own
shape — the contact-scoped portal rides the tenant lifecycle + the partner
registers; the portal itself is the ONLINE-ONLY plane by construction).

| key | Feature | Phase | Entitlement gate |
|-----|---------|-------|------------------|
| `crm.depth` | The Sales & CRM depth family — the opportunity pipeline with the configurable per-tenant stages (the audited board moves; INV-043's weighted-value consistency across every surface), the campaigns with the member attribution and the ROI computation, the sales targets with the vs-actual drill-through, the territories with the partner/rep assignment windows, the forecasting snapshots, the volume rebates with the periodic accruals (G-75) and the credit-note settlements, the governed channel registry, the contract price agreements with the resolution precedence, the formula pricing with preview parity, the drop-ship chain (G-76), and the partner credit scoring (`/crm/opportunities`, `/crm/campaigns`, `/sales/targets`, `/sales/territories`, `/pricing/*`) | 060 | business + enterprise |
| `sales.customer_portal` | The customer portal — the contact-scoped logins on the hashed-token plane (the P-05/038 scoped-token precedent: never a staff session, never identity-inheritance), the statement/invoice/payment-link views (the 056 payment links rendered when present), and the rate-limited dispute submission routed to the support/case pipeline (`/portal`) | 060 | business + enterprise |

### PHASE-061 pack (W-193 — POS & Retail Depth; migration 0215 §2)

The ONE flag — seeded at migration 0215 §2 (the data-only grants block, the 0206
pattern verbatim) with **starter at the declared neutral zero and NO
industry-template manifest enablements at the seed wave** (the standing pattern:
the template-composable letter recorded). **[PHASE-061 W-203 — dated
2026-12-13: the 0219 retail-template manifest enablement composes the retail
template over the flag by default while STARTER keeps the declared neutral zero
— the F1 law: the plan grants, never the manifest, decide the entitlement
(a starter retail tenant records the missing key in its degraded chain, the
standing degraded-entitlement shape).]** The closed catalog's dependency edges
(`feature-catalog.ts`, the same-increment law): `pos.retail_suite` →
[pos.sales, partners.directory] (the family rides the POS sale engine + the
partners directory — the loyalty accounts hang off partners).

| key | Feature | Phase | Entitlement gate |
|-----|---------|-------|------------------|
| `pos.retail_suite` | The POS & Retail depth family — the loyalty programs with the tier ladder and the expiry sweeps (the `/pos/loyalty` console), the gift cards with the liability register (the `/pos/gift-cards` console), the hardware profiles + the e-receipt defaults + the api-token admin + the scale rules (the `/pos/hardware` panel's tabs), the e-receipt dispatch, the external POS API (the token-credentialed order push), and the offline redemption ceiling (the settings row) | 061 | business + enterprise |

### PHASE-062 pack (W-209 — UX Excellence & Document Design; migration 0228 §2)

The FOUR flags — seeded at migration 0228 §2 (the data-only grants block, the 0215 pattern
verbatim) with **starter at the declared neutral zero and NO industry-template manifest
enablements** (the standing pattern: the template-composable letter recorded). The `ux`
module segment is this pack's own module addition (the 056 `billing`/`integrations`
precedent — a horizontal capability plane); the `platform.theming.*` pair stays in the
platform module. The closed catalog's dependency edges (`feature-catalog.ts`, the
same-increment law — the registration rode W-209's foundation increment with the seed):
`ux.excellence_suite` → [partners.directory] (the record-collaboration planes — comments,
timeline, attachments — hang off the partner-facing entities' registers) ·
`ux.print_studio` → [partners.directory] (the document-design family renders the trade
documents' own registers) · `platform.theming.branding` → [] (the white-label studio
rides the tenant's own files/settings planes — no feature adjacency; the PHASE-065
partner program's substrate) · `platform.theming.locales` → [] (the packs are
installable data — no feature adjacency). **THE ACCESSIBILITY FLOOR (the plan's own
reading, disclosed — TB-13's own letter):** dark mode, the core personalization planes,
⌘K, the realtime channel, the PWA shell, the guidance layer, saved views, and the
column chooser ride NO flag — available on EVERY plan, core UX never a permission
wall.

| key | Feature | Phase | Entitlement gate |
|-----|---------|-------|------------------|
| `ux.excellence_suite` | The interaction-depth family — the bulk operations with the server-side per-row permission re-check + the live progress + the reversal-only undo (L1-21), the autosave drafts (local-first, then the server register — never posted), the quick row actions + copy-as-template/duplicate-with-edits, the tabbed entity cards + the related-records graph + the KPI chips, the audit-events timeline read, the record comments + @mentions, and the unified attachments panel (the ECM-style folders + the version chains — the R-08 central-DMS home) | 062 | business + enterprise |
| `ux.print_studio` | The document-design family — the print-template designer (the per-doc-type layouts over the delivered reporting table; THE PAYSLIP template the audit named, FD-23), the watermarks + DRAFT stamps, the batch print, the reprint-with-reason register, the PDF export, and the barcode label designer riding the W-202 ESC/POS label builders (`/settings/printing`) | 062 | business + enterprise |
| `platform.theming.branding` | The white-label studio — the tenant's own logo, the brand colors constrained to token slots with the automatic accessible fallback (WCAG AA in both modes), and the login-screen configuration; applied at the branded login link, the app-chrome accent, and the print templates (`/settings/branding`; the PHASE-065 partner program's substrate) | 062 | business + enterprise |
| `platform.theming.locales` | The locale-pack plane — the installable additional-locale data (BCP-47 codes, ltr/rtl, the pack → en → key fallback ladder; AR/EN stay canonical — the parity boundary documented in the catalogs' headers) with the Urdu (rtl) + French (ltr) substrate examples (`/settings/locales` — the settings hub's direct-route door) | 062 | business + enterprise |

### PHASE-063 pack (W-230 — Gulf & Arabic Differentiators; migration 0231 §2)

The FIVE family flags — seeded at migration 0231 §2 (the data-only grants block, the
0228 pattern verbatim) with **starter at the declared neutral zero and NO
industry-template manifest enablements** (the standing pattern: the Gulf
differentiators are the BUSINESS/ENTERPRISE buyer's RFP spine — plan-gated never
template-gated; the template-composable letter recorded). The `localization` module
segment is this pack's own module addition (the 056 `billing`/`integrations`
precedent — a horizontal capability plane). The `localization.hijri.prayer_hints`
spelling is the 2026-12-15 W-244 key-shape correction (the F1 underscore law's
THIRD instance — the 0122-era `ic-trade` → `ic_trade` and the 0152
`bi-feeds` → `bi_feeds` before it): the W-230 intake's hyphenated spelling
violated the entitlements key-shape floor `ck_entitlements_feature_key_shape`
(0006 — underscore segments ONLY), the W-244 full DB sweep caught every
entitlement-materialization path failing on it (public registration · trial
start · plan assignment · sandbox provisioning — the sweep's eight RED
chunks, one root cause), and migration 0232's data-only rename fixed the key
at every site with the dated note. The closed catalog's dependency edges
(`feature-catalog.ts`, the same-increment law — the registration rode W-230's
foundation increment with the seed): `localization.hijri` → [] (the dual-calendar
rendering rides the 062 preference substrate — no feature adjacency) ·
`localization.hijri.prayer_hints` → [`localization.hijri`] (the OPTIONAL sub-flag,
default **OFF** at the W-233 service floor — "optional" by the phase doc's own letter;
it rides its parent family's BUSINESS+ENTERPRISE grant, disclosed: an ungranted
closed-catalog key is dead config under the L4-only law) · `localization.tafqeet` →
[] · `localization.seasons` → [] (the demand profiles feed the EXISTING MRP engine —
never a feature edge here) · `localization.islamic_finance` → [] (the posting sets
ride the standing posting engine) · `localization.jofotara` → [] (the stub rides
the 037/054 GATE substrate). **THE PER-USER RENDERING FLOOR (the plan's own reading,
disclosed):** the calendar mode, the numerals, and the Tafqeet line on prints ride
the session plane + the 062 preference surfaces on EVERY plan — never a flag wall
(the 062 accessibility-floor precedent). **The country-pack worksheets** (the Yemen
pair + the GCC/OM/BH layer) **ride the EXISTING report-engine + tax-engine
entitlements — no sixth flag** (the plan's own §0b bind).

| key | Feature | Phase | Entitlement gate |
|-----|---------|-------|------------------|
| `localization.hijri` | The dual-calendar family — the Umm al-Qura conversion service on shipped tabular data with the REQUIRES_VERIFICATION edge-date markers + the official source linked in-product, the dual-calendar display on the sampled surfaces per the per-user preference, the Hijri-aware period filters mapped onto the EXISTING Gregorian fiscal periods, and the closing-checklist Hijri labels + closing notes (a DISPLAY + filtering layer only — the fiscal periods stay Gregorian, the phase doc's own out-of-scope law) | 063 | business + enterprise |
| `localization.hijri.prayer_hints` | The OPTIONAL prayer-time hint sub-flag (default OFF) — hint chips on the deferred-post + batch-print surfaces from the pure computed hint service (the verification discipline on the method; hints only — nothing is ever blocked or automated by it; rides the parent `localization.hijri` family's grant) | 063 | business + enterprise (via the parent) |
| `localization.tafqeet` | The money-to-Arabic-words family — the versioned pure Tafqeet service (the currency-unit map, the fractions, the dual/plural grammar) with the golden test set + the native-Arabic reviewer sign-off, rendered on the money surfaces (invoice prints, cheque prints, reports, receipts — the standard AND tenant-designed templates through the 062 designer's block palette, with the tenant off-switch; default-ON for Arabic document prints) | 063 | business + enterprise |
| `localization.seasons` | The season-planning family — the Ramadan/Hajj/Eid/custom pack register with the seasonal budget templates consumed by the EXISTING budgeting planes, the demand profiles feeding the 043 reorder suggestions through the EXISTING MRP engine's demand hooks, the seasonal shift patterns over the 045 roster engine, and the season-comparison report contract (NAV row `localization.seasons`, group 8) | 063 | business + enterprise |
| `localization.islamic_finance` | The murabaha/tawarruq structures family — the product templates with the THREE pairwise-distinct designated accounts (cost · markup-receivable · Islamic-finance-profit, bound to the chart-of-accounts purposes), the contracts + installment schedules, the posting sets on the STANDING posting engine (zero interest by construction — G-79), the SoD creator ≠ poster law, and the authoring surfaces with the Sharia-board disclaimer on every surface (NAV row `localization.islamic-finance`, group 8) | 063 | business + enterprise |
| `localization.jofotara` | The Jordan e-invoicing stub family — the generation-side scaffolding under the ZATCA GATE discipline (the UBL payload shapes + the counter-chain stamp + the QR block over the 037 real-QR substrate at `/api/v1/localization/jofotara`), typed REQUIRES_VERIFICATION errors failing CLOSED on every clearance-shaped surface, ZERO tables/credentials/live calls until verification lifts the stub, and the gate board's own honest status surface (NAV row `localization.jofotara`, group 10 — the ZATCA/ETA adjacency) | 063 | business + enterprise |

### PHASE-064 pack (W-248 — AI Copilot & Intelligent Automation; migration 0234 §2)

The THREE family flags — seeded at migration 0234 §2 (the data-only grants block, the
0215/0228/0231 pattern verbatim) with **starter at the declared neutral zero and NO
industry-template manifest enablements** (CR-34 — the register-recorded formal reversal
of the documented non-goal #9; the guardrails are INVARIANTS, not preferences:
INV-045). The `ai` module segment is this pack's own module addition (the 056
`billing`/`integrations` + the 063 `localization` precedent — a horizontal capability
plane). **ALL THREE underscore segments** (the F1/0006 key-shape floor re-pinned at
the FIRST authoring — the 0232 correction class never re-hit; the phase doc's
`ai.copilot.*` notation is the FAMILY, satisfied by the three keys, D-10). **THE DUAL
DEFAULT-OFF FLOOR (INV-045): the flags grant the ENTITLEMENT while the tenant's own
`ai_settings.opt_in` DEFAULT FALSE is the operational switch — BOTH floors stand
together: a fresh tenant is OFF by construction on every plan; only the owner flips
the opt-in (and the monthly cost cap DEFAULT 0 hard-stops every billable call until
the owner raises it).** The closed catalog's dependency edges (`feature-catalog.ts`,
the same-increment law — the registration rode W-248's foundation increment with the
seed): `ai.copilot` → [] · `ai.ocr` → [] · `ai.suggest` → [] (the tools call the
EXISTING read surfaces; the reorder suggester consumes the 063 season profiles
through the EXISTING MRP demand hooks; the anomaly feed rides the EXISTING 058 case
queue — no feature edges by design, the deterministic substrate law D-06).

| key | Feature | Phase | Entitlement gate |
|-----|---------|-------|------------------|
| `ai.copilot` | The Arabic-first conversational copilot family — the in-app chat surface (RTL-native, AR/EN) answering tenant questions through tool-calling over the WHITELISTED READ tools (GL balance, customer statement, stock availability, top items, aging summary — the explicit + versioned whitelist; no free-form SQL, no arbitrary endpoints), every tool call re-checking the acting user's OWN data permissions (the 245-discipline law applied to AI), the answers citing source records with drill-down links, the typed refusal when the tools are insufficient (the copilot refuses rather than improvises), no financial advice — facts with provenance only (the model-adapter port underneath: pluggable providers, no vendor lock, the no-training data term a contract clause) | 064 | business + enterprise |
| `ai.ocr` | The supplier-invoice OCR family — photo/PDF → staged AP drafts with per-field confidence scores and the human confirmation gate (the draft is created through the EXISTING AP flow only, never auto-posted; low-confidence fields highlighted for review; partner matching proposes, the user disposes; every extraction an audited `ai_interactions` row) + the invoice-by-email intake front door (R-15, the v3.2/CR-50 extension: forwarding to the tenant's intake address lands the attachment in the OCR queue over the 041 channel substrate with the same confirmation gate; spam/bounce handling documented; every intake event audited) | 064 | business + enterprise |
| `ai.suggest` | The suggestion-producing family — the GL account classification suggester (learning from the tenant's own posting history; accept/reject one click, feeding the recorded ledger; never bypassing the account validation rules), the bank-match fuzzy suggestions (scored pairings on the reconciliation screen executing the EXISTING match flow), the smart reorder recommendations (the 063 season demand profiles layered on the 043 engine, reviewable in the existing reorder surfaces), the cash-flow prediction panel (AR/AP history + recurring patterns with explicit confidence ranges, never a posting), the anomaly detection on journal entries (deterministic outlier scoring feeding the 058 fraud case queue — advisory, never blocking), the Arabic report narration (labeled «سرد مولَّد» beneath the contract numbers, fail-closed when off), and the Arabic voice entry assist into quick forms (the transcript fills the field as a suggestion, the user confirms) | 064 | business + enterprise |

### PHASE-065 pack (W-268…W-281 — Growth Platform & Customer Success; migration 0239 §2)

The TWO family flags — seeded at migration 0239 §2 (the data-only grants block, the
0215/0228/0231/0234 pattern verbatim) with **BOTH granted ALL THREE PLANS — STARTER +
BUSINESS + ENTERPRISE, the public-plane reading** (CR-35 — the phase doc §4's own
letter: "referrals and the voting board are public-plane features available to all
plans unless the pricing table says otherwise"; the 041 `communication.templates`
all-plans substrate precedent). The `growth` module segment is this pack's own
module addition (the 056 `billing`/`integrations` + the 063 `localization` + the 064
`ai` precedent — a horizontal capability plane). **BOTH underscore segments (the
F1/0006 key-shape floor re-pinned at the FIRST authoring — the 0232 correction class
never re-hit, the 064 pack's own re-pin standing).** The closed catalog's dependency
edges (`feature-catalog.ts`, the same-increment law — the registration rode W-268's
foundation increment with the seed, the W-73/W-97 lesson):
`growth.referrals` → [] (the reward-credit application rides the EXISTING billing
payment seam — never a feature adjacency) · `growth.tips` → [] (the FROZEN registry
is shipped data, no feature edges). **THE NON-FLAG POSTURE (the phase's own plane
law, disclosed):** the growth family's operator consoles — the analytics dashboards,
the campaigns console, the trust/content console, the feedback moderation, the
partner program, the referrals console — SKIP feature gating entirely (the
platform-plane rule, the matrix §3.10 law: the console nav rows carry the
`platform.ops_console` entitlement key, the 059 dual-gate precedent — never a
tenant-facing flag); the voting board + the trust center + the legal library + the
public changelog are PUBLIC surfaces with NO flag; the partner portal rides its own
credential plane (the 060 customer-portal precedent — never an entitlement flag
here).

| key | Feature | Phase | Entitlement gate |
|-----|---------|-------|------------------|
| `growth.referrals` | The referral program's tenant family — the referral card on /billing (the referrer's own ONE-surface summary: their ACTIVE code board + the credit-balance fold over the append-only `reward_credits` ledger — grants positive, applications negative, never a mutated column — + the recent ledger history) and the code register's tenant register; the console plane owns every write (`growth.referrals.manage` rides its own console waves, matrix §3.41 — the keys-seed-first law); the reward-credit application rides the EXISTING billing payment seam (W-269's applyToInvoice through the existing settle — `paidVia 'reward_credit'`, the price tables never mutated); the credit amount is the platform's referral config, PLACEHOLDER ⚠ per OQ-002's pricing reservation (never a fabricated market rate) | 065 | all three plans (public-plane) |
| `growth.tips` | The in-app tips engine — the FROZEN tips registry (TEN members, bilingual, closed trigger conditions — no registry overlap with the 062 help center) evaluated at the session-plane tips read (`GET /api/v1/growth/tips`) over the caller's own tenant signals; ADVISORY ONLY — never an entitlement input, never a billing input, never a workflow trigger; the tips registry ships as data (the registry rides the 063 pack's own data-shipped substrate law) | 065 | all three plans (public-plane) |

### PHASE-066 pack (W-286…W-297 — IFRS Advanced Compliance I — Measurements & Provisions; migration 0253 §2)

The TWO family flags — seeded at migration 0253 §2 (the data-only grants block, the
0215/0228/0231/0234/0239 pattern verbatim): **`ifrs.measurements` granted BUSINESS +
ENTERPRISE (STARTER the declared neutral zero — the tiered reading, the phase doc §4's
own letter)** and **`ifrs.disclosures` granted ENTERPRISE ONLY** (the disclosure-pack
family is the enterprise tier's own). The `ifrs` module segment is this pack's own
module addition (the 056 `billing`/`integrations` + the 063 `localization` + the 064
`ai` + the 065 `growth` precedent — the v3.1 IFRS depth plane, CR-42). **BOTH
underscore segments (the F1/0006 key-shape floor re-pinned at the FIRST authoring —
the 0232 correction class never re-hit).** The closed catalog's dependency edges
(`feature-catalog.ts`, the same-increment law — the registration rode W-286's
foundation increment with the seed, the W-73/W-97 lesson): `ifrs.measurements` → []
(the whole family reads the STANDING registers — the 026 fixed-asset register, the
053 forecasting feed, the 054 TP extracts, the ar.aging folds — never a feature
adjacency) · `ifrs.disclosures` → [] (the report contracts' read plane rides the
EXISTING reporting engine + the family's own registers). **THE SEPARATE-AUTHORIZATION
POSTURE (disclosed):** the ELEVEN `ifrs.*` permission keys (matrix §3.42 — including
the SoD split `ifrs.impairment.approve`, OWNER ONLY) gate the console ACTS and are
NOT entitlement flags; the flags gate the family SURFACES (the D-10 tenant-plane
accountant-work law + the D-12 no-public-surface law — both floors stand together).

| key | Feature | Phase | Entitlement gate |
|-----|---------|-------|------------------|
| `ifrs.measurements` | The IFRS Advanced Compliance I measurement family — the IAS 24 related-party graph (the typed relation taxonomy with the D-05 evidence citation on every relation + the SoD approve/retire ladder) · the IAS 20 government grants (both recognition methods + the BR-111 forfeiture flip posting) · the IFRS 5 held-for-sale fleet (the six-code criteria checklist + the carrying-minus-costs-to-sell remeasurement with the BR-112 capped reversal) · the IAS 40 investment-property class (the per-property fair-value/cost model election riding the 026 revaluation machinery) · the IAS 36 impairment console (the CGU register with the D-15 approve gate + the test workflow with the G-81/G-82 loss/reversal postings + the BR-109 capped reversal) · the IFRS 3 goodwill register (the CGU-allocated balances + the annual-test due board, test-only NO amortization — the D-07 empty-capable discipline) · the IAS 37 provisions & contingencies (the typed taxonomy with the BR-110 recognition checklist gate + the append-only movement ledger, the G-83 shape + the disclosure-only contingency register) · the IAS 1 going-concern assessment at close (the indicator checklist + the D-16 disclosure drafting) · the IFRS 9 ECL engine (the evidenced-rate register + the periodic runs posting the AR allowance, the G-84 shape + the BR-113 worksheet law) | 066 | business + enterprise (starter the declared neutral zero) |
| `ifrs.disclosures` | The IFRS disclosure-pack family — the FIVE report contracts' read plane (D-11): `ifrs.related-party-disclosure` (the RP transactions/balances over the 054 TP extracts) · `ifrs.provision-movements` (the IAS 37 walk incl. the ECL charge/release lines) · `ifrs.impairment-summary` (the G-81/G-82 facts) · `ifrs.going-concern` (the IAS 1 note) · `ifrs.ecl-matrix` (the rate/citation register with the honest MISSING_RATE row) — every figure the registers' own read (REPORT_CATALOG 164 → 169, the window 65 → 70, all tenant-plane) | 066 | enterprise only |

### PHASE-067 pack (W-302…W-313 — IFRS Advanced Compliance II — Business, Ownership & Disclosure; migration 0265 §2)

The TWO family flags — seeded as migration 0265 §2 (the data-only grants block, the
0215/0228/0231/0234/0239/0253 pattern verbatim): **`ifrs.ownership` granted ENTERPRISE
ONLY** (the business/ownership family — the phase doc §4's own letter: combinations ·
SBP · DB plans · actuarial · hyperinflation · NCI; the declared neutral zero on BOTH
starter AND business — the 066 measurement family's business grant does NOT extend
here, each pack's tiers bind alone) and **`ifrs.structured_reporting` granted ENTERPRISE
ONLY** (the XBRL family — the taxonomy mapping + the tagged-fact validation/export
surface; the 0266 key-shape correction: the 0265 hyphen renamed at the W-315 full
sweep — the entitlements floor admits underscore segments only, the FOURTH F1
instance, the 0232 prayer-hints precedent verbatim). Both underscore-segment keys (the F1/0006 key-shape floor re-pinned at the
FIRST authoring — the 0232 correction class never re-hits). The closed catalog's
dependency edges (`feature-catalog.ts`, the same-increment registration — the W-73/W-97
law): `ifrs.ownership` → [] (the whole family rides the STANDING registers — the 034
consolidation machinery, the 066 goodwill register, the 029/046 payroll EOS feed; never
a feature adjacency) · `ifrs.structured_reporting` → [] (the XBRL layer rides the
EXISTING statement engine + the 054 export wizard surface, the SAF-T precedent — never a
second export surface). **THE SEPARATE-AUTHORIZATION POSTURE (disclosed):** the NINE
`ifrs.*` permission keys (matrix §3.43 — with the SoD split
`ifrs.combinations.approve` OWNER ONLY: the approver never the author class, the
D-05/D-12 law) gate the console ACTS and are NOT entitlement flags; the flags gate the
family SURFACES (the same tenant-plane accountant-work law + the no-public-surface law
of the 066 pack — both floors stand together). The FIVE 067 disclosure report
contracts' read plane rides the STANDING `ifrs.disclosures` flag + the 066
`ifrs.disclosures.read` key (no new read key this family — D-14's own letter).

| key | Feature | Phase | Entitlement gate |
|-----|---------|-------|------------------|
| `ifrs.ownership` | The IFRS Advanced Compliance II business/ownership family — the IFRS 3 combinations (the acquisition register with the SoD approval floor + the append-only PPA worksheet with the D-05 source-evidence law on every fair value + the G-85 posting engine landing the goodwill in the 066 register [D-07] + the acquisition-time consolidation entry [D-10, additive] + the contingent consideration with the IFRS 3.32 equity-class-never-remeasured law + the BR-114 complete-allocation gate) · the IFRS 2 share-based payments (the equity-settled/cash-settled plans with the sourced grant-date fair value + the vesting-condition tracking over the 068 interface with the MANUAL fallback [D-06] + the forfeiture reversal of the unvested schedule + the cash-settled remeasurement, the G-86 shape) · the IAS 19 defined-benefit family (the plan register with the benefit formula + the net-DB-liability computation — service + net interest in P&L, remeasurements in the equity reserve, the G-87 shape + the read-only payroll EOS reconciliation [D-16, the feed never a duplication] + the versioned sourced actuarial assumptions with the append-only run history + the ±shift sensitivity disclosure) · the IAS 29 hyperinflation mode (the designation-gated index series register with the NOT-NULL official evidence [D-08/BR-115 — no tenant flagged by guesswork, ever] + the bounded restatement runs + the net-monetary gain/loss posting, the G-88 shape) · the IFRS 10/IFRS 3 NCI presentation (the additive ownership register on the 034 group entities + the NCI share of profit and equity in the consolidated statements + the partial-goodwill allocation consistent with the 066 register, the INV-026 reconciliation reuse — cited, never re-numbered) | 067 | enterprise only |
| `ifrs.structured_reporting` | The XBRL structured-reporting family — the taxonomy mapping layer over the shipped statement engine (the statement line → taxonomy concept register) + the tagged-fact generation + the validation report (unmapped/failing facts block the export with typed errors, D-09/BR-116 — never a silent partial instance) + the export act through the 054 export-wizard surface (`ifrs.xbrl.export` — the SAF-T precedent, never a second export surface) | 067 | enterprise only |

### PHASE-068 pack (W-319 — Accrual Engine, Revenue Recognition & Recurring Commerce; migration 0270 §2)

The THREE family flags — seeded as migration 0270 §2 (the data-only grants block, the
0215/0228/0231/0234/0239/0253/0265 pattern verbatim): **`accounting.accrual_engine` ·
`sales.recurring_billing` · `sales.subscriptions_depth` — ALL THREE BUSINESS + ENTERPRISE
(STARTER the declared neutral zero — the tier-4 precedent, the phase doc §4's own letter).**
ALL underscore segments (the F1/0006 key-shape floor pinned at the FIRST authoring — the
0232/0266 correction class never re-hit: the phase doc §4's own hyphenated spellings
[accrual-engine · recurring-billing · subscriptions-depth] are the authored-plan artifact
the F1 law corrects, never shipped). The closed catalog's dependency edges
(`feature-catalog.ts`, the same-increment registration — the W-73/W-97 law): all three → []
(the whole family rides the STANDING registers — the shipped `recurring_journals` backbone,
the `contract_invoices` idempotency pattern, the service-contract cluster, the posting
engine; never a feature adjacency). **THE SEPARATE-AUTHORIZATION POSTURE (disclosed):** the
NINE `accounting.*`/`sales.*` permission keys (matrix §3.44 — with NO SoD split key this
family: the posting rides the standing accounting keys, D-04) gate the console ACTS and are
NOT entitlement flags; the flags gate the family SURFACES (the same tenant-plane law + the
no-public-surface law of the 066/067 packs — both floors stand together). The registers are
server-side console planes — NO mobile surface this phase (mobile i18n 371 UNCHANGED, the
CR-36 g N/A-recorded row #49 at the W-331 gates wave).

| key | Feature | Phase | Entitlement gate |
|-----|---------|-------|------------------|
| `accounting.accrual_engine` | The accrual/deferral engine family — the multi-consumer periodic-allocation register (deferred revenue · revenue recognition · prepaid expense · SBP vesting · the grants/provisions time-release, the 066/067 interfaces' writer side [D-14 — their manual fallbacks remain, the same journal shapes]) with the rule ladder (ratably / milestones / deliverables / straight-line units) + the period grid with the partial-unique exactly-once guard (the replayed run the typed rejection BR-117, the concurrent double-fire the graceful skip) + the future-only amendments (the posted grid immutable, D-05) + the deferred-release journals (the G-89 shape) + the recognition schedules with the IFRS-15 five-step operational hooks (the G-92 shape) + the prepaid amortization slices (the G-90 shape) + the `recurring_journals` auto-reversal pair (accrue at close, reverse first day next period, both legs exactly once — BR-119, the G-91 shape) + the close-checklist section | 068 | business + enterprise (starter the declared neutral zero) |
| `sales.recurring_billing` | The recurring document-generation family — the generic recurring sales-invoice templates (customer, lines, cycle, validity — not tied to a service contract) + the append-only idempotent run ledger (one row per (template, period) EVER — the `contract_invoices` precedent generalized, never duplicated) + the customer standing orders (the `blanket_orders` release discipline mirrored: max-commitment caps, the over-release typed rejection, the idempotent per-period generation — the generated sales orders ARE the releases, no eighth register) | 068 | business + enterprise (starter the declared neutral zero) |
| `sales.subscriptions_depth` | The subscription billing-depth family — the metered usage register (the D-07/BR-120 rating floor: rating only against priced plan lines, unrated events queue, never a guess; once rated, never re-rated) + the price escalation clauses (indexed or fixed-step, effective-dated NEW rows — never a price-table edit, the standing OQ-002 discipline) + the renewal repricing (the RENEWED contract-copy flow extended with repricing rules) + the IFRS-15 contract-balance derivation (the contract asset recognized > billed · the contract liability billed > recognized, with the computation stamps — the G-93 shape + the RPO disclosure, the 048 interface contract documented [D-15]) | 068 | business + enterprise (starter the declared neutral zero) |
