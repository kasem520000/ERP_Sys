# Subscription and Entitlements

> **Status:** STABLE · **Owner:** Product & Platform Architecture · **Updated:** 2026-12-21 (PHASE-068 W-319 — the accrual engine & recurring-commerce family's THREE flags' wiring note: accounting.accrual_engine + sales.recurring_billing + sales.subscriptions_depth, ALL business + enterprise [STARTER the declared neutral zero, the tier-4 precedent], the closed-catalog registration riding the same increment; the NINE accounting.*/sales.* permission keys separate on the authorization plane, matrix §3.44; ALL underscore segments at the FIRST authoring — the 0266 lesson: the phase doc §4's hyphenated spellings never ship) · 2026-12-20 (PHASE-067 W-315 — the full-gates closure note: the §2 tiered row + the 0265 feature-wiring note below VERIFIED at the phase's full local gates — the chain-from-zero proofs ×2 render the live flags verbatim [starter=[] · business=[ifrs.measurements] — the 067 flags NEVER reach business · enterprise=[ifrs.measurements,ifrs.disclosures,ifrs.ownership,ifrs.structured_reporting — the 0266 key-shape correction: the 0265 hyphen renamed at the full sweep, the FOURTH F1 instance] · the 0265 grants: permissions_total=503 · nine_keys=9 · owner=9 · accountant=8 — ifrs.combinations.approve the OWNER-only SoD split], the NINE 067 ifrs.* permission keys' 503-key seed floor green at the drift CLI [503 = 503] and the full DB sweep; the separate-planes posture re-proven: the flags gate the family surfaces, the keys gate the console acts) · 2026-12-19 (PHASE-067 W-302 — the IFRS Advanced Compliance II family's TWO flags' wiring note: ifrs.ownership + ifrs.structured_reporting, BOTH enterprise only, the closed-catalog registration riding the same increment; the NINE ifrs.* permission keys separate on the authorization plane, matrix §3.43) · 2026-12-20 (PHASE-066 W-298 — the full-gates closure note: the §2 tiered row + the feature-wiring note below VERIFIED at the phase's full local gates — the chain-from-zero proofs ×2 render the live flags verbatim [starter=[] · business=[ifrs.measurements] · enterprise=[ifrs.measurements,ifrs.disclosures] · the 0253 grants: permissions_total=494 · eleven_keys=11 · owner=11 · accountant=10 · viewer=1 — ifrs.disclosures.read the D-10 viewer pure-read], the ELEVEN ifrs.* permission keys' 494-key seed floor green at the drift CLI [494 = 494] and the full DB sweep [the a6 pin-site lag + the battery's drift-spec mirror repaired at the same increment]; the separate-planes posture re-proven: the flags gate the family surfaces, the keys gate the console acts) · 2026-12-18 (PHASE-066 W-286 — the IFRS Advanced Compliance I family's TWO flags' wiring note: ifrs.measurements business + enterprise [the declared neutral zero on starter] · ifrs.disclosures enterprise only, the closed-catalog registration riding the same increment; the ELEVEN ifrs.* permission keys separate on the authorization plane, matrix §3.42) · 2026-12-18 (PHASE-065 W-281 — the growth family's W-268 "ride the service waves" disclosure CONVERTED to the delivered state: W-269's `applyToInvoice` through the EXISTING billing settle seam — `paidVia 'reward_credit'`, the price tables never mutated · W-270's partner margin → the commission statements (statements, never payouts — CR-29 held); the credit-amount config STAYS PLACEHOLDER ⚠ per OQ-002 — the pricing reservation rides its own disposition, never closed here) · 2026-12-15 (PHASE-063 W-242 — the FIVE localization family flags' wiring note: business + enterprise, STARTER the declared neutral zero, the per-user rendering floor disclosed) · 2026-12-14 (PHASE-062 W-225 — the FOUR ux/platform.theming flags' wiring note: business + enterprise, STARTER the declared neutral zero, the accessibility floor disclosed) · 2026-11-10 (PHASE-035 truth restoration — DR-035-01/03)

**Delivery status (PHASE-014, 2026-11-01):** the mechanics described in this file are
**LIVE in the MVP release** — plan seeds, entitlement materialization with
transactional re-resolution and config-cache events (BR-039/040), the sandbox
checkout flow AND the manual-invoicing fallback with identical outcomes (§10, A-009),
the full §7–§8 lifecycle (trial → active → read-only grace → suspended → restore)
wired to the PHASE-004 suspension semantics, the §6 limit-behavior matrix (soft
warnings 80%/100%, hard blocks on creation actions only — documents/month never
blocks posting, INV-022), and the billing-history + usage surfaces for owners.
Evidence: [../implementation/phases/reports/PHASE-014-COMPLETION.md](../implementation/phases/reports/PHASE-014-COMPLETION.md).
Prices/limits remain PLACEHOLDER per OQ-002 — the note below is unchanged and binding.

How tenants pay for and receive capabilities. **All prices and numeric limits in this file
are PLACEHOLDERS pending product-owner decision [OQ-002](../ASSUMPTIONS_AND_OPEN_QUESTIONS.md)**
— the mechanism below is normative; every number marked ⚠ may change without an architecture
change (RISK-003 mitigation: the entitlement engine is decoupled from plan data, so plan
changes are configuration).

The entitlement model implements `platform.entitlements` and `platform.subscriptions`
([FEATURE_CATALOG.md](FEATURE_CATALOG.md) §3) over the `plans`, `subscriptions`, and
`entitlements` entities ([../database/ENTITY_CATALOG.md](../database/ENTITY_CATALOG.md)).

## 1. Plans

Three self-serve plans plus Enterprise agreements. Every plan includes the financial core —
accounting correctness is never a upsell (pillar: one rigorous core for everyone).

| Plan | Positioning (EN · AR) | Monthly price ⚠ | Annual price ⚠ | Billing |
|---|---|---|---|---|
| **Starter** | البداية — micro shops, 1–3 people, phone-first | PLACEHOLDER | PLACEHOLDER | Card via provider adapter; manual invoicing fallback (A-009) |
| **Business** | الأعمال — SMBs needing trade + POS + templates | PLACEHOLDER | PLACEHOLDER | Same |
| **Enterprise** | المؤسسات — multi-branch, manufacturing/distribution, API volume | PLACEHOLDER (contract) | PLACEHOLDER | Invoice-based with contract terms |

## 2. Plan matrix (limits are PLACEHOLDER ⚠ pending OQ-002)

| Limit / capability | Starter ⚠ | Business ⚠ | Enterprise ⚠ |
|---|---|---|---|
| Users | 3 | 10 | 50 |
| Branches | 1 | 3 | Unlimited |
| Warehouses | 2 | 6 | Unlimited |
| Documents / month (posting documents) | 500 | 5,000 | 250,000 |
| POS terminals | 0 (not included) | 3 | Unlimited |
| Offline devices (sync-capable) | 0 | 5 | 100 |
| Industry add-ons included | 0 | 1 | 3 |
| Support access | Standard | Standard | Priority SLA (OQ-008) |
| Data export | Included | Included | Included |
| Audit retention | Full | Full | Full |

**Feature keys per plan** (references [FEATURE_CATALOG.md](FEATURE_CATALOG.md); `+` = plan
includes everything of the plan to its left):

| Module area | Starter | Business adds | Enterprise adds |
|---|---|---|---|
| platform | `platform.registration`, `platform.onboarding`, `platform.branches`, `platform.users_roles`, `platform.audit_trail`, `platform.data_export` | `platform.notifications` (in-app) | — |
| accounting | `accounting.chart_of_accounts`, `accounting.fiscal_calendar`, `accounting.journal_entries`, `accounting.approvals`, `accounting.general_ledger`, `accounting.opening_balances`, `accounting.period_close`, `accounting.year_end_close`, `accounting.reconciliation` | `accounting.multi_currency`, `accounting.cost_centers`, `accounting.projects` (PHASE-019 grant) | — |
| master data & trade | `partners.*` (directory, credit_terms, statements), `items.*` (core), `inventory.stock_ledger`, `inventory.valuation`, `inventory.multi_warehouse`, `sales.quotations`…`sales.receivables_aging` core chain, `purchasing.requests`…`purchasing.three_way_matching` | `inventory.batch_tracking`, `inventory.serial_tracking`, `inventory.stock_counts`, `inventory.stock_transfers`, `sales.credit_limits`, `partners.credit_management`, `purchasing.landed_costs`, `inventory.reservations` (PHASE-017 grant), `sales.commissions` (PHASE-017 grant) | `inventory.reorder_levels` |
| treasury & tax | `treasury.accounts`, `treasury.receipts_disbursements`, `treasury.expenses`, `treasury.expense_categories`, `tax.engine`, `tax.codes`, `tax.registrations`, `tax.jurisdiction_packs`, `tax.vat_return` | `treasury.petty_cash`, `treasury.cash_transfers`, `treasury.bank_reconciliation`, `treasury.cashier_shifts`, `treasury.cheques` | `tax.einvoicing_framework` (adapters per jurisdiction add-on) |
| reporting | `reporting.engine`, `reporting.financial_statements`, `reporting.operational_reports` (core), `reporting.print_templates`, `reporting.exports` | `reporting.dashboards` | `reporting.scheduled_reports` (consumer DEFERRED PHASE-057 — [DR-035-01](../decisions/product/DR-035-01-scheduled-reports.md); the key is preserved) |
| growth tier | — | `pos.terminals`, `pos.sales`, `pos.shifts`, `pos.receipts`, `pos.barcode_scanning`, `pos.offline_queue`, `industry.template_engine`, `industry.terminology`, one industry add-on of choice, `sales.job_cards` + `distribution.*` (routes, van_stock, settlements, customer_tiers, free_goods — PHASE-017 grants), `crm.*` (leads, tasks_activities, service_contracts, recurring_billing, service_orders — PHASE-019 grant), `manufacturing.*` (PHASE-018 grant) | `industry.addons` (3), `offline.desktop_app`, `offline.android_app`, `offline.mobile_accounts`, `offline.device_management` |
| growth (referrals & tips) | `growth.referrals`, `growth.tips` (PHASE-065 grant — ALL plans, the public-plane reading) | — | — |
| ifrs (advanced compliance I) | — | `ifrs.measurements` (PHASE-066 grant — the measurement family: related parties · grants · HFS/IP · goodwill · impairment · provisions · going concern · ECL) | `ifrs.disclosures` (PHASE-066 grant — the disclosure-pack family, enterprise only) |
| ifrs (advanced compliance II) | — | — | `ifrs.ownership` + `ifrs.structured_reporting` (PHASE-067 grant — the business/ownership family: combinations · SBP · DB plans · actuarial · hyperinflation · NCI, and the XBRL structured-reporting family; enterprise only) |
| accrual & recurring commerce | — | `accounting.accrual_engine` + `sales.recurring_billing` + `sales.subscriptions_depth` (PHASE-068 grant — the accrual/deferral engine family: the allocation schedules · the deferred revenue · the recognition · the prepaid amortization · the accrual auto-reversal; the recurring document generation: the invoice templates + the standing orders; the subscription billing depth: the metered usage + the escalation + the renewal repricing) | — |

## 3. Industry add-ons (PLACEHOLDER pricing ⚠)

Add-ons bundle a template + the feature keys that template emphasizes
([INDUSTRY_CATALOG.md](INDUSTRY_CATALOG.md)):

| Add-on | Template | Feature keys bundled |
|---|---|---|
| Retail pack | `industry.retail` | `pos.*` set, `items.barcodes`, `treasury.cashier_shifts` |
| Grocery pack | `industry.grocery` | Retail pack + `inventory.batch_tracking`, `items.units_of_measure` |
| Restaurant pack | `industry.restaurant` | Retail pack + `items.composite_products` |
| Automotive pack | `industry.automotive` | `sales.job_cards`, `sales.quotations`, `inventory.reservations`, `inventory.serial_tracking`, `treasury.cashier_shifts` (parts counter sale rides the optional `pos.*` set) — **SHIPPED PHASE-017**; `crm.service_orders` generalization shipped PHASE-019 |
| Distribution pack | `industry.distribution` | `distribution.*` (routes, van_stock, settlements, customer_tiers, free_goods), `sales.commissions`, `inventory.batch_tracking` — **SHIPPED PHASE-017**; offline van selling (`offline.android_app`) arrives PHASE-022 |
| Food manufacturing pack | `industry.food_manufacturing` | `manufacturing.*` (BOM, production orders, WIP, costing, scrap, batch genealogy, QC), `inventory.batch_tracking` — **SHIPPED PHASE-018**; restaurants' prep-recipe (`bom_production`) entries are live configuration for `industry.restaurant` tenants carrying this add-on |
| Professional services pack | `industry.professional_services` | `crm.service_contracts`, `crm.recurring_billing`, `accounting.projects`, `crm.leads`, `crm.tasks_activities`, `crm.service_orders` — **SHIPPED PHASE-019** |
| Rental / logistics pack | `industry.rental_logistics` | `crm.service_contracts`, `inventory.serial_tracking`, `crm.recurring_billing` — **SHIPPED (delivery completion, migration 0047)**: the shell composes only these live keys plus the live distribution routes/settlements pair; the deferred deposits/late-fees intake pair stays behind its decision record |
| Wholesale pack | `industry.wholesale` | `items.price_lists` (qty-break tiers), `partners.credit_terms`, `sales.credit_limits`, `distribution.routes` (optional), `notes.received` |
| Electronics pack | `industry.electronics` | `inventory.serial_tracking` (IMEI), `crm.service_orders` (repairs), `pos.*` set |
| Healthcare pack | `industry.healthcare` | `inventory.batch_tracking` (pharmacy), `crm.service_orders` (visits), `notes.received` (claims cheques) |
| Education pack | `industry.education` | `installments.plans` (tuition), `crm.service_contracts` (enrollment years) |
| Agriculture pack | `industry.agriculture` | `manufacturing.bom` (crop cycles), `inventory.batch_tracking` (harvest), `inventory.serial_tracking` (livestock as serials), `accounting.projects` (per-field costing) |

The five packs above are the Blueprint v2.0 industry expansion (PHASE-030…033,
[../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md) §L) — commercial-shell templates over
existing modules; deep-vertical operations (clinical, academic, agronomy) stay non-goals
(ED-11). Their template details live in [INDUSTRY_CATALOG.md](INDUSTRY_CATALOG.md).

Rules: an add-on may not be activated if its dependency closure is unsatisfiable (BR-040);
add-on activation is additive (menus appear, nothing is removed); removing an add-on moves
its features to **read-only historical access** (documents stay readable/posted; new
creation blocked).

> **Add-on wiring (PHASE-017, migration `0025_automotive_distribution.sql`).** The
> automotive and distribution packs light up on **business + enterprise**: migration 0025
> grants `sales.job_cards`, `sales.commissions`, `distribution.routes`,
> `distribution.van_stock`, `distribution.settlements`, `distribution.customer_tiers`,
> and `distribution.free_goods` to both plans, and additionally `inventory.reservations`
> to business (automotive's REQUIRED capability chain — previously enterprise-only).
> Both templates are seeded at v1.0.0 in the engine-owned registry and apply through the
> unmodified PHASE-015 engine; starter tenants degrade honestly (REQUIRED-missing blocks
> apply with the exact missing chain and guided plan selection — never a silent gate), and
> the grocery template's `customer_price_tiers` entry flipped live with the same grants
> (the "coming with PHASE-017" phase-gate label is gone at CURRENT_SHIPPED_PHASE 17).

> **Add-on wiring (PHASE-018, migration `0026_manufacturing.sql`).** The food
> manufacturing pack lights up on **business + enterprise**: migration 0026 grants the
> seven manufacturing feature keys — `manufacturing.bom`,
> `manufacturing.production_orders`, `manufacturing.wip`, `manufacturing.costing`,
> `manufacturing.scrap`, `manufacturing.batch_genealogy`, `manufacturing.qc` — to both
> plans (starter does NOT get them). `industry.food_manufacturing` is seeded at v1.0.0
> (byte-equal to the docs manifest and the contracts constant) and applies through the
> unmodified PHASE-015 engine at CURRENT_SHIPPED_PHASE 18; degraded entitlement (a plan
> missing the manufacturing keys) blocks apply with the exact missing chain, and the
> restaurant template without this add-on hides its optional prep-recipe entries
> cleanly (BR-038 additive-only switching proven restaurant → food_manufacturing).

> **Add-on wiring (PHASE-019, migration `0027_crm_projects.sql`).** The
> professional services pack lights up on **business + enterprise**: migration
> 0027 grants the six CRM+projects feature keys — `crm.leads`,
> `crm.tasks_activities`, `crm.service_contracts`, `crm.recurring_billing`,
> `crm.service_orders`, and `accounting.projects` — to both plans (starter
> does NOT get them; enterprise already carried them from the 0008 base
> seed). `industry.professional_services` is seeded at v1.0.0 (byte-equal to
> the docs manifest and the contracts constant) and applies through the
> unmodified PHASE-015 engine at CURRENT_SHIPPED_PHASE 19; degraded
> entitlement (a plan missing the crm keys) blocks apply with the exact
> missing chain, and the automotive template without this add-on hides its
> optional `service_contracts` entry cleanly (BR-038 additive-only switching
> proven retail → professional_services over a real posted invoice). The
> `crm.contract_deposits` / `crm.late_fees` intake pair stays deferred
> behind the §17 decision record (RISK-019) — never silently granted.

> **Add-on wiring (PHASE-020, migration `0029_sync_foundation.sql`).** The offline
> foundation lights up on **business + enterprise**: migration 0029 grants
> `offline.sync_protocol` + `offline.device_management` to both plans (the idempotent
> array_cat guard; enterprise already carried both from the 0008 base seed — the guard
> is a no-op there; starter does NOT get them, and its plan limits already cap offline
> devices). Both keys resolve **live** at CURRENT_SHIPPED_PHASE 20 (2026-11-04): the
> `sync` module + `packages/sync-core` + the three platform screens (devices, sync
> health, sync reconciliation) are shipped — see the PHASE-020 completion report. The
> client-app keys (`offline.desktop_app` 021, `offline.android_app` /
> `offline.mobile_accounts` 022) stay phase-gated until their apps ship.

> **Feature wiring (PHASE-023, migration `0035_external_integrations.sql`).** The two
> tenant-plane integration keys join **business + enterprise**: migration 0035 grants
> `treasury.bank_statement_parking` (the parked-lines manual-mapping aid + the two new
> format families) and `sales.commerce_channels` (the channel staging import behind
> `sales.commerce.manage` — permission catalog 243→244) to both plans (starter does
> NOT get them; the idempotent array_cat guard). Both tenant keys resolve **live** at
> CURRENT_SHIPPED_PHASE 23 (2026-11-05): the parking surface, the parsers, and the
> commerce staging import are shipped — see the PHASE-023 completion report.
> `platform.payouts` (refund + payout reconciliation) is the operator console — the
> `platform.subscriptions` pattern, never plan-gated; per
> [DR-035-03](../decisions/product/DR-035-03-platform-payouts.md) its **substrate** is
> live (migration 0035's payout/refund tables + the `runPayoutReconciliation` job,
> pinned by the `__db__` payout-reconciliation job test) while the **platform feature
> surface is DEFERRED to PHASE-059** — no operator screen exists and no grant array
> carries the key. The ZATCA/ETA adapter features stay
> honestly UNVERIFIED/deferred (DR-001 OPEN option C; DR-003 draft) — no entitlement
> can light up an unverified integration (the no-fabrication gate).

> **Feature wiring (PHASE-062, migration `0228_ux_grants.sql` — the data-only grants
> block, the 0215 pattern).** The UX Excellence & Document Design family's FOUR
> feature flags join **business + enterprise**: migration 0228 §2 grants
> `ux.excellence_suite` (the interaction-depth family — the bulk operations with the
> per-row permission re-check + the reversal-only undo, the autosave drafts, the quick
> row actions + copy-as-template, the tabbed entity cards + the related-records graph
> + the KPI chips, the timeline read, the record comments + @mentions, the unified
> attachments panel) · `ux.print_studio` (the document-design family — the
> print-template designer incl. the payslip template, the watermarks/DRAFT stamps, the
> batch print, the reprint-with-reason register, the PDF export, the barcode label
> designer) · `platform.theming.branding` (the white-label studio — the PHASE-065
> partner program's substrate) · `platform.theming.locales` (the locale-pack plane,
> the Urdu/French substrate examples) to both plans (starter does NOT get them — the
> declared neutral zero; the F1 law). NO industry-template manifest enablement lands
> this wave (the template-composable letter; the closed-catalog registration at
> `feature-catalog.ts` rode the SAME increment as the seed — the W-73/W-97 lesson):
> [FEATURE_CATALOG.md](FEATURE_CATALOG.md) §the PHASE-062 pack carries the four rows
> with their dependency edges. **THE ACCESSIBILITY FLOOR (the master plan's own
> reading, disclosed):** dark mode, the core personalization planes, ⌘K, the realtime
> channel, the PWA shell, the guidance layer, saved views, and the column chooser ride
> NO flag — available on EVERY plan (core UX, never a paywall; TB-13's own letter —
> [../legal/ACCESSIBILITY_STATEMENT.md](../legal/ACCESSIBILITY_STATEMENT.md)). Tier
> placement is mechanism; per-plan prices remain PLACEHOLDER ⚠
> ([OQ-002](../ASSUMPTIONS_AND_OPEN_QUESTIONS.md)).

> **Feature wiring (PHASE-063, migration `0231_localization_grants.sql` — the data-only
> grants block, the 0228 pattern).** The Gulf & Arabic Differentiators family's FIVE
> feature flags join **business + enterprise**: migration 0231 §2 grants
> `localization.hijri` (the dual-calendar family — the Umm al-Qura service + the dual
> display + the Hijri-aware period filters + the closing-checklist Hijri labels, a
> DISPLAY layer only — the fiscal periods stay Gregorian) · `localization.tafqeet` (the
> money-to-Arabic-words family on every money surface, default-ON for Arabic document
> prints with the tenant off-switch) · `localization.seasons` (the Ramadan/Hajj/Eid pack
> register + the seasonal budget templates consumed by the EXISTING budgeting planes +
> the demand profiles feeding the 043 reorder suggestions + the shift patterns over the
> 045 roster engine) · `localization.islamic_finance` (the murabaha/tawarruq structures
> — zero interest by construction, G-79, the SoD creator ≠ poster law) ·
> `localization.jofotara` (the Jordan e-invoicing stub — typed REQUIRES_VERIFICATION
> errors failing CLOSED on every clearance-shaped surface until verification lifts the
> stub, the 037 ZATCA GATE discipline) to both plans (starter does NOT get them — the
> declared neutral zero; the F1 law). The OPTIONAL sub-flag
> `localization.hijri.prayer_hints` (default OFF) rides its parent family's
> BUSINESS+ENTERPRISE grant (an ungranted closed-catalog key is dead config under the
> L4-only law; its DEFAULT-OFF letter is honored at the W-233 service floor, never at
> the entitlement plane). **THE 2026-12-15 W-244 KEY-SHAPE CORRECTION (the F1
> underscore law's third instance — the 0122-era `ic-trade` → `ic_trade` and the
> 0152 `bi-feeds` → `bi_feeds` before it): the W-230 hyphenated spelling
> `prayer-hints` violated the entitlements key-shape floor
> `ck_entitlements_feature_key_shape` (0006 — underscore segments ONLY); the W-244
> full DB sweep caught every entitlement-materialization path failing on it (the
> sweep's eight RED chunks, one root cause), and migration 0232's data-only rename
> fixed the key at every site with the dated note.** NO industry-template manifest enablement (the
> template-composable letter; the closed-catalog registration at `feature-catalog.ts`
> rode the SAME increment as the seed — the W-73/W-97 lesson):
> [FEATURE_CATALOG.md](FEATURE_CATALOG.md) §the PHASE-063 pack carries the rows with
> their dependency edges. **THE PER-USER RENDERING FLOOR (the master plan's own
> reading, disclosed):** the calendar mode, the numerals, and the Tafqeet line on
> prints ride the session plane + the 062 preference surfaces on EVERY plan — never a
> flag wall (the 062 accessibility-floor precedent). **The Yemen/GCC country-pack
> worksheets ride the EXISTING report-engine + tax-engine entitlements — NO sixth
> flag** (the plan's own §0b bind). Tier placement is mechanism; per-plan prices
> remain PLACEHOLDER ⚠ ([OQ-002](../ASSUMPTIONS_AND_OPEN_QUESTIONS.md)).

> **Feature wiring (PHASE-064, migration `0234_ai_grants.sql` — the data-only grants
> block, the 0215/0228/0231 pattern).** The AI Copilot & Intelligent Automation family's
> THREE feature flags join **business + enterprise** (CR-34 — the register-recorded formal
> reversal of the documented non-goal #9; the resolved pricing table OQ-002's enterprise +
> business add-on reading): migration 0234 §2 grants `ai.copilot` (the Arabic-first
> conversational assistant over the whitelisted READ tools — GL balance, customer
> statement, stock availability, top items, aging summary; every tool call re-checks the
> acting user's OWN data permissions; the copilot refuses rather than improvises) ·
> `ai.ocr` (the supplier-invoice OCR family — the upload path + the invoice-by-email
> intake front door (R-15, the v3.2/CR-50 extension) + the review surface with per-field
> confidence and the human confirmation gate; the confirmation creates an AP DRAFT
> through the existing AP flow only, never a posting) · `ai.suggest` (the
> suggestion-producing family — the GL classification + bank-match + smart reorder
> suggesters + the cash-flow prediction panel + the anomaly detection feed to the 058
> queue + the narration and voice surfaces riding it, the phase doc §4's own letter) to
> both plans (starter does NOT get them — the declared neutral zero; the F1 law; ALL
> underscore segments — the F1/0006 key-shape floor re-pinned at the FIRST authoring,
> the 0232 correction class never re-hit). **THE DUAL DEFAULT-OFF FLOOR (INV-045 — the
> guardrails are invariants, not preferences): the flags grant the ENTITLEMENT while the
> tenant's own `ai_settings.opt_in` DEFAULT FALSE is the operational switch — BOTH
> floors stand together: a fresh tenant is OFF by construction on every plan; only the
> owner flips the opt-in (and the monthly cost cap DEFAULT 0 hard-stops every billable
> call until the owner raises it — the fail-closed floor).** NO industry-template
> manifest enablement (the template-composable letter; the closed-catalog registration
> at `feature-catalog.ts` rode the SAME increment as the seed — the W-73/W-97 lesson):
> [FEATURE_CATALOG.md](FEATURE_CATALOG.md) §the PHASE-064 pack carries the rows with
> their dependency edges. Tier placement is mechanism; per-plan prices remain
> PLACEHOLDER ⚠ ([OQ-002](../ASSUMPTIONS_AND_OPEN_QUESTIONS.md)).

> **Feature wiring (PHASE-065, migration `0239_growth_grants.sql` — the data-only grants
> block, the 0215/0228/0231/0234 pattern).** The Growth Platform & Customer Success
> family's TWO feature flags join **ALL THREE plans** (CR-35 — the phase doc §4's own
> letter: "referrals and the voting board are public-plane features available to all
> plans unless the pricing table says otherwise"): migration 0239 §2 grants
> `growth.referrals` (the referral program's tenant surfaces — the referral card on
> /billing, the code register, the balance history) · `growth.tips` (the in-app tips
> engine — the FROZEN tips registry evaluated at the session-plane tips read) to
> starter + business + enterprise (the idempotent array_cat guard; ALL underscore
> segments — the F1/0006 key-shape floor re-pinned at the FIRST authoring). The
> voting board + the trust center + the legal library + the public changelog are
> PUBLIC surfaces with NO flag, and the operator-plane console surfaces skip feature
> gating entirely (the platform-plane rule — the console nav rows carry the
> `platform.ops_console` entitlement key, the 059 dual-gate precedent). The
> closed-catalog registration at `feature-catalog.ts` rode the SAME increment (the
> W-73/W-97 lesson). **THE REWARD-CREDIT + PARTNER-MARGIN MECHANICS DELIVERED (the
> service waves landed — the W-268 "ride the service waves" placeholder state
> converted at the phase's docs canon):** W-269's referral engine applies the reward
> credit through the EXISTING billing payment settle seam — `applyToInvoice` settles
> the invoice `paidVia 'reward_credit'` with the append-only ledger row as the paid
> reference, the price tables NEVER mutated (D-07 — the credit application is a
> payment event, never a price change) — and W-270's partner program lands the
> margin → commission statements plane (statements, NEVER payouts — CR-29's
> deferred-payouts decision held; the tie CHECK pins commission = revenue ×
> margin / 100 at the schema floor). The credit-amount config STAYS PLACEHOLDER ⚠
> per OQ-002's pricing reservation (never a fabricated market rate — the reservation
> rides its own disposition, NOT closed here). Tier placement is mechanism; per-plan
> prices remain PLACEHOLDER ⚠ ([OQ-002](../ASSUMPTIONS_AND_OPEN_QUESTIONS.md)).

> **Feature wiring (PHASE-066, migration `0253_ifrs_grants.sql` — the data-only grants
> block, the 0215/0228/0231/0234/0239 pattern).** The IFRS Advanced Compliance I —
> Measurements & Provisions family's TWO feature flags join the tiered reading (CR-42
> — the measurement/provision family; the phase doc §4's own letter): migration 0253
> §2 grants `ifrs.measurements` (the measurement family — the IAS 24 related-party
> graph · the IAS 20 grants with both recognition methods · the IFRS 5/IAS 40 asset
> extensions · the IFRS 3 goodwill register with the annual test · the IAS 36
> impairment workflow · the IAS 37 provisions & contingencies · the IAS 1
> going-concern assessment · the IFRS 9 ECL engine, the v3.2/CR-50 extension) to
> **business + enterprise** (starter does NOT get the measurement family — the
> declared neutral zero), and `ifrs.disclosures` (the disclosure-pack family — the
> IFRS report contracts' read plane) to **enterprise ONLY** (the idempotent
> array_cat guard; ALL underscore segments — the F1/0006 key-shape floor re-pinned
> at the FIRST authoring, the 0232 correction class never re-hit). The
> closed-catalog registration at `feature-catalog.ts` rode the SAME increment (the
> W-73/W-97 lesson). The ELEVEN permission keys (the authorization plane —
> `ifrs.related-parties.manage` &c., matrix §3.42) are SEPARATE from these
> entitlement flags: the keys gate the console acts, the flags gate the family
> surfaces, both floors stand together. NO public IFRS surface (D-12 — all the
> family's surfaces ride the authenticated tenant console). Tier placement is
> mechanism; per-plan prices remain PLACEHOLDER ⚠
> ([OQ-002](../ASSUMPTIONS_AND_OPEN_QUESTIONS.md)).

> **Feature wiring (PHASE-067, migration `0265_ifrs_ownership_grants.sql` — the data-only
> grants block, the 0215/0228/0231/0234/0239/0253 pattern).** The IFRS Advanced Compliance II —
> Business, Ownership & Disclosure family's TWO feature flags join the tiered reading (CR-43
> — the transaction/ownership family; the phase doc §4's own letter — BOTH enterprise ONLY):
> migration 0265 §2 grants `ifrs.ownership` (the business/ownership family — the IFRS 3
> business combinations with the PPA worksheet + the goodwill feed into the 066 register ·
> the IFRS 2 share-based payments with the vesting recognition riding the 068 interface
> with the manual fallback · the IAS 19 defined-benefit plans + the versioned actuarial
> assumptions with the sensitivity disclosure · the IAS 29 designation-gated hyperinflation
> restatement · the IFRS 10/IFRS 3 non-controlling-interest presentation over the group
> entities) and `ifrs.structured_reporting` (the XBRL structured-reporting family — the
> taxonomy mapping layer + the tagged-fact generation + the validation-gated export over
> the shipped statement engine) to **enterprise ONLY** (the idempotent array_cat guard; ALL
> underscore segments — the F1/0006 key-shape floor re-pinned at the FIRST authoring, the
> 0232 correction class never re-hit). The closed-catalog registration at
> `feature-catalog.ts` rode the SAME increment (the W-73/W-97 lesson). The NINE permission
> keys (the authorization plane — `ifrs.combinations.manage` · `ifrs.combinations.approve`
> · `ifrs.sbp.manage` · `ifrs.db-plans.manage` · `ifrs.actuarial.manage` ·
> `ifrs.hyperinflation.manage` · `ifrs.nci.manage` · `ifrs.xbrl.manage` ·
> `ifrs.xbrl.export`, matrix §3.43) are SEPARATE from these entitlement flags: the keys
> gate the console acts, the flags gate the family surfaces, both floors stand together
> (the SoD split: `ifrs.combinations.approve` rides the owner only). NO public IFRS surface
> (the D-15 law — all the family's surfaces ride the authenticated tenant console). Tier
> placement is mechanism; per-plan prices remain PLACEHOLDER ⚠
> ([OQ-002](../ASSUMPTIONS_AND_OPEN_QUESTIONS.md)).

> **Feature wiring (PHASE-068, migration `0270_accrual_recurring_grants.sql` — the data-only
> grants block, the 0215/0228/0231/0234/0239/0253/0265 pattern).** The Accrual Engine,
> Revenue Recognition & Recurring Commerce family's THREE feature flags join the tiered
> reading (CR-44 — the phase doc §4's own letter — ALL THREE business + enterprise, STARTER
> the declared neutral zero, the tier-4 precedent): migration 0270 §2 grants
> `accounting.accrual_engine` (the accrual/deferral engine family — the multi-consumer
> allocation-schedule register with the deferred revenue + the recognition + the prepaid
> amortization + the `recurring_journals` auto-reversal pair) and `sales.recurring_billing`
> (the recurring document-generation family — the generic invoice templates + the
> idempotent run ledger + the customer standing orders, the blanket-orders discipline
> mirrored) and `sales.subscriptions_depth` (the subscription billing-depth family — the
> metered usage with the rated-against-priced-line-only floor + the escalation clauses +
> the renewal repricing + the IFRS-15 contract-balance derivation with the RPO disclosure)
> to **business + enterprise** (the idempotent array_cat guard; ALL underscore segments —
> the F1/0006 key-shape floor pinned at the FIRST authoring, the 0266 lesson: the phase
> doc §4's own hyphenated spellings never ship). The closed-catalog registration at
> `feature-catalog.ts` rode the SAME increment (the W-73/W-97 lesson). The NINE permission
> keys (the authorization plane — `accounting.schedules.manage` ·
> `accounting.schedules.post` · `accounting.accruals.manage` · `sales.recurring.manage` ·
> `sales.standing-orders.manage` · `sales.subscriptions.manage` · `sales.usage.manage` ·
> `sales.contract-balances.read` · `accounting.allocation.read`, matrix §3.44) are
> SEPARATE from these entitlement flags: the keys gate the console acts, the flags gate
> the family surfaces, both floors stand together (no SoD key this family — the posting
> rides the standing accounting keys). NO public accrual surface (the D-12 law — all the
> family's surfaces ride the authenticated tenant console). Tier placement is mechanism;
> per-plan prices remain PLACEHOLDER ⚠
> ([OQ-002](../ASSUMPTIONS_AND_OPEN_QUESTIONS.md)).

### 3.1 Financial Depth Pack (Blueprint v2.0 — PLACEHOLDER pricing ⚠)

The Blueprint v2.0 financial-depth modules ship as a single add-on pack — **Financial
Depth** — bundling `fixed_assets.*` (PHASE-026), `notes.*` and `installments.*`
(PHASE-027), `budgeting.*` (PHASE-028), `payroll.*` (PHASE-029), and `consolidation.*`
(PHASE-034): the 38 feature keys in [FEATURE_CATALOG.md](FEATURE_CATALOG.md) §19–§24 per
[../EXPANSION_REGISTER.md](../EXPANSION_REGISTER.md) §D. Pricing is PLACEHOLDER ⚠ pending
[OQ-002](../ASSUMPTIONS_AND_OPEN_QUESTIONS.md), exactly like every other numeric commercial
term in this file. The pack follows the §3 add-on rules (dependency closure BR-040,
additive activation, read-only historical access on removal); payroll reads remain
permission-restricted regardless of entitlement
([../security/AUTHORIZATION_MATRIX.md](../security/AUTHORIZATION_MATRIX.md) §3.14).

### Platform-provided security tooling (never plan-metered — FEATURE_CATALOG §3)

The PHASE-024 security-tooling feature keys — `platform.support_review`,
`identity.mfa_policy`, `audit.review_console` — are registered in the catalog
with dependencies but deliberately NOT granted through any plan's
`feature_keys` (the `platform.support_access` / `platform.admin_console`
precedent): security tooling is permission-gated (`platform.support.access`,
`tenancy.settings.manage` + `identity.mfa.admin_reset`, `audit.view`), never
paywalled. Entitlement materialization never grants them; no plan revision is
required to harden a tenant.

## 4. Entitlement resolution pipeline

```mermaid
flowchart LR
  A[Plan subscription] --> C[Entitlements service<br/>tenancy.resolveEntitlements]
  B[Industry add-ons] --> C
  D[Platform admin overrides<br/>audited] --> C
  C --> E[(entitlements table<br/>materialized per tenant)]
  E --> F[Server-side enforcement<br/>module load + per action]
  E --> G[Effective config layer L4<br/>CONFIGURATION_ENGINE]
  F --> H[API middleware 403/limit responses]
  F --> I[Sync push rejection]
  G --> J[UI visibility - derived only]
```

1. **Resolve**: plan feature keys ∪ add-on keys ∪ overrides → materialized `entitlements`
   rows with `source` (plan / add_on / override) and `expires_at`.
2. **Enforce server-side** (BR-039): module guards check the feature key at load and per
   action; a missing key yields a typed error (`feature_not_entitled`), never a crash.
3. **UI is derived-only**: the client renders from the same resolved set — hiding a button
   is presentation, not protection.
4. **Offline clients** cache the entitlement snapshot at sync; sync-time revalidation
   rejects pushes for features the tenant lost (typed error, actionable per
   [ADR-0012](../architecture/ADR/ADR-0012-offline-sync.md)).

## 5. Enforcement points

| Point | What is checked | Behavior on failure |
|---|---|---|
| API middleware (tenant context validation, [../architecture/MULTI_TENANCY.md](../architecture/MULTI_TENANCY.md) §2) | Session/membership ACTIVE; tenant ACTIVE; feature key present for the route's module | `401` inactive session · `403 tenant_suspended` · `403 feature_not_entitled` |
| Module services (action level) | Feature key + permission key (e.g., `sales.invoices.post`) | Typed domain error; never partial writes (unit-of-work) |
| Limit counters (documents/month, users, branches, warehouses, terminals, devices) | Soft limits warn ahead (see §6); hard limits block the creating action | `429`/`422` with `limit_exceeded` detail naming the limit and current usage |
| Sync (push/pull) | Entitlement snapshot + tenant status | Push rejected (`tenant_suspended`, `feature_not_entitled`) — returned as actionable device errors, never silently merged |
| Report/print jobs | Report key permission + feature key | Job rejected with the same typed errors; quotas per tenant prevent noisy-neighbor runs |
| Checkout/billing | Plan change validity (limits fit current usage) | Downgrade blocked while usage exceeds target plan limits (see §8) |

## 6. Limit behaviors — soft warnings vs hard blocks

| Limit type | Pre-warning (soft) | Block (hard) | Rationale |
|---|---|---|---|
| Users | At 80% ⚠ and 100% of plan limit: in-app + email to owner | New invitations blocked; existing users keep working | People are never locked out of the product they paid for |
| Branches / warehouses | Same 80% pattern | New branch/warehouse creation blocked | Creation-time check is safe; nothing existing breaks |
| Documents / month | 80% ⚠ and 100%: dashboard banner + email; usage report linked | **No hard block**: posting continues; overage either bills per the plan or triggers a plan-change conversation (⚠ OQ-002) | Blocking a cash sale because of a billing counter is unacceptable for a POS-bearing product; billing pressure uses notifications + billing, not ledger locks |
| POS terminals / devices | At limit: next activation warns | Activation blocked (device can be deactivated to free the slot) | Slots are enforceable without hurting live sessions |
| Feature entitlements | Grace period on downgrade (see §8) | New-document creation blocked after grace; history stays readable | Protects the ledger, not the billing pressure |

**Invariant boundary**: no limit behavior may affect posted data or reconciliation
(INV-022) — limits gate *new* actions only.

## 7. Trial behavior (parameters ⚠ pending OQ-002 refinement)

1. New tenants receive a trial of the **Business** plan — duration PLACEHOLDER ⚠ (default
   proposal: 14 days) with no card required unless the tenant opts into paid earlier.
2. Trial entitlements are materialized exactly like paid ones (`source: trial`,
   `expires_at` set) — no parallel code path, no trial-mode feature flags inside modules.
3. At expiry without payment: tenant enters the downgrade path (§8) — read-only grace
   first, never an immediate data freeze.
4. Trial limits: full Business limits ⚠; document counter visible to set expectations.
5. No trial data is ever deleted at expiry before the offboarding retention window (Journey H).

## 8. Suspension, downgrade, and read-only mode

| Scenario | Trigger | Grace behavior ⚠ | End state |
|---|---|---|---|
| Payment failure | Provider dunning steps (adapter-defined) | Read-only period — PLACEHOLDER duration (proposal: 14 days): all users keep **read** access + exports; postings blocked with `subscription_read_only` errors | Suspension on grace expiry |
| Manual suspension | Platform admin (billing or security), audited | None (immediate, reason recorded) | Sessions invalidated; device pushes rejected; sync pulls return `tenant_suspended` (MULTI_TENANCY §6) |
| Suspension lift | Payment received / admin restore | — | Tenant ACTIVE; sessions re-established by re-login; sync resumes from cursors |
| Plan downgrade | Tenant-initiated or expiry to a lower tier | Grace until period end ⚠ (proposal: end of current billing period) for features lost | Downgrade blocked while *usage* (open documents, active branches, stored batches) exceeds the target plan's limits — the tenant is told exactly what blocks it (e.g., "3 branches exist; Business allows 3 — deactivate 1") |
| Add-on removal | Tenant or plan change | Same grace | Feature's documents stay readable (read-only historical access); new creation blocked |
| Offboarding | Owner request (Journey H in [USER_JOURNEYS.md](USER_JOURNEYS.md)) | Read-only grace ⚠ → data export → suspension → retention window (OQ-009) → purge | Deleted with audit certificate |

Read-only mode is a **first-class product state**, not an error page: dashboards, reports,
exports, and printing continue to work; only state-changing actions fail with typed errors
naming the reason and the resolving action (pay / upgrade / contact admin).

## 9. Manual overrides (platform administrators)

1. Who: platform staff with `platform.entitlements.manage`, acting in the admin console
   (persona P-07); every operation is tenant-scoped, reason-required, and audit-logged as
   `via_platform_admin` ([../architecture/MULTI_TENANCY.md](../architecture/MULTI_TENANCY.md)).
2. What can be overridden: grant or revoke feature keys (`source: override`), raise limits
   (e.g., documents/month headroom during a migration), extend trial/grace, force plan.
3. Override fields (mandatory): feature key or limit, new value, `expires_at` (overrides
   **must** expire or be renewed deliberately), free-text reason, correlation id.
4. What can never be overridden: invariants (INV-022), authorization checks, posted data,
   jurisdiction pack contents, and plan *prices* (billing corrections happen in the billing
   system, not in entitlements).
5. Tenant visibility: the owner sees active overrides (feature keys "مُمَكَّنة بواسطة المنصة"
   — granted by the platform) and their expiry in settings; overrides are not secret.
6. Review cadence: the admin console surfaces overrides older than their typical lifetime ⚠
   for review; the platform audit trail (P-07 workflow) includes an override aging report.

## 10. Checkout and billing mechanics (PHASE-014)

1. Payment-provider adapter (provider choice = [OQ-003](../ASSUMPTIONS_AND_OPEN_QUESTIONS.md))
   with a mandatory **manual invoicing fallback** for markets without card adoption (A-009).
2. Plan changes take effect per billing policy (immediate upgrade with proration ⚠;
   downgrade at period end ⚠); entitlements re-materialize transactionally with the
   subscription record so the system is never mid-state.
3. Every entitlement change (grant, revoke, expiry) emits a cache-invalidation event consumed
   by the configuration engine ([CONFIGURATION_ENGINE.md](CONFIGURATION_ENGINE.md) §4).
4. Billing history is visible to the tenant owner; disputes route to support with the
   subscription/entitlement event ids — never by editing entitlements ad hoc.
