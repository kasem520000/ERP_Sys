/**
 * Feature catalog machine mirror (PHASE-004 T7; FEATURE_CATALOG.md §3,
 * BR-040): the module.feature keys with their `depends on` edges — the
 * input of the dependency-closure validation performed at entitlement
 * apply time (activating a feature requires its closure to be satisfiable;
 * violations list the specific missing keys).
 *
 * Sync rule (FEATURE_CATALOG §1): keys are immutable once shipped; the
 * docs table is the source of truth and the migration 0008 plan seeds
 * must satisfy this map (asserted by `dependency-closure.spec` +
 * `plan-seeds.spec`). Adding a key or edge = feature phase + doc update
 * in the same PR.
 */

/** feature key → dependency feature keys (empty = standalone). */
export const FEATURE_DEPS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  // platform
  "platform.registration": [],
  "platform.onboarding": ["platform.registration"],
  "platform.tenant_lifecycle": ["platform.registration"],
  "platform.branches": ["platform.tenant_lifecycle"],
  "platform.users_roles": ["platform.tenant_lifecycle"],
  "platform.audit_trail": [],
  "platform.entitlements": ["platform.tenant_lifecycle"],
  "platform.subscriptions": ["platform.entitlements"],
  // PHASE-023 intake (migration 0035): the operator's refund + payout
  // reconciliation console — the platform.subscriptions pattern, never
  // plan-gated.
  "platform.payouts": ["platform.subscriptions"],
  "platform.admin_console": ["platform.entitlements"],
  "platform.support_access": ["platform.admin_console"],
  // PHASE-024 (T8/T12 + T4): the security-tooling cluster — registered per
  // FEATURE_CATALOG §25, platform-provided (permission-gated, never
  // plan-metered — the platform.support_access precedent).
  "platform.support_review": ["platform.support_access"],
  "identity.mfa_policy": ["platform.users_roles"],
  "audit.review_console": ["platform.audit_trail"],
  "platform.notifications": [],
  "platform.files": [],
  "platform.data_export": ["platform.tenant_lifecycle"],
  // PHASE-036 (Blueprint v3.0 · CR-06): the extensibility core — typed
  // custom fields + form layouts + picklists (FD-18/FD-19/FD-20); the
  // DF-39 plugin substrate WITHOUT the marketplace (DF-38 non-goal).
  "platform.custom_fields": ["platform.onboarding"],
  // accounting
  "accounting.chart_of_accounts": ["platform.onboarding"],
  "accounting.fiscal_calendar": [],
  "accounting.journal_entries": ["accounting.chart_of_accounts"],
  "accounting.recurring_journals": ["accounting.journal_entries"],
  "accounting.approvals": ["accounting.journal_entries"],
  "accounting.general_ledger": ["accounting.journal_entries"],
  "accounting.opening_balances": ["accounting.fiscal_calendar"],
  "accounting.multi_currency": ["accounting.journal_entries"],
  "accounting.cost_centers": ["accounting.journal_entries"],
  "accounting.projects": ["accounting.cost_centers"],
  "accounting.period_close": ["accounting.fiscal_calendar"],
  "accounting.year_end_close": ["accounting.period_close"],
  "accounting.reconciliation": ["accounting.general_ledger"],
  "accounting.fixed_assets": ["accounting.chart_of_accounts"],
  // partners
  "partners.directory": ["platform.onboarding"],
  "partners.credit_terms": ["partners.directory"],
  "partners.credit_management": ["partners.credit_terms"],
  "partners.statements": ["partners.directory"],
  "partners.personal_accounts": ["partners.statements"],
  "partners.customer_portal": ["partners.personal_accounts"],
  // items
  "items.item_master": ["platform.onboarding"],
  "items.categories": ["items.item_master"],
  "items.units_of_measure": ["items.item_master"],
  "items.barcodes": ["items.item_master"],
  "items.price_lists": ["items.item_master"],
  "items.import_export": ["items.item_master", "partners.directory"],
  "items.composite_products": ["items.item_master", "inventory.stock_ledger"],
  // inventory
  "inventory.multi_warehouse": ["platform.branches"],
  "inventory.stock_ledger": ["items.item_master", "inventory.multi_warehouse"],
  "inventory.valuation": ["inventory.stock_ledger"],
  "inventory.batch_tracking": ["inventory.stock_ledger"],
  "inventory.serial_tracking": ["inventory.stock_ledger"],
  "inventory.stock_counts": ["inventory.stock_ledger"],
  "inventory.stock_transfers": ["inventory.stock_ledger"],
  "inventory.reservations": ["inventory.stock_ledger", "sales.orders"],
  "inventory.reorder_levels": ["inventory.stock_ledger", "platform.notifications"],
  // PHASE-044 (Blueprint v3.0 · CR-14): the WMS cluster — the location tree
  // rides multi-warehouse; directed ops + the quarantine/consignment boards
  // ride the location tree; cycle counts compose the 010 counting surface;
  // the serial ledger rides serial tracking.
  "inventory.wms": ["inventory.multi_warehouse"],
  "inventory.putaway": ["inventory.wms"],
  "inventory.picking": ["inventory.wms"],
  "inventory.cycle_counts": ["inventory.wms", "inventory.stock_counts"],
  "inventory.abc": ["inventory.wms"],
  "inventory.serial_ledger": ["inventory.serial_tracking"],
  "inventory.quarantine": ["inventory.wms"],
  "inventory.consignment": ["inventory.wms"],
  // sales
  "sales.quotations": ["items.price_lists", "partners.directory"],
  "sales.orders": ["sales.quotations", "inventory.stock_ledger"],
  "sales.deliveries": ["sales.orders", "inventory.stock_ledger"],
  "sales.invoices": ["sales.orders", "tax.engine"],
  "sales.credit_notes": ["sales.invoices"],
  "sales.receipts": ["treasury.accounts"],
  "sales.allocations": ["sales.receipts", "sales.invoices"],
  "sales.credit_limits": ["partners.credit_management"],
  "sales.receivables_aging": ["sales.invoices", "sales.allocations"],
  "sales.reps": ["partners.directory"],
  "sales.commissions": ["sales.reps"],
  "sales.discount_management": ["sales.invoices"],
  // PHASE-017 intake (FEATURE_CATALOG §25 protocol; migration 0025 registered
  // the key + plan grants): the workshop work order. PHASE-019 generalizes it
  // into crm.service_orders.
  "sales.job_cards": ["sales.quotations", "inventory.reservations"],
  // PHASE-023 intake (migration 0035 registered the key + plan grants): the
  // commerce channel staging import (server-decision conflicts, ADR-0012).
  "sales.commerce_channels": ["partners.directory"],
  // PHASE-060 intake (migration 0206 registered the keys + plan grants —
  // the closed-catalog law): the Sales & CRM Depth family. crm.depth is
  // the pipeline/campaign/targets/territories depth switch (standalone on
  // the partners directory); sales.customer_portal is the contact-scoped
  // customer portal (the 038 purchasing.supplier_portal precedent's own
  // shape — rides the tenant lifecycle + the partner registers).
  "crm.depth": ["partners.directory"],
  "sales.customer_portal": ["platform.tenant_lifecycle", "partners.directory"],
  // PHASE-061 intake (migration 0215 registered the key + plan grants —
  // the closed-catalog law): the POS & Retail Depth family.
  // pos.retail_suite is the loyalty/gift-card/e-receipt/hardware
  // depth switch (rides the POS sale engine + the partners directory —
  // the loyalty accounts hang off partners).
  "pos.retail_suite": ["pos.sales", "partners.directory"],
  // PHASE-062 intake (migration 0228 registered the keys + plan grants —
  // the closed-catalog law): the UX Excellence family. ux.excellence_suite
  // is the interaction-depth switch (bulk ops, drafts, entity cards,
  // timeline, comments, attachments — the list/record planes);
  // ux.print_studio is the document-design switch (the template designer,
  // watermarks, batch print, reprint logs, barcode labels);
  // platform.theming.branding is the white-label studio (the 065 partner
  // program's substrate); platform.theming.locales is the locale-pack
  // plane. Dark mode + the core personalization/realtime/guidance planes
  // ride NO flag (the accessibility floor — every plan, disclosed at the
  // master plan D-04).
  "ux.excellence_suite": ["partners.directory"],
  "ux.print_studio": ["partners.directory"],
  "platform.theming.branding": [],
  "platform.theming.locales": [],
  // PHASE-063 intake (migration 0231 registered the keys + plan grants —
  // the closed-catalog law): the Gulf & Arabic Differentiators family
  // (CR-33). localization.hijri is the dual-calendar + period-filter +
  // closing-notes switch (a DISPLAY layer only — the fiscal periods
  // stay Gregorian); localization.hijri.prayer_hints is the OPTIONAL
  // sub-flag (default OFF at the W-233 service floor — "optional" by
  // the phase doc's own letter; it rides its parent family's
  // BUSINESS+ENTERPRISE grant, disclosed: an ungranted closed-catalog
  // key is dead config under the L4-only law); localization.tafqeet is
  // the money-to-Arabic-words switch (default-ON for Arabic document
  // prints with the tenant off-switch — D-04); localization.seasons is
  // the season-packs/planning switch; localization.islamic_finance is
  // the murabaha/tawarruq structures switch; localization.jofotara is
  // the JoFotara stub switch (typed REQUIRES_VERIFICATION errors until
  // verified — the 037 GATE discipline). The per-user rendering
  // preference itself (calendar mode, numerals) rides the session
  // plane on every plan — never a flag wall.
  //
  // THE 2026-12-15 W-244 KEY-SHAPE CORRECTION (the F1 underscore law —
  // the entitlements key-shape floor `ck_entitlements_feature_key_shape`
  // (0006) admits `[a-z][a-z0-9_]*` underscore segments ONLY; the W-230
  // intake authored this sub-flag hyphenated `prayer-hints`, which NO
  // entitlement materialization could ever store — the W-244 full DB
  // sweep caught every registration/trial/sandbox/plan-change path
  // failing on it; the correction is migration 0232's data-only rename
  // at every site with the dated note, the third instance of the class:
  // the 0122-era `ic-trade` → `ic_trade` (W-52's first full-envelope
  // run) and the 0152 `bi-feeds` → `bi_feeds` corrections before it).
  "localization.hijri": [],
  "localization.hijri.prayer_hints": ["localization.hijri"],
  "localization.tafqeet": [],
  "localization.seasons": [],
  "localization.islamic_finance": [],
  "localization.jofotara": [],
  // PHASE-064 (W-248 — T-01, the foundation wave, dated 2026-12-16): the
  // AI Copilot & Intelligent Automation family (CR-34 — the
  // register-recorded reversal of the documented non-goal #9): THREE
  // family flags, ALL underscore-segment keys (the F1/0006
  // key-shape floor — the 0232 correction class pinned at the FIRST
  // authoring, never a re-learned lesson): ai.copilot is the
  // conversational-assistant family (the copilot chat surface + the
  // whitelisted READ tools) · ai.ocr is the supplier-invoice OCR family
  // (the upload path + the email intake front door + the review
  // surface) · ai.suggest is the suggestion-producing family (the GL
  // classification + bank-match + smart reorder suggesters + the
  // cash-flow prediction panel + the anomaly detection feed + the
  // narration and voice surfaces riding it as suggestion-producing
  // planes — the phase doc §4's own letter). ALL THREE default OFF at
  // the service floor — the ENTITLEMENT grants business+enterprise
  // (0234 §2) while the tenant's own ai_settings.opt_in DEFAULT FALSE
  // is the operational switch: BOTH floors stand together (INV-045 —
  // a fresh tenant is OFF by construction on every plan).
  "ai.copilot": [],
  "ai.ocr": [],
  "ai.suggest": [],
  // PHASE-065 (W-268 — T-01, the foundation wave, dated 2026-12-17):
  // the Growth Platform & Customer Success family (CR-35): TWO family
  // flags, BOTH underscore-segment keys (the F1/0006 key-shape floor
  // — the 0232 correction class pinned at the FIRST authoring, never
  // a re-learned lesson) · BOTH ALL-PLANS (starter + business +
  // enterprise — the phase doc §4's own letter: referrals and the
  // voting board are public-plane features available to all plans):
  // growth.referrals is the referral program's tenant family (the
  // referral card on /billing + the code register) · growth.tips is
  // the in-app tips engine family (the FROZEN tips registry at
  // GET /api/v1/growth/tips). The voting board + the trust pages +
  // the public changelog are PUBLIC surfaces with NO flag; the
  // operator-plane surfaces skip feature gating entirely (the
  // platform-plane rule, the matrix §3.10 law — the console nav rows
  // carry the platform.ops_console entitlement key, the 059 dual-gate
  // precedent).
  "growth.referrals": [],
  "growth.tips": [],
  // PHASE-066 (W-286 — T-01, the foundation wave, dated 2026-12-18):
  // the IFRS Advanced Compliance I family (CR-42 — the measurement/
  // provision family): TWO family flags, BOTH underscore-segment keys
  // (the F1/0006 key-shape floor — the 0232 correction class pinned
  // at the FIRST authoring, never a re-learned lesson): ifrs.
  // measurements is the measurement family (the related parties ·
  // the government grants · the HFS/IP asset extensions · the goodwill
  // · the impairment · the provisions · the going concern · the ECL
  // engine — BUSINESS + ENTERPRISE, 0253 §2; the starter tier is the
  // declared neutral zero) · ifrs.disclosures is the disclosure-pack
  // family (the IFRS report contracts' read plane — ENTERPRISE ONLY,
  // 0253 §2). The permissions themselves ride the ELEVEN ifrs.* keys
  // (0253 §1 — hyphens the standing permission convention; the F1 law
  // binds these FEATURE keys only).
  "ifrs.measurements": [],
  "ifrs.disclosures": [],
  // PHASE-067 (W-302 — T-01, the foundation wave, dated 2026-12-19):
  // the IFRS Advanced Compliance II family (CR-43 — the business/
  // ownership/disclosure family): TWO family flags, BOTH
  // underscore-segment keys (the F1/0006 key-shape floor — the 0232
  // correction class pinned at the FIRST authoring, never a
  // re-learned lesson), BOTH ENTERPRISE-ONLY (the phase doc §4's own
  // letter): ifrs.ownership is the business/ownership family (the
  // IFRS 3 combinations · the IFRS 2 SBP · the IAS 19 DB plans +
  // actuarial · the IAS 29 hyperinflation · the IFRS 10/IFRS 3 NCI
  // presentation — 0265 §2) · ifrs.structured_reporting is the XBRL
  // structured-reporting family (the taxonomy mapping + the
  // tagged-fact validation/export surface — 0265 §2, the 0266
  // key-shape correction: the 0265 hyphen renamed at the W-315 full
  // sweep — the FOURTH F1 instance, the 0232 precedent). The
  // permissions themselves ride the NINE ifrs.* keys (0265 §1 —
  // hyphens the standing permission convention; the F1 law binds
  // these FEATURE keys only).
  "ifrs.ownership": [],
  "ifrs.structured_reporting": [],
  // PHASE-068 (W-319 — T-01, the foundation wave, dated 2026-12-21):
  // the accrual engine, revenue recognition & recurring-commerce
  // family (CR-44): THREE family flags, ALL underscore-segment keys
  // (the F1/0006 key-shape floor — the 0232/0266 correction class
  // pinned at the FIRST authoring, never a re-learned lesson: the
  // phase doc §4's own hyphenated spellings [accrual-engine ·
  // recurring-billing · subscriptions-depth] are the authored-plan
  // artifact the F1 law corrects, never shipped), ALL business +
  // enterprise (the tier-4 precedent, STARTER the declared neutral
  // zero): accounting.accrual_engine is the accrual/deferral engine
  // family (the multi-consumer allocation schedules + the deferred
  // revenue + the recognition + the prepaid amortization + the
  // accrual auto-reversal — 0270 §2) · sales.recurring_billing is
  // the recurring document-generation family (the generic invoice
  // templates + the idempotent run ledger + the customer standing
  // orders — 0270 §2) · sales.subscriptions_depth is the
  // subscription billing-depth family (the metered usage + the
  // escalation clauses + the renewal repricing — 0270 §2). The
  // permissions themselves ride the NINE accounting.*/sales.* keys
  // (0270 §1 — hyphens the standing permission convention; the F1
  // law binds these FEATURE keys only).
  "accounting.accrual_engine": [],
  "sales.recurring_billing": [],
  "sales.subscriptions_depth": [],
  // purchasing
  "purchasing.requests": ["items.item_master"],
  "purchasing.orders": ["purchasing.requests", "partners.directory"],
  "purchasing.goods_receipts": ["purchasing.orders", "inventory.stock_ledger"],
  "purchasing.supplier_invoices": ["purchasing.goods_receipts"],
  "purchasing.debit_notes": ["purchasing.supplier_invoices"],
  "purchasing.payments": ["treasury.accounts"],
  "purchasing.three_way_matching": ["purchasing.supplier_invoices"],
  "purchasing.landed_costs": ["purchasing.goods_receipts"],
  // PHASE-038 sourcing keys (migration 0051 §10 — business + enterprise,
  // the tier-4 precedent): the negotiation loop rides the purchasing
  // chain; scorecards read the receiving/invoicing truth; the portal
  // shares the RFQ substrate (P-05 → 060).
  "purchasing.rfqs": ["purchasing.orders"],
  "purchasing.blanket_orders": ["purchasing.orders"],
  "purchasing.supplier_scorecards": ["purchasing.goods_receipts"],
  "purchasing.capex_requests": ["purchasing.requests"],
  "purchasing.supplier_portal": ["purchasing.rfqs"],
  // PHASE-039 returns & collections keys (migration 0056 §10 — business
  // + enterprise, the tier-4 precedent): the RMA workflow rides the
  // sales-invoice chain; warranties ride the returns substrate; the
  // dunning engine rides receivables aging; the supplier mirror (R-03,
  // v3.2/CR-50) rides the purchasing chain.
  "sales.rma": ["sales.invoices"],
  "sales.warranties": ["sales.rma"],
  "sales.dunning": ["sales.receivables_aging"],
  "purchasing.rma": ["purchasing.goods_receipts"],
  // PHASE-040 data onboarding & migration toolkit keys (migration 0060 §8):
  // platform.data_migration — the seven-kind import engine + mapping
  // wizard + adapters (business + enterprise, the 0051 tier-4 precedent);
  // platform.demo_data — the one-click demo loader + sandbox tenants (ALL
  // plans, the recorded trial-enablement decision). Both are leaf keys
  // (no dependency edges — they ride the modules they write into).
  "platform.data_migration": [],
  "platform.demo_data": [],
  // PHASE-041 communications hub keys (migration 0064 §10):
  // communication.templates + communication.outbound → ALL plans (base
  // messaging over the SANDBOX default provider — BR-067); the provider
  // tiers (whatsapp/sms/email_providers) and calendar_integration →
  // business + enterprise (the 0051 tier-4 precedent). The outbound
  // pipeline renders from the template substrate; every real provider
  // rides the outbound ledger.
  "communication.templates": [],
  "communication.outbound": ["communication.templates"],
  "communication.whatsapp": ["communication.outbound"],
  "communication.sms": ["communication.outbound"],
  "communication.email_providers": ["communication.outbound"],
  "communication.calendar_integration": [],
  // treasury
  "treasury.accounts": ["accounting.chart_of_accounts"],
  "treasury.receipts_disbursements": ["treasury.accounts"],
  "treasury.petty_cash": ["treasury.accounts"],
  "treasury.cash_transfers": ["treasury.accounts"],
  "treasury.expenses": ["treasury.accounts", "platform.files"],
  "treasury.expense_categories": ["treasury.expenses"],
  "treasury.cashier_shifts": ["treasury.accounts"],
  "treasury.bank_reconciliation": ["treasury.accounts"],
  // PHASE-023 intake (migration 0035): the parked-lines manual-mapping aid —
  // raw cells verbatim, amounts never guessed.
  "treasury.bank_statement_parking": ["treasury.bank_reconciliation"],
  "treasury.cheques": ["treasury.receipts_disbursements"],
  // tax
  "tax.engine": ["accounting.journal_entries"],
  "tax.codes": ["tax.engine"],
  "tax.registrations": ["tax.engine"],
  "tax.jurisdiction_packs": [],
  "tax.vat_return": ["tax.engine", "accounting.general_ledger"],
  "tax.einvoicing_framework": ["tax.engine", "sales.invoices"],
  "tax.einvoicing_zatca": ["tax.einvoicing_framework"],
  "tax.einvoicing_eta": ["tax.einvoicing_framework"],
  // PHASE-054 (W-73 — T-09, dated 2026-12-03 — THE HONEST CATCH): the six
  // compliance-pack flags the 0152 plan grants (business + enterprise)
  // landed WITHOUT this closed-catalog registration — the BR-040 closure
  // reports unknown keys as missing themselves, so every business-plan
  // tenant's merged validation failed from W-67 until the W-73 battery's
  // import-toolkit arm caught it. Registered NOW with the closure-safe
  // honest edges (every dependency inside BOTH plans' seed sets: the
  // einvoicing_framework edge is impossible — business does not carry it;
  // the per-tenant ZATCA/ETA e-invoicing entitlements stay composable,
  // and the Phase-2 flag's own CSID-enrollment gate is a runtime state,
  // never a catalog edge — the phase doc §4's own letter).
  "tax.corporate": ["tax.engine"],
  "tax.withholding": ["tax.engine"],
  "tax.calendar": ["tax.engine"],
  "tax.audit_file": ["tax.engine", "accounting.general_ledger"],
  "tax.zatca_phase2": ["tax.engine"],
  "tax.eta": ["tax.engine"],
  // PHASE-055 (W-82 — T-01, dated 2026-12-05): the four API-platform
  // flags registered IN THE SAME INCREMENT as the 0158 plan grants (the
  // W-73 honest-catch lesson — the BR-040 closure reports unknown keys
  // as missing themselves; the registration never lags the grants).
  // The closure-safe honest edges: keys is the base (a key-authenticated
  // surface needs keys); public + bi_feeds ride the key-authenticated
  // plane (their dependency edge); webhooks is the session-plane
  // managed engine (no key dependency — the console manages it).
  // Per the doc §4's own letter, platform.api.public lands on the
  // ENTERPRISE plan row only (the 0158 grants block's own dated note).
  "platform.api.keys": [],
  "platform.api.public": ["platform.api.keys"],
  "platform.api.webhooks": [],
  "platform.api.bi_feeds": ["platform.api.keys"],
  // PHASE-056 (W-97 — migration 0169, the same-increment registration):
  // the payments & commerce flags (D-04 — business+enterprise per the
  // plan grants; the doc §4's "template-composable" letter recorded:
  // composable into industry templates, no manifest enablement this
  // wave). The closure-safe honest edges: payment_links rides the
  // sales-invoice substrate; bnpl rides payment_links (the BNPL capture
  // is a payment-link face); the commerce connectors implement the
  // PHASE-023 staging import surface (sales.commerce_channels — its
  // foundation); marketplaces ride the same staging pipeline
  // (integrations.commerce); carriers attach to invoices
  // (sales.invoices); bank_feeds land in the standing treasury
  // reconciliation (always-on core — no flag edge).
  "billing.payment_links": ["sales.invoices"],
  "billing.bnpl": ["billing.payment_links"],
  "integrations.commerce": ["sales.commerce_channels"],
  "integrations.carriers": ["sales.invoices"],
  "integrations.marketplaces": ["integrations.commerce"],
  "integrations.bank_feeds": [],
  // PHASE-057 (W-117 — T-02, CR-27; migration 0179 §2, the 0169 six-flag
  // pack precedent): the BI self-service flag — the governed-dataset
  // builder, the dashboards, the schedules (the F-7 closure), the alerts,
  // the KPI engine, the shares. Honest edges: the datasets are code-level
  // (the registry ships with the platform — no dependency on another
  // feature flag); the scheduled delivery's CHANNELS ride the 041 hub's
  // own surfaces, never a feature edge here.
  "analytics.self_service": [],
  // PHASE-058 (W-133 — T-01, CR-28; the 0187-seeded pair, D-19 of the
  // master plan): the enterprise identity & governance pair. Honest
  // edges: identity.enterprise_sso (the SSO login paths + the SCIM
  // provisioning plane + the LDAP bridge) depends on the platform's own
  // users-roles substrate (platform.users_roles is a settings-plane
  // registration, never a feature flag — identity.mfa_policy's own
  // precedent); governance.suite (the DSR register · the consent
  // suppression · the retention automation · the internal audit · the
  // risk register · the fraud engine · the SoD matrix · the
  // e-signature · the three v3.1/CR-46 registers) rides the 041
  // channel hub's own surfaces for the renewal/alert dispatch — never
  // a feature edge here (the channel-declaration law's own class).
  "identity.enterprise_sso": [],
  "governance.suite": [],
  // PHASE-059 (CR-29, W-153): the ops console extensions (the backup/
  // export/quota/jobs/sandbox/finops/archival management surfaces) ride
  // the platform's own users-roles + notifications substrate — never a
  // feature edge here; the public trust surfaces (status/support/kb)
  // are UNGATED public routes, and the sandbox behavior is the 0060
  // tenant-kind plane (never a feature key — the phase doc §4's own
  // letter).
  "platform.ops_console": [],
  // reporting
  "reporting.engine": ["accounting.general_ledger"],
  "reporting.financial_statements": ["reporting.engine"],
  "reporting.operational_reports": ["reporting.engine"],
  "reporting.print_templates": ["reporting.engine"],
  "reporting.exports": ["reporting.engine"],
  "reporting.dashboards": ["reporting.engine"],
  "reporting.scheduled_reports": ["reporting.exports", "platform.notifications"],
  // crm
  "crm.leads": ["partners.directory"],
  "crm.tasks_activities": ["crm.leads"],
  "crm.service_contracts": ["partners.directory"],
  "crm.recurring_billing": ["crm.service_contracts", "sales.invoices"],
  "crm.service_orders": ["crm.service_contracts", "inventory.stock_ledger"],
  // manufacturing
  "manufacturing.bom": ["items.item_master"],
  "manufacturing.production_orders": ["manufacturing.bom", "inventory.stock_ledger"],
  "manufacturing.wip": ["manufacturing.production_orders"],
  "manufacturing.costing": ["manufacturing.wip"],
  "manufacturing.scrap": ["manufacturing.production_orders"],
  "manufacturing.batch_genealogy": ["manufacturing.production_orders", "inventory.batch_tracking"],
  "manufacturing.qc": ["manufacturing.production_orders"],
  // PHASE-042 (0066 plan grants + the food_manufacturing manifest intake —
  // FEATURE_CATALOG §25 protocol): the manufacturing-execution set. Work
  // centers are pure master data (leaf); routings are per item and their
  // operations reference work centers; the shop floor executes routing
  // operations at work centers; rework references parent production
  // orders; downtime is per work center; the standard-cost layer's roll-up
  // consumes BOMs + routings.
  "manufacturing.work_centers": [],
  "manufacturing.routing": ["items.item_master", "manufacturing.work_centers"],
  "manufacturing.shopfloor": ["manufacturing.routing", "manufacturing.work_centers"],
  "manufacturing.rework": ["manufacturing.production_orders"],
  "manufacturing.downtime": ["manufacturing.work_centers"],
  "manufacturing.standard_costs": ["manufacturing.bom", "manufacturing.routing"],
  // PHASE-043 (0078 plan grants — FEATURE_CATALOG §25 protocol, the 042
  // intake precedent): the planning set. The MRP engine explodes BOMs,
  // reads bin-level availability through the WMS surfaces, and its BOR
  // rough-cut check reads work-center capacities; MPS is demand input to
  // the engine; the planning policies feed the engine's lot-sizing +
  // fences. Without these rows the CLOSED catalog reports every granted
  // planning key as missing itself in every BR-040 closure check (the
  // T-19 gate catch — the 0078 §2 grants ran ahead of this intake).
  "manufacturing.mrp": ["manufacturing.work_centers", "manufacturing.bom", "inventory.wms"],
  "manufacturing.mps": ["manufacturing.mrp"],
  "manufacturing.planning": ["manufacturing.mrp"],
  // distribution
  "distribution.routes": ["partners.directory", "sales.reps"],
  "distribution.van_stock": ["inventory.multi_warehouse", "inventory.stock_transfers"],
  "distribution.settlements": ["distribution.van_stock", "sales.invoices", "sales.receipts"],
  "distribution.customer_tiers": ["partners.directory"],
  "distribution.free_goods": ["sales.discount_management"],
  // pos
  "pos.terminals": ["platform.branches"],
  "pos.sales": ["sales.invoices", "items.barcodes"],
  "pos.shifts": ["treasury.cashier_shifts"],
  "pos.receipts": ["pos.sales", "reporting.print_templates"],
  "pos.barcode_scanning": ["items.barcodes"],
  "pos.offline_queue": ["pos.sales", "pos.shifts"],
  // PHASE-016 T1 intake (FEATURE_CATALOG §25 protocol — the §3 pending set
  // registered with full rows + plan grants + permission seeds at 0024):
  "pos.table_service": ["pos.sales"],
  "pos.kitchen_display": ["pos.table_service"],
  // offline
  "offline.sync_protocol": ["platform.users_roles"],
  "offline.device_management": ["offline.sync_protocol"],
  "offline.desktop_app": ["offline.sync_protocol"],
  "offline.android_app": ["offline.sync_protocol", "distribution.van_stock"],
  "offline.mobile_accounts": ["partners.personal_accounts", "offline.android_app"],
  // industry
  "industry.template_engine": ["platform.onboarding"],
  "industry.template_switching": ["industry.template_engine"],
  "industry.terminology": ["industry.template_engine"],
  "industry.addons": ["industry.template_engine"],
  // fixed assets
  "fixed_assets.register": ["accounting.chart_of_accounts"],
  "fixed_assets.categories": ["fixed_assets.register"],
  "fixed_assets.acquisition": ["fixed_assets.categories"],
  "fixed_assets.depreciation": ["fixed_assets.acquisition", "accounting.fiscal_calendar"],
  "fixed_assets.revaluation": ["fixed_assets.acquisition"],
  "fixed_assets.disposal": ["fixed_assets.depreciation"],
  "fixed_assets.reports": ["fixed_assets.depreciation"],
  // notes
  "notes.received": ["treasury.receipts_disbursements", "sales.invoices"],
  "notes.issued": ["treasury.receipts_disbursements", "purchasing.supplier_invoices"],
  "notes.pdc_calendar": ["notes.received", "notes.issued"],
  "notes.endorsement": ["notes.received"],
  "notes.dishonor": ["notes.received"],
  "notes.discounting": ["notes.received"],
  "notes.reports": ["notes.pdc_calendar"],
  // installments
  "installments.plans": ["sales.invoices", "partners.credit_terms"],
  "installments.schedules": ["installments.plans"],
  "installments.collections": ["installments.schedules", "sales.receipts"],
  "installments.late_fees": ["installments.schedules"],
  "installments.reports": ["installments.schedules"],
  // budgeting
  "budgeting.budgets": ["accounting.fiscal_calendar", "accounting.chart_of_accounts"],
  "budgeting.cost_center_budgets": ["budgeting.budgets", "accounting.cost_centers"],
  "budgeting.project_budgets": ["budgeting.budgets", "accounting.projects"],
  "budgeting.approvals": ["budgeting.budgets"],
  "budgeting.controls": ["budgeting.approvals"],
  "budgeting.reports": ["budgeting.budgets", "reporting.engine"],
  // payroll
  "payroll.employees": ["platform.branches"],
  "payroll.salary_structures": ["payroll.employees"],
  "payroll.runs": ["payroll.salary_structures", "accounting.fiscal_calendar"],
  "payroll.approvals": ["payroll.runs"],
  "payroll.loans": ["payroll.employees", "payroll.runs"],
  "payroll.eos_provision": ["payroll.employees", "payroll.runs"],
  "payroll.cost_allocation": ["payroll.runs", "accounting.cost_centers"],
  "payroll.reports": ["payroll.runs"],
  // PHASE-046 (Blueprint v3.0 · CR-16): the compliance cluster — the
  // statutory row-sets (profiles + PIT brackets + the remittance export)
  // and the EOSB automation (tiers + calculations + the true-up). Both
  // sit on the 029 substrate: statutory rides the runs, EOSB rides the
  // eos_provision mechanism it true-ups.
  "payroll.statutory": ["payroll.runs"],
  "payroll.eosb": ["payroll.eos_provision"],
  // PHASE-045 (CR-15 — the HR operational core): the attendance, leave,
  // and shifts surfaces ride the payroll employees substrate (HR-13's
  // bridge links the user; the feeds land as 046's variable lines).
  "hr.attendance": ["payroll.employees"],
  "hr.leave": ["payroll.employees"],
  "hr.shifts": ["payroll.employees"],
  // PHASE-047 (CR-17 — the HR growth talent layer): the four feature
  // flags ride the SAME employees substrate as the 045 operational core
  // (the plan's D-01 — the talent layer attaches to the frozen employees
  // substrate, never rewrites it; the flags gate the capability while the
  // twelve permission keys ride roles, matrix §3.25).
  "hr.performance": ["payroll.employees"],
  "hr.recruitment": ["payroll.employees"],
  "hr.training": ["payroll.employees"],
  "hr.org": ["payroll.employees"],
  // PHASE-048 (CR-18 — Projects & Contracting, the W-8 foundation wave,
  // 2026-11-20): the three feature flags ride the EXISTING delivered
  // substrates (the plan's D-16 — template-composable units; the fourteen
  // permission keys are the separate authorization surface, matrix §3.26):
  // the WBS plane on the 019 projects dimension (accounting.projects),
  // the contracting plane additionally on sales invoices (G-57's billing
  // target), and the field-service plane on the 019 service orders.
  "projects.wbs": ["accounting.projects"],
  "projects.contracting": ["accounting.projects", "sales.invoices"],
  "projects.fieldservice": ["crm.service_orders"],
  // PHASE-049 (CR-19, extended by v3.2/CR-50 — CMMS Asset Maintenance,
  // the W-16 foundation wave, 2026-11-21): the two feature flags ride
  // the EXISTING 044 fixed-assets substrate (the plan's D-01 — the
  // register is extended, never replaced; the ten permission keys are
  // the separate authorization surface, matrix §3.27): the maintenance
  // plane (work orders, plans, meters, spares, tags) and the transfer
  // plane both stand on the asset register; branches and the posting
  // engine are platform baseline.
  "assets.maintenance": ["fixed_assets.register"],
  "assets.transfer": ["fixed_assets.register"],
  // PHASE-050 (CR-20 — QMS, Quality Management System, the W-24
  // foundation wave, 2026-11-22): the TWO FEATURE FLAGS ride the
  // EXISTING delivered baseline (the approved master plan's D-04 — the
  // binding shape: `quality` the WHOLE-MODULE composable unit +
  // `quality.spc` the SPC plane's own unit; the ten permission keys are
  // the separate authorization surface, matrix §3.28). The quality
  // plane stands on the item master (the specifications are per item —
  // D-02's own substrate law; the NCR/CAPA/complaint/calibration/
  // recall surfaces reference items, batches, partners, assets and
  // inspections through documented contracts, never parallel sources);
  // the SPC plane stands on the quality module itself (D-12: the
  // measurements draw from the specifications' parameters — no
  // parallel parameter source).
  "quality": ["items.item_master"],
  "quality.spc": ["quality"],
  // PHASE-051 (CR-21 — Foreign Trade & Logistics, the W-33 foundation
  // wave, 2026-11-24): the THREE FEATURE FLAGS ride the EXISTING
  // delivered baseline (the approved master plan's D-04 — the binding
  // shape: `trade` the WHOLE-MODULE composable unit + `trade.lc` the
  // LC plane's own unit + `trade.customs` the customs plane's own
  // unit; the ten permission keys are the separate authorization
  // surface, matrix §3.29). The trade plane stands on the purchasing
  // module's own landed-costs discipline (the declared FX baseline —
  // D-06/D-21: the customs duties flow into the EXISTING allocation,
  // the LC/collection amounts ride the EXISTING FX discipline, the LC
  // fees the EXISTING financial-charges discipline — zero new
  // machinery); the LC and customs planes stand on the trade module
  // itself (the module's own composable units).
  "trade": ["purchasing.landed_costs"],
  "trade.lc": ["trade"],
  "trade.customs": ["trade"],
  // PHASE-052 (CR-22 — Workflow & Approvals Engine, the W-43 foundation
  // wave, 2026-11-27 — the owner's approval dispatch §1a): the FIVE
  // FEATURE FLAGS ride the EXISTING delivered baseline (the approved
  // master plan's D-04 — the owner's ruling (ب): the tenant namespace,
  // workflow.*, never platform.workflow.* — the 0060 law; the nine
  // permission keys are the separate authorization surface, matrix
  // §3.30). workflow.engine (the runtime engine + the bridge — the
  // base unit) stands on platform.branches (the payroll.employees
  // precedent verbatim: the assignee resolution and the delegation
  // windows ride the branch/user substrate, never a new substrate);
  // the four planes compose the engine (the trade.lc-on-trade
  // pattern). NO industry-template enablements — the engine is a
  // HORIZONTAL capability, plan-gated never template-gated (D-04).
  "workflow.engine": ["platform.branches"],
  "workflow.definitions": ["workflow.engine"],
  "workflow.delegation": ["workflow.engine"],
  "workflow.escalation": ["workflow.engine"],
  "workflow.tasks": ["workflow.engine"],
  // PHASE-053 (W-52 — the owner's approval dispatch §1a ruling (ب),
  // 2026-11-30): the TWELVE depth flags — the doc §4's eight + the
  // four the v3.1/CR-46 + v3.2/CR-50 scope additions carry (the F1
  // dated correction: the plan's original ic-trade hyphen refused by
  // the entitlements key-shape floor — renamed ic_trade at every
  // site). The dependency edges keep every chain inside the
  // business+enterprise grants (the flags land on both plans at 0142
  // — the 0130 pattern); NO industry-template enablements — the
  // depth pack is a HORIZONTAL capability, plan-gated never
  // template-gated (D-04). dimensions stamps the journal lines
  // (journal_entries); revaluation rides the multi-currency core;
  // netting applies the AR/AP subledgers (general_ledger);
  // intercompany posts per-tenant journals; dualbook tags the
  // adjusting entries; ic_trade composes intercompany with the
  // order surfaces; the treasury registers stand on the accounts
  // substrate (travel on the expense-claim machinery, cards on the
  // bank-reconciliation statement import).
  "accounting.dimensions": ["accounting.journal_entries"],
  "accounting.revaluation": ["accounting.multi_currency"],
  "accounting.netting": ["accounting.general_ledger"],
  "accounting.intercompany": ["accounting.journal_entries"],
  "accounting.dualbook": ["accounting.journal_entries"],
  "accounting.ic_trade": ["accounting.intercompany", "sales.orders", "purchasing.orders"],
  "treasury.forecasts": ["treasury.accounts"],
  "treasury.position": ["treasury.accounts"],
  "treasury.guarantees": ["treasury.accounts"],
  "treasury.vaults": ["treasury.accounts"],
  "treasury.travel": ["treasury.expenses"],
  "treasury.cards": ["treasury.bank_reconciliation"],
  // consolidation
  "consolidation.groups": ["accounting.multi_currency", "accounting.fiscal_calendar"],
  "consolidation.eliminations": ["consolidation.groups"],
  "consolidation.runs": ["consolidation.groups", "consolidation.eliminations"],
  "consolidation.fx_translation": ["consolidation.runs", "accounting.multi_currency"],
  "consolidation.reports": ["consolidation.runs", "reporting.financial_statements"],
});

export const FEATURE_KEYS: readonly string[] = Object.keys(FEATURE_DEPS);

/**
 * Feature keys pending FEATURE_CATALOG intake (CAPABILITY_MATRIX §3 — the
 * declared intake set). The industry templates require them and PHASE-016
 * registers them through the §5 maintenance protocol; until then no
 * entitlement is grantable and the owning template capability is
 * PHASE-GATED: resolution keeps the navigation item visible but marked
 * `phase_gated: "PHASE-016"` (CONFIGURATION_ENGINE L9; PHASE-015 §2 item 8)
 * instead of hiding it — the tenant sees "coming with PHASE-016" and trades
 * in back-office mode.
 */
/**
 * PHASE-016 shipped the §3 pending intake set — `pos.table_service` and
 * `pos.kitchen_display` are full catalog keys now (registered through the
 * §25 protocol at migration 0024 + the docs table). The set stays empty
 * until the next intake (the mechanism is the PHASE-015 contribution).
 */
export const PHASE_GATED_INTAKE_KEYS: readonly string[] = Object.freeze([]);

/** The roadmap phase the intake keys unlock (CAPABILITY_MATRIX §3 target). */
export const INTAKE_TARGET_PHASE = "PHASE-016";

/** Is `key` one of the pending intake keys (phase-gated until PHASE-016)? */
export function isPhaseGatedIntakeKey(key: string): boolean {
  return PHASE_GATED_INTAKE_KEYS.includes(key);
}

/** Is `key` a known catalog feature key? */
export function isKnownFeatureKey(key: string): boolean {
  return Object.prototype.hasOwnProperty.call(FEATURE_DEPS, key);
}

/**
 * BR-040 dependency-closure validation: activating `key` requires every
 * transitive dependency to be present in the candidate active set. Returns
 * the specific missing keys (empty = the activation is satisfiable).
 * Unknown keys are reported as missing themselves — the catalog is closed.
 */
export function missingClosure(
  key: string,
  activeKeys: ReadonlySet<string>,
): readonly string[] {
  const missing = new Set<string>();
  const visited = new Set<string>();
  const queue = [key];
  if (!isKnownFeatureKey(key)) {
    return [key];
  }
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) {
      continue;
    }
    visited.add(current);
    const deps = FEATURE_DEPS[current] ?? [];
    for (const dep of deps) {
      if (!isKnownFeatureKey(dep)) {
        missing.add(dep); // catalog drift: edge references an unknown key
        continue;
      }
      if (!activeKeys.has(dep) && dep !== key) {
        missing.add(dep);
      }
      queue.push(dep);
    }
  }
  return [...missing].sort();
}

/**
 * Whole-set closure check (plan materialization shape): every key's
 * dependencies must be inside the set itself. Returns the keys that
 * fail with their missing dependencies.
 */
export function closureViolations(
  keys: readonly string[],
): ReadonlyArray<{ featureKey: string; missing: readonly string[] }> {
  const set = new Set(keys);
  const violations: { featureKey: string; missing: readonly string[] }[] = [];
  for (const key of keys) {
    const missing = missingClosure(key, set);
    if (missing.length > 0) {
      violations.push({ featureKey: key, missing });
    }
  }
  return violations;
}
