# Navigation Model

> **Status:** STABLE · **Owner:** Design System Architecture · **Updated:** 2026-12-21 (PHASE-068 W-330 — §1.26 the accrual & recurring-commerce console section: NAV_ITEMS 226 → 233 · NAV_GROUPS 20 → 21 — the TWENTY-FIRST group الاستحقاق والتجارة المتكررة / Accrual & recurring commerce after ownership, the D-12 bind's own SEVEN rows [the allocation-schedule workspace + the deferred/prepaid balances + the accrual templates & the close checklist + the recurring invoice templates & runs + the customer standing orders + the subscriptions & usage board + the contract balances/RPO], the count bound at T-12's authoring) · 2026-12-20 (PHASE-067 W-315 — the key-shape correction: the §1.25 XBRL row's featureKey `ifrs.structured-reporting` RENAMED `ifrs.structured_reporting` at migration 0266 [the FOURTH F1 instance, the 0232 precedent — the entitlements key-shape floor]; the registry row, the resolver, and the test pin moved together in the same increment — the navigation registry's own reader-copy law) · 2026-12-20 (PHASE-067 W-313 — §1.25 the ownership & structured-reporting console section: NAV_ITEMS 219 → 226 · NAV_GROUPS 19 → 20 — the TWENTIETH group الملكية والتقارير المنظمة / Ownership & structured reporting after ifrs, the D-15 bind's own SEVEN rows [the combination register + the SBP console + the DB-plan position + the actuarial board + the hyperinflation runs + the NCI ownership + the XBRL layer], the count bound at T-12's authoring) · 2026-12-20 (PHASE-066 W-297 — §1.24 the IFRS compliance console section: NAV_ITEMS 209 → 219 · NAV_GROUPS 18 → 19 — the NINETEENTH group الامتثال المتقدم / IFRS compliance after tax, the D-12 bind's own TEN rows [the registers + the tests + the disclosure pack + the ECL board], the count bound at T-11's authoring) · 2026-12-18 (PHASE-065 W-281 — §1.23 the growth consoles: NAV_ITEMS 203 → 209 · NAV_GROUPS 18 UNCHANGED — the D-12 bind CLOSED — the budget's closing pair the partner program console + the referrals console this wave, the growth analytics + campaigns + trust + feedback rows at their own waves W-274…W-279) · 2026-12-18 (PHASE-064 W-263 — §1.22 the AI registry additions completed, NAV_ITEMS 200→203 — the family's remaining three rows: the suggestions review board + the AI settings + the AI audit, the D-12 NAV budget's +5 CLOSED) · 2026-12-17 (PHASE-064 W-254 — §1.22 the AI registry additions extended, NAV_ITEMS 199→200 — the OCR review board, the second of the plan's NAV budget +5) · 2026-12-16 (PHASE-064 W-252 — §1.22 the AI registry additions, NAV_ITEMS 198→199 · NAV_GROUPS 17→18 — the EIGHTEENTH group الذكاء الاصطناعي/AI + the copilot board, the first of the plan's NAV budget +5) · 2026-12-15 (PHASE-063 W-242 — §1.21 the localization registry additions, NAV_ITEMS 195→198 · NAV_GROUPS 17 unchanged — the three rows landed at their own waves W-236/W-239/W-242, documented at the phase's docs canon) · 2026-12-14 (PHASE-062 W-225 — §1.20 the ux registry additions, NAV_ITEMS 191→195 · NAV_GROUPS 17 unchanged) · 2026-12-14 (PHASE-061 W-205 — §1.19 the pos registry additions, NAV_ITEMS 188→191 · NAV_GROUPS 16→17) · 2026-11-11 (PHASE-035 / PHASE-036 / PHASE-038 / PHASE-039) · 2026-11-12 (PHASE-042 — the manufacturing execution group, §1.8) · 2026-11-13 (PHASE-043 — the planning surfaces, §1.10) · 2026-12-09 (PHASE-058 W-148 — the governance group + the settings federation trio, §1.17) · 2026-12-12 (PHASE-060 W-189 — the CRM + pricing groups + the nine sales-depth rows + the customer portal's own shell, §1.18)

How users move through the platform: the information architecture, the entitlement-driven
navigation registry, the command menu as universal navigation, back/deep-link behavior,
role landing pages, mobile navigation, and the global keyboard shortcut registry. The app
shell (PHASE-005) implements this model; the
[configuration engine](../product/CONFIGURATION_ENGINE.md) consumes the same registry to
let industry templates re-order and re-label within the rules below.

## 1. Information architecture — top groups

Sidebar order is **binding** (start-to-end = top-to-bottom in LTR, right-to-left in RTL).
Arabic is canonical; English is full parity.

| # | Group (AR / EN) | Icon | Contains (examples) | Typical module |
|---|------------------|------|---------------------|----------------|
| 1 | الرئيسية / Home | home | Dashboard, approvals queue (if approver), reconciliation center, the help center (مركز المساعدة), what's new (ما الجديد — the PHASE-062 guidance pair, §1.20) | reporting, accounting |
| 2 | المبيعات / Sales | receipt | Quotations, sales orders, deliveries, invoices, credit notes, receipts, AR aging, statements, installment plans (خطة الأقساط) | sales |
| 3 | إدارة العملاء / CRM | user-plus | Opportunity pipeline (لوحة فرص البيع), campaigns (الحملات التسويقية) | crm |
| 4 | نقاط البيع / POS & Retail | store | Loyalty programs, gift cards, the hardware settings panel (profiles + test actions + e-receipt defaults + API tokens + scale rules); the cashier counter/floor/reconciliation/terminals screens ride the retail template's L9 groups — never core rows (audit §21) | pos |
| 5 | المشتريات / Purchasing | truck | Purchase requests/orders, GRN, supplier invoices, debit notes, payments, AP aging | purchasing |
| 6 | المخزون / Inventory | boxes | Items & barcodes, stock on hand, movements, transfers, counts, batches/expiry, warehouses | inventory, items |
| 7 | الإنتاج والتصنيع / Manufacturing | layers | Work centers, routings, shop-floor terminal (طرفية أرضية المصنع), downtime log, standard costs | manufacturing |
| 8 | المحاسبة / Accounting | ledger | Chart of accounts, journal entries, fiscal calendar & periods, trial balance & statements, period close, fixed assets (الأصول الثابتة), budgets (الموازنات), season packs (المواسم — the PHASE-063 seasonal register, §1.21), Islamic finance (التمويل الإسلامي — the murabaha/tawarruq family, §1.21) | accounting, localization |
| 9 | الخزينة / Treasury | banknote | Cash/bank accounts, receipts/disbursements, expenses, petty cash, transfers, cashier shifts, bank reconciliation, cheques & notes (الشيكات والأوراق التجارية), maturity calendar (تقويم الاستحقاق), payment links (روابط الدفع), payment events (سجل أحداث الدفع) | treasury |
| 10 | الضرائب والامتثال / Tax & compliance | landmark | Tax provisions (الاحتياطي الضريبي), tax declarations (الإقرارات الضريبية), equity & EPS (رأس المال وربح السهم), withholding tax (ضريبة الاستقطاع), excise (الضريبة الانتقائية), stamp duty (رسوم الدمغة), tax calendar (التقويم الضريبي), audit file (ملف التدقيق), ZATCA Phase-2 (فوترة ZATCA — المرحلة الثانية), Egypt ETA, Jordan e-invoicing (فوترة الأردن — JoFotara, the PHASE-063 gate board, §1.21) | tax, localization |
| 11 | الامتثال المتقدم / IFRS compliance | scroll | The IFRS Advanced Compliance I family (PHASE-066, §1.24): related parties (الأطراف ذات العلاقة), government grants (المنح الحكومية), held for sale (الأصول المحتفظ بها للبيع), investment property (العقارات الاستثمارية), impairment & CGUs (الإضمحلال ووحدات توليد النقد), goodwill (الشهرة), provisions & contingencies (المخصصات والأحداث الطارئة), going concern (افتراض الاستمرارية), expected credit losses (الخسائر الائتمانية المتوقعة), the disclosure pack (حزمة الإفصاحات) | ifrs |
| 12 | الملكية والتقارير المنظمة / Ownership & structured reporting | shapes | The IFRS Ownership family (PHASE-067, §1.25): business combinations (اندماج الأعمال), share-based payments (المدفوعات على أساس الأسهم), defined-benefit plans (خطط المزايا المحددة), actuarial assumptions (الافتراضات الاكتوارية), hyperinflation (التضخم المفرط), non-controlling interests (الحصص غير المسيطرة), structured reporting XBRL (التقارير المنظمة) | ifrs |
| 13 | الاستحقاق والتجارة المتكررة / Accrual & recurring commerce | hourglass | The accrual & recurring-commerce family (PHASE-068, §1.26): allocation schedules (جداول التخصيص), deferred & prepaid balances (الأرصدة المؤجلة والمدفوعة مقدمًا), accrual templates & the close checklist (قوالب الاستحقاق وقائمة الإقفال), recurring invoices (الفواتير المتكررة), customer standing orders (الأوامر الدائمة للعملاء), subscriptions & usage (الاشتراكات والاستخدام), contract balances & RPO (أرصدة العقود والالتزامات المتبقية) | accounting, sales |
| 14 | التقارير / Reports | bar-chart | Saved reports, all catalog reports, VAT returns, exports, consolidated statements (القوائم الموحدة) | reporting |
| 15 | التحليلات وذكاء الأعمال / BI & Analytics | pie-chart | Report builder (منشئ التقارير), dashboards & KPI tiles (لوحات المعلومات), comparison surface (سطح المقارنة), schedules & delivery (الجدولة والتسليم), report alerts (تنبيهات التقارير) | analytics |
| 16 | الحوكمة والامتثال / Governance & compliance | gavel | Internal audit (التدقيق الداخلي), risk register (سجل المخاطر), fraud engine (محرك الاحتيال), separation of duties (مصفوفة تضارب الصلاحيات), e-signatures (التوقيعات الإلكترونية), signing authority (مصفوفة صلاحيات التوقيع), board resolutions (قرارات مجلس الإدارة), contract obligations (التزامات العقود), data subject requests (طلبات أصحاب البيانات), consent register (سجل الموافقات), retention policies (سياسات الاحتفاظ) | governance |
| 17 | الجهات / Partners | users | Customers, suppliers, credit terms, statements, balances, the credit-scoring console (وحدة تسجيل المخاطر الائتمانية) | partners |
| 18 | الإعدادات / Settings | settings | Branches/warehouses, users & roles, tax codes, numbering, the branding studio (الهوية البصرية), subscription, industry template, API keys (مفاتيح الـ API), webhooks (الويب هوكس), store channels (قنوات المتاجر), carriers (شركات الشحن), SSO (الدخول الموحد SAML/OIDC), SCIM tokens (رموز SCIM), LDAP bridge (جسر LDAP), the print studio (استوديو الطباعة), the growth consoles (لوحات النمو — the platform operator's six: growth analytics · announcement campaigns · trust & public content · feedback moderation · the partner program · the referral program, §1.23) | tenancy, identity, tax, api, integrations, growth |
| 19 | الموظفون والرواتب / HR & Payroll | users-round | Employees, salary structures, payroll runs, loans, attendance & exceptions (الحضور والغياب), leaves (الإجازات), shifts & roster (الورديات), self-service (الخدمة الذاتية) | payroll, hr |
| 20 | التسعير / Pricing | scale | Price agreements (اتفاقيات الأسعار), sales channels (قنوات البيع), formula rules (قواعد الصيغ) | sales, pricing |
| 21 | الذكاء الاصطناعي / AI | sparkles | AI copilot (المساعد الذكي — the PHASE-064 chat board over the whitelisted read tools, §1.22) + the OCR queue + the suggestions review + the AI settings + the AI audit (all five delivered — W-252/W-254/W-263, §1.22) | ai |

Group visibility = entitlement AND at least one child visible (never an empty group).
Industry templates (PHASE-015) may add template-specific items (e.g., job cards under
المبيعات) but **may not reorder groups or remove core items** — configuration composes,
never forks ([../GLOSSARY.md](../GLOSSARY.md) Industry template). This is unchanged by
v2.0 and the v3.0 waves: the items below (group 11 and the additions in groups
2/6/7/8, plus the group-5 manufacturing execution items of §1.8) are core items in the
same sense — templates may surface them (e.g., education surfaces installment plans,
healthcare surfaces cheques & notes — [../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md)
§L) but still may not remove them. PHASE-042 (2026-11-12) inserted the الإنتاج والتصنيع
group at position 5 — after المخزون, because production consumes what inventory stocks
(the binding NAV_GROUPS order in `packages/contracts/src/navigation.ts`); the groups
below it renumber accordingly. PHASE-057 (W-127, 2026-12-08) inserted the التحليلات
وذكاء الأعمال / BI & Analytics group at position 10 — after التقارير, because the
analytics surfaces ride the governed datasets the reporting family feeds (the same
producer → consumer adjacency the 042 insertion pinned); the groups below it renumber
accordingly. PHASE-058 (W-147, 2026-12-09) inserted the الحوكمة والامتثال /
Governance & Compliance group at position 11 — after التحليلات, the same producer →
consumer adjacency (the governance boards READ the operating modules' registers — the
DATA-SLOT law, never re-derive them); the groups below it renumber accordingly (§1.17). PHASE-060 (W-176/W-180, 2026-12-12) made TWO group insertions: the
إدارة العملاء / CRM group at position 3 — after المبيعات, because opportunities and
campaigns are the sales registers' own upstream plane (the same producer → consumer
adjacency; the existing lead board at `/crm/pipeline` stays an industry-template row,
audit §21's untouched list); and التسعير / Pricing at position 16 — the LAST group,
because pricing depth (agreements · channels · formula rules) reads what items and
partners define and feeds what sales prices (the binding NAV_GROUPS order in
`packages/contracts/src/navigation.ts`; the groups between renumber accordingly; §1.18).
PHASE-061 (W-203, 2026-12-13) inserted the نقاط البيع / POS & Retail group at
position 4 — after CRM, because the POS consoles read what partners/items define
and feed what the checkout consumes (the same producer → consumer adjacency;
the cashier screens stay on the retail template's L9 groups — audit §21's
untouched list); the groups below it renumber accordingly (§1.19). PHASE-062
(W-211/W-218/W-221, 2026-12-13/14) adds NO new group — the settings group gains
the branding studio + the print studio and the home group gains the guidance pair
(the help center + what's new): NAV_ITEMS 191 → 195, NAV_GROUPS 17 UNCHANGED
(§1.20; the master plan's own §0b reading named the settings pair 191 → 193 — the
W-221 guidance wave then registered the home pair as the delivered shape,
disclosed there). PHASE-063 (W-236/W-239/W-242, 2026-12-15) adds NO new group — the
localization family's three rows compose into the EXISTING groups (the module, not
a workspace pillar): the accounting group gains the season packs + islamic
finance rows and the tax group gains the Jordan e-invoicing gate board —
NAV_ITEMS 195 → 198, NAV_GROUPS 17 UNCHANGED (§1.21; the D-15 reading: the surfaces
compose into the existing groups).
PHASE-064 (W-252, 2026-12-16) inserts the الذكاء الاصطناعي / AI group at position 18 —
LAST, because the AI surfaces READ the operating modules' registers through the
whitelisted tools (the DATA-SLOT law) and assist the human acts under INV-045's four
clauses; the family's first row is the copilot board (the plan's NAV budget +5 lands
at its waves) — NAV_ITEMS 198 → 199, NAV_GROUPS 17 → 18 (§1.22). PHASE-065
(W-274…W-281, 2026-12-17/18) adds NO new group — the growth console family composes
into the EXISTING settings group (D-12's own letter: the operator's consoles ride
group 15, never a nineteenth pillar): NAV_ITEMS 203 → 209, NAV_GROUPS 18 UNCHANGED
(§1.23; the rows landed at their own waves — the growth analytics + campaigns +
trust + feedback consoles at W-274…W-279, the partners + referrals pair at W-281,
the D-12 bind CLOSED). PHASE-066 (W-297, 2026-12-20) inserts the الامتثال المتقدم /
IFRS compliance group at position 11 — after الضرائب والامتثال, the same producer →
consumer adjacency (the IFRS measurement surfaces READ what the ledgers post
— fixed assets, AR aging, journals, the 054 TP extracts — and FEED what the
reports render: the five disclosure contracts ride the standing report engine);
the groups below it renumber accordingly (§1.24). PHASE-067 (W-313, 2026-12-20)
inserts the الملكية والتقارير المنظمة / Ownership & structured reporting group
at position 12 — after الامتثال المتقدم, the same producer → consumer
adjacency (the ownership family READS what the measurement family posts
— the 066 goodwill register is the combinations' landing zone — and FEEDS
what the reports family renders: the five 067 disclosure contracts ride
the standing report engine, the W-312 pack); the groups below it renumber
accordingly (§1.25). PHASE-068 (W-330, 2026-12-21) inserts the الاستحقاق
والتجارة المتكررة / Accrual & recurring commerce group at position 13 —
after الملكية والتقارير المنظمة, the same producer → consumer
adjacency (the accrual family READS what the operating modules post
— sales invoices, supplier invoices, service contracts — the
W-320…W-328 engines' own registers — and FEEDS what the reports family
renders: the three 068 report contracts ride the standing report
engine, the W-330 pack); the groups below it renumber accordingly
(§1.26).
The customer portal at `/{locale}/portal` rides **OUTSIDE this table entirely** — its own
shell outside the staff AppShell (§1.18), a contact-scoped plane, never a staff session.

### 1.17 PHASE-058 registry additions (Blueprint v3.0 — Enterprise Identity & Governance, the web plane W-147)

The FOURTEENTH group + the ELEVEN governance boards + the settings federation trio
(CR-28 + the v3.1/CR-46 extension; the 054/055/056 board conventions — the DATA-SLOT
law: the register rows render VERBATIM, zero client-side recomputation; the
identifiers render mono dir=ltr, never translated). Same resolution rule as every
item — `entitlement(featureKey)` AND `permission(user, branch)`; the feature keys are
the 0187-seeded flags `governance.suite` (the governance group) and
`identity.enterprise_sso` (the settings trio), both template-composable,
enterprise-first (starter at the declared neutral zero — the Stage-14 enterprise gate);
the permissions are the 0187-seeded matrix rows (matrix §3.34 — the fifteen
`identity.*`/`governance.*` keys). Mirrors
`packages/contracts/src/navigation.ts` (orders 10–110 within the new `governance`
group, inserted after analytics per the §1 table's producer → consumer adjacency;
NAV_ITEMS 156 → 170). ⌘K + the sidebar + the mobile tabs all consume the same
registry rows (OA-04); the FALLBACK_CRUMBS +14 (the support-sessions rule — crumbs
only); the icon registry +10 non-directional glyphs (one-line registry review
entries each).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `governance.audit` | 11 الحوكمة والامتثال | التدقيق الداخلي / Internal audit | `governance.suite` | `governance.audit` | List + Search (§2) — route `/governance/audit`, order 10: THE INTERNAL-AUDIT BOARD — the ONE register (PROGRAM/ENGAGEMENT/FINDING — the kind column + the kind-aware status ladders) + the create dialog (the ordered-period pair floor) + the kind-aware ladder act |
| `governance.risk` | 11 الحوكمة والامتثال | سجل المخاطر / Risk register | `governance.suite` | `governance.risk` | List + Search (§2) — route `/governance/risk`, order 20: THE RISK BOARD — the register (the 1..5 likelihood × impact axes render AS RECORDED — never recomputed into a client-side score) + the status ladder + the review act (the cycle stamp) |
| `governance.fraud` | 11 الحوكمة والامتثال | محرك الاحتيال / Fraud engine | `governance.suite` | `governance.fraud` | List + Search (§2) — route `/governance/fraud`, order 30: THE FRAUD CONSOLE — the rules tab (the deterministic heuristics VERBATIM — the 064 fence · the honest last-fired stamps) + the case-queue tab (the investigation states + the disposition as the engine recorded them) + the rule create (the params-JSON floor) + the manual evaluation (the SAME server-side evaluation the scheduled sweep rides) + the case status act |
| `governance.sod` | 11 الحوكمة والامتثال | مصفوفة تضارب الصلاحيات / Separation of duties | `governance.suite` | `governance.sod` | List + Search (§2) — route `/governance/sod`, order 40: THE SOD BOARD — the role-pair conflict matrix (beyond SELF_APPROVAL_BLOCKED — the configurable matrix) + the exception viewer (the recorded entries VERBATIM: approver · reason · expiry) + the time-boxed exception grant (a time-boxed grant, never a rule edit) |
| `governance.signatures` | 11 الحوكمة والامتثال | التوقيعات الإلكترونية / E-signatures | `governance.suite` | `governance.signatures` | List + Search (§2) — route `/governance/signatures`, order 50: THE E-SIGNATURE BOARD — the request register (the 64-hex hash prefix · the authority record — ruleNo + outcome) + the append-only events viewer (no edit, no delete, the viewer ALONE; the hash-verification badges) + the evidence acts (viewed/sign/decline — the mutation-invalidates-visibly law named in the confirm) |
| `governance.authority` | 11 الحوكمة والامتثال | مصفوفة صلاحيات التوقيع / Signing authority | `governance.suite` | `governance.authority` | List + Search (§2) — route `/governance/authority`, order 60: THE SIGNING-AUTHORITY BOARD — the consolidated matrix (the ceiling as the wire's numeric string · the effective window · the delegation state) + the evaluation dialog (the queryable read: PASS/REJECTED/NOT_APPLICABLE verbatim) + the time-boxed delegation set (strictly future-dated, auto-expiring) |
| `governance.resolutions` | 11 الحوكمة والامتثال | قرارات مجلس الإدارة / Board resolutions | `governance.suite` | `governance.resolutions` | List + Search (§2) — route `/governance/resolutions`, order 70: THE BOARD-RESOLUTIONS BOARD — the register + the bilingual text viewer + the append-only amendment act + the history viewer (the COMPLETE append-only ledger) + the ladder (DRAFT → ADOPTED \| RESIDED) |
| `governance.contracts` | 11 الحوكمة والامتثال | التزامات العقود / Contract obligations | `governance.suite` | `governance.contracts` | List + Search (§2) — route `/governance/contracts`, order 80: THE CONTRACT-OBLIGATIONS BOARD — the register (the closed due/recurrence shapes · the penalty pair as the wire's numeric strings · the honest last-alert stamps) + the create dialog (the closed-shape floor) + the status ladder act |
| `governance.dsr` | 11 الحوكمة والامتثال | طلبات أصحاب البيانات / Data subject requests | `governance.suite` | `governance.dsr` | List + Search (§2) — route `/governance/dsr`, order 90: THE DSR BOARD — the register (the SLA clocks · the legal-hold badge) + the intake dialog + the ladder acts (verify · start · FULFILL — the ERASE branch's confirm body carries the INV-042 law verbatim: anonymization, journal-bearing records stay posted and balanced · reject/hold/hold-clear) |
| `governance.consent` | 11 الحوكمة والامتثال | سجل الموافقات / Consent register | `governance.suite` | `governance.consent` | List + Search (§2) — route `/governance/consent`, order 100: THE CONSENT BOARD — the purpose × channel matrix + the evidenced grant (the evidence source REQUIRED — the GDPR demonstrability law) + the frozen-evidence withdrawal (withdrawn_at stamps the row, never a delete — the 041 suppression seam) |
| `governance.retention` | 11 الحوكمة والامتثال | سياسات الاحتفاظ / Retention policies | `governance.suite` | `governance.retention` | List + Search (§2) — route `/governance/retention`, order 110: THE RETENTION BOARD — the policy register + the dry-run preview (the sweep's own honest counts VERBATIM) + the run confirm + the legal-hold pair (INV-042's supremacy wording) + the create dialog (the ANONYMIZE label names the ledger-preserving law) |
| `settings.federation_sso` | 13 الإعدادات | تسجيل الدخول الموحد / SSO (SAML/OIDC) | `identity.enterprise_sso` | `identity.sso` | Settings — route `/settings/sso`, order 133: THE SSO CONFIGURATION BOARD — the register + the create dialog (the SAML metadata import / the OIDC discovery + client pair) + the ladder acts (the test-this-configuration button — the ladder's only DRAFT → VERIFIED driver · activate · suspend · resume; the honest terminal, this register has NO delete) |
| `settings.federation_scim` | 13 الإعدادات | رموز SCIM / SCIM tokens | `identity.enterprise_sso` | `identity.scim` | Settings — route `/settings/scim`, order 134: THE SCIM TOKEN CONSOLE (the 055 api-keys console's class verbatim) — the hashed-at-rest register (the tokenPrefix is the ONLY display fragment) + the one-time reveal (the raw `erp_scim_` token shows EXACTLY ONCE) + the rotation pair + the revoke confirm |
| `settings.federation_ldap` | 13 الإعدادات | جسر LDAP / LDAP bridge | `identity.enterprise_sso` | `identity.ldap` | Settings — route `/settings/ldap`, order 135: THE LDAP CONNECTOR BOARD — the profile register (the connection URI · the bind DN mono LTR · the cron · the honest sync state — lastSyncAt · OK \| FAILED, the actionable error text rides the act dialog) + the create dialog + the run-now sync (the SERVER-SIDE-ONLY law named in the confirm) |

The boards render the governance module's own registers VERBATIM (the DATA-SLOT law);
the session-center web surface + the passkey self-plane web extension ride the
existing `/sessions` + `/mfa` screens (W-149's promotion-review scope — D-20's
settings plane). The FALLBACK_CRUMBS entries for the fourteen routes ride the W-147
registry additions (crumbs only, the support-sessions rule).

### 1.18 PHASE-060 registry additions (Blueprint v3.0 — Sales & CRM Depth, the web planes W-176…W-188)

The CRM group insertion at position 3 + the SIXTEENTH pricing group + the NINE sales-depth
rows (CR-30; the 054/055 board conventions — the DATA-SLOT law: the engines'
figures render VERBATIM, zero client-side recomputation; the identifiers render
mono dir=ltr, never translated). Same resolution rule as every item —
`entitlement(featureKey)` AND `permission(user, branch)`; the feature key is the
0206-seeded flag `crm.depth` (template-composable; the 038 supplier-portal
skeleton's own flag class — enterprise-first) and the permissions are the
0206-seeded matrix rows (matrix §3.36 — the nine `crm.*`/`sales.*`/`pricing.*`/
`partners.credit_scoring` keys). Mirrors
`packages/contracts/src/navigation.ts` (NAV_ITEMS 179 → 188 + NAV_GROUPS 14 → 16).
⌘K + the sidebar + the mobile tabs all consume the same registry rows (OA-04 —
registry-driven by construction, proven at the W-188 navigation-registry audit:
the palette renders the ONE server-resolved payload verbatim; without `crm.depth`
the depth family vanishes ENTIRELY — the partners group keeps its non-depth rows,
a fully-gated group NEVER renders empty).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `crm.opportunities` | 3 إدارة العملاء | فرص البيع / Opportunity pipeline | `crm.depth` | `crm.opportunities` | List + Search (§2) — route `/crm/opportunities`, order 10: THE PIPELINE BOARD (W-176) — the drag-between-stages kanban (the move rides the audited transition endpoint; the LEAD board at `/crm/pipeline` is NEVER touched, audit §21), the per-card probability/value/owner, the INV-043 KPI feed (the ONE shared derivation), the list view |
| `crm.campaigns` | 3 إدارة العملاء | الحملات التسويقية / Campaigns | `crm.depth` | `crm.campaigns` | List + Search (§2) — route `/crm/campaigns`, order 20: THE CAMPAIGNS CONSOLE (W-177) — the register (the status ladder · the channel axis · the honest ROI panel: attributed revenue vs Σ costs, the D-04 attribution window rendered with its own wording, never recomputed client-side) + the members register + the dated memo-costs plane (the honest boundary: no auto-posted accrual) |
| `sales.territories` | 2 المبيعات | مناطق البيع / Territories | `crm.depth` | `sales.territories` | List + Search (§2) — route `/sales/territories`, order 85: THE TERRITORIES BOARD (W-178) — the geographic tree + the partner/rep assignment windows (the exactly-one-target floors) + the cycle-safe move acts |
| `sales.targets` | 2 المبيعات | أهداف المبيعات / Sales targets | `crm.depth` | `sales.targets` | List + Search (§2) — route `/sales/targets`, order 90: THE TARGETS BOARD (W-178) — the REP/TEAM/TERRITORY × period register + the vs-actual aggregation through the 057 dataset law (never raw SQL at the surface) + the drill-through |
| `sales.forecasts` | 2 المبيعات | توقعات المبيعات / Sales forecast | `crm.depth` | `sales.forecasts` | Dashboard (§1) — route `/sales/forecasts`, order 95: THE FORECAST WORKSPACE (W-185) — the weighted pipeline (Σ value × probability — INV-043's ONE shared derivation) + the history-based baseline + the per-period snapshot register (append-only) + the `sales.pipeline-forecast` report contract |
| `pricing.agreements` | 16 التسعير | اتفاقيات الأسعار / Price agreements | `crm.depth` | `pricing.agreements` | List + Search (§2) — route `/pricing/agreements`, order 10: THE PRICE-AGREEMENTS CONSOLE (W-180) — the customer/item register (the exactly-one customer axis · the quantity bounds · the priority · the channel axis) + THE RESOLUTION-PRECEDENCE TRACE (the frozen breadcrumb on every priced line: agreement > channel price > formula > the BR-003 chain > base) |
| `pricing.channels` | 16 التسعير | قنوات البيع / Sales channels | `crm.depth` | `sales.channels` | List + Search (§2) — route `/pricing/channels`, order 20: THE CHANNELS CONSOLE (W-182) — the governed `sales_channels` registry (the migration-off-free-text law: historical documents keep their text; new documents bind the registry) + the per-channel pricing axis through the resolution engine |
| `pricing.rules` | 16 التسعير | قواعد الصيغ / Formula rules | `crm.depth` | `pricing.rules` | List + Search (§2) — route `/pricing/rules`, order 30: THE FORMULA-RULES CONSOLE (W-188) — the ordered register per price list (the kind badge COST_PLUS_MARGIN/FIXED_MARKUP with the per-kind value field, the rounding family NONE/UP/DOWN/NEAREST at the precision, the position, the soft active flag) + THE PREVIEW dialog (the parity law's own surface: the matched rule → the standard cost → the derived unit price, or the honest unmatched reason) |
| `partners.credit` | 13 الجهات | تسجيل المخاطر الائتمانية / Credit scoring | `crm.depth` | `partners.credit_scoring` | List + Search (§2) — route `/partners/credit`, order 40: THE CREDIT-SCORING CONSOLE (W-187) — the score register (the 0–100 score · the A/B/C/D class mapped to the 0057 columns · the three-factor breakdown rendered AS RECORDED) + the review-task generation through the crm_tasks substrate + the complements-never-duplicates law vs the 039 dunning ladder |

The delivery-scheduling lane (W-183) rides the EXISTING `sales.deliveries`
surface (`?view=schedule` — the scheduled lane on the standing screen, never a new
row); the drop-ship chain (W-184) rides the existing order/PO planes (the linked
PO + the ship-confirm timing — no new row); the rebates plane (W-179) rides the
period close + the credit-note settlement (no new row). The customer portal
(W-186) rides OUTSIDE the staff registry entirely — `/{locale}/portal`, its OWN
shell outside the AppShell (the 038 supplier-portal skeleton's shape): a
contact-scoped login (the P-05 sealed-token precedent), a 12h stateless HMAC
session — NEVER a staff session, never identity-inheritance; the `sales.customer_portal`
flag gates the plane while NO NAV_ITEMS row ever carries it (R4 of the W-188 audit).
The FALLBACK_CRUMBS entries for the nine routes ride the writer waves' own registry
additions (crumbs only, the support-sessions rule).

### 1.19 PHASE-061 registry additions (POS & Retail Depth, the web planes W-193…W-203)

The POS & Retail group insertion at position 4 + the THREE back-office rows
(CR-31; the 054/055 board conventions — the DATA-SLOT law: the consoles'
figures render VERBATIM, zero client-side recomputation; the identifiers render
mono dir=ltr, never translated). Same resolution rule as every item —
`entitlement(featureKey)` AND `permission(user, branch)`; the feature key is
the 0215-seeded flag `pos.retail_suite` (template-composable; the F1 law —
business + enterprise grant, STARTER the declared neutral zero, the 0219
retail-template manifest enablement composing the retail template by default)
and the permissions are the 0215-seeded matrix rows (matrix §3.37 — the
`pos.*` family). Mirrors `packages/contracts/src/navigation.ts` (NAV_ITEMS
188 → 191 + NAV_GROUPS 16 → 17). ⌘K + the sidebar + the mobile tabs all
consume the same registry rows (OA-04).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `pos.loyalty` | 4 نقاط البيع | برامج الولاء / Loyalty programs | `pos.retail_suite` | `pos.loyalty` | List + Search (§2) — route `/pos/loyalty`, order 10: THE LOYALTY CONSOLE (W-194/W-195) — the programs register (the PER_AMOUNT/PER_ITEM earn rules · the tier ladder · the days-from-earn expiry policy · the valuation rate) + the accounts register (the exactly-one-ACTIVE enrollment + the suspend/reactivate acts) + the LEDGER DRILL (the append-only EARN/REDEEM/EXPIRE/ADJUST rows with the balance_after stamps — G-77's own evidence, mono dir=ltr) + the manual adjust act (the expiry sweep is the pg-boss job's own act, never a console button) |
| `pos.gift_cards` | 4 نقاط البيع | بطاقات الهدايا / Gift cards | `pos.retail_suite` | `pos.gift_cards` | List + Search (§2) — route `/pos/gift-cards`, order 20: THE GIFT-CARD CONSOLE (W-196/W-197) — the card register (the code · the balance · the ACTIVE/EXPIRED/VOID ladder) + the issue/top-up acts (the cash-account picker — DR till · CR GIFT_CARD_LIABILITY) + the LEDGER DRILL (the append-only ISSUE/TOP_UP/REDEEM/EXPIRE/VOID/REVERSAL rows with the reversal reasons — INV-044's own evidence) + the LIABILITY READ (the G-78 GL-vs-register tie rendered verbatim, zero recomputation) |
| `pos.hardware` | 4 نقاط البيع | عتاد نقاط البيع / POS hardware | `pos.retail_suite` | `pos.hardware` | Settings (§8) — route `/pos/hardware`, order 30: THE HARDWARE PANEL (W-200/W-202) — the FOUR tabs: the profiles register (terminal × device kind × connection) + the test actions (the W-200 service's client-side acts — the browser device, the bridge, the typed ack stamped back) + the e-receipt defaults + the api-token admin + the scale prefix rules (the settings tabs); the `printer` icon is the ONE new registry glyph (non-directional — a device concept, never a playback directional; tested AR+EN like every nav icon) |

**THE CASHIER FAMILY STAYS OUTSIDE** — the counter/floor/reconciliation/
terminals screens ride the retail template's L9 groups (the PHASE-016
industry-template rows, audit §21's untouched list) + the shell's documented
fallback; they are NEVER NAV_ITEMS rows. **THE SHELL'S MERGE REPAIR (W-203,
the wave's honest catch):** the PHASE-016 `withPosNavigation` shim ("the
registry entry replaces this when the contracts package unfreezes") would
have rendered a SECOND `pos` group beside the registry's own — the fallback
now MERGES: the entitled session's four cashier rows append INTO the
registry's group sorted by order (1–4 before the back-office 10–30); the
unentitled/nav-fetch-failure state keeps the standalone append — never a
duplicate group id. The FALLBACK_CRUMBS entries for the three routes ride the
W-203 wave's own registry additions (crumbs only, the support-sessions rule).
The ⌘K OA-04 audit's four arms (the W-188 precedent): P1 the registry shape
191/17 at the binding position 4 · P2 the consoles' source set · P3 the
resolved payload — without `pos.retail_suite` the group vanishes entirely,
without one key its own row vanishes while its sisters stand · P4 the
cashier family outside.

### 1.20 PHASE-062 registry additions (UX Excellence & Document Design, the web waves W-211/W-218/W-221)

The FOUR rows — the settings pair (the W-211 white-label branding studio + the W-218
print studio console) + the home guidance pair (the W-221 help center + the in-app
changelog). Same resolution rule as every item —
`entitlement(featureKey)` AND `permission(user, branch)`; the settings pair's feature keys
are the 0228-seeded flags `platform.theming.branding` and `ux.print_studio`
(template-composable, business + enterprise grant — STARTER the declared neutral zero,
the F1 law) and the permissions are the 0228-seeded matrix rows (matrix §3.38 —
`platform.branding.manage` · `ux.print-templates.manage`); the guidance pair carries
NO key and NO permission — the SESSION-PLANE floor (the 0228 least-privilege letter's
own reading: the guidance layer is core UX, every tenant, never a permission wall,
never a feature gate — the accessibility floor, TB-13's own letter). Mirrors
`packages/contracts/src/navigation.ts` (NAV_ITEMS 191 → 195 · NAV_GROUPS 17 UNCHANGED).
⌘K + the sidebar + the mobile tabs all consume the same registry rows (OA-04).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `settings.branding` | 15 الإعدادات | الهوية البصرية / Branding studio | `platform.theming.branding` | `platform.branding.manage` | Settings (§8) — route `/settings/branding`, order 137: THE WHITE-LABEL STUDIO (W-211, D-04/TB-03) — the tenant's own logo + the two accent colors (HEX-validated, constrained to TOKEN SLOTS at render with the AUTOMATIC ACCESSIBLE FALLBACK — the accent maps onto the primary token slot ONLY when white-on-accent passes AA, TB-13's own law) + the login-screen configuration (the closed vocabulary: tagline/taglineAr/background/legalLinks); the enable floor (a logo or a color before enabling — the DB CHECK's own letter surfaced friendly); applied at the branded login link (`?tenant=<name>` — the public shell's brand bar, PUBLIC_ROUTES 32 → 33), the app-chrome accent, and the print templates; the `palette` glyph is the family's ONE new registry icon (one-line review entry: non-directional, a color-picker concept, tested AR+EN) |
| `settings.printing` | 15 الإعدادات | استوديو الطباعة / Print studio | `ux.print_studio` | `ux.print-templates.manage` | Settings (§8) — route `/settings/printing`, order 138: THE PRINT STUDIO CONSOLE (W-218, D-09) — the document-design home as tabs (the W-202 panel precedent): the template designer's five doc types (incl. THE PAYSLIP TEMPLATE the audit named, FD-23) + the watermarks/DRAFT stamps (FD-24) + the batch print (FD-25) + the reprint-with-reason register (FD-26) + the PDF export (FD-27) + the barcode label designer (FD-29 — the W-202 ESC/POS label path consumed); the `printer` glyph rides the W-203 registration; the nav gates discovery — the reads ride the session plane |
| `home.whats-new` | 1 الرئيسية | ما الجديد / What's new | — (deliberately NONE — the session-plane floor) | — (deliberately NONE — the session-plane floor) | List + Search (§2) — route `/whats-new`, order 50: THE IN-APP CHANGELOG (W-221, TB-22) — the published `changelog_entries` feed; the 0228 least-privilege letter (the guidance layer is core UX, every tenant — never a permission wall, never a feature gate) |
| `home.help` | 1 الرئيسية | مركز المساعدة / Help center | — (deliberately NONE — the session-plane floor) | — (deliberately NONE — the session-plane floor) | Settings (§8) — route `/help`, order 55: THE HELP CENTER (W-221, TB-17/UX-03) — the text-first kb-styled article surface + the contextual help widget; the same session-plane floor |

**THE DIRECT-ROUTE FAMILY (never NAV_ITEMS rows):** the locales & numerals surface
at `/settings/locales` rides the settings hub's own door (the W-222 direct-route law,
the W-221 legal-link precedent); the guidance layer's other surfaces — the onboarding
checklist, the report-a-problem register door, the product tours, the slow-query
affordance — ride their owning surfaces and the shell. **THE ⌘K EXPANSION (W-219,
D-10):** the palette's SIX arms — partners, items, invoices, journal entries,
documents (the file register), and reports — each arm its family's own view key at
the route, the results permission-scoped at the seam (a report the caller cannot run
NEVER surfaces — the entitlement vanishing); the four-arm OA-04 audit re-run: P1 the
registry shape · P2 the source-set resolution (the six-arm fetch) · P3 the
entitlement vanishing (a 403 arm degrades silently — the group never renders, the
sisters stand) · P4 the outside-the-registry arm (the non-navigable owner types
skip honestly — never a dead link).

### 1.21 PHASE-063 registry additions (Gulf & Arabic Differentiators, the waves W-236/W-239/W-242)

The THREE rows of the localization family — the plan's NAV budget's own +3 (D-15: the
surfaces compose into the EXISTING groups — the localization family is a module, never a
workspace pillar; NO new group). Same resolution rule as every item —
`entitlement(featureKey)` AND `permission(user, branch)`; the feature keys are the
W-230 closed-catalog family flags seeded at migration 0231 §2 (template-composable,
business + enterprise grant — STARTER the declared neutral zero, the F1 law) and the
permissions are the 0231-seeded matrix rows (matrix §3.39 — the `localization.*`
family). Mirrors `packages/contracts/src/navigation.ts` (NAV_ITEMS 195 → 198 ·
NAV_GROUPS 17 UNCHANGED — the three rows landed at their own waves with their own
surfaces, the pin-site law at every one). ⌘K + the sidebar + the mobile tabs all
consume the same registry rows (OA-04); the calendar/numerals preferences ride the
EXISTING settings surfaces (no row) and the Yemen/GCC worksheets ride the report
registry's catalog surfaces (no row — the plan's own §0b bind).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `localization.seasons` | 8 المحاسبة | المواسم / Season packs | `localization.seasons` | `localization.seasons.manage` | List + Search (§2) — route `/accounting/season-packs`, order 81 (the budgets adjacency): THE SEASON PACKS BOARD (W-236 — the seasonal register's own management surface: the kind/status filters, the create editor with the Umm al-Qura-derived Hijri window SUGGESTION carrying its REQUIRES_VERIFICATION disclosure, the pack card's profiles/budget/shift tabs — the demand profiles feeding the 043 reorder suggestions, the budget templates consumed by the EXISTING budgeting planes, the shift patterns over the 045 roster engine) |
| `localization.islamic-finance` | 8 المحاسبة | التمويل الإسلامي / Islamic finance | `localization.islamic_finance` (the 0231 underscore spelling) | `localization.islamic-finance.manage` | List + Search (§2) — route `/accounting/islamic-finance`, order 82 (the budgets/seasons adjacency): THE ISLAMIC FINANCE BOARD (W-239 — the murabaha/tawarruq authoring surfaces: the products/contracts tabs, the contract card's schedule + documented-structures tabs, the Sharia-board disclaimer on every surface, the SoD act gating — the POST act only for the poster key, the honest SoD note when the session user IS the creator) |
| `localization.jofotara` | 10 الضرائب والامتثال | فوترة الأردن — JoFotara / Jordan e-invoicing (JoFotara) | `localization.jofotara` | `localization.country-packs.manage` | Dashboard (§1) — route `/tax/jofotara`, order 110 (the ZATCA Phase-2 + Egypt ETA adjacency — the gated e-invoicing rails): THE JOFOTARA GATE BOARD (W-242 — the stub's own honest status readout over `GET /localization/jofotara/gate`: the four unmet gate items, the five-step owner-driven live-integration path, the gate law, rendered VERBATIM — the api's ONLY status surface while the GATE law holds; NO clearance affordance ever renders — the act ALWAYS refuses typed at the api seam; the `receipt-text` glyph is a non-directional document concept, tested AR+EN like every nav icon) |

**THE VANISHING LAW (all three rows, proven per wave):** an unflagged tenant NEVER sees
the row (the W-230 closed catalog's own tenant off-switch — an unflagged tenant gets the
typed feature refusal at the api, never a half-family); a flagged tenant without the
family key sees NEITHER the row NOR the board. **THE PER-USER RENDERING FLOOR (the
plan's own reading, disclosed):** the calendar mode, the numerals, the Tafqeet line on
prints — the localization family's per-user rendering preferences ride the session
plane + the 062 preference surfaces on EVERY plan, never a permission wall (the 062
accessibility-floor precedent).

### 1.22 PHASE-064 registry additions (AI Copilot & Intelligent Automation, the waves W-252 + W-254 + W-263)

THE EIGHTEENTH GROUP + the FIVE rows (D-12's own NAV budget: five items at
their waves — the copilot at W-252; the OCR queue at W-254; the suggestions review, the AI
settings + the audit together at W-263, the budget CLOSED). Same resolution rule as every item —
`entitlement(featureKey)` AND `permission(user, branch)`; the feature keys are the
W-248-registered closed-catalog flags (migration 0234 §2 — template-composable,
BUSINESS+ENTERPRISE grant, STARTER the declared neutral zero, ALL default OFF: the
tenant opt-in + the flags + the cap stand together, INV-045's three floors) and the
permissions are the 0234-seeded matrix rows (matrix §3.40 — the `ai.*` family).
Mirrors `packages/contracts/src/navigation.ts` (NAV_ITEMS 198 → 199 · NAV_GROUPS
17 → 18 — the first group insertion since PHASE-061's SEVENTEENTH; W-254 extends
199 → 200, the family's second row; W-263 lands the remaining THREE rows 200 → 203,
the family COMPLETE). ⌘K + the sidebar
+ the mobile tabs all consume the same registry rows (OA-04); the anomaly cases ride
the 058 governance board, the cash-flow panel the treasury forecasts adjacency, the
bank-match the existing reconciliation screen, the reorder the MRP board — NO items
for those (the one-owner-per-surface law, D-12's own letter).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `ai.copilot` | 18 الذكاء الاصطناعي | المساعد الذكي / AI Copilot | `ai.copilot` | `ai.copilot.use` | Dashboard (§1) — route `/ai/copilot`, order 10 (the family's first row): THE AI COPILOT BOARD (W-252 — the chat surface over `POST /api/v1/ai/copilot/ask`: the question + the tool-backed answer cards with their SOURCE LINKS [the executed tools' report anchors, the drill-down into the report workspace at the exact window the tool ran] + the distinct refusal cards [the copilot refuses rather than improvises — acceptance #4's refusal law: every answer is tool-backed] + the typed AI error surfaces localized [the opt-in floor · the cost cap · the degraded provider] + the no-financial-advice disclaimer + the audit transparency note; the `sparkles` glyph is a NON-DIRECTIONAL registry icon, tested AR+EN like every nav icon) |
| `ai.ocr` | 18 الذكاء الاصطناعي | فواتير الموردين الواردة / Supplier invoice OCR | `ai.ocr` | `ai.ocr.use` | List-Search (§2) — route `/ai/ocr`, order 20 (the family's second row): THE OCR REVIEW BOARD (W-254 — the review queue over the staged `ai_suggestions` rows [type `ocr_invoice_draft`, GET `/api/v1/ai/ocr/queue`]: the supplier-match PROPOSAL card + the overall confidence badge per row, the review drawer with THE FIELD-LEVEL CONFIDENCE HIGHLIGHTING [each field's confidence < 0.8 → the amber highlight + the confidence badge; ≥ 0.8 → the green badge], the editable fields [the supplier picker — the proposal pre-filled + a manual supplier id · the invoice no/date/due/currency · the branch · the lines editor with the expense account per line], and the accept/reject/dismiss acts [POST `/ocr/suggestions/:id/confirm|discard|reject`] — the accept creates the AP DRAFT through the EXISTING SupplierInvoiceService under the confirming user's identity [INV-045's no-auto-write floor — the DRAFT, never auto-posted; posting rides the existing AP flow], the upload path over POST `/api/v1/ai/ocr/ingest`; the `file-up` glyph is an EXISTING NON-DIRECTIONAL registry icon [the imports-hub's own document-upload glyph], tested AR+EN like every nav icon) |
| `ai.suggestions` | 18 الذكاء الاصطناعي | مراجعة الاقتراحات / Suggestions review | `ai.suggest` | `ai.suggestions.review` | List-Search (§2) — route `/ai/suggestions`, order 30 (the family's third row, W-263): THE SUGGESTIONS REVIEW BOARD (the SHARED review plane over `GET /api/v1/ai/suggestions?type=&status=` — EVERY staged family type renders on the one board: `gl_account` · `bank_match` · `reorder_recommendation` · `ocr_invoice_draft` — the one-owner-per-surface law's own reading: the OCR review board owns the OCR drawer's confirm-shaped acts, this board owns the family's shared queue + the resolve act `POST /ai/suggestions/:id/resolve` {status, note?} under the reviewing user's identity; the review-pair law: only PENDING rows transition, the recorded row IS the deterministic loop's learning signal [D-05 + D-06]; the type filter tabs + the status filter + the per-row accept/reject with the typed note; the `clipboard-check` glyph is an EXISTING NON-DIRECTIONAL registry icon, tested AR+EN like every nav icon) |
| `ai.settings` | 18 الذكاء الاصطناعي | إعدادات الذكاء الاصطناعي / AI settings | — | `ai.settings.manage` | Settings (§8) — route `/ai/settings`, order 40 (the family's fourth row, W-263): THE AI SETTINGS BOARD (the owner's control plane over `GET/PUT /api/v1/ai/settings`: the OPT-IN toggle DEFAULT OFF — INV-045's own floor, the three-floors law [the flags + the opt_in + the cap stand together]; the provider select from the model-adapter registry [scripted/http-openai — provider config as data, D-02's port law]; the apiKey WRITE-ONLY and SEALED at the api, never returned; the monthly cost cap + the alert threshold fraction + the currency [D-19's cost law]; the no-training ack the live provider demands — the adapter contract's own clause). NO featureKey — the W-250 disclosed reading: the settings are the owner's control plane (an unflagged tenant configures but never uses — the flags + the opt_in + the cap stand together); the `settings` glyph is the settings group's own EXISTING registry icon [non-directional], tested AR+EN like every nav icon) |
| `ai.audit` | 18 الذكاء الاصطناعي | تدقيق الذكاء الاصطناعي / AI audit | — | `ai.audit.view` | List-Search (§2) — route `/ai/audit`, order 50 (the family's fifth row, W-263): THE AI AUDIT BOARD (the audit view over the trio `GET /api/v1/ai/audit/summary` [the month-to-date spend + the period] + `GET /audit/interactions?limit=50` [the append-only ledger: every model call's actor, feature, provider/model, tokens in/out, disposition + the outcome's compact render — INV-045 clause (3)] + `GET /audit/costs?period=` [the per-period cost ledger — clause (4), the same axis the `ai.activity-report` contract folds]; the `activity` glyph is an EXISTING NON-DIRECTIONAL registry icon, tested AR+EN like every nav icon) |

**THE VANISHING LAW (the AI row):** an unflagged tenant NEVER sees the group (the
0234 flags' default OFF — an unflagged tenant gets the typed feature refusal at the
api, never a half-family); a flagged tenant whose session lacks `ai.copilot.use` sees
NEITHER the row NOR the board. **THE DUAL-SCOPING LAW (INV-045 clause (3), the row's
own disclosure):** the row's permission gates the SURFACE only — every tool call
inside the copilot re-checks the acting user's OWN data permissions (a user without
`sales.statements.read` can open the board but a customer-statement ask REFUSES with
no data leak; the registry row is never a data grant). **THE W-254 EXTENSION (the
OCR row, the same law):** a flagged tenant whose session lacks `ai.ocr.use` sees
NEITHER the OCR row NOR the board — and the board's own accept act executes under
the confirming user's identity with the surface key re-checked at the api (the
confirm creates a DRAFT only; the suggestion review states are the tenant's own
ledger, never a client-side guess). **THE W-263 COMPLETION (the family's remaining
three rows, the same laws):** the suggestions row rides the `ai.suggest` family
flag exactly as the OCR row rides `ai.ocr` (an unflagged tenant never sees it);
the settings + audit rows carry NO featureKey — the W-250/W-263 disclosed reading
(the owner's control + audit planes are permission-gated only: an unflagged
tenant configures but never uses [the flags + the opt_in + the cap stand together,
INV-045's three floors], and the audit reads ride `ai.audit.view` alone — the
one-key law the `ai.activity-report` contract's Perm cell reuses); the boards
render the tenant's own ledger states only, never a client-side guess, and the
resolve/PUT acts re-check the surface key at the api under the acting user's
identity (the review-pair law: only PENDING suggestion rows transition).

### 1.23 PHASE-065 registry additions (Growth Platform & Customer Success — W-274 + W-276 + W-277 + W-279 + W-281)

THE SIX console rows of the growth family — D-12's own settings-group budget (NO new
group: the operator's consoles compose into the EXISTING settings group, the console
family's own parent since W-274, the 058/060/062 same-plane precedent). Same
resolution rule as every item — `entitlement(featureKey)` AND
`permission(user, branch)`, but these are PLATFORM-PLANE rows: the dual gates are the
059 platform-console precedent carried verbatim on every one of the six — the
`platform.ops_console` ENTITLEMENT key + the 0239-seeded permission keys (matrix
§3.41: platform_admin template ONLY, never tenant-assignable — the 0060 law). Mirrors
`packages/contracts/src/navigation.ts` (NAV_ITEMS 203 → 209 · NAV_GROUPS
18 UNCHANGED — the rows landed at their own waves; the partners + referrals pair at
W-281, the budget CLOSED). ⌘K + the sidebar + the mobile tabs all consume the same
registry rows (OA-04); the public surfaces (the voting board + the trust center +
the legal library + the public changelog) ride the marketing group UNGATED — never
NAV_ITEMS rows — and the partner portal rides its own shell outside the staff
registry (the 060 customer-portal precedent), the tenant referral card rides
/billing, the tips strip rides the dashboard (no rows — the one-owner-per-surface
law, D-12's own letter).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `platform.growth-analytics` | 15 الإعدادات | تحليلات النمو — الإيرادات / Growth analytics | `platform.ops_console` | `growth.analytics.view` | Dashboard (§1) — route `/platform/growth`, order 106 (the family's first row, W-274): THE GROWTH ANALYTICS CONSOLE — the FIRST platform-plane report pair rendered through the reporting engine on the platform console (D-14: the `@PlatformScope` console route drives the engine with the operator's own session + the platformDriven exemption): the MRR/ARR overview board with THE D-15 RECONCILIATION BADGE (the subscription-ledger tie, block-on-fail — the money never touches a JS float) + the churn/cohorts board; the `trending-up` glyph is an EXISTING NON-DIRECTIONAL registry icon (the sales-forecasts row's own glyph), tested AR+EN like every nav icon) |
| `platform.growth-campaigns` | 15 الإعدادات | حملات الإعلانات / Announcement campaigns | `platform.ops_console` | `growth.campaigns.manage` | List-Search (§2) — route `/platform/growth/campaigns`, order 107 (the family's second row, W-276): THE CAMPAIGNS CONSOLE — the operator's authoring + delivery board over the announcement campaigns (the D-16 law: the 062 InboxService substrate + the 041 outbox ONLY, never a second notification engine; the delivery sweep a per-tenant act through withTenantOnTx); the `megaphone` glyph is an EXISTING NON-DIRECTIONAL registry icon, tested AR+EN like every nav icon) |
| `platform.trust` | 15 الإعدادات | الثقة والمحتوى العام / Trust & public content | `platform.ops_console` | `platform.trust.manage` | List-Search (§2) — route `/platform/trust`, order 108 (the family's third row, W-277): THE TRUST & CONTENT CONSOLE — the owner sign-off gate over the trust center + the legal library + the public changelog feed (the W-278 changelog authoring act joins this same console — D-18); the PUBLIC /trust page (the marketing group) is UNGATED — this row points at the CONSOLE only; the `shield` glyph is an EXISTING NON-DIRECTIONAL registry icon, tested AR+EN like every nav icon) |
| `platform.feedback` | 15 الإعدادات | لوحة الاقتراحات — الإشراف / Feedback moderation | `platform.ops_console` | `growth.feedback.moderate` | List-Search (§2) — route `/platform/feedback`, order 109 (the family's fourth row, W-279): THE FEEDBACK MODERATION CONSOLE — the operator's queue over the feature-requests register (the status ladder PLANNED/IN_PROGRESS/SHIPPED + the spam hides; the PUBLIC voting board rides the marketing group, ungated — the D-17 five complete: PUBLIC_ROUTES 36 → 39); the `message-square` glyph is an EXISTING NON-DIRECTIONAL registry icon, tested AR+EN like every nav icon) |
| `platform.partners` | 15 الإعدادات | برنامج الشركاء / Partner program | `platform.ops_console` | `growth.partners.manage` | List-Search (§2) — route `/platform/partners`, order 110 (the family's fifth row, W-281): THE PARTNER PROGRAM CONSOLE — the W-270 API's own web seat: the reseller accounts with their margins + the attribution links with the RECORDED consent + the commission statements (statements, never payouts — CR-29 held); the reseller portal itself rides its own shell outside the staff registry (never a NAV_ITEMS row); the `users` glyph is an EXISTING NON-DIRECTIONAL registry icon (the partners group's own glyph class), tested AR+EN like every nav icon) |
| `platform.referrals` | 15 الإعدادات | برنامج الإحالات / Referral program | `platform.ops_console` | `growth.referrals.manage` | List-Search (§2) — route `/platform/referrals`, order 111 (the family's sixth row, W-281): THE REFERRALS CONSOLE — the W-269 referral engine's own deferred console wave closed: the cross-tenant referral-code register read (the 0248 SECURITY DEFINER projection `erp.platform_referral_register`, guarded in-body on `erp.platform_scope_active()` — zero new tables, zero new grants) + the generate act riding the W-269 service's own `generateCode` through the existing withTenantOnTx platform lane; the `link` glyph is an EXISTING NON-DIRECTIONAL registry icon (the attribution link's own shape), tested AR+EN like every nav icon) |

**THE VANISHING LAW (the platform rows, the 059 law):** these rows VANISH for
non-platform operators — a session without the `platform.ops_console` entitlement
NEVER sees any of the six (an ordinary tenant gets the typed refusal at the api,
never a half-family; the rows never render for tenant users at all, the §3.10
platform-staff law); an entitled platform operator whose session lacks the family's
permission key sees NEITHER the row NOR the board (the dual gates stand together —
the entitlement is never a data grant, and the console plane is never
feature-gated). **THE AR/EN PARITY:** the growth family's surfaces land 11,397 →
11,778 by both counts through the phase's waves (this wave's closing pair +77 keys
×2 — 52 partners-console + 25 referrals-console, 100% parity, no empty values); the
mobile dictionaries stay **371 UNCHANGED** (the growth consoles are operator
desktop-plane surfaces — no mobile tabs, no mobile rows).

### 1.24 PHASE-066 registry additions (IFRS Advanced Compliance I — the W-297 web workspace)

THE TEN rows of the IFRS compliance family — the plan's D-12 bind: ONE IFRS compliance
workspace section in the tenant web console (the registers + the tests + the disclosure
pack + the ECL board), the count bound at T-11's authoring: **NAV_ITEMS 209 → 219 ·
NAV_GROUPS 18 → 19** (the NINETEENTH group الامتثال المتقدم / IFRS compliance,
inserted after tax — the producer → consumer adjacency: the family reads what the
ledgers post and feeds what the reports render). Same resolution rule as every item —
`entitlement(featureKey)` AND `permission(user, branch)`: the NINE measurement rows ride
the 0253-seeded `ifrs.measurements` flag (business + enterprise — the F1 law) + their
0253-seeded `ifrs.*.manage` keys (matrix §3.42: OWNER + ACCOUNTANT, the D-10
tenant-plane accountant-work law); the disclosure pack rides the `ifrs.disclosures`
ENTERPRISE-only flag + the VIEWER-granted `ifrs.disclosures.read` key (the 0142 §1
viewer law). Mirrors `packages/contracts/src/navigation.ts`; ⌘K + the sidebar + the
mobile tabs all consume the same registry rows (OA-04 — the palette is DERIVED from
NAV_ITEMS, nothing else to add).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `ifrs.related-parties` | 11 الامتثال المتقدم | الأطراف ذات العلاقة / Related parties | `ifrs.measurements` | `ifrs.related-parties.manage` | List-Search (§2) — route `/ifrs/related-parties`, order 10: THE IAS 24 REGISTER (W-287's web seat) — the typed relation taxonomy with the D-05 evidence citation on every row + the SoD approve/retire ladder; the `network` glyph is an EXISTING NON-DIRECTIONAL registry icon, tested AR+EN like every nav icon |
| `ifrs.grants` | 11 الامتثال المتقدم | المنح الحكومية / Government grants | `ifrs.measurements` | `ifrs.grants.manage` | List-Search (§2) — route `/ifrs/grants`, order 20: THE IAS 20 REGISTER (W-288's web seat) — both recognition methods + the recognize/forfeit acts with the BR-111 flip localized; the `stamp` glyph is an EXISTING NON-DIRECTIONAL registry icon |
| `ifrs.held-for-sale` | 11 الامتثال المتقدم | الأصول المحتفظ بها للبيع / Held for sale | `ifrs.measurements` | `ifrs.held-for-sale.manage` | List-Search (§2) — route `/ifrs/held-for-sale`, order 30: THE IFRS 5 FLEET (W-289's web seat) — the six-code criteria checklist + the classify/remeasure acts with the BR-112 cap localized; the `archive` glyph is an EXISTING NON-DIRECTIONAL registry icon |
| `ifrs.investment-property` | 11 الامتثال المتقدم | العقارات الاستثمارية / Investment property | `ifrs.measurements` | `ifrs.investment-property.manage` | List-Search (§2) — route `/ifrs/investment-property`, order 40: THE IAS 40 FLEET (W-289's web seat) — the per-property model election + the fair-value update riding the 026 revaluation machinery; the `building` glyph is an EXISTING NON-DIRECTIONAL registry icon |
| `ifrs.impairment` | 11 الامتثال المتقدم | الإضمحلال ووحدات توليد النقد / Impairment & CGUs | `ifrs.measurements` | `ifrs.impairment.manage` | List-Search (§2) — route `/ifrs/impairment`, order 50: THE IAS 36 CONSOLE (W-290's web seat) — the CGU register with the D-15 approve gate + the test workflow with the SoD posting floor + the BR-109 capped reversal localized; the `flask-conical` glyph is an EXISTING NON-DIRECTIONAL registry icon |
| `ifrs.goodwill` | 11 الامتثال المتقدم | الشهرة / Goodwill | `ifrs.measurements` | `ifrs.goodwill.manage` | List-Search (§2) — route `/ifrs/goodwill`, order 60: THE IFRS 3 REGISTER (W-291's web seat) — the CGU-allocated balances + the annual-test due board + the sweep (empty-capable by design, D-07); the `pyramid` glyph is an EXISTING NON-DIRECTIONAL registry icon |
| `ifrs.provisions` | 11 الامتثال المتقدم | المخصصات والأحداث الطارئة / Provisions & contingencies | `ifrs.measurements` | `ifrs.provisions.manage` | List-Search (§2) — route `/ifrs/provisions`, order 70: THE IAS 37 CONSOLE (W-292's web seat) — the typed register with the BR-110 trio + the append-only movements ledger + the disclosure-only contingencies register; the `shield` glyph is an EXISTING NON-DIRECTIONAL registry icon |
| `ifrs.going-concern` | 11 الامتثال المتقدم | افتراض الاستمرارية / Going concern | `ifrs.measurements` | `ifrs.going-concern.manage` | List-Search (§2) — route `/ifrs/going-concern`, order 80: THE IAS 1 ASSESSMENTS (W-293's web seat) — one per fiscal period at close, the D-16 material-uncertainty disclosure gate localized; the `activity` glyph is an EXISTING NON-DIRECTIONAL registry icon |
| `ifrs.ecl` | 11 الامتثال المتقدم | الخسائر الائتمانية المتوقعة / Expected credit losses | `ifrs.measurements` | `ifrs.ecl.manage` | List-Search (§2) — route `/ifrs/ecl`, order 90: THE ECL BOARD (W-294's web seat) — the evidenced-rate register + the BR-113 worksheet read + the run ledger + the §2.10 movement schedule; the `percent` glyph is an EXISTING NON-DIRECTIONAL registry icon |
| `ifrs.disclosures` | 11 الامتثال المتقدم | حزمة الإفصاحات / Disclosure pack | `ifrs.disclosures` | `ifrs.disclosures.read` | Report Page (§7) — route `/ifrs/disclosures`, order 100: THE FIVE REPORT CONTRACTS' RENDERING SURFACE (W-295's web seat) — ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix (D-11), each deep-linked into the reports workspace's `?report=` selection; the ONLY row on the ENTERPRISE-only `ifrs.disclosures` flag; the `file-text` glyph is an EXISTING NON-DIRECTIONAL registry icon |

**THE VANISHING LAW (the IFRS family's own shape):** without the `ifrs.measurements`
entitlement the group vanishes ENTIRELY (a STARTER tenant never sees a half family —
the honest flag floor); an entitled session missing one per-surface key drops only that
row (the accountant class's least-privilege floor). **THE AR/EN PARITY:** the IFRS
family's surfaces land 11,778 → 12,072 by both counts at THIS wave (+294 keys ×2 — the
shared section vocabulary + the TEN boards, 100% parity, no empty values); the mobile
dictionaries stay **371 UNCHANGED** (the IFRS consoles are tenant desktop-plane
surfaces — no mobile tabs, no mobile rows).

### 1.25 PHASE-067 registry additions (IFRS Ownership & Structured Reporting — the W-313 web workspace)

THE SEVEN rows of the ownership & structured-reporting family — the plan's D-15
bind: ONE ownership & structured-reporting workspace section in the tenant web
console (the combination register + the SBP console + the DB-plan position + the
actuarial board + the hyperinflation runs + the NCI ownership + the XBRL layer),
the count bound at T-12's authoring: **NAV_ITEMS 219 → 226 ·
NAV_GROUPS 19 → 20** (the TWENTIETH group الملكية والتقارير المنظمة /
Ownership & structured reporting, inserted after ifrs — the producer → consumer
adjacency: the family reads what the measurement family posts and feeds what the
reports render). Same resolution rule as every item —
`entitlement(featureKey)` AND `permission(user, branch)`: the SIX ownership rows
ride the 0265-seeded `ifrs.ownership` flag (ENTERPRISE only — the closed-catalog
registration, the F1 law) + their 0265-seeded `ifrs.*.manage` keys (matrix §3.43:
OWNER + ACCOUNTANT, the D-12 tenant-plane accountant-work law); the XBRL row rides
the 0265-seeded `ifrs.structured_reporting` ENTERPRISE-only flag + the
`ifrs.xbrl.manage` key. The SEVEN boards render the W-303…W-312 engines' figures
VERBATIM over the EXISTING api family routes (the W-281/W-297 web-console
precedent — the boards never grow their own service lane; the read-only seats
keep every write on the engine's own acts). Mirrors
`packages/contracts/src/navigation.ts`; ⌘K + the sidebar + the
mobile tabs all consume the same registry rows (OA-04 — the palette is DERIVED from
NAV_ITEMS, nothing else to add); the nav-icons registry-coverage guard now covers
the GROUP plane too (the `shapes` group glyph's own lane — the W-276 catch's law
made structural on both planes).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `ownership.combinations` | 12 الملكية والتقارير المنظمة | اندماج الأعمال / Business combinations | `ifrs.ownership` | `ifrs.combinations.manage` | List-Search (§2) — route `/ifrs/combinations`, order 10: THE IFRS 3 REGISTER + THE PPA WORKSHEET VIEW + THE POSTING STATE (W-303/W-304's web seat) — the acquisition header with the consideration breakdown + the contingent-consideration class, the append-only worksheet lines with their D-05 citations + the net-identifiable-assets fold, the row's own status ladder + the engine journal link + the 066 goodwill-register landing; the `git-compare-arrows` glyph is an EXISTING NON-DIRECTIONAL registry icon, tested AR+EN like every nav icon |
| `ownership.sbp` | 12 الملكية والتقارير المنظمة | المدفوعات على أساس الأسهم / Share-based payments | `ifrs.ownership` | `ifrs.sbp.manage` | List-Search (§2) — route `/ifrs/sbp`, order 20: THE IFRS 2 PLANS + GRANTS BOARD (W-306's web seat) — the equity-settled/cash-settled plans with the vesting terms + the grant counts + the in-flight floor, the grants board with the sourced grant-date fair value (never a fabricated price) + the engine's own posted-slice progress fold; the `stamp` glyph is an EXISTING NON-DIRECTIONAL registry icon |
| `ownership.db-plans` | 12 الملكية والتقارير المنظمة | خطط المزايا المحددة / Defined-benefit plans | `ifrs.ownership` | `ifrs.db-plans.manage` | List-Search (§2) — route `/ifrs/db-plans`, order 30: THE IAS 19 PLAN REGISTER + THE NET-DB-LIABILITY POSITION FOLD (W-307's web seat) — the benefit formula per plan (the register computes it, never advises) + the engine journals' OWN fold: the liability carrying + the P&L-recognized service/interest components + the OCI-style remeasurement reserve + the run/remeasurement ladders' own heights; the `calculator` glyph is an EXISTING NON-DIRECTIONAL registry icon |
| `ownership.actuarial` | 12 الملكية والتقارير المنظمة | الافتراضات الاكتوارية / Actuarial assumptions | `ifrs.ownership` | `ifrs.actuarial.manage` | List-Search (§2) — route `/ifrs/actuarial`, order 40: THE VERSION-WALK BOARD + THE APPEND-ONLY RUN LEDGER (W-308's web seat) — every version with its cited source (the D-05 law: every rate sourced, never a guessed rate) + the one-active supersede ladder + the frozen assumptions snapshot + the computed service/interest/remeasurement trio with the engine journal link, plan-scoped by the API's own design; the `gauge` glyph is an EXISTING NON-DIRECTIONAL registry icon |
| `ownership.hyperinflation` | 12 الملكية والتقارير المنظمة | التضخم المفرط / Hyperinflation | `ifrs.ownership` | `ifrs.hyperinflation.manage` | List-Search (§2) — route `/ifrs/hyperinflation`, order 50: THE IAS 29 DESIGNATION REGISTER + THE RESTATEMENT RUN LEDGER (W-309's web seat) — the index series with the observations map + the cited official-designation evidence (a series is born un-designated — the designation itself the activation act, D-08) + the append-only runs with the frozen index snapshot + the persisted restated figures + the net-monetary gain/loss posting; the `trending-up` glyph is an EXISTING NON-DIRECTIONAL registry icon |
| `ownership.nci` | 12 الملكية والتقارير المنظمة | الحصص غير المسيطرة / Non-controlling interests | `ifrs.ownership` | `ifrs.nci.manage` | List-Search (§2) — route `/ifrs/nci`, order 60: THE OWNERSHIP REGISTER + THE PARTIAL-GOODWILL CONSISTENCY PROBE (W-310's web seat) — the group-entities ownership walk with the D-05 evidence + the honest NULL not-formalized state (a real state, never a guessed split) + every COMPLETED PARTIAL-election combination re-derived through the W-304 pure fold against the 066 register's own gross, the verdicts listed never fabricated; the `pie-chart` glyph is an EXISTING NON-DIRECTIONAL registry icon |
| `ownership.xbrl` | 12 الملكية والتقارير المنظمة | التقارير المنظمة (XBRL) / Structured reporting (XBRL) | `ifrs.structured_reporting` | `ifrs.xbrl.manage` | List-Search (§2) — route `/ifrs/xbrl`, order 70: THE TAXONOMY MAPPING REGISTER + THE VALIDATION RUN LEDGER + THE EXPORT-GATE POSTURE (W-311's web seat) — the statement-line → concept mappings with the bilingual presentation labels, the append-only tagged-fact runs with their unmapped/failing counts (COMPLETED ⇔ zero unmapped + zero failing, D-09/BR-116), the export posture rendered through the export wizard — never a second export surface; the ONLY row on the ENTERPRISE-only `ifrs.structured_reporting` flag; the `barcode` glyph is an EXISTING NON-DIRECTIONAL registry icon |

**THE VANISHING LAW (the ownership family's own shape):** without the
`ifrs.ownership` entitlement the SIX ownership rows vanish ENTIRELY (a business
tenant never sees a half family — the honest ENTERPRISE-only flag floor); the
XBRL row rides its own ENTERPRISE-only `ifrs.structured_reporting` flag, so a
session with neither entitlement loses the whole group; an entitled session
missing one per-surface key drops only that row (the accountant class's
least-privilege floor). **THE AR/EN PARITY:** the ownership family's surfaces
land 12,072 → 12,267 by both counts at THIS wave (+195 keys ×2 — the shared
section vocabulary + the SEVEN boards, 100% parity, no empty values); the mobile
dictionaries stay **371 UNCHANGED** (the ownership consoles are tenant
desktop-plane surfaces — no mobile tabs, no mobile rows).

### 1.26 PHASE-068 registry additions (Accrual & Recurring Commerce — the W-330 web workspace)

THE SEVEN rows of the accrual & recurring-commerce family — the plan's D-12
bind: ONE accrual & recurring-commerce workspace section in the tenant web
console (the allocation-schedule workspace + the deferred/prepaid balances + the
accrual templates & the close checklist + the recurring invoice templates &
runs + the customer standing orders + the subscriptions & usage board + the
contract balances/RPO), the count bound at T-12's authoring: **NAV_ITEMS 226 →
233 · NAV_GROUPS 20 → 21** (the TWENTY-FIRST group الاستحقاق والتجارة المتكررة /
Accrual & recurring commerce, inserted after ownership — the producer →
consumer adjacency: the family reads what the operating modules post — sales
invoices, supplier invoices, service contracts — and feeds what the reports
render). Same resolution rule as every item —
`entitlement(featureKey)` AND `permission(user, branch)`: the FOUR
accounting-family rows (the schedules + the balances + the templates + the
contract balances) ride the 0270-seeded `accounting.accrual_engine` flag
(BUSINESS+ENTERPRISE — the closed-catalog registration, the F1 law) on their
0270-seeded read keys (matrix §3.44: the tenant-plane accountant-work law); the
recurring pair rides the `sales.recurring_billing` flag + its 0270-seeded
manage keys; the subscriptions row rides the `sales.subscriptions_depth` flag
+ the `sales.usage.manage` key. The SEVEN boards render the W-320…W-328
engines' figures VERBATIM over the EXISTING api family routes (the
W-281/W-297/W-313 web-console precedent — the boards never grow their own
service lane; the read-only seats keep every write on the engine's own acts,
the schedule workspace's period-run act the ONE act seat, through the standing
engine). Mirrors `packages/contracts/src/navigation.ts`; ⌘K + the sidebar + the
mobile tabs all consume the same registry rows (OA-04 — the palette is DERIVED
from NAV_ITEMS, nothing else to add); the nav-icons registry-coverage guard
covers the GROUP plane too (the `hourglass` group glyph's own lane — the
W-276/W-313 catch's law structural on both planes).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `accrual.schedules` | 13 الاستحقاق والتجارة المتكررة | جداول التخصيص / Allocation schedules | `accounting.accrual_engine` | `accounting.allocation.read` | List-Search (§2) — route `/accrual/schedules`, order 10: THE ALLOCATION-SCHEDULE WORKSPACE (W-320/W-321/W-322/W-323's web seat) — the register (the rule + the amount + the window + the posting state) + the append-only period grid with the per-period slices and the posted journal links + the released-vs-remaining progress fold (the balance reports' own feed) + THE PERIOD-RUN ACT (each due slice posts exactly once; the replay the BR-117 typed rejection, the concurrent double-fire the graceful skip); the `calendar-clock` glyph is an EXISTING NON-DIRECTIONAL registry icon, tested AR+EN like every nav icon |
| `accrual.balances` | 13 الاستحقاق والتجارة المتكررة | الأرصدة المؤجلة والمدفوعة مقدمًا / Deferred & prepaid balances | `accounting.accrual_engine` | `accounting.allocation.read` | Report Page (§7) — route `/accrual/balances`, order 20: THE DEFERRED & PREPAID BALANCES BOARD (W-321/W-323's web seat) — the deferred-revenue liability fold per customer/contract group (the scheduled · released-to-date · remaining grid — what releases when) BESIDE the prepaid-expense coverage fold per supplier (the amortized-to-date + the remaining grid), the completeness law (Σ released + Σ remaining = the registered amount EXACTLY) the engine's own re-proof at every read; the `wallet-cards` glyph is an EXISTING NON-DIRECTIONAL registry icon |
| `accrual.templates` | 13 الاستحقاق والتجارة المتكررة | قوالب الاستحقاق وقائمة الإقفال / Accrual templates & close checklist | `accounting.accrual_engine` | `accounting.allocation.read` | List-Search (§2) — route `/accrual/templates`, order 30: THE ACCRUAL TEMPLATES + THE CLOSE-CHECKLIST SECTION (W-324's web seat) — the AT_CLOSE template register with the pair state (the accrual journal link + the reversal journal link) + the close-checklist plane (§2.9's «what released, what remains, what reverses tomorrow»: the pending templates · the generated accruals [DRAFT · awaiting approval · posted] · the reversals scheduled for tomorrow's period + the overdue catch-up board); the pair posts exactly once each (BR-119); the `clipboard-check` glyph is an EXISTING NON-DIRECTIONAL registry icon |
| `accrual.recurring` | 13 الاستحقاق والتجارة المتكررة | الفواتير المتكررة / Recurring invoices | `sales.recurring_billing` | `sales.recurring.manage` | List-Search (§2) — route `/accrual/recurring`, order 40: THE RECURRING TEMPLATES + THE RUNS BOARD (W-325's web seat) — the generic sales-invoice template register (customer · cycle · validity · next run · the status ladder) + the append-only runs ledger with the outcome vocabulary (GENERATED · SKIPPED · FAILED · LOCKED — the 0268 closed set) + the invoice links + the typed errors; the generation idempotent per period key (the contract_invoices pattern generalized, the concurrent double-fire the graceful skip); the `calendar-days` glyph is an EXISTING NON-DIRECTIONAL registry icon |
| `accrual.standing-orders` | 13 الاستحقاق والتجارة المتكررة | الأوامر الدائمة للعملاء / Customer standing orders | `sales.recurring_billing` | `sales.standing-orders.manage` | List-Search (§2) — route `/accrual/standing-orders`, order 50: THE CUSTOMER STANDING-ORDERS BOARD (W-326's web seat) — the register with the cycle + the validity window + the max-commitment cap + the released-to-date + the price-locked posture; the release discipline mirrors the blanket_orders law (the over-release the typed rejection, the releases idempotent per period key); the `list-ordered` glyph is an EXISTING NON-DIRECTIONAL registry icon |
| `accrual.subscriptions` | 13 الاستحقاق والتجارة المتكررة | الاشتراكات والاستخدام / Subscriptions & usage | `sales.subscriptions_depth` | `sales.usage.manage` | List-Search (§2) — route `/accrual/subscriptions`, order 60: THE SUBSCRIPTIONS & USAGE BOARD (W-327's web seat) — the metered-usage register (the events with their contract + metered fee item + occurred-at + the quantity/unit pair — NO price ever rides the event) + the honest unrated queue (the per-event reason: awaiting the billing run · an unpriced plan line · no plan line · already invoiced · the contract not billing — never a guessed rate, D-07/BR-120); the `activity` glyph is an EXISTING NON-DIRECTIONAL registry icon |
| `accrual.contract-balances` | 13 الاستحقاق والتجارة المتكررة | أرصدة العقود والالتزامات المتبقية / Contract balances & RPO | `accounting.accrual_engine` | `sales.contract-balances.read` | Report Page (§7) — route `/accrual/contract-balances`, order 70: THE CONTRACT BALANCES + THE RPO BOARD (W-328's web seat) — the recognized-vs-billed derivation register with the IFRS-15 classification (CONTRACT_ASSET when recognized > billed [L2-14] · CONTRACT_LIABILITY when billed > recognized [L2-17] — the computation stamps append-only, the register IS the audit) + the RPO disclosure (the transaction price allocated to unsatisfied obligations with the expected timing — the pending grid's own due dates, the weighted rules' named obligations one per row, the ratably window's remaining ladder its own single obligation); the `scale` glyph is an EXISTING NON-DIRECTIONAL registry icon |

**THE VANISHING LAW (the accrual family's own shape):** without the family's
entitlements the rows vanish ENTIRELY (a STARTER tenant never sees a half
family — the honest flag floor, each family's own flag its own lane: without
`accounting.accrual_engine` the FOUR accounting-family rows go, without
`sales.recurring_billing` the recurring pair goes, without
`sales.subscriptions_depth` the subscriptions row goes — never a partial
render, never an ungated board); an entitled session missing one per-surface
key drops only that row (the accountant class's least-privilege floor).
**THE AR/EN PARITY:** the accrual family's surfaces land 12,267 → 12,446 by
both counts at THIS wave (+179 keys ×2 — the shared section vocabulary + the
SEVEN boards, 100% parity, no empty values); the mobile dictionaries stay
**371 UNCHANGED** (the accrual consoles are tenant desktop-plane surfaces — no
mobile tabs, no mobile rows).

### 1.1 v2.0 registry additions (Blueprint v2.0)

Added by [../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md) §K (ED-12). Same
resolution rule as every item — `entitlement(featureKey)` AND `permission(user, branch)`;
feature keys per [../product/FEATURE_CATALOG.md](../product/FEATURE_CATALOG.md),
permissions per [../security/AUTHORIZATION_MATRIX.md](../security/AUTHORIZATION_MATRIX.md)
§3.11–§3.15, archetypes per [PAGE_ARCHETYPES.md](PAGE_ARCHETYPES.md). The PHASE-027
rows (الخزينة ×2 + المبيعات ×1) shipped with migration `0038_notes_installments.sql` —
routes `/notes`, `/notes/calendar`, `/installments`; register/detail/calendar/reports
surfaces navigate through the in-page tab strip (one-item-many-screens, the fixed-assets
precedent).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `sales.installment-plans` | 2 المبيعات | خطة الأقساط / Installment plans | `installments.plans` | `installments.plans.view` | List + Search (§2) — route `/installments`; plan creation runs as Wizard (§9) |
| `accounting.fixed-assets` | 6 المحاسبة | الأصول الثابتة / Fixed assets | `fixed_assets.register` | `fixed_assets.assets.view` | List + Search (§2); asset cards on Document Detail (§5) |
| `accounting.budgets` | 6 المحاسبة | الموازنات / Budgets | `budgeting.budgets` | `budgeting.budgets.view` | List + Search (§2) + Create/Edit Form (§3) for budget lines |
| `treasury.cheques-notes` | 7 الخزينة | الشيكات والأوراق التجارية / Cheques & notes | `notes.received` | `notes.notes.view` | List + Search (§2) — route `/notes`; note lifecycle on Document Detail (§5) with the `note_events` custody timeline (`TimelinePanel`) |
| `treasury.pdc-calendar` | 7 الخزينة | تقويم الاستحقاق / Maturity calendar | `notes.pdc_calendar` | `notes.notes.view` | Dashboard (§1 — the maturity workspace) — route `/notes/calendar`, with list drill (§2) |
| `reports.consolidated` | 8 التقارير | القوائم الموحدة / Consolidated statements | `consolidation.reports` | `consolidation.reports.view` | Report Page (§7) — route `/consolidation`; promoted from template-injected nav to a **CORE NAV_ITEMS entry at PHASE-035** (template-independent — template-less tenants now see القوائم الموحدة) |
| `payroll.employees` | 11 الموظفون والرواتب | الموظفون / Employees | `payroll.employees` | `payroll.employees.view` | List + Search (§2) |
| `payroll.salary-structures` | 11 الموظفون والرواتب | هياكل الرواتب / Salary structures | `payroll.salary_structures` | `payroll.salary_structures.manage` (view implied) | List + Search (§2) + Create/Edit Form (§3) |
| `payroll.runs` | 11 الموظفون والرواتب | تشغيلات الرواتب / Payroll runs | `payroll.runs` | `payroll.runs.view` | List + Search (§2); pending approvals surface in Approval Queue (§6) |
| `payroll.loans` | 11 الموظفون والرواتب | سلف الموظفين / Employee loans | `payroll.loans` | `payroll.loans.manage` (view implied) | List + Search (§2) |
| `hr.attendance` | 11 الموظفون والرواتب | الحضور والغياب / Attendance | `hr.attendance` | `hr.attendance` | List + Search (§2) — route `/hr/attendance` (the daily register + the exception board; the import wizard at `/hr/attendance/import` under `hr.attendance.import`); **PHASE-045** |
| `hr.leave` | 11 الموظفون والرواتب | الإجازات / Leave | `hr.leave` | `hr.leave` | List + Search (§2) — route `/hr/leave` (requests + balances + the type catalog); **PHASE-045** |
| `hr.shifts` | 11 الموظفون والرواتب | الورديات وجدول التشغيل / Shifts & roster | `hr.shifts` | `hr.shifts` | Settings-style workspace — route `/hr/shifts` (the shift templates + the roster editor grid + the rotation generator); **PHASE-045** |
| `hr.self` | 11 الموظفون والرواتب | الخدمة الذاتية / Self-service | `hr.attendance` | — (deliberately NONE — the runtime-granted plane) | List + Search (§2) — route `/hr/self` (own attendance calendar, own leave + balance, own roster); `hr.self_service` is runtime-granted to every authenticated linked account (SELF_SCOPE_KEYS) and `effectivePermissions` never carries it, so a permission-gated item would render for owners only and hide the tab from the employees it exists for; unlinked accounts click through to the honest not-linked state; **PHASE-045** |
| `payroll.statutory-profiles` | 11 الموظفون والرواتب | الملفات القانونية / Statutory profiles | `payroll.statutory-profiles` | `payroll.statutory` | List + Search (§2) — route `/payroll/statutory-profiles` (the GOSI/PIT/EOSB row-sets: effective dates, verification badges, the BR-085 verify action under `payroll.statutory.verify`, the AE/EG/JO blocked states with the honest REQUIRES_VERIFICATION badges); **PHASE-046** |
| `payroll.eosb` | 11 الموظفون والرواتب | نهاية الخدمة / EOSB | `payroll.eosb` | `payroll.eosb` | List + Search (§2) — route `/payroll/eosb` (the per-employee entitlement/provision reconciliation: service years, tier days, computed entitlement, the standing provision, settled, the G-54 true-up action); **PHASE-046** |
| `hr.performance` | 11 الموظفون والرواتب | الأداء والتقييم / Performance | `hr.performance` | `hr.performance.view` | List + Search (§2) — route `/hr/performance` (FIVE tabs: the cycle register with the one-way lifecycle acts, MY REVIEWS — the own-rows submission plane, the calibration view with **BR-090's aggregate panel** — the ≥ 3 relationships only, never an attributed source, the goals cascade with BR-089's explicit weight check, and the competency framework + the tenant's 1–5 scale descriptors); **PHASE-047** |
| `hr.recruitment` | 11 الموظفون والرواتب | التوظيف والتعيين / Recruitment | `hr.recruitment` | `hr.recruitment.view` | List + Search (§2) — route `/hr/recruitment` (THREE tabs: the vacancy lifecycle, **BR-088's monotonic applicant pipeline** with the recorded REOPEN and the written-once hire link, and the panel interviews with the OWN-slot scorecard); **PHASE-047** |
| `hr.training` | 11 الموظفون والرواتب | التدريب والشهادات / Training & certifications | `hr.training` | `hr.training.view` | List + Search (§2) — route `/hr/training` (THREE tabs: the program catalog — cost is money, ADR-0009, the enrollments register — the COMPLETED edge stamps completed_at once with the result, and the certifications with the expiry chips — the sweep's probe-2 visibility); **PHASE-047** |
| `hr.org-structure` | 11 الموظفون والرواتب | الهيكل التنظيمي / Org structure | `hr.org` | `hr.org.view` | Settings-style workspace — route `/hr/org-structure` (THREE tabs: the org-unit tree with **the cycle-safe MOVE through the guarded API — never client-side reordering (D-09)**, the position register, and **the HR-10 documents & alerts plane** — the tenant-wide alert list + the register management + the sweep's registration surface: the tenant-configurable thresholds + the explicit off switch, red line 5's DATA law); **PHASE-047** |

### 1.2 PHASE-035 registry additions (Blueprint v3.0 — activation)

The three inventory surfaces (audit EVAL-F-1/F-2): fully-built APIs and flows that
no tenant could reach from the sidebar until PHASE-035 registered them. Same
resolution rule as every item — `entitlement(featureKey)` AND `permission(user,
branch)`; the register + write-off / sold-at actions inside batches/serials run
under `inventory.tracking.manage`.

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `inventory.batches` | 4 المخزون | الدفعات والصلاحية / Batches & expiry | `inventory.batch_tracking` | `inventory.moves.view` | List + Search (§2) — route `/inventory/batches`, order 90; register + write-off actions under `inventory.tracking.manage` |
| `inventory.serials` | 4 المخزون | الأرقام التسلسلية / Serial numbers | `inventory.serial_tracking` | `inventory.moves.view` | List + Search (§2) — route `/inventory/serials`, order 100; register + sold-at actions under `inventory.tracking.manage` |
| `inventory.adjustments` | 4 المخزون | تسويات المخزون / Stock adjustments | `inventory.stock_ledger` | `inventory.stock.view` | List + Search (§2), read-only — route `/inventory/adjustments`, order 110; posting stays in the count wizard by design |

### 1.3 PHASE-036 registry additions (Blueprint v3.0 — extensibility core)

The custom-fields manager (audit FD-18/FD-19/FD-20; [ADR-0019](../architecture/ADR/ADR-0019-custom-fields-typed-value-store.md)):
the settings-plane surface for definitions, picklists, and per-entity form layouts.
Same resolution rule as every item — `entitlement(featureKey)` AND `permission(user,
branch)`; a starter tenant sees no custom-fields navigation (the `platform.custom_fields`
plan grant rides migration `0049`). The per-entity form designer and the shared
`CustomFieldSurface` render inside the first-wave entity forms — not sidebar items.

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `settings.custom_fields` | 10 الإعدادات | الحقول المخصصة / Custom fields | `platform.custom_fields` | `configuration.custom_fields.read` | Settings (§8) — route `/settings/custom-fields`: the definitions + picklists manager (definitions / قوائم القيم), with the per-entity form designer (مصمم النماذج) opening from it; create/update/archive actions run under `configuration.custom_fields.manage` / `configuration.form_layouts.manage` |

### 1.4 PHASE-038 registry additions (Blueprint v3.0 — procurement sourcing)

The sourcing cluster (CR-08; [../product/FEATURE_CATALOG.md](../product/FEATURE_CATALOG.md)
§9): four purchasing items in group 3 المشتريات — the RFQ negotiation loop, the blanket
agreements, the supplier scorecards, and the CAPEX worklist. Same resolution rule as
every item — `entitlement(featureKey)` AND `permission(user, branch)`; the portal
skeleton has no sidebar item by design (the supplier submits through the scoped public
endpoint, never through the app shell). Visibility is **server-resolved**
(`resolveNavigation`) per BR-039 — entitlement and permission are evaluated on the API
side, never inferred in the client.

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `purchasing.rfqs` | 3 المشتريات | طلبات عروض الأسعار / RFQs & sourcing | `purchasing.rfqs` | `purchasing.rfqs.read` | List + Search (§2) — route `/purchasing/rfq`; the comparison/award matrix and the award→PO generation run inside the detail surface under `purchasing.rfqs.award` |
| `purchasing.blanket_orders` | 3 المشتريات | الاتفاقيات الإطارية / Blanket agreements | `purchasing.blanket_orders` | `purchasing.rfqs.read` | List + Search (§2) — route `/purchasing/blanket-orders`; releases generate the executable PO in-document |
| `purchasing.supplier_scorecards` | 3 المشتريات | تقييم الموردين / Supplier scorecards | `purchasing.supplier_scorecards` | `purchasing.rfqs.read` | Dashboard (§1) — route `/purchasing/supplier-scorecards`; the rolling scorecard + the approved-vendor-per-item list; recompute/review under `purchasing.suppliers.rate` |
| `purchasing.capex` | 3 المشتريات | طلبات الشراء الرأسمالي / CAPEX requests | `purchasing.capex_requests` | `purchasing.capex.read` | List + Search (§2) — route `/purchasing/capex-requests`; the budget guard runs at submit (advisory default), approve/reject under `purchasing.capex.approve` (SoD creator ≠ approver) |

### 1.5 PHASE-039 registry additions (Blueprint v3.0 — returns & collections)

The returns & collections cluster (CR-09; [../product/FEATURE_CATALOG.md](../product/FEATURE_CATALOG.md)
§8/§9): the customer RMA + warranty workspace (the warranties ride the returns screen
as its second tab), the dunning engine's collections workspace (letters, policies,
actions, credit reviews, agencies), and the supplier-returns (RTV) register. Same
resolution rule as every item — `entitlement(featureKey)` AND `permission(user,
branch)`; visibility is **server-resolved** (`resolveNavigation`) per BR-039, and all
three mirror `packages/contracts/src/navigation.ts` (orders 70/80/45 — Transaction
Entry workspaces under matrix §3.17's keys).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `sales.returns` | 2 المبيعات | مرتجعات البيع / Sales returns | `sales.rma` | `sales.rma.read` | Transaction Entry (§4) — route `/sales/returns`, order 70: the RMA lifecycle (approve SoD, receive, inspect, complete) with the managed-warranty register as the screen's second tab; actions under `sales.rma.manage` / `sales.rma.approve` / `sales.warranties.manage` |
| `sales.dunning` | 2 المبيعات | التحصيل والمطالبات / Collections & dunning | `sales.dunning` | `sales.dunning.manage` | Transaction Entry (§4) — route `/sales/dunning`, order 80: the collections worklist — policies ladder, letters register + sweep, late-fee charge/waive, actions log, credit reviews, and the agencies/referrals layer (`sales.late-fees.manage` / `sales.collection-agencies.manage`) |
| `purchasing.returns` | 3 المشتريات | مرتجعات الموردين / Supplier returns | `purchasing.rma` | `purchasing.rma.read` | Transaction Entry (§4) — route `/purchasing/returns`, order 45: the RTV lifecycle (approve SoD, ship, credit — the G-38 debit note) under `purchasing.rma.manage` |

### 1.6 PHASE-040 registry additions (Blueprint v3.0 — data onboarding & migration toolkit)

The imports hub (CR-10; [../product/FEATURE_CATALOG.md](../product/FEATURE_CATALOG.md)
§3): one settings-plane item — the `/settings/imports` surface (the seven-kind wizard
with the BR-066 dry-run → acknowledged-atomic-commit discipline, the saved-mapping
manager, the jobs history, and the IN-26 QuickBooks/Odoo/Excel-generic adapter
templates). Same resolution rule as every item — `entitlement(featureKey)` AND
`permission(user, branch)`; a starter tenant sees no imports navigation (the
`platform.data_migration` plan grant rides migration 0060 §8 — business + enterprise,
the 0051 tier-4 precedent). The one-click demo-data surface deliberately has NO
sidebar item: it lives on the onboarding home (`platform.demo_data` is granted to ALL
plans — the trial-enablement decision — and the onboarding wizard's step-3 result
screen links to the hub). The command palette inherits the entry through
`resolveNavigation` (OA-04). Mirrors `packages/contracts/src/navigation.ts`
(`settings.imports`, order 80).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `settings.imports` | 10 الإعدادات | استيراد البيانات والترحيل / Data import & migration | `platform.data_migration` | `configuration.imports.manage` | Wizard (§9) — route `/settings/imports`, order 80: four tabs (the import wizard — kind → upload → column mapping with auto-detect + saved-mapping reuse → dry-run report (bilingual AR+EN per-row issues) → ack-gated commit with polling; the jobs history; the saved mappings; the migration adapters with the documented-mapping template downloads); writes gate in-screen on `configuration.imports.manage` |

### 1.7 PHASE-041 registry additions (Blueprint v3.0 — communications hub)

The communications hub (H-22; [../product/FEATURE_CATALOG.md](../product/FEATURE_CATALOG.md)
§3): two items — the settings-plane back office (message templates channel × locale ×
module with the fail-closed preview, the BR-067 provider selection with sealed
credentials + per-market senders + the daily hard cap, and the tenant-default
notification matrix) and the home-plane unified inbox (the per-partner message+call
timeline, the IN-16 call logger, and the caller's own TB-23 preference matrix). Same
resolution rule as every item — `entitlement(featureKey)` AND `permission(user,
branch)`; the settings hub rides the ALL-plans `communication.outbound` grant (the
SANDBOX defaults render honestly on every plan — paid provider selections fail
closed server-side at save time), while the inbox carries NO feature key
(`communication.inbox.read` is granted to every role template — a workspace surface,
the notifications-inbox precedent). The calendar connect (IN-17/IN-18) deliberately
has NO sidebar item: the OAuth flows + the review-only contacts-sync queue surface
from task screens and the inbox (the `communication.calendar.connect` API routes
serve them). The command palette inherits both entries through `resolveNavigation`
(OA-04). Mirrors `packages/contracts/src/navigation.ts` (`settings.communication`
order 85, `communication.inbox` order 30).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `settings.communication` | 10 الإعدادات | مركز الاتصالات / Communications | `communication.outbound` | `communication.templates.manage` | Settings (§8) — route `/settings/communication`, order 85: three tabs (templates — the effective catalog with override/builtin badges, the override editor, the fail-closed preview; providers — the per-channel selection with the live/sandbox/blocked resolution, the sealed-credential editor (state-only display), per-market senders, the daily send cap; defaults — the tenant-default module × channel matrix); the defaults tab writes gate on `communication.preferences.manage` |
| `communication.inbox` | 1 الرئيسية | صندوق الاتصالات الموحد / Communications inbox | — | `communication.inbox.read` | List + Search (§2) — route `/communication/inbox`, order 30: the unified timeline (kind/channel/direction/partner filters), the call logger (outcome + duration + notes linked to partner + user), and my-preferences (the self-plane matrix — `POST /communication/preferences/me`); the logger edits their own entries (log semantics — no deletes) |

### 1.8 PHASE-042 registry additions (Blueprint v3.0 — manufacturing execution)

The manufacturing execution cluster (CR-12, scope extended by v3.1/CR-45 L2-12;
[../product/FEATURE_CATALOG.md](../product/FEATURE_CATALOG.md) §27): five items in the NEW
group 5 الإنتاج والتصنيع — work centers, routings, the touch-first shop-floor terminal,
the downtime log, and standard costs. Until this phase these surfaces rode the industry
manifests + FALLBACK_CRUMBS; the routing/work-center/costing phase promotes them to
first-class registry rows. Same resolution rule as every item —
`entitlement(featureKey)` AND `permission(user, branch)`; visibility is **server-resolved**
(`resolveNavigation`) per BR-039, and the command palette (⌘K / Ctrl+K, §3) inherits all
five entries through the same registry (OA-04 — no separate palette registration). The
production order's Operations tab (progress, actual times, variances) + the
create-rework action and the rework lifecycle ride the EXISTING orders screen
(`/manufacturing/orders`, the §14 production-orders keys) — no new item by design; the
OEE reads surface inside the work-centers screen and the utilization report. Mirrors
`packages/contracts/src/navigation.ts` (orders 10/20/30/40/50; the numbering note for
the phase's migration slots — planned ≈0060…0066, shipped 0065/0066, the 0064 D-1
precedent — is recorded in [../security/AUTHORIZATION_MATRIX.md](../security/AUTHORIZATION_MATRIX.md) §3.20).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `manufacturing.work_centers` | 5 الإنتاج والتصنيع | مراكز العمل / Work centers | `manufacturing.work_centers` | `manufacturing.work_centers.manage` | List + Search (§2) — route `/manufacturing/work-centers`, order 10: capacity, hourly cost rates, status, cost-center link; the OEE/utilization reads render in-screen under `manufacturing.oee.read` |
| `manufacturing.routings` | 5 الإنتاج والتصنيع | مسارات الإنتاج / Routings | `manufacturing.routing` | `manufacturing.routings.manage` | Create/Edit Form (§3) — route `/manufacturing/routings`, order 20: the versioned routing editor (operations grid — sequence, work center, setup/run times, rate overrides; copy + activate, one ACTIVE per item) |
| `manufacturing.shopfloor` | 5 الإنتاج والتصنيع | طرفية أرضية المصنع / Shop-floor terminal | `manufacturing.shopfloor` | `manufacturing.shopfloor.execute` | Point of Sale (§10) — route `/manufacturing/shopfloor`, order 30: the touch-first, scan-first terminal (`OP:<order>:<seq>:<action>` — start/pause/resume/complete with actual times + scrap), large-target RTL layout for operators |
| `manufacturing.downtime` | 5 الإنتاج والتصنيع | سجل التوقفات / Downtime log | `manufacturing.downtime` | `manufacturing.downtime.log` | List + Search (§2) — route `/manufacturing/downtime`, order 40: reason-coded records per work center (open/close; posting is the BR-070 policy opt-in) |
| `manufacturing.standard_costs` | 5 الإنتاج والتصنيع | التكاليف المعيارية / Standard costs | `manufacturing.standard_costs` | `manufacturing.standard_costs.manage` | List + Search (§2) — route `/manufacturing/standard-costs`, order 50: versioned standards (draft → roll-up → activate with optional stock revaluation); PPV rides the GRN |

### 1.9 PHASE-044 registry additions (Blueprint v3.0 — WMS & inventory intelligence)

The WMS surfaces (CR-14; [../product/FEATURE_CATALOG.md](../product/FEATURE_CATALOG.md) §4's
WMS block): five items in group 4 المخزون — the location tree, the pick waves, the
cycle-count workspace, ABC, and the quarantine board. Same resolution rule as every
item — `entitlement(featureKey)` AND `permission(user, branch)`; visibility is
**server-resolved** (`resolveNavigation`) per BR-039, and the command palette
(⌘K / Ctrl+K, §3) inherits all five through the same registry (OA-04). The PP-11 scan
embeds ride the EXISTING receipt/delivery/transfer/count screens (no new items by
design — the putaway queue on `/purchasing/receipts`, the wave action + pick scan on
`/sales/deliveries`, the LPN mover on `/inventory/transfers`, the bin-scan helper on
`/inventory/counting`); the field workforce's synced task list is the Android surface
(OA-02 — LOCAL_DATABASE §1.1). Mirrors `packages/contracts/src/navigation.ts`
(orders 120/130/140/150/160; the eight 0071 permission keys —
[../security/AUTHORIZATION_MATRIX.md](../security/AUTHORIZATION_MATRIX.md) §3.21).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `inventory.locations` | 4 المخزون | مواقع المستودع / Warehouse locations | `inventory.wms` | `inventory.wms.locations` | List + Search (§2) — route `/inventory/locations`, order 120: the zone→aisle→rack→bin tree with inline creation, the bin-contents board, the INV-029 reconciliation report, and the LPN registry + move-by-LPN |
| `inventory.pick_waves` | 4 المخزون | موجات الانتقاء / Pick waves | `inventory.picking` | `inventory.wms.picking` | List + Search (§2) — route `/inventory/pick-waves`, order 130: waves with the release/complete/cancel lifecycle, the PP-11 scan-confirmed task list, and the strategy card (FIFO/FEFO/NEAREST + allow-partial) |
| `inventory.cycle_counts` | 4 المخزون | الجرد الدوري / Cycle counts | `inventory.cycle_counts` | `inventory.cycle_counts` | Wizard (§4) — route `/inventory/cycle-counts`, order 140: schedules (create + run-now), count documents with the DRAFT→POSTED lifecycle, bin-aware line entry, and the BR-075 supervisor approval |
| `inventory.abc` | 4 المخزون | تصنيف ABC / ABC classification | `inventory.abc` | `inventory.abc` | Report Page (§7) — route `/inventory/abc`, order 150: the latest Pareto generation with the class summary + recompute |
| `inventory.quarantine` | 4 المخزون | لوحة الحجر الصحي / Quarantine board | `inventory.quarantine` | `inventory.quarantine` | List + Search (§2) — route `/inventory/quarantine`, order 160: the held-rows board with the G-43 transitions and the three dispositions |

### 1.10 PHASE-043 registry additions (Blueprint v3.0 — MRP & planning)

The planning surfaces (CR-13; [../product/FEATURE_CATALOG.md](../product/FEATURE_CATALOG.md)
§27's planning block): two items in group 5 الإنتاج والتصنيع — the MRP engine + suggestions
board and the master production schedule. Same resolution rule as every item —
`entitlement(featureKey)` AND `permission(user, branch)`; visibility is **server-resolved**
(`resolveNavigation`) per BR-039, and the command palette (⌘K / Ctrl+K, §3) inherits both
through the same registry (OA-04). The item card's planning tab rides the EXISTING item
screen (`/inventory/items/:id`, the §4 items keys) as an embedded tab — no new item by
design; the frozen-fence override permission (`manufacturing.mps.frozen_edit`) stays
DATA-DEPENDENT (resolved per request by the MPS service — never a static nav row). Mirrors
`packages/contracts/src/navigation.ts` (orders 60/70; the 0078 permission keys —
[../security/AUTHORIZATION_MATRIX.md](../security/AUTHORIZATION_MATRIX.md) §3.20).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `manufacturing.mrp` | 5 الإنتاج والتصنيع | تخطيط الاحتياجات / MRP | `manufacturing.mrp` | `manufacturing.mrp` | List + Search (§2) — route `/manufacturing/mrp`, order 60: the run configuration (mode, bucket, horizon, scope) + run history + the suggestions board (accept / dismiss-with-reason / convert; the netting drill-down per suggestion) |
| `manufacturing.mps` | 5 الإنتاج والتصنيع | الجدول الرئيسي / MPS | `manufacturing.mps` | `manufacturing.mps` | List + Search (§2) — route `/manufacturing/mps`, order 70: the PeriodGrid bucket editor with FIRMED toggles, the data-readiness panel, and the BR-078 frozen-fence guard (the in-fence edit needs the distinct permission + a reason) |

### 1.11 PHASE-048 registry additions (Blueprint v3.0 — Projects & Contracting)

The projects surfaces (CR-18; [../product/FEATURE_CATALOG.md](../product/FEATURE_CATALOG.md)
§29's projects block): three items in group 6 المحاسبة — the WBS board (W-12), the
contracting screen (W-13) and the field-service dispatch board (W-13). Same resolution
rule as every item — `entitlement(featureKey)` AND `permission(user, branch)`; the three
feature keys are the exact D-16 composable units (`projects.wbs` · `projects.contracting`
· `projects.fieldservice` — business + enterprise + the three project-carrying industry
templates), while the permissions ride the W-8 seeded viewer keys the routes enforce
(matrix §3.26 — the entitlement/authorization divergence, the 047 §3.25 precedent).
Mirrors `packages/contracts/src/navigation.ts` (orders 90/91/92; the 0103 §1 fourteen-key
grant block).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `projects.wbs_board` | 6 المحاسبة | لوحة هيكل تجزئة العمل / Projects WBS board | `projects.wbs` | `projects.wbs.view` | List + Search (§2) — route `/projects`, order 90: the WBS tree with the dependencies and **BR-095's leaf-recomputed %-complete rollup**, the Gantt-ish timeline, and the EVM tab (the engine's own figures rendered verbatim — both EV disciplines, the forecast surface) |
| `projects.contracting` | 6 المحاسبة | تعاقدات المشاريع / Projects contracting | `projects.contracting` | `projects.contracting.view` | List + Search (§2) — route `/projects/contracting`, order 91: the four tabs on the data-slot shape — certificates (the **BR-093 ceiling card** + retention + change orders with the re-baselined ceilings + subcontracts with the sub مستخلص); the engines' figures VERBATIM, the typed refusals with their FULL payloads; the screen renders for contracting-only sessions (its pool read rides the plane's own key) |
| `projects.fieldservice` | 6 المحاسبة | لوحة الخدمة الميدانية / Field service board | `projects.fieldservice` | `projects.fieldservice.view` | List + Search (§2) — route `/projects/fieldservice`, order 92: the service orders' visits on one board (the status machine's own stamps + the pause flag + **THE SINGLE CLOCK's evaluation — BR-096**), the W-13 presentation join (the parent order's own number + the technician's own names), and the pause-subtraction golden rendered (6h − 3h = 3h) |

### 1.12 PHASE-052 registry additions (Blueprint v3.0 — Workflow & Approvals)

The workflow surfaces (CR-22; [../product/FEATURE_CATALOG.md](../product/FEATURE_CATALOG.md)
§32's workflow block): three items — the approvals inbox and the tasks
lane in the HOME group, the chain editor under settings. Same
resolution rule as every item — `entitlement(featureKey)` AND
`permission(user, branch)`; the engine keys are the exact D-04 units
(`workflow.engine` standing on `platform.branches` — business +
enterprise, STARTER at the declared neutral zero; a HORIZONTAL
capability, plan-gated never template-gated), while the permissions
ride the 0130-seeded keys the routes enforce (matrix §3.30). Mirrors
`packages/contracts/src/navigation.ts` (orders 125/126/127; the W-48
step-3 increment + THE HONEST +1 — `trade.drawbacks`, the fourth bound
detail surface's register, order 26 on the whole-module `trade` flag +
`trade.view`, the W-39 precedent).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `workflow.approvals` | 3 الرئيسية | الموافقات / Approvals | `workflow.engine` | `workflow.inbox.act` | Dashboard (§1) — route `/workflow/approvals`, order 125: the approval inbox board — the PENDING work with the aging indicators (the DB-clock figures VERBATIM), the delegation lane (the listed set IS the actable set), and the quick actions through the engine's own act path |
| `workflow.tasks` | 3 الرئيسية | مهامي / My tasks | `workflow.tasks` | — (the self plane — the actor law is the engine's own floor) | List + Search (§2) — route `/workflow/tasks`, order 126: the tasks lane — the TASK steps ARE the step instances (no seventh table), due-first aging, the completion write-back the step's own ACTED stamp |
| `settings.workflows` | 9 الإعدادات | سير العمل / Workflows | `workflow.definitions` | `workflow.definitions.manage` | List + Create/Edit (§3) — route `/settings/workflows`, order 127: the form-first chain editor — the visual ordering (the order is DATA, never a canvas), the branch conditions (the D-06 tree's structured face), the SLA, the assignee rules, the deactivation dialog |

### 1.13 PHASE-053 registry additions (Blueprint v3.0 — Accounting Depth & Treasury, the web plane W-63)

The accounting-depth & treasury surfaces (CR-23; the D-18 web plane):
the closing checklist console was the FIRST increment (T-12's own web
half); the T-13 accounting boards joined at step 2 — the dimensions
admin · the netting UI · the intercompany voucher UI (with the
counterparty inbox) · the financial-statements board (the segment
picker + the book picker); the T-14 treasury boards join at step 3 —
the forecasts · the position · the guarantees · the vaults. Same
resolution rule as every item —
`entitlement(featureKey)` AND `permission(user, branch)`; every
permission rides the W-52-seeded plane's own keys (the 0142 §1 grants
— zero new keys, the drift stays 380 = 380). Mirrors
`packages/contracts/src/navigation.ts` (orders 45–49 within the
accounting group; 80–110 within the treasury group).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `accounting.closing` | 6 المحاسبة | إغلاق الفترات / Period close | `accounting.fiscal_calendar` | `accounting.periods.compare` | List + Search (§2) — route `/accounting/closing`, order 45: THE CLOSING CHECKLIST CONSOLE (PP-09) — the tenant's own persisted close plan per period (the LIVE overlay through the same latest-run read the PC-04 lock gate uses), the verify/waive acts (the reason MANDATORY), THE CLOSE ACT (the ladder + the live PC-04 gate + the drive through the standing machinery), and the group-close orchestration board (A-04 — the advisory read, the readiness chips per step) |
| `accounting.dimensions` | 6 المحاسبة | الأبعاد التحليلية / Analytic dimensions | `accounting.dimensions` | `accounting.dimensions.manage` | Create-Edit (§2) — route `/accounting/dimensions`, order 46: THE DIMENSION ADMIN (A-01/D-05) — the definitions register (the HOT/BAG XOR law, the EMPLOYEE slot's employees-registry value source, the audited-configuration lifecycle) + THE INV-038 CONFIGURATION SURFACE (the per-account required-dimensions the posting engine enforces at its 6c verification) |
| `accounting.netting` | 6 المحاسبة | مقاصة الذمم / Partner netting | `accounting.netting` | `accounting.netting.manage` | Transaction-Entry (§3) — route `/accounting/netting`, order 47: THE NETTING DOCUMENT UI (A-09/D-08, G-69) — the dual-role partner's AR/AP open items (the subledger's own grouping + the register's remaining), the pairs builder, and the approval-gated lifecycle (submit → approve → the paired posting) |
| `accounting.intercompany` | 6 المحاسبة | الحسابات بين الشركات / Intercompany | `accounting.intercompany` | `accounting.intercompany.manage` | Transaction-Entry (§3) — route `/accounting/intercompany`, order 48: THE IC BOARD (A-10/D-09/D-15, G-70) — the paired per-tenant vouchers (zero cross-tenant writes), THE COUNTERPARTY INBOX (the trade links: propose → match → in-transit → received — the acting tenant's own tolerance DATA), and THE CLEARANCE STATEMENT (كشف المقاصة) |
| `accounting.statements` | 6 المحاسبة | القوائم المالية / Financial statements | `accounting.dualbook` | `accounting.journal_entries.view` | List + Search (§2) — route `/accounting/statements`, order 49: THE STATEMENTS BOARD (A-06/A-07/PP-05/R-02, the ruling (د)) — THE SEGMENT REPORT PICKER + THE BOOK PICKER (IFRS the default — the NULL tag IS the IFRS pillar; ZAKAT = the base + the tenant-authored reconciling entries) over the segment P&L · the indirect cash-flow (INV-019 tie) · the one-click period compare |
| `treasury.forecasts` | 7 الخزينة | توقعات التدفق النقدي / Cash-flow forecasts | `treasury.forecasts` | `treasury.forecasts.manage` | List + Search (§2) — route `/treasury/forecasts`, order 80: THE FORECAST BOARD (A-08/D-11) — the DRAFT working documents assembled from the three feeds, the MANUAL adjustments, THE FREEZE (FINAL one-way) and THE VARIANCE (the frozen snapshot vs the cash_movements actuals) |
| `treasury.position` | 7 الخزينة | المركز النقدي / Cash position | `treasury.position` | `treasury.position.view` | Dashboard (§1) — route `/treasury/position`, order 90: THE DAILY CASH-POSITION BOARD (T-02/D-11) — the per-account drill-down with the per-currency posted balances + the pending in/out planes + the AR/AP open-items face |
| `treasury.guarantees` | 7 الخزينة | الضمانات البنكية / Bank guarantees | `treasury.guarantees` | `treasury.guarantees.manage` | List + Search (§2) — route `/treasury/guarantees`, order 100: THE GUARANTEES REGISTER (T-10/D-12) — issue/expiry/margin tracking with the expiry alerts (the treasury notifications sweep) and the release/cancel acts |
| `treasury.vaults` | 7 الخزينة | الخزائن والصناديق / Vaults & boxes | `treasury.vaults` | `treasury.vaults.manage` | List + Search (§2) — route `/treasury/vaults`, order 110: THE VAULT REGISTERS (T-07/T-08/D-12) — the safes with the custody assignment + the multi-currency cash boxes + the transactions' own ledger |

### 1.14 PHASE-055 registry additions (Blueprint v3.0 — Public API & Webhooks, the web plane W-91)

The two settings-plane consoles (CR-25; the D-15 web plane — the 054 board
conventions, the DATA-SLOT law: the engines' figures render verbatim, zero
client-side recomputation). Same resolution rule as every item —
`entitlement(featureKey)` AND `permission(user, branch)`; the feature keys are
the 0158-seeded flags (the D-04 four-flag family) and the permissions are the
0158-seeded matrix rows (the W-84 namespace law: the keys ship as `api.*`).
Mirrors `packages/contracts/src/navigation.ts` (orders 128–129 within the
settings group, after `settings.workflows`'s own plane).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `settings.api_keys` | 11 الإعدادات | مفاتيح الـ API / API keys | `platform.api.keys` | `api.keys.manage` | Settings (§8) — route `/settings/api-keys`, order 128: the key register + the issue dialog (the scope picker riding the privilege floor — exactly the issuing principal's own set; the show-once reveal — INV-040) + the rotation pair + the revocation + the allowlist editor (one exact IP literal per line; the empty list = allow-all, no CIDR) + the usage panel (the W-85 counters verbatim) |
| `settings.webhooks` | 11 الإعدادات | الويب هوكس / Webhooks | `platform.api.webhooks` | `api.webhooks.manage` | Settings (§8) — route `/settings/webhooks`, order 129: the endpoints board (the event-type badges as contract identifiers, never translated) + the show-once secret reveal (the sealed triple never leaves the server) + the enable/disable ladder + the sealed-secret rotation + THE DELIVERY CONSOLE (UX-09: the per-endpoint history — the last 100 ledger rows verbatim, the payload viewer, the manual resend — the SAME row re-fired, the seq never moves) |

### 1.15 PHASE-056 registry additions (Blueprint v3.0 — Payments & Commerce Integrations, the web plane W-110)

The four D-15 surfaces (CR-26; the 054/055 board conventions — the
DATA-SLOT law: the register rows render VERBATIM, zero client-side
recomputation; the identifiers render mono dir=ltr, never translated).
Same resolution rule as every item — `entitlement(featureKey)` AND
`permission(user, branch)`; the feature keys are the 0169-seeded flags and
the permissions are the 0169-seeded matrix rows (the eight
billing.*/integrations.* keys, matrix §3.32). Mirrors
`packages/contracts/src/navigation.ts` (orders 115–116 within the treasury
group, after `treasury.vaults` (110); orders 131–132 within the settings
group, after `settings.api-keys`/`settings.webhooks` (128–129) per the plan's
own letter).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `treasury.payment_links` | 7 الخزينة | روابط الدفع / Payment links | `billing.payment_links` | `billing.payment_links.manage` | List + Search (§2) — route `/billing/payment-links`, order 115: THE PAYMENT-LINKS BOARD — the link register (the invoice join · the provider · the amount + the refunded reflection VERBATIM · the lifecycle ladder ISSUED/PAID/EXPIRED/CANCELLED/REFUNDED) + the issue dialog (the DR-002 provider candidates) + the cancel confirm + the deliver dialog (the 041 channels — the outbox row IS the delivery evidence) + the refund dialog (the server's own reflection) + the copy affordance (the payer URL — the 64-hex token never leaves the server) |
| `treasury.payment_webhooks` | 7 الخزينة | سجل أحداث الدفع / Payment events | `billing.payment_links` | `billing.payment_links.manage` | List + Search (§2) — route `/billing/payment-webhooks`, order 116: THE PAYMENT WEBHOOK CONSOLE — the provider-events board rendering the W-101 ingestion ledger rows VERBATIM (the signature ladder · the outcome ladder RECEIVED/PROCESSED/IGNORED/REJECTED · the posted receipt's join) + the payload viewer (the provider's own recorded bytes) + the filtered refresh; the APPEND-EVIDENCE law — no resend/edit/delete (the provider is the inbound party; a replayed delivery is proven inert by INV-041's dedup) |
| `settings.integrations_channels` | 11 الإعدادات | قنوات المتاجر / Store channels | `integrations.commerce` | `integrations.channels.manage` | Settings (§8) — route `/integrations/channels`, order 131: THE STORE CHANNELS BOARD — the connections register with the HONEST health state VERBATIM (lastCallOk/lastCallAt/lastError — never a fabricated healthy face) + the connect dialog (the per-platform credential shapes) + the token refresh + the health check (the REAL last-call probe) + the disconnect confirm (the sealed triple never leaves the server) |
| `settings.integrations_carriers` | 11 الإعدادات | شركات الشحن / Carriers | `integrations.carriers` | `integrations.carriers.manage` | Settings (§8) — route `/integrations/carriers`, order 132: THE CARRIERS BOARD — D-12's invoice-shipment panel (the invoice UUID loads the per-invoice register) + the quote dialog (the carrier's OWN rate, never a fabricated tariff) + the label confirm + the track act (the milestone sweep + the 041-channel notifications) + the milestones view (the append-only ledger with the notified-at stamps) |

### 1.16 PHASE-057 registry additions (Blueprint v3.0 — BI & Analytics, the web plane W-127)

The THIRTEENTH group + the five D-19 boards (CR-27; the 054/055 board
conventions — the DATA-SLOT law: the register rows render VERBATIM, zero
client-side recomputation; the identifiers render mono dir=ltr, never
translated). Same resolution rule as every item — `entitlement(featureKey)`
AND `permission(user, branch)`; the feature key is the 0179-seeded flag
`analytics.self_service` (template-composable, no manifest enablement this
phase) and the permissions are the 0179-seeded matrix rows (matrix §3.33 —
the six `analytics.*` keys). Mirrors
`packages/contracts/src/navigation.ts` (orders 10–50 within the new
`analytics` group, inserted after `reports` per the §1 table's producer →
consumer adjacency; NAV_ITEMS 151 → 156). ⌘K + the sidebar + the mobile
tabs all consume the same registry rows (OA-04).

| id | Group | Label (AR / EN) | featureKey | permission | archetype |
|----|-------|-----------------|------------|------------|-----------|
| `analytics.builder` | 10 التحليلات وذكاء الأعمال | منشئ التقارير / Report builder | `analytics.self_service` | `analytics.report_builder` | Create-Edit (§3) — route `/analytics/builder`, order 10: THE BUILDER BOARD — the governed-dataset picker (the dimension/measure/filter pickers over the code-level DATASETS registry — never raw SQL, the assembly law), the live preview, the chart-type picker, and the builder-report arm of the saved views (W-127) |
| `analytics.dashboards` | 10 التحليلات وذكاء الأعمال | لوحات المعلومات / Dashboards | `analytics.self_service` | `analytics.dashboards` | Dashboard (§1) — route `/analytics/dashboards`, order 20: THE DASHBOARDS BOARD + THE KPI CATALOG — the per-user/per-role widget grids (drag-and-drop persistence, the role-keyed rows applying to new users) + the KPI tiles (current value + frozen target + the snapshot trend spark — zero recomputation); the KPI surface rides this board (W-124 — the D-19 `kpis` slot's disclosed resolution), and the home surface's KPI strip reads the same series |
| `analytics.compare` | 10 التحليلات وذكاء الأعمال | سطح المقارنة / Comparison surface | `analytics.self_service` | `analytics.report_builder` | List + Search (§2) — route `/analytics/compare`, order 30: THE COMPARISON SURFACE (W-125) — the side-by-side re-runs of the same builder report over two parameter sets (periods · same-tenant companies/branches), the variance highlighting (absolute + percentage), the annotations pinned to the comparison snapshots, and the what-if named parameter overrides (W-125's shipped page occupying the D-19 `kpis` row's slot — no dead nav link, disclosed at W-127) |
| `analytics.schedules` | 10 التحليلات وذكاء الأعمال | الجدولة والتسليم / Schedules & delivery | `analytics.self_service` | `analytics.schedules` | List + Search (§2) — route `/analytics/schedules`, order 40: THE SCHEDULES BOARD (W-127) — the cron register (the SC- rows: the expression + the IANA timezone + the channel set + the frozen parameter snapshot) + the honest last-status record; the F-7 closure's own face (the artifact + the per-recipient dispatch render through the `analytics.schedule-deliveries` report contract, W-128) |
| `analytics.alerts` | 10 التحليلات وذكاء الأعمال | تنبيهات التقارير / Report alerts | `analytics.self_service` | `analytics.alerts` | List + Search (§2) — route `/analytics/alerts`, order 50: THE ALERTS BOARD (W-127) — the threshold-condition register (the dataset/measure ref + the operator ladder + the threshold + the dedupe window) + the honest `last_fired_at` stamps; a breach creates the inbox entry (the `analytics` notification category) + the per-user channel dispatch — the board renders, never re-evaluates |

The builder/schedules/alerts boards' saved-views panel integration rides the
W-127 wave's three list surfaces (audit.review · platform.audit ·
platform.devices) — the D-10 saved-views law: a view only writes the URL, the
boards stay verbatim renders. The FALLBACK_CRUMBS entries for the five
routes ride the W-127 registry additions (crumbs only, the support-sessions
rule).

## 2. Navigation registry (data model, normative)

Navigation is **data**, not code — a single registry resolved per session:

```ts
type NavItem = {
  id: string;                    // 'sales.invoices' — stable, used in shortcuts & deep links
  parentGroup: NavGroupId;       // one of the 21 groups above
  label: Bilingual;              // { ar: 'فواتير البيع', en: 'Sales invoices' }
  icon: LucideName;              // from the icon set, never custom SVGs per item
  route: string;                 // '/sales/invoices' — locale-agnostic; locale lives in URL prefix
  featureKey?: string;           // entitlement: 'sales.invoicing' — absent = core, always present
  permission?: string;           // minimum permission to see the item: 'sales.invoices.read'
  branchScoped: boolean;         // data is per-branch; UI shows branch switcher context
  archetype: ArchetypeId;        // which PAGE_ARCHETYPES layout the route uses
  shortcut?: string;             // global keyboard shortcut, e.g. 'j'
  order: number;                 // within group
};
```

**Resolution rule (server-side, binding):** an item renders iff
`entitlement(featureKey)` AND `permission(user, branch)` resolve true. The client never
decides visibility alone — routes without a matching grant return 404-equivalent (opaque),
not "forbidden lists" that leak feature existence
([../security/THREAT_MODEL.md](../security/THREAT_MODEL.md) discipline). Industry
templates may patch `label`, add items, or hide optional items via the configuration
engine; the registry stays the single source consumed by sidebar, command menu, mobile
tabs, and shortcuts.

### 2.1 Contextual flows (intentionally outside NAV_ITEMS)

Confirmed intentional at PHASE-035 (audit F-4) — these routes never appear in the
sidebar because they are session / billing / shell flows, not workspace destinations:

- `/security` — the MFA/security challenge surface: session-contextual (reached from
  the user menu and the identity flows, never browsed to).
- `/checkout` — the billing checkout flow, entered from the pricing/plans surface.
- `/onboarding` — the first-run provisioning wizard (Journey A), one-time per tenant.
- `/offline` — the desktop shell's offline console (the DR-P21-07 exported-shell route
  include), desktop-context only.

## 3. Command menu — universal navigation (⌘K / Ctrl+K)

- Searches: navigation items (registry), recent documents (typed prefix `INV-`/`JE-`
  matches numbers), and the SIX arms (the PHASE-062 W-219 expansion, OA-04-audited):
  partners, items, invoices, journal entries, documents (the file register), and
  reports (by AR or EN label — both indexes; a report the caller cannot run never
  surfaces — the entitlement vanishing at the seam).
- Fuzzy match; results grouped (تنقل / Navigation, تقارير / Reports, مستندات / Documents,
  جهات التعامل / Partners); arrow keys + Enter; `Escape` closes and restores focus.
- The command menu is the *only* global search surface — screens never add their own
  overlay search (in-view `SearchInput` remains for grid filtering).

## 4. Breadcrumbs, back behavior, and state preservation

- **Breadcrumbs** show the registry path (group → item → instance title); last crumb is
  plain text; middle crumbs preserve list context.
- **Back preserves filters**: list pages encode filter/sort/page/scroll state in the URL
  (`?status=POSTED&sort=-date&page=2`). Browser back and in-app back buttons restore the
  exact grid state; "record → back" must never dump the user on page 1.
- **Dirty-guard**: leaving an unsaved entry surface (archetypes 3/4/9) opens the cancel
  confirm dialog; autosaved drafts (transaction workspace) restore on return.
- **Deep links are first-class:** every list state, document, report run, and report
  parameter set is a shareable URL. Links are locale-prefixed (`/ar/...`, `/en/...`) and
  direction follows the prefix — sharing an AR link shows RTL regardless of viewer's
  preference.

## 5. Role-based landing pages

Landing page is a Dashboard archetype keyed by role and resolved at login
(PHASE-014; see [../product/USER_PERSONAS.md](../product/USER_PERSONAS.md)):

| Role (AR / EN) | Lands on | Rationale |
|----------------|----------|-----------|
| المحاسب / Accountant | Accounting dashboard: period status, TB snapshot, reconciliation tiles | Day starts with books health |
| الكاشير / Cashier (POS) | POS terminal (or shift open dialog) | Zero navigation friction |
| أمين المستودع / Warehouse keeper | Inventory dashboard: pending counts, transfers, low stock | Task-driven surface |
| صاحب المحل / Shop owner | Executive dashboard: cash, sales vs last period, receivables | Answers "how is business?" |
| مندوب المبيعات / Field rep | Mobile: today's route, van stock, customer balances | Field context |

Landing is user-overridable ("start here next time") but role-keyed defaults ship first.

## 6. Mobile navigation

Below `md` (768px) the shell collapses to:

- **Tab bar (bottom):** الرئيسية (Home) · المبيعات/الإجراءات (primary workflow of the
  role — one item) · التقارير (Reports) · المزيد (More → drawer with full registry).
  Tab bar respects the registry: the "primary workflow" slot is the highest-order
  visible item of the user's role.
- **Drawer:** full registry tree, swipe-reveal from the start edge + hamburger toggle;
  ≥44px rows; Escape and scrim close.
- Back-office pages below `lg` degrade to read-mostly ([PAGE_ARCHETYPES.md](PAGE_ARCHETYPES.md)
  preamble) — navigation never hides features that exist, but entry-heavy flows show an
  honest "best on desktop / يعمل أفضل على الحاسب" affordance instead of a broken grid.

## 7. Keyboard shortcut registry (global, normative)

| Shortcut | Action | Registry target |
|----------|--------|-----------------|
| `⌘K` / `Ctrl+K` | Command menu | global |
| `/` | Focus search of current view (or command menu if none) | global |
| `j` | New journal entry | `accounting.journal-entries.new` |
| `n` | New sales invoice | `sales.invoices.new` |
| `g` then `t` | Go to trial balance | `reports.trial-balance` |
| `g` then `h` | Go to dashboard | `home.dashboard` |
| `r` | Run/refresh current report or check | context |
| `?` | Shortcut cheat sheet (dialog) | global |
| `Ctrl+Enter` | Save & post / submit current entry surface | context |
| `Alt+Enter` | Add line (grid contexts) | context |

Rules: single-letter shortcuts are lowercase and never fire while typing in a field;
`g`-prefix is the "go" namespace; context shortcuts are documented on the archetype; all
shortcuts are discoverable via `?` and re-map-ready through the registry (never
hard-coded listeners in screens). POS terminal profiles define their own F-key map
(PHASE-016) layered on top.

## 8. Accessibility requirements (summary)

- Sidebar is a `nav` landmark with `aria-current="page"` on the active item; collapsed
  rail keeps accessible names ( tooltips); mobile drawer traps focus while open.
- Tab bar items are real links with visible text labels (icon + label, never icon-only).
- The active group/section is conveyed programmatically, not by color alone.
- Full contract: [ACCESSIBILITY.md](ACCESSIBILITY.md).

## 9. Phasing

| Capability | Phase |
|-----------|-------|
| App shell, sidebar, registry resolution, breadcrumbs, shortcuts (core set) | [PHASE-005](../planning/MASTER_ROADMAP.md) |
| Command menu with document/report search | PHASE-005 (nav) / PHASE-013 (reports index) |
| Mobile tab bar + drawer polish | PHASE-005 · validated with Android work in PHASE-022 |
| Industry template label/re-order patches | PHASE-015 |
| POS terminal nav profile | PHASE-016 |
| Role landing dashboards | PHASE-014 |
| Fixed assets (register, depreciation, revaluation, disposal) under المحاسبة | PHASE-026 |
| Cheques & notes + maturity calendar under الخزينة; installment plans under المبيعات | PHASE-027 |
| Budgets under المحاسبة | PHASE-028 |
| HR & Payroll group (group 11) + its items | PHASE-029 |
| Consolidated statements under التقارير | PHASE-034 — **LIVE** (delivered 2026-11-09: the `/consolidation` surfaces — group Settings, the elimination Transaction Entry workspace with the live balanced DR/CR preview, the run Report Page with the snapshot viewer — nav items under group 8 التقارير, `reports.consolidated`) |
| Inventory batches & expiry + serial numbers + stock adjustments (read-only) under المخزون; the import/export visibility repair; consolidated statements as a core item | PHASE-035 — **LIVE** (delivered 2026-11-10: `/inventory/batches` + `/inventory/serials` (register + write-off / sold-at under `inventory.tracking.manage`) and the read-only `/inventory/adjustments` register — posting stays in the count wizard; `items.import_export` granted business+enterprise by the DATA-ONLY migration `0048`; `reports.consolidated` promoted from template-injected to a core NAV_ITEMS entry — template-less tenants see القوائم الموحدة) |
| Custom-fields manager (definitions + picklists + per-entity form designer) under الإعدادات; typed values render on the six first-wave entity forms | PHASE-036 |
| Manufacturing execution group (group 5, الإنتاج والتصنيع) + its five items (work centers, routings, shop-floor terminal, downtime log, standard costs); the Operations tab + rework ride the existing orders screen | PHASE-042 |
| WMS surfaces under المخزون (location tree, pick waves, cycle counts, ABC, quarantine board) + the PP-11 scan embeds on the existing receipt/delivery/transfer/count screens | PHASE-044 |
| The HR core surfaces under الموظفون والرواتب: attendance & exceptions + the device-import wizard, leaves, shifts & roster, self-service | PHASE-045 — **LIVE** (delivered 2026-11-16: `/hr/attendance` (the daily register + the exception board + the capture card + BR-082's checkout dialog + the derive run), `/hr/attendance/import` (the 3-step wizard + the batches log + the anomaly quarantine), `/hr/leave` (requests + decisions + the create form + balances + the type catalog + the accrual/rollover runs), `/hr/shifts` (the templates + the roster editor grid + the 7-slot rotation generator), `/hr/self` (MY ATTENDANCE / MY LEAVE / MY ROSTER — `hr.self_service` runtime-granted through the employee ↔ user bridge, the honest not-linked state); the three reports ride the `/reports` workspace registry (registry 101 → 104); the workforce industry templates carry the hr block since migration 0088) |
| The payroll-compliance surfaces under الموظفون والرواتب: statutory profiles + EOSB + the run-screen statutory extension | PHASE-046 — **LIVE** (delivered 2026-11-17: `/payroll/statutory-profiles` (the GOSI/PIT/EOSB row-sets with the verification badges + the BR-085 verify action under `payroll.statutory.verify` + the AE/EG/JO blocked states), `/payroll/eosb` (the per-employee entitlement ↔ provision ↔ settled reconciliation + the G-54 true-up action), and the run screen's per-employee statutory line extension (the frozen breakdowns with the capped bases); the two reports (`payroll.statutory-summary` · `payroll.eosb-liability`) ride the `/reports` workspace registry (registry 104 → 106); the plan gates `payroll.statutory`/`payroll.eosb` ride business + enterprise) |
| The talent surfaces under الموظفون والرواتب: performance + recruitment + training + org structure + the 360 extension | PHASE-047 — **LIVE** (delivered 2026-11-19: `/hr/performance` (five tabs — the cycle register, MY REVIEWS, the calibration view with BR-090's aggregate panel, the goals cascade, the competency framework), `/hr/recruitment` (three tabs — vacancies, BR-088's monotonic pipeline, panel interviews), `/hr/training` (three tabs — programs, enrollments, certifications with expiry chips), `/hr/org-structure` (three tabs — the org tree with cycle-safe moves, positions, the HR-10 documents & alerts plane with the sweep's registration surface), and the employee 360 extension on the employee detail (the placement card with the A-1 probation chip, the MANAGER-outcomes trend, active goals, training, certifications, documents, the hired-applicant source record); the four reports (`hr.performance-cycle-results` · `hr.recruitment-pipeline` · `hr.training-completions` · `hr.document-expiry`) ride the `/reports` workspace registry (registry 106 → 110); the four feature flags `hr.performance`/`hr.recruitment`/`hr.training`/`hr.org` gate the capability (business + enterprise + the four people-carrying templates per 0098 §2/§3) while the twelve permission keys ride roles — the entitlement/authorization divergence, matrix §3.25) |
| The projects surfaces under المحاسبة: the WBS board + the contracting screen + the field-service dispatch board | PHASE-048 — **LIVE** (delivered 2026-11-20/21: `/projects` (the WBS tree with the dependencies and BR-095's leaf-recomputed rollup, the Gantt-ish timeline, the EVM tab — the engine's own figures verbatim), `/projects/contracting` (four tabs on the data-slot shape — certificates with the BR-093 ceiling card + retention + change orders with the re-baselined ceilings + subcontracts with the sub مستخلص; the engines' figures verbatim, the typed refusals with their full payloads; the shared TypedRefusalPanel; the screen renders for contracting-only sessions), `/projects/fieldservice` (the dispatch board — the status machine's own stamps + the pause flag + THE SINGLE CLOCK's evaluation with BR-096's escalations, the W-13 presentation join); the three bilingual print templates (`a4-progress-certificate` · `a4-sub-certificate` · `a4-retention-statement` — AR/EN RTL-correct, the labels exclusively through `bi()` reading both sides, deterministic byte-identical across runs, the retention statement carrying NO totals by design) + the four reports (`projects.evm-summary` · `projects.contract-progress` · `projects.retention-statement` · `projects.fieldservice-sla`) ride the `/reports` workspace registry (registry 110 → 114); the three feature flags `projects.wbs`/`projects.contracting`/`projects.fieldservice` gate the capability (business + enterprise + the three project-carrying templates per 0103 §2/§3) while the fourteen permission keys ride roles — the entitlement/authorization divergence, matrix §3.26) |
| **The tax & compliance group (group 8, الضرائب والامتثال) + its ten items** — inserted AFTER treasury (the compliance surfaces consume what the ledgers post, the producer → consumer adjacency the 042 insertion pinned) | PHASE-054 — **LIVE** (delivered 2026-12-05, W-79: the ten D-16 data-slot boards — `/tax/provisions` (the CIT provision runs — the rate-honesty ladder's own badges, the G-71 posting), `/tax/declarations` (the declaration family's filing ladder with INV-039's filed-immutability states), `/tax/equity` (the share-movements register + the IAS 33 EPS computation), `/tax/withholding` (the WHT rules + certificates with G-72's evidence face), `/tax/excise` + `/tax/stamp` (the registers feeding their declarations), `/tax/calendar` (the obligations tracker with the completion ladder), `/tax/audit-file` (the SAF-T-style export wizard), `/tax/zatca` (the Phase-2 dashboard — the submission pipeline + the rejection triage + the CSID status), `/tax/eta` (the Egypt board — the gated pipeline's honest states); the boards render the engines' figures VERBATIM, the AR/EN parity by both counts, the RTL verification (the money/digest LTR-isolated cells inside the RTL flow); the six feature flags (`tax.corporate` · `tax.withholding` · `tax.calendar` · `tax.audit_file` · `tax.zatca_phase2` · `tax.eta`) gate the capability on business+enterprise; the ⌘K palette + the FALLBACK_CRUMBS ride the same NAV rows) |
| **The two API-platform consoles under الإعدادات: the API-keys register + the webhooks delivery console** | PHASE-055 — **LIVE** (delivered 2026-12-05, W-91: `/settings/api-keys` (the key register — the register listing, the issue dialog with the show-once reveal (INV-040) + the scope picker (the issuing principal's own set — the privilege floor), the rotation pair, the revocation, the allowlist editor (the exact-IP law, the empty list = allow-all), the usage panel (the W-85 counters verbatim)) and `/settings/webhooks` (the endpoints board + the show-once secret reveal + the enable/disable ladder + the sealed-secret rotation + THE DELIVERY CONSOLE (UX-09: the per-endpoint history, the payload viewer, the manual resend — the same row re-fired, the seq never moves)); NAV_ITEMS 145 → 147 (orders 128–129 after `settings.workflows`); the ⌘K palette + the FALLBACK_CRUMBS ride the same NAV rows; the AR/EN parity by both counts (+140 keys — 8,296 → 8,436) + the RTL verification; the two feature flags `platform.api.keys` / `platform.api.webhooks` gate the capability (business + enterprise) while the management permissions ride the owner template (the integration-admin class)) |
| **The four payments & commerce surfaces: the payment-links board + the payment-events console under الخزينة; the store-channels + carriers boards under الإعدادات** | PHASE-056 — **LIVE** (delivered 2026-12-07, W-110: `/billing/payment-links` (the link register with the lifecycle ladder + the issue dialog on the DR-002 provider candidates + the cancel confirm + the deliver dialog through the 041 channels + the refund dialog + the payer-URL copy affordance — the 64-hex token never leaves the server), `/billing/payment-webhooks` (the provider-events console — the W-101 ingestion ledger rows VERBATIM, the payload viewer, the filtered refresh, the append-evidence law: no resend/edit/delete), `/integrations/channels` (the connections register with the honest health state + the connect dialog + the token refresh + the health check + the disconnect confirm — the sealed triple never leaves the server), `/integrations/carriers` (the invoice-shipment panel + the quote dialog with the carrier's OWN rate + the label confirm + the track act + the milestones view)); NAV_ITEMS 147 → 151 (orders 115–116 after `treasury.vaults` (110); orders 131–132 after the api-platform pair); the ⌘K palette + the mobile tabs + the FALLBACK_CRUMBS ride the same NAV rows; the AR/EN parity by both counts (+193 keys — 8,436 → 8,629) + the RTL verification (the identifiers mono dir=ltr, never translated)) |
| **The Sales & CRM Depth family: the CRM group (إدارة العملاء — the opportunity pipeline board + the campaigns console) + the targets/territories/forecast rows under المبيعات + the SIXTEENTH pricing group (التسعير — the price agreements + the channels + the formula-rules consoles) + the credit-scoring console under الجهات + the customer portal at its own shell** | PHASE-060 — **LIVE** (delivered 2026-12-12, W-176…W-188: NAV_GROUPS 14 → 16 + NAV_ITEMS 179 → 188 (the NINE rows: `crm.opportunities` · `crm.campaigns` · `sales.territories` · `sales.targets` · `sales.forecasts` · `pricing.agreements` · `pricing.channels` · `pricing.rules` · `partners.credit`); the scheduling lane + the drop-ship chain + the rebates plane ride their EXISTING surfaces (no new rows); the customer portal rides OUTSIDE the staff registry at `/{locale}/portal` — its own shell, the `sales.customer_portal` flag, never a NAV_ITEMS row; the `crm.depth` flag gates all NINE rows; the ⌘K palette + the sidebar + the mobile tabs consume the same registry rows (OA-04, the W-188 audit's four arms); the AR/EN parity by both counts (9,865 → 10,208) + the RTL verification (the identifiers mono dir=ltr, never translated)) |
| **The POS & Retail Depth family: the SEVENTEENTH pos group (نقاط البيع — the loyalty console + the gift-card console + the hardware settings panel) + the cashier family outside the registry** | PHASE-061 — **LIVE** (delivered 2026-12-13, W-193…W-203: NAV_GROUPS 16 → 17 + NAV_ITEMS 188 → 191 (the THREE rows: `pos.loyalty` · `pos.gift_cards` · `pos.hardware`); the e-receipt defaults + the api-token admin + the scale prefix rules ride the hardware panel's tabs (no new rows); the CASHIER screens (counter/floor/reconciliation/terminals) stay on the retail template's L9 groups + the shell's documented fallback — audit §21 untouched, never a NAV_ITEMS row (the shell's merge repair: the entitled session's four cashier rows append INTO the registry's group, never a duplicate group id); the `pos.retail_suite` flag gates all THREE rows (the 0215-seeded flag, business + enterprise — STARTER the declared neutral zero; the 0219 retail-template manifest enablement composes the retail template by default); the ⌘K palette + the sidebar + the mobile tabs consume the same registry rows (OA-04, the W-203 audit's four arms); the AR/EN parity by both counts (10,272 → 10,378) + the RTL verification (the identifiers mono dir=ltr, never translated)) |
| **The UX Excellence & Document Design family: the settings pair (الهوية البصرية — the white-label branding studio + استوديو الطباعة — the print studio console) + the home guidance pair (ما الجديد — the in-app changelog + مركز المساعدة — the help center)** | PHASE-062 — **LIVE** (delivered 2026-12-13/14, W-209…W-224: NAV_ITEMS 191 → 195 · NAV_GROUPS 17 UNCHANGED (the FOUR rows: `settings.branding` (W-211) · `settings.printing` (W-218) · `home.whats-new` + `home.help` (W-221 — the delivered shape of the plan's D-14 reading, disclosed: the guidance pair registered as SESSION-PLANE rows, never a permission wall, never a feature gate — the accessibility floor); the master plan's own §0b reading named the settings pair 191 → 193); the locales & numerals surface at `/settings/locales` rides the settings hub's direct-route door (the W-222 law — NAV_ITEMS gains NO row); the ⌘K palette's SIX arms (W-219: + invoices, journal entries, documents, reports — the four-arm OA-04 audit re-run: the registry shape · the source-set resolution · the entitlement vanishing · the outside-the-registry arm); the settings pair's flags are the 0228-seeded `platform.theming.branding` + `ux.print_studio` (business + enterprise — STARTER the declared neutral zero, the F1 law); the sidebar + the mobile tabs consume the same registry rows; the AR/EN parity by both counts (10,378 → 10,818) + the RTL verification (the identifiers mono dir=ltr, never translated)) |
| **The Growth Platform & Customer Success family: the SIX settings-group growth consoles (تحليلات النمو — the revenue + adoption dashboards · الحملات — the announcement campaigns · الثقة والمحتوى العام — the trust/content console + the legal library + the public changelog · الإشراف على الاقتراحات — the feedback moderation · برنامج الشركاء — the partner program · برنامج الإحالات — the referrals console) + the public surfaces (the voting board + the trust center + the public changelog) + the tenant planes (the referral card on /billing + the tips strip)** | PHASE-065 — **LIVE** (delivered 2026-12-17/18, W-267…W-281: NAV_ITEMS 203 → 209 · NAV_GROUPS 18 UNCHANGED (the SIX rows: `platform.growth-analytics` (W-274) · `platform.growth-campaigns` (W-276) · `platform.trust` (W-277 + W-278's changelog authoring) · `platform.feedback` (W-279) · `platform.partners` + `platform.referrals` (W-281 — the D-12 bind CLOSED)); the partner portal rides its own shell outside the staff registry (never a NAV_ITEMS row) and the voting/trust/changelog public surfaces ride the marketing group ungated; every row carries the 059 dual gates (`platform.ops_console` entitlement + the 0239-seeded permission keys — matrix §3.41); ROUTE_PERMISSIONS 1,792 → 1,822 across the service waves (+30, the §0b band closed) · SESSION_ROUTES 74 (the W-276 tips self-read) · PUBLIC_ROUTES 39 (the D-17 five complete); the sidebar + the ⌘K palette + the mobile tabs consume the same registry rows; the AR/EN parity by both counts (11,397 → 11,778) + the RTL verification (the identifiers mono dir=ltr, never translated)) |
| **The IFRS Advanced Compliance I family: the NINETEENTH group (الامتثال المتقدم — the related-parties register · the government-grants register · the held-for-sale fleet · the investment-property fleet · the impairment & CGU console · the goodwill register · the provisions & contingencies console · the going-concern assessments · the ECL board · the disclosure pack)** | PHASE-066 — **LIVE** (delivered 2026-12-20, W-297: NAV_ITEMS 209 → 219 · NAV_GROUPS 18 → 19 (the TEN rows: `ifrs.related-parties` · `ifrs.grants` · `ifrs.held-for-sale` · `ifrs.investment-property` · `ifrs.impairment` · `ifrs.goodwill` · `ifrs.provisions` · `ifrs.going-concern` · `ifrs.ecl` · `ifrs.disclosures` — the plan's D-12 bind: ONE IFRS compliance workspace section, the count bound at the web wave's authoring); the TEN boards render the W-287…W-295 engines' figures VERBATIM over the EXISTING api routes (the W-281 web-console precedent — the boards never grow their own service lane); the NINE measurement rows ride the 0253-seeded `ifrs.measurements` flag (business + enterprise) + their 0253-seeded `ifrs.*.manage` keys (matrix §3.42: OWNER + ACCOUNTANT), the disclosure pack rides the ENTERPRISE-only `ifrs.disclosures` flag + the VIEWER-granted `ifrs.disclosures.read` key (the 0142 §1 viewer law); ROUTE_PERMISSIONS 1,907 UNCHANGED (the web console rides the EXISTING api family routes — the W-287…W-294 service waves' own rows, ZERO new api routes at this web wave; the 1,907 registry recounted at the standing head, the NINE count pins re-proven in the ifrs batteries) · SESSION_ROUTES 74 UNCHANGED · PUBLIC_ROUTES 39 UNCHANGED; the sidebar + the ⌘K palette + the mobile tabs consume the same registry rows; the AR/EN parity by both counts (11,778 → 12,072, +294 ×2 — the shared section vocabulary + the TEN boards) + the RTL verification (the money/digest LTR-isolated cells inside the RTL flow)) |
| **The IFRS Ownership & Structured-Reporting family: the TWENTIETH group (الملكية والتقارير المنظمة — the business-combinations register with the PPA worksheet + the share-based-payments console + the defined-benefit plans board + the actuarial assumptions board + the hyperinflation designation/restatement board + the NCI ownership register + the XBRL structured-reporting layer)** | PHASE-067 — **LIVE** (delivered 2026-12-20, W-313: NAV_ITEMS 219 → 226 · NAV_GROUPS 19 → 20 (the SEVEN rows: `ownership.combinations` · `ownership.sbp` · `ownership.db-plans` · `ownership.actuarial` · `ownership.hyperinflation` · `ownership.nci` · `ownership.xbrl` — the plan's D-15 bind: ONE ownership & structured-reporting workspace section, the count bound at the web wave's authoring); the SEVEN boards render the W-303…W-312 engines' figures VERBATIM over the EXISTING api family routes (the W-281/W-297 web-console precedent — the boards never grow their own service lane; the read-only seats keep every write on the engine's own acts); the SIX ownership rows ride the 0265-seeded `ifrs.ownership` flag (ENTERPRISE only — the closed-catalog registration) + their 0265-seeded `ifrs.*.manage` keys (matrix §3.43: OWNER + ACCOUNTANT, the D-12 tenant-plane accountant-work law), the XBRL row rides the 0265-seeded ENTERPRISE-only `ifrs.structured_reporting` flag + the `ifrs.xbrl.manage` key; ROUTE_PERMISSIONS 1,973 UNCHANGED (the web screens consume the standing ifrs family routes — the W-303…W-311 service waves' own rows, ZERO new api routes at this web wave; the 1,973 registry recounted at the standing head) · SESSION_ROUTES 74 UNCHANGED · PUBLIC_ROUTES 39 UNCHANGED; the sidebar + the ⌘K palette + the mobile tabs consume the same registry rows (OA-04); the icon-registry guard extended to the GROUP plane (the `shapes` group glyph's own lane); the AR/EN parity by both counts (12,072 → 12,267, +195 ×2 — the shared section vocabulary + the SEVEN boards) + the RTL verification (the money/digest LTR-isolated cells inside the RTL flow)) |
| **The Accrual & Recurring-Commerce family: the TWENTY-FIRST group (الاستحقاق والتجارة المتكررة — the allocation-schedule workspace + the deferred/prepaid balances board + the accrual templates & the close checklist + the recurring invoice templates & the runs board + the customer standing orders + the subscriptions & usage board + the contract balances/RPO board)** | PHASE-068 — **LIVE** (delivered 2026-12-21, W-330: NAV_ITEMS 226 → 233 · NAV_GROUPS 20 → 21 (the SEVEN rows: `accrual.schedules` · `accrual.balances` · `accrual.templates` · `accrual.recurring` · `accrual.standing-orders` · `accrual.subscriptions` · `accrual.contract-balances` — the plan's D-12 bind: ONE accrual & recurring-commerce workspace section, the count bound at the web wave's authoring); the SEVEN boards render the W-320…W-328 engines' figures VERBATIM over the EXISTING api family routes (the W-281/W-297/W-313 web-console precedent — the boards never grow their own service lane; the read-only seats keep every write on the engine's own acts, the schedule workspace's period-run act the ONE act seat through the standing engine); the FOUR accounting-family rows ride the 0270-seeded `accounting.accrual_engine` flag (BUSINESS+ENTERPRISE — the closed-catalog registration) on their 0270-seeded read keys, the recurring pair rides the `sales.recurring_billing` flag + its manage keys, the subscriptions row rides the `sales.subscriptions_depth` flag + the `sales.usage.manage` key (matrix §3.44, the 0270 seed); ROUTE_PERMISSIONS 2,024 UNCHANGED at this web wave (the web screens consume the standing accrual family routes — the W-320…W-328 service waves' own rows, ZERO new api routes at this web wave; the 2,024 registry recounted at the standing head) · SESSION_ROUTES 74 UNCHANGED · PUBLIC_ROUTES 39 UNCHANGED; the sidebar + the ⌘K palette + the mobile tabs consume the same registry rows (OA-04); the nav-icons registry-coverage guard held on BOTH planes (the `hourglass` group glyph's own lane); the AR/EN parity by both counts (12,267 → 12,446, +179 ×2 — the shared section vocabulary + the SEVEN boards) + the RTL verification (the money/digest LTR-isolated cells inside the RTL flow)) |
