import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Migration manifest (MIGRATION_STRATEGY §1): the ordered `NNNN_description`
 * tags mirror `apps/api/migrations/meta/_journal.json` and the SQL files on
 * disk. `/health/ready` compares `erp.schema_version()` (upserted by every
 * migration) against this list; a stale build against a newer schema fails
 * readiness. The unit test `migrations.spec.ts` asserts manifest ↔ journal ↔
 * files never drift.
 *
 * Convention: every `NNNN_*.sql` must upsert
 * `INSERT INTO erp._schema_state (key, value) VALUES ('schema_version', N)`
 * with its own number — enforced by the same unit test.
 */
export const MIGRATIONS: readonly string[] = [
  "0001_core_infra",
  "0002_rls_macro",
  "0003_identity_core",
  "0004_permissions_seed",
  "0005_system_role_templates_seed",
  "0006_tenancy_provisioning",
  "0007_accounts_schema",
  "0008_platform_seeds",
  "0009_partners_items",
  "0010_accounting_core",
  "0011_journal_tables",
  "0012_treasury",
  "0013_tax",
  "0014_inventory_core",
  "0015_inventory_tracking",
  "0016_purchasing_core",
  "0017_purchasing_ap",
  "0018_sales_core",
  "0019_sales_ar",
  "0020_reporting_core",
  "0021_subscriptions_billing",
  "0022_industry_configuration",
  "0023_notifications_categories",
  "0024_pos_core",
  "0025_automotive_distribution",
  "0026_manufacturing",
  "0027_crm_projects",
  // PHASE-019 T48 (the recorded deviation — agent-ctx/T48-7-service-orders.md):
  // 0027 missed the stock_reservations.holder_type widening for
  // SERVICE_ORDER holders (0025 gave JOB_CARD its counterpart in the same
  // migration that created job_cards); this re-issues the CHECK with
  // 'SERVICE_ORDER' added. Additive only — see 0028_crm_service_order_holder.sql.
  "0028_crm_service_order_holder",
  // PHASE-020 (MASTER-PLAN §3): the offline synchronization foundation —
  // tombstones + inbox_commands (tenant-owned, RLS), device_refresh_tokens
  // (the sessions pattern), the devices registry widening, the
  // sales_invoices owner-device stamp, the sync permission re-assertions
  // and the offline.* plan grants. See 0029_sync_foundation.sql.
  "0029_sync_foundation",
  // PHASE-020 T5 (the substrate fix, agent-ctx/T-P20-2a-pull.md): 0024
  // granted erp_app INSERT on change_log but missed USAGE on its bigserial
  // sequence change_log_seq_seq — the feed writers could never append as
  // erp_app. Additive grant only. See 0030_sync_change_log_sequence_grant.sql.
  "0030_sync_change_log_sequence_grant",
  // PHASE-020 T9 (SYNC_PROTOCOL §6.2 aggregate snapshots): the sync
  // update_draft handler replaces DRAFT invoice lines wholesale
  // (DELETE + re-INSERT); 0018 never granted DELETE (online drafts are
  // append-only). DRAFT-only by handler discipline + OWNER_DEVICE_WINS
  // single-writer. See 0031_sync_draft_line_replace.sql.
  "0031_sync_draft_line_replace",
  // PHASE-021 DR-P21-01 (MASTER-PLAN §1 item 2): devices.device_key_hash
  // relaxed to nullable — the one-time enrollment proof's "consumed" state
  // is NULL (POST /api/v1/devices/:id/enroll clears it on success).
  // Backward compatible: every existing writer still provides a hash.
  // See 0032_device_enrollment_one_time.sql.
  "0032_device_enrollment_one_time",
  // PHASE-022 DR-P22-05a (MASTER-PLAN §1 item 5): devices.linked_partner_id —
  // the personal-account device's linked partner, the server-side partner
  // scope for the personal pull feeds (LOCAL_DATABASE §1.1 rule 2). Nullable
  // plain uuid (devices stays service-mediated — no cross-plane FK); NULL =
  // no linkage → the personal pull serves an empty partner scope (fail
  // closed). No business-schema change. See 0033_mobile_feeds.sql.
  "0033_mobile_feeds",
  // PHASE-022 DR-P22-07a (MASTER-PLAN §1 item 7): the FCM skeleton's
  // device-token opt-in store — the dedicated service-mediated table (the
  // 0029 device_refresh_tokens pattern; devices has no natural JSON column
  // for push tokens). opted_in defaults FALSE (explicit opt-in, default OFF);
  // one active row per device (uq device_id), a token never belongs to two
  // devices (uq token); revocation clears the rows. No business-schema change
  // (the DR-P22-05a reading). See 0034_device_push_tokens.sql.
  "0034_device_push_tokens",
  // PHASE-023 (external integrations): the operational e-invoicing registry
  // expansion (submissions × adapter 1:N, attempts/backoff, sealed
  // payload/response artifacts, retry sweep), the S-10 certificate store +
  // append-only usage audit (secret-store PATH only — key material lives in
  // the files module), per-tenant adapter rollout flags (default OFF), the
  // bank-statement parked lines + seeded format registry, the commerce
  // channel staging tables (natural-key upsert, server-decision conflicts),
  // and the billing payout batches (T6 reconciliation substrate). See
  // 0035_external_integrations.sql.
  "0035_external_integrations",
  // PHASE-024: 0036_security_hardening.sql (MFA policy substrate + the
  // offboarding purge path + audit-review indexes — T4/T8/T11).
  "0036_security_hardening",
  // PHASE-026: 0037_fixed_assets.sql (the fixed_assets module per DR-002
  // option A: asset_categories/assets/depreciation_runs/depreciation_lines 🔒/
  // asset_disposals/asset_revaluations + the six v2.0 CoA purposes + 13
  // permission seeds + plan/role grants + the RC-10 reconciliation kind).
  "0037_fixed_assets",
  // PHASE-027: 0038_notes_installments.sql (the notes & installments modules
  // per DR-003/ED-03 option A: notes/note_events 🔒/installment_plans/
  // installment_lines + the treasury_allocations note_id widening (the
  // settle/restore substrate) + the four v2.0 CoA purposes (1160/2150/4920/
  // 5260) + the notes.notes.return seed (0004/0005 in-phase edits) + the 12
  // feature-key plan grants + the RC-11 'NOTES' kind + the notification
  // category widening).
  "0038_notes_installments",
  // PHASE-032: 0039_education_template.sql (the education commercial shell
  // per ED-08 — configuration only: the industry_templates registry seed
  // converging the 0008 index row to the full v1.0.0 industry.education
  // manifest, the §J ar.aging report-key reconciliation; NO new tables,
  // modules, feature keys, or permission keys — the installments/notes plan
  // grants landed with 0038 already).
  "0039_education_template",
  // PHASE-033: 0040_agriculture_template.sql (the agriculture commercial
  // shell per ED-09 — configuration only: the industry_templates registry
  // seed converging the 0008 index row to the full v1.0.0
  // industry.agriculture manifest, the §J inventory.valuation report-key
  // reconciliation; NO new tables, modules, feature keys, or permission
  // keys — every required key was already granted by 0008/0026/0027, the
  // first shipped template whose REQUIRED chain needs no plan grants).
  "0040_agriculture_template",
  // PHASE-034: 0041_consolidation.sql (the consolidation module per ADR-0018
  // / DR-006 option A: consolidation_groups/group_entities/elimination_
  // entries/consolidation_runs + the consolidation_run_status §9 enum +
  // the CONSOLIDATION_ADJUSTMENT CoA template account 3220 + the 5 §3.15
  // permission seeds + the 5 feature-key plan grants + THE platform-plane
  // reader — role erp_consolidation_reader NOLOGIN BYPASSRLS, SELECT-only
  // grants on the member GL read models, and the one SECURITY DEFINER
  // reader function erp.consolidation_read_member_gl (BR-056 re-verified
  // in-function; zero cross-tenant writes at the grant level)).
  "0041_consolidation",
  // ── RESTORED LINEAGE (the pre-reset phases 028–031, recovered from
  // ERP_PLATFORM_PHASE031.zip and merged post-034): their migrations keep
  // their CONTENT byte-faithful but are renumbered to APPEND after the
  // live 0039–0041 set (application order, not phase order — every
  // migration is additive and cross-independent; on a fresh database the
  // 0001→0046 chain converges to the same end state either way). The
  // original lineage numbering was 0039_budgeting/0040_payroll/
  // 0041_industry_wholesale_electronics/0042_healthcare_claim_ref/
  // 0043_industry_healthcare → restored as 0042–0046; schema_version
  // numbers inside each file shifted accordingly (39→42, 40→43, 41→44,
  // 42→45, 43→46). ──
  // PHASE-028: 0042_budgeting.sql (the budgeting module per DR-004/ED-04
  // option A: budgets + budget_lines — versioned budgets by fiscal year &
  // scope with the BR-050 partial unique (one ACTIVE per tenant/year/scope)
  // + period-level amounts over account/cost-center/project/branch
  // dimensions; NOT ledger documents — zero journal rules, zero goldens,
  // zero CoA purposes) + the notifications category widening ('budgeting')
  // + the six §22 feature-key plan grants. §3.13 permissions pre-seeded in
  // 0004/0005 (docs-as-contract — nothing to add, drift stays 245=245).
  "0042_budgeting",
  // PHASE-029: 0043_payroll.sql (the payroll module per DR-005/ED-05,
  // financial scope only: employees (PII-restricted) + salary_structures
  // + salary_components (BR-052 versioning) + payroll_runs/run_lines 🔒
  // (INV-025 row-level totals law, one G-29 journal per run, BR-053
  // engine-only payroll accounts) + employee_loans/lines (BR-054 cap) +
  // the six CoA template purposes (2170/2180/2190/5270/5280/5295 — the
  // loan control account deliberately NOT a purpose) + the cash_movements
  // source widening ('payroll_payout', 'employee_loan' — additive) + the
  // notifications category widening ('payroll') + the eight §22
  // feature-key plan grants. §3.14 permissions pre-seeded in 0004/0005
  // with the payroll_officer role template (drift stays 245=245).
  "0043_payroll",
  // PHASE-030: 0044_industry_wholesale_electronics.sql (the first two
  // Blueprint v2.0 stage-10 industry templates per ED-06 — DATA-ONLY:
  // industry.wholesale + industry.electronics registry rows at v1.0.0,
  // the report pins reconciled to the live keys ar.aging /
  // inventory.valuation; zero new tables/columns/enums/journals/
  // permissions/plan-grants — INV-022: templates are configuration,
  // never a fork; every REQUIRED key was granted by earlier migrations
  // (notes by 0038, POS by 0024, crm.service_orders by 0027), and the
  // typed workflow-policy keys register in the code-owned POLICY_REGISTRY).
  "0044_industry_wholesale_electronics",
  // PHASE-031: 0045_healthcare_claim_ref.sql (the Healthcare Commercial
  // Shell's SINGLE schema change per ED-07 — the additive nullable
  // sales_invoices.claim_ref varchar(64), the external insurer claim
  // reference: non-null = a claim (insured) invoice billed to the
  // insurance-company partner, NULL = self-pay; plus the optional partial
  // (tenant_id, claim_ref) grouping index. No backfill, no default, RLS
  // untouched — ADR-0006 (never an official document number) + INV-022
  // (metadata that never enters a journal line)).
  "0045_healthcare_claim_ref",
  // PHASE-031: 0046_industry_healthcare.sql (the industry.healthcare
  // v1.0.0 registry seed — DATA-ONLY per the 0044 convention: the manifest
  // transcribed VERBATIM with the partners.ar_aging pin reconciled to the
  // live ar.aging key (inventory.expiry_list / notes.aging /
  // notes.maturity-calendar resolve verbatim); every REQUIRED key granted by
  // earlier migrations so the engine classifies everything LIVE, including
  // the shell's own insurance_claim_billing capability at
  // available_from_phase PHASE-031; the six typed workflow-policy keys
  // register in the code-owned POLICY_REGISTRY — zero new tables/columns/
  // enums/journals/permissions/plan-grants, INV-022).
  "0046_industry_healthcare",
  // DELIVERY COMPLETION (post-034 audit): 0047_industry_rental_logistics.sql
  // (the thirteenth — final — industry template, closing the 13-activity
  // INDUSTRY_CATALOG the blueprint documents): DATA-ONLY per the 0044/0046
  // convention — industry.rental_logistics registry row at v1.0.0, the
  // 0008 phase-019 stub converging to the full manifest; the report pins
  // reconciled to the LIVE keys inventory.serial-tracking /
  // distribution.route_visit_compliance / services.contract_revenue_schedule
  // / ar.aging; the capability set ≡ the CAPABILITY_MATRIX §1 RNT column
  // (strict both directions); zero new tables/columns/enums/journals/
  // permissions/plan-grants (INV-022; drift stays 245=245) — the deferred
  // crm.contract_deposits / crm.late_fees intake pair (RISK-019) stays
  // deferred, and the seven typed workflow-policy keys register in the
  // code-owned POLICY_REGISTRY.
  "0047_industry_rental_logistics",
  // PHASE-035 T-01 (Blueprint v3.0 · CR-05): 0048_items_import_export_grant
  // — the activation repair for audit EVAL-F-5 / H-18: the fully-built
  // PHASE-006 import/export surface (screen, controller, dry-run validation)
  // was granted to NO plan, so the sidebar never showed it. DATA-ONLY per the
  // 0042/0043 plan-grant block precedent: items.import_export joins business +
  // enterprise (starter keeps manual entry; BR-040 closure deps already in
  // place); zero new tables/columns/enums/journals/permission keys (INV-022;
  // drift stays 245=245); idempotent array_cat guard.
  "0048_items_import_export_grant",
  // PHASE-036 (Blueprint v3.0 · CR-06): 0049_custom_fields — the
  // extensibility core per ADR-0019 / FD-18/FD-19/FD-20 + DF-39: five
  // RLS'd tenant tables (custom_field_definitions + the TYPED value store
  // custom_field_values with the num_nonnulls one-typed-column law +
  // custom_picklists/custom_picklist_options with archive-preserving
  // history + form_layouts with the two partial uniques for default/role
  // layouts), the three §3.8 permission seeds (drift 245 → 248) + the
  // accountant read grant, and the platform.custom_fields plan grant
  // (business + enterprise — the tier-4 precedent; starter excluded).
  // NOT ledger documents — zero journal rules by construction.
  "0049_custom_fields",
  // PHASE-037 (Blueprint v3.0 · CR-07): 0050_zatca_phase1 — the ZATCA
  // Phase-1 GENERATION substrate (H-01 Phase-1 / H-02): additive NULLABLE
  // sales_invoices columns (zatca_device_id / icv / previous_invoice_hash /
  // invoice_hash / invoice_hash_version / qr_payload / classification +
  // the partial unique (tenant, device, icv) INV-027 floor + the
  // EXPLAIN-verified chain-walk index), and the RLS'd zatca_devices
  // registry (NOT_REGISTERED-only in Phase-1 — BR-061; icv_counter is the
  // chain anchor). One permission seed (tax.einvoicing.devices.manage —
  // drift 248 → 249). NOT ledger documents — the stamp rides the
  // invoice's own post transaction; zero journal rules.
  "0050_zatca_phase1",
  // PHASE-038 (Blueprint v3.0 · CR-08): 0051_rfq_quotes — the sourcing
  // negotiation loop (H-11/P-01/P-02/P-08): rfqs (open/invited, lifecycle
  // DRAFT→ISSUED→QUOTED→AWARDED→CLOSED with stamp-shape CHECKs, portal
  // invite token hashes), rfq_lines, supplier_quotes (+lines, one per
  // supplier per RFQ), and quote_comparisons (the frozen snapshot + the
  // award; ONE live per RFQ). Seven permission seeds (drift 249 → 256 —
  // matrix §3.16) + the FIVE feature-key plan grants (business +
  // enterprise — the tier-4 precedent). NOT ledger documents — awards
  // generate purchase orders, never journals.
  "0051_rfq_quotes",
  // PHASE-038: 0052_blanket_orders — the commitment instruments (P-03):
  // blanket_orders (validity window, min/max commitment, price lock, the
  // transactional released_amount accumulator) + the append-only
  // blanket_releases ledger (each release carries its generated purchase
  // order) + the additive purchase_orders.contract_id (P-06 contract
  // linkage → crm.service_contracts). Zero new permission/feature keys
  // (rides 0051's).
  "0052_blanket_orders",
  // PHASE-038: 0053_supplier_collaboration — the collaboration cluster
  // (P-04/P-12/P-13): supplier_ratings (the rolling-window scorecard),
  // approved_supplier_items (the approved-vendor-per-item gate),
  // supplier_advances (G-33 disbursement/apply tracking with the
  // tenant-mapped control account), and early_payment_discount_terms
  // (G-34 capture rides the approved terms). Zero new permission keys;
  // the G-33/G-34 journal rules register in JOURNAL_RULES §7.
  "0053_supplier_collaboration",
  // PHASE-038: 0054_capex_tenders — capex_requests (P-10/P-15: the
  // workflow with SoD + the PHASE-028 budget guard at submit —
  // ADVISORY default / ENFORCE_DRAFT per policy, the evaluation snapshot
  // persists) and tender_intakes (P-14/DF-52/DF-53: intake records ONLY
  // — no bidding-platform claims). Zero new permission/feature keys.
  "0054_capex_tenders",
  // PHASE-039: 0055_rma_warranty — the customer RMA workflow (H-12/S-14:
  // return_authorizations + lines, REQUESTED→APPROVED(SoD)→RECEIVED→
  // INSPECTED→RESTOCKED/SCRAPPED/REFUNDED, completion auto-generates the
  // credit note — G-35/G-36/G-37, BR-064) + warranty_registrations with
  // structured terms (S-15). 3 of the phase's 10 tables.
  "0055_rma_warranty",
  // PHASE-039: 0056_dunning_collections — the dunning engine (H-13/S-16:
  // dunning_policies step ladder + dunning_letters — the BR-065 monotonic
  // evidence — + collection_actions) with the late-fee rules ON the policy
  // (L1-12). CHECK widenings: notifications += 'collections','warranties';
  // cash_movements += 'return_authorization'. ALL NINE permission keys
  // (256 → 265) + ALL FOUR feature keys (sales.rma, sales.warranties,
  // sales.dunning, purchasing.rma).
  "0056_dunning_collections",
  // PHASE-039: 0057_partner_credit_risk — the L1-10 additive partner
  // columns (credit_score_class A|B|C|D + the periodic review clock) —
  // zero reshape; the review-due sweep assigns via notifications and the
  // outcome history rides audit_events.
  "0057_partner_credit_risk",
  // PHASE-039: 0058_collection_agencies — the L1-11 layer: the
  // partner-linked agency register (hashed callback tokens — the 038
  // portal pattern, erp.portal_resolve_agency_token) + collection_referrals
  // (settlement ladder; the G-39 commission posts through the engine).
  "0058_collection_agencies",
  // PHASE-039 (v3.2/R-03, decided before any 039 code): 0059_supplier_rma
  // — the supplier RMA mirror: supplier_return_authorizations + lines
  // (REQUESTED→APPROVED(SoD)→SHIPPED→CREDITED; completion auto-generates
  // the AP debit note — G-38). Completes the phase's 10 tables.
  "0059_supplier_rma",
  // PHASE-040 (Blueprint v3.0 · CR-10; scope extended by v3.1/CR-46 —
  // L1-21 export templates): 0060_import_toolkit — the data-onboarding
  // substrate: import_mappings (saved column maps, both directions),
  // the import_jobs kind widening (+7 kinds: COA,
  // ACCOUNT_OPENING_BALANCES, FIXED_ASSETS, EMPLOYEES, PRICE_LISTS,
  // CONTRACTS, BUDGETS) + mapping_id/options, the tenants SANDBOX plane
  // (kind/expires/quota/owner-email — OA-05) + demo-seed markers
  // (TB-19/20), the two configuration.* permission keys (265 → 267) and
  // the two feature plan grants (platform.data_migration business+
  // enterprise; platform.demo_data all plans). Numbering note: the phase
  // doc planned 0058 "next after 0057" — written before the v3.2/R-03
  // extension consumed 0055–0059; 0060 is the honest next slot.
  "0060_import_toolkit",
  // PHASE-040 (OA-05): 0061_sandbox_enforcement — the SANDBOX time-box
  // substrate: user_membership_options gains tenantKind + sandboxExpired
  // (computed) so login and the per-request interceptor enforce the
  // sandbox expiry from the projection they already read (the SUSPENDED
  // precedent). Zero tables; one definer function widened additively.
  "0061_sandbox_enforcement",
  // PHASE-040 (BR-066, the T-10 spec catch): 0062_import_jobs_mapping —
  // the import_jobs mapping snapshot column. The worker's re-validation
  // uses EXACTLY the mapping the preview promised (an explicit wizard map
  // without a saved row was lost; an edited saved mapping silently
  // diverged from the preview). Additive column only.
  "0062_import_jobs_mapping",
  // PHASE-040 (OA-05, the T-10/T-11 spec catch): 0063_tenant_kind_reader —
  // the erp.tenant_kind SECURITY DEFINER probe (one column, no joins):
  // the consolidation group service reads the MEMBER tenant's kind from
  // the PARENT's tenant scope (the definer-reader precedent — the tenants
  // RLS policy correctly hides cross-tenant rows otherwise).
  "0063_tenant_kind_reader",
  // PHASE-041 (Blueprint v3.0 · CR-11): 0064_communications_hub — the four
  // RLS'd tables: message_templates (FD-30 tenant template substrate),
  // outbound_messages (the send ledger — status/provider ref/cost/retry
  // policy; every send is a row), notification_preferences (TB-23 user ×
  // module × channel matrix + tenant-default seeds), communication_log
  // (UX-14/IN-16 unified interaction log + call logging). +5 permissions
  // (267 → 272, matrix §3.19) +6 feature keys (templates/outbound all
  // plans; whatsapp/sms/email_providers/calendar_integration business+
  // enterprise). Numbering note: the phase doc planned 0059 — written
  // before CR-50's 0055–0059 and PHASE-040's 0060–0063; 0064 is the
  // honest next slot.
  "0064_communications_hub",
  // PHASE-042 (Blueprint v3.0 · CR-12, extended by v3.1/CR-45 L2-12):
  // 0065_routing_work_centers — the manufacturing execution substrate: six
  // RLS'd tables (work_centers, routings, routing_operations,
  // production_order_operations, rework_orders, downtime_records) + the
  // production_orders extension (routing_id/current_operation, additive)
  // + the two security_invoker OEE views + CoA markers 5125/5430.
  // 0066_standard_costing — the L2-12 layer: item_standard_costs (versioned
  // frozen standards, one ACTIVE per item — the BOM discipline) + the
  // std_unit_cost/yield_variance order columns + CoA markers 5990/5995 +
  // the standard_costs permission. +7 permissions total (272 → 279, matrix
  // §3.20 — the doc's planned "manufacturing.costing" is already live as
  // manufacturing.costing.read since 0026) +6 feature keys (business+
  // enterprise, the 0026 precedent) + the food_manufacturing manifest
  // enablement. Numbering note: the phase doc planned ≈0060…0066 — written
  // before 039/040/041; 0065/0066 are the honest next slots (the 0064 D-1
  // precedent).
  "0065_routing_work_centers",
  "0066_standard_costing",
  // PHASE-044 (Blueprint v3.0 · CR-14, scope extended by v3.1/CR-46 —
  // L1-20 returnable packaging): 0067_wms_locations — the WMS location
  // substrate: warehouse_zones/aisles/racks/bins (the location tree with
  // barcodes + pick sequence + one DEFAULT bin per warehouse), lpns,
  // bin_contents (the per-bin position — INV-029's subject; consignment
  // owner rows excluded from item_stock), the stock_moves bin/LPN
  // references, and returnable_packaging(+movements) with the 4895
  // DEPOSIT_FORFEITURE marker (the deposit liability reuses the EXISTING
  // DEPOSITS_RECEIVED purpose — D-2). 0068_wms_directed_ops — putaway_rules
  // + pick_strategies + pick_waves + pick_tasks (the unified PICK/PUTAWAY
  // task board — the single sync surface, D-3). 0069_wms_counts_tracking —
  // cycle_count_schedules/documents/lines (the G-13/G-14 reuse with
  // CYCLE_COUNT reasons), abc_classifications, serial_movements (the
  // append-only per-serial ledger). 0070_wms_policies_jobs —
  // transfer_pricing_policies (G-46), transit_exceptions (I-22),
  // inventory_alert_jobs (the shelf-life/slow-movement registration),
  // warehouse_kit_orders(+lines) (G-45), CoA markers 1290/2135/4990.
  // 0071_wms_seeds — DATA-ONLY: the EIGHT permission keys (matrix §3.21;
  // 279 → 287), role grants, the eight feature plan grants (business+
  // enterprise), the distribution/wholesale manifest enablement (the
  // jsonb append — contracts + docs mirrors move together), and the
  // default location tree + FIFO strategy per existing warehouse (BR-073's
  // backfill anchor). Numbering note: the phase doc planned ≈0073…0081 —
  // written before implementation; PHASE-043 has NOT run (it requires THIS
  // phase), so 0067…0071 are the honest next slots (the 0064/0065 D-1
  // precedent).
  "0067_wms_locations",
  "0068_wms_directed_ops",
  "0069_wms_counts_tracking",
  "0070_wms_policies_jobs",
  "0071_wms_seeds",
  // 0072_wms_wave_cancel_evidence — the 0068 evidence CHECK repair: a
  // wave cancelled BEFORE release carries no release stamps (the 0068
  // law made DRAFT→CANCELLED impossible — caught by the T-05 wave
  // lifecycle spec). Constraint replaced in place; zero data change.
  "0072_wms_wave_cancel_evidence",
  // 0073_stock_moves_wms_sources — the T-07…T-10 document-source
  // extension of the closed source list (cycle_count,
  // quarantine_disposition, consignment_settlement, warehouse_kit,
  // cross_dock — the 0027 replacement pattern, additive-only).
  "0073_stock_moves_wms_sources",
  // PHASE-043 (CR-13) — the MRP & Planning cluster (the doc's "≈ 0067…0072"
  // was written before PHASE-044 took 0067…0073; 0074…0078 are the honest
  // slots — the 0065 numbering-note precedent):
  // 0074_item_planning_policies — the items planning-policy fields (lead
  // time, safety-stock manual/AUTO, lot sizing, time fences — the
  // ck_items_planning_shape operand discipline) + the lot_sizing_rules
  // global catalog (the permissions pattern) + mps_entries (M-05, the
  // frozen-fence reason riding the row — BR-078);
  // 0075_bom_planning — the BOM planning extension: bom_lines.phantom_flag
  // (M-08), bom_substitutions (M-09), bom_outputs + the header's
  // main_allocation_pct (M-11 — activation requires main + Σ outputs = 100,
  // G-47), bill_of_resources (M-25 — the critical-resource overlay for
  // rough-cut checks, NOT finite scheduling);
  // 0076_mrp_engine — the run family (mrp_runs + mrp_demand_lines +
  // mrp_supply_lines + mrp_suggestions with the per-suggestion netting
  // drill-down and the one-to-one converted-document link — INV-030/BR-079)
  // + the document links (production_orders.sales_order_line_id the MTO
  // link M-22 + mrp_suggestion_id, purchase_orders.mrp_suggestion_id,
  // sales_order_lines promised_date/atp stamps) + stock_reservations
  // holder gains PRODUCTION_ORDER (the 0025/0028 widening pattern);
  // 0077_contract_manufacturing — the tolling pair (contract_mfg_orders +
  // contract_mfg_moves — the stock-at-processor ledger, G-48) + the
  // stock_moves source gains 'contract_mfg' + the CoA markers
  // 1420/2136/5126 (the 0026 additive pattern);
  // 0078_mrp_seeds — the DATA-ONLY seed (the 0071 pattern): the FOUR
  // permission keys (287 → 291, matrix §3.20), the THREE feature plan
  // grants (business + enterprise — the tier-4 precedent), the lot-sizing
  // rule definitions, the food_manufacturing manifest enablement;
  // 0079_transfer_mrp_link — stock_transfers.mrp_suggestion_id: the
  // TRANSFER leg of the bidirectional conversion link (acceptance
  // criterion 3 — the 0076 pair completed for all three document types).
  // PHASE-045 (CR-15) — the HR Core substrate (the honest next slots:
  // the phase plan's ≈0082…0088 predates the journal's actual 0079 end
  // — the numbering note):
  // 0080_hr_shifts — shifts + shift_rotations (the employee × date
  // roster grid);
  // 0081_hr_attendance — attendance_records (punch sessions, the
  // derived daily status, the import-dedupe floor);
  // 0082_hr_overtime — overtime_rules + overtime_entries (the
  // pre-approval lifecycle, BR-084's exception surfacing);
  // 0083_hr_leave — leave_types + leave_balances + leave_requests
  // (INV-031's per-year balance cells + the simple-approval chain);
  // 0084_hr_holidays — holiday_calendars + holidays (per-jurisdiction);
  // 0085_hr_identity_bridge — employees.user_id + the partial-UNIQUE
  // guard (HR-13, the SoD-scoped link);
  // 0086_hr_seeds — the DATA-ONLY seed (the six hr.* permission keys +
  // the plan grants; the workforce-manifest enablement is DEFERRED to the
  // phase's T-15 web step — one coherent change with the canonical
  // manifests + the hash pins; the leave-types default is per-tenant
  // first-use, not a global row — the kickoff decisions);
  // 0087_hr_attendance_import — attendance_import_batches (the import
  // log: the file fingerprint floor — the same file never commits
  // twice) + attendance_import_anomalies (the quarantine: every refused
  // line with its raw evidence + the typed reason, PENDING review —
  // T-05, N-17).
  "0074_item_planning_policies",
  "0075_bom_planning",
  "0076_mrp_engine",
  "0077_contract_manufacturing",
  "0078_mrp_seeds",
  "0079_transfer_mrp_link",
  "0080_hr_shifts",
  "0081_hr_attendance",
  "0082_hr_overtime",
  "0083_hr_leave",
  "0084_hr_holidays",
  "0085_hr_identity_bridge",
  "0086_hr_seeds",
  "0087_hr_attendance_import",
  "0088_hr_workforce_enablement",
  "0089_payroll_statutory",
  "0090_payroll_eosb",
  "0091_payroll_run_statutory",
  "0092_payroll_statutory_seeds",
  // PHASE-046 (the audit-reconciliation round, 2026-11-16): 0093_-
  // statutory_gosi_citation (THE RESERVED SLOT's exact purpose — DATA-ONLY:
  // the GOSI citation record reclassification. CITATION = the PwC source
  // "Saudi Arabia: Individual — Other taxes" fetched 2026-11-16 21:34 UTC by
  // the owner's verifier, which independently corroborates the corrected
  // schedule 0092 seeded — OH on ALL inside the Saudi employer's 11.75%,
  // non-Saudi OH-only, employee 9.75%, the SAR 45,000 ceiling on basic +
  // housing; DECISION RECORD = the owner's PHASE-046 approval dispatch
  // (2026-11-16), no longer presented as the citation itself. The register's
  // open items narrow to exactly two: the SANED-specific 15,000 ceiling (PwC
  // does not state it) + the EOSB official text (Labor Law M/51 Art. 84).
  // 0089–0092 stay byte-stable).
  "0093_statutory_gosi_citation",
  // PHASE-046 (the W-7 closure wave, 2026-11-17): 0094_rls_tenant_sweep_
  // repair — THE RLS LATENT NO-OP CLASS REPAIR (the owner's §1a.6 ruling,
  // 2026-11-16: the 0093 honest finding ruled a CLASS, not an incident).
  // DATA-ONLY, one file, the 0093 pattern (a temporary migration-plane
  // policy gate, created + self-dropped inside the file — the final policy
  // set is EXACTLY the pre-0094 set): the exhaustive FROM-"tenants" sweep
  // inventory 0001…0093 in the header, then the idempotent ON CONFLICT DO
  // NOTHING re-materialization against the CANONICAL current shapes —
  // 0009's master-data basics (uoms ×8, credit_terms ×4, the kg↔g pair)
  // + 0092's five remaining families (the KSA EOSB tiers ×2, the AE/EG/JO
  // placeholder profiles/brackets/tiers). The GOSI family is NOT repeated
  // (0093 repaired it with the final citation records). 0071's FROM-
  // "warehouses" location-tree sweep — the same latent class outside the
  // ruled FROM-"tenants" pattern — is EXCLUDED and flagged in the header
  // (the runtime ensureDefaultBin lazy path is the canonical seeder),
  // never guessed. 0089–0093 stay byte-stable.
  "0094_rls_tenant_sweep_repair",
  // PHASE-047 (Blueprint v3.0 · CR-17) — HR Growth, Talent & Performance:
  // 0095 the performance cluster (cycles/reviews-with-360-rows/
  // competencies/competency_levels/goals), 0096 the recruitment cluster
  // (vacancies/applicants/interviews — BR-088's substrate), 0097 the
  // training/org/documents cluster (programs/enrollments/certifications/
  // org_units/positions/employee_documents + the employees extensions:
  // position_id D-01 + probation_end D-02/amendment A-1), 0098 the
  // DATA-ONLY grants (the 12 permission keys + plan grants + the four
  // manifest enablements D-10 + the competency 1–5 scale seed).
  "0095_hr_talent_performance",
  "0096_hr_talent_recruitment",
  "0097_hr_talent_training_org",
  "0098_hr_talent_grants",
  // PHASE-047 (W-3, T-09 — D-06): the hr-expiry-sweep's config surface
  // (the 044 inventory pattern — thresholds jsonb with the documented
  // default [30,7,0], is_active, the stamped run stats) + the 'hr'
  // notifications category widening (both CHECK domains).
  "0099_hr_alert_jobs",
  // PHASE-048 (Blueprint v3.0 · CR-18) — Projects & Contracting: 0100 the
  // WBS tree (project_wbs_tasks — the D-03 org-tree-precedent shape with
  // the single-predecessor edge + the WBS dimension on crm_time_entries),
  // 0101 budgets/lines/allocations (the D-04 cost curve + the D-13-via-
  // 028 grant discipline), 0102 change_orders (BR-094's inert-until-
  // approved floor + G-58's exactly-once stamp), 0103 the contracting
  // core (subcontracts + certificates + the one retention ledger +
  // progress certificates + service visits + ias23_capitalizations) with
  // THE DATA-ONLY grants block (the fourteen projects.* keys, matrix
  // §3.26, 312 → 326 + the three feature flags' plan grants + the three
  // manifest enablements D-16 — the 0098 pattern). Delivered 2026-11-20
  // (W-8, the foundation wave).
  "0100_projects_wbs",
  "0101_projects_budgets_allocation",
  "0102_projects_change_orders",
  "0103_projects_contracting_fieldservice",
  // PHASE-048 (W-11, T-10 + T-11 + T-12 — the owner's clause-4
  // DECLARED additive wave, dated 2026-11-20): the contracting core's
  // three stamp columns — the 0100 crm_time_entries additive-column
  // precedent, each anticipated by 0103's own recorded note: the
  // register's contract CUSTOMER (retention_accounts.customer_id —
  // the commercial spine's own column, the G-57 AR stamp + the
  // invoice's single source of truth), the AP linkage's journal
  // (subcontractor_certificates.ap_journal_entry_id — single-use at
  // approval), and the advance amortization state
  // (progress_certificates.advance_applied_amount — the G-33 mirror's
  // applied_amount law). No new tables (the catalog stays 318).
  "0104_projects_contracting_stamps",
  // PHASE-049 (Blueprint v3.0 · CR-19, extended by v3.2/CR-50 — CMMS,
  // Asset Maintenance; the plan §2's honest slots, the journal's actual
  // 0104 end respected — the 047 D-03/048 D-02 precedent; delivered
  // 2026-11-21 at W-16, the foundation wave): 0105 the work-order
  // engine's substrate (maintenance_plans with the CALENDAR/METER XOR
  // trigger law + the generation anchor + maintenance_plan_tasks the
  // checklist + maintenance_work_orders the REQUESTED→PLANNED→
  // IN_PROGRESS↔ON_HOLD→COMPLETED machine with the three cost-leg
  // totals + the single-use completion stamp + BR-097's single-open
  // partial unique; the plans' meter FK deferred to 0106's asset_meters
  // — the 0100/0104 additive precedent), 0106 the meters cluster
  // (asset_meters with the R-10 odometer partial unique +
  // asset_meter_readings the JOB-link-gated log + asset_spares the BOM +
  // asset_tags the signed codes + THE ADDITIVE plans→meters FK), 0107
  // asset_transfers (the DRAFT→SUBMITTED→APPROVED/REJECTED ladder, the
  // G-61 journal gate), 0108 THE ALTER on the frozen assets substrate
  // (the four expiry registers + cost_center_id + parent_asset_id with
  // the self-reference floor) + THE DATA-ONLY GRANTS BLOCK (the TEN
  // assets.* permission keys — matrix §3.27, 326 → 336; the two feature
  // flags' plan grants on business+enterprise with starter at the
  // DECLARED NEUTRAL ZERO; the four CMMS-carrying templates' manifest
  // enablements — the 0098/0103 pattern) + the three CoA template
  // markers (MAINTENANCE_EXPENSE 5310 · LABOR_CLEARING 2138 ·
  // EXTERNAL_ACCRUAL 2137 — D-04's own dependency, the 0077 §6
  // pattern). Eight tenant tables; the catalog 318 → 326.
  "0105_cmms_work_orders",
  "0106_cmms_meters_spares",
  "0107_cmms_transfers",
  "0108_cmms_asset_extensions",
  "0109_cmms_cost_lines_steps",
  "0110_cmms_source_shape_repair",
  // PHASE-049 (W-19 — T-11/T-12, dated 2026-11-21): 0111 = the sweep
  // settings page + the notifications category widening — 'assets' joins
  // both CHECK domains (the 0099 §2 pattern, the shared-scope union law
  // honored: the union of every member every migration ever defined) +
  // THE DATA PAGE (the 0098 pattern): the sweep threshold key
  // assets.expiry.manage (matrix §3.27; the drift 336 → 337) over the
  // FIRST 049 SETTINGS KEYS (assets.expiry_sweep_thresholds — the typed
  // registry key, the documented fail-closed default [30,7,0]). ZERO
  // table delta — the catalog stays 328; the chain 110 → 111.
  "0111_cmms_sweep_settings",
  // PHASE-049 (W-19, dated 2026-11-21): 0112 = THE NOTIFICATIONS-CATEGORY
  // UNION REPAIR — the honest catch of the wave's own schema arm (the
  // shared-scope union law's second application, the 0110 precedent):
  // 0043 §12 widened both category CHECK domains with 'payroll' and
  // 0051's DROP+ADD silently rebuilt both lists WITHOUT it (the G-48
  // class — a latent drift, nothing ever wrote the category); this slot
  // restores the complete SEVENTEEN-member union. The journal 111 → 112;
  // the catalog stays 328 (no tables).
  "0112_cmms_notifications_category_repair",
  // PHASE-050 (Blueprint v3.0 · CR-20 — QMS, Quality Management System;
  // the approved master plan's D-01/D-02 honest slots — the journal's
  // actual 0112 end respected, the 047 D-03/048 D-02/049 D-01 precedent;
  // delivered 2026-11-22 at W-24, the foundation wave, under the owner's
  // launch authorization — NEVER production approval): 0113 the
  // specifications cluster (quality_specifications per item + parameter
  // with target/UCL/LCL — the no-fabrication floor: an unset tolerance
  // is UNTOLERATED; spc_measurements the per-parameter samples — D-12:
  // no parallel parameter source), 0114 the NCR/CAPA/complaints cluster
  // (ncr_records with BR-102's disposition-gate floor + the G-62
  // SCRAP-only journal stamp · capa_records with BR-103's effectiveness
  // floor + the G-63 external-cost stamp · complaints with the NCR link
  // and the resolution pair), 0115 the calibration/supplier/COA cluster
  // (calibration_records — the instrument AS an asset, D-08, the due
  // date the W-26 sweep's anchor · supplier_quality_scores the rolling
  // fold over the 038 feed contract · coa_documents with the frozen
  // parameter snapshot), 0116 the holds/recall/review/hazard cluster
  // (batch_quality_holds with the one-active-per-batch partial unique +
  // BR-101's release floor · recall_registry the drill's record ·
  // quality_management_reviews with the indicator pack ·
  // hazard_registers the HACCP-style tenant-owned structure) + THE
  // DATA-ONLY GRANTS BLOCK (the 0098/0103/0108 pattern): the TEN
  // quality.* permission keys (matrix §3.28, 337 → 347), the TWO FEATURE
  // FLAGS (quality · quality.spc) on business+enterprise with STARTER
  // AT THE DECLARED NEUTRAL ZERO, the FOUR quality-carrying templates'
  // manifest enablements (food_manufacturing + electronics additionally
  // compose quality.spc), and the ONE CoA template marker QUALITY_EXPENSE
  // (5320 — D-06's own dependency; G-62 rides the EXISTING
  // INVENTORY_SHRINKAGE + INVENTORY pair, G-63's credit leg the EXISTING
  // EXTERNAL_ACCRUAL). Twelve tenant tables; the catalog 328 → 340.
  "0113_quality_specifications",
  "0114_quality_ncr_capa",
  "0115_quality_calibration_supplier",
  "0116_quality_holds_recall",
  // PHASE-050 (W-25 — T-06, dated 2026-11-23): 0117 = THE STOCK-MOVES
  // SOURCE WIDENING FOR G-62's WRITE-OFF — the honest catch of the
  // wave's own first DB run (the 0109/0110 DROP+ADD precedent, the G-48
  // class): ck_stock_moves_source_shape is a closed domain and D-05's
  // write-off sources its moves `ncr_record`; the first insert was
  // refused BY NAME. The additive slot admits EXACTLY the one new
  // source — the standing twenty-four members ride untouched. The
  // journal 116 → 117; the catalog stays 340 (no tables).
  "0117_quality_ncr_source_shape",
  // PHASE-050 (W-26 — T-08, dated 2026-11-23): 0118 = THE NOTIFICATIONS
  // CATEGORY WIDENING — 'quality' joins BOTH CHECK domains (the
  // 0111/0112 pattern, the shared-scope union law's 18-member union),
  // ordered WITH the quality-calibration-due sweep's inbox writer that
  // ships in the same wave (never after it — the same-increment law).
  // NO tables (the catalog stays 340); the drift stays 347 (the
  // sweep-config surface binds the EXISTING 0116 quality.calibration
  // key); ROUTE_PERMISSIONS 1,113 + 12 = 1,125 dated at the block.
  "0118_quality_notifications_category",
  // PHASE-051 (Blueprint v3.0 · CR-21 — Foreign Trade & Logistics; the
  // approved master plan's D-01/D-02 honest slots — the phase doc's
  // "0091…0094" are stale blueprint slots, its own §4 note defers to
  // the journal, the 047 D-03/048 D-02/049 D-01/050 D-01 precedent;
  // delivered 2026-11-24 at W-33, the foundation wave, under the
  // owner's launch authorization — NEVER production approval): 0119
  // the LC/collections cluster (letters_of_credit with the G-64
  // margin/retirement stamps + the status ladder · lc_amendments the
  // dated typed changes · lc_documents the checklist with the
  // discrepancy notes — BR-105's anchor · documentary_collections the
  // D/P + D/A register), 0120 the trade documents cluster (incoterms
  // the tenant-extensible registry with the ownership matrix as DATA
  // · bills_of_lading the multimodal transport document — the
  // shipment's own anchor, the declared interpretation ·
  // packing_lists the shipment/receipt link with the pack shapes ·
  // certificates_of_origin the frozen chamber-format snapshot —
  // ORIGIN + CONFORMITY one table), 0121 the customs/bonded/drawback
  // cluster (customs_declarations the status ladder whose COMPLETED
  // rung is INV-036's floor · customs_declaration_lines the tenant's
  // own duty rows — no hardcoded rates · hs_code_registry the starter
  // set · bonded_warehouse_moves the G-66 anchor with the no-duty
  // in-bond floor and the atomic exactly-once release stamps ·
  // duty_drawback_claims the BR-108 evidence gate, no GL entry by
  // design), 0122 the shipments cluster (shipment_tracking_events the
  // carrier milestone log anchored on the B/L) + THE DATA-ONLY
  // GRANTS BLOCK (the 0098/0103/0108/0116 pattern): the TEN trade.*
  // permission keys (matrix §3.29, 347 → 357 — zero-drift from the
  // first increment), the THREE FEATURE FLAGS (trade · trade.lc ·
  // trade.customs) on business+enterprise with STARTER AT THE
  // DECLARED NEUTRAL ZERO, the THREE trade-carrying templates'
  // (wholesale · distribution · electronics) manifest enablements,
  // the ENTITLEMENTS key-shape widening admitting the one whole-module
  // `trade` key (the 0116 §7 precedent's class applied in advance),
  // the TWO CoA template markers (1180 LC_MARGIN_DEPOSIT — G-64's DR
  // leg · 2145 CUSTOMS_DUTY_PAYABLE — G-65's CR leg and G-66's
  // release leg), and THE SEEDS: the Incoterms-2020 set (11 rules)
  // + the HS starter set (14 chapter-level headings) for every
  // existing tenant through the 0098 migration-plane gate — with the
  // documented accuracy disclaimer on every starter row («البذور
  // بإقرار الدقة»: the tenant owns the final classification; no duty
  // rates on the seeds, ever). FOURTEEN tenant tables; the catalog
  // 340 → 354.
  "0119_trade_lc_collections",
  "0120_trade_documents",
  "0121_trade_customs",
  "0122_trade_shipments",
  // PHASE-051 (W-34 — T-06, dated 2026-11-25): the TWO closed-domain
  // widenings this wave's writers demand, ordered WITH the writers
  // (never after — the 0099/0111/0117/0118 same-increment law). (a) the
  // notifications-category widening: 'trade' joins BOTH closed CHECK
  // domains (the trade-expiry-sweep's inbox records — the 19-member
  // union, the shared-scope union law); (b) the cash-moves source
  // widening: 'letters_of_credit' + 'lc_amendment' join
  // ck_cash_movements_source_shape (G-64's margin movements through
  // the REAL treasury path — the 0117 precedent's exact class: the
  // standing twelve-member union of 0056 + the two = fourteen). The
  // master plan's four declared slots 0119–0122 are consumed at W-33
  // and PUBLISHED (the constants law); a closed-domain widening
  // demanded by a service wave lands as its own dated additive slot —
  // exactly the 050 precedent's own class (0117 for G-62's
  // stock-moves source, 0118 for the calibration sweep's 'quality'
  // member). NO tables (the catalog stays 354); the drift stays 357;
  // ROUTE_PERMISSIONS 1,159 + 11 = 1,170 dated at the block (the LC
  // plane's routes, the keys-seed-first FIRST trade binding wave); the
  // first trade settings registry key trade.lc_expiry_sweep_thresholds
  // (registry-in-code, the 0111 precedent — no migration row needed).
  "0123_trade_notifications_category",
  // PHASE-051 (W-35 — T-08, dated 2026-11-25): the orders' own incoterm
  // columns — BR-106's mandate floor (D-10: the selection lands on the
  // order rows themselves; the typed refusal at the order's own posting
  // reads the row's own field). The additive NULLABLE column pairs on
  // purchase_orders AND sales_orders: incoterm_code (the registry code
  // as SNAPSHOT data — validated at create against the tenant's
  // tenant-extensible registry, carried at posting; NO FK by design:
  // the registry rows carry a DELETE grant (the 0120 grants block) and
  // a hard FK would refuse the tenant's own registry management) +
  // trade_direction (the explicit IMPORT/EXPORT marker — BR-106's
  // second trigger arm, the owner's ruling (ج) VERBATIM: «currency ≠
  // base currency, or the order carries the import/export tag»). The
  // 0123 additive-slot precedent's own class — a service wave's
  // structural demand lands as its own dated additive slot, ordered
  // WITH the writers (the same-increment law). NO tables (the catalog
  // stays 354); the drift stays 357 (the W-35 routes bind the EXISTING
  // 0122-seeded keys); ROUTE_PERMISSIONS 1,170 + 11 = 1,181 dated at
  // the block (the collections + incoterms families — the keys-seed-
  // first discipline's second trade binding wave); zero seeds (the
  // starter sets landed at 0122 §6; the new-tenant materialization is
  // the W-35 onboarding hook — one source, both paths).
  "0124_trade_order_incoterms",
  // PHASE-051 (W-37 — T-10, dated 2026-11-25): the landed-cost
  // declaration source — landed_costs.declaration_id + the partial
  // unique uq_landed_costs_tenant_declaration (the INV-013-equivalent
  // exactly-once: one customs landed-cost document per declaration,
  // ever) + customs_declarations.landed_cost_id/landed_cost_no (the
  // completion act's linkage pair, D-06/D-15(a)) +
  // landed_cost_allocations.declaration_line_id (the line-level tie —
  // «every allocated duty tied to its declaration line», INV-036's
  // own demand). The 0123/0124 additive-slot precedent's own class —
  // ordered WITH the writers under the same-increment law. NO tables
  // (the catalog stays 354); the drift stays 357 (the W-37 routes bind
  // the EXISTING 0122-seeded keys); ROUTE_PERMISSIONS 1,188 + 11 =
  // 1,199 dated at the block (the customs family — the keys-seed-first
  // discipline's FOURTH trade binding wave).
  "0125_trade_customs_landed_cost_source",
  // PHASE-051 (W-38 — T-11, dated 2026-11-25): the bonded engine's
  // stock-moves source widening — the REAL movement core's bonded legs
  // (the in-bond transfer's two legs + the deposit's custodial receipt
  // + the release's physical legs, ALL sourced 'bonded_move') refused
  // by the closed ck_stock_moves_source_shape's standing twenty-four
  // members (the 0117/0123 additive-slot precedent's own class, the
  // same-increment law; the DB spec's first RED disclosed at the claim
  // sites — the step-1 «NO migration» declaration corrected here, the
  // dated honest catch). The union 24 + 1 = TWENTY-FIVE, no wider; the
  // drift stays 357 (the W-38 routes bind the EXISTING 0122-seeded
  // keys); ROUTE_PERMISSIONS 1,199 + 13 = 1,212 dated at the block
  // (the bonded/drawback families — the keys-seed-first FIFTH trade
  // binding wave).
  "0126_bonded_stock_moves_source",
  // PHASE-052 (W-43 — T-01, dated 2026-11-27; the owner's approval
  // dispatch §1a — the plan approved as it stood, the rulings (أ)–(د)
  // carried): the Workflow & Approvals Engine's FOUR foundation slots
  // (D-01/D-02 — the honest slots, no renumbering): 0127 the
  // definitions register + the ordered steps (workflow_definitions —
  // the FOUR exemplar trigger surfaces of D-05's registry at the
  // closed floor, the owner's ruling (ج); workflow_steps — the
  // APPROVAL/NOTIFICATION/TASK type, the ROLE/USER/FIELD/FORMULA
  // assignee rule, the branch conditions, the sla_hours) · 0128 the
  // instances + the step instances (the immutable definition snapshot;
  // ONE ACTIVE CHAIN PER DOCUMENT — the partial unique; the ladder's
  // stamp law; INV-037's terminal floor) · 0129 the delegation windows
  // + the escalation events (the no-self floor; the structural dedupe
  // uq_escalation_events_dedupe — one event per step + kind + day) ·
  // 0130 the bridge substrate + THE DATA-ONLY GRANTS BLOCK (the
  // origin_policy_id FK back-reference; the NINE workflow.* KEYS —
  // the owner's ruling (ب): workflow.*, never platform.workflow.*,
  // the 0060 law — matrix §3.30; the drift 357 → 366, zero-drift from
  // the first increment, seed = mirror; the FIVE FEATURE FLAGS on
  // business + enterprise at THE DECLARED NEUTRAL ZERO — starter
  // gets none; NO manifest enablements — the engine is plan-gated,
  // never template-gated, D-04). SIX tenant tables; the catalog 354 →
  // 360. ROUTE_PERMISSIONS 1,215 UNCHANGED (keys-seed-first, the
  // 0116 §1 precedent — zero routes before the W-44+ service waves).
  //
  // [PHASE-052 W-44 (dated 2026-11-27): 0131 the DECLARED ADDITIVE
  // SLOT — the notifications-category widening WITH THE WRITER (the
  // 0117/0118/0123 same-increment law): 'workflow' joins BOTH closed
  // CHECK domains, the shared-scope union 19 → 20 (every member
  // every migration ever defined re-declared, ordered); ZERO table
  // delta (the catalog stays 360) · the drift 366 unchanged (the
  // writer binds the EXISTING 0130 keys) · ROUTE_PERMISSIONS 1,215
  // standing (the engine core is service-layer, the routes land with
  // their own controllers at W-47+).]
  "0127_workflow_definitions",
  "0128_workflow_instances",
  "0129_delegations_escalations",
  "0130_approval_policies_bridge",
  "0131_workflow_notifications_category",
  // [dated 2026-11-30 — PHASE-053 W-52 (the owner's approval dispatch
  // §1a, the rulings (أ)–(هـ) carried; CR-23 — Accounting Depth &
  // Treasury, the foundation wave): the chain grows 131 → 142 — the
  // ELEVEN foundation slots in ONE increment (D-01's honest count: the
  // phase doc §4's 0094–0100 letter stale by its own note, the
  // v3.1/CR-46 + v3.2/CR-50 scope growth carried): 0132 the analytic
  // dimensions (the definitions register + THE journal_lines ADDITIVE
  // EXTENSION — the four hot uuid columns + the dimensions jsonb bag —
  // + the accounts.required_dimensions INV-038 config surface) · 0133
  // the cost-center transitive closure (the materialized snapshot, no
  // second table) · 0134 the FX revaluation engine (the runs + the
  // per-account lines + the hedge contracts — G-68's register) · 0135
  // the partner netting (the documents + the PAIRED applications —
  // G-69's register) · 0136 the intercompany vouchers (the pair
  // register + the per-tenant legs — G-70's register) + THE 0127
  // TRIGGER-REGISTRY WIDENING 4 → 7 (the ruling (ج)'s dated amendment:
  // fx_revaluation_run · partner_netting_document ·
  // intercompany_voucher — BOTH CHECK floors, the 0123 DROP+ADD
  // precedent's class; DR-053-01) · 0137 the treasury registers (the
  // guarantees + the vaults + the vault transactions + the custody
  // documents) · 0138 the cash-flow forecasts + lines · 0139 the
  // cash_accounts banking columns + the split-payment allocments ·
  // 0140 the employee-spend family (the travel requests + the per-diem
  // policies + the mileage rates + the corporate cards) · 0141 the
  // dual-book layer (the accounting_books register + THE
  // journal_entries.book tag with the ADJUSTING-ONLY floor — the
  // ruling (د): NULL = the IFRS substrate) + the ic_trade links · 0142
  // THE DATA-ONLY GRANTS BLOCK (the FOURTEEN accounting.*/treasury.*
  // keys 366 → 380 zero-drift from the first increment + the TWELVE
  // feature flags on business+enterprise at the declared neutral zero
  // — the ruling (ب)). TWENTY-TWO tenant tables; the catalog 360 →
  // 382; ROUTE_PERMISSIONS 1,222 UNCHANGED (keys-seed-first).]
  "0132_analytic_dimensions",
  "0133_cost_center_hierarchies",
  "0134_fx_revaluation",
  "0135_partner_netting",
  "0136_intercompany_vouchers",
  "0137_treasury_registers",
  "0138_cash_flow_forecasts",
  "0139_cash_accounts_banking",
  "0140_employee_spend",
  "0141_dualbook_ic_trade",
  "0142_treasury_grants",
  // PHASE-053 (W-60 — T-10, D-20): the guarantees expiry sweep's
  // notifications-category widening (the union 20 -> 21, the writer
  // ordered WITH the constraint — the 0118/0123/0131 same-increment
  // law; the shared-scope union law re-proven at the cmms-schema arm).
  "0143_treasury_notifications_category",
  // PHASE-053 (W-60 — T-10, D-12): the cash-moves source widening (the
  // union 15 -> 16, 'vault_transaction' — the vaults' ledger face rides
  // cash_movements, never a parallel ledger; the 0117/0123
  // same-increment law; the shared-scope union law).
  "0144_vault_source_widening",
  // PHASE-053 (W-61 — T-11, D-13): the employee-spend surfaces (the
  // custody settlements ledger — the 038 applications pattern applied to
  // employees · the card-charge splits · the claims engine's mileage +
  // travel-link additive family · the CARD account-type widening · the
  // custody_document source widening — the union 16 -> 17, WITH THE
  // WRITER; the same-increment law).
  "0145_employee_spend_surfaces",
  // PHASE-053 (W-62 — T-12, PP-09/A-04): the closing checklist (the
  // tenant's own persisted close plan per period — the ordered items,
  // each VERIFIED with evidence or WAIVED with its mandatory reason;
  // the ladder refusing the close over an unverified blocking item) +
  // THE GROUP CLOSE RIDES ZERO NEW TABLES BY DESIGN (the orchestration
  // is a READ: each member's close state IS its period status through
  // the platform-plane reader's own member-periods leg; the G-70
  // voucher reads feed the elimination readiness — zero cross-tenant
  // writes).
  "0146_closing_checklists",
  // PHASE-054 (W-67 — T-01, X-01/X-06/X-07): the CIT provisions + the
  // non-VAT declarations (the jurisdiction rate profiles with the
  // rate-honesty floor — the worksheet mode refusing to post an
  // unverified profile (REQUIRES_VERIFICATION honored, zero fabricated
  // rates); the GL-derived base lines over the posting engine's own
  // reads; the declaration family CIT/ZAKAT/WHT/EXCISE/STAMP with the
  // filing workflow prepare → verify → file → archive and INV-039's
  // immutability once filed).
  "0147_tax_provisions",
  // PHASE-054 (W-67 — T-01, X-03/X-04/X-05): the WHT rules + certificates
  // (the rule-matched deduction at invoice posting — the most-specific
  // rule wins, G-72's payable liability always balancing the deducted
  // amounts) + the excise positions + the stamp duty registers (the
  // ad-valorem/fixed XOR shape) — both feeding their declarations.
  "0148_withholding_excise_stamp",
  // PHASE-054 (W-67 — T-01, X-11/G-08): the tax calendar (the
  // jurisdiction-aware obligation definitions — returns/renewals/
  // instalments with the due rules + the reminder leads) + the
  // obligation events (the materialized tracker with the completion
  // state per obligation + the filed-declaration link); the `tax`
  // notifications category lands at W-71 WITH its writer (the
  // same-increment law — the 0118/0123/0131/0143 precedent).
  "0149_tax_calendar",
  // PHASE-054 (W-67 — T-01, X-08/X-09): the ZATCA Phase-2 registers —
  // the CSID certificates (the EIAS enrollment/renewal/status lifecycle,
  // the secrets-managed key reference, never a column) + the
  // clearance/reporting submissions (the Phase-1 PIH/ICV stamps, the
  // UBL artifact, the structured rejection + the resubmission chain,
  // the one-live-submission hardening + the idempotent counter key) +
  // the Egypt ETA mirror (the provider swap; the GATE discipline —
  // the stub refuses live submission until verification, DR-003).
  "0150_zatca_phase2",
  // PHASE-054 (W-67 — T-01, L1-22/R-05 — the v3.1/CR-46 + v3.2/CR-50
  // additions): the INTANGIBLE class family on asset_categories (the
  // class TANGIBLE|INTANGIBLE + the finite/indefinite-life flag —
  // indefinite = no amortization, impairment-tested only) + the
  // impairment interface stub (the PHASE-066 L2-13 landing's write
  // path; the testing itself NOT this phase's scope) + the equity
  // share movements register (the IAS 33 weighted-average read —
  // tenant-entered with source evidence, never a seed).
  "0151_intangibles_eps",
  // PHASE-054 (W-67 — T-01, D-03/D-04 — the 0142 §5 pattern): the
  // data-only grants block — the FOURTEEN tax.* permission keys (the
  // drift 380 → 394, zero-drift from the first increment — the honest
  // count: the doc §4's eleven families carry the matrix conventions'
  // view/run + view/file + view/manage splits to fourteen keys) + the
  // SIX feature flags on business+enterprise at the declared neutral
  // zero (tax.corporate · tax.withholding · tax.calendar ·
  // tax.audit_file · tax.zatca_phase2 · tax.eta — the underscore
  // shape, the F1 law's own 0142 ic_trade precedent class); ZERO
  // table delta; ROUTE_PERMISSIONS 1,333 unchanged (keys-seed-first).
  "0152_tax_grants",
  // PHASE-054 (W-68 — T-03, the G-71 purpose pair — the master plan §2
  // D-01 in-flight addition law: its own dated slot): the CoA template
  // marker rows TAX_PROVISION_EXPENSE (5970) + TAX_PROVISION_LIABILITY
  // (2155) — the 0043 §V payroll precedent verbatim, so every provisioned
  // tenant resolves the G-71 accrual pair from day one; existing tenants
  // map via account_purposes (fail-closed, PURPOSE_NOT_MAPPED). ZERO
  // table delta (the catalog stays 400); ZERO rates (D-05 — the rate is
  // tenant data on the run row); ROUTE_PERMISSIONS 1,333 → 1,339 (the +6
  // provision routes this wave's increment, the 0152-seeded keys).
  "0153_tax_provision_purposes",
  // PHASE-054 (W-69 — T-04, the declaration filing workflow's trigger
  // widening — the 0136 DROP+ADD precedent): `tax_declaration` joins
  // the workflow registry as the EIGHTH member (the declaration
  // family's prepare → verify → file → archive binds the approval gate
  // BEFORE the FILED hop); ZERO table delta; the vocabulary 7 → 8 with
  // the engine's own switches in the same increment.
  "0154_tax_declaration_workflow",
  // PHASE-054 (W-71 — T-07, the tax notifications category — the 22nd
  // member, the same-increment law's own declared additive slot, the
  // 0118/0123/0131/0143 precedent): BOTH CHECKs widened (notifications +
  // notification_prefs) WITH this wave's calendar reminder writer (the
  // 30/7/1 ladder's deduped inbox records — the dedupe axes: obligation +
  // window + due-date); ZERO table delta (the catalog stays 400).
  "0155_tax_notifications_category",
  // PHASE-055 (W-82 — T-01, the launch dispatch §1a, 2026-12-05): the
  // API-key registers (T-03's substrate — INV-040: the raw key never
  // persisted, the SHA-256 hash the only stored form; +3 tables:
  // api_keys + api_ip_allowlists + api_usage_counters; the catalog
  // 400 → 405 across the three slots).
  "0156_api_keys",
  // PHASE-055 (W-82 — T-01): the outbound webhook registers (T-08/T-09's
  // ledger — the sealed-secret endpoints + the append-only delivery
  // ledger with the per-endpoint monotonic seq, the CDC replay's own
  // floor; +2 tables; NO sixth table by design — the streams ride the
  // deliveries).
  "0157_webhooks",
  // PHASE-055 (W-82 — T-01): THE DATA-ONLY GRANTS BLOCK (the 0152 §5
  // precedent): the SEVEN platform.api.* keys (the drift 394 → 401
  // zero-drift from the first increment — the honest count: the doc
  // §4's seven families carried verbatim; the `platform.` prefix is
  // the API-platform MODULE namespace, never the platform-staff plane)
  // + the FOUR feature flags (platform.api.keys · platform.api.webhooks
  // · platform.api.bi_feeds — the F1 underscore law; platform.api.public
  // on the ENTERPRISE row only, the doc §4's own letter; the closed
  // catalog registration rides the same increment at feature-catalog.ts
  // — the W-73 honest-catch lesson); ZERO table delta.
  "0158_api_platform_grants",
  // PHASE-055 (W-83 — T-03, the D-01 in-flight addition law's own dated
  // slot): the pre-auth API key resolution — the exact-hash SECURITY
  // DEFINER projection (the 0003 invitation_by_token precedent:
  // unenumerable, revocable; RLS cannot serve the lookup because the
  // tenant is the resolution's OUTPUT); ZERO table delta (the catalog
  // stays 405); the chain 158 → 159.
  "0159_api_key_resolution",
  // PHASE-055 (W-84 — T-04, the in-flight addition law's own dated slot):
  // the resolution's tenant-state extension (the tenants join — the
  // TenantContextInterceptor's floors apply to the KEY principal exactly
  // as to the user principal: the SUSPENDED/SANDBOX refusals ride the
  // SAME single pre-GUC query); ZERO table delta; the chain 159 → 160.
  "0160_api_key_tenant_state",
  // PHASE-055 (W-84 — T-04, the 0060 law's rename companion): the seven
  // settings keys ship as api.* (platform.* is never tenant-assignable —
  // the 052 W-43 ruling (ب) precedent verbatim; 0158's amended letter +
  // this convergence slot for any DB that applied the one-wave earlier
  // platform.api.* spelling); the route paths + the feature flags keep
  // their shapes; zero table delta; the chain 160 → 161.
  "0161_api_key_namespace",
  // PHASE-055 (W-88 — T-08, the 2201B law's own dated fix slot): the
  // webhook register's two latent constraint violations repaired —
  // 0157's `ck_webhook_endpoints_url_shape` carried `{4,500}` and the
  // secret triple's ciphertext arm carried `{16,1024}`, BOTH above
  // PG's 255 repetition cap (the DDL succeeds — PG compiles a CHECK's
  // regex lazily at EVALUATION time; the first INSERT surfaces the
  // loaded refusal). The 2201B shape (the 0140 precedent): the open
  // `{n,}` repetition + char_length() carries the upper bound. ZERO
  // table delta (the catalog stays 405); the chain 161 → 162.
  "0162_webhook_constraint_shapes",
  // PHASE-055 (W-90 — T-10, D-14): the BI-read scope class — the feed
  // surface's own matrix key (bi.read: the read-only OData-subset + CSV
  // entity exports, GET only — the scoped-key class for the Power BI /
  // Tableau extract clients); the drift 401 → 402 both sides together;
  // ZERO table delta (the catalog stays 405); the chain 162 → 163.
  "0163_bi_read_permission",
  // PHASE-055 (W-92 — T-12, the wave's own honest-catch slot): the
  // key-actor audit floor — the CRM recipe's tested lead-intake arm (the
  // FIRST public-plane audited write ever exercised) surfaced the W-84
  // defect: the synthetic key-principal's userId (the key's id — «the
  // audit trails on the public plane carry the KEY, never a user»)
  // violated audit_events.actor_id's users FK — every audited
  // public-plane write 500'd. audit_events gains its OWN key-actor axis
  // (actor_api_key_id + the composite (id, tenant_id) FK — the
  // fk_leads_partner precedent; the store's ONE append statement
  // resolves the actor: a user uuid rides actor_id, a key uuid rides
  // actor_api_key_id, garbage keeps riding actor_api_key_id so the FK
  // still refuses). ZERO table delta (an ALTER, not a CREATE — the
  // catalog stays 405); ZERO permission delta (the drift stays 402 =
  // 402); the chain 163 → 164.
  "0164_key_actor_audit",
  // PHASE-056 (W-97 — T-01, the foundation wave; the owner's launch dispatch
  // §1a): the payments & commerce cluster — the FIVE honest slots per D-01
  // (the grants block its OWN slot, the F1 law). 0165: the payment links +
  // the idempotent provider-event ledger (INV-041's own substrate — the
  // (provider_id, provider_event_id) unique BEFORE processing); +2 tables,
  // the catalog 405 → 407. 0166: the commerce channel connections (the
  // sealed-token OAuth store) + the store order staging (the never-auto-post
  // match ladder); +2 tables, the catalog 407 → 409. 0167: the carrier
  // shipments + the append-only milestone events (S-13); +2 tables, the
  // catalog 409 → 411. 0168: the bank feed imports (into the EXISTING bank
  // reconciliation — no new engine); +1 table, the catalog 411 → 412.
  // 0169: the data-only grants block — the EIGHT billing.*/integrations.*
  // keys (the drift 402 → 410, zero-drift from the first increment, both
  // sides together) + the SIX feature flags (business+enterprise per D-04);
  // ZERO table delta. ROUTE_PERMISSIONS 1,402 unchanged (keys-seed-first —
  // the routes land with the service waves); the chain 164 → 169.
  "0165_payment_links",
  "0166_commerce_channels",
  "0167_carriers",
  "0168_bank_feeds",
  "0169_integration_grants",
  // PHASE-056 (W-100 — T-05, the payment links; the in-flight addition
  // law's own dated slot, the 0159 precedent verbatim): 0170 — the pre-GUC
  // payment-link token resolution (erp.payment_link_by_token: the exact-
  // token SECURITY DEFINER projection, erp_definer-owned BYPASSRLS, the
  // 0038/0058/0159 pre-auth discipline — the hosted-checkout redirect's own
  // resolver; one globally-unique 64-hex token resolves to exactly one row,
  // unenumerable) + the outbound source-type extension ('PAYMENT_LINK' —
  // the D-09 delivery-evidence seam: the outbox rows join the link row
  // one-to-one by (source_type, source_id); the 0162 constraint-
  // re-expression precedent class). ZERO table delta (the catalog stays
  // 412); zero permission delta (the drift stays 410 = 410); the chain
  // 169 → 170.
  "0170_payment_link_public_resolution",
  // PHASE-056 (W-101 — T-06, the payment reconciliation; the in-flight
  // addition law's own dated slot, the 0159/0170 precedent verbatim):
  // 0171 — the pre-GUC provider-ref resolution (erp.payment_link_by_
  // provider_ref: the inbound webhook's own resolver — the provider's
  // callback carries only the provider's own objects, so (provider_id,
  // provider_ref) resolves the tenant + the link BEFORE any tenant GUC can
  // exist; exact-match, unenumerable, erp_definer-owned BYPASSRLS).
  // ZERO table delta (the catalog stays 412); zero permission delta; the
  // chain 170 → 171.
  "0171_payment_link_provider_ref_resolution",
  // PHASE-056 (W-102 — T-07, the refunds; the in-flight addition law's
  // own dated slot, the 0159/0170/0171 precedent verbatim; the 0162
  // constraint-re-expression class for the status ladder): 0172 — the
  // payment-link refund shape (provider_payment_ref — the provider's
  // payment id recorded at the paid seam, the refund call's join key;
  // refunded_at + the cumulative refunded_amount — the never-over-refund
  // bounds at the schema itself; the status ladder's REFUNDED terminal for
  // the full remainder — a partial refund KEEPS the row PAID).
  // ZERO new tables (the catalog stays 412); zero permission delta; the
  // chain 171 → 172.
  "0172_payment_link_refunds",
  // PHASE-056 (W-103 — T-08, the BNPL capture; the in-flight addition
  // law's own dated slot; the 0162 constraint-re-expression class — the
  // third application this phase, the W-100 outbound source_type + the
  // W-102 refund movement's own twins): 0173 — the BNPL provider-fee
  // movement's own provenance (cash_movements source vocabulary gains
  // 'payment_bnpl_fee' — INV-019's substrate: the settlement account's
  // movements sum = its GL balance, the receipt IN + the fee OUT = the
  // settlement statement's NET, G-74's own tie).
  // ZERO new tables (the catalog stays 412); zero permission delta; zero
  // routes (the BNPL capture is the provider webhook's own act — the
  // console plane is W-110); the chain 172 → 173.
  "0173_payment_bnpl_fee_movement",
  "0174_carrier_shipment_source",
  "0175_cash_movement_source_vocabulary_restore",
  // PHASE-057 (W-117 — T-02, CR-27; dated 2026-12-07): the BI & Analytics
  // foundation's FOUR slots — 0176 the reporting core (report_definitions,
  // report_views, report_shares, dashboard_layouts — the builder register,
  // the saved views, the share tokens, the dashboards) · 0177 the
  // reporting delivery (report_schedules, report_alerts, THE report_runs
  // EXTENSION — the schedule linkage + the delivery jsonb, additive-only —
  // + the ADDITIVE outbox source_type widening (+REPORT_SCHEDULE
  // +REPORT_ALERT, the 0174 precedent) + the ADDITIVE notifications
  // category widening (+analytics, both domains, the 0143/0155 precedent))
  // · 0178 the KPI engine (kpi_definitions, kpi_snapshots) · 0179 the
  // DATA-ONLY grants block (the SIX analytics.* keys + the
  // analytics.self_service plan grants, the 0169 pattern). EIGHT new
  // tables (the catalog 412 → 420); the drift 410 → 416; the chain
  // 175 → 179.
  "0176_reporting_core",
  "0177_reporting_delivery",
  "0178_kpi_engine",
  "0179_analytics_grants",
  // PHASE-057 (W-120 — T-05): the report_runs schedule-linkage repair —
  // 0177's ON DELETE SET NULL over the (schedule_id, tenant_id) pair could
  // never fire (tenant_id NOT NULL); the named-column form unlinks only the
  // nullable member. The chain 179 → 180.
  "0180_schedule_linkage_repair",
  // PHASE-057 (W-126 — T-11): the report-share public resolution — the
  // pre-GUC SECURITY DEFINER projection on the 0176 register (the 0170
  // payment-link precedent verbatim; the presented token IS the credential
  // — the service hashes it, the projection resolves the exact hash, the
  // expiry/revocation floors stay at the service). The chain 180 → 181.
  "0181_analytics_share_public_resolution",
  // PHASE-058 (W-133 — T-01, CR-28 + the v3.1/CR-46 extension, dated
  // 2026-12-08): the Enterprise Identity & Governance foundation's SIX
  // slots — 0182 the identity federation (sso_configurations,
  // ldap_configurations, scim_tokens, user_passkeys) · 0183 the
  // governance privacy (data_subject_requests, consent_records,
  // retention_policies) · 0184 the governance audit
  // (internal_audit_programs, risk_registers, fraud_rules, fraud_cases,
  // sod_rules) · 0185 the governance signatures (signature_requests,
  // signature_events — the append-only evidence ledger) · 0186 the
  // v3.1/CR-46 registers (signing_authority_rules, board_resolutions,
  // contract_obligations) · 0187 the data-only grants block (the
  // FIFTEEN identity/governance keys + the TWO feature flags).
  "0182_identity_federation",
  "0183_governance_privacy",
  "0184_governance_audit",
  "0185_governance_signatures",
  "0186_governance_v31_registers",
  "0187_identity_governance_grants",
  // PHASE-058 (W-135 — T-03, dated 2026-12-08): the SSO login public
  // resolution — erp.sso_login_resolve (the pre-GUC email-domain
  // projection, the 0181 precedent: the login redirect + the callback
  // carry no session; the domain resolves the tenant + the ACTIVE
  // configuration). The chain 187 → 188; ZERO table delta.
  "0188_sso_login_public_resolution",
  // PHASE-058 (W-136 — T-04, dated 2026-12-08): the SCIM token public
  // resolution — erp.scim_token_by_hash (the pre-auth bearer projection,
  // the 0159 api_key_by_hash precedent: the /scim/v2 plane carries no
  // session — the presented token IS the credential). The chain
  // 188 → 189; ZERO table delta.
  "0189_scim_token_public_resolution",
  // PHASE-058 (W-136 — T-04, dated 2026-12-08): the SCIM-actor audit
  // floor — audit_events.actor_scim_token_id (the composite FK to
  // scim_tokens; the 0164 key-actor precedent VERBATIM: the provisioning
  // audit trails carry the TOKEN's identity — a scim uuid rides its own
  // axis, garbage still refuses at the api_keys FK). The chain
  // 189 → 190; ZERO table delta (an ALTER).
  "0190_scim_actor_audit",
  // PHASE-058 (W-146 — T-13b, CR-46 L1-19, 2026-12-09): the governance
  // notification category — the ADDITIVE widening ('governance' joins the
  // category CHECK domains of notifications + notification_prefs, the
  // union 25 → 26; the 0143/0155/0177 additive precedent verbatim — the
  // full union, never a narrowing, the 0172 lesson's own law). The
  // contract-obligation renewal/expiry alerts' deduped inbox records ride
  // the category (the once-per-event dedupe axes obligation +
  // next-due-date). The chain 190 → 191; ZERO table delta (an ALTER).
  "0191_governance_notification_category",
  // PHASE-059 (W-153 — T-01, dated 2026-12-09): the per-tenant
  // backup/export registers — tenant_backup_jobs + tenant_export_jobs
  // (H-19/TB-32's substrates: the snapshot export register with the
  // recorded drill timings + the portability bundle register with the
  // versioned schema manifest). The chain 191 → 192; catalog
  // 437 → 439.
  "0192_platform_tenant_backup",
  // PHASE-059 (W-153 — T-01, dated 2026-12-09): the public trust
  // surfaces — support_tickets + support_ticket_messages +
  // status_components + status_incidents + kb_articles (the FIVE
  // platform-scoped registers: the platform GUC the only RLS axis, the
  // public reads ride the definer projections at the service waves).
  // The chain 192 → 193; catalog 439 → 444.
  "0193_platform_trust",
  // PHASE-059 (W-153 — T-01, dated 2026-12-09): the platform ops
  // registers — tenant_quotas + archival_jobs + finops_cost_records
  // (the four-axis quota register with the BLOCK|WARN policy, the
  // cold-storage policy register with the restore path, the FinOps
  // ingestion with the idempotent natural key NULLS NOT DISTINCT).
  // The chain 193 → 194; catalog 444 → 447.
  "0194_platform_ops",
  // PHASE-059 (W-153 — T-01, dated 2026-12-09): the data-only grants
  // block — the TEN platform.* permission keys 431 → 441 (the 0060
  // law: platform_admin ONLY, never tenant-assignable) + the ONE
  // feature flag platform.ops_console on business+enterprise at the
  // declared neutral zero. The chain 194 → 195; catalog 447 (ZERO
  // table delta).
  "0195_platform_ops_grants",
  // PHASE-059 (W-156 — T-04, dated 2026-12-10): the ADDITIVE
  // notifications category widening — 'platform' joins the CHECK
  // domains of notifications.category + notification_prefs.category
  // (the union 24 → 25, the 0143/0155/0177/0191 additive precedent
  // verbatim; the auto-DR drill's drift/failure alerts are the FIRST
  // writer, landing in the SAME increment per the 0118/0123/0131/0143/
  // 0155/0177/0191 same-increment law; the later 059 writers — the
  // quota warnings, the sandbox expiry notices, the incident
  // publications — ride the same member per D-23). The chain 195 → 196;
  // catalog 447 (ZERO table delta, a widening only).
  "0196_platform_notification_category",
  // PHASE-059 (W-161 — T-09, D-09; the wave's own dated slot — the
  // in-flight precedent): THE APPEND-ONLY SUBSTRATE PURGE EXEMPTIONS —
  // THE FAMILY FIX: SIX guards (billing_events · journal_lines ·
  // partner_subledger_entries · cash_movements · tax_document_summaries
  // · stock_moves) admit DELETE only under erp.purge_mode (the
  // 0037/0038/0043 pattern verbatim; the sandbox-expiry cleanup rides
  // the offboarding substrate, and the substrate's FK-topological
  // delete uncovered the standing gap family: the guards raised for
  // EVERY DELETE, so the offboarding purge could never purge a tenant
  // with any of these rows). The chain 196 → 197; catalog 447 (ZERO
  // table delta, guard functions only); the Drizzle mirror unchanged
  // (functions live in SQL only).
  "0197_append_only_purge_exemptions",
  // PHASE-059 (W-162 — T-10, D-10; the wave's own dated slot — the
  // in-flight precedent, the 0181/0188/0189 public-resolution class):
  // THE STATUS PAGE PUBLIC RESOLUTION — the TWO pre-session SECURITY
  // DEFINER projections the public /status page reads through (the
  // 0193 contract's own landing: «the PUBLIC pages read through
  // SECURITY DEFINER projections — the pre-session public-resolution
  // functions land as their own dated in-flight slot WITH the service
  // wave, never here»): erp.public_status_components() + erp.
  // public_status_incidents(p_limit) — the show_publicly floor AT the
  // function (a dark component or an internal incident NEVER renders),
  // read-only, definer-owned. The chain 197 → 198; catalog 447 (ZERO
  // table delta, functions only); the Drizzle mirror unchanged
  // (functions live in SQL only).
  "0198_status_public_resolution",
  // PHASE-059 (W-163 — T-11, D-11/D-12; the wave's own dated slot — the
  // in-flight precedent, the 0181/0188/0189/0198 public-resolution
  // class): THE SUPPORT/KB PUBLIC RESOLUTION — the requester's
  // thread-access axis (support_tickets.requester_token_hash — the
  // hash-only-at-rest discipline, the partial unique, the show-once
  // law) + the FOUR pre-session SECURITY DEFINER projections (the
  // thread header + the thread messages with the SPAM moderation
  // floor AT the function; the published-only KB list + the
  // by-slug article with the review-ladder floor). The chain
  // 198 → 199; catalog 447 (a COLUMN on an existing 0193 table +
  // functions — NO new table); the Drizzle mirror gains the column.
  "0199_support_kb_public_resolution",
  // PHASE-059 (W-168 — T-16, D-19; the wave's own dated slot — the
  // edge-security wave's foundation slot): THE TENANT SESSION-PLANE IP
  // ALLOWLIST REGISTER — the 055 api_ip_allowlists exact-match
  // precedent EXTENDED to the tenant session plane per D-19's letter
  // ("the optional tenant-level allowlist enforced at the API
  // boundary, empty = allow-all, never CIDR, clear 403 errors") + THE
  // ONE permission key (tenancy.ip_allowlist.manage — the 0158
  // integration-admin class: the owner template only; the allowlist is
  // the lockout plane, hence its own key, never folded into
  // tenancy.settings.manage). The chain 199 → 200; catalog 447 → 448
  // (ONE table); the permissions drift 441 → 442 (the +1 key —
  // zero-drift, both sides together); the Drizzle mirror gains the
  // table.
  "0200_tenant_ip_allowlists",
  // PHASE-060 (W-174 — T-01, dated 2026-12-12): the Sales & CRM Depth
  // foundation slots (CR-30 — the master plan's six-slot shape, the
  // 059 five-plus-grants precedent). 0201 the CRM core (the stage
  // ladder + opportunities + the campaigns family — five tables,
  // 448 -> 453) · 0202 the sales targets + territories + forecasts
  // (four tables, 453 -> 457) · 0203 the pricing depth + rebates +
  // channels (five tables + the ADDITIVE campaigns.channel_id link,
  // 457 -> 462) · 0204 the sales fulfillment (drop_ship_links + the
  // ADDITIVE delivery-note scheduling columns, 462 -> 463) · 0205 the
  // portal + credit (portal_accounts + partner_credit_scores,
  // 463 -> 465) · 0206 the data-only grants block (the ELEVEN keys
  // 442 -> 453 zero-drift + the TWO flags crm.depth +
  // sales.customer_portal — the 0195 precedent; ZERO table delta).
  // The chain 200 -> 206.
  "0201_crm_core",
  "0202_sales_targets",
  "0203_pricing_depth",
  "0204_sales_fulfillment",
  "0205_portal_credit",
  "0206_crm_grants",
  // PHASE-060 (W-179 — T-06, dated 2026-12-12): the rebate accrual
  // purpose pair (the 0025 commission-pair precedent verbatim — the
  // master plan §0b's six-slot shape carried this SEVENTH data-only
  // slot as the wave's own disclosed delta): the TWO template markers
  // 2195 REBATE_ACCRUAL + 5255 REBATE_EXPENSE — G-75's journal pair
  // (DR REBATE_EXPENSE · CR REBATE_ACCRUAL at each period close through
  // the standing PostingService seam; existing tenants map once,
  // fail-closed PURPOSE_NOT_MAPPED until then). The chain 206 -> 207;
  // catalog 465 UNCHANGED (ZERO table delta; data-only on the already
  // mirrored chart_of_accounts_template).
  "0207_rebate_purposes",
  // PHASE-060 (W-180 — T-07, dated 2026-12-12): the price-resolution
  // trace columns (D-08's own letter — the ADDITIVE-ONLY law, the 0204
  // scheduling-columns precedent): quotation_lines.price_trace +
  // sales_order_lines.price_trace jsonb NULL — the resolution breadcrumb
  // frozen into the quote/order document at creation (the precedence
  // never silently changes a posted invoice). The chain 207 -> 208;
  // catalog 465 UNCHANGED (two ADDITIVE columns, never new tables);
  // the Drizzle mirror gains the two columns.
  "0208_price_trace",
  // PHASE-060 (W-182 — T-09, dated 2026-12-12): the sales-channel axis
  // (D-10's own law — NEW documents bind the 0203 §3 registry by id;
  // the legacy sales_invoices.channel text column rides verbatim, the
  // historical documents immutable): sales_invoices.sales_channel_id
  // uuid NULL + the registry FK (ON DELETE RESTRICT) + the (tenant,
  // channel) probe index + THE SEED — the two standing free-text values
  // STANDARD/POS mapped to registry rows for every tenant idempotently
  // (the seed's own note records the mapping). The chain 208 -> 209;
  // catalog 465 UNCHANGED (ONE ADDITIVE column, never a new table);
  // the Drizzle mirror gains the column.
  "0209_sales_channel_axis",
  // PHASE-060 (W-184 — T-11, dated 2026-12-12): the drop-ship plane (D-12
  // + golden G-76 — the 0204 §1 chain register's OWN service wave): the
  // sales order line's fulfillment_mode flag (STANDARD | DROP_SHIP — the
  // ADDITIVE axis; every historical line rides the STANDARD default
  // verbatim, never rewritten) + THE TRANSIT MARKER (2196 DROP_SHIP_TRANSIT
  // — the 0207 rebate-pair precedent: the credit leg of the G-76
  // ship-confirm journal; existing tenants map once, fail-closed
  // PURPOSE_NOT_MAPPED until then) + THE PERMISSION KEY (sales.drop_ship —
  // the 0206 grants-block shape, keys-seed-first; the FIVE routes bind at
  // this wave's controller). The chain 209 -> 210; catalog 465 UNCHANGED
  // (ONE ADDITIVE column, never a new table); the drift 453 -> 454; the
  // Drizzle mirror gains the column.
  "0210_drop_ship_plane",
  // PHASE-060 (W-186 — T-13, dated 2026-12-12): the customer-portal plane
  // (D-14 + D-01 — the 0205 §1 account register's OWN service wave): the
  // login's pre-GUC probe (erp.portal_resolve_account — the 0058
  // agency-token precedent) + the session-resolution re-read
  // (erp.portal_resolve_session_account — the suspended-account
  // revocation floor) + the typed dispute category
  // (support_tickets' 0193 category CHECK widened additively with
  // INVOICE_DISPUTE — the 059 support pipeline's own plane, never a second
  // ticket table). The chain 210 -> 211; catalog 465 UNCHANGED (NO new
  // tables); the drift 454 UNCHANGED (the portal keys landed at 0206);
  // ROUTE_PERMISSIONS 1,684 -> 1,689 (the admin console's FIVE
  // portal.customer_accounts rows) + PUBLIC_ROUTES 30 -> 31 (the ONE
  // public login); the portal-session routes ride their OWN Bearer plane
  // — the SCIM class.
  "0211_portal_plane",
  // PHASE-061 (W-193 — T-01, dated 2026-12-12): the POS & Retail Depth
  // foundation (CR-31 — the master plan §0b's FOUR slots; the 0201/0205
  // table-slot precedent): 0212 the loyalty core (loyalty_programs +
  // loyalty_accounts + loyalty_transactions + the LOYALTY purpose
  // markers 2197/5256 — G-77's own substrate) · 0213 the gift cards
  // (gift_cards + gift_card_transactions + the GIFT CARD purpose
  // markers 2198/4910 — INV-044's own register; the balance >= 0
  // CHECK the floor of last resort) · 0214 the POS extension
  // (pos_api_tokens — the 055 api_keys scoped-token precedent + the
  // per-station pos_hardware_profiles) · 0215 the data-only grants
  // block (the 0206 precedent: the FIVE keys pos.loyalty/gift_cards/
  // hardware/api_tokens/e_receipts — the drift 454 -> 459 zero-drift
  // from the first increment + the pos.retail_suite flag on
  // business+enterprise). The chain 211 -> 215; catalog 465 -> 472
  // (+7 tables); ROUTE_PERMISSIONS 1,693 UNCHANGED (keys-seed-first —
  // the routes land with the service waves per the 0169 §3 precedent).
  "0212_loyalty",
  "0213_gift_cards",
  "0214_pos_ext",
  "0215_pos_grants",
  // PHASE-061 (W-198 — T-06, dated 2026-12-13): THE HONEST FIFTH SLOT —
  // 0216 the e-receipt outbox source type (POS_E_RECEIPT joins the
  // source_type union, 10 → 11 members — the 0170/0174/0177 ADDITIVE
  // full-union re-expression). DATA-ONLY (zero tables — the catalog 472
  // UNCHANGED; zero RLS rows; the grants stand at 0215). The master
  // plan's D-01 "no fifth slot" claim was about TABLE slots; the outbox
  // CHECK widening is the seam's own demand — disclosed at the
  // migration's own header. The chain 215 → 216.
  "0216_pos_e_receipt",
  // PHASE-061 (W-199 — T-07, dated 2026-12-13): THE HONEST SIXTH SLOT —
  // 0217 the external-POS token resolution (erp.pos_api_token_by_hash —
  // the 055 0159 api_key_by_hash precedent verbatim adapted: the
  // pre-tenant exact-hash SECURITY DEFINER projection; RLS cannot
  // serve the lookup, the tenant GUC is the resolution's OUTPUT).
  // DATA-ONLY (zero tables — the catalog 472 UNCHANGED; ONE function +
  // grants; the 0216 fifth-slot class). The chain 216 → 217.
  "0217_pos_ext_push",
  // PHASE-061 (W-202 — T-11/T-12, dated 2026-12-13): THE HONEST SEVENTH
  // SLOT — 0218 the hardware ACTIVE-unique repair (the 0214 full unique
  // contradicted its own documented "exactly ONE ACTIVE" law: drop the
  // constraint, recreate the SAME NAME as a partial unique index scoped
  // to the ACTIVE rows; the soft-active law restored — inactive rows
  // co-exist as frozen history). ZERO tables (the catalog 472
  // UNCHANGED), zero RLS rows, zero grants. The chain 217 → 218.
  "0218_hardware_active_unique",
  // PHASE-061 (W-203 — T-13, dated 2026-12-13): THE EIGHTH SLOT —
  // 0219 the retail template manifest enablement (the plan's §0b
  // letter; the 0122 §5c guarded jsonb_set procedure): the STORED
  // registry row for industry.retail gains the `pos.retail_suite`
  // flag in its required_feature_keys — the canonical contracts
  // manifest + the docs machine mirror + the layer-fixtures
  // transcription move in the SAME increment (the coherent-change
  // law). DATA-ONLY: zero tables (the catalog 472 UNCHANGED), zero
  // RLS rows, zero grants. The chain 218 → 219.
  "0219_retail_manifest_enablement",
  // PHASE-062 (W-209 — T-01, dated 2026-12-13): the UX Excellence &
  // Document Depth foundation's NINE slots (the master plan's §0b
  // honest inventory — TWELVE new tables + FOUR additive extensions):
  // 0220 the UX foundation (user_ui_preferences + tenant_branding) ·
  // 0221 the UX lists (the report_views EXTENSION — the column-chooser/
  // sort/default columns + document_drafts + bulk_operations) ·
  // 0222 the UX records (record_comments + the file_objects EXTENSION
  // — folder/supersedes) · 0223 the UX print (the print_templates
  // EXTENSION — doc_type/layout/watermark/draft_stamp/barcode_qr +
  // print_events + barcode_label_templates) · 0224 the UX guidance
  // (onboarding_checklist_states + changelog_entries + problem_reports)
  // · 0225 the UX locale packs (locale_packs) · 0226 the UX realtime
  // (the notifications EXTENSION — the 'ux' category member, the union
  // 25 → 26, + delivered_at/seen_at/payload) · 0227 the UX sync
  // conflicts (sync_conflict_resolutions) · 0228 the data-only grants
  // block (the EIGHT ux./platform. keys, the drift 459 → 467, + the
  // FOUR feature flags — the 0215 precedent). The catalog 472 → 484.
  "0220_ux_foundation",
  "0221_ux_lists",
  "0222_ux_records",
  "0223_ux_print",
  "0224_ux_guidance",
  "0225_ux_locale",
  "0226_ux_realtime",
  "0227_ux_sync_conflicts",
  "0228_ux_grants",
  // PHASE-063 (W-230 — the plan-own foundation wave, dated 2026-12-14):
  // the Gulf & Arabic Differentiators foundation's THREE slots (the
  // master plan's §0b honest inventory — FIVE new tables + ONE additive
  // extension): 0229 the localization seasons (season_packs +
  // season_demand_profiles + the user_ui_preferences EXTENSION — the
  // additive calendar column, D-02's honest re-bind: 062 stored the
  // numerals flag only, rendered nothing) · 0230 the Islamic finance
  // (islamic_finance_products + islamic_finance_contracts +
  // islamic_finance_installments — no interest by construction, G-79's
  // own register) · 0231 the data-only grants block (the FIVE
  // localization keys, the drift 467 → 472, + the FIVE feature flags
  // (with the localization.hijri.prayer-hints sub-flag riding its
  // parent family's grant, disclosed) — the 0215/0228 precedent). The
  // catalog 484 → 489; the chain 228 → 231.
  //
  // PHASE-063 (W-244 — the full local gates DB sweep, dated 2026-12-15):
  // 0232 the DATA-ONLY KEY-SHAPE CORRECTION (the 0028/0030/0031
  // correction pattern): the 0231 hyphenated sub-flag
  // `localization.hijri.prayer-hints` violated the entitlements
  // key-shape floor ck_entitlements_feature_key_shape (0006 — underscore
  // segments ONLY, the F1 law; the third instance of the class after
  // the 0122-era `ic-trade` → `ic_trade` and the 0152 `bi-feeds` →
  // `bi_feeds`) — every entitlement materialization on the
  // business/enterprise plans failed (registration/trial/sandbox/plan
  // change; the W-244 sweep's eight RED chunks, all one root cause);
  // the correction renames the key `prayer_hints` at every site (this
  // chain + feature-catalog.ts + the e3 spec pin + the web flag
  // constant + the product docs — the 0152/W-134 same-increment law).
  // Data-only: zero tables, the drift 472 and the catalog 489 unchanged;
  // the chain 231 → 232.
  "0229_localization_seasons",
  "0230_localization_islamic_finance",
  "0231_localization_grants",
  "0232_localization_prayer_hints_key",
  // PHASE-064 (W-248 — T-01, the foundation wave, dated 2026-12-16): the
  // AI Copilot & Intelligent Automation family (CR-34 — the
  // register-recorded reversal of the documented non-goal #9): 0233 the
  // AI core (the FOUR tenant-scoped tables ai_settings/ai_interactions/
  // ai_suggestions/ai_cost_ledgers — the INV-045 guardrails as schema
  // floors: the opt-in DEFAULT FALSE, the append-only audit + cost
  // ledgers INSERT+SELECT only, the fail-closed zero cap) · 0234 the
  // data-only grants block (the FIVE ai.* keys — the drift 472 → 477
  // zero-drift from the first increment + the THREE underscore-segment
  // feature flags ai.copilot/ai.ocr/ai.suggest on business+enterprise,
  // default OFF at the service floor — the 0215/0228/0231 precedent).
  // The catalog 489 → 493; the chain 232 → 234.
  "0233_ai_core",
  "0234_ai_grants",
  // PHASE-064 (W-250 — T-03, dated 2026-12-16): 0235 the DATA-ONLY outbox
  // source-type extension (the 0170 correction pattern) — the AI
  // cost-cap operator notice's seam 'AI_COST_ALERT' joins the
  // delivery-evidence source catalog. THE HONEST CATCH: the plan's own
  // D-01 said TWO slots (the chain 232 → 234); the W-250 DB window
  // caught the closed CHECK refusing the new member at the first
  // notice insert — the third data-only slot lands in the SAME
  // increment as the writer that needs it. Zero tables; the catalog
  // 493 and the drift 477 unchanged; the chain 234 → 235.
  "0235_ai_outbox_source_type",
  // PHASE-065 (W-268 — T-01, the foundation wave, dated 2026-12-17):
  // the FOUR growth slots (the master plan's D-01 bind — CR-35, the
  // Growth Platform & Customer Success family): 0236 the channel
  // family (FIVE tables: referral_codes + reward_credits
  // tenant-scoped via apply_tenant_policy; partner_accounts +
  // partner_tenant_links + partner_commission_statements
  // platform-scoped via the 0193 platform_scope_only law) · 0237 the
  // telemetry family (FOUR tables: growth_settings + usage_events
  // tenant-scoped — the closed-vocabulary CHECK + NO payload column,
  // the D-11 structural privacy law; customer_health_scores +
  // announcement_campaigns platform-scoped) · 0238 the public
  // feedback family (TWO tables: feature_requests +
  // feature_request_votes — the one-vote-per-fingerprint uq) · 0239
  // the data-only grants block (the SIX keys → the drift 477 → 483
  // zero-drift from the first increment; platform_admin template
  // grants ONLY; the TWO all-plans flags growth.referrals +
  // growth.tips — the 0215/0228/0231/0234 precedent, keys-seed-first).
  // The catalog 493 → 504; the chain 235 → 239.
  "0236_growth_channel",
  "0237_growth_telemetry",
  "0238_growth_feedback",
  "0239_growth_grants",
  // PHASE-065 (W-269 — T-02, dated 2026-12-17): 0240 the referral
  // signup resolution + the reward-credit payment channel (the in-flight
  // addition law — the 0170/0235 precedents verbatim: the W-268
  // foundation declared FOUR slots 0236–0239; this slot is the referral
  // engine's own addition, ZERO table delta, the chain 239 → 240):
  // §1 erp.referral_code_by_code(text) — the pre-GUC signup resolution
  // (the register DTO's anonymous code cannot resolve through RLS: the
  // referrer's tenant is the resolution's OUTPUT — the 0170
  // payment_link_by_token + 0159 api_key_by_hash class, erp_definer
  // BYPASSRLS owner, EXECUTE to erp_app only, the ACTIVE floor AT the
  // function); §2 the subscription_invoices paid_via CHECK gains
  // 'reward_credit' (D-07: the application rides the EXISTING
  // settlement path, paidReference = the ledger row id — the additive
  // CHECK re-expression, the 0162/0170 class). The drift 483 and the
  // catalog 504 unchanged; ROUTE_PERMISSIONS 1,792 → 1,793 lands in the
  // same increment.
  "0240_referral_signup_resolution",
  // PHASE-065 (W-270 — T-03, dated 2026-12-17): 0241 the partner
  // aggregate resolution (the in-flight addition law — the 0198/0240
  // precedent verbatim: ZERO TABLE DELTA, functions only, the chain
  // 240 → 241; ENTITY_CATALOG stays 504, the drift 483 unchanged):
  // §1 erp.growth_partner_commission_revenue(uuid, date, date) — THE
  // PLATFORM-GUARDED COMMISSION REVENUE FOLD (D-04: the attributed
  // tenants' subscription_invoices PAID/OPEN inside the window ride a
  // SECURITY DEFINER projection — never a policy widening on a tenant
  // table — with the in-body erp.platform_scope_active() guard: the
  // cross-tenant fold REFUSES outside a platform-scope transaction;
  // the single-currency assumption documented at the function's own
  // COMMENT — the max-revenue currency group, the PLACEHOLDER billing
  // reality is single-currency) · §2 erp.growth_partner_portal_tenants
  // (uuid) — THE CONSENT-GATED PORTAL PROJECTION (D-09, acceptance #3's
  // own floor: the consent join INSIDE the function — a link without a
  // recorded consent row NEVER returns tenant data, structurally; the
  // return columns are name/plan/lifecycle stage/health band ONLY —
  // no business data by construction, asserted by the W-270 DB spec's
  // column-set check). Both functions erp_definer-owned (the BYPASSRLS
  // definer role — the 0240 ownership law), EXECUTE to erp_app only.
  // ROUTE_PERMISSIONS 1,793 → 1,800 (+7 — the partner console API)
  // lands in the same increment.
  "0241_partner_aggregate_resolution",
  // PHASE-065 (W-271 — T-04, dated 2026-12-17): 0242 the partner
  // branding (the in-flight addition law — the 0198/0240/0241
  // precedent verbatim: ZERO TABLE DELTA — ONE COLUMN on the 0236
  // partner_accounts register + ONE definer projection, the chain
  // 241 → 242; ENTITY_CATALOG stays 504 — the partner_accounts row's
  // columns summary extended in the same increment; the drift 483
  // unchanged — no keys): §1 partner_accounts."brand" jsonb — the
  // reseller's own white-label brand {primaryColor, logoUrl, tagline}
  // (D-10: the 062 tenant_branding shape precedent — the HEX floor +
  // the enabled floor "a color or a logo", BOTH as CHECKs here; set
  // from the console plane only, the partner portal is read-only) ·
  // §2 erp.public_branding_by_name(text) — THE PRE-AUTH PUBLIC
  // BRANDING RESOLUTION (D-10's seam + D-17's definer law; the 062
  // plain-SQL read was inert pre-auth under FORCE RLS — the W-271
  // catch, disclosed at the projection's own site: this function is
  // both the fix and the white-label fallback's read path, returning
  // the resolution materials — the tenant's own enabled branding +
  // the earliest-attributed ACTIVE partner's brand + the plan-allow
  // flag; the three-way composition is the ux service's pure floor).
  // The definer role owns it (the 0240 ownership law), EXECUTE to
  // erp_app only. PUBLIC_ROUTES 34 → 35 (+1 — POST /api/v1/partner/
  // login) lands in the same increment; ROUTE_PERMISSIONS unchanged
  // (the partner plane rides its own Bearer resolution — the 060
  // portal class).
  "0242_partner_branding",
  // PHASE-065 (W-274 — T-07, dated 2026-12-18): 0243 the growth revenue
  // folds (the in-flight addition law — the 0198/0240/0241/0242
  // precedent verbatim: ZERO TABLE DELTA, functions only, the chain
  // 242 → 243; ENTITY_CATALOG stays 504, the drift 483 unchanged):
  // §1 erp.growth_mrr_fold(date) — THE PLATFORM-GUARDED MRR/ARR FOLD
  // (D-04: the subscription_invoices PAID/OPEN covering the month ride
  // a SECURITY DEFINER projection with the in-body
  // erp.platform_scope_active() guard; THE MRR NORMALIZATION — the
  // monthly share = amount ÷ GREATEST(1, ROUND((period_end −
  // period_start + 1) ÷ 30)), the engine's own 30-day-month arithmetic:
  // monthly invoices count their full amount, ANNUAL invoices count
  // amount ÷ 12 amortized, odd lengths the nearest 30-day multiple,
  // all disclosed at the function's own COMMENT; ARR = MRR × 12;
  // active_tenants = the distinct covering tenants; currency = the
  // max-MRR currency group — the 0241 single-currency assumption) ·
  // §2 erp.growth_churn_cohorts_fold(date, date) — THE CHURN + COHORTS
  // FOLD (the shared two-shape table: month rows [active_at_start ·
  // churned — the current-state ladder's own status IN (SUSPENDED,
  // CANCELLED), SUSPENDED counts as churned for the dashboard, dated
  // by the row's own updated_at — the only dating a current-state
  // register carries, disclosed] + cohort rows [the tenants'
  // created_at month with the retained-MRR fold at the window's anchor
  // month — the same 30-day normalization]) · §3
  // erp.growth_revenue_reconcile(date) — THE D-15 MRR RECONCILIATION
  // (invoice_sum = the raw line-by-line monthly-share sum of the
  // covering invoices OF the dominant currency vs fold_mrr = the
  // fold's aggregate; tie = exact equality — a genuinely
  // mixed-currency month breaks the tie and the tie is the caller's
  // block-on-fail growth.mrr-tie assertion's own input). All three
  // erp_definer-owned (the BYPASSRLS definer role — the 0240 ownership
  // law), EXECUTE to erp_app only.
  "0243_growth_revenue_folds",
  // PHASE-065 (W-275 — T-08, dated 2026-12-18): 0244 the growth
  // adoption fold (the in-flight addition law — the 0198/0240/0241/
  // 0242/0243 precedent verbatim: ZERO TABLE DELTA, functions only,
  // the chain 243 → 244; ENTITY_CATALOG stays 504, the drift 483
  // unchanged): §1 erp.growth_feature_adoption_fold(timestamptz,
  // timestamptz) — THE PLATFORM-GUARDED FEATURE-ADOPTION FOLD (D-04:
  // the usage_events 0237 telemetry register's cross-tenant fold —
  // per (module, event_key): the event count + the distinct active
  // tenants + the dominant plan_key dim at occurrence — rides a
  // SECURITY DEFINER projection with the in-body
  // erp.platform_scope_active() guard; THE WINDOW — half-open
  // [p_from, p_to) over occurred_at, the caller binding the
  // from-date's UTC start-of-day + the to-date's next-day UTC
  // start-of-day so the to-day is covered in full; THE DOMINANT
  // PLAN DIM — the most-frequent NON-NULL plan_key, ties by the
  // lowest code for a stable pick, a group with no non-null dim
  // rendering the honest NULL [the W-272 disclosure: the live emit
  // arms omit planKey]; the NULL module dim renders as its own
  // group — the honest absent, never a silently dropped row) ·
  // §2 NO NEW FUNCTION FOR HEALTH: the growth.customer-health
  // contract reads customer_health_scores through the W-273 store's
  // own board read (listCustomerHealthScores — ONE path; this slot
  // adds no health function, no health table contact). erp_definer-
  // owned (the BYPASSRLS definer role — the 0240 ownership law),
  // EXECUTE to erp_app only.
  "0244_growth_adoption_folds",
  // PHASE-065 (W-276 — T-09, dated 2026-12-18): 0245 the growth
  // campaign-delivery DATA-ONLY slot (the 0235 data-only-correction
  // precedent class; ZERO TABLES, ZERO FUNCTIONS — only the two closed
  // CHECK vocabularies the campaign writer needs, widened WITH the
  // writer per the same-increment law; the chain 244 → 245):
  // §1 the notifications category union 26 → 27 — 'growth' joins BOTH
  // CHECK domains (notifications.category +
  // notification_prefs.category, the 0226 both-domains law): the
  // campaign's in-app inbox rows ride the 062 InboxService under the
  // category 'growth', the per-user channel preferences riding the
  // SAME member (in-app off → no row; email off → no send — the
  // substrate's own prefs law) · §2 the outbox source-type catalog —
  // 'GROWTH_CAMPAIGN' joins ck_outbound_messages_source_type (the
  // 0170/0235 precedent): the campaign's EMAIL leg carries
  // (source_type, source_id) = ('GROWTH_CAMPAIGN', the campaign id) —
  // the outbox row IS the campaign's email delivery evidence (the
  // PAYMENT_LINK/CARRIER_SHIPMENT/REPORT_ALERT/POS_E_RECEIPT/
  // AI_COST_ALERT delivery-evidence seam class), the idempotence
  // probe reading on the triple (source_type, source_id, recipient).
  "0245_growth_campaign_delivery",
  // PHASE-065 (W-278 — T-11, dated 2026-12-18): the public changelog
  // feed's own in-flight slot — the published-only SECURITY DEFINER
  // projection over the platform tenant's own 062 changelog_entries
  // rows (the 0198/0199 public-lane precedent class; ZERO tables —
  // functions only; D-18's bind: the feed REUSES the 062 register,
  // never a second register).
  "0246_trust_public_changelog",
  // PHASE-065 (W-279 — T-12, dated 2026-12-18): the feedback board's
  // public surfaces' own in-flight slot — the 0238 header's own deferred
  // projections (the public board read + the public submit + the public
  // vote acts, D-19; ZERO tables — functions only, the 0006 definer-write
  // precedent class for the two public acts).
  "0247_feedback_public_surfaces",
  // PHASE-065 (W-281 — T-14, dated 2026-12-18): the referrals console
  // register's own in-flight slot — the W-269 referral engine's own
  // deferred console wave (the referral-service header's own letter
  // «the console routes ride their own console waves»; the 0198/0240/
  // 0241/0242/0243/0244/0245/0246/0247 precedent verbatim: ZERO TABLE
  // DELTA, functions only, the chain 247 → 248; the ENTITY_CATALOG
  // stays 504, the drift 483 unchanged — the growth.referrals.manage
  // key was seeded at 0239): §1 erp.platform_referral_register(integer)
  // — THE PLATFORM-GUARDED CROSS-TENANT REGISTER READ (D-04: the
  // referral_codes + reward_credits registers are tenant-scoped by the
  // 0236 RLS law, so the console's cross-tenant board rides a SECURITY
  // DEFINER projection with the in-body erp.platform_scope_active()
  // guard — the visible columns [the code row's own shape + the
  // referrer's credit SUM — the D-07 fold over the append-only
  // ledger] · the created_at DESC order with the id tiebreak · the
  // limit clamped in-function 1..100 / default 50, the 0247 board's
  // own belt) · §2 NO DEFINER WRITE (disclosed — the D-04
  // per-operation reading: the console's generate act is a per-tenant
  // act; the W-269 generateCode already enters the target tenant's
  // plane through withPlatformScope + withTenantOnTx, so RLS admits
  // the insert by construction — no definer write, no write grant,
  // ZERO table grants). erp_definer-owned (the BYPASSRLS definer
  // role — the 0240 ownership law), EXECUTE to erp_app only.
  "0248_referral_console_register",
  // PHASE-066 (W-286 — T-01, the foundation wave, dated 2026-12-18;
  // CR-42 — the master plan's D-01 envelope, the 065 four-slot
  // precedent): the FIVE slots 0249…0253, strictly increasing, this
  // same increment with the _journal.json entries + the Drizzle
  // mirrors — 0249 the estimate-family core (related_party_relations ·
  // government_grants · provisions · provision_movements [append-only,
  // D-03] · contingencies [disclosure-only, never recognized]) · 0250
  // the impairment family (cgus + impairment_tests [append-only result
  // rows, D-03] + goodwill_records [D-07 empty-capable] + the assets
  // additive columns for IFRS 5 held-for-sale + IAS 40 investment
  // property) · 0251 the going-concern assessment register (D-16) ·
  // 0252 the ECL pair (ecl_rates [the ar.aging buckets VERBATIM, the
  // D-13 DATA-SLOT law + the NOT-NULL source evidence — the BR-113
  // worksheet law] + ecl_runs [append-only, D-03]) · 0253 the
  // data-only grants block (the ELEVEN ifrs keys + the TWO feature
  // flags ifrs.measurements + ifrs.disclosures + the role-template
  // grants + the plan array_cat — the 0239 pattern verbatim). The
  // catalog 504 → 515 · TENANT_TABLES_REGISTRY 466 → 477 · the drift
  // 483 → 494 (zero-drift from the first increment) · ROUTE_PERMISSIONS
  // 1,822 UNCHANGED (keys-seed-first).
  "0249_ifrs_measurement_core",
  "0250_ifrs_impairment_family",
  "0251_ifrs_going_concern",
  "0252_ifrs_ecl",
  "0253_ifrs_grants",
  // PHASE-066 (W-288 — T-03, CR-42, dated 2026-12-18): the
  // data-only government-grant purpose trio — GRANT_RECEIVABLE (1185,
  // the recognition debit leg) · GRANT_DEFERRED_INCOME (2191, the IAS
  // 20 deferred-income liability) · GRANT_INCOME (4940, the monthly
  // release's credit leg + the BR-111 forfeiture clawback) — the 0207
  // rebate-pair precedent verbatim (the chart_of_accounts_template is
  // the only touched register; the grants register carries NO account
  // columns by design — the per-grant election is a METHOD, never an
  // account pick, so the posting legs resolve through the purpose
  // family; the DEDUCTION_FROM_ASSET netting leg rides the tenant's
  // designated asset account at the act, the G-64 explicit-account
  // discipline). The DEDUCTION netting + the D-06 manual-fallback
  // schedule's shapes documented at the grants service; the
  // JOURNAL_RULES canon rows land at the W-296 goldens writer (D-09 —
  // the grant shapes carry NO golden number of their own). ENTITY
  // catalog 515 UNCHANGED · drift 494 UNCHANGED · ROUTE_PERMISSIONS
  // 1,828 → 1,836 at this wave's routes.
  "0254_gov_grant_purposes",
  // PHASE-066 (W-289 — T-04, CR-42, dated 2026-12-18): the data-only
  // HFS/IP purpose trio — HFS_VALUATION_ADJUSTMENT (1215, the IFRS 5
  // contra-asset carrying the net Σ write-downs − Σ BR-112-capped
  // reversals; NEVER the category FA/ACCUM accounts, so the RC-10
  // register↔GL algebra stays intact by construction) ·
  // HFS_WRITE_DOWN_LOSS (5920, the IFRS 5 remeasurement expense) ·
  // RENTAL_INCOME (4210, the IAS 40.75(d) disclosure pack's own
  // derivation source — the posted lines on the mapped account, the
  // engine's own journals) — the 0254 precedent verbatim
  // (chart_of_accounts_template the only touched register; the assets
  // register carries NO account columns by design — the 0250 §4
  // additive column family is the status/checklist surface, the
  // posting legs resolve through the purpose family; the IP
  // fair-value update rides the EXISTING 026 revaluation machinery —
  // the service CALLS RevaluationService, never a second path). The
  // HFS write-down/reversal shapes documented at the service header;
  // the JOURNAL_RULES canon rows land at the W-296 goldens writer.
  // ENTITY catalog 515 UNCHANGED · drift 494 UNCHANGED ·
  // ROUTE_PERMISSIONS 1,836 → 1,845 at this wave's NINE routes.
  "0255_hfs_ip_purposes",
  // PHASE-066 (W-290 — T-05, CR-42, dated 2026-12-19): the impairment
  // family's own slot — (1) the D-15 APPEND-ONLY ALLOCATION LEDGER
  // cgu_asset_allocations (the 0250 §1 header's own promise «the
  // append-only allocation history its own ledger» landing with its
  // writer wave: one row per asset→CGU window with the REQUIRED
  // documented rationale + the one-open-window partial unique index;
  // the window close is the single sanctioned UPDATE [effective_to
  // ONCE], the identity facts INSERT-only, NO app-role DELETE) + (2)
  // THE PURPOSE PAIR — IMPAIRMENT_LOSS (5930, the IAS 36 expense —
  // the debit leg of every loss journal + the credit leg of every
  // BR-109-capped reversal; the 5910/5920 siblings) ·
  // ACCUMULATED_IMPAIRMENT (1225, the impairment contra-asset
  // carrying the net Σ losses − Σ reversals per asset — the 1220
  // accumulated-depreciation + 1215 HFS sibling shape; NEVER the
  // category FA/ACCUM accounts, so the RC-10 register↔GL algebra
  // stays intact by construction) — the 0254/0255 precedent verbatim
  // (chart_of_accounts_template + the new ledger table; the
  // impairment_tests register carries NO account columns by design —
  // the posting legs resolve through the purpose family; the G-81
  // loss + G-82 capped-reversal shapes documented at the migration
  // + the service, the JOURNAL_RULES canon rows land at the W-296
  // goldens writer). ENTITY catalog 515 → 516 · TENANT_TABLES_REGISTRY
  // 477 → 478 · drift 494 UNCHANGED (the keys seeded at 0253) ·
  // ROUTE_PERMISSIONS 1,845 → 1,859 at this wave's FOURTEEN routes.
  "0256_ifrs_impairment_purposes",
  // PHASE-066 (W-291 — T-06, CR-42, dated 2026-12-19): the goodwill
  // register's own slot — (1) the D-15 APPEND-ONLY GOODWILL→CGU
  // ALLOCATION LEDGER goodwill_cgu_allocations (the 0256
  // cgu_asset_allocations pattern verbatim: one row per window with
  // the REQUIRED documented rationale + the one-open-window partial
  // unique index; the window close is the single sanctioned UPDATE
  // [effective_to ONCE], the identity facts INSERT-only, NO app-role
  // DELETE; the reallocation act requires the
  // ifrs.impairment.approve authority at the W-291 service — a CGU's
  // membership IS its definition) + (2) THE ANNUAL-TEST DUE-DATE
  // REGISTER goodwill_records.next_annual_test_at (date, NULL = the
  // cadence not yet set — the tenant's own scheduling act, never a
  // default; the annual test over zero goodwill completes with the
  // honest no-balances result — the D-07 sequencing law: the balances
  // populate only when 067 records business combinations; test-only,
  // NO amortization — the IFRS 3 law). NO purposes this slot (the
  // register posts NOTHING — the W-290 impairment acts own every
  // goodwill journal through the standing engine; the accumulated
  // impairment column is the read-only fold their postings move).
  // ENTITY catalog 516 → 517 · TENANT_TABLES_REGISTRY 478 → 479 ·
  // drift 494 UNCHANGED (the key seeded at 0253) ·
  // ROUTE_PERMISSIONS 1,859 → 1,871 at this wave's TWELVE routes.
  "0257_goodwill_annual_test",
  // PHASE-066 (W-292 — T-07, CR-42, dated 2026-12-19): the provisions
  // + contingencies family's own slot — THE PURPOSE PAIR (the
  // 0254/0255/0256 precedent verbatim, data-only): PROVISION_LIABILITY
  // (2192, the IAS 37 provision liability — the credit leg of every
  // ADDITION journal + the debit leg of every USE/RELEASE journal +
  // the reversal-mirror's leg; the 2191 GRANT_DEFERRED_INCOME sibling
  // under 2100) · PROVISION_EXPENSE (5940, the provision charge — the
  // debit leg of every ADDITION [IAS 37.53's own letter] + the credit
  // leg of every USE/RELEASE; the 5930 IMPAIRMENT_LOSS sibling under
  // 5000; NEVER the 054 CIT provision's own 5970 pair — distinct
  // purposes, distinct codes). The G-83 addition/use/release shapes
  // documented at the migration + the service, the JOURNAL_RULES canon
  // rows land at the W-296 goldens writer. The registers themselves
  // (provisions + provision_movements + contingencies) landed at the
  // 0249 foundation — the movements ledger is the D-03 append-only
  // fact ledger (INSERT + SELECT only, corrections are reversing
  // movements), the contingencies register is DISCLOSURE-ONLY by
  // construction (no journal link column exists on it at all — a
  // possible obligation is never recognized, never posted). ENTITY
  // catalog 517 UNCHANGED · drift 494 UNCHANGED (the
  // ifrs.provisions.manage key seeded at 0253) · ROUTE_PERMISSIONS
  // 1,871 → 1,890 at this wave's NINETEEN routes.
  "0258_provision_purposes",
  // PHASE-066 (W-294 — T-13, CR-42/R-01, dated 2026-12-19): the ECL
  // engine's own slot — THE PURPOSE PAIR (the 0258 precedent verbatim,
  // data-only): ECL_ALLOWANCE (1196, the IFRS 9 expected-credit-loss
  // allowance — the CONTRA-ASSET standing against the AR control 1130:
  // the credit leg of every ECL CHARGE journal + the debit leg of every
  // ECL RELEASE journal; typed ASSET the 1225 ACCUMULATED_IMPAIRMENT
  // contra-asset precedent, riding the current-assets family 1100 —
  // IFRS 9.5.2's own presentation: the allowance NETS the receivable,
  // never a second liability) · ECL_EXPENSE (5950, the expected-credit-
  // loss charge — the debit leg of every CHARGE [IFRS 9.5.5.15's own
  // letter: the impairment loss recognized in profit or loss] + the
  // credit leg of every RELEASE; the 5930 IMPAIRMENT_LOSS · 5940
  // PROVISION_EXPENSE siblings under 5000; NEVER the 054 CIT
  // provision's own 5970 pair — distinct purposes, distinct codes).
  // The G-84 charge/release shapes (ONE journal per run — the 0252 §2
  // direction law, the charge OR the release, never both) documented at
  // the migration + the service, the JOURNAL_RULES canon rows land at
  // the W-296 goldens writer. The registers themselves (ecl_rates +
  // ecl_runs) landed at the W-286 foundation's 0252 — the runs ledger
  // is the D-03 append-only fact ledger (INSERT + SELECT only,
  // re-runs are NEW rows), the rates register the BR-113 worksheet
  // law (every rate carrying its NOT-NULL source evidence at the
  // schema floor). The movement is DISCLOSED in the provisions
  // family's movement schedule (the §2.10 letter — the W-295
  // ifrs.provision-movements contract's own feed), never a second
  // provisions ledger, never a re-post. ENTITY catalog 517 UNCHANGED ·
  // drift 494 UNCHANGED (the ifrs.ecl.manage key seeded at 0253, this
  // wave's routes its first consumers) · ROUTE_PERMISSIONS
  // 1,898 → 1,907 at this wave's NINE routes.
  "0259_ecl_purposes",
  // PHASE-067 (W-302 — T-01, the foundation wave, CR-43, dated
  // 2026-12-19): the IFRS Advanced Compliance II family's SIX slots —
  // the business/ownership/disclosure family (L2-06 IFRS 3 · L2-07
  // IFRS 2 · L2-08/L2-09 IAS 19 · L2-10 IAS 29 · L2-16 IFRS 10/IFRS 3
  // · L2-18 XBRL), the 066 five-slot W-286 precedent shape:
  // 0260_ifrs_combinations — the IFRS 3 pair (business_combinations:
  // the acquirer/acquiree group entities + the acquisition date + the
  // consideration breakdown with the contingent-consideration fields
  // [the IFRS 3.32 liability/equity class] + the NCI-at-acquisition
  // percentage + the PARTIAL/FULL goodwill-method election + the SoD
  // approval pair + the engine-journal/goodwill-record posting links
  // [the D-07 landing zone populated, never re-shaped] · ppa_allocations:
  // the D-03 APPEND-ONLY PPA worksheet ledger — the identifiable
  // asset/liability at fair value with its NOT-NULL source evidence
  // [the D-05 worksheet law at the schema floor, the ecl_rates class],
  // corrections as REVERSAL rows referencing the negated line) ·
  // 0261_ifrs_sbp — the IFRS 2 pair (sbp_plans: the settlement class +
  // the vesting terms, the D-06 068-interface note · sbp_grants: the
  // employee link + the grant-date fair value with its SOURCED model
  // inputs + the vesting-condition tracking + the FORFEITED terminal)
  // · 0262_ifrs_db_plans — the IAS 19 family THREE (db_plans: the
  // benefit formula per plan, the payroll EOS feed consumed READ-ONLY
  // · actuarial_assumptions: the versioned register, every rate with
  // its NOT-NULL source evidence, ONE active version per plan ·
  // actuarial_runs: the D-03 APPEND-ONLY run-history ledger with the
  // COMPLETED ⇔ journal shape and the sensitivity results) ·
  // 0263_ifrs_hyperinflation — the IAS 29 pair (inflation_indices:
  // the index series register with the NOT-NULL official designation
  // evidence [the D-08 REQUIRES_VERIFICATION law at the schema floor]
  // + the NOT-NULL official-statistics source · hyperinflation_runs:
  // the D-03 APPEND-ONLY restatement run register with the REFUSED
  // row for the designation-gate typed refusal [the BR-115 anchor]) ·
  // 0264_ifrs_xbrl — the L2-18 pair + the OWNERSHIP ADDITIVE COLUMNS
  // (xbrl_mappings: the statement line → taxonomy concept register,
  // ONE mapping per (tenant, statement, line) · xbrl_tagged_facts: the
  // D-03 APPEND-ONLY tagged-fact run artifact with the D-09 export
  // gate shape [COMPLETED ⇔ zero unmapped + zero failing, the BR-116
  // anchor] · the group_entities OWNERSHIP ADDITIVE COLUMNS: nci_
  // percentage + ownership_evidence + ownership_formalized_at — ALL
  // NULL landing [zero data change to existing rows], the D-10 additive
  // law, the 0250 assets-additive precedent) · 0265_ifrs_ownership_
  // grants — the data-only grants block (the 0253 pattern verbatim):
  // the NINE keys (ifrs.combinations.manage/approve · ifrs.sbp.manage
  // · ifrs.db-plans.manage · ifrs.actuarial.manage · ifrs.hyperinfla-
  // tion.manage · ifrs.nci.manage · ifrs.xbrl.manage · ifrs.xbrl.
  // export — the drift 494 → 503, zero-drift from the first increment,
  // seed = matrix, both sides together) + the TWO enterprise-only
  // feature flags (ifrs.ownership · ifrs.structured-reporting —
  // the hyphen CORRECTED to structured_reporting at 0266, the F1
  // entitlements key-shape law) + the role-template grants (OWNER
  // ALL NINE · ACCOUNTANT the EIGHT manage keys EXCEPT
  // ifrs.combinations.approve [the SoD split: the approver ≠ the
  // author] · VIEWER NONE — the disclosure surfaces ride the 066
  // ifrs.disclosures.read key). ENTITY catalog 517 → 528 (ELEVEN
  // tables) · TENANT_TABLES_REGISTRY 479 → 490 (the claim chain —
  // the raw 480 offset disclosed at the 066 W-291, never renumbered
  // post-hoc) · ROUTE_PERMISSIONS 1,907 UNCHANGED (keys-seed-first —
  // the routes bind at the W-313 band).
  "0260_ifrs_combinations",
  "0261_ifrs_sbp",
  "0262_ifrs_db_plans",
  "0263_ifrs_hyperinflation",
  "0264_ifrs_xbrl",
  "0265_ifrs_ownership_grants",
  // 0266_ifrs_structured_reporting_key — the W-315 full-sweep key-shape
  // correction (data-only, the 0232 prayer-hints precedent verbatim — the
  // FOURTH F1 instance: the 0265 'ifrs.structured-reporting' hyphen
  // refused by ck_entitlements_feature_key_shape; renamed to
  // structured_reporting on the same enterprise row; drift 503 UNCHANGED
  // — a feature flag, never a permission key; ENTITY catalog 528
  // UNCHANGED — zero tables).
  "0266_ifrs_structured_reporting_key",
  // PHASE-068 (W-319 — T-01, the foundation wave, dated 2026-12-21): the
  // FOUR-slot 068 tail (CR-44 — the accrual engine, revenue recognition
  // & recurring commerce; the master plan's D-01 envelope, the 067
  // six-slot precedent): 0267 the allocation family (allocation_
  // schedules [the multi-consumer register: DEFERRED_REVENUE /
  // REVENUE_RECOGNITION / PREPAID_EXPENSE / SBP_VESTING /
  // GRANT_TIME_RELEASE / PROVISION_TIME_RELEASE — the D-14 066/067
  // interface's writer side] + allocation_schedule_lines [the period
  // grid with the partial-unique exactly-once guard + the
  // posted-shape CHECKs] + THE RECURRING_JOURNALS AUTO-REVERSAL
  // ADDITIVE COLUMNS [reversal_mode NONE/AT_CLOSE + accrual_kind +
  // the accrual/reversal journal pair links — all existing rows land
  // NONE, zero data change] + THE INVOICE-LINE DEFERRAL FLAGS
  // [sales_invoice_lines is_deferred + deferral_schedule_id ·
  // supplier_invoice_lines is_prepaid + prepaid_schedule_id — the
  // additive family, all landing false/NULL]) · 0268 the
  // recurring-commerce family (recurring_invoice_templates +
  // recurring_invoice_runs [the append-only idempotent run ledger] +
  // standing_orders [the blanket_orders discipline mirrored on the
  // customer side, NO eighth release-register — the fences §8 law])
  // · 0269 the usage/balance family (subscription_usage_events [the
  // HONEST NAMING DEVIATION, disclosed: the plan's "usage_events" is
  // already the 065 growth telemetry register (0237 §2) — the
  // subscription metering register is subscription_usage_events,
  // the seven-table D-02 count UNCHANGED] + contract_balances [the
  // append-only IFRS-15 derived register]) · 0270 the data-only
  // grants block (the NINE keys accounting.schedules.manage/post ·
  // accounting.accruals.manage · sales.recurring.manage ·
  // sales.standing-orders.manage · sales.subscriptions.manage ·
  // sales.usage.manage · sales.contract-balances.read ·
  // accounting.allocation.read — the drift 503 → 512, zero-drift
  // from the first increment, seed = matrix, both sides together)
  // + the THREE underscore-clean feature flags
  // (accounting.accrual_engine · sales.recurring_billing ·
  // sales.subscriptions_depth — ALL business + enterprise, the F1
  // law named AND the underscore shape shipped at the FIRST
  // authoring, the 0266 lesson) + the role-template grants (OWNER
  // ALL NINE · ACCOUNTANT ALL NINE [no SoD key this family] · SALES
  // the FOUR sales.* manage keys · VIEWER the TWO read keys).
  // ENTITY catalog 528 → 535 (SEVEN tables) · TENANT_TABLES_
  // REGISTRY 490 → 497 (the claim chain) · ROUTE_PERMISSIONS 1,973
  // UNCHANGED (keys-seed-first — the routes bind at the W-330 band).
  "0267_allocation_engine",
  "0268_recurring_commerce",
  "0269_usage_balances",
  "0270_accrual_recurring_grants",
  // PHASE-068 (W-327 — T-09, CR-44, the disclosed envelope expansion):
  // the subscription escalation-clause slot — ADDITIVE COLUMNS ONLY on
  // the catalogued `service_contracts` register (the 012/019 cluster
  // extended, never re-implemented; FIXED_STEP % or absolute step at
  // each anniversary/period · INDEXED the sourced user-supplied factor
  // — never a fabricated rate). The master plan's D-01 envelope was
  // four slots (0267…0270) with a follow-on authorized only for the
  // key-shape-correction class; the escalation clause had NO
  // structural home among the D-02 seven, so the W-327 writer takes
  // slot 0271 additively — the catalog 535, the registry 497 and the
  // drift 512 ALL UNCHANGED (the additive-columns note rides the
  // existing catalog row; the disclosure at the migration head AND the
  // wave's commit). See 0271_subscription_escalation.sql.
  "0271_subscription_escalation",
];

/**
 * Module-system independent resolution (tsc CJS __dirname vs vitest ESM):
 * prefer the package-local `migrations/` of the invoking workspace, then the
 * monorepo-root-relative path for callers at other cwds.
 */
function resolveMigrationsDir(): string {
  const candidates = [
    join(process.cwd(), "migrations"),
    join(process.cwd(), "apps", "api", "migrations"),
  ];
  for (const candidate of candidates) {
    if (existsSync(join(candidate, "meta", "_journal.json"))) {
      return candidate;
    }
  }
  return candidates[0]!;
}

export const MIGRATIONS_DIR: string = resolveMigrationsDir();

export interface MigrationFile {
  tag: string;
  content: string;
}

/** Reads and returns every migration SQL file in manifest order. */
export function readMigrationFiles(): MigrationFile[] {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((name) => /^\d{4}_.+\.sql$/.test(name))
    .sort();
  const tags = files.map((name) => name.replace(/\.sql$/, ""));
  if (tags.join(",") !== MIGRATIONS.join(",")) {
    throw new Error(
      `Migration drift: manifest [${MIGRATIONS.join(", ")}] vs files [${tags.join(", ")}]`,
    );
  }
  return files.map((name, index) => ({
    tag: tags[index]!,
    content: readFileSync(join(MIGRATIONS_DIR, name), "utf8"),
  }));
}
