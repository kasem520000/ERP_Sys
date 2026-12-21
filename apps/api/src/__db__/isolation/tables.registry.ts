/**
 * Tenant-owned table registry (PHASE-003 T13; SECURITY_TEST_PLAN §2
 * "per-phase expansion rule"; extended by PHASE-004): every `tenant_id`-
 * bearing table in `public` must be registered here — the generated
 * A1–A10 suite iterates this list, and a registry CI check fails when a
 * new tenant-owned table ships without registering (the negative proof
 * the phase demands).
 *
 * Variant-policy tables (roles, role_permissions: system templates
 * readable with tenant_id IS NULL) are registered with their variant
 * flag so the generated suite applies their documented expectations
 * (A2 reads see template rows; writes still never cross tenants).
 *
 * PHASE-004 additions (migration 0006/0007): branches, tenant_settings,
 * subscriptions, entitlements, support_sessions, accounts,
 * account_purposes. `entitlements` additionally carries the DELETE grant
 * (the materialization upsert's symmetric half) — its A5 expectation is
 * "policy-confined delete touches 0 foreign rows" instead of the
 * grant-denial shape.
 */

export interface RegisteredTenantTable {
  readonly table: string;
  /** True for roles/role_permissions (template rows visible across tenants). */
  readonly variantTemplateRows?: boolean;
  /** True when the app role legitimately holds DELETE (entitlements). */
  readonly deleteGranted?: boolean;
}

export const TENANT_TABLES_REGISTRY: readonly RegisteredTenantTable[] = [
  { table: "audit_events" },
  { table: "memberships" },
  { table: "invitations" },
  { table: "roles", variantTemplateRows: true },
  { table: "role_permissions", variantTemplateRows: true },
  { table: "branches" },
  { table: "tenant_settings" },
  { table: "subscriptions" },
  { table: "entitlements", deleteGranted: true },
  { table: "support_sessions" },
  { table: "accounts" },
  { table: "account_purposes" },
  // PHASE-006 master-data cluster (migration 0009).
  { table: "credit_terms" },
  { table: "price_lists" },
  { table: "partners" },
  { table: "partner_contacts" },
  { table: "partner_addresses" },
  { table: "item_categories" },
  { table: "uoms" },
  { table: "uom_conversions" },
  { table: "items" },
  { table: "barcodes" },
  { table: "price_list_items" },
  { table: "partner_balances" },
  { table: "opening_balance_docs" },
  { table: "file_objects" },
  { table: "import_jobs" },
  // PHASE-007 accounting cluster (migrations 0010/0011).
  { table: "fiscal_years" },
  { table: "fiscal_periods" },
  { table: "exchange_rates" },
  { table: "cost_centers" },
  { table: "recurring_journals" },
  { table: "approval_policies" },
  { table: "numbering_sequences" },
  { table: "number_assignments" },
  { table: "manual_journals", deleteGranted: true },
  { table: "manual_journal_lines", deleteGranted: true },
  { table: "journal_templates" },
  { table: "journal_entries" },
  { table: "journal_lines" },
  { table: "partner_subledger_entries" },
  { table: "reconciliation_runs" },
  // PHASE-008 treasury cluster (migration 0012). cash_movements is
  // append-only by grants (no UPDATE/DELETE for erp_app — A4 denial) per
  // INV-019; treasury_allocations carries the sanctioned pre-POST edit
  // DELETE (draft allocation replacement — the manual-journal-drafts
  // pattern).
  { table: "cash_accounts" },
  { table: "cash_movements" },
  { table: "receipts" },
  { table: "payments" },
  { table: "treasury_allocations", deleteGranted: true },
  { table: "expense_categories" },
  { table: "expenses" },
  { table: "cash_transfers" },
  { table: "cashier_shifts" },
  { table: "bank_statements" },
  { table: "bank_statement_lines" },
  // PHASE-009 tax cluster (migration 0013) — the tenant-owned tables. The
  // global reference tables (tax_treatments, jurisdictions,
  // jurisdiction_tax_rates) are deliberately NOT here: they carry no
  // tenant_id (ADR-0005/TENANT_ISOLATION §3 pack data) and their write
  // denial for erp_app is asserted by the grants test instead.
  // tax_document_summaries is append-only by grants + guard (INV-012's
  // substrate — the RC-07 drift fixture mutates via superuser tooling only).
  { table: "tax_codes" },
  { table: "tax_registrations" },
  { table: "tax_pack_bindings" },
  { table: "tax_document_summaries" },
  { table: "vat_returns" },
  { table: "e_invoicing_submissions" },
  // PHASE-010 inventory cluster (migrations 0014/0015). stock_moves is
  // append-only by grants (no UPDATE/DELETE for erp_app — A4 denial) per
  // INV-010/INV-017, mirroring cash_movements; the guard trigger is the
  // defense-in-depth layer.
  { table: "warehouses" },
  { table: "item_warehouse_settings" },
  { table: "stock_moves" },
  { table: "stock_layers" },
  { table: "item_stock" },
  { table: "stock_transfers" },
  { table: "stock_transfer_lines" },
  { table: "stock_adjustments" },
  { table: "stock_reservations" },
  { table: "item_batches" },
  { table: "item_serials" },
  { table: "stock_counts" },
  { table: "stock_count_lines" },
  // PHASE-011 purchasing cluster (migrations 0016/0017). Draft-lifecycle
  // tables (SELECT/INSERT/UPDATE); posted rows immutable by service
  // discipline + shape CHECKs (the treasury pattern). purchase_reallocations
  // + lines are INSERT-only documents (the audited audit trail).
  { table: "purchase_requests" },
  { table: "purchase_request_lines" },
  { table: "purchase_orders" },
  { table: "purchase_order_lines" },
  { table: "goods_receipts" },
  { table: "goods_receipt_lines" },
  { table: "supplier_invoices" },
  { table: "supplier_invoice_lines" },
  { table: "debit_notes" },
  { table: "debit_note_lines" },
  { table: "landed_costs" },
  { table: "landed_cost_allocations" },
  { table: "purchase_reallocations" },
  { table: "purchase_reallocation_lines" },
  // PHASE-012 sales cluster (migrations 0018/0019). Draft-lifecycle tables
  // (SELECT/INSERT/UPDATE); posted rows immutable by service discipline +
  // shape CHECKs (the treasury/purchasing pattern). sales_reallocations +
  // lines are INSERT-only documents (the audited audit trail).
  { table: "sales_reps" },
  { table: "quotations" },
  { table: "quotation_lines" },
  { table: "sales_orders" },
  { table: "sales_order_lines" },
  { table: "delivery_notes" },
  { table: "delivery_note_lines" },
  { table: "sales_invoices" },
  // PHASE-020 (migration 0031): the sync update_draft handler replaces
  // DRAFT lines wholesale (aggregate snapshots — SYNC_PROTOCOL §6.2), so
  // the lines carry the sanctioned DELETE grant (DRAFT-only, single
  // writer by OWNER_DEVICE_WINS — posted lines unreachable by design).
  { table: "sales_invoice_lines", deleteGranted: true },
  { table: "credit_notes" },
  { table: "credit_note_lines" },
  { table: "sales_reallocations" },
  { table: "sales_reallocation_lines" },

  // PHASE-013 reporting cluster (migration 0020_reporting_core.sql):
  // orchestration state (SELECT/INSERT/UPDATE — no DELETE) + the template
  // registry rows (synced from the code-defined catalog).
  { table: "report_runs" },
  { table: "print_templates" },

  // PHASE-014 billing cluster (migration 0021_subscriptions_billing.sql):
  // billing history (SELECT/INSERT/UPDATE — status transitions in place),
  // the append-only billing trail (SELECT/INSERT by grants + guard — the
  // audit_events pattern), the usage read model, and the notifications
  // inbox + per-user preferences. subscriptions/entitlements were already
  // registered (PHASE-004).
  { table: "subscription_invoices" },
  { table: "billing_events" },
  { table: "usage_counters" },
  { table: "notifications" },
  { table: "notification_prefs" },

  // PHASE-015 industry configuration cluster (migration
  // 0022_industry_configuration.sql): the applied-template state
  // (SELECT/INSERT/UPDATE — no DELETE: the row is re-applied/switched in
  // place, never removed) and the composite-product definitions (full
  // definition CRUD incl. DELETE — the entitlements pattern).
  { table: "tenant_industry_config" },
  { table: "item_components", deleteGranted: true },

  // PHASE-016 POS cluster (migration 0024_pos_core.sql): the terminal
  // registry + the ledger-free floor plan (full CRUD incl. DELETE on
  // tables — the floor plan is editable), and the NARROW sync slice
  // (change_log append + read, sync_cursors SELECT/INSERT/UPDATE).
  { table: "pos_terminals" },
  { table: "pos_tables", deleteGranted: true },
  { table: "pos_checks" },
  { table: "pos_kitchen_tickets" },
  { table: "change_log" },
  { table: "sync_cursors" },

  // PHASE-017 automotive & distribution cluster (migration
  // 0025_automotive_distribution.sql): the partners-owned vehicle registry,
  // the sales-owned job cards + commission runs, and the distribution
  // module's tiers / free-goods rules / routes / visits / van-stock mirror /
  // rep settlements. Composition edits (route_customers) and the van_stocks
  // mirror rewrite carry DELETE; everything else is status-lifecycled.
  { table: "vehicles" },
  { table: "job_cards" },
  { table: "job_card_lines" },
  { table: "customer_tiers" },
  { table: "free_goods_rules" },
  { table: "routes" },
  { table: "route_customers", deleteGranted: true },
  { table: "route_visits" },
  { table: "van_stocks", deleteGranted: true },
  { table: "rep_settlements" },
  { table: "rep_settlement_lines" },
  { table: "commission_runs" },
  { table: "commission_run_lines" },

  // PHASE-018 manufacturing cluster (migration 0026_manufacturing.sql):
  // the BOM registry + lines, production orders + the frozen explosion
  // snapshot lines, consumptions, scraps, and QC inspections. bom_lines
  // carries DELETE (the DRAFT full-replace — the only delete grant); the
  // rest are status-lifecycled.
  { table: "bills_of_materials" },
  { table: "bom_lines", deleteGranted: true },
  { table: "production_orders" },
  { table: "production_order_lines" },
  { table: "production_consumptions" },
  { table: "production_scraps" },
  { table: "inspections" },

  // PHASE-019 CRM/service-billing cluster (migration 0027_crm_projects.sql):
  // the projects dimension (accounting-owned), the crm intake (leads, tasks,
  // activities), the service-contract family (contracts + billing schedule +
  // the invoices idempotency guard + advances), service orders + lines (the
  // job-card generalization, tombstone-based), and time entries. All
  // status-lifecycled — no delete grants anywhere in the cluster.
  { table: "projects" },
  { table: "leads" },
  { table: "crm_tasks" },
  { table: "crm_activities" },
  { table: "service_contracts" },
  { table: "contract_billing_schedule" },
  { table: "contract_invoices" },
  { table: "contract_advances" },
  { table: "service_orders" },
  { table: "service_order_lines" },
  { table: "crm_time_entries" },

  // PHASE-020 sync cluster (migration 0029_sync_foundation.sql): the
  // soft-delete GC ledger and the push dedupe ledger. Both carry the
  // sanctioned DELETE grant (the retention/GC maintenance jobs — the
  // entitlements/manual-journal-drafts pattern: a job-owned delete, never
  // a user-plane one).
  { table: "tombstones", deleteGranted: true },
  { table: "inbox_commands", deleteGranted: true },

  // PHASE-023 external-integrations cluster (migration
  // 0035_external_integrations.sql): the certificate S-10 registry + its
  // usage audit (DELETE = the offboarding purge only — the tombstones
  // job-owned pattern), the per-tenant adapter rollout flags, the parked
  // bank-statement lines, the commerce staging tables, and the billing
  // payout batches. e_invoicing_submissions itself is registered with the
  // PHASE-009 cluster above.
  { table: "e_invoicing_certificates", deleteGranted: true },
  { table: "e_invoicing_certificate_usage", deleteGranted: true },
  { table: "e_invoicing_adapter_settings" },
  { table: "bank_statement_parked_lines" },
  { table: "commerce_channel_orders" },
  { table: "commerce_channel_imports", deleteGranted: true },
  { table: "billing_payouts" },
  // PHASE-024 security hardening (migration 0036): the offboarding flow
  // state machine (tenant-owned during the flow — the row dies with the
  // tenant in the purge it tracks; purged_tenants is platform-owned and
  // not in this registry).
  { table: "tenant_offboarding" },

  // PHASE-026 fixed-assets cluster (migration 0037): the asset categories
  // (BR-041 purpose links), the asset register, the monthly depreciation
  // runs + their append-only 🔒 lines (UPDATE grant-denied; DELETE is
  // grant-capable but POLICY-OWNED by the erp.depreciation_lines_guard
  // trigger — posted-run lines never leave; DELETE passes only for
  // purge_mode or DRAFT-run assembly resets), the disposal documents, and
  // the audited revaluations. Everything else is status-lifecycled — no
  // delete grants on the rest of the cluster (deactivation is the category
  // delete; disposals are documents).
  { table: "asset_categories" },
  { table: "assets" },
  { table: "depreciation_runs" },
  { table: "depreciation_lines", deleteGranted: true },
  { table: "asset_disposals" },
  { table: "asset_revaluations" },
  // PHASE-027 notes & installments cluster (migration 0038): the notes
  // register + the append-only 🔒 custody log (DELETE granted for the purge
  // trigger policy — UPDATE is grant-denied outright, the
  // erp.note_events_guard trigger owns the DELETE policy) + installment
  // plans/lines. Four tables — the auto-generated A-suite extends by +24.
  { table: "notes" },
  { table: "note_events", deleteGranted: true },
  { table: "installment_plans" },
  { table: "installment_lines", deleteGranted: true },
  // PHASE-028 budgeting cluster (migration 0039): the versioned budget
  // register + the period grid lines. budgets has NO delete grant (the
  // version chain is audited history — REVISED/CLOSED stay readable for
  // variance truth); budget_lines carries deleteGranted for the DRAFT
  // bulk-replace path (the service never deletes a non-DRAFT parent's
  // lines). Two tables — the auto-generated A-suite extends by +12.
  { table: "budgets" },
  { table: "budget_lines", deleteGranted: true },
  // PHASE-029 payroll cluster (migration 0040): the PII-restricted
  // employee file + the versioned salary structures with their components +
  // the monthly runs with their append-only 🔒 run lines (UPDATE
  // grant-denied outright; DELETE grant-capable but POLICY-OWNED by the
  // erp.payroll_run_lines_guard trigger — DRAFT recalc resets + purge
  // only) + the employee loans with their schedule lines (no deletes:
  // lines transition, never leave). Seven tables — the auto-generated
  // A-suite extends by +42.
  { table: "employees" },
  { table: "salary_structures" },
  { table: "salary_components", deleteGranted: true },
  { table: "payroll_runs" },
  { table: "payroll_run_lines", deleteGranted: true },
  { table: "employee_loans" },
  { table: "employee_loan_lines" },
  // PHASE-035 gate repair (recorded): the four 0041 consolidation tables
  // (groups, membership, eliminations, runs — all under the standard
  // erp.apply_tenant_policy macro, owner-plane rows). The restored lineage
  // shipped them unregistered — the A-suite's negative proof (every
  // tenant_id table registered) had never run on a fresh chain to catch it.
  // The auto-generated A-suite extends by +24.
  { table: "consolidation_groups" },
  { table: "group_entities" },
  { table: "elimination_entries" },
  { table: "consolidation_runs" },
  // PHASE-036 (Blueprint v3.0 · CR-06): the extensibility core's five
  // tenant tables (migration 0049 — the FD-18/FD-19/FD-20 substrate):
  // the definitions registry (archive-not-delete — NO delete grant), the
  // TYPED value store (deleteGranted: the replace-semantics path — a
  // PATCH omitting a key clears its value), the picklist pair
  // (archive-not-delete), and the form-layout store (deleteGranted: the
  // role-override removal path). Five tables — the auto-generated A-suite
  // extends by +30.
  { table: "custom_field_definitions" },
  { table: "custom_field_values", deleteGranted: true },
  { table: "custom_picklists" },
  { table: "custom_picklist_options" },
  { table: "form_layouts", deleteGranted: true },
  // PHASE-037 (Blueprint v3.0 · CR-07, migration 0050): the ZATCA EIAS
  // device registry — the chain anchor (icv_counter) is immutable
  // history, so NO delete grant (SELECT/INSERT/UPDATE only; the purge
  // path covers offboarding). One table — the auto-generated A-suite
  // extends by +6.
  { table: "zatca_devices" },
  // PHASE-038 (Blueprint v3.0 · CR-08, migrations 0051–0054): the
  // procurement sourcing & supplier-collaboration cluster. The two line
  // tables carry the DELETE grant (the replace-on-DRAFT-edit /
  // re-submission paths — the services never delete a non-DRAFT
  // parent's lines); everything else is archive-not-delete (sourcing
  // history, the append-only release ledger, the workflow states). The
  // award snapshot (quote_comparisons) is evidence — no deletes. Thirteen
  // tables — the auto-generated A-suite extends by +78.
  { table: "rfqs" },
  { table: "rfq_lines", deleteGranted: true },
  { table: "supplier_quotes" },
  { table: "supplier_quotes_lines", deleteGranted: true },
  { table: "quote_comparisons" },
  { table: "blanket_orders" },
  { table: "blanket_releases" },
  { table: "supplier_ratings" },
  { table: "approved_supplier_items" },
  { table: "supplier_advances" },
  { table: "early_payment_discount_terms" },
  { table: "capex_requests" },
  { table: "tender_intakes" },
  // PHASE-039 (Blueprint v3.0 · CR-09, migrations 0055 + 0059): the
  // returns cluster — the customer RMA pair, the managed-warranty register,
  // and the supplier RMA mirror. Workflow history is archive-not-delete on
  // the three headers (SELECT/INSERT/UPDATE only); the two line tables
  // carry the DELETE grant (replace-on-edit, DRAFT only — the rfq_lines
  // precedent). Five tables — the auto-generated A-suite extends by +30.
  { table: "return_authorizations" },
  { table: "return_authorization_lines", deleteGranted: true },
  { table: "warranty_registrations" },
  { table: "supplier_return_authorizations" },
  { table: "supplier_return_authorization_lines", deleteGranted: true },
  // PHASE-039 (Blueprint v3.0 · CR-09, migrations 0056 + 0058): the
  // dunning + collections cluster — the policy ladder, the BR-065 letter
  // register with its late-fee columns, the logged collection actions, and
  // the collection-agency pair. All archive-not-delete (compliance
  // history: agencies suspend, referrals close, letters and actions are
  // evidence — NO deleteGranted on any of the five). Five tables — the
  // auto-generated A-suite extends by +30.
  { table: "dunning_policies" },
  { table: "dunning_letters" },
  { table: "collection_actions" },
  { table: "collection_agencies" },
  { table: "collection_referrals" },
  // PHASE-040 (Blueprint v3.0 · CR-10, migration 0060): the data-onboarding
  // substrate — saved import column maps + export templates. Tenant user
  // data (no document/compliance semantics): the DELETE grant is legitimate
  // (mappings are re-editable and removable), the entitlements precedent.
  // One table — the auto-generated A-suite extends by +6.
  { table: "import_mappings", deleteGranted: true },
  // PHASE-041 (Blueprint v3.0 · CR-11, migration 0064): the communications
  // hub. message_templates + notification_preferences are tenant user data
  // (re-editable and removable — the import_mappings precedent); the other
  // two are LEDGER/log semantics (SELECT/INSERT/UPDATE only — no app-role
  // DELETE, the dunning_letters precedent). Four tables — the
  // auto-generated A-suite extends by +24.
  { table: "message_templates", deleteGranted: true },
  { table: "outbound_messages" },
  { table: "notification_preferences", deleteGranted: true },
  { table: "communication_log" },
  // PHASE-042 (Blueprint v3.0 · CR-12, migrations 0065/0066): the
  // manufacturing-execution cluster. work_centers/routings/routing_operations/
  // production_order_operations/rework_orders/downtime_records/item_standard_
  // costs are master-data/document rows (SELECT/INSERT/UPDATE — version
  // lifecycles, no app-role DELETE, the 0026 manufacturing precedent).
  // Seven tables — the auto-generated A-suite extends by +42.
  { table: "work_centers" },
  { table: "routings" },
  { table: "routing_operations" },
  { table: "production_order_operations" },
  { table: "rework_orders" },
  { table: "downtime_records" },
  { table: "item_standard_costs" },
  // PHASE-044 (Blueprint v3.0 · CR-14, migrations 0067…0071): the WMS
  // cluster. The location tree + LPN + the packaging register + strategies/
  // schedules/classifications/policies/jobs are master data
  // (SELECT/INSERT/UPDATE — lifecycles, no app-role DELETE, the 0026
  // precedent); bin_contents is a POSITION table (SELECT/INSERT/UPDATE);
  // waves/tasks/documents/lines/kit orders + exceptions are document rows;
  // serial_movements + returnable_packaging_movements are append-only
  // logs (SELECT/INSERT only — the stock_moves discipline, deleteGranted
  // false). Twenty-two tables — the auto-generated A-suite extends by +132.
  { table: "warehouse_zones" },
  { table: "warehouse_aisles" },
  { table: "warehouse_racks" },
  { table: "warehouse_bins" },
  { table: "lpns" },
  { table: "bin_contents" },
  { table: "returnable_packaging" },
  { table: "returnable_packaging_movements" },
  { table: "putaway_rules" },
  { table: "pick_strategies" },
  { table: "pick_waves" },
  { table: "pick_tasks" },
  { table: "cycle_count_schedules" },
  { table: "cycle_count_documents" },
  { table: "cycle_count_lines" },
  { table: "abc_classifications" },
  { table: "serial_movements" },
  { table: "transfer_pricing_policies" },
  { table: "transit_exceptions" },
  { table: "inventory_alert_jobs" },
  { table: "warehouse_kit_orders" },
  { table: "warehouse_kit_lines" },
  // PHASE-043 (CR-13 — MRP & Planning; migrations 0074…0078): the planning
  // cluster — mps_entries, the BOM planning satellites (substitutions/
  // outputs/bill_of_resources — DELETE granted for the DRAFT full-replace
  // discipline, the bom_lines 0026 precedent), the MRP run family (runs +
  // demand lines + supply lines + suggestions — status lifecycles, no
  // deletes: superseded rows stay as audit trail), and the tolling pair.
  // lot_sizing_rules carries NO tenant_id (the global permissions-pattern
  // catalog — deliberately not registered here).
  { table: "mps_entries" },
  { table: "bom_substitutions", deleteGranted: true },
  { table: "bom_outputs", deleteGranted: true },
  { table: "bill_of_resources", deleteGranted: true },
  { table: "mrp_runs" },
  { table: "mrp_demand_lines" },
  { table: "mrp_supply_lines" },
  { table: "mrp_suggestions" },
  { table: "contract_mfg_orders" },
  { table: "contract_mfg_moves" },
  // PHASE-045 (CR-15 — HR Core; migrations 0080…0086; started in parallel
  // with the 043-completion review per the owner's directive): the HR
  // operational cluster — the shift family (templates + the employee ×
  // date roster grid — DELETE granted: a grid cell is replaceable by
  // design), the punch sessions (no DELETE: the operational truth;
  // corrections arrive as new rows, BR-082), the overtime family (the
  // pre-approval lifecycle), the leave family (per-year balance cells +
  // the simple-approval requests), and the holiday calendars.
  { table: "shifts", deleteGranted: true },
  { table: "shift_rotations", deleteGranted: true },
  { table: "attendance_records" },
  { table: "overtime_rules" },
  { table: "overtime_entries" },
  { table: "leave_types" },
  { table: "leave_balances" },
  { table: "leave_requests" },
  { table: "holiday_calendars", deleteGranted: true },
  { table: "holidays", deleteGranted: true },
  // PHASE-045 T-05 (migration 0087, added 2026-11-15): the device-import
  // cluster — the import LOG (append-only: no UPDATE, no DELETE — the
  // fingerprint floor's evidence) and the anomaly QUARANTINE (no DELETE:
  // the quarantine is the evidence; the resolution is the UPDATE).
  { table: "attendance_import_batches" },
  { table: "attendance_import_anomalies" },
  // PHASE-046 (CR-16 — HR Payroll Compliance; migrations 0089/0090): the
  // statutory cluster — the contribution profiles + the PIT brackets (the
  // verification trail is evidence: NO delete grant — retirement is
  // status RETIRED, BR-085), the EOSB tiers (master data — DELETE
  // granted, the shifts precedent), and the EOSB calculations (the
  // computation evidence: SELECT/INSERT/UPDATE only). Four tables — the
  // auto-generated A-suite extends by +24.
  { table: "statutory_contribution_profiles" },
  { table: "payroll_tax_brackets" },
  { table: "eosb_rules", deleteGranted: true },
  { table: "eosb_calculations" },
  // PHASE-047 (CR-17 — HR Growth, Talent & Performance; migrations
  // 0095–0097; the W-1 foundation wave): the talent cluster — FOURTEEN
  // tables in three families. Master/operational data (DELETE granted:
  // the typed service guards own the lifecycles): performance_cycles,
  // competencies, competency_levels, vacancies, training_programs,
  // org_units, positions, employee_documents. The evidence discipline
  // (SELECT/INSERT/UPDATE only — the terminal soft states are status
  // flips, never erasures): performance_reviews (the 360 aggregate's
  // source rows), goals (CANCELLED), applicants (the hiring record),
  // interviews (the panel record), training_enrollments (WITHDRAWN),
  // certifications (renewal is the UPDATE). The auto-generated A-suite
  // extends by +84.
  { table: "performance_cycles", deleteGranted: true },
  { table: "performance_reviews" },
  { table: "competencies", deleteGranted: true },
  { table: "competency_levels", deleteGranted: true },
  { table: "goals" },
  { table: "vacancies", deleteGranted: true },
  { table: "applicants" },
  { table: "interviews" },
  { table: "training_programs", deleteGranted: true },
  { table: "training_enrollments" },
  { table: "certifications" },
  { table: "org_units", deleteGranted: true },
  { table: "positions", deleteGranted: true },
  { table: "employee_documents", deleteGranted: true },
  // PHASE-047 (W-3, T-09 — migration 0099, D-06): the hr-expiry-sweep's
  // registration + run-stats row (the 044 inventory pattern — SELECT/
  // INSERT/UPDATE only, the config row is the register; the upsert is
  // the update path). The auto-generated A-suite extends by +6.
  { table: "hr_alert_jobs" },
  // PHASE-048 (CR-18 — Projects & Contracting; migrations 0100–0103; the
  // W-8 foundation wave, 2026-11-20): the projects cluster — ELEVEN
  // tables. Planning data (DELETE granted — the typed service guards
  // own the lifecycles; the 028 budget_lines DRAFT-bulk-replace
  // precedent): project_wbs_tasks, project_budget_lines (budgets NO
  // delete — the approved curve is the variance truth, the 028
  // precedent), project_resource_allocations. The evidence discipline
  // (SELECT/INSERT/UPDATE only — the commercial record is audited
  // history): change_orders (REJECTED stays readable), retention_
  // accounts (the ledger), progress_certificates (the billing events),
  // service_visits (CLOSED is the terminal state), ias23_capitalizations
  // (the computation evidence). Master data (DELETE granted — the
  // certificates' RESTRICT edge protects the ones with history):
  // subcontractor_agreements. The auto-generated A-suite extends by +66.
  { table: "project_wbs_tasks", deleteGranted: true },
  { table: "project_budgets" },
  { table: "project_budget_lines", deleteGranted: true },
  { table: "project_resource_allocations", deleteGranted: true },
  { table: "change_orders" },
  { table: "subcontractor_agreements", deleteGranted: true },
  { table: "subcontractor_certificates" },
  { table: "retention_accounts" },
  { table: "progress_certificates" },
  { table: "service_visits" },
  { table: "ias23_capitalizations" },
  // PHASE-049 (CR-19, extended by v3.2/CR-50 — CMMS Asset Maintenance;
  // migrations 0105–0107; the W-16 foundation wave, 2026-11-21): the
  // CMMS cluster — EIGHT tables. Master data (DELETE granted — the typed
  // service guards own the lifecycles; generated history's FKs protect
  // the parents): maintenance_plans, maintenance_plan_tasks (the
  // checklist CASCADEs with its plan — the 0101 budget_lines precedent),
  // asset_meters, asset_spares (the BOM), asset_tags (the signed codes).
  // The evidence discipline (SELECT/INSERT/UPDATE only — the audited
  // history): maintenance_work_orders (the machine + the G-59 completion
  // stamp — the order history is the service timeline's spine),
  // asset_meter_readings (the readings log the usage views derive from),
  // asset_transfers (the approval ladder — REJECTED stays readable, the
  // change_orders precedent). The auto-generated A-suite extends by +48.
  { table: "maintenance_plans", deleteGranted: true },
  { table: "maintenance_plan_tasks", deleteGranted: true },
  { table: "maintenance_work_orders" },
  { table: "asset_meters", deleteGranted: true },
  { table: "asset_meter_readings" },
  { table: "asset_spares", deleteGranted: true },
  { table: "asset_tags", deleteGranted: true },
  { table: "asset_transfers" },
  // PHASE-049 (W-17, the work-order engine + plans; migration 0109; the
  // D-02-dated honest +9/+10 provision — 0105's own recorded note): the
  // engine's two line tables. maintenance_cost_lines (the three cost
  // collectors): master data WITH DELETE granted (0105's own class for
  // service-guarded lifecycles — the typed service refuses every touch
  // after COMPLETION by name, WORK_ORDER_COMPLETED; the open order's
  // lines are the working surface). maintenance_work_order_steps (the
  // carried checklist + per-step results): S/I/U only — NO DELETE ever
  // (BR-098's integrity floor: an open step cannot be deleted to force
  // completion). The auto-generated A-suite extends by +12.
  { table: "maintenance_cost_lines", deleteGranted: true },
  { table: "maintenance_work_order_steps" },
  // PHASE-050 (CR-20 — QMS, Quality Management System; migrations
  // 0113–0116; the W-24 foundation wave, 2026-11-22): the quality
  // cluster — TWELVE tables. Master data (DELETE granted — the typed
  // service guards own the lifecycles): quality_specifications (the
  // per-item parameter register), hazard_registers (the tenant-owned
  // HACCP structure, D-15). Rebuildable derived data (DELETE granted —
  // the fold recomputes): supplier_quality_scores (the 038 feed
  // contract's own rows, D-13). The evidence discipline (SELECT/INSERT/
  // UPDATE only — the audited history): spc_measurements (the chart's
  // own samples), ncr_records (BR-102's spine + the G-62 stamp),
  // capa_records (BR-103 + the G-63 stamp), complaints (the NCR link),
  // calibration_records (the instrument-asset history, D-08),
  // coa_documents (the frozen certificate snapshot),
  // batch_quality_holds (the INV-035 audit trail), recall_registry
  // (the drill's record), quality_management_reviews (the indicator
  // pack). The auto-generated A-suite extends by +72.
  { table: "quality_specifications", deleteGranted: true },
  { table: "spc_measurements" },
  { table: "ncr_records" },
  { table: "capa_records" },
  { table: "complaints" },
  { table: "calibration_records" },
  { table: "supplier_quality_scores", deleteGranted: true },
  { table: "coa_documents" },
  { table: "batch_quality_holds" },
  { table: "recall_registry" },
  { table: "quality_management_reviews" },
  { table: "hazard_registers", deleteGranted: true },
  // PHASE-051 (CR-21 — Foreign Trade & Logistics; migrations 0119–0122;
  // the W-33 foundation wave, 2026-11-24): the trade cluster — FOURTEEN
  // tables. Master data (DELETE granted — the tenant's own registries):
  // incoterms (the ownership-matrix registry, D-10/D-16), hs_code_registry
  // (the starter set, NO duty rates on the rows). The evidence discipline
  // (SELECT/INSERT/UPDATE only — the audited history): letters_of_credit
  // (the G-64 anchor), lc_amendments, lc_documents (BR-105's anchor),
  // documentary_collections, bills_of_lading (the shipment's own anchor),
  // packing_lists, certificates_of_origin (the frozen snapshot),
  // customs_declarations (INV-036's COMPLETED floor),
  // customs_declaration_lines (the tenant's own duty rows),
  // bonded_warehouse_moves (the G-66 anchor), duty_drawback_claims
  // (BR-108's evidence gate), shipment_tracking_events (the append-only
  // milestone log). The auto-generated A-suite extends by +84.
  { table: "letters_of_credit" },
  { table: "lc_amendments" },
  { table: "lc_documents" },
  { table: "documentary_collections" },
  { table: "incoterms", deleteGranted: true },
  { table: "bills_of_lading" },
  { table: "packing_lists" },
  { table: "certificates_of_origin" },
  { table: "customs_declarations" },
  { table: "customs_declaration_lines" },
  { table: "hs_code_registry", deleteGranted: true },
  { table: "bonded_warehouse_moves" },
  { table: "duty_drawback_claims" },
  { table: "shipment_tracking_events" },
  // PHASE-052 (CR-22 — Workflow & Approvals Engine; migrations
  // 0127–0130; the W-43 foundation wave, 2026-11-27 — the owner's
  // approval dispatch §1a): the workflow cluster — SIX tables, ALL
  // under the evidence discipline (SELECT/INSERT/UPDATE only — no
  // DELETE): workflow_definitions (the definition register —
  // deactivation via the active flag, the immutable snapshots' source),
  // workflow_steps (the ordered chain), workflow_instances (INV-037's
  // terminal floor — the frozen history), workflow_step_instances
  // (the timeline's own step history, PP-17), delegations (the absence
  // windows — tenant DATA, editable, never deleted),
  // escalation_events (the sweep's append-only evidence, the
  // structural dedupe). The auto-generated A-suite extends by +36.
  { table: "workflow_definitions" },
  { table: "workflow_steps" },
  { table: "workflow_instances" },
  { table: "workflow_step_instances" },
  { table: "delegations" },
  { table: "escalation_events" },
  // PHASE-053 (CR-23 — Accounting Depth & Treasury; migrations
  // 0132–0142; the W-52 foundation wave, 2026-11-30 — the owner's
  // approval dispatch §1a): the depth cluster — TWENTY-TWO tables:
  // analytic_dimension_definitions (the audited configuration
  // register — deactivation via the status flag) ·
  // cost_center_hierarchies (the DERIVED closure cache — DELETE
  // granted, the rebuild's stale-pair removal; the
  // entitlements/hs_code_registry precedent) · fx_revaluation_runs /
  // fx_revaluation_lines / fx_hedge_contracts (G-68's register —
  // S/I/U only) · partner_netting_documents /
  // partner_netting_applications (G-69's register) ·
  // intercompany_vouchers / intercompany_voucher_legs (G-70's
  // register — the legs are TENANT-LOCAL rows; the cross-tenant
  // attack test's own substrate) · bank_guarantees · vault_registers
  // · vault_transactions · custody_documents ·
  // cash_flow_forecasts / cash_flow_forecast_lines (the
  // working-document class — DELETE granted, the DRAFT cleanup) ·
  // split_payment_allocments · travel_requests · per_diem_policies ·
  // mileage_rates · corporate_cards · accounting_books ·
  // ic_trade_links (the per-side rows, zero cross-tenant writes).
  // The auto-generated A-suite extends by +132.
  // PHASE-053 (W-61 — T-11, D-13): the employee-spend surfaces (migration
  // 0145): custody_settlements (the 038 applications pattern applied to
  // employees) + card_charge_splits (the statement-line → claim splitting
  // evidence) — both S/I/U only (the evidence discipline, no DELETE).
  { table: "analytic_dimension_definitions" },
  { table: "cost_center_hierarchies", deleteGranted: true },
  { table: "fx_revaluation_runs" },
  { table: "fx_revaluation_lines" },
  { table: "fx_hedge_contracts" },
  { table: "partner_netting_documents" },
  { table: "partner_netting_applications" },
  { table: "intercompany_vouchers" },
  { table: "intercompany_voucher_legs" },
  { table: "bank_guarantees" },
  { table: "vault_registers" },
  { table: "vault_transactions" },
  { table: "custody_documents" },
  { table: "cash_flow_forecasts", deleteGranted: true },
  { table: "cash_flow_forecast_lines", deleteGranted: true },
  { table: "split_payment_allocments" },
  { table: "travel_requests" },
  { table: "per_diem_policies" },
  { table: "mileage_rates" },
  { table: "corporate_cards" },
  { table: "accounting_books" },
  { table: "ic_trade_links" },
  { table: "custody_settlements" },
  { table: "card_charge_splits" },
  // PHASE-053 (W-62 — T-12, PP-09): the closing checklist (migration
  // 0146): the tenant's own persisted close plan per period + its
  // ordered items — both S/I/U only (the evidence discipline, no
  // DELETE; the stamps are append-once terminal states).
  { table: "closing_checklists" },
  { table: "closing_checklist_items" },
  // PHASE-054 (W-67 — T-01/T-02, the foundation wave; migrations
  // 0147–0151): the tax & corporate-compliance cluster — FOURTEEN
  // tables. The CIT provisions (runs + the GL-derived lines) · the
  // non-VAT declarations with INV-039's immutability once filed · the
  // WHT rules + certificates (G-72) · the excise positions · the stamp
  // duty registers · the tax calendar + the obligation events (G-08) ·
  // the ZATCA Phase-2 registers (the CSID certificates with the
  // secrets-managed key + the clearance/reporting submissions with the
  // one-live-submission hardening) · the ETA mirror · the impairment
  // interface stub (the PHASE-066 landing) · the equity share movements
  // (the IAS 33 register) — all S/I/U only (the evidence discipline,
  // no DELETE; the submissions are append-once history).
  { table: "tax_provision_runs" },
  { table: "tax_provision_lines" },
  { table: "tax_declarations" },
  { table: "withholding_tax_rules" },
  { table: "withholding_certificates" },
  { table: "excise_positions" },
  { table: "stamp_duty_registers" },
  { table: "tax_calendar" },
  { table: "tax_obligations" },
  { table: "zatca_certificates" },
  { table: "zatca_submissions" },
  { table: "eta_submissions" },
  { table: "asset_impairments" },
  { table: "equity_share_movements" },
  // PHASE-055 (W-82, migrations 0156–0157 — T-01): the public API &
  // webhooks cluster — FIVE tables. The tenant API keys (INV-040: the
  // raw key never persisted, the SHA-256 hash the only stored form) ·
  // the per-key exact-IP allowlists (the only DELETE-bearing member —
  // an allowlist entry is removable data, never frozen evidence) · the
  // sliding-window usage counters · the outbound webhook endpoints
  // (the sealed-secret subscription register — a disabled endpoint is
  // a state, never a removal) · the append-only delivery ledger with
  // the per-endpoint monotonic seq (the CDC replay's own floor).
  { table: "api_keys" },
  { table: "api_ip_allowlists", deleteGranted: true },
  { table: "api_usage_counters" },
  { table: "webhook_endpoints" },
  { table: "webhook_deliveries" },
  // PHASE-056 (W-97, migrations 0165–0168 — T-01): the payments &
  // commerce cluster — SEVEN tables, the identity-isolation triple
  // updated IN THE SAME INCREMENT (the 055 W-95 catch's own lesson —
  // the registry widening and the attack suite travel together now).
  // The payment links (the hosted-checkout rail — the link token its
  // own globally-unique secret) · the idempotent provider-event ledger
  // (INV-041's (provider, event) dedup axis) · the commerce channel
  // connections (the sealed-token OAuth store) · the store order
  // staging (the never-auto-post match ladder) · the carrier shipments
  // (the rate/label/tracking register) · the append-only carrier
  // milestone events · the bank feed imports (into the EXISTING bank
  // reconciliation).
  { table: "payment_links" },
  { table: "payment_provider_events" },
  { table: "commerce_channel_connections" },
  { table: "store_order_staging" },
  { table: "carrier_shipments" },
  { table: "carrier_shipment_events" },
  { table: "bank_feed_imports" },
  // PHASE-057 (W-117, dated 2026-12-07 — the 056 W-97 lesson honored: the
  // registry widening and the attack suite travel in the SAME increment):
  // the BI & Analytics family's EIGHT tables (migrations 0176–0178).
  { table: "report_definitions", deleteGranted: true },
  { table: "report_views", deleteGranted: true },
  { table: "report_shares" },
  { table: "dashboard_layouts", deleteGranted: true },
  { table: "report_schedules", deleteGranted: true },
  { table: "report_alerts", deleteGranted: true },
  { table: "kpi_definitions", deleteGranted: true },
  { table: "kpi_snapshots" },
  // PHASE-058 (W-133, dated 2026-12-08 — the 056 W-97/057 W-117 lesson
  // honored: the registry widening and the attack suite travel in the SAME
  // increment): the Enterprise Identity & Governance family's SEVENTEEN
  // tables (migrations 0182–0186). The identity federation four — the SSO
  // configurations + the LDAP bridge (sealed-secrets registers — UPDATE
  // to rotate, the suspend is the honest terminal) · the SCIM tokens
  // (hashed credentials — the revoke is the terminal, frozen evidence) ·
  // the user passkeys (the deactivate is the terminal). The governance
  // privacy three — the DSR register (compliance evidence) · the consent
  // records (a withdrawn consent is a state, never a delete) · the
  // retention policies (the run counts are frozen evidence — UPDATE to
  // change, never DELETE). The governance audit five — the internal
  // audit programs + the risk registers + the fraud rules + the SoD
  // rules (authored configuration, DELETE granted) · the fraud cases
  // (investigation evidence — the disposition is the honest terminal).
  // The signatures two — the requests (UPDATE for the ladder, never
  // DELETE — legal evidence) + the APPEND-ONLY events (INSERT only, the
  // 055 delivery-ledger class). The v3.1/CR-46 three — the
  // signing-authority rules + the contract obligations (authored
  // configuration, DELETE granted) · the board resolutions (legal
  // evidence — the amendment is append-only, never DELETE).
  { table: "sso_configurations" },
  { table: "ldap_configurations" },
  { table: "scim_tokens" },
  { table: "user_passkeys" },
  { table: "data_subject_requests" },
  { table: "consent_records" },
  { table: "retention_policies" },
  { table: "internal_audit_programs", deleteGranted: true },
  { table: "risk_registers", deleteGranted: true },
  { table: "fraud_rules", deleteGranted: true },
  { table: "fraud_cases" },
  { table: "sod_rules", deleteGranted: true },
  { table: "signature_requests" },
  { table: "signature_events" },
  { table: "signing_authority_rules", deleteGranted: true },
  { table: "board_resolutions" },
  { table: "contract_obligations", deleteGranted: true },
  // PHASE-059 (W-153 — migration 0192/0194, the same-increment law): the
  // per-tenant backup/export registers (evidence rows — UPDATE to
  // progress, never DELETE: the job row IS the audit) · the quota
  // register (ONE row per tenant, the operating contract — never
  // DELETE) · the archival register (evidence rows, never DELETE) ·
  // the FinOps records (append-only cost evidence — INSERT + SELECT
  // only, corrections arrive as new lines; the NULL-tenant
  // platform-shared lines stay behind the platform GUC exactly like
  // the audit ledger's platform rows).
  { table: "tenant_backup_jobs" },
  { table: "tenant_export_jobs" },
  { table: "tenant_quotas" },
  { table: "archival_jobs" },
  { table: "finops_cost_records" },
  // PHASE-059 (W-168 — migration 0200, the same-increment law): the
  // tenant session-plane IP allowlist — the 055 api_ip_allowlists
  // exact-match precedent extended to the whole tenant session plane
  // (DELETE granted: the PUT replacement law's delete-then-insert
  // inside ONE transaction — the register's entries are removable
  // data, exactly the 0156 §5 allowlist discipline; the offboarding
  // purge rides the erp_migrate path).
  { table: "tenant_ip_allowlists", deleteGranted: true },
  // PHASE-060 (W-174 — migrations 0201/0203/0204/0205, the same-increment
  // law — the 056 W-97/057 W-117/058 W-133/059 W-153 lesson honored from
  // the FIRST increment this time): the Sales & CRM Depth family's
  // SEVENTEEN tenant-scoped tables — the stage ladder · the opportunity
  // register · the campaigns family (register + members + costs) · the
  // targets/territories/forecasts trio (+ the assignment windows) · the
  // pricing depth family (agreements + rules + channels) · the rebate
  // family (append-only versions + per-period accruals) · the drop-ship
  // chain · the contact-scoped portal accounts · the partner credit
  // score history. ALL S/I/U/D to erp_app (the registers are management
  // planes, deleteGranted by the grants they carry; the append-only
  // disciplines live at the service layer, never the grants).
  { table: "sales_pipeline_stages", deleteGranted: true },
  { table: "opportunities", deleteGranted: true },
  { table: "campaigns", deleteGranted: true },
  { table: "campaign_members", deleteGranted: true },
  { table: "campaign_costs", deleteGranted: true },
  { table: "sales_targets", deleteGranted: true },
  { table: "territories", deleteGranted: true },
  { table: "territory_assignments", deleteGranted: true },
  { table: "sales_forecasts", deleteGranted: true },
  { table: "price_agreements", deleteGranted: true },
  { table: "price_list_rules", deleteGranted: true },
  { table: "sales_channels", deleteGranted: true },
  { table: "rebate_agreements", deleteGranted: true },
  { table: "rebate_accruals", deleteGranted: true },
  { table: "drop_ship_links", deleteGranted: true },
  { table: "portal_accounts", deleteGranted: true },
  { table: "partner_credit_scores", deleteGranted: true },
  // PHASE-061 (W-193 — migrations 0212/0213/0214, the same-increment law
  // carried): the POS & Retail Depth family's SEVEN tenant-scoped tables —
  // the loyalty core (the program register + the per-partner accounts + the
  // append-only ledger) · the gift cards (the card register + the
  // append-only card ledger) · the POS extension (the external-API tokens +
  // the per-station hardware profiles). THREE registers hold the app-role
  // DELETE (programs/accounts/profiles — the live-config management planes);
  // the gift_cards register does NOT (the admin void/expire acts are UPDATE
  // stamps, never DELETEs — the card's history is the ledger); the TWO
  // LEDGERS carry NO app-role DELETE (append-only); the pos_api_tokens
  // carry NO DELETE either (the revoke is an UPDATE stamp — the 055
  // api_keys precedent). The A5 arm asserts the grant-denial shape on the
  // four DELETE-less tables.
  { table: "loyalty_programs", deleteGranted: true },
  { table: "loyalty_accounts", deleteGranted: true },
  { table: "loyalty_transactions" },
  { table: "gift_cards" },
  { table: "gift_card_transactions" },
  { table: "pos_api_tokens" },
  { table: "pos_hardware_profiles", deleteGranted: true },
  // PHASE-062 (W-209 — migrations 0220/0221/0222/0223/0224/0225/0227, the
  // same-increment law carried): the UX Excellence family's TWELVE
  // tenant-scoped tables — the UX foundation (the per-user preferences +
  // the white-label branding) · the list planes (the autosave drafts +
  // the batch-operations register) · the record-collaboration register ·
  // the document-design planes (the append-only print events + the
  // label templates) · the guidance planes (the onboarding checklist +
  // the changelog + the problem reports) · the locale packs · the
  // sync-conflict resolutions. TEN registers hold the app-role DELETE
  // (the live-config/content management planes); the append-only
  // disciplines — print_events (a print act is a fact) ·
  // record_comments (the soft-delete stamps) · problem_reports (the
  // support history) · bulk_operations (the job register's audit
  // evidence) · sync_conflict_resolutions (the resolution history) —
  // carry NO app-role DELETE. The A5 arm asserts the grant-denial shape
  // on the five DELETE-less tables.
  { table: "user_ui_preferences", deleteGranted: true },
  { table: "tenant_branding", deleteGranted: true },
  { table: "document_drafts", deleteGranted: true },
  { table: "bulk_operations" },
  { table: "record_comments" },
  { table: "print_events" },
  { table: "barcode_label_templates", deleteGranted: true },
  { table: "onboarding_checklist_states", deleteGranted: true },
  { table: "changelog_entries", deleteGranted: true },
  { table: "problem_reports" },
  { table: "locale_packs", deleteGranted: true },
  { table: "sync_conflict_resolutions" },
  // PHASE-063 (W-230 — migrations 0229/0230, the same-increment law
  // carried): the Gulf & Arabic Differentiators family's FIVE
  // tenant-scoped tables — the seasonal registers (the pack register +
  // the per-item demand profiles feeding the 043 reorder engine) · the
  // Islamic-finance family (the murabaha/tawarruq template pack + the
  // contracts + the installment schedules — no interest by
  // construction, G-79's own register). THREE registers hold the
  // app-role DELETE (the live-config management planes: the packs, the
  // profiles, the products); the FINANCIAL-RECORD pair —
  // islamic_finance_contracts + islamic_finance_installments — carry
  // NO app-role DELETE (a contract is cancelled, never deleted — the
  // reversals-only spirit; the installments ride the contract). The A5
  // arm asserts the grant-denial shape on the two DELETE-less tables.
  { table: "season_packs", deleteGranted: true },
  { table: "season_demand_profiles", deleteGranted: true },
  { table: "islamic_finance_products", deleteGranted: true },
  { table: "islamic_finance_contracts" },
  { table: "islamic_finance_installments" },
  // PHASE-064 (W-248 — migrations 0233/0234, the same-increment law
  // carried): the AI Copilot & Intelligent Automation family's FOUR
  // tenant-scoped tables (CR-34 — the register-recorded reversal of
  // the documented non-goal #9): the tenant settings (the opt-in
  // DEFAULT FALSE — INV-045's own floor) + the append-only audit
  // ledger (every model call recorded) + the staged-drafts
  // suggestions ledger + the append-only cost ledger. NO app-role
  // DELETE on any of the four (the audit and cost ledgers are
  // append-only facts — INSERT + SELECT only; the settings row and
  // the suggestions ledger are the tenant's retained records, never
  // app-deleted). The A5 arm asserts the grant-denial shape on all
  // four; the A4 UPDATE-denial arm carries ai_interactions +
  // ai_cost_ledgers in the NO_UPDATE_GRANT set (the print_events/
  // finops_cost_records append-only precedent).
  { table: "ai_settings" },
  { table: "ai_interactions" },
  { table: "ai_suggestions" },
  { table: "ai_cost_ledgers" },
  // PHASE-065 (W-268 — migrations 0236/0237/0239, the same-increment
  // law carried): the Growth Platform & Customer Success family's FOUR
  // tenant-scoped tables (CR-35 — D-03's tenant/platform split): the
  // referrer tenant's own referral-code register + the append-only
  // reward-credit ledger (D-07: grant rows positive, application rows
  // negative — the balance is a SUM, never a mutated column) + the
  // one-row-per-tenant telemetry opt-out floor (D-11) + the
  // append-only closed-vocabulary usage-event register (D-11: the
  // structural privacy law — NO payload column at all). NO app-role
  // DELETE on any of the four (the credit and usage ledgers are
  // append-only facts — INSERT + SELECT only; the codes register and
  // the settings row are the tenant's retained records, never
  // app-deleted). The A5 arm asserts the grant-denial shape on all
  // four; the A4 UPDATE-denial arm carries reward_credits +
  // usage_events in the NO_UPDATE_GRANT set (the 0233
  // ai_interactions/ai_cost_ledgers append-only precedent).
  { table: "referral_codes" },
  { table: "reward_credits" },
  { table: "growth_settings" },
  { table: "usage_events" },
  // PHASE-066 (W-286 — migrations 0249/0250/0251/0252, the same-increment
  // law carried): the IFRS Advanced Compliance I family's ELEVEN
  // tenant-scoped tables (CR-42 — the D-02 tenant-plane law: ALL ELEVEN
  // are the tenant's own compliance data; NO platform-plane register
  // this phase): the estimate-family five (the IAS 24 relation graph +
  // the IAS 20 grants + the IAS 37 provisions + the append-only
  // provision-movement ledger + the disclosure-only contingencies) +
  // the impairment family three (the CGU register with the D-15
  // approval gate + the append-only impairment-test result ledger +
  // the D-07 empty-capable goodwill register — the assets additive
  // columns for IFRS 5/IAS 40 ride the EXISTING assets row above,
  // never a new registry member) + the IAS 1 going-concern assessment +
  // the ECL pair (the evidenced rate register + the append-only run
  // ledger). NO app-role DELETE on any of the eleven (the three
  // append-only fact ledgers — provision_movements · impairment_tests
  // · ecl_runs — are INSERT + SELECT only, the reward_credits/
  // usage_events class; the eight registers carry RETIRED/CLOSED
  // terminals as UPDATEs, never deletes). The A5 arm asserts the
  // grant-denial shape on all eleven; the A4 UPDATE-denial arm carries
  // the three append-only ledgers in the NO_UPDATE_GRANT set (the
  // 065 growth-ledger precedent).
  { table: "related_party_relations" },
  { table: "government_grants" },
  { table: "provisions" },
  { table: "provision_movements" },
  { table: "contingencies" },
  { table: "cgus" },
  { table: "impairment_tests" },
  { table: "goodwill_records" },
  { table: "going_concern_assessments" },
  { table: "ecl_rates" },
  { table: "ecl_runs" },
  // PHASE-066 (W-290, migration 0256): the D-15 append-only
  // allocation ledger — one row per asset→CGU window with the one-
  // open-window partial unique index; the window close is the single
  // sanctioned UPDATE (effective_to ONCE — the cgus register's own
  // S/I/U family, the identity facts INSERT-only, NO app-role
  // DELETE).
  { table: "cgu_asset_allocations" },
  // PHASE-066 (W-291, migration 0257): the D-15 append-only
  // goodwill→CGU allocation ledger — one row per goodwill→CGU window
  // with the one-open-window partial unique index (the 0256 pattern
  // verbatim); the window close is the single sanctioned UPDATE
  // (effective_to ONCE — the goodwill_records register's own S/I/U
  // family, the identity facts INSERT-only, NO app-role DELETE).
  { table: "goodwill_cgu_allocations" },
  // PHASE-067 (W-302 — migrations 0260/0261/0262/0263/0264, the
  // same-increment law carried): the IFRS Advanced Compliance II
  // family's ELEVEN tenant-scoped tables (CR-43 — the D-02
  // tenant-plane law: ALL ELEVEN are the tenant's own compliance
  // data; NO platform-plane register this phase): the IFRS 3
  // combination pair (the acquisition register with the SoD approval
  // pair + the append-only PPA worksheet ledger — corrections are
  // REVERSAL rows, never edits) + the IFRS 2 SBP pair (the plan
  // register with the settlement class + the grant register with the
  // sourced model inputs) + the IAS 19 family three (the plan
  // register + the versioned assumption register with its NOT-NULL
  // source evidence + the append-only run-history ledger) + the IAS
  // 29 pair (the index series register with the NOT-NULL designation
  // evidence + the append-only restatement run register with the
  // D-08 REFUSED row) + the L2-18 XBRL pair (the mapping register +
  // the append-only tagged-fact run artifact with the D-09 export
  // gate). The group_entities OWNERSHIP ADDITIVE COLUMNS (nci_
  // percentage + ownership_evidence + ownership_formalized_at) ride
  // the EXISTING group_entities row above, never a new registry
  // member (the 0250 assets-additive precedent). NO app-role DELETE
  // on any of the eleven (the FOUR append-only fact ledgers —
  // ppa_allocations + actuarial_runs + hyperinflation_runs +
  // xbrl_tagged_facts — are INSERT + SELECT only, the provision_
  // movements/impairment_tests/ecl_runs class; the seven registers
  // carry RETIRED/CLOSED/FORFEITED terminals as UPDATEs, never
  // deletes). The A5 arm asserts the grant-denial shape on all
  // eleven; the A4 UPDATE-denial arm carries the four append-only
  // ledgers in the NO_UPDATE_GRANT set (the 065/066 growth-ledger
  // precedent).
  { table: "business_combinations" },
  { table: "ppa_allocations" },
  { table: "sbp_plans" },
  { table: "sbp_grants" },
  { table: "db_plans" },
  { table: "actuarial_assumptions" },
  { table: "actuarial_runs" },
  { table: "inflation_indices" },
  { table: "hyperinflation_runs" },
  { table: "xbrl_mappings" },
  { table: "xbrl_tagged_facts" },
  // PHASE-068 (W-319 — migrations 0267/0268/0269, the
  // same-increment law carried): the accrual engine, revenue
  // recognition & recurring-commerce family's SEVEN tenant-scoped
  // tables (CR-44 — the D-02 tenant-plane law: ALL SEVEN are the
  // tenant's own accounting/commerce data; NO platform-plane
  // register this phase): the allocation pair (the multi-consumer
  // schedule register + the period grid with the partial-unique
  // exactly-once guard) + the recurring-commerce family three (the
  // generic invoice templates + the append-only idempotent run
  // ledger + the customer standing orders — the blanket_orders
  // discipline mirrored, the generated sales orders ARE the
  // releases, no eighth register) + the usage/balance pair (the
  // subscription metered usage + the append-only IFRS-15 derived
  // register). The recurring_journals AUTO-REVERSAL ADDITIVE COLUMNS
  // (reversal_mode + accrual_kind + the accrual/reversal journal
  // pair links) + the invoice-line deferral flags (sales side
  // is_deferred + deferral_schedule_id · supplier side is_prepaid +
  // prepaid_schedule_id) ride the EXISTING registers above, never
  // new registry members (the 0250/0264 assets-additive precedent).
  // NO app-role DELETE on any of the seven (the TWO append-only
  // fact ledgers — recurring_invoice_runs + contract_balances — are
  // INSERT + SELECT only, the actuarial_runs/xbrl_tagged_facts
  // class; the five registers carry PAUSED/RETIRED/CLOSED/COMPLETED
  // terminals as UPDATEs, never deletes). The A5 arm asserts the
  // grant-denial shape on all seven; the A4 UPDATE-denial arm
  // carries the two append-only ledgers in the NO_UPDATE_GRANT set.
  { table: "allocation_schedules" },
  { table: "allocation_schedule_lines" },
  { table: "recurring_invoice_templates" },
  { table: "recurring_invoice_runs" },
  { table: "standing_orders" },
  { table: "subscription_usage_events" },
  { table: "contract_balances" },
];

export const TENANT_TABLE_NAMES: readonly string[] = TENANT_TABLES_REGISTRY.map(
  (row) => row.table,
);
