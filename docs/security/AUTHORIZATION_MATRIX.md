# Authorization Matrix

> **Status:** STABLE · **Owner:** Security Architecture · **Updated:** 2026-12-21 (PHASE-068 W-319 — §3.44 the accrual engine, revenue recognition & recurring-commerce family's NINE-key seed: the matrix rows + the role-template grants [owner ALL NINE · accountant ALL NINE — no SoD key this family: the posting rides the standing accounting keys · sales the FOUR sales.* manage keys, the matrix namespace precedent · viewer the TWO read keys, the 066 disclosure-read precedent class] + the THREE feature flags accounting.accrual_engine + sales.recurring_billing + sales.subscriptions_depth [ALL business + enterprise, the tier-4 precedent — ALL underscore segments at the FIRST authoring, the 0266 lesson: the phase doc §4's own hyphenated spellings never ship]; the drift 503 → 512 — zero-drift from the first increment, seed = matrix, both sides together) · 2026-12-20 (PHASE-067 W-315 — the key-shape correction: the §3.43 family flag `ifrs.structured-reporting` RENAMED `ifrs.structured_reporting` at migration 0266 [data-only, the 0232 prayer-hints precedent verbatim — the FOURTH F1 instance, caught by the full DB sweep: the entitlements key-shape floor admits underscore segments only]; the NINE permission keys + the role grants UNCHANGED — the drift 503 = 503 holds, hyphens the standing PERMISSION convention; the F1 law binds FEATURE keys only) · 2026-12-19 (PHASE-067 W-302 — §3.43 the IFRS Advanced Compliance II family's NINE-key seed: the matrix rows + the role-template grants [owner ALL NINE · accountant the EIGHT manage keys · viewer none — the read surfaces ride the 066 disclosure key · ifrs.combinations.approve owner-only, the SoD split] + the TWO enterprise-only feature flags ifrs.ownership + ifrs.structured_reporting; the drift 494 → 503 — zero-drift from the first increment, seed = matrix, both sides together) · 2026-12-18 (PHASE-066 W-286 — §3.42 the IFRS Advanced Compliance I family's ELEVEN-key seed: the matrix rows + the role-template grants [owner ALL ELEVEN · accountant the TEN manage/read keys · viewer the disclosures read · ifrs.impairment.approve owner-only, the SoD split] + the TWO feature flags ifrs.measurements [business+enterprise] + ifrs.disclosures [enterprise only]; the drift 494 = 494 — zero-drift from the first increment, seed = matrix, both sides together) · 2026-12-18 (PHASE-065 W-281 — §3.41's ledger closed: the growth route planes documented + the ROUTE_PERMISSIONS tsx recount 1,822 · the drift 483 = 483) · 2026-12-15 (PHASE-063 W-242 — §3.39 the localization family's ledger closed: the five-key seed verified + the three route planes documented + the ROUTE_PERMISSIONS tsx recount 1,769 · the drift 472 = 472) · 2026-11-22 (PHASE-048 W-14 — §3.26 the four projects report contracts on the module keys; the reporting registry 110 → 114, no key/route delta) · 2026-11-19 (PHASE-047 W-6 — §3.25 the four talent report contracts on the module keys; the reporting registry 106 → 110, no key/route delta) · 2026-11-18 (PHASE-047 W-1 — §3.25 the twelve talent keys; catalog 300 → 312, migration 0098 §1; the four template compositions per 0098 §3) · 2026-11-16 (PHASE-046 W-1 — §3.24 the payroll compliance keys; catalog 297 → 300, migration 0092 §1) · 2026-11-16 (PHASE-045 T-16/T-18 — the three hr report contracts documented on their module keys in §3.23; catalog stays 297; the simple-approval decision record DR-045-01 filed) · 2026-11-15 (PHASE-045 T-09 — the employee ↔ user identity bridge's SoD note in §3.23's guarded routes; the phase runs in parallel with the 043-completion review per the owner's directive)

The normative permission catalog: every permission key, its description (EN + AR), the
minimal role template(s) that carry it, its scope, and whether it is approval-separated
(risky). Model: **roles → permissions → scope**, evaluated server-side on every request;
UI visibility is derived and never authoritative (directive §9). Implementation decisions:
[ADR-0005](../architecture/ADR/ADR-0005-multi-tenancy.md),
[ADR-0015](../architecture/ADR/ADR-0015-authentication.md). Enforcement is tested per route
([SECURITY_TEST_PLAN.md](SECURITY_TEST_PLAN.md) §permission-tests) and per seed
([../testing/REGRESSION_STRATEGY.md](../testing/REGRESSION_STRATEGY.md) §docs-drift).

## 1. Naming and model rules

1. Permission keys are `module.resource.action`, all lowercase snake_case, module names
   matching [../architecture/MODULE_BOUNDARIES.md](../architecture/MODULE_BOUNDARIES.md)
   (`accounting`, `sales`, `purchasing`, `inventory`, `partners`, `items`, `treasury`,
   `tax`, `reporting`, `identity`, `tenancy`, `files`, `audit`, `configuration`,
   `industry` (template-engine keys — owned by the `configuration` module), `crm`,
   `manufacturing`, `distribution`, `pos`, `sync`, `platform`, plus the Blueprint v2.0 modules
   `fixed_assets`, `notes`, `installments`, `budgeting`, `payroll`, `consolidation` —
   [../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md) §D/§K).
2. `view` is implied by any higher action on the same resource unless the table says
   otherwise (audit and financial reports have explicit `view` keys because they are often
   granted independently).
3. **Risky** permissions are approval-separated (§4) and always audited.
4. Scope: `tenant` (acts across all branches) or `branch` (acts only within granted
   branches). Branch scoping rules in §5.
5. Permissions live in the global `permissions` table (seeded); tenants cannot invent
   new keys — they compose roles from the catalog ([DATABASE seeds](../database/SEEDS/README.md)).

## 2. Role template definitions

Tenant-editable role templates (a tenant may clone and adjust within limits; risky
permissions cannot be granted to `viewer`-derived templates).

| Role (AR) | Purpose | Permission-set summary | Default scope |
|-----------|---------|------------------------|---------------|
| `owner` (المالك) | Tenant administrator | All tenant permissions incl. role assignment, settings, offboarding; approval limits highest | tenant |
| `accountant` (المحاسب) | Books and close | All `accounting.*`, `tax.*`, partner statements, reports, treasury view + approve, period close; from PHASE-017 also `distribution.settlements.approve` + `sales.commissions.manage`; no user management | tenant |
| `sales` (المبيعات) | Sell and invoice | `sales.*` documents up to approve/post per limits, partner view+create, items view, receipts create; from PHASE-017 also job cards, commission rules/runs, tiers, free-goods rules, and settlement create/count; from PHASE-023 also `sales.commerce.manage` (channel-order staging imports + conflict resolution) | branch |
| `purchasing` (المشتريات) | Buy and pay | `purchasing.*` documents up to approve per limits, partner view+create, items view, payments create | branch |
| `warehouse` (المستودع) | Stock operations | `inventory.*` operational actions (receive, issue, transfer, counts create/approve), items view; van operations from PHASE-017 (`distribution.van_stock.*`, `distribution.routes.manage`); no posting of financial adjustments | branch |
| `cashier` (أمين الصندوق) | POS terminal | POS-scoped subset: `pos.sales.sell`, `pos.shifts.manage`, `pos.receipts.print` + the `sales.pos_session.*` session keys, shift open/close, cash sales create+post via terminal, no approvals, no data exports | branch (terminal) |
| `viewer` (المشاهد) | Read-only | `view`-class permissions across modules the tenant enables; no writes, no approvals | tenant |
| `payroll_officer` (مسؤول الرواتب) | Prepare payroll (PHASE-029) | `payroll.employees` read + manage, `payroll.salary_structures.manage`, `payroll.runs` view + create, `payroll.loans.manage`; no run approve/post by default (three-way SoD, §4); every access audited (sensitivity-critical) | branch |
| `platform_admin` (مدير المنصة) | Platform staff | `platform.*` only; never holds tenant roles; every action audited with `via_platform_admin` | n/a (platform) |

## 3. Permission catalog by module

### 3.1 `accounting` (PHASE-007) <!-- PHASE-053 W-52 (2026-11-30 — the owner's approval dispatch §1a ruling (ب)): the six depth keys appended below; 366 → 380 across §3.1+§3.4 with the 0142 seed, both sides together -->

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `accounting.journal_entries.view` | View journal entries and GL / عرض قيود اليومية ودفتر الأستاذ | viewer, accountant, owner | tenant | no |
| `accounting.journal_entries.create` | Draft manual journals / إنشاء قيود يدوية (مسودة) | accountant, owner | tenant | no |
| `accounting.journal_entries.approve` | Approve drafts for posting / اعتماد القيود للترحيل | accountant, owner | tenant | **yes** |
| `accounting.journal_entries.post` | Post approved entries via the engine / ترحيل القيود المعتمدة | accountant, owner | tenant | **yes** |
| `accounting.journal_entries.reverse` | Reverse posted entries (creates counter-entry) / عكس قيود مرحلة | accountant, owner | tenant | **yes** |
| `accounting.accounts.view` | View chart of accounts / عرض دليل الحسابات | viewer, accountant, owner | tenant | no |
| `accounting.accounts.manage` | Create/modify accounts, map purposes / إدارة الحسابات وربط الأغراض | accountant, owner | tenant | no (purpose mapping is audited) |
| `accounting.accounts.archive` | Archive accounts (blocked if mapped/posted — INV-015) / أرشفة الحسابات | owner | tenant | **yes** |
| `accounting.periods.lock` | Hard-lock fiscal periods / إقفال الفترات المالية | accountant, owner | tenant | **yes** |
| `accounting.periods.soft_close` | Soft-close periods / الإغلاق المؤقت للفترات | accountant, owner | tenant | no |
| `accounting.periods.reopen` | Reopen locked periods with reason (INV-020) / إعادة فتح فترات مقفلة | owner | tenant | **yes** |
| `accounting.periods.post_to_soft_closed` | Post into soft-closed period with reason / الترحيل في فترة مغلقة مؤقتاً | owner | tenant | **yes** |
| `accounting.fiscal_years.manage` | Create fiscal years/periods / إدارة السنوات المالية | accountant, owner | tenant | no |
| `accounting.exchange_rates.manage` | Maintain exchange-rate tables / إدارة أسعار الصرف | accountant, owner | tenant | no (audited) |
| `accounting.cost_centers.manage` | Maintain cost centers / إدارة مراكز التكلفة | accountant, owner | tenant | no |
| `accounting.projects.manage` | Maintain the projects dimension (PHASE-019) / إدارة بُعد المشاريع | accountant, owner | tenant | no (mirrors cost_centers; a CLOSED project rejects new journal-line stamps at the engine) |
| `accounting.opening_balances.create` | Draft opening balances / إعداد الأرصدة الافتتاحية | accountant, owner | tenant | no |
| `accounting.opening_balances.post` | Post opening-balance entry / ترحيل الأرصدة الافتتاحية | owner | tenant | **yes** |
| `accounting.year_end_close.execute` | Generate and post year-end closing entry / تنفيذ إقفال نهاية السنة | owner | tenant | **yes** |
| `accounting.dimensions.manage` | Manage the analytic dimensions — the definitions register, the HOT/BAG kinds, the value registries (A-01, PHASE-053) / إدارة الأبعاد التحليلية: سجل التعريفات وأنواعها وسجلات القيم | accountant, owner | tenant | no (audited configuration — deactivation via the status flag; the INV-038 completeness enforcement is the posting engine's own check at W-53) |
| `accounting.revaluation.run` | Run the FX revaluation — the per-period run register, approval-gated, the auto-reversal pair (A-03/G-68, PHASE-053) / تنفيذ إعادة تقييم العملات: سجل الدورات لكل فترة، بموافقة، مع عكس الفترة التالية | accountant, owner | tenant | **yes** (the run posts through the golden journal rules; G-68's balancing is the fold's own proof; the default-OFF policy preserved — the settings key fail-closed; the legacy `treasury.fx_revaluation.run` key stands untouched for the G-19 minimal surface) |
| `accounting.netting.manage` | Manage the AR/AP netting documents for dual-role partners — the paired applications, the zero-sum (A-09/G-69, PHASE-053) / إدارة مستندات مقاصة الذمم للطرف المزدوج: التطبيقات المزدوجة والمجموع الصفري | accountant, owner | tenant | **yes** (G-69's zero-sum floor at POSTED — the applications sum to zero on both subledgers; the approval gate binds the WorkflowGateway chains) |
| `accounting.intercompany.manage` | Manage the intercompany vouchers and the IC trade links — the paired per-tenant journals, zero cross-tenant writes (A-10/G-70 + R-07, PHASE-053) / إدارة الإيصالات بين الشركات وروابطها: القيود المزدوجة لكل مستأجر وبلا أي كتابة عابرة | accountant, owner | tenant | **yes** (G-70's pairing — mirrored and sign-inverted per-tenant legs through the audited platform-plane reader; ZERO cross-tenant writes is the phase's own hottest red line, the dedicated attack test's substrate) |
| `accounting.segments.view` | View the segment P&L statements and the segment picker on the financial statements (A-06, PHASE-053) / عرض قوائم الأرباح المرحلية ومنتقي القطاعات في القوائم المالية | viewer, accountant, owner | tenant | no (read-only over the dimension engine's own reads — never a parallel computation) |
| `accounting.periods.compare` | The period close/compare plane — the closing checklist console and the one-click period-vs-period comparison (PP-05/PP-09/A-04, PHASE-053) / مستوى الإقفال والمقارنة: وحدة إقفال الفترات ومقارنة الفترة بالفترة بنقرة واحدة | accountant, owner | tenant | no (the checklist drives the period close through the existing period machinery's own laws — INV-020's reopen guard stands; the group orchestration reads through the platform-plane reader, zero cross-tenant writes) |

### 3.2 `sales` (PHASE-012; POS in PHASE-016; job cards + commissions in PHASE-017)

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `sales.quotations.view` / `.create` / `.approve` / `.convert` | Quote lifecycle / دورة عرض السعر | sales, owner | branch | no |
| `sales.orders.view` / `.create` / `.approve` | Sales-order lifecycle / دورة أمر البيع | sales, owner | branch | `.approve` yes |
| `sales.deliveries.view` / `.create` | Delivery notes / إشعارات التسليم | sales, warehouse, owner | branch | no |
| `sales.invoices.view` | View sales invoices / عرض فواتير البيع | sales, accountant, viewer, owner | branch | no |
| `sales.invoices.create` | Create invoices (draft) / إنشاء الفواتير | sales, owner | branch | no |
| `sales.invoices.approve` | Approve invoices for posting / اعتماد الفواتير للترحيل | owner (sales with limits) | branch | **yes** |
| `sales.invoices.post` | Post invoices (assign official numbers) / ترحيل الفواتير | owner (sales with limits) | branch | **yes** |
| `sales.credit_notes.view` / `.create` / `.approve` / `.post` | Credit-note lifecycle / دورة إشعار دائن | sales, accountant, owner | branch | `.approve`/`.post` **yes** |
| `sales.pos_session.open` / `.close` | Open/close POS terminal shift / فتح وإغلاق وردية الصندوق | cashier, owner | branch | no |
| `sales.pos_session.post` | Post POS sales from terminal queue / ترحيل مبيعات نقاط البيع | cashier (terminal-scoped), owner | branch | no (server re-validates) |
| `sales.credit_check.override` | Override credit-limit block / تجاوز حد الائتمان | owner | tenant | **yes** |
| `sales.reps.manage` | Manage sales reps / إدارة مندوبي المبيعات | owner | tenant | no |
| `sales.job_cards.manage` | Workshop job-card lifecycle / إدارة بطاقات العمل | sales, owner | branch | no (posting rides the invoice chain's approve/post keys) |
| `sales.commissions.manage` | Commission rules and runs / إدارة العمولات وتشغيلها | sales, accountant, owner | tenant | no (accrual posting is engine-gated INV-013 + audited; never touches invoices/VAT) |
| `sales.commerce.manage` | Import e-commerce channel orders + resolve import conflicts / استيراد طلبات قنوات التجارة الإلكترونية وحل تعارضات الاستيراد | sales, owner | tenant | no (staging surface only — conflict resolution is an explicit human decision ADR-0012; no posting from the import path) |

### 3.3 `purchasing` (PHASE-011)

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `purchasing.purchase_requests.view` / `.create` / `.approve` | Requisition lifecycle / دورة طلب الشراء | purchasing, owner | branch | `.approve` yes |
| `purchasing.purchase_orders.view` / `.create` / `.approve` | PO lifecycle / دورة أمر الشراء | purchasing, owner | branch | `.approve` yes |
| `purchasing.goods_receipts.view` / `.create` / `.approve` | GRN lifecycle / دورة سند الاستلام | purchasing, warehouse, owner | branch | `.approve` yes |
| `purchasing.supplier_invoices.view` / `.create` | Supplier invoices / فواتير الموردين | purchasing, accountant, owner | branch | no |
| `purchasing.supplier_invoices.approve` / `.post` | Approve/post supplier invoices / اعتماد وترحيل فواتير الموردين | accountant, owner | tenant | **yes** |
| `purchasing.debit_notes.view` / `.create` / `.approve` / `.post` | Debit-note lifecycle / دورة إشعار مدين | purchasing, accountant, owner | branch | `.approve`/`.post` **yes** |
| `purchasing.matching.override` | Override three-way-match tolerance / تجاوز حدود المطابقة الثلاثية | owner | tenant | **yes** |

### 3.4 `treasury` (PHASE-008)

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `treasury.accounts.view` | View cash/bank accounts and balances / عرض الحسابات النقدية والبنكية | accountant, viewer, owner | tenant | no |
| `treasury.accounts.manage` | Open/close cash & bank accounts / إدارة الحسابات النقدية والبنكية | accountant, owner | tenant | no (audited) |
| `sales.receipts.view` / `sales.receipts.create` | Record customer receipts / تسجيل سندات القبض | sales, accountant, owner | branch | no |
| `sales.receipts.approve` | Approve + post receipts (allocation applies) / اعتماد وترحيل سندات القبض | accountant, owner | tenant | **yes** |
| `purchasing.payments.view` / `.create` / `.approve` | Pay suppliers/payees / سندات الصرف | purchasing (create), accountant (approve), owner | branch / tenant | `.approve` **yes** |
| `treasury.expenses.view` / `.create` / `.approve` | Expense claims and approval / المصروفات واعتمادها | all staff (create own), accountant, owner | branch / tenant | `.approve` **yes** |
| `treasury.petty_cash.manage` | Manage petty-cash fund / إدارة الصندوق النقدي الصغير | accountant, owner | branch | no |
| `treasury.transfers.create` | Cash/bank transfers / التحويلات النقدية | accountant, owner | tenant | no |
| `treasury.transfers.approve` | Approve transfers (bank-charge posting follows) / اعتماد التحويلات | owner | tenant | **yes** |
| `treasury.shifts.manage` | Shift floats, closing counts, difference posting / إدارة الورديات | cashier (own shifts), owner | branch | no (differences audited) |
| `treasury.bank_reconciliation.manage` | Import statements, match, lock periods / التسوية البنكية | accountant, owner | tenant | no |
| `treasury.fx_revaluation.run` | Run dated FX revaluation / تنفيذ إعادة تقييم العملات | accountant, owner | tenant | **yes** |
| `treasury.forecasts.manage` | Manage the cash-flow forecasts — the AR/AP aging, recurring, and budget-schedule assembly (A-08, PHASE-053) / إدارة توقعات التدفق النقدي: تجميع أعمار الذمم والقيود المتكررة وجداول الموازنات | accountant, owner | tenant | no (a forecast never posts — the working-document plane; the variance reads are the surface's own aging) |
| `treasury.position.view` | View the daily cash position — the per-account, per-currency drill-down (T-02, PHASE-053) / عرض المركز النقدي اليومي: التفصيل لكل حساب وعملة | viewer, accountant, owner | tenant | no (read-only dashboard over the cash movements + the open items) |
| `treasury.guarantees.manage` | Manage the bank guarantees register — issue/expiry/margin with the expiry alerts (T-03, PHASE-053) / إدارة سجل الضمانات البنكية: الإصدار والانتهاء والهامش مع التنبيهات | accountant, owner | tenant | no (audited register; the expiry sweep is the EIGHTH standing isolate from W-60) |
| `treasury.vaults.manage` | Manage the vault registers and transactions — the multi-currency cash boxes (T-07/T-08, PHASE-053) / إدارة الخزائن وحركاتها: الصناديق متعددة العملات | accountant, owner | tenant | no (the movements ride the cash_movements source widening — never a parallel ledger; INV-019's append-only discipline stands) |
| `treasury.transfers.clearing` | Manage the inter-account transfer netting with the in-transit clearing account (T-06, PHASE-053) / إدارة مقاصة التحويلات بين الحسابات عبر حساب الأموال في الطريق | accountant, owner | tenant | **yes** (the G-12 transfer machinery extended — the clearing leg posts through the ONE engine; the in-transit account a purpose-mapped CoA slot) |
| `treasury.card_reconciliation.manage` | Manage the card/gateway settlement reconciliation surfaces — the batches reconciled to receipts and card charges (T-09/T-10, PHASE-053) / إدارة تسوية البطاقات والبوابات: مطابقة الدفعات مع المقبوضات ومصروفات البطاقات | accountant, owner | tenant | no (the reconciliation surfaces read the split allocments + the statement lines; the live gateway event ingestion stays 056's) |
| `treasury.custody.manage` | Manage the employee custody/advance documents and their settlement against expenses (T-11, PHASE-053) / إدارة مستندات عهد وسلف الموظفين وتسويتها مقابل المصروفات | accountant, owner | tenant | no (the settlement posts through the claims engine; the ceiling law — settled never exceeds issued — is the floor's own) |
| `treasury.employee_spend.manage` | Manage the employee-spend family — travel requests and advances, per-diem policies, mileage rates, corporate cards (L1-07/08/09, PHASE-053) / إدارة إنفاق الموظفين: طلبات السفر وسلفها وسياسات البدلات وأجور الميل وبطاقات الشركة | accountant, owner | tenant | no (the rate registers are audited tenant DATA with documented sources — BR-055: no fabricated rates; the per-diem settlement's variance handling rides the 038 pattern) |

### 3.5 `inventory` (PHASE-010)

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `inventory.stock.view` | Stock on hand, availability / عرض المخزون المتاح | warehouse, sales, purchasing, viewer, owner | branch (visibility rules) | no |
| `inventory.moves.view` | Stock ledger / عرض حركات المخزون | warehouse, accountant, viewer, owner | branch | no |
| `inventory.receipts.create` / `inventory.issues.create` | Manual receipts/issues (docs drive the normal flow) / إدخال وإخراج مخزون | warehouse, owner | branch | no |
| `inventory.transfers.view` / `.create` / `.approve` | Warehouse transfers incl. in-transit / تحويلات المخزون | warehouse, owner | branch | `.approve` yes (in-transit receipt) |
| `inventory.counts.view` / `.create` / `.approve` | Stock counts and variance review / جرد المخزون | warehouse, owner | branch | `.approve` yes |
| `inventory.counts.post` | Post count variance adjustment (shrinkage/appreciation) / ترحيل فروقات الجرد | owner (warehouse with limits) | branch | **yes** |
| `inventory.adjustments.create` / `.post` | Direct stock adjustments / تسويات المخزون | warehouse (create), owner (post) | branch | `.post` **yes** |
| `inventory.warehouses.manage` | Warehouses, settings / إدارة المستودعات | owner | tenant | no |
| `inventory.items.method_switch` | Switch item valuation method (dated revaluation — INV-017) / تغيير طريقة التقييم | owner | tenant | **yes** |
| `inventory.tracking.manage` | Batches/serials/IMEI registration / إدارة التتبع | warehouse, owner | branch | no |

### 3.6 `partners` & `items` (PHASE-006; vehicle registry in PHASE-017)

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `partners.view` | View partners / عرض جهات التعامل | all tenant roles | tenant | no |
| `partners.create` / `.update` / `.archive` | Maintain partner master / إدارة بيانات جهات التعامل | sales, purchasing, accountant, owner | tenant | no |
| `partners.credit_terms.manage` | Credit terms and limits per partner / إدارة شروط وحدود الائتمان | accountant, owner | tenant | no (audited) |
| `partners.statements.view` | Partner statements / كشوف الحسابات | sales, purchasing, accountant, owner | tenant | no |
| `partners.vehicles.manage` | Customer vehicle registry / سجل مركبات العملاء | owner | tenant | no (archive-only lifecycle; service history is read-only) |
| `items.view` | View items, prices, UoM / عرض الأصناف والأسعار | all tenant roles | tenant | no |
| `items.create` / `.update` / `.archive` | Maintain item master / إدارة بيانات الأصناف | warehouse, owner (sales for prices) | tenant | no |
| `items.price_lists.manage` | Price lists and discounts / إدارة قوائم الأسعار والخصومات | owner (sales with limits) | tenant | no (audited) |
| `items.import.run` | Bulk import (partners/items) with preview / استيراد جماعي | accountant, owner | tenant | no (preview-gated) |

### 3.7 `tax` (PHASE-009; e-invoicing PHASE-023) <!-- PHASE-054 W-67 (2026-12-02 — the launch dispatch §1a; CR-24): the FOURTEEN compliance keys appended below (the honest count — the phase doc §4's eleven families carry the matrix conventions' view/run + view/file + view/manage splits to fourteen); 380 → 394 across §3.7 with the 0152 seed, both sides together -->

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `tax.codes.manage` | Tenant tax codes / إدارة رموز الضريبة | accountant, owner | tenant | no (audited) |
| `tax.registrations.manage` | VAT registrations per jurisdiction / إدارة التسجيل الضريبي | owner | tenant | **yes** |
| `tax.returns.view` / `.prepare` | VAT return data and drafts / بيانات الإقرار الضريبي | accountant, owner | tenant | no |
| `tax.returns.mark_filed` | Mark return as filed by the human accountant / تعليم الإقرار كمُقدَّم | owner | tenant | **yes** (audited; platform never files) |
| `tax.einvoicing.manage` | Enroll devices/certificates, monitor submissions / إدارة الفوترة الإلكترونية | owner | tenant | **yes** (certificate handling per [SECRETS_MANAGEMENT.md](SECRETS_MANAGEMENT.md) §6) |
| `tax.einvoicing.devices.manage` | Manage ZATCA EIAS devices and view their chain status (PHASE-037 — registration stays the NOT_REGISTERED placeholder until PHASE-054) / إدارة أجهزة الفوترة الإلكترونية وعرض حالة السلسلة | accountant, owner | tenant | no (audited; registration writes are Phase-2) |
| `tax.provisions.view` / `.run` | CIT provision runs — the jurisdiction profiles with the rate-honesty floor (the worksheet mode refusing to post an unverified profile), G-71's balanced accrual journals (PHASE-054 X-01) / دورات احتياطي ضريبة أرباح الشركات: الملفات ووضع ورقة العمل قبل التحقق | `.view` accountant, owner; `.run` owner | tenant | `.run` **yes** (G-71 journal; audited) |
| `tax.declarations.view` / `.file` | The non-VAT declarations (CIT/ZAKAT/WHT/EXCISE/STAMP) with the filing workflow and INV-039's immutability once filed (PHASE-054 X-06/X-07) / الإقرارات غير المتعلقة بالقيمة المضافة ودورة إيداعها | `.view` accountant, owner; `.file` owner | tenant | `.file` **yes** (audited; the platform records, humans file) |
| `tax.withholding.manage` | The WHT rules and certificates — the rule-matched deduction at posting, G-72's payable balance (PHASE-054 X-03) / قواعد الاستقطاع وشهاداته | accountant, owner | tenant | no (audited) |
| `tax.excise.manage` | The excise positions register feeding the excise declarations (PHASE-054 X-04) / مراكز الضريبة الانتقائية | accountant, owner | tenant | no |
| `tax.stamp.manage` | The stamp duty registers feeding the stamp declarations (PHASE-054 X-05) / سجلات رسوم الدمغة | accountant, owner | tenant | no |
| `tax.calendar.view` / `.manage` | The tax calendar and the obligation tracker — the upcoming dues and the completion states (PHASE-054 X-11/G-08) / تقويم الضرائب ومتتبع الالتزامات | `.view` accountant, owner; `.manage` accountant, owner | tenant | no |
| `tax.audit_file.export` | The SAF-T-style audit file export wizard (PHASE-054 X-12) / معالج تصدير ملف التدقيق | accountant, owner | tenant | no (audited export) |
| `tax.transfer_pricing.view` | The transfer-pricing disclosure extracts — the related-party transaction extracts (PHASE-054 X-13) / مستخرجات تسعير التحويل | accountant, owner | tenant | no |
| `tax.zatca.manage` | The ZATCA Phase-2 CSID certificates — the EIAS enrollment/renewal/status lifecycle (PHASE-054 X-08) / شهادات CSID ودورة حياتها | owner | tenant | **yes** (certificate handling per [SECRETS_MANAGEMENT.md](SECRETS_MANAGEMENT.md) §6) |
| `tax.zatca.submit` | Submit the standard invoices on the ZATCA clearance/reporting pipeline — the rejection triage and resubmission (PHASE-054 X-08) / إرسال الفواتير عبر مسار المخالصة والإبلاغ | owner | tenant | **yes** (authority-facing; audited) |
| `tax.eta.manage` | The Egypt ETA adapter surface — the documented stub refusing live submission until verification (PHASE-054 X-09, DR-003) / واجهة هيئة الضرائب المصرية | owner | tenant | **yes** (certificate handling; the GATE discipline) |

### 3.8 `reporting`, `files`, `audit`, `configuration`, `industry`, `sync`, `crm`, `manufacturing`, `distribution`, `pos` (PHASE-016; distribution in PHASE-017; manufacturing keys completed in PHASE-018)

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `reporting.reports.run` | Run reports incl. drill-down / تشغيل التقارير | viewer, accountant, owner | tenant | no |
| `reporting.reports.export` | Export PDF/XLSX/CSV (audited, signed URL) / تصدير التقارير | accountant, owner | tenant | no (audited) |
| `reporting.templates.manage` | Print templates AR/EN / إدارة قوالب الطباعة | owner | tenant | no |
| `reporting.schedules.manage` | Scheduled reports / التقارير المجدولة | owner | tenant | no |
| `reports.financial.tb.read` / `reports.financial.gl.read` / `reports.financial.is.read` / `reports.financial.bs.read` / `reports.financial.cf.read` | Financial statement reports (PHASE-013) / تقارير القوائم المالية | viewer, accountant, owner | tenant | no |
| `reports.financial.close.read` | Fiscal close pack (archive class) / حزمة إقفال الفترة | accountant, owner | tenant | no |
| `reports.accounting.cost-centers.read` | Cost center analysis / تحليل مراكز التكلفة | viewer, accountant, owner | tenant | no |
| `reports.ar.aging.read` / `reports.ap.aging.read` / `reports.ar-alloc.read` | AR/AP aging + allocations reports / تقارير أعمار الذمم والتخصيصات | viewer, accountant, owner | tenant | no |
| `reports.sales.by-item.read` / `reports.sales.by-customer.read` / `reports.sales.by-rep.read` / `reports.sales.by-paymethod.read` / `reports.sales.pipeline.read` / `reports.sales.by-branch.read` / `reports.sales.profitability.read` | Sales analysis reports (PHASE-013) / تقارير تحليل المبيعات | viewer, accountant, owner | tenant | no |
| `reports.purchasing.by-supplier.read` / `reports.purchasing.by-item.read` / `reports.purchasing.grni.read` / `reports.purchasing.matching.read` | Purchasing analysis reports / تقارير تحليل المشتريات | viewer, accountant, owner | tenant | no |
| `reports.treasury.fx.read` | FX differences report / تقرير فروق العملات | viewer, accountant, owner | tenant | no |
| `reports.tax.vat-return.read` / `reports.tax.summary.read` | VAT return v2 + treatment summary / الإقرار الضريبي والملخص | viewer, accountant, owner | tenant | no |
| `files.upload` / `files.view` | Attach and view documents / إرفاق وعرض الملفات | all tenant roles | branch/tenant | no |
| `files.manage` | Delete attachments (tombstone) / إدارة المرفقات | owner | tenant | no (audited) |
| `audit.view` | Read tenant audit trail / عرض سجل التدقيق | owner, accountant | tenant | no |
| `audit.export` | Export audit trail (audited) / تصدير سجل التدقيق | owner | tenant | no (audited) |
| `configuration.templates.apply` | Apply/switch industry template / تطبيق قالب الصناعة | owner | tenant | **yes** |
| `configuration.settings.manage` | Tenant settings, numbering, feature config / إعدادات المستأجر | owner | tenant | no |
| `configuration.custom_fields.read` | View custom-field definitions, picklists, form layouts (PHASE-036) / عرض الحقول المخصصة | accountant, owner | tenant | no |
| `configuration.custom_fields.manage` | Create/update/archive custom fields + picklists (PHASE-036) / إدارة الحقول المخصصة | owner | tenant | no (audited; values ride the owning entity's permission) |
| `configuration.form_layouts.manage` | Design per-entity form layouts + role overrides, BR-059 native protection (PHASE-036) / تصميم تخطيطات النماذج | owner | tenant | no (BR-059 guards mandatory native fields) |
| `industry.templates.manage` | Manage industry templates & registry reads / إدارة قوالب الصناعة | owner | tenant | no |
| `industry.templates.switch` | Switch/extend industry template (additive-only BR-038) / تبديل القالب (إضافي فقط) | owner | tenant | **yes** |
| `industry.terminology.manage` | Manage bilingual terminology overrides / إدارة المصطلحات ثنائية اللغة | owner | tenant | no |
| `sync.devices.register` / `sync.devices.revoke` | Register/revoke offline devices / تسجيل وإلغاء الأجهزة | owner (register delegated to device enrollment) | tenant | `revoke` **yes** (kills device data flow) |
| `sync.settings.manage` | Sync policies per entity / إعدادات المزامنة | owner | tenant | no |
| `crm.leads.manage` / `crm.tasks.manage` / `crm.activities.manage` | CRM basics (PHASE-019) / إدارة علاقات العملاء | sales, owner | branch | no |
| `crm.contracts.manage` / `crm.service_orders.manage` | Service contracts & orders / العقود وأوامر الخدمة | owner | tenant | no |
| `crm.contracts.bill` | Run recurring billing runs (PHASE-019) / تشغيل دورات الفوترة الدورية | owner, accountant | tenant | no (the run creates DRAFT/PENDING_APPROVAL invoices only — never auto-posts; posting is the ordinary approve+post chain, BR-034 SoD) |
| `manufacturing.boms.manage` | BOM maintenance / إدارة قوائم المواد | owner | tenant | no |
| `manufacturing.production_orders.view` / `.create` / `.approve` / `.post` | Production lifecycle (PHASE-018) / دورة أوامر الإنتاج | warehouse (create), owner | branch | `.approve`/`.post` **yes** |
| `manufacturing.qc.manage` | QC inspections and dispositions / إدارة فحوص الجودة | warehouse, owner | tenant | no (releasing quarantine has no journal; the qc_scrap stock issue rides the post keys) |
| `manufacturing.genealogy.read` | Batch genealogy reads / قراءة شجرة الدفعات | viewer, accountant, owner | tenant | no (read-only recall analytics — never mutates posted documents) |
| `manufacturing.costing.read` | Production costing reads / قراءة تكاليف الإنتاج | viewer, accountant, owner | tenant | no (WIP reconciliation + production-cost report) |
| `distribution.routes.manage` / `distribution.van_stock.view` | Van-sales operations (PHASE-017) / المبيعات الميدانية | sales, warehouse, owner | branch | no |
| `distribution.van_stock.manage` | Van load-out/unload operations / عمليات تحميل وتنزيل سيارات التوزيع | warehouse, owner | branch | no (stock moves ride the inventory transfer approvals) |
| `distribution.settlements.manage` | Create/count rep settlements / إدارة تسويات المناديب | sales, owner | branch | no (posting gated on the approve key / tolerance policy) |
| `distribution.settlements.approve` | Rep settlement approval / اعتماد تسويات المناديب | accountant, owner | tenant | **yes** |
| `distribution.tiers.manage` | Customer price tiers / إدارة فئات العملاء | sales, owner | tenant | no (BR-003 resolution is service-enforced; audited) |
| `distribution.free_goods.manage` | Free-goods promotion rules / إدارة قواعد السلع المجانية | sales, owner | tenant | no (rule engine never posts — the invoice path owns stock/COGS) |
| `pos.terminals.manage` | Register/activate terminals + enroll devices / إدارة أجهزة نقاط البيع | owner | tenant | no (audited) |
| `pos.sales.sell` | Counter sales + returns + tenders / البيع على الطرفية | cashier, owner | branch (terminal) | no (server re-validates stock/price/period) |
| `pos.shifts.manage` | Open/close terminal shifts / إدارة ورديات الطرفية | cashier, owner | branch (terminal) | no (BR-021 variance approval is the supervisor gate) |
| `pos.receipts.print` | Print/reprint 80/58 mm receipts / طباعة الإيصالات | cashier, owner | branch | no |

POS note (PHASE-016): the `pos.*` keys above are seeded by migration
`0024_pos_core.sql`; the POS shift endpoints reuse the `sales.pos_session.open` /
`.close` keys and the sync push path enforces `sales.pos_session.post` (§3.2) — both
sets are live on `pos` module routes. Device enrollment additionally requires
`sync.devices.register` / `.revoke` (rows above); revocation rejects pushes with
`DEVICE_REVOKED` before any command executes.

Distribution note (PHASE-017): the §3.8 `distribution.*` keys split across two seeds —
`distribution.routes.manage`, `distribution.van_stock.view`, and
`distribution.settlements.approve` arrive with the `0004` base seed (the phase's §3
prerequisites), while `distribution.settlements.manage`, `distribution.tiers.manage`,
`distribution.free_goods.manage`, and `distribution.van_stock.manage` are seeded by
migration `0025_automotive_distribution.sql` together with `sales.job_cards.manage`,
`sales.commissions.manage` (§3.2), and `partners.vehicles.manage` (§3.6) — the drift
checker reads the union (0004 + 0024 + 0025). Settlement approval is creator ≠
approver by default (BR-034); the `settlements.approve` key sits **only** on
`POST /distribution/settlements/:id/approve`.

Manufacturing note (PHASE-018): the §3.8 `manufacturing.*` family splits the same way —
`manufacturing.boms.manage` and the four `manufacturing.production_orders.*` suffix keys
sit on the pre-018 rows above (they predate the phase), while
`manufacturing.qc.manage`, `manufacturing.genealogy.read`, and
`manufacturing.costing.read` are seeded by migration `0026_manufacturing.sql`; the drift
checker reads the union (0004 + 0024 + 0025 + 0026). The RISKY pair stays
`.approve`/`.post` (release/start/cancel vs the posting surface); releasing a
quarantined FG batch has no journal, and the qc_scrap stock issue rides the post keys.
PHASE-042 extends the family again: the seven manufacturing-execution keys live in §3.20
(migrations 0065/0066 — the drift union grows to 279).

CRM note (PHASE-019): the `crm.*` family splits the same way — the five base keys
(`crm.leads.manage`, `crm.tasks.manage`, `crm.activities.manage`,
`crm.contracts.manage`, `crm.service_orders.manage`) sit on the `0004` base seed (the
phase's §3 prerequisites, re-asserted idempotently by 0027), while `crm.contracts.bill`
arrives with migration `0027_crm_projects.sql` together with
`accounting.projects.manage` (§3.1 — mirrors cost_centers; the drift checker reads the
union 0004 + 0024 + 0025 + 0026 + 0027). The billing key sits **only** on the
crm/billing-runs routes; the run's POLICY_ACTOR drafts can never self-approve (BR-034),
and a CLOSED project rejects new journal-line stamps at the engine (typed
PROJECT_CLOSED) — the key never bypasses either.

Sync credential-exchange note (PHASE-020 → PHASE-021, DR-P21-01): the device
credential plane has two **PUBLIC** (pre-auth) routes that carry no permission key by
design — the credential in the request body IS the authentication (the login pattern;
route-permissions `PUBLIC_ROUTES`): `POST /api/v1/devices/:id/refresh` (the rotating
refresh-token exchange, 020) and `POST /api/v1/devices/:id/enroll` (the one-time
enrollment-secret bootstrap, 021 — the sha256 proof clears `devices.device_key_hash`
on success and mints the first refresh token). Both derive their tenant scope from the
device row (device → user → ACTIVE membership, definer projection), never from a
session, and both fail with the same typed `DEVICE_REFRESH_INVALID` for wrong/expired
credentials (no existence leak). Revoked devices get `DEVICE_REVOKED` — the
`sync.devices.revoke` kill switch above stays authoritative; the exchanges can never
mint around it.

### 3.9 `identity` & `tenancy` (tenant-admin plane)

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `identity.users.invite` / `.view` / `.manage` | User lifecycle / إدارة المستخدمين | owner | tenant | `manage` (deactivate) yes |
| `identity.roles.assign` | Assign roles/memberships / تعيين الأدوار | owner | tenant | **yes** |
| `identity.mfa.manage` | Manage own MFA / إدارة المصادقة الثنائية | every user (self) | self | no |
| `identity.mfa.admin_reset` | Reset another user's MFA / إعادة تعيين مصادقة مستخدم | owner | tenant | **yes** (audited) |
| `identity.sessions.revoke` | Revoke user sessions / إنهاء الجلسات | owner (self always) | tenant | **yes** |
| `identity.devices.manage` | Manage device registrations / إدارة تسجيل الأجهزة | owner | tenant | no |
| `tenancy.settings.manage` | Tenant profile, branding / إعدادات المستأجر | owner | tenant | no |
| `tenancy.ip_allowlist.manage` | Manage the tenant session-plane IP allowlist — the exact-match law (empty = allow-all, never CIDR); its own key because a mistyped list locks the tenant out (PHASE-059 W-168/D-19) / إدارة قائمة عناوين IP لجلسات المستأجر — قانون التطابق التام والقائمة الفارغة تسمح بالكل | owner | tenant | **yes** (audited; the lockout plane — EDGE_SECURITY §3's recovery path) |
| `tenancy.branches.manage` | Branches & warehouses registry / إدارة الفروع | owner | tenant | no |
| `tenancy.subscription.manage` | Plan, billing, invoices of subscription / إدارة الاشتراك | owner | tenant | no |
| `tenancy.export.request` | Request full tenant export (offboarding) / طلب تصدير بيانات المستأجر | owner | tenant | **yes** (audited, rate-limited) |
| `tenancy.offboarding.execute` | Initiate offboarding purge / بدء حذف بيانات المستأجر | owner | tenant | **yes** (approval flow) |

### 3.10 `platform` (platform staff only — never assignable by tenants)

| Permission | Description EN / AR | Roles | Scope | Risky |
|------------|---------------------|-------|-------|-------|
| `platform.tenants.view` | Search/inspect tenants / عرض المستأجرين | platform_admin | platform | no (audited) |
| `platform.tenants.suspend` | Suspend a tenant (sessions die, sync stops) / تعليق المستأجر | platform_admin | platform | **yes** (approval flow) |
| `platform.tenants.restore` | Restore suspended tenant / إعادة تنشيط المستأجر | platform_admin | platform | no |
| `platform.tenants.offboard` | Execute offboarding purge after export / تنفيذ حذف بيانات المستأجر | platform_admin | platform | **yes** (two-person) |
| `platform.entitlements.manage` | Grant/change entitlements / إدارة الاستحقاقات | platform_admin | platform | no (audited) |
| `platform.subscriptions.manage` | Plans, billing overrides / إدارة الاشتراكات | platform_admin | platform | no (audited) |
| `platform.plans.manage` | Define plans/features / إدارة الخطط | platform_admin | platform | no |
| `platform.support.access` | Open time-boxed support session into tenant / فتح جلسة دعم محدودة المدة | platform_admin | platform | **yes** (§7) |
| `platform.audit.view` | Cross-tenant platform audit review / مراجعة تدقيق المنصة | platform_admin | platform | no |
| `platform.reporting.read` | Report runs history (tenant plane) / سجل تشغيل التقارير | platform_admin | platform | no |

### 3.11 `fixed_assets` (PHASE-026)

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `fixed_assets.categories.manage` | Maintain asset categories and their purpose mappings (BR-041) / إدارة فئات الأصول وربط الأغراض | accountant, owner | tenant | no (purpose mapping audited) |
| `fixed_assets.assets.view` | View the asset register / عرض سجل الأصول الثابتة | viewer, accountant, owner | branch | no |
| `fixed_assets.assets.create` | Acquire/capitalize assets (G-21) / إدخال ورسملة الأصول | accountant, owner | branch | no |
| `fixed_assets.assets.manage` | Maintain assets (custodian, branch, status) / إدارة بيانات الأصول (العهدة، الفرع، الحالة) | accountant, owner | branch | no (audited) |
| `fixed_assets.depreciation_runs.view` | View depreciation runs / عرض تشغيلات الإهلاك | viewer, accountant, owner | tenant | no |
| `fixed_assets.depreciation_runs.run` | Execute the monthly depreciation run (G-22, BR-042) / تنفيذ تشغيل الإهلاك الشهري | accountant, owner | tenant | no (run = one journal, posts only after review) |
| `fixed_assets.depreciation_runs.post` | Post a depreciation run via the engine / ترحيل الإهلاك عبر محرك القيود | accountant, owner | tenant | **yes** |
| `fixed_assets.revaluations.create` | Draft an asset revaluation (BR-044) / إعداد إعادة تقييم الأصول | accountant, owner | tenant | no (audited) |
| `fixed_assets.revaluations.post` | Post the revaluation delta to `REVALUATION_RESERVE` / ترحيل إعادة التقييم | owner | tenant | **yes** |
| `fixed_assets.disposals.create` | Draft a disposal — sale/scrap (G-23) / إعداد استبعاد الأصول (بيع/كشط) | accountant, owner | branch | no |
| `fixed_assets.disposals.approve` | Approve a disposal / اعتماد استبعاد الأصول | owner | branch | **yes** |
| `fixed_assets.disposals.post` | Post the disposal journal (gain/loss per G-23) / ترحيل استبعاد الأصول | accountant, owner | branch | **yes** |
| `fixed_assets.reports.view` | View/run fixed-asset report keys ([../reporting/REPORT_CATALOG.md](../reporting/REPORT_CATALOG.md) §9) / تشغيل تقارير الأصول الثابتة | viewer, accountant, owner | tenant | no |

### 3.12 `notes` & `installments` (PHASE-027)

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `notes.notes.view` | View cheques & promissory notes in custody / عرض الشيكات والأوراق التجارية | viewer, accountant, sales, purchasing, owner | tenant | no |
| `notes.notes.create` | Record a received/issued note (G-24/G-27) / تسجيل شيك أو ورقة تجارية | sales, purchasing, accountant, owner | tenant | no |
| `notes.notes.endorse` | Endorse out — custody moves, no journal (BR-047) / تظهير الشيك (انتقال العهدة دون قيد) | accountant, owner | tenant | no (audited) |
| `notes.notes.deposit` | Deposit a note at the bank / إيداع الشيك لدى البنك | accountant, owner | tenant | no |
| `notes.notes.record_dishonor` | Record dishonor — restores the open item exactly (G-26, BR-046) / تسجيل ارتداد الشيك (إعادة فتح الذمة) | accountant, owner | tenant | **yes** |
| `notes.notes.discount` | Discount a note at the bank (posts `NOTES_DISCOUNT_EXPENSE`) / خصم الورقة التجارية لدى البنك | accountant, owner | tenant | **yes** |
| `notes.notes.return` | Hand a note back pre-resolution — restores the open item exactly, no bounce reason/fee / إعادة الورقة قبل التحصيل (إعادة فتح الذمة دون سبب ارتداد أو رسوم) | accountant, owner | tenant | **yes** |
| `installments.plans.view` | View installment plans and schedules / عرض خطط الأقساط | sales, accountant, viewer, owner | branch | no |
| `installments.plans.manage` | Create/activate installment plans (BR-048) / إدارة خطط الأقساط | sales, owner | branch | no |
| `installments.lines.waive` | Waive an installment line (approval-gated) / إعفاء قسط (معتمد) | owner | branch | **yes** |

Installment **collections** are ordinary sales receipts allocated to installment lines —
they reuse the existing `sales.receipts.view` / `.create` / `.approve` keys (§3.4) under
the money-in ownership rule; no new receipt keys are introduced
([../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md) §K).

### 3.13 `budgeting` (PHASE-028)

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `budgeting.budgets.view` | View budgets and variance / عرض الموازنات والانحرافات | viewer, accountant, owner | tenant | no |
| `budgeting.budgets.create` | Draft budget versions (BR-050) / إعداد الموازنات (نسخ معتمدة) | accountant, owner | tenant | no |
| `budgeting.budgets.approve` | Approve a budget version / اعتماد الموازنة | owner | tenant | **yes** (SoD-guarded: creator ≠ approver) |
| `budgeting.budgets.activate` | Activate a budget (advisory controls — BR-051) / تفعيل الموازنة (رقابة استشارية) | owner | tenant | no (audited) |
| `budgeting.reports.view` | View/run budgeting report keys ([../reporting/REPORT_CATALOG.md](../reporting/REPORT_CATALOG.md) §9) / تشغيل تقارير الموازنات | viewer, accountant, owner | tenant | no |

### 3.14 `payroll` (PHASE-029)

Payroll data is **sensitivity-critical**: every access is audited, reads of
`payroll.employees.*` are role-restricted (not granted to `viewer`-derived templates by
default), and runs keep the three-way SoD split — create ≠ approve ≠ post.

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `payroll.employees.view` | View employees (sensitivity-critical) / عرض بيانات الموظفين (حساسية عالية) | payroll_officer, owner | branch | no (audited; role-restricted) |
| `payroll.employees.manage` | Maintain the employee master (bank fields, contract, salary) / إدارة بيانات الموظفين | payroll_officer, owner | branch | no (audited; role-restricted) |
| `payroll.salary_structures.manage` | Maintain salary structures and components (BR-052) / إدارة هياكل الرواتب ومكوناتها | payroll_officer, owner | tenant | no (audited) |
| `payroll.runs.view` | View payroll runs / عرض تشغيلات الرواتب | payroll_officer, accountant, owner | branch | no |
| `payroll.runs.create` | Create a monthly run draft (G-29) / إنشاء تشغيل رواتب (مسودة) | payroll_officer, owner | branch | no |
| `payroll.runs.approve` | Approve a run for posting / اعتماد الرواتب للترحيل | owner | tenant | **yes** |
| `payroll.runs.post` | Post the run's journals via the engine / ترحيل الرواتب عبر محرك القيود | accountant, owner | tenant | **yes** |
| `payroll.loans.manage` | Manage employee loans and deductions (cap BR-054) / إدارة سلف الموظفين | payroll_officer, owner | branch | no (audited) |
| `payroll.reports.view` | View/run payroll report keys ([../reporting/REPORT_CATALOG.md](../reporting/REPORT_CATALOG.md) §9) / تشغيل تقارير الرواتب | payroll_officer, accountant, owner | tenant | no (audited — `payroll.register` carries employee-level lines) |

### 3.15 `consolidation` (PHASE-034)

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `consolidation.groups.manage` | Maintain groups and member entities (ownership %, include-from) / إدارة مجموعات التوحيد والشركات التابعة | owner | tenant | no (audited) |
| `consolidation.eliminations.create` | Draft elimination entries / إعداد قيود الاستبعاد | accountant, owner | tenant | no |
| `consolidation.eliminations.post` | Post eliminations to the consolidation books (G-32) / ترحيل قيود الاستبعاد (دفاتر التوحيد) | owner | tenant | **yes** |
| `consolidation.runs.execute` | Execute a consolidation run — read-only over member books, zero cross-tenant writes (ADR-0018, INV-026) / تنفيذ التوحيد (قراءة فقط) | accountant, owner | tenant | no (audited) |
| `consolidation.reports.view` | View/run consolidated statement keys ([../reporting/REPORT_CATALOG.md](../reporting/REPORT_CATALOG.md) §10) / تشغيل التقارير الموحدة | viewer, accountant, owner | tenant | no |

### 3.16 `purchasing` sourcing & supplier collaboration (PHASE-038)

The negotiation loop in front of the purchase order (H-11): RFQ rounds,
quotes, the award matrix, blanket agreements, supplier scorecards, CAPEX,
advances/discounts, tender intake. The supplier-portal route (P-05) is
PUBLIC — the invitation token IS the credential (the enrollment pattern);
every portal submission is audited + rate-limited and scoped to exactly
(one RFQ × one supplier).

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `purchasing.rfqs.read` | View RFQs, quotes, comparisons, blanket orders, supplier collaboration / عرض طلبات عروض الأسعار والمقارنات والاتفاقيات الإطارية وتعاون الموردين | accountant, purchasing, owner | tenant | no |
| `purchasing.rfqs.manage` | Manage RFQs, quotes, blanket agreements, advances and tenders / إدارة طلبات عروض الأسعار وعروض الموردين والاتفاقيات الإطارية والسلف والمناقصات | purchasing, owner | tenant | no (audited) |
| `purchasing.rfqs.award` | Award RFQ rounds and generate orders/releases (BR-062/BR-063) / ترسية دورات المنافسة الشرائية وتوليد أوامر الشراء | purchasing, owner | tenant | **yes** (audited; the award closes the round) |
| `purchasing.suppliers.rate` | Compute and review supplier scorecards (P-04) / احتساب ومراجعة بطاقات تقييم الموردين | purchasing, owner | tenant | no (audited) |
| `purchasing.capex.read` | View CAPEX requests / عرض طلبات الشراء الرأسمالي | accountant, purchasing, owner | tenant | no |
| `purchasing.capex.manage` | Create and submit CAPEX requests (the 028 budget guard) / إنشاء وإرسال طلبات الشراء الرأسمالي | purchasing, owner | tenant | no (audited) |
| `purchasing.capex.approve` | Approve or reject CAPEX requests — creator ≠ approver / اعتماد أو رفض طلبات الشراء الرأسمالي (الفصل: المنشئ ≠ المعتمد) | owner | tenant | **yes** (SoD §4) |

### 3.17 `sales` / `purchasing` returns & collections (PHASE-039)

The returns & collections cluster (CR-09, scope extended by v3.1/CR-46 and v3.2/CR-50 ·
R-03): the customer RMA workflow to its completion credit note (goldens G-35/G-36/G-37),
the managed-warranty register, the BR-065 dunning ladder with its late-fee register
(L1-12), the periodic partner credit reviews (L1-10), and the collection-agency terminal
layer (L1-11, golden G-39) — plus the supplier RMA mirror to the AP debit note (G-38).
**All nine keys seed in migration `0056` §9 — the permission catalog extends 256 → 265
(seed = mirror, zero drift).** The **public agency-callback route**
(`POST /api/v1/portal/collection-agencies/callback`) is PUBLIC — the agency's callback
token IS the credential (the 038 supplier-portal pattern verbatim: a 256-bit random
hex value, sha256-hashed at rest, shown once at issuance, rotatable by re-issuing);
`erp.portal_resolve_agency_token` resolves the tenant pre-GUC (a read-only SECURITY
DEFINER projection), the service re-validates the same token under RLS inside the
tenant scope, and the route is fixed-window rate-limited (10/min per token hash) +
audited — a referral outside the agency's own book draws the SAME typed rejection as
an unknown token (no oracle).

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `sales.rma.read` | View customer RMAs and the returns workspace — both families feed `sales.rma_register` / عرض طلبات الإرجاع ومساحة عملها | accountant, sales, purchasing, owner | tenant | no |
| `sales.rma.manage` | Create and progress customer RMAs — receive, inspect, complete (the completion posts the CN + the G-36/G-37 legs atomically) / إنشاء وتسيير مرتجعات العملاء عبر دورة الحياة | sales, owner | tenant | no (audited; the completion's money legs ride the credit note's OWN SoD gate — the CN's creator is the RMA's requester, so completer ≠ requester) |
| `sales.rma.approve` | Approve customer RMAs (SoD: creator ≠ approver; reserves `RMA-{YYYY}-{SEQ:6}`) / اعتماد مرتجعات العملاء (الفصل: المنشئ ≠ المعتمد) | sales, owner | tenant | **yes** (SoD §4) |
| `sales.warranties.manage` | Manage warranty registrations and structured terms + the 30/7/0-day expiry sweep / إدارة تسجيلات الضمان وشروطها المهيكلة | sales, owner | tenant | no (audited; operational evidence — no ledger legs) |
| `sales.dunning.manage` | Manage dunning policies, run the BR-065 sweep, the letters register, collection actions, and the credit reviews / إدارة سياسات التحصيل والرسائل وإجراءات التحصيل والمراجعات الائتمانية | accountant, sales, owner | tenant | no (audited; the sweep only records — the fee charge and the commission post ride their own keys) |
| `sales.late-fees.manage` | Charge and waive late-payment fees (L1-12) / احتساب وإعفاء غرامات التأخير | accountant, owner | tenant | **yes** (audited; the charge posts a fee invoice through the sales engine with VAT on the tenant-mapped fee item — fail-closed; the waiver stamps its reason + approver trio) |
| `sales.collection-agencies.manage` | Manage collection agencies, referrals, and the G-39 commission postings (L1-11) / إدارة وكالات التحصيل والإحالات وقيود العمولة | accountant, owner | tenant | no (audited; the G-39 commission posts engine-gated exactly-once — the `sales.commissions.manage` precedent) |
| `purchasing.rma.read` | View supplier return authorizations (the RTV register) / عرض طلبات إرجاع الموردين | accountant, purchasing, owner | tenant | no |
| `purchasing.rma.manage` | Create and progress supplier RMAs to the G-38 debit note / إنشاء وتسيير مرتجعات الموردين حتى إشعار المدين | purchasing, owner | tenant | no (audited; the SoD creator ≠ approver gate is server-side on the approve hop — the route reuses the manage key; the G-38 credit + DN post engine-gated exactly-once) |

**Guarded routes** (ROUTE_PERMISSIONS, PHASE-039): sales — `/api/v1/sales/returns`
(GET/POST, `/:id`), `/:id/approve` (`sales.rma.approve`), `/:id/receive|inspect|complete|cancel`
(`sales.rma.manage`); `/api/v1/sales/warranties` (GET/POST, `/:id/void`);
`/api/v1/sales/dunning/policies` (GET/POST/PATCH, `/:id/activate|archive`),
`/api/v1/sales/dunning/run`, `/letters`, `/actions` (`sales.dunning.manage`);
`/api/v1/sales/dunning/charge-fee` + `/letters/:id/waive-fee` (`sales.late-fees.manage`);
`/api/v1/sales/credit-reviews` (GET, `/:partnerId` POST); `/api/v1/sales/collection-agencies`
(GET/POST, `/:id/issue-token|suspend|activate`) + `/api/v1/sales/collection-referrals`
(GET/POST, `/:id/settle|post-commission|close`) — all under `sales.collection-agencies.manage`;
purchasing — `/api/v1/purchasing/returns` (GET/POST, `/:id`, `/:id/approve|ship|credit|cancel`).
Role grants per 0056 §9: owner holds all nine; accountant gains the two RMA reads +
dunning + late-fees + agencies; sales gains the RMA trio + dunning + warranties;
purchasing gains the purchasing pair + `sales.rma.read`.

### 3.18 `configuration` data onboarding & migration toolkit (PHASE-040)

The PHASE-040 toolkit (CR-10, scope extended by v3.1/CR-46 — the L1-21 export-templates
half): the seven-kind import engine (COA, ACCOUNT_OPENING_BALANCES, FIXED_ASSETS,
EMPLOYEES, PRICE_LISTS, CONTRACTS, BUDGETS) with the dry-run → commit gate (BR-066),
the column-mapping wizard, saved mappings (both directions — import maps + export
templates), the QuickBooks/Odoo/Excel-generic migration adapters, the 13-template demo-data
loader, and the platform-plane SANDBOX tenant provisioning (OA-05). **Both keys seed in
migration `0060` §7 — the permission catalog extends 265 → 267 (seed = mirror, zero
drift).** Naming note (recorded deviation, PHASE-040 completion report §4): the phase doc
planned `platform.imports.manage`/`platform.demo_data.manage` — renamed because §3.10
and the identity-flows checklist pin `platform.*` as never tenant-assignable; the
platform-plane sandbox route (`POST /api/v1/platform/sandbox-tenants`) rides the existing
`platform.subscriptions.manage` (never plan-gated — the `platform.payouts` precedent).
The baseline items import console (`items.import.run`, §3.6) is untouched.

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `configuration.imports.manage` | Run the import toolkit: seven kinds, mapping wizard, saved mappings (import + export templates), migration adapters, error-report exports / تشغيل عدّة الاستيراد: سبعة أنواع ومعيّن ربط الأعمدة والخرائط المحفوظة ومحوّلات الترحيل وتصدير تقارير الأخطاء | owner, accountant | tenant | no (audited; the dry-run writes NOTHING — BR-066 zero-write gate; the commit is atomic per run with no partial state) |
| `configuration.demo_data.manage` | Seed one-click realistic demo data per industry template (idempotent; refuses tenants with posted real documents) and provision time-boxed SANDBOX demo tenants from the platform plane / تحميل البيانات التجريبية الواقعية لكل قالب قطاعي وإنشاء المستأجرين التجريبيين المحدودين المدة | owner | tenant (the loader); platform (`platform.subscriptions.manage` on the sandbox route) | **yes** (audited; demo data is flagged + idempotent; a sandbox tenant is quota-capped, time-boxed, and never a consolidation member) |

### 3.19 `communication` communications hub (PHASE-041)

The PHASE-041 Communications Hub (CR-11 · H-22 · N-06…N-08 · FD-30 · TB-23 · UX-14 · IN-16/IN-17):
the channel-port adapters (WhatsApp Business Cloud API, Unifonic/Msegat/Twilio SMS,
SMTP/SendGrid/SES/Mailgun email — ALL behind the port, BR-067: the SANDBOX default provider
makes zero external calls until a real one is configured and credentialed), the tenant
template hub (FD-30), the outbound send ledger, the preference matrix (TB-23), the unified
inbox with call logging, and the Google/Outlook calendar connect. **All five keys seed in
migration `0064` §9 — the permission catalog extends 267 → 272 (seed = mirror, zero
drift).** Users manage their OWN preference rows on the self plane (the `/me` route pattern
— `notification_prefs` precedent); `communication.preferences.manage` governs the TENANT
DEFAULT rows only.

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `communication.templates.manage` | Manage tenant message templates (channel × locale × module, typed variables, builtin-catalog fallback) / إدارة قوالب رسائل المستأجر (قناة × لغة × وحدة بمتغيرات مطبَّعة مع سقوطٍ على القوالب المدمجة) | owner, accountant | tenant | no (audited; templates are render-only data — a bad template cannot post or move money) |
| `communication.outbox.read` | Read the outbound send ledger (status transitions, provider references, cost, retries) and the delivery-log report / قراءة سجل الإرسال الخارجي (انتقالات الحالة ومراجع المزوّدين والتكلفة والإعادات) وتقرير سجل التسليم | owner, accountant | tenant | no (read-only over the ledger; costs are advisory inputs, never postings) |
| `communication.preferences.manage` | Manage the TENANT DEFAULT notification-preference rows (module × channel matrix); users self-manage their own rows / إدارة صفوف الافتراضات لتفضيلات الإشعار للمستأجر (مصفوفة الوحدة × القناة)؛ ويدير كل مستخدم صفوفه بنفسه | owner | tenant | no (preferences suppress only — they never fabricate events) |
| `communication.inbox.read` | Read the unified inbox (per-partner interaction timeline with filters) and log calls (outcome/duration linked to partner + user) / قراءة الصندوق الموحّد (خط تفاعلات كل شريك مع المرشحات) وتسجيل المكالمات (النتيجة والمدة مربوطة بالشريك والمستخدم) | owner, accountant, sales | tenant | no (audited; call entries are editable by their logger — log semantics, no delete) |
| `communication.calendar.connect` | Connect Google/Outlook calendars via OAuth (minimal scopes), write task/appointment events, opt into two-way contacts sync with match review (never auto-merge) / ربط تقويمات Google/Outlook عبر OAuth بأدنى الصلاحيات وكتابة أحداث المهام والمواعيد وتفعيل مزامنة جهات الاتصال ثنائية الاتجاه مع مراجعة المطابقة (لا دمج تلقائي أبداً) | owner | tenant | **yes** (OAuth tokens sealed in the secret store — never logged, masked in settings; rotation documented; contacts sync is per-tenant opt-in with review-only merging) |

### 3.20 `manufacturing` manufacturing execution (PHASE-042)

The PHASE-042 manufacturing execution cluster (CR-12, scope extended by v3.1/CR-45
L2-12 · H-04 · M-02…M-19): work centers (per-shift capacity + fixed/var hourly cost
rates + the cost-center analytics link), versioned routings and their sequenced
operations, the release-frozen `production_order_operations` rows with the INV-028
sequence machine, the shop-floor scan terminal (`OP:<order>:<seq>:<action>` — the
touch-first execution surface), rework orders to their G-41 completion (BR-069), the
reason-coded downtime log with the policy-gated G-42 posting (BR-070), the OEE
security_invoker views, and the item standard costs (L2-12: roll-up over BOM +
routing, freeze/activate, PPV at receipt, stock revaluation). **All seven keys seed in
migrations `0065` §13 + `0066` §7 — the permission catalog extends 272 → 279 (seed =
mirror, zero drift).** Numbering note (the 0064 D-1 precedent, recorded in 0065 §13):
the phase doc planned a `manufacturing.costing` key — already live as
`manufacturing.costing.read` (0026, §3.8) — so the delivered set is the seven below;
the phase doc's planned migration numbers (≈0060…0066) likewise landed as 0065/0066
(039/040/041 consumed 0055…0064). The production order's own lifecycle keys stay in
§3.8 (`.view`/`.create`/`.approve`/`.post`); the operations read endpoint rides
`manufacturing.production_orders.view`.

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `manufacturing.work_centers.manage` | Manage work centers (capacity, rates, status, cost-center link) / إدارة مراكز العمل (السعة والمعدلات والوضع وربط مركز التكلفة) | owner, accountant | tenant | no (audited; master data — rate changes never move a live order's frozen standard, BR-068) |
| `manufacturing.routings.manage` | Manage versioned routings and their operations / إدارة مسارات التشغيل المرقّمة وعملياتها | owner, accountant | tenant | no (audited; one ACTIVE per item — the BOM discipline) |
| `manufacturing.shopfloor.execute` | Execute shop-floor operations (scan start/pause/complete, log scrap and downtime) / تنفيذ عمليات أرضية المصنع (بدء/إيقاف/إكمال بالمسح وتسجيل الهالك والتوقف) | owner, warehouse | tenant | no (audited; the G-40 completion posts engine-gated exactly-once under the `op_<seq>` key — INV-013/INV-028; the skip hop carries its own SoD approver, never this key alone) |
| `manufacturing.rework_orders.manage` | Manage rework orders (create from defect, release, complete) / إدارة أوامر إعادة التشغيل | owner, accountant | tenant | no (audited; the G-41 completion posts engine-gated exactly-once — rework expense, never the parent FG layer, BR-069) |
| `manufacturing.downtime.log` | Log and close downtime records with reason codes / تسجيل وإغلاق حالات التوقف بأكواد الأسباب | owner, warehouse | tenant | no (audited; record-only by default — the G-42 cost leg is the `manufacturing.downtime_posting='post'` opt-in, BR-070) |
| `manufacturing.oee.read` | Read OEE views and work-center utilization / قراءة مؤشرات OEE واستغلال مراكز العمل | owner, accountant, warehouse, viewer | tenant | no (read-only over the derived security_invoker views — RLS applies through them) |
| `manufacturing.standard_costs.manage` | Manage item standard costs (roll-up, freeze/activate, revaluation) / إدارة التكاليف المعيارية للأصناف (التجميع والتجميد والتفعيل وإعادة التقييم) | owner, accountant | tenant | no (audited; the stock revaluation on activate posts one batch journal engine-gated exactly-once — the STANDARD_REVALUATION contra, never a silent layer rewrite) |

**Guarded routes** (ROUTE_PERMISSIONS, PHASE-042): `/api/v1/manufacturing/work-centers`
(GET/POST, `/:id` PATCH, `/:id/status` — `manufacturing.work_centers.manage`);
`/api/v1/manufacturing/routings` (GET/POST, `/:id` PATCH + `/activate|copy` —
`manufacturing.routings.manage`); the order operations endpoint
`/api/v1/manufacturing/production-orders/:id/operations` (GET —
`manufacturing.production_orders.view`) plus
`/:seq/start|pause|resume|complete|skip` and `/api/v1/manufacturing/shopfloor/scan`
(`manufacturing.shopfloor.execute`); `/api/v1/manufacturing/downtime` (GET/POST,
`/:id/close` — `manufacturing.downtime.log`); `/api/v1/manufacturing/oee` (GET —
`manufacturing.oee.read`); `/api/v1/manufacturing/rework-orders` (GET/POST,
`/:id/release|start|complete|cancel` — `manufacturing.rework_orders.manage`);
`/api/v1/manufacturing/standard-costs` (GET/POST, `/roll-up`, `/:id/activate` —
`manufacturing.standard_costs.manage`). Role grants per 0065 §13 + 0066 §7: owner
holds all seven; accountant gains `work_centers.manage`, `routings.manage`,
`rework_orders.manage`, `oee.read` + `standard_costs.manage`; warehouse gains
`shopfloor.execute` + `downtime.log` + `oee.read` (the operational tier — the 0026
`qc.manage` precedent); viewer gains `oee.read` only.

### 3.21 `inventory` WMS & inventory intelligence (PHASE-044)

The PHASE-044 WMS cluster (CR-14 · H-07 · I-01…I-25 · PP-11/PP-12): the location tree
(zones/aisles/racks/bins with barcodes), bin-level contents with status/ownership, the
INV-029 same-transaction discipline, directed putaway with the PP-12 label, directed
picking (FIFO/FEFO/NEAREST, waves, cluster, scan confirms), cycle-count schedules and
their BR-075 threshold gate, ABC classification, the serial-movement ledger, the
quarantine/HOLD board with its G-43 policy gate, and the consignment/VMI substrate.
**All eight keys seed in migration `0071` §1–§2 — the permission catalog extends
279 → 287 (seed = mirror, zero drift).** The plan grants (0071 §3) put the eight
feature keys on business + enterprise; the distribution-bearing templates
(`industry.distribution` + `industry.wholesale`) require them by default (0071 §4).

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `inventory.wms.locations` | Manage the WMS location tree (zones/aisles/racks/bins, barcodes, pick sequence) / إدارة شجرة مواقع المستودع | owner, accountant, warehouse | tenant | no (audited; structural master data — the one-default floors are BR-073; the INV-029 reconciliation read rides this key) |
| `inventory.wms.putaway` | Execute directed putaway (suggested tasks, bin-label print, scan confirm) / تنفيذ التخزين الموجّه | owner, accountant, warehouse | tenant | no (audited; the scan confirm is a structural move — the wrong-bin scan is the typed zero-residue rejection; the economic write rode the receipt's own journal) |
| `inventory.wms.picking` | Execute directed picking (waves, strategies FIFO/FEFO/NEAREST, cluster + scan) / تنفيذ الانتقاء الموجّه | owner, accountant, warehouse | tenant | no (audited; task confirms are bookkeeping — the economic move rides the delivery post's directedTakes, INV-029 holds either way) |
| `inventory.cycle_counts` | Manage cycle-count schedules, documents, and variance approvals / إدارة الجداول والمستندات والاعتمادات | owner, accountant, warehouse | tenant | **yes** (posting variances adjusts the ledger — the BR-075 threshold forces the supervisor flag on material variances; the approval is SoD-shaped by design) |
| `inventory.abc` | Read ABC classifications and recompute schedules / قراءة تصنيفات ABC وإعادة احتسابها | owner, accountant, viewer | tenant | no (read + recompute of the derived generation — never a valuation write) |
| `inventory.tracking.serial_ledger` | Read the serial-movement ledger / قراءة دفتر الحركة التسلسلية | owner, accountant, warehouse, viewer | tenant | no (append-only ledger reads) |
| `inventory.quarantine` | Manage the quarantine/HOLD board and dispositions / إدارة اللوحة والتصرفات | owner, accountant, warehouse | tenant | **yes** (the SCRAP/RTV dispositions post through the movement core + engine — audited, exactly-once; the G-43 leg is the BR-077 policy gate) |
| `inventory.tracking.consignment` | Manage consignment/VMI stock (receive, settle) / إدارة مخزون الأمانة | owner, accountant, warehouse | tenant | **yes** (the G-44 consumption settlement posts COGS · CONSIGNATION_PAYABLE — fail-closed until 2135 maps, BR-077) |

**Guarded routes** (ROUTE_PERMISSIONS, PHASE-044): the `/api/v1/inventory/wms/*`
family — `zones` (+`/:id` PATCH, `/:id/aisles`), `aisles/:id/racks`, `bins`
(+`/barcode/:barcode`, `/:id` PATCH), `locations/tree`, `bin-contents`,
`availability-by-bin`, `reconcile`, `lpns` (+`/:id/close|bind|move|contents`) —
`inventory.wms.locations`; `serial-movements` — `inventory.tracking.serial_ledger`;
`putaway/rules` (+`/:id` PATCH), `putaway/tasks` (+`/:id/assign|confirm|cancel`,
`/:id/label`, `labels`) — `inventory.wms.putaway`; `pick-strategy`
(GET `/:warehouseId` + PUT), `pick-waves` (+`/:id`, `/:id/tasks`,
`/:id/cluster-route`, `/:id/release|complete|cancel`), `pick-tasks`
(+`/:id/assign|start|confirm|cancel`) — `inventory.wms.picking`;
`cycle-count-schedules` (+`/:id` PATCH, `/:id/run`), `cycle-count-documents`
(+`/:id`, `/:id/lines`, `/:id/enter|recount|submit|review|approve|cancel`) —
`inventory.cycle_counts`; `abc` + `abc/recompute` — `inventory.abc`;
`quarantine-board` (+`/:contentId/transition|dispose`) and the raw
`bin-contents/:id/transition` — `inventory.quarantine`; plus the delivery wave
`/api/v1/sales/delivery-notes/:id/pick-wave` — `inventory.wms.picking` (the 0071 §1
matrix row, not the sales create key). Role grants per 0071 §2: owner + accountant
hold all eight; warehouse holds the operational seven (abc stays the analysis tier);
viewer holds the read pair (`abc` + `serial_ledger` — the 042 oee.read precedent).

### 3.22 `manufacturing` MRP & planning (PHASE-043)

The PHASE-043 planning cluster (CR-13 · H-03 · M-01/M-05…M-11/M-21/M-22/M-24/M-25 ·
S-10 · I-14): the deterministic MRP engine and its run/suggestion lifecycle, the
master production schedule with its BR-078 frozen-fence law, the item planning
policies (lead time, safety stock, lot sizing, time fences), the ATP/CTP query with
the BR-080 hard exclusions, and the bill-of-resources rough-cut check. **All four
keys seed in migration `0078` §1 — the permission catalog extends 287 → 291
(seed = mirror, zero drift).** The plan grants (0078 §2) put the three feature keys
(`manufacturing.mrp` · `manufacturing.mps` · `manufacturing.planning`) on business +
enterprise only — planning is not a starter feature; the food_manufacturing template
requires them by default (0078 §4).

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `manufacturing.mrp` | Run MRP and manage suggestions (accept / dismiss / convert) / تشغيل تخطيط الاحتياجات وإدارة الاقتراحات (قبول/رفض/تحويل) | owner, accountant, warehouse | tenant | no (audited; runs are read-only snapshots that post nothing — the INV-030 one-conversion law makes acceptance idempotent; the converted PO/MO/transfer posts through the owning module's exactly-once engine) |
| `manufacturing.mps` | Manage master production schedule entries / إدارة سطور الجدول الزمني للإنتاج الرئيسي | owner, accountant, warehouse | tenant | **yes** (MPS rows are demand input to every run — an in-fence edit requires the override key AND a reason, BR-078; the MpsFenceEdit audit rows carry both) |
| `manufacturing.planning_policies` | Manage item planning policies (lead time, safety stock, lot sizing, time fences) / إدارة سياسات تخطيط الصنف (زمن التوريد ومخزون الأمان والتحجم والأسوار الزمنية) | owner, accountant | tenant | no (audited master data — but policy edits change every later plan; the MRP exceptions report surfaces the data-readiness defects, M-01) |
| `manufacturing.mps.frozen_edit` | Edit MPS entries inside the frozen fence (with reason) / تعديل سطور الجدول داخل السياج المجمد (مع السبب) | owner, accountant | tenant | **yes** (the BR-078 override — DATA-DEPENDENT, resolved per request against the entry's bucket vs the item's frozen fence; never a bare route key, always paired with the reason the service requires) |

**Guarded routes** (ROUTE_PERMISSIONS, PHASE-043): the `/api/v1/manufacturing/mrp`
family — `runs` (GET, POST), `runs/:id` (GET), `suggestions` (GET),
`suggestions/:id/accept` + `suggestions/:id/dismiss` (POST) — `manufacturing.mrp`;
the `/mps` family — `entries` (GET, POST, PATCH), `readiness` (GET) —
`manufacturing.mps`; the `/planning` family — `lot-sizing-rules` (GET),
`policies/:itemId` (GET, PATCH) — `manufacturing.planning_policies`; `atp` (POST)
and `bor/rough-cut` (POST) — `manufacturing.mrp`. The cluster also guards its
existing-key routes: `planning/bor/:bomId` (GET, PUT), `boms/:id/substitutions`
(GET, PUT), `boms/:id/outputs` (GET, PUT) — `manufacturing.boms.manage`; the tolling
round trip `tolling/orders` (GET, POST), `tolling/orders/:id` (GET),
`tolling/orders/:id/issue|return|settle` (POST) — the `production_orders`
view/create/post keys; the MTO link `production-orders/:id/link-sales-order` (POST)
— `manufacturing.production_orders.create`; and the sales-side ATP probe
`/api/v1/sales/sales-orders/:id/lines/:lineId/atp` (GET) — `sales.orders.view`.
Role grants per 0078 §1: owner + accountant hold all four; the warehouse role (the
material planners' tier) holds `mrp` + `mps` — NOT the policy master data and NOT
the frozen-fence override; the viewer role holds none (runs are operational
screens — `oee.read` remains the viewer's manufacturing read surface).

### §3.23 HR core — attendance, leaves & shifts (PHASE-045; catalog 291 → 297)

The HR operational cluster (CR-15): attendance records and the device-import
wizard, shifts and the roster grid, the overtime tiers and approvals, the leave
family, and the employee self-service tabs. **All six keys seed in migration
`0086` §1 — the permission catalog extends 291 → 297 (seed = mirror, zero
drift).** The plan grants (0086 §2) put the three feature keys
(`hr.attendance` · `hr.leave` · `hr.shifts`) on business + enterprise only — HR
is not a starter feature; the workforce-carrying industry templates
(food_manufacturing, manufacturing, healthcare, construction) require them by
default (0086 §4).

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `hr.attendance` | Manage attendance records and the daily register / إدارة سجلات الحضور وسجل اليوم | owner, accountant | tenant | no (audited operational data; BR-082's immutability window — corrections arrive as new rows, never edits of committed punches) |
| `hr.attendance.import` | Run and commit the attendance device import / تشغيل وتثبيت استيراد الحضور من الأجهزة | owner, accountant | tenant | **yes** (a committed import writes the operational truth in bulk — the preview + dedupe + anomaly quarantine + the file fingerprint on the committed-imports log make every record traceable; nothing lands silently) |
| `hr.shifts` | Manage shifts and the roster grid / إدارة الورديات وجداول الدوام | owner, accountant | tenant | no (audited master data + the planning grid; the roster feeds the daily-status derivation) |
| `hr.overtime` | Manage overtime rules and approve entries / إدارة قواعد العمل الإضافي واعتماد السجلات | owner, accountant | tenant | **yes** (approved overtime feeds payroll as variable lines — BR-084: a pre-approval-required rule's unapproved time surfaces as an exception, never silently fed) |
| `hr.leave` | Manage leave types and approve requests / إدارة أنواع الإجازات واعتماد الطلبات | owner, accountant | tenant | **yes** (approval decrements the balance — INV-031's used ≤ entitlement + carried-forward at every moment; the accrual/carry-over runs are audited) |
| `hr.self_service` | Employee self-service: own attendance, leave, and roster / الخدمة الذاتية: حضوري وإجازاتي وجدولي | owner (seeded); every linked employee at the application boundary | **self** (own rows only) | no (the SoD-scoped read surface: HR data visibility rides HR permissions, NEVER user administration — linking an employee to a user grants no HR read beyond the employee's OWN rows; the dedicated cross-employee isolation attack test pins it) |

**Guarded routes** (ROUTE_PERMISSIONS, PHASE-045 — landing with the T-03…T-14
services; the keys seed first per the docs-as-contract discipline): the
`/api/v1/hr` family — `attendance` (GET, POST), `attendance/:id` (GET),
`attendance/import` (POST preview/commit) — `hr.attendance` +
`hr.attendance.import`; the `shifts` family — `shifts` (GET, POST, PATCH),
`rosters` (GET, PUT) — `hr.shifts`; the `overtime` family — `overtime/rules`
(GET, POST, PATCH), `overtime/entries` (GET, POST), `overtime/entries/:id/
decide` (POST) — `hr.overtime`; the `leave` family — `leave/types` (GET, POST,
PATCH), `leave/requests` (GET, POST), `leave/requests/:id/decide` (POST),
`leave/balances` (GET) — `hr.leave`; the self-service tabs `me/attendance`,
`me/leave`, `me/roster` (GET) — `hr.self_service` (the linked-employee check
resolves the OWN-rows scope); **the employee ↔ user identity bridge (T-09,
2026-11-15)** — `employees/:id/link-user` + `employees/:id/unlink-user`
(POST) ride `payroll.employees.manage` and `employees/:id/bridge` (GET)
rides `payroll.employees.view` — employee-MASTER maintenance on the payroll
keys, NEVER an hr.* key and NEVER a user-administration key (the SoD law:
linking an employee to a user grants NOTHING — the bridge writes no
permission and opens no read; the T-09 attack test pins
effectivePermissions identical before/after the link and a
user-administration role — `identity.users.manage` + `identity.roles.assign`
— holding no hr.*/payroll.employees.* key); **the payroll variable feeds (T-10,
2026-11-15)** — `feeds/variable` (GET) rides `payroll.runs.view` — the
PAYROLL PREPARATION read (the per-pay-period overtime/absence/late feeds
+ the leave balance snapshot, PHASE-046's variable-component inputs); the
consumer-side handoff of the hr cluster's facts, granting no hr management
surface; **the goldens G-50/G-51 (T-11, 2026-11-15)** —
`leave/accrual/posting` + `leave/encashment` (POST) ride
`payroll.runs.post` (the ledger-writing key, the SoD three-way split:
create ≠ approve ≠ post — the leave family's ONLY ledger surfaces); **the three report
contracts (T-16, 2026-11-16)** — `hr.attendance-register`, `hr.leave-balances`, and
`hr.overtime-summary` ride the module's OWN keys (`hr.attendance`, `hr.leave`,
`hr.overtime` — the REPORT_CATALOG §12 module-register convention; no new permission,
no new route — the /reports workspace's run service re-checks the contract's
requiredPermission per run, and the exports additionally need
`reporting.reports.export`).
Role grants per 0086 §1: owner holds all six;
the accountant holds the five management keys (not the self-service scope —
that key's grant rides the employee↔user link at the application boundary,
seeded to the owner tier only for the drift-equality baseline).

### §3.24 HR payroll compliance — GOSI / PIT / EOSB (PHASE-046; catalog 297 → 300)

The compliance cluster (CR-16): the statutory contribution profiles + the PIT
bracket sets + the EOSB tiers (the REQUIRES_VERIFICATION discipline — BR-085),
the remittance export, and the EOSB true-up views. **All three keys seed in
migration `0092` §1 — the permission catalog extends 297 → 300 (seed =
mirror, zero drift).** The plan grants (0092 §2) put the two feature keys
(`payroll.statutory` · `payroll.eosb`) on business + enterprise only (the
0043/0086 precedent); the entitlements note documents the market/jurisdiction
dimension — the plan tier grants the CAPABILITY, the jurisdiction's verified
profile set decides whether it posts.

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `payroll.statutory` | Manage statutory contribution profiles, PIT brackets, and the remittance export / إدارة ملفات المساهمات القانونية وشرائح الضريبة وتصدير الترحيلات | owner, accountant, payroll_officer | tenant | **yes** (editing a statutory row changes legal withholdings — every edit stamps `updated_by` and the VERIFICATION act requires a DIFFERENT hand; the export is read-only + audited) |
| `payroll.eosb` | Manage EOSB tiers and view the entitlement/provision reconciliation / إدارة طبقات نهاية الخدمة وعرض مطابقة المخصص | owner, accountant, payroll_officer | tenant | **yes** (the tier set drives the end-of-service liability — the BR-087 delta-only true-up; the true-up POSTING act itself rides `payroll.runs.post`, never this key) |
| `payroll.statutory.verify` | Verify a statutory row (the BR-085 gate) / اعتماد صف قانوني (بوابة التحقق) | owner | tenant | **yes** (the act unblocks LEGAL POSTINGS — owner-only by design, SoD-bound: the verifier must differ from the row's last editor (`updated_by` compare, the BR-034 pattern), the flip is a compare-and-set (a concurrent second verify is the typed STATUTORY_ALREADY_VERIFIED), and every verification is audited `payroll.statutory_verified` with the source fields) |

**Guarded routes** (ROUTE_PERMISSIONS — landing with the W-2/W-4 services per
the keys-seed-first discipline, the §3.23 precedent): the `/api/v1/payroll`
family — `statutory/profiles`, `statutory/brackets`, `statutory/eosb-rules`
(GET, POST, PATCH) and `statutory/:kind/:id/verify` (POST) —
`payroll.statutory` (the verify route additionally requires
`payroll.statutory.verify`, checked at the route + re-checked in the
service); the remittance export `statutory/remittance-export` (POST) —
`payroll.statutory`; the EOSB reconciliation views `eosb/calculations`,
`eosb/reconciliation` (GET) — `payroll.eosb`; the true-up trigger posts
through the EXISTING `payroll.runs.post` (the ledger act rides the ledger
key — the G-50/G-51 law); the run screen's statutory columns ride
`payroll.runs.view`.
Role grants per 0092 §1: owner holds all three; the accountant and the
payroll_officer hold the two management keys (never the verify key — the
SoD three-way split: edit ≠ verify ≠ post).

### §3.25 HR growth — talent & performance (PHASE-047; catalog 300 → 312)

The talent cluster (CR-17): the performance cycles with aggregated 360
feedback, the competency framework, the cascading goals, the recruitment
pipeline, the training/certification registers, the org structure, and the
employee-document register. **All twelve keys seed in migration `0098` §1 —
the permission catalog extends 300 → 312 (seed = mirror, zero drift).**
**The entitlement/authorization divergence (this phase's own design,
recorded):** the FOUR FEATURE FLAGS — `hr.performance` · `hr.recruitment` ·
`hr.training` · `hr.org` (the phase doc's composable units, the §3 manifest
schema's single-segment module.feature shape) — are the ENTITLEMENT keys:
business + enterprise carry them (0098 §2) and the four people-carrying
industry templates (professional_services, healthcare, education,
food_manufacturing) compose them by default (0098 §3). The twelve keys below
are the AUTHORIZATION surface and ride ROLES (0098 §1) — never the plans;
the flags gate the capability (the nav/screens/feature planes), the roles
grant the authority. (045/046 used one key for both jobs; the talent
layer's finer-grained permission set diverges deliberately — the flags stay
composable while the keys stay auditable.) **Ledger-free by design**: no key
in this section unlocks any posting act (the plan's D-05) — the talent layer
never touches the journal.

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `hr.performance.view` | View performance cycles, reviews, and aggregated 360 results / عرض دورات التقييم والمراجعات ونتائج 360 المجمّعة | owner, accountant | tenant | no (read-only over the talent plane; BR-090 confines the 360 to aggregates at the ≥ 3 threshold — raw per-source rows never leave the service boundary below it) |
| `hr.performance.manage` | Manage performance cycles and calibration / إدارة دورات التقييم والمعايرة | owner | tenant | **yes** (the cycle lifecycle gates every review window — a CLOSED cycle is immutable history; the calibration act overwrites calibrated scores) |
| `hr.performance.review` | Submit and edit own review inputs / تقديم وتحرير مدخلات التقييم الخاصة | owner | tenant | **yes** (the 360 input rows are BR-090's raw substrate — the key holders are exactly the people who may AUTHOR inputs, never read others' attributed sources) |
| `hr.recruitment.view` | View vacancies and the applicant pipeline / عرض الشواغر ومسار المتقدمين | owner, accountant | tenant | no (read-only; the applicant rows are PII-registered (amendment A-4) — the inventory's minimization rules govern) |
| `hr.recruitment.manage` | Manage vacancies and applicant stages / إدارة الشواغر ومراحل المتقدمين | owner | tenant | **yes** (the stage ladder is BR-088's monotonic law — backward motion only via the recorded reopen; the HIRED act writes the employee link) |
| `hr.recruitment.interview` | Record interview scorecards as a panelist / تسجيل بطاقات تقييم المقابلات كعضو لجنة | owner | tenant | no (one's OWN scorecard rows — the panel record is append-shaped evidence; the verdict never touches the stage ladder directly) |
| `hr.training.view` | View training programs, enrollments, and certifications / عرض برامج التدريب والتسجيلات والشهادات | owner, accountant | tenant | no (read-only) |
| `hr.training.manage` | Manage training programs and enrollments / إدارة برامج التدريب والتسجيلات | owner | tenant | **yes** (the cost field is money-adjacent data (ADR-0009) and the completion result feeds the external bridges' import path) |
| `hr.org.view` | View the org structure and positions / عرض الهيكل التنظيمي والوظائف | owner, accountant | tenant | no (read-only) |
| `hr.org.manage` | Manage org units and positions (cycle-safe moves) / إدارة الوحدات التنظيمية والوظائف (نقل آمن من الحلقات) | owner | tenant | **yes** (org moves rewrite the materialized path subtree; the cycle guard (D-09) is the write-time law — a cycle is unrepresentable through the API) |
| `hr.documents.manage` | Manage the employee document register / إدارة سجل وثائق الموظفين | owner | tenant | **yes** (iqama/passport numbers are the platform's most sensitive operational PII (amendment A-4) — the register feeds the expiry sweeps (BR-091); never in exports) |
| `hr.competency.manage` | Manage the competency framework and scale descriptors / إدارة إطار الكفاءات ووصف المقياس | owner | tenant | **yes** (the scale descriptors are tenant-configurable DATA with the one shipped documented default (BR-055's red line) — edits are the tenant's own calibration, never a seeded compliance fact) |

**Guarded routes** (ROUTE_PERMISSIONS — landing with the W-2/W-3 services per
the keys-seed-first discipline, the §3.23/§3.24 precedent): the
`/api/v1/hr/{performance,goals,recruitment,training,org,documents,competencies}`
families — the exact keys above, one family per key cluster (the review
submission routes additionally scope to the acting reviewer's OWN rows at the
service boundary, the self-service precedent). Role grants per 0098 §1: the
owner template holds all twelve; the accountant the four VIEW keys (the
finance side's read plane over the employee substrate); NO other system role
— talent management is tenant-granted beyond the baseline (the
`payroll.statutory.verify` owner-only precedent's spirit). The alert surfaces
(document-expiry, certification-expiry, probation-end, review-due) ride the
notifications' own permission plane — no new key.

> **[Dated 2026-11-19 (W-5 — T-14, the 360 extension's composition reads):
> ROUTE_PERMISSIONS 984 → 988.]** Four READ routes join on the EXISTING
> family keys (the 046 W-5 web-plane precedent — no new keys, drift stays
> 312 = 312): `GET /api/v1/hr/performance/reviews/for-employee/:employeeId`
> (hr.performance.view — MANAGER reviews only, BR-090 by construction),
> `GET /api/v1/hr/goals/for-employee/:employeeId` (hr.performance.view —
> the manage-side plane; the OWN plane stays `goals/own` on
> hr.performance.review), `GET
> /api/v1/hr/recruitment/applicants/by-employee/:employeeId`
> (hr.recruitment.view — null for no hire link, A7-indistinguishable), and
> `GET /api/v1/hr/org/placement/:employeeId` (hr.org.view — D-01's
> documented extension axes, read-only on the substrate).

> **[Dated 2026-11-19 (W-6 — T-15, the four report contracts): the
> reporting registry 106 → 110.]** `hr.performance-cycle-results`,
> `hr.recruitment-pipeline`, `hr.training-completions`, and
> `hr.document-expiry` ride the module's OWN keys above
> (hr.performance.view, hr.recruitment.view, hr.training.view,
> hr.documents.manage — the REPORT_CATALOG §12 module-register convention;
> no new permission, no new route, drift stays 312 = 312 — the /reports
> workspace's run service re-checks the contract's requiredPermission per
> run, and the exports additionally need `reporting.reports.export`). The
> contracts' PII postures are structural: the appraisal contract ships
> MANAGER outcomes only (BR-090 — no reviewer axis, the 360 inputs never
> ride), the pipeline contract ships COUNTS ONLY (amendment A-4 — the
> applicants' personal data never crosses into exports), and the document
> register's contract never ships the document NUMBER (amendment A-4 —
> employee code + name + kind + dates + band only).

### §3.26 Projects & contracting (PHASE-048; catalog 312 → 326)

The projects & contracting cluster (CR-18 — WBS/budgets/allocations, change orders,
subcontracting with certificates, the retention ledger, progress-certificated billing,
EVM, and the field-service dispatch board on the existing service orders). **All
fourteen keys seed in migration `0103` §1 — the permission catalog extends 312 → 326
(seed = mirror, zero drift).** The entitlement/authorization divergence (the §3.25
precedent, deliberate): the THREE FEATURE FLAGS — `projects.wbs` · `projects.contracting`
· `projects.fieldservice` (the phase doc's composable units, the §3 manifest schema's
single-segment module.feature shape) — are the ENTITLEMENT keys: business + enterprise
carry them (0103 §2) and the three project-carrying industry templates
(professional_services, automotive, rental_logistics) compose them by default (0103 §3).
The fourteen keys below are the AUTHORIZATION surface and ride ROLES (0103 §1) — never
the plans. **NOT ledger-free** (unlike §3.25): `projects.change_order.approve` and
`projects.certificates.approve` gate the G-58/G-57 posting acts — every posting still
rides the centralized engine with registered source keys under INV-013 idempotency;
the approval keys are the SoD surface (creator ≠ approver, §4), the posting itself is
the engine's.

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `projects.wbs.view` | View WBS trees, milestones, dependencies and progress / عرض هيكل عمل المشروع والمعالم والتبعيات ونسب الإنجاز | owner, accountant | tenant | no (read-only over the projects plane) |
| `projects.wbs.manage` | Manage WBS tasks and dependencies (cycle-safe moves) / إدارة مهام هيكل العمل والتبعيات (نقل آمن من الحلقات) | owner | tenant | **yes** (the dependency graph feeds BR-095's rollup and the EVM plane — a cycle is unrepresentable through the API (the D-09 detectCycle law); re-parenting rewrites the tree) |
| `projects.budget.view` | View project budgets and the vs-actual rollups / عرض موازنات المشاريع والمقارنات بالفعلي | owner, accountant | tenant | no (read-only; the INV-033 reconciliation is the W-9 service's typed output) |
| `projects.budget.manage` | Manage budgets and the cost curve / إدارة الموازنات ومنحنى التكلفة | owner | tenant | **yes** (the APPROVED curve is the PV baseline — approval flips it read-only at the DB floor (no DELETE grant); money-adjacent data (ADR-0009)) |
| `projects.allocation.manage` | Manage employee and asset allocations / إدارة تخصيص الموظفين والأصول | owner | tenant | **yes** (allocations span employees and assets — the over-allocation warning is read-side, never a write refusal; the CMMS handoff reads the asset side) |
| `projects.change_order.view` | View change orders / عرض أوامر التغيير | owner, accountant | tenant | no (read-only; REJECTED orders stay readable — the contract history) |
| `projects.change_order.approve` | Approve change orders (the G-58 gate) / اعتماد أوامر التغيير (بوابة G-58) | owner | tenant | **yes** (approval is the only path to any budget/billing/contract-value effect (BR-094's inert-until-approved law, structural at the DB floor); G-58's delta posts exactly once (INV-013)) |
| `projects.contracting.view` | View subcontracts, certificates and retention / عرض عقود الباطن والمستخلصات والاحتجاز | owner, accountant | tenant | no (read-only over the commercial record) |
| `projects.contracting.manage` | Manage subcontracts and certificates / إدارة عقود الباطن والمستخلصات | owner | tenant | **yes** (the certificates drive the AP purchase obligation; the retention % comes from the contract (BR-092 — tenant DATA, never a global constant)) |
| `projects.certificates.approve` | Approve progress certificates / اعتماد مستخلصات الإنجاز | owner | tenant | **yes** (approval triggers G-57's revenue posting + the sales-invoice generation in-transaction, and is the BR-093 ceiling's enforcement point — cumulative billing ≤ the approved contract value including approved change orders) |
| `projects.retention.manage` | Manage retention accounts and releases / إدارة حسابات الاحتجاز والصرف | owner | tenant | **yes** (G-55/G-56 ride the engine; the release schedule's taking-over/defect-liability gates are the commercial record; the customer-side account carries the contract's value + currency (the ceiling's base)) |
| `projects.evm.view` | View EVM analysis and forecasts / عرض تحليل القيمة المكتسبة والتوقعات | owner, accountant | tenant | no (read-only over the computed plane — PV/EV/AC, CPI/SPI, EAC/ETC; EV never exceeds the approved budget (the typed refusal, D-06)) |
| `projects.fieldservice.view` | View the field-service dispatch board / عرض لوحة الخدمة الميدانية | owner | tenant | no (read-only over the board; the visits' status machine is the dispatch key's) |
| `projects.fieldservice.dispatch` | Dispatch technicians and manage visits / إرسال الفنيين وإدارة الزيارات | owner | tenant | **yes** (the status machine's transitions + the SLA pause states feed BR-096's breach escalation — the single clock service's write surface) |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.23/§3.24/
§3.25 precedent): the `/api/v1/projects/{wbs,budgets,allocations,change-orders,
contracting,certificates,retention,evm,fieldservice}` families land with the W-9…W-13
service waves, each route on the exact keys above. Role grants per 0103 §1: the owner
template holds all fourteen; the accountant the FIVE finance-read keys
(projects.wbs.view · projects.budget.view · projects.change_order.view ·
projects.contracting.view · projects.evm.view — the finance side's read plane over the
projects substrate; the dispatch board's view key stays owner-only — field-service
operations are tenant-granted beyond the baseline). The alert surfaces ride the
notifications' own permission plane — no new key.

> **[Dated 2026-11-22 (PHASE-048 W-14 — T-17): the reporting registry binds three
> of the fourteen keys — 110 → 114.** The four projects report contracts
> (`projects.evm-summary` on `projects.evm.view` · `projects.contract-progress`
> + `projects.retention-statement` on `projects.contracting.view` ·
> `projects.fieldservice-sla` on `projects.fieldservice.view`) register over the
> engines these keys guard — the §12 module-register convention (REPORT_CATALOG
> §17 #7); every contract's `requiredPermission` is boot-validated against the
> known-permission catalog. No new key, no route: the contracts ride the
> existing `/api/v1/reporting/report-runs` engine route (ROUTE_PERMISSIONS
> stays 1,052 — the reporting plane's own `reporting.reports.run` guard;
> the per-contract key is enforced AT RUN by the run service's
> ForbiddenAtRunError).]

> **[Dated 2026-11-20 (W-8 — T-01…T-04, the foundation wave): the fourteen
> keys seeded; ROUTE_PERMISSIONS stays 988 = 988.]** Migration 0103 §1 seeds
> the catalog 312 → 326 with ZERO route rows added — the keys land first and
> the `/api/v1/projects/*` families bind them as the W-9…W-13 service waves
> ship (the §3.23/§3.24/§3.25 keys-seed-first precedent; every future
> route-row addition carries its own dated note here, the 979 → 988 ledger
> discipline). The three FEATURE FLAGS (projects.wbs · projects.contracting
> · projects.fieldservice) grant to business + enterprise (0103 §2) and the
> three project-carrying templates compose them by default (0103 §3) — the
> entitlement/authorization divergence above, the §3.25 precedent.

### §3.27 CMMS — asset maintenance (PHASE-049; catalog 326 → 336 at W-16, → 337 at W-19)

The CMMS cluster (CR-19, extended by v3.2/CR-50 — the maintenance work-order machine on the
044 asset register, the preventive plans with calendar/meter triggers, the meters and their
readings log, the spare-parts BOM whose consumption is an inventory issue, the branch
transfers with the NBV reclassification, the signed tags, and the expiry registers with the
30/7/0 sweep). **The first ten keys seed in migration `0108` §1 (the W-16 foundation — the
permission catalog extends 326 → 336); the ELEVENTH — `assets.expiry.manage`, the sweep
threshold settings surface — seeds in `0111` §2 (the W-19 wave, 336 → 337; seed = mirror,
zero drift).** The entitlement/authorization divergence (the
§3.25/§3.26 precedent, deliberate): the TWO FEATURE FLAGS — `assets.maintenance` ·
`assets.transfer` (the phase doc's composable units, the §3 manifest schema's single-segment
module.feature shape) — are the ENTITLEMENT keys: business + enterprise carry them (0108 §2)
and the FOUR CMMS-carrying industry templates (automotive — the workshop template ·
rental_logistics · healthcare · food_manufacturing) compose them by default (0108 §3).
**STARTER GETS NEITHER FLAG — the declared neutral zero (the tier-4 posture verbatim: the
CMMS plane is not a starter feature; zero starter keys move).** The ten keys below are the
AUTHORIZATION surface and ride ROLES (0108 §1) — never the plans. **NOT ledger-free**:
`assets.maintenance.manage` and `assets.transfer.approve` gate the G-59 completion act and
the G-61 approval act — every posting still rides the centralized engine with registered
source keys under INV-013 idempotency; the approval keys are the SoD surface (creator ≠
approver, §4), the posting itself is the engine's.

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `assets.maintenance.view` | View maintenance work orders, their status machine and cost collectors / عرض أوامر الصيانة وحالاتها ومجمعات تكاليفها | owner, accountant | tenant | no (read-only over the maintenance plane; INV-034's reconciliation reads these figures) |
| `assets.maintenance.manage` | Manage work orders and drive the status machine (REQUESTED→…→COMPLETED) / إدارة أوامر الصيانة وتشغيل حالاتها | owner | tenant | **yes** (the completion act posts G-59 (maintenance expense: labor + parts + external) through the engine — the SoD surface over the posting; the asset's cost and depreciation are UNTOUCHED by law) |
| `assets.maintenance.plan` | Manage preventive plans and their checklists (BR-097/BR-098) / إدارة خطط الصيانة الوقائية وقوائم فحصها | owner | tenant | **yes** (plans generate work orders automatically — the single-open-per-window law BR-097 is the structural floor; a misconfigured meter threshold floods the board) |
| `assets.meters.view` | View asset meters and the readings log / عرض عدادات الأصل وسجل القراءات | owner | tenant | no (read-only over the meter plane) |
| `assets.meters.record` | Record meter readings (MANUAL/JOB/IMPORT sources) / تسجيل قراءات العدادات | owner | tenant | **yes** (readings drive METER triggers event-driven in the reading's own transaction — a wrong reading generates real work orders; the monotonic law and the effective-date semantics are the floors) |
| `assets.spares.manage` | Manage the per-asset spare-parts BOM (BR-099) / إدارة قائمة قطع الغيار لكل أصل | owner | tenant | **yes** (the BOM feeds the parts lines whose consumption posts as an inventory issue (G-60) — the no-negative-stock floor is checked at line creation; discontinued items refuse at BOM save) |
| `assets.transfer.view` | View asset transfers and their approval ladder / عرض نقل الأصول وسلم موافقتها | owner | tenant | no (read-only; REJECTED transfers stay readable — the contract history) |
| `assets.transfer.approve` | Approve asset transfers (the G-61 gate — the NBV reclassification) / اعتماد نقل الأصول (بوابة G-61) | owner | tenant | **yes** (approval flips the asset's branch AND posts the NBV reclassification between the branch asset accounts in ONE transaction, exactly once (BR-100); fail-closed PURPOSE_NOT_MAPPED until the tenant maps the branch↔account pair) |
| `assets.tags.manage` | Manage signed asset tags and their print sheets / إدارة بطاقات الأصول الموقعة وصفحات طباعتها | owner | tenant | **yes** (the codes are unguessable signed tokens — regeneration changes what physical QR labels resolve; the print sheet is deterministic by law) |
| `assets.expiry.view` | View the warranty/insurance/license/inspection expiry registers / عرض سجلات انتهاء الضمان والتأمين والترخيص والفحص | owner, accountant | tenant | no (read-only over the renewal registers — the sweep's 30/7/0 alert classes) |
| `assets.expiry.manage` | Manage the asset-expiry sweep's threshold ladder and its settings (the first 049 settings keys) / إدارة سلالم عتبات كنس انتهاء الصلاحية وإعداداته | owner | tenant | no (a settings act, never a ledger write — the thresholds are tenant-configurable DATA over the typed `assets.expiry_sweep_thresholds` registry key with the documented fail-closed default [30,7/0]; a garbage ladder never silently disables the sweep — the pure fold reads it as the default) |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.23–§3.26
precedent): the `/api/v1/assets/{maintenance,plans,meters,spares,transfers,tags,expiry}`
families land with the W-17…W-19 service waves, each route on the exact keys above, and the
web planes (W-20/W-21) on the same keys. Role grants per 0108 §1 (+ 0111 §2): the owner
template holds all eleven; the accountant the TWO finance-read keys
(assets.maintenance.view · assets.expiry.view — INV-034's GL reconciliation plane + the
renewal registers; the operational keys stay owner-only — maintenance operations are
tenant-granted beyond the baseline). The alert surfaces ride the notifications' own
permission plane — no new key.

> **[Dated 2026-11-22 (PHASE-049 W-22 — T-16, the four CMMS report contracts): the
> reports bind the module's own read keys — the registry 114 → 118, ZERO new keys
> (the drift stands 337 = 337).]** The four REPORT_CATALOG §9 PHASE-049 contracts
> ride the EXISTING §3.27 read keys per the §12 module-register reuse convention
> (the 048-W14 projects precedent): `assets.maintenance-costs` +
> `assets.maintenance-backlog` on `assets.maintenance.view` (the orders board's own
> key — INV-034's GL reconciliation plane is a read), `assets.meter-readings` on
> `assets.meters.view`, and `assets.expiry-register` on `assets.expiry.view` (the
> fleet register's own key). ROUTE_PERMISSIONS stays 1,102 (zero routes: the
> contracts ride the EXISTING `/api/v1/reporting/report-runs` engine route); the
> four known-permission catalogs (the reporting boot list · the reporting db
> fixtures · the reporting unit spec · the consolidation spec's own catalog) gain
> the three keys with this dated note — all count pins re-pinned together
> 114 → 118 at every site (the 048-W14 law, no partial anchoring).

> **[Dated 2026-11-21 (PHASE-049 W-19 — T-11/T-12, the tags + sweep + fleet-light wave):
> the third binding wave + THE ELEVENTH KEY — ROUTE_PERMISSIONS 1,093 + 9 = 1,102; the
> drift 336 → 337 (0111 §2, the 0098 data-page pattern).]** Migration 0111 seeds the ONE
> sweep threshold key `assets.expiry.manage` — the sweep's threshold settings surface over
> THE FIRST 049 SETTINGS KEYS (the typed registry key
> `assets.expiry_sweep_thresholds`, the documented fail-closed default [30,7/0]) — and
> widens the notifications category domains with 'assets' (the 0099 §2 pattern; the
> shared-scope union law honored). NINE route rows bind: the `/api/v1/assets/tags*`
> family (5 rows on the single `assets.tags.manage` key — the batch create with the
> signed-code generation, the list, THE PRINT SHEET payload, THE PRINTED STAMP (the
> single-consumption CAS seal), and the register hygiene delete), THE SCAN ROUTE
> `GET /api/v1/assets/scan/:code` (1 row on `assets.maintenance.view` — the DECLARED
> INTERPRETATION: the scan resolves INTO the maintenance plane's asset card, the
> technician's surface; the register's own reads stay on `fixed_assets.assets.view`),
> THE FLEET-LIGHT REGISTER `GET /api/v1/assets/fleet-light` (1 row on
> `assets.expiry.view` — R-10's register view over the substrate: the four expiry chips +
> the odometer binding, zero new tables), and THE SWEEP CONFIG family
> `/api/v1/assets/expiry-sweep` (2 rows on the new `assets.expiry.manage` key — the
> effective-ladder read + the audited thresholds write through the settings key). The
> tsx recount this wave: **1,102 rows, 50 on the assets.* keys** (41 + 9). The web planes
> (W-20/W-21) bind on the same keys.

> **[Dated 2026-11-21 (PHASE-049 W-18 — T-08/T-09/T-10, the meters + spares +
> transfers wave): the second binding wave — ROUTE_PERMISSIONS 1,077 + 16 =
> 1,093.]** Three families bind: the `/api/v1/assets/meters*` family (6 rows —
> the reads on `assets.meters.view`; THE READINGS, the event surface that
> evaluates the METER plans in the reading's own transaction, on
> `assets.meters.record`; the meter AUTHORING — the register + R-10's odometer
> designation — on `assets.maintenance.manage`, the DECLARED INTERPRETATION:
> the meters keys are view/record only and the designation is a
> maintenance-management act, the maintenance plane's operational write), the
> `/api/v1/assets/spares*` family (4 rows on the single `assets.spares.manage`
> key — the BOM's own key set above), and the `/api/v1/assets/transfers*`
> family (6 rows with THE SoD SPLIT: the reads on `assets.transfer.view`; the
> authoring + the submission on `assets.maintenance.manage` — the CREATOR's
> key; the VERDICTS — approve (the G-61 gate) + reject — on
> `assets.transfer.approve`, the APPROVER's key; creator ≠ approver at the key
> plane AND at the service's SoD backstop, §4). The tsx recount this wave:
> **1,093 rows, 41 on the assets.* keys** (25 + 16). The tags/expiry families
> bind with W-19/W-20; the web planes (W-20/W-21) on the same keys.

> **[Dated 2026-11-21 (PHASE-049 W-17 — T-05/T-06/T-07, the work-order engine + plans): the
> first binding wave — ROUTE_PERMISSIONS 1,052 + 25 = 1,077.]** The 0108-seeded keys' first
> route rows land: the `/api/v1/assets/maintenance/orders*` family (14 rows — the board's
> reads on `assets.maintenance.view`; the machine's transitions, the cost collectors, the
> step results, and THE G-59 COMPLETION ACT on `assets.maintenance.manage`, the SoD surface
> over the posting) and the `/api/v1/assets/plans*` family (11 rows — the register, the
> checklist template, the evaluation and the forced generation on `assets.maintenance.plan`,
> the risky key: plans generate work orders automatically). The tsx recount this wave:
> **1,077 rows, 25 on the assets.* keys** (the tsx recount script, this session). The
> meters/spares/transfers/tags/expiry families bind with W-18/W-19; the web planes
> (W-20/W-21) on the same keys.

> **[Dated 2026-11-21 (PHASE-049 W-16 — T-01…T-04, the foundation wave): the ten
> keys seeded; ROUTE_PERMISSIONS stays 1,052 = 1,052.]** Migration 0108 §1 seeds the
> catalog 326 → 336 with ZERO route rows added — the keys land first and the
> `/api/v1/assets/*` families bind them as the W-17…W-19 service waves ship (the
> §3.23–§3.26 keys-seed-first precedent; every future route-row addition carries its
> own dated note here, the 1,052 ledger discipline — W-13's `(1051 + 1 = 1052)` block
> remains the last route delta). The TWO FEATURE FLAGS (assets.maintenance ·
> assets.transfer) grant to business + enterprise (0108 §2 — starter at the DECLARED
> NEUTRAL ZERO) and the four CMMS-carrying templates compose them by default
> (0108 §3) — the entitlement/authorization divergence above, the §3.26 precedent.
> The three G-59/G-61 CoA template markers (MAINTENANCE_EXPENSE 5310 · LABOR_CLEARING
> 2138 · EXTERNAL_ACCRUAL 2137) are account-template rows, never permission keys.

### §3.28 QMS — quality management (PHASE-050; catalog 337 → 347 at W-24)

The QMS cluster (CR-20, the approved master plan's D-03 — NCR/CAPA, specifications,
calibration, SPC, supplier scores, COA, complaints, holds/recall, reviews, hazard
registers). **The ten keys seed in migration `0116` §5a (the W-24 foundation wave,
2026-11-22 — the permission catalog extends 337 → 347; seed = mirror, zero drift).**
The entitlement/authorization divergence (the §3.25/§3.26/§3.27 precedent, deliberate):
the TWO FEATURE FLAGS — `quality` (the whole-module composable unit, the plan's D-04
binding shape) · `quality.spc` (the SPC plane's own unit) — are the ENTITLEMENT keys:
business + enterprise carry them (0116 §5b) and the FOUR quality-carrying industry
templates (food_manufacturing · agriculture · healthcare · electronics) compose
`quality` by default, with food_manufacturing + electronics additionally composing
`quality.spc` (0116 §5c). **STARTER GETS NEITHER FLAG — the declared neutral zero (the
tier-4 posture verbatim: the QMS plane is not a starter feature; zero starter keys
move).** The ten keys below are the AUTHORIZATION surface and ride ROLES (0116 §5a) —
never the plans. **NOT ledger-free**: `quality.ncr.manage` gates the G-62 scrap
write-off act (the SCRAP disposition posts the inventory write-off through the engine on
the INVENTORY_SHRINKAGE pair — INV-013 single-use) and `quality.capa.manage` +
`quality.calibration.manage` gate the G-63 external-cost postings (DR QUALITY_EXPENSE ·
CR EXTERNAL_ACCRUAL); `quality.hold.manage` is the INV-035 blocking gate's operational
surface (the shared validation service is the only gate — D-07). The ONE 050 CoA
template marker (QUALITY_EXPENSE 5320) is an account-template row, never a permission
key.

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `quality.view` | View the quality plane: specifications, NCR/CAPA registers, calibration, complaints, COA (the finance-read plane) / عرض مستوى الجودة: المواصفات وسجلات عدم المطابقة والمعايرة والشكاوى والشهادات | owner, accountant | tenant | no (read-only over the quality plane; the G-62/G-63 GL reconciliation reads these registers) |
| `quality.manage` | Manage the quality plane's operational configuration (specifications authoring and the module's settings) / إدارة التشغيل لمستوى الجودة: تأليف المواصفات وإعدادات الوحدة | owner | tenant | no (a configuration act, never a ledger write — the specifications feed the BR-104 gate read-only) |
| `quality.ncr.manage` | Manage NCR records, drive the disposition/closure lifecycle (BR-102) and fire the G-62 scrap write-off / إدارة سجلات عدم المطابقة وقرارات التصرف والإغلاق وتشغيل شطب الإتلاف G-62 | owner | tenant | **yes** (the SCRAP disposition posts the inventory write-off (G-62) through the engine — DR INVENTORY_SHRINKAGE · CR the per-warehouse INVENTORY at the affected quantity's own value, exactly once, fail-closed until mapped; the SoD surface over the posting) |
| `quality.capa.manage` | Manage CAPA records: root cause, actions, the effectiveness gate (BR-103) and the G-63 external cost / إدارة سجلات CAPA: الجذر والإجراءات وبوابة الفعالية والتكلفة الخارجية G-63 | owner | tenant | **yes** (the external service cost posts the quality expense (G-63) — DR QUALITY_EXPENSE · CR EXTERNAL_ACCRUAL exactly once; BR-103's closure gate refuses with the open action/due-date figures) |
| `quality.calibration.manage` | Manage calibration records for instrument assets and the due-date sweep's configuration / إدارة سجلات معايرة أجهزة الأصول وإعدادات كنس تواريخ الاستحقاق | owner | tenant | **yes** (the external calibration cost posts the G-63 leg; the due-date sweep (W-26) drives the 30/7/0 alerts bound to instrument ASSETS — the 049 handoff) |
| `quality.spc.view` | View the SPC charts (X-bar/R, Cp/Cpk, out-of-control flags — the quality.spc feature plane) / عرض خرائط الضبط الإحصائي ومؤشراتها | owner | tenant | no (read-only over the SPC plane — the pure module's own outputs) |
| `quality.complaints.manage` | Manage the customer-complaint intake, triage and the NCR link / إدارة استقبال الشكاوى وفرزها وربطها بسجلات عدم المطابقة | owner | tenant | no (an intake/triage act — the NCR link routes to quality.ncr.manage's own gates) |
| `quality.coa.generate` | Generate certificates of analysis/conformity (BR-104's tolerance gate at generation) / توليد شهادات التحليل أو المطابقة عبر بوابة التحمل | owner | tenant | **yes** (the certificate is a regulatory document: generation is blocked unless every parameter is within tolerance or carries an accepted-deviation NCR reference — BR-104's typed refusal naming the parameter and both figures; the frozen snapshot is immutable once issued) |
| `quality.hold.manage` | Place and release batch quality holds (INV-035/BR-101 — release requires the disposition-linked record) / وضع حجز الدفعات ورفعه بموجب سجل التصرف المرتبط | owner | tenant | **yes** (the hold BLOCKS every issue/ship path server-side (INV-035); release requires the disposition-linked record (BR-101) — the blocking matrix is the W-28 invariant test's own surface) |
| `quality.recall.manage` | Manage the recall registry and execute the traceability drill (batch → where-used → customers) / إدارة سجل الاستدعاء وتنفيذ تمرين التتبع | owner | tenant | **yes** (the drill reads the batch/serial ledger live and freezes the scope + affected customers into the record — the OA-06 budget is the acceptance criterion; a recall is a high-consequence act) |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.23–§3.27
precedent): the `/api/v1/quality/*` families land with the W-25…W-28 service waves, each
route on the exact keys above, and the web plane (W-29) on the same keys; the reports
(W-30) ride the module's own read keys per the §12 module-register reuse convention. Role
grants per 0116 §5a: the owner template holds all ten; the accountant the ONE
finance-read key (quality.view — the G-62/G-63 GL reconciliation's read plane; the
operational keys stay owner-only — quality operations are tenant-granted beyond the
baseline). The alert surfaces ride the notifications' own permission plane — no new key.

> **[Dated 2026-11-22 (PHASE-050 W-24 — T-01…T-04, the foundation wave): the ten
> keys seeded; ROUTE_PERMISSIONS stays 1,102 = 1,102.]** Migration 0116 §5a seeds the
> catalog 337 → 347 with ZERO route rows added — the keys land first and the
> `/api/v1/quality/*` families bind them as the W-25…W-28 service waves ship (the
> §3.23–§3.27 keys-seed-first precedent; every future route-row addition carries its
> own dated note here, the 1,102 ledger discipline — W-19's nine-row block remains the
> last route delta). The TWO FEATURE FLAGS (`quality` · `quality.spc`) grant to
> business + enterprise (0116 §5b — starter at the DECLARED NEUTRAL ZERO) and the four
> quality-carrying templates compose them by default (0116 §5c — food_manufacturing +
> electronics carry both; agriculture + healthcare carry `quality` alone) — the
> entitlement/authorization divergence above, the §3.26/§3.27 precedent. The ONE CoA
> template marker (QUALITY_EXPENSE 5320) is an account-template row, never a
> permission key; G-62 rides the EXISTING INVENTORY_SHRINKAGE pair and G-63's credit
> leg the EXISTING EXTERNAL_ACCRUAL — no new markers for either.

### §3.29 Foreign Trade & Logistics — trade (PHASE-051; catalog 347 → 357 at W-33)

The foreign-trade & logistics cluster (CR-21, the approved master plan's D-03 — the trade document chain:
LC, collections, Incoterms, transport documents, customs declarations, certificates, tracking, bonded,
drawback). **The ten keys seed in migration `0122` §5a (the W-33 foundation wave, 2026-11-24 — the
permission catalog extends 347 → 357; seed = mirror, zero drift from the first increment).** The
entitlement/authorization divergence (the §3.25/§3.26/§3.27/§3.28 precedent, deliberate): the THREE
FEATURE FLAGS — `trade` (the whole-module composable unit, the plan's D-04 binding shape — the manifest
schema's dated PHASE-051 amendment admits exactly TWO whole-module keys now, quality and trade) ·
`trade.lc` (the LC plane's own unit) · `trade.customs` (the customs plane's own unit) — are the
ENTITLEMENT keys: business + enterprise carry them (0122 §5b) and the THREE trade-carrying industry
templates (wholesale · distribution · electronics) compose all three by default (0122 §5c). **STARTER
GETS NONE — the declared neutral zero (the tier-4 posture verbatim: foreign trade is not a starter
feature; zero starter keys move).** The ten keys below are the AUTHORIZATION surface and ride ROLES
(0122 §5a) — never the plans. **NOT ledger-free**: `trade.lc.manage` gates the G-64 margin/retirement
postings (the deposit at issuance DR LC_MARGIN_DEPOSIT · CR the tenant's chosen bank account, reversed
at settlement — INV-013 single-use, fail-closed until mapped) and `trade.customs.manage` gates the G-65
duty allocation into the landed costs (DR INVENTORY/COGS · CR CUSTOMS_DUTY_PAYABLE — through the REAL
LandedCostsService, INV-036's completeness gate); `trade.bonded.manage` gates the G-66 moves (the
no-duty in-bond transfers and the exactly-once release recognition BR-107); `trade.drawback.manage`
gates the BR-108 evidence-submission act. The TWO 051 CoA template markers (1180 LC_MARGIN_DEPOSIT ·
2145 CUSTOMS_DUTY_PAYABLE) are account-template rows, never permission keys.

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `trade.view` | View the trade plane: the LC/collections registers, declarations, transport documents, certificates, tracking (the finance-read plane) / عرض مستوى التجارة: الاعتمادات والتحصيل والإقرارات والمستندات والتتبع | owner, accountant | tenant | no (read-only over the trade plane; the G-64/G-65 GL reconciliation reads these registers) |
| `trade.lc.view` | View the letters of credit register with amendments and the documents checklist / عرض سجل الاعتمادات المستندية وتعديلاتها وقائمة مستنداتها | owner | tenant | no (read-only over the LC plane) |
| `trade.lc.manage` | Manage the LC lifecycle: issue, amend, the documents checklist, retire — firing the G-64 margin/retirement postings / إدارة دورة الاعتماد وتشغيل قيود G-64 | owner | tenant | **yes** (the issuance posts the margin deposit (G-64) — DR LC_MARGIN_DEPOSIT · CR the tenant's chosen bank account, exactly once, fail-closed until mapped; the settlement reverses it; the amendments adjust through the same pair on their own single-use keys — the SoD surface over the posting engine) |
| `trade.collections.manage` | Manage the documentary collections (D/P and D/A) with the settlement linkage / إدارة التحصيل المستندي وربط التسوية | owner | tenant | no (the register act — the settlement linkage records the treasury fact; the money lands through the existing receipts discipline) |
| `trade.customs.view` | View the customs declarations register with the lines and the duty figures / عرض سجل الإقرارات الجمركية وسطورها وأرقام الرسوم | owner | tenant | no (read-only over the customs plane — the G-65 reconciliation's own feed) |
| `trade.customs.manage` | Manage the declarations and lines — the duty computation into the landed costs (G-65, INV-036) / إدارة الإقرارات وحساب الرسوم في التكاليف الأرضية | owner | tenant | **yes** (the completed declaration's duties and import VAT flow into the EXISTING landed-cost allocation (G-65) through the REAL LandedCostsService — INV-036 refuses the allocation without the completed reference, the typed refusals with ZERO residue; the duty rates are the tenant's own lines, never hardcoded) |
| `trade.shipments.view` | View the transport documents and the shipment tracking board / عرض مستندات النقل ولوحة تتبع الشحنات | owner | tenant | no (read-only over the transport plane) |
| `trade.shipments.manage` | Manage the bills of lading, packing lists, certificates and the tracking events / إدارة بوالص الشحن وقوائم التعبئة والشهادات وأحداث التتبع | owner | tenant | **yes** (the certificate issuance freezes the chamber-format snapshot — a regulatory document (D-13: the frozen print, the 050 COA laws); the tracking events drive the document-status monotone ladder) |
| `trade.bonded.manage` | Manage the bonded warehouse moves — the in-bond transfers and the releases (G-66/BR-107) / إدارة حركات المستودع الجمركي والإفراج | owner | tenant | **yes** (the in-bond transfers post NO duty (G-66's floor) riding the REAL movement core; the release recognizes the duty EXACTLY ONCE (BR-107 — the atomic stamps, INV-013 single-use); the duty-suspended stock is BLOCKED from customer issue through the shared gate inside planIssue — the INV-035 choke point, the blocking matrix is the W-38 invariant test's own surface) |
| `trade.drawback.manage` | Manage the duty drawback claims (BR-108's export-evidence gate) / إدارة طلبات استرداد الرسوم | owner | tenant | no (the claim carries NO GL entry by design (the non-ledger-document law); the submission requires the linked export evidence (BR-108's typed refusal) — the refund money lands when treasury records it, 053's surface) |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.23–§3.28 precedent):
the `/api/v1/trade/*` families land with the W-34…W-38 service waves, each route on the exact keys
above, and the web plane (W-39) on the same keys; the reports (W-40) ride the module's own read keys
per the §12 module-register reuse convention. Role grants per 0122 §5a: the owner template holds all
ten; the accountant the ONE finance-read key (trade.view — the G-64/G-65 GL reconciliation's read
plane; the operational keys stay owner-only — trade operations are tenant-granted beyond the baseline).
The alert surfaces ride the notifications' own permission plane — no new key.

> **[Dated 2026-11-24 (PHASE-051 W-33 — T-01…T-04, the foundation wave): the ten keys seeded;
> ROUTE_PERMISSIONS stays 1,159 = 1,159.]** Migration 0122 §5a seeds the catalog 347 → 357 with ZERO
> route rows added — the keys land first and the `/api/v1/trade/*` families bind them as the
> W-34…W-38 service waves ship (the §3.23–§3.28 keys-seed-first precedent; every future route-row
> addition carries its own dated note here, the 1,159 ledger discipline). The THREE FEATURE FLAGS
> (`trade` · `trade.lc` · `trade.customs`) grant to business + enterprise (0122 §5b — starter at the
> DECLARED NEUTRAL ZERO) and the three trade-carrying templates compose them by default (0122 §5c —
> wholesale · distribution · electronics carry all three) — the entitlement/authorization divergence
> above, the §3.26/§3.27/§3.28 precedent. The entitlements key-shape widening (0122 §4, the 0116 §7
> precedent's class applied in advance) admits the whole-module `trade` key beside `quality` — the
> manifest schema's dated PHASE-051 amendment in packages/contracts; exactly TWO whole-module keys
> match, no wider. The TWO CoA template markers (1180 LC_MARGIN_DEPOSIT · 2145
> CUSTOMS_DUTY_PAYABLE) are account-template rows, never permission keys.

### §3.30 Workflow & Approvals Engine — workflow (PHASE-052; catalog 357 → 366 at W-43)

The Workflow & Approvals Engine (CR-22, the approved master plan's D-03 — the owner's 2026-11-27
approval dispatch §1a, the ruling (ب) verbatim: the nine keys ship as **`workflow.*`, NOT
`platform.workflow.*`** — the dated deviation from the phase doc §4's letter UPHELD under the 0060
law: `platform.*` is the never-tenant-assignable namespace, and these are tenant-facing role keys).
**The nine keys seed in migration `0130` §2 (the W-43 foundation wave, 2026-11-27 — the permission
catalog extends 357 → 366; seed = mirror, zero drift from the first increment).** The
entitlement/authorization divergence (the §3.25…§3.29 precedent, deliberate): the FIVE FEATURE
FLAGS — `workflow.engine` (the runtime engine + the bridge, the base unit, standing on
`platform.branches` per the payroll.employees precedent) · `workflow.definitions` (the chain editor
plane) · `workflow.delegation` · `workflow.escalation` · `workflow.tasks` (the four planes composing
the engine, the trade.lc-on-trade pattern) — are the ENTITLEMENT keys: business + enterprise carry
them (0130 §3). **STARTER GETS NONE — the declared neutral zero (the tier-4 posture verbatim: the
engine is a horizontal capability, not a starter feature). NO industry-template manifest
enablements (D-04: plan-gated, never template-gated — no template's REQUIRED chain resolves through
these grants; the capabilities matrix stays agreeing with zero delta).** The nine keys below are the
AUTHORIZATION surface and ride ROLES (0130 §2) — never the plans. **Ledger-free by design (red line
§6.3): the workflow engine GATES documents, it never posts — no workflow surface writes a journal
entry; the chains gate the EXISTING submit/approve verdicts (the modules' own keys), the
movements/postings stay their modules' own; zero CoA markers.**

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `workflow.definitions.manage` | Manage the workflow definitions — the chain editor: the ordered steps, the branch conditions, the SLA, the assignee rules / إدارة تعريفات سير العمل: محرر السلاسل والخطوات وشروط التفرع والمهل والمكلَّفين | owner | tenant | **yes** (the definitions shape every bound document's approval chain — a misconfigured chain delays or re-routes payments; the editor is the form-first shape (D-14), the free canvas OUT; in-flight instances finish on their immutable snapshots, never a live definition) |
| `workflow.approve` | The approve/reject act on a workflow step / إجراء الموافقة أو الرفض على خطوة سير العمل | owner | tenant | **yes** (the act stamps the step's history VERBATIM (acted_at/acted_by/comment — PP-17's audit trail); G-67 blocks the self-approval through delegation chains directly and transitively; the deep-link arm is one-time (the CAS single-use) and expires by its claim's own deadline) |
| `workflow.inbox.act` | Act on the approval inbox — the pending work with the aging indicators and the quick actions / التعامل على صندوق الموافقات: الأعمال المعلقة ومؤشرات التقادم والإجراءات السريعة | owner | tenant | no (the inbox act re-checks `workflow.approve`'s own laws at the act — the same typed refusals; the aging indicators are read-only figures) |
| `workflow.delegate` | Create one's own delegation windows (the absence re-route) / إنشاء نوافذ التفويض الشخصية أثناء الغياب | owner | tenant | **yes** (a delegation window re-routes the creator's PENDING steps to the delegate within scope (module/entity/all); circular chains are rejected at save (the transitive-closure walk); the G-67 effective-actor check names the chain and BOTH endpoints) |
| `workflow.history.view` | View the workflow timeline — the full step history on every bound document (PP-17) / عرض المخطط الزمني لسير العمل: التاريخ الكامل لكل خطوة على المستند | owner, accountant | tenant | no (read-only over the timeline — the terminal records render VERBATIM (INV-037's frozen history); the accountant's finance-read plane over the journal approval's own history surface) |
| `workflow.escalation.manage` | Configure the escalation plane — the SLA actions and the reminder cadence / إعداد التصعيد: إجراءات تجاوز المهلة وإيقاع التذكيرات | owner | tenant | no (the configuration act; the sweep itself runs on the scheduler with the DB-clock law, the structural dedupe, the audit seal, and the per-tenant catch-and-continue — the escalation EVENTS are append-only evidence) |
| `workflow.tasks.manage` | Manage the document-linked tasks (the TASK steps) / إدارة المهام المرتبطة بالمستندات | owner | tenant | no (the TASK steps ARE workflow_step_instances (D-11 — no seventh table); the completion write-back is the step's own act stamp) |
| `workflow.delegations.manage` | Administer all delegation windows tenant-wide / إدارة نوافذ التفويض على مستوى المنشأة | owner | tenant | **yes** (the administrative plane over every user's windows — the same circularity and G-67 laws apply; the per-user `workflow.delegate` key governs one's own windows only) |
| `workflow.settings.admin` | Administer the engine settings (the reminder cadence registry) / إدارة إعدادات محرك سير العمل | owner | tenant | no (the settings registry — `workflow.escalation_reminder_hours` the typed key, fail-closed defaults) |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.23–§3.29 precedent):
the `/api/v1/workflow/*` families land with the W-44…W-47 service waves, each route on the exact keys
above, and the web plane (W-48) on the same keys; the reports (W-49) ride the module's own read keys
per the §12 module-register reuse convention. Role grants per 0130 §2: the owner template holds all
nine; the accountant the ONE finance-read key (workflow.history.view — the timeline read plane on
the documents the finance roles already read; the operational keys stay owner-only — the act keys
are tenant-granted beyond the baseline).

> **[Dated 2026-11-27 (PHASE-052 W-43 — T-01 + T-02, the foundation wave; the owner's approval
> dispatch §1a): the nine keys seeded; ROUTE_PERMISSIONS stays 1,215 = 1,215.]** Migration 0130 §2
> seeds the catalog 357 → 366 with ZERO route rows added — the keys land first and the
> `/api/v1/workflow/*` families bind them as the W-44…W-47 service waves ship (the §3.23–§3.29
> keys-seed-first precedent; every future route-row addition carries its own dated note here, the
> 1,215 ledger discipline). The FIVE FEATURE FLAGS (`workflow.engine` · `workflow.definitions` ·
> `workflow.delegation` · `workflow.escalation` · `workflow.tasks`) grant to business + enterprise
> (0130 §3 — starter at the DECLARED NEUTRAL ZERO) with NO industry-template manifest enablements
> (D-04: the engine is a horizontal capability, plan-gated never template-gated — the capabilities
> matrix stays agreeing with zero delta) — the entitlement/authorization divergence above, the
> §3.26…§3.29 precedent. NO entitlements key-shape widening (the 0122 §4 class): every workflow flag
> is two-segment and matches the standing regex AND the manifest schema's module segment (the dated
> PHASE-052 amendment in packages/contracts adds `workflow` to the alternation — no third
> whole-module bare key; the two-key exception quality/trade stands untouched). Ledger-free by
> design: zero CoA markers, zero account purposes — the engine gates, it never posts.

### §3.31 `api` — public API & webhooks (PHASE-055; catalog 394 → 401 at W-82; the W-84 dated rename to api.* — the 0060 law)

The Public API & Webhooks Platform (CR-25, the approved master plan's D-03 — the owner's 2026-12-05
launch dispatch §1a): the tenant API keys (INV-040 — hashed storage, the raw shown exactly once),
the scopes mirroring the matrix verbatim, the outbound webhooks with the delivery console (UX-09),
and the read-only BI feeds. **THE NAMING RULING (the W-84 dated correction — the 0060 law, the
PHASE-052 W-43 ruling (ب) precedent VERBATIM): `platform.*` is the never-tenant-assignable
namespace (§3.10 + the identity-flows checklist's own law), and these are TENANT-plane settings
keys — they ship as `api.*`, NOT the phase doc §4's `platform.api.*` letter. The ROUTE PATHS keep
the `/api/v1/platform/api-keys` settings-plane grouping (paths are not keys); the FOUR FEATURE
FLAGS keep their `platform.api.*` entitlement-plane shape (plans.feature_keys — a different
namespace with its own catalog, where platform.* flags already live). The rename companion is
migration 0161 (0158's amended letter + the convergence slot).** **All seven keys seed in migration `0158` §1 (the W-82 foundation wave, 2026-12-05 — the
permission catalog extends 394 → 401; seed = mirror, zero drift from the first increment; the
W-84 dated rename to `api.*` rides the amended 0158 + the 0161 convergence companion — the
drift stays 401 = 401, the keys renamed, never added).** The
entitlement/authorization divergence (the §3.23–§3.30 precedent, deliberate): the FOUR FEATURE
FLAGS — `platform.api.keys` (the key management + the key-authenticated plane's base) ·
`platform.api.public` (the versioned `/api/public/v1/*` mirror) · `platform.api.webhooks` (the
outbound engine + the console) · `platform.api.bi_feeds` (the read-only OData-subset/CSV feeds) —
are the ENTITLEMENT keys: **per the phase doc §4's own explicit sentence ("the public API flag
defaults on for enterprise-tier templates only"), `platform.api.public` grants to the ENTERPRISE
plan row ONLY; the other three grant to business + enterprise (0158 §2). STARTER GETS NONE — the
declared neutral zero. NO industry-template manifest enablements (D-04: plan-gated, never
template-gated — the capabilities matrix stays agreeing with zero delta).** The seven keys below
are the AUTHORIZATION surface and ride ROLES (0158 §1) — never the plans. **The PUBLIC API SURFACE
ITSELF ADDS NO USER PERMISSIONS (the doc §4's own letter): it mirrors the EXISTING matrix through
key scopes — a key's scope set is a subset of the matrix keys, and the public routes require the
same permission their session-plane twins do (D-07/D-09). Ledger-free by design (red line §6.3):
the API platform records credentials and deliveries; it never posts — INV-040 is the phase's
ONLY reserved id (NO G, NO BR).**

| Permission | Description EN / AR | Minimal roles | Scope | Risky |
|------------|---------------------|---------------|-------|-------|
| `api.keys.manage` | Issue, list, and revoke the tenant API keys — INV-040's show-once raw, the SHA-256 at rest / إصدار مفاتيح API للمستأجر وعرضها وإلغاؤها | owner | tenant | **yes** (key issuance creates NON-USER credentials — the riskiest act on the plane; the raw key is shown exactly ONCE at creation and NEVER persisted, never logged (INV-040 — the closure grep + integration proof); revocation is immediate and the revoked key is frozen evidence) |
| `api.keys.rotate` | Rotate a key — the successor pair law (the successor issued and the old key revoked in ONE transaction; the raw successor shown once) / تدوير المفتاح: إصدار البديل وإلغاء القديم في معاملة واحدة | owner | tenant | **yes** (the rotation pair is one transaction — a rotated key can never stay live beside its successor; the audit trail carries both ids) |
| `api.allowlists.manage` | Manage the per-key IP allowlists — the exact-match law (the empty list = allow-all) / إدارة قوائم IP المسموحة للمفتاح: التطابق التام | owner | tenant | no (audited master data — but an allowlist edit changes who can present the key from where; the exact-match law, CIDR deliberately not shipped) |
| `api.webhooks.manage` | Manage the outbound webhook endpoints — the CRUD, enable/disable, the sealed secret rotation, and the manual resend / إدارة نقاط الويب-هوكس الصادرة | owner | tenant | **yes** (the endpoints receive the event-carried state export — a mistyped URL leaks data off-platform; the signing secret is SEALED at rest (the AES-256-GCM envelope), shown once at creation and rotation; the manual resend re-runs a delivered event under the same laws) |
| `api.deliveries.view` | View the webhook delivery console — the per-endpoint history and the payload viewer (UX-09) / عرض سجل التسليم لكل نقطة وعارض الحمولة | owner | tenant | no (read-only over the append-only delivery ledger — the payload viewer renders the recorded payload VERBATIM, never a re-fetch) |
| `api.usage.view` | View the API usage surfaces — the per-key window counters and the tier consumption / عرض استخدام الـ API وعدادات النوافذ | owner | tenant | no (read-only over the sliding-window counters — the DATA-SLOT law: the figures are the limiter's own reads, zero client-side recomputation) |
| `api.scopes.manage` | Pick a key's scope set at issuance — ⊆ the issuing principal's own permissions, mirroring the matrix / اختيار نطاقات المفتاح عند الإصدار | owner | tenant | **yes** (the privilege floor: a key can never hold a scope its issuer lacks; the offered set IS the issuing principal's own permission set — the matrix verbatim, never a parallel catalog) |
| `bi.read` | Read the BI feeds — the read-only OData-subset + CSV entity exports over the whitelisted surfaces (partners · items · invoices · journal lines), GET only — the scoped-key class for Power BI / Tableau extract clients (T-10) / قراءة خلاصات BI: تصدير الكيانات للقراءة فقط بمفتاح مخصص لأدوات التحليل | owner | tenant | no (a dedicated READ-ONLY scope class — the feed surface is GET-only by construction (the write verbs absent from the route registry); the feed's own injection floor: every field validated against the entity's frozen whitelist, every value a bound parameter) |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.23–§3.30 precedent):
the `/api/v1/platform/api-keys/*` and `/api/v1/platform/webhooks/*` session-plane families land
with the W-83/W-84/W-88 service waves, each route on the exact keys above; the web plane (W-91)
on the same keys; the reports (W-93) ride the module's own read keys per the §12 module-register
reuse convention. Role grants per 0158 §1 (the amended letter): the owner template holds all seven (the
integration-admin class — the 0152 ZATCA/ETA trio precedent: key issuance creates non-user
credentials); the accountant and the viewer get NONE (no route-bearing keys on those templates —
the W-66 whitelist drift class avoided by design).

> **[Dated 2026-12-05 (PHASE-055 W-82 — T-01, the foundation wave; the owner's launch dispatch
> §1a): the seven keys seeded; ROUTE_PERMISSIONS stays 1,383 = 1,383.]** Migration 0158 §1 seeds
> the catalog 394 → 401 with ZERO route rows added — the keys land first and the
> `/api/v1/platform/api-keys/*` + `/api/v1/platform/webhooks/*` families bind them as the
> W-83/W-84/W-88 service waves ship (the §3.23–§3.30 keys-seed-first precedent; every future
> route-row addition carries its own dated note here, the 1,383 ledger discipline). **[Dated
> 2026-12-05 (W-84 — the 0060 law rename): the seven keys ship as `api.*` — the identity-flows
> checklist caught the `platform.*` collision; 0158 amended + the 0161 convergence companion.]**
> The FOUR FEATURE FLAGS (`platform.api.keys` · `platform.api.public` · `platform.api.webhooks` ·
> `platform.api.bi_feeds` — the ENTITLEMENT plane, its own namespace) grant per 0158 §2 — public on ENTERPRISE only (the doc §4's own
> letter), the other three on business + enterprise, starter at the DECLARED NEUTRAL ZERO — with
> NO industry-template manifest enablements (D-04) and the closed-catalog registration riding the
> SAME increment at feature-catalog.ts (the W-73 honest-catch lesson). The public surface itself
> adds ZERO user permissions: the `/api/public/v1/*` mirror enforces the SAME permission keys
> this matrix already catalogues, resolved through key scopes (D-07/D-09 — the parity contract
> test proves it). Ledger-free by design: zero CoA markers, zero account purposes.

### §3.32 `billing` + `integrations` — payments & commerce integrations (PHASE-056; catalog 402 → 410 at W-97)

The Payments & Commerce Integrations phase (CR-26, the approved master plan's D-03 — the owner's
2026-12-06 launch dispatch §1a): the invoice payment links (the hosted-checkout rail — the
provider's page, the PCI scope out), the refunds with their reversal journals, the BNPL capture
with G-74's fee/installment cost entries, the commerce channel connections (Salla/Zid/Shopify/
WooCommerce over the PHASE-023 port), the store order staging with its never-auto-post match
ladder, the carrier shipments (Aramex/SMSA/DHL — S-13), the aggregator bank feeds into the
EXISTING bank reconciliation, and the marketplace SP-API documented paths. **All eight keys seed
in migration `0169` §1 (the W-97 foundation wave, 2026-12-06 — the permission catalog extends
402 → 410; seed = mirror, zero drift from the first increment).** Role grants per 0169 §1: the
owner template holds ALL EIGHT (the integration-admin class — the 0158 precedent: the connectors
create non-user credentials and money rails); **the accountant template the FOUR FINANCE KEYS**
(the 0142 precedent's finance-plane class: the money rails — payment links, refunds, BNPL, bank
feeds — are the accountant's own plane; the four integration-admin keys — channels, staging,
carriers, marketplaces — stay OWNER-ONLY); the viewer + the cashier get NONE. The
entitlement/authorization divergence (the §3.31 precedent, deliberate): the SIX FEATURE FLAGS —
`billing.payment_links` · `billing.bnpl` · `integrations.commerce` · `integrations.carriers` ·
`integrations.marketplaces` · `integrations.bank_feeds` (the doc §4's own two-segment underscore
shape, the F1 law) — are the ENTITLEMENT keys: business + enterprise (0169 §2; STARTER gets
none — the payments & commerce segment is the business-tier sellable-foundation promise this
wave completes). The doc §4's own "template-composable grants" letter recorded: the flags are
composable into industry templates (the manifest feature structure may enable them); NO
industry-template manifest enablement lands this wave — the capabilities matrix stays agreeing
with zero delta. The eight keys below are the AUTHORIZATION surface and ride ROLES — never the
plans.

| Key | Description / الوصف | Template grants | Scope | Notes |
|---|---|---|---|---|
| `billing.payment_links.manage` | Manage the invoice payment links — issue, list, cancel, and resend; the hosted-checkout rail (INV-041's posting rides the provider-event ledger, never this key's concern) / إدارة روابط دفع الفواتير: الإصدار والإلغاء وإعادة الإرسال عبر مسار الدفع المستضاف | owner, accountant | tenant | yes (the link lifecycle acts are the operator's own; the PAID state is the provider event's reflection — never a client act) |
| `billing.refunds.manage` | Manage the refunds against paid invoices — full and partial, posting the reversal journals / إدارة المرتجعات المالية للفواتير المدفوعة: كليّة أو جزئية بقيد عكسي | owner, accountant | tenant | yes (the refund posts a reversal journal through the ONE posting engine on its own source key; a refund webhook replay is inert by the provider-event dedup) |
| `billing.bnpl.manage` | Manage the BNPL capture — the Tamara/Tabby-style installment plans with G-74's fee and installment cost entries / إدارة التقاط التمويل بالتقسيط: خطط الأقساط بمحاسبة الرسوم وتكلفة التقسيط | owner, accountant | tenant | yes (the BNPL fees exist only as the provider's response or a documented fixture — never a fabricated tariff) |
| `integrations.channels.manage` | Manage the commerce channel connections — the OAuth connect, the token refresh, the disconnect, and the health surfaces (Salla/Zid/Shopify/WooCommerce) / إدارة اتصالات قنوات التجارة: الربط وتدوير الرموز والفصل وحالة الاتصال | owner | tenant | yes (the OAuth tokens are SEALED at rest — the 055 envelope pattern; the health floor reflects the REAL last-call outcome, never a fabricated healthy face) |
| `integrations.staging.manage` | Manage the store order staging — the import batches, the item match review queue, and the never-auto-post mapping to invoice drafts / إدارة استيعاب طلبات المتاجر: دفعات الاستيراد وقائمة مراجعة المطابقة والترحيل اليدوي لمسودات الفواتير | owner | tenant | **yes (the never-auto-post law: an unmatched SKU lands in the review queue and the mapping REFUSES until a human decides — D-11's floor)** |
| `integrations.carriers.manage` | Manage the carrier shipments — the rate quotes, the label generation, and the tracking milestones on the invoice (Aramex/SMSA/DHL) / إدارة شحنات الناقلين: عروض الأسعار وإنشاء الملصقات ومراحل التتبع على الفاتورة | owner | tenant | yes (the rate quotes are the carrier API's own response preserved verbatim — never a fabricated tariff; S-13's milestone notifications ride the 041 hub) |
| `integrations.bank_feeds.manage` | Manage the aggregator bank-feed imports into the existing bank reconciliation / إدارة استيراد كشوف البنوك عبر المجمّع إلى التسوية المصرفية القائمة | owner, accountant | tenant | yes (the statement lines land in the EXISTING bank_statements/bank_statement_lines — NO new reconciliation engine; the file_hash dedup the standing law) |
| `integrations.marketplaces.manage` | Manage the marketplace integration paths — the SP-API connection model and the ingestion configuration (Amazon/Noon) / إدارة مسارات تكامل الأسواق: نموذج الاتصال وإعدادات الاستيعاب | owner | tenant | no (the documented-paths surface: the Amazon/Noon SP-API guides + the ingestion configuration where the API permits — the placeholder-port law until verified credentials exist, no fabricated endpoints) |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.23–§3.31
precedent): the `/api/v1/billing/payment-links/*` + `/api/v1/integrations/*` session-plane
families land with the W-100…W-109 service waves, each route on the exact keys above; the web
plane (W-110) on the same keys; the reports (W-111) ride the module's own manage keys per the
§12 module-register reuse convention; the INBOUND payment webhook route joins the signature-
verified PUBLIC_ROUTES set at W-101 (the PHASE-014 billing webhook precedent — pre-auth,
HMAC-verified, never a session key).

> **[Dated 2026-12-06 (PHASE-056 W-97 — T-01, the foundation wave; the owner's launch dispatch
> §1a): the eight keys seeded; ROUTE_PERMISSIONS stays 1,402 = 1,402.]** Migration 0169 §1 seeds
> the catalog 402 → 410 with ZERO route rows added — the keys land first and the
> `/api/v1/billing/payment-links/*` + `/api/v1/integrations/*` families bind them as the
> W-100…W-109 service waves ship (the §3.23–§3.31 keys-seed-first precedent; every future
> route-row addition carries its own dated note here, the 1,402 ledger discipline). The SIX
> FEATURE FLAGS (the ENTITLEMENT plane, its own namespace) grant business + enterprise per
> 0169 §2 — starter at the DECLARED NEUTRAL ZERO — with the template-composable letter
> recorded (NO manifest enablement this wave) and the closed-catalog registration riding the
> SAME increment at feature-catalog.ts (the W-73 honest-catch lesson). Ledger-bearing by design
> THROUGH THE EXISTING SEAM ONLY: the payment rail posts receipts through the standing treasury
> receipt service at the event's processing seam (G-73's tie — INV-041's one-event-one-receipt
> floor), the refunds post reversal journals through the ONE posting engine — zero parallel
> posting paths, zero CoA markers, zero account purposes.

### §3.33 `analytics` — BI & Analytics (PHASE-057; catalog 410 → 416 at W-117)

The BI & Analytics phase (CR-27, the W-115 master plan's D-16): the governed-dataset report
builder (the dimension/measure picker over the code-level DATASETS registry — never raw SQL,
the W-116 assembly law), the self-service dashboards with their per-user/per-role widget
grids, the scheduled report delivery over the PHASE-041 channels (the honest F-7 closure —
cron → run → artifact → email/WhatsApp dispatch with retry evidence), the report alerts with
their dedupe windows (the inbox records ride the `analytics` notification category), the KPI
engine with its materialized snapshots, and the scoped, expiring, read-only share tokens.
**All six keys seed in migration `0179` §1 (the W-117 foundation wave, 2026-12-07 — the
permission catalog extends 410 → 416; seed = mirror, zero drift from the first increment;
the PERMISSION_SEED_MIGRATIONS list extends in the SAME change — the 0152 lesson).** Role
grants per 0179 §1: the owner template holds ALL SIX (the BI-admin class — the 0169
integration-admin precedent: the schedules create outbound delivery and the shares create
access tokens, the riskiest acts on the plane); the accountant + viewer + cashier get NONE
this wave (the boards' read surface rides the module's own manage keys — the 0169 viewer
precedent's own class). The entitlement/authorization divergence (the §3.32 precedent,
deliberate): the ONE FEATURE FLAG — `analytics.self_service` (the two-segment underscore
shape, the F1 law) — is the ENTITLEMENT key: business + enterprise (0179 §2; STARTER gets
none — the Stage-14 enterprise sellable-foundation promise). The template-composable letter
recorded: the flag may compose into industry templates; NO manifest enablement lands this
wave (the closed-catalog registration rides the SAME increment at feature-catalog.ts). The
six keys below are the AUTHORIZATION surface and ride ROLES — never the plans.

| Key | Description / الوصف | Template grants | Scope | Notes |
|---|---|---|---|---|
| `analytics.report_builder` | Build the governed-dataset reports — the dimension/measure picker, the structured picks, the live preview (never raw SQL — the W-116 assembly law) / بناء تقارير مجموعات البيانات المحكومة: منتقي الأبعاد والمقاييس والمعاينة الحية — لا SQL خام أبداً | owner | tenant | yes (every pick validated against the DATASETS whitelist; every value a bound parameter; unknown ids fail typed — the acceptance #1 law) |
| `analytics.dashboards` | Manage the self-service dashboards — the per-user and per-role widget grids and the KPI tiles / إدارة لوحات المعلومات الذاتية: شبكات الأدوات لكل مستخدم أو دور وبلاطات المؤشرات | owner | tenant | yes (the drag-and-drop persists per-user layouts; role layouts apply to new users; the KPI tiles read the materialized snapshots verbatim — zero recomputation) |
| `analytics.schedules` | Manage the scheduled report delivery — the cron register and the email/WhatsApp dispatch through the 041 channels (the F-7 closure's surface) / إدارة جدولة تسليم التقارير عبر كرون وقنوات البريد وواتساب — إغلاق F-7 | owner | tenant | yes (the dispatch rides the 041 outbox with its retry ladder; the delivery evidence per recipient lands in report_runs.delivery; DR-035-01 closed-with-code) |
| `analytics.alerts` | Manage the report alerts — the dataset/measure threshold conditions with the dedupe windows / إدارة تنبيهات التقارير: شروط العتبات مع نوافذ منع التكرار | owner | tenant | yes (a breach inside the dedupe window NEVER re-fires — the acceptance #3 law; the inbox records ride the `analytics` category) |
| `analytics.kpi_engine` | Manage the KPI engine — the definitions, the period grains, the targets, and the snapshot materialization / إدارة محرّك مؤشرات الأداء: التعريفات وحبيبات الفترات والأهداف وتجسيد اللقطات | owner | tenant | yes (a broken measure surfaces a readable FAILED+error snapshot — never a silent zero; the trend series read the snapshots ascending) |
| `analytics.shares` | Issue and revoke the scoped, expiring, read-only report share tokens / إصدار وإلغاء رموز مشاركة التقارير الموثقة المؤقتة للقراءة فقط | owner | tenant | yes (the token stored as its SHA-256, plaintext shown once; a revoked or expired token reads 404 — the acceptance #7 law) |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.23–§3.32
precedent): the `/api/v1/analytics/*` session-plane family lands with the W-118…W-121 service
waves, each route on the exact keys above; the web plane (W-122…W-127) on the same keys; the
public share-resolve route (the payment-links payer-URL pattern) joins PUBLIC_ROUTES at the
W-126 wave (pre-auth, token-resolved, read-only).

> **[Dated 2026-12-07 (PHASE-057 W-117 — T-02, the foundation wave; the owner's launch
> dispatch): the six keys seeded; ROUTE_PERMISSIONS stays 1,428 = 1,428.]** Migration 0179 §1
> seeds the catalog 410 → 416 with ZERO route rows added — the keys land first and the
> `/api/v1/analytics/*` family binds them as the W-118…W-121 service waves ship (every future
> route-row addition carries its own dated note here, the 1,428 ledger discipline). The ONE
> FEATURE FLAG (the ENTITLEMENT plane, its own namespace) grants business + enterprise per
> 0179 §2 — starter at the DECLARED NEUTRAL ZERO — with the template-composable letter
> recorded (NO manifest enablement this wave) and the closed-catalog registration riding the
> SAME increment at feature-catalog.ts (the W-73/W-97 honest-catch lesson).

> **[Dated 2026-12-08 (PHASE-057 W-128 — T-13, the docs wave; the routes-ledger note the
> W-117 record promised): the `/api/v1/analytics/*` family has LANDED.]** The service waves
> W-118…W-127 bound the six keys to their routes, every row with its own dated note at the
> ledger source: ROUTE_PERMISSIONS 1,428 → **1,473** (the builder executor + the KPI engine +
> the scheduled delivery + the alerts + the dashboards + the comparison + the export/shares
> + the saved-views self plane (+4) + the schedules/alerts/shares register reads) ·
> SESSION_ROUTES 31 → **35** (the W-127 saved-views self plane on the controller-level
> `analytics.self_service` feature gate — the notifications self-plane pattern) ·
> PUBLIC_ROUTES 18 → **19** (the W-126 public share-resolve route
> `GET /api/v1/public/analytics/shares/:token` — pre-auth, token-resolved, read-only, the
> payment-links payer-URL pattern). The web plane (W-122…W-127) rides the SAME keys on the
> five boards (NAV_ITEMS 151 → 156 — NAVIGATION_MODEL §1.16 rides the W-128 docs wave);
> the W-128 report contracts `analytics.schedule-deliveries` +
> `analytics.kpi-snapshot-history` gate on `analytics.schedules` ·
> `analytics.kpi_engine` respectively (REPORT_CATALOG's PHASE-057 rows, registry 146 →
> 148 — the §12 module-register reuse rule).

### §3.34 `identity` (federation) & `governance` — Enterprise Identity & Governance (PHASE-058; catalog 416 → 431 at W-133)

The Enterprise Identity & Governance phase (CR-28 + the v3.1/CR-46 extension, the W-132
master plan's D-19): the SSO configuration register (SAML metadata import with the
strict-verification harness + OIDC discovery with PKCE — the per-tenant test-this-configuration
button before activation), the SCIM 2.0 provisioning plane (the hashed, rotatable,
last-used-audited bearer tokens — the 055 api-keys class), the LDAP bridge (the server-side
connector profiles with the sealed bind credentials), the WebAuthn passkeys (the
challenge/verify enrollment with the clone-detection counter), the GDPR/CCPA data-subject
request register (the INV-042 anonymization — never a deletion), the marketing-consent
register (the 041 send-suppression check), the retention policies (the dry-run previews, the
legal-hold supremacy), the internal audit module (programs → engagements → findings with the
CAPA links), the corporate-risk register (L1-18), the fraud-detection rules engine (the
DETERMINISTIC substrate — the 064 fence) with its case queue, the real SoD matrix (beyond
`SELF_APPROVAL_BLOCKED`, evaluated at role-grant time), the audit-grade e-signature register
(append-only evidence), the signing-authority matrix (L1-13, effective-dated with the
time-boxed delegation), the board-resolutions register (L1-17), and the contractual-compliance
register (L1-19, with the renewal alerts). **All FIFTEEN keys seed in migration `0187` §1
(the W-133 foundation wave, 2026-12-08 — the permission catalog extends 416 → 431; seed =
mirror, zero drift from the first increment; the PERMISSION_SEED_MIGRATIONS list extends in
the SAME change — the 0152 lesson).** Role grants per 0187 §1: the owner template holds ALL
FIFTEEN (the governance-admin class — the 0179 BI-admin precedent); the accountant gets the
FOUR finance-adjacent keys (`governance.signatures` · `governance.authority` ·
`governance.resolutions` · `governance.contracts` — the audit-trail reads the finance plane
consumes); the viewer + cashier get NONE this wave (the boards' read surface rides the
module's own manage keys — the 0169 viewer precedent's own class). The
entitlement/authorization divergence (the §3.33 precedent, deliberate): the TWO FEATURE FLAGS
— `identity.enterprise_sso` + `governance.suite` (the two-segment underscore shape, the F1
law) — are the ENTITLEMENT keys: business + enterprise (0187 §2; STARTER gets none — the
Stage-14 enterprise gate). The template-composable letter recorded: a flag may compose into
industry templates; NO manifest enablement lands this wave (the closed-catalog registration
rides the SAME increment at feature-catalog.ts). The fifteen keys below are the
AUTHORIZATION surface and ride ROLES — never the plans. The SELF plane (own passkeys, own
session list) rides the session routes — the notifications self-plane pattern, NO permission
key for self resources.

| Key | Description / الوصف | Template grants | Scope | Notes |
|---|---|---|---|---|
| `identity.sso` | Manage the SSO configurations — the SAML metadata import and the OIDC discovery with the strict-verification harness and the test-this-configuration button / إدارة الدخول الموحد: بيانات SAML واكتشاف OIDC مع حرف التحقق الصارم وزر الاختبار | owner | tenant | yes (unsigned assertions, audience mismatches, and expired windows are typed rejections; domain verification is mandatory before activation — the §7 mitigation) |
| `identity.scim` | Manage the SCIM 2.0 provisioning plane — the token console (hashed, rotatable, last-used audited) and the provisioning audit / إدارة توفير SCIM: لوحة الرموز المختومة القابلة للتدوير مع تدقيق آخر استخدام | owner | tenant | yes (the token is SHA-256 hashed at rest, the plaintext shown ONCE; the token NEVER appears in logs — the 055 api-keys class) |
| `identity.ldap` | Manage the LDAP bridge configurations — the server-side connector profiles with the sealed bind credentials and the sync schedules / إدارة جسر LDAP: ملفات الموصل من جهة الخادم مع بيانات الدخول المختومة | owner | tenant | yes (server-side only — no direct browser LDAP, ever; the sync failures surface in the job console with actionable errors) |
| `identity.passkeys` | Administer the user passkeys — the enrollment register, the deactivation, and the recovery path (the self plane rides the session routes) / إدارة مفاتيح المرور: سجل التسجيل والتعطيل ومسار الاستعادة | owner | tenant | yes (the challenge is single-use server-side state; origin + RP ID binding at both registration and authentication; the sign-counter regression check — the clone-detection law) |
| `governance.dsr` | Manage the GDPR/CCPA data-subject-request register — the intake, the verification, the export and the INV-042 anonymization erase with the SLA clocks / إدارة سجل طلبات أصحاب البيانات مع ساعات SLA والإخفاء لا الحذف | owner | tenant | yes (the erase fulfillment is ANONYMIZATION, never deletion — the postings survive, the PII scrubs; a legal-held subject is untouched and the block is recorded) |
| `governance.consent` | Manage the marketing-consent register — the per-contact purpose/channel matrix behind the send suppression check / إدارة سجل موافقات التسويق: مصفوفة الغرض والقناة خلف فحص الإيقاف | owner | tenant | yes (the 041 channel sends perform the suppression check — the ADDITIVE filter class; absent consent rows never widen an existing behavior) |
| `governance.retention` | Manage the retention policies — the entity-class periods, the dry-run previews, the audited runs, and the legal-hold override (INV-042) / إدارة سياسات الاستبقاء مع المعاينة الجافة وأولوية الحجز القانوني | owner | tenant | yes (the journal-bearing classes are pinned to ANONYMIZE at the validation seam — a typed rejection on PURGE; the golden close-cycle test must stay green) |
| `governance.audit` | Manage the internal audit module — the programs, the engagements, and the findings with the CAPA links / إدارة وحدة التدقيق الداخلي: البرامج والتعهدات والملاحظات مع روابط التصحيح | owner | tenant | yes (the programs → engagements → findings depth ladder is the shape floor; the findings carry severity + the CAPA links) |
| `governance.risk` | Manage the corporate-risk register — the likelihood/impact axes, the mitigations, the owners, and the review cycles / إدارة سجل مخاطر المؤسسة: المحاور والتخفيف والمالك ودورات المراجعة | owner | tenant | yes (the review cycles feed the audit program — the L1-18 corporate-risk catalog's own binding) |
| `governance.fraud` | Manage the fraud-detection engine — the deterministic rules and the case queue with the investigation states and the disposition / إدارة محرك كشف الاحتيال: القواعد الحتمية وطابور الحالات | owner | tenant | yes (DETERMINISTIC ONLY — threshold + deviation-from-pattern; the AI anomaly detection stays with PHASE-064, the phase doc's own fence) |
| `governance.sod` | Manage the segregation-of-duties matrix — the role-pair conflicts, the compensating controls, and the exception approval path / إدارة مصفوفة فصل المهام: التعارضات والضوابط التعويضية ومسار الاستثناء | owner | tenant | yes (evaluated at role-grant time — a conflicting pair is blocked with a readable explanation; the exception records approver/reason/expiry and auto-lapses) |
| `governance.signatures` | Manage the audit-grade e-signature register — the requests, the append-only evidence, and the hash verification (never a licensed trust-service signature) / إدارة التوقيع الإلكتروني التدقيقي: الطلبات والأدلة الإضافية والبصمة | owner + accountant | tenant | yes (the document hash is the frozen anchor — a later mutation invalidates the signature VISIBLY; the events are append-only with IP/UA and the hash re-verification at every event) |
| `governance.authority` | Manage the consolidated signing-authority matrix — the role × document-type × ceiling register with the time-boxed delegation / إدارة مصفوفة صلاحيات التوقيع الموحدة مع التفويض المؤقت | owner + accountant | tenant | yes (the effective-dated surface generalizes the shipped BR-034 approval_policies; checked at e-signature time — a request outside the matrix is a typed rejection) |
| `governance.resolutions` | Manage the board & shareholder resolutions register — the bilingual texts, the attachments, and the append-only amendment history / إدارة سجل قرارات مجلس الإدارة والمساهمين والتعديلات الإضافية فقط | owner + accountant | tenant | yes (an amendment ADDS its entry, never rewrites — the append-only history; the authorized-transaction links are the polymorphic refs the service resolves) |
| `governance.contracts` | Manage the contractual-compliance register — the obligations across the contract families with the renewal alerts and the posture report / إدارة سجل الامتثال التعاقدي مع تنبيهات التجديد وتقرير الموقف | owner + accountant | tenant | yes (the obligation-level register across the SERVICE/PURCHASING/SUBCONTRACTOR families; the renewal alerts feed the notification center through the 041 ports) |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.23–§3.33
precedent): the `/api/v1/identity/federation/*` + `/api/v1/governance/*` session-plane
families land with the W-134…W-146 service waves, each route on the exact keys above; the
SELF plane (the passkey enrollment + the own-session reads) rides SESSION_ROUTES (the
notifications self-plane pattern); the SCIM plane (`/scim/v2`) is bearer-token authenticated
through its OWN middleware (the 055 public-api class — NOT PUBLIC_ROUTES, the token IS the
credential); the SSO login redirect + callback join PUBLIC_ROUTES (the pre-session class —
the callback resolves the tenant + configuration BEFORE any session exists).

> **[Dated 2026-12-08 (PHASE-058 W-133 — T-01, the foundation wave; the owner's launch
> dispatch): the fifteen keys seeded; ROUTE_PERMISSIONS stays 1,473 = 1,473.]** Migration
> 0187 §1 seeds the catalog 416 → 431 with ZERO route rows added — the keys land first and
> the `/api/v1/identity/federation/*` + `/api/v1/governance/*` families bind them as the
> W-134…W-146 service waves ship (every future route-row addition carries its own dated
> note here, the 1,473 ledger discipline). The TWO FEATURE FLAGS (the ENTITLEMENT plane,
> its own namespace) grant business + enterprise per 0187 §2 — starter at the DECLARED
> NEUTRAL ZERO — with the template-composable letter recorded (NO manifest enablement this
> wave) and the closed-catalog registration riding the SAME increment at feature-catalog.ts
> (the W-73/W-97 honest-catch lesson).

> **[Dated 2026-12-09 (PHASE-058 W-148 — T-15, the docs wave; the routes-ledger note the
> W-133 record promised): the federation + governance route families have LANDED.]** The
> service waves W-134…W-146 bound the fifteen keys to their routes, every row with its own
> dated note at the ledger source: ROUTE_PERMISSIONS 1,473 → **1,562** (the SSO
> configuration family + the SCIM console + the LDAP connector + the passkeys + the session
> center + the DSR/consent/retention/audit/risk/fraud/SoD/signature families + the v3.1
> authority/resolutions/contracts families) · SESSION_ROUTES 35 → **41** (the passkey
> self plane + the own-session reads — the notifications self-plane pattern) ·
> PUBLIC_ROUTES 19 → **22** (the W-135 SSO login redirect + callback — the pre-session
> class; the callback resolves the tenant + configuration BEFORE any session exists; the
> SCIM plane `/scim/v2` is bearer-token authenticated through its OWN middleware — the 055
> public-api class, NOT PUBLIC_ROUTES, the token IS the credential). The web plane (W-147)
> rides the SAME keys on the fourteen boards (NAV_ITEMS 156 → 170 — NAVIGATION_MODEL §1.17
> rides the W-148 docs wave); the W-148 report contracts `governance.dsr-register` +
> `governance.fraud-case-summary` gate on `governance.dsr` · `governance.fraud`
> respectively (REPORT_CATALOG's PHASE-058 rows, registry 148 → 150 — the §12
> module-register reuse rule).

### §3.35 `platform` — Platform Operations & Trust (PHASE-059; catalog 431 → 441 at W-153)

The Platform Operations & Trust phase (CR-29, the W-152 master plan): the per-tenant
backup/restore plane (the snapshot jobs + the recorded drills with the end-to-end
timings — H-19's honest closure), the full-data export bundles (the portability register
with the versioned schema manifest — TB-32), the tenant quotas (the four canon axes
with the warning thresholds and the BLOCK | WARN overage policy — never silent
degradation), the background-jobs console over pg-boss (the queue list, the audited
retries, the dead-letter inspection), the support ticket workspace (the agent side of
the public portal), the public status operations (the components + the incidents feed +
the SLA publication), the public knowledge base authoring (the bilingual pair law), the
FinOps cost views (the billing ingestion + the per-tenant/module allocation), the
cold-storage archival policies (with the documented restore-from-archive path), and the
sandbox lifecycle console (the 040 provisioning plane's expiry evidence). **All TEN keys
seed in migration `0195` §1 (the W-153 foundation wave, 2026-12-09 — the permission
catalog extends 431 → 441; seed = mirror, zero drift from the first increment; the
PERMISSION_SEED_MIGRATIONS list extends in the SAME change — the 0152 lesson).**

**Role grants per the 0060 law (carried verbatim from W-84, the 052 W-43 precedent):
platform.\* is NEVER tenant-assignable.** The TEN keys grant to the `platform_admin`
ROLE TEMPLATE ONLY (tenant_id NULL — the 0005 §platform_admin law: platform staff only,
never holds tenant roles; the identity-flows DB spec's platform-key pin extends in the
SAME increment: the platform_admin grant count 10 → 20). The owner/accountant/viewer/
cashier templates get NONE — a tenant user is 403 on every route these keys guard. The
TENANT-FACING reads (the in-app system-health panel, the own-quota usage view) ride
SESSION_ROUTES under the BR-039 derived-only pattern — never these keys. The
entitlement/authorization divergence (the §3.33/§3.34 precedent, deliberate): the ONE
FEATURE FLAG — `platform.ops_console` (the two-segment underscore shape, the F1 law) —
is the ENTITLEMENT key: business + enterprise (0195 §2; STARTER gets none). The public
trust surfaces (the status page, the support portal, the knowledge base) are UNGATED
PUBLIC ROUTES — the phase doc §4's own letter; the sandbox behavior is the 0060
tenant-kind plane, never a feature key.

| Key | Description / الوصف | Template grants | Scope | Notes |
|---|---|---|---|---|
| `platform.backups` | Manage the per-tenant backup + restore plane — the snapshot jobs, the recorded drills with the end-to-end timings, and the restore path (H-19) / إدارة النسخ الاحتياطي والاستعادة: المهام والتدريبات الموثقة بالتوقيتات ومسار الاستعادة | platform_admin | platform | yes (the drill rows carry the timings end-to-end — a restore without a recorded drill is a claim, not evidence; the artifact checksum byte-verifiable) |
| `platform.exports` | Manage the full-data export bundles — the portability register with the versioned schema manifest and the reconstruction drills (TB-32) / إدارة حزم التصدير الكامل: قابلية النقل مع قائمة المخطط وأدلة إعادة البناء | platform_admin | platform | yes (the reconstruction drill provisions a fresh tenant from the bundle — the honest proof; the entity counts reconcile against the manifest) |
| `platform.quotas` | Manage the tenant quotas — the four axes (storage/documents/API calls/report runs), the warning thresholds, and the BLOCK \| WARN overage policy / إدارة حصص المستأجرين: المحاور الأربعة وعتبات التحذير وسياسة التجاوز | platform_admin | platform | yes (a hard limit never cuts a paying tenant silently: the warnings fire at the thresholds, the BLOCK errors are clear, the WARN policy records the overage) |
| `platform.jobs` | Operate the background-jobs console — the pg-boss queue list, the retries, and the dead-letter inspection / تشغيل لوحة الوظائف الخلفية: الطوابير وإعادة المحاولة وفحص الرسائل الميتة | platform_admin | platform | yes (every retry/requeue action audited; the boss schema reads are the queue's own tables — the engine itself is never modified) |
| `platform.support` | Operate the support ticket workspace — the queue, the threading, the assignment, and the moderation / تشغيل مساحة تذاكر الدعم: الطابور والمحادثات والإسناد | platform_admin | platform | yes (a human marks SPAM — never an auto-drop; the message ledger is append-only evidence) |
| `platform.status` | Operate the public status surfaces — the components, the incidents feed, and the SLA publication / تشغيل صفحات الحالة العامة: المكونات وتغذية الحوادث ونشر اتفاقية الخدمة | platform_admin | platform | yes (the measured uptime is recorded evidence, never a promise; the internal-incident visibility choice is disclosed — publication is an act, not a default) |
| `platform.kb` | Author and moderate the public knowledge base — the bilingual pair law and the DRAFT → PUBLISHED ladder / تأليف وإدارة قاعدة المعرفة العامة الثنائية | platform_admin | platform | yes (PUBLISHED requires the full AR/EN pair — a public article is fully bilingual, the Arabic-first floor) |
| `platform.finops` | View the FinOps cost surfaces — the billing ingestion and the per-tenant/module allocation views / عرض أسطح تكاليف التشغيل: الاستيعاب وآراء التوزيع | platform_admin | platform | yes (the raw billing export line preserved verbatim; the ingestion idempotent by the natural key; the allocation formula documented) |
| `platform.archival` | Manage the cold-storage archival policies — the per-class registers and the restore-from-archive path / إدارة سياسات الأرشفة الباردة مع مسار الاستعادة | platform_admin | platform | yes (the archival NEVER deletes journal-bearing rows — the INV-042 discipline carried; the cold archive is an additional copy for the dormant classes) |
| `platform.sandboxes` | Operate the sandbox lifecycle console — the provisioning (the 040 plane) and the auto-expiry evidence / تشغيل لوحة دورة حياة الصناديق المعزولة وأدلة الانتهاء التلقائي | platform_admin | platform | yes (the auto-expiry sweep suspends through the lifecycle service's own rule-6 semantics — never a second suspend path; the demo-seed cleanup rides the offboarding substrate's documented path) |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.34
precedent): the `/api/v1/platform/{backups,exports,quotas,jobs,sandboxes,finops,archival}/*`
session-plane families land with the W-154…W-161/W-167 service waves, each route on the
exact keys above; the `/api/v1/platform/support/*` + `/api/v1/platform/status/*` +
`/api/v1/platform/kb/*` console families land with the W-162/W-163 service waves. The
PUBLIC trust reads (the status feed, the KB articles, the ticket submission + threading
reads) ride PUBLIC_ROUTES through the SECURITY DEFINER projections (the 0188 precedent —
each projection its own dated in-flight slot WITH its service wave) with rate limiting +
the in-house challenge on submission. The tenant-facing health panel + the own-quota
reads ride SESSION_ROUTES (the BR-039 derived-only pattern — every tenant member reads
their own aggregate; NO permission key, NO platform leak).

> **[Dated 2026-12-09 (PHASE-059 W-153 — T-01, the foundation wave; the owner's launch
> dispatch): the ten keys seeded; ROUTE_PERMISSIONS stays 1,562 = 1,562.]** Migration
> 0195 §1 seeds the catalog 431 → 441 with ZERO route rows added — the keys land first
> and the `/api/v1/platform/*` families bind them as the W-154…W-167 service waves ship
> (every future route-row addition carries its own dated note here, the 1,562 ledger
> discipline). The ONE FEATURE FLAG (the ENTITLEMENT plane) grants business + enterprise
> per 0195 §2 — starter at the DECLARED NEUTRAL ZERO — with the template-composable
> letter recorded (NO manifest enablement this wave) and the closed-catalog registration
> riding the SAME increment at feature-catalog.ts (the W-73/W-97 honest-catch lesson).
> The identity-flows platform-key pin extends in the same increment (the platform_admin
> template's grant count 10 → 20, the 0060 law's own proof site).

> **[Dated 2026-12-09 (PHASE-059 W-154 — T-02, the backup/restore service wave):
> ROUTE_PERMISSIONS 1,562 → 1,567 — the FIRST platform.* family binds its key.]** The
> `/api/v1/platform/backups` console family lands on the 0195-seeded `platform.backups`
> key (five session-plane routes: the snapshot job create · the tenant's register board ·
> the job detail · the QUEUED cancel act · the recorded-drill launch — H-19 closes on the
> recorded evidence). Platform-scoped: the FeatureEntitlementsGuard skips platform routes
> by its own law (the platform plane is permission-gated, not feature-gated); every row
> read rides the per-operation tenant scoping (`withTenantOnTx` on the platform UoW —
> the §3.10 precedent, never a blanket GUC); every console act audited on the platform
> ledger. The catalog stays 441 = 441 (no new keys); the platform_admin grant count stays
> 20 (the keys landed at W-153); the tenant-facing owner/viewer/accountant templates
> hold NONE of them (the 0060 law re-proven by the identity-flows checklist at the
> wave's gates).

> **[Dated 2026-12-10 (PHASE-059 W-157 — T-05, the quota engine wave):
> ROUTE_PERMISSIONS 1,572 → 1,577 — the THIRD platform.* family binds its key + the
> backup register gains its evidence export.]** The `/api/v1/platform/quotas` console
> family lands on the 0195-seeded `platform.quotas` key (four session-plane routes: the
> tenant's quota detail (the register row + the utilization bands) · the operator's
> config update (limits/enabled/policy/threshold — audited on the platform ledger; the
> counters NEVER touched) · the usage sweep run-now (the SAME implementation the
> scheduled `platform.quota-sweep` job rides — the F-7 law) · THE EVIDENCE EXPORT
> (`platform.quota-usage` through the reporting engine — the operator plane: the
> admin's own session permission set + the platformDriven exemption, never blocked by
> the tenant's budget, never consuming it)) + ONE backup-register route
> (`/api/v1/platform/backups/:tenantId/export` — `platform.backups`;
> `platform.backup-history`, the same operator plane). The report-run quota seam rides
> RunService.run (the tenant-session run REQUESTS bump + enforce; the platformDriven
> runs exempt); the API-call seam rides the W-85 limiter; the document seam rides the
> files upload-issuance path. The same platform-plane laws carry verbatim; the catalog
> stays 441 = 441 (zero new keys — the §12 module-register reuse) and the grant count
> stays 20.

> **[Dated 2026-12-09 (PHASE-059 W-155 — T-03, the export bundle wave):
> ROUTE_PERMISSIONS 1,567 → 1,572 — the SECOND platform.* family binds its key.]** The
> `/api/v1/platform/exports` console family lands on the 0195-seeded `platform.exports`
> key (five session-plane routes: the portability bundle create (JSON | CSV | BOTH per
> class over the documented catalog — the W-154 substrate shared) · the tenant's
> register board · the job detail (the entity-counts evidence the reconstruction
> drill reconciles against) · the QUEUED cancel act · THE DOWNLOAD presign — the A11
> tenant-prefix law holds: the URL can never fetch another tenant's object). The same
> platform-plane laws carry verbatim (the guard's skip, the per-operation scoping, the
> per-use audits); the catalog stays 441 = 441 and the grant count stays 20. TB-32's
> reconstruction proof (the fresh-tenant rebuild from the bundle) lives in the wave's
> own DB spec — the register's entity_counts is the reconciliation evidence.

### §3.36 `crm`/`sales`/`pricing`/`partners`/`portal` — Sales & CRM Depth (PHASE-060; catalog 442 → 453 at W-174 → 454 at W-184)

The Sales & CRM Depth phase (CR-30, the W-173 master plan — the Wave-4 opener): the
opportunity pipeline with the configurable per-tenant stages (S-01 — the board moves
with the audit trail; the weighted pipeline value INV-043 keeps consistent across every
surface), the campaigns with the member attribution and the ROI computation (S-02), the
sales targets with the vs-actual drill-through (S-03), the territories with the
partner/rep assignment windows (S-04), the volume rebates with the periodic accruals
(S-05 — G-75: the accrued liability matches the progress scale exactly at each period
close; the settlement by credit note), the contract price agreements with the resolution
precedence (S-06/S-18 — agreement > channel price > formula list > base list, the trace
breadcrumb on every priced line), the formula pricing with preview parity (S-07), the
governed channel registry (S-11), the drop-ship chain (S-21 — G-76: COGS at supplier
ship-confirm), the forecasting snapshots (S-17), the customer portal on the scoped-token
plane (S-20 — the 038 P-05 precedent), and the partner credit scoring that complements
the 039 dunning ladder. **All ELEVEN keys seed in migration `0206` §1 (the W-174
foundation wave, 2026-12-12 — the permission catalog extends 442 → 453; seed = mirror,
zero drift from the first increment; the PERMISSION_SEED_MIGRATIONS list extends in the
SAME change — the 0152 lesson).**

**Role grants — the tenant-plane family (never platform.\*)**: the OWNER template gets
ALL ELEVEN (the 0056 owner law); the ACCOUNTANT template gets the financial five
(`sales.targets` · `sales.forecasts` · `sales.rebates` · `pricing.agreements` ·
`pricing.rules` — the close-cycle reads); the SALES template gets the pipeline six
(`crm.opportunities` · `crm.campaigns` · `sales.targets` · `sales.territories` ·
`sales.forecasts` · `sales.channels` — the sales office's daily family); the
viewer/cashier/warehouse/payroll_officer templates get NONE. The
`portal.customer_accounts` key is the RISKY surface's own key (the account sees the
partner's financial documents — hence its own key, never folded into a broader one; the
0200 §4 owner-only reasoning carried): owner holds it; the delegation is a deliberate
owner act. The entitlement/authorization divergence: the TWO FEATURE FLAGS — `crm.depth`
+ `sales.customer_portal` — are the ENTITLEMENT keys: business + enterprise (0206 §2;
STARTER gets none; template-composable, NO manifest enablement this wave).

| Key | Description / الوصف | Template grants | Scope | Notes |
|---|---|---|---|---|
| `crm.opportunities` | Manage the opportunity pipeline — the configurable stages, the board moves with audit, the value/probability/owner register (S-01) / إدارة فرص البيع: المراحل القابلة للتهيئة واللوحة بحركات موثقة والقيمة والاحتمالية والمالك | owner, sales | tenant | yes (the stage transitions audited on the append-only ledger; the weighted value is INV-043's shared derivation — never five implementations) |
| `crm.campaigns` | Manage the marketing campaigns — the member attribution and the cost register feeding the ROI computation (S-02) / إدارة الحملات التسويقية: انتساب الأعضاء وسجل التكاليف لحساب العائد | owner, sales | tenant | yes (the attribution window documented + tested; the costs are a memo register — never auto-posted) |
| `sales.targets` | Manage the sales targets — rep/team/territory × period with the vs-actual aggregation (S-03) / إدارة أهداف المبيعات: مندوب أو فريق أو منطقة في فترة مع مقارنة الفعلي | owner, accountant, sales | tenant | yes (the vs-actual reads ride the 057 dataset law — NO raw SQL at the surface; the TEAM axis's free-label bridge documented) |
| `sales.territories` | Manage the sales territories — the geographic tree and the partner/rep assignment windows (S-04) / إدارة مناطق البيع: الشجرة الجغرافية ونوافذ الإسناد | owner, sales | tenant | yes (the overlap CHECK is the service layer's own clear typed error — the window algebra never a silent last-write-wins) |
| `sales.forecasts` | Manage the sales forecast snapshots — the weighted pipeline and the history baseline per period (S-17) / إدارة لقطات التوقع: خط الأنابيب المرجّح وخط الأساس لكل فترة | owner, accountant, sales | tenant | yes (the snapshots are append-only — the history is honest; the INV-043 consistency suite covers the forecast surface) |
| `sales.rebates` | Manage the volume rebate agreements — the append-only scales, the periodic accruals (G-75), and the credit-note settlements (S-05) / إدارة اتفاقيات الخصومات: المقاييس والاستحقاقات والتسوية بإشعار دائن | owner, accountant | tenant | yes (the accrual posts through the POSTING ENGINE at the period close; the settlement preview before posting; the agreement versions append-only) |
| `sales.channels` | Manage the governed sales-channel registry with per-channel pricing (S-11) / إدارة سجل قنوات البيع المحكوم بتسعير لكل قناة | owner, sales | tenant | yes (the migration-off-free-text law: historical documents keep their text verbatim; NEW documents bind the registry by id) |
| `pricing.agreements` | Manage the contract price agreements — validity windows, quantity bounds, priority; the first layer of the resolution precedence (S-06/S-18) / إدارة اتفاقيات الأسعار: الصلاحية وحدود الكمية والأولوية | owner, accountant | tenant | yes (the resolution runs at QUOTE/ORDER time and freezes into the document; posted documents immutable; the rollout feature-flagged per tenant) |
| `pricing.rules` | Manage the price-list formula rules — cost + margin + rounding with evaluation order and preview parity (S-07) / إدارة قواعد صيغ القوائم: التكلفة والهامش والتقريب | owner, accountant | tenant | yes (evaluation at READ time — the lists stay the frozen register; preview parity the tested law) |
| `partners.credit_scoring` | Operate the partner credit-scoring console — the automated review triggers and the score history; complements the dunning ladder / تشغيل لوحة التقييم الائتماني: محفزات المراجعة وسجل النتائج | owner | tenant | yes (the class flip rides the 039 service's own path — never a second write path; the review tasks ride the crm_tasks substrate) |
| `portal.customer_accounts` | Manage the customer-portal accounts — the contact-scoped invitations on the hashed-token plane; the risky surface with its own key (S-20) / إدارة حسابات بوابة العملاء: دعوات بنطاق جهة الاتصال عبر رموز ملبّدة | owner | tenant | yes (NEVER a staff session, NEVER identity-inheritance — the RLS attack tests prove the account sees ONLY its partner's documents; the one-time token reveal at invite) |
| `sales.drop_ship` | Manage the drop-ship chain — order line → supplier PO → ship-confirm (G-76) → customer billing (S-21) / إدارة سلسلة البيع من الباطن: سطر الطلب إلى أمر شراء المورد إلى تأكيد الشحن ثم فوترة العميل | owner, sales | tenant | yes (the ship-confirm posts the G-76 COGS journal through the POSTING ENGINE — the standing accounting keys govern the posting act itself; the chain's immutable shipped history refuses cancels; the supplier PO rides the EXISTING purchasing plane's own floors) |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.34/§3.35
precedent): the `/api/v1/crm/opportunities` + `/api/v1/crm/campaigns` families land with
the W-175/W-177 service waves; the `/api/v1/sales/{targets,territories,forecasts,rebates,channels}`
families with the W-178…W-185 waves; the `/api/v1/pricing/{agreements,rules}` families
with the W-180/W-181 waves; the `/api/v1/partners/credit-scores` console with the W-187
wave; the `/api/v1/portal/accounts` management console with the W-186 wave — each route
on the exact keys above. The customer portal's OWN login is the ONE public pre-session
route (its definer slot per the 0188/0198 precedent lands WITH the W-186 portal wave);
the portal's post-login reads ride the SCOPED token plane — never ROUTE_PERMISSIONS,
never a staff session.

> **[Dated 2026-12-12 (PHASE-060 W-174 — T-01, the foundation wave; the owner's launch
> dispatch): the eleven keys seeded; ROUTE_PERMISSIONS stays 1,607 = 1,607.]** Migration
> 0206 §1 seeds the catalog 442 → 453 with ZERO route rows added — the keys land first
> and the families bind them as the W-175…W-187 service waves ship (every future
> route-row addition carries its own dated note here, the 1,607 ledger discipline). The
> TWO FEATURE FLAGS (the ENTITLEMENT plane) grant business + enterprise per 0206 §2 —
> starter at the DECLARED NEUTRAL ZERO — with the template-composable letter recorded
> (NO manifest enablement this wave) and the closed-catalog registration riding the SAME
> increment at feature-catalog.ts (the W-73/W-97 honest-catch lesson).

> **[Dated 2026-12-12 (PHASE-060 W-184 — T-11, the drop-ship wave): the ONE key seeded
> at 0210 §3; the catalog 453 → 454; ROUTE_PERMISSIONS 1,675 → 1,680.]** Migration 0210
> §3 seeds `sales.drop_ship` (the TWELFTH key of this section — the drop-ship chain
> console's own key, granted owner + sales; the G-76 journal is a posting-engine act
> under the standing accounting keys, never this key's scope) and the FIVE routes bind
> it at the SAME wave's controller (`/api/v1/sales/drop-ships` list/create/get + the
> `:id/ship-confirm` + `:id/bind-billing` — keys-seed-first honored inside one
> increment). The 2196 `DROP_SHIP_TRANSIT` template marker + the
> `sales_order_lines.fulfillment_mode` axis land in the same migration; the drift CLI's
> seed list extends in the SAME change (the 0152/W-134 lesson).

### §3.37 `pos` — POS & Retail Depth (PHASE-061; catalog 454 → 459 at W-193)

The FIVE back-office keys of the POS & Retail Depth family (CR-31 — S-08/S-09 ·
IN-11/IN-12 · N-16). **The least-privilege floor (the plan's own reading,
disclosed): the cashier's checkout-level acts — the points earn/redeem, the
gift-card tender, the e-receipt toggle, the scale scan — ride the EXISTING
`pos.sales.sell` key (the sale act carries them); the five NEW keys gate the
back-office admin planes only.**

**Role grants — the tenant-plane family (never platform.\*)**: the OWNER template gets
ALL FIVE (the 0056 owner law); the ACCOUNTANT template gets the financial two
(`pos.loyalty` + `pos.gift_cards` — the liability family the close reads: G-77's
per-account ledger equation + G-78's GL tie); the sales/cashier/warehouse/viewer/
payroll_officer templates get NONE. The `pos.api_tokens` key is the RISKY surface's
own key (a token pushes orders into POS sessions — hence its own key never folded
into a broader one; the 0200 §4 owner-only reasoning carried): owner holds it; the
delegation is a deliberate owner act. The entitlement/authorization divergence: the
ONE FEATURE FLAG — `pos.retail_suite` — is the ENTITLEMENT key: business + enterprise
(0215 §2; STARTER gets none; template-composable, NO manifest enablement this wave).

| Key | Description / الوصف | Template grants | Scope | Notes |
|---|---|---|---|---|
| `pos.loyalty` | Manage the loyalty programs — the earn rules, the tier ladder, the expiry policy, the per-customer accounts and the earn/redeem/expire ledger (S-08) / إدارة برامج الولاء: قواعد الكسب والمستويات والانتهاء وحسابات العملاء وسجل الكسب والاستبدال | owner, accountant | tenant | yes (G-77 at every sweep: earned = redeemed + expired + outstanding per account; the earn/redeem journals post through the POSTING ENGINE at the documented valuation rate — the GL shadow tie) |
| `pos.gift_cards` | Manage the gift cards — the issue/top-up/redeem/expire register and the liability reconciliation (S-09) / إدارة بطاقات الهدايا: الإصدار والشحن والاستبدال والانتهاء مع تسوية الالتزام | owner, accountant | tenant | yes (INV-044: the balance NEVER negative — the service's SELECT-FOR-UPDATE bound + the DB CHECK floor + the offline over-spend AUTO-REVERSAL; G-78 at each period close: the GIFT_CARD_LIABILITY GL balance = Σ outstanding card balances) |
| `pos.hardware` | Manage the cashier hardware profiles — the printers, drawers, displays, scales and label printers over WebUSB/WebSerial or the desktop bridge (IN-12) / إدارة عتادة الكاشير: الطابعات والأدراج والشاشات والموازين عبر WebUSB/WebSerial أو جسر سطح المكتب | owner | tenant | yes (capability detection + per-profile command overrides + the bridge fallback + the test actions that prove each device at configuration time; the label printer carries the raw-bytes path the 062 template designer consumes) |
| `pos.api_tokens` | Manage the external-POS API tokens — the scoped, rotatable credentials for third-party order push (N-16/IN-11); the risky surface with its own key / إدارة رموز واجهة نقاط البيع الخارجية: رموز بنطاقات قابلة للتدوير لدفع الطلبات | owner | tenant | yes (SHA-256 hashed at rest, the show-once reveal, the orders:push/catalog:read scopes, the per-token rate limits, the rotation pairs — the 055 api_keys precedent; the push endpoint rides PUBLIC_ROUTES + the token plane, never a staff session) |
| `pos.e_receipts` | Manage the e-receipt settings — the email/WhatsApp dispatch defaults and the channel message log reads / إدارة إعدادات الإيصالات الإلكترونية: قنوات البريد وواتساب وسجل الرسائل | owner | tenant | yes (every dispatch through the 041 OutboxService port — BR-067, never a second send path; the POS_E_RECEIPT source rows ARE the dispatch records; the transactional consent policy documented — no suppression on a receipt) |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.36
precedent): the `/api/v1/pos/loyalty` + `/api/v1/pos/gift-cards` admin families land
with the loyalty/gift-card service waves; the `/api/v1/pos/hardware` profiles/panel
family with the hardware wave; the `/api/v1/pos/api-tokens` console with the ext-API
wave — each route on the exact keys above. The external order-push endpoint
`/api/v1/pos/external/orders` rides PUBLIC_ROUTES + the token plane (the 055
public-auth precedent — the presented token IS the credential); the scale parse
endpoint gates on `pos.sales.sell` (the cashier act, never an admin key).

> **[Dated 2026-12-12 (PHASE-061 W-193 — T-01, the foundation wave; the owner's launch
> dispatch): the five keys seeded; ROUTE_PERMISSIONS stays 1,693 = 1,693.]** Migration
> 0215 §1 seeds the catalog 454 → 459 with ZERO route rows added — the keys land first
> and the families bind them as the service waves ship (every future route-row
> addition carries its own dated note here, the 1,693 ledger discipline). The ONE
> FEATURE FLAG (the ENTITLEMENT plane) grants business + enterprise per 0215 §2 —
> starter at the DECLARED NEUTRAL ZERO — with the template-composable letter recorded
> (NO manifest enablement this wave) and the closed-catalog registration riding the
> SAME increment at feature-catalog.ts (the W-73/W-97 honest-catch lesson).

> **[Dated 2026-12-14 (PHASE-061 W-205 — T-15, the docs + full-local-gates wave): the
> writer waves' route binds recorded per this section's own ledger discipline —
> ROUTE_PERMISSIONS 1,693 → 1,719 across the service waves.]** W-194 the loyalty
> console's NINE routes (1,693 → 1,702) · W-195 the customer tier display — the
> partner loyalty summary read (→ 1,703) · W-196 the gift-card console's SIX routes
> (→ 1,709; the e-receipt wave W-198 added NO route row — the checkout toggle is the
> sale schema's additive field riding the existing sale path) · W-199 the token-admin
> FOUR routes (→ 1,713) · W-201 the scale parse (→ 1,714 — on the STANDING
> `pos.sales.sell`, the cashier act, never an admin key) · W-202 the hardware-profile
> FOUR routes (→ 1,718) · W-203 the liability read (→ 1,719 — the standing count,
> drift 459 = 459; every bind on the 0215-seeded keys or the standing sale-family
> key, NO new permission key since W-193).

### §3.38 `ux`/`platform` — UX Excellence & Document Design (PHASE-062; catalog 459 → 467 at W-209)

The EIGHT keys of the UX Excellence & Document Design family (CR-32 — TB-01…TB-22 ·
FD-01…FD-35 · PP-01…PP-34 · UX-02…UX-18 · H-23 · the v3.1 L1-21 batch-operations
binding · the v3.2 R-08/R-12/R-13/R-14 extension). **The least-privilege floor (the
plan's own reading, disclosed): dark mode, personalization, ⌘K, the realtime channel,
the PWA shell, the guidance layer, saved views, and the column chooser ride the
EXISTING keys + the session plane — core UX, never new permission walls; the EIGHT
NEW keys gate the admin/management planes only.**

**Role grants — the tenant-plane family**: the OWNER template gets ALL EIGHT (the
0056 owner law); the ACCOUNTANT gets `ux.print-templates.manage` (the payslip/
statement family the close reads — FD-23's missing template); the SALES template gets
`ux.comments.create` (the record-collaboration plane); the purchasing/warehouse/cashier/
viewer/payroll_officer templates get NONE. `platform.branding.manage` + `platform.
locales.manage` are the tenant's OWN white-label acts (the branding/locales planes
ride the owner's commercial decisions — never the platform staff console's keys).
The entitlement/authorization divergence: the FOUR FEATURE FLAGS — `ux.excellence_
suite` · `ux.print_studio` · `platform.theming.branding` · `platform.theming.locales`
— are the ENTITLEMENT keys: business + enterprise (0228 §2; STARTER gets none;
template-composable, NO manifest enablement this wave). Dark mode + the core
personalization/realtime/guidance planes ride NO flag (the accessibility floor —
TB-13's own letter; every plan, disclosed at the master plan D-04).

| Key | Description / الوصف | Template grants | Scope | Notes |
|---|---|---|---|---|
| `ux.print-templates.manage` | Manage the print-template designer — the per-document-type layouts, the payslip template, the watermarks and DRAFT stamps, the batch print, and the reprint-with-reason log (FD-21…FD-27) / إدارة مصمم قوالب الطباعة: التخطيطات وقالب كشف الراتب والعلامات المائية والطباعة الجماعية وسجل أسباب إعادة الطباعة | owner, accountant | tenant | yes (templates render through the EXISTING print pipeline, never beside it; a reprint REQUIRES a reason logged in print_events — FD-26's own floor) |
| `ux.labels.manage` | Manage the barcode label templates — the paper sizes, the barcode kinds, and the field mapping; the print path rides the ESC/POS label builders (FD-29) / إدارة قوالب ملصقات الباركود: الأحجام وأنواع الرموز وربط الحقول | owner | tenant | yes (the label printer path consumes the W-202 ESC/POS builders — the 061 handoff honored verbatim) |
| `ux.comments.create` | Create the record comments with the @mentions — the per-record collaboration plane (FD-15/FD-16) / إنشاء تعليقات السجلات مع ذكر المستخدمين | owner, sales | tenant | yes (visibility follows the record's own permissions at the seam; @mentions notify through the realtime channel with the 041 inbox fallback; soft delete only) |
| `ux.comments.moderate` | Moderate the record comments — the edit and the soft-delete of others' comments (FD-15) / إدارة تعليقات السجلات: تعديل وحذف تعليقات الآخرين | owner | tenant | yes (the moderation acts stamp edited_at/deleted_at — never a hard delete; the audit trail intact) |
| `ux.bulk-operations.execute` | Execute the batch operations — the bulk runner with the per-row permission re-check, the live progress, and the reversal-only undo (FD-01/FD-10) / تنفيذ العمليات الجماعية: فحص الصلاحية لكل صف والتقدم الحي والتراجع بالعكس فقط | owner | tenant | yes (the L1-21 batch-operations home: the INTERSECTION LAW — the menu exposes only the operations the user is permitted on EVERY selected row, re-checked SERVER-SIDE at execution; the undo composes the house reversal-only pattern, never mutating posted rows) |
| `ux.attachments.manage` | Manage the unified attachments panel — the ECM-style folders and the version chains over the file register (FD-17) / إدارة لوحة المرفقات: المجلدات وسلسلة الإصدارات | owner | tenant | yes (the R-08 central-DMS home since v3.2/CR-50 — ONE surface over the delivered file_objects table, the folders/versions additive columns) |
| `platform.branding.manage` | Manage the tenant white-label branding — the logo, the brand colors, and the login-screen configuration; the risky commercial plane with its own key (TB-03) / إدارة الهوية البيضاء للمستأجر: الشعار والألوان وشاشة الدخول | owner | tenant | yes (plan-gated by platform.theming.branding — a non-entitled tenant cannot enable it, fail-closed per CR-36 f; the brand colors constrained to token slots with the automatic accessible fallback — TB-13) |
| `platform.locales.manage` | Manage the locale packs — the installable additional-locale data planes (H-23) / إدارة حزم اللغات: بيانات اللغات الإضافية القابلة للتثبيت | owner | tenant | yes (the packs are DATA outside the code; AR/EN stay canonical — the parity rule stays AR/EN-only and the boundary documented; plan-gated by platform.theming.locales) |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.36/§3.37
precedent): ZERO route rows this wave — the keys land first (0228 §1) and the families
bind them as the service waves ship (every future route-row addition carries its own
dated note here, the 1,719 ledger discipline). The ⌘K expansion arms ride the EXISTING
search endpoints' session plane; the WS handshake rides the session plane (never a
route row); the PWA manifest is a static asset (never a route row).

> **[Dated 2026-12-13 (PHASE-062 W-209 — T-01, the foundation wave; the owner's launch
> dispatch): the eight keys seeded; ROUTE_PERMISSIONS stays 1,719 = 1,719.]** Migration
> 0228 §1 seeds the catalog 459 → 467 with ZERO route rows added — the keys land first
> and the families bind them as the service waves ship (every future route-row
> addition carries its own dated note here, the 1,719 ledger discipline). The FOUR
> FEATURE FLAGS (the ENTITLEMENT plane) grant business + enterprise per 0228 §2 —
> starter at the DECLARED NEUTRAL ZERO — with the template-composable letter recorded
> (NO manifest enablement this wave) and the closed-catalog registration riding the
> SAME increment at feature-catalog.ts (the W-73/W-97 honest-catch lesson).

> **[Dated 2026-12-14 (PHASE-062 W-221 — T-13, the guidance layer; SESSION_ROUTES 65
> → 69): the guidance family's FOUR self-routes — ROUTE_PERMISSIONS stays 1,719.]**
> The first-10-minutes checklist's own-state read + the idempotent act stamp
> (`GET/POST /api/v1/ux/onboarding/checklist[/:act]` — the caller's OWN row, the
> userId from the session; the stamp posture is the wizard's journey_state precedent:
> guidance state, never a gate), the in-app changelog's published-only read
> (`GET /api/v1/ux/changelog` — every tenant member; the authoring plane rides 065's
> public-feed binding, NO key seeded and none added — the zero-drift law), and the
> problem-report insert (`POST /api/v1/ux/problem-reports` — FD-34's register, the
> status ladder belongs to the support workflow). NO permission key, NO feature flag
> (the 0228 least-privilege floor's own letter: the guidance layer rides the session
> plane — the accessibility floor, every plan, TB-13's own reading).

> **[Dated 2026-12-14 (PHASE-062 W-225 — T-16, the docs wave; the family's ledger
> closed at the delivered head W-209…W-224): THE SEED LIST verified + the service
> waves' route bindings documented — the drift 467 = 467 (matrix = seed, the CLI
> re-run at the docs wave) · ROUTE_PERMISSIONS 1,742 · SESSION_ROUTES 73 ·
> PUBLIC_ROUTES 33.]** The eight-key seed (0228 §1) verified delivered exactly as
> seeded — the drift CLI reads matrix 467 = seed 467, zero-drift from the first
> increment, seed = mirror. The guarded routes the service waves bound (keys-seed-first,
> the 1,719 ledger discipline — every landing wave's dated note rode the code file's
> own ledger at `route-permissions.ts`): `platform.branding.manage` →
> `PUT /api/v1/ux/branding` (W-211) · `ux.bulk-operations.execute` → the batch
> runner's three writes `POST /ux/bulk-operations` + `:id/undo` + `:id/cancel`
> (W-212) · `ux.comments.create` → `POST /ux/records/:recordType/:recordId/comments`
> (W-216) · `ux.attachments.manage` → the folder + supersede PUTs on the record's
> attachment (W-216) · `ux.print-templates.manage` →
> `PUT /ux/print/templates/:docType` (W-218) · `ux.labels.manage` → the
> `PUT/DELETE /ux/print/labels[:id]` pair (W-218) · `platform.locales.manage` → the
> install/update/uninstall family `POST/PUT/DELETE /ux/locale-packs[:id]` (W-222) ·
> `ux.comments.moderate` carries NO route row by design — the moderation act rides
> the session-plane comment edit/delete routes with the author-or-moderate floor
> enforced AT THE SERVICE SEAM (the least-privilege floor's own letter). The 062
> surfaces binding EXISTING families' keys (never new keys — the drift stayed
> 467 = 467 at every wave): the copy-as-template act on `sales.invoices.create`
> (W-214 — a duplicate IS a create) · the FOUR ⌘K search arms on their families'
> own view keys — `sales.invoices.view` · `accounting.journal_entries.view` ·
> `files.view` · `reporting.reports.run` (W-219; the search-endpoint law: each arm
> its family's own view key AT THE ROUTE — the plan's session-plane reading honestly
> re-bound by the delivered law, disclosed) · the read-only message-log window on
> `communication.templates.manage` (W-220) · the sync-conflicts console on
> `sync.settings.manage` (W-223) · the maps composition read on
> `distribution.routes.manage` (W-224). The self/public planes: SESSION_ROUTES
> 42 → 73 (the ux family's thirty-one self-plane rows: the preferences pair, the
> branding read, the bulk reads, the drafts trio, the record timeline/comments/
> attachments reads, the print studio's reads + payslip render/batch/PDF + the label
> register, the realtime ticket/digest/seen-stamp, the guidance four, the
> locale-packs reads, the maps config) and PUBLIC_ROUTES 32 → 33 (the ONE pre-auth
> branding summary — public-safe fields only, never secrets; the master plan §0b's
> "PUBLIC_ROUTES 32 UNCHANGED" reading honestly superseded by the delivered W-211
> login-screen law, disclosed). THE HONEST DISCLOSURE (the narrative-count class the
> file's own W-216 note disclosed once, re-hit and disclosed here): the later waves'
> narrative route counts drifted — W-222's ledger note claimed "ROUTE_PERMISSIONS
> 1,719 → 1,722" (the standing count was 1,735), W-223's "1,722 → 1,725" and
> W-224's "1,728 → 1,729" chained on the wrong bases — the actual array counts run
> 1,738 → 1,741 → 1,742; the counts re-derived from the file at this docs wave (the
> tsx recount, both sides of the ledger): **ROUTE_PERMISSIONS 1,742 (1,719 + 23: the
> eight-key family's thirteen route rows — ux.comments.moderate the only key with none,
> by design — + the duplicate act + the four ⌘K arms + the message-log read + the
> conflicts trio + the maps read) · SESSION_ROUTES 73 ·
> PUBLIC_ROUTES 33**. The WS handshake rides the session plane inside the gateway
> (never a route row — the 0226 disclosure); the PWA manifest is a static asset
> (never a route row). The code file's own drifted narrative notes remain repairable
> at the next code-bearing wave — never at a docs-only wave (disclosed).

### §3.39 `localization` — Gulf & Arabic Differentiators (PHASE-063; catalog 467 → 472 at W-230)

The FIVE keys of the localization family (CR-33 — DF-01…DF-06 · DF-10 · DF-54 · IN-05 ·
OA-01; the master plan's §0b honest inventory). **The least-privilege floor (the plan's
own reading, disclosed): the per-user rendering — calendar mode, numerals, the Tafqeet
line on prints — rides the session plane + the 062 preference surfaces on EVERY plan,
NEVER a permission wall (the 062 accessibility-floor precedent); the FIVE keys gate the
admin/management planes only.**

**Role grants — the tenant-plane family:** the OWNER template gets ALL FIVE (the 0056
owner law); the ACCOUNTANT gets `localization.calendar.manage` (the closing checklist's
Hijri labels + the period mapping are the close's own surface) + `localization.
islamic-finance.post` (the posting plane — an accountant posting an owner-authored
contract is exactly the SoD shape the phase doc's own law names); the sales/purchasing/
warehouse/cashier/viewer/payroll_officer templates get NONE. The entitlement/authorization
divergence: the FIVE FEATURE FLAGS — `localization.hijri` (+ the
`localization.hijri.prayer_hints` sub-flag riding its parent family's grant, disclosed)
· `localization.tafqeet` · `localization.seasons` · `localization.islamic_finance` ·
`localization.jofotara` — are the ENTITLEMENT keys: business + enterprise (0231 §2;
STARTER gets none — the 062 F1 law; template-composable, NO manifest enablement this
wave). The per-user rendering preference itself rides the session plane on every plan.

| Key | Description / الوصف | Template grants | Scope | Notes |
|---|---|---|---|---|
| `localization.seasons.manage` | Manage the season packs — the Ramadan/Hajj/Eid/custom windows, the seasonal budget templates consumed by the existing budgeting planes, the demand profiles feeding the 043 reorder suggestions, and the shift patterns the 045 roster engine consumes (DF-02) / إدارة حزم المواسم: نوافذ رمضان والحج والعيد والقوالب الموسمية وملفات الطلب وأنماط الوردية الموسمية | owner | tenant | yes (the budget templates + shift patterns are DATA the EXISTING engines consume through their own hooks — never a parallel budgets table, never a second roster engine; the demand profiles feed the EXISTING MRP engine, 063 never re-implements reorder math) |
| `localization.calendar.manage` | Manage the dual-calendar tenant configuration + the closing-checklist Hijri labels and notes (DF-01; the per-USER calendar preference rides the session plane — never this key's wall) / إدارة إعدادات التقويم المزدوج وملصقات التقويم الهجري في قائمة الإقفال المالي | owner, accountant | tenant | yes (a DISPLAY + filtering layer ONLY — the fiscal periods stay Gregorian, the phase doc's own out-of-scope law: no second fiscal-calendar engine; the accountant's grant is the close's own surface — the Hijri closing labels + the period mapping) |
| `localization.islamic-finance.manage` | Manage the Islamic-finance structures — the murabaha/tawarruq product templates, the contracts, and the installment schedules; the AUTHORING plane, never the posting act (DF-10, the SoD law: creator ≠ poster) / إدارة هياكل التمويل الإسلامي: القوالب والعقود وجداول الأقساط — مستوى التأليف لا الترحيل | owner | tenant | yes (no interest by construction — G-79's register; the Sharia-board disclaimer on every surface and document; the platform ships accounting structures, not religious rulings) |
| `localization.islamic-finance.post` | Post the Islamic-finance contract sets through the standing posting engine — the SoD poster act (DF-10, the phase doc's own law: the creator never posts what they authored) / ترحيل عقود التمويل الإسلامي عبر محرك الترحيل القائم — فصل الإنشاء عن الترحيل | owner, accountant | tenant | **yes (approval-separated — the SoD shape: creator ≠ poster; every posting set rides the EXISTING posting engine, the INV-001…022 monopoly — never a second posting path; zero interest-bearing postings by construction)** |
| `localization.country-packs.manage` | Manage the country packs — the JoFotara draft configuration + the Yemen/GCC worksheet settings under the verification discipline (unverified rates are never mistakable for confirmed ones, DF-05/DF-06/DF-54) / إدارة حزم الدول: إعداد فوترة الأردن وأوراق اليمن ودول الخليج وفق انضباط التحقق | owner | tenant | yes (the JoFotara plane ships stub-gated — typed REQUIRES_VERIFICATION errors failing closed on any clearance attempt, the 037 ZATCA GATE discipline; zero tables/credentials/live calls until verification lifts the stub) |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.36/§3.37/
§3.38 precedent): ZERO route rows this wave — the keys land first (0231 §1) and the
families bind them as the service waves ship (every future route-row addition carries
its own dated note here, the 1,742 ledger discipline). The Umm al-Qura + Tafqeet services
are pure services on shipped data (zero routes this wave); the prayer-hints chips ride the
deferred-post + batch-print surfaces' own planes at W-233.

> **[Dated 2026-12-14 (PHASE-063 W-230 — the plan-own foundation wave; the owner's launch
> dispatch): the five keys seeded; ROUTE_PERMISSIONS stays 1,742 = 1,742.]** Migration
> 0231 §1 seeds the catalog 467 → 472 with ZERO route rows added — the keys land first
> and the families bind them as the service waves ship (every future route-row addition
> carries its own dated note here, the 1,742 ledger discipline). The FIVE FEATURE FLAGS
> (the ENTITLEMENT plane) grant business + enterprise per 0231 §2 — starter at the
> DECLARED NEUTRAL ZERO — with the template-composable letter recorded (NO manifest
> enablement this wave) and the closed-catalog registration riding the SAME increment at
> feature-catalog.ts (the W-73/W-97 honest-catch lesson). **The sub-flag disclosure:**
> `localization.hijri.prayer_hints` rides its parent family's BUSINESS+ENTERPRISE grant
> (the 2026-12-15 W-244 key-shape correction applies here too: the 0006 entitlements
> key-shape floor admits underscore segments ONLY — the F1 law's third instance
> after `ic_trade`/`bi_feeds`; the W-230 hyphenated spelling broke every entitlement
> materialization until migration 0232's data-only rename, caught by the W-244 full
> DB sweep's eight RED chunks)
> (D-11's "the flag rides the feature-catalog closed registration" — an ungranted
> closed-catalog key is dead config under the L4-only law; its DEFAULT-OFF letter is
> honored at the W-233 service floor, never at the entitlement plane).

> **[Dated 2026-12-15 (PHASE-063 W-236 — T-06, the season packs; the family's FIRST
> route rows): ROUTE_PERMISSIONS 1,742 → 1,754 — TWELVE routes, every one on the
> STANDING 0231-seeded key `localization.seasons.manage`; NO new permission key (the
> drift count stays 472 = 472).]** The seasonal register's own plane under
> `/api/v1/localization/season-packs` (the pack CRUD POST/GET/GET:id/PATCH:id + the
> frozen lifecycle acts `:id/activate` + `:id/archive` + the demand-profile register
> GET/PUT `:id/demand-profiles` + DELETE `:id/demand-profiles/:itemId` + the seasonal
> budget MATERIALIZATION `:id/budget` + the seasonal shift APPLY `:id/shift-pattern`)
> and the Hijri window DERIVATION read `/api/v1/localization/season-windows` — the
> Umm al-Qura single source (the W-231 service's own hijriMonthBounds, never duplicated
> calendar math; the derived window carries its REQUIRES_VERIFICATION disclosure).
> Every route rides the family flag `localization.seasons` at the controller's
> RequireFeature (W-230's closed catalog, CONSUMED — an unflagged tenant gets the typed
> feature refusal, never a half-family) + the family's single management key (the
> plan's own family-key reading, the sales.rebates precedent). The engine-consumption
> seams surface the EXISTING engines' own typed refusals — the budget materialization
> through the standing budgeting services (a real DRAFT budget + grid, never a parallel
> budgets table) and the shift apply through the 045 roster engine (never a second
> roster engine); the 043 demand hook itself is a FLAG-GATED read inside the MRP run
> (fail-closed inert when unflagged — NO route of its own). The web surfaces ride the
> next step's own increment.

> **[Dated 2026-12-15 (PHASE-063 W-238 — T-08, the Islamic finance pack; the family's
> SECOND route plane): ROUTE_PERMISSIONS 1,754 → 1,766 — TWELVE routes, split across the
> family's TWO 0231-seeded keys by THE SoD LAW (the phase doc's own law: creator ≠
> poster). NO new permission key (the drift count stays 472 = 472).]** The murabaha/
> tawarruq registers' own plane under `/api/v1/localization/islamic-finance` — the
> product-template board (`products` POST/GET/GET:id/PATCH:id + `:id/retire` — the
> THREE pairwise-distinct account refs bound to the chart of accounts, G-79's own
> shape) + the contract register (`contracts` author/GET/GET:id/`:id/post`/`:id/cancel`)
> + the deferred schedule (`:id/installments` GET + `:id/installments/:seqNo/settle`).
> TEN rows ride `localization.islamic-finance.manage` (the AUTHORING plane — the
> 0231 seed's own letter: "never the posting act"); the TWO financial acts — the
> contract POST (the ONE recognition journal through the STANDING posting engine: DR
> the designated markup-receivable at cost + fixed markup · CR the designated cost ·
> CR the designated Islamic-finance-profit, zero interest by construction) + the
> installment SETTLE (the register flip that never re-values anything — the fixed
> markup was recognized once at the post) — ride the SoD poster key
> `localization.islamic-finance.post` (an accountant posting an owner-authored
> contract is exactly the SoD shape). The service floor beneath: the posting act
> refuses the contract's OWN AUTHOR typed (`ISLAMIC_FINANCE_SOD_REFUSED`) with ZERO
> residue — the register's `created_by` stamp is the second separation, the keys the
> first. Every route rides the family flag `localization.islamic_finance` at the
> controller's RequireFeature (W-230's closed catalog, CONSUMED — an unflagged tenant
> gets the typed feature refusal, never a half-family). The G-79 golden + the DB
> acceptance land at the wave's step 2 (the house ATOMIC law — the golden + its
> writer in the same wave).

> **[Dated 2026-12-15 (PHASE-063 W-240 — T-10, the JoFotara adapter stub; the family's
> THIRD route plane): ROUTE_PERMISSIONS 1,766 → 1,769 — THREE routes, every one on the
> country-pack family's single 0231-seeded key `localization.country-packs.manage`; NO
> new permission key (the drift count stays 472 = 472).]** The Jordan e-invoicing
> stub's own plane under `/api/v1/localization/jofotara` — the draft build
> `POST drafts` (the GENERATION side: the UBL payload shapes + the counter-chain
> stamp + the QR block over the 037 real-QR substrate — pure computation, ZERO tables
> persisted), the GATE record read `GET gate` (the stub's own honest status: the four
> unmet gate items + the documented integration path — the owner's on-site
> credentials/endpoint, the TestFlight-class law: never in the repo), and the
> clearance attempt `POST clearance` (ALWAYS the typed
> `JOFOTARA_REQUIRES_VERIFICATION` refusal failing CLOSED — never a live call, never
> a partial submission). THE ZATCA GATE DISCIPLINE (D-08, the 037 pattern followed
> exactly, the 054 no-fabrication law): the family has NO second key — no financial
> act exists on the stub plane to separate (the SoD law has no poster plane here).
> Every route rides the family flag `localization.jofotara` at the controller's
> RequireFeature (W-230's closed catalog, CONSUMED — an unflagged tenant gets the
> typed feature refusal, never a half-family). The verification lift is a future
> owner-driven change against the verified published JoFotara documentation.

> **[Dated 2026-12-15 (PHASE-063 W-242 — T-12, the docs canon; the localization family's
> ledger closed at the delivered head W-230…W-242): THE SEED LIST verified + the
> service waves' route bindings documented + THE ROUTE_PERMISSIONS RECOUNT — the drift
> 472 = 472 (matrix = seed, the CLI re-run at the docs wave) · ROUTE_PERMISSIONS
> 1,769 · SESSION_ROUTES 73 · PUBLIC_ROUTES 33.]** The five-key seed (0231 §1)
> verified delivered exactly as seeded — the drift CLI reads matrix 472 = seed 472,
> zero-drift from the first increment, seed = mirror. The guarded routes the service
> waves bound (keys-seed-first, the 1,742 ledger discipline — every landing wave's
> dated note rode the code file's own ledger at `route-permissions.ts`):
> `localization.seasons.manage` → the TWELVE season-packs/season-windows routes
> (W-236; ROUTE_PERMISSIONS 1,742 → 1,754) · `localization.islamic-finance.manage` +
> the SoD poster key `localization.islamic-finance.post` → the TWELVE
> islamic-finance routes split by THE SoD LAW (W-238; 1,754 → 1,766 — ten on the
> authoring key, the TWO financial acts on the poster key) ·
> `localization.country-packs.manage` → the THREE jofotara routes (W-240; 1,766 →
> 1,769). THE TSX RECOUNT (the W-225 discipline, both sides of the ledger):
> **ROUTE_PERMISSIONS 1,769** (1,742 + the 27 localization rows — 12 + 12 + 3,
> re-derived from the array at this docs wave) · **SESSION_ROUTES 73** (the 063 waves
> added NO session-plane row) · **PUBLIC_ROUTES 33** (no public endpoints — the plan's
> own invariant). The pure services carry ZERO routes (the Umm al-Qura + Tafqeet +
> the prayer-hints chips ride their owning surfaces' own planes — the W-230 note
> stands); the Yemen worksheets ride the report engine's own `/reports/run` route (NO
> route row — the reporting family's own key floor). The W-242 jofotara NAV row
> binds the country-pack family key at the registry (consumed never re-registered —
> NO new key; the drift stays 472 = 472). The GCC/OM/BH documentation wave adds ZERO
> keys and ZERO routes by design (D-09: documentation, never adapters — the OM/BH
> worksheet depth rides the EXISTING tax engine's own report routes).

### §3.40 `ai` — AI Copilot & Intelligent Automation (PHASE-064; catalog 472 → 477 at W-248)

The FIVE keys of the AI family (CR-34 — the register-recorded formal reversal of the
documented non-goal #9; DF-25…DF-35 · UX-20 · PP-16 · G-07 consumed + R-15 the
v3.2/CR-50 extension; the master plan's §0b honest inventory). **The dual-scoping law
(the phase doc §4's own letter): the feature key gates the surface, and EVERY tool call
re-checks the acting user's OWN data permissions — the 245-discipline keys applied to
AI exactly as to humans; a user without the AR read cannot pull a customer statement
through the copilot (the refusal is typed + audited, INV-045).** The guardrails are
INVARIANTS, not preferences (INV-045 — this phase's own ID_LEDGER allocation, landing
ATOMIC with the T-03 writer wave): no AI subsystem holds posting authority; human
confirmation is mandatory and executes under the confirming user's own identity; every
call recorded in `ai_interactions`; every call's cost in `ai_cost_ledgers` with the
tenant-cap hard stop.

**Role grants — the tenant-plane family:** the OWNER template gets ALL FIVE (the 0056
owner law); the ACCOUNTANT gets the THREE working keys (`ai.copilot.use` +
`ai.ocr.use` + `ai.suggestions.review` — the copilot, the OCR queue, and the
suggestions review are the daily-work surfaces; a working accountant holding the
financial read permissions is exactly the copilot's user); the sales/purchasing/
warehouse/cashier/viewer/payroll_officer templates get NONE (the five tools are
accounting-flavored — the plan's own D-11 reading, disclosed). The entitlement/
authorization divergence: the THREE FEATURE FLAGS — `ai.copilot` · `ai.ocr` ·
`ai.suggest` — are the ENTITLEMENT keys: business + enterprise (0234 §2; STARTER gets
none — the 062 F1 law; ALL underscore segments — the F1/0006 key-shape floor re-pinned
at the first authoring, the 0232 correction class never re-hit; template-composable,
NO manifest enablement this wave). **The dual default-OFF floor (INV-045):** the flags
grant the ENTITLEMENT while the tenant's own `ai_settings.opt_in` DEFAULT FALSE is the
operational switch — BOTH floors stand together (a fresh tenant is OFF by construction
on every plan; narration and voice ride `ai.suggest` as suggestion-producing surfaces —
the phase doc §4's own letter).

| Key | Description / الوصف | Template grants | Scope | Notes |
|---|---|---|---|---|
| `ai.copilot.use` | Use the Arabic-first conversational copilot over the whitelisted READ tools (GL balance, customer statement, stock availability, top items, aging summary) — every tool call re-checks the acting user's OWN data permissions and the copilot refuses rather than improvises; answers carry source links, never financial advice (DF-25/DF-31, INV-045) / استخدام المساعد المحادثي العربي أولاً عبر أدوات القراءة البيضاء: كل نداء أداة يتحقق من صلاحيات المستخدم نفسه، والإجابات بمصادرها بلا نصيحة مالية | owner, accountant | tenant | **yes (the refusal contract is an invariant: a question outside the closed tool whitelist produces the typed refusal — never an improvised answer; the per-call permission re-check is the 245-discipline law applied to AI; the whitelist is explicit + versioned, no free-form SQL, no arbitrary endpoints)** |
| `ai.ocr.use` | Use the supplier-invoice OCR queue — photo/PDF to staged AP drafts with per-field confidence scores and the human confirmation gate; the confirmation creates a DRAFT through the existing AP flow only, never a posting (DF-26/UX-20, INV-045) / استخدام قائمة قراءة فواتير الموردين ضوئياً: مسودات بدرجات ثقة لكل حقل وتأكيد بشري إلزامي — إنشاء المسودة عبر مسار الذمة القائم فقط ولا ترحيل تلقائي أبداً | owner, accountant | tenant | **yes (the staging law D-05: partner matching PROPOSES, the user disposes; the ONLY creation path is the EXISTING SupplierInvoiceService under the confirming user's identity — the store-order-staging precedent; the email intake path (R-15) governs identically)** |
| `ai.suggestions.review` | Review the staged AI suggestions — the one-click accept/reject plane over the GL classification, bank-match, and reorder recommendations; the accepting act executes the EXISTING underlying flows under the confirming user's own identity (DF-27/DF-34/DF-30, INV-045) / مراجعة الاقتراحات المدرجة: قبول أو رفض بضغطة واحدة، والقبول ينفذ المسارات القائمة بهوية المؤكد نفسه | owner, accountant | tenant | **yes (the deterministic substrate D-06: the suggesters are deterministic scoring over the tenant's own data — the 058 fence precedent; the learning loop is the RECORDED ledger in ai_suggestions, never silent model weights; suggestions never bypass the account validation rules)** |
| `ai.settings.manage` | Manage the tenant AI settings — the opt-in (default OFF), the provider configuration as data (the port law — credentials sealed per the 041 envelope discipline, never in the repo), and the cost caps with the hard-stop floor (D-02/D-19, INV-045) / إدارة إعدادات الذكاء الاصطناعي للمستأجر: الاشتراك المعطل افتراضياً وإعداد المزود وسقوف التكلفة الصارمة | owner | tenant | yes (the model-adapter port law D-02: pluggable provider config, NO vendor-specific code paths in the features — the two-provider acceptance proves the port; the no-training data term is a contract clause of the adapter port) |
| `ai.audit.view` | View the AI audit and cost ledgers — every model call's actor, tools, and disposition plus the per-call cost accounting and the cap consumption (INV-045 clauses 3+4) / عرض سجلات تدقيق الذكاء الاصطناعي وتكاليفه: الفاعل والأدوات والنتيجة والتكلفة واستهلاك السقف | owner | tenant | yes (the append-only ledgers — INSERT + SELECT only at the grants floor; the `ai.activity-report` contract's Perm cell rides this key) |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.36…§3.39
precedent): ZERO route rows this wave — the keys land first (0234 §1) and the family
binds them as the service waves ship (every future route-row addition carries its own
dated note here, the 1,769 ledger discipline). The invoice-by-email intake webhook
(D-09 — the v3.2/CR-50 R-15 extension) is the ONE planned PUBLIC_ROUTES widening (33 →
34, the billing-webhook precedent, signature-verified) landing at its own wave with its
route row + its dated note.

> **[Dated 2026-12-16 (PHASE-064 W-248 — T-01, the foundation wave; the owner's launch
> dispatch): the five keys seeded; ROUTE_PERMISSIONS stays 1,769 = 1,769.]** Migration
> 0234 §1 seeds the catalog 472 → 477 with ZERO route rows added — the keys land first
> and the family binds them as the service waves ship (every future route-row addition
> carries its own dated note here, the 1,769 ledger discipline). The THREE FEATURE FLAGS
> (the ENTITLEMENT plane) grant business + enterprise per 0234 §2 — starter at the
> DECLARED NEUTRAL ZERO — with the template-composable letter recorded (NO manifest
> enablement this wave) and the closed-catalog registration riding the SAME increment at
> feature-catalog.ts (the W-73/W-97 honest-catch lesson). **The dual default-OFF floor
> (INV-045):** `ai_settings.opt_in` DEFAULT FALSE stands with the flags' default-OFF
> service floor — a fresh tenant is OFF by construction on every plan; only the owner
> flips the opt-in. **The underscore law re-pinned:** every 064 flag key carries
> underscore segments ONLY (`ai.copilot` · `ai.ocr` · `ai.suggest`) — the F1/0006
> entitlements key-shape floor's fourth-instance class prevented at the FIRST authoring
> (the 0232 correction lesson carried by construction).

> **[Dated 2026-12-18 (PHASE-064 W-263 — T-15, the activity-report + docs-canon wave;
> the ROUTE_LEDGER CLOSE — the tsx recount reconciled): the family's +23 route rows all
> landed at their own waves; ROUTE_PERMISSIONS 1,769 → 1,792 (the AI ledger:
> W-250 the settings pair + the audit trio +5 · W-252 the copilot ask +1 ·
> W-253/W-254 the OCR family +6 · W-256 the suggestions trio +3 · W-257 the
> bank-match pair +2 · W-258 the reorder generate +1 · W-259 the cash-flow
> prediction +1 · W-260 the anomaly run +1 · W-261 the narration pair +2 ·
> W-262 the voice transcribe +1 — every row with its own dated block in
> `route-permissions.ts`); PUBLIC_ROUTES 33 → 34 (the ONE widening this phase —
> the D-09 signature-verified intake webhook `POST /api/v1/ai/intake/email`, the
> billing-webhook precedent, NO permission row — the public plane's own floor);
> SESSION_ROUTES 73 UNCHANGED. The activity report's Perm cell rides
> `ai.audit.view` — the 0234-seeded owner key the audit + cost-ledger review plane
> rides, NO new key (the one-key sales.rebates precedent; the drift 477 = 477
> standing at the recount).]** The recount re-derived from the registry files at the
> W-263 gates window: the AI family's rows counted per wave exactly as the dated
> blocks in `route-permissions.ts` document them, reconciled against the total
> (1,769 + 23 = 1,792 exact). The web's three admin surfaces (the suggestions
> board · the settings board · the audit board) ride the EXISTING family routes —
> no new rows at W-263 (the one-owner-per-surface law).

### §3.41 `growth`/`platform` — Growth Platform & Customer Success (PHASE-065; catalog 477 → 483 at W-268)

The SIX keys of the Growth Platform family (CR-35 — the final Wave-4 pillar;
DF-36…DF-50 · TB-26…TB-30 · UX-02 public completion; the master plan's §0b honest
inventory + D-05 bind). **ALL SIX are platform-plane operator keys (the phase doc
§4's own letter): the growth family's console surfaces are platform staff's
instruments — the matrix §3.10 platform-staff law (growth.* is the growth family's
platform namespace, the 060 portal precedent's exact grant shape; `platform.trust.manage`
rides the never-tenant-assignable §3.10 namespace itself). The OWNER/tenant templates
get NONE (disclosed — the phase doc §4's own letter): the tenant-plane surfaces (the
referral card on /billing, the tips read, the voting board, the trust pages, the
public changelog) need NO new tenant keys — the referral card rides
`tenancy.subscription.manage`, the tips read rides the session plane (SESSION + the
`growth.tips` flag), and the voting + the trust + the changelog are public surfaces.**
The growth math NEVER posts (D-21: the credit application rides the billing payment
seam, the commission statements are statements) — no growth key confers posting
authority; the telemetry register is structurally private (D-11: the closed vocabulary
+ NO payload column) and the health scores are ADVISORY ONLY (D-13 — never an
entitlement, never a billing input, never a suspension trigger).

**Role grants — the platform-plane family:** the PLATFORM_ADMIN template ONLY (the
phase doc §4 law — the 0195 grants-block precedent's exact grant shape); the
owner/accountant/sales/purchasing/warehouse/cashier/viewer/payroll_officer templates
get NONE. The entitlement/authorization divergence: the TWO FEATURE FLAGS —
`growth.referrals` · `growth.tips` — are the ENTITLEMENT keys, BOTH ALL-PLANS
(STARTER + BUSINESS + ENTERPRISE, 0239 §2 — the phase doc §4's "available to all
plans" reading; the voting board + the trust pages + the public changelog are public
surfaces with NO flag; the operator-plane console surfaces skip feature gating — the
platform-plane rule, the matrix §3.10 law — and carry the `platform.ops_console`
entitlement key on the console nav rows, the 059 dual-gate precedent). ALL
underscore segments — the F1/0006 key-shape floor re-pinned at the first authoring
(the 0232 correction class never re-hit).

| Key | Description / الوصف | Template grants | Scope | Notes |
|---|---|---|---|---|
| `growth.referrals.manage` | Manage the referral program console — the referral-code register and the reward-credit ledger review (the append-only grant/application rows; the price tables are never touched) / إدارة برنامج الإحالة: رموز الإحالة ومراجعة سجل أرصدة المكافآت دون المساس بجداول الأسعار | platform_admin | platform | **yes (the ledger is append-only: grants are facts, applications ride the EXISTING billing payment seam — paidVia 'REWARD_CREDIT'; the credit amount is the platform's referral config, PLACEHOLDER ⚠ per OQ-002's pricing reservation — never a fabricated market rate; no key confers a price mutation)** |
| `growth.partners.manage` | Manage the partner program console — the partner accounts with their margins, the attribution links with the RECORDED consent, and the commission statements (statements, never payouts) / إدارة برنامج الشركاء: الحسابات والهوامش وروابط الإسناد بالموافقة الموثقة وكشوف العمولات | platform_admin | platform | **yes (the consent law is acceptance #3's own letter: no tenant data access without a recorded consent row — the partner portal reads are CONSENT-GATED definer projections, a partner without consent sees NOTHING; the commission statements are statements, never postings — CR-29's deferred-payouts decision held; the tie CHECK pins commission = revenue × margin / 100 at the schema floor)** |
| `growth.campaigns.manage` | Author and deliver in-app announcement campaigns — the bilingual ANNOUNCEMENT/TIP register, the segment targeting, and the delivery ladder through the inbox + outbox only / تأليف حملات الإعلانات داخل التطبيق وإيصالها عبر البريد والصندوق القائمين فقط | platform_admin | platform | **yes (delivery rides the 062 InboxService + the 041 outbox ONLY — never a second notification engine; the delivery sweep is a per-tenant act through withTenantOnTx; mobile delivery degrades to the next online session — CR-36 g N/A)** |
| `growth.analytics.view` | View the growth analytics dashboards — the MRR/ARR/churn revenue overview with the reconciliation tie, the feature-adoption folds, and the customer health scores (advisory only) / عرض لوحات تحليلات النمو: الإيرادات الشهرية والسنوية والتسرب وتبنّي الميزات وصحة العملاء الاستشارية | platform_admin | platform | yes (the MRR reconciliation tie is block-on-fail — both folds computed inside the definer SQL, the money never touches a JS float, D-15; the health scores are ADVISORY ONLY — never an entitlement, never a billing input, never a suspension trigger, D-13) |
| `growth.feedback.moderate` | Moderate the feature-request voting board — the status ladder (PLANNED/IN_PROGRESS/SHIPPED), the spam hides, and the public roadmap curation / إشراف لوحة طلبات الميزات: سلم الحالات وإخفاء المزعجات وتنظيم خارطة الطريق العامة | platform_admin | platform | yes (the public submit/vote surfaces are rate-limited + honeypotted definer projections — the 059 support-portal precedent; ONE vote per fingerprint per request — the unique pair; the HIDDEN/DECLINED terminals are UPDATEs, never deletes; the vote_count aggregate is reconciled by the projection at read) |
| `platform.trust.manage` | Manage the public trust center and the legal content — the legal document library (Terms/DPA/SLA/AUP), the trust badges, and the platform changelog entries (the never-tenant-assignable namespace) / إدارة مركز الثقة والمحتوى القانوني العام ومقالات سجل التغييرات | platform_admin | platform | **yes (the trust badges are placeholder-honest — recorded evidence never a promise, the owner's sign-off gate before publication; the static trust/legal pages are content as code — NO API rows; the changelog authoring writes the platform-operations tenant's own `changelog_entries` through the existing validation shapes — D-18)** |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.36…§3.40
precedent): ZERO route rows this wave — the keys land first (0239 §1) and the family
binds them as the service waves ship (every future route-row addition carries its own
dated note here, the 1,792 ledger discipline). PUBLIC_ROUTES STAY 34 this wave (the
FIVE planned widenings — the public changelog feed + the feature-requests trio + the
partner login — land at their own waves with their route rows + their dated notes,
D-17). SESSION_ROUTES 73 (+1 at the tips wave, disclosed).

> **[Dated 2026-12-17 (PHASE-065 W-268 — T-01, the foundation wave; the owner's launch
> dispatch): the six keys seeded; ROUTE_PERMISSIONS stays 1,792 = 1,792.]** Migration
> 0239 §1 seeds the catalog 477 → 483 with ZERO route rows added — the keys land first
> and the family binds them as the service waves ship (every future route-row addition
> carries its own dated note here, the 1,792 ledger discipline). **The platform_admin
> template grants (the ONLY template):** the 0195 grants-block precedent's exact grant
> shape — six rows, platform_admin only, the OWNER/tenant templates NONE per the phase
> doc §4's own letter (disclosed above). The TWO FEATURE FLAGS (the ENTITLEMENT plane)
> grant ALL THREE plans per 0239 §2 — `growth.referrals` + `growth.tips` on starter +
> business + enterprise (the public-plane reading; ALL underscore segments — the F1
> key-shape law re-pinned at the first authoring; the closed-catalog registration rode
> the SAME increment at feature-catalog.ts). NO industry-template manifest enablement
> (the template-composable letter). **The reward-credit + partner-margin mechanics ride
> the service waves** (W-269 the referral engine · W-270 the partner program): the keys
> seed first, the surfaces bind them as they ship.

> **[Dated 2026-12-18 (PHASE-065 W-281 — T-14, the referrals-console + docs-canon
> wave; the ROUTE_LEDGER CLOSE — the per-wave dated-note promise reconciled, the tsx
> recount exact): the family's +30 route rows all landed at their own waves;
> ROUTE_PERMISSIONS 1,792 → 1,822 (the growth ledger: W-269 the tenant referral read +1
> [the referral engine's tenant seam — `tenancy.subscription.manage`, the billing
> home's own key] · W-270 the partner console family +7 [the partners board + the
> create/update acts + the attribution/consent pair + the statement compute + the
> statements board] · W-272 the telemetry pair +2 · W-273 the health pair +2 · W-274
> the revenue console pair +2 · W-275 the adoption console pair +2 · W-276 the
> campaigns console family +4 · W-278 the trust/content console family +3 · W-279
> the feedback console pair +2 · W-280 the self-serve conversion trio +3 [the
> /checkout preview read +1 + the sandbox wizard pair +2] · W-281 the referrals
> console pair +2 [GET+POST `/api/v1/platform/growth/referrals` on
> `growth.referrals.manage` — the W-269 deferral closed] — every row with its own
> dated block in `route-permissions.ts`). PUBLIC_ROUTES 34 → 39 (the D-17 five:
> W-271 the partner login +1 · W-278 the public changelog feed +1 · W-279 the
> feature-requests trio +3 — the FIVE complete); SESSION_ROUTES 73 → 74 (the W-276
> tips self-read, the session-plane advisory strip on the `growth.tips` flag). The
> recount re-derived from the registry files at the W-281 gates window: the growth
> family's rows counted per wave exactly as the dated blocks in
> `route-permissions.ts` document them, reconciled against the total
> (1,792 + 30 = 1,822 exact) — the master plan's §0b ~+30 service-wave band CLOSED;
> the drift 483 = 483 standing at the recount (zero new permission keys beyond the
> 0239 seed — the family's keys complete at the seed).]**

### §3.42 `ifrs` — IFRS Advanced Compliance I — Measurements & Provisions (PHASE-066; catalog 483 → 494 at W-286)

The ELEVEN keys of the IFRS Advanced Compliance I family (CR-42 — the measurement/
provision family; the master plan's §0b honest inventory + D-10 bind: ELEVEN, not the
phase doc §4's ten — `ifrs.ecl.manage` is the §2.10 v3.2/CR-50 ECL extension's own
console act, disclosed). **ALL ELEVEN are tenant-plane keys (the D-10 law: the IFRS
family is the tenant's own compliance work — related parties, grants, HFS/IP, goodwill,
impairment, provisions, going concern, ECL are the accounting plane's own registers;
NO platform_admin grants, NO platform-plane register this phase, disclosed at D-02).**
Hyphens in the keys are the standing codebase convention
(`localization.country-packs.manage` · `reports.ar-alloc.read` — grep verified); the
F1 underscore law binds FEATURE keys only. **The SoD split (D-10/D-15):
`ifrs.impairment.approve` rides the OWNER template ONLY — the approver ≠ the author
class (arbitrary CGU splits distort impairment, the phase doc §7's own mitigation:
every CGU definition change + every annual-test conclusion rides the approve
authority). `ifrs.disclosures.read` also rides the VIEWER template (the read-only
disclosure surface — the 0142 §1 viewer law).** No key confers a posting authority of
its own: every measurement posting rides the EXISTING posting engine under the
standing accounting keys (D-04 — the goldens G-81…G-84 landing at W-296); the
REQUIRES_VERIFICATION law (D-05) rides the service waves (no rate/assumption without
its cited source — the worksheet refuses to post).

**Role grants — the tenant-plane family:** the OWNER template holds ALL ELEVEN (the
0056 owner law); the ACCOUNTANT template holds the TEN manage/read keys (the 0142 §1
"the accountant is these surfaces' daily user" precedent — the IFRS family is the
accountant's compliance work) EXCEPT `ifrs.impairment.approve` (OWNER ONLY, the SoD
split); the VIEWER template holds `ifrs.disclosures.read` only;
sales/purchasing/warehouse/cashier/payroll_officer get NONE. The
entitlement/authorization divergence: the TWO FEATURE FLAGS — `ifrs.measurements`
(business + enterprise) · `ifrs.disclosures` (enterprise only) — are the ENTITLEMENT
keys (0253 §2; ALL underscore segments — the F1/0006 key-shape floor re-pinned at the
first authoring; the closed-catalog registration at `feature-catalog.ts` rode the
SAME increment).

| Key | Description / الوصف | Template grants | Scope | Notes |
|---|---|---|---|---|
| `ifrs.related-parties.manage` | Manage the related-party relation graph — the IAS 24 typed taxonomy (ownership/control/KMP/family across partners, employees, and group entities) with the evidence citation on every relation, and the RP transaction/balance disclosure derivation over the 054 TP extracts / إدارة سجل الأطراف ذات العلاقة: التصنيف الموثق بدليل مصدر لكل علاقة واشتقاق إفصاح المعاملات والأرصدة | owner, accountant | tenant | yes (the relation graph feeds the RP disclosure report [W-295]; the SoD on relation authoring is the W-287 service's typed rejection — the disclosure derivation READS the 054 TP extracts, never a second extraction [the D-13 feed class]) |
| `ifrs.grants.manage` | Manage the government grants — the IAS 20 register with both recognition methods (deferred income over the vesting schedule, or deduction from asset), the condition tracking with the forfeiture risk flags, and the forfeiture flip posting through the engine / إدارة المنح الحكومية: أسلوبا الاعتراف وتتبع الشروط ومخاطر المصادرة وترحيل أثرها | owner, accountant | tenant | yes (the deferred-income amortization PREFERS the 068 schedule engine and SHIPS the manual fallback with the same journals [D-06 — never a blocker]; the forfeiture flip reverses the recognition method's posted pattern [BR-111, landing at the W-296 writer]) |
| `ifrs.held-for-sale.manage` | Manage the held-for-sale classification — the IFRS 5 criteria checklist (sale-active + within a year), the carrying-minus-costs-to-sell remeasurement with the write-down posted through the engine, and the reversal capped at the prior write-down / إدارة الأصول المحتفظ بها للبيع: قائمة الشروط وإعادة القياس بالتكلفة ناقص تكاليف البيع وتراجع محدود بالخفض السابق | owner, accountant | tenant | yes (the HFS status rides ADDITIVE columns on the existing `assets` register [the 0108 frozen-substrate precedent, 0250 §4]; the discontinued-operations split is a statement-engine presentation extension [D-08]; the reversal cap is BR-112 at the W-289 service) |
| `ifrs.investment-property.manage` | Manage the investment-property class — the IAS 40 flag on the asset register with the per-property fair-value/cost model election, the fair-value updates riding the 026 revaluation machinery, and the IAS 40 disclosure pack / إدارة العقارات الاستثمارية: العلامة على سجل الأصول واختيار نموذج القيمة العادلة أو التكلفة عبر آلية إعادة التقييم القائمة | owner, accountant | tenant | yes (the FV updates ride the PHASE-026 revaluation machinery — NEVER a second revaluation engine; the cost-model election is per property [0250 §4]) |
| `ifrs.goodwill.manage` | Manage the goodwill register — the IFRS 3 CGU-allocated balances with the annual-test scheduling (test-only, NO amortization; empty-capable until 067 records business combinations — never a fabricated opening balance) / إدارة سجل الشهرة: الأرصدة الموزعة على وحدات توليد النقد والاختبار السنوي بلا استهلاك | owner, accountant | tenant | yes (the D-07 sequencing: the register ships EMPTY-CAPABLE — the balances populate only when 067 records business combinations; the annual test over zero goodwill returns the honest no-balances result) |
| `ifrs.provisions.manage` | Manage the provisions and contingencies — the IAS 37 typed register (warranty/litigation/onerous contract/restructuring/other) with the present-obligation recognition checklist, the append-only addition/use/release/reversal movements, and the disclosure-only contingency register (never recognized) / إدارة المخصصات والأحداث الطارئة: السجل المصنف وقائمة الاعتراف والحركات الملحقة وسجل الإفصاح بلا اعتراف | owner, accountant | tenant | yes (the movements are an APPEND-ONLY ledger [D-03: corrections are reversing movements, never edits]; the recognition gate is the BR-110 trio checklist — the present obligation/probable outflow/reliable estimate complete before any recognition posting; the WARRANTY type formalizes the 039 liability by DERIVATION [D-14 — reconciled, never re-posted]; the contingency register has NO journal column by construction — disclosed, never recognized) |
| `ifrs.impairment.manage` | Run the impairment test workflow — the IAS 36 indicator checklist, the CGU/asset allocation, the recoverable amount (the higher of FVCTS and the evidenced VIU from the 053 forecasting feed), and the loss/reversal postings through the engine / تنفيذ اختبارات الإضمحلال: المؤشرات والتوزيع والمبلغ القابل للاسترداد وترحيل الخسارة والتراجع عبر المحرك | owner, accountant | tenant | yes (the test rows are an APPEND-ONLY result ledger [D-03: re-tests and corrections are NEW rows, never edits]; every VIU rate carries its source evidence [D-05 — the documented cash-flow projections, never a fabricated rate]; the loss/reversal postings ride the engine [the goldens G-81/G-82 landing at W-296]) |
| `ifrs.impairment.approve` | Approve the CGU definitions and the impairment conclusions — the SoD approval gate (the approver never the author class): arbitrary CGU splits distort impairment, so every definition change and every annual-test conclusion rides this authority / اعتماد تعريفات وحدات توليد النقد ونتائج الإضمحلال — فصل الموافقة عن الإعداد حمايةً من التلاعب | owner | tenant | **yes (THE SoD APPROVAL KEY — OWNER ONLY [D-10/D-15]: the accountant authors the tests, the owner approves the CGU definitions + the conclusions; the CGU register's approved_by/approved_at pair is the gate's own stamp [0250 §1 — the review-pair law]; the append-only allocation history is the audit trail)** |
| `ifrs.going-concern.manage` | Manage the going-concern assessment at period close — the IAS 1 indicator checklist, the management evaluation with evidence attachments (the 053 cash-flow-forecast links), the material-uncertainty disclosure drafting, and the 058 risk-register linkage / إدارة تقييم افتراض الاستمرارية عند الإقفال: المؤشرات وتقييم الإدارة بالأدلة ومسودة الإفصاح وربط سجل المخاطر | owner, accountant | tenant | yes (the assessment is ONE per (tenant, fiscal period); the material-uncertainty verdict surfaces the disclosure draft — bilingual drafting content, NEVER an auto-generated number [D-05/D-16]; the risk-register link rides the 058 L1-18 rows) |
| `ifrs.disclosures.read` | Read the IFRS disclosure pack — the related-party disclosure, the provision movement schedule (incl. the ECL charge/release lines), the impairment summary, and the going-concern note, every figure the registers' own read / قراءة حزمة إفصاحات المعايير المتقدمة: الأطراف ذات العلاقة وحركات المخصصات وملخص الإضمحلال وملاحظة الاستمرارية | owner, accountant, viewer | tenant | yes (the read-only surface — the viewer template grant per the 0142 §1 law; the five report contracts [ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — D-11] bind their requiredPermission here at the W-295 wave) |
| `ifrs.ecl.manage` | Manage the expected-credit-loss console — the IFRS 9 simplified provision matrix: the evidenced rate register over the ar.aging buckets (no rate without its source — the worksheet refuses to post) and the periodic runs posting the AR allowance through the engine as one journal per run / إدارة الخسائر الائتمانية المتوقعة: معدلات موثقة على أعمار المدينين وتشغيلات دورية بقيد واحد لكل تشغيل | owner, accountant | tenant | yes (the ECL computation rides the EXISTING `ar.aging` machinery's own buckets [D-13 — the DATA-SLOT law, never a second aging derivation]; EVERY rate carries its NOT-NULL source evidence [the BR-113 worksheet law at the schema floor]; the run posts ONE journal per run [the charge OR the release vs the standing allowance — the golden G-84 landing at W-296]; the movement is disclosed in the provisions family's schedule) |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.36…§3.41
precedent): ZERO route rows this wave — the keys land first (0253 §1) and the family
binds them as the service waves ship (every future route-row addition carries its own
dated note here, the 1,822 ledger discipline). PUBLIC_ROUTES STAY 39 (NO public IFRS
surface — D-12's own letter: all the family's surfaces ride the authenticated tenant
console). SESSION_ROUTES STAY 74.

> **[Dated 2026-12-18 (PHASE-066 W-286 — T-01, the foundation wave; the owner's
> dispatch): the eleven keys seeded; ROUTE_PERMISSIONS stays 1,822 = 1,822.]**
> Migration 0253 §1 seeds the catalog 483 → 494 with ZERO route rows added — the keys
> land first and the family binds them as the service waves ship (every future
> route-row addition carries its own dated note here, the 1,822 ledger discipline).
> **The role-template grants (the D-10 law):** the OWNER template holds ALL ELEVEN;
> the ACCOUNTANT the TEN manage/read keys; the VIEWER `ifrs.disclosures.read` only —
> `ifrs.impairment.approve` rides the OWNER ONLY (the SoD split: the approver ≠ the
> author class). The TWO FEATURE FLAGS (the ENTITLEMENT plane) grant per 0253 §2 —
> `ifrs.measurements` on business + enterprise · `ifrs.disclosures` on enterprise
> only (the closed-catalog registration rode the SAME increment at feature-catalog.ts;
> ALL underscore segments — the F1 key-shape law re-pinned at the first authoring).
> NO industry-template manifest enablement (the template-composable letter).
> **The registers + the append-only ledgers ride the service waves** (W-287 the
> related parties · W-288 the grants · W-289 the HFS/IP · W-290 the CGU/impairment ·
> W-291 the goodwill · W-292 the provisions · W-293 the going concern · W-294 the ECL
> engine): the keys seed first, the surfaces bind them as they ship.

### §3.43 `ifrs` — IFRS Advanced Compliance II — Business, Ownership & Disclosure (PHASE-067; catalog 494 → 503 at W-302)

The NINE keys of the IFRS Advanced Compliance II family (CR-43 — the transaction/ownership
family; the phase doc §4's own list, the master plan's D-12 bind). **ALL NINE are tenant-plane
keys (the D-12 law: the IFRS transaction/ownership family is the tenant's own compliance work
— combinations, SBP, DB plans, actuarial, hyperinflation, NCI, XBRL are the accounting
plane's own registers; NO platform_admin grants, NO platform-plane register this phase,
disclosed at D-02).** Hyphens in the keys are the standing codebase convention
(`localization.country-packs.manage` · `ifrs.related-parties.manage` — grep verified); the
F1 underscore law binds FEATURE keys only. **The SoD split (D-05/D-12):
`ifrs.combinations.approve` rides the OWNER template ONLY — the approver ≠ the author class
(arbitrary allocations distort goodwill, the 066 CGU-gate precedent class: every
combination's PPA completeness — the BR-114 law — rides this authority before the posting
act). The VIEWER template gets NO new key this family** (the disclosure surfaces ride the
066 `ifrs.disclosures.read` key + the five report contracts [D-14], binding at the W-312
wave). No key confers a posting authority of its own: every combination/SBP/DB/hyperinflation
posting rides the EXISTING posting engine under the standing accounting keys (D-04 — the
goldens G-85…G-88 landing at W-314); the REQUIRES_VERIFICATION law (D-05) rides the schema
floor (no PPA fair value, actuarial rate, or designation citation without its NOT-NULL
source — the worksheet refuses to post).

**Role grants — the tenant-plane family:** the OWNER template holds ALL NINE (the 0056 owner
law); the ACCOUNTANT template holds the EIGHT manage keys (the 0142 §1 "the accountant is
these surfaces' daily user" precedent — the IFRS transaction family is the accountant's
compliance work) EXCEPT `ifrs.combinations.approve` (OWNER ONLY, the SoD split); the VIEWER
template holds NONE (the read surfaces ride the 066 disclosure key); sales/purchasing/
warehouse/cashier/payroll_officer get NONE. The entitlement/authorization divergence: the TWO
FEATURE FLAGS — `ifrs.ownership` (enterprise only — the business/ownership family:
combinations · SBP · DB plans · actuarial · hyperinflation · NCI) ·
`ifrs.structured_reporting` (enterprise only — the XBRL structured-reporting family) — are
the ENTITLEMENT keys (0265 §2; ALL underscore segments — the F1/0006 key-shape floor
re-pinned at the first authoring; the closed-catalog registration at `feature-catalog.ts`
rode the SAME increment).

| Key | Description / الوصف | Template grants | Scope | Notes |
|---|---|---|---|---|
| `ifrs.combinations.manage` | Manage the business combinations — the IFRS 3 acquisition register (the acquirer/acquiree group entities, the acquisition date, the consideration breakdown with the contingent-consideration fields) and the PPA allocation worksheet with its source-evidenced fair values (the D-05 worksheet law: no line without its citation); the combination journal and the consolidation entry ride the posting engine at the writer waves / إدارة اندماج الأعمال: سجل الاستحواذ بتفصيل المقابل مع البدل المشروط، وجدول توزيع ثمن الشراء بقيم عادلة موثقة المصدر، والقيد عبر المحرك | owner, accountant | tenant | yes (the PPA worksheet ledger is APPEND-ONLY [D-03: corrections are REVERSAL rows referencing the negated line, never edits]; the BR-114 completeness gate — the combination journal balances only against a COMPLETE allocation; the goodwill computation feeds the 066 `goodwill_records` register [D-07 — the landing zone, never a fabricated balance]; the consolidation entry extends the 034 machinery additively [D-10, INV-026 respected]) |
| `ifrs.combinations.approve` | Approve the business combinations — the SoD approval gate (the approver never the author class): arbitrary allocations distort goodwill, so every combination's PPA completeness (the BR-114 law) rides this authority before the posting act / اعتماد اندماج الأعمال — فصل الموافقة عن الإعداد: لا قيد إلا بعد اكتمال التوزيع الموثق | owner | tenant | **yes (THE SoD APPROVAL KEY — OWNER ONLY [D-05/D-12]: the accountant authors the register + the worksheet, the owner approves the combination before the W-304 posting act; the register's approved_by/approved_at pair is the gate's own stamp [0260 §1 — the review-pair law])** |
| `ifrs.sbp.manage` | Manage the share-based payments — the IFRS 2 plans (equity-settled and cash-settled with the vesting terms) and the grants (the grant-date fair value from sourced model inputs, never a fabricated price; the vesting-condition tracking; the forfeiture reversal of the remaining schedule; the cash-settled remeasurement through the engine) / إدارة المدفوعات على أساس الأسهم: الخطط والمنح بقيمة عادلة موثقة وتتبع الاستحقاق والمصادرة وإعادة القياس النقدي عبر المحرك | owner, accountant | tenant | yes (the vesting recognition PREFERS the 068 schedule engine and SHIPS the manual fallback with the same journals [D-06 — never a blocker]; the equity class NEVER remeasures after grant [IFRS 2.13]; the G-86 vesting slice lands at the W-306 writer) |
| `ifrs.db-plans.manage` | Manage the defined-benefit plans — the IAS 19 plan register (the benefit formula per plan) and the net-DB-liability computation (the service cost + the net interest in P&L, the remeasurements in the equity reserve), reconciling read-only against the payroll EOS data — the feed, never a duplication / إدارة خطط المزايا المحددة: السجل والمعادلة والمركز بخدماته وفوائده وإعادة قياسه في الاحتياطي، ومطابقة نهاية الخدمة قراءة فقط | owner, accountant | tenant | yes (the payroll EOS data is consumed READ-ONLY [D-16 — never a duplication]; the position computation over payroll history rides BOUNDED runs + the EXPLAIN budgets; the G-87 service/interest + remeasurement shape lands at the W-307 writer) |
| `ifrs.actuarial.manage` | Manage the actuarial assumptions — the versioned register (the discount rate, the salary growth, the mortality table, the turnover — every rate with its cited source), the append-only run history, and the ±reasonable-shift sensitivity disclosure / إدارة الافتراضات الاكتوارية: السجل المرقم بمصادر موثقة وسجل التشغيلات وإفصاح تحليل الحساسية | owner, accountant | tenant | yes (every rate carries its NOT-NULL source evidence at the schema floor [D-05, the ecl_rates/BR-113 class]; the run history is APPEND-ONLY [D-03 — re-runs are new rows]; ONE active version per plan; the G-87 writer lands at W-307/W-308) |
| `ifrs.hyperinflation.manage` | Manage the hyperinflation mode — the IAS 29 index series register with its NOT-NULL official designation evidence and the designation-gated restatement run mode (the typed refusal without the verified designation — no tenant flagged by guesswork; the net-monetary gain/loss posting through the engine) / إدارة اقتصادات التضخم المفرط: سجل المؤشرات بدليل التصنيف الرسمي ووضع إعادة العرض المقيّد بالتصنيف الموثق، وربح المركز النقدي عبر المحرك | owner, accountant | tenant | yes (THE DESIGNATION GATE [D-08/BR-115]: the restatement mode REFUSES with a typed error unless the entity carries a verified official designation of its functional-currency economy — no guesswork flags; the index series register carries the NOT-NULL designation + statistics citations at the schema floor; the G-88 restatement posting lands at the W-309 writer) |
| `ifrs.nci.manage` | Manage the ownership register — the IFRS 10/IFRS 3 non-controlling-interest presentation over the group entities (the additive ownership register, source-evidenced), the NCI share of profit and equity in the consolidated statements, and the partial-goodwill allocation consistent with the goodwill register / إدارة سجل الملكية: عرض الحصص غير المسيطرة على كيانات المجموعة ونصيبها من الربح والحقوق والشهرة الجزئية بما يطابق السجل | owner, accountant | tenant | yes (the ownership register extends `group_entities` ADDITIVELY [D-10: nci_percentage + ownership_evidence + ownership_formalized_at, all landing NULL — never a destructive ALTER]; ownership_percent stays the single ownership source per DR-006, no waterfall automation; INV-026 respected — consolidated = Σ member statements − eliminations, cited never re-numbered; the partial goodwill is consistent with the 066 register [D-07]) |
| `ifrs.xbrl.manage` | Manage the XBRL layer — the taxonomy mapping register (the statement line → taxonomy concept) and the tagged-fact generation with its validation report (unmapped/failing facts block the export with typed errors — the report lists every failure) / إدارة طبقة XBRL: ربط المفاهيم وتوليد الحقائق الموسومة وتقرير التحقق الذي يفصل كل فشل ويحجب التصدير | owner, accountant | tenant | yes (the mapping layer rides the SHIPPED statement engine — never a second statement surface; the tagged-fact run artifact is APPEND-ONLY [D-03]; the export gate: COMPLETED ⇔ zero unmapped + zero failing [D-09/BR-116]) |
| `ifrs.xbrl.export` | Export the XBRL-tagged statutory statements — the structured-reporting export act through the export wizard surface (the SAF-T precedent: never a second export surface); the export refuses past a failing validation / تصدير القوائم المالية الموسومة عبر معالج التصدير — يرفض عند أي فشل تحقق | owner, accountant | tenant | yes (the export surface registers with the export wizard at W-311 — the 054 SAF-T precedent [D-09: never a second export surface]; the export BLOCKS on validation failure with the typed errors [BR-116 — the refusal is the report's own shape]) |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.36…§3.42
precedent): ZERO route rows this wave — the keys land first (0265 §1) and the family binds
them as the service waves ship (every future route-row addition carries its own dated note
here, the 1,907 ledger discipline). PUBLIC_ROUTES STAY 39 (NO public IFRS surface — the
D-15 law: all the family's surfaces ride the authenticated tenant console). SESSION_ROUTES
STAY 74.

> **[Dated 2026-12-19 (PHASE-067 W-302 — T-01, the foundation wave): the nine keys seeded;
> ROUTE_PERMISSIONS stays 1,907 = 1,907.]** Migration 0265 §1 seeds the catalog 494 → 503
> with ZERO route rows added — the keys land first and the family binds them as the service
> waves ship (every future route-row addition carries its own dated note here, the 1,907
> ledger discipline). **The role-template grants (the D-12 law):** the OWNER template holds
> ALL NINE; the ACCOUNTANT the EIGHT manage keys; the VIEWER NONE (the read surfaces ride
> the 066 `ifrs.disclosures.read` key) — `ifrs.combinations.approve` rides the OWNER ONLY
> (the SoD split: the approver ≠ the author class). The TWO FEATURE FLAGS (the ENTITLEMENT
> plane) grant per 0265 §2 — `ifrs.ownership` on enterprise ONLY ·
> `ifrs.structured_reporting` on enterprise ONLY (the closed-catalog registration rode the
> SAME increment at feature-catalog.ts; ALL underscore segments — the F1 key-shape law
> re-pinned at the first authoring). NO industry-template manifest enablement (the
> template-composable letter). **The registers + the append-only ledgers ride the service
> waves** (W-303 the combination workflow · W-304 the posting engine · W-305 the contingent
> consideration · W-306 the SBP · W-307 the DB plans · W-308 the actuarial · W-309 the
> hyperinflation · W-310 the NCI · W-311 the XBRL): the keys seed first, the surfaces bind
> them as they ship.

### §3.44 `accounting`/`sales` — Accrual Engine, Revenue Recognition & Recurring Commerce (PHASE-068; catalog 503 → 512 at W-319)

The NINE keys of the accrual & recurring-commerce family (CR-44 — the phase doc §4's own
list, the master plan's D-09 bind). **ALL NINE are tenant-plane keys (the D-02 law: the
allocation schedules, the accrual templates, the recurring generation, the standing orders,
the subscription depth, the contract balances are the tenant's own accounting/commerce
work; NO platform_admin grants, NO platform-plane register this phase, disclosed).**
Hyphens in the keys are the standing codebase convention (`sales.standing-orders.manage` ·
`sales.contract-balances.read` — the `ifrs.combinations.approve` precedent class); the F1
underscore law binds FEATURE keys only. **No SoD split key rides this family** (there is no
approve key: every 068 posting — the deferred release, the recognition entry, the prepaid
slice, the accrue/reverse pair — rides the EXISTING posting engine under the standing
accounting keys, D-04; the closest SoD surface is the create → approve → post separation
already held by the `accounting.journal_entries.post` family). The read keys
(`accounting.allocation.read` · `sales.contract-balances.read`) are the disclosure/report
surfaces' pure-read plane — the VIEWER template holds them (the 066 `ifrs.disclosures.read`
precedent class).

**Role grants — the tenant-plane family:** the OWNER template holds ALL NINE; the
ACCOUNTANT template holds ALL NINE (the 0142 §1 "the accountant is these surfaces' daily
user" precedent — the allocation engine + the accrual templates are the accountant's close
work) — with the SALES template holding the FOUR `sales.*` manage keys (the matrix
namespace precedent: every `sales.*` manage key carries the sales template — the
`sales.commissions.manage`/`sales.dunning.manage` class; the recurring templates, the
standing orders, the subscriptions, and the usage register are the sales plane's daily
work); the VIEWER template the TWO read keys; purchasing/warehouse/cashier/payroll_officer
get NONE. The entitlement/authorization divergence: the THREE FEATURE FLAGS —
`accounting.accrual_engine` (business + enterprise — the accrual/deferral engine family:
the multi-consumer allocation schedules + the deferred revenue + the recognition + the
prepaid amortization + the accrual auto-reversal) · `sales.recurring_billing` (business +
enterprise — the recurring document-generation family: the invoice templates + the
idempotent run ledger + the standing orders) · `sales.subscriptions_depth` (business +
enterprise — the subscription billing-depth family: the metered usage + the escalation
clauses + the renewal repricing) — are the ENTITLEMENT keys (0270 §2; ALL underscore
segments — the F1/0006 key-shape floor pinned at the FIRST authoring, the 0266 lesson:
the phase doc §4's own hyphenated spellings never ship; STARTER the declared neutral
zero, the tier-4 precedent; the closed-catalog registration at `feature-catalog.ts` rode
the SAME increment).

| Key | Description / الوصف | Template grants | Scope | Notes |
|---|---|---|---|---|
| `accounting.schedules.manage` | Manage the allocation schedules — the multi-consumer periodic-allocation register (deferred revenue · revenue recognition · prepaid expense · SBP vesting · the grants/provisions time-release): the source-document link, the rule (ratably / milestones / deliverables / straight-line units), the period grid, and the future-only amendments (rule changes re-grid the unposted tail — the posted grid is immutable history) / إدارة جداول التوزيع: السجل متعدد المستهلكين بوثيقة المصدر والقاعدة وشبكة الفترات، والتعديلات الفترات القادمة فقط دون مسك الموثق | owner, accountant | tenant | yes (the period grid is APPEND-only-once per period [D-06: the partial unique — the replayed run the typed rejection BR-117]; the POSTED slices are immutable facts [D-03: corrections are reversal movements, never edits]; the amendment law D-05 rides the W-320 writer's teeth; the 066/067 time-release interfaces consume this register as their WRITER side [D-14 — their manual fallbacks remain]) |
| `accounting.schedules.post` | Post the allocation period runs — the release/recognition/amortization slices through the EXISTING posting engine (DR deferred-revenue / CR revenue per period; the prepaid slices; the recognition entries), idempotent per period key — the replayed run is the typed rejection / ترحيل تشغيلات الفترة لجداول التوزيع عبر محرك الترحيل القائم، مرة واحدة لكل فترة، وإعادة التشغيل رفض مصنّف | owner, accountant | tenant | **yes (the posting act rides the POSTING ENGINE — the `accounting.journal_entries.post` class: the engine's own approval machinery governs the journal, this key governs the period-run; NO direct journal INSERT ever [D-04]; the G-89…G-92 golden shapes land at the W-320…W-323 writers)** |
| `accounting.accruals.manage` | Manage the monthly accrual templates — the recurring-journal machinery extended with the auto-reversal pair (accrue at close, reverse first day of the next period, both legs exactly once each), the approval path from DRAFT riding the existing approval machinery / إدارة قوالب الاستحقاق الشهرية: توسيع القيود المتكررة بزوج العكس التلقائي، مرة واحدة لكل ساق، والموافقة عبر آلية الاعتماد القائمة | owner, accountant | tenant | yes (the recurring_journals backbone EXTENDED, never re-implemented [the fences §8 law — additive columns only]; the auto-reversal posts exactly once paired with its accrual [D-06/BR-119 — the reversal link implies its accrual link at the schema floor]; the generation still creates DRAFTs only — the approval path is the existing one) |
| `sales.recurring.manage` | Manage the recurring invoice templates — the generic recurring sales-invoice register (customer, lines, cycle, validity — not tied to a service contract) + the idempotent generation runs per period key (the concurrent double-fire a graceful skip) / إدارة قوالب الفواتير المتكررة العامة وتشغيلات التوليد مرة واحدة لكل فترة | owner, accountant, sales | tenant | yes (the `contract_invoices` idempotency pattern GENERALIZED, never duplicated [the fences §8 law]; the run ledger is APPEND-ONLY [D-03 — rows land GENERATED/SKIPPED/FAILED at birth]; the contract-bound recurring billing stays the 012/019 cluster's own machinery) |
| `sales.standing-orders.manage` | Manage the customer standing orders — the blanket-orders release discipline mirrored on the customer side: the order template, the cycle, the max-commitment caps with the over-release typed rejection, and the idempotent per-period generation / إدارة الأوامر الدائمة لجانب العملاء: مرآة انضباط أوامر التغطية بسقف الالتزام والرفض المصنف للإفراج الزائد | owner, accountant, sales | tenant | yes (the `blanket_orders` release discipline MIRRORED, never re-invented [the fences §8 law — the release ledger itself is NOT a new register: the generated sales orders ARE the releases]; the cap floor rides the schema CHECK [0 ≤ released ≤ max] with the over-release typed rejection the W-326 writer's own act) |
| `sales.subscriptions.manage` | Manage the subscription billing depth — the escalation clauses (indexed or fixed-step, effective-dated as NEW rows, never a price-table edit) + the renewal repricing on the RENEWED contract-copy flow / إدارة عمق الاشتراكات: بنود التصاعد بتواريخ سريان وصفوف جديدة، وإعادة تسعير التجديد عبر مسار النسخ المتجدد | owner, accountant, sales | tenant | yes (the service-contract cluster EXTENDED, never re-implemented [the fences §8 law]; the escalation clauses and the renewal repricing write effective-dated NEW rows, NEVER a `plans.price_amount` or price-table edit [the standing OQ-002 discipline]) |
| `sales.usage.manage` | Manage the metered usage — the subscription usage register + the rating into invoice lines ONLY against priced plan lines (unrated events queue, never a guess; audit events on rating) / إدارة الاستخدام المقاس: السجل والتقييم ضد بنود مسعّرة فقط، وغير المقيّم في قائمة الانتظار | owner, accountant, sales | tenant | yes (THE METERED RATING FLOOR [D-07/BR-120]: a RATED row ⇔ its rated invoice line + rated_at at the schema floor; once rated, never re-rated — corrections are credit movements; the register named `subscription_usage_events` because `usage_events` is already the 065 growth telemetry register) |
| `sales.contract-balances.read` | Read the IFRS-15 contract balances — the contract-asset/liability derived register (recognized vs billed, with the computation stamps) + the RPO disclosure (the transaction price allocated to unsatisfied obligations with expected timing) / قراءة أصول والتزامات العقود: السجل المشتق بإفصاح الالتزامات المتبقية وتوقيتها | owner, accountant, viewer | tenant | no (the register is APPEND-ONLY [D-03: one computation row per (contract, as_of), re-computations are NEW rows]; the pure-read disclosure surface — the `ifrs.disclosures.read` viewer precedent class; the 048 progress-certificate input contract documented [D-15, parallel-safe]) |
| `accounting.allocation.read` | Read the allocation boards — the schedules register + the period grid + the deferred/prepaid liability and coverage balance reports' read plane (the close checklist's own register walk) / قراءة لوحات التوزيع: السجل وشبكة الفترات وتقارير الأرصدة المؤجلة والمغطاة | owner, accountant, viewer | tenant | no (the close checklist's "what released, what remains, what reverses tomorrow" section reads this plane [§2 item 9]; the report contracts `accounting.deferred-prepaid-balances` + `sales.recurring-billing-register` + `sales.rpo-disclosure` bind at their W-328 writer) |

**Guarded routes** (ROUTE_PERMISSIONS — the keys-seed-first discipline, the §3.36…§3.43
precedent): ZERO route rows this wave — the keys land first (0270 §1) and the family binds
them as the service waves ship (every future route-row addition carries its own dated note
here, the 1,973 ledger discipline). PUBLIC_ROUTES STAY 39 (NO public accrual surface — the
D-12 law: all the family's surfaces ride the authenticated tenant console). SESSION_ROUTES
STAY 74.

> **[Dated 2026-12-21 (PHASE-068 W-319 — T-01, the foundation wave): the nine keys seeded;
> ROUTE_PERMISSIONS stays 1,973 = 1,973.]** Migration 0270 §1 seeds the catalog 503 → 512
> with ZERO route rows added — the keys land first and the family binds them as the service
> waves ship (every future route-row addition carries its own dated note here, the 1,973
> ledger discipline). **The role-template grants (the D-09 law):** the OWNER template holds
> ALL NINE; the ACCOUNTANT ALL NINE (no SoD key this family — the posting rides the
> standing accounting keys, so no approval authority rides these keys at all); the SALES
> template the FOUR `sales.*` manage keys (the matrix namespace precedent); the VIEWER the
> TWO read keys. The THREE FEATURE FLAGS (the ENTITLEMENT plane) grant per 0270 §2 —
> `accounting.accrual_engine` · `sales.recurring_billing` · `sales.subscriptions_depth` on
> business + enterprise (the tier-4 precedent; STARTER the declared neutral zero; the
> closed-catalog registration rode the SAME increment at feature-catalog.ts; ALL underscore
> segments — the F1 key-shape law pinned at the first authoring, the 0266 lesson: the phase
> doc §4's own hyphenated spellings never ship). **The registers + the engines ride the
> service waves** (W-320 the allocation engine · W-321 the deferred revenue · W-322 the
> recognition · W-323 the prepaid · W-324 the accrual auto-reversal · W-325 the recurring
> templates · W-326 the standing orders · W-327 the subscription depth · W-328 the
> contract balances): the keys seed first, the surfaces bind them as they ship.

## 4. Segregation of duties & approval limits

1. **Creator ≠ approver** for every approval-separated action, unless the tenant enables
   the `allow_self_approval` policy (default **off**). When on, self-approvals are still
   flagged in audit and excluded for: `accounting.periods.reopen`,
   `tenancy.offboarding.execute`, `identity.roles.assign`, `platform.*` (never).
2. `create` → `approve` → `post` are three distinct permissions; no role template below
   `owner` holds all three for high-risk resources by default; tenants may compose but the
   SoD warning fires at role-edit time.
3. **Approval limits**: risky money permissions carry an optional limit
   (`approval_limit` amount in base currency, per role, per permission). Examples:
   `sales.invoices.approve` ≤ 50,000 for a senior-sales role; above the limit the action
   routes to the next approver or fails with `APPROVAL_LIMIT_EXCEEDED`. Limits are
   evaluated server-side with the document total (tax inclusive) and audited. Business
   behavior: [../product/BUSINESS_RULES.md](../product/BUSINESS_RULES.md).
4. Period-lock and reopen actions are tenant-wide and always audited; reopen of a period
   older than 2 months raises an anti-fraud alert ([../accounting/PERIOD_CLOSING.md](../accounting/PERIOD_CLOSING.md) §2).
5. v2.0 approval-gated keys ([../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md) §K):
   `fixed_assets.disposals.approve`, `budgeting.budgets.approve`, `payroll.runs.approve`,
   `consolidation.eliminations.post` — creator ≠ approver applies to each and none is
   grantable to `viewer`-derived templates. Every other key marked **yes** in §3.11–§3.15
   (e.g. `fixed_assets.depreciation_runs.post`, `notes.notes.record_dishonor`,
   `notes.notes.discount`, `notes.notes.return`, `installments.lines.waive`,
   `payroll.runs.post`) follows the same separation and audit
   rules; payroll keeps the full three-way split (`payroll.runs.create` ≠ `.approve` ≠
   `.post`) and payroll audit events record the acting user, run id, and totals.

## 5. Branch-scoping rules

| Rule | Detail |
|------|--------|
| Grant shape | A membership carries `(role, scope)` where scope = tenant-wide or a set of branch ids |
| Enforcement | Route decorator resolves branch scope; service checks re-verify for cross-branch references (e.g., transferring stock to a non-granted branch → 403) |
| Documents | A document belongs to a branch; users see documents of granted branches only; accountants default tenant-wide |
| Explicit exceptions | `accounting.*`, `tax.*`, `reporting.*` are tenant-scoped roles by design; `cashier` is terminal-scoped (one branch, one terminal during a shift) |
| Subledger visibility | Partner statements aggregate across granted branches only for branch-scoped roles |
| Payroll (PHASE-029) | Employees belong to a branch: `payroll.employees.*` and `payroll.runs.*` are branch-scoped (a run aggregates the granted branches only); every payroll read/write is audited (sensitivity-critical, §3.14) |
| Consolidation (PHASE-034) | Tenant-plane, never branch-scoped — groups, eliminations, runs, and consolidated statements act on the parent's consolidation books across member tenants ([../architecture/ADR/ADR-0018-multi-entity-consolidation.md](../architecture/ADR/ADR-0018-multi-entity-consolidation.md)) |

## 6. Personal-account (customer portal) permission set

Read-only, own-data-only. A portal identity links to exactly one partner record
(customer); every query is additionally constrained by `partner_id = own` (server-side,
RLS-equivalent check in the portal scope — cannot read other customers' data by id
enumeration → 404 policy).

| Permission | Description | Notes |
|------------|-------------|-------|
| `portal.account.view` | Own balance, credit terms | Read-only |
| `portal.invoices.view` / `portal.invoices.download` | Own invoices + PDF | Own documents only |
| `portal.statements.view` | Own statement | As-of recomputed, deterministic |
| `portal.receipts.download` | Own receipt documents | Read-only |
| `portal.payments.view` | Own payment history | Online payments deferred (OQ-007) |

Portal identities never hold tenant roles; they cannot see tenant users, items, stock,
or any other partner. (FR-PAS-004; app views FR-OFF-006.)

## 7. Support access (platform staff → tenant)

| Property | Rule |
|----------|------|
| Grant | Requires `platform.support.access` + tenant opt-in (tenant toggle) OR a declared incident with ticket id |
| Time-box | Default max 4 h, single extension requires re-approval; expires automatically |
| Acting identity | Actions execute as the support user with `via_platform_admin = true` on every audit event (never as a fabricated tenant user) |
| Permissions during session | Read-all + explicitly enumerated actions; risky tenant permissions (post, reopen, offboarding) remain with tenant users |
| Audit | Session open/close + every action audited; tenant owners can review the support-session audit trail afterwards |
| Revocation | Tenant can terminate an opt-in session at any time; suspension kills active sessions |

## 8. Enforcement layers (and what each one is NOT)

| Layer | Enforces | Notes / non-goals |
|-------|----------|-------------------|
| 1. Route decorator (`@RequirePermissions`) | Permission key + branch scope per route | Generated checklist per route; the ONLY place client requests are admitted |
| 2. Service-layer check | Domain rules (limits, SoD, state machines: `ALREADY_POSTED`, `APPROVAL_LIMIT_EXCEEDED`, `PERIOD_LOCKED`) | Decorators alone are insufficient — business state lives here |
| 3. RLS (PostgreSQL) | Tenant isolation regardless of bugs above | Not a permission system: a valid-tenant user with wrong permissions is stopped at layers 1–2, and RLS denies cross-tenant reach ([../database/TENANT_ISOLATION.md](../database/TENANT_ISOLATION.md)) |
| 4. UI visibility | Derived only, never authoritative | Hiding buttons is UX, never a control (directive §9); UI hides what the permission endpoint says the user lacks |

**Audit rule**: every risky permission use writes an audit event (actor, permission key,
target entity, before/after) in the same transaction as the state change
([../architecture/SECURITY_ARCHITECTURE.md](../architecture/SECURITY_ARCHITECTURE.md) §audit).

## 9. Maintenance protocol

1. New routes ship with their permission keys in the same PR; the CI checklist compares
   route registry ↔ this file (docs-drift check,
   [../testing/REGRESSION_STRATEGY.md](../testing/REGRESSION_STRATEGY.md)).
2. New permissions require: entry here + role-template update + permission tests + seed
   migration — in the same phase.
3. Changing a risky permission's rules (limits, SoD) requires a decision record under
   [../decisions/](../decisions/README.md).
4. Phase gating: each module's permissions activate with its phase
   ([../planning/MASTER_ROADMAP.md](../planning/MASTER_ROADMAP.md)); unused-before-phase
   keys exist in the catalog but their routes 404 until the phase completes.
