import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { MIGRATIONS, MIGRATIONS_DIR, readMigrationFiles } from "./migrations";

describe("migration manifest (MIGRATION_STRATEGY §1)", () => {
  it("manifest matches the SQL files on disk", () => {
    const files = readMigrationFiles();
    expect(files.map((file) => file.tag)).toEqual([...MIGRATIONS]);
    expect(files[0]?.tag).toBe("0001_core_infra");
    // PHASE-019 T48: 0028_crm_service_order_holder (the holder-type widening —
    // the deviation recorded in agent-ctx/T48-7-service-orders.md).
    // PHASE-020 W1: 0029_sync_foundation (tombstones + inbox_commands +
    // device_refresh_tokens + the devices/sales_invoices widenings).
    // PHASE-020 T5: 0030_sync_change_log_sequence_grant (the 0024 INSERT
    // grant's missing sequence half — agent-ctx/T-P20-2a-pull.md).
    // PHASE-020 T9: 0031_sync_draft_line_replace (the update_draft
    // aggregate-replacement DELETE grant — SYNC_PROTOCOL §6.2).
    // PHASE-021 DR-P21-01: 0032_device_enrollment_one_time (the one-time
    // enrollment proof — devices.device_key_hash relaxed to nullable).
    // PHASE-022 DR-P22-05a: 0033_mobile_feeds (devices.linked_partner_id —
    // the personal pull feeds' partner scope, the only schema object the
    // 022 feed activation needs).
    // PHASE-022 DR-P22-07a: 0034_device_push_tokens (the FCM skeleton's
    // device-token opt-in store — the dedicated service-mediated table; the
    // devices table has no natural JSON column for push tokens).
    // PHASE-023: 0035_external_integrations (e-invoicing submissions/certs/
    // suppression + commerce channels + payouts/refunds/settlements + the
    // parked-lines/pending-formats treasury registry — T1/T3/T5/T6/T8).
    // PHASE-024: 0036_security_hardening (MFA policy substrate — plan role
    // keys + the bootstrap session gate; the offboarding purge substrate —
    // legal_hold + tenant_offboarding + purged_tenants + the per-table
    // purge_path RLS policies + the audit-guard purge exception; the
    // audit-review indexes — T4/T8/T11).
    // PHASE-026: 0037_fixed_assets (the fixed_assets module per DR-002
    // option A — six tenant tables + append-only 🔒 depreciation_lines +
    // the six v2.0 CoA purposes + 13 permission seeds + the RC-10 kind).
    // PHASE-027: 0038_notes_installments (the notes & installments modules
    // per DR-003/ED-03 — notes/note_events 🔒/installment_plans/
    // installment_lines + the treasury_allocations.note_id settle/restore
    // substrate + the cash_movements 'note' source kind + the four v2.0
    // CoA purposes + the RC-11 'NOTES' kind + the notification categories).
    // PHASE-032: 0039_education_template (the education commercial shell
    // per ED-08 — configuration only: the industry_templates registry seed
    // for industry.education v1.0.0, no schema objects; shipped on the
    // PHASE-027 lineage while the pre-reset interim 028–031 states were
    // still lost — now RESTORED below as 0042–0046).
    // PHASE-033: 0040_agriculture_template (the agriculture commercial
    // shell per ED-09 — configuration only: the industry_templates registry
    // seed for industry.agriculture v1.0.0, no schema objects; the §J
    // inventory.valuation report-key reconciliation; every required key
    // already granted by 0008/0026/0027 — zero new plan grants; executes
    // on the same PHASE-027 lineage).
    // PHASE-034: 0041_consolidation (the consolidation module per ADR-0018 /
    // DR-006 option A — four tenant tables + the §9 run-status enum + the
    // platform-plane reader role + the SECURITY DEFINER reader function +
    // the CONSOLIDATION_ADJUSTMENT CoA template account + the 5 §3.15
    // permission seeds + the 5 feature-key plan grants; the FINAL roadmap
    // phase — stage 11, the Enterprise Depth gate).
    // ── RESTORED LINEAGE (phases 028–031 recovered from the pre-reset
    // ERP_PLATFORM_PHASE031.zip and merged post-034; migrations renumbered
    // 0039→0042, 0040→0043, 0041→0044, 0042→0045, 0043→0046 — content
    // byte-faithful, application order after the live 0039–0041 set). ──
    // PHASE-028: 0042_budgeting (the budgeting module per DR-004/ED-04 —
    // budgets + budget_lines with the BR-050 partial unique + the
    // notifications 'budgeting' category + the six feature-key plan grants;
    // NOT ledger documents — zero journal rules by construction).
    // PHASE-029: 0043_payroll (the payroll module per DR-005/ED-05 —
    // employees/salary_structures/salary_components/payroll_runs/run_lines 🔒/
    // employee_loans/loan_lines with the INV-025 row-level totals law + the
    // six CoA purposes (2170/2180/2190/5270/5280/5295) + the cash_movements
    // source widening (additive) + the notifications 'payroll' category +
    // the eight feature-key plan grants; §3.14 permissions pre-seeded in
    // 0004/0005).
    // PHASE-030: 0044_industry_wholesale_electronics (the first two Blueprint
    // v2.0 stage-10 industry templates per ED-06 — DATA-ONLY registry seeds:
    // industry.wholesale + industry.electronics at v1.0.0 with the report
    // pins reconciled to the live ar.aging / inventory.valuation keys; zero
    // new schema objects, permissions, or grants — INV-022).
    // PHASE-031: 0045_healthcare_claim_ref (the Healthcare Commercial Shell's
    // single schema change per ED-07 — the additive nullable claim_ref
    // varchar(64) + the partial (tenant_id, claim_ref) grouping index;
    // external reference semantics only, never a document number) +
    // 0046_industry_healthcare (the industry.healthcare v1.0.0 DATA-ONLY
    // registry seed with the partners.ar_aging → ar.aging pin reconciliation;
    // the six typed workflow-policy keys register in the code-owned
    // POLICY_REGISTRY — zero new schema objects, permissions, or grants).
    // DELIVERY COMPLETION (post-034 audit): 0047_industry_rental_logistics
    // (the thirteenth — final — industry template: the industry.rental_
    // logistics v1.0.0 DATA-ONLY registry seed, the 0008 phase-019 stub
    // converging to the full manifest; the report pins reconciled to the
    // live inventory.serial-tracking / distribution.route_visit_compliance /
    // services.contract_revenue_schedule / ar.aging keys; the capability set
    // ≡ the CAPABILITY_MATRIX §1 RNT column strict both directions; the seven
    // typed workflow-policy keys register in the code-owned POLICY_REGISTRY —
    // zero new schema objects, permissions, or grants).
    // PHASE-035 T-01: 0048_items_import_export_grant (the activation repair
    // for EVAL-F-5 / H-18: the built PHASE-006 import/export surface joins
    // business + enterprise — DATA-ONLY, the 0042/0043 grant-block precedent,
    // drift stays 245=245).
    // PHASE-036 (Blueprint v3.0 · CR-06): 0049_custom_fields (the
    // extensibility core per ADR-0019 — five RLS'd tenant tables: the
    // definitions registry + the typed value store + the picklist pair +
    // form layouts; the three §3.8 permission seeds move the drift count
    // 245 → 248; the platform.custom_fields plan grant rides the tail).
    // PHASE-037 (Blueprint v3.0 · CR-07): 0050_zatca_phase1 — the ZATCA
    // Phase-1 GENERATION substrate: the additive NULLABLE invoice chain
    // columns + the RLS'd zatca_devices registry (one permission seed,
    // drift 248 → 249; NOT ledger documents — zero journal rules).
    // PHASE-038 (Blueprint v3.0 · CR-08): 0051_rfq_quotes … 0054_capex_tenders
    // — the procurement sourcing & supplier-collaboration cluster (13 RLS'd
    // tables across the four-migration split: the RFQ/quotes/comparison
    // loop, blanket orders/releases + the additive contract_id, the
    // collaboration cluster (ratings/approved items/advances/discount
    // terms), and capex/tender intake). Seven permission seeds move the
    // drift count 249 → 256 (matrix §3.16); the five sourcing feature keys
    // grant to business + enterprise. NOT ledger documents — awards/
    // releases generate purchase orders whose own lifecycles post; G-33/
    // G-34 post through the purchasing advances service (0053 tables).
    // PHASE-039 (Blueprint v3.0 · CR-09; extended by v3.1/CR-46 and
    // v3.2/CR-50): 0055_rma_warranty … 0059_supplier_rma — the returns
    // & collections cluster (10 RLS'd tables: the customer RMA workflow
    // + lines + managed warranties, the dunning ladder + letters +
    // actions, the agency register + referrals, the additive partner
    // credit-risk columns, and the supplier-RMA mirror — R-03). Nine
    // permission seeds move the drift count 256 → 265 (matrix §3.17);
    // the four feature keys (sales.rma, sales.warranties, sales.dunning,
    // purchasing.rma) grant to business + enterprise. G-35…G-38 post
    // through the returns services; G-39 (agency commission) through
    // the dunning service.
    // PHASE-040 (Blueprint v3.0 · CR-10; extended by v3.1/CR-46 — the
    // L1-21 export-templates half): 0060_import_toolkit — the data-
    // onboarding substrate (import_mappings both directions + the
    // import-jobs kind widening + the tenants SANDBOX/demo markers).
    // The two configuration.* permission seeds move the drift count
    // 265 → 267 (matrix §3.18); the two feature keys grant per §8
    // (data_migration business+enterprise, demo_data all plans). Zero
    // new journal rules — the toolkit posts through existing engines.
    // PHASE-040 (OA-05): 0061 — the SANDBOX enforcement widening (zero
    // tables; the projection consumers: login + the interceptor), then
    // 0062 (BR-066) — the import_jobs mapping snapshot column (the T-10
    // spec catch: the worker re-validates against the preview's map).
    // PHASE-041 (CR-11): 0064_communications_hub — the four RLS'd tables
    // (message_templates, outbound_messages, notification_preferences,
    // communication_log) + the tenant-default preference seed (the
    // erp_definer BYPASSRLS one-shot window) + the five communication.*
    // permission keys (267 → 272, matrix §3.19) + the six feature plan
    // grants (templates/outbound all plans; the provider tiers
    // business+enterprise).
    //
    // PHASE-042 (CR-12, extended by v3.1/CR-45 L2-12): 0065_routing_work_
    // centers — the six manufacturing-execution tables (work_centers,
    // routings, routing_operations, production_order_operations,
    // rework_orders, downtime_records) + the production_orders extension
    // columns + the two security_invoker OEE views + CoA markers 5125/5430
    // + the SIX manufacturing keys (272 → 278, matrix §3.20);
    // 0066_standard_costing — item_standard_costs (L2-12) + the order
    // std_unit_cost/yield_variance columns + CoA markers 5990/5995 + the
    // standard_costs key (278 → 279) + the six feature plan grants + the
    // food_manufacturing manifest enablement.
    // PHASE-044 (0067…0071) — the WMS & Inventory Intelligence cluster:
    // 0067 the location substrate (zones/aisles/racks/bins + lpns +
    // bin_contents + stock_moves bin refs + returnable packaging ×2 + the
    // 4895 marker), 0068 the directed-ops family (putaway_rules +
    // pick_strategies/waves/tasks), 0069 counts/tracking (cycle counts ×3 +
    // abc_classifications + serial_movements), 0070 policies/jobs
    // (transfer pricing + transit exceptions + the alert jobs + kitting
    // ×2 + markers 1290/2135/4990), 0071 the DATA-ONLY seed (EIGHT keys —
    // 279 → 287, matrix §3.21; plan grants; the distribution/wholesale
    // manifest enablement; the default location tree per warehouse),
    // 0072 the pick-wave CANCEL evidence repair (the 0068 CHECK fix — a
    // wave cancelled before release carries no release stamps),
    // 0073 the stock_moves source-shape extension for the WMS document
    // family (cycle_count / quarantine_disposition /
    // consignment_settlement / warehouse_kit / cross_dock — T-07…T-10).
    //
    // PHASE-043 (CR-13 — MRP & Planning; the doc's "≈ 0067…0072" was
    // written before 044 took those slots): 0074_item_planning_policies
    // (the items planning fields + the lot_sizing_rules global catalog +
    // mps_entries), 0075_bom_planning (phantom_flag + bom_substitutions +
    // bom_outputs/main_allocation_pct + bill_of_resources),
    // 0076_mrp_engine (the run family + the MTO/conversion/ATP document
    // links + the PRODUCTION_ORDER reservation holder),
    // 0077_contract_manufacturing (the tolling pair + 'contract_mfg'
    // stock_moves source + the CoA markers 1420/2136/5126),
    // 0078_mrp_seeds (the DATA-ONLY seed: FOUR manufacturing keys —
    // 287 → 291, matrix §3.20; the three feature plan grants; the
    // lot-sizing definitions; the food_manufacturing enablement),
    // 0079_transfer_mrp_link (stock_transfers.mrp_suggestion_id — the
    // TRANSFER leg of the bidirectional conversion link, acceptance
    // criterion 3).
    //
    // PHASE-045 (CR-15 — HR Core; started 2026-11-14 in parallel with the
    // 043-completion review per the owner's directive; the plan's
    // "≈ 0082…0088" predates the journal's actual 0079 end — the honest
    // next slots): 0080_hr_shifts (shifts + the shift_rotations employee ×
    // date roster grid), 0081_hr_attendance (attendance_records — punch
    // sessions + the derived daily status + the import-dedupe floor),
    // 0082_hr_overtime (overtime_rules + overtime_entries — the
    // pre-approval lifecycle), 0083_hr_leave (leave_types +
    // leave_balances + leave_requests — INV-031's per-year cells + the
    // simple-approval chain), 0084_hr_holidays (the per-jurisdiction
    // calendars), 0085_hr_identity_bridge (employees.user_id + the
    // partial-UNIQUE guard — HR-13), 0086_hr_seeds (the DATA-ONLY seed:
    // the SIX hr.* permission keys, the plan grants; the leave-types
    // default is per-tenant first-use — the kickoff decision, no global
    // row exists to seed), 0087_hr_attendance_import (T-05, added
    // 2026-11-15: attendance_import_batches — the file-fingerprint import
    // log — + attendance_import_anomalies — the anomaly quarantine),
    // 0088_hr_workforce_enablement (T-15, added 2026-11-16: the
    // workforce-industry MANIFEST ENABLEMENT — the deferred kickoff
    // decision's coherent change: the four workforce templates'
    // required_feature_keys gain the hr block; canonical + stored +
    // docs mirrors + pins moved together, the 0066 §9 precedent).
    // PHASE-046 (CR-16 — HR Payroll Compliance, W-1 added 2026-11-16;
    // the plan's "≈ 0089…0093" narrowed to the honest 0089…0092 + 0093
    // reserved): 0089_payroll_statutory (statutory_contribution_profiles
    // + payroll_tax_brackets + the employees nationality/pit_exemptions
    // extension — D-01/D-02/D-03), 0090_payroll_eosb (eosb_rules +
    // eosb_calculations — D-04), 0091_payroll_run_statutory (the run/line
    // statutory breakdown extension columns — D-05, additive only),
    // 0092_payroll_statutory_seeds (the DATA-ONLY seed: the THREE
    // compliance permission keys 297 → 300, the two plan grants, and the
    // CANONICAL STATUTORY MATERIALIZATION for every existing tenant —
    // the owner's corrected GOSI schedule VERIFIED + the AE/EG/JO
    // REQUIRES_VERIFICATION placeholders, D-11).
    // PHASE-046 (the audit-reconciliation round, 2026-11-16): 0093_-
    // statutory_gosi_citation — the RESERVED SLOT consumed by its exact
    // purpose: the DATA-ONLY GOSI citation reclassification (CITATION = the
    // PwC "Saudi Arabia: Individual — Other taxes" source fetched 2026-11-16
    // 21:34 UTC by the owner's verifier, corroborating the corrected
    // schedule + the 45,000 ceiling; DECISION RECORD = the owner's dispatch,
    // no longer presented as the citation; the register's open items narrow
    // to exactly two — the SANED 15,000 ceiling + the EOSB official text;
    // 0089–0092 byte-stable).
    // PHASE-046 (the W-7 closure wave, 2026-11-17): 0094_rls_tenant_sweep_
    // repair — THE RLS LATENT NO-OP CLASS REPAIR (the owner's §1a.6 ruling):
    // the exhaustive FROM-"tenants" sweep inventory 0001…0093 + the
    // idempotent ON CONFLICT DO NOTHING re-materialization against the
    // canonical current shapes (0009's master-data basics + 0092's five
    // remaining families; GOSI stays 0093's repair) through the temporary
    // migration-plane policy gate (created + self-dropped in the one file —
    // the final policy set is exactly the pre-0094 set); 0071's FROM-
    // "warehouses" sibling EXCLUDED and flagged, never guessed;
    // 0089–0093 byte-stable.
    // PHASE-047 (W-1, the foundation wave, 2026-11-18): 0095–0098 — the
    // talent cluster per the plan §2 (0095 performance ×5 · 0096
    // recruitment ×3 · 0097 training/org/documents ×6 + the employees
    // position_id/probation_end extensions · 0098 DATA-ONLY grants: the 12
    // permission keys + plan grants + the four manifest enablements + the
    // competency 1–5 scale seed through the 0093-gated existing-tenant
    // sweep, the onboarding hook the new-tenant path).
    // PHASE-047 (W-3, 2026-11-19): 0099_hr_alert_jobs — the hr-expiry-
    // sweep's config surface (D-06's 044-pattern registration row + run
    // stats: thresholds jsonb with the documented default [30,7,0]) + the
    // notifications 'hr' category widening (both CHECK domains).
    // PHASE-048 (CR-18 — Projects & Contracting, the owner-approved plan
    // §2's honest slots; delivered 2026-11-20 at W-8, the foundation
    // wave): 0100 the WBS tree (project_wbs_tasks + the crm_time_entries
    // WBS dimension — D-03/D-02), 0101 the budgets cluster (budgets +
    // lines by cost type + resource allocations — D-04, the 028 grant
    // discipline), 0102 change_orders (BR-094's inert-until-approved
    // structural floor + G-58's exactly-once stamp — D-07), 0103 the
    // contracting core (subcontractor agreements + certificates, the ONE
    // retention ledger both sides, progress certificates with the invoice
    // stamp, service visits on the existing service orders, ias23_
    // capitalizations riding the budget lines) + THE DATA-ONLY grants
    // block (the fourteen projects.* permission keys — matrix §3.26,
    // 312 → 326; the three feature flags' plan grants; the three manifest
    // enablements — the 0098 pattern). Eleven tenant tables; the IAS-23
    // rate register is the settings-plane config registration (D-02's
    // "config row", the gosi_establishment_no no-default precedent — NOT
    // a table, the +11 catalog count stands).
    // PHASE-048 (W-11, dated 2026-11-20 — the owner's clause-4 DECLARED
    // additive wave): 0104 the contracting core's three stamp columns
    // (the register's contract CUSTOMER · the AP linkage's journal · the
    // advance amortization state — the 0100 additive-column precedent;
    // no new tables, the catalog stays 318).
    // PHASE-049 (CR-19, extended by v3.2/CR-50 — CMMS Asset Maintenance,
    // the W-16 foundation wave, 2026-11-21): 0105–0108 the honest slots
    // (the plan §2 — the phase doc's "0083…0086" are stale blueprint
    // slots, its own note defers to the journal): the plans/checklist/
    // work-orders substrate with BR-097's single-open partial unique, the
    // meters/readings/spares/tags cluster with the R-10 odometer partial
    // unique + the additive plans→meters FK, the transfers ladder with
    // the G-61 journal gate, and THE ALTER on assets (the four expiry
    // registers + cost_center_id + parent_asset_id) + the DATA-ONLY
    // grants (ten keys 326 → 336, matrix §3.27; the two flags with
    // starter at the DECLARED NEUTRAL ZERO; the four manifest
    // enablements; the three CoA markers 5310/2138/2137). Eight tenant
    // tables; the catalog 318 → 326.
    // PHASE-049 (W-17, the work-order engine + plans, 2026-11-21): 0109
    // the D-02-dated honest +9/+10 provision (0105's own recorded note —
    // nothing silent): maintenance_cost_lines (the three cost
    // collectors, the per-leg XOR shape law + the snapshot pricing
    // pairs) + maintenance_work_order_steps (the carried checklist with
    // the per-step results — BR-098's gate; NO DELETE ever, the gate's
    // integrity floor) + the stock_moves source widening
    // ('maintenance_work_order', the 0073 DROP+ADD pattern). The
    // catalog 326 → 328.
    // PHASE-049 (W-17, dated 2026-11-21 — THE HONEST CATCH): 0110 the
    // stock-moves source-shape REPAIR — 0109's DROP+ADD rebuilt the
    // domain from 0073's list and MISSED 'contract_mfg' (0077 §3's
    // tolling source); the G-48 tolling golden caught it in the load
    // envelope's first chunk-b-rest run (two RED arms, the log kept:
    // audit-evidence/phase049-w17/db-chunk-b-rest-first-red.log); 0109
    // is published (pushed at the step-2 checkpoint — the constants
    // law), so the repair is this additive slot with the COMPLETE
    // domain. No tables; the catalog stays 328.
    // PHASE-049 (W-19 — the tags + expiry-sweep wave, 2026-11-21): 0111
    // the sweep settings provision (the 0099 §2 pattern + the 0098 data
    // page): the notifications category widening — 'assets' joins BOTH
    // CHECK domains — + THE DATA PAGE seeding the ONE sweep threshold
    // key assets.expiry.manage (matrix §3.27, 336 → 337) over the first
    // 049 settings keys (assets.expiry_sweep_thresholds with the
    // documented fail-closed default [30,7,0]). No tables; the catalog
    // stays 328.
    // PHASE-049 (W-19, dated 2026-11-21 — THE UNION REPAIR, the wave's
    // own schema-arm catch, the 0110 precedent's exact shape): 0043 §12
    // widened BOTH category domains with 'payroll' and 0051's DROP+ADD
    // silently rebuilt both lists WITHOUT it (the G-48 class, latent —
    // no writer ever used the category); 0112 restores the complete
    // SEVENTEEN-member union (the schema spec's 32nd arm asserts BOTH
    // live constraints equal the all-migrations union — a future
    // partial DROP+ADD goes RED naming the missing member). No tables;
    // the catalog stays 328.
    // PHASE-050 (CR-20 — QMS, the approved master plan's D-01/D-02
    // honest slots — the phase doc's "0087…0090" are stale blueprint
    // slots, its own §4 note defers to the journal, the 047 D-03/048
    // D-02/049 D-01 precedent; delivered 2026-11-22 at W-24, the
    // foundation wave, under the owner's launch authorization): 0113
    // the specifications cluster (quality_specifications +
    // spc_measurements — the no-fabrication floor), 0114 the
    // NCR/CAPA/complaints cluster (BR-102's disposition gate + the
    // G-62 SCRAP-only stamp · BR-103's effectiveness floor + the G-63
    // cost stamp · the complaints NCR link), 0115 the
    // calibration/supplier/COA cluster (the instrument-asset binding
    // D-08 · the rolling fold · the frozen COA snapshot), 0116 the
    // holds/recall/review/hazard cluster + THE DATA-ONLY grants block
    // (the TEN quality.* keys — matrix §3.28, 337 → 347; the TWO flags
    // quality · quality.spc on business+enterprise with STARTER AT THE
    // DECLARED NEUTRAL ZERO; the FOUR quality-carrying templates'
    // manifest enablements; the ONE CoA marker QUALITY_EXPENSE 5320 —
    // G-62 rides the EXISTING INVENTORY_SHRINKAGE pair). TWELVE tenant
    // tables; the catalog 328 → 340.
    //
    // PHASE-050 (W-25 — T-06, dated 2026-11-23): 0117 = THE STOCK-MOVES
    // SOURCE WIDENING for G-62's write-off moves (`ncr_record` — the
    // 0109/0110 DROP+ADD precedent, the honest catch of the wave's own
    // first DB run; EXACTLY the one new source admitted, the standing
    // twenty-four members untouched). The journal 116 → 117.
    //
    // PHASE-050 (W-26 — T-08, dated 2026-11-23): 0118 = THE NOTIFICATIONS
    // CATEGORY WIDENING — 'quality' joins BOTH CHECK domains (the
    // 0111/0112 pattern, the shared-scope union law's 18-member union),
    // ordered WITH the quality-calibration-due sweep's inbox writer that
    // ships in the same wave (never after it — the same-increment law);
    // NO tables (the catalog stays 340). The journal 117 → 118.
    // PHASE-051 (CR-21 — Foreign Trade & Logistics, the approved master
    // plan's D-01/D-02 honest slots — the phase doc's "0091…0094" are
    // stale blueprint slots, its own §4 note defers to the journal, the
    // 047 D-03/048 D-02/049 D-01/050 D-01 precedent; delivered
    // 2026-11-24 at W-33, the foundation wave, under the owner's
    // launch authorization): 0119 the LC/collections cluster
    // (letters_of_credit with the G-64 margin/retirement stamps ·
    // lc_amendments the typed changes · lc_documents the checklist —
    // BR-105's anchor · documentary_collections D/P + D/A), 0120 the
    // trade documents cluster (incoterms the registry with the
    // ownership matrix as DATA · bills_of_lading the multimodal
    // transport document — the shipment's own anchor, the declared
    // interpretation · packing_lists the shipment/receipt link ·
    // certificates_of_origin the frozen snapshot, ORIGIN + CONFORMITY
    // one table), 0121 the customs/bonded/drawback cluster
    // (customs_declarations the ladder whose COMPLETED rung is
    // INV-036's floor · customs_declaration_lines the tenant's own
    // duty rows · hs_code_registry the starter set ·
    // bonded_warehouse_moves the G-66 anchor — the no-duty in-bond
    // floor + the atomic exactly-once release stamps ·
    // duty_drawback_claims the BR-108 evidence gate), 0122 the
    // shipments cluster (shipment_tracking_events anchored on the B/L)
    // + THE DATA-ONLY GRANTS BLOCK (the TEN trade.* keys — matrix
    // §3.29, 347 → 357; the THREE flags on business+enterprise with
    // STARTER AT THE DECLARED NEUTRAL ZERO; the THREE trade-carrying
    // templates' manifest enablements; the entitlements widening
    // admitting the whole-module `trade` key; the TWO CoA markers
    // 1180 LC_MARGIN_DEPOSIT · 2145 CUSTOMS_DUTY_PAYABLE; THE SEEDS:
    // the Incoterms-2020 set + the HS starter set through the 0098
    // migration-plane gate with the accuracy disclaimer on every
    // starter row). FOURTEEN tenant tables; the catalog 340 → 354.
    // [dated 2026-11-25 — PHASE-051 W-34: the chain grows 122 → 123 —
    // 0123_trade_notifications_category lands WITH this wave's writers
    // (the 'trade' member joins both closed notifications CHECK domains
    // for the trade-expiry-sweep's inbox records + 'letters_of_credit'
    // and 'lc_amendment' join ck_cash_movements_source_shape for G-64's
    // margin movements through the REAL treasury path — the 0117/0118
    // additive-slot precedent's own class under the 0099/0111 same-
    // increment law; the declared slots consumed and PUBLISHED at W-33
    // — the constants law)]
    // [dated 2026-11-25 — PHASE-051 W-35: the chain grows 123 → 124 —
    // 0124_trade_order_incoterms lands WITH this wave's writers (the
    // additive NULLABLE incoterm_code + trade_direction column pairs on
    // purchase_orders AND sales_orders: BR-106's mandate floor, D-10's
    // own demand that the selection land on the order rows themselves
    // with the typed refusal at the order's own posting reading the
    // row's own field; NO FK by design — the registry is tenant-
    // extensible DATA with a DELETE grant, the snapshot semantics ride
    // the service's typed gates; the 0123 additive-slot precedent's
    // own class under the same-increment law)]
    // [dated 2026-11-25 — PHASE-051 W-37: the chain grows 124 → 125 —
    // 0125_trade_customs_landed_cost_source lands WITH this wave's
    // writers (the landed-cost declaration source: landed_costs.
    // declaration_id + the partial unique uq_landed_costs_tenant_
    // declaration — the INV-013-equivalent exactly-once, one customs
    // landed-cost document per declaration ever; customs_declarations.
    // landed_cost_id/landed_cost_no — the completion act's linkage
    // pair; landed_cost_allocations.declaration_line_id — the
    // line-level tie, «every allocated duty tied to its declaration
    // line» (INV-036's own demand); the 0123/0124 additive-slot
    // precedent's own class under the same-increment law)]
    // [dated 2026-11-25 — PHASE-051 W-38: the chain grows 125 → 126 —
    // 0126_bonded_stock_moves_source lands WITH this wave's writers
    // (the bonded engine's REAL-movement-core legs ALL sourced
    // 'bonded_move': the in-bond transfer's two legs + the deposit's
    // custodial receipt + the release's physical legs — the closed
    // twenty-four-member source vocabulary refused the first insert BY
    // NAME, the 0117/0123 additive-slot precedent's own class under
    // the same-increment law; the union 24 + 1 = 25, no wider; the DB
    // spec's first RED disclosed at the claim sites — the honest
    // catch, the step-1 «NO migration» declaration corrected here)]
    // [dated 2026-11-27 — PHASE-052 W-43 (the owner's approval
    // dispatch §1a, the rulings (أ)–(د) carried): the chain grows
    // 126 → 130 — the Workflow & Approvals Engine's FOUR foundation
    // slots in ONE increment (D-01/D-02): 0127 workflow_definitions +
    // workflow_steps (the four exemplar trigger surfaces at the closed
    // floor, D-05/the ruling (ج)) · 0128 workflow_instances +
    // workflow_step_instances (the immutable snapshot; ONE ACTIVE
    // CHAIN PER DOCUMENT — the partial unique; the ladder's stamp law;
    // INV-037's terminal floor) · 0129 delegations + escalation_events
    // (the no-self floor; the structural dedupe uq_escalation_events_
    // dedupe) · 0130 the approval-policies bridge substrate + THE
    // DATA-ONLY GRANTS BLOCK (the NINE workflow.* keys, the ruling
    // (ب) — workflow.*, never platform.workflow.*, the 0060 law; the
    // drift 357 → 366 zero-drift from the first increment; the FIVE
    // FEATURE FLAGS on business+enterprise at the declared neutral
    // zero; NO manifest enablements — plan-gated, never template-
    // gated, D-04). SIX tenant tables; the catalog 354 → 360;
    // ROUTE_PERMISSIONS 1,215 UNCHANGED (keys-seed-first).]
    // [dated 2026-11-27 — PHASE-052 W-44: the chain grows 130 → 131 —
    // the DECLARED ADDITIVE SLOT lands WITH THE WRITER (the master
    // plan §2's own 0131 row; the 0117/0118/0123 same-increment law):
    // 'workflow' joins BOTH notifications CHECK domains, the
    // shared-scope union 19 → 20 (every member every migration ever
    // defined re-declared, ordered — the cmms-schema standing arm's
    // dated enumeration updates in the SAME increment); ZERO table
    // delta (the catalog stays 360) · the drift 366 unchanged ·
    // ROUTE_PERMISSIONS 1,215 standing (the engine core is
    // service-layer, the routes land at W-47+).]
    // [dated 2026-11-30 — PHASE-053 W-52 (the owner's approval
    // dispatch §1a, the rulings (أ)–(هـ); CR-23 — Accounting Depth &
    // Treasury, the foundation wave): the chain grows 131 → 142 — the
    // ELEVEN foundation slots in ONE increment (D-01's honest count,
    // the v3.1/v3.2 scope growth carried): 0132 analytic dimensions
    // (the register + the journal_lines four-hot-column + bag
    // extension + the accounts.required_dimensions INV-038 surface) ·
    // 0133 the cost-center closure (the transitive pairs, the
    // materialized snapshot) · 0134 the FX revaluation engine (runs +
    // lines + hedges — G-68) · 0135 the partner netting (documents +
    // the PAIRED applications — G-69) · 0136 the intercompany
    // vouchers (the pair register + the per-tenant legs — G-70) + THE
    // 0127 TRIGGER-REGISTRY WIDENING 4 → 7 (the ruling (ج)'s dated
    // amendment, DR-053-01: fx_revaluation_run ·
    // partner_netting_document · intercompany_voucher — BOTH floors,
    // the DROP+ADD precedent's class) · 0137 the treasury registers
    // (guarantees + vaults + vault transactions + custody) · 0138 the
    // cash-flow forecasts + lines · 0139 the cash_accounts banking
    // columns + the split-payment allocments · 0140 the employee-spend
    // family (travel + per-diem + mileage + corporate cards) · 0141
    // the dual-book layer (accounting_books + the journal_entries.book
    // ADJUSTING-ONLY floor — the ruling (د)) + the ic_trade links ·
    // 0142 THE DATA-ONLY GRANTS BLOCK (the FOURTEEN keys 366 → 380
    // zero-drift + the TWELVE flags at the declared neutral zero — the
    // ruling (ب)). TWENTY-TWO tenant tables; the catalog 360 → 382;
    // ROUTE_PERMISSIONS 1,222 UNCHANGED (keys-seed-first).]
    // [dated 2026-12-03 — PHASE-053 W-60 (T-10, D-20): the chain grows
    // 142 -> 143 — the treasury notifications-category widening (the
    // union 20 -> 21, 'treasury' WITH the guarantees expiry sweep's
    // writer — the 0118/0123/0131 same-increment law; ZERO table
    // delta — the catalog stays 382; the drift 380 unchanged — the
    // surface binds the W-52-seeded treasury.guarantees.manage key).]
    // [dated 2026-12-03 — PHASE-053 W-60 (T-07/T-08, D-12): the chain
    // grows 143 -> 144 — the cash-moves source widening (the union
    // 15 -> 16, 'vault_transaction' WITH the vaults' ledger-face
    // writer — the 0117/0123 same-increment law; ZERO table delta —
    // the vault registers' own tables stand at 0137; the drift 380
    // unchanged — the surface binds the W-52-seeded
    // treasury.vaults.manage key).]
    // [dated 2026-12-03 — PHASE-053 W-61 (T-11, D-13): the chain grows
    // 144 -> 145 — the employee-spend surfaces (the custody_settlements
    // applications ledger — the 038 pattern applied to employees · the
    // card_charge_splits statement-line → claim splitting evidence; the
    // catalog 382 -> 384, TWO tables) + the additive families (the
    // claims engine's mileage + travel-link columns on expenses · the
    // CARD account-type widening · the custody_document cash-moves
    // source widening — the union 16 -> 17, WITH THE WRITER); the drift
    // 380 unchanged — the surface binds the W-52-seeded
    // treasury.custody.manage key).]
    // [dated 2026-12-04 — PHASE-053 W-62 (T-12, PP-09/A-04): the chain
    // grows 145 -> 146 — the closing checklist (the tenant's own
    // persisted close plan per period + its ordered items — the catalog
    // 384 -> 386, TWO tables); THE GROUP CLOSE RIDES ZERO NEW TABLES BY
    // DESIGN (the A-04 orchestration is a READ — each member's close
    // state through the per-member coordination scope, the G-70 voucher
    // reads feed the elimination readiness); the drift 380 unchanged —
    // the surface binds the W-52-seeded accounting.periods.compare
    // key).]
    // [dated 2026-12-02 — PHASE-054 W-67 (T-01+T-02, the foundation
    // wave; CR-24 — Tax & Corporate Compliance, the launch dispatch §1a):
    // the chain grows 146 -> 152 — the SIX foundation slots in ONE
    // increment (D-01's honest count, the v3.1/v3.2 scope additions
    // carried): 0147 the tax provisions + the non-VAT declarations (the
    // CIT runs with the rate-honesty floor — the worksheet mode + the
    // GL-derived lines + the declaration family with INV-039's
    // immutability, THREE tables) · 0148 the WHT rules + certificates +
    // the excise positions + the stamp duty registers (FOUR tables) ·
    // 0149 the tax calendar + the obligation events (TWO tables; the
    // `tax` notifications category lands at W-71 WITH its writer — the
    // same-increment law) · 0150 the ZATCA Phase-2 registers (the CSID
    // certificates + the clearance/reporting submissions with the
    // one-live + idempotent-counter hardening + the ETA mirror, THREE
    // tables) · 0151 the INTANGIBLE class family on asset_categories
    // + the impairment interface stub + the equity share movements
    // (TWO new tables + ONE additive column family) · 0152 THE
    // DATA-ONLY GRANTS BLOCK (the FOURTEEN tax.* keys 380 -> 394
    // zero-drift — the honest count: the doc §4's eleven families carry
    // the matrix conventions' splits to fourteen + the SIX flags on
    // business+enterprise at the declared neutral zero — the underscore
    // shape, the F1 law). FOURTEEN new tenant tables; the catalog
    // 386 -> 400; ROUTE_PERMISSIONS 1,333 UNCHANGED (keys-seed-first —
    // the routes land with the service waves).
    // PHASE-054 (W-68 — T-03, dated 2026-12-02): 0153_tax_provision_purposes
    // — the G-71 purpose-pair CoA template marker (the master plan §2 D-01
    // in-flight addition law's own dated slot — the 0043 §V precedent):
    // TAX_PROVISION_EXPENSE (5970) + TAX_PROVISION_LIABILITY (2155), zero
    // table delta (the catalog stays 400), zero rates (D-05), the chain
    // 152 -> 153.
    // PHASE-054 (W-69 — T-04, dated 2026-12-03): 0154_tax_declaration_workflow
    // — the workflow trigger-registry widening (the 0136 DROP+ADD precedent):
    // `tax_declaration` the EIGHTH member (the declaration family's filing
    // workflow binds the approval gate before the FILED hop); zero table
    // delta; the vocabulary 7 -> 8; the chain 153 -> 154.
    // PHASE-054 (W-71 — T-07, dated 2026-12-03): 0155_tax_notifications_category
    // — the tax notifications category (the 22nd member, the same-increment
    // law's own declared additive slot — the 0118/0123/0131/0143 precedent):
    // BOTH CHECKs widened WITH this wave's calendar reminder writer (the
    // 30/7/1 ladder's deduped inbox records); zero table delta; the chain
    // 154 -> 155.
    // PHASE-055 (W-82 — T-01, dated 2026-12-05): the chain grows 155 -> 158 —
    // the THREE foundation slots in ONE increment (the plan §2 D-01's honest
    // count: the doc §4's own two + the data-only grants block its own slot
    // per the 0152 precedent): 0156 the API-key registers (INV-040's
    // substrate — the raw never persisted, the SHA-256 hash the only stored
    // form, the exact-match allowlists, the sliding-window counters; THREE
    // tables) · 0157 the outbound webhook registers (the sealed-secret
    // endpoints + the append-only delivery ledger with the per-endpoint
    // monotonic seq — the CDC replay's own floor, NO sixth table by design;
    // TWO tables) · 0158 THE DATA-ONLY GRANTS BLOCK (the SEVEN
    // platform.api.* keys 394 -> 401 zero-drift from the first increment +
    // the FOUR feature flags — platform.api.public on the enterprise row
    // only per the doc §4's own letter, the underscore shape per the F1
    // law; the closed-catalog registration rides the same increment at
    // feature-catalog.ts — the W-73 honest-catch lesson; ZERO table
    // delta). FIVE new tenant tables; the catalog 400 -> 405;
    // ROUTE_PERMISSIONS 1,383 UNCHANGED (keys-seed-first — the routes
    // land with the service waves).
    // PHASE-055 (W-83 — T-03, the in-flight addition law's own dated
    // slot): 0159_api_key_resolution — the pre-auth exact-hash SECURITY
    // DEFINER projection (the 0003 invitation_by_token precedent); zero
    // table delta; the chain 158 -> 159; ROUTE_PERMISSIONS 1,383 -> 1,387
    // (the key-management family landing with this wave).]
    // PHASE-055 (W-84 — T-04, the in-flight addition law's own dated slot):
    // 0160_api_key_tenant_state — the resolution's tenants-join extension
    // (the tenant state the interceptor's key branch consumes); zero
    // table delta; the chain 159 -> 160.]
    // PHASE-055 (W-84 — T-04): 0161_api_key_namespace — the seven settings
    // keys' rename companion (api.* — the 0060 law; 0158 amended); zero
    // table delta; the chain 160 -> 161.]
    // PHASE-055 (W-88 — T-08): 0162_webhook_constraint_shapes — the 2201B
    // law applied to 0157's two latent violations ({4,500} + {16,1024} —
    // both above PG's 255 repetition cap; the open {n,} + char_length()
    // shape); zero table delta; the chain 161 -> 162.]
    // PHASE-055 (W-90 — T-10): 0163_bi_read_permission — the BI-read
    // scope class (bi.read — the feed surface's own matrix key, the
    // drift 401 -> 402 both sides); zero table delta; the chain
    // 162 -> 163.]
    // PHASE-055 (W-92 — T-12, the wave's own honest-catch slot):
    // 0164_key_actor_audit — the key-actor audit floor (the CRM recipe's
    // tested lead-intake arm — the FIRST public-plane audited write ever
    // exercised — surfaced the W-84 defect: the synthetic key-principal's
    // userId is the KEY's id but actor_id FKs users, every audited
    // public-plane write 500'd; audit_events gains its OWN key-actor
    // axis actor_api_key_id + the composite FK, the store's ONE append
    // statement resolves the actor); zero table delta (an ALTER — the
    // catalog stays 405); zero permission delta; the chain 163 -> 164.]
    // PHASE-056 (W-97 — T-01, the foundation wave): 0165_payment_links —
    // the payment links + the idempotent provider-event ledger (INV-041's
    // (provider_id, provider_event_id) unique BEFORE processing); +2
    // tables (the catalog 405 -> 407). 0166_commerce_channels — the
    // sealed-token OAuth connection store + the store order staging (the
    // never-auto-post match ladder); +2 tables (407 -> 409).
    // 0167_carriers — the carrier shipments + the append-only milestone
    // events (S-13); +2 tables (409 -> 411). 0168_bank_feeds — the
    // aggregator bank-feed imports into the EXISTING bank reconciliation
    // (no new engine, D-13); +1 table (411 -> 412).
    // 0169_integration_grants — the data-only grants block (the 0152 §5/
    // 0158 pattern): the EIGHT billing.*/integrations.* keys (the drift
    // 402 -> 410, zero-drift from the first increment, both sides
    // together) + the SIX feature flags (business+enterprise per D-04);
    // zero table delta (the catalog stays 412); the chain 164 -> 169.]
    // PHASE-056 (W-100 — T-05, the payment links; the in-flight addition
    // law's own dated slot, the 0159 precedent verbatim):
    // 0170_payment_link_public_resolution — the pre-GUC payment-link
    // token resolution (erp.payment_link_by_token: the exact-token
    // SECURITY DEFINER projection, erp_definer-owned BYPASSRLS, the
    // 0038/0058/0159 pre-auth discipline) + the outbound source-type
    // extension ('PAYMENT_LINK' — the D-09 delivery-evidence seam, the
    // 0162 constraint-re-expression precedent class); zero table delta
    // (the catalog stays 412); zero permission delta; the chain
    // 169 -> 170.]
    // PHASE-056 (W-103 — T-08, the BNPL capture; the in-flight addition
    // law's own dated slot; the 0162 constraint-re-expression class — the
    // third application this phase): 0173_payment_bnpl_fee_movement — the
    // BNPL provider-fee movement's own provenance (the cash_movements
    // source vocabulary gains 'payment_bnpl_fee' — INV-019's substrate:
    // the receipt IN + the fee OUT = the settlement statement's NET,
    // G-74's own tie); zero new tables (the catalog stays 412); zero
    // permission delta; zero routes; the chain 172 -> 173.]
    // PHASE-056 (W-108 — T-13, the carriers; the in-flight addition law's
    // own dated slot, the 0170 precedent verbatim): 0174_carrier_shipment_source
    // — the outbound source-type vocabulary gains 'CARRIER_SHIPMENT' (the
    // milestone notifications' delivery-evidence seam — S-13's own law:
    // every carrier-milestone notification through the 041 channels carries
    // (source_type, source_id) = ('CARRIER_SHIPMENT', the shipment's id),
    // the notified_at stamp and the outbox ledger row joining one-to-one);
    // the CHECK re-expressed ADDITIVELY (the 0162/0170 class); zero new
    // tables (the catalog stays 412); zero permission delta (the four
    // carrier-management routes bind the 0169 seeded carriers key); the
    // chain 173 -> 174.]
    // PHASE-056 (W-113 — T-17, the full local gates; the sweep's own dated
    // slot — the 0162 latent-class precedent verbatim): 0175_cash_movement_
    // source_vocabulary_restore — 0172's re-expression of the cash-movement
    // source CHECK NARROWED the accumulated vocabulary (the base five +
    // 'payment_link_refund' alone), dropping the twelve sources the chain
    // had accumulated through 0145; the DDL succeeded against the existing
    // rows (the latent class) while the first post-0172 insert of a dropped
    // source surfaced it in the full sweep's cash-invoice arms; the
    // constraint re-expressed with the FULL UNION (the 0145 seventeen +
    // PHASE-056's pair = nineteen); the rows untouched; the chain 174 -> 175.]
    // PHASE-057 (W-120 — T-05, the in-flight addition law's own dated slot):
    // 0180_schedule_linkage_repair — 0177's fk_report_runs_schedule carried
    // ON DELETE SET NULL over the PAIR (schedule_id, tenant_id); the SET
    // NULL action nulls EVERY member of the composite and tenant_id is
    // NOT NULL — the action could NEVER fire (deleting a schedule with
    // linked runs raised 23502). Self-caught RED by the schedule-delivery
    // DB spec, repaired in the SAME increment with the named-column form
    // (PostgreSQL 15+): ON DELETE SET NULL ("schedule_id") — the linkage
    // unlinks, the run ledger's honest rows survive; the chain 179 -> 180.]
    // PHASE-057 (W-126 — T-11, the in-flight addition law's own dated slot
    // — the 0170 payment-link precedent verbatim):
    // 0181_analytics_share_public_resolution — the pre-GUC SECURITY DEFINER
    // projection on the 0176 report_shares register (the presented token IS
    // the credential; the service hashes it, the projection resolves the
    // exact hash; the expiry/revocation floors stay at the service); ZERO
    // table delta (a function); the chain 180 -> 181.]
    // PHASE-058 (W-133 — T-01, the foundation wave's six slots, dated
    // 2026-12-08): 0182 the identity federation (the SSO/LDAP/SCIM/passkey
    // registers) · 0183 the governance privacy (DSR/consent/retention) ·
    // 0184 the governance audit (the internal audit + risk + fraud + SoD
    // registers) · 0185 the governance signatures (the requests + the
    // append-only evidence ledger) · 0186 the v3.1/CR-46 registers (the
    // signing authority + the board resolutions + the contract
    // obligations) · 0187 the data-only grants block (the FIFTEEN
    // identity/governance keys + the TWO feature flags); the chain 181 ->
    // 187, the catalog 420 -> 437. PHASE-058 (W-135, dated 2026-12-08):
    // 0188 the SSO login public resolution (the pre-GUC email-domain
    // projection — the 0181 precedent; ZERO table delta, the chain
    // 187 -> 188). PHASE-058 (W-136, dated 2026-12-08): 0189 the SCIM
    // token public resolution (the pre-auth bearer projection — the 0159
    // api_key_by_hash precedent; ZERO table delta, the chain 188 -> 189)
    // + 0190 the SCIM-actor audit floor (audit_events.actor_scim_token_id
    // — the 0164 key-actor precedent; ZERO table delta, the chain
    // 189 -> 190). PHASE-058 (W-146 — T-13b, CR-46 L1-19, dated
    // 2026-12-09): 0191 the governance notification category (the
    // ADDITIVE 'governance' widening on notifications +
    // notification_prefs — the 0143/0155/0177 precedent verbatim, the
    // union 25 -> 26; the contract-obligation renewal alerts' own
    // category; ZERO table delta, the chain 190 -> 191).]
    // PHASE-059 (W-153 — T-01, the foundation wave's four slots, dated
    // 2026-12-09): 0192 the per-tenant backup/export registers
    // (tenant_backup_jobs + tenant_export_jobs — H-19/TB-32's
    // substrates; the chain 191 -> 192, the catalog 437 -> 439) · 0193
    // the public trust surfaces (support_tickets + support_ticket_messages
    // + status_components + status_incidents + kb_articles — the FIVE
    // platform-scoped registers, the platform GUC the only RLS axis; the
    // chain 192 -> 193, the catalog 439 -> 444) · 0194 the platform ops
    // registers (tenant_quotas + archival_jobs + finops_cost_records —
    // the four-axis quota register with the BLOCK|WARN policy, the
    // cold-storage register, the FinOps ingestion with the idempotent
    // natural key NULLS NOT DISTINCT; the chain 193 -> 194, the catalog
    // 444 -> 447) · 0195 the data-only grants block (the TEN
    // platform.* keys 431 -> 441 — the 0060 law: platform_admin ONLY,
    // never tenant-assignable + the ONE feature flag platform.ops_
    // console; ZERO table delta, the chain 194 -> 195). PHASE-059
    // (W-156 — T-04, dated 2026-12-10): 0196 the platform notification
    // category (the ADDITIVE 'platform' widening on notifications +
    // notification_prefs — the 0143/0155/0177/0191 precedent verbatim,
    // the union 24 -> 25; the auto-DR drill's drift/failure alerts are
    // the FIRST writer, landing in the SAME increment per the
    // 0118-class same-increment law; ZERO table delta, the chain
    // 195 -> 196) · PHASE-059 (W-161 — T-09, dated 2026-12-10): 0197 the
    // billing-events purge exemption (the guard admits DELETE only under
    // erp.purge_mode — the 0037/0038 pattern verbatim; the wave's own
    // dated slot: the sandbox-expiry cleanup rides the offboarding
    // substrate, and the substrate's FK-topological delete uncovered the
    // standing gap — the guard raised for EVERY DELETE, so the offboarding
    // purge could never purge a tenant with billing events; ZERO table
    // delta, the chain 196 -> 197). PHASE-059 (W-162 — T-10, dated
    // 2026-12-10): 0198 the status-page public resolution (the TWO
    // pre-session SECURITY DEFINER projections the public /status page
    // reads through — the 0193 contract's own landing; the 0181/0188/
    // 0189 public-resolution precedent verbatim; the show_publicly
    // floor AT the function — a dark component or an internal incident
    // NEVER renders; ZERO table delta, the chain 197 -> 198) ·
    // PHASE-059 (W-163 — T-11, dated 2026-12-10): 0199 the support/KB
    // public resolution (the requester thread-access column
    // requester_token_hash — the hash-only-at-rest discipline, the
    // partial unique — + the FOUR pre-session definer projections: the
    // thread header + messages with the SPAM moderation floor AT the
    // function, the published-only KB list + the by-slug article with
    // the review-ladder floor; the catalog 447 UNCHANGED — a column on
    // an existing 0193 table, never a new table; the chain
    // 198 -> 199). PHASE-059 (W-168 — T-16, dated 2026-12-11): 0200 the
    // tenant session-plane IP allowlist register (the 055 api_ip_
    // allowlists exact-match precedent EXTENDED to the whole tenant
    // session plane per D-19 — the optional tenant-level allowlist
    // enforced at the API boundary: empty = allow-all, never CIDR, clear
    // 403s; + the ONE tenancy.ip_allowlist.manage key — the 0158
    // integration-admin class, the owner template only; the catalog
    // 447 -> 448, the permissions drift 441 -> 442, the chain
    // 199 -> 200). PHASE-060 (W-174 — T-01, dated 2026-12-12): the
    // Sales & CRM Depth foundation — 0201 the CRM core (the stage
    // ladder + opportunities + the campaigns family) · 0202 the
    // targets/territories/forecasts · 0203 the pricing depth + rebates
    // + channels (+ the ADDITIVE campaigns.channel_id link) · 0204
    // drop_ship_links + the ADDITIVE delivery-note scheduling
    // columns · 0205 the portal + credit registers · 0206 the
    // data-only grants block (the ELEVEN keys 442 -> 453 zero-drift +
    // the TWO flags crm.depth + sales.customer_portal; ZERO table
    // delta). The catalog 448 -> 465 (+17); the chain 200 -> 206.
    // PHASE-060 (W-179 — T-06, dated 2026-12-12): 0207 the rebate
    // accrual purpose pair (the 0025 commission-pair precedent — the
    // TWO template markers 2195 REBATE_ACCRUAL + 5255 REBATE_EXPENSE,
    // G-75's journal pair through the standing PostingService seam;
    // data-only on the already-mirrored chart_of_accounts_template,
    // existing tenants map once fail-closed; the disclosed SEVENTH
    // slot — this wave's own delta against the plan's six). The
    // catalog 465 UNCHANGED; the chain 206 -> 207.]
    // PHASE-060 (W-180 — T-07, dated 2026-12-12): 0208 the price-trace
    // columns (the ADDITIVE price_trace jsonb on quotation_lines +
    // sales_order_lines — D-08's breadcrumb frozen into the document;
    // the catalog 465 UNCHANGED). The chain 207 -> 208.
    // PHASE-060 (W-182 — T-09, dated 2026-12-12): 0209 the sales-channel
    // axis (D-10's own law — the ADDITIVE sales_invoices.sales_channel_id
    // uuid binding NEW documents to the 0203 §3 registry, the legacy
    // channel text column verbatim + the STANDARD/POS per-tenant seed;
    // the catalog 465 UNCHANGED). The chain 208 -> 209.
    // PHASE-060 (W-184 — T-11, dated 2026-12-12): 0210 the drop-ship plane
    // (D-12 + golden G-76 — the 0204 chain register's OWN service wave:
    // the ADDITIVE sales_order_lines.fulfillment_mode axis (every
    // historical line rides the STANDARD default verbatim) + the 2196
    // DROP_SHIP_TRANSIT template marker (the G-76 journal's credit leg —
    // the 0207 precedent) + the sales.drop_ship permission key (the 0206
    // grants-block shape, keys-seed-first; the drift 453 -> 454). The
    // catalog 465 UNCHANGED; the chain 209 -> 210.
    // PHASE-060 (W-186 — T-13, dated 2026-12-12): 0211 the customer-portal
    // plane (D-14 + D-01 — the 0205 §1 account register's OWN service
    // wave): the login's pre-GUC probe erp.portal_resolve_account (the
    // 0058 agency-callback class) + the session-resolution re-read
    // erp.portal_resolve_session_account (the suspended-account
    // revocation floor) + the typed INVOICE_DISPUTE dispute category
    // (the 0193 support_tickets CHECK widened additively — the 059
    // pipeline's own plane). NO new tables (the catalog 465 UNCHANGED);
    // the drift 454 UNCHANGED (the portal keys landed at 0206). The
    // chain 210 -> 211.
    // PHASE-061 (W-193 — T-01, dated 2026-12-12): the POS & Retail Depth
    // foundation (CR-31 — the master plan §0b's FOUR slots; the 0201/0205
    // table-slot precedent): 0212 the loyalty core (the THREE tables +
    // the LOYALTY purpose markers 2197/5256 — G-77's own substrate) ·
    // 0213 the gift cards (the TWO tables + the GIFT CARD purpose
    // markers 2198/4910 — INV-044's own register; the balance >= 0
    // CHECK the floor of last resort) · 0214 the POS extension
    // (pos_api_tokens + pos_hardware_profiles) · 0215 the data-only
    // grants block (the FIVE pos.* keys — the drift 454 -> 459
    // zero-drift from the first increment + the pos.retail_suite flag).
    // The catalog 465 -> 472 (+7 tables); the chain 211 -> 215.
    // PHASE-061 (W-198 — T-06, dated 2026-12-13): THE HONEST FIFTH SLOT —
    // 0216 the e-receipt outbox source type (POS_E_RECEIPT joins the
    // union, 10 -> 11 — the 0170/0174/0177 ADDITIVE full-union
    // re-expression; DATA-ONLY: zero tables, the catalog 472 UNCHANGED).
    // The plan's D-01 "no fifth slot" claim was about TABLE slots — the
    // outbox CHECK widening disclosed at the migration's own header; the
    // chain 215 -> 216. This reader's copy extended in the SAME
    // increment (the W-134 mirror class).
    // PHASE-061 (W-199 — T-07, dated 2026-12-13): THE HONEST SIXTH SLOT —
    // 0217 the external-POS token resolution (erp.pos_api_token_by_hash,
    // the 055 0159 precedent adapted: pre-tenant exact-hash SECURITY
    // DEFINER projection; DATA-ONLY: one function + grants, the catalog
    // 472 UNCHANGED). The chain 216 -> 217 (the same mirror class).
    // PHASE-061 (W-202 — T-11/T-12, dated 2026-12-13): THE HONEST SEVENTH
    // SLOT — 0218 the hardware ACTIVE-unique repair (the 0214 full unique
    // contradicted its own documented "exactly ONE ACTIVE" law: drop the
    // constraint, recreate the SAME NAME as a partial unique index scoped
    // to the ACTIVE rows — the soft-active law restored, inactive rows
    // co-exist as frozen history; DATA-ONLY: zero tables, the catalog 472
    // UNCHANGED, zero RLS rows, zero grants). The chain 217 -> 218 (the
    // same mirror class).
    // PHASE-061 (W-203 — T-13, dated 2026-12-13): THE EIGHTH SLOT —
    // 0219 the retail template manifest enablement (the plan's §0b
    // letter; the 0122 §5c guarded jsonb_set procedure): the STORED
    // registry row for industry.retail gains the `pos.retail_suite`
    // flag in its required_feature_keys — the canonical contracts
    // manifest + the docs machine mirror + the layer-fixtures
    // transcription move in the SAME increment (the coherent-change
    // law; DATA-ONLY: zero tables, the catalog 472 UNCHANGED). The
    // chain 218 -> 219 (the same mirror class).
    // PHASE-062 (W-209 — T-01, dated 2026-12-13): the UX Excellence &
    // Document Design foundation's NINE slots (the master plan's §0b
    // honest inventory): 0220 the UX foundation (user_ui_preferences +
    // tenant_branding) · 0221 the UX lists (the report_views EXTENSION
    // + document_drafts + bulk_operations) · 0222 the UX records
    // (record_comments + the file_objects EXTENSION) · 0223 the UX
    // print (the print_templates EXTENSION + print_events +
    // barcode_label_templates) · 0224 the UX guidance (the onboarding
    // checklist + changelog_entries + problem_reports) · 0225 the
    // locale packs · 0226 the UX realtime (the notifications
    // EXTENSION — the 'ux' category member, the union 25 → 26) · 0227
    // the sync-conflict resolutions · 0228 the data-only grants block
    // (the EIGHT ux./platform. keys, the drift 459 → 467, + the FOUR
    // feature flags — the 0215 precedent). TWELVE new tables + FOUR
    // additive extensions: the catalog 472 → 484.
    // PHASE-063 (W-230 — the plan-own foundation wave, dated 2026-12-14):
    // the Gulf & Arabic Differentiators foundation's THREE slots (the
    // master plan §0b's honest inventory — FIVE new tables + ONE additive
    // extension): 0229 the localization seasons (season_packs +
    // season_demand_profiles + the user_ui_preferences EXTENSION — the
    // additive `calendar` column, D-02's honest re-bind: the phase doc
    // cites a 062-delivered preference that was never delivered — 062
    // stored the numerals flag only, rendered nothing; the column itself
    // lands here, DEFAULT 'dual', additive) · 0230 the Islamic finance
    // (islamic_finance_products + islamic_finance_contracts +
    // islamic_finance_installments — no interest by construction, G-79's
    // own register, numeric(19,4) throughout) · 0231 the data-only grants
    // block (the FIVE localization keys — the drift 467 → 472 zero-drift
    // from the first increment + the FIVE feature flags, with the
    // localization.hijri.prayer-hints sub-flag riding its parent family's
    // grant, disclosed — the 0215/0228 precedent). The catalog 484 → 489
    // (+5 tables + the extended user_ui_preferences); the chain
    // 228 → 231.
    // PHASE-063 (W-244 — the full local gates DB sweep, dated 2026-12-15):
    // 0232 the DATA-ONLY KEY-SHAPE CORRECTION (the 0028/0030/0031
    // correction pattern): 0231's hyphenated sub-flag
    // `localization.hijri.prayer-hints` violated the entitlements
    // key-shape floor ck_entitlements_feature_key_shape (0006 — underscore
    // segments ONLY, the F1 law; the third instance of the class after
    // the 0122-era `ic-trade` → `ic_trade` at W-52's first full-envelope
    // run and the 0152 `bi-feeds` → `bi_feeds`) — the W-244 full DB
    // sweep's eight RED chunks all traced to the one constraint
    // violation at every entitlement-materialization path; the
    // correction renames the key `prayer_hints` at every site (0232 +
    // feature-catalog.ts + the e3 spec pin + the web flag constant + the
    // product docs — the 0152/W-134 same-increment law). Data-only:
    // zero tables, the drift 472 and the catalog 489 UNCHANGED; the
    // chain 231 → 232.
    // PHASE-064 (W-248 — T-01, the foundation wave, dated 2026-12-16):
    // the AI Copilot & Intelligent Automation family (CR-34 — the
    // register-recorded reversal of the documented non-goal #9): 0233
    // the AI core (the FOUR tenant-scoped tables ai_settings/
    // ai_interactions/ai_suggestions/ai_cost_ledgers — INV-045's
    // guardrails as schema floors: the opt-in DEFAULT FALSE, the
    // append-only audit + cost ledgers INSERT+SELECT only, the
    // fail-closed zero cap) · 0234 the data-only grants block (the
    // FIVE ai.* keys — the drift 472 → 477 zero-drift from the first
    // increment + the THREE underscore-segment flags ai.copilot/
    // ai.ocr/ai.suggest on business+enterprise — the F1/0232 law
    // re-pinned at the FIRST authoring, never a re-learned class). The
    // catalog 489 → 493; the chain 232 → 234.
    // PHASE-065 (W-269 — T-02, dated 2026-12-17): 0240 the referral
    // signup resolution + the reward-credit payment channel — the
    // in-flight addition slot the referral engine itself needs (the
    // 0170 precedent: the anonymous register DTO's code resolution +
    // D-07's paidVia member; ZERO table delta, the chain 239 → 240).
    // PHASE-065 (W-279 — T-12, dated 2026-12-18): re-anchored to THIS
    // wave's own slot (the chain 246 → 247): 0247 the feedback board's
    // public surfaces (the 0238 header's own deferred projections —
    // the public board read + the public submit + the public vote acts,
    // D-19; ZERO tables, functions only, the 0006 definer-write
    // precedent class). The pin-site law honored in THIS increment.
    // PHASE-065 (W-281 — T-14, dated 2026-12-18): re-anchored to THIS
    // wave's own slot (the chain 247 → 248): 0248 the referrals console
    // register (the W-269 referral engine's own deferred console wave —
    // the platform-guarded cross-tenant register read
    // erp.platform_referral_register, D-04; ZERO tables, ONE function
    // only, NO definer write [the generate act's per-tenant
    // withTenantOnTx lane admits the insert by construction], ZERO
    // table grants). The pin-site law honored in THIS increment.
    // PHASE-066 (W-288 — T-03, dated 2026-12-18): re-anchored to THIS
    // wave's own slot (the chain 248 → 254, covering the W-286 lag —
    // the foundation wave's five slots 0249…0253 were added without a
    // battery run [its gates ran the CLIs + typecheck + lint only; the
    // unit battery rides the touched-family waves], so the tail pin
    // stayed at 0248 — THE LATENT PIN-SITE LAG caught + repaired at
    // THIS wave, the first battery run past the foundation): 0249 the
    // IFRS estimate-family core · 0250 the impairment family · 0251 the
    // going-concern register · 0252 the ECL pair · 0253 the data-only
    // grants block · 0254 the government-grant purpose trio (this
    // wave: the 0207 rebate-pair precedent — GRANT_RECEIVABLE 1185 +
    // GRANT_DEFERRED_INCOME 2191 + GRANT_INCOME 4940, data-only, the
    // chart_of_accounts_template the only touched register). The
    // pin-site law honored in THIS increment.
    // PHASE-066 (W-289 — T-04, dated 2026-12-18): re-anchored to THIS
    // wave's own slot (the chain 254 → 255): 0255 the HFS/IP purpose
    // trio (the 0254 precedent verbatim — HFS_VALUATION_ADJUSTMENT
    // 1215 + HFS_WRITE_DOWN_LOSS 5920 + RENTAL_INCOME 4210, data-only,
    // the chart_of_accounts_template the only touched register; the
    // IFRS 5 write-down/reversal pair + the IAS 40 rental-income
    // disclosure source land with this wave's asset-extensions
    // service). The pin-site law honored in THIS increment.
    // PHASE-066 (W-290 — T-05, dated 2026-12-19): re-anchored to THIS
    // wave's own slot (the chain 255 → 256): 0256 the impairment
    // family's own slot — the D-15 append-only allocation ledger
    // cgu_asset_allocations (the 0250 §1 header's own promised ledger
    // landing with its writer wave: one row per asset→CGU window, the
    // one-open-window partial unique index, the window close the
    // single sanctioned UPDATE) + the purpose pair IMPAIRMENT_LOSS
    // 5930 · ACCUMULATED_IMPAIRMENT 1225 (the 0254/0255 precedent —
    // the IAS 36 loss/reversal journal legs; the G-81/G-82 shapes land
    // with this wave's impairment service, the canon rows at W-296).
    // The pin-site law honored in THIS increment.
    // PHASE-066 (W-291 — T-06, dated 2026-12-19): re-anchored to THIS
    // wave's own slot (the chain 256 → 257): 0257 the goodwill
    // register's own slot — the D-15 append-only goodwill→CGU
    // allocation ledger goodwill_cgu_allocations (the 0256 pattern
    // verbatim, landing with its writer wave) + the annual-test
    // due-date column goodwill_records.next_annual_test_at (the D-07
    // empty-capable discipline: the tenant's own scheduling act,
    // never a default — the annual test over zero goodwill completes
    // with the honest no-balances result; test-only, NO amortization
    // — the register posts NOTHING, the W-290 impairment acts own
    // every goodwill journal). The pin-site law honored in THIS
    // increment.
    // PHASE-066 (W-292 — T-07, dated 2026-12-19): re-anchored to THIS
    // wave's own slot (the chain 257 → 258): 0258 the provisions +
    // contingencies family's own slot — THE PURPOSE PAIR
    // PROVISION_LIABILITY 2192 · PROVISION_EXPENSE 5940 (the
    // 0254/0255/0256 precedent verbatim, data-only — the G-83
    // addition/use/release journal legs; the registers themselves
    // [provisions + provision_movements + contingencies] landed at the
    // 0249 foundation, the movements ledger the D-03 append-only fact
    // ledger, the contingencies register disclosure-only by
    // construction). The pin-site law honored in THIS increment.
    // PHASE-066 (W-294 — T-13, dated 2026-12-19): re-anchored to THIS
    // wave's own slot (the chain 258 → 259): 0259 the ECL engine's own
    // slot — THE PURPOSE PAIR ECL_ALLOWANCE 1196 (the IFRS 9 contra-
    // asset allowance standing against the AR control — the 1225
    // accumulated-impairment contra-asset precedent, riding 1100) ·
    // ECL_EXPENSE 5950 (the 5930/5940 sibling class under 5000; the
    // G-84 charge/release journal legs — ONE journal per run, the 0252
    // §2 direction law). The registers themselves (ecl_rates +
    // ecl_runs) landed at the W-286 foundation's 0252. The pin-site
    // law honored in THIS increment.
    // PHASE-067 (W-302 — T-01, dated 2026-12-19): re-anchored to THIS
    // wave's own slot (the chain 259 → 265, the SIX-slot foundation —
    // and, unlike the 066 W-286 foundation, re-anchored IN the same
    // increment: this wave's own battery run would have caught the
    // lag the W-288 first-battery-past-the-foundation catch had to
    // repair; the latent pin-site-lag class never re-hits): 0260 the
    // IFRS 3 combination pair (business_combinations + the
    // append-only ppa_allocations) · 0261 the IFRS 2 SBP pair ·
    // 0262 the IAS 19 family three (db_plans + actuarial_assumptions
    // + the append-only actuarial_runs run-history ledger) · 0263
    // the IAS 29 pair (inflation_indices + the append-only
    // hyperinflation_runs restatement register) · 0264 the L2-18 XBRL
    // pair + the group_entities OWNERSHIP ADDITIVE COLUMNS (nci_
    // percentage + ownership_evidence + ownership_formalized_at —
    // ALL NULL landing, zero data change to existing rows) · 0265
    // the data-only grants block (the NINE ifrs keys — the drift
    // 494 → 503, zero-drift from the first increment — + the TWO
    // enterprise-only feature flags ifrs.ownership + ifrs.
    // structured-reporting + the role-template grants: OWNER ALL
    // NINE · ACCOUNTANT the EIGHT manage keys EXCEPT ifrs.
    // combinations.approve [the SoD split] · VIEWER NONE) · 0266 the
    // W-315 key-shape correction (data-only: the 0265 'ifrs.
    // structured-reporting' hyphen renamed structured_reporting on
    // the same enterprise row — the entitlements key-shape floor, the
    // FOURTH F1 instance, the 0232 precedent; the NINE permission
    // keys UNCHANGED). The pin-site law honored in THIS increment.
    // PHASE-068 (W-319 — T-01, dated 2026-12-21): re-anchored to THIS
    // wave's own slot (the chain 266 → 270, the FOUR-slot foundation —
    // the same-increment law held, the W-302 class): 0267 the
    // allocation family (allocation_schedules + allocation_schedule_
    // lines + the recurring_journals AUTO-REVERSAL ADDITIVE COLUMNS +
    // the invoice-line deferral flags on BOTH the sales side
    // [is_deferred + deferral_schedule_id] and the supplier side
    // [is_prepaid + prepaid_schedule_id]) · 0268 the
    // recurring-commerce family (recurring_invoice_templates +
    // recurring_invoice_runs [the append-only idempotent run ledger]
    // + standing_orders [the blanket_orders discipline mirrored, NO
    // eighth release-register]) · 0269 the usage/balance family
    // (subscription_usage_events [the honest naming deviation: the
    // plan's "usage_events" is already the 065 growth telemetry
    // register (0237 §2) — the seven-table D-02 count UNCHANGED] +
    // contract_balances) · 0270 the data-only grants block (the NINE
    // keys — the drift 503 → 512, zero-drift from the first
    // increment — + the THREE underscore-clean feature flags
    // accounting.accrual_engine + sales.recurring_billing +
    // sales.subscriptions_depth, ALL business + enterprise, the F1
    // law named AND the underscore shape shipped at the FIRST
    // authoring, the 0266 lesson + the role-template grants: OWNER
    // ALL NINE · ACCOUNTANT ALL NINE [no SoD key this family — the
    // posting rides the standing accounting keys] · SALES the FOUR
    // sales.* manage keys · VIEWER the TWO read keys). The pin-site
    // law honored in THIS increment.
    // PHASE-068 (W-327 — T-09, CR-44): 0271 the subscription
    // escalation-clause slot — THE DISCLOSED ENVELOPE EXPANSION (the
    // plan-time D-01 envelope was four slots 0267…0270 with a follow-on
    // authorized only for the key-shape-correction class; the
    // escalation clause had NO structural home among the D-02 seven —
    // the W-327 writer takes the next slot ADDITIVELY): the seven
    // clause columns on the EXISTING catalogued `service_contracts`
    // register (FIXED_STEP % or absolute step at each
    // anniversary/period · INDEXED the sourced user-supplied factor —
    // never a fabricated rate; the clause-shape CHECK floors at the
    // schema level); every existing row lands all-NULL — the catalog
    // 535 · the registry 497 · the drift 512 ALL UNCHANGED.
    expect(files.at(-1)?.tag).toBe("0271_subscription_escalation");
  });

  it("journal entries mirror the manifest order (drizzle-kit manifest)", () => {
    const journal = JSON.parse(
      readFileSync(join(MIGRATIONS_DIR, "meta", "_journal.json"), "utf8"),
    ) as { entries: { tag: string; idx: number }[] };
    expect(journal.entries.map((entry) => entry.tag)).toEqual([...MIGRATIONS]);
  });

  it("every migration upserts its own schema-state number (readiness mirror)", () => {
    readMigrationFiles().forEach((file, index) => {
      const number = String(index + 1);
      expect(file.content, `${file.tag} must upsert ('schema_version', ${number})`).toMatch(
        new RegExp(
          `INSERT INTO erp\\._schema_state \\(key, value\\) VALUES \\('schema_version', ${number}\\)`,
        ),
      );
    });
  });

  it("fail-closed drift signal: an unexpected file breaks readMigrationFiles", () => {
    const baseline = readMigrationFiles().length;
    expect(baseline).toBe(MIGRATIONS.length);
  });
});
