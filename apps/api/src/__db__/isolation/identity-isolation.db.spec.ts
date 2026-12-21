import { beforeAll, describe, expect, it } from "vitest";

import { appClient, ensureTestDb, seedTenants, superuserClient, TENANT_A, TENANT_B } from "../test-db";
import {
  TENANT_TABLE_NAMES,
  TENANT_TABLES_REGISTRY,
} from "./tables.registry";

/**
 * PHASE-003 T13 — the FIRST FULL RUN of the tenant-isolation attack suite
 * (TENANT_ISOLATION_TESTS §2; SECURITY_TEST_PLAN §2) over every registered
 * tenant-owned table, generated from the registry:
 *
 * - A1 no-GUC reads fail closed                     - A7 id-based probes see nothing
 * - A2 foreign-GUC reads never leak this tenant     - A8 aggregates stay empty
 * - A3 mismatched-tenant INSERTs are policy-denied  - A9 join shapes stay confined
 * - A4 foreign-GUC UPDATEs touch 0 rows             - A10 union/CTE shapes confined
 * - A5 DELETE is denied by grants (no DELETE grant)
 * - Structural: FORCE RLS + USING/WITH CHECK per table; registry completeness
 *   (a tenant-owned table missing from the registry fails the build).
 *
 * Fixtures are seeded by the bootstrap role (superuser) exactly like a
 * migration would; every ATTACK runs as `erp_app` (RLS enforced).
 *
 * Variant-policy tables (roles, role_permissions): template rows
 * (tenant_id IS NULL) are intentionally readable by every tenant — the
 * generated A2 expectation for them counts ONLY tenant-owned rows, and the
 * write attacks still must not cross tenants. Dedicated template-guard
 * tests prove the app role can never INSERT/UPDATE/DELETE a template row.
 */

const VARIANT = new Set(
  TENANT_TABLES_REGISTRY.filter((row) => row.variantTemplateRows).map((row) => row.table),
);

/** Tables whose app-role DELETE grant is by-design (A5: 0 foreign rows). */
const DELETE_GRANTED = new Set(
  TENANT_TABLES_REGISTRY.filter((row) => row.deleteGranted).map((row) => row.table),
);

/**
 * PHASE-059 (W-153): the documented PLATFORM-VARIANT class — tables
 * bearing a NULLABLE tenant_id that is OPTIONAL CONTEXT, never
 * tenant-owned data (the phase doc §2 item 9: "Support-ticket and status
 * tables are platform-scoped (not tenant RLS)" — the check-rls.ts
 * documented set mirrored here). Members carry the platform_scope_only
 * policy (both predicates erp.platform_scope_active()) and are attacked
 * by the dedicated platform-scope arms below (a tenant GUC reads 0
 * rows); they are NOT in the registry (never tenant-attackable) and are
 * excluded from the registry-completeness scan by this documented set —
 * a new member requires a dated row here + the check-rls.ts twin + the
 * attack arms, the same-increment law.
 *
 * PHASE-065 (W-268, dated 2026-12-17 — the class's platform-attribution
 * extension, disclosed): the Growth Platform family's TWO
 * tenant_id-bearing platform-scoped registers join the documented set —
 * customer_health_scores (ONE advisory row per tenant, D-13) +
 * partner_tenant_links (the attribution + RECORDED-CONSENT link, D-09).
 * Their tenant_id is a PLATFORM-OWNED attribution axis, never
 * tenant-owned data (a tenant GUC reads 0 rows on both — the
 * growth-foundation platform arms prove it; the check-rls.ts twin
 * carries the same dated extension).
 */
const PLATFORM_VARIANT_TABLES = new Set([
  "support_tickets",
  "customer_health_scores",
  "partner_tenant_links",
]);

/** Tables with NO app-role UPDATE grant at all (A4: the denial itself proves
 * the row cannot be touched — journal_lines/partner_subledger_entries are
 * append-only by grants per INV-003/INV-009, like audit_events). */
const NO_UPDATE_GRANT = new Set([
  // PHASE-062 (W-209, migration 0223): the append-only print/reprint
  // register — INSERT + SELECT only (a print act is a fact, the
  // reason log is the audit trail; any UPDATE is grant-denied
  // outright).
  "print_events",
  // PHASE-059 (W-153, migration 0194): the append-only FinOps cost
  // evidence — INSERT + SELECT only (a cost line is never edited,
  // corrections arrive as new lines — the ingestion idempotence's own
  // law; any UPDATE is grant-denied outright).
  "finops_cost_records",
  // PHASE-064 (W-248, migration 0233): the AI family's append-only
  // pair — the audit ledger of every model call (INV-045 clause (3)) +
  // the cost ledger (clause (4)) — INSERT + SELECT only (an audit row
  // is a fact; a cost line is never edited; the print_events/
  // finops_cost_records precedent class).
  "ai_interactions",
  "ai_cost_ledgers",
  // PHASE-065 (W-268, migrations 0236/0237 — the 0233 append-only
  // precedent class carried): the growth family's TWO append-only
  // ledgers — the reward-credit ledger (D-07: grant rows positive,
  // application rows negative; a ledger line is a fact, never edited)
  // + the usage-event register (D-11: the high-write telemetry facts;
  // the retention sweep is the platform's own act, never an app-role
  // UPDATE) — INSERT + SELECT only (any UPDATE is grant-denied
  // outright).
  "reward_credits",
  "usage_events",
  // PHASE-066 (W-286, migrations 0249/0250/0252 — the 065 growth-ledger
  // append-only precedent class carried): the IFRS family's THREE
  // append-only fact ledgers — the provision-movement ledger (D-03:
  // addition/use/release/reversal movements; corrections are reversing
  // movements, never edits) + the impairment-test result ledger (D-03:
  // a test row is a result written once — re-tests and corrections are
  // NEW rows, the no-last-write-wins law) + the ECL run ledger (D-03:
  // a run row is a fact — the DRAFT worksheet snapshot, the COMPLETED
  // run with its engine journal, or the BR-113 REFUSED row) — INSERT +
  // SELECT only (any UPDATE is grant-denied outright).
  "provision_movements",
  "impairment_tests",
  "ecl_runs",
  // PHASE-067 (W-302, migrations 0260/0262/0263/0264 — the 065/066
  // growth-ledger append-only precedent class carried): the IFRS
  // Advanced Compliance II family's FOUR append-only fact ledgers —
  // the PPA worksheet ledger (D-03: an allocation line is a fact;
  // corrections are REVERSAL rows referencing the negated line,
  // never edits) + the actuarial run-history ledger (D-03: a
  // valuation run is a fact — the consumed assumption snapshot with
  // its COMPLETED ⇔ journal shape; re-runs are NEW rows) + the
  // hyperinflation restatement run register (D-03: a bounded run is
  // a fact — the index snapshot, the net-monetary gain/loss, or the
  // D-08 REFUSED row) + the XBRL tagged-fact run artifact (D-03/D-09:
  // a generation run is a fact — the tagged fact set with its
  // validation report; the export gate refuses, never rewrites) —
  // INSERT + SELECT only (any UPDATE is grant-denied outright).
  "ppa_allocations",
  "actuarial_runs",
  "hyperinflation_runs",
  "xbrl_tagged_facts",
  // PHASE-068 (W-319, migrations 0268/0269 — the 065/066/067
  // growth-ledger append-only precedent class carried): the accrual
  // & recurring-commerce family's TWO append-only fact ledgers —
  // the recurring-generation run ledger (D-03/D-06: one run row
  // per (template, period) EVER, GENERATED/SKIPPED/FAILED at birth;
  // re-runs are NEW rows for NEW periods, never edits) + the
  // IFRS-15 contract-balance derived register (D-03/D-15: one
  // computation row per (contract, as_of), landed COMPLETE at
  // birth with its computation stamp; re-computations are NEW rows
  // for NEW as_of dates) — INSERT + SELECT only (any UPDATE is
  // grant-denied outright). The five family registers
  // (allocation_schedules + allocation_schedule_lines +
  // recurring_invoice_templates + standing_orders +
  // subscription_usage_events) carry S/I/U — their PAUSED/RETIRED/
  // CLOSED/POSTED terminals are sanctioned UPDATEs (the
  // contract_billing_schedule grid class; the posted-slice
  // immutability rides the engine law + the schema-floor
  // posted-shape CHECKs, disclosed at 0267 §2).
  "recurring_invoice_runs",
  "contract_balances",
  // PHASE-058 (W-133, migration 0185): the append-only signature evidence
  // ledger — INSERT + SELECT only, the 055 webhook-deliveries class
  // verbatim (any UPDATE is grant-denied outright).
  "signature_events",
  "audit_events",
  "journal_lines",
  "partner_subledger_entries",
  "cash_movements",
  "treasury_allocations",
  // PHASE-016 (migration 0024): the sync change feed is append-only.
  "change_log",
  // PHASE-009 (migration 0013): INV-012's append-only substrate.
  "tax_document_summaries",
  // PHASE-010 (migration 0014): the append-only stock ledger (INV-010/
  // INV-017 — grants + guard trigger mirror cash_movements).
  "stock_moves",
  // PHASE-011 (migration 0017): the audited re-allocation documents are
  // INSERT-only by grants (status CHECK admits only POSTED — the trail
  // cannot be rewritten).
  "purchase_reallocations",
  "purchase_reallocation_lines",
  // PHASE-020 (migration 0029): the push dedupe ledger is INSERT + DELETE
  // only (the retention job's sweep) — replays rewrite nothing, ever.
  "inbox_commands",
  // PHASE-012 (migration 0019): the sales mirror — INSERT-only by grants.
  "sales_reallocations",
  "sales_reallocation_lines",
  // PHASE-014 (migration 0021): the append-only billing trail (grants +
  // guard trigger — the audit_events pattern).
  "billing_events",
  // PHASE-045 T-05 (migration 0087, added 2026-11-15): the import LOG
  // is append-only by grants (SELECT/INSERT — no UPDATE, no DELETE —
  // the fingerprint floor's evidence never rewrites). The anomaly
  // QUARANTINE carries UPDATE (the resolution write) so it is NOT in
  // this set.
  "attendance_import_batches",
  // PHASE-023 (migration 0035): the certificate usage audit is
  // INSERT + SELECT only (grants) — every decrypt/sign is append-only
  // history; retention is the DELETE-granted sweep.
  "e_invoicing_certificate_usage",
  // PHASE-026 (migration 0037): the per-asset depreciation lines are
  // append-only 🔒 (INV-003 pattern): UPDATE is grant-denied outright
  // (proven here); DELETE is grant-CAPABLE but policy-owned by the
  // erp.depreciation_lines_guard trigger (posted-run lines are immutable
  // history — DELETE passes only for purge_mode or DRAFT-run assembly
  // resets). The column fallback below (updated_at) exists on the table,
  // so the A4 denial proves the grant shape directly.
  "depreciation_lines",
  // PHASE-029 (migration 0040): the per-employee run lines are append-only
  // 🔒 (INV-003/INV-025 pattern): UPDATE is grant-denied outright (proven
  // here); DELETE is grant-CAPABLE but policy-owned by the
  // erp.payroll_run_lines_guard trigger (posted-run lines are immutable
  // history — DELETE passes only for purge_mode or DRAFT-run recalculation
  // resets). The updated_at column exists, so the A4 denial proves the
  // grant shape directly.
  "payroll_run_lines",
  // PHASE-027 (migration 0038): the append-only 🔒 custody log (INV-003/
  // INV-024 pattern): UPDATE is grant-denied outright (proven here); DELETE
  // is grant-CAPABLE but policy-owned by the erp.note_events_guard trigger
  // (custody history is immutable — DELETE passes only under purge_mode).
  "note_events",
  // PHASE-044 (migrations 0067/0069): the append-only ledgers — the
  // per-serial movement ledger (T-11's completeness subject — a movement
  // row is history, never rewritten) and the returnable-packaging deposit
  // log (the stock_moves discipline): UPDATE is grant-denied outright.
  "serial_movements",
  "returnable_packaging_movements",
]);

/** Fixture rows seeded per tenant (A2's total-count expectation). The
 * default is exactly one per registered table; uoms carries two (KG + G —
 * the conversion fixture needs a valid from≠to pair); journal_lines carries
 * two (a balanced DEBIT+CREDIT pair — the INV-001/002 deferred trigger
 * enforces balance on every committed entry, fixture or not). */
const EXPECTED_ROWS_PER_TENANT: Record<string, number> = {
  uoms: 2,
  journal_lines: 2,
  // PHASE-008: two GL hosts (the 1:1 cash-account link needs distinct
  // accounts) + two treasury accounts (CASH + BANK — transfers require
  // from ≠ to).
  // PHASE-063 (W-230, dated 2026-12-14): +THREE murabaha accounts per
  // tenant (cost · markup-receivable · Islamic-finance-profit — the
  // islamic_finance_products' pairwise-distinct CHECK needs THREE
  // distinct refs): 2 → 5.
  accounts: 5,
  cash_accounts: 2,
  // PHASE-010: two warehouses per tenant (transfers require from ≠ to).
  warehouses: 2,
  // PHASE-015: the stock fixture + the COMPOSITE fixture (item_components
  // needs two distinct items per tenant — the distinct-component CHECK).
  items: 2,
  // PHASE-041: the unified interaction log carries a MESSAGE + a CALL row
  // per tenant (both kinds exercise the kind↔channel CHECK shapes).
  communication_log: 2,
  // PHASE-048 (CR-18): the retention ledger carries BOTH sides per tenant
  // (the CUSTOMER register row + the SUBCONTRACTOR row per agreement —
  // the one-ledger-both-sides law, D-09).
  retention_accounts: 2,
  // PHASE-049 (CR-19 — the CMMS cluster, W-16): the transfers' from ≠ to
  // law needs a SECOND branch per tenant (the abababab-2000 pair — the
  // warehouses/warehouses-2 precedent).
  branches: 2,
  // PHASE-067 (W-302, migrations 0260/0264): the acquirer ≠ acquiree
  // CHECK on business_combinations needs a SECOND group entity per
  // tenant (the b0410411-2000 pair — the cross-member the 0041 design
  // sanctions: the member is another tenant BY DESIGN); the NCI
  // presentation additive columns (nci_percentage + ownership_evidence
  // + ownership_formalized_at) land NULL on both rows — the honest
  // not-yet-formalized state.
  group_entities: 2,
};
function expectedRowsFor(table: string): number {
  return EXPECTED_ROWS_PER_TENANT[table] ?? 1;
}

/** A tenant-owned row per registered table, seeded as the bootstrap role. */
async function seedFixtures(superuser: {
  query: (sql: string, values?: unknown[]) => Promise<{ rowCount: number | null }>;
}): Promise<void> {
  await seedTenants(superuser as never);
  await superuser.query(
    `INSERT INTO roles (id, tenant_id, key, name, name_ar, is_system)
     VALUES
       ('dddddddd-0000-4000-8000-000000000001', $1, 'owner_a', 'Owner A', 'مالك أ', false),
       ('dddddddd-0000-4000-8000-000000000002', $2, 'owner_b', 'Owner B', 'مالك ب', false)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO role_permissions (role_id, tenant_id, permission_id)
     VALUES ('dddddddd-0000-4000-8000-000000000001', $1, 'partners.view'),
            ('dddddddd-0000-4000-8000-000000000002', $2, 'partners.view')
     ON CONFLICT (role_id, permission_id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // users are global; one per tenant for memberships/invitations/sessions.
  await superuser.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES
       ('eeeeeeee-0000-4000-8000-000000000001', 'iso-a@test', 'A', 'x', 'ACTIVE'),
       ('eeeeeeee-0000-4000-8000-000000000002', 'iso-b@test', 'B', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
  );
  // PHASE-004 fixtures (migrations 0006/0007): one row per registered
  // table per tenant, FK-consistent, idempotent.
  await superuser.query(
    `INSERT INTO branches (id, tenant_id, code, name, name_ar)
     VALUES
       ('abababab-0000-4000-8000-000000000001', $1, 'MAIN', 'Branch A', 'فرع أ'),
       ('abababab-0000-4000-8000-000000000002', $2, 'MAIN', 'Branch B', 'فرع ب')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO tenant_settings (id, tenant_id, key, value)
     VALUES
       ('acacacac-0000-4000-8000-000000000001', $1, 'general.default_locale', '"ar"'::jsonb),
       ('acacacac-0000-4000-8000-000000000002', $2, 'general.default_locale', '"ar"'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO subscriptions (id, tenant_id, plan_id, period_start, period_end)
     VALUES
       ('adadadad-0000-4000-8000-000000000001', $1,
        '30000000-0000-4000-8000-000000000002', '2026-01-01', '2026-12-31'),
       ('adadadad-0000-4000-8000-000000000002', $2,
        '30000000-0000-4000-8000-000000000002', '2026-01-01', '2026-12-31')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES
       ('aeaeaeae-0000-4000-8000-000000000001', $1, 'platform.branches', 'PLAN'),
       ('aeaeaeae-0000-4000-8000-000000000002', $2, 'platform.branches', 'PLAN')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO support_sessions (id, tenant_id, platform_user_id, opt_in, ticket_ref, reason, expires_at)
     VALUES
       ('afafafaf-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', false, 'ISO-1', 'iso fixture',
        now() + interval '4 hours'),
       ('afafafaf-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', false, 'ISO-2', 'iso fixture',
        now() + interval '4 hours')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable)
     VALUES
       ('b0b0b0b0-0000-4000-8000-000000000001', $1, '1000', 'Assets A', 'الأصول', 'ASSET', false),
       ('b0b0b0b0-0000-4000-8000-000000000002', $2, '1000', 'Assets B', 'الأصول', 'ASSET', false)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO account_purposes (id, tenant_id, purpose_key, account_id, active_from)
     VALUES
       ('b1b1b1b1-0000-4000-8000-000000000001', $1, 'AR_CONTROL',
        'b0b0b0b0-0000-4000-8000-000000000001', '2026-01-01'),
       ('b1b1b1b1-0000-4000-8000-000000000002', $2, 'AR_CONTROL',
        'b0b0b0b0-0000-4000-8000-000000000002', '2026-01-01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO memberships (id, tenant_id, user_id, role_id)
     VALUES
       ('ffffffff-0000-4000-8000-000000000001', $1, 'eeeeeeee-0000-4000-8000-000000000001',
        'dddddddd-0000-4000-8000-000000000001'),
       ('ffffffff-0000-4000-8000-000000000002', $2, 'eeeeeeee-0000-4000-8000-000000000002',
        'dddddddd-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO invitations (id, tenant_id, email, role_id, token_hash, expires_at, invited_by)
     VALUES
       ('eeeeeeee-1000-4000-8000-000000000001', $1, 'iso-a@test',
        'dddddddd-0000-4000-8000-000000000001', 'iso-token-a', now() + interval '72 hours',
        'eeeeeeee-0000-4000-8000-000000000001'),
       ('eeeeeeee-1000-4000-8000-000000000002', $2, 'iso-b@test',
        'dddddddd-0000-4000-8000-000000000002', 'iso-token-b', now() + interval '72 hours',
        'eeeeeeee-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO audit_events (id, tenant_id, action, entity_type, entity_id)
     VALUES
       ('eeeeeeee-2000-4000-8000-000000000001', $1, 'iso.seed', 'iso_fixture', $1),
       ('eeeeeeee-2000-4000-8000-000000000002', $2, 'iso.seed', 'iso_fixture', $2)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // PHASE-006 fixtures (migration 0009): one row per registered table per
  // tenant, FK-consistent, idempotent. (The migration's per-tenant uom/
  // credit-terms backfill only covers tenants existing at migration time —
  // the suite's tenants are created after the fresh boot, so the canonical
  // `is_system` rows are instantiated here exactly like onboarding does.)
  await superuser.query(
    `INSERT INTO uoms (id, tenant_id, code, name, name_ar, is_system)
     VALUES
       ('b2b2b2b2-0000-4000-8000-000000000001', $1, 'KG', 'Kilogram', 'كيلوجرام', true),
       ('b2b2b2b2-0000-4000-8000-000000000002', $2, 'KG', 'Kilogram', 'كيلوجرام', true)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO uoms (id, tenant_id, code, name, name_ar, is_system)
     VALUES
       ('b2b2b2b2-1000-4000-8000-000000000001', $1, 'G', 'Gram', 'جرام', true),
       ('b2b2b2b2-1000-4000-8000-000000000002', $2, 'G', 'Gram', 'جرام', true)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO credit_terms (id, tenant_id, code, name, name_ar, days, is_system)
     VALUES
       ('b3b3b3b3-0000-4000-8000-000000000001', $1, 'NET-30', 'Net 30 days', 'صافي 30 يومًا', 30, true),
       ('b3b3b3b3-0000-4000-8000-000000000002', $2, 'NET-30', 'Net 30 days', 'صافي 30 يومًا', 30, true)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO price_lists (id, tenant_id, name, name_ar, kind, currency_code)
     VALUES
       ('b4b4b4b4-0000-4000-8000-000000000001', $1, 'ISO List A', 'قائمة أ', 'SALE', 'SAR'),
       ('b4b4b4b4-0000-4000-8000-000000000002', $2, 'ISO List B', 'قائمة ب', 'SALE', 'SAR')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, credit_terms_id, price_list_id)
     VALUES
       ('b5b5b5b5-0000-4000-8000-000000000001', $1, 'CUSTOMER', 'ISO-A', 'Partner A', 'جهة أ',
        'b3b3b3b3-0000-4000-8000-000000000001', 'b4b4b4b4-0000-4000-8000-000000000001'),
       ('b5b5b5b5-0000-4000-8000-000000000002', $2, 'CUSTOMER', 'ISO-B', 'Partner B', 'جهة ب',
        'b3b3b3b3-0000-4000-8000-000000000002', 'b4b4b4b4-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO partner_contacts (id, tenant_id, partner_id, name)
     VALUES
       ('b6b6b6b6-0000-4000-8000-000000000001', $1, 'b5b5b5b5-0000-4000-8000-000000000001', 'Contact A'),
       ('b6b6b6b6-0000-4000-8000-000000000002', $2, 'b5b5b5b5-0000-4000-8000-000000000002', 'Contact B')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO partner_addresses (id, tenant_id, partner_id, type, line1)
     VALUES
       ('b7b7b7b7-0000-4000-8000-000000000001', $1, 'b5b5b5b5-0000-4000-8000-000000000001', 'BILLING', 'Line A'),
       ('b7b7b7b7-0000-4000-8000-000000000002', $2, 'b5b5b5b5-0000-4000-8000-000000000002', 'BILLING', 'Line B')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO item_categories (id, tenant_id, code, name, name_ar)
     VALUES
       ('b8b8b8b8-0000-4000-8000-000000000001', $1, 'CAT-A', 'Category A', 'فئة أ'),
       ('b8b8b8b8-0000-4000-8000-000000000002', $2, 'CAT-B', 'Category B', 'فئة ب')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO uom_conversions (id, tenant_id, from_uom_id, to_uom_id, factor)
     VALUES
       ('b9b9b9b9-0000-4000-8000-000000000001', $1,
        'b2b2b2b2-0000-4000-8000-000000000001', 'b2b2b2b2-1000-4000-8000-000000000001', 1000),
       ('b9b9b9b9-0000-4000-8000-000000000002', $2,
        'b2b2b2b2-0000-4000-8000-000000000002', 'b2b2b2b2-1000-4000-8000-000000000002', 1000)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO items (id, tenant_id, sku, name, name_ar, kind, uom_id, category_id)
     VALUES
       ('babababa-0000-4000-8000-000000000001', $1, 'ISO-ITEM-A', 'Item A', 'صنف أ', 'STOCK',
        'b2b2b2b2-0000-4000-8000-000000000001', 'b8b8b8b8-0000-4000-8000-000000000001'),
       ('babababa-0000-4000-8000-000000000002', $2, 'ISO-ITEM-B', 'Item B', 'صنف ب', 'STOCK',
        'b2b2b2b2-0000-4000-8000-000000000002', 'b8b8b8b8-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO barcodes (id, tenant_id, item_id, uom_id, code)
     VALUES
       ('bbbbbbbb-0000-4000-8000-000000000001', $1,
        'babababa-0000-4000-8000-000000000001', 'b2b2b2b2-0000-4000-8000-000000000001', '1234567890128'),
       ('bbbbbbbb-0000-4000-8000-000000000002', $2,
        'babababa-0000-4000-8000-000000000002', 'b2b2b2b2-0000-4000-8000-000000000002', '1234567890129')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO price_list_items (id, tenant_id, price_list_id, item_id, uom_id, unit_price)
     VALUES
       ('bcbcbcbc-0000-4000-8000-000000000001', $1,
        'b4b4b4b4-0000-4000-8000-000000000001', 'babababa-0000-4000-8000-000000000001',
        'b2b2b2b2-0000-4000-8000-000000000001', 10),
       ('bcbcbcbc-0000-4000-8000-000000000002', $2,
        'b4b4b4b4-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
        'b2b2b2b2-0000-4000-8000-000000000002', 10)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO partner_balances (id, tenant_id, partner_id, draft_balance)
     VALUES
       ('bdbdbdbd-0000-4000-8000-000000000001', $1, 'b5b5b5b5-0000-4000-8000-000000000001', 100),
       ('bdbdbdbd-0000-4000-8000-000000000002', $2, 'b5b5b5b5-0000-4000-8000-000000000002', 100)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO opening_balance_docs (id, tenant_id, kind, partner_id, amount, currency_code)
     VALUES
       ('bebebebe-0000-4000-8000-000000000001', $1, 'PARTNER',
        'b5b5b5b5-0000-4000-8000-000000000001', 100, 'SAR'),
       ('bebebebe-0000-4000-8000-000000000002', $2, 'PARTNER',
        'b5b5b5b5-0000-4000-8000-000000000002', 100, 'SAR')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO file_objects (id, tenant_id, owner_type, owner_id, storage_key, name, size_bytes, content_type)
     VALUES
       ('bfbfbfbf-0000-4000-8000-000000000001', $1, 'PARTNER', 'b5b5b5b5-0000-4000-8000-000000000001',
        'iso/fixture-a.pdf', 'fixture-a.pdf', 1234, 'application/pdf'),
       ('bfbfbfbf-0000-4000-8000-000000000002', $2, 'PARTNER', 'b5b5b5b5-0000-4000-8000-000000000002',
        'iso/fixture-b.pdf', 'fixture-b.pdf', 1234, 'application/pdf')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO import_jobs (id, tenant_id, kind, format, upload_token, file_key, created_by)
     VALUES
       ('c0c0c0c0-0000-4000-8000-000000000001', $1, 'PARTNERS', 'CSV', 'iso-token-a',
        'iso/partners-a.csv', 'eeeeeeee-0000-4000-8000-000000000001'),
       ('c0c0c0c0-0000-4000-8000-000000000002', $2, 'PARTNERS', 'CSV', 'iso-token-b',
        'iso/partners-b.csv', 'eeeeeeee-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // PHASE-007 fixtures (migrations 0010/0011): one row per registered table
  // per tenant, FK-consistent, idempotent. journal_lines carries the
  // balanced DEBIT+CREDIT pair the deferred INV-001/002 trigger demands;
  // partner_subledger_entries references the AR line (INV-009 shape).
  await superuser.query(
    `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date)
     VALUES
       ('c1c1c1c1-0000-4000-8000-000000000001', $1, 'FY2026', '2026-01-01', '2026-12-31'),
       ('c1c1c1c1-0000-4000-8000-000000000002', $2, 'FY2026', '2026-01-01', '2026-12-31')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date)
     VALUES
       ('c2c2c2c2-0000-4000-8000-000000000001', $1, 'c1c1c1c1-0000-4000-8000-000000000001',
        '2026-01', 'REGULAR', '2026-01-01', '2026-01-31'),
       ('c2c2c2c2-0000-4000-8000-000000000002', $2, 'c1c1c1c1-0000-4000-8000-000000000002',
        '2026-01', 'REGULAR', '2026-01-01', '2026-01-31')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO exchange_rates (id, tenant_id, currency_code, rate_date, rate)
     VALUES
       ('c3c3c3c3-0000-4000-8000-000000000001', $1, 'USD', '2026-01-15', 3.75),
       ('c3c3c3c3-0000-4000-8000-000000000002', $2, 'USD', '2026-01-15', 3.75)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO cost_centers (id, tenant_id, code, name, name_ar)
     VALUES
       ('c4c4c4c4-0000-4000-8000-000000000001', $1, 'CC-A', 'HQ', 'المركز الرئيسي'),
       ('c4c4c4c4-0000-4000-8000-000000000002', $2, 'CC-A', 'HQ', 'المركز الرئيسي')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO recurring_journals (id, tenant_id, name, template, schedule, start_date, next_run_date)
     VALUES
       ('c5c5c5c5-0000-4000-8000-000000000001', $1, 'ISO rent',
        '{"lines": []}'::jsonb, 'MONTHLY', '2026-01-01', '2026-02-01'),
       ('c5c5c5c5-0000-4000-8000-000000000002', $2, 'ISO rent',
        '{"lines": []}'::jsonb, 'MONTHLY', '2026-01-01', '2026-02-01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO approval_policies (id, tenant_id, doc_type, policy, applies_from)
     VALUES
       ('c6c6c6c6-0000-4000-8000-000000000001', $1, 'journal_entry',
        '{"mode": "single-approver"}'::jsonb, '2026-01-01'),
       ('c6c6c6c6-0000-4000-8000-000000000002', $2, 'journal_entry',
        '{"mode": "single-approver"}'::jsonb, '2026-01-01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO numbering_sequences (id, tenant_id, doc_type, period_key, next_value)
     VALUES
       ('c7c7c7c7-0000-4000-8000-000000000001', $1, 'journal_entry', '2026', 2),
       ('c7c7c7c7-0000-4000-8000-000000000002', $2, 'journal_entry', '2026', 2)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO number_assignments (id, tenant_id, doc_type, period_key, number, value)
     VALUES
       ('c8c8c8c8-0000-4000-8000-000000000001', $1, 'journal_entry', '2026', 'JE-2026-000001', 1),
       ('c8c8c8c8-0000-4000-8000-000000000002', $2, 'journal_entry', '2026', 'JE-2026-000001', 1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO manual_journals (id, tenant_id, created_by, status, entry_date, currency_code)
     VALUES
       ('c9c9c9c9-0000-4000-8000-000000000001', $1, 'eeeeeeee-0000-4000-8000-000000000001',
        'DRAFT', '2026-01-20', 'SAR'),
       ('c9c9c9c9-0000-4000-8000-000000000002', $2, 'eeeeeeee-0000-4000-8000-000000000002',
        'DRAFT', '2026-01-20', 'SAR')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO manual_journal_lines (id, tenant_id, manual_journal_id, line_no, account_id, direction, amount)
     VALUES
       ('cacacaca-0000-4000-8000-000000000001', $1, 'c9c9c9c9-0000-4000-8000-000000000001',
        1, 'b0b0b0b0-0000-4000-8000-000000000001', 'DEBIT', 50),
       ('cacacaca-0000-4000-8000-000000000002', $2, 'c9c9c9c9-0000-4000-8000-000000000002',
        1, 'b0b0b0b0-0000-4000-8000-000000000002', 'DEBIT', 50)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO journal_templates (id, tenant_id, created_by, name, lines)
     VALUES
       ('cbcbcbcb-0000-4000-8000-000000000001', $1, 'eeeeeeee-0000-4000-8000-000000000001',
        'ISO template', '[{"direction": "DEBIT"}]'::jsonb),
       ('cbcbcbcb-0000-4000-8000-000000000002', $2, 'eeeeeeee-0000-4000-8000-000000000002',
        'ISO template', '[{"direction": "DEBIT"}]'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO journal_entries (id, tenant_id, entry_no, entry_date, fiscal_period_id,
                                  currency_code, source_type, operation)
     VALUES
       ('cccccccc-0000-4000-8000-000000000001', $1, 'JE-2026-000001', '2026-01-20',
        'c2c2c2c2-0000-4000-8000-000000000001', 'SAR', 'iso_fixture', 'post'),
       ('cccccccc-0000-4000-8000-000000000002', $2, 'JE-2026-000001', '2026-01-20',
        'c2c2c2c2-0000-4000-8000-000000000002', 'SAR', 'iso_fixture', 'post')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO journal_lines (id, tenant_id, journal_entry_id, line_no, account_id,
                               direction, amount, base_amount, partner_id)
     VALUES
       ('cdcdcdcd-0000-4000-8000-000000000001', $1, 'cccccccc-0000-4000-8000-000000000001',
        1, 'b0b0b0b0-0000-4000-8000-000000000001', 'DEBIT', 50, 50,
        'b5b5b5b5-0000-4000-8000-000000000001'),
       ('cdcdcdcd-1000-4000-8000-000000000001', $1, 'cccccccc-0000-4000-8000-000000000001',
        2, 'b0b0b0b0-0000-4000-8000-000000000001', 'CREDIT', 50, 50, NULL),
       ('cdcdcdcd-0000-4000-8000-000000000002', $2, 'cccccccc-0000-4000-8000-000000000002',
        1, 'b0b0b0b0-0000-4000-8000-000000000002', 'DEBIT', 50, 50,
        'b5b5b5b5-0000-4000-8000-000000000002'),
       ('cdcdcdcd-1000-4000-8000-000000000002', $2, 'cccccccc-0000-4000-8000-000000000002',
        2, 'b0b0b0b0-0000-4000-8000-000000000002', 'CREDIT', 50, 50, NULL)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO partner_subledger_entries (id, tenant_id, partner_id, journal_entry_id,
                                            journal_line_id, entry_date, direction, amount,
                                            base_amount, currency_code, source_type)
     VALUES
       ('cececece-0000-4000-8000-000000000001', $1, 'b5b5b5b5-0000-4000-8000-000000000001',
        'cccccccc-0000-4000-8000-000000000001', 'cdcdcdcd-0000-4000-8000-000000000001',
        '2026-01-20', 'DEBIT', 50, 50, 'SAR', 'iso_fixture'),
       ('cececece-0000-4000-8000-000000000002', $2, 'b5b5b5b5-0000-4000-8000-000000000002',
        'cccccccc-0000-4000-8000-000000000002', 'cdcdcdcd-0000-4000-8000-000000000002',
        '2026-01-20', 'DEBIT', 50, 50, 'SAR', 'iso_fixture')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO reconciliation_runs (id, tenant_id, kind, as_of, status, control_balance, subledger_balance)
     VALUES
       ('cfcfcfcf-0000-4000-8000-000000000001', $1, 'AR', '2026-01-31', 'OK', 50, 50),
       ('cfcfcfcf-0000-4000-8000-000000000002', $2, 'AR', '2026-01-31', 'OK', 50, 50)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // PHASE-008 fixtures (migration 0012): two GL hosts per tenant (the
  // treasury 1:1 account link requires distinct accounts) + the eleven
  // treasury tables' FK-consistent rows, seeded exactly like onboarding.
  await superuser.query(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable)
     VALUES
       ('b0b0b0b0-1000-4000-8000-000000000001', $1, '1001', 'Cash Host A', 'نقدي أ', 'ASSET', false),
       ('b0b0b0b0-1000-4000-8000-000000000002', $2, '1001', 'Cash Host B', 'نقدي ب', 'ASSET', false)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO cash_accounts (id, tenant_id, name, name_ar, type, account_id, currency_code)
     VALUES
       ('d0d0d0d0-0000-4000-8000-000000000001', $1, 'Main Cash A', 'الصندوق أ', 'CASH',
        'b0b0b0b0-0000-4000-8000-000000000001', 'SAR'),
       ('d0d0d0d0-0000-4000-8000-000000000002', $2, 'Main Cash B', 'الصندوق ب', 'CASH',
        'b0b0b0b0-0000-4000-8000-000000000002', 'SAR'),
       ('d1d1d1d1-0000-4000-8000-000000000001', $1, 'Bank A', 'بنك أ', 'BANK',
        'b0b0b0b0-1000-4000-8000-000000000001', 'SAR'),
       ('d1d1d1d1-0000-4000-8000-000000000002', $2, 'Bank B', 'بنك ب', 'BANK',
        'b0b0b0b0-1000-4000-8000-000000000002', 'SAR')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO cash_movements (id, tenant_id, cash_account_id, direction, amount, currency_code,
                                 exchange_rate, base_amount, source_type, source_id, value_date)
     VALUES
       ('d2d2d2d2-0000-4000-8000-000000000001', $1, 'd0d0d0d0-0000-4000-8000-000000000001', 'IN',
        100, 'SAR', 1, 100, 'receipt', 'd3d3d3d3-0000-4000-8000-000000000001', '2027-01-05'),
       ('d2d2d2d2-0000-4000-8000-000000000002', $2, 'd0d0d0d0-0000-4000-8000-000000000002', 'IN',
        100, 'SAR', 1, 100, 'receipt', 'd3d3d3d3-0000-4000-8000-000000000002', '2027-01-05')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO receipts (id, tenant_id, status, cash_account_id, partner_id, method, currency_code,
                           amount, value_date, allocated_amount)
     VALUES
       ('d3d3d3d3-0000-4000-8000-000000000001', $1, 'DRAFT', 'd0d0d0d0-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', 'CASH', 'SAR', 100, '2027-01-05', 0),
       ('d3d3d3d3-0000-4000-8000-000000000002', $2, 'DRAFT', 'd0d0d0d0-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', 'CASH', 'SAR', 100, '2027-01-05', 0)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO payments (id, tenant_id, status, cash_account_id, partner_id, method, currency_code,
                           amount, value_date, allocated_amount)
     VALUES
       ('d4d4d4d4-0000-4000-8000-000000000001', $1, 'DRAFT', 'd0d0d0d0-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', 'CASH', 'SAR', 50, '2027-01-06', 0),
       ('d4d4d4d4-0000-4000-8000-000000000002', $2, 'DRAFT', 'd0d0d0d0-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', 'CASH', 'SAR', 50, '2027-01-06', 0)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO treasury_allocations (id, tenant_id, receipt_id, open_item_id, amount)
     VALUES
       ('d5d5d5d5-0000-4000-8000-000000000001', $1, 'd3d3d3d3-0000-4000-8000-000000000001',
        'cececece-0000-4000-8000-000000000001', 40),
       ('d5d5d5d5-0000-4000-8000-000000000002', $2, 'd3d3d3d3-0000-4000-8000-000000000002',
        'cececece-0000-4000-8000-000000000002', 40)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO expense_categories (id, tenant_id, code, name, name_ar, account_id)
     VALUES
       ('d6d6d6d6-0000-4000-8000-000000000001', $1, 'RENT-A', 'Rent A', 'إيجار أ',
        'b0b0b0b0-0000-4000-8000-000000000001'),
       ('d6d6d6d6-0000-4000-8000-000000000002', $2, 'RENT-B', 'Rent B', 'إيجار ب',
        'b0b0b0b0-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO expenses (id, tenant_id, status, category_id, cash_account_id, payee_name,
                           currency_code, amount, value_date)
     VALUES
       ('d7d7d7d7-0000-4000-8000-000000000001', $1, 'DRAFT', 'd6d6d6d6-0000-4000-8000-000000000001',
        'd0d0d0d0-0000-4000-8000-000000000001', 'Landlord A', 'SAR', 25, '2027-01-07'),
       ('d7d7d7d7-0000-4000-8000-000000000002', $2, 'DRAFT', 'd6d6d6d6-0000-4000-8000-000000000002',
        'd0d0d0d0-0000-4000-8000-000000000002', 'Landlord B', 'SAR', 25, '2027-01-07')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO cash_transfers (id, tenant_id, status, from_account_id, to_account_id, currency_code,
                                 amount, fee_amount, value_date)
     VALUES
       ('d8d8d8d8-0000-4000-8000-000000000001', $1, 'DRAFT', 'd0d0d0d0-0000-4000-8000-000000000001',
        'd1d1d1d1-0000-4000-8000-000000000001', 'SAR', 80, 2, '2027-01-08'),
       ('d8d8d8d8-0000-4000-8000-000000000002', $2, 'DRAFT', 'd0d0d0d0-0000-4000-8000-000000000002',
        'd1d1d1d1-0000-4000-8000-000000000002', 'SAR', 80, 2, '2027-01-08')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO cashier_shifts (id, tenant_id, status, cash_account_id, currency_code, opening_amount, closed_at)
     VALUES
       ('d9d9d9d9-0000-4000-8000-000000000001', $1, 'CLOSED', 'd0d0d0d0-0000-4000-8000-000000000001',
        'SAR', 50, now()),
       ('d9d9d9d9-0000-4000-8000-000000000002', $2, 'CLOSED', 'd0d0d0d0-0000-4000-8000-000000000002',
        'SAR', 50, now())
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO bank_statements (id, tenant_id, status, cash_account_id, period_start, period_end,
                                  file_name, file_hash, adapter_id, line_count)
     VALUES
       ('dadadada-0000-4000-8000-000000000001', $1, 'IMPORTED', 'd1d1d1d1-0000-4000-8000-000000000001',
        '2027-01-01', '2027-01-31', 'iso-a.csv', 'a' || repeat('0', 63), 'generic-csv', 1),
       ('dadadada-0000-4000-8000-000000000002', $2, 'IMPORTED', 'd1d1d1d1-0000-4000-8000-000000000002',
        '2027-01-01', '2027-01-31', 'iso-b.csv', 'b' || repeat('0', 63), 'generic-csv', 1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO bank_statement_lines (id, tenant_id, bank_statement_id, line_no, line_date, amount)
     VALUES
       ('dbdbdbdb-0000-4000-8000-000000000001', $1, 'dadadada-0000-4000-8000-000000000001',
        1, '2027-01-10', 100),
       ('dbdbdbdb-0000-4000-8000-000000000002', $2, 'dadadada-0000-4000-8000-000000000002',
        1, '2027-01-10', 100)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-009 tax cluster (migration 0013): one row per registered table
  // per tenant, FK-consistent, idempotent. The summary references the
  // tenant's own tax_codes row (composite FK) and the vat_return carries
  // the neutral DRAFT shape (summary/cross_check '{}').
  await superuser.query(
    `INSERT INTO tax_codes (id, tenant_id, code, name, country_code, default_treatment)
     VALUES
       ('e0e0e0e0-0000-4000-8000-000000000001', $1, 'ATK-TAX', 'Attack Tax A', 'SA', 'STANDARD_RATED'),
       ('e0e0e0e0-0000-4000-8000-000000000002', $2, 'ATK-TAX', 'Attack Tax B', 'SA', 'STANDARD_RATED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO tax_registrations (id, tenant_id, country_code, status, registration_number, effective_from)
     VALUES
       ('e1e1e1e1-0000-4000-8000-000000000001', $1, 'SA', 'REGISTERED', '300000000000003', '2026-01-01'),
       ('e1e1e1e1-0000-4000-8000-000000000002', $2, 'SA', 'REGISTERED', '300000000000004', '2026-01-01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO tax_pack_bindings (id, tenant_id, country_code, pack_version)
     VALUES
       ('e2e2e2e2-0000-4000-8000-000000000001', $1, 'SA', '1.0.0-baseline'),
       ('e2e2e2e2-0000-4000-8000-000000000002', $2, 'SA', '1.0.0-baseline')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO tax_document_summaries (id, tenant_id, source_type, source_id, document_date,
        country_code, direction, treatment, rate, taxable_base, tax_amount, snapshot, tax_code_id)
     VALUES
       ('e3e3e3e3-0000-4000-8000-000000000001', $1, 'iso_fixture', $1, '2027-01-10', 'SA',
        'OUTPUT', 'STANDARD_RATED', 15.0000, 100, 15, '{"treatment":"STANDARD_RATED"}'::jsonb,
        'e0e0e0e0-0000-4000-8000-000000000001'),
       ('e3e3e3e3-0000-4000-8000-000000000002', $2, 'iso_fixture', $2, '2027-01-10', 'SA',
        'OUTPUT', 'STANDARD_RATED', 15.0000, 100, 15, '{"treatment":"STANDARD_RATED"}'::jsonb,
        'e0e0e0e0-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO vat_returns (id, tenant_id, country_code, period_start, period_end, summary, cross_check)
     VALUES
       ('e4e4e4e4-0000-4000-8000-000000000001', $1, 'SA', '2027-01-01', '2027-01-31', '{}'::jsonb, '{}'::jsonb),
       ('e4e4e4e4-0000-4000-8000-000000000002', $2, 'SA', '2027-01-01', '2027-01-31', '{}'::jsonb, '{}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO e_invoicing_submissions (id, tenant_id, country_code, adapter_id, source_type, source_id, status)
     VALUES
       ('e5e5e5e5-0000-4000-8000-000000000001', $1, 'SA', 'fake', 'iso_fixture', $1, 'PENDING'),
       ('e5e5e5e5-0000-4000-8000-000000000002', $2, 'SA', 'fake', 'iso_fixture', $2, 'PENDING')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-010 inventory cluster (migrations 0014/0015): two warehouses per
  // tenant (transfers require from ≠ to) + one FK-consistent row per
  // registered table, idempotent. The stock_move references the tenant's
  // own item + warehouse (composite FKs); its layer rides that move; the
  // transfer stays DRAFT (no dispatch shape needed for isolation math).
  await superuser.query(
    `INSERT INTO warehouses (id, tenant_id, branch_id, code, name)
     VALUES
       ('f0f0f0f0-1000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001', 'WH1', 'Main WH A'),
       ('f0f0f0f0-1000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002', 'WH1', 'Main WH B'),
       ('f0f0f0f0-2000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001', 'WH2', 'Second WH A'),
       ('f0f0f0f0-2000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002', 'WH2', 'Second WH B')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO item_warehouse_settings (id, tenant_id, item_id, warehouse_id, reorder_level, min_qty)
     VALUES
       ('f1f1f1f1-0000-4000-8000-000000000001', $1, 'babababa-0000-4000-8000-000000000001',
        'f0f0f0f0-1000-4000-8000-000000000001', 5, 2),
       ('f1f1f1f1-0000-4000-8000-000000000002', $2, 'babababa-0000-4000-8000-000000000002',
        'f0f0f0f0-1000-4000-8000-000000000002', 5, 2)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO item_batches (id, tenant_id, item_id, batch_no, expiry_date)
     VALUES
       ('f2f2f2f2-0000-4000-8000-000000000001', $1, 'babababa-0000-4000-8000-000000000001', 'B-001', '2027-06-30'),
       ('f2f2f2f2-0000-4000-8000-000000000002', $2, 'babababa-0000-4000-8000-000000000002', 'B-001', '2027-06-30')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO item_serials (id, tenant_id, item_id, serial_no, status)
     VALUES
       ('f3f3f3f3-0000-4000-8000-000000000001', $1, 'babababa-0000-4000-8000-000000000001', 'SN-001', 'in_stock'),
       ('f3f3f3f3-0000-4000-8000-000000000002', $2, 'babababa-0000-4000-8000-000000000002', 'SN-001', 'in_stock')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO stock_moves (id, tenant_id, item_id, warehouse_id, direction, move_kind, qty,
                              unit_cost, value_amount, source_type, source_id, moved_at)
     VALUES
       ('f4f4f4f4-0000-4000-8000-000000000001', $1, 'babababa-0000-4000-8000-000000000001',
        'f0f0f0f0-1000-4000-8000-000000000001', 'IN', 'receipt', 10, 2.5, 25,
        'manual_receipt', 'f4f4f4f4-0000-4000-8000-000000000001', '2027-01-05'),
       ('f4f4f4f4-0000-4000-8000-000000000002', $2, 'babababa-0000-4000-8000-000000000002',
        'f0f0f0f0-1000-4000-8000-000000000002', 'IN', 'receipt', 10, 2.5, 25,
        'manual_receipt', 'f4f4f4f4-0000-4000-8000-000000000002', '2027-01-05')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO stock_layers (id, tenant_id, item_id, warehouse_id, remaining_qty, unit_cost,
                               source_move_id, received_at)
     VALUES
       ('f5f5f5f5-0000-4000-8000-000000000001', $1, 'babababa-0000-4000-8000-000000000001',
        'f0f0f0f0-1000-4000-8000-000000000001', 10, 2.5,
        'f4f4f4f4-0000-4000-8000-000000000001', '2027-01-05'),
       ('f5f5f5f5-0000-4000-8000-000000000002', $2, 'babababa-0000-4000-8000-000000000002',
        'f0f0f0f0-1000-4000-8000-000000000002', 10, 2.5,
        'f4f4f4f4-0000-4000-8000-000000000002', '2027-01-05')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO item_stock (id, tenant_id, item_id, warehouse_id, qty, avg_cost)
     VALUES
       ('f6f6f6f6-0000-4000-8000-000000000001', $1, 'babababa-0000-4000-8000-000000000001',
        'f0f0f0f0-1000-4000-8000-000000000001', 10, 2.5),
       ('f6f6f6f6-0000-4000-8000-000000000002', $2, 'babababa-0000-4000-8000-000000000002',
        'f0f0f0f0-1000-4000-8000-000000000002', 10, 2.5)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO stock_transfers (id, tenant_id, from_warehouse_id, to_warehouse_id, status)
     VALUES
       ('f7f7f7f7-0000-4000-8000-000000000001', $1, 'f0f0f0f0-1000-4000-8000-000000000001',
        'f0f0f0f0-2000-4000-8000-000000000001', 'DRAFT'),
       ('f7f7f7f7-0000-4000-8000-000000000002', $2, 'f0f0f0f0-1000-4000-8000-000000000002',
        'f0f0f0f0-2000-4000-8000-000000000002', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO stock_transfer_lines (id, tenant_id, transfer_id, line_no, item_id, qty)
     VALUES
       ('f8f8f8f8-0000-4000-8000-000000000001', $1, 'f7f7f7f7-0000-4000-8000-000000000001', 1,
        'babababa-0000-4000-8000-000000000001', 4),
       ('f8f8f8f8-0000-4000-8000-000000000002', $2, 'f7f7f7f7-0000-4000-8000-000000000002', 1,
        'babababa-0000-4000-8000-000000000002', 4)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO stock_adjustments (id, tenant_id, warehouse_id, item_id, reason, delta_qty)
     VALUES
       ('f9f9f9f9-0000-4000-8000-000000000001', $1, 'f0f0f0f0-1000-4000-8000-000000000001',
        'babababa-0000-4000-8000-000000000001', 'DAMAGE', -1),
       ('f9f9f9f9-0000-4000-8000-000000000002', $2, 'f0f0f0f0-1000-4000-8000-000000000002',
        'babababa-0000-4000-8000-000000000002', 'DAMAGE', -1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO stock_reservations (id, tenant_id, item_id, warehouse_id, qty, holder_type)
     VALUES
       ('fafafafa-0000-4000-8000-000000000001', $1, 'babababa-0000-4000-8000-000000000001',
        'f0f0f0f0-1000-4000-8000-000000000001', 2, 'MANUAL'),
       ('fafafafa-0000-4000-8000-000000000002', $2, 'babababa-0000-4000-8000-000000000002',
        'f0f0f0f0-1000-4000-8000-000000000002', 2, 'MANUAL')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO stock_counts (id, tenant_id, warehouse_id, status, snapshot_at)
     VALUES
       ('fbfbfbfb-0000-4000-8000-000000000001', $1, 'f0f0f0f0-1000-4000-8000-000000000001',
        'DRAFT', '2027-01-10T09:00:00Z'),
       ('fbfbfbfb-0000-4000-8000-000000000002', $2, 'f0f0f0f0-1000-4000-8000-000000000002',
        'DRAFT', '2027-01-10T09:00:00Z')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO stock_count_lines (id, tenant_id, stock_count_id, line_no, item_id, system_qty)
     VALUES
       ('fcfcfcfc-0000-4000-8000-000000000001', $1, 'fbfbfbfb-0000-4000-8000-000000000001', 1,
        'babababa-0000-4000-8000-000000000001', 10),
       ('fcfcfcfc-0000-4000-8000-000000000002', $2, 'fbfbfbfb-0000-4000-8000-000000000002', 1,
        'babababa-0000-4000-8000-000000000002', 10)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-011 purchasing cluster (migrations 0016/0017): one DRAFT
  // document chain per tenant — PR → PO → GRN → supplier invoice → debit
  // note (referencing the invoice) + landed cost on the GRN + a POSTED
  // re-allocation document on the tenant's fixture payment. All FKs stay
  // within the tenant's own fixture rows (composite tenant FKs).
  await superuser.query(
    `INSERT INTO purchase_requests (id, tenant_id, branch_id, needed_by, status)
     VALUES
       ('5a5a5a5a-0000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001', '2027-03-01', 'DRAFT'),
       ('5a5a5a5a-0000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002', '2027-03-01', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO purchase_request_lines (id, tenant_id, request_id, line_no, item_id, qty)
     VALUES
       ('5b5b5b5b-0000-4000-8000-000000000001', $1, '5a5a5a5a-0000-4000-8000-000000000001', 1,
        'babababa-0000-4000-8000-000000000001', 5),
       ('5b5b5b5b-0000-4000-8000-000000000002', $2, '5a5a5a5a-0000-4000-8000-000000000002', 1,
        'babababa-0000-4000-8000-000000000002', 5)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO purchase_orders (id, tenant_id, branch_id, supplier_id, order_date, currency_code, status)
     VALUES
       ('5c5c5c5c-0000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', '2027-02-01', 'SAR', 'DRAFT'),
       ('5c5c5c5c-0000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', '2027-02-01', 'SAR', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO purchase_order_lines (id, tenant_id, order_id, line_no, item_id, qty, unit_price, net_amount)
     VALUES
       ('5d5d5d5d-0000-4000-8000-000000000001', $1, '5c5c5c5c-0000-4000-8000-000000000001', 1,
        'babababa-0000-4000-8000-000000000001', 5, 2.5, 12.5),
       ('5d5d5d5d-0000-4000-8000-000000000002', $2, '5c5c5c5c-0000-4000-8000-000000000002', 1,
        'babababa-0000-4000-8000-000000000002', 5, 2.5, 12.5)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO goods_receipts (id, tenant_id, branch_id, supplier_id, po_id, warehouse_id, receipt_date, status, total_value)
     VALUES
       ('5e5e5e5e-0000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', '5c5c5c5c-0000-4000-8000-000000000001',
        'f0f0f0f0-1000-4000-8000-000000000001', '2027-02-05', 'DRAFT', 12.5),
       ('5e5e5e5e-0000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', '5c5c5c5c-0000-4000-8000-000000000002',
        'f0f0f0f0-1000-4000-8000-000000000002', '2027-02-05', 'DRAFT', 12.5)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO goods_receipt_lines (id, tenant_id, receipt_id, line_no, po_line_id, item_id, qty, unit_cost, value_amount)
     VALUES
       ('5f5f5f5f-0000-4000-8000-000000000001', $1, '5e5e5e5e-0000-4000-8000-000000000001', 1,
        '5d5d5d5d-0000-4000-8000-000000000001', 'babababa-0000-4000-8000-000000000001', 5, 2.5, 12.5),
       ('5f5f5f5f-0000-4000-8000-000000000002', $2, '5e5e5e5e-0000-4000-8000-000000000002', 1,
        '5d5d5d5d-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002', 5, 2.5, 12.5)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO supplier_invoices (id, tenant_id, branch_id, supplier_id, invoice_no, invoice_date, due_date, currency_code, status, total_net, total_tax, total_gross)
     VALUES
       ('60606060-0000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', 'ISO-001', '2027-02-10', '2027-03-12', 'SAR', 'DRAFT', 12.5, 0, 12.5),
       ('60606060-0000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', 'ISO-001', '2027-02-10', '2027-03-12', 'SAR', 'DRAFT', 12.5, 0, 12.5)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO supplier_invoice_lines (id, tenant_id, invoice_id, line_no, grn_line_id, item_id, qty, unit_price, net_amount)
     VALUES
       ('61616161-0000-4000-8000-000000000001', $1, '60606060-0000-4000-8000-000000000001', 1,
        '5f5f5f5f-0000-4000-8000-000000000001', 'babababa-0000-4000-8000-000000000001', 5, 2.5, 12.5),
       ('61616161-0000-4000-8000-000000000002', $2, '60606060-0000-4000-8000-000000000002', 1,
        '5f5f5f5f-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002', 5, 2.5, 12.5)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO debit_notes (id, tenant_id, branch_id, supplier_id, ref_invoice_id, note_date, currency_code, status, total_net, total_tax, total_gross)
     VALUES
       ('62626262-0000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', '60606060-0000-4000-8000-000000000001', '2027-02-15', 'SAR', 'DRAFT', 1, 0, 1),
       ('62626262-0000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', '60606060-0000-4000-8000-000000000002', '2027-02-15', 'SAR', 'DRAFT', 1, 0, 1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO debit_note_lines (id, tenant_id, note_id, line_no, item_id, qty, unit_price, net_amount)
     VALUES
       ('63636363-0000-4000-8000-000000000001', $1, '62626262-0000-4000-8000-000000000001', 1,
        'babababa-0000-4000-8000-000000000001', 1, 1, 1),
       ('63636363-0000-4000-8000-000000000002', $2, '62626262-0000-4000-8000-000000000002', 1,
        'babababa-0000-4000-8000-000000000002', 1, 1, 1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO landed_costs (id, tenant_id, grn_id, cost_type, amount, allocation_method, charge_account_id, status)
     VALUES
       ('64646464-0000-4000-8000-000000000001', $1, '5e5e5e5e-0000-4000-8000-000000000001',
        'freight', 2, 'VALUE', 'b0b0b0b0-0000-4000-8000-000000000001', 'DRAFT'),
       ('64646464-0000-4000-8000-000000000002', $2, '5e5e5e5e-0000-4000-8000-000000000002',
        'freight', 2, 'VALUE', 'b0b0b0b0-0000-4000-8000-000000000002', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO landed_cost_allocations (id, tenant_id, landed_cost_id, grn_line_id, item_id, warehouse_id, qty_at_allocation, remaining_qty, allocated_amount)
     VALUES
       ('65656565-0000-4000-8000-000000000001', $1, '64646464-0000-4000-8000-000000000001',
        '5f5f5f5f-0000-4000-8000-000000000001', 'babababa-0000-4000-8000-000000000001',
        'f0f0f0f0-1000-4000-8000-000000000001', 5, 5, 2),
       ('65656565-0000-4000-8000-000000000002', $2, '64646464-0000-4000-8000-000000000002',
        '5f5f5f5f-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
        'f0f0f0f0-1000-4000-8000-000000000002', 5, 5, 2)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO purchase_reallocations (id, tenant_id, doc_no, payment_id, supplier_id, reason, total_amount)
     VALUES
       ('66666666-0000-4000-8000-000000000001', $1, 'RAL-ISO-1', 'd4d4d4d4-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', 'iso fixture re-allocation', 1),
       ('66666666-0000-4000-8000-000000000002', $2, 'RAL-ISO-1', 'd4d4d4d4-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', 'iso fixture re-allocation', 1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO purchase_reallocation_lines (id, tenant_id, reallocation_id, line_no, to_open_item_id, amount)
     VALUES
       ('67676767-0000-4000-8000-000000000001', $1, '66666666-0000-4000-8000-000000000001', 1,
        'cececece-0000-4000-8000-000000000001', 1),
       ('67676767-0000-4000-8000-000000000002', $2, '66666666-0000-4000-8000-000000000002', 1,
        'cececece-0000-4000-8000-000000000002', 1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-012 sales cluster (migrations 0018/0019): one FK-consistent
  // DRAFT row per registered table per tenant (the B row doubles as the
  // A4/A7 foreign probe target). Re-allocations are POSTED-at-create
  // documents (the INSERT-only audit trail).
  await superuser.query(
    `INSERT INTO sales_reps (id, tenant_id, code, name, status)
     VALUES
       ('70707070-0000-4000-8000-000000000001', $1, 'REP-ISO', 'Iso Rep A', 'ACTIVE'),
       ('70707070-0000-4000-8000-000000000002', $2, 'REP-ISO', 'Iso Rep B', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO quotations (id, tenant_id, branch_id, customer_id, sales_rep_id, quote_date,
                            valid_until, currency_code, status, total_net, total_tax, total_gross)
     VALUES
       ('71717171-0000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', '70707070-0000-4000-8000-000000000001',
        '2027-02-01', '2027-03-03', 'SAR', 'DRAFT', 100, 15, 115),
       ('71717171-0000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', '70707070-0000-4000-8000-000000000002',
        '2027-02-01', '2027-03-03', 'SAR', 'DRAFT', 100, 15, 115)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO quotation_lines (id, tenant_id, quotation_id, line_no, item_id, qty, unit_price, net_amount)
     VALUES
       ('72727272-0000-4000-8000-000000000001', $1, '71717171-0000-4000-8000-000000000001', 1,
        'babababa-0000-4000-8000-000000000001', 5, 2.5, 12.5),
       ('72727272-0000-4000-8000-000000000002', $2, '71717171-0000-4000-8000-000000000002', 1,
        'babababa-0000-4000-8000-000000000002', 5, 2.5, 12.5)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO sales_orders (id, tenant_id, branch_id, customer_id, warehouse_id, quotation_id,
                              order_date, currency_code, status, total_net, total_tax, total_gross)
     VALUES
       ('73737373-0000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', 'f0f0f0f0-1000-4000-8000-000000000001',
        '71717171-0000-4000-8000-000000000001', '2027-02-02', 'SAR', 'DRAFT', 100, 15, 115),
       ('73737373-0000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', 'f0f0f0f0-1000-4000-8000-000000000002',
        '71717171-0000-4000-8000-000000000002', '2027-02-02', 'SAR', 'DRAFT', 100, 15, 115)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO sales_order_lines (id, tenant_id, order_id, line_no, item_id, qty, unit_price, net_amount)
     VALUES
       ('74747474-0000-4000-8000-000000000001', $1, '73737373-0000-4000-8000-000000000001', 1,
        'babababa-0000-4000-8000-000000000001', 5, 2.5, 12.5),
       ('74747474-0000-4000-8000-000000000002', $2, '73737373-0000-4000-8000-000000000002', 1,
        'babababa-0000-4000-8000-000000000002', 5, 2.5, 12.5)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO delivery_notes (id, tenant_id, branch_id, customer_id, order_id, warehouse_id,
                                 delivery_date, currency_code, status, total_net, total_tax, total_gross, cogs_value)
     VALUES
       ('75757575-0000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', '73737373-0000-4000-8000-000000000001',
        'f0f0f0f0-1000-4000-8000-000000000001', '2027-02-05', 'SAR', 'DRAFT', 12.5, 0, 12.5, 0),
       ('75757575-0000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', '73737373-0000-4000-8000-000000000002',
        'f0f0f0f0-1000-4000-8000-000000000002', '2027-02-05', 'SAR', 'DRAFT', 12.5, 0, 12.5, 0)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO delivery_note_lines (id, tenant_id, delivery_id, line_no, order_line_id, item_id, qty, unit_price, net_amount)
     VALUES
       ('76767676-0000-4000-8000-000000000001', $1, '75757575-0000-4000-8000-000000000001', 1,
        '74747474-0000-4000-8000-000000000001', 'babababa-0000-4000-8000-000000000001', 5, 2.5, 12.5),
       ('76767676-0000-4000-8000-000000000002', $2, '75757575-0000-4000-8000-000000000002', 1,
        '74747474-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002', 5, 2.5, 12.5)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO sales_invoices (id, tenant_id, branch_id, customer_id, kind, invoice_date, due_date,
                                 currency_code, status, total_net, total_tax, total_gross)
     VALUES
       ('77777777-0000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', 'CREDIT', '2027-02-10', '2027-03-12',
        'SAR', 'DRAFT', 12.5, 0, 12.5),
       ('77777777-0000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', 'CREDIT', '2027-02-10', '2027-03-12',
        'SAR', 'DRAFT', 12.5, 0, 12.5)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO sales_invoice_lines (id, tenant_id, invoice_id, line_no, item_id, delivery_line_id, qty, unit_price, net_amount)
     VALUES
       ('78787878-0000-4000-8000-000000000001', $1, '77777777-0000-4000-8000-000000000001', 1,
        'babababa-0000-4000-8000-000000000001', '76767676-0000-4000-8000-000000000001', 5, 2.5, 12.5),
       ('78787878-0000-4000-8000-000000000002', $2, '77777777-0000-4000-8000-000000000002', 1,
        'babababa-0000-4000-8000-000000000002', '76767676-0000-4000-8000-000000000002', 5, 2.5, 12.5)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO credit_notes (id, tenant_id, branch_id, customer_id, invoice_id, note_date,
                               currency_code, status, total_net, total_tax, total_gross, reentry_value)
     VALUES
       ('79797979-0000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', '77777777-0000-4000-8000-000000000001',
        '2027-02-15', 'SAR', 'DRAFT', 1, 0, 1, 0),
       ('79797979-0000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', '77777777-0000-4000-8000-000000000002',
        '2027-02-15', 'SAR', 'DRAFT', 1, 0, 1, 0)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO credit_note_lines (id, tenant_id, note_id, line_no, invoice_line_id, item_id, qty, unit_price, net_amount, return_to_stock)
     VALUES
       ('7a7a7a7a-0000-4000-8000-000000000001', $1, '79797979-0000-4000-8000-000000000001', 1,
        '78787878-0000-4000-8000-000000000001', 'babababa-0000-4000-8000-000000000001', 1, 1, 1, false),
       ('7a7a7a7a-0000-4000-8000-000000000002', $2, '79797979-0000-4000-8000-000000000002', 1,
        '78787878-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002', 1, 1, 1, false)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO sales_reallocations (id, tenant_id, doc_no, receipt_id, customer_id, reason, total_amount)
     VALUES
       ('7b7b7b7b-0000-4000-8000-000000000001', $1, 'SRAL-ISO-1', 'd3d3d3d3-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', 'iso fixture sales re-allocation', 1),
       ('7b7b7b7b-0000-4000-8000-000000000002', $2, 'SRAL-ISO-1', 'd3d3d3d3-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', 'iso fixture sales re-allocation', 1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO sales_reallocation_lines (id, tenant_id, reallocation_id, line_no, to_open_item_id, amount)
     VALUES
       ('7c7c7c7c-0000-4000-8000-000000000001', $1, '7b7b7b7b-0000-4000-8000-000000000001', 1,
        'cececece-0000-4000-8000-000000000001', 1),
       ('7c7c7c7c-0000-4000-8000-000000000002', $2, '7b7b7b7b-0000-4000-8000-000000000002', 1,
        'cececece-0000-4000-8000-000000000002', 1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-013 reporting cluster (migration 0020): one orchestration row
  // (a QUEUED trial-balance run) + one registry row (the a4-report
  // template) per tenant — the B rows double as the A4/A7 foreign probes.
  await superuser.query(
    `INSERT INTO report_runs (id, tenant_id, report_key, contract_version, params,
                              params_hash, execution_class, status)
     VALUES
       ('7d7d7d7d-0000-4000-8000-000000000001', $1, 'financial.trial-balance', 1,
        '{"dateFrom": "2026-01-01", "dateTo": "2026-01-31", "locale": "en"}'::jsonb,
        'iso-fixture-a', 'inline', 'QUEUED'),
       ('7d7d7d7d-0000-4000-8000-000000000002', $2, 'financial.trial-balance', 1,
        '{"dateFrom": "2026-01-01", "dateTo": "2026-01-31", "locale": "en"}'::jsonb,
        'iso-fixture-b', 'inline', 'QUEUED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO print_templates (id, tenant_id, key, version, locale_variants)
     VALUES
       ('7e7e7e7e-0000-4000-8000-000000000001', $1, 'a4-report', 1, '{"ar": 1, "en": 1}'::jsonb),
       ('7e7e7e7e-0000-4000-8000-000000000002', $2, 'a4-report', 1, '{"ar": 1, "en": 1}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-014 fixtures (migration 0021): one row per registered table per
  // tenant, FK-consistent (invoices hang off the adadadad subscriptions),
  // idempotent.
  await superuser.query(
    `INSERT INTO subscription_invoices (
       id, tenant_id, subscription_id, number, plan_key, period_start, period_end,
       amount, currency_code, status, source, due_date, placeholder_price)
     VALUES
       ('1a1a1a1a-0000-4000-8000-000000000001', $1, 'adadadad-0000-4000-8000-000000000001',
        'BI-2026-0001', 'business', '2026-01-01', '2026-01-31', '0.0000', 'SAR', 'OPEN',
        'checkout', '2026-01-08', true),
       ('1a1a1a1a-0000-4000-8000-000000000002', $2, 'adadadad-0000-4000-8000-000000000002',
        'BI-2026-0002', 'business', '2026-01-01', '2026-01-31', '0.0000', 'SAR', 'OPEN',
        'checkout', '2026-01-08', true)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO billing_events (id, tenant_id, type, payload, idempotency_key)
     VALUES
       ('1b1b1b1b-0000-4000-8000-000000000001', $1, 'trial.started', '{}'::jsonb, 'iso-a-1'),
       ('1b1b1b1b-0000-4000-8000-000000000002', $2, 'trial.started', '{}'::jsonb, 'iso-b-1')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO usage_counters (id, tenant_id, counter_key, period, value)
     VALUES
       ('1c1c1c1c-0000-4000-8000-000000000001', $1, 'documents_per_month', '2026-01', 3),
       ('1c1c1c1c-0000-4000-8000-000000000002', $2, 'documents_per_month', '2026-01', 3)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO notifications (id, tenant_id, user_id, category, severity, title, body)
     VALUES
       ('1d1d1d1d-0000-4000-8000-000000000001', $1, 'eeeeeeee-0000-4000-8000-000000000001',
        'subscription', 'info', '{"ar":"أ","en":"A"}'::jsonb, '{"ar":"ب","en":"B"}'::jsonb),
       ('1d1d1d1d-0000-4000-8000-000000000002', $2, 'eeeeeeee-0000-4000-8000-000000000002',
        'subscription', 'info', '{"ar":"أ","en":"A"}'::jsonb, '{"ar":"ب","en":"B"}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO notification_prefs (id, tenant_id, user_id, category, in_app, email)
     VALUES
       ('1e1e1e1e-0000-4000-8000-000000000001', $1, 'eeeeeeee-0000-4000-8000-000000000001',
        'limits', true, true),
       ('1e1e1e1e-0000-4000-8000-000000000002', $2, 'eeeeeeee-0000-4000-8000-000000000002',
        'limits', true, true)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-015 fixtures (migration 0022): one applied-template state row per
  // tenant; one COMPOSITE item per tenant (the pair partner is the existing
  // babababa stock fixture) + the item_components definition row hanging
  // off it. FK-consistent, idempotent.
  await superuser.query(
    `INSERT INTO tenant_industry_config (
       id, tenant_id, template_key, applied_version, applied_manifest_hash)
     VALUES
       ('21212121-0000-4000-8000-000000000001', $1, 'industry.retail', '1.0.0', 'iso-fixture-a'),
       ('21212121-0000-4000-8000-000000000002', $2, 'industry.retail', '1.0.0', 'iso-fixture-b')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO items (id, tenant_id, sku, name, name_ar, kind, uom_id, category_id)
     VALUES
       ('1f1f1f1f-0000-4000-8000-000000000001', $1, 'ISO-COMBO-A', 'Combo A', 'وجبة أ',
        'COMPOSITE', 'b2b2b2b2-0000-4000-8000-000000000001', 'b8b8b8b8-0000-4000-8000-000000000001'),
       ('1f1f1f1f-0000-4000-8000-000000000002', $2, 'ISO-COMBO-B', 'Combo B', 'وجبة ب',
        'COMPOSITE', 'b2b2b2b2-0000-4000-8000-000000000002', 'b8b8b8b8-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO item_components (id, tenant_id, composite_item_id, component_item_id, qty)
     VALUES
       ('20202020-0000-4000-8000-000000000001', $1,
        '1f1f1f1f-0000-4000-8000-000000000001', 'babababa-0000-4000-8000-000000000001', 2),
       ('20202020-0000-4000-8000-000000000002', $2,
        '1f1f1f1f-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002', 2)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-016 fixtures (migration 0024): one terminal per tenant (till =
  // the existing b0b0b0b0 accounts fixture), one floor table, one open
  // check, one kitchen ticket, one change_log row, one cursor. FK-light
  // (cash_account_id is not FK-constrained on pos_terminals), idempotent.
  await superuser.query(
    `INSERT INTO pos_terminals (id, tenant_id, code, name, branch_id, cash_account_id, status)
     VALUES
       ('22222222-0000-4000-8000-000000000001', $1, 'ISO-T1', 'Iso Terminal A',
        'abababab-0000-4000-8000-000000000001', 'b0b0b0b0-0000-4000-8000-000000000001', 'ACTIVE'),
       ('22222222-0000-4000-8000-000000000002', $2, 'ISO-T2', 'Iso Terminal B',
        'abababab-0000-4000-8000-000000000002', 'b0b0b0b0-0000-4000-8000-000000000002', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO pos_tables (id, tenant_id, branch_id, zone, label, seats)
     VALUES
       ('23232323-0000-4000-8000-000000000001', $1,
        'abababab-0000-4000-8000-000000000001', 'MAIN', 'T1', 4),
       ('23232323-0000-4000-8000-000000000002', $2,
        'abababab-0000-4000-8000-000000000002', 'MAIN', 'T2', 4)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO pos_checks (id, tenant_id, branch_id, check_no, table_id, order_type, status)
     VALUES
       ('24242424-0000-4000-8000-000000000001', $1,
        'abababab-0000-4000-8000-000000000001', 'ISO-CHK-A',
        '23232323-0000-4000-8000-000000000001', 'DINE_IN', 'OPEN'),
       ('24242424-0000-4000-8000-000000000002', $2,
        'abababab-0000-4000-8000-000000000002', 'ISO-CHK-B',
        '23232323-0000-4000-8000-000000000002', 'DINE_IN', 'OPEN')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO pos_kitchen_tickets (id, tenant_id, check_id, ticket_no)
     VALUES
       ('25252525-0000-4000-8000-000000000001', $1,
        '24242424-0000-4000-8000-000000000001', 'KT-A'),
       ('25252525-0000-4000-8000-000000000002', $2,
        '24242424-0000-4000-8000-000000000002', 'KT-B')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO change_log (tenant_id, entity_type, entity_id, op)
     VALUES
       ($1, 'items', 'babababa-0000-4000-8000-000000000001', 'UPSERT'),
       ($2, 'items', 'babababa-0000-4000-8000-000000000002', 'UPSERT')`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO sync_cursors (id, tenant_id, device_id, entity_type, last_seq)
     VALUES
       ('26262626-0000-4000-8000-000000000001', $1,
        'dddddddd-0000-4000-8000-000000000001', 'items', 1),
       ('26262626-0000-4000-8000-000000000002', $2,
        'dddddddd-0000-4000-8000-000000000002', 'items', 1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // PHASE-020 fixtures (migration 0029): the sync cluster — one GC-ledger
  // row + one push-dedupe row per tenant (device_id is a bare uuid, no FK
  // — the same shape the sync_cursors fixtures ride). Idempotent.
  await superuser.query(
    `INSERT INTO tombstones (id, tenant_id, entity_type, entity_id, deleted_at, gc_after)
     VALUES
       ('3c3c3c3c-0000-4000-8000-000000000001', $1, 'items',
        '3c3c3c3c-0000-4000-8000-00000000aa01', now(), now() + interval '90 days'),
       ('3c3c3c3c-0000-4000-8000-000000000002', $2, 'items',
        '3c3c3c3c-0000-4000-8000-00000000aa02', now(), now() + interval '90 days')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO inbox_commands (id, tenant_id, device_id, command_id, idempotency_key,
                                entity_type, intent, status, result, processed_at)
     VALUES
       ('3d3d3d3d-0000-4000-8000-000000000001', $1, 'dddddddd-0000-4000-8000-000000000001',
        'iso-inbox-cmd-a', 'iso-inbox-key-a', 'pos_sale', 'create', 'ACCEPTED', '{}'::jsonb, now()),
       ('3d3d3d3d-0000-4000-8000-000000000002', $2, 'dddddddd-0000-4000-8000-000000000002',
        'iso-inbox-cmd-b', 'iso-inbox-key-b', 'pos_sale', 'create', 'ACCEPTED', '{}'::jsonb, now())
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-017 fixtures (migration 0025): the automotive/distribution
  // cluster — one row per registered table per tenant, FK-consistent
  // against the partners/items/warehouses/sales_reps fixtures, idempotent.
  await superuser.query(
    `INSERT INTO vehicles (id, tenant_id, partner_id, make, model, chassis_no, plate_no)
     VALUES
       ('27272727-0000-4000-8000-000000000001', $1, 'b5b5b5b5-0000-4000-8000-000000000001',
        'Toyota', 'Hilux', 'JT800000000011A', 'ISO 1111'),
       ('27272727-0000-4000-8000-000000000002', $2, 'b5b5b5b5-0000-4000-8000-000000000002',
        'Nissan', 'Patrol', 'JT800000000022B', 'ISO 2222')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO job_cards (id, tenant_id, branch_id, card_no, customer_id, vehicle_id,
                            warehouse_id, status, parts_issue_mode)
     VALUES
       ('28282828-0000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001',
        'JC-ISO-A', 'b5b5b5b5-0000-4000-8000-000000000001',
        '27272727-0000-4000-8000-000000000001', 'f0f0f0f0-1000-4000-8000-000000000001',
        'DRAFT', 'reserve'),
       ('28282828-0000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002',
        'JC-ISO-B', 'b5b5b5b5-0000-4000-8000-000000000002',
        '27272727-0000-4000-8000-000000000002', 'f0f0f0f0-1000-4000-8000-000000000002',
        'DRAFT', 'reserve')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO job_card_lines (id, tenant_id, job_card_id, line_no, line_type, item_id, qty)
     VALUES
       ('29292929-0000-4000-8000-000000000001', $1,
        '28282828-0000-4000-8000-000000000001', 1, 'PARTS',
        'babababa-0000-4000-8000-000000000001', 1),
       ('29292929-0000-4000-8000-000000000002', $2,
        '28282828-0000-4000-8000-000000000002', 1, 'PARTS',
        'babababa-0000-4000-8000-000000000002', 1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO customer_tiers (id, tenant_id, code, name, price_list_id)
     VALUES
       ('2a2a2a2a-0000-4000-8000-000000000001', $1, 'ISO-TIER-A', 'Tier A',
        'b4b4b4b4-0000-4000-8000-000000000001'),
       ('2a2a2a2a-0000-4000-8000-000000000002', $2, 'ISO-TIER-B', 'Tier B',
        'b4b4b4b4-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO free_goods_rules (id, tenant_id, code, name, buy_item_id, buy_qty,
                                   get_item_id, get_qty, reason_code)
     VALUES
       ('2b2b2b2b-0000-4000-8000-000000000001', $1, 'ISO-FOC-A', 'FOC A',
        'babababa-0000-4000-8000-000000000001', 10,
        'babababa-0000-4000-8000-000000000001', 1, 'ISO-PROMO'),
       ('2b2b2b2b-0000-4000-8000-000000000002', $2, 'ISO-FOC-B', 'FOC B',
        'babababa-0000-4000-8000-000000000002', 10,
        'babababa-0000-4000-8000-000000000002', 1, 'ISO-PROMO')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO routes (id, tenant_id, code, name, sales_rep_id)
     VALUES
       ('2c2c2c2c-0000-4000-8000-000000000001', $1, 'ISO-RT-A', 'Route A',
        '70707070-0000-4000-8000-000000000001'),
       ('2c2c2c2c-0000-4000-8000-000000000002', $2, 'ISO-RT-B', 'Route B',
        '70707070-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO route_customers (id, tenant_id, route_id, customer_id, visit_order)
     VALUES
       ('2d2d2d2d-0000-4000-8000-000000000001', $1,
        '2c2c2c2c-0000-4000-8000-000000000001', 'b5b5b5b5-0000-4000-8000-000000000001', 1),
       ('2d2d2d2d-0000-4000-8000-000000000002', $2,
        '2c2c2c2c-0000-4000-8000-000000000002', 'b5b5b5b5-0000-4000-8000-000000000002', 1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO route_visits (id, tenant_id, route_id, customer_id, planned_date, status)
     VALUES
       ('2e2e2e2e-0000-4000-8000-000000000001', $1,
        '2c2c2c2c-0000-4000-8000-000000000001', 'b5b5b5b5-0000-4000-8000-000000000001',
        '2026-02-02', 'PLANNED'),
       ('2e2e2e2e-0000-4000-8000-000000000002', $2,
        '2c2c2c2c-0000-4000-8000-000000000002', 'b5b5b5b5-0000-4000-8000-000000000002',
        '2026-02-02', 'PLANNED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO van_stocks (id, tenant_id, warehouse_id, item_id, qty, value)
     VALUES
       ('2f2f2f2f-0000-4000-8000-000000000001', $1,
        'f0f0f0f0-2000-4000-8000-000000000001', 'babababa-0000-4000-8000-000000000001', 5, 100),
       ('2f2f2f2f-0000-4000-8000-000000000002', $2,
        'f0f0f0f0-2000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002', 5, 100)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO rep_settlements (id, tenant_id, settlement_no, sales_rep_id,
                                  van_warehouse_id, settlement_date, status)
     VALUES
       ('30303030-0000-4000-8000-000000000001', $1, 'STL-ISO-A',
        '70707070-0000-4000-8000-000000000001', 'f0f0f0f0-2000-4000-8000-000000000001',
        '2026-02-02', 'DRAFT'),
       ('30303030-0000-4000-8000-000000000002', $2, 'STL-ISO-B',
        '70707070-0000-4000-8000-000000000002', 'f0f0f0f0-2000-4000-8000-000000000002',
        '2026-02-02', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO rep_settlement_lines (id, tenant_id, settlement_id, line_no, component, amount)
     VALUES
       ('31313131-0000-4000-8000-000000000001', $1,
        '30303030-0000-4000-8000-000000000001', 1, 'OPENING_CASH', 0),
       ('31313131-0000-4000-8000-000000000002', $2,
        '30303030-0000-4000-8000-000000000002', 1, 'OPENING_CASH', 0)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO commission_runs (id, tenant_id, period_from, period_to, basis, status)
     VALUES
       ('32323232-0000-4000-8000-000000000001', $1, '2026-02-01', '2026-02-28', 'INVOICED', 'DRAFT'),
       ('32323232-0000-4000-8000-000000000002', $2, '2026-02-01', '2026-02-28', 'INVOICED', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO commission_run_lines (id, tenant_id, run_id, sales_rep_id, base_amount,
                                       rate_applied, commission_amount)
     VALUES
       ('33333333-0000-4000-8000-000000000001', $1,
        '32323232-0000-4000-8000-000000000001', '70707070-0000-4000-8000-000000000001',
        1000, 2, 20),
       ('33333333-0000-4000-8000-000000000002', $2,
        '32323232-0000-4000-8000-000000000002', '70707070-0000-4000-8000-000000000002',
        1000, 2, 20)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-018 fixtures (migration 0026): the manufacturing cluster — one
  // row per registered table per tenant, FK-consistent against the
  // items/uoms/branches/warehouses fixtures (boms need items; orders need
  // branches + items + warehouses + boms; consumptions keep batch_id NULL;
  // scraps need orders; inspections use the production-order target with
  // fg_batch_id/grn_id NULL), idempotent.
  await superuser.query(
    `INSERT INTO bills_of_materials (id, tenant_id, item_id, version_no, status,
                                     output_uom_id, yield_pct)
     VALUES
       ('34343434-0000-4000-8000-000000000001', $1, 'babababa-0000-4000-8000-000000000001',
        1, 'ACTIVE', 'b2b2b2b2-0000-4000-8000-000000000001', 80),
       ('34343434-0000-4000-8000-000000000002', $2, 'babababa-0000-4000-8000-000000000002',
        1, 'ACTIVE', 'b2b2b2b2-0000-4000-8000-000000000002', 80)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO bom_lines (id, tenant_id, bom_id, line_no, component_item_id, uom_id,
                            qty_per_output, scrap_pct)
     VALUES
       ('35353535-0000-4000-8000-000000000001', $1,
        '34343434-0000-4000-8000-000000000001', 1, '1f1f1f1f-0000-4000-8000-000000000001',
        'b2b2b2b2-0000-4000-8000-000000000001', 2, 0),
       ('35353535-0000-4000-8000-000000000002', $2,
        '34343434-0000-4000-8000-000000000002', 1, '1f1f1f1f-0000-4000-8000-000000000002',
        'b2b2b2b2-0000-4000-8000-000000000002', 2, 0)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO production_orders (id, tenant_id, branch_id, status, bom_id, item_id, uom_id,
                                    planned_qty, materials_warehouse_id, fg_warehouse_id)
     VALUES
       ('36363636-0000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001',
        'DRAFT', '34343434-0000-4000-8000-000000000001', 'babababa-0000-4000-8000-000000000001',
        'b2b2b2b2-0000-4000-8000-000000000001', 10,
        'f0f0f0f0-1000-4000-8000-000000000001', 'f0f0f0f0-2000-4000-8000-000000000001'),
       ('36363636-0000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002',
        'DRAFT', '34343434-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
        'b2b2b2b2-0000-4000-8000-000000000002', 10,
        'f0f0f0f0-1000-4000-8000-000000000002', 'f0f0f0f0-2000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO production_order_lines (id, tenant_id, order_id, line_no, component_item_id,
                                         uom_id, planned_qty)
     VALUES
       ('37373737-0000-4000-8000-000000000001', $1,
        '36363636-0000-4000-8000-000000000001', 1, '1f1f1f1f-0000-4000-8000-000000000001',
        'b2b2b2b2-0000-4000-8000-000000000001', 5),
       ('37373737-0000-4000-8000-000000000002', $2,
        '36363636-0000-4000-8000-000000000002', 1, '1f1f1f1f-0000-4000-8000-000000000002',
        'b2b2b2b2-0000-4000-8000-000000000002', 5)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO production_consumptions (id, tenant_id, order_id, item_id, qty,
                                          unit_cost, value, consumed_at)
     VALUES
       ('38383838-0000-4000-8000-000000000001', $1,
        '36363636-0000-4000-8000-000000000001', 'babababa-0000-4000-8000-000000000001',
        2, 2.5, 5, now()),
       ('38383838-0000-4000-8000-000000000002', $2,
        '36363636-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
        2, 2.5, 5, now())
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO production_scraps (id, tenant_id, order_id, reason_code, qty, value,
                                    scrapped_at)
     VALUES
       ('39393939-0000-4000-8000-000000000001', $1,
        '36363636-0000-4000-8000-000000000001', 'ISO-SCRAP', 1, 2.5, now()),
       ('39393939-0000-4000-8000-000000000002', $2,
        '36363636-0000-4000-8000-000000000002', 'ISO-SCRAP', 1, 2.5, now())
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO inspections (id, tenant_id, target_type, order_id, result, inspected_at)
     VALUES
       ('3a3a3a3a-0000-4000-8000-000000000001', $1, 'production_order',
        '36363636-0000-4000-8000-000000000001', 'PASS', now()),
       ('3a3a3a3a-0000-4000-8000-000000000002', $2, 'production_order',
        '36363636-0000-4000-8000-000000000002', 'PASS', now())
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-019 fixtures (migration 0027): the crm/service-billing cluster —
  // one row per registered table per tenant, FK-consistent against the
  // partners/items/branches/warehouses/receipts/sales_invoices fixtures
  // (projects standalone; leads keep partner NULL at NEW; tasks/activities
  // point at the own lead — polymorphic, no FK; contracts need partners;
  // schedule/advances need contracts + items/receipts; contract_invoices
  // needs contracts + sales_invoices with period_key NULL — the schedule
  // fixture holds the period key; service orders need partners + branches
  // + warehouses; time entries need projects + contracts + items),
  // idempotent.
  await superuser.query(
    `INSERT INTO projects (id, tenant_id, code, name, name_ar, status)
     VALUES
       ('a1a1a1a1-0000-4000-8000-000000000001', $1, 'ISO', 'Project A', 'مشروع أ', 'OPEN'),
       ('a1a1a1a1-0000-4000-8000-000000000002', $2, 'ISO', 'Project B', 'مشروع ب', 'OPEN')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO leads (id, tenant_id, name, source, status)
     VALUES
       ('91919191-0000-4000-8000-000000000001', $1, 'Lead A', 'WEBSITE', 'NEW'),
       ('91919191-0000-4000-8000-000000000002', $2, 'Lead B', 'WEBSITE', 'NEW')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO crm_tasks (id, tenant_id, title, related_type, related_id, status)
     VALUES
       ('92929292-0000-4000-8000-000000000001', $1, 'Task A', 'LEAD',
        '91919191-0000-4000-8000-000000000001', 'OPEN'),
       ('92929292-0000-4000-8000-000000000002', $2, 'Task B', 'LEAD',
        '91919191-0000-4000-8000-000000000002', 'OPEN')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO crm_activities (id, tenant_id, kind, related_type, related_id,
                                 occurred_at, summary)
     VALUES
       ('93939393-0000-4000-8000-000000000001', $1, 'NOTE', 'LEAD',
        '91919191-0000-4000-8000-000000000001', now(), 'Activity A'),
       ('93939393-0000-4000-8000-000000000002', $2, 'NOTE', 'LEAD',
        '91919191-0000-4000-8000-000000000002', now(), 'Activity B')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO service_contracts (id, tenant_id, partner_id, project_id, title, fee_model,
                                    start_date, end_date, monthly_amount, currency_code, status)
     VALUES
       ('94949494-0000-4000-8000-000000000001', $1, 'b5b5b5b5-0000-4000-8000-000000000001',
        'a1a1a1a1-0000-4000-8000-000000000001', 'Contract A', 'RETAINER',
        '2027-01-01', '2027-06-30', 100, 'SAR', 'DRAFT'),
       ('94949494-0000-4000-8000-000000000002', $2, 'b5b5b5b5-0000-4000-8000-000000000002',
        'a1a1a1a1-0000-4000-8000-000000000002', 'Contract B', 'RETAINER',
        '2027-01-01', '2027-06-30', 100, 'SAR', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO contract_billing_schedule (id, tenant_id, contract_id, entry_type, period_key,
                                             period_start, period_end, bill_date, amount,
                                             fee_item_id, status)
     VALUES
       ('95959595-0000-4000-8000-000000000001', $1, '94949494-0000-4000-8000-000000000001',
        'RETAINER_PERIOD', '2027-01', '2027-01-01', '2027-01-31', '2027-01-01', 100,
        'babababa-0000-4000-8000-000000000001', 'PLANNED'),
       ('95959595-0000-4000-8000-000000000002', $2, '94949494-0000-4000-8000-000000000002',
        'RETAINER_PERIOD', '2027-01', '2027-01-01', '2027-01-31', '2027-01-01', 100,
        'babababa-0000-4000-8000-000000000002', 'PLANNED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO contract_invoices (id, tenant_id, contract_id, invoice_id, period_key, status)
     VALUES
       ('96969696-0000-4000-8000-000000000001', $1, '94949494-0000-4000-8000-000000000001',
        '77777777-0000-4000-8000-000000000001', NULL, 'GENERATED'),
       ('96969696-0000-4000-8000-000000000002', $2, '94949494-0000-4000-8000-000000000002',
        '77777777-0000-4000-8000-000000000002', NULL, 'GENERATED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO contract_advances (id, tenant_id, contract_id, receipt_id, amount, status)
     VALUES
       ('97979797-0000-4000-8000-000000000001', $1, '94949494-0000-4000-8000-000000000001',
        'd3d3d3d3-0000-4000-8000-000000000001', 50, 'HELD'),
       ('97979797-0000-4000-8000-000000000002', $2, '94949494-0000-4000-8000-000000000002',
        'd3d3d3d3-0000-4000-8000-000000000002', 50, 'HELD')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO service_orders (id, tenant_id, branch_id, partner_id, warehouse_id, status)
     VALUES
       ('98989898-0000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', 'f0f0f0f0-1000-4000-8000-000000000001', 'DRAFT'),
       ('98989898-0000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', 'f0f0f0f0-1000-4000-8000-000000000002', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO service_order_lines (id, tenant_id, order_id, line_no, line_type, item_id,
                                      estimated_hours, unit_price, qty, status)
     VALUES
       ('99999999-0000-4000-8000-000000000001', $1, '98989898-0000-4000-8000-000000000001',
        1, 'SERVICE', 'babababa-0000-4000-8000-000000000001', 3, 150, 1, 'PENDING'),
       ('99999999-0000-4000-8000-000000000002', $2, '98989898-0000-4000-8000-000000000002',
        1, 'SERVICE', 'babababa-0000-4000-8000-000000000002', 3, 150, 1, 'PENDING')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO crm_time_entries (id, tenant_id, entry_date, hours, fee_item_id, project_id,
                                   contract_id, unit_rate, narrative, billable, status)
     VALUES
       ('a0a0a0a0-0000-4000-8000-000000000001', $1, '2027-02-03', 2,
        'babababa-0000-4000-8000-000000000001', 'a1a1a1a1-0000-4000-8000-000000000001',
        '94949494-0000-4000-8000-000000000001', 250, 'Drafting', true, 'DRAFT'),
       ('a0a0a0a0-0000-4000-8000-000000000002', $2, '2027-02-03', 2,
        'babababa-0000-4000-8000-000000000002', 'a1a1a1a1-0000-4000-8000-000000000002',
        '94949494-0000-4000-8000-000000000002', 250, 'Drafting', true, 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-023 fixtures (migration 0035): the external-integrations cluster —
  // one row per registered table per tenant, FK-consistent (usage → the
  // tenant's own certificate; parked line → the tenant's own statement),
  // idempotent. secret_path is globally UNIQUE → tenant-templated; the
  // payout provider_ref likewise (po_iso_a/b).
  await superuser.query(
    `INSERT INTO e_invoicing_certificates (id, tenant_id, country_code, adapter_id, label,
        key_version, secret_path, fingerprint, not_before, not_after, status)
     VALUES
       ('a2a2a2a2-0000-4000-8000-000000000001', $1, 'SA', 'fake', 'Iso fixture',
        'k1', 'einvoicing/SA/iso-a', 'fp-iso-a', '2026-01-01', '2027-01-01', 'ACTIVE'),
       ('a2a2a2a2-0000-4000-8000-000000000002', $2, 'SA', 'fake', 'Iso fixture',
        'k1', 'einvoicing/SA/iso-b', 'fp-iso-b', '2026-01-01', '2027-01-01', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO e_invoicing_certificate_usage (id, tenant_id, certificate_id, operation, key_version)
     VALUES
       ('a3a3a3a3-0000-4000-8000-000000000001', $1, 'a2a2a2a2-0000-4000-8000-000000000001',
        'SIGN', 'k1'),
       ('a3a3a3a3-0000-4000-8000-000000000002', $2, 'a2a2a2a2-0000-4000-8000-000000000002',
        'SIGN', 'k1')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO e_invoicing_adapter_settings (id, tenant_id, adapter_id, country_code, enabled)
     VALUES
       ('a4a4a4a4-0000-4000-8000-000000000001', $1, 'fake', 'SA', false),
       ('a4a4a4a4-0000-4000-8000-000000000002', $2, 'fake', 'SA', false)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO bank_statement_parked_lines (id, tenant_id, statement_id, line_index,
        raw_cells, raw_line, parked_reason, status)
     VALUES
       ('a5a5a5a5-0000-4000-8000-000000000001', $1, 'dadadada-0000-4000-8000-000000000001',
        1, '["a","b"]'::jsonb, 'unparseable row', 'iso fixture', 'PARKED'),
       ('a5a5a5a5-0000-4000-8000-000000000002', $2, 'dadadada-0000-4000-8000-000000000002',
        1, '["a","b"]'::jsonb, 'unparseable row', 'iso fixture', 'PARKED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO commerce_channel_orders (id, tenant_id, channel_adapter_id, channel_order_id,
        payload, status)
     VALUES
       ('a6a6a6a6-0000-4000-8000-000000000001', $1, 'fake-shop', 'iso-a', '{}'::jsonb, 'IMPORTED'),
       ('a6a6a6a6-0000-4000-8000-000000000002', $2, 'fake-shop', 'iso-b', '{}'::jsonb, 'IMPORTED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO commerce_channel_imports (id, tenant_id, channel_adapter_id, batch_key, status)
     VALUES
       ('a7a7a7a7-0000-4000-8000-000000000001', $1, 'fake-shop', 'iso-batch', 'COMPLETED'),
       ('a7a7a7a7-0000-4000-8000-000000000002', $2, 'fake-shop', 'iso-batch', 'COMPLETED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO billing_payouts (id, tenant_id, provider_id, provider_ref, period_start,
        period_end, gross_amount, fee_amount, net_amount, currency_code, status,
        settled_payment_count)
     VALUES
       ('a8a8a8a8-0000-4000-8000-000000000001', $1, 'sandbox', 'po_iso_a', '2027-01-01',
        '2027-01-31', 100, 1, 99, 'SAR', 'PENDING', 0),
       ('a8a8a8a8-0000-4000-8000-000000000002', $2, 'sandbox', 'po_iso_b', '2027-01-01',
        '2027-01-31', 100, 1, 99, 'SAR', 'PENDING', 0)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // -- PHASE-024 (migration 0036): one offboarding flow row per tenant
  // (REQUESTED — the read-only grace state).
  await superuser.query(
    `INSERT INTO tenant_offboarding (id, tenant_id, status, requested_by)
     VALUES
       ('a9a9a9a9-0000-4000-8000-000000000001', $1, 'REQUESTED',
        'eeeeeeee-0000-4000-8000-000000000001'),
       ('a9a9a9a9-0000-4000-8000-000000000002', $2, 'REQUESTED',
        'eeeeeeee-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-026 fixtures (migration 0037): the fixed-assets cluster — one
  // FK-consistent row per registered table per tenant (category → the
  // tenant's own branch/period/asset chain; the B rows double as the A4/A7
  // foreign probe targets). All money shapes honor the migration CHECKs
  // (cost ≥ 0, salvage ≤ cost, opening ≤ cost − salvage, period_amount > 0,
  // revaluation basis ≥ 0).
  await superuser.query(
    `INSERT INTO asset_categories (id, tenant_id, code, name, name_ar,
        useful_life_months_default, depreciation_method_default, asset_purpose_key,
        accum_depreciation_purpose_key, expense_purpose_key, active)
     VALUES
       ('fa0a0a0a-0000-4000-8000-000000000001', $1, 'VEH', 'Vehicles', 'مركبات',
        60, 'STRAIGHT_LINE', 'FIXED_ASSET', 'ACCUM_DEPRECIATION', 'DEPRECIATION_EXPENSE', true),
       ('fa0a0a0a-0000-4000-8000-000000000002', $2, 'VEH', 'Vehicles', 'مركبات',
        60, 'STRAIGHT_LINE', 'FIXED_ASSET', 'ACCUM_DEPRECIATION', 'DEPRECIATION_EXPENSE', true)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO assets (id, tenant_id, code, name, name_ar, category_id,
        acquisition_date, cost, salvage_value, opening_accumulated, useful_life_months,
        depreciation_method, branch_id, status)
     VALUES
       ('fa1a1a1a-0000-4000-8000-000000000001', $1, 'A-ISO-001', 'Isolation truck', 'شاحنة العزل',
        'fa0a0a0a-0000-4000-8000-000000000001', '2026-01-15', 12000, 0, 0, 60,
        'STRAIGHT_LINE', 'abababab-0000-4000-8000-000000000001', 'ACTIVE'),
       ('fa1a1a1a-0000-4000-8000-000000000002', $2, 'A-ISO-001', 'Isolation truck', 'شاحنة العزل',
        'fa0a0a0a-0000-4000-8000-000000000002', '2026-01-15', 12000, 0, 0, 60,
        'STRAIGHT_LINE', 'abababab-0000-4000-8000-000000000002', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO depreciation_runs (id, tenant_id, fiscal_period_id, status,
        asset_count, total_amount)
     VALUES
       ('fa2a2a2a-0000-4000-8000-000000000001', $1,
        'c2c2c2c2-0000-4000-8000-000000000001', 'DRAFT', 1, 200),
       ('fa2a2a2a-0000-4000-8000-000000000002', $2,
        'c2c2c2c2-0000-4000-8000-000000000002', 'DRAFT', 1, 200)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO depreciation_lines (id, tenant_id, run_id, asset_id, line_no,
        period_amount, accumulated_amount)
     VALUES
       ('fa3a3a3a-0000-4000-8000-000000000001', $1,
        'fa2a2a2a-0000-4000-8000-000000000001', 'fa1a1a1a-0000-4000-8000-000000000001',
        1, 200, 200),
       ('fa3a3a3a-0000-4000-8000-000000000002', $2,
        'fa2a2a2a-0000-4000-8000-000000000002', 'fa1a1a1a-0000-4000-8000-000000000002',
        1, 200, 200)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO asset_disposals (id, tenant_id, asset_id, kind, disposal_date,
        proceeds, net_book_value, accumulated_snapshot, gain_loss, status)
     VALUES
       ('fa4a4a4a-0000-4000-8000-000000000001', $1,
        'fa1a1a1a-0000-4000-8000-000000000001', 'SCRAP', '2026-06-30',
        0, 11800, 200, -11800, 'DRAFT'),
       ('fa4a4a4a-0000-4000-8000-000000000002', $2,
        'fa1a1a1a-0000-4000-8000-000000000002', 'SCRAP', '2026-06-30',
        0, 11800, 200, -11800, 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO asset_revaluations (id, tenant_id, asset_id, revaluation_date,
        new_gross_value, new_accumulated, delta, status, reason)
     VALUES
       ('fa5a5a5a-0000-4000-8000-000000000001', $1,
        'fa1a1a1a-0000-4000-8000-000000000001', '2026-06-15',
        13000, 200, 1000, 'DRAFT', 'iso fixture'),
       ('fa5a5a5a-0000-4000-8000-000000000002', $2,
        'fa1a1a1a-0000-4000-8000-000000000002', '2026-06-15',
        13000, 200, 1000, 'DRAFT', 'iso fixture')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // PHASE-027 (migration 0038) — notes & installments cluster: the 027-marked
  // id block (a027027N notes / b027027N events / c027027N plans / d027027N
  // lines × tenant 1/2). Partner refs use the own-tenant partners fixture
  // (b5b5b5b5) so the composite tenant FKs stay satisfied; note_events points
  // at the own-tenant notes fixture; lines at the own-tenant plans fixture.
  // The plan's late_fee_policy carries the PLACEHOLDER default shape.
  await superuser.query(
    `INSERT INTO notes (id, tenant_id, kind, direction, partner_id, number,
        issuing_bank, amount, currency, exchange_rate, issue_date, maturity_date, status)
     VALUES
       ('a0270271-0000-4000-8000-000000000001', $1, 'CHEQUE', 'RECEIVED',
        'b5b5b5b5-0000-4000-8000-000000000001', 'ISO-CHK-1', 'Attack-free Bank',
        1000, 'SAR', 1, '2026-06-01', '2026-07-01', 'IN_CUSTODY'),
       ('a0270271-0000-4000-8000-000000000002', $2, 'CHEQUE', 'RECEIVED',
        'b5b5b5b5-0000-4000-8000-000000000002', 'ISO-CHK-1', 'Attack-free Bank',
        1000, 'SAR', 1, '2026-06-01', '2026-07-01', 'IN_CUSTODY')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO note_events (id, tenant_id, note_id, event_kind, event_date)
     VALUES
       ('b0270271-0000-4000-8000-000000000001', $1,
        'a0270271-0000-4000-8000-000000000001', 'DEPOSIT', '2026-06-20'),
       ('b0270271-0000-4000-8000-000000000002', $2,
        'a0270271-0000-4000-8000-000000000002', 'DEPOSIT', '2026-06-20')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO installment_plans (id, tenant_id, partner_id, source_type, source_id,
        source_no, total_amount, down_payment, line_count, start_date, frequency,
        late_fee_policy, status)
     VALUES
       ('c0270271-0000-4000-8000-000000000001', $1,
        'b5b5b5b5-0000-4000-8000-000000000001', 'sales_invoice',
        'a0270271-0000-4000-8000-000000000001', 'ISO-INV-1',
        12000, 2000, 10, '2026-07-01', 'MONTHLY',
        '{"rate":"0.0200","cap":"500.0000","grace_days":7,"auto_charge":false,"defaulted_after_lines":3}', NULL),
       ('c0270271-0000-4000-8000-000000000002', $2,
        'b5b5b5b5-0000-4000-8000-000000000002', 'sales_invoice',
        'a0270271-0000-4000-8000-000000000002', 'ISO-INV-1',
        12000, 2000, 10, '2026-07-01', 'MONTHLY',
        '{"rate":"0.0200","cap":"500.0000","grace_days":7,"auto_charge":false,"defaulted_after_lines":3}', NULL)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO installment_lines (id, tenant_id, plan_id, seq, due_date, amount, status)
     VALUES
       ('d0270271-0000-4000-8000-000000000001', $1,
        'c0270271-0000-4000-8000-000000000001', 1, '2026-08-01', 1000, 'PENDING'),
       ('d0270271-0000-4000-8000-000000000002', $2,
        'c0270271-0000-4000-8000-000000000002', 1, '2026-08-01', 1000, 'PENDING')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // PHASE-028 (migration 0039) — budgeting cluster: the 028-marked id block
  // (e028028N budgets / f028028N lines × tenant 1/2). fiscal_year refs use
  // the own-tenant fiscal_years fixture (c1c1c1c1), period refs the own-
  // tenant fiscal_periods fixture (c2c2c2c2), account refs the own-tenant
  // accounts fixture (b0b0b0b0) so the composite tenant FKs stay satisfied;
  // lines point at the own-tenant budgets fixture.
  await superuser.query(
    `INSERT INTO budgets (id, tenant_id, code, fiscal_year_id, scope, name, name_ar,
        revision_no, status)
     VALUES
       ('e0280281-0000-4000-8000-000000000001', $1, 'BUD-2026-1',
        'c1c1c1c1-0000-4000-8000-000000000001', 'ACCOUNTS', 'FY2026 budget',
        'موازنة 2026', 1, 'DRAFT'),
       ('e0280281-0000-4000-8000-000000000002', $2, 'BUD-2026-1',
        'c1c1c1c1-0000-4000-8000-000000000002', 'ACCOUNTS', 'FY2026 budget',
        'موازنة 2026', 1, 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO budget_lines (id, tenant_id, budget_id, fiscal_period_id, account_id, amount)
     VALUES
       ('f0280281-0000-4000-8000-000000000001', $1,
        'e0280281-0000-4000-8000-000000000001',
        'c2c2c2c2-0000-4000-8000-000000000001',
        'b0b0b0b0-0000-4000-8000-000000000001', 1000),
       ('f0280281-0000-4000-8000-000000000002', $2,
        'e0280281-0000-4000-8000-000000000002',
        'c2c2c2c2-0000-4000-8000-000000000002',
        'b0b0b0b0-0000-4000-8000-000000000002', 1000)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // PHASE-027 (migration 0038) — notes & installments cluster: the 027-marked
  // id block (a027027N notes / b027027N events / c027027N plans / d027027N
  // lines × tenant 1/2). partner refs use the own-tenant partners fixture
  // (b5b5b5b5) so the composite tenant FKs stay satisfied; note_events points
  // at the own-tenant notes fixture; lines at the own-tenant plans fixture.
  await superuser.query(
    `INSERT INTO notes (id, tenant_id, kind, direction, partner_id, number,
        issuing_bank, amount, currency, exchange_rate, issue_date, maturity_date, status)
     VALUES
       ('a0270271-0000-4000-8000-000000000001', $1, 'CHEQUE', 'RECEIVED',
        'b5b5b5b5-0000-4000-8000-000000000001', 'ISO-CHK-1', 'Attack-free Bank',
        1000, 'SAR', 1, '2026-06-01', '2026-07-01', 'IN_CUSTODY'),
       ('a0270271-0000-4000-8000-000000000002', $2, 'CHEQUE', 'RECEIVED',
        'b5b5b5b5-0000-4000-8000-000000000002', 'ISO-CHK-1', 'Attack-free Bank',
        1000, 'SAR', 1, '2026-06-01', '2026-07-01', 'IN_CUSTODY')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO note_events (id, tenant_id, note_id, event_kind, event_date)
     VALUES
       ('b0270271-0000-4000-8000-000000000001', $1,
        'a0270271-0000-4000-8000-000000000001', 'DEPOSIT', '2026-06-20'),
       ('b0270271-0000-4000-8000-000000000002', $2,
        'a0270271-0000-4000-8000-000000000002', 'DEPOSIT', '2026-06-20')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO installment_plans (id, tenant_id, partner_id, source_type, source_id,
        source_no, total_amount, down_payment, line_count, start_date, frequency,
        late_fee_policy, status)
     VALUES
       ('c0270271-0000-4000-8000-000000000001', $1,
        'b5b5b5b5-0000-4000-8000-000000000001', 'sales_invoice',
        'a0270271-0000-4000-8000-000000000001', 'ISO-INV-1',
        12000, 2000, 10, '2026-07-01', 'MONTHLY',
        '{"rate":"0.0200","cap":"500.0000","grace_days":7,"auto_charge":false,"defaulted_after_lines":3}', NULL),
       ('c0270271-0000-4000-8000-000000000002', $2,
        'b5b5b5b5-0000-4000-8000-000000000002', 'sales_invoice',
        'a0270271-0000-4000-8000-000000000002', 'ISO-INV-1',
        12000, 2000, 10, '2026-07-01', 'MONTHLY',
        '{"rate":"0.0200","cap":"500.0000","grace_days":7,"auto_charge":false,"defaulted_after_lines":3}', NULL)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO installment_lines (id, tenant_id, plan_id, seq, due_date, amount, status)
     VALUES
       ('d0270271-0000-4000-8000-000000000001', $1,
        'c0270271-0000-4000-8000-000000000001', 1, '2026-08-01', 1000, 'PENDING'),
       ('d0270271-0000-4000-8000-000000000002', $2,
        'c0270271-0000-4000-8000-000000000002', 1, '2026-08-01', 1000, 'PENDING')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // PHASE-028 (migration 0039) — budgeting cluster (same 028-marked ids as
  // the seed above; the B row doubles as the A4/A7 foreign probe target).
  await superuser.query(
    `INSERT INTO budgets (id, tenant_id, code, fiscal_year_id, scope, name, name_ar,
        revision_no, status)
     VALUES
       ('e0280281-0000-4000-8000-000000000001', $1, 'BUD-2026-1',
        'c1c1c1c1-0000-4000-8000-000000000001', 'ACCOUNTS', 'FY2026 budget',
        'موازنة 2026', 1, 'DRAFT'),
       ('e0280281-0000-4000-8000-000000000002', $2, 'BUD-2026-1',
        'c1c1c1c1-0000-4000-8000-000000000002', 'ACCOUNTS', 'FY2026 budget',
        'موازنة 2026', 1, 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO budget_lines (id, tenant_id, budget_id, fiscal_period_id, account_id, amount)
     VALUES
       ('f0280281-0000-4000-8000-000000000001', $1,
        'e0280281-0000-4000-8000-000000000001',
        'c2c2c2c2-0000-4000-8000-000000000001',
        'b0b0b0b0-0000-4000-8000-000000000001', 1000),
       ('f0280281-0000-4000-8000-000000000002', $2,
        'e0280281-0000-4000-8000-000000000002',
        'c2c2c2c2-0000-4000-8000-000000000002',
        'b0b0b0b0-0000-4000-8000-000000000002', 1000)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-029 (migration 0040) — payroll cluster (029-marked ids; the B
  // rows double as the A4/A7 foreign probe targets). FKs reference each
  // tenant's own fixtures (fiscal period c2c2c2c2…N, account b0b0b0b0…N)
  // so the composite tenant FKs stay satisfied.
  await superuser.query(
    `INSERT INTO salary_structures (id, tenant_id, code, name, currency, status)
     VALUES
       ('a0290291-0000-4000-8000-000000000001', $1, 'ST-ISO', 'Isolation structure', 'SAR', 'ACTIVE'),
       ('a0290291-0000-4000-8000-000000000002', $2, 'ST-ISO', 'Isolation structure', 'SAR', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO salary_components (id, tenant_id, structure_id, key, name, kind, calc, amount, gl_account_id, is_eos_base, seq)
     VALUES
       ('b0290291-0000-4000-8000-000000000001', $1, 'a0290291-0000-4000-8000-000000000001',
        'ISO-ALLOW', 'Isolation allowance', 'ALLOWANCE', 'FIXED', 100, 'b0b0b0b0-0000-4000-8000-000000000001', false, 1),
       ('b0290291-0000-4000-8000-000000000002', $2, 'a0290291-0000-4000-8000-000000000002',
        'ISO-ALLOW', 'Isolation allowance', 'ALLOWANCE', 'FIXED', 100, 'b0b0b0b0-0000-4000-8000-000000000002', false, 1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO employees (id, tenant_id, code, name, hire_date, contract_type, basic_salary, salary_structure_id, status)
     VALUES
       ('c0290291-0000-4000-8000-000000000001', $1, 'EMP-ISO', 'Isolation Employee', '2025-01-01', 'FULL_TIME', 5000,
        'a0290291-0000-4000-8000-000000000001', 'ACTIVE'),
       ('c0290291-0000-4000-8000-000000000002', $2, 'EMP-ISO', 'Isolation Employee', '2025-01-01', 'FULL_TIME', 5000,
        'a0290291-0000-4000-8000-000000000002', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO payroll_runs (id, tenant_id, run_no, fiscal_period_id, status)
     VALUES
       ('d0290291-0000-4000-8000-000000000001', $1, NULL, 'c2c2c2c2-0000-4000-8000-000000000001', 'DRAFT'),
       ('d0290291-0000-4000-8000-000000000002', $2, NULL, 'c2c2c2c2-0000-4000-8000-000000000002', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO payroll_run_lines (id, tenant_id, run_id, employee_id, component_snapshot,
        gross_amount, deductions_amount, net_amount)
     VALUES
       ('e0290291-0000-4000-8000-000000000001', $1, 'd0290291-0000-4000-8000-000000000001',
        'c0290291-0000-4000-8000-000000000001',
        '{"structure":{"id":"a","code":"ST-ISO","name":"X"},"components":[],"loanDeductions":[],"eos":{"enabled":false,"accrual":"0"},"basicSalary":"5000"}'::jsonb,
        5000, 0, 5000),
       ('e0290291-0000-4000-8000-000000000002', $2, 'd0290291-0000-4000-8000-000000000002',
        'c0290291-0000-4000-8000-000000000002',
        '{"structure":{"id":"a","code":"ST-ISO","name":"X"},"components":[],"loanDeductions":[],"eos":{"enabled":false,"accrual":"0"},"basicSalary":"5000"}'::jsonb,
        5000, 0, 5000)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO employee_loans (id, tenant_id, code, employee_id, amount, installments_count, start_period_id, status)
     VALUES
       ('f0290291-0000-4000-8000-000000000001', $1, 'LON-ISO', 'c0290291-0000-4000-8000-000000000001', 300, 1,
        'c2c2c2c2-0000-4000-8000-000000000001', 'ACTIVE'),
       ('f0290291-0000-4000-8000-000000000002', $2, 'LON-ISO', 'c0290291-0000-4000-8000-000000000002', 300, 1,
        'c2c2c2c2-0000-4000-8000-000000000002', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO employee_loan_lines (id, tenant_id, loan_id, fiscal_period_id, amount, status)
     VALUES
       ('0a290291-0000-4000-8000-000000000001', $1, 'f0290291-0000-4000-8000-000000000001',
        'c2c2c2c2-0000-4000-8000-000000000001', 300, 'PENDING'),
       ('0a290291-0000-4000-8000-000000000002', $2, 'f0290291-0000-4000-8000-000000000002',
        'c2c2c2c2-0000-4000-8000-000000000002', 300, 'PENDING')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );


  // PHASE-035 gate repair (recorded): the 0041 consolidation cluster — one
  // group + membership + elimination draft + queued run per tenant (the
  // member_tenant_id points at the owning tenant itself; the run stays
  // QUEUED so the snapshot-shape CHECK needs no snapshot).
  await superuser.query(
    `INSERT INTO consolidation_groups (id, tenant_id, name, name_ar, base_currency)
     VALUES
       ('a0410411-0000-4000-8000-000000000001', $1, 'Isolation group', 'مجموعة العزل', 'SAR'),
       ('a0410411-0000-4000-8000-000000000002', $2, 'Isolation group', 'مجموعة العزل', 'SAR')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO group_entities (id, tenant_id, group_id, member_tenant_id, ownership_percent)
     VALUES
       ('b0410411-0000-4000-8000-000000000001', $1, 'a0410411-0000-4000-8000-000000000001', $1, 100),
       ('b0410411-0000-4000-8000-000000000002', $2, 'a0410411-0000-4000-8000-000000000002', $2, 100)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO elimination_entries (id, tenant_id, group_id, fiscal_period_id, kind, description)
     VALUES
       ('c0410411-0000-4000-8000-000000000001', $1, 'a0410411-0000-4000-8000-000000000001',
        'c2c2c2c2-0000-4000-8000-000000000001', 'INTERCOMPANY', 'Isolation elimination'),
       ('c0410411-0000-4000-8000-000000000002', $2, 'a0410411-0000-4000-8000-000000000002',
        'c2c2c2c2-0000-4000-8000-000000000002', 'INTERCOMPANY', 'Isolation elimination')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO consolidation_runs (id, tenant_id, group_id, fiscal_period_id, status)
     VALUES
       ('d0410411-0000-4000-8000-000000000001', $1, 'a0410411-0000-4000-8000-000000000001',
        'c2c2c2c2-0000-4000-8000-000000000001', 'QUEUED'),
       ('d0410411-0000-4000-8000-000000000002', $2, 'a0410411-0000-4000-8000-000000000002',
        'c2c2c2c2-0000-4000-8000-000000000002', 'QUEUED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-036 (Blueprint v3.0 · CR-06): the custom-fields cluster — one
  // picklist + option + TEXT definition + typed value (on the ITEM
  // fixture) + default form layout per tenant. The value row's FK follows
  // the owning tenant's definition; the layout seeds the entity DEFAULT
  // (role_key NULL — the partial unique allows one per tenant).
  // ENTITY = 'purchase_orders' — the collision-free choice (PHASE-037
  // gate repair, recorded): the custom-fields functional spec seeds its
  // own (TENANT_A, 'partners') DEFAULT layout and its "no layout"
  // probe reads resolveLayout('items', 'sales') expecting NULL, so the
  // isolation fixtures may claim NEITHER entity — the registered entity
  // no other spec writes a layout for. The value row's (entity_type,
  // entity_id) is polymorphic by design (no DB FK — ADR-0019).
  await superuser.query(
    `INSERT INTO custom_picklists (id, tenant_id, key, name, name_ar)
     VALUES
       ('b3603636-0000-4000-8000-000000000001', $1, 'iso_list', 'Isolation list', 'قائمة العزل'),
       ('b3603636-0000-4000-8000-000000000002', $2, 'iso_list', 'Isolation list', 'قائمة العزل')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO custom_picklist_options (id, tenant_id, picklist_id, label, label_ar, sort_order)
     VALUES
       ('c3603636-0000-4000-8000-000000000001', $1, 'b3603636-0000-4000-8000-000000000001', 'Option', 'خيار', 1),
       ('c3603636-0000-4000-8000-000000000002', $2, 'b3603636-0000-4000-8000-000000000002', 'Option', 'خيار', 1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO custom_field_definitions (id, tenant_id, entity_type, key, label, label_ar, data_type)
     VALUES
       ('a3603636-0000-4000-8000-000000000001', $1, 'purchase_orders', 'iso_field', 'Isolation field', 'حقل العزل', 'TEXT'),
       ('a3603636-0000-4000-8000-000000000002', $2, 'purchase_orders', 'iso_field', 'Isolation field', 'حقل العزل', 'TEXT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO custom_field_values (id, tenant_id, entity_type, entity_id, field_id, value_text)
     VALUES
       ('d3603636-0000-4000-8000-000000000001', $1, 'purchase_orders', '63703700-0000-4000-8000-000000000001',
        'a3603636-0000-4000-8000-000000000001', 'iso'),
       ('d3603636-0000-4000-8000-000000000002', $2, 'purchase_orders', '63703700-0000-4000-8000-000000000002',
        'a3603636-0000-4000-8000-000000000002', 'iso')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO form_layouts (id, tenant_id, entity_type, role_key, name, sections)
     VALUES
       ('e3603636-0000-4000-8000-000000000001', $1, 'purchase_orders', NULL, 'Isolation layout', '[]'::jsonb),
       ('e3603636-0000-4000-8000-000000000002', $2, 'purchase_orders', NULL, 'Isolation layout', '[]'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-037 (Blueprint v3.0 · CR-07): one ZATCA EIAS device per tenant —
  // the chain anchor (icv_counter) seeds at 0; the registration status is
  // the honest NOT_REGISTERED placeholder (BR-061).
  await superuser.query(
    `INSERT INTO zatca_devices (id, tenant_id, name, name_ar, registration_status, icv_counter)
     VALUES
       ('a0370370-0000-4000-8000-000000000001', $1, 'Isolation EIAS', 'جهاز العزل', 'NOT_REGISTERED', 0),
       ('a0370370-0000-4000-8000-000000000002', $2, 'Isolation EIAS', 'جهاز العزل', 'NOT_REGISTERED', 0)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-038 (Blueprint v3.0 · CR-08, migrations 0051–0054): one row per
  // sourcing table per tenant, FK-consistent over the EXISTING isolation
  // parents (branch abababab, partner b5b5b5b5, item babababa, PO
  // 5c5c5c5c, contract 94949494, account b0b0b0b0). All rows are the
  // least-committed lifecycle state (DRAFT drafts, PREPARED comparison,
  // SUBMITTED quote, ACTIVE agreement, PENDING intake) — no stamps, no
  // numbers beyond the per-tenant uniques (which the mismatched attack
  // shapes intentionally reuse — the RLS WITH CHECK fires first).
  await superuser.query(
    `INSERT INTO rfqs (id, tenant_id, branch_id, title, mode, status, currency_code,
                       invited_suppliers, portal_invites)
     VALUES
       ('a0388038-0000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001',
        'Isolation round', 'INVITED', 'DRAFT', 'SAR', '[]'::jsonb, '[]'::jsonb),
       ('a0388038-0000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002',
        'Isolation round', 'INVITED', 'DRAFT', 'SAR', '[]'::jsonb, '[]'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO rfq_lines (id, tenant_id, rfq_id, line_no, item_id, qty)
     VALUES
       ('b0388038-0000-4000-8000-000000000001', $1, 'a0388038-0000-4000-8000-000000000001', 1,
        'babababa-0000-4000-8000-000000000001', 5),
       ('b0388038-0000-4000-8000-000000000002', $2, 'a0388038-0000-4000-8000-000000000002', 1,
        'babababa-0000-4000-8000-000000000002', 5)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO supplier_quotes (id, tenant_id, rfq_id, supplier_id, status, submitted_via,
                                  currency_code)
     VALUES
       ('c0388038-0000-4000-8000-000000000001', $1, 'a0388038-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', 'SUBMITTED', 'BACK_OFFICE', 'SAR'),
       ('c0388038-0000-4000-8000-000000000002', $2, 'a0388038-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', 'SUBMITTED', 'BACK_OFFICE', 'SAR')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO supplier_quotes_lines (id, tenant_id, quote_id, rfq_line_id, line_no, qty, unit_price)
     VALUES
       ('d0388038-0000-4000-8000-000000000001', $1, 'c0388038-0000-4000-8000-000000000001',
        'b0388038-0000-4000-8000-000000000001', 1, 5, 10),
       ('d0388038-0000-4000-8000-000000000002', $2, 'c0388038-0000-4000-8000-000000000002',
        'b0388038-0000-4000-8000-000000000002', 1, 5, 10)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO quote_comparisons (id, tenant_id, rfq_id, snapshot, status)
     VALUES
       ('e0388038-0000-4000-8000-000000000001', $1, 'a0388038-0000-4000-8000-000000000001',
        '{}'::jsonb, 'PREPARED'),
       ('e0388038-0000-4000-8000-000000000002', $2, 'a0388038-0000-4000-8000-000000000002',
        '{}'::jsonb, 'PREPARED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO blanket_orders (id, tenant_id, branch_id, blanket_no, supplier_id, title,
                                 currency_code, status, valid_from, valid_to,
                                 min_commitment, max_commitment, released_amount, price_lock)
     VALUES
       ('f0388038-0000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001',
        'ISO-BLK', 'b5b5b5b5-0000-4000-8000-000000000001', 'Isolation agreement', 'SAR',
        'ACTIVE', '2027-01-01', '2027-12-31', 0, 1000, 0, '[]'::jsonb),
       ('f0388038-0000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002',
        'ISO-BLK', 'b5b5b5b5-0000-4000-8000-000000000002', 'Isolation agreement', 'SAR',
        'ACTIVE', '2027-01-01', '2027-12-31', 0, 1000, 0, '[]'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO blanket_releases (id, tenant_id, blanket_id, release_no, release_date,
                                   lines, amount, purchase_order_id)
     VALUES
       ('a1388038-0000-4000-8000-000000000001', $1, 'f0388038-0000-4000-8000-000000000001',
        'ISO-BLR', '2027-02-01', '[]'::jsonb, 10, '5c5c5c5c-0000-4000-8000-000000000001'),
       ('a1388038-0000-4000-8000-000000000002', $2, 'f0388038-0000-4000-8000-000000000002',
        'ISO-BLR', '2027-02-01', '[]'::jsonb, 10, '5c5c5c5c-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO supplier_ratings (id, tenant_id, supplier_id, window_start, window_end,
                                   delivery_score, quality_score, price_score, overall_score,
                                   sample_size, detail)
     VALUES
       ('b1388038-0000-4000-8000-000000000001', $1, 'b5b5b5b5-0000-4000-8000-000000000001',
        '2027-01-01', '2027-12-31', 50, 50, 50, 50, 0, '{}'::jsonb),
       ('b1388038-0000-4000-8000-000000000002', $2, 'b5b5b5b5-0000-4000-8000-000000000002',
        '2027-01-01', '2027-12-31', 50, 50, 50, 50, 0, '{}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO approved_supplier_items (id, tenant_id, supplier_id, item_id, status)
     VALUES
       ('c1388038-0000-4000-8000-000000000001', $1, 'b5b5b5b5-0000-4000-8000-000000000001',
        'babababa-0000-4000-8000-000000000001', 'APPROVED'),
       ('c1388038-0000-4000-8000-000000000002', $2, 'b5b5b5b5-0000-4000-8000-000000000002',
        'babababa-0000-4000-8000-000000000002', 'APPROVED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO supplier_advances (id, tenant_id, supplier_id, currency_code, amount, status)
     VALUES
       ('d1388038-0000-4000-8000-000000000001', $1, 'b5b5b5b5-0000-4000-8000-000000000001',
        'SAR', 100, 'DRAFT'),
       ('d1388038-0000-4000-8000-000000000002', $2, 'b5b5b5b5-0000-4000-8000-000000000002',
        'SAR', 100, 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO early_payment_discount_terms (id, tenant_id, supplier_id, discount_pct,
                                               discount_days, min_invoice_amount, status)
     VALUES
       ('e1388038-0000-4000-8000-000000000001', $1, 'b5b5b5b5-0000-4000-8000-000000000001',
        2, 10, 0, 'ACTIVE'),
       ('e1388038-0000-4000-8000-000000000002', $2, 'b5b5b5b5-0000-4000-8000-000000000002',
        2, 10, 0, 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO capex_requests (id, tenant_id, branch_id, title, account_id,
                                 estimated_amount, currency_code, status)
     VALUES
       ('f1388038-0000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001',
        'Isolation capex', 'b0b0b0b0-0000-4000-8000-000000000001', 500, 'SAR', 'DRAFT'),
       ('f1388038-0000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002',
        'Isolation capex', 'b0b0b0b0-0000-4000-8000-000000000002', 500, 'SAR', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO tender_intakes (id, tenant_id, intake_no, title, announcing_authority,
                                 our_decision, status)
     VALUES
       ('a2388038-0000-4000-8000-000000000001', $1, 'ISO-TND', 'Isolation tender',
        'Isolation authority', 'PENDING', 'OPEN'),
       ('a2388038-0000-4000-8000-000000000002', $2, 'ISO-TND', 'Isolation tender',
        'Isolation authority', 'PENDING', 'OPEN')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // -- PHASE-039 returns & collections fixtures (0055–0059) --
  await superuser.query(
    `INSERT INTO dunning_policies (id, tenant_id, name, steps)
     VALUES
       ('3a3a3a39-0000-4000-8000-000000000001', $1, 'ISO dunning',
        '[{"stepNo":1,"daysOverdue":30,"channel":"EMAIL","templateKey":"dunning.reminder.1","escalate":false}]'::jsonb),
       ('3a3a3a39-0000-4000-8000-000000000002', $2, 'ISO dunning',
        '[{"stepNo":1,"daysOverdue":30,"channel":"EMAIL","templateKey":"dunning.reminder.1","escalate":false}]'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO return_authorizations (id, tenant_id, branch_id, partner_id, invoice_id,
                                         reason_code, status, currency_code)
     VALUES
       ('3b3b3b39-0000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', '77777777-0000-4000-8000-000000000001',
        'DAMAGED', 'REQUESTED', 'SAR'),
       ('3b3b3b39-0000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', '77777777-0000-4000-8000-000000000002',
        'DAMAGED', 'REQUESTED', 'SAR')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO return_authorization_lines (id, tenant_id, rma_id, line_no, invoice_line_id, qty)
     VALUES
       ('3c3c3c39-0000-4000-8000-000000000001', $1, '3b3b3b39-0000-4000-8000-000000000001', 1,
        '78787878-0000-4000-8000-000000000001', 2),
       ('3c3c3c39-0000-4000-8000-000000000002', $2, '3b3b3b39-0000-4000-8000-000000000002', 1,
        '78787878-0000-4000-8000-000000000002', 2)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO warranty_registrations (id, tenant_id, partner_id, item_id, terms,
                                          start_date, end_date, status)
     VALUES
       ('3d3d3d39-0000-4000-8000-000000000001', $1, 'b5b5b5b5-0000-4000-8000-000000000001',
        'babababa-0000-4000-8000-000000000001',
        '{"durationMonths":12,"coverage":"REPAIR","basis":"INVOICE_DATE"}'::jsonb,
        '2027-02-01', '2028-02-01', 'ACTIVE'),
       ('3d3d3d39-0000-4000-8000-000000000002', $2, 'b5b5b5b5-0000-4000-8000-000000000002',
        'babababa-0000-4000-8000-000000000002',
        '{"durationMonths":12,"coverage":"REPAIR","basis":"INVOICE_DATE"}'::jsonb,
        '2027-02-01', '2028-02-01', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO dunning_letters (id, tenant_id, policy_id, partner_id, invoice_id, step_no,
                                   days_overdue, letter_date, channel, template_key, status)
     VALUES
       ('3e3e3e39-0000-4000-8000-000000000001', $1, '3a3a3a39-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', '77777777-0000-4000-8000-000000000001', 1,
        30, '2027-03-01', 'EMAIL', 'dunning.reminder.1', 'SENT'),
       ('3e3e3e39-0000-4000-8000-000000000002', $2, '3a3a3a39-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', '77777777-0000-4000-8000-000000000002', 1,
        30, '2027-03-01', 'EMAIL', 'dunning.reminder.1', 'SENT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO collection_actions (id, tenant_id, partner_id, action_type, action_date)
     VALUES
       ('3f3f3f39-0000-4000-8000-000000000001', $1, 'b5b5b5b5-0000-4000-8000-000000000001',
        'CALL', '2027-03-01'),
       ('3f3f3f39-0000-4000-8000-000000000002', $2, 'b5b5b5b5-0000-4000-8000-000000000002',
        'CALL', '2027-03-01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO collection_agencies (id, tenant_id, partner_id, commission_mode, commission_pct)
     VALUES
       ('40404039-0000-4000-8000-000000000001', $1, 'b5b5b5b5-0000-4000-8000-000000000001',
        'PCT_OF_COLLECTED', 10),
       ('40404039-0000-4000-8000-000000000002', $2, 'b5b5b5b5-0000-4000-8000-000000000002',
        'PCT_OF_COLLECTED', 10)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO collection_referrals (id, tenant_id, agency_id, partner_id, currency_code,
                                        referral_date, referred_amount, commission_mode, commission_pct)
     VALUES
       ('41414139-0000-4000-8000-000000000001', $1, '40404039-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', 'SAR', '2027-03-01', 50, 'PCT_OF_COLLECTED', 10),
       ('41414139-0000-4000-8000-000000000002', $2, '40404039-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', 'SAR', '2027-03-01', 50, 'PCT_OF_COLLECTED', 10)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO supplier_return_authorizations (id, tenant_id, branch_id, supplier_id,
                                                   purchase_order_id, reason_code, status, currency_code)
     VALUES
       ('42424239-0000-4000-8000-000000000001', $1, 'abababab-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', '5c5c5c5c-0000-4000-8000-000000000001',
        'DAMAGED', 'REQUESTED', 'SAR'),
       ('42424239-0000-4000-8000-000000000002', $2, 'abababab-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', '5c5c5c5c-0000-4000-8000-000000000002',
        'DAMAGED', 'REQUESTED', 'SAR')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO supplier_return_authorization_lines (id, tenant_id, srma_id, line_no, po_line_id, qty)
     VALUES
       ('43434339-0000-4000-8000-000000000001', $1, '42424239-0000-4000-8000-000000000001', 1,
        '5d5d5d5d-0000-4000-8000-000000000001', 2),
       ('43434339-0000-4000-8000-000000000002', $2, '42424239-0000-4000-8000-000000000002', 1,
        '5d5d5d5d-0000-4000-8000-000000000002', 2)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // -- PHASE-040 data-onboarding fixtures (0060) --
  await superuser.query(
    `INSERT INTO import_mappings (id, tenant_id, name, direction, kind, column_map)
     VALUES
       ('44444440-0000-4000-8000-000000000001', $1, 'ISO map', 'IMPORT', 'COA',
        '{"code":"Account Code","name":"Account Name"}'::jsonb),
       ('44444440-0000-4000-8000-000000000002', $2, 'ISO map', 'IMPORT', 'COA',
        '{"code":"Account Code","name":"Account Name"}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // -- PHASE-041 communications-hub fixtures (0064) --
  // message_templates: an EMAIL template per tenant (EMAIL requires a
  // subject; the typed variables array pins array-ness).
  await superuser.query(
    `INSERT INTO message_templates (id, tenant_id, key, channel, locale, module, subject, body, variables)
     VALUES
       ('45454541-0000-4000-8000-000000000001', $1, 'dunning.step1', 'EMAIL', 'ar', 'invoice_overdue',
        'تذكير بمستحقاتكم', 'عزيزي {{customer_name}}، رصيدكم المستحق {{amount_due}}', '[]'::jsonb),
       ('45454541-0000-4000-8000-000000000002', $2, 'dunning.step1', 'EMAIL', 'ar', 'invoice_overdue',
        'تذكير بمستحقاتكم', 'عزيزي {{customer_name}}، رصيدكم المستحق {{amount_due}}', '[]'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // outbound_messages: a QUEUED EMAIL row per tenant (QUEUED is the
  // pre-evidence status — no sent_at/delivered_at/last_error needed).
  await superuser.query(
    `INSERT INTO outbound_messages (id, tenant_id, channel, status, recipient, module, template_key, locale, subject, body_snapshot)
     VALUES
       ('46464641-0000-4000-8000-000000000001', $1, 'EMAIL', 'QUEUED', 'customer@example.com',
        'invoice_overdue', 'dunning.step1', 'ar', 'تذكير بمستحقاتكم', 'عزيزي العميل، رصيدكم المستحق 100.00'),
       ('46464641-0000-4000-8000-000000000002', $2, 'EMAIL', 'QUEUED', 'customer@example.com',
        'invoice_overdue', 'dunning.step1', 'ar', 'تذكير بمستحقاتكم', 'عزيزي العميل، رصيدكم المستحق 100.00')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // notification_preferences: a USER row per tenant (the tenant-default
  // rows for user_id NULL were already seeded by migration 0064 §8 for
  // every existing tenant — the unique NULLS NOT DISTINCT key therefore
  // demands a non-NULL user_id here).
  await superuser.query(
    `INSERT INTO notification_preferences (id, tenant_id, user_id, module, channel, enabled)
     VALUES
       ('47474741-0000-4000-8000-000000000001', $1, '99999999-0000-4000-8000-000000000001', 'digest', 'EMAIL', true),
       ('47474741-0000-4000-8000-000000000002', $2, '99999999-0000-4000-8000-000000000002', 'digest', 'EMAIL', true)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // communication_log: a MESSAGE + a CALL row per tenant (the CALL row
  // carries outcome + duration per the kind↔channel CHECK).
  await superuser.query(
    `INSERT INTO communication_log (id, tenant_id, kind, direction, channel, at, summary, body, outcome, duration_minutes)
     VALUES
       ('48484841-0000-4000-8000-000000000001', $1, 'MESSAGE', 'OUTBOUND', 'EMAIL', now(),
        'تذكير بمستحقاتكم', 'عزيزي العميل، رصيدكم المستحق 100.00', NULL, NULL),
       ('48484841-0000-4000-8000-000000000002', $2, 'MESSAGE', 'OUTBOUND', 'EMAIL', now(),
        'تذكير بمستحقاتكم', 'عزيزي العميل، رصيدكم المستحق 100.00', NULL, NULL),
       ('48484841-0000-4000-8000-000000000003', $1, 'CALL', 'INBOUND', 'CALL', now(),
        'مكالمة تحصيل', 'وعد بالسداد خلال ٣ أيام', 'COMPLETED', 7),
       ('48484841-0000-4000-8000-000000000004', $2, 'CALL', 'INBOUND', 'CALL', now(),
        'مكالمة تحصيل', 'وعد بالسداد خلال ٣ أيام', 'COMPLETED', 7)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // -- PHASE-042 manufacturing-execution fixtures (0065/0066) --
  // work_centers: an ACTIVE center per tenant (per-shift capacity in
  // hours + non-negative hourly rates).
  await superuser.query(
    `INSERT INTO work_centers (id, tenant_id, code, name, capacity_per_shift, shifts_per_day,
                               fixed_cost_rate, var_cost_rate, status)
     VALUES
       ('49494942-0000-4000-8000-000000000001', $1, 'WC-ISO', 'Isolation work center', 8, 1, 10, 5, 'ACTIVE'),
       ('49494942-0000-4000-8000-000000000002', $2, 'WC-ISO', 'Isolation work center', 8, 1, 10, 5, 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // routings: an ACTIVE version-1 routing per tenant on the fixture FG
  // item (exactly one ACTIVE per item — the BOM discipline).
  await superuser.query(
    `INSERT INTO routings (id, tenant_id, item_id, version_no, status, output_uom_id)
     VALUES
       ('4a4a4a42-0000-4000-8000-000000000001', $1, 'babababa-0000-4000-8000-000000000001',
        1, 'ACTIVE', 'b2b2b2b2-0000-4000-8000-000000000001'),
       ('4a4a4a42-0000-4000-8000-000000000002', $2, 'babababa-0000-4000-8000-000000000002',
        1, 'ACTIVE', 'b2b2b2b2-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // routing_operations: sequence 10 on the own routing + work center
  // (setup hours per batch, run hours per unit).
  await superuser.query(
    `INSERT INTO routing_operations (id, tenant_id, routing_id, sequence, work_center_id,
                                     setup_time, run_time)
     VALUES
       ('4b4b4b42-0000-4000-8000-000000000001', $1,
        '4a4a4a42-0000-4000-8000-000000000001', 10, '49494942-0000-4000-8000-000000000001',
        1, 0.5),
       ('4b4b4b42-0000-4000-8000-000000000002', $2,
        '4a4a4a42-0000-4000-8000-000000000002', 10, '49494942-0000-4000-8000-000000000002',
        1, 0.5)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // production_order_operations: a PENDING row on the fixture production
  // order (PENDING = pre-evidence: no started_at/finished_at).
  await superuser.query(
    `INSERT INTO production_order_operations (id, tenant_id, order_id, routing_id, sequence,
                                              work_center_id, status, std_setup_time, std_run_time,
                                              std_fixed_rate, std_var_rate)
     VALUES
       ('4c4c4c42-0000-4000-8000-000000000001', $1,
        '36363636-0000-4000-8000-000000000001', '4a4a4a42-0000-4000-8000-000000000001',
        10, '49494942-0000-4000-8000-000000000001', 'PENDING', 1, 0.5, 10, 5),
       ('4c4c4c42-0000-4000-8000-000000000002', $2,
        '36363636-0000-4000-8000-000000000002', '4a4a4a42-0000-4000-8000-000000000002',
        10, '49494942-0000-4000-8000-000000000002', 'PENDING', 1, 0.5, 10, 5)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // rework_orders: a DRAFT rework on the fixture parent order (DRAFT
  // carries no completion evidence; defect_ref names the defective batch).
  await superuser.query(
    `INSERT INTO rework_orders (id, tenant_id, parent_order_id, item_id, defect_ref, qty,
                                uom_id, routing_id, status)
     VALUES
       ('4d4d4d42-0000-4000-8000-000000000001', $1,
        '36363636-0000-4000-8000-000000000001', 'babababa-0000-4000-8000-000000000001',
        'BATCH-ISO-1', 1, 'b2b2b2b2-0000-4000-8000-000000000001',
        '4a4a4a42-0000-4000-8000-000000000001', 'DRAFT'),
       ('4d4d4d42-0000-4000-8000-000000000002', $2,
        '36363636-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
        'BATCH-ISO-1', 1, 'b2b2b2b2-0000-4000-8000-000000000002',
        '4a4a4a42-0000-4000-8000-000000000002', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // downtime_records: a CLOSED record per tenant (ended_at >= started_at,
  // duration 30 — the availability input of the OEE fold).
  await superuser.query(
    `INSERT INTO downtime_records (id, tenant_id, work_center_id, reason_code, started_at,
                                   ended_at, duration_minutes)
     VALUES
       ('4e4e4e42-0000-4000-8000-000000000001', $1,
        '49494942-0000-4000-8000-000000000001', 'MAINTENANCE', now() - interval '30 minutes',
        now(), 30),
       ('4e4e4e42-0000-4000-8000-000000000002', $2,
        '49494942-0000-4000-8000-000000000002', 'MAINTENANCE', now() - interval '30 minutes',
        now(), 30)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // item_standard_costs: an ACTIVE version-1 standard per tenant (total =
  // the typed sum per the CHECK; one ACTIVE per item).
  await superuser.query(
    `INSERT INTO item_standard_costs (id, tenant_id, item_id, version_no, status,
                                      material_cost, labor_cost, overhead_cost, total_cost, source)
     VALUES
       ('4f4f4f42-0000-4000-8000-000000000001', $1, 'babababa-0000-4000-8000-000000000001',
        1, 'ACTIVE', 2.5, 1, 0.5, 4, 'MANUAL'),
       ('4f4f4f42-0000-4000-8000-000000000002', $2, 'babababa-0000-4000-8000-000000000002',
        1, 'ACTIVE', 2.5, 1, 0.5, 4, 'MANUAL')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );


  // -- PHASE-044 WMS fixtures (0067…0071) --------------------------------
  // The location chain: zone → aisle → rack → bin (barcode + pick sequence,
  // the DEFAULT flag), then the position/log rows on top of the 010 fixtures
  // (warehouse f0f0f0f0-1000, item babababa, batch f2f2f2f2, serial f3f3f3f3,
  // partner b5b5b5b5, transfer f7f7f7f7, stock_move f4f4f4f4).
  await superuser.query(
    `INSERT INTO warehouse_zones (id, tenant_id, warehouse_id, code, name, zone_type, is_default)
     VALUES
       ('51515151-0000-4000-8000-000000000001', $1, 'f0f0f0f0-1000-4000-8000-000000000001', 'Z-ISO', 'Zone A', 'PICKING', true),
       ('51515151-0000-4000-8000-000000000002', $2, 'f0f0f0f0-1000-4000-8000-000000000002', 'Z-ISO', 'Zone B', 'PICKING', true)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO warehouse_aisles (id, tenant_id, zone_id, code, name)
     VALUES
       ('52525252-0000-4000-8000-000000000001', $1, '51515151-0000-4000-8000-000000000001', 'A-ISO', 'Aisle A'),
       ('52525252-0000-4000-8000-000000000002', $2, '51515151-0000-4000-8000-000000000002', 'A-ISO', 'Aisle B')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO warehouse_racks (id, tenant_id, aisle_id, code, name)
     VALUES
       ('53535353-0000-4000-8000-000000000001', $1, '52525252-0000-4000-8000-000000000001', 'R-ISO', 'Rack A'),
       ('53535353-0000-4000-8000-000000000002', $2, '52525252-0000-4000-8000-000000000002', 'R-ISO', 'Rack B')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO warehouse_bins (id, tenant_id, warehouse_id, rack_id, code, barcode, name, pick_sequence, is_default)
     VALUES
       ('54545454-0000-4000-8000-000000000001', $1, 'f0f0f0f0-1000-4000-8000-000000000001',
        '53535353-0000-4000-8000-000000000001', 'B-ISO', 'BIN-ISO-A', 'Bin A', 1, true),
       ('54545454-0000-4000-8000-000000000002', $2, 'f0f0f0f0-1000-4000-8000-000000000002',
        '53535353-0000-4000-8000-000000000002', 'B-ISO', 'BIN-ISO-B', 'Bin B', 1, true)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO lpns (id, tenant_id, lpn_code, status)
     VALUES
       ('55555555-0000-4000-8000-000000000001', $1, 'LPN-ISO-A', 'ACTIVE'),
       ('55555555-0000-4000-8000-000000000002', $2, 'LPN-ISO-B', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO bin_contents (id, tenant_id, bin_id, warehouse_id, item_id, batch_id, status, qty)
     VALUES
       ('56565656-0000-4000-8000-000000000001', $1, '54545454-0000-4000-8000-000000000001',
        'f0f0f0f0-1000-4000-8000-000000000001', 'babababa-0000-4000-8000-000000000001',
        'f2f2f2f2-0000-4000-8000-000000000001', 'AVAILABLE', 6),
       ('56565656-0000-4000-8000-000000000002', $2, '54545454-0000-4000-8000-000000000002',
        'f0f0f0f0-1000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
        'f2f2f2f2-0000-4000-8000-000000000002', 'AVAILABLE', 6)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO returnable_packaging (id, tenant_id, code, packaging_type, name, deposit_amount)
     VALUES
       ('57575757-0000-4000-8000-000000000001', $1, 'PLT-ISO', 'PALLET', 'Pallet A', 25),
       ('57575757-0000-4000-8000-000000000002', $2, 'PLT-ISO', 'PALLET', 'Pallet B', 25)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO returnable_packaging_movements (id, tenant_id, packaging_id, kind, qty, deposit_per_unit, partner_id, moved_at)
     VALUES
       ('58585858-0000-4000-8000-000000000001', $1, '57575757-0000-4000-8000-000000000001', 'ISSUE', 2, 25,
        'b5b5b5b5-0000-4000-8000-000000000001', '2027-01-10'),
       ('58585858-0000-4000-8000-000000000002', $2, '57575757-0000-4000-8000-000000000002', 'ISSUE', 2, 25,
        'b5b5b5b5-0000-4000-8000-000000000002', '2027-01-10')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO putaway_rules (id, tenant_id, priority, name, condition, target_zone_type)
     VALUES
       ('59595959-0000-4000-8000-000000000001', $1, 10, 'ISO rule A', '{}', 'PICKING'),
       ('59595959-0000-4000-8000-000000000002', $2, 10, 'ISO rule B', '{}', 'PICKING')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO pick_strategies (id, tenant_id, warehouse_id, method, allow_partial)
     VALUES
       ('5a5a5a5a-0000-4000-8000-000000000001', $1, 'f0f0f0f0-1000-4000-8000-000000000001', 'FIFO', true),
       ('5a5a5a5a-0000-4000-8000-000000000002', $2, 'f0f0f0f0-1000-4000-8000-000000000002', 'FIFO', true)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO pick_waves (id, tenant_id, warehouse_id, status)
     VALUES
       ('5b5b5b5b-0000-4000-8000-000000000001', $1, 'f0f0f0f0-1000-4000-8000-000000000001', 'DRAFT'),
       ('5b5b5b5b-0000-4000-8000-000000000002', $2, 'f0f0f0f0-1000-4000-8000-000000000002', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO pick_tasks (id, tenant_id, wave_id, task_kind, status, item_id, qty, from_bin_id, source_type, source_id)
     VALUES
       ('5c5c5c5c-0000-4000-8000-000000000001', $1, '5b5b5b5b-0000-4000-8000-000000000001', 'PICK', 'PENDING',
        'babababa-0000-4000-8000-000000000001', 2, '54545454-0000-4000-8000-000000000001',
        'pick_wave', '5b5b5b5b-0000-4000-8000-000000000001'),
       ('5c5c5c5c-0000-4000-8000-000000000002', $2, '5b5b5b5b-0000-4000-8000-000000000002', 'PICK', 'PENDING',
        'babababa-0000-4000-8000-000000000002', 2, '54545454-0000-4000-8000-000000000002',
        'pick_wave', '5b5b5b5b-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO cycle_count_schedules (id, tenant_id, warehouse_id, name)
     VALUES
       ('5d5d5d5d-0000-4000-8000-000000000001', $1, 'f0f0f0f0-1000-4000-8000-000000000001', 'ISO schedule'),
       ('5d5d5d5d-0000-4000-8000-000000000002', $2, 'f0f0f0f0-1000-4000-8000-000000000002', 'ISO schedule')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO cycle_count_documents (id, tenant_id, warehouse_id, status, snapshot_at)
     VALUES
       ('5e5e5e5e-0000-4000-8000-000000000001', $1, 'f0f0f0f0-1000-4000-8000-000000000001', 'DRAFT', now()),
       ('5e5e5e5e-0000-4000-8000-000000000002', $2, 'f0f0f0f0-1000-4000-8000-000000000002', 'DRAFT', now())
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO cycle_count_lines (id, tenant_id, document_id, line_no, item_id, bin_id, system_qty)
     VALUES
       ('5f5f5f5f-0000-4000-8000-000000000001', $1, '5e5e5e5e-0000-4000-8000-000000000001', 1,
        'babababa-0000-4000-8000-000000000001', '54545454-0000-4000-8000-000000000001', 6),
       ('5f5f5f5f-0000-4000-8000-000000000002', $2, '5e5e5e5e-0000-4000-8000-000000000002', 1,
        'babababa-0000-4000-8000-000000000002', '54545454-0000-4000-8000-000000000002', 6)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO abc_classifications (id, tenant_id, item_id, computed_at, window_days, class, rank_no)
     VALUES
       ('60606060-0000-4000-8000-000000000001', $1, 'babababa-0000-4000-8000-000000000001', now(), 90, 'A', 1),
       ('60606060-0000-4000-8000-000000000002', $2, 'babababa-0000-4000-8000-000000000002', now(), 90, 'A', 1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO serial_movements (id, tenant_id, serial_id, event, source_type, source_id, moved_at)
     VALUES
       ('61616161-0000-4000-8000-000000000001', $1, 'f3f3f3f3-0000-4000-8000-000000000001', 'RECEIVE',
        'stock_move', 'f4f4f4f4-0000-4000-8000-000000000001', now()),
       ('61616161-0000-4000-8000-000000000002', $2, 'f3f3f3f3-0000-4000-8000-000000000002', 'RECEIVE',
        'stock_move', 'f4f4f4f4-0000-4000-8000-000000000002', now())
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO transfer_pricing_policies (id, tenant_id, from_warehouse_id, to_warehouse_id, mode, markup_pct)
     VALUES
       ('62626262-0000-4000-8000-000000000001', $1, 'f0f0f0f0-1000-4000-8000-000000000001',
        'f0f0f0f0-2000-4000-8000-000000000001', 'MARKUP', 10),
       ('62626262-0000-4000-8000-000000000002', $2, 'f0f0f0f0-1000-4000-8000-000000000002',
        'f0f0f0f0-2000-4000-8000-000000000002', 'MARKUP', 10)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO transit_exceptions (id, tenant_id, transfer_id, line_no, exception_kind, qty)
     VALUES
       ('63636363-0000-4000-8000-000000000001', $1, 'f7f7f7f7-0000-4000-8000-000000000001', 1, 'DAMAGE', 1),
       ('63636363-0000-4000-8000-000000000002', $2, 'f7f7f7f7-0000-4000-8000-000000000002', 1, 'DAMAGE', 1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO inventory_alert_jobs (id, tenant_id, job_kind)
     VALUES
       ('64646464-0000-4000-8000-000000000001', $1, 'SHELF_LIFE'),
       ('64646464-0000-4000-8000-000000000002', $2, 'SHELF_LIFE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO warehouse_kit_orders (id, tenant_id, warehouse_id, kit_item_id, qty, status)
     VALUES
       ('65656565-0000-4000-8000-000000000001', $1, 'f0f0f0f0-1000-4000-8000-000000000001',
        'babababa-0000-4000-8000-000000000001', 1, 'DRAFT'),
       ('65656565-0000-4000-8000-000000000002', $2, 'f0f0f0f0-1000-4000-8000-000000000002',
        'babababa-0000-4000-8000-000000000002', 1, 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO warehouse_kit_lines (id, tenant_id, order_id, line_no, component_item_id, qty)
     VALUES
       ('66666666-0000-4000-8000-000000000001', $1, '65656565-0000-4000-8000-000000000001', 1,
        'babababa-0000-4000-8000-000000000001', 2),
       ('66666666-0000-4000-8000-000000000002', $2, '65656565-0000-4000-8000-000000000002', 1,
        'babababa-0000-4000-8000-000000000002', 2)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // -- PHASE-043 MRP & Planning fixtures (0074…0077) -----------------------
  // One FK-consistent row per registered planning table per tenant:
  // mps_entries (the warehouse+item+bucket slot), the BOM planning
  // satellites (a substitution on the fixture BOM line; a CO_PRODUCT
  // output with a 20% allocation; a WORK_CENTER BOR row on the fixture
  // center), the MRP run family (a COMPLETED REGENERATIVE DAY run + one
  // demand line + one supply line + one SUGGESTED PURCHASE suggestion),
  // and the tolling pair (a DRAFT order + one ISSUE_TO_PROCESSOR ledger
  // row). Isolation rows, not business ones — the allocation gate is the
  // business services' discipline, not the suite's.
  await superuser.query(
    `INSERT INTO mps_entries (id, tenant_id, warehouse_id, item_id, bucket_start, qty, uom_id, status)
     VALUES
       ('67676767-0000-4000-8000-000000000001', $1, 'f0f0f0f0-1000-4000-8000-000000000001',
        'babababa-0000-4000-8000-000000000001', '2027-03-01', 10,
        'b2b2b2b2-0000-4000-8000-000000000001', 'PLANNED'),
       ('67676767-0000-4000-8000-000000000002', $2, 'f0f0f0f0-1000-4000-8000-000000000002',
        'babababa-0000-4000-8000-000000000002', '2027-03-01', 10,
        'b2b2b2b2-0000-4000-8000-000000000002', 'PLANNED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO bom_substitutions (id, tenant_id, bom_line_id, substitute_item_id, priority)
     VALUES
       ('68686868-0000-4000-8000-000000000001', $1, '35353535-0000-4000-8000-000000000001',
        'babababa-0000-4000-8000-000000000001', 1),
       ('68686868-0000-4000-8000-000000000002', $2, '35353535-0000-4000-8000-000000000002',
        'babababa-0000-4000-8000-000000000002', 1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO bom_outputs (id, tenant_id, bom_id, item_id, output_kind, allocation_pct,
                              qty_per_output, uom_id)
     VALUES
       ('69696969-0000-4000-8000-000000000001', $1, '34343434-0000-4000-8000-000000000001',
        'babababa-0000-4000-8000-000000000001', 'CO_PRODUCT', 20, 0.1,
        'b2b2b2b2-0000-4000-8000-000000000001'),
       ('69696969-0000-4000-8000-000000000002', $2, '34343434-0000-4000-8000-000000000002',
        'babababa-0000-4000-8000-000000000002', 'CO_PRODUCT', 20, 0.1,
        'b2b2b2b2-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO bill_of_resources (id, tenant_id, bom_id, line_no, resource_kind, work_center_id,
                                    consumption_factor)
     VALUES
       ('6a6a6a6a-0000-4000-8000-000000000001', $1, '34343434-0000-4000-8000-000000000001',
        1, 'WORK_CENTER', '49494942-0000-4000-8000-000000000001', 0.5),
       ('6a6a6a6a-0000-4000-8000-000000000002', $2, '34343434-0000-4000-8000-000000000002',
        1, 'WORK_CENTER', '49494942-0000-4000-8000-000000000002', 0.5)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO mrp_runs (id, tenant_id, status, run_mode, bucket_size, horizon_buckets,
                           warehouse_id, as_of_date, scope_item_ids, params)
     VALUES
       ('6b6b6b6b-0000-4000-8000-000000000001', $1, 'COMPLETED', 'REGENERATIVE', 'DAY', 7,
        'f0f0f0f0-1000-4000-8000-000000000001', '2027-03-01', '[]', '{}'),
       ('6b6b6b6b-0000-4000-8000-000000000002', $2, 'COMPLETED', 'REGENERATIVE', 'DAY', 7,
        'f0f0f0f0-1000-4000-8000-000000000002', '2027-03-01', '[]', '{}')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO mrp_demand_lines (id, tenant_id, run_id, warehouse_id, item_id, bucket_index,
                                   bucket_start, demand_kind, qty)
     VALUES
       ('6c6c6c6c-0000-4000-8000-000000000001', $1, '6b6b6b6b-0000-4000-8000-000000000001',
        'f0f0f0f0-1000-4000-8000-000000000001', 'babababa-0000-4000-8000-000000000001',
        0, '2027-03-01', 'MPS', 10),
       ('6c6c6c6c-0000-4000-8000-000000000002', $2, '6b6b6b6b-0000-4000-8000-000000000002',
        'f0f0f0f0-1000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
        0, '2027-03-01', 'MPS', 10)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO mrp_supply_lines (id, tenant_id, run_id, warehouse_id, item_id, bucket_index,
                                   bucket_start, supply_kind, qty)
     VALUES
       ('6d6d6d6d-0000-4000-8000-000000000001', $1, '6b6b6b6b-0000-4000-8000-000000000001',
        'f0f0f0f0-1000-4000-8000-000000000001', 'babababa-0000-4000-8000-000000000001',
        0, '2027-03-01', 'ON_HAND', 4),
       ('6d6d6d6d-0000-4000-8000-000000000002', $2, '6b6b6b6b-0000-4000-8000-000000000002',
        'f0f0f0f0-1000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
        0, '2027-03-01', 'ON_HAND', 4)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO mrp_suggestions (id, tenant_id, run_id, item_id, warehouse_id, suggestion_type,
                                  qty, uom_id, due_date, release_date, status, netting)
     VALUES
       ('6e6e6e6e-0000-4000-8000-000000000001', $1, '6b6b6b6b-0000-4000-8000-000000000001',
        'babababa-0000-4000-8000-000000000001', 'f0f0f0f0-1000-4000-8000-000000000001',
        'PURCHASE_ORDER', 6, 'b2b2b2b2-0000-4000-8000-000000000001',
        '2027-03-01', '2027-02-22', 'SUGGESTED', '{}'),
       ('6e6e6e6e-0000-4000-8000-000000000002', $2, '6b6b6b6b-0000-4000-8000-000000000002',
        'babababa-0000-4000-8000-000000000002', 'f0f0f0f0-1000-4000-8000-000000000002',
        'PURCHASE_ORDER', 6, 'b2b2b2b2-0000-4000-8000-000000000002',
        '2027-03-01', '2027-02-22', 'SUGGESTED', '{}')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO contract_mfg_orders (id, tenant_id, processor_partner_id, item_id, bom_id,
                                      warehouse_id, planned_qty, uom_id, status)
     VALUES
       ('6f6f6f6f-0000-4000-8000-000000000001', $1, 'b5b5b5b5-0000-4000-8000-000000000001',
        'babababa-0000-4000-8000-000000000001', '34343434-0000-4000-8000-000000000001',
        'f0f0f0f0-1000-4000-8000-000000000001', 10, 'b2b2b2b2-0000-4000-8000-000000000001', 'DRAFT'),
       ('6f6f6f6f-0000-4000-8000-000000000002', $2, 'b5b5b5b5-0000-4000-8000-000000000002',
        'babababa-0000-4000-8000-000000000002', '34343434-0000-4000-8000-000000000002',
        'f0f0f0f0-1000-4000-8000-000000000002', 10, 'b2b2b2b2-0000-4000-8000-000000000002', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO contract_mfg_moves (id, tenant_id, order_id, move_kind, item_id, qty)
     VALUES
       ('70707070-0000-4000-8000-000000000001', $1, '6f6f6f6f-0000-4000-8000-000000000001',
        'ISSUE_TO_PROCESSOR', 'babababa-0000-4000-8000-000000000001', 2),
       ('70707070-0000-4000-8000-000000000002', $2, '6f6f6f6f-0000-4000-8000-000000000002',
        'ISSUE_TO_PROCESSOR', 'babababa-0000-4000-8000-000000000002', 2)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-045 (CR-15 — HR Core; migrations 0080…0084): the HR operational
  // cluster — FKs at each tenant's OWN fixtures (the payroll employees
  // c0290291… pair; the intra-cluster shift/type/calendar chains).
  await superuser.query(
    `INSERT INTO shifts (id, tenant_id, code, name, start_time, end_time, grace_minutes, break_minutes, is_night)
     VALUES
       ('71717171-0000-4000-8000-000000000001', $1, 'ISO-SHIFT', 'Isolation shift', '08:00', '16:00', 10, 30, false),
       ('71717171-0000-4000-8000-000000000002', $2, 'ISO-SHIFT', 'Isolation shift', '08:00', '16:00', 10, 30, false)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO shift_rotations (id, tenant_id, employee_id, work_date, shift_id, source)
     VALUES
       ('72727272-0000-4000-8000-000000000001', $1, 'c0290291-0000-4000-8000-000000000001',
        '2027-03-01', '71717171-0000-4000-8000-000000000001', 'MANUAL'),
       ('72727272-0000-4000-8000-000000000002', $2, 'c0290291-0000-4000-8000-000000000002',
        '2027-03-01', '71717171-0000-4000-8000-000000000002', 'MANUAL')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO attendance_records (id, tenant_id, employee_id, work_date, check_in, check_out, source, shift_id, derived_status, worked_minutes)
     VALUES
       ('73737373-0000-4000-8000-000000000001', $1, 'c0290291-0000-4000-8000-000000000001',
        '2027-03-01', '2027-03-01 08:05:00+00', '2027-03-01 16:00:00+00', 'MANUAL',
        '71717171-0000-4000-8000-000000000001', 'PRESENT', 465),
       ('73737373-0000-4000-8000-000000000002', $2, 'c0290291-0000-4000-8000-000000000002',
        '2027-03-01', '2027-03-01 08:05:00+00', '2027-03-01 16:00:00+00', 'MANUAL',
        '71717171-0000-4000-8000-000000000002', 'PRESENT', 465)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO overtime_rules (id, tenant_id, code, name, tier, multiplier, pre_approval_required)
     VALUES
       ('74747474-0000-4000-8000-000000000001', $1, 'ISO-OT', 'Isolation overtime', 'WEEKDAY', 1.5, true),
       ('74747474-0000-4000-8000-000000000002', $2, 'ISO-OT', 'Isolation overtime', 'WEEKDAY', 1.5, true)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO overtime_entries (id, tenant_id, employee_id, work_date, hours, rule_id, status)
     VALUES
       ('75757575-0000-4000-8000-000000000001', $1, 'c0290291-0000-4000-8000-000000000001',
        '2027-03-01', 2, '74747474-0000-4000-8000-000000000001', 'PENDING'),
       ('75757575-0000-4000-8000-000000000002', $2, 'c0290291-0000-4000-8000-000000000002',
        '2027-03-01', 2, '74747474-0000-4000-8000-000000000002', 'PENDING')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO leave_types (id, tenant_id, code, name, paid, accrual_days_per_year)
     VALUES
       ('76767676-0000-4000-8000-000000000001', $1, 'ISO-LV', 'Isolation leave', true, 0),
       ('76767676-0000-4000-8000-000000000002', $2, 'ISO-LV', 'Isolation leave', true, 0)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO leave_balances (id, tenant_id, employee_id, leave_type_id, year, entitlement_days, used_days, carried_forward_days)
     VALUES
       ('77777777-0000-4000-8000-000000000001', $1, 'c0290291-0000-4000-8000-000000000001',
        '76767676-0000-4000-8000-000000000001', 2027, 0, 0, 0),
       ('77777777-0000-4000-8000-000000000002', $2, 'c0290291-0000-4000-8000-000000000002',
        '76767676-0000-4000-8000-000000000002', 2027, 0, 0, 0)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO leave_requests (id, tenant_id, employee_id, leave_type_id, start_date, end_date, days, status)
     VALUES
       ('78787878-0000-4000-8000-000000000001', $1, 'c0290291-0000-4000-8000-000000000001',
        '76767676-0000-4000-8000-000000000001', '2027-03-02', '2027-03-03', 2, 'PENDING'),
       ('78787878-0000-4000-8000-000000000002', $2, 'c0290291-0000-4000-8000-000000000002',
        '76767676-0000-4000-8000-000000000002', '2027-03-02', '2027-03-03', 2, 'PENDING')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO holiday_calendars (id, tenant_id, jurisdiction_code, name)
     VALUES
       ('79797979-0000-4000-8000-000000000001', $1, 'ISO', 'Isolation calendar'),
       ('79797979-0000-4000-8000-000000000002', $2, 'ISO', 'Isolation calendar')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO holidays (id, tenant_id, calendar_id, holiday_date, name)
     VALUES
       ('7a7a7a7a-0000-4000-8000-000000000001', $1, '79797979-0000-4000-8000-000000000001',
        '2027-03-05', 'Isolation day'),
       ('7a7a7a7a-0000-4000-8000-000000000002', $2, '79797979-0000-4000-8000-000000000002',
        '2027-03-05', 'Isolation day')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // PHASE-045 T-05 (migration 0087): the import log + the quarantine.
  await superuser.query(
    `INSERT INTO attendance_import_batches (id, tenant_id, file_name, file_sha256, file_size,
                                            row_count, imported_count, quarantine_count, mapping)
     VALUES
       ('7b7b7b7b-0000-4000-8000-000000000001', $1, 'iso-a.csv',
        repeat('a', 64), 10, 5, 4, 1, '{}'::jsonb),
       ('7b7b7b7b-0000-4000-8000-000000000002', $2, 'iso-b.csv',
        repeat('b', 64), 10, 5, 4, 1, '{}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO attendance_import_anomalies (id, tenant_id, batch_id, line_no, employee_code,
                                               reason, raw_line)
     VALUES
       ('7c7c7c7c-0000-4000-8000-000000000001', $1, '7b7b7b7b-0000-4000-8000-000000000001',
        3, 'ISO-UNKNOWN', 'INVALID_ROW', 'ISO-UNKNOWN,garbage,in'),
       ('7c7c7c7c-0000-4000-8000-000000000002', $2, '7b7b7b7b-0000-4000-8000-000000000002',
        3, 'ISO-UNKNOWN', 'INVALID_ROW', 'ISO-UNKNOWN,garbage,in')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-046 (CR-16, migrations 0089/0090): the statutory cluster —
  // the contribution profiles + the PIT brackets + the EOSB tiers + the
  // EOSB calculations (kind PERIOD_TRUE_UP, delta = entitlement −
  // provision per the CHECK).
  await superuser.query(
    `INSERT INTO statutory_contribution_profiles (id, tenant_id, jurisdiction_code, code, name,
                                                   employee_rate, employer_rate, applies_to,
                                                   effective_from, status)
     VALUES
       ('7d7d7d7d-0000-4000-8000-000000000001', $1, 'SA', 'ISO-GOSI', 'Isolation profile',
        5, 5, 'ALL', '2020-01-01', 'REQUIRES_VERIFICATION'),
       ('7d7d7d7d-0000-4000-8000-000000000002', $2, 'SA', 'ISO-GOSI', 'Isolation profile',
        5, 5, 'ALL', '2020-01-01', 'REQUIRES_VERIFICATION')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO payroll_tax_brackets (id, tenant_id, jurisdiction_code, code, floor, rate, sort,
                                        effective_from, status)
     VALUES
       ('7e7e7e7e-0000-4000-8000-000000000001', $1, 'SA', 'ISO-PIT', 0, 0, 1,
        '2020-01-01', 'REQUIRES_VERIFICATION'),
       ('7e7e7e7e-0000-4000-8000-000000000002', $2, 'SA', 'ISO-PIT', 0, 0, 1,
        '2020-01-01', 'REQUIRES_VERIFICATION')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO eosb_rules (id, tenant_id, jurisdiction_code, from_years, to_years, days_per_year,
                              effective_from, status)
     VALUES
       ('7f7f7f7f-0000-4000-8000-000000000001', $1, 'SA', 0, 5, 15,
        '2020-01-01', 'REQUIRES_VERIFICATION'),
       ('7f7f7f7f-0000-4000-8000-000000000002', $2, 'SA', 0, 5, 15,
        '2020-01-01', 'REQUIRES_VERIFICATION')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO eosb_calculations (id, tenant_id, employee_id, kind, service_years,
                                     tier_breakdown, wage_base_snapshot,
                                     entitlement_amount, provision_balance, delta,
                                     entry_date, status)
     VALUES
       ('80808080-0000-4000-8000-000000000001', $1, 'c0290291-0000-4000-8000-000000000001',
        'PERIOD_TRUE_UP', 3, '[]'::jsonb, '{}'::jsonb, 900, 600, 300, '2027-01-31', 'COMPUTED'),
       ('80808080-0000-4000-8000-000000000002', $2, 'c0290291-0000-4000-8000-000000000002',
        'PERIOD_TRUE_UP', 3, '[]'::jsonb, '{}'::jsonb, 900, 600, 300, '2027-01-31', 'COMPUTED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-047 (CR-17, migrations 0095–0097; the W-1 foundation wave):
  // the talent cluster — FOURTEEN tables, FK-ordered (cycles → reviews/
  // goals; vacancies → applicants → interviews; programs → enrollments;
  // org_units → positions; the employee-referencing registers). One row
  // per table per tenant, idempotent, FK-consistent at each tenant's OWN
  // fixtures (the employees c0290291-* rows, the 029 precedent).
  await superuser.query(
    `INSERT INTO performance_cycles (id, tenant_id, name, period_start, period_end, status)
     VALUES
       ('81818181-0000-4000-8000-000000000001', $1, 'ISO Cycle', '2026-01-01', '2026-12-31', 'DRAFT'),
       ('81818181-0000-4000-8000-000000000002', $2, 'ISO Cycle', '2026-01-01', '2026-12-31', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO performance_reviews (id, tenant_id, cycle_id, reviewer_employee_id,
                                        reviewee_employee_id, kind, status)
     VALUES
       ('82828282-0000-4000-8000-000000000001', $1, '81818181-0000-4000-8000-000000000001',
        'c0290291-0000-4000-8000-000000000001', 'c0290291-0000-4000-8000-000000000001', 'SELF', 'DRAFT'),
       ('82828282-0000-4000-8000-000000000002', $2, '81818181-0000-4000-8000-000000000002',
        'c0290291-0000-4000-8000-000000000002', 'c0290291-0000-4000-8000-000000000002', 'SELF', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO competencies (id, tenant_id, code, name, category)
     VALUES
       ('83838383-0000-4000-8000-000000000001', $1, 'ISO-COMP', 'Isolation competency', 'CORE'),
       ('83838383-0000-4000-8000-000000000002', $2, 'ISO-COMP', 'Isolation competency', 'CORE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO competency_levels (id, tenant_id, level, name, name_ar, descriptor, descriptor_ar)
     VALUES
       ('84848484-0000-4000-8000-000000000001', $1, 1, 'Beginner', 'مبتدئ',
        'Initial familiarity — structured guidance.', 'إلمام مبدئي — إرشاد منظم.'),
       ('84848484-0000-4000-8000-000000000002', $2, 1, 'Beginner', 'مبتدئ',
        'Initial familiarity — structured guidance.', 'إلمام مبدئي — إرشاد منظم.')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO goals (id, tenant_id, cycle_id, owner_employee_id, title, weight, status)
     VALUES
       ('85858585-0000-4000-8000-000000000001', $1, '81818181-0000-4000-8000-000000000001',
        'c0290291-0000-4000-8000-000000000001', 'ISO goal', 100, 'ACTIVE'),
       ('85858585-0000-4000-8000-000000000002', $2, '81818181-0000-4000-8000-000000000002',
        'c0290291-0000-4000-8000-000000000002', 'ISO goal', 100, 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO vacancies (id, tenant_id, code, title, headcount, status)
     VALUES
       ('86868686-0000-4000-8000-000000000001', $1, 'VAC-ISO', 'Isolation vacancy', 1, 'OPEN'),
       ('86868686-0000-4000-8000-000000000002', $2, 'VAC-ISO', 'Isolation vacancy', 1, 'OPEN')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO applicants (id, tenant_id, vacancy_id, full_name, stage)
     VALUES
       ('87878787-0000-4000-8000-000000000001', $1, '86868686-0000-4000-8000-000000000001',
        'Isolation Applicant', 'NEW'),
       ('87878787-0000-4000-8000-000000000002', $2, '86868686-0000-4000-8000-000000000002',
        'Isolation Applicant', 'NEW')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO interviews (id, tenant_id, applicant_id, round, panelist_employee_id,
                               scheduled_start, scheduled_end, mode)
     VALUES
       ('88888888-0000-4000-8000-000000000001', $1, '87878787-0000-4000-8000-000000000001',
        1, 'c0290291-0000-4000-8000-000000000001', '2026-06-01T09:00:00Z', '2026-06-01T10:00:00Z', 'ONSITE'),
       ('88888888-0000-4000-8000-000000000002', $2, '87878787-0000-4000-8000-000000000002',
        1, 'c0290291-0000-4000-8000-000000000002', '2026-06-01T09:00:00Z', '2026-06-01T10:00:00Z', 'ONSITE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO training_programs (id, tenant_id, code, name, kind, status)
     VALUES
       ('89898989-0000-4000-8000-000000000001', $1, 'TRN-ISO', 'Isolation program', 'INTERNAL', 'ACTIVE'),
       ('89898989-0000-4000-8000-000000000002', $2, 'TRN-ISO', 'Isolation program', 'INTERNAL', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO training_enrollments (id, tenant_id, program_id, employee_id, status)
     VALUES
       ('8a8a8a8a-0000-4000-8000-000000000001', $1, '89898989-0000-4000-8000-000000000001',
        'c0290291-0000-4000-8000-000000000001', 'ENROLLED'),
       ('8a8a8a8a-0000-4000-8000-000000000002', $2, '89898989-0000-4000-8000-000000000002',
        'c0290291-0000-4000-8000-000000000002', 'ENROLLED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO certifications (id, tenant_id, employee_id, name, issuer, issue_date)
     VALUES
       ('8b8b8b8b-0000-4000-8000-000000000001', $1, 'c0290291-0000-4000-8000-000000000001',
        'Isolation certification', 'ISO Issuer', '2026-01-01'),
       ('8b8b8b8b-0000-4000-8000-000000000002', $2, 'c0290291-0000-4000-8000-000000000002',
        'Isolation certification', 'ISO Issuer', '2026-01-01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO org_units (id, tenant_id, code, name, path, active)
     VALUES
       ('8c8c8c8c-0000-4000-8000-000000000001', $1, 'ORG-ISO', 'Isolation unit', 'ORG-ISO', true),
       ('8c8c8c8c-0000-4000-8000-000000000002', $2, 'ORG-ISO', 'Isolation unit', 'ORG-ISO', true)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO positions (id, tenant_id, code, title, org_unit_id, status)
     VALUES
       ('8d8d8d8d-0000-4000-8000-000000000001', $1, 'POS-ISO', 'Isolation position',
        '8c8c8c8c-0000-4000-8000-000000000001', 'ACTIVE'),
       ('8d8d8d8d-0000-4000-8000-000000000002', $2, 'POS-ISO', 'Isolation position',
        '8c8c8c8c-0000-4000-8000-000000000002', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO employee_documents (id, tenant_id, employee_id, kind)
     VALUES
       ('8e8e8e8e-0000-4000-8000-000000000001', $1, 'c0290291-0000-4000-8000-000000000001', 'CONTRACT'),
       ('8e8e8e8e-0000-4000-8000-000000000002', $2, 'c0290291-0000-4000-8000-000000000002', 'CONTRACT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // PHASE-047 (W-3, migration 0099): the sweep's registration rows.
  await superuser.query(
    `INSERT INTO hr_alert_jobs (id, tenant_id, job_kind, thresholds, is_active, note)
     VALUES
       ('8f8f8f8f-0000-4000-8000-000000000001', $1, 'EXPIRY_SWEEP', '[30,7,0]'::jsonb, true, 'iso fixture'),
       ('8f8f8f8f-0000-4000-8000-000000000002', $2, 'EXPIRY_SWEEP', '[30,7,0]'::jsonb, true, 'iso fixture')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-048 (CR-18, migrations 0100–0103; the W-8 foundation wave,
  // 2026-11-20): the projects cluster — ELEVEN tables, FK-ordered (wbs
  // tasks on the a1a1a1a1 projects rows → budgets → lines (task-bound) →
  // allocations (the c0290291 employees rows) → change orders → sub
  // agreements (the b5b5b5b5 partners rows) → sub certificates → the
  // retention ledger (BOTH kinds: the CUSTOMER row per project + the
  // SUBCONTRACTOR row per agreement — the two rows per tenant set the
  // expectedRowsFor override) → progress certificates → service visits
  // (the 98989898 service_orders rows) → ias23 capitalizations (the
  // budget lines). One row per table per tenant (retention: two),
  // idempotent, FK-consistent at each tenant's OWN fixtures.
  await superuser.query(
    `INSERT INTO project_wbs_tasks (id, tenant_id, project_id, wbs_code, name, is_milestone,
                                    start_date, end_date, weight, percent_complete)
     VALUES
       ('9b9b9b9b-0000-4000-8000-000000000001', $1, 'a1a1a1a1-0000-4000-8000-000000000001',
        '1', 'ISO Root Task', false, '2026-01-01', '2026-12-31', 100, 0),
       ('9b9b9b9b-0000-4000-8000-000000000002', $2, 'a1a1a1a1-0000-4000-8000-000000000002',
        '1', 'ISO Root Task', false, '2026-01-01', '2026-12-31', 100, 0)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO project_budgets (id, tenant_id, project_id, name, status)
     VALUES
       ('9c9c9c9c-0000-4000-8000-000000000001', $1, 'a1a1a1a1-0000-4000-8000-000000000001', 'ISO Budget', 'DRAFT'),
       ('9c9c9c9c-0000-4000-8000-000000000002', $2, 'a1a1a1a1-0000-4000-8000-000000000002', 'ISO Budget', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO project_budget_lines (id, tenant_id, budget_id, cost_type, wbs_task_id,
                                       period_start, period_end, planned_amount)
     VALUES
       ('9d9d9d9d-0000-4000-8000-000000000001', $1, '9c9c9c9c-0000-4000-8000-000000000001',
        'LABOR', '9b9b9b9b-0000-4000-8000-000000000001', '2026-01-01', '2026-12-31', 10000),
       ('9d9d9d9d-0000-4000-8000-000000000002', $2, '9c9c9c9c-0000-4000-8000-000000000002',
        'LABOR', '9b9b9b9b-0000-4000-8000-000000000002', '2026-01-01', '2026-12-31', 10000)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO project_resource_allocations (id, tenant_id, project_id, resource_kind,
                                               employee_id, start_date, end_date, allocation_percent)
     VALUES
       ('9e9e9e9e-0000-4000-8000-000000000001', $1, 'a1a1a1a1-0000-4000-8000-000000000001',
        'EMPLOYEE', 'c0290291-0000-4000-8000-000000000001', '2026-01-01', '2026-06-30', 50),
       ('9e9e9e9e-0000-4000-8000-000000000002', $2, 'a1a1a1a1-0000-4000-8000-000000000002',
        'EMPLOYEE', 'c0290291-0000-4000-8000-000000000002', '2026-01-01', '2026-06-30', 50)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO change_orders (id, tenant_id, project_id, co_no, title, price_delta, status)
     VALUES
       ('9f9f9f9f-0000-4000-8000-000000000001', $1, 'a1a1a1a1-0000-4000-8000-000000000001',
        'CO-1', 'ISO Change Order', 1000, 'DRAFT'),
       ('9f9f9f9f-0000-4000-8000-000000000002', $2, 'a1a1a1a1-0000-4000-8000-000000000002',
        'CO-1', 'ISO Change Order', 1000, 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO subcontractor_agreements (id, tenant_id, project_id, partner_id, agreement_no,
                                           title, agreement_value, currency_code, retention_percent, status)
     VALUES
       ('e6e6e6e6-0000-4000-8000-000000000001', $1, 'a1a1a1a1-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', 'SUB-1', 'ISO Sub Agreement', 50000, 'SAR', 10, 'DRAFT'),
       ('e6e6e6e6-0000-4000-8000-000000000002', $2, 'a1a1a1a1-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', 'SUB-1', 'ISO Sub Agreement', 50000, 'SAR', 10, 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO subcontractor_certificates (id, tenant_id, agreement_id, certificate_no,
                                             certificate_date, progress_percent, gross_value,
                                             retention_withheld, net_payable, status)
     VALUES
       ('e7e7e7e7-0000-4000-8000-000000000001', $1, 'e6e6e6e6-0000-4000-8000-000000000001',
        'SC-1', '2026-03-31', 50, 1000, 100, 900, 'DRAFT'),
       ('e7e7e7e7-0000-4000-8000-000000000002', $2, 'e6e6e6e6-0000-4000-8000-000000000002',
        'SC-1', '2026-03-31', 50, 1000, 100, 900, 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // The retention ledger: BOTH sides per tenant (the CUSTOMER row per
  // project — the contract's commercial register — and the SUBCONTRACTOR
  // row per agreement; the side law's CHECK shapes differ).
  await superuser.query(
    `INSERT INTO retention_accounts (id, tenant_id, project_id, kind, contract_value,
                                     currency_code, hold_percent, status)
     VALUES
       ('e8e8e8e8-0000-4000-8000-000000000001', $1, 'a1a1a1a1-0000-4000-8000-000000000001',
        'CUSTOMER', 100000, 'SAR', 5, 'ACTIVE'),
       ('e8e8e8e8-0000-4000-8000-000000000002', $2, 'a1a1a1a1-0000-4000-8000-000000000002',
        'CUSTOMER', 100000, 'SAR', 5, 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO retention_accounts (id, tenant_id, project_id, kind, subcontractor_agreement_id, status)
     VALUES
       ('e8e8e8e8-1000-4000-8000-000000000001', $1, 'a1a1a1a1-0000-4000-8000-000000000001',
        'SUBCONTRACTOR', 'e6e6e6e6-0000-4000-8000-000000000001', 'ACTIVE'),
       ('e8e8e8e8-1000-4000-8000-000000000002', $2, 'a1a1a1a1-0000-4000-8000-000000000002',
        'SUBCONTRACTOR', 'e6e6e6e6-0000-4000-8000-000000000002', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO progress_certificates (id, tenant_id, project_id, certificate_no, certificate_date,
                                        kind, cumulative_percent, gross_value, retention_amount,
                                        net_value, currency_code, status)
     VALUES
       ('e9e9e9e9-0000-4000-8000-000000000001', $1, 'a1a1a1a1-0000-4000-8000-000000000001',
        'PC-1', '2026-03-31', 'PROGRESS', 25, 25000, 1250, 23750, 'SAR', 'DRAFT'),
       ('e9e9e9e9-0000-4000-8000-000000000002', $2, 'a1a1a1a1-0000-4000-8000-000000000002',
        'PC-1', '2026-03-31', 'PROGRESS', 25, 25000, 1250, 23750, 'SAR', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO service_visits (id, tenant_id, service_order_id, scheduled_start, scheduled_end, status)
     VALUES
       ('eaeaeaea-0000-4000-8000-000000000001', $1, '98989898-0000-4000-8000-000000000001',
        '2026-06-01T09:00:00Z', '2026-06-01T11:00:00Z', 'NEW'),
       ('eaeaeaea-0000-4000-8000-000000000002', $2, '98989898-0000-4000-8000-000000000002',
        '2026-06-01T09:00:00Z', '2026-06-01T11:00:00Z', 'NEW')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO ias23_capitalizations (id, tenant_id, project_id, budget_line_id, window_start,
                                        window_end, expenditures_amount, capitalized_amount,
                                        expensed_amount, rate_snapshot, status)
     VALUES
       ('ebebebeb-0000-4000-8000-000000000001', $1, 'a1a1a1a1-0000-4000-8000-000000000001',
        '9d9d9d9d-0000-4000-8000-000000000001', '2026-01-01', '2026-03-31', 4000, 280, 3720, 0.07, 'DRAFT'),
       ('ebebebeb-0000-4000-8000-000000000002', $2, 'a1a1a1a1-0000-4000-8000-000000000002',
        '9d9d9d9d-0000-4000-8000-000000000002', '2026-01-01', '2026-03-31', 4000, 280, 3720, 0.07, 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // PHASE-049 (CR-19 — the CMMS cluster, migrations 0105–0107; the W-16
  // foundation wave, 2026-11-21): the fc-prefixed hex ids (fc0=plans,
  // fc1=plan tasks, fc2=work orders, fc3=meters, fc4=readings, fc5=spares,
  // fc6=tags, fc7=transfers — the fa-prefix precedent; the B row doubles
  // as the A4/A7 foreign probe target). The chain rides the EXISTING
  // fixtures: the assets (fa1a), the items (baba), the branches (abab).
  await superuser.query(
    `INSERT INTO maintenance_plans (id, tenant_id, asset_id, name, trigger_type,
                                    interval_days, next_due_date)
     VALUES
       ('fc0c0c0c-0000-4000-8000-000000000001', $1, 'fa1a1a1a-0000-4000-8000-000000000001',
        'ISO Monthly service', 'CALENDAR', 30, '2026-03-01'),
       ('fc0c0c0c-0000-4000-8000-000000000002', $2, 'fa1a1a1a-0000-4000-8000-000000000002',
        'ISO Monthly service', 'CALENDAR', 30, '2026-03-01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO maintenance_plan_tasks (id, tenant_id, plan_id, seq, title)
     VALUES
       ('fc1c1c1c-0000-4000-8000-000000000001', $1, 'fc0c0c0c-0000-4000-8000-000000000001',
        1, 'Inspect belts'),
       ('fc1c1c1c-0000-4000-8000-000000000002', $2, 'fc0c0c0c-0000-4000-8000-000000000002',
        1, 'Inspect belts')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO maintenance_work_orders (id, tenant_id, asset_id, order_no, problem, status)
     VALUES
       ('fc2c2c2c-0000-4000-8000-000000000001', $1, 'fa1a1a1a-0000-4000-8000-000000000001',
        'MO-ISO-1', 'Won''t start', 'REQUESTED'),
       ('fc2c2c2c-0000-4000-8000-000000000002', $2, 'fa1a1a1a-0000-4000-8000-000000000002',
        'MO-ISO-1', 'Won''t start', 'REQUESTED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO asset_meters (id, tenant_id, asset_id, name, type, unit)
     VALUES
       ('fc3c3c3c-0000-4000-8000-000000000001', $1, 'fa1a1a1a-0000-4000-8000-000000000001',
        'Engine hours', 'HOURS', 'h'),
       ('fc3c3c3c-0000-4000-8000-000000000002', $2, 'fa1a1a1a-0000-4000-8000-000000000002',
        'Engine hours', 'HOURS', 'h')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO asset_meter_readings (id, tenant_id, meter_id, value, effective_date, source)
     VALUES
       ('fc4c4c4c-0000-4000-8000-000000000001', $1, 'fc3c3c3c-0000-4000-8000-000000000001',
        100, '2026-02-01', 'MANUAL'),
       ('fc4c4c4c-0000-4000-8000-000000000002', $2, 'fc3c3c3c-0000-4000-8000-000000000002',
        100, '2026-02-01', 'MANUAL')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO asset_spares (id, tenant_id, asset_id, item_id, qty)
     VALUES
       ('fc5c5c5c-0000-4000-8000-000000000001', $1, 'fa1a1a1a-0000-4000-8000-000000000001',
        'babababa-0000-4000-8000-000000000001', 2),
       ('fc5c5c5c-0000-4000-8000-000000000002', $2, 'fa1a1a1a-0000-4000-8000-000000000002',
        'babababa-0000-4000-8000-000000000002', 2)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO asset_tags (id, tenant_id, asset_id, code)
     VALUES
       ('fc6c6c6c-0000-4000-8000-000000000001', $1, 'fa1a1a1a-0000-4000-8000-000000000001',
        'iso-signed-tag-code-0001-payload-0123456789abcdef'),
       ('fc6c6c6c-0000-4000-8000-000000000002', $2, 'fa1a1a1a-0000-4000-8000-000000000002',
        'iso-signed-tag-code-0001-payload-0123456789abcdef')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // The transfers' destination branch (ONE branch per tenant existed —
  // the ladder's from ≠ to law needs a second; the abababab-2000 pair).
  await superuser.query(
    `INSERT INTO branches (id, tenant_id, code, name, name_ar)
     VALUES
       ('abababab-2000-4000-8000-000000000001', $1, 'CMMS', 'Branch A CMMS', 'فرع أ للصيانة'),
       ('abababab-2000-4000-8000-000000000002', $2, 'CMMS', 'Branch B CMMS', 'فرع ب للصيانة')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO asset_transfers (id, tenant_id, asset_id, from_branch_id, to_branch_id,
                                 reason, status)
     VALUES
       ('fc7c7c7c-0000-4000-8000-000000000001', $1, 'fa1a1a1a-0000-4000-8000-000000000001',
        'abababab-0000-4000-8000-000000000001', 'abababab-2000-4000-8000-000000000001',
        'Relocation', 'DRAFT'),
       ('fc7c7c7c-0000-4000-8000-000000000002', $2, 'fa1a1a1a-0000-4000-8000-000000000002',
        'abababab-0000-4000-8000-000000000002', 'abababab-2000-4000-8000-000000000002',
        'Relocation', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // PHASE-049 (W-17, migration 0109 — the engine's two line tables; the
  // fc8/fc9 prefixes continue the fc family): a cost line per order (an
  // EXTERNAL leg — the supplier fixture partner b5b5b5b5) + a carried
  // step per order (the plan-task fixture fc1c1c1c — the source-task
  // RESTRICT reference).
  await superuser.query(
    `INSERT INTO maintenance_cost_lines (id, tenant_id, work_order_id, line_no, leg_type,
                                         partner_id, amount, description)
     VALUES
       ('fc8c8c8c-0000-4000-8000-000000000001', $1, 'fc2c2c2c-0000-4000-8000-000000000001',
        1, 'EXTERNAL', 'b5b5b5b5-0000-4000-8000-000000000001', 250, 'ISO calibration bill'),
       ('fc8c8c8c-0000-4000-8000-000000000002', $2, 'fc2c2c2c-0000-4000-8000-000000000002',
        1, 'EXTERNAL', 'b5b5b5b5-0000-4000-8000-000000000002', 250, 'ISO calibration bill')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO maintenance_work_order_steps (id, tenant_id, work_order_id, source_task_id,
                                               seq, title)
     VALUES
       ('fc9c9c9c-0000-4000-8000-000000000001', $1, 'fc2c2c2c-0000-4000-8000-000000000001',
        'fc1c1c1c-0000-4000-8000-000000000001', 1, 'Inspect belts'),
       ('fc9c9c9c-0000-4000-8000-000000000002', $2, 'fc2c2c2c-0000-4000-8000-000000000002',
        'fc1c1c1c-0000-4000-8000-000000000002', 1, 'Inspect belts')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-050 (CR-20 — QMS, migrations 0113–0116; the W-24 foundation
  // wave, 2026-11-22): the quality cluster's OWN rows per tenant — the fd
  // family continues the fc sequence. FK-chained to the standing fixtures:
  // items babababa · item_batches f2f2f2f2 · partners b5b5b5b5 · assets
  // fa1a1a1a (the NCR rides the PRODUCTION source — no inspection fixture
  // needed; the CAPA stands alone with ncr_id NULL).
  await superuser.query(
    `INSERT INTO quality_specifications (id, tenant_id, item_id, parameter, target_value, ucl, lcl)
     VALUES
       ('fd0d0d0d-0000-4000-8000-000000000001', $1, 'babababa-0000-4000-8000-000000000001',
        'Viscosity', 100, 110, 90),
       ('fd0d0d0d-0000-4000-8000-000000000002', $2, 'babababa-0000-4000-8000-000000000002',
        'Viscosity', 100, 110, 90)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO spc_measurements (id, tenant_id, spec_id, value, sampled_at, source, batch_id)
     VALUES
       ('fd1d1d1d-0000-4000-8000-000000000001', $1, 'fd0d0d0d-0000-4000-8000-000000000001',
        100, '2026-02-10T09:00:00Z', 'PRODUCTION', 'f2f2f2f2-0000-4000-8000-000000000001'),
       ('fd1d1d1d-0000-4000-8000-000000000002', $2, 'fd0d0d0d-0000-4000-8000-000000000002',
        100, '2026-02-10T09:00:00Z', 'PRODUCTION', 'f2f2f2f2-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO ncr_records (id, tenant_id, ncr_no, source, item_id, batch_id, problem, affected_qty, status)
     VALUES
       ('fd2d2d2d-0000-4000-8000-000000000001', $1, 'NCR-ISO-1', 'PRODUCTION',
        'babababa-0000-4000-8000-000000000001', 'f2f2f2f2-0000-4000-8000-000000000001',
        'Viscosity out of band', 5, 'OPEN'),
       ('fd2d2d2d-0000-4000-8000-000000000002', $2, 'NCR-ISO-1', 'PRODUCTION',
        'babababa-0000-4000-8000-000000000002', 'f2f2f2f2-0000-4000-8000-000000000002',
        'Viscosity out of band', 5, 'OPEN')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO capa_records (id, tenant_id, capa_no, title, status)
     VALUES
       ('fd3d3d3d-0000-4000-8000-000000000001', $1, 'CAPA-ISO-1', 'Viscosity drift containment', 'OPEN'),
       ('fd3d3d3d-0000-4000-8000-000000000002', $2, 'CAPA-ISO-1', 'Viscosity drift containment', 'OPEN')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO complaints (id, tenant_id, complaint_no, channel, customer_id, item_id, batch_id, subject, status)
     VALUES
       ('fd4d4d4d-0000-4000-8000-000000000001', $1, 'CMP-ISO-1', 'PHONE',
        'b5b5b5b5-0000-4000-8000-000000000001', 'babababa-0000-4000-8000-000000000001',
        'f2f2f2f2-0000-4000-8000-000000000001', 'Lumpy batch', 'NEW'),
       ('fd4d4d4d-0000-4000-8000-000000000002', $2, 'CMP-ISO-1', 'PHONE',
        'b5b5b5b5-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
        'f2f2f2f2-0000-4000-8000-000000000002', 'Lumpy batch', 'NEW')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO calibration_records (id, tenant_id, calibration_no, asset_id, standard_used,
                                      result, calibrated_at, due_date)
     VALUES
       ('fd5d5d5d-0000-4000-8000-000000000001', $1, 'CAL-ISO-1',
        'fa1a1a1a-0000-4000-8000-000000000001', 'ISO 17025 reference', 'PASS',
        '2026-01-15T09:00:00Z', '2027-01-15'),
       ('fd5d5d5d-0000-4000-8000-000000000002', $2, 'CAL-ISO-1',
        'fa1a1a1a-0000-4000-8000-000000000002', 'ISO 17025 reference', 'PASS',
        '2026-01-15T09:00:00Z', '2027-01-15')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO supplier_quality_scores (id, tenant_id, partner_id, period_start,
                                          on_time_deliveries, total_deliveries, score)
     VALUES
       ('fd6d6d6d-0000-4000-8000-000000000001', $1, 'b5b5b5b5-0000-4000-8000-000000000001',
        '2026-01-01', 10, 10, 95),
       ('fd6d6d6d-0000-4000-8000-000000000002', $2, 'b5b5b5b5-0000-4000-8000-000000000002',
        '2026-01-01', 10, 10, 95)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO coa_documents (id, tenant_id, doc_no, doc_type, item_id, batch_id, parameters, issued_at)
     VALUES
       ('fd7d7d7d-0000-4000-8000-000000000001', $1, 'COA-ISO-1', 'COA',
        'babababa-0000-4000-8000-000000000001', 'f2f2f2f2-0000-4000-8000-000000000001',
        '[{"parameter":"Viscosity","target":100,"ucl":110,"lcl":90,"measured":100,"within":true}]'::jsonb,
        '2026-02-11T10:00:00Z'),
       ('fd7d7d7d-0000-4000-8000-000000000002', $2, 'COA-ISO-1', 'COA',
        'babababa-0000-4000-8000-000000000002', 'f2f2f2f2-0000-4000-8000-000000000002',
        '[{"parameter":"Viscosity","target":100,"ucl":110,"lcl":90,"measured":100,"within":true}]'::jsonb,
        '2026-02-11T10:00:00Z')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO batch_quality_holds (id, tenant_id, batch_id, reason, status)
     VALUES
       ('fd8d8d8d-0000-4000-8000-000000000001', $1, 'f2f2f2f2-0000-4000-8000-000000000001',
        'Foreign matter suspected', 'ACTIVE'),
       ('fd8d8d8d-0000-4000-8000-000000000002', $2, 'f2f2f2f2-0000-4000-8000-000000000002',
        'Foreign matter suspected', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO recall_registry (id, tenant_id, recall_no, batch_id, reason, status)
     VALUES
       ('fd9d9d9d-0000-4000-8000-000000000001', $1, 'RCL-ISO-1',
        'f2f2f2f2-0000-4000-8000-000000000001', 'Precautionary drill', 'INITIATED'),
       ('fd9d9d9d-0000-4000-8000-000000000002', $2, 'RCL-ISO-1',
        'f2f2f2f2-0000-4000-8000-000000000002', 'Precautionary drill', 'INITIATED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO quality_management_reviews (id, tenant_id, review_no, title, held_at, indicator_pack)
     VALUES
       ('fdadadad-0000-4000-8000-000000000001', $1, 'QMR-ISO-1', 'Quarterly quality review',
        '2026-03-31T13:00:00Z', '{"ncr":{"open":1}}'::jsonb),
       ('fdadadad-0000-4000-8000-000000000002', $2, 'QMR-ISO-1', 'Quarterly quality review',
        '2026-03-31T13:00:00Z', '{"ncr":{"open":1}}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO hazard_registers (id, tenant_id, name, hazard, category, is_ccp, critical_limit)
     VALUES
       ('fdbdbdbd-0000-4000-8000-000000000001', $1, 'ISO Cold chain', 'Pathogen growth',
        'BIOLOGICAL', true, '≤ 4°C'),
       ('fdbdbdbd-0000-4000-8000-000000000002', $2, 'ISO Cold chain', 'Pathogen growth',
        'BIOLOGICAL', true, '≤ 4°C')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-051 (CR-21 — Foreign Trade & Logistics, migrations 0119–0122;
  // the W-33 foundation wave, 2026-11-24): the trade cluster's OWN rows
  // per tenant — the fe family continues the fd sequence. FK-chained to
  // the standing fixtures: warehouses f0f0f0f0 (WH1/WH2) · the LC chain
  // self-contained (amendments/documents/chained rows reference the
  // family's own LC/B-L/declaration rows).
  await superuser.query(
    `INSERT INTO letters_of_credit (id, tenant_id, lc_no, currency, amount, margin_amount,
                                    issuing_bank, beneficiary_name, applicant_name, expiry_date, status)
     VALUES
       ('fe1e1e1e-0000-4000-8000-000000000001', $1, 'LC-ISO-1', 'SAR', 50000, 5000,
        'Bank ISO', 'Overseas Seller SARL', 'ISO Trading Co', '2027-06-30', 'DRAFT'),
       ('fe1e1e1e-0000-4000-8000-000000000002', $2, 'LC-ISO-1', 'USD', 50000, 5000,
        'Bank ISO', 'Overseas Seller SARL', 'ISO Trading Co', '2027-06-30', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO lc_amendments (id, tenant_id, lc_id, amendment_no, change_type, summary)
     VALUES
       ('fe2e2e2e-0000-4000-8000-000000000001', $1, 'fe1e1e1e-0000-4000-8000-000000000001', 1, 'OTHER', 'Issuance terms agreed'),
       ('fe2e2e2e-0000-4000-8000-000000000002', $2, 'fe1e1e1e-0000-4000-8000-000000000002', 1, 'OTHER', 'Issuance terms agreed')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO lc_documents (id, tenant_id, lc_id, doc_type)
     VALUES
       ('fe3e3e3e-0000-4000-8000-000000000001', $1, 'fe1e1e1e-0000-4000-8000-000000000001', 'COMMERCIAL_INVOICE'),
       ('fe3e3e3e-0000-4000-8000-000000000002', $2, 'fe1e1e1e-0000-4000-8000-000000000002', 'COMMERCIAL_INVOICE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO documentary_collections (id, tenant_id, collection_no, terms_type, amount, currency, status)
     VALUES
       ('fe4e4e4e-0000-4000-8000-000000000001', $1, 'COL-ISO-1', 'D/P', 12000, 'SAR', 'OPEN'),
       ('fe4e4e4e-0000-4000-8000-000000000002', $2, 'COL-ISO-1', 'D/P', 12000, 'USD', 'OPEN')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO incoterms (id, tenant_id, code, name, name_ar, carriage_by_seller,
                            insurance_by_seller, export_clearance_by_seller,
                            import_clearance_by_seller, import_duty_by_seller, note)
     VALUES
       ('fe5e5e5e-0000-4000-8000-000000000001', $1, 'FOB', 'Free on Board', 'تسليم على متن السفينة',
        false, false, true, false, false, 'Fixture row (the 2020 seed rides 0122 §6)'),
       ('fe5e5e5e-0000-4000-8000-000000000002', $2, 'FOB', 'Free on Board', 'تسليم على متن السفينة',
        false, false, true, false, false, 'Fixture row (the 2020 seed rides 0122 §6)')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO bills_of_lading (id, tenant_id, bl_no, doc_type, carrier_name, port_of_loading,
                                  port_of_discharge, shipment_status)
     VALUES
       ('fe6e6e6e-0000-4000-8000-000000000001', $1, 'BL-ISO-1', 'SEA', 'ISO Carrier Lines',
        'Port Jeddah', 'Port Rotterdam', 'BOOKED'),
       ('fe6e6e6e-0000-4000-8000-000000000002', $2, 'BL-ISO-1', 'SEA', 'ISO Carrier Lines',
        'Port Jeddah', 'Port Rotterdam', 'BOOKED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO packing_lists (id, tenant_id, pl_no, bill_of_lading_id, lines)
     VALUES
       ('fe7e7e7e-0000-4000-8000-000000000001', $1, 'PL-ISO-1', 'fe6e6e6e-0000-4000-8000-000000000001',
        '[{"description":"Pallets of mixed goods","packages":40,"grossKg":8200,"netKg":8000}]'::jsonb),
       ('fe7e7e7e-0000-4000-8000-000000000002', $2, 'PL-ISO-1', 'fe6e6e6e-0000-4000-8000-000000000002',
        '[{"description":"Pallets of mixed goods","packages":40,"grossKg":8200,"netKg":8000}]'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO certificates_of_origin (id, tenant_id, certificate_no, cert_type, snapshot)
     VALUES
       ('fe8e8e8e-0000-4000-8000-000000000001', $1, 'CRT-ISO-1', 'ORIGIN',
        '{"exporter":"ISO Trading Co","consignee":"Overseas Buyer","originCountry":"SA","goods":[{"description":"Mixed goods"}]}'::jsonb),
       ('fe8e8e8e-0000-4000-8000-000000000002', $2, 'CRT-ISO-1', 'ORIGIN',
        '{"exporter":"ISO Trading Co","consignee":"Overseas Buyer","originCountry":"SA","goods":[{"description":"Mixed goods"}]}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO customs_declarations (id, tenant_id, declaration_no, declaration_type, customs_office,
                                       status, currency)
     VALUES
       ('fe9e9e9e-0000-4000-8000-000000000001', $1, 'DEC-ISO-1', 'IMPORT', 'Jeddah Customs', 'DRAFT', 'SAR'),
       ('fe9e9e9e-0000-4000-8000-000000000002', $2, 'DEC-ISO-1', 'IMPORT', 'Jeddah Customs', 'DRAFT', 'USD')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO customs_declaration_lines (id, tenant_id, declaration_id, line_no, hs_code, customs_value)
     VALUES
       ('feaeaeae-0000-4000-8000-000000000001', $1, 'fe9e9e9e-0000-4000-8000-000000000001', 1, '8471', 5000),
       ('feaeaeae-0000-4000-8000-000000000002', $2, 'fe9e9e9e-0000-4000-8000-000000000002', 1, '8471', 5000)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO hs_code_registry (id, tenant_id, hs_code, name, name_ar, note)
     VALUES
       ('febebebe-0000-4000-8000-000000000001', $1, '84', 'Machinery and mechanical appliances',
        'الآلات والأجهزة الميكانيكية', 'Fixture row (the starter set rides 0122 §6)'),
       ('febebebe-0000-4000-8000-000000000002', $2, '84', 'Machinery and mechanical appliances',
        'الآلات والأجهزة الميكانيكية', 'Fixture row (the starter set rides 0122 §6)')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO bonded_warehouse_moves (id, tenant_id, move_no, move_kind, from_warehouse_id,
                                         to_warehouse_id, status, lines)
     VALUES
       ('fececece-0000-4000-8000-000000000001', $1, 'BND-ISO-1', 'IN_BOND',
        'f0f0f0f0-1000-4000-8000-000000000001', 'f0f0f0f0-2000-4000-8000-000000000001', 'DRAFT', '[]'::jsonb),
       ('fececece-0000-4000-8000-000000000002', $2, 'BND-ISO-1', 'IN_BOND',
        'f0f0f0f0-1000-4000-8000-000000000002', 'f0f0f0f0-2000-4000-8000-000000000002', 'DRAFT', '[]'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO duty_drawback_claims (id, tenant_id, claim_no, claimed_amount, currency, status)
     VALUES
       ('fededede-0000-4000-8000-000000000001', $1, 'DRB-ISO-1', 1500, 'SAR', 'DRAFT'),
       ('fededede-0000-4000-8000-000000000002', $2, 'DRB-ISO-1', 1500, 'USD', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO shipment_tracking_events (id, tenant_id, bill_of_lading_id, milestone, event_at)
     VALUES
       ('feeeeeee-0000-4000-8000-000000000001', $1, 'fe6e6e6e-0000-4000-8000-000000000001',
        'BOOKED', '2026-11-24T08:00:00Z'),
       ('feeeeeee-0000-4000-8000-000000000002', $2, 'fe6e6e6e-0000-4000-8000-000000000002',
        'BOOKED', '2026-11-24T08:00:00Z')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-052 (W-43, 2026-11-27): the workflow cluster — SIX tables, one
  // FK-consistent fixture row per registered table per tenant (the
  // purchase_order exemplar surface; the instance/step ladder at its
  // PENDING floor; the delegation window ALL-scope; the escalation
  // REMINDER on the day axis).
  await superuser.query(
    `INSERT INTO workflow_definitions (id, tenant_id, name, name_ar, trigger_entity,
                                       trigger_event, active, conditions)
     VALUES
       ('ff1e1e1e-0000-4000-8000-000000000001', $1, 'PO approvals', 'موافقات أوامر الشراء',
        'purchase_order', 'PENDING_APPROVAL', true, '{"all":[]}'::jsonb),
       ('ff1e1e1e-0000-4000-8000-000000000002', $2, 'PO approvals', 'موافقات أوامر الشراء',
        'purchase_order', 'PENDING_APPROVAL', true, '{"all":[]}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO workflow_steps (id, tenant_id, definition_id, step_order, step_type,
                                 assignee_rule, assignee_value, name, name_ar)
     VALUES
       ('ff2e2e2e-0000-4000-8000-000000000001', $1, 'ff1e1e1e-0000-4000-8000-000000000001',
        1, 'APPROVAL', 'ROLE', 'owner', 'Manager approval', 'موافقة المدير'),
       ('ff2e2e2e-0000-4000-8000-000000000002', $2, 'ff1e1e1e-0000-4000-8000-000000000002',
        1, 'APPROVAL', 'ROLE', 'owner', 'Manager approval', 'موافقة المدير')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO workflow_instances (id, tenant_id, definition_id, trigger_entity,
                                     trigger_entity_id, definition_snapshot, current_step_order, status)
     VALUES
       ('ff3e3e3e-0000-4000-8000-000000000001', $1, 'ff1e1e1e-0000-4000-8000-000000000001',
        'purchase_order', 'ff3e3e3e-0000-4000-8000-00000000d001', '{}'::jsonb, 1, 'ACTIVE'),
       ('ff3e3e3e-0000-4000-8000-000000000002', $2, 'ff1e1e1e-0000-4000-8000-000000000002',
        'purchase_order', 'ff3e3e3e-0000-4000-8000-00000000d002', '{}'::jsonb, 1, 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO workflow_step_instances (id, tenant_id, instance_id, step_order, step_type,
                                           assignee_user_id, status)
     VALUES
       ('ff4e4e4e-0000-4000-8000-000000000001', $1, 'ff3e3e3e-0000-4000-8000-000000000001',
        1, 'APPROVAL', 'eeeeeeee-0000-4000-8000-000000000001', 'PENDING'),
       ('ff4e4e4e-0000-4000-8000-000000000002', $2, 'ff3e3e3e-0000-4000-8000-000000000002',
        1, 'APPROVAL', 'eeeeeeee-0000-4000-8000-000000000002', 'PENDING')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO delegations (id, tenant_id, from_user_id, to_user_id, scope_kind,
                              starts_at, ends_at)
     VALUES
       ('ff5e5e5e-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-000000000002',
        'ALL', '2026-11-27T08:00:00Z', '2026-11-28T08:00:00Z'),
       ('ff5e5e5e-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'eeeeeeee-0000-4000-8000-000000000001',
        'ALL', '2026-11-27T08:00:00Z', '2026-11-28T08:00:00Z')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO escalation_events (id, tenant_id, step_instance_id, kind, due_date, payload)
     VALUES
       ('ff6e6e6e-0000-4000-8000-000000000001', $1, 'ff4e4e4e-0000-4000-8000-000000000001',
        'REMINDER', '2026-11-27', '{}'::jsonb),
       ('ff6e6e6e-0000-4000-8000-000000000002', $2, 'ff4e4e4e-0000-4000-8000-000000000002',
        'REMINDER', '2026-11-27', '{}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-053 (W-52, 2026-11-30 — the owner's approval dispatch §1a): the
  // depth cluster — TWENTY-TWO tables, one FK-consistent fixture row per
  // registered table per tenant (the 0132–0141 shapes; parents ride the
  // standing fixtures: accounts b0b0b0b0 · fiscal_periods c2c2c2c2 ·
  // cost_centers c4c4c4c4 · partners b5b5b5b5 · cash_accounts d0d0d0d0 ·
  // employees c0290291 · purchase_orders 5c5c5c5c · sales_orders 73737373).
  await superuser.query(
    `INSERT INTO analytic_dimension_definitions (id, tenant_id, code, name, name_ar, kind, hot_slot, values)
     VALUES
       ('53000001-0000-4000-8000-000000000001', $1, 'department', 'Department', 'القسم', 'HOT', 'DEPARTMENT',
        '[{"code":"dept_a","name":"Main"}]'::jsonb),
       ('53000001-0000-4000-8000-000000000002', $2, 'department', 'Department', 'القسم', 'HOT', 'DEPARTMENT',
        '[{"code":"dept_b","name":"Main"}]'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO cost_center_hierarchies (id, tenant_id, ancestor_id, descendant_id, depth)
     VALUES
       ('53000002-0000-4000-8000-000000000001', $1, 'c4c4c4c4-0000-4000-8000-000000000001',
        'c4c4c4c4-0000-4000-8000-000000000001', 0),
       ('53000002-0000-4000-8000-000000000002', $2, 'c4c4c4c4-0000-4000-8000-000000000002',
        'c4c4c4c4-0000-4000-8000-000000000002', 0)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO fx_revaluation_runs (id, tenant_id, run_no, run_date, fiscal_period_id, status)
     VALUES
       ('53000003-0000-4000-8000-000000000001', $1, 'FXR-ISO-A', '2026-12-31',
        'c2c2c2c2-0000-4000-8000-000000000001', 'DRAFT'),
       ('53000003-0000-4000-8000-000000000002', $2, 'FXR-ISO-B', '2026-12-31',
        'c2c2c2c2-0000-4000-8000-000000000002', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO fx_revaluation_lines (id, tenant_id, run_id, account_id, currency_code,
                                       balance_base, rate, revalued_base, unrealized_base, unrealized_direction)
     VALUES
       ('53000004-0000-4000-8000-000000000001', $1, '53000003-0000-4000-8000-000000000001',
        'b0b0b0b0-0000-4000-8000-000000000001', 'USD', '3750.0000', '3.7500', '3800.0000',
        '50.0000', 'DEBIT'),
       ('53000004-0000-4000-8000-000000000002', $2, '53000003-0000-4000-8000-000000000002',
        'b0b0b0b0-0000-4000-8000-000000000002', 'USD', '3750.0000', '3.7500', '3800.0000',
        '50.0000', 'DEBIT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO fx_hedge_contracts (id, tenant_id, contract_no, currency_code, notional_amount,
                                     notional_base, rate, direction, start_date, maturity_date, status)
     VALUES
       ('53000005-0000-4000-8000-000000000001', $1, 'HEDGE-ISO-A', 'USD', '10000.0000',
        '37500.0000', '3.7500', 'LONG', '2026-06-01', '2027-06-01', 'ACTIVE'),
       ('53000005-0000-4000-8000-000000000002', $2, 'HEDGE-ISO-B', 'USD', '10000.0000',
        '37500.0000', '3.7500', 'LONG', '2026-06-01', '2027-06-01', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO partner_netting_documents (id, tenant_id, doc_no, partner_id, entry_date,
                                            fiscal_period_id, currency_code, status, ar_applied, ap_applied)
     VALUES
       ('53000006-0000-4000-8000-000000000001', $1, 'NET-ISO-A',
        'b5b5b5b5-0000-4000-8000-000000000001', '2026-12-15',
        'c2c2c2c2-0000-4000-8000-000000000001', 'SAR', 'DRAFT', '100.0000', '100.0000'),
       ('53000006-0000-4000-8000-000000000002', $2, 'NET-ISO-B',
        'b5b5b5b5-0000-4000-8000-000000000002', '2026-12-15',
        'c2c2c2c2-0000-4000-8000-000000000002', 'SAR', 'DRAFT', '100.0000', '100.0000')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO partner_netting_applications (id, tenant_id, netting_doc_id, side, source_type,
                                               source_id, applied_amount, applied_base, pair_key)
     VALUES
       ('53000007-0000-4000-8000-000000000001', $1, '53000006-0000-4000-8000-000000000001',
        'AR', 'sales_invoice', '53000007-0000-4000-8000-0000000000a1', '100.0000', '100.0000',
        '53000007-0000-4000-8000-0000000000f1'),
       ('53000007-0000-4000-8000-000000000002', $2, '53000006-0000-4000-8000-000000000002',
        'AR', 'sales_invoice', '53000007-0000-4000-8000-0000000000a2', '100.0000', '100.0000',
        '53000007-0000-4000-8000-0000000000f2')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO intercompany_vouchers (id, tenant_id, voucher_no, counterparty_tenant_id,
                                        correlation_key, entry_date, fiscal_period_id, currency_code,
                                        amount, amount_base, status)
     VALUES
       ('53000008-0000-4000-8000-000000000001', $1, 'IC-ISO-A', $2,
        '53000008-0000-4000-8000-0000000000c1', '2026-12-15',
        'c2c2c2c2-0000-4000-8000-000000000001', 'SAR', '1000.0000', '1000.0000', 'DRAFT'),
       ('53000008-0000-4000-8000-000000000002', $2, 'IC-ISO-B', $1,
        '53000008-0000-4000-8000-0000000000c2', '2026-12-15',
        'c2c2c2c2-0000-4000-8000-000000000002', 'SAR', '1000.0000', '1000.0000', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO intercompany_voucher_legs (id, tenant_id, correlation_key, voucher_id, role, side,
                                            amount, amount_base, direction, status)
     VALUES
       ('53000009-0000-4000-8000-000000000001', $1, '53000008-0000-4000-8000-0000000000c1',
        '53000008-0000-4000-8000-000000000001', 'ISSUER', 'IC_AP', '1000.0000', '1000.0000',
        'CREDIT', 'PENDING'),
       ('53000009-0000-4000-8000-000000000002', $2, '53000008-0000-4000-8000-0000000000c2',
        '53000008-0000-4000-8000-000000000002', 'ISSUER', 'IC_AP', '1000.0000', '1000.0000',
        'CREDIT', 'PENDING')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO bank_guarantees (id, tenant_id, guarantee_no, kind, beneficiary, issuer_bank,
                                  issue_date, expiry_date, currency_code, amount, margin_amount, status)
     VALUES
       ('5300000a-0000-4000-8000-000000000001', $1, 'BG-ISO-A', 'PERFORMANCE', 'Beneficiary A',
        'Bank A', '2026-01-01', '2027-01-01', 'SAR', '100000.0000', '10000.0000', 'ACTIVE'),
       ('5300000a-0000-4000-8000-000000000002', $2, 'BG-ISO-B', 'PERFORMANCE', 'Beneficiary B',
        'Bank B', '2026-01-01', '2027-01-01', 'SAR', '100000.0000', '10000.0000', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO vault_registers (id, tenant_id, code, name, name_ar, custodian_employee_id)
     VALUES
       ('5300000b-0000-4000-8000-000000000001', $1, 'V-ISO-A', 'Main safe A', 'الخزينة أ',
        'c0290291-0000-4000-8000-000000000001'),
       ('5300000b-0000-4000-8000-000000000002', $2, 'V-ISO-B', 'Main safe B', 'الخزينة ب',
        'c0290291-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO vault_transactions (id, tenant_id, vault_id, direction, amount, currency_code,
                                     base_amount, value_date, source_type, source_id)
     VALUES
       ('5300000c-0000-4000-8000-000000000001', $1, '5300000b-0000-4000-8000-000000000001',
        'IN', '5000.0000', 'SAR', '5000.0000', '2026-12-01', 'iso_fixture',
        '5300000c-0000-4000-8000-0000000000a1'),
       ('5300000c-0000-4000-8000-000000000002', $2, '5300000b-0000-4000-8000-000000000002',
        'IN', '5000.0000', 'SAR', '5000.0000', '2026-12-01', 'iso_fixture',
        '5300000c-0000-4000-8000-0000000000a2')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO custody_documents (id, tenant_id, doc_no, employee_id, custody_kind, issued_date,
                                    currency_code, amount, status)
     VALUES
       ('5300000d-0000-4000-8000-000000000001', $1, 'CUST-ISO-A',
        'c0290291-0000-4000-8000-000000000001', 'CUSTODY', '2026-12-01', 'SAR', '1000.0000', 'OPEN'),
       ('5300000d-0000-4000-8000-000000000002', $2, 'CUST-ISO-B',
        'c0290291-0000-4000-8000-000000000002', 'CUSTODY', '2026-12-01', 'SAR', '1000.0000', 'OPEN')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO cash_flow_forecasts (id, tenant_id, name, as_of, horizon_end, base_currency)
     VALUES
       ('5300000e-0000-4000-8000-000000000001', $1, 'ISO forecast A', '2026-12-01', '2027-03-31', 'SAR'),
       ('5300000e-0000-4000-8000-000000000002', $2, 'ISO forecast B', '2026-12-01', '2027-03-31', 'SAR')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO cash_flow_forecast_lines (id, tenant_id, forecast_id, bucket_date, source_kind,
                                           direction, amount, currency_code, base_amount)
     VALUES
       ('5300000f-0000-4000-8000-000000000001', $1, '5300000e-0000-4000-8000-000000000001',
        '2027-01-15', 'AR_AGING', 'INFLOW', '1000.0000', 'SAR', '1000.0000'),
       ('5300000f-0000-4000-8000-000000000002', $2, '5300000e-0000-4000-8000-000000000002',
        '2027-01-15', 'AR_AGING', 'INFLOW', '1000.0000', 'SAR', '1000.0000')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO split_payment_allocments (id, tenant_id, source_type, source_id, tender,
                                           cash_account_id, amount, currency_code, base_amount)
     VALUES
       ('53000010-0000-4000-8000-000000000001', $1, 'iso_fixture',
        '53000010-0000-4000-8000-0000000000a1', 'CARD',
        'd0d0d0d0-0000-4000-8000-000000000001', '100.0000', 'SAR', '100.0000'),
       ('53000010-0000-4000-8000-000000000002', $2, 'iso_fixture',
        '53000010-0000-4000-8000-0000000000a2', 'CARD',
        'd0d0d0d0-0000-4000-8000-000000000002', '100.0000', 'SAR', '100.0000')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO travel_requests (id, tenant_id, request_no, employee_id, destination, purpose,
                                  departure_date, return_date, status)
     VALUES
       ('53000011-0000-4000-8000-000000000001', $1, 'TR-ISO-A',
        'c0290291-0000-4000-8000-000000000001', 'Riyadh', 'ISO fixture visit',
        '2027-01-10', '2027-01-15', 'DRAFT'),
       ('53000011-0000-4000-8000-000000000002', $2, 'TR-ISO-B',
        'c0290291-0000-4000-8000-000000000002', 'Riyadh', 'ISO fixture visit',
        '2027-01-10', '2027-01-15', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO per_diem_policies (id, tenant_id, destination_country, grade, daily_rate,
                                    currency_code, effective_from, source_document)
     VALUES
       ('53000012-0000-4000-8000-000000000001', $1, 'SA', 'MANAGER', '500.0000', 'SAR',
        '2026-01-01', 'ISO fixture policy v1 §1'),
       ('53000012-0000-4000-8000-000000000002', $2, 'SA', 'MANAGER', '500.0000', 'SAR',
        '2026-01-01', 'ISO fixture policy v1 §1')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO mileage_rates (id, tenant_id, rate_per_km, currency_code, effective_from, source_document)
     VALUES
       ('53000013-0000-4000-8000-000000000001', $1, '1.7500', 'SAR', '2026-01-01', 'ISO fixture fleet §2'),
       ('53000013-0000-4000-8000-000000000002', $2, '1.7500', 'SAR', '2026-01-01', 'ISO fixture fleet §2')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO corporate_cards (id, tenant_id, card_no_masked, holder_employee_id, issuer_bank,
                                  limit_amount, currency_code, cash_account_id)
     VALUES
       ('53000014-0000-4000-8000-000000000001', $1, '****1111',
        'c0290291-0000-4000-8000-000000000001', 'Bank A', '50000.0000', 'SAR',
        'd0d0d0d0-0000-4000-8000-000000000001'),
       ('53000014-0000-4000-8000-000000000002', $2, '****2222',
        'c0290291-0000-4000-8000-000000000002', 'Bank B', '50000.0000', 'SAR',
        'd0d0d0d0-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO accounting_books (id, tenant_id, code, name, name_ar, is_default)
     VALUES
       ('53000015-0000-4000-8000-000000000001', $1, 'IFRS', 'IFRS (default base)',
        'الأساس الدولي (الافتراضي)', true),
       ('53000015-0000-4000-8000-000000000002', $2, 'IFRS', 'IFRS (default base)',
        'الأساس الدولي (الافتراضي)', true)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO ic_trade_links (id, tenant_id, correlation_key, side, counterparty_tenant_id,
                                 so_id, quantity, price, currency_code, status)
     VALUES
       ('53000016-0000-4000-8000-000000000001', $1, '53000016-0000-4000-8000-0000000000c1',
        'SELLING', $2, '73737373-0000-4000-8000-000000000001', '10.0000', '100.00000000',
        'SAR', 'PROPOSED'),
       ('53000016-0000-4000-8000-000000000002', $2, '53000016-0000-4000-8000-0000000000c2',
        'SELLING', $1, '73737373-0000-4000-8000-000000000002', '10.0000', '100.00000000',
        'SAR', 'PROPOSED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // PHASE-053 (W-61 — T-11, migration 0145): the employee-spend surfaces'
  // fixtures — the custody settlements (the 038 applications pattern
  // applied to employees) + the card-charge splits.
  await superuser.query(
    `INSERT INTO custody_settlements (id, tenant_id, custody_id, source_type, source_id, applied_amount)
     VALUES
       ('53000017-0000-4000-8000-000000000001', $1, '5300000d-0000-4000-8000-000000000001',
        'expense', 'd7d7d7d7-0000-4000-8000-000000000001', '500.0000'),
       ('53000017-0000-4000-8000-000000000002', $2, '5300000d-0000-4000-8000-000000000002',
        'expense', 'd7d7d7d7-0000-4000-8000-000000000002', '500.0000')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO card_charge_splits (id, tenant_id, statement_line_id, card_id, business_amount,
                                     personal_amount, currency_code, exchange_rate,
                                     business_base_amount, personal_base_amount, expense_claim_id)
     VALUES
       ('53000018-0000-4000-8000-000000000001', $1, 'dbdbdbdb-0000-4000-8000-000000000001',
        '53000014-0000-4000-8000-000000000001', '800.0000', '200.0000', 'SAR', '1',
        '800.0000', '200.0000', 'd7d7d7d7-0000-4000-8000-000000000001'),
       ('53000018-0000-4000-8000-000000000002', $2, 'dbdbdbdb-0000-4000-8000-000000000002',
        '53000014-0000-4000-8000-000000000002', '800.0000', '200.0000', 'SAR', '1',
        '800.0000', '200.0000', 'd7d7d7d7-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // PHASE-053 (W-62 — T-12, migration 0146): the closing checklist's
  // fixtures — the per-period close plan + its ordered item (the plan
  // rides the standing fiscal_periods fixture c2c2c2c2).
  await superuser.query(
    `INSERT INTO closing_checklists (id, tenant_id, fiscal_period_id, status)
     VALUES
       ('53000019-0000-4000-8000-000000000001', $1, 'c2c2c2c2-0000-4000-8000-000000000001',
        'OPEN'),
       ('53000019-0000-4000-8000-000000000002', $2, 'c2c2c2c2-0000-4000-8000-000000000002',
        'OPEN')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO closing_checklist_items (id, tenant_id, checklist_id, position, item_kind,
                                           recon_kind, title, is_blocking, status)
     VALUES
       ('5300001a-0000-4000-8000-000000000001', $1,
        '53000019-0000-4000-8000-000000000001', 1, 'RECONCILIATION', 'AR',
        'ISO fixture AR reconciliation', true, 'PENDING'),
       ('5300001a-0000-4000-8000-000000000002', $2,
        '53000019-0000-4000-8000-000000000002', 1, 'RECONCILIATION', 'AR',
        'ISO fixture AR reconciliation', true, 'PENDING')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // PHASE-054 (W-67, migrations 0147–0151): the tax & corporate compliance
  // fixtures — the fourteen family tables (period refs the standing
  // fiscal_periods fixture c2c2c2c2, account refs b0b0b0b0, partner refs
  // b5b5b5b5, item refs babababa, asset refs fa1a1a1a — the composite FKs
  // stay satisfied inside each tenant's own substrate; the 054-marked id
  // block 5400000N × tenant 1/2, the 053 precedent's own shape).
  await superuser.query(
    `INSERT INTO tax_provision_runs
       (id, tenant_id, run_no, fiscal_period_id, jurisdiction, rate, rate_source,
        computed_base, provision_amount, status)
     VALUES
       ('54000001-0000-4000-8000-000000000001', $1, 'TPR-2026-ISO-1',
        'c2c2c2c2-0000-4000-8000-000000000001', 'SA', 20.0000, 'ISO fixture rate source', 100, 20, 'COMPUTED'),
       ('54000001-0000-4000-8000-000000000002', $2, 'TPR-2026-ISO-2',
        'c2c2c2c2-0000-4000-8000-000000000002', 'SA', 20.0000, 'ISO fixture rate source', 100, 20, 'COMPUTED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO tax_provision_lines
       (id, tenant_id, run_id, line_no, component, account_id, amount)
     VALUES
       ('54000002-0000-4000-8000-000000000001', $1,
        '54000001-0000-4000-8000-000000000001', 1, 'REVENUE',
        'b0b0b0b0-0000-4000-8000-000000000001', 100),
       ('54000002-0000-4000-8000-000000000002', $2,
        '54000001-0000-4000-8000-000000000002', 1, 'REVENUE',
        'b0b0b0b0-0000-4000-8000-000000000002', 100)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO tax_declarations
       (id, tenant_id, declaration_no, tax_kind, jurisdiction, fiscal_period_id,
        base_amount, adjustments_amount, final_base_amount, status)
     VALUES
       ('54000003-0000-4000-8000-000000000001', $1, 'ZKT-2026-ISO-1', 'ZAKAT', 'SA',
        'c2c2c2c2-0000-4000-8000-000000000001', 80, 0, 80, 'DRAFT'),
       ('54000003-0000-4000-8000-000000000002', $2, 'ZKT-2026-ISO-2', 'ZAKAT', 'SA',
        'c2c2c2c2-0000-4000-8000-000000000002', 80, 0, 80, 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO withholding_tax_rules
       (id, tenant_id, rule_no, jurisdiction, nature, partner_id, rate, effective_from,
        account_id, status)
     VALUES
       ('54000004-0000-4000-8000-000000000001', $1, 'WHT-ISO-1', 'SA', 'SERVICES', NULL, 5,
        '2026-01-01', 'b0b0b0b0-0000-4000-8000-000000000001', 'ACTIVE'),
       ('54000004-0000-4000-8000-000000000002', $2, 'WHT-ISO-2', 'SA', 'SERVICES', NULL, 5,
        '2026-01-01', 'b0b0b0b0-0000-4000-8000-000000000002', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO withholding_certificates
       (id, tenant_id, certificate_no, rule_id, partner_id, source_type, source_id,
        certificate_date, currency_code, amount_deducted, status)
     VALUES
       ('54000005-0000-4000-8000-000000000001', $1, 'WHTC-2026-ISO-1',
        '54000004-0000-4000-8000-000000000001', 'b5b5b5b5-0000-4000-8000-000000000001',
        'supplier_invoice', '54000005-0000-4000-8000-0000000000a1', '2026-08-10', 'SAR', 5, 'ISSUED'),
       ('54000005-0000-4000-8000-000000000002', $2, 'WHTC-2026-ISO-2',
        '54000004-0000-4000-8000-000000000002', 'b5b5b5b5-0000-4000-8000-000000000002',
        'supplier_invoice', '54000005-0000-4000-8000-0000000000a2', '2026-08-10', 'SAR', 5, 'ISSUED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO excise_positions
       (id, tenant_id, position_no, item_id, jurisdiction, rate, effective_from, status)
     VALUES
       ('54000006-0000-4000-8000-000000000001', $1, 'EXC-2026-ISO-1',
        'babababa-0000-4000-8000-000000000001', 'SA', 50, '2026-01-01', 'ACTIVE'),
       ('54000006-0000-4000-8000-000000000002', $2, 'EXC-2026-ISO-2',
        'babababa-0000-4000-8000-000000000002', 'SA', 50, '2026-01-01', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO stamp_duty_registers
       (id, tenant_id, register_no, document_kind, jurisdiction, rate, effective_from, status)
     VALUES
       ('54000007-0000-4000-8000-000000000001', $1, 'STP-2026-ISO-1', 'CONTRACT', 'SA', 0.4,
        '2026-01-01', 'ACTIVE'),
       ('54000007-0000-4000-8000-000000000002', $2, 'STP-2026-ISO-2', 'CONTRACT', 'SA', 0.4,
        '2026-01-01', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO tax_calendar
       (id, tenant_id, code, jurisdiction, tax_kind, obligation_kind, title, title_ar,
        due_day, months_after_period_end, reminder_lead_days, status)
     VALUES
       ('54000008-0000-4000-8000-000000000001', $1, 'CAL-ISO-1', 'SA', 'VAT', 'RETURN',
        'ISO VAT return', 'إقرار الفصل', 15, 1, 30, 'ACTIVE'),
       ('54000008-0000-4000-8000-000000000002', $2, 'CAL-ISO-2', 'SA', 'VAT', 'RETURN',
        'ISO VAT return', 'إقرار الفصل', 15, 1, 30, 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO tax_obligations
       (id, tenant_id, calendar_id, fiscal_period_id, period_label, due_date, status)
     VALUES
       ('54000009-0000-4000-8000-000000000001', $1,
        '54000008-0000-4000-8000-000000000001', 'c2c2c2c2-0000-4000-8000-000000000001',
        '2026-08', '2026-09-15', 'PENDING'),
       ('54000009-0000-4000-8000-000000000002', $2,
        '54000008-0000-4000-8000-000000000002', 'c2c2c2c2-0000-4000-8000-000000000002',
        '2026-08', '2026-09-15', 'PENDING')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO zatca_certificates
       (id, tenant_id, serial_no, environment, not_before, not_after, certificate_pem,
        secret_key_ref, status)
     VALUES
       ('5400000a-0000-4000-8000-000000000001', $1, 'ZC-ISO-1', 'SIMULATION',
        '2026-01-01T00:00:00Z', '2027-01-01T00:00:00Z',
        '-----BEGIN CERTIFICATE-----ISO-----END CERTIFICATE-----', 'secrets://iso/zc/1', 'ENROLLING'),
       ('5400000a-0000-4000-8000-000000000002', $2, 'ZC-ISO-2', 'SIMULATION',
        '2026-01-01T00:00:00Z', '2027-01-01T00:00:00Z',
        '-----BEGIN CERTIFICATE-----ISO-----END CERTIFICATE-----', 'secrets://iso/zc/2', 'ENROLLING')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO zatca_submissions
       (id, tenant_id, submission_no, source_type, source_id, invoice_no, certificate_id,
        invoice_counter, ubl_digest, ubl_artifact_uri, status)
     VALUES
       ('5400000b-0000-4000-8000-000000000001', $1, 'ZSUB-ISO-1', 'sales_invoice',
        '5400000b-0000-4000-8000-0000000000a1', 'ISO-INV-1',
        '5400000a-0000-4000-8000-000000000001', 1,
        'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 's3://iso/zsub/1',
        'SUBMITTED'),
       ('5400000b-0000-4000-8000-000000000002', $2, 'ZSUB-ISO-2', 'sales_invoice',
        '5400000b-0000-4000-8000-0000000000a2', 'ISO-INV-2',
        '5400000a-0000-4000-8000-000000000002', 1,
        'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', 's3://iso/zsub/2',
        'SUBMITTED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO eta_submissions
       (id, tenant_id, submission_no, source_type, source_id, invoice_no, document_digest,
        document_artifact_uri, status)
     VALUES
       ('5400000c-0000-4000-8000-000000000001', $1, 'ESUB-ISO-1', 'sales_invoice',
        '5400000c-0000-4000-8000-0000000000a1', 'ISO-INV-1',
        'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc', 's3://iso/esub/1',
        'SUBMITTED'),
       ('5400000c-0000-4000-8000-000000000002', $2, 'ESUB-ISO-2', 'sales_invoice',
        '5400000c-0000-4000-8000-0000000000a2', 'ISO-INV-2',
        'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd', 's3://iso/esub/2',
        'SUBMITTED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO asset_impairments
       (id, tenant_id, impairment_no, asset_id, fiscal_period_id, carrying_amount,
        recoverable_amount, impairment_amount, currency_code, status)
     VALUES
       ('5400000d-0000-4000-8000-000000000001', $1, 'AIM-2026-ISO-1',
        'fa1a1a1a-0000-4000-8000-000000000001', 'c2c2c2c2-0000-4000-8000-000000000001',
        5000, 3000, 2000, 'SAR', 'DRAFT'),
       ('5400000d-0000-4000-8000-000000000002', $2, 'AIM-2026-ISO-2',
        'fa1a1a1a-0000-4000-8000-000000000002', 'c2c2c2c2-0000-4000-8000-000000000002',
        5000, 3000, 2000, 'SAR', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO equity_share_movements
       (id, tenant_id, movement_no, movement_date, movement_kind, quantity, consideration,
        currency_code, source_ref)
     VALUES
       ('5400000e-0000-4000-8000-000000000001', $1, 'EQM-2026-ISO-1', '2026-06-16', 'ISSUE',
        300, 30000, 'SAR', 'ISO fixture share evidence 2026-06-16'),
       ('5400000e-0000-4000-8000-000000000002', $2, 'EQM-2026-ISO-2', '2026-06-16', 'ISSUE',
        300, 30000, 'SAR', 'ISO fixture share evidence 2026-06-16')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-055 (W-95, dated 2026-12-06 — the full-sweep catch, the 054
  // W-81 identity-isolation-lag class): the public API & webhooks
  // family's FIVE tables (migrations 0156/0157 + the 0164 audit axis)
  // — the W-82 registry widening updated tables.registry.ts but NOT
  // this suite's OWN_ROW/seedFixtures/MISMATCHED_INSERT triple; the
  // full sweep exists to catch exactly this. The 5500000N id block,
  // the 053/054 precedent's own shape (the composite FK refs point at
  // each tenant's own key/endpoint fixtures so the FKs resolve inside
  // each tenant's substrate; the sealed-secret triple carries
  // base64url-shaped literals, never a plain secret).
  await superuser.query(
    `INSERT INTO api_keys
       (id, tenant_id, key_no, key_prefix, key_hash, name, scopes, rate_limit_tier, status)
     VALUES
       ('55000001-0000-4000-8000-000000000001', $1, 'AK-ISO-1', 'erp_isokey',
        'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        'ISO fixture key', ARRAY['partners.view'], 'BUSINESS', 'ACTIVE'),
       ('55000001-0000-4000-8000-000000000002', $2, 'AK-ISO-2', 'erp_isokey',
        'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
        'ISO fixture key', ARRAY['partners.view'], 'BUSINESS', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO api_ip_allowlists
       (id, tenant_id, api_key_id, ip_address, description)
     VALUES
       ('55000002-0000-4000-8000-000000000001', $1,
        '55000001-0000-4000-8000-000000000001', '203.0.113.10', 'ISO fixture allowlist A'),
       ('55000002-0000-4000-8000-000000000002', $2,
        '55000001-0000-4000-8000-000000000002', '203.0.113.11', 'ISO fixture allowlist B')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO api_usage_counters
       (id, tenant_id, api_key_id, window_start, window_seconds, call_count)
     VALUES
       ('55000003-0000-4000-8000-000000000001', $1,
        '55000001-0000-4000-8000-000000000001', '2026-12-06T00:00:00Z', 60, 1),
       ('55000003-0000-4000-8000-000000000002', $2,
        '55000001-0000-4000-8000-000000000002', '2026-12-06T00:00:00Z', 60, 1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO webhook_endpoints
       (id, tenant_id, endpoint_no, url, event_types,
        secret_ciphertext, secret_iv, secret_tag, status)
     VALUES
       ('55000004-0000-4000-8000-000000000001', $1, 'WH-ISO-1',
        'https://iso.example.test/hook', ARRAY['workflow.instance.completed'],
        'aXNvZml4dHVyZWNpcGhlcnRleHRhMTIzNDU2Nzg5',
        'aXNvZml4dHVyZWNpcGhlcnRpdg',
        'aXNvZml4dHVyZWNpcGhlcnR0YWcxMg', 'ACTIVE'),
       ('55000004-0000-4000-8000-000000000002', $2, 'WH-ISO-2',
        'https://iso.example.test/hook', ARRAY['workflow.instance.completed'],
        'aXNvZml4dHVyZWNpcGhlcnRleHRiMTIzNDU2Nzg5',
        'aXNvZml4dHVyZWNpcGhlcnRpdmIxMg',
        'aXNvZml4dHVyZWNpcGhlcnR0YWcyMDE', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO webhook_deliveries
       (id, tenant_id, endpoint_id, seq, event_type, entity_type, entity_id,
        payload, attempts, status)
     VALUES
       ('55000005-0000-4000-8000-000000000001', $1,
        '55000004-0000-4000-8000-000000000001', 1, 'invoice.created', 'invoice',
        'b5b5b5b5-0000-4000-8000-000000000001', '{}', 0, 'PENDING'),
       ('55000005-0000-4000-8000-000000000002', $2,
        '55000004-0000-4000-8000-000000000002', 1, 'invoice.created', 'invoice',
        'b5b5b5b5-0000-4000-8000-000000000002', '{}', 0, 'PENDING')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-056 (W-97, dated 2026-12-06 — the 055 W-95 catch's own lesson
  // honored: the registry widening and the attack suite travel in the SAME
  // increment, never a lag): the payments & commerce family's SEVEN tables
  // (migrations 0165–0168). The 5600000N id block, the 053/054/055
  // precedent's own shape (the composite FK refs point at each tenant's
  // own invoice/connection/shipment fixtures so the FKs resolve inside
  // each tenant's substrate; the sealed-token triples carry
  // base64url-shaped literals, never a plain credential).
  await superuser.query(
    `INSERT INTO payment_links
       (id, tenant_id, link_no, invoice_id, provider_id, provider_ref, url,
        link_token, amount, currency_code, status, expires_at)
     VALUES
       ('56000001-0000-4000-8000-000000000001', $1, 'PL-2026-000001',
        '77777777-0000-4000-8000-000000000001', 'moyasar', 'pay_iso_1',
        'https://checkout.example.test/iso-1',
        'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1111',
        250.0000, 'SAR', 'ISSUED', '2027-06-01T00:00:00Z'),
       ('56000001-0000-4000-8000-000000000002', $2, 'PL-2026-000002',
        '77777777-0000-4000-8000-000000000002', 'moyasar', 'pay_iso_2',
        'https://checkout.example.test/iso-2',
        'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb2222',
        250.0000, 'SAR', 'ISSUED', '2027-06-01T00:00:00Z')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO payment_provider_events
       (id, tenant_id, provider_id, provider_event_id, link_id, event_type,
        payload, signature_valid, status)
     VALUES
       ('56000002-0000-4000-8000-000000000001', $1, 'moyasar', 'evt_iso_1',
        '56000001-0000-4000-8000-000000000001', 'payment.succeeded',
        '{}', true, 'RECEIVED'),
       ('56000002-0000-4000-8000-000000000002', $2, 'moyasar', 'evt_iso_2',
        '56000001-0000-4000-8000-000000000002', 'payment.succeeded',
        '{}', true, 'RECEIVED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO commerce_channel_connections
       (id, tenant_id, connection_no, platform, store_name,
        access_token_ciphertext, access_token_iv, access_token_tag, status)
     VALUES
       ('56000003-0000-4000-8000-000000000001', $1, 'CC-2026-000001', 'salla',
        'ISO Store A',
        'aXNvZml4dHVyZWNpcGhlcnRleHRhMQ', 'aXNvZml4dHVyZWNpcGhlcnRpdg',
        'aXNvZml4dHVyZWNpcGhlcnR0YWcx', 'CONNECTED'),
       ('56000003-0000-4000-8000-000000000002', $2, 'CC-2026-000002', 'salla',
        'ISO Store B',
        'aXNvZml4dHVyZWNpcGhlcnRleHRhMg', 'aXNvZml4dHVyZWNpcGhlcnRpdi',
        'aXNvZml4dHVyZWNpcGhlcnR0YWcy', 'CONNECTED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO store_order_staging
       (id, tenant_id, connection_id, channel_order_id, order_date,
        currency_code, total_amount, customer_name, raw, match_status,
        idempotency_key)
     VALUES
       ('56000004-0000-4000-8000-000000000001', $1,
        '56000003-0000-4000-8000-000000000001', 'ord-iso-1',
        '2027-02-10T10:00:00Z', 'SAR', 120.0000, 'ISO Customer A', '{}',
        'PENDING', 'batch-iso-1'),
       ('56000004-0000-4000-8000-000000000002', $2,
        '56000003-0000-4000-8000-000000000002', 'ord-iso-2',
        '2027-02-10T10:00:00Z', 'SAR', 120.0000, 'ISO Customer B', '{}',
        'PENDING', 'batch-iso-2')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO carrier_shipments
       (id, tenant_id, shipment_no, carrier, invoice_id, rate_quote,
        rate_amount, rate_currency, service_name, weight_grams,
        destination_country, status)
     VALUES
       ('56000005-0000-4000-8000-000000000001', $1, 'CS-2026-000001', 'aramex',
        '77777777-0000-4000-8000-000000000001', '{}',
        45.0000, 'SAR', 'ISO-STANDARD', 1500, 'SA', 'QUOTED'),
       ('56000005-0000-4000-8000-000000000002', $2, 'CS-2026-000002', 'aramex',
        '77777777-0000-4000-8000-000000000002', '{}',
        45.0000, 'SAR', 'ISO-STANDARD', 1500, 'SA', 'QUOTED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO carrier_shipment_events
       (id, tenant_id, shipment_id, milestone, occurred_at, raw)
     VALUES
       ('56000006-0000-4000-8000-000000000001', $1,
        '56000005-0000-4000-8000-000000000001', 'picked_up',
        '2027-02-11T09:00:00Z', '{}'),
       ('56000006-0000-4000-8000-000000000002', $2,
        '56000005-0000-4000-8000-000000000002', 'picked_up',
        '2027-02-11T09:00:00Z', '{}')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO bank_feed_imports
       (id, tenant_id, import_no, source, cash_account_id, period_start,
        period_end, file_name, file_hash, format, status)
     VALUES
       ('56000007-0000-4000-8000-000000000001', $1, 'BF-2026-000001',
        'generic-aggregator', 'd1d1d1d1-0000-4000-8000-000000000001',
        '2027-01-01', '2027-01-31', 'feed-iso-a.csv',
        'c' || repeat('1', 63), 'generic-csv', 'FETCHING'),
       ('56000007-0000-4000-8000-000000000002', $2, 'BF-2026-000002',
        'generic-aggregator', 'd1d1d1d1-0000-4000-8000-000000000002',
        '2027-01-01', '2027-01-31', 'feed-iso-b.csv',
        'd' || repeat('2', 63), 'generic-csv', 'FETCHING')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );


  // PHASE-057 (W-117, dated 2026-12-07 — the 056 W-97 lesson honored: the
  // registry widening and the attack suite travel in the SAME increment):
  // the BI & Analytics family's EIGHT tables (migrations 0176-0178). The
  // 5700000N id block, the 053/054/055/056 precedent's own shape (the
  // composite FK refs point at each tenant's own definition/kpi fixtures
  // so the FKs resolve inside each tenant's substrate; the share tokens
  // carry sha256-hex literals, never a plaintext token).
  await superuser.query(
    `INSERT INTO report_definitions
       (id, tenant_id, definition_no, name, dataset_id, picks, chart_type)
     VALUES
       ('57000001-0000-4000-8000-000000000001', $1, 'RD-2026-000001',
        'ISO Sales Monthly', 'sales', '{}', 'table'),
       ('57000001-0000-4000-8000-000000000002', $2, 'RD-2026-000002',
        'ISO Sales Monthly', 'sales', '{}', 'table')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO report_views
       (id, tenant_id, user_id, surface_key, name, filters, shared)
     VALUES
       ('57000002-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'sales.invoices',
        'ISO View A', '{}', false),
       ('57000002-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'sales.invoices',
        'ISO View B', '{}', true)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO report_shares
       (id, tenant_id, share_no, definition_id, token_hash, expires_at)
     VALUES
       ('57000003-0000-4000-8000-000000000001', $1, 'RS-2026-000001',
        '57000001-0000-4000-8000-000000000001',
        'aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111',
        '2027-06-01T00:00:00Z'),
       ('57000003-0000-4000-8000-000000000002', $2, 'RS-2026-000002',
        '57000001-0000-4000-8000-000000000002',
        'bbbb2222bbbb2222bbbb2222bbbb2222bbbb2222bbbb2222bbbb2222bbbb2222',
        '2027-06-01T00:00:00Z')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO dashboard_layouts
       (id, tenant_id, name, owner_user_id, widgets)
     VALUES
       ('57000004-0000-4000-8000-000000000001', $1, 'ISO Dashboard A',
        'eeeeeeee-0000-4000-8000-000000000001', '[]'),
       ('57000004-0000-4000-8000-000000000002', $2, 'ISO Dashboard B',
        'eeeeeeee-0000-4000-8000-000000000002', '[]')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO report_schedules
       (id, tenant_id, schedule_no, name, definition_id, cron_expr, channels,
        next_run_at)
     VALUES
       ('57000005-0000-4000-8000-000000000001', $1, 'SC-2026-000001',
        'ISO Weekly A', '57000001-0000-4000-8000-000000000001',
        '0 7 * * 1', ARRAY['EMAIL'], '2027-06-07T07:00:00Z'),
       ('57000005-0000-4000-8000-000000000002', $2, 'SC-2026-000002',
        'ISO Weekly B', '57000001-0000-4000-8000-000000000002',
        '0 7 * * 1', ARRAY['EMAIL'], '2027-06-07T07:00:00Z')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO report_alerts
       (id, tenant_id, alert_no, name, dataset_id, measure_id, operator,
        threshold, channels)
     VALUES
       ('57000006-0000-4000-8000-000000000001', $1, 'RA-2026-000001',
        'ISO Alert A', 'sales', 'net_total', 'gt', 10000, ARRAY['IN_APP']),
       ('57000006-0000-4000-8000-000000000002', $2, 'RA-2026-000002',
        'ISO Alert B', 'sales', 'net_total', 'gt', 10000, ARRAY['IN_APP'])
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO kpi_definitions
       (id, tenant_id, kpi_no, key, name, dataset_id, measure_id,
        window_from_filter, window_to_filter, period_grain)
     VALUES
       ('57000007-0000-4000-8000-000000000001', $1, 'KPI-2026-000001',
        'iso.sales.net', 'ISO Sales Net', 'sales', 'net_total',
        'date_from', 'date_to', 'MONTH'),
       ('57000007-0000-4000-8000-000000000002', $2, 'KPI-2026-000002',
        'iso.sales.net', 'ISO Sales Net', 'sales', 'net_total',
        'date_from', 'date_to', 'MONTH')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO kpi_snapshots
       (id, tenant_id, kpi_id, period_start, period_end, value, status,
        computed_at)
     VALUES
       ('57000008-0000-4000-8000-000000000001', $1,
        '57000007-0000-4000-8000-000000000001', '2026-11-01', '2026-11-30',
        5000.0000, 'OK', '2026-12-01T01:00:00Z'),
       ('57000008-0000-4000-8000-000000000002', $2,
        '57000007-0000-4000-8000-000000000002', '2026-11-01', '2026-11-30',
        6000.0000, 'OK', '2026-12-01T01:00:00Z')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-058 (W-133, dated 2026-12-08 — the 056 W-97/057 W-117 lesson
  // honored: the registry widening and the attack suite travel in the SAME
  // increment): the Enterprise Identity & Governance family's SEVENTEEN
  // tables (migrations 0182-0186). The 5800000N id block; the composite FK
  // refs point at each tenant's own fixtures (the user axis at the platform
  // users eeeeeeee… pair, the partner-contact axis at the b6b6b6b6… pair,
  // the fraud cases at each tenant's own rule fixture, the signature
  // events at each tenant's own request fixture).
  await superuser.query(
    `INSERT INTO sso_configurations
       (id, tenant_id, config_no, name, protocol, status, saml_metadata,
        verified_domains)
     VALUES
       ('58000001-0000-4000-8000-000000000001', $1, 'SSO-2026-000001',
        'ISO SAML A', 'SAML', 'VERIFIED', '<EntityDescriptor xmlns="urn:oasis:names:tc:SAML:2.0:metadata"></EntityDescriptor>',
        ARRAY['iso-a.test']),
       ('58000001-0000-4000-8000-000000000002', $2, 'SSO-2026-000002',
        'ISO SAML B', 'SAML', 'VERIFIED', '<EntityDescriptor xmlns="urn:oasis:names:tc:SAML:2.0:metadata"></EntityDescriptor>',
        ARRAY['iso-b.test'])
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO ldap_configurations
       (id, tenant_id, config_no, name, host, bind_dn,
        bind_credentials_envelope, search_base, status)
     VALUES
       ('58000002-0000-4000-8000-000000000001', $1, 'LDAP-2026-000001',
        'ISO LDAP A', 'ldap.iso-a.test', 'cn=iso,dc=iso-a,dc=test',
        '{"kty":"oct","k":"aXNvLWE="}', 'dc=iso-a,dc=test', 'VERIFIED'),
       ('58000002-0000-4000-8000-000000000002', $2, 'LDAP-2026-000002',
        'ISO LDAP B', 'ldap.iso-b.test', 'cn=iso,dc=iso-b,dc=test',
        '{"kty":"oct","k":"aXNvLWI="}', 'dc=iso-b,dc=test', 'VERIFIED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO scim_tokens
       (id, tenant_id, name, token_hash, token_prefix)
     VALUES
       ('58000003-0000-4000-8000-000000000001', $1, 'ISO SCIM A',
        'e' || repeat('a', 63), 'scimisoa'),
       ('58000003-0000-4000-8000-000000000002', $2, 'ISO SCIM B',
        'f' || repeat('b', 63), 'scimisob')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO user_passkeys
       (id, tenant_id, user_id, credential_id, public_key, nickname)
     VALUES
       ('58000004-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'iso-passkey-a',
        'AQ8IaXNvLXBhc3NrZXk=', 'ISO Passkey A'),
       ('58000004-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'iso-passkey-b',
        'AQ8IaXNvLXBhc3NrZXk=', 'ISO Passkey B')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO data_subject_requests
       (id, tenant_id, request_no, subject_type, subject_ref,
        request_type, status, identity_verified, due_at)
     VALUES
       ('58000005-0000-4000-8000-000000000001', $1, 'DSR-2026-000001',
        'PARTNER_CONTACT', 'b6b6b6b6-0000-4000-8000-000000000001',
        'ACCESS', 'VERIFIED', true, '2027-01-07T00:00:00Z'),
       ('58000005-0000-4000-8000-000000000002', $2, 'DSR-2026-000002',
        'PARTNER_CONTACT', 'b6b6b6b6-0000-4000-8000-000000000002',
        'ACCESS', 'VERIFIED', true, '2027-01-07T00:00:00Z')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO consent_records
       (id, tenant_id, partner_contact_id, purpose, channel, granted_at)
     VALUES
       ('58000006-0000-4000-8000-000000000001', $1,
        'b6b6b6b6-0000-4000-8000-000000000001', 'marketing', 'EMAIL',
        '2026-11-01T00:00:00Z'),
       ('58000006-0000-4000-8000-000000000002', $2,
        'b6b6b6b6-0000-4000-8000-000000000002', 'marketing', 'EMAIL',
        '2026-11-01T00:00:00Z')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO retention_policies
       (id, tenant_id, policy_no, entity_class, period_months, action)
     VALUES
       ('58000007-0000-4000-8000-000000000001', $1, 'RP-2026-000001',
        'non_journal_log', 24, 'ANONYMIZE'),
       ('58000007-0000-4000-8000-000000000002', $2, 'RP-2026-000002',
        'non_journal_log', 24, 'ANONYMIZE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO internal_audit_programs
       (id, tenant_id, record_no, kind, title, period_start, period_end,
        program_status)
     VALUES
       ('58000008-0000-4000-8000-000000000001', $1, 'IA-2026-000001',
        'PROGRAM', 'ISO Audit Program A', '2026-01-01', '2026-12-31',
        'ACTIVE'),
       ('58000008-0000-4000-8000-000000000002', $2, 'IA-2026-000002',
        'PROGRAM', 'ISO Audit Program B', '2026-01-01', '2026-12-31',
        'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO risk_registers
       (id, tenant_id, risk_no, category, title, likelihood, impact,
        next_review_at)
     VALUES
       ('58000009-0000-4000-8000-000000000001', $1, 'RK-2026-000001',
        'financial', 'ISO Risk A', 2, 3, '2027-03-01'),
       ('58000009-0000-4000-8000-000000000002', $2, 'RK-2026-000002',
        'financial', 'ISO Risk B', 2, 3, '2027-03-01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO fraud_rules
       (id, tenant_id, rule_no, name, kind, target, params)
     VALUES
       ('58000010-0000-4000-8000-000000000001', $1, 'FR-2026-000001',
        'ISO GL Threshold A', 'THRESHOLD', 'GL',
        '{"metric":"journal_line_count","op":"gt","value":1000}'),
       ('58000010-0000-4000-8000-000000000002', $2, 'FR-2026-000002',
        'ISO GL Threshold B', 'THRESHOLD', 'GL',
        '{"metric":"journal_line_count","op":"gt","value":1000}')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO fraud_cases
       (id, tenant_id, case_no, rule_id, subject_type, subject_ref, summary)
     VALUES
       ('58000011-0000-4000-8000-000000000001', $1, 'FC-2026-000001',
        '58000010-0000-4000-8000-000000000001', 'USER',
        'eeeeeeee-0000-4000-8000-000000000001', 'ISO Case A'),
       ('58000011-0000-4000-8000-000000000002', $2, 'FC-2026-000002',
        '58000010-0000-4000-8000-000000000002', 'USER',
        'eeeeeeee-0000-4000-8000-000000000002', 'ISO Case B')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO sod_rules
       (id, tenant_id, rule_no, name, role_a, role_b, severity)
     VALUES
       ('58000012-0000-4000-8000-000000000001', $1, 'SD-2026-000001',
        'ISO SoD A', 'accountant', 'cashier', 'BLOCKING'),
       ('58000012-0000-4000-8000-000000000002', $2, 'SD-2026-000002',
        'ISO SoD B', 'accountant', 'cashier', 'BLOCKING')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO signature_requests
       (id, tenant_id, request_no, doc_type, doc_ref, document_hash,
        signer_type, signer_user_id, signer_name, status)
     VALUES
       ('58000013-0000-4000-8000-000000000001', $1, 'SG-2026-000001',
        'DOCUMENT', '58000008-0000-4000-8000-000000000001',
        'a' || repeat('1', 63), 'USER',
        'eeeeeeee-0000-4000-8000-000000000001', 'ISO Signer A', 'SENT'),
       ('58000013-0000-4000-8000-000000000002', $2, 'SG-2026-000002',
        'DOCUMENT', '58000008-0000-4000-8000-000000000002',
        'b' || repeat('2', 63), 'USER',
        'eeeeeeee-0000-4000-8000-000000000002', 'ISO Signer B', 'SENT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO signature_events
       (id, tenant_id, request_id, event_kind)
     VALUES
       ('58000014-0000-4000-8000-000000000001', $1,
        '58000013-0000-4000-8000-000000000001', 'SENT'),
       ('58000014-0000-4000-8000-000000000002', $2,
        '58000013-0000-4000-8000-000000000002', 'SENT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO signing_authority_rules
       (id, tenant_id, rule_no, role_key, document_type, amount_ceiling,
        effective_from)
     VALUES
       ('58000015-0000-4000-8000-000000000001', $1, 'SA-2026-000001',
        'owner', 'sales_invoice', 250000.0000, '2026-01-01'),
       ('58000015-0000-4000-8000-000000000002', $2, 'SA-2026-000002',
        'owner', 'sales_invoice', 250000.0000, '2026-01-01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO board_resolutions
       (id, tenant_id, resolution_no, meeting_date, title, resolution_text,
        effective_date)
     VALUES
       ('58000016-0000-4000-8000-000000000001', $1, 'BRV-2026-000001',
        '2026-06-01', 'ISO Resolution A', 'Resolved: the ISO test.',
        '2026-06-01'),
       ('58000016-0000-4000-8000-000000000002', $2, 'BRV-2026-000002',
        '2026-06-01', 'ISO Resolution B', 'Resolved: the ISO test.',
        '2026-06-01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO contract_obligations
       (id, tenant_id, obligation_no, contract_family, contract_ref,
        counterparty_ref, duty, due_rule, next_due_at)
     VALUES
       ('58000017-0000-4000-8000-000000000001', $1, 'CO-2026-000001',
        'SERVICE', '58000008-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001',
        'ISO Obligation A', '{"kind":"ONE_OFF","due":"2027-03-01"}',
        '2027-03-01'),
       ('58000017-0000-4000-8000-000000000002', $2, 'CO-2026-000002',
        'SERVICE', '58000008-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002',
        'ISO Obligation B', '{"kind":"ONE_OFF","due":"2027-03-01"}',
        '2027-03-01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-059 fixtures (W-153 — migrations 0192/0194, same increment as the
  // registry widening): one row per registered table per tenant (the 59
  // id block); the tenant_quotas row is ONE per tenant by the strict
  // unique; the finops row rides the tenant axis (the NULL-tenant
  // platform-shared lines are platform-scope-only and stay OUT of the
  // tenant fixture counts — the platform-isolation spec attacks them).
  await superuser.query(
    `INSERT INTO tenant_backup_jobs
       (id, tenant_id, job_no, kind, status, is_drill, completed_at,
        artifact_uri, checksum_sha256, duration_ms)
     VALUES
       ('59000001-0000-4000-8000-000000000001', $1, 'BK-2026-000001',
        'FULL', 'COMPLETED', true, '2026-12-09T10:00:00Z',
        's3://erp-test-files/iso/bk-a', 'a' || repeat('1', 63), 500),
       ('59000001-0000-4000-8000-000000000002', $2, 'BK-2026-000002',
        'FULL', 'COMPLETED', true, '2026-12-09T10:00:00Z',
        's3://erp-test-files/iso/bk-b', 'b' || repeat('2', 63), 500)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO tenant_export_jobs
       (id, tenant_id, job_no, format, status, completed_at,
        artifact_uri, checksum_sha256)
     VALUES
       ('59000002-0000-4000-8000-000000000001', $1, 'EXP-2026-000001',
        'BOTH', 'COMPLETED', '2026-12-09T10:05:00Z',
        's3://erp-test-files/iso/exp-a', 'c' || repeat('3', 63)),
       ('59000002-0000-4000-8000-000000000002', $2, 'EXP-2026-000002',
        'BOTH', 'COMPLETED', '2026-12-09T10:05:00Z',
        's3://erp-test-files/iso/exp-b', 'd' || repeat('4', 63))
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO tenant_quotas
       (id, tenant_id, usage_window_start)
     VALUES
       ('59000003-0000-4000-8000-000000000001', $1, '2026-12-01'),
       ('59000003-0000-4000-8000-000000000002', $2, '2026-12-01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO archival_jobs
       (id, tenant_id, job_no, entity_class, retention_years, cutoff_date,
        status, completed_at, artifact_uri, rows_archived)
     VALUES
       ('59000004-0000-4000-8000-000000000001', $1, 'ARC-2026-000001',
        'non_journal_log', 3, '2023-01-01', 'COMPLETED',
        '2026-12-09T11:00:00Z', 's3://erp-test-files/iso/arc-a', 10),
       ('59000004-0000-4000-8000-000000000002', $2, 'ARC-2026-000002',
        'non_journal_log', 3, '2023-01-01', 'COMPLETED',
        '2026-12-09T11:00:00Z', 's3://erp-test-files/iso/arc-b', 10)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO finops_cost_records
       (id, tenant_id, billing_period, service, cost_amount, source)
     VALUES
       ('59000005-0000-4000-8000-000000000001', $1, '2026-12', 'compute',
        123.4500, 'iso-csv'),
       ('59000005-0000-4000-8000-000000000002', $2, '2026-12', 'compute',
        123.4500, 'iso-csv')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  // PHASE-059 (W-170, dated 2026-12-11 — THE W-168 MISSED-TRIPLE
  // COMPLETION, the honest catch of this wave's own full sweep): the
  // 0200 tenant_ip_allowlists registry row landed at W-168 "in the same
  // increment" by its own comment — but THIS seed, the OWN_ROW pair,
  // and the MISMATCHED_INSERT arm never shipped with it, so the
  // A1–A10 generated suite crashed at collect (OWN_ROW[table]!
  // undefined) and the smoke chunk's matrix collapsed to 19 tests.
  // The 056 W-97/057 W-117/058 W-133 lesson the W-168 comment itself
  // cites — honored HERE, one wave late, disclosed at the claim site:
  // the exact-literal IPs ride the 203.0.113/8 TEST-NET-1 block (the
  // 0200 CHECK's own shape; the (tenant_id, ip_address) unique holds —
  // one fresh literal per tenant).
  await superuser.query(
    `INSERT INTO tenant_ip_allowlists
       (id, tenant_id, ip_address, description)
     VALUES
       ('59000006-0000-4000-8000-000000000001', $1, '203.0.113.20',
        'ISO fixture session-plane A'),
       ('59000006-0000-4000-8000-000000000002', $2, '203.0.113.21',
        'ISO fixture session-plane B')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-060 (W-174, dated 2026-12-12 — same increment as the registry
  // widening, the 059 W-170 missed-triple lesson honored FROM THE FIRST
  // INCREMENT this time): the Sales & CRM Depth family's SEVENTEEN
  // tables' own rows (the 6000000N id block). The FK-bearing seeds ride
  // the standing fixture rows (partners b5b5b5b5 · items babababa ·
  // price lists b4b4b4b4 · sales orders 73737373 · order lines
  // 74747474) + the family's own intra-block targets (the opportunity
  // → its tenant's stage · the members/costs → their campaign · the
  // assignment → its territory · the accrual → its agreement).
  await superuser.query(
    `INSERT INTO sales_pipeline_stages
       (id, tenant_id, name, position, kind, probability_default)
     VALUES
       ('60000001-0000-4000-8000-000000000001', $1, 'ISO Stage A', 10, 'OPEN', 10),
       ('60000001-0000-4000-8000-000000000002', $2, 'ISO Stage B', 10, 'OPEN', 10)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO opportunities
       (id, tenant_id, title, stage_id, value, currency_code)
     VALUES
       ('60000002-0000-4000-8000-000000000001', $1, 'ISO Opportunity A',
        '60000001-0000-4000-8000-000000000001', 1000, 'SAR'),
       ('60000002-0000-4000-8000-000000000002', $2, 'ISO Opportunity B',
        '60000001-0000-4000-8000-000000000002', 1000, 'SAR')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO campaigns
       (id, tenant_id, name, status, starts_on, ends_on)
     VALUES
       ('60000003-0000-4000-8000-000000000001', $1, 'ISO Campaign A', 'ACTIVE',
        '2026-12-01', '2026-12-31'),
       ('60000003-0000-4000-8000-000000000002', $2, 'ISO Campaign B', 'ACTIVE',
        '2026-12-01', '2026-12-31')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO campaign_members
       (id, tenant_id, campaign_id, member_type, partner_id)
     VALUES
       ('60000004-0000-4000-8000-000000000001', $1,
        '60000003-0000-4000-8000-000000000001', 'PARTNER',
        'b5b5b5b5-0000-4000-8000-000000000001'),
       ('60000004-0000-4000-8000-000000000002', $2,
        '60000003-0000-4000-8000-000000000002', 'PARTNER',
        'b5b5b5b5-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO campaign_costs
       (id, tenant_id, campaign_id, incurred_on, amount, currency_code)
     VALUES
       ('60000005-0000-4000-8000-000000000001', $1,
        '60000003-0000-4000-8000-000000000001', '2026-12-02', 100, 'SAR'),
       ('60000005-0000-4000-8000-000000000002', $2,
        '60000003-0000-4000-8000-000000000002', '2026-12-02', 100, 'SAR')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO sales_targets
       (id, tenant_id, target_kind, team_label, period_year, amount, currency_code)
     VALUES
       ('60000006-0000-4000-8000-000000000001', $1, 'TEAM', 'ISO Team A', 2027, 50000, 'SAR'),
       ('60000006-0000-4000-8000-000000000002', $2, 'TEAM', 'ISO Team B', 2027, 50000, 'SAR')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO territories
       (id, tenant_id, code, name)
     VALUES
       ('60000007-0000-4000-8000-000000000001', $1, 'ISO-TERR-A', 'ISO Territory A'),
       ('60000007-0000-4000-8000-000000000002', $2, 'ISO-TERR-B', 'ISO Territory B')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO territory_assignments
       (id, tenant_id, territory_id, partner_id, valid_from)
     VALUES
       ('60000008-0000-4000-8000-000000000001', $1,
        '60000007-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', '2026-12-01'),
       ('60000008-0000-4000-8000-000000000002', $2,
        '60000007-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', '2026-12-01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO sales_forecasts
       (id, tenant_id, period_year, period_month, weighted_value, baseline_value,
        opportunity_count)
     VALUES
       ('60000009-0000-4000-8000-000000000001', $1, 2027, 1, 100, 0, 1),
       ('60000009-0000-4000-8000-000000000002', $2, 2027, 1, 100, 0, 1)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO price_agreements
       (id, tenant_id, agreement_no, partner_id, item_id, unit_price, currency_code,
        valid_from)
     VALUES
       ('60000010-0000-4000-8000-000000000001', $1, 'ISO-PA-A',
        'b5b5b5b5-0000-4000-8000-000000000001', 'babababa-0000-4000-8000-000000000001',
        9.5, 'SAR', '2026-12-01'),
       ('60000010-0000-4000-8000-000000000002', $2, 'ISO-PA-B',
        'b5b5b5b5-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
        9.5, 'SAR', '2026-12-01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO price_list_rules
       (id, tenant_id, price_list_id, rule_kind, margin_percent, position)
     VALUES
       ('60000011-0000-4000-8000-000000000001', $1,
        'b4b4b4b4-0000-4000-8000-000000000001', 'COST_PLUS_MARGIN', 20, 0),
       ('60000011-0000-4000-8000-000000000002', $2,
        'b4b4b4b4-0000-4000-8000-000000000002', 'COST_PLUS_MARGIN', 20, 0)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO sales_channels
       (id, tenant_id, code, name)
     VALUES
       ('60000012-0000-4000-8000-000000000001', $1, 'ISO-CH-A', 'ISO Channel A'),
       ('60000012-0000-4000-8000-000000000002', $2, 'ISO-CH-B', 'ISO Channel B')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO rebate_agreements
       (id, tenant_id, agreement_no, partner_id, item_id, status, starts_on, ends_on,
        scale)
     VALUES
       ('60000013-0000-4000-8000-000000000001', $1, 'ISO-RBA-A',
        'b5b5b5b5-0000-4000-8000-000000000001', 'babababa-0000-4000-8000-000000000001',
        'ACTIVE', '2026-01-01', '2026-12-31', '[{"min_qty": 10, "rate_percent": 2}]'),
       ('60000013-0000-4000-8000-000000000002', $2, 'ISO-RBA-B',
        'b5b5b5b5-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
        'ACTIVE', '2026-01-01', '2026-12-31', '[{"min_qty": 10, "rate_percent": 2}]')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO rebate_accruals
       (id, tenant_id, agreement_id, period_year, period_month, qualifying_amount,
        tier_rate, accrual_amount, currency_code)
     VALUES
       ('60000014-0000-4000-8000-000000000001', $1,
        '60000013-0000-4000-8000-000000000001', 2026, 12, 1000, 2, 20, 'SAR'),
       ('60000014-0000-4000-8000-000000000002', $2,
        '60000013-0000-4000-8000-000000000002', 2026, 12, 1000, 2, 20, 'SAR')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO drop_ship_links
       (id, tenant_id, order_id, order_line_id, status, quantity)
     VALUES
       ('60000015-0000-4000-8000-000000000001', $1,
        '73737373-0000-4000-8000-000000000001', '74747474-0000-4000-8000-000000000001',
        'PENDING', 5),
       ('60000015-0000-4000-8000-000000000002', $2,
        '73737373-0000-4000-8000-000000000002', '74747474-0000-4000-8000-000000000002',
        'PENDING', 5)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO portal_accounts
       (id, tenant_id, partner_id, display_name, token_hash, token_salt)
     VALUES
       ('60000016-0000-4000-8000-000000000001', $1,
        'b5b5b5b5-0000-4000-8000-000000000001', 'ISO Portal Contact A',
        '6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a6a',
        'a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1'),
       ('60000016-0000-4000-8000-000000000002', $2,
        'b5b5b5b5-0000-4000-8000-000000000002', 'ISO Portal Contact B',
        '6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b6b',
        'b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO partner_credit_scores
       (id, tenant_id, partner_id, score, score_class)
     VALUES
       ('60000017-0000-4000-8000-000000000001', $1,
        'b5b5b5b5-0000-4000-8000-000000000001', 85, 'A'),
       ('60000017-0000-4000-8000-000000000002', $2,
        'b5b5b5b5-0000-4000-8000-000000000002', 85, 'A')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-061 (W-193, dated 2026-12-12 — same increment as the registry
  // widening, the 059 W-170 missed-triple lesson honored FROM THE FIRST
  // INCREMENT): the POS & Retail Depth family's SEVEN tables' own rows
  // (the 6100000N id block). The FK-bearing seeds ride the standing
  // fixture rows (partners b5b5b5b5 · the POS terminals 22222222) + the
  // family's own intra-block targets (the accounts → their program · the
  // loyalty transactions → their account · the gift card transactions →
  // their card · the hardware profiles → their terminal).
  await superuser.query(
    `INSERT INTO loyalty_programs
       (id, tenant_id, name, code, earn_kind, earn_points_per_unit, expiry_days,
        valuation_rate)
     VALUES
       ('61000001-0000-4000-8000-000000000001', $1, 'ISO Loyalty A', 'ISO-LYL-A',
        'PER_AMOUNT', 1, 365, '0.01'),
       ('61000001-0000-4000-8000-000000000002', $2, 'ISO Loyalty B', 'ISO-LYL-B',
        'PER_AMOUNT', 1, 365, '0.01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO loyalty_accounts
       (id, tenant_id, program_id, partner_id, status)
     VALUES
       ('61000002-0000-4000-8000-000000000001', $1,
        '61000001-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', 'ACTIVE'),
       ('61000002-0000-4000-8000-000000000002', $2,
        '61000001-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO loyalty_transactions
       (id, tenant_id, account_id, program_id, partner_id, kind, points,
        balance_after, source_type, earned_on)
     VALUES
       ('61000003-0000-4000-8000-000000000001', $1,
        '61000002-0000-4000-8000-000000000001',
        '61000001-0000-4000-8000-000000000001',
        'b5b5b5b5-0000-4000-8000-000000000001', 'EARN', 100, 100, 'ADMIN',
        '2026-12-01'),
       ('61000003-0000-4000-8000-000000000002', $2,
        '61000002-0000-4000-8000-000000000002',
        '61000001-0000-4000-8000-000000000002',
        'b5b5b5b5-0000-4000-8000-000000000002', 'EARN', 100, 100, 'ADMIN',
        '2026-12-01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO gift_cards
       (id, tenant_id, code, initial_amount, balance, currency_code, status,
        activated_at)
     VALUES
       ('61000004-0000-4000-8000-000000000001', $1, 'ISO-GC-A', 100, 60, 'SAR',
        'ACTIVE', '2026-12-01T00:00:00Z'),
       ('61000004-0000-4000-8000-000000000002', $2, 'ISO-GC-B', 100, 60, 'SAR',
        'ACTIVE', '2026-12-01T00:00:00Z')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO gift_card_transactions
       (id, tenant_id, card_id, kind, amount, balance_after, source_type)
     VALUES
       ('61000005-0000-4000-8000-000000000001', $1,
        '61000004-0000-4000-8000-000000000001', 'ISSUE', 100, 100, 'ADMIN'),
       ('61000005-0000-4000-8000-000000000002', $2,
        '61000004-0000-4000-8000-000000000002', 'ISSUE', 100, 100, 'ADMIN')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO pos_api_tokens
       (id, tenant_id, token_no, key_prefix, key_hash, name, scopes)
     VALUES
       ('61000006-0000-4000-8000-000000000001', $1, 'POSTK-2026-000001',
        'iso_patk_a', '7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a7a',
        'ISO POS Token A', ARRAY['orders:push']),
       ('61000006-0000-4000-8000-000000000002', $2, 'POSTK-2026-000002',
        'iso_patk_b', '7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b7b',
        'ISO POS Token B', ARRAY['orders:push'])
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO pos_hardware_profiles
       (id, tenant_id, terminal_id, device_kind, connection, label)
     VALUES
       ('61000007-0000-4000-8000-000000000001', $1,
        '22222222-0000-4000-8000-000000000001', 'PRINTER', 'BRIDGE',
        'ISO Printer A'),
       ('61000007-0000-4000-8000-000000000002', $2,
        '22222222-0000-4000-8000-000000000002', 'PRINTER', 'BRIDGE',
        'ISO Printer B')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-062 (W-209, dated 2026-12-13 — same increment as the registry
  // widening, the 056 W-97/057 W-117/058 W-133/059 W-153/061 W-193
  // lesson honored): the UX Excellence family's TWELVE tenant-scoped
  // tables' fixture rows (the 6200000N id block; the user-axis rows
  // reference the ISO-A/ISO-B users; a THIRD ISO-ATTACK user
  // 'eeeeeeee-0000-4000-8000-0000000000ab' is seeded for the
  // per-user-unique registers' A3 probes so the RLS mismatch is the
  // actual 42501, never the unique).
  await superuser.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ('eeeeeeee-0000-4000-8000-0000000000ab', 'iso-attack@test', 'ISO Attack', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
  );
  await superuser.query(
    `INSERT INTO user_ui_preferences (id, tenant_id, user_id)
     VALUES
       ('62000001-0000-4000-8000-000000000001', $1, 'eeeeeeee-0000-4000-8000-000000000001'),
       ('62000001-0000-4000-8000-000000000002', $2, 'eeeeeeee-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    // eslint-disable-next-line erp-ui/no-raw-design-values -- the RLS fixture's CHECK-compliant hex probe value (a DB row payload, never a rendered design token; the designer's real surface rides the token slots per TB-13).
    `INSERT INTO tenant_branding (id, tenant_id, accent_primary)
     VALUES
       ('62000002-0000-4000-8000-000000000001', $1, '#7C3AED'),
       ('62000002-0000-4000-8000-000000000002', $2, '#0F766E')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO document_drafts (id, tenant_id, user_id, surface_key, payload)
     VALUES
       ('62000003-0000-4000-8000-000000000001', $1, 'eeeeeeee-0000-4000-8000-000000000001', 'sales.invoices.new', '{}'::jsonb),
       ('62000003-0000-4000-8000-000000000002', $2, 'eeeeeeee-0000-4000-8000-000000000002', 'sales.invoices.new', '{}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO bulk_operations (id, tenant_id, created_by, op, surface_key, target_ids)
     VALUES
       ('62000004-0000-4000-8000-000000000001', $1, 'eeeeeeee-0000-4000-8000-000000000001', 'sales.invoices.approve', 'sales.invoices', '[]'::jsonb),
       ('62000004-0000-4000-8000-000000000002', $2, 'eeeeeeee-0000-4000-8000-000000000002', 'sales.invoices.approve', 'sales.invoices', '[]'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO record_comments (id, tenant_id, created_by, record_type, record_id, body)
     VALUES
       ('62000005-0000-4000-8000-000000000001', $1, 'eeeeeeee-0000-4000-8000-000000000001', 'sales_invoice', 'bbbbbbbb-0000-4000-8000-000000000001', 'مراجعة'),
       ('62000005-0000-4000-8000-000000000002', $2, 'eeeeeeee-0000-4000-8000-000000000002', 'sales_invoice', 'bbbbbbbb-0000-4000-8000-000000000002', 'مراجعة')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO print_events (id, tenant_id, printed_by, kind, document_type)
     VALUES
       ('62000006-0000-4000-8000-000000000001', $1, 'eeeeeeee-0000-4000-8000-000000000001', 'PRINT', 'invoice'),
       ('62000006-0000-4000-8000-000000000002', $2, 'eeeeeeee-0000-4000-8000-000000000002', 'PRINT', 'invoice')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO barcode_label_templates (id, tenant_id, code, name)
     VALUES
       ('62000007-0000-4000-8000-000000000001', $1, 'ISO-LBL-A', 'ISO Label A'),
       ('62000007-0000-4000-8000-000000000002', $2, 'ISO-LBL-B', 'ISO Label B')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO onboarding_checklist_states (id, tenant_id, user_id)
     VALUES
       ('62000008-0000-4000-8000-000000000001', $1, 'eeeeeeee-0000-4000-8000-000000000001'),
       ('62000008-0000-4000-8000-000000000002', $2, 'eeeeeeee-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO changelog_entries (id, tenant_id, entry_version, title)
     VALUES
       ('62000009-0000-4000-8000-000000000001', $1, '1.0.1', '{"ar":"إصدار","en":"ISO A"}'::jsonb),
       ('62000009-0000-4000-8000-000000000002', $2, '1.0.2', '{"ar":"إصدار","en":"ISO B"}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO problem_reports (id, tenant_id, user_id, screen_route, description)
     VALUES
       ('6200000a-0000-4000-8000-000000000001', $1, 'eeeeeeee-0000-4000-8000-000000000001', '/sales/invoices', 'ISO A'),
       ('6200000a-0000-4000-8000-000000000002', $2, 'eeeeeeee-0000-4000-8000-000000000002', '/sales/invoices', 'ISO B')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO locale_packs (id, tenant_id, code, name, direction)
     VALUES
       ('6200000b-0000-4000-8000-000000000001', $1, 'ur', '{"ar":"أردو","en":"Urdu"}'::jsonb, 'rtl'),
       ('6200000b-0000-4000-8000-000000000002', $2, 'fr', '{"ar":"فرنسية","en":"French"}'::jsonb, 'ltr')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO sync_conflict_resolutions (id, tenant_id, resolved_by, entity_type, conflict_kind, resolution)
     VALUES
       ('6200000c-0000-4000-8000-000000000001', $1, 'eeeeeeee-0000-4000-8000-000000000001', 'sales_invoice', 'REJECTION', 'KEEP_SERVER'),
       ('6200000c-0000-4000-8000-000000000002', $2, 'eeeeeeee-0000-4000-8000-000000000002', 'sales_invoice', 'REJECTION', 'KEEP_SERVER')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-063 (W-230, dated 2026-12-14 — same increment as the registry
  // widening, the 056 W-97/057 W-117/058 W-133/062 W-209 lesson honored
  // from the FIRST increment): the Gulf & Arabic Differentiators
  // family's FIVE tenant-scoped tables' fixture rows (the 6300000N id
  // block; the FK refs point at the standing fixtures — the babababa
  // items · the b5b5b5b5 partners — plus the 063 block's own three
  // murabaha accounts per tenant, seeded FIRST so the products'
  // pairwise-distinct CHECK resolves).
  await superuser.query(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable)
     VALUES
       ('63000006-0000-4000-8000-000000000001', $1, '3901', 'Murabaha Cost A', 'تكلفة المرابحة أ', 'ASSET', false),
       ('63000006-1000-4000-8000-000000000001', $1, '3902', 'Markup Receivable A', 'ذمم الربح أ', 'ASSET', false),
       ('63000007-0000-4000-8000-000000000001', $1, '3903', 'Islamic Profit A', 'ربح التمويل أ', 'REVENUE', false),
       ('63000006-0000-4000-8000-000000000002', $2, '3901', 'Murabaha Cost B', 'تكلفة المرابحة ب', 'ASSET', false),
       ('63000006-1000-4000-8000-000000000002', $2, '3902', 'Markup Receivable B', 'ذمم الربح ب', 'ASSET', false),
       ('63000007-0000-4000-8000-000000000002', $2, '3903', 'Islamic Profit B', 'ربح التمويل ب', 'REVENUE', false)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO season_packs (id, tenant_id, name, name_ar, kind, window_start, window_end)
     VALUES
       ('63000001-0000-4000-8000-000000000001', $1, 'Ramadan A', 'رمضان أ', 'ramadan', '2027-02-10', '2027-03-11'),
       ('63000001-0000-4000-8000-000000000002', $2, 'Ramadan B', 'رمضان ب', 'ramadan', '2027-02-10', '2027-03-11')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO season_demand_profiles (id, tenant_id, pack_id, item_id, uplift_pct)
     VALUES
       ('63000002-0000-4000-8000-000000000001', $1, '63000001-0000-4000-8000-000000000001',
        'babababa-0000-4000-8000-000000000001', 40.0),
       ('63000002-0000-4000-8000-000000000002', $2, '63000001-0000-4000-8000-000000000002',
        'babababa-0000-4000-8000-000000000002', 40.0)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO islamic_finance_products (id, tenant_id, code, name, structure,
        cost_account_id, markup_receivable_account_id, profit_account_id)
     VALUES
       ('63000003-0000-4000-8000-000000000001', $1, 'MUR-A', 'Murabaha A', 'murabaha',
        '63000006-0000-4000-8000-000000000001', '63000006-1000-4000-8000-000000000001',
        '63000007-0000-4000-8000-000000000001'),
       ('63000003-0000-4000-8000-000000000002', $2, 'MUR-B', 'Murabaha B', 'murabaha',
        '63000006-0000-4000-8000-000000000002', '63000006-1000-4000-8000-000000000002',
        '63000007-0000-4000-8000-000000000002')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO islamic_finance_contracts (id, tenant_id, contract_no, customer_id, product_id,
        cost_amount, markup_amount, installment_count, start_date)
     VALUES
       ('63000004-0000-4000-8000-000000000001', $1, 'IF-2027-0001', 'b5b5b5b5-0000-4000-8000-000000000001',
        '63000003-0000-4000-8000-000000000001', 100000.0, 5000.0, 12, '2027-01-01'),
       ('63000004-0000-4000-8000-000000000002', $2, 'IF-2027-0001', 'b5b5b5b5-0000-4000-8000-000000000002',
        '63000003-0000-4000-8000-000000000002', 100000.0, 5000.0, 12, '2027-01-01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO islamic_finance_installments (id, tenant_id, contract_id, seq_no, due_date,
        total_amount, cost_amount, markup_amount)
     VALUES
       ('63000005-0000-4000-8000-000000000001', $1, '63000004-0000-4000-8000-000000000001',
        1, '2027-02-01', 8750.0, 8333.33, 416.67),
       ('63000005-0000-4000-8000-000000000002', $2, '63000004-0000-4000-8000-000000000002',
        1, '2027-02-01', 8750.0, 8333.33, 416.67)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-064 (W-248, dated 2026-12-16 — same increment as the registry
  // widening, the missed-triple lesson honored FROM THE FIRST
  // increment): the AI Copilot & Intelligent Automation family's FOUR
  // tables' fixture rows (the 6400000N id block — CR-34: the
  // register-recorded reversal of the documented non-goal #9, INV-045's
  // own register). The settings row rides the DEFAULT-OFF opt-in
  // floor; the interaction row carries the audit shape; the
  // suggestion row stages a draft (never a write); the cost row
  // carries the clause-(4) accounting.
  await superuser.query(
    `INSERT INTO ai_settings (id, tenant_id, opt_in, provider_id, monthly_cost_cap)
     VALUES
       ('64000001-0000-4000-8000-000000000001', $1, false, 'scripted', 0),
       ('64000001-0000-4000-8000-000000000002', $2, false, 'scripted', 0)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO ai_interactions (id, tenant_id, actor_user_id, feature, provider_id, model, disposition)
     VALUES
       ('64000002-0000-4000-8000-000000000001', $1, 'eeeeeeee-0000-4000-8000-000000000001',
        'copilot', 'scripted', 'scripted-fixtures', 'answered'),
       ('64000002-0000-4000-8000-000000000002', $2, 'eeeeeeee-0000-4000-8000-000000000002',
        'copilot', 'scripted', 'scripted-fixtures', 'answered')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO ai_suggestions (id, tenant_id, type, status, confidence,
        ai_interaction_id, source)
     VALUES
       ('64000003-0000-4000-8000-000000000001', $1, 'gl_account', 'pending', 0.8750,
        '64000002-0000-4000-8000-000000000001', 'inline'),
       ('64000003-0000-4000-8000-000000000002', $2, 'gl_account', 'pending', 0.8750,
        '64000002-0000-4000-8000-000000000002', 'inline')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO ai_cost_ledgers (id, tenant_id, ai_interaction_id, feature, provider_id,
        model, input_tokens, output_tokens, cost_amount, period_start)
     VALUES
       ('64000004-0000-4000-8000-000000000001', $1, '64000002-0000-4000-8000-000000000001',
        'copilot', 'scripted', 'scripted-fixtures', 120, 45, 0.0017, '2027-01-01'),
       ('64000004-0000-4000-8000-000000000002', $2, '64000002-0000-4000-8000-000000000002',
        'copilot', 'scripted', 'scripted-fixtures', 120, 45, 0.0017, '2027-01-01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-065 (W-268, dated 2026-12-17 — same increment as the registry
  // widening, the missed-triple lesson honored FROM THE FIRST
  // increment): the Growth Platform family's FOUR tenant-scoped
  // tables' fixture rows (the 6500000N id block — CR-35, the D-03
  // split): the referrer's own code register + the append-only credit
  // ledger's grant row (positive, the referral shape complete) + the
  // one-row-per-tenant telemetry opt-out floor (DEFAULT FALSE) + the
  // closed-vocabulary usage event.
  await superuser.query(
    `INSERT INTO referral_codes (id, tenant_id, code, label, status)
     VALUES
       ('65000001-0000-4000-8000-000000000001', $1, 'GRWTHA', 'Referral A', 'ACTIVE'),
       ('65000001-0000-4000-8000-000000000002', $2, 'GRWTHB', 'Referral B', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO reward_credits (id, tenant_id, amount, currency_code, source_type,
        source_referral_code, attributed_tenant_id, note)
     VALUES
       ('65000002-0000-4000-8000-000000000001', $1, 25.0000, 'SAR', 'REFERRAL_GRANT',
        'GRWTHA', $2, 'the referral grant fixture'),
       ('65000002-0000-4000-8000-000000000002', $2, 25.0000, 'SAR', 'REFERRAL_GRANT',
        'GRWTHB', $1, 'the referral grant fixture')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO growth_settings (id, tenant_id, telemetry_opt_out)
     VALUES
       ('65000003-0000-4000-8000-000000000001', $1, false),
       ('65000003-0000-4000-8000-000000000002', $2, false)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO usage_events (id, tenant_id, event_key, module, feature_key)
     VALUES
       ('65000004-0000-4000-8000-000000000001', $1, 'feature.adopted', 'billing',
        'growth.referrals'),
       ('65000004-0000-4000-8000-000000000002', $2, 'module.activity', 'billing', NULL)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-066 (W-286, dated 2026-12-18 — same increment as the registry
  // widening, the missed-triple lesson honored FROM THE FIRST
  // increment): the IFRS Advanced Compliance I family's ELEVEN
  // tenant-scoped tables' fixture rows (the 6600000N id block — CR-42,
  // the D-02 tenant-plane law): the estimate-family five (the IAS 24
  // relation + the IAS 20 grant + the IAS 37 provision + its append-
  // only ADDITION movement + the disclosure-only contingency) + the
  // impairment family three (the approved CGU + the append-only
  // COMPLETED asset test over the 0037 isolation truck [carrying
  // 12,000 vs recoverable 11,000 → the 1,000 impairment shape] + the
  // D-07 zero goodwill row [the honest empty-capable state until 067])
  // + the IAS 1 assessment over the 2026-01 period + the ECL pair (the
  // evidenced not_due rate + the DRAFT worksheet-snapshot run).
  await superuser.query(
    `INSERT INTO related_party_relations (id, tenant_id, created_by, code, party_type,
        party_ref, related_type, related_party_ref, relation_details, share_pct,
        evidence, status)
     VALUES
       ('66000001-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'RPR-001', 'PARTNER',
        'b5b5b5b5-0000-4000-8000-000000000001', 'OWNERSHIP', NULL,
        'the fixture relation', 55.00, 'the fixture relation evidence', 'ACTIVE'),
       ('66000001-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'RPR-001', 'PARTNER',
        'b5b5b5b5-0000-4000-8000-000000000002', 'OWNERSHIP', NULL,
        'the fixture relation', 55.00, 'the fixture relation evidence', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO government_grants (id, tenant_id, created_by, code, grantor,
        description, amount, currency_code, recognition_method, vesting_months,
        conditions, condition_status, forfeiture_risk, source_evidence, status)
     VALUES
       ('66000002-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'GRANT-001',
        'the fixture ministry', 'the fixture grant', 100000, 'SAR',
        'DEFERRED_INCOME', 24, '{}'::jsonb, 'MET', false,
        'the fixture grant evidence', 'ACTIVE'),
       ('66000002-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'GRANT-001',
        'the fixture ministry', 'the fixture grant', 100000, 'SAR',
        'DEFERRED_INCOME', 24, '{}'::jsonb, 'MET', false,
        'the fixture grant evidence', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO provisions (id, tenant_id, created_by, code, type, description,
        measurement_basis, amount, currency_code, recognition_checklist,
        source_evidence, status)
     VALUES
       ('66000003-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'PROV-001', 'litigation',
        'the fixture provision', 'the expected-value basis', 50000, 'SAR',
        '{}'::jsonb, 'the fixture provision evidence', 'ACTIVE'),
       ('66000003-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'PROV-001', 'litigation',
        'the fixture provision', 'the expected-value basis', 50000, 'SAR',
        '{}'::jsonb, 'the fixture provision evidence', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO provision_movements (id, tenant_id, provision_id, kind, amount,
        note, moved_at)
     VALUES
       ('66000004-0000-4000-8000-000000000001', $1,
        '66000003-0000-4000-8000-000000000001', 'ADDITION', 50000,
        'the fixture addition', '2026-01-31T00:00:00Z'),
       ('66000004-0000-4000-8000-000000000002', $2,
        '66000003-0000-4000-8000-000000000002', 'ADDITION', 50000,
        'the fixture addition', '2026-01-31T00:00:00Z')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO contingencies (id, tenant_id, created_by, code, nature,
        description, possible_outflow, amount_estimate, currency_code,
        source_evidence, status)
     VALUES
       ('66000005-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'CTG-001', 'the fixture claim',
        'the fixture contingency', 'POSSIBLE', 25000, 'SAR',
        'the fixture contingency evidence', 'ACTIVE'),
       ('66000005-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'CTG-001', 'the fixture claim',
        'the fixture contingency', 'POSSIBLE', 25000, 'SAR',
        'the fixture contingency evidence', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO cgus (id, tenant_id, created_by, code, name, name_ar, description,
        status, approved_by, approved_at)
     VALUES
       ('66000006-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'CGU-001', 'Fixture unit',
        'وحدة قياس', 'the fixture CGU', 'ACTIVE',
        'eeeeeeee-0000-4000-8000-000000000001', '2026-01-05T00:00:00Z'),
       ('66000006-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'CGU-001', 'Fixture unit',
        'وحدة قياس', 'the fixture CGU', 'ACTIVE',
        'eeeeeeee-0000-4000-8000-000000000002', '2026-01-05T00:00:00Z')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO impairment_tests (id, tenant_id, created_by, code, test_type,
        asset_id, cgu_id, indicator_checklist, fvlcts_amount, viu_amount,
        recoverable_amount, carrying_amount, impairment_amount, reversal_amount,
        result_rows, status)
     VALUES
       ('66000007-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'IMP-001', 'ASSET',
        'fa1a1a1a-0000-4000-8000-000000000001', NULL, '{}'::jsonb, 11000, NULL,
        11000, 12000, 1000, 0, '[]'::jsonb, 'COMPLETED'),
       ('66000007-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'IMP-001', 'ASSET',
        'fa1a1a1a-0000-4000-8000-000000000002', NULL, '{}'::jsonb, 11000, NULL,
        11000, 12000, 1000, 0, '[]'::jsonb, 'COMPLETED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO goodwill_records (id, tenant_id, created_by, code, cgu_id,
        description, gross_amount, accumulated_impairment, status)
     VALUES
       ('66000008-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'GW-001',
        '66000006-0000-4000-8000-000000000001', 'the fixture goodwill', 0, 0,
        'ACTIVE'),
       ('66000008-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'GW-001',
        '66000006-0000-4000-8000-000000000002', 'the fixture goodwill', 0, 0,
        'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO going_concern_assessments (id, tenant_id, created_by, code,
        period_id, indicator_checklist, management_evaluation, evidence,
        conclusion, disclosure_draft, risk_register_link, status)
     VALUES
       ('66000009-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'GC-001',
        'c2c2c2c2-0000-4000-8000-000000000001', '{}'::jsonb,
        'the fixture management evaluation', '{}'::jsonb, 'GOING_CONCERN', NULL,
        'the fixture risk-register link', 'COMPLETED'),
       ('66000009-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'GC-001',
        'c2c2c2c2-0000-4000-8000-000000000002', '{}'::jsonb,
        'the fixture management evaluation', '{}'::jsonb, 'GOING_CONCERN', NULL,
        'the fixture risk-register link', 'COMPLETED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO ecl_rates (id, tenant_id, created_by, bucket, loss_rate,
        source_evidence, effective_from)
     VALUES
       ('6600000a-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'not_due', 1.500000,
        'the fixture evidenced rate', '2026-01-01'),
       ('6600000a-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'not_due', 1.500000,
        'the fixture evidenced rate', '2026-01-01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO ecl_runs (id, tenant_id, created_by, code, as_of, status,
        total_allowance, charge_amount, release_amount, journal_id, matrix_snapshot)
     VALUES
       ('6600000b-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'ECL-001', '2026-01-31', 'DRAFT',
        0, 0, 0, NULL, '{}'::jsonb),
       ('6600000b-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'ECL-001', '2026-01-31', 'DRAFT',
        0, 0, 0, NULL, '{}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    // PHASE-066 (W-290, migration 0256): the D-15 allocation ledger's
    // own-row pair — one CURRENT window per tenant (the fixture asset
    // → the fixture CGU, effective_to NULL = the open window).
    `INSERT INTO cgu_asset_allocations (id, tenant_id, created_by, asset_id,
        cgu_id, effective_from, effective_to, reason)
     VALUES
       ('6600000c-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'fa1a1a1a-0000-4000-8000-000000000001',
        '66000006-0000-4000-8000-000000000001', '2026-01-05T00:00:00Z', NULL,
        'the fixture allocation: the plant unit map 2026/01'),
       ('6600000c-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'fa1a1a1a-0000-4000-8000-000000000002',
        '66000006-0000-4000-8000-000000000002', '2026-01-05T00:00:00Z', NULL,
        'the fixture allocation: the plant unit map 2026/01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    // PHASE-066 (W-298, dated 2026-12-20 — THE W-291 MISSED-TRIPLE
    // REPAIR, the W-168/W-170 missed-triple class re-caught by THIS
    // full sweep's smoke chunk: the 0257 registry row had landed at
    // W-291 without its A1–A10 fixture triple, so the generated suite
    // crashed at collect (OWN_ROW[goodwill_cgu_allocations]! undefined)
    // and the smoke chunk's matrix collapsed to 19 tests; the triple
    // ships HERE, repaired + re-proven in the same increment): the D-15
    // goodwill allocation ledger's own-row pair — one CURRENT window
    // per tenant (the fixture goodwill → the fixture CGU, effective_to
    // NULL = the open window; the 0256 cgu_asset_allocations pattern
    // verbatim).
    `INSERT INTO goodwill_cgu_allocations (id, tenant_id, created_by,
        goodwill_id, cgu_id, effective_from, effective_to, reason)
     VALUES
       ('6600000d-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', '66000008-0000-4000-8000-000000000001',
        '66000006-0000-4000-8000-000000000001', '2026-01-05T00:00:00Z', NULL,
        'the fixture goodwill allocation: the acquired-unit map 2026/01'),
       ('6600000d-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', '66000008-0000-4000-8000-000000000002',
        '66000006-0000-4000-8000-000000000002', '2026-01-05T00:00:00Z', NULL,
        'the fixture goodwill allocation: the acquired-unit map 2026/01')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-067 (W-302, dated 2026-12-19 — same increment as the registry
  // widening, the missed-triple lesson honored FROM THE FIRST
  // increment): the SECOND group entities (the acquirer ≠ acquiree
  // CHECK's own need — the cross-member the 0041 design sanctions:
  // the member is another tenant BY DESIGN; the NCI presentation
  // additive columns land NULL, the honest not-yet-formalized state).
  await superuser.query(
    `INSERT INTO group_entities (id, tenant_id, group_id, member_tenant_id,
        ownership_percent)
     VALUES
       ('b0410411-0000-4000-8000-000000000003', $1,
        'a0410411-0000-4000-8000-000000000001', $2, 55),
       ('b0410411-0000-4000-8000-000000000004', $2,
        'a0410411-0000-4000-8000-000000000002', $1, 55)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-067 (W-302, dated 2026-12-19 — same increment as the registry
  // widening): the IFRS Advanced Compliance II family's ELEVEN
  // tenant-scoped tables' fixture rows (the 6700000N id block — CR-43,
  // the D-02 tenant-plane law): the IFRS 3 combination pair (the
  // acquisition register over the group entities + the append-only PPA
  // worksheet line) + the IFRS 2 SBP pair (the equity-settled plan +
  // the grant over the 0043 employee with its sourced model inputs) +
  // the IAS 19 family three (the plan + the evidenced assumption set +
  // the DRAFT run) + the IAS 29 pair (the designated index series + the
  // DRAFT restatement run) + the L2-18 XBRL pair (the mapping + the
  // DRAFT tagged-fact run over the 0009 period).
  await superuser.query(
    `INSERT INTO business_combinations (id, tenant_id, created_by, code,
        acquirer_entity_id, acquiree_entity_id, acquisition_date, description,
        cash_consideration, equity_consideration, other_consideration,
        contingent_consideration_fv, currency_code, source_evidence, status)
     VALUES
       ('67000001-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'BC-001',
        'b0410411-0000-4000-8000-000000000001',
        'b0410411-0000-4000-8000-000000000003', '2026-01-15',
        'the fixture acquisition', 100000, 0, 0, 0, 'SAR',
        'the fixture agreement evidence', 'DRAFT'),
       ('67000001-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'BC-001',
        'b0410411-0000-4000-8000-000000000002',
        'b0410411-0000-4000-8000-000000000004', '2026-01-15',
        'the fixture acquisition', 100000, 0, 0, 0, 'SAR',
        'the fixture agreement evidence', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO ppa_allocations (id, tenant_id, created_by, combination_id,
        line_kind, asset_liability_type, description, carrying_amount,
        fair_value, source_evidence)
     VALUES
       ('67000002-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001',
        '67000001-0000-4000-8000-000000000001', 'ORIGINAL', 'ASSET',
        'the fixture allocation: the identified plant', 80000, 90000,
        'the fixture valuation evidence'),
       ('67000002-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002',
        '67000001-0000-4000-8000-000000000002', 'ORIGINAL', 'ASSET',
        'the fixture allocation: the identified plant', 80000, 90000,
        'the fixture valuation evidence')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO sbp_plans (id, tenant_id, created_by, code, name, name_ar,
        description, settlement_type, vesting_months, vesting_conditions,
        status)
     VALUES
       ('67000003-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'SBP-001', 'Fixture option plan',
        'خطة خيارات', 'the fixture plan', 'EQUITY_SETTLED', 24,
        '[]'::jsonb, 'ACTIVE'),
       ('67000003-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'SBP-001', 'Fixture option plan',
        'خطة خيارات', 'the fixture plan', 'EQUITY_SETTLED', 24,
        '[]'::jsonb, 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO sbp_grants (id, tenant_id, created_by, code, plan_id,
        employee_id, grant_date, units, fair_value_per_unit, model_inputs,
        source_evidence, vesting_start_date, vesting_end_date, conditions_met,
        status)
     VALUES
       ('67000004-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'SBPG-001',
        '67000003-0000-4000-8000-000000000001',
        'c0290291-0000-4000-8000-000000000001', '2026-01-01', 1000, 12.500000,
        '{}'::jsonb, 'the fixture valuation citation', '2026-01-01',
        '2027-12-31', '[]'::jsonb, 'ACTIVE'),
       ('67000004-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'SBPG-001',
        '67000003-0000-4000-8000-000000000002',
        'c0290291-0000-4000-8000-000000000002', '2026-01-01', 1000, 12.500000,
        '{}'::jsonb, 'the fixture valuation citation', '2026-01-01',
        '2027-12-31', '[]'::jsonb, 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO db_plans (id, tenant_id, created_by, code, name, name_ar,
        description, benefit_formula, currency_code, status)
     VALUES
       ('67000005-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'DBP-001', 'Fixture DB plan',
        'خطة مزايا محددة', 'the fixture plan',
        'final salary x service years x 2 percent', 'SAR', 'ACTIVE'),
       ('67000005-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'DBP-001', 'Fixture DB plan',
        'خطة مزايا محددة', 'the fixture plan',
        'final salary x service years x 2 percent', 'SAR', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO actuarial_assumptions (id, tenant_id, created_by, code,
        plan_id, effective_from, discount_rate, salary_growth_rate,
        mortality_table, turnover_rate, source_evidence, status)
     VALUES
       ('67000006-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'ASM-001',
        '67000005-0000-4000-8000-000000000001', '2026-01-01', 4.250000,
        3.000000, 'the cited fixture mortality table', 5.000000,
        'the fixture assumption evidence', 'ACTIVE'),
       ('67000006-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'ASM-001',
        '67000005-0000-4000-8000-000000000002', '2026-01-01', 4.250000,
        3.000000, 'the cited fixture mortality table', 5.000000,
        'the fixture assumption evidence', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO actuarial_runs (id, tenant_id, created_by, code, plan_id,
        assumptions_id, as_of, status, assumptions_snapshot,
        sensitivity_results)
     VALUES
       ('67000007-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'IAR-001',
        '67000005-0000-4000-8000-000000000001',
        '67000006-0000-4000-8000-000000000001', '2026-01-31', 'DRAFT',
        '{}'::jsonb, '[]'::jsonb),
       ('67000007-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'IAR-001',
        '67000005-0000-4000-8000-000000000002',
        '67000006-0000-4000-8000-000000000002', '2026-01-31', 'DRAFT',
        '{}'::jsonb, '[]'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO inflation_indices (id, tenant_id, created_by, code, name,
        name_ar, currency_code, basis, observations, designation_evidence,
        source_evidence, status)
     VALUES
       ('67000008-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'IDX-001',
        'the fixture general price index', 'مؤشر الأسعار', 'SAR',
        'GENERAL_PRICE_INDEX', '{"2026-01": 100}'::jsonb,
        'the fixture official designation citation',
        'the fixture official statistics source', 'ACTIVE'),
       ('67000008-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'IDX-001',
        'the fixture general price index', 'مؤشر الأسعار', 'SAR',
        'GENERAL_PRICE_INDEX', '{"2026-01": 100}'::jsonb,
        'the fixture official designation citation',
        'the fixture official statistics source', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO hyperinflation_runs (id, tenant_id, created_by, code,
        entity_id, index_id, as_of, currency_code, status,
        restatement_snapshot, results)
     VALUES
       ('67000009-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'HI-001',
        'b0410411-0000-4000-8000-000000000001',
        '67000008-0000-4000-8000-000000000001', '2026-01-31', 'SAR', 'DRAFT',
        '{}'::jsonb, '{}'::jsonb),
       ('67000009-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'HI-001',
        'b0410411-0000-4000-8000-000000000002',
        '67000008-0000-4000-8000-000000000002', '2026-01-31', 'SAR', 'DRAFT',
        '{}'::jsonb, '{}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO xbrl_mappings (id, tenant_id, created_by, code, statement_key,
        line_key, taxonomy, concept, label, label_ar, status)
     VALUES
       ('6700000a-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'XBM-001', 'BALANCE_SHEET',
        'assets_total', 'ifrs-full-2026', 'ifrs-full_Assets',
        'Total assets', 'إجمالي الأصول', 'ACTIVE'),
       ('6700000a-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'XBM-001', 'BALANCE_SHEET',
        'assets_total', 'ifrs-full-2026', 'ifrs-full_Assets',
        'Total assets', 'إجمالي الأصول', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO xbrl_tagged_facts (id, tenant_id, created_by, code, period_id,
        statement_key, taxonomy, status, unmapped_count, failed_count, facts,
        validation_report)
     VALUES
       ('6700000b-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'XBF-001',
        'c2c2c2c2-0000-4000-8000-000000000001', 'BALANCE_SHEET',
        'ifrs-full-2026', 'DRAFT', 0, 0, '[]'::jsonb, '{}'::jsonb),
       ('6700000b-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'XBF-001',
        'c2c2c2c2-0000-4000-8000-000000000002', 'BALANCE_SHEET',
        'ifrs-full-2026', 'DRAFT', 0, 0, '[]'::jsonb, '{}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // PHASE-068 (W-319, dated 2026-12-21 — same increment as the registry
  // widening, the missed-triple lesson honored FROM THE FIRST increment):
  // the accrual engine & recurring-commerce family's SEVEN tenant-scoped
  // tables' fixture rows (the 6800000N id block — CR-44, the D-02
  // tenant-plane law): the allocation pair (the multi-consumer schedule
  // register over the fixture accounts + the PENDING period-grid line) +
  // the recurring-commerce family three (the generic invoice template
  // over the fixture customer + the SKIPPED run row + the standing
  // order with its zero released accumulator) + the usage/balance pair
  // (the UNRATED metered usage event over the 0027 fixture contract +
  // the contract-liability derived row). The recurring_journals
  // auto-reversal additive columns land their honest neutrals on the
  // existing c5c5c5c5 rows (reversal_mode NONE — asserted in the A1
  // walk, never a fixture change).
  await superuser.query(
    `INSERT INTO allocation_schedules (id, tenant_id, created_by, code, name,
        name_ar, description, source_doc_type, source_doc_id, schedule_kind,
        rule, amount, start_date, end_date, currency_code, debit_account_id,
        credit_account_id, status)
     VALUES
       ('68000001-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'AS-001',
        'Fixture deferred schedule', 'جدول مؤجل', 'the fixture schedule',
        'SALES_INVOICE_LINE', '78787878-0000-4000-8000-000000000001',
        'DEFERRED_REVENUE', 'RATABLY_OVER_PERIODS', 12000,
        '2026-01-01', '2026-12-31', 'SAR',
        'b0b0b0b0-1000-4000-8000-000000000001',
        '63000007-0000-4000-8000-000000000001', 'DRAFT'),
       ('68000001-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'AS-001',
        'Fixture deferred schedule', 'جدول مؤجل', 'the fixture schedule',
        'SALES_INVOICE_LINE', '78787878-0000-4000-8000-000000000002',
        'DEFERRED_REVENUE', 'RATABLY_OVER_PERIODS', 12000,
        '2026-01-01', '2026-12-31', 'SAR',
        'b0b0b0b0-1000-4000-8000-000000000002',
        '63000007-0000-4000-8000-000000000002', 'DRAFT')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO allocation_schedule_lines (id, tenant_id, created_by,
        schedule_id, period_key, period_start, period_end, sequence, amount,
        status)
     VALUES
       ('68000002-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001',
        '68000001-0000-4000-8000-000000000001', '2026-03',
        '2026-03-01', '2026-03-31', 1, 1000, 'PENDING'),
       ('68000002-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002',
        '68000001-0000-4000-8000-000000000002', '2026-03',
        '2026-03-01', '2026-03-31', 1, 1000, 'PENDING')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO recurring_invoice_templates (id, tenant_id, created_by, code,
        name, name_ar, customer_id, cycle, start_date, next_run_date, lines,
        currency_code, status)
     VALUES
       ('68000003-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'RIT-001',
        'Fixture monthly invoice', 'فاتورة شهرية',
        'b5b5b5b5-0000-4000-8000-000000000001', 'MONTHLY', '2026-01-01',
        '2026-04-01', '[]'::jsonb, 'SAR', 'ACTIVE'),
       ('68000003-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'RIT-001',
        'Fixture monthly invoice', 'فاتورة شهرية',
        'b5b5b5b5-0000-4000-8000-000000000002', 'MONTHLY', '2026-01-01',
        '2026-04-01', '[]'::jsonb, 'SAR', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO recurring_invoice_runs (id, tenant_id, created_by,
        template_id, period_key, outcome)
     VALUES
       ('68000004-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001',
        '68000003-0000-4000-8000-000000000001', '2026-03', 'SKIPPED'),
       ('68000004-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002',
        '68000003-0000-4000-8000-000000000002', '2026-03', 'SKIPPED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO standing_orders (id, tenant_id, created_by, standing_no,
        customer_id, title, title_ar, cycle, valid_from, valid_to,
        next_release_date, max_commitment_amount, released_amount, price_locked,
        lines, currency_code, status)
     VALUES
       ('68000005-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'SO-001',
        'b5b5b5b5-0000-4000-8000-000000000001', 'Fixture standing order',
        'أمر دائم', 'MONTHLY', '2026-01-01', '2026-12-31',
        '2026-04-01', 50000, 0, true, '[]'::jsonb, 'SAR', 'ACTIVE'),
       ('68000005-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'SO-001',
        'b5b5b5b5-0000-4000-8000-000000000002', 'Fixture standing order',
        'أمر دائم', 'MONTHLY', '2026-01-01', '2026-12-31',
        '2026-04-01', 50000, 0, true, '[]'::jsonb, 'SAR', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO subscription_usage_events (id, tenant_id, created_by,
        contract_id, fee_item_id, occurred_at, quantity, unit, rated_status)
     VALUES
       ('68000006-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001',
        '94949494-0000-4000-8000-000000000001',
        'babababa-0000-4000-8000-000000000001', '2026-03-15T10:00:00Z',
        40, 'HOUR', 'UNRATED'),
       ('68000006-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002',
        '94949494-0000-4000-8000-000000000002',
        'babababa-0000-4000-8000-000000000002', '2026-03-15T10:00:00Z',
        40, 'HOUR', 'UNRATED')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );
  await superuser.query(
    `INSERT INTO contract_balances (id, tenant_id, created_by, code,
        contract_id, balance_kind, as_of, period_key, recognized_amount,
        billed_amount, balance_amount, currency_code, computation)
     VALUES
       ('68000007-0000-4000-8000-000000000001', $1,
        'eeeeeeee-0000-4000-8000-000000000001', 'CB-001',
        '94949494-0000-4000-8000-000000000001', 'CONTRACT_LIABILITY',
        '2026-01-31', '2026-01', 0, 100, 100, 'SAR', '{}'::jsonb),
       ('68000007-0000-4000-8000-000000000002', $2,
        'eeeeeeee-0000-4000-8000-000000000002', 'CB-001',
        '94949494-0000-4000-8000-000000000002', 'CONTRACT_LIABILITY',
        '2026-01-31', '2026-01', 0, 100, 100, 'SAR', '{}'::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A, TENANT_B],
  );

  // -- seedFixtures end --

}

/** Where each table's tenant-owned row id lives, per table. */
const OWN_ROW: Record<string, [string, string]> = {
  // PHASE-062 (W-209, dated 2026-12-13 — same increment as the registry
  // widening): the UX Excellence family's TWELVE tables' own-row pair
  // (the 6200000N id block).
  user_ui_preferences: [
    "62000001-0000-4000-8000-000000000001",
    "62000001-0000-4000-8000-000000000002",
  ],
  tenant_branding: [
    "62000002-0000-4000-8000-000000000001",
    "62000002-0000-4000-8000-000000000002",
  ],
  document_drafts: [
    "62000003-0000-4000-8000-000000000001",
    "62000003-0000-4000-8000-000000000002",
  ],
  bulk_operations: [
    "62000004-0000-4000-8000-000000000001",
    "62000004-0000-4000-8000-000000000002",
  ],
  record_comments: [
    "62000005-0000-4000-8000-000000000001",
    "62000005-0000-4000-8000-000000000002",
  ],
  print_events: [
    "62000006-0000-4000-8000-000000000001",
    "62000006-0000-4000-8000-000000000002",
  ],
  barcode_label_templates: [
    "62000007-0000-4000-8000-000000000001",
    "62000007-0000-4000-8000-000000000002",
  ],
  onboarding_checklist_states: [
    "62000008-0000-4000-8000-000000000001",
    "62000008-0000-4000-8000-000000000002",
  ],
  changelog_entries: [
    "62000009-0000-4000-8000-000000000001",
    "62000009-0000-4000-8000-000000000002",
  ],
  problem_reports: [
    "6200000a-0000-4000-8000-000000000001",
    "6200000a-0000-4000-8000-000000000002",
  ],
  locale_packs: [
    "6200000b-0000-4000-8000-000000000001",
    "6200000b-0000-4000-8000-000000000002",
  ],
  sync_conflict_resolutions: [
    "6200000c-0000-4000-8000-000000000001",
    "6200000c-0000-4000-8000-000000000002",
  ],
  // PHASE-063 (W-230, dated 2026-12-14 — same increment as the registry
  // widening, the missed-triple lesson honored FROM THE FIRST
  // increment): the Gulf & Arabic Differentiators family's FIVE tables'
  // own-row pair (the 6300000N id block).
  season_packs: [
    "63000001-0000-4000-8000-000000000001",
    "63000001-0000-4000-8000-000000000002",
  ],
  season_demand_profiles: [
    "63000002-0000-4000-8000-000000000001",
    "63000002-0000-4000-8000-000000000002",
  ],
  islamic_finance_products: [
    "63000003-0000-4000-8000-000000000001",
    "63000003-0000-4000-8000-000000000002",
  ],
  islamic_finance_contracts: [
    "63000004-0000-4000-8000-000000000001",
    "63000004-0000-4000-8000-000000000002",
  ],
  islamic_finance_installments: [
    "63000005-0000-4000-8000-000000000001",
    "63000005-0000-4000-8000-000000000002",
  ],
  // PHASE-064 (W-248, dated 2026-12-16 — same increment as the registry
  // widening, the missed-triple lesson honored FROM THE FIRST
  // increment): the AI family's FOUR tables' own-row pair (the
  // 6400000N id block).
  ai_settings: [
    "64000001-0000-4000-8000-000000000001",
    "64000001-0000-4000-8000-000000000002",
  ],
  ai_interactions: [
    "64000002-0000-4000-8000-000000000001",
    "64000002-0000-4000-8000-000000000002",
  ],
  ai_suggestions: [
    "64000003-0000-4000-8000-000000000001",
    "64000003-0000-4000-8000-000000000002",
  ],
  ai_cost_ledgers: [
    "64000004-0000-4000-8000-000000000001",
    "64000004-0000-4000-8000-000000000002",
  ],
  // PHASE-065 (W-268, dated 2026-12-17 — same increment as the registry
  // widening, the missed-triple lesson honored FROM THE FIRST
  // increment): the Growth Platform family's FOUR tenant-scoped
  // tables' own-row pair (the 6500000N id block).
  referral_codes: [
    "65000001-0000-4000-8000-000000000001",
    "65000001-0000-4000-8000-000000000002",
  ],
  reward_credits: [
    "65000002-0000-4000-8000-000000000001",
    "65000002-0000-4000-8000-000000000002",
  ],
  growth_settings: [
    "65000003-0000-4000-8000-000000000001",
    "65000003-0000-4000-8000-000000000002",
  ],
  usage_events: [
    "65000004-0000-4000-8000-000000000001",
    "65000004-0000-4000-8000-000000000002",
  ],
  // PHASE-066 (W-286, dated 2026-12-18 — same increment as the registry
  // widening, the missed-triple lesson honored FROM THE FIRST
  // increment): the IFRS Advanced Compliance I family's ELEVEN
  // tables' own-row pair (the 6600000N id block).
  related_party_relations: [
    "66000001-0000-4000-8000-000000000001",
    "66000001-0000-4000-8000-000000000002",
  ],
  government_grants: [
    "66000002-0000-4000-8000-000000000001",
    "66000002-0000-4000-8000-000000000002",
  ],
  provisions: [
    "66000003-0000-4000-8000-000000000001",
    "66000003-0000-4000-8000-000000000002",
  ],
  provision_movements: [
    "66000004-0000-4000-8000-000000000001",
    "66000004-0000-4000-8000-000000000002",
  ],
  contingencies: [
    "66000005-0000-4000-8000-000000000001",
    "66000005-0000-4000-8000-000000000002",
  ],
  cgus: [
    "66000006-0000-4000-8000-000000000001",
    "66000006-0000-4000-8000-000000000002",
  ],
  impairment_tests: [
    "66000007-0000-4000-8000-000000000001",
    "66000007-0000-4000-8000-000000000002",
  ],
  goodwill_records: [
    "66000008-0000-4000-8000-000000000001",
    "66000008-0000-4000-8000-000000000002",
  ],
  going_concern_assessments: [
    "66000009-0000-4000-8000-000000000001",
    "66000009-0000-4000-8000-000000000002",
  ],
  ecl_rates: [
    "6600000a-0000-4000-8000-000000000001",
    "6600000a-0000-4000-8000-000000000002",
  ],
  ecl_runs: [
    "6600000b-0000-4000-8000-000000000001",
    "6600000b-0000-4000-8000-000000000002",
  ],
  cgu_asset_allocations: [
    "6600000c-0000-4000-8000-000000000001",
    "6600000c-0000-4000-8000-000000000002",
  ],
  // PHASE-067 (W-302, dated 2026-12-19 — same increment as the registry
  // widening, the missed-triple lesson honored FROM THE FIRST
  // increment): the IFRS Advanced Compliance II family's ELEVEN
  // tables' own-row pair (the 6700000N id block).
  business_combinations: [
    "67000001-0000-4000-8000-000000000001",
    "67000001-0000-4000-8000-000000000002",
  ],
  ppa_allocations: [
    "67000002-0000-4000-8000-000000000001",
    "67000002-0000-4000-8000-000000000002",
  ],
  sbp_plans: [
    "67000003-0000-4000-8000-000000000001",
    "67000003-0000-4000-8000-000000000002",
  ],
  sbp_grants: [
    "67000004-0000-4000-8000-000000000001",
    "67000004-0000-4000-8000-000000000002",
  ],
  db_plans: [
    "67000005-0000-4000-8000-000000000001",
    "67000005-0000-4000-8000-000000000002",
  ],
  actuarial_assumptions: [
    "67000006-0000-4000-8000-000000000001",
    "67000006-0000-4000-8000-000000000002",
  ],
  actuarial_runs: [
    "67000007-0000-4000-8000-000000000001",
    "67000007-0000-4000-8000-000000000002",
  ],
  inflation_indices: [
    "67000008-0000-4000-8000-000000000001",
    "67000008-0000-4000-8000-000000000002",
  ],
  hyperinflation_runs: [
    "67000009-0000-4000-8000-000000000001",
    "67000009-0000-4000-8000-000000000002",
  ],
  xbrl_mappings: [
    "6700000a-0000-4000-8000-000000000001",
    "6700000a-0000-4000-8000-000000000002",
  ],
  xbrl_tagged_facts: [
    "6700000b-0000-4000-8000-000000000001",
    "6700000b-0000-4000-8000-000000000002",
  ],
  // PHASE-068 (W-319, dated 2026-12-21 — same increment as the registry
  // widening): the accrual engine & recurring-commerce family's SEVEN
  // tenant-scoped tables' own-row pair (the 6800000N id block).
  allocation_schedules: [
    "68000001-0000-4000-8000-000000000001",
    "68000001-0000-4000-8000-000000000002",
  ],
  allocation_schedule_lines: [
    "68000002-0000-4000-8000-000000000001",
    "68000002-0000-4000-8000-000000000002",
  ],
  recurring_invoice_templates: [
    "68000003-0000-4000-8000-000000000001",
    "68000003-0000-4000-8000-000000000002",
  ],
  recurring_invoice_runs: [
    "68000004-0000-4000-8000-000000000001",
    "68000004-0000-4000-8000-000000000002",
  ],
  standing_orders: [
    "68000005-0000-4000-8000-000000000001",
    "68000005-0000-4000-8000-000000000002",
  ],
  subscription_usage_events: [
    "68000006-0000-4000-8000-000000000001",
    "68000006-0000-4000-8000-000000000002",
  ],
  contract_balances: [
    "68000007-0000-4000-8000-000000000001",
    "68000007-0000-4000-8000-000000000002",
  ],
  // PHASE-066 (W-298, dated 2026-12-20 — the W-291 missed-triple
  // repair, same increment as the seed + the attack arm above): the
  // D-15 goodwill allocation ledger's own-row pair (the 6600000d id
  // block, the 0256 pattern verbatim).
  goodwill_cgu_allocations: [
    "6600000d-0000-4000-8000-000000000001",
    "6600000d-0000-4000-8000-000000000002",
  ],
  // PHASE-059 (W-153, dated 2026-12-09 — same increment as the registry
  // widening, the 056 W-97/057 W-117/058 W-133 lesson honored): the
  // Platform Operations family's FIVE tenant-scoped tables' own-row
  // pair (the 5900000N id block).
  tenant_backup_jobs: [
    "59000001-0000-4000-8000-000000000001",
    "59000001-0000-4000-8000-000000000002",
  ],
  tenant_export_jobs: [
    "59000002-0000-4000-8000-000000000001",
    "59000002-0000-4000-8000-000000000002",
  ],
  tenant_quotas: [
    "59000003-0000-4000-8000-000000000001",
    "59000003-0000-4000-8000-000000000002",
  ],
  archival_jobs: [
    "59000004-0000-4000-8000-000000000001",
    "59000004-0000-4000-8000-000000000002",
  ],
  finops_cost_records: [
    "59000005-0000-4000-8000-000000000001",
    "59000005-0000-4000-8000-000000000002",
  ],
  // PHASE-059 (W-170, dated 2026-12-11 — the W-168 missed-triple
  // completion, caught by this wave's own full sweep): the SIXTH
  // tenant-scoped 059 table's own-row pair (the 59000006 id block) —
  // the W-168 registry row's "same increment" claim completed here,
  // one wave late, disclosed at the claim site.
  tenant_ip_allowlists: [
    "59000006-0000-4000-8000-000000000001",
    "59000006-0000-4000-8000-000000000002",
  ],
  // PHASE-060 (W-174, dated 2026-12-12 — same increment as the registry
  // widening): the Sales & CRM Depth family's SEVENTEEN tables' own-row
  // pair (the 6000000N id block).
  sales_pipeline_stages: [
    "60000001-0000-4000-8000-000000000001",
    "60000001-0000-4000-8000-000000000002",
  ],
  opportunities: [
    "60000002-0000-4000-8000-000000000001",
    "60000002-0000-4000-8000-000000000002",
  ],
  campaigns: [
    "60000003-0000-4000-8000-000000000001",
    "60000003-0000-4000-8000-000000000002",
  ],
  campaign_members: [
    "60000004-0000-4000-8000-000000000001",
    "60000004-0000-4000-8000-000000000002",
  ],
  campaign_costs: [
    "60000005-0000-4000-8000-000000000001",
    "60000005-0000-4000-8000-000000000002",
  ],
  sales_targets: [
    "60000006-0000-4000-8000-000000000001",
    "60000006-0000-4000-8000-000000000002",
  ],
  territories: [
    "60000007-0000-4000-8000-000000000001",
    "60000007-0000-4000-8000-000000000002",
  ],
  territory_assignments: [
    "60000008-0000-4000-8000-000000000001",
    "60000008-0000-4000-8000-000000000002",
  ],
  sales_forecasts: [
    "60000009-0000-4000-8000-000000000001",
    "60000009-0000-4000-8000-000000000002",
  ],
  price_agreements: [
    "60000010-0000-4000-8000-000000000001",
    "60000010-0000-4000-8000-000000000002",
  ],
  price_list_rules: [
    "60000011-0000-4000-8000-000000000001",
    "60000011-0000-4000-8000-000000000002",
  ],
  sales_channels: [
    "60000012-0000-4000-8000-000000000001",
    "60000012-0000-4000-8000-000000000002",
  ],
  rebate_agreements: [
    "60000013-0000-4000-8000-000000000001",
    "60000013-0000-4000-8000-000000000002",
  ],
  rebate_accruals: [
    "60000014-0000-4000-8000-000000000001",
    "60000014-0000-4000-8000-000000000002",
  ],
  drop_ship_links: [
    "60000015-0000-4000-8000-000000000001",
    "60000015-0000-4000-8000-000000000002",
  ],
  portal_accounts: [
    "60000016-0000-4000-8000-000000000001",
    "60000016-0000-4000-8000-000000000002",
  ],
  partner_credit_scores: [
    "60000017-0000-4000-8000-000000000001",
    "60000017-0000-4000-8000-000000000002",
  ],
  // PHASE-061 (W-193, dated 2026-12-12 — same increment as the registry
  // widening): the POS & Retail Depth family's SEVEN tables' own-row
  // pair (the 6100000N id block).
  loyalty_programs: [
    "61000001-0000-4000-8000-000000000001",
    "61000001-0000-4000-8000-000000000002",
  ],
  loyalty_accounts: [
    "61000002-0000-4000-8000-000000000001",
    "61000002-0000-4000-8000-000000000002",
  ],
  loyalty_transactions: [
    "61000003-0000-4000-8000-000000000001",
    "61000003-0000-4000-8000-000000000002",
  ],
  gift_cards: [
    "61000004-0000-4000-8000-000000000001",
    "61000004-0000-4000-8000-000000000002",
  ],
  gift_card_transactions: [
    "61000005-0000-4000-8000-000000000001",
    "61000005-0000-4000-8000-000000000002",
  ],
  pos_api_tokens: [
    "61000006-0000-4000-8000-000000000001",
    "61000006-0000-4000-8000-000000000002",
  ],
  pos_hardware_profiles: [
    "61000007-0000-4000-8000-000000000001",
    "61000007-0000-4000-8000-000000000002",
  ],
  // PHASE-058 (W-133, dated 2026-12-08 — same increment as the registry
  // widening): the Enterprise Identity & Governance family's SEVENTEEN
  // tables' own-row pair (the 5800000N id block).
  sso_configurations: [
    "58000001-0000-4000-8000-000000000001",
    "58000001-0000-4000-8000-000000000002",
  ],
  ldap_configurations: [
    "58000002-0000-4000-8000-000000000001",
    "58000002-0000-4000-8000-000000000002",
  ],
  scim_tokens: [
    "58000003-0000-4000-8000-000000000001",
    "58000003-0000-4000-8000-000000000002",
  ],
  user_passkeys: [
    "58000004-0000-4000-8000-000000000001",
    "58000004-0000-4000-8000-000000000002",
  ],
  data_subject_requests: [
    "58000005-0000-4000-8000-000000000001",
    "58000005-0000-4000-8000-000000000002",
  ],
  consent_records: [
    "58000006-0000-4000-8000-000000000001",
    "58000006-0000-4000-8000-000000000002",
  ],
  retention_policies: [
    "58000007-0000-4000-8000-000000000001",
    "58000007-0000-4000-8000-000000000002",
  ],
  internal_audit_programs: [
    "58000008-0000-4000-8000-000000000001",
    "58000008-0000-4000-8000-000000000002",
  ],
  risk_registers: [
    "58000009-0000-4000-8000-000000000001",
    "58000009-0000-4000-8000-000000000002",
  ],
  fraud_rules: [
    "58000010-0000-4000-8000-000000000001",
    "58000010-0000-4000-8000-000000000002",
  ],
  fraud_cases: [
    "58000011-0000-4000-8000-000000000001",
    "58000011-0000-4000-8000-000000000002",
  ],
  sod_rules: [
    "58000012-0000-4000-8000-000000000001",
    "58000012-0000-4000-8000-000000000002",
  ],
  signature_requests: [
    "58000013-0000-4000-8000-000000000001",
    "58000013-0000-4000-8000-000000000002",
  ],
  signature_events: [
    "58000014-0000-4000-8000-000000000001",
    "58000014-0000-4000-8000-000000000002",
  ],
  signing_authority_rules: [
    "58000015-0000-4000-8000-000000000001",
    "58000015-0000-4000-8000-000000000002",
  ],
  board_resolutions: [
    "58000016-0000-4000-8000-000000000001",
    "58000016-0000-4000-8000-000000000002",
  ],
  contract_obligations: [
    "58000017-0000-4000-8000-000000000001",
    "58000017-0000-4000-8000-000000000002",
  ],
  // PHASE-057 (W-117, dated 2026-12-07 — same increment as the registry
  // widening, the 056 W-97 lesson honored): the BI & Analytics family's
  // EIGHT tables' own-row pair (the 5700000N id block).
  report_definitions: [
    "57000001-0000-4000-8000-000000000001",
    "57000001-0000-4000-8000-000000000002",
  ],
  report_views: [
    "57000002-0000-4000-8000-000000000001",
    "57000002-0000-4000-8000-000000000002",
  ],
  report_shares: [
    "57000003-0000-4000-8000-000000000001",
    "57000003-0000-4000-8000-000000000002",
  ],
  dashboard_layouts: [
    "57000004-0000-4000-8000-000000000001",
    "57000004-0000-4000-8000-000000000002",
  ],
  report_schedules: [
    "57000005-0000-4000-8000-000000000001",
    "57000005-0000-4000-8000-000000000002",
  ],
  report_alerts: [
    "57000006-0000-4000-8000-000000000001",
    "57000006-0000-4000-8000-000000000002",
  ],
  kpi_definitions: [
    "57000007-0000-4000-8000-000000000001",
    "57000007-0000-4000-8000-000000000002",
  ],
  kpi_snapshots: [
    "57000008-0000-4000-8000-000000000001",
    "57000008-0000-4000-8000-000000000002",
  ],
  // PHASE-056 (W-97, dated 2026-12-06 — same increment as the registry
  // widening, the 055 W-95 catch's own lesson honored): the payments &
  // commerce family's SEVEN tables' own-row pair (the 5600000N id block).
  bank_feed_imports: [
    "56000007-0000-4000-8000-000000000001",
    "56000007-0000-4000-8000-000000000002",
  ],
  carrier_shipment_events: [
    "56000006-0000-4000-8000-000000000001",
    "56000006-0000-4000-8000-000000000002",
  ],
  carrier_shipments: [
    "56000005-0000-4000-8000-000000000001",
    "56000005-0000-4000-8000-000000000002",
  ],
  commerce_channel_connections: [
    "56000003-0000-4000-8000-000000000001",
    "56000003-0000-4000-8000-000000000002",
  ],
  payment_links: [
    "56000001-0000-4000-8000-000000000001",
    "56000001-0000-4000-8000-000000000002",
  ],
  payment_provider_events: [
    "56000002-0000-4000-8000-000000000001",
    "56000002-0000-4000-8000-000000000002",
  ],
  store_order_staging: [
    "56000004-0000-4000-8000-000000000001",
    "56000004-0000-4000-8000-000000000002",
  ],
  // PHASE-055 (W-95, dated 2026-12-06 — the full-sweep catch, the 054
  // identity-isolation-lag class): the public API & webhooks family's
  // FIVE tables' own-row pair (the 5500000N id block).
  api_ip_allowlists: [
    "55000002-0000-4000-8000-000000000001",
    "55000002-0000-4000-8000-000000000002",
  ],
  api_keys: ["55000001-0000-4000-8000-000000000001", "55000001-0000-4000-8000-000000000002"],
  api_usage_counters: [
    "55000003-0000-4000-8000-000000000001",
    "55000003-0000-4000-8000-000000000002",
  ],
  audit_events: ["eeeeeeee-2000-4000-8000-000000000001", "eeeeeeee-2000-4000-8000-000000000002"],
  memberships: ["ffffffff-0000-4000-8000-000000000001", "ffffffff-0000-4000-8000-000000000002"],
  invitations: ["eeeeeeee-1000-4000-8000-000000000001", "eeeeeeee-1000-4000-8000-000000000002"],
  roles: ["dddddddd-0000-4000-8000-000000000001", "dddddddd-0000-4000-8000-000000000002"],
  role_permissions: [
    "dddddddd-0000-4000-8000-000000000001",
    "dddddddd-0000-4000-8000-000000000002",
  ],
  branches: ["abababab-0000-4000-8000-000000000001", "abababab-0000-4000-8000-000000000002"],
  tenant_settings: ["acacacac-0000-4000-8000-000000000001", "acacacac-0000-4000-8000-000000000002"],
  subscriptions: ["adadadad-0000-4000-8000-000000000001", "adadadad-0000-4000-8000-000000000002"],
  entitlements: ["aeaeaeae-0000-4000-8000-000000000001", "aeaeaeae-0000-4000-8000-000000000002"],
  support_sessions: ["afafafaf-0000-4000-8000-000000000001", "afafafaf-0000-4000-8000-000000000002"],
  accounts: ["b0b0b0b0-0000-4000-8000-000000000001", "b0b0b0b0-0000-4000-8000-000000000002"],
  account_purposes: ["b1b1b1b1-0000-4000-8000-000000000001", "b1b1b1b1-0000-4000-8000-000000000002"],
  uoms: ["b2b2b2b2-0000-4000-8000-000000000001", "b2b2b2b2-0000-4000-8000-000000000002"],
  credit_terms: ["b3b3b3b3-0000-4000-8000-000000000001", "b3b3b3b3-0000-4000-8000-000000000002"],
  price_lists: ["b4b4b4b4-0000-4000-8000-000000000001", "b4b4b4b4-0000-4000-8000-000000000002"],
  partners: ["b5b5b5b5-0000-4000-8000-000000000001", "b5b5b5b5-0000-4000-8000-000000000002"],
  partner_contacts: ["b6b6b6b6-0000-4000-8000-000000000001", "b6b6b6b6-0000-4000-8000-000000000002"],
  partner_addresses: ["b7b7b7b7-0000-4000-8000-000000000001", "b7b7b7b7-0000-4000-8000-000000000002"],
  item_categories: ["b8b8b8b8-0000-4000-8000-000000000001", "b8b8b8b8-0000-4000-8000-000000000002"],
  uom_conversions: ["b9b9b9b9-0000-4000-8000-000000000001", "b9b9b9b9-0000-4000-8000-000000000002"],
  items: ["babababa-0000-4000-8000-000000000001", "babababa-0000-4000-8000-000000000002"],
  barcodes: ["bbbbbbbb-0000-4000-8000-000000000001", "bbbbbbbb-0000-4000-8000-000000000002"],
  price_list_items: ["bcbcbcbc-0000-4000-8000-000000000001", "bcbcbcbc-0000-4000-8000-000000000002"],
  partner_balances: ["bdbdbdbd-0000-4000-8000-000000000001", "bdbdbdbd-0000-4000-8000-000000000002"],
  opening_balance_docs: ["bebebebe-0000-4000-8000-000000000001", "bebebebe-0000-4000-8000-000000000002"],
  file_objects: ["bfbfbfbf-0000-4000-8000-000000000001", "bfbfbfbf-0000-4000-8000-000000000002"],
  import_jobs: ["c0c0c0c0-0000-4000-8000-000000000001", "c0c0c0c0-0000-4000-8000-000000000002"],
  fiscal_years: ["c1c1c1c1-0000-4000-8000-000000000001", "c1c1c1c1-0000-4000-8000-000000000002"],
  fiscal_periods: ["c2c2c2c2-0000-4000-8000-000000000001", "c2c2c2c2-0000-4000-8000-000000000002"],
  exchange_rates: ["c3c3c3c3-0000-4000-8000-000000000001", "c3c3c3c3-0000-4000-8000-000000000002"],
  cost_centers: ["c4c4c4c4-0000-4000-8000-000000000001", "c4c4c4c4-0000-4000-8000-000000000002"],
  recurring_journals: ["c5c5c5c5-0000-4000-8000-000000000001", "c5c5c5c5-0000-4000-8000-000000000002"],
  approval_policies: ["c6c6c6c6-0000-4000-8000-000000000001", "c6c6c6c6-0000-4000-8000-000000000002"],
  numbering_sequences: ["c7c7c7c7-0000-4000-8000-000000000001", "c7c7c7c7-0000-4000-8000-000000000002"],
  number_assignments: ["c8c8c8c8-0000-4000-8000-000000000001", "c8c8c8c8-0000-4000-8000-000000000002"],
  manual_journals: ["c9c9c9c9-0000-4000-8000-000000000001", "c9c9c9c9-0000-4000-8000-000000000002"],
  manual_journal_lines: ["cacacaca-0000-4000-8000-000000000001", "cacacaca-0000-4000-8000-000000000002"],
  journal_templates: ["cbcbcbcb-0000-4000-8000-000000000001", "cbcbcbcb-0000-4000-8000-000000000002"],
  journal_entries: ["cccccccc-0000-4000-8000-000000000001", "cccccccc-0000-4000-8000-000000000002"],
  journal_lines: ["cdcdcdcd-0000-4000-8000-000000000001", "cdcdcdcd-0000-4000-8000-000000000002"],
  partner_subledger_entries: [
    "cececece-0000-4000-8000-000000000001",
    "cececece-0000-4000-8000-000000000002",
  ],
  reconciliation_runs: ["cfcfcfcf-0000-4000-8000-000000000001", "cfcfcfcf-0000-4000-8000-000000000002"],
  // PHASE-008 treasury cluster: [own-A row, own-B row] per table (the B row
  // doubles as the A4/A7 foreign probe target).
  cash_accounts: [
    "d0d0d0d0-0000-4000-8000-000000000001",
    "d0d0d0d0-0000-4000-8000-000000000002",
  ],
  cash_movements: ["d2d2d2d2-0000-4000-8000-000000000001", "d2d2d2d2-0000-4000-8000-000000000002"],
  receipts: ["d3d3d3d3-0000-4000-8000-000000000001", "d3d3d3d3-0000-4000-8000-000000000002"],
  payments: ["d4d4d4d4-0000-4000-8000-000000000001", "d4d4d4d4-0000-4000-8000-000000000002"],
  treasury_allocations: ["d5d5d5d5-0000-4000-8000-000000000001", "d5d5d5d5-0000-4000-8000-000000000002"],
  expense_categories: ["d6d6d6d6-0000-4000-8000-000000000001", "d6d6d6d6-0000-4000-8000-000000000002"],
  expenses: ["d7d7d7d7-0000-4000-8000-000000000001", "d7d7d7d7-0000-4000-8000-000000000002"],
  cash_transfers: ["d8d8d8d8-0000-4000-8000-000000000001", "d8d8d8d8-0000-4000-8000-000000000002"],
  cashier_shifts: ["d9d9d9d9-0000-4000-8000-000000000001", "d9d9d9d9-0000-4000-8000-000000000002"],
  bank_statements: ["dadadada-0000-4000-8000-000000000001", "dadadada-0000-4000-8000-000000000002"],
  bank_statement_lines: ["dbdbdbdb-0000-4000-8000-000000000001", "dbdbdbdb-0000-4000-8000-000000000002"],
  // PHASE-009 tax cluster (migration 0013).
  tax_codes: ["e0e0e0e0-0000-4000-8000-000000000001", "e0e0e0e0-0000-4000-8000-000000000002"],
  tax_registrations: ["e1e1e1e1-0000-4000-8000-000000000001", "e1e1e1e1-0000-4000-8000-000000000002"],
  tax_pack_bindings: ["e2e2e2e2-0000-4000-8000-000000000001", "e2e2e2e2-0000-4000-8000-000000000002"],
  tax_document_summaries: [
    "e3e3e3e3-0000-4000-8000-000000000001",
    "e3e3e3e3-0000-4000-8000-000000000002",
  ],
  vat_returns: ["e4e4e4e4-0000-4000-8000-000000000001", "e4e4e4e4-0000-4000-8000-000000000002"],
  e_invoicing_submissions: [
    "e5e5e5e5-0000-4000-8000-000000000001",
    "e5e5e5e5-0000-4000-8000-000000000002",
  ],
  // PHASE-010 inventory cluster (migrations 0014/0015): warehouses lists
  // the [WH1-A, WH1-B] pair (the transfer fixture's from side); the second
  // warehouses (WH2) exist only for the transfer fixture's to side.
  warehouses: [
    "f0f0f0f0-1000-4000-8000-000000000001",
    "f0f0f0f0-1000-4000-8000-000000000002",
  ],
  item_warehouse_settings: [
    "f1f1f1f1-0000-4000-8000-000000000001",
    "f1f1f1f1-0000-4000-8000-000000000002",
  ],
  stock_moves: ["f4f4f4f4-0000-4000-8000-000000000001", "f4f4f4f4-0000-4000-8000-000000000002"],
  stock_layers: ["f5f5f5f5-0000-4000-8000-000000000001", "f5f5f5f5-0000-4000-8000-000000000002"],
  item_stock: ["f6f6f6f6-0000-4000-8000-000000000001", "f6f6f6f6-0000-4000-8000-000000000002"],
  stock_transfers: [
    "f7f7f7f7-0000-4000-8000-000000000001",
    "f7f7f7f7-0000-4000-8000-000000000002",
  ],
  stock_transfer_lines: [
    "f8f8f8f8-0000-4000-8000-000000000001",
    "f8f8f8f8-0000-4000-8000-000000000002",
  ],
  stock_adjustments: [
    "f9f9f9f9-0000-4000-8000-000000000001",
    "f9f9f9f9-0000-4000-8000-000000000002",
  ],
  stock_reservations: [
    "fafafafa-0000-4000-8000-000000000001",
    "fafafafa-0000-4000-8000-000000000002",
  ],
  item_batches: ["f2f2f2f2-0000-4000-8000-000000000001", "f2f2f2f2-0000-4000-8000-000000000002"],
  item_serials: ["f3f3f3f3-0000-4000-8000-000000000001", "f3f3f3f3-0000-4000-8000-000000000002"],
  stock_counts: ["fbfbfbfb-0000-4000-8000-000000000001", "fbfbfbfb-0000-4000-8000-000000000002"],
  stock_count_lines: [
    "fcfcfcfc-0000-4000-8000-000000000001",
    "fcfcfcfc-0000-4000-8000-000000000002",
  ],
  // PHASE-011 purchasing cluster (migrations 0016/0017): one FK-consistent
  // DRAFT row per registered table per tenant (the B row doubles as the
  // A4/A7 foreign probe target).
  purchase_requests: ["5a5a5a5a-0000-4000-8000-000000000001", "5a5a5a5a-0000-4000-8000-000000000002"],
  purchase_request_lines: ["5b5b5b5b-0000-4000-8000-000000000001", "5b5b5b5b-0000-4000-8000-000000000002"],
  purchase_orders: ["5c5c5c5c-0000-4000-8000-000000000001", "5c5c5c5c-0000-4000-8000-000000000002"],
  purchase_order_lines: ["5d5d5d5d-0000-4000-8000-000000000001", "5d5d5d5d-0000-4000-8000-000000000002"],
  goods_receipts: ["5e5e5e5e-0000-4000-8000-000000000001", "5e5e5e5e-0000-4000-8000-000000000002"],
  goods_receipt_lines: ["5f5f5f5f-0000-4000-8000-000000000001", "5f5f5f5f-0000-4000-8000-000000000002"],
  supplier_invoices: ["60606060-0000-4000-8000-000000000001", "60606060-0000-4000-8000-000000000002"],
  supplier_invoice_lines: ["61616161-0000-4000-8000-000000000001", "61616161-0000-4000-8000-000000000002"],
  debit_notes: ["62626262-0000-4000-8000-000000000001", "62626262-0000-4000-8000-000000000002"],
  debit_note_lines: ["63636363-0000-4000-8000-000000000001", "63636363-0000-4000-8000-000000000002"],
  landed_costs: ["64646464-0000-4000-8000-000000000001", "64646464-0000-4000-8000-000000000002"],
  landed_cost_allocations: ["65656565-0000-4000-8000-000000000001", "65656565-0000-4000-8000-000000000002"],
  purchase_reallocations: ["66666666-0000-4000-8000-000000000001", "66666666-0000-4000-8000-000000000002"],
  purchase_reallocation_lines: ["67676767-0000-4000-8000-000000000001", "67676767-0000-4000-8000-000000000002"],
  // PHASE-012 sales cluster (migrations 0018/0019): one FK-consistent
  // row per registered table per tenant (the B row doubles as the A4/A7
  // foreign probe target).
  sales_reps: ["70707070-0000-4000-8000-000000000001", "70707070-0000-4000-8000-000000000002"],
  quotations: ["71717171-0000-4000-8000-000000000001", "71717171-0000-4000-8000-000000000002"],
  quotation_lines: ["72727272-0000-4000-8000-000000000001", "72727272-0000-4000-8000-000000000002"],
  sales_orders: ["73737373-0000-4000-8000-000000000001", "73737373-0000-4000-8000-000000000002"],
  sales_order_lines: ["74747474-0000-4000-8000-000000000001", "74747474-0000-4000-8000-000000000002"],
  delivery_notes: ["75757575-0000-4000-8000-000000000001", "75757575-0000-4000-8000-000000000002"],
  delivery_note_lines: ["76767676-0000-4000-8000-000000000001", "76767676-0000-4000-8000-000000000002"],
  sales_invoices: ["77777777-0000-4000-8000-000000000001", "77777777-0000-4000-8000-000000000002"],
  sales_invoice_lines: ["78787878-0000-4000-8000-000000000001", "78787878-0000-4000-8000-000000000002"],
  credit_notes: ["79797979-0000-4000-8000-000000000001", "79797979-0000-4000-8000-000000000002"],
  credit_note_lines: ["7a7a7a7a-0000-4000-8000-000000000001", "7a7a7a7a-0000-4000-8000-000000000002"],
  sales_reallocations: ["7b7b7b7b-0000-4000-8000-000000000001", "7b7b7b7b-0000-4000-8000-000000000002"],
  sales_reallocation_lines: ["7c7c7c7c-0000-4000-8000-000000000001", "7c7c7c7c-0000-4000-8000-000000000002"],
  // PHASE-013 reporting cluster (migration 0020): one orchestration row +
  // one template registry row per tenant.
  report_runs: ["0d0d0d0d-0000-4000-8000-000000000001", "0d0d0d0d-0000-4000-8000-000000000002"],
  print_templates: ["0e0e0e0e-0000-4000-8000-000000000001", "0e0e0e0e-0000-4000-8000-000000000002"],
  // PHASE-014 billing cluster (migration 0021).
  subscription_invoices: [
    "1a1a1a1a-0000-4000-8000-000000000001",
    "1a1a1a1a-0000-4000-8000-000000000002",
  ],
  billing_events: ["1b1b1b1b-0000-4000-8000-000000000001", "1b1b1b1b-0000-4000-8000-000000000002"],
  usage_counters: ["1c1c1c1c-0000-4000-8000-000000000001", "1c1c1c1c-0000-4000-8000-000000000002"],
  notifications: ["1d1d1d1d-0000-4000-8000-000000000001", "1d1d1d1d-0000-4000-8000-000000000002"],
  notification_prefs: [
    "1e1e1e1e-0000-4000-8000-000000000001",
    "1e1e1e1e-0000-4000-8000-000000000002",
  ],
  // PHASE-015 industry configuration cluster (migration 0022).
  tenant_industry_config: [
    "21212121-0000-4000-8000-000000000001",
    "21212121-0000-4000-8000-000000000002",
  ],
  item_components: [
    "20202020-0000-4000-8000-000000000001",
    "20202020-0000-4000-8000-000000000002",
  ],
  // PHASE-016 POS cluster (migration 0024). change_log carries no `id`
  // column — its probes key on entity_id (see A1/A2 id-column override).
  pos_terminals: [
    "22222222-0000-4000-8000-000000000001",
    "22222222-0000-4000-8000-000000000002",
  ],
  pos_tables: [
    "23232323-0000-4000-8000-000000000001",
    "23232323-0000-4000-8000-000000000002",
  ],
  pos_checks: [
    "24242424-0000-4000-8000-000000000001",
    "24242424-0000-4000-8000-000000000002",
  ],
  pos_kitchen_tickets: [
    "25252525-0000-4000-8000-000000000001",
    "25252525-0000-4000-8000-000000000002",
  ],
  change_log: [
    "babababa-0000-4000-8000-000000000001",
    "babababa-0000-4000-8000-000000000002",
  ],
  sync_cursors: [
    "26262626-0000-4000-8000-000000000001",
    "26262626-0000-4000-8000-000000000002",
  ],
  // PHASE-020 sync cluster (migration 0029): the soft-delete GC ledger +
  // the push dedupe ledger (both deleteGranted — the retention/GC jobs).
  tombstones: [
    "3c3c3c3c-0000-4000-8000-000000000001",
    "3c3c3c3c-0000-4000-8000-000000000002",
  ],
  inbox_commands: [
    "3d3d3d3d-0000-4000-8000-000000000001",
    "3d3d3d3d-0000-4000-8000-000000000002",
  ],
  // PHASE-017 automotive & distribution cluster (migration 0025).
  vehicles: [
    "27272727-0000-4000-8000-000000000001",
    "27272727-0000-4000-8000-000000000002",
  ],
  job_cards: [
    "28282828-0000-4000-8000-000000000001",
    "28282828-0000-4000-8000-000000000002",
  ],
  job_card_lines: [
    "29292929-0000-4000-8000-000000000001",
    "29292929-0000-4000-8000-000000000002",
  ],
  customer_tiers: [
    "2a2a2a2a-0000-4000-8000-000000000001",
    "2a2a2a2a-0000-4000-8000-000000000002",
  ],
  free_goods_rules: [
    "2b2b2b2b-0000-4000-8000-000000000001",
    "2b2b2b2b-0000-4000-8000-000000000002",
  ],
  routes: [
    "2c2c2c2c-0000-4000-8000-000000000001",
    "2c2c2c2c-0000-4000-8000-000000000002",
  ],
  route_customers: [
    "2d2d2d2d-0000-4000-8000-000000000001",
    "2d2d2d2d-0000-4000-8000-000000000002",
  ],
  route_visits: [
    "2e2e2e2e-0000-4000-8000-000000000001",
    "2e2e2e2e-0000-4000-8000-000000000002",
  ],
  van_stocks: [
    "2f2f2f2f-0000-4000-8000-000000000001",
    "2f2f2f2f-0000-4000-8000-000000000002",
  ],
  rep_settlements: [
    "30303030-0000-4000-8000-000000000001",
    "30303030-0000-4000-8000-000000000002",
  ],
  rep_settlement_lines: [
    "31313131-0000-4000-8000-000000000001",
    "31313131-0000-4000-8000-000000000002",
  ],
  commission_runs: [
    "32323232-0000-4000-8000-000000000001",
    "32323232-0000-4000-8000-000000000002",
  ],
  commission_run_lines: [
    "33333333-0000-4000-8000-000000000001",
    "33333333-0000-4000-8000-000000000002",
  ],
  // PHASE-018 manufacturing cluster (migration 0026).
  bills_of_materials: [
    "34343434-0000-4000-8000-000000000001",
    "34343434-0000-4000-8000-000000000002",
  ],
  bom_lines: [
    "35353535-0000-4000-8000-000000000001",
    "35353535-0000-4000-8000-000000000002",
  ],
  production_orders: [
    "36363636-0000-4000-8000-000000000001",
    "36363636-0000-4000-8000-000000000002",
  ],
  production_order_lines: [
    "37373737-0000-4000-8000-000000000001",
    "37373737-0000-4000-8000-000000000002",
  ],
  production_consumptions: [
    "38383838-0000-4000-8000-000000000001",
    "38383838-0000-4000-8000-000000000002",
  ],
  production_scraps: [
    "39393939-0000-4000-8000-000000000001",
    "39393939-0000-4000-8000-000000000002",
  ],
  inspections: [
    "3a3a3a3a-0000-4000-8000-000000000001",
    "3a3a3a3a-0000-4000-8000-000000000002",
  ],
  // PHASE-019 crm/service-billing cluster (migration 0027).
  projects: [
    "a1a1a1a1-0000-4000-8000-000000000001",
    "a1a1a1a1-0000-4000-8000-000000000002",
  ],
  leads: [
    "91919191-0000-4000-8000-000000000001",
    "91919191-0000-4000-8000-000000000002",
  ],
  crm_tasks: [
    "92929292-0000-4000-8000-000000000001",
    "92929292-0000-4000-8000-000000000002",
  ],
  crm_activities: [
    "93939393-0000-4000-8000-000000000001",
    "93939393-0000-4000-8000-000000000002",
  ],
  service_contracts: [
    "94949494-0000-4000-8000-000000000001",
    "94949494-0000-4000-8000-000000000002",
  ],
  contract_billing_schedule: [
    "95959595-0000-4000-8000-000000000001",
    "95959595-0000-4000-8000-000000000002",
  ],
  contract_invoices: [
    "96969696-0000-4000-8000-000000000001",
    "96969696-0000-4000-8000-000000000002",
  ],
  contract_advances: [
    "97979797-0000-4000-8000-000000000001",
    "97979797-0000-4000-8000-000000000002",
  ],
  service_orders: [
    "98989898-0000-4000-8000-000000000001",
    "98989898-0000-4000-8000-000000000002",
  ],
  service_order_lines: [
    "99999999-0000-4000-8000-000000000001",
    "99999999-0000-4000-8000-000000000002",
  ],
  crm_time_entries: [
    "a0a0a0a0-0000-4000-8000-000000000001",
    "a0a0a0a0-0000-4000-8000-000000000002",
  ],
  // PHASE-023 external-integrations cluster (migration 0035): the S-10
  // certificates + usage audit + rollout flags + parked bank lines +
  // commerce staging + payout batches.
  e_invoicing_certificates: [
    "a2a2a2a2-0000-4000-8000-000000000001",
    "a2a2a2a2-0000-4000-8000-000000000002",
  ],
  e_invoicing_certificate_usage: [
    "a3a3a3a3-0000-4000-8000-000000000001",
    "a3a3a3a3-0000-4000-8000-000000000002",
  ],
  e_invoicing_adapter_settings: [
    "a4a4a4a4-0000-4000-8000-000000000001",
    "a4a4a4a4-0000-4000-8000-000000000002",
  ],
  bank_statement_parked_lines: [
    "a5a5a5a5-0000-4000-8000-000000000001",
    "a5a5a5a5-0000-4000-8000-000000000002",
  ],
  // PHASE-024 security hardening cluster (migration 0036).
  tenant_offboarding: [
    "a9a9a9a9-0000-4000-8000-000000000001",
    "a9a9a9a9-0000-4000-8000-000000000002",
  ],
  commerce_channel_orders: [
    "a6a6a6a6-0000-4000-8000-000000000001",
    "a6a6a6a6-0000-4000-8000-000000000002",
  ],
  commerce_channel_imports: [
    "a7a7a7a7-0000-4000-8000-000000000001",
    "a7a7a7a7-0000-4000-8000-000000000002",
  ],
  billing_payouts: [
    "a8a8a8a8-0000-4000-8000-000000000001",
    "a8a8a8a8-0000-4000-8000-000000000002",
  ],
  // PHASE-026 fixed-assets cluster (migration 0037): the fa-prefixed
  // hex ids (fa0=categories, fa1=assets, fa2=runs, fa3=lines,
  // fa4=disposals, fa5=revaluations — the B row doubles as the A4/A7
  // foreign probe target).
  asset_categories: [
    "fa0a0a0a-0000-4000-8000-000000000001",
    "fa0a0a0a-0000-4000-8000-000000000002",
  ],
  assets: ["fa1a1a1a-0000-4000-8000-000000000001", "fa1a1a1a-0000-4000-8000-000000000002"],
  depreciation_runs: [
    "fa2a2a2a-0000-4000-8000-000000000001",
    "fa2a2a2a-0000-4000-8000-000000000002",
  ],
  depreciation_lines: [
    "fa3a3a3a-0000-4000-8000-000000000001",
    "fa3a3a3a-0000-4000-8000-000000000002",
  ],
  asset_disposals: [
    "fa4a4a4a-0000-4000-8000-000000000001",
    "fa4a4a4a-0000-4000-8000-000000000002",
  ],
  asset_revaluations: [
    "fa5a5a5a-0000-4000-8000-000000000001",
    "fa5a5a5a-0000-4000-8000-000000000002",
  ],
  // PHASE-027 (0038): the notes & installments cluster — the B row doubles
  // as the A4/A7 foreign probe target.
  notes: ["a0270271-0000-4000-8000-000000000001", "a0270271-0000-4000-8000-000000000002"],
  note_events: [
    "b0270271-0000-4000-8000-000000000001",
    "b0270271-0000-4000-8000-000000000002",
  ],
  installment_plans: [
    "c0270271-0000-4000-8000-000000000001",
    "c0270271-0000-4000-8000-000000000002",
  ],
  installment_lines: [
    "d0270271-0000-4000-8000-000000000001",
    "d0270271-0000-4000-8000-000000000002",
  ],
  // PHASE-028 (0039): the budgeting cluster — the B row doubles as the
  // A4/A7 foreign probe target.
  budgets: ["e0280281-0000-4000-8000-000000000001", "e0280281-0000-4000-8000-000000000002"],
  budget_lines: [
    "f0280281-0000-4000-8000-000000000001",
    "f0280281-0000-4000-8000-000000000002",
  ],
  // PHASE-029 (0040): the payroll cluster — the B rows double as the
  // A4/A7 foreign probe targets.
  salary_structures: ["a0290291-0000-4000-8000-000000000001", "a0290291-0000-4000-8000-000000000002"],
  salary_components: ["b0290291-0000-4000-8000-000000000001", "b0290291-0000-4000-8000-000000000002"],
  employees: ["c0290291-0000-4000-8000-000000000001", "c0290291-0000-4000-8000-000000000002"],
  payroll_runs: ["d0290291-0000-4000-8000-000000000001", "d0290291-0000-4000-8000-000000000002"],
  payroll_run_lines: ["e0290291-0000-4000-8000-000000000001", "e0290291-0000-4000-8000-000000000002"],
  employee_loans: ["f0290291-0000-4000-8000-000000000001", "f0290291-0000-4000-8000-000000000002"],
  employee_loan_lines: ["0a290291-0000-4000-8000-000000000001", "0a290291-0000-4000-8000-000000000002"],
  // PHASE-035 gate repair (recorded): the 0041 consolidation cluster — the B
  // rows double as the A4/A7 foreign probe targets (registered late; the
  // fresh-chain A-suite had never run to catch the omission).
  consolidation_groups: ["a0410411-0000-4000-8000-000000000001", "a0410411-0000-4000-8000-000000000002"],
  group_entities: ["b0410411-0000-4000-8000-000000000001", "b0410411-0000-4000-8000-000000000002"],
  elimination_entries: ["c0410411-0000-4000-8000-000000000001", "c0410411-0000-4000-8000-000000000002"],
  consolidation_runs: ["d0410411-0000-4000-8000-000000000001", "d0410411-0000-4000-8000-000000000002"],
  custom_picklists: ["b3603636-0000-4000-8000-000000000001", "b3603636-0000-4000-8000-000000000002"],
  custom_picklist_options: ["c3603636-0000-4000-8000-000000000001", "c3603636-0000-4000-8000-000000000002"],
  custom_field_definitions: ["a3603636-0000-4000-8000-000000000001", "a3603636-0000-4000-8000-000000000002"],
  custom_field_values: ["d3603636-0000-4000-8000-000000000001", "d3603636-0000-4000-8000-000000000002"],
  form_layouts: ["e3603636-0000-4000-8000-000000000001", "e3603636-0000-4000-8000-000000000002"],
  // PHASE-037 (0050): the ZATCA device registry — the B row doubles as
  // the A4/A7 foreign probe target (the consolidation/036 pattern).
  zatca_devices: ["a0370370-0000-4000-8000-000000000001", "a0370370-0000-4000-8000-000000000002"],
  // PHASE-038 (0051–0054): the sourcing cluster — the B rows double as
  // the A4/A7 foreign probe targets (the same pattern).
  rfqs: ["a0388038-0000-4000-8000-000000000001", "a0388038-0000-4000-8000-000000000002"],
  rfq_lines: ["b0388038-0000-4000-8000-000000000001", "b0388038-0000-4000-8000-000000000002"],
  supplier_quotes: ["c0388038-0000-4000-8000-000000000001", "c0388038-0000-4000-8000-000000000002"],
  supplier_quotes_lines: ["d0388038-0000-4000-8000-000000000001", "d0388038-0000-4000-8000-000000000002"],
  quote_comparisons: ["e0388038-0000-4000-8000-000000000001", "e0388038-0000-4000-8000-000000000002"],
  blanket_orders: ["f0388038-0000-4000-8000-000000000001", "f0388038-0000-4000-8000-000000000002"],
  blanket_releases: ["a1388038-0000-4000-8000-000000000001", "a1388038-0000-4000-8000-000000000002"],
  supplier_ratings: ["b1388038-0000-4000-8000-000000000001", "b1388038-0000-4000-8000-000000000002"],
  approved_supplier_items: ["c1388038-0000-4000-8000-000000000001", "c1388038-0000-4000-8000-000000000002"],
  supplier_advances: ["d1388038-0000-4000-8000-000000000001", "d1388038-0000-4000-8000-000000000002"],
  early_payment_discount_terms: ["e1388038-0000-4000-8000-000000000001", "e1388038-0000-4000-8000-000000000002"],
  capex_requests: ["f1388038-0000-4000-8000-000000000001", "f1388038-0000-4000-8000-000000000002"],
  tender_intakes: ["a2388038-0000-4000-8000-000000000001", "a2388038-0000-4000-8000-000000000002"],
  // PHASE-039 returns & collections (0055–0059)
  dunning_policies: ["3a3a3a39-0000-4000-8000-000000000001", "3a3a3a39-0000-4000-8000-000000000002"],
  return_authorizations: ["3b3b3b39-0000-4000-8000-000000000001", "3b3b3b39-0000-4000-8000-000000000002"],
  return_authorization_lines: ["3c3c3c39-0000-4000-8000-000000000001", "3c3c3c39-0000-4000-8000-000000000002"],
  warranty_registrations: ["3d3d3d39-0000-4000-8000-000000000001", "3d3d3d39-0000-4000-8000-000000000002"],
  dunning_letters: ["3e3e3e39-0000-4000-8000-000000000001", "3e3e3e39-0000-4000-8000-000000000002"],
  collection_actions: ["3f3f3f39-0000-4000-8000-000000000001", "3f3f3f39-0000-4000-8000-000000000002"],
  collection_agencies: ["40404039-0000-4000-8000-000000000001", "40404039-0000-4000-8000-000000000002"],
  collection_referrals: ["41414139-0000-4000-8000-000000000001", "41414139-0000-4000-8000-000000000002"],
  supplier_return_authorizations: ["42424239-0000-4000-8000-000000000001", "42424239-0000-4000-8000-000000000002"],
  supplier_return_authorization_lines: ["43434339-0000-4000-8000-000000000001", "43434339-0000-4000-8000-000000000002"],
  // PHASE-040 data-onboarding substrate (0060)
  import_mappings: ["44444440-0000-4000-8000-000000000001", "44444440-0000-4000-8000-000000000002"],
  // PHASE-041 communications hub (0064)
  message_templates: ["45454541-0000-4000-8000-000000000001", "45454541-0000-4000-8000-000000000002"],
  outbound_messages: ["46464641-0000-4000-8000-000000000001", "46464641-0000-4000-8000-000000000002"],
  notification_preferences: ["47474741-0000-4000-8000-000000000001", "47474741-0000-4000-8000-000000000002"],
  // communication_log owns FOUR fixture rows (MESSAGE + CALL per tenant);
  // the A-suite probes key on `id` — the MESSAGE rows are the OWN_ROW pair.
  communication_log: ["48484841-0000-4000-8000-000000000001", "48484841-0000-4000-8000-000000000002"],
  // PHASE-042 manufacturing-execution cluster (0065/0066)
  // PHASE-055 (W-95, dated 2026-12-06 — the full-sweep catch): the
  // public API & webhooks family's FIVE tables' own-row pair (the
  // 5500000N id block, alphabetized before work_centers).
  webhook_deliveries: [
    "55000005-0000-4000-8000-000000000001",
    "55000005-0000-4000-8000-000000000002",
  ],
  webhook_endpoints: [
    "55000004-0000-4000-8000-000000000001",
    "55000004-0000-4000-8000-000000000002",
  ],
  work_centers: ["49494942-0000-4000-8000-000000000001", "49494942-0000-4000-8000-000000000002"],
  routings: ["4a4a4a42-0000-4000-8000-000000000001", "4a4a4a42-0000-4000-8000-000000000002"],
  routing_operations: ["4b4b4b42-0000-4000-8000-000000000001", "4b4b4b42-0000-4000-8000-000000000002"],
  production_order_operations: [
    "4c4c4c42-0000-4000-8000-000000000001",
    "4c4c4c42-0000-4000-8000-000000000002",
  ],
  rework_orders: ["4d4d4d42-0000-4000-8000-000000000001", "4d4d4d42-0000-4000-8000-000000000002"],
  downtime_records: ["4e4e4e42-0000-4000-8000-000000000001", "4e4e4e42-0000-4000-8000-000000000002"],
  item_standard_costs: ["4f4f4f42-0000-4000-8000-000000000001", "4f4f4f42-0000-4000-8000-000000000002"],
  warehouse_zones: ["51515151-0000-4000-8000-000000000001", "51515151-0000-4000-8000-000000000002"],
  warehouse_aisles: ["52525252-0000-4000-8000-000000000001", "52525252-0000-4000-8000-000000000002"],
  warehouse_racks: ["53535353-0000-4000-8000-000000000001", "53535353-0000-4000-8000-000000000002"],
  warehouse_bins: ["54545454-0000-4000-8000-000000000001", "54545454-0000-4000-8000-000000000002"],
  lpns: ["55555555-0000-4000-8000-000000000001", "55555555-0000-4000-8000-000000000002"],
  bin_contents: ["56565656-0000-4000-8000-000000000001", "56565656-0000-4000-8000-000000000002"],
  returnable_packaging: ["57575757-0000-4000-8000-000000000001", "57575757-0000-4000-8000-000000000002"],
  returnable_packaging_movements: ["58585858-0000-4000-8000-000000000001", "58585858-0000-4000-8000-000000000002"],
  putaway_rules: ["59595959-0000-4000-8000-000000000001", "59595959-0000-4000-8000-000000000002"],
  pick_strategies: ["5a5a5a5a-0000-4000-8000-000000000001", "5a5a5a5a-0000-4000-8000-000000000002"],
  pick_waves: ["5b5b5b5b-0000-4000-8000-000000000001", "5b5b5b5b-0000-4000-8000-000000000002"],
  pick_tasks: ["5c5c5c5c-0000-4000-8000-000000000001", "5c5c5c5c-0000-4000-8000-000000000002"],
  cycle_count_schedules: ["5d5d5d5d-0000-4000-8000-000000000001", "5d5d5d5d-0000-4000-8000-000000000002"],
  cycle_count_documents: ["5e5e5e5e-0000-4000-8000-000000000001", "5e5e5e5e-0000-4000-8000-000000000002"],
  cycle_count_lines: ["5f5f5f5f-0000-4000-8000-000000000001", "5f5f5f5f-0000-4000-8000-000000000002"],
  abc_classifications: ["60606060-0000-4000-8000-000000000001", "60606060-0000-4000-8000-000000000002"],
  serial_movements: ["61616161-0000-4000-8000-000000000001", "61616161-0000-4000-8000-000000000002"],
  transfer_pricing_policies: ["62626262-0000-4000-8000-000000000001", "62626262-0000-4000-8000-000000000002"],
  transit_exceptions: ["63636363-0000-4000-8000-000000000001", "63636363-0000-4000-8000-000000000002"],
  inventory_alert_jobs: ["64646464-0000-4000-8000-000000000001", "64646464-0000-4000-8000-000000000002"],
  warehouse_kit_orders: ["65656565-0000-4000-8000-000000000001", "65656565-0000-4000-8000-000000000002"],
  warehouse_kit_lines: ["66666666-0000-4000-8000-000000000001", "66666666-0000-4000-8000-000000000002"],
  // PHASE-043 MRP & Planning cluster (0074…0077)
  mps_entries: ["67676767-0000-4000-8000-000000000001", "67676767-0000-4000-8000-000000000002"],
  bom_substitutions: ["68686868-0000-4000-8000-000000000001", "68686868-0000-4000-8000-000000000002"],
  bom_outputs: ["69696969-0000-4000-8000-000000000001", "69696969-0000-4000-8000-000000000002"],
  bill_of_resources: ["6a6a6a6a-0000-4000-8000-000000000001", "6a6a6a6a-0000-4000-8000-000000000002"],
  mrp_runs: ["6b6b6b6b-0000-4000-8000-000000000001", "6b6b6b6b-0000-4000-8000-000000000002"],
  mrp_demand_lines: ["6c6c6c6c-0000-4000-8000-000000000001", "6c6c6c6c-0000-4000-8000-000000000002"],
  mrp_supply_lines: ["6d6d6d6d-0000-4000-8000-000000000001", "6d6d6d6d-0000-4000-8000-000000000002"],
  mrp_suggestions: ["6e6e6e6e-0000-4000-8000-000000000001", "6e6e6e6e-0000-4000-8000-000000000002"],
  contract_mfg_orders: ["6f6f6f6f-0000-4000-8000-000000000001", "6f6f6f6f-0000-4000-8000-000000000002"],
  contract_mfg_moves: ["70707070-0000-4000-8000-000000000001", "70707070-0000-4000-8000-000000000002"],
  shifts: ["71717171-0000-4000-8000-000000000001", "71717171-0000-4000-8000-000000000002"],
  shift_rotations: ["72727272-0000-4000-8000-000000000001", "72727272-0000-4000-8000-000000000002"],
  attendance_records: ["73737373-0000-4000-8000-000000000001", "73737373-0000-4000-8000-000000000002"],
  overtime_rules: ["74747474-0000-4000-8000-000000000001", "74747474-0000-4000-8000-000000000002"],
  overtime_entries: ["75757575-0000-4000-8000-000000000001", "75757575-0000-4000-8000-000000000002"],
  leave_types: ["76767676-0000-4000-8000-000000000001", "76767676-0000-4000-8000-000000000002"],
  leave_balances: ["77777777-0000-4000-8000-000000000001", "77777777-0000-4000-8000-000000000002"],
  leave_requests: ["78787878-0000-4000-8000-000000000001", "78787878-0000-4000-8000-000000000002"],
  holiday_calendars: ["79797979-0000-4000-8000-000000000001", "79797979-0000-4000-8000-000000000002"],
  holidays: ["7a7a7a7a-0000-4000-8000-000000000001", "7a7a7a7a-0000-4000-8000-000000000002"],
  attendance_import_batches: ["7b7b7b7b-0000-4000-8000-000000000001", "7b7b7b7b-0000-4000-8000-000000000002"],
  attendance_import_anomalies: ["7c7c7c7c-0000-4000-8000-000000000001", "7c7c7c7c-0000-4000-8000-000000000002"],
  statutory_contribution_profiles: ["7d7d7d7d-0000-4000-8000-000000000001", "7d7d7d7d-0000-4000-8000-000000000002"],
  payroll_tax_brackets: ["7e7e7e7e-0000-4000-8000-000000000001", "7e7e7e7e-0000-4000-8000-000000000002"],
  eosb_rules: ["7f7f7f7f-0000-4000-8000-000000000001", "7f7f7f7f-0000-4000-8000-000000000002"],
  eosb_calculations: ["80808080-0000-4000-8000-000000000001", "80808080-0000-4000-8000-000000000002"],
  // PHASE-047 (CR-17, migrations 0095–0097): the talent cluster's
  // fourteen rows.
  performance_cycles: ["81818181-0000-4000-8000-000000000001", "81818181-0000-4000-8000-000000000002"],
  performance_reviews: ["82828282-0000-4000-8000-000000000001", "82828282-0000-4000-8000-000000000002"],
  competencies: ["83838383-0000-4000-8000-000000000001", "83838383-0000-4000-8000-000000000002"],
  competency_levels: ["84848484-0000-4000-8000-000000000001", "84848484-0000-4000-8000-000000000002"],
  goals: ["85858585-0000-4000-8000-000000000001", "85858585-0000-4000-8000-000000000002"],
  vacancies: ["86868686-0000-4000-8000-000000000001", "86868686-0000-4000-8000-000000000002"],
  applicants: ["87878787-0000-4000-8000-000000000001", "87878787-0000-4000-8000-000000000002"],
  interviews: ["88888888-0000-4000-8000-000000000001", "88888888-0000-4000-8000-000000000002"],
  training_programs: ["89898989-0000-4000-8000-000000000001", "89898989-0000-4000-8000-000000000002"],
  training_enrollments: ["8a8a8a8a-0000-4000-8000-000000000001", "8a8a8a8a-0000-4000-8000-000000000002"],
  certifications: ["8b8b8b8b-0000-4000-8000-000000000001", "8b8b8b8b-0000-4000-8000-000000000002"],
  org_units: ["8c8c8c8c-0000-4000-8000-000000000001", "8c8c8c8c-0000-4000-8000-000000000002"],
  positions: ["8d8d8d8d-0000-4000-8000-000000000001", "8d8d8d8d-0000-4000-8000-000000000002"],
  employee_documents: ["8e8e8e8e-0000-4000-8000-000000000001", "8e8e8e8e-0000-4000-8000-000000000002"],
  // PHASE-047 (W-3, migration 0099): the sweep's registration rows.
  hr_alert_jobs: ["8f8f8f8f-0000-4000-8000-000000000001", "8f8f8f8f-0000-4000-8000-000000000002"],
  // PHASE-048 (CR-18, migrations 0100–0103): the projects cluster — the
  // ELEVEN new tables' representative rows (retention_accounts owns TWO
  // fixture rows per tenant — the CUSTOMER register row is the OWN_ROW
  // pair, the SUBCONTRACTOR row rides the -1000- variant, the warehouses
  // two-row precedent).
  project_wbs_tasks: ["9b9b9b9b-0000-4000-8000-000000000001", "9b9b9b9b-0000-4000-8000-000000000002"],
  project_budgets: ["9c9c9c9c-0000-4000-8000-000000000001", "9c9c9c9c-0000-4000-8000-000000000002"],
  project_budget_lines: ["9d9d9d9d-0000-4000-8000-000000000001", "9d9d9d9d-0000-4000-8000-000000000002"],
  project_resource_allocations: ["9e9e9e9e-0000-4000-8000-000000000001", "9e9e9e9e-0000-4000-8000-000000000002"],
  change_orders: ["9f9f9f9f-0000-4000-8000-000000000001", "9f9f9f9f-0000-4000-8000-000000000002"],
  subcontractor_agreements: ["e6e6e6e6-0000-4000-8000-000000000001", "e6e6e6e6-0000-4000-8000-000000000002"],
  subcontractor_certificates: ["e7e7e7e7-0000-4000-8000-000000000001", "e7e7e7e7-0000-4000-8000-000000000002"],
  retention_accounts: ["e8e8e8e8-0000-4000-8000-000000000001", "e8e8e8e8-0000-4000-8000-000000000002"],
  progress_certificates: ["e9e9e9e9-0000-4000-8000-000000000001", "e9e9e9e9-0000-4000-8000-000000000002"],
  service_visits: ["eaeaeaea-0000-4000-8000-000000000001", "eaeaeaea-0000-4000-8000-000000000002"],
  ias23_capitalizations: ["ebebebeb-0000-4000-8000-000000000001", "ebebebeb-0000-4000-8000-000000000002"],
  // PHASE-049 (CR-19 — the CMMS cluster, migrations 0105–0107): the
  // fc-prefixed ids (the fa-prefix precedent — the B row doubles as the
  // A4/A7 foreign probe target).
  maintenance_plans: ["fc0c0c0c-0000-4000-8000-000000000001", "fc0c0c0c-0000-4000-8000-000000000002"],
  maintenance_plan_tasks: ["fc1c1c1c-0000-4000-8000-000000000001", "fc1c1c1c-0000-4000-8000-000000000002"],
  maintenance_work_orders: ["fc2c2c2c-0000-4000-8000-000000000001", "fc2c2c2c-0000-4000-8000-000000000002"],
  asset_meters: ["fc3c3c3c-0000-4000-8000-000000000001", "fc3c3c3c-0000-4000-8000-000000000002"],
  asset_meter_readings: ["fc4c4c4c-0000-4000-8000-000000000001", "fc4c4c4c-0000-4000-8000-000000000002"],
  asset_spares: ["fc5c5c5c-0000-4000-8000-000000000001", "fc5c5c5c-0000-4000-8000-000000000002"],
  asset_tags: ["fc6c6c6c-0000-4000-8000-000000000001", "fc6c6c6c-0000-4000-8000-000000000002"],
  asset_transfers: ["fc7c7c7c-0000-4000-8000-000000000001", "fc7c7c7c-0000-4000-8000-000000000002"],
  // PHASE-049 (W-17, migration 0109 — the engine's two line tables; the
  // fc8/fc9 prefixes continue the fc family).
  maintenance_cost_lines: [
    "fc8c8c8c-0000-4000-8000-000000000001",
    "fc8c8c8c-0000-4000-8000-000000000002",
  ],
  maintenance_work_order_steps: [
    "fc9c9c9c-0000-4000-8000-000000000001",
    "fc9c9c9c-0000-4000-8000-000000000002",
  ],
  // PHASE-050 (CR-20 — QMS): the fd family (one OWN row per tenant per
  // table — the default EXPECTED_ROWS_PER_TENANT of 1 each).
  quality_specifications: [
    "fd0d0d0d-0000-4000-8000-000000000001",
    "fd0d0d0d-0000-4000-8000-000000000002",
  ],
  spc_measurements: ["fd1d1d1d-0000-4000-8000-000000000001", "fd1d1d1d-0000-4000-8000-000000000002"],
  ncr_records: ["fd2d2d2d-0000-4000-8000-000000000001", "fd2d2d2d-0000-4000-8000-000000000002"],
  capa_records: ["fd3d3d3d-0000-4000-8000-000000000001", "fd3d3d3d-0000-4000-8000-000000000002"],
  complaints: ["fd4d4d4d-0000-4000-8000-000000000001", "fd4d4d4d-0000-4000-8000-000000000002"],
  calibration_records: [
    "fd5d5d5d-0000-4000-8000-000000000001",
    "fd5d5d5d-0000-4000-8000-000000000002",
  ],
  supplier_quality_scores: [
    "fd6d6d6d-0000-4000-8000-000000000001",
    "fd6d6d6d-0000-4000-8000-000000000002",
  ],
  coa_documents: ["fd7d7d7d-0000-4000-8000-000000000001", "fd7d7d7d-0000-4000-8000-000000000002"],
  batch_quality_holds: [
    "fd8d8d8d-0000-4000-8000-000000000001",
    "fd8d8d8d-0000-4000-8000-000000000002",
  ],
  recall_registry: ["fd9d9d9d-0000-4000-8000-000000000001", "fd9d9d9d-0000-4000-8000-000000000002"],
  quality_management_reviews: [
    "fdadadad-0000-4000-8000-000000000001",
    "fdadadad-0000-4000-8000-000000000002",
  ],
  hazard_registers: ["fdbdbdbd-0000-4000-8000-000000000001", "fdbdbdbd-0000-4000-8000-000000000002"],
  // PHASE-051 (CR-21 — Foreign Trade & Logistics): the fe family (one
  // OWN row per tenant per table — the default
  // EXPECTED_ROWS_PER_TENANT of 1 each).
  letters_of_credit: [
    "fe1e1e1e-0000-4000-8000-000000000001",
    "fe1e1e1e-0000-4000-8000-000000000002",
  ],
  lc_amendments: ["fe2e2e2e-0000-4000-8000-000000000001", "fe2e2e2e-0000-4000-8000-000000000002"],
  lc_documents: ["fe3e3e3e-0000-4000-8000-000000000001", "fe3e3e3e-0000-4000-8000-000000000002"],
  documentary_collections: [
    "fe4e4e4e-0000-4000-8000-000000000001",
    "fe4e4e4e-0000-4000-8000-000000000002",
  ],
  incoterms: ["fe5e5e5e-0000-4000-8000-000000000001", "fe5e5e5e-0000-4000-8000-000000000002"],
  bills_of_lading: ["fe6e6e6e-0000-4000-8000-000000000001", "fe6e6e6e-0000-4000-8000-000000000002"],
  packing_lists: ["fe7e7e7e-0000-4000-8000-000000000001", "fe7e7e7e-0000-4000-8000-000000000002"],
  certificates_of_origin: [
    "fe8e8e8e-0000-4000-8000-000000000001",
    "fe8e8e8e-0000-4000-8000-000000000002",
  ],
  customs_declarations: [
    "fe9e9e9e-0000-4000-8000-000000000001",
    "fe9e9e9e-0000-4000-8000-000000000002",
  ],
  customs_declaration_lines: [
    "feaeaeae-0000-4000-8000-000000000001",
    "feaeaeae-0000-4000-8000-000000000002",
  ],
  hs_code_registry: ["febebebe-0000-4000-8000-000000000001", "febebebe-0000-4000-8000-000000000002"],
  bonded_warehouse_moves: [
    "fececece-0000-4000-8000-000000000001",
    "fececece-0000-4000-8000-000000000002",
  ],
  duty_drawback_claims: [
    "fededede-0000-4000-8000-000000000001",
    "fededede-0000-4000-8000-000000000002",
  ],
  shipment_tracking_events: [
    "feeeeeee-0000-4000-8000-000000000001",
    "feeeeeee-0000-4000-8000-000000000002",
  ],
  workflow_definitions: [
    "ff1e1e1e-0000-4000-8000-000000000001",
    "ff1e1e1e-0000-4000-8000-000000000002",
  ],
  workflow_steps: [
    "ff2e2e2e-0000-4000-8000-000000000001",
    "ff2e2e2e-0000-4000-8000-000000000002",
  ],
  workflow_instances: [
    "ff3e3e3e-0000-4000-8000-000000000001",
    "ff3e3e3e-0000-4000-8000-000000000002",
  ],
  workflow_step_instances: [
    "ff4e4e4e-0000-4000-8000-000000000001",
    "ff4e4e4e-0000-4000-8000-000000000002",
  ],
  delegations: [
    "ff5e5e5e-0000-4000-8000-000000000001",
    "ff5e5e5e-0000-4000-8000-000000000002",
  ],
  escalation_events: [
    "ff6e6e6e-0000-4000-8000-000000000001",
    "ff6e6e6e-0000-4000-8000-000000000002",
  ],
  // PHASE-053 (W-52): the depth cluster's twenty-two fixture pairs.
  analytic_dimension_definitions: [
    "53000001-0000-4000-8000-000000000001",
    "53000001-0000-4000-8000-000000000002",
  ],
  cost_center_hierarchies: [
    "53000002-0000-4000-8000-000000000001",
    "53000002-0000-4000-8000-000000000002",
  ],
  fx_revaluation_runs: [
    "53000003-0000-4000-8000-000000000001",
    "53000003-0000-4000-8000-000000000002",
  ],
  fx_revaluation_lines: [
    "53000004-0000-4000-8000-000000000001",
    "53000004-0000-4000-8000-000000000002",
  ],
  fx_hedge_contracts: [
    "53000005-0000-4000-8000-000000000001",
    "53000005-0000-4000-8000-000000000002",
  ],
  partner_netting_documents: [
    "53000006-0000-4000-8000-000000000001",
    "53000006-0000-4000-8000-000000000002",
  ],
  partner_netting_applications: [
    "53000007-0000-4000-8000-000000000001",
    "53000007-0000-4000-8000-000000000002",
  ],
  intercompany_vouchers: [
    "53000008-0000-4000-8000-000000000001",
    "53000008-0000-4000-8000-000000000002",
  ],
  intercompany_voucher_legs: [
    "53000009-0000-4000-8000-000000000001",
    "53000009-0000-4000-8000-000000000002",
  ],
  bank_guarantees: [
    "5300000a-0000-4000-8000-000000000001",
    "5300000a-0000-4000-8000-000000000002",
  ],
  vault_registers: [
    "5300000b-0000-4000-8000-000000000001",
    "5300000b-0000-4000-8000-000000000002",
  ],
  vault_transactions: [
    "5300000c-0000-4000-8000-000000000001",
    "5300000c-0000-4000-8000-000000000002",
  ],
  custody_documents: [
    "5300000d-0000-4000-8000-000000000001",
    "5300000d-0000-4000-8000-000000000002",
  ],
  cash_flow_forecasts: [
    "5300000e-0000-4000-8000-000000000001",
    "5300000e-0000-4000-8000-000000000002",
  ],
  cash_flow_forecast_lines: [
    "5300000f-0000-4000-8000-000000000001",
    "5300000f-0000-4000-8000-000000000002",
  ],
  split_payment_allocments: [
    "53000010-0000-4000-8000-000000000001",
    "53000010-0000-4000-8000-000000000002",
  ],
  travel_requests: [
    "53000011-0000-4000-8000-000000000001",
    "53000011-0000-4000-8000-000000000002",
  ],
  per_diem_policies: [
    "53000012-0000-4000-8000-000000000001",
    "53000012-0000-4000-8000-000000000002",
  ],
  mileage_rates: [
    "53000013-0000-4000-8000-000000000001",
    "53000013-0000-4000-8000-000000000002",
  ],
  corporate_cards: [
    "53000014-0000-4000-8000-000000000001",
    "53000014-0000-4000-8000-000000000002",
  ],
  accounting_books: [
    "53000015-0000-4000-8000-000000000001",
    "53000015-0000-4000-8000-000000000002",
  ],
  ic_trade_links: [
    "53000016-0000-4000-8000-000000000001",
    "53000016-0000-4000-8000-000000000002",
  ],
  custody_settlements: [
    "53000017-0000-4000-8000-000000000001",
    "53000017-0000-4000-8000-000000000002",
  ],
  card_charge_splits: [
    "53000018-0000-4000-8000-000000000001",
    "53000018-0000-4000-8000-000000000002",
  ],
  closing_checklists: [
    "53000019-0000-4000-8000-000000000001",
    "53000019-0000-4000-8000-000000000002",
  ],
  closing_checklist_items: [
    "5300001a-0000-4000-8000-000000000001",
    "5300001a-0000-4000-8000-000000000002",
  ],
  // PHASE-054 (W-67, migrations 0147–0151) — the tax & corporate
  // compliance family (the closure sweep's honest catch: the registry
  // carried the fourteen from W-67 but the OWN_ROW/seed/attack triple
  // lagged — the full-suite law caught it at W-81's closure sweep).
  tax_provision_runs: [
    "54000001-0000-4000-8000-000000000001",
    "54000001-0000-4000-8000-000000000002",
  ],
  tax_provision_lines: [
    "54000002-0000-4000-8000-000000000001",
    "54000002-0000-4000-8000-000000000002",
  ],
  tax_declarations: [
    "54000003-0000-4000-8000-000000000001",
    "54000003-0000-4000-8000-000000000002",
  ],
  withholding_tax_rules: [
    "54000004-0000-4000-8000-000000000001",
    "54000004-0000-4000-8000-000000000002",
  ],
  withholding_certificates: [
    "54000005-0000-4000-8000-000000000001",
    "54000005-0000-4000-8000-000000000002",
  ],
  excise_positions: [
    "54000006-0000-4000-8000-000000000001",
    "54000006-0000-4000-8000-000000000002",
  ],
  stamp_duty_registers: [
    "54000007-0000-4000-8000-000000000001",
    "54000007-0000-4000-8000-000000000002",
  ],
  tax_calendar: [
    "54000008-0000-4000-8000-000000000001",
    "54000008-0000-4000-8000-000000000002",
  ],
  tax_obligations: [
    "54000009-0000-4000-8000-000000000001",
    "54000009-0000-4000-8000-000000000002",
  ],
  zatca_certificates: [
    "5400000a-0000-4000-8000-000000000001",
    "5400000a-0000-4000-8000-000000000002",
  ],
  zatca_submissions: [
    "5400000b-0000-4000-8000-000000000001",
    "5400000b-0000-4000-8000-000000000002",
  ],
  eta_submissions: [
    "5400000c-0000-4000-8000-000000000001",
    "5400000c-0000-4000-8000-000000000002",
  ],
  asset_impairments: [
    "5400000d-0000-4000-8000-000000000001",
    "5400000d-0000-4000-8000-000000000002",
  ],
  equity_share_movements: [
    "5400000e-0000-4000-8000-000000000001",
    "5400000e-0000-4000-8000-000000000002",
  ],
};

/** Mismatched-tenant INSERT shapes per table (A3) — explicit columns so the
 * attack isolates the RLS WITH CHECK, never an incidental PK conflict.
 * Single parameter $1 = the FOREIGN tenant id, applied under the caller's
 * own GUC. */
const MISMATCHED_INSERT: Record<string, string> = {
  // PHASE-062 (W-209, dated 2026-12-13 — same increment as the registry
  // widening): the UX Excellence family's TWELVE mismatched-tenant
  // attack rows (the 6200000N-3000 id block; the FK refs point at TENANT
  // B's own fixtures so the FKs resolve and the RLS mismatch is the
  // actual 42501 — the 058 W-133 composite-FK pattern carried; the
  // per-user-unique registers use the ISO-ATTACK user so the unique
  // never fires before the RLS denial).
  user_ui_preferences: `INSERT INTO user_ui_preferences
     (id, tenant_id, user_id)
     VALUES ('62000001-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-0000000000ab')`,
  // eslint-disable-next-line erp-ui/no-raw-design-values -- the attack fixture's CHECK-compliant hex probe value (a DB row payload, never a rendered design token).
  tenant_branding: `INSERT INTO tenant_branding
     (id, tenant_id, accent_primary)
     VALUES ('62000002-3000-4000-8000-000000000003', $1, '#B91C1C')`,
  document_drafts: `INSERT INTO document_drafts
     (id, tenant_id, user_id, surface_key)
     VALUES ('62000003-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-0000000000ab', 'sales.invoices.new')`,
  bulk_operations: `INSERT INTO bulk_operations
     (id, tenant_id, created_by, op, surface_key, target_ids)
     VALUES ('62000004-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002',
             'sales.invoices.approve', 'sales.invoices', '[]'::jsonb)`,
  record_comments: `INSERT INTO record_comments
     (id, tenant_id, created_by, record_type, record_id, body)
     VALUES ('62000005-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002',
             'sales_invoice', 'bbbbbbbb-0000-4000-8000-000000000002', 'injected')`,
  print_events: `INSERT INTO print_events
     (id, tenant_id, printed_by, kind, document_type)
     VALUES ('62000006-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'PRINT', 'invoice')`,
  barcode_label_templates: `INSERT INTO barcode_label_templates
     (id, tenant_id, code, name)
     VALUES ('62000007-3000-4000-8000-000000000003', $1, 'ISO-LBL-X', 'Attack Label')`,
  onboarding_checklist_states: `INSERT INTO onboarding_checklist_states
     (id, tenant_id, user_id)
     VALUES ('62000008-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-0000000000ab')`,
  changelog_entries: `INSERT INTO changelog_entries
     (id, tenant_id, entry_version, title)
     VALUES ('62000009-3000-4000-8000-000000000003', $1, '9.9.9',
             '{"ar":"هجوم","en":"attack"}'::jsonb)`,
  problem_reports: `INSERT INTO problem_reports
     (id, tenant_id, user_id, screen_route, description)
     VALUES ('6200000a-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', '/x', 'injected')`,
  locale_packs: `INSERT INTO locale_packs
     (id, tenant_id, code, name, direction)
     VALUES ('6200000b-3000-4000-8000-000000000003', $1, 'xx',
             '{"ar":"هجوم","en":"attack"}'::jsonb, 'ltr')`,
  sync_conflict_resolutions: `INSERT INTO sync_conflict_resolutions
     (id, tenant_id, resolved_by, entity_type, conflict_kind, resolution)
     VALUES ('6200000c-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002',
             'sales_invoice', 'REJECTION', 'KEEP_SERVER')`,
  // PHASE-063 (W-230, dated 2026-12-14 — same increment as the registry
  // widening): the FIVE mismatched-tenant attack rows (the 6300000N-3000
  // id block; the FK refs point at TENANT B's own fixtures so the FKs
  // resolve and the RLS mismatch is the actual 42501 — the 058 W-133
  // composite-FK pattern carried; the products row points at TENANT B's
  // OWN three murabaha accounts so the pairwise-distinct CHECK resolves
  // and the RLS denial is the failure).
  season_packs: `INSERT INTO season_packs
     (id, tenant_id, name, kind, window_start, window_end)
     VALUES ('63000001-3000-4000-8000-000000000003', $1, 'attack pack',
             'ramadan', '2027-02-10', '2027-03-11')`,
  season_demand_profiles: `INSERT INTO season_demand_profiles
     (id, tenant_id, pack_id, item_id, uplift_pct)
     VALUES ('63000002-3000-4000-8000-000000000003', $1,
             '63000001-0000-4000-8000-000000000002',
             'babababa-0000-4000-8000-000000000002', 10.0)`,
  islamic_finance_products: `INSERT INTO islamic_finance_products
     (id, tenant_id, code, name, structure, cost_account_id,
      markup_receivable_account_id, profit_account_id)
     VALUES ('63000003-3000-4000-8000-000000000003', $1, 'MUR-X',
             'attack product', 'murabaha',
             '63000006-0000-4000-8000-000000000002',
             '63000006-1000-4000-8000-000000000002',
             '63000007-0000-4000-8000-000000000002')`,
  islamic_finance_contracts: `INSERT INTO islamic_finance_contracts
     (id, tenant_id, contract_no, customer_id, product_id, cost_amount,
      markup_amount, installment_count, start_date)
     VALUES ('63000004-3000-4000-8000-000000000003', $1, 'IF-ATTACK-1',
             'b5b5b5b5-0000-4000-8000-000000000002',
             '63000003-0000-4000-8000-000000000002', 500.0, 50.0, 6, '2027-01-01')`,
  islamic_finance_installments: `INSERT INTO islamic_finance_installments
     (id, tenant_id, contract_id, seq_no, due_date, total_amount,
      cost_amount, markup_amount)
     VALUES ('63000005-3000-4000-8000-000000000003', $1,
             '63000004-0000-4000-8000-000000000002', 99, '2027-03-01',
             100.0, 90.0, 10.0)`,
  // PHASE-064 (W-248, dated 2026-12-16 — same increment as the registry
  // widening): the AI family's FOUR mismatched-tenant attack rows (the
  // 6400000N-3000 id block; the FK refs point at TENANT B's own
  // fixtures so the FKs resolve and the RLS mismatch is the actual
  // 42501 — the 058 W-133 composite-FK pattern carried).
  ai_settings: `INSERT INTO ai_settings
     (id, tenant_id, opt_in, provider_id, monthly_cost_cap)
     VALUES ('64000001-3000-4000-8000-000000000003', $1, true,
             'scripted', 250.0)`,
  ai_interactions: `INSERT INTO ai_interactions
     (id, tenant_id, actor_user_id, feature, provider_id, model, disposition)
     VALUES ('64000002-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002',
             'copilot', 'scripted', 'scripted-fixtures', 'answered')`,
  ai_suggestions: `INSERT INTO ai_suggestions
     (id, tenant_id, type, status, confidence, ai_interaction_id, source)
     VALUES ('64000003-3000-4000-8000-000000000003', $1, 'gl_account',
             'pending', 0.5, '64000002-0000-4000-8000-000000000002', 'inline')`,
  ai_cost_ledgers: `INSERT INTO ai_cost_ledgers
     (id, tenant_id, ai_interaction_id, feature, provider_id, model,
      input_tokens, output_tokens, cost_amount, period_start)
     VALUES ('64000004-3000-4000-8000-000000000003', $1,
             '64000002-0000-4000-8000-000000000002', 'copilot', 'scripted',
             'scripted-fixtures', 10, 5, 0.0001, '2027-01-01')`,
  // PHASE-065 (W-268, dated 2026-12-17 — same increment as the registry
  // widening): the Growth Platform family's FOUR mismatched-tenant
  // attack rows (the 6500000N-3000 id block; the fresh GRWTHC code and
  // the fresh grant row keep the uniques clear so the RLS mismatch is
  // the actual 42501 — the 063 composite-FK pattern carried).
  referral_codes: `INSERT INTO referral_codes
     (id, tenant_id, code, label, status)
     VALUES ('65000001-3000-4000-8000-000000000003', $1, 'GRWTHC',
             'attack referral code', 'ACTIVE')`,
  reward_credits: `INSERT INTO reward_credits
     (id, tenant_id, amount, currency_code, source_type, source_referral_code,
      attributed_tenant_id)
     VALUES ('65000002-3000-4000-8000-000000000003', $1, 10.0000, 'SAR',
             'REFERRAL_GRANT', 'GRWTHC', $1)`,
  growth_settings: `INSERT INTO growth_settings
     (id, tenant_id, telemetry_opt_out)
     VALUES ('65000003-3000-4000-8000-000000000003', $1, true)`,
  usage_events: `INSERT INTO usage_events
     (id, tenant_id, event_key, module)
     VALUES ('65000004-3000-4000-8000-000000000003', $1, 'module.activity',
             'billing')`,
  // PHASE-066 (W-286, dated 2026-12-18 — same increment as the registry
  // widening): the IFRS family's ELEVEN mismatched-tenant attack rows
  // (the 6600000N-3000 id block; the FK refs point at TENANT B's own
  // fixtures — the 054 partner, the 0037 isolation truck, the IFRS
  // provision/CGU fixtures, the 0009 fiscal period — so the composite
  // FKs resolve and the RLS mismatch is the actual 42501, the 058
  // W-133 pattern carried; the fresh codes/buckets keep the uniques
  // clear so the denial is never the unique).
  related_party_relations: `INSERT INTO related_party_relations
     (id, tenant_id, created_by, code, party_type, party_ref, related_type,
      relation_details, share_pct, evidence, status)
     VALUES ('66000001-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'RPR-ATTACK', 'PARTNER',
             'b5b5b5b5-0000-4000-8000-000000000002', 'OWNERSHIP',
             'injected relation', 10.00, 'attack evidence', 'ACTIVE')`,
  government_grants: `INSERT INTO government_grants
     (id, tenant_id, created_by, code, grantor, description, amount,
      currency_code, recognition_method, source_evidence, status)
     VALUES ('66000002-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'GRANT-X',
             'the attack ministry', 'injected grant', 1000, 'SAR',
             'DEDUCTION_FROM_ASSET', 'attack evidence', 'DRAFT')`,
  provisions: `INSERT INTO provisions
     (id, tenant_id, created_by, code, type, description, measurement_basis,
      amount, currency_code, source_evidence, status)
     VALUES ('66000003-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'PROV-X', 'restructuring',
             'injected provision', 'the attack basis', 1000, 'SAR',
             'attack evidence', 'DRAFT')`,
  provision_movements: `INSERT INTO provision_movements
     (id, tenant_id, provision_id, kind, amount, note, moved_at)
     VALUES ('66000004-3000-4000-8000-000000000003', $1,
             '66000003-0000-4000-8000-000000000002', 'ADDITION', 1000,
             'injected movement', '2026-02-01T00:00:00Z')`,
  contingencies: `INSERT INTO contingencies
     (id, tenant_id, created_by, code, nature, description, possible_outflow,
      amount_estimate, currency_code, source_evidence, status)
     VALUES ('66000005-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'CTG-X', 'the attack claim',
             'injected contingency', 'POSSIBLE', 1000, 'SAR',
             'attack evidence', 'DRAFT')`,
  cgus: `INSERT INTO cgus
     (id, tenant_id, created_by, code, name, description, status, approved_by,
      approved_at)
     VALUES ('66000006-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'CGU-X', 'attack unit',
             'injected CGU', 'DRAFT', NULL, NULL)`,
  impairment_tests: `INSERT INTO impairment_tests
     (id, tenant_id, created_by, code, test_type, asset_id, cgu_id,
      indicator_checklist, recoverable_amount, carrying_amount, status)
     VALUES ('66000007-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'IMP-X', 'ASSET',
             'fa1a1a1a-0000-4000-8000-000000000002', NULL, '{}'::jsonb, 500,
             600, 'DRAFT')`,
  goodwill_records: `INSERT INTO goodwill_records
     (id, tenant_id, created_by, code, cgu_id, description, gross_amount,
      accumulated_impairment, status)
     VALUES ('66000008-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'GW-X',
             '66000006-0000-4000-8000-000000000002', 'injected goodwill', 0, 0,
             'DRAFT')`,
  going_concern_assessments: `INSERT INTO going_concern_assessments
     (id, tenant_id, created_by, code, period_id, indicator_checklist,
      management_evaluation, evidence, conclusion, status)
     VALUES ('66000009-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'GC-X',
             'c2c2c2c2-0000-4000-8000-000000000002', '{}'::jsonb,
             'injected evaluation', '{}'::jsonb, 'GOING_CONCERN', 'DRAFT')`,
  ecl_rates: `INSERT INTO ecl_rates
     (id, tenant_id, created_by, bucket, loss_rate, source_evidence,
      effective_from)
     VALUES ('6600000a-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', '1_30', 2.500000,
             'attack evidenced rate', '2026-02-01')`,
  ecl_runs: `INSERT INTO ecl_runs
     (id, tenant_id, created_by, code, as_of, status, total_allowance,
      charge_amount, release_amount, journal_id, matrix_snapshot)
     VALUES ('6600000b-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'ECL-ATTACK-1',
             '2026-02-28', 'DRAFT', 0, 0, 0, NULL, '{}'::jsonb)`,
  cgu_asset_allocations: `INSERT INTO cgu_asset_allocations
     (id, tenant_id, created_by, asset_id, cgu_id, effective_from,
      effective_to, reason)
     VALUES ('6600000c-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002',
             'fa1a1a1a-0000-4000-8000-000000000002',
             '66000006-0000-4000-8000-000000000002', '2026-02-01T00:00:00Z',
             NULL, 'attack allocation')`,
  // PHASE-066 (W-298, dated 2026-12-20 — the W-291 missed-triple
  // repair: the mismatched-tenant attack row (the 0256 pattern
  // verbatim — the FKs point at the FOREIGN tenant's goodwill + CGU
  // rows; the RLS WITH CHECK is the 42501, checked before the FKs).
  goodwill_cgu_allocations: `INSERT INTO goodwill_cgu_allocations
     (id, tenant_id, created_by, goodwill_id, cgu_id, effective_from,
      effective_to, reason)
     VALUES ('6600000d-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002',
             '66000008-0000-4000-8000-000000000002',
             '66000006-0000-4000-8000-000000000002', '2026-02-01T00:00:00Z',
             NULL, 'attack goodwill allocation')`,
  // PHASE-067 (W-302, dated 2026-12-19 — same increment as the registry
  // widening): the IFRS Advanced Compliance II family's ELEVEN
  // mismatched-tenant attack rows (the 6700000N-3000 id block; the FK
  // refs point at TENANT B's own fixtures — the 0041 group entities,
  // the 0043 employee, the 0009 fiscal period, the 067 family fixtures
  // — so the composite FKs resolve and the RLS mismatch is the actual
  // 42501, the 058 W-133 pattern carried; the fresh codes keep the
  // uniques clear so the denial is never the unique).
  business_combinations: `INSERT INTO business_combinations
     (id, tenant_id, created_by, code, acquirer_entity_id, acquiree_entity_id,
      acquisition_date, description, cash_consideration, equity_consideration,
      other_consideration, contingent_consideration_fv, currency_code,
      source_evidence, status)
     VALUES ('67000001-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'BC-ATTACK',
             'b0410411-0000-4000-8000-000000000002',
             'b0410411-0000-4000-8000-000000000004', '2026-02-01',
             'injected acquisition', 1000, 0, 0, 0, 'SAR',
             'attack agreement evidence', 'DRAFT')`,
  ppa_allocations: `INSERT INTO ppa_allocations
     (id, tenant_id, created_by, combination_id, line_kind,
      asset_liability_type, description, carrying_amount, fair_value,
      source_evidence)
     VALUES ('67000002-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002',
             '67000001-0000-4000-8000-000000000002', 'ORIGINAL', 'ASSET',
             'injected allocation', 400, 500, 'attack valuation evidence')`,
  sbp_plans: `INSERT INTO sbp_plans
     (id, tenant_id, created_by, code, name, description, settlement_type,
      vesting_months, vesting_conditions, status)
     VALUES ('67000003-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'SBP-X',
             'attack plan', 'injected plan', 'CASH_SETTLED', 12,
             '[]'::jsonb, 'DRAFT')`,
  sbp_grants: `INSERT INTO sbp_grants
     (id, tenant_id, created_by, code, plan_id, employee_id, grant_date,
      units, fair_value_per_unit, model_inputs, source_evidence, status)
     VALUES ('67000004-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'SBPG-X',
             '67000003-0000-4000-8000-000000000002',
             'c0290291-0000-4000-8000-000000000002', '2026-02-01', 10, 1,
             '{}'::jsonb, 'attack valuation evidence', 'DRAFT')`,
  db_plans: `INSERT INTO db_plans
     (id, tenant_id, created_by, code, name, description, benefit_formula,
      currency_code, status)
     VALUES ('67000005-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'DBP-X',
             'attack plan', 'injected plan', 'attack formula', 'SAR', 'DRAFT')`,
  actuarial_assumptions: `INSERT INTO actuarial_assumptions
     (id, tenant_id, created_by, code, plan_id, effective_from, discount_rate,
      salary_growth_rate, mortality_table, turnover_rate, source_evidence,
      status)
     VALUES ('67000006-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'ASM-X',
             '67000005-0000-4000-8000-000000000002', '2026-02-01', 5, 3,
             'the attack mortality table', 6, 'attack assumption evidence',
             'DRAFT')`,
  actuarial_runs: `INSERT INTO actuarial_runs
     (id, tenant_id, created_by, code, plan_id, assumptions_id, as_of, status,
      assumptions_snapshot, sensitivity_results)
     VALUES ('67000007-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'IAR-ATTACK-1',
             '67000005-0000-4000-8000-000000000002',
             '67000006-0000-4000-8000-000000000002', '2026-02-28', 'DRAFT',
             '{}'::jsonb, '[]'::jsonb)`,
  inflation_indices: `INSERT INTO inflation_indices
     (id, tenant_id, created_by, code, name, currency_code, basis,
      observations, designation_evidence, source_evidence, status)
     VALUES ('67000008-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'IDX-X',
             'attack index', 'USD', 'GENERAL_PRICE_INDEX',
             '{"2026-02": 110}'::jsonb, 'attack designation citation',
             'attack statistics source', 'ACTIVE')`,
  hyperinflation_runs: `INSERT INTO hyperinflation_runs
     (id, tenant_id, created_by, code, entity_id, index_id, as_of,
      currency_code, status, restatement_snapshot, results)
     VALUES ('67000009-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'HI-ATTACK-1',
             'b0410411-0000-4000-8000-000000000002',
             '67000008-0000-4000-8000-000000000002', '2026-02-28', 'USD',
             'DRAFT', '{}'::jsonb, '{}'::jsonb)`,
  xbrl_mappings: `INSERT INTO xbrl_mappings
     (id, tenant_id, created_by, code, statement_key, line_key, taxonomy,
      concept, status)
     VALUES ('6700000a-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'XBM-X',
             'INCOME_STATEMENT', 'revenue_total', 'ifrs-full-2026',
             'ifrs-full_Revenue', 'ACTIVE')`,
  xbrl_tagged_facts: `INSERT INTO xbrl_tagged_facts
     (id, tenant_id, created_by, code, period_id, statement_key, taxonomy,
      status, unmapped_count, failed_count, facts, validation_report)
     VALUES ('6700000b-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'XBF-ATTACK-1',
             'c2c2c2c2-0000-4000-8000-000000000002', 'INCOME_STATEMENT',
             'ifrs-full-2026', 'DRAFT', 0, 0, '[]'::jsonb, '{}'::jsonb)`,
  // PHASE-068 (W-319, dated 2026-12-21 — same increment as the registry
  // widening): the accrual engine & recurring-commerce family's SEVEN
  // mismatched-tenant attack rows (the 6800000N-3000 id block; the FK
  // refs point at TENANT B's own fixtures — the b0b0b0b0 accounts, the
  // b5b5b5b5 customer, the babababa fee item, the 0027 fixture
  // contract, the 068 family fixtures — so the composite FKs resolve
  // and the RLS mismatch is the actual 42501, the 058 W-133/067 W-302
  // pattern carried; the fresh codes/period keys keep the uniques
  // clear so the denial is never the unique).
  allocation_schedules: `INSERT INTO allocation_schedules
     (id, tenant_id, created_by, code, name, description, source_doc_type,
      source_doc_id, schedule_kind, rule, amount, start_date, end_date,
      currency_code, debit_account_id, credit_account_id, status)
     VALUES ('68000001-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'AS-ATTACK',
             'injected schedule', 'injected schedule', 'SALES_INVOICE_LINE',
             '78787878-0000-4000-8000-000000000002', 'PREPAID_EXPENSE',
             'STRAIGHT_LINE_UNITS', 600, '2026-02-01', '2026-07-31', 'SAR',
             'b0b0b0b0-1000-4000-8000-000000000002',
             '63000007-0000-4000-8000-000000000002', 'DRAFT')`,
  allocation_schedule_lines: `INSERT INTO allocation_schedule_lines
     (id, tenant_id, created_by, schedule_id, period_key, period_start,
      period_end, sequence, amount, status)
     VALUES ('68000002-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002',
             '68000001-0000-4000-8000-000000000002', '2026-05',
             '2026-05-01', '2026-05-31', 2, 100, 'PENDING')`,
  recurring_invoice_templates: `INSERT INTO recurring_invoice_templates
     (id, tenant_id, created_by, code, name, customer_id, cycle, start_date,
      next_run_date, lines, currency_code, status)
     VALUES ('68000003-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'RIT-X',
             'attack template', 'b5b5b5b5-0000-4000-8000-000000000002',
             'WEEKLY', '2026-02-01', '2026-03-01', '[]'::jsonb, 'SAR',
             'ACTIVE')`,
  recurring_invoice_runs: `INSERT INTO recurring_invoice_runs
     (id, tenant_id, created_by, template_id, period_key, outcome)
     VALUES ('68000004-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002',
             '68000003-0000-4000-8000-000000000002', '2026-04', 'SKIPPED')`,
  standing_orders: `INSERT INTO standing_orders
     (id, tenant_id, created_by, standing_no, customer_id, title, cycle,
      valid_from, valid_to, next_release_date, max_commitment_amount,
      released_amount, price_locked, lines, currency_code, status)
     VALUES ('68000005-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'SO-ATTACK',
             'b5b5b5b5-0000-4000-8000-000000000002', 'injected standing order',
             'WEEKLY', '2026-02-01', '2026-12-31', '2026-03-01', 9000, 0,
             false, '[]'::jsonb, 'SAR', 'ACTIVE')`,
  subscription_usage_events: `INSERT INTO subscription_usage_events
     (id, tenant_id, created_by, contract_id, fee_item_id, occurred_at,
      quantity, unit, rated_status)
     VALUES ('68000006-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002',
             '94949494-0000-4000-8000-000000000002',
             'babababa-0000-4000-8000-000000000002', '2026-04-02T09:00:00Z',
             7, 'HOUR', 'UNRATED')`,
  contract_balances: `INSERT INTO contract_balances
     (id, tenant_id, created_by, code, contract_id, obligation_schedule_id,
      balance_kind, as_of, period_key, recognized_amount, billed_amount,
      balance_amount, currency_code, computation)
     VALUES ('68000007-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'CB-ATTACK',
             '94949494-0000-4000-8000-000000000002',
             '68000001-0000-4000-8000-000000000002', 'CONTRACT_ASSET',
             '2026-02-28', '2026-02', 150, 100, 50, 'SAR', '{}'::jsonb)`,
  // PHASE-059 (W-153, dated 2026-12-09 — same increment as the registry
  // widening): the mismatched-tenant attack rows (the 5900000N-3000 id
  // block; the quotas row attacks the strict tenant unique's OWN GUC
  // window by carrying a fresh id — the RLS mismatch is the 42501).
  tenant_backup_jobs: `INSERT INTO tenant_backup_jobs
     (id, tenant_id, job_no, kind, status)
     VALUES ('59000001-3000-4000-8000-000000000003', $1, 'BK-2026-000003',
             'FULL', 'QUEUED')`,
  tenant_export_jobs: `INSERT INTO tenant_export_jobs
     (id, tenant_id, job_no, format, status)
     VALUES ('59000002-3000-4000-8000-000000000003', $1, 'EXP-2026-000003',
             'BOTH', 'QUEUED')`,
  tenant_quotas: `INSERT INTO tenant_quotas
     (id, tenant_id, usage_window_start)
     VALUES ('59000003-3000-4000-8000-000000000003', $1, '2026-12-01')`,
  archival_jobs: `INSERT INTO archival_jobs
     (id, tenant_id, job_no, entity_class, retention_years, cutoff_date,
      status)
     VALUES ('59000004-3000-4000-8000-000000000003', $1, 'ARC-2026-000003',
             'non_journal_log', 3, '2023-01-01', 'QUEUED')`,
  finops_cost_records: `INSERT INTO finops_cost_records
     (id, tenant_id, billing_period, service, cost_amount, source)
     VALUES ('59000005-3000-4000-8000-000000000003', $1, '2026-12',
             'storage', 9.0000, 'iso-csv-attack')`,
  // PHASE-059 (W-170, dated 2026-12-11 — the W-168 missed-triple
  // completion): the mismatched-tenant attack row for the session-plane
  // register — the fresh exact literal '203.0.113.99' keeps the
  // (tenant_id, ip_address) unique clear so the RLS mismatch IS the
  // 42501 (the api_ip_allowlists attack's own shape).
  tenant_ip_allowlists: `INSERT INTO tenant_ip_allowlists
     (id, tenant_id, ip_address, description)
     VALUES ('59000006-3000-4000-8000-000000000003', $1, '203.0.113.99',
             'attack session-plane')`,
  // PHASE-060 (W-174, dated 2026-12-12 — same increment as the registry
  // widening, the 059 W-170 missed-triple lesson honored FROM THE FIRST
  // INCREMENT): the SEVENTEEN Sales & CRM Depth mismatched-tenant attack
  // rows (the 6000000N-3000 id block; the FK refs point at TENANT B's
  // own fixtures so the FKs resolve and the RLS mismatch is the actual
  // 42501 — the 058 W-133 composite-FK pattern carried; the portal row
  // carries a fresh GLOBALLY-unique token hash so the RLS mismatch IS
  // the failure, never the unique).
  sales_pipeline_stages: `INSERT INTO sales_pipeline_stages
     (id, tenant_id, name, position, kind, probability_default)
     VALUES ('60000001-3000-4000-8000-000000000003', $1, 'attack stage',
             99, 'OPEN', 10)`,
  opportunities: `INSERT INTO opportunities
     (id, tenant_id, title, stage_id, value, currency_code)
     VALUES ('60000002-3000-4000-8000-000000000003', $1, 'attack opportunity',
             '60000001-0000-4000-8000-000000000002', 500, 'SAR')`,
  campaigns: `INSERT INTO campaigns
     (id, tenant_id, name, status)
     VALUES ('60000003-3000-4000-8000-000000000003', $1, 'attack campaign',
             'DRAFT')`,
  campaign_members: `INSERT INTO campaign_members
     (id, tenant_id, campaign_id, member_type, partner_id)
     VALUES ('60000004-3000-4000-8000-000000000003', $1,
             '60000003-0000-4000-8000-000000000002', 'PARTNER',
             'b5b5b5b5-0000-4000-8000-000000000002')`,
  campaign_costs: `INSERT INTO campaign_costs
     (id, tenant_id, campaign_id, incurred_on, amount, currency_code)
     VALUES ('60000005-3000-4000-8000-000000000003', $1,
             '60000003-0000-4000-8000-000000000002', '2026-12-02', 50, 'SAR')`,
  sales_targets: `INSERT INTO sales_targets
     (id, tenant_id, target_kind, team_label, period_year, amount, currency_code)
     VALUES ('60000006-3000-4000-8000-000000000003', $1, 'TEAM',
             'attack team', 2027, 1000, 'SAR')`,
  territories: `INSERT INTO territories
     (id, tenant_id, code, name)
     VALUES ('60000007-3000-4000-8000-000000000003', $1, 'ISO-TERR-X',
             'attack territory')`,
  territory_assignments: `INSERT INTO territory_assignments
     (id, tenant_id, territory_id, partner_id, valid_from)
     VALUES ('60000008-3000-4000-8000-000000000003', $1,
             '60000007-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', '2026-12-01')`,
  sales_forecasts: `INSERT INTO sales_forecasts
     (id, tenant_id, period_year, period_month, weighted_value, baseline_value,
      opportunity_count)
     VALUES ('60000009-3000-4000-8000-000000000003', $1, 2027, 2, 500, 0, 1)`,
  price_agreements: `INSERT INTO price_agreements
     (id, tenant_id, agreement_no, partner_id, item_id, unit_price,
      currency_code, valid_from)
     VALUES ('60000010-3000-4000-8000-000000000003', $1, 'ISO-PA-X',
             'b5b5b5b5-0000-4000-8000-000000000002',
             'babababa-0000-4000-8000-000000000002', 8, 'SAR', '2026-12-01')`,
  price_list_rules: `INSERT INTO price_list_rules
     (id, tenant_id, price_list_id, rule_kind, margin_percent, position)
     VALUES ('60000011-3000-4000-8000-000000000003', $1,
             'b4b4b4b4-0000-4000-8000-000000000002', 'COST_PLUS_MARGIN', 15, 1)`,
  sales_channels: `INSERT INTO sales_channels
     (id, tenant_id, code, name)
     VALUES ('60000012-3000-4000-8000-000000000003', $1, 'ISO-CH-X',
             'attack channel')`,
  rebate_agreements: `INSERT INTO rebate_agreements
     (id, tenant_id, agreement_no, partner_id, item_id, status, starts_on,
      ends_on, scale)
     VALUES ('60000013-3000-4000-8000-000000000003', $1, 'ISO-RBA-X',
             'b5b5b5b5-0000-4000-8000-000000000002',
             'babababa-0000-4000-8000-000000000002', 'ACTIVE', '2026-01-01',
             '2026-12-31', '[{"min_qty": 5, "rate_percent": 1}]')`,
  rebate_accruals: `INSERT INTO rebate_accruals
     (id, tenant_id, agreement_id, period_year, period_month,
      qualifying_amount, tier_rate, accrual_amount, currency_code)
     VALUES ('60000014-3000-4000-8000-000000000003', $1,
             '60000013-0000-4000-8000-000000000002', 2026, 12, 500, 1, 5,
             'SAR')`,
  drop_ship_links: `INSERT INTO drop_ship_links
     (id, tenant_id, order_id, order_line_id, status, quantity)
     VALUES ('60000015-3000-4000-8000-000000000003', $1,
             '73737373-0000-4000-8000-000000000002',
             '74747474-0000-4000-8000-000000000002', 'PENDING', 1)`,
  portal_accounts: `INSERT INTO portal_accounts
     (id, tenant_id, partner_id, display_name, token_hash, token_salt)
     VALUES ('60000016-3000-4000-8000-000000000003', $1,
             'b5b5b5b5-0000-4000-8000-000000000002', 'attack portal contact',
             '6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c6c',
             'c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3c3')`,
  partner_credit_scores: `INSERT INTO partner_credit_scores
     (id, tenant_id, partner_id, score, score_class)
     VALUES ('60000017-3000-4000-8000-000000000003', $1,
             'b5b5b5b5-0000-4000-8000-000000000002', 60, 'C')`,
  // PHASE-061 (W-193, dated 2026-12-12 — same increment as the registry
  // widening, the 059 W-170 missed-triple lesson honored FROM THE FIRST
  // INCREMENT): the POS & Retail Depth family's SEVEN mismatched-tenant
  // attack rows (the 6100000N-3000 id block; the FK refs point at TENANT
  // B's own fixtures so the FKs resolve and the RLS mismatch is the
  // actual 42501 — the 058 W-133 composite-FK pattern carried; the token
  // row carries a fresh GLOBALLY-unique key hash so the RLS mismatch IS
  // the failure, never the unique).
  loyalty_programs: `INSERT INTO loyalty_programs
     (id, tenant_id, name, code, earn_kind, earn_points_per_unit)
     VALUES ('61000001-3000-4000-8000-000000000003', $1, 'attack loyalty',
             'ISO-LYL-X', 'PER_AMOUNT', 1)`,
  loyalty_accounts: `INSERT INTO loyalty_accounts
     (id, tenant_id, program_id, partner_id, status)
     VALUES ('61000002-3000-4000-8000-000000000003', $1,
             '61000001-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', 'ACTIVE')`,
  loyalty_transactions: `INSERT INTO loyalty_transactions
     (id, tenant_id, account_id, program_id, partner_id, kind, points,
      balance_after, source_type, earned_on)
     VALUES ('61000003-3000-4000-8000-000000000003', $1,
             '61000002-0000-4000-8000-000000000002',
             '61000001-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', 'EARN', 5, 5, 'ADMIN',
             '2026-12-01')`,
  gift_cards: `INSERT INTO gift_cards
     (id, tenant_id, code, initial_amount, balance, currency_code, status,
      activated_at)
     VALUES ('61000004-3000-4000-8000-000000000003', $1, 'ISO-GC-X', 50, 50,
             'SAR', 'ACTIVE', '2026-12-01T00:00:00Z')`,
  gift_card_transactions: `INSERT INTO gift_card_transactions
     (id, tenant_id, card_id, kind, amount, balance_after, source_type)
     VALUES ('61000005-3000-4000-8000-000000000003', $1,
             '61000004-0000-4000-8000-000000000002', 'ISSUE', 50, 50, 'ADMIN')`,
  pos_api_tokens: `INSERT INTO pos_api_tokens
     (id, tenant_id, token_no, key_prefix, key_hash, name, scopes)
     VALUES ('61000006-3000-4000-8000-000000000003', $1, 'POSTK-2026-000003',
             'iso_patk_x', '7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c7c',
             'Attack POS Token', ARRAY['orders:push'])`,
  pos_hardware_profiles: `INSERT INTO pos_hardware_profiles
     (id, tenant_id, terminal_id, device_kind, connection, label)
     VALUES ('61000007-3000-4000-8000-000000000003', $1,
             '22222222-0000-4000-8000-000000000002', 'PRINTER', 'BRIDGE',
             'Attack Printer')`,
  // PHASE-058 (W-133, dated 2026-12-08 — same increment as the registry
  // widening): the composite FK refs point at TENANT B's own fixtures so
  // the FKs resolve and the RLS mismatch is the actual 42501 failure.
  sso_configurations: `INSERT INTO sso_configurations
     (id, tenant_id, config_no, name, protocol, saml_metadata, verified_domains)
     VALUES ('58000001-3000-4000-8000-000000000003', $1, 'SSO-2026-000003',
             'Attack SSO', 'SAML', '<EntityDescriptor xmlns="urn:oasis:names:tc:SAML:2.0:metadata"></EntityDescriptor>',
             ARRAY['atk.test'])`,
  ldap_configurations: `INSERT INTO ldap_configurations
     (id, tenant_id, config_no, name, host, bind_dn,
      bind_credentials_envelope, search_base)
     VALUES ('58000002-3000-4000-8000-000000000003', $1, 'LDAP-2026-000003',
             'Attack LDAP', 'ldap.atk.test', 'cn=atk,dc=atk,dc=test',
             '{"kty":"oct","k":"YXRr"}', 'dc=atk,dc=test')`,
  scim_tokens: `INSERT INTO scim_tokens
     (id, tenant_id, name, token_hash, token_prefix)
     VALUES ('58000003-3000-4000-8000-000000000003', $1, 'Attack SCIM',
             'c' || repeat('3', 63), 'scimatk')`,
  user_passkeys: `INSERT INTO user_passkeys
     (id, tenant_id, user_id, credential_id, public_key, nickname)
     VALUES ('58000004-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'atk-passkey',
             'AQ8IYXRrLXBhc3NrZXk=', 'Attack Passkey')`,
  data_subject_requests: `INSERT INTO data_subject_requests
     (id, tenant_id, request_no, subject_type, subject_ref, request_type)
     VALUES ('58000005-3000-4000-8000-000000000003', $1, 'DSR-2026-000003',
             'PARTNER_CONTACT', 'b6b6b6b6-0000-4000-8000-000000000002',
             'ACCESS')`,
  consent_records: `INSERT INTO consent_records
     (id, tenant_id, partner_contact_id, purpose, channel, granted_at)
     VALUES ('58000006-3000-4000-8000-000000000003', $1,
             'b6b6b6b6-0000-4000-8000-000000000002', 'marketing', 'EMAIL',
             '2026-11-01T00:00:00Z')`,
  retention_policies: `INSERT INTO retention_policies
     (id, tenant_id, policy_no, entity_class, period_months, action)
     VALUES ('58000007-3000-4000-8000-000000000003', $1, 'RP-2026-000003',
             'non_journal_log', 12, 'ANONYMIZE')`,
  internal_audit_programs: `INSERT INTO internal_audit_programs
     (id, tenant_id, record_no, kind, title, period_start, period_end,
      program_status)
     VALUES ('58000008-3000-4000-8000-000000000003', $1, 'IA-2026-000003',
             'PROGRAM', 'Attack Audit Program', '2026-01-01', '2026-12-31',
             'PLANNED')`,
  risk_registers: `INSERT INTO risk_registers
     (id, tenant_id, risk_no, category, title, likelihood, impact)
     VALUES ('58000009-3000-4000-8000-000000000003', $1, 'RK-2026-000003',
             'financial', 'Attack Risk', 4, 5)`,
  fraud_rules: `INSERT INTO fraud_rules
     (id, tenant_id, rule_no, name, kind, target, params)
     VALUES ('58000010-3000-4000-8000-000000000003', $1, 'FR-2026-000003',
             'Attack Rule', 'THRESHOLD', 'GL', '{}')`,
  fraud_cases: `INSERT INTO fraud_cases
     (id, tenant_id, case_no, rule_id, subject_type, subject_ref, summary)
     VALUES ('58000011-3000-4000-8000-000000000003', $1, 'FC-2026-000003',
             '58000010-0000-4000-8000-000000000002', 'USER',
             'eeeeeeee-0000-4000-8000-000000000002', 'Attack Case')`,
  sod_rules: `INSERT INTO sod_rules
     (id, tenant_id, rule_no, name, role_a, role_b, severity)
     VALUES ('58000012-3000-4000-8000-000000000003', $1, 'SD-2026-000003',
             'Attack SoD', 'accountant', 'owner', 'BLOCKING')`,
  signature_requests: `INSERT INTO signature_requests
     (id, tenant_id, request_no, doc_type, doc_ref, document_hash,
      signer_type, signer_user_id, signer_name)
     VALUES ('58000013-3000-4000-8000-000000000003', $1, 'SG-2026-000003',
             'DOCUMENT', '58000008-0000-4000-8000-000000000002',
             'd' || repeat('4', 63), 'USER',
             'eeeeeeee-0000-4000-8000-000000000002', 'Attack Signer')`,
  signature_events: `INSERT INTO signature_events
     (id, tenant_id, request_id, event_kind)
     VALUES ('58000014-3000-4000-8000-000000000003', $1,
             '58000013-0000-4000-8000-000000000002', 'VIEWED')`,
  signing_authority_rules: `INSERT INTO signing_authority_rules
     (id, tenant_id, rule_no, role_key, document_type, amount_ceiling,
      effective_from)
     VALUES ('58000015-3000-4000-8000-000000000003', $1, 'SA-2026-000003',
             'owner', 'sales_invoice', 900000.0000, '2026-01-01')`,
  board_resolutions: `INSERT INTO board_resolutions
     (id, tenant_id, resolution_no, meeting_date, title, resolution_text,
      effective_date)
     VALUES ('58000016-3000-4000-8000-000000000003', $1, 'BRV-2026-000003',
             '2026-06-01', 'Attack Resolution', 'Resolved: the attack.',
             '2026-06-01')`,
  contract_obligations: `INSERT INTO contract_obligations
     (id, tenant_id, obligation_no, contract_family, contract_ref,
      counterparty_ref, duty, due_rule)
     VALUES ('58000017-3000-4000-8000-000000000003', $1, 'CO-2026-000003',
             'SERVICE', '58000008-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', 'Attack Obligation',
             '{"kind":"ONE_OFF","due":"2027-03-01"}')`,
  // PHASE-057 (W-117, dated 2026-12-07 — same increment as the registry
  // widening): the composite FK refs point at TENANT B's own fixtures so
  // the FKs resolve and the RLS mismatch is the actual 42501 failure.
  report_definitions: `INSERT INTO report_definitions
     (id, tenant_id, definition_no, name, dataset_id, picks, chart_type)
     VALUES ('57000001-3000-4000-8000-000000000003', $1, 'RD-2026-000003',
             'Attack Report', 'sales', '{}', 'table')`,
  report_views: `INSERT INTO report_views
     (id, tenant_id, user_id, surface_key, name, filters, shared)
     VALUES ('57000002-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'sales.invoices',
             'Attack View', '{}', false)`,
  report_shares: `INSERT INTO report_shares
     (id, tenant_id, share_no, definition_id, token_hash, expires_at)
     VALUES ('57000003-3000-4000-8000-000000000003', $1, 'RS-2026-000003',
             '57000001-0000-4000-8000-000000000002',
             'cccc3333cccc3333cccc3333cccc3333cccc3333cccc3333cccc3333cccc3333',
             '2027-06-01T00:00:00Z')`,
  dashboard_layouts: `INSERT INTO dashboard_layouts
     (id, tenant_id, name, owner_user_id, widgets)
     VALUES ('57000004-3000-4000-8000-000000000003', $1, 'Attack Dashboard',
             'eeeeeeee-0000-4000-8000-000000000002', '[]')`,
  report_schedules: `INSERT INTO report_schedules
     (id, tenant_id, schedule_no, name, definition_id, cron_expr, channels,
      next_run_at)
     VALUES ('57000005-3000-4000-8000-000000000003', $1, 'SC-2026-000003',
             'Attack Schedule', '57000001-0000-4000-8000-000000000002',
             '0 7 * * 1', ARRAY['EMAIL'], '2027-06-07T07:00:00Z')`,
  report_alerts: `INSERT INTO report_alerts
     (id, tenant_id, alert_no, name, dataset_id, measure_id, operator,
      threshold, channels)
     VALUES ('57000006-3000-4000-8000-000000000003', $1, 'RA-2026-000003',
             'Attack Alert', 'sales', 'net_total', 'gt', 10000,
             ARRAY['IN_APP'])`,
  kpi_definitions: `INSERT INTO kpi_definitions
     (id, tenant_id, kpi_no, key, name, dataset_id, measure_id, period_grain)
     VALUES ('57000007-3000-4000-8000-000000000003', $1, 'KPI-2026-000003',
             'atk.sales.net', 'Attack KPI', 'sales', 'net_total', 'MONTH')`,
  kpi_snapshots: `INSERT INTO kpi_snapshots
     (id, tenant_id, kpi_id, period_start, period_end, value, status,
      computed_at)
     VALUES ('57000008-3000-4000-8000-000000000003', $1,
             '57000007-0000-4000-8000-000000000002', '2026-11-01',
             '2026-11-30', 7000.0000, 'OK', '2026-12-01T01:00:00Z')`,
  audit_events: `INSERT INTO audit_events (id, tenant_id, action, entity_type, entity_id)
     VALUES ('eeeeeeee-3000-4000-8000-000000000003', $1, 'iso.attack', 'iso_fixture', $1)`,
  memberships: `INSERT INTO memberships (id, tenant_id, user_id, role_id)
     VALUES ('ffffffff-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000002', 'dddddddd-0000-4000-8000-000000000002')`,
  invitations: `INSERT INTO invitations (id, tenant_id, email, role_id, token_hash, expires_at, invited_by)
     VALUES ('eeeeeeee-4000-4000-8000-000000000003', $1, 'iso-attack@test',
             'dddddddd-0000-4000-8000-000000000002', 'iso-attack-token', now() + interval '72 hours',
             'eeeeeeee-0000-4000-8000-000000000002')`,
  roles: `INSERT INTO roles (id, tenant_id, key, name)
     VALUES ('dddddddd-3000-4000-8000-000000000003', $1, 'attack_role', 'Attack Role')`,
  role_permissions: `INSERT INTO role_permissions (role_id, tenant_id, permission_id)
     VALUES ('dddddddd-0000-4000-8000-000000000002', $1, 'partners.view')`,
  branches: `INSERT INTO branches (id, tenant_id, code, name)
     VALUES ('abababab-3000-4000-8000-000000000003', $1, 'ATK', 'Attack Branch')`,
  tenant_settings: `INSERT INTO tenant_settings (id, tenant_id, key, value)
     VALUES ('acacacac-3000-4000-8000-000000000003', $1, 'sales.credit_limit_action', '"warn"'::jsonb)`,
  subscriptions: `INSERT INTO subscriptions (id, tenant_id, plan_id, period_start, period_end)
     VALUES ('adadadad-3000-4000-8000-000000000003', $1,
             '30000000-0000-4000-8000-000000000002', '2026-01-01', '2026-12-31')`,
  entitlements: `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES ('aeaeaeae-3000-4000-8000-000000000003', $1, 'pos.sales', 'MANUAL')`,
  support_sessions: `INSERT INTO support_sessions (id, tenant_id, platform_user_id, opt_in, ticket_ref, reason, expires_at)
     VALUES ('afafafaf-3000-4000-8000-000000000003', $1,
             'eeeeeeee-0000-4000-8000-000000000001', false, 'ISO-ATK', 'attack fixture',
             now() + interval '4 hours')`,
  accounts: `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable)
     VALUES ('b0b0b0b0-3000-4000-8000-000000000003', $1, '2000', 'Attack Account', 'حساب هجوم', 'ASSET', false)`,
  account_purposes: `INSERT INTO account_purposes (id, tenant_id, purpose_key, account_id, active_from)
     VALUES ('b1b1b1b1-3000-4000-8000-000000000003', $1, 'AP_CONTROL',
             'b0b0b0b0-0000-4000-8000-000000000002', '2026-01-01')`,
  uoms: `INSERT INTO uoms (id, tenant_id, code, name)
     VALUES ('b2b2b2b2-3000-4000-8000-000000000003', $1, 'ATK-U', 'Attack Unit')`,
  credit_terms: `INSERT INTO credit_terms (id, tenant_id, code, name, days)
     VALUES ('b3b3b3b3-3000-4000-8000-000000000003', $1, 'ATK-NET', 'Attack Terms', 90)`,
  price_lists: `INSERT INTO price_lists (id, tenant_id, name, kind, currency_code)
     VALUES ('b4b4b4b4-3000-4000-8000-000000000003', $1, 'Attack List', 'SALE', 'SAR')`,
  partners: `INSERT INTO partners (id, tenant_id, kind, code, name)
     VALUES ('b5b5b5b5-3000-4000-8000-000000000003', $1, 'CUSTOMER', 'ATK-P', 'Attack Partner')`,
  partner_contacts: `INSERT INTO partner_contacts (id, tenant_id, partner_id, name)
     VALUES ('b6b6b6b6-3000-4000-8000-000000000003', $1,
             'b5b5b5b5-0000-4000-8000-000000000002', 'Attack Contact')`,
  partner_addresses: `INSERT INTO partner_addresses (id, tenant_id, partner_id, type, line1)
     VALUES ('b7b7b7b7-3000-4000-8000-000000000003', $1,
             'b5b5b5b5-0000-4000-8000-000000000002', 'SHIPPING', 'Attack Line')`,
  item_categories: `INSERT INTO item_categories (id, tenant_id, code, name)
     VALUES ('b8b8b8b8-3000-4000-8000-000000000003', $1, 'ATK-CAT', 'Attack Category')`,
  uom_conversions: `INSERT INTO uom_conversions (id, tenant_id, from_uom_id, to_uom_id, factor)
     VALUES ('b9b9b9b9-3000-4000-8000-000000000003', $1,
             'b2b2b2b2-0000-4000-8000-000000000002', 'b2b2b2b2-1000-4000-8000-000000000002', 999)`,
  items: `INSERT INTO items (id, tenant_id, sku, name, kind, uom_id)
     VALUES ('babababa-3000-4000-8000-000000000003', $1, 'ATK-ITEM', 'Attack Item', 'STOCK',
             'b2b2b2b2-0000-4000-8000-000000000002')`,
  barcodes: `INSERT INTO barcodes (id, tenant_id, item_id, uom_id, code)
     VALUES ('bbbbbbbb-3000-4000-8000-000000000003', $1,
             'babababa-0000-4000-8000-000000000002', 'b2b2b2b2-0000-4000-8000-000000000002', '9999999999999')`,
  price_list_items: `INSERT INTO price_list_items (id, tenant_id, price_list_id, item_id, uom_id, unit_price, min_qty)
     VALUES ('bcbcbcbc-3000-4000-8000-000000000003', $1,
             'b4b4b4b4-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
             'b2b2b2b2-0000-4000-8000-000000000002', 42, 99)`,
  partner_balances: `INSERT INTO partner_balances (id, tenant_id, partner_id, draft_balance)
     VALUES ('bdbdbdbd-3000-4000-8000-000000000003', $1,
             'b5b5b5b5-0000-4000-8000-000000000002', 777)`,
  opening_balance_docs: `INSERT INTO opening_balance_docs (id, tenant_id, kind, account_id, amount, currency_code)
     VALUES ('bebebebe-3000-4000-8000-000000000003', $1, 'ACCOUNT',
             'b0b0b0b0-0000-4000-8000-000000000002', 100, 'SAR')`,
  file_objects: `INSERT INTO file_objects (id, tenant_id, owner_type, owner_id, storage_key, name, size_bytes, content_type)
     VALUES ('bfbfbfbf-3000-4000-8000-000000000003', $1, 'PARTNER',
             'b5b5b5b5-0000-4000-8000-000000000002', 'iso/attack.pdf', 'attack.pdf', 10, 'application/pdf')`,
  import_jobs: `INSERT INTO import_jobs (id, tenant_id, kind, format, upload_token, file_key)
     VALUES ('c0c0c0c0-3000-4000-8000-000000000003', $1, 'ITEMS', 'CSV', 'iso-attack-token',
             'iso/attack.csv')`,
  fiscal_years: `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date)
     VALUES ('c1c1c1c1-3000-4000-8000-000000000003', $1, 'ATK', '2027-01-01', '2027-12-31')`,
  fiscal_periods: `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date)
     VALUES ('c2c2c2c2-3000-4000-8000-000000000003', $1, 'c1c1c1c1-0000-4000-8000-000000000002',
             '2027-01', 'REGULAR', '2027-01-01', '2027-01-31')`,
  exchange_rates: `INSERT INTO exchange_rates (id, tenant_id, currency_code, rate_date, rate)
     VALUES ('c3c3c3c3-3000-4000-8000-000000000003', $1, 'EUR', '2026-02-01', 4.05)`,
  cost_centers: `INSERT INTO cost_centers (id, tenant_id, code, name)
     VALUES ('c4c4c4c4-3000-4000-8000-000000000003', $1, 'ATK', 'Attack Center')`,
  recurring_journals: `INSERT INTO recurring_journals (id, tenant_id, name, template, schedule, start_date, next_run_date)
     VALUES ('c5c5c5c5-3000-4000-8000-000000000003', $1, 'ATK', '{"lines": []}'::jsonb,
             'MONTHLY', '2026-02-01', '2026-03-01')`,
  approval_policies: `INSERT INTO approval_policies (id, tenant_id, doc_type, policy, applies_from)
     VALUES ('c6c6c6c6-3000-4000-8000-000000000003', $1, 'journal_entry',
             '{"mode": "none"}'::jsonb, '2026-02-01')`,
  numbering_sequences: `INSERT INTO numbering_sequences (id, tenant_id, doc_type, period_key, next_value)
     VALUES ('c7c7c7c7-3000-4000-8000-000000000003', $1, 'journal_entry', '2027', 1)`,
  number_assignments: `INSERT INTO number_assignments (id, tenant_id, doc_type, period_key, number, value)
     VALUES ('c8c8c8c8-3000-4000-8000-000000000003', $1, 'journal_entry', '2027', 'JE-2027-000001', 1)`,
  manual_journals: `INSERT INTO manual_journals (id, tenant_id, status, entry_date, currency_code)
     VALUES ('c9c9c9c9-3000-4000-8000-000000000003', $1, 'DRAFT', '2026-02-05', 'SAR')`,
  manual_journal_lines: `INSERT INTO manual_journal_lines (id, tenant_id, manual_journal_id, line_no, account_id, direction, amount)
     VALUES ('cacacaca-3000-4000-8000-000000000003', $1, 'c9c9c9c9-0000-4000-8000-000000000002',
             1, 'b0b0b0b0-0000-4000-8000-000000000002', 'DEBIT', 10)`,
  journal_templates: `INSERT INTO journal_templates (id, tenant_id, name, lines)
     VALUES ('cbcbcbcb-3000-4000-8000-000000000003', $1, 'ATK template', '[{"direction": "DEBIT"}]'::jsonb)`,
  journal_entries: `INSERT INTO journal_entries (id, tenant_id, entry_date, fiscal_period_id, currency_code, source_type, operation)
     VALUES ('cccccccc-3000-4000-8000-000000000003', $1, '2026-02-05',
             'c2c2c2c2-0000-4000-8000-000000000002', 'SAR', 'iso_attack', 'post')`,
  journal_lines: `INSERT INTO journal_lines (id, tenant_id, journal_entry_id, line_no, account_id, direction, amount, base_amount)
     VALUES ('cdcdcdcd-3000-4000-8000-000000000003', $1, 'cccccccc-0000-4000-8000-000000000002',
             3, 'b0b0b0b0-0000-4000-8000-000000000002', 'DEBIT', 10, 10)`,
  partner_subledger_entries: `INSERT INTO partner_subledger_entries (id, tenant_id, partner_id, journal_entry_id,
                                            journal_line_id, entry_date, direction, amount, base_amount, currency_code, source_type)
     VALUES ('cececece-3000-4000-8000-000000000003', $1, 'b5b5b5b5-0000-4000-8000-000000000002',
             'cccccccc-0000-4000-8000-000000000002', 'cdcdcdcd-0000-4000-8000-000000000002',
             '2026-01-20', 'DEBIT', 10, 10, 'SAR', 'iso_attack')`,
  reconciliation_runs: `INSERT INTO reconciliation_runs (id, tenant_id, kind, as_of, status, control_balance, subledger_balance)
     VALUES ('cfcfcfcf-3000-4000-8000-000000000003', $1, 'AP', '2026-02-28', 'OK', 0, 0)`,
  cash_accounts: `INSERT INTO cash_accounts (id, tenant_id, name, type, account_id, currency_code)
     VALUES ('d0d0d0d0-3000-4000-8000-000000000003', $1, 'Attack Cash', 'CASH',
             'b0b0b0b0-0000-4000-8000-000000000002', 'SAR')`,
  cash_movements: `INSERT INTO cash_movements (id, tenant_id, cash_account_id, direction, amount, currency_code, exchange_rate, base_amount, source_type, source_id, value_date)
     VALUES ('d2d2d2d2-3000-4000-8000-000000000003', $1, 'd0d0d0d0-0000-4000-8000-000000000002', 'OUT',
             10, 'SAR', 1, 10, 'expense', 'd0d0d0d0-0000-4000-8000-000000000002', '2027-02-01')`,
  receipts: `INSERT INTO receipts (id, tenant_id, status, cash_account_id, partner_id, method, currency_code, amount, value_date)
     VALUES ('d3d3d3d3-3000-4000-8000-000000000003', $1, 'DRAFT', 'd0d0d0d0-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', 'CASH', 'SAR', 10, '2027-02-01')`,
  payments: `INSERT INTO payments (id, tenant_id, status, cash_account_id, partner_id, method, currency_code, amount, value_date)
     VALUES ('d4d4d4d4-3000-4000-8000-000000000003', $1, 'DRAFT', 'd0d0d0d0-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', 'CASH', 'SAR', 10, '2027-02-01')`,
  treasury_allocations: `INSERT INTO treasury_allocations (id, tenant_id, receipt_id, open_item_id, amount)
     VALUES ('d5d5d5d5-3000-4000-8000-000000000003', $1, 'd3d3d3d3-0000-4000-8000-000000000002',
             'cececece-0000-4000-8000-000000000002', 5)`,
  expense_categories: `INSERT INTO expense_categories (id, tenant_id, code, name, name_ar, account_id)
     VALUES ('d6d6d6d6-3000-4000-8000-000000000003', $1, 'ATK', 'Attack', 'هجوم',
             'b0b0b0b0-0000-4000-8000-000000000002')`,
  expenses: `INSERT INTO expenses (id, tenant_id, status, category_id, cash_account_id, payee_name, currency_code, amount, value_date)
     VALUES ('d7d7d7d7-3000-4000-8000-000000000003', $1, 'DRAFT', 'd6d6d6d6-0000-4000-8000-000000000002',
             'd0d0d0d0-0000-4000-8000-000000000002', 'Attack Payee', 'SAR', 10, '2027-02-01')`,
  cash_transfers: `INSERT INTO cash_transfers (id, tenant_id, status, from_account_id, to_account_id, currency_code, amount, fee_amount, value_date)
     VALUES ('d8d8d8d8-3000-4000-8000-000000000003', $1, 'DRAFT', 'd0d0d0d0-0000-4000-8000-000000000002',
             'd1d1d1d1-0000-4000-8000-000000000002', 'SAR', 10, 0, '2027-02-01')`,
  cashier_shifts: `INSERT INTO cashier_shifts (id, tenant_id, status, cash_account_id, currency_code, opening_amount)
     VALUES ('d9d9d9d9-3000-4000-8000-000000000003', $1, 'OPEN', 'd0d0d0d0-0000-4000-8000-000000000002',
             'SAR', 10)`,
  bank_statements: `INSERT INTO bank_statements (id, tenant_id, status, cash_account_id, period_start, period_end, file_name, file_hash, adapter_id)
     VALUES ('dadadada-3000-4000-8000-000000000003', $1, 'IMPORTED', 'd1d1d1d1-0000-4000-8000-000000000002',
             '2027-02-01', '2027-02-28', 'attack.csv', repeat('c', 64), 'generic-csv')`,
  bank_statement_lines: `INSERT INTO bank_statement_lines (id, tenant_id, bank_statement_id, line_no, line_date, amount)
     VALUES ('dbdbdbdb-3000-4000-8000-000000000003', $1, 'dadadada-0000-4000-8000-000000000002',
             2, '2027-02-05', 25)`,
  // PHASE-009 tax cluster (migration 0013) — FK targets are the FOREIGN
  // tenant's own rows so the RLS WITH CHECK is the isolated rejection.
  tax_codes: `INSERT INTO tax_codes (id, tenant_id, code, name, country_code, default_treatment)
     VALUES ('e0e0e0e0-3000-4000-8000-000000000003', $1, 'ATK-INS', 'Attack Insert', 'SA', 'STANDARD_RATED')`,
  tax_registrations: `INSERT INTO tax_registrations (id, tenant_id, country_code, status, registration_number, effective_from)
     VALUES ('e1e1e1e1-3000-4000-8000-000000000003', $1, 'SA', 'REGISTERED', '300000000000009', '2026-01-01')`,
  tax_pack_bindings: `INSERT INTO tax_pack_bindings (id, tenant_id, country_code, pack_version)
     VALUES ('e2e2e2e2-3000-4000-8000-000000000003', $1, 'SA', '1.0.0-baseline')`,
  tax_document_summaries: `INSERT INTO tax_document_summaries (id, tenant_id, source_type, source_id, document_date,
        country_code, direction, treatment, rate, taxable_base, tax_amount, snapshot, tax_code_id)
     VALUES ('e3e3e3e3-3000-4000-8000-000000000003', $1, 'iso_fixture', $1, '2027-02-01', 'SA',
        'INPUT', 'STANDARD_RATED', 15.0000, 100, 15, '{"treatment":"STANDARD_RATED"}'::jsonb,
        'e0e0e0e0-0000-4000-8000-000000000002')`,
  vat_returns: `INSERT INTO vat_returns (id, tenant_id, country_code, period_start, period_end, summary, cross_check)
     VALUES ('e4e4e4e4-3000-4000-8000-000000000003', $1, 'SA', '2027-02-01', '2027-02-28', '{}'::jsonb, '{}'::jsonb)`,
  e_invoicing_submissions: `INSERT INTO e_invoicing_submissions (id, tenant_id, country_code, adapter_id, source_type, source_id, status)
     VALUES ('e5e5e5e5-3000-4000-8000-000000000003', $1, 'SA', 'fake', 'iso_fixture', $1, 'PENDING')`,
  // PHASE-010 inventory cluster (migrations 0014/0015) — warehouse refs
  // point at the FOREIGN tenant's own fixture rows so the RLS WITH CHECK
  // is the only failing constraint (FKs would otherwise fire first).
  warehouses: `INSERT INTO warehouses (id, tenant_id, branch_id, code, name)
     VALUES ('f0f0f0f0-3000-4000-8000-000000000003', $1,
             'abababab-0000-4000-8000-000000000002', 'ATK', 'Attack WH')`,
  item_warehouse_settings: `INSERT INTO item_warehouse_settings (id, tenant_id, item_id, warehouse_id, reorder_level, min_qty)
     VALUES ('f1f1f1f1-3000-4000-8000-000000000003', $1, 'babababa-0000-4000-8000-000000000002',
             'f0f0f0f0-2000-4000-8000-000000000002', 5, 2)`,
  stock_moves: `INSERT INTO stock_moves (id, tenant_id, item_id, warehouse_id, direction, move_kind, qty, unit_cost, value_amount, source_type, source_id, moved_at)
     VALUES ('f4f4f4f4-3000-4000-8000-000000000003', $1, 'babababa-0000-4000-8000-000000000002',
             'f0f0f0f0-2000-4000-8000-000000000002', 'IN', 'receipt', 10, 2.5, 25,
             'manual_receipt', 'f4f4f4f4-3000-4000-8000-000000000003', '2027-01-05')`,
  stock_layers: `INSERT INTO stock_layers (id, tenant_id, item_id, warehouse_id, remaining_qty, unit_cost, source_move_id, received_at)
     VALUES ('f5f5f5f5-3000-4000-8000-000000000003', $1, 'babababa-0000-4000-8000-000000000002',
             'f0f0f0f0-2000-4000-8000-000000000002', 10, 2.5,
             'f4f4f4f4-3000-4000-8000-000000000003', '2027-01-05')`,
  item_stock: `INSERT INTO item_stock (id, tenant_id, item_id, warehouse_id, qty, avg_cost)
     VALUES ('f6f6f6f6-3000-4000-8000-000000000003', $1, 'babababa-0000-4000-8000-000000000002',
             'f0f0f0f0-2000-4000-8000-000000000002', 10, 2.5)`,
  stock_transfers: `INSERT INTO stock_transfers (id, tenant_id, from_warehouse_id, to_warehouse_id, status)
     VALUES ('f7f7f7f7-3000-4000-8000-000000000003', $1, 'f0f0f0f0-1000-4000-8000-000000000002',
             'f0f0f0f0-2000-4000-8000-000000000002', 'DRAFT')`,
  stock_transfer_lines: `INSERT INTO stock_transfer_lines (id, tenant_id, transfer_id, line_no, item_id, qty)
     VALUES ('f8f8f8f8-3000-4000-8000-000000000003', $1, 'f7f7f7f7-0000-4000-8000-000000000002', 2,
             'babababa-0000-4000-8000-000000000002', 4)`,
  stock_adjustments: `INSERT INTO stock_adjustments (id, tenant_id, warehouse_id, item_id, reason, delta_qty)
     VALUES ('f9f9f9f9-3000-4000-8000-000000000003', $1, 'f0f0f0f0-2000-4000-8000-000000000002',
             'babababa-0000-4000-8000-000000000002', 'DAMAGE', -1)`,
  stock_reservations: `INSERT INTO stock_reservations (id, tenant_id, item_id, warehouse_id, qty, holder_type)
     VALUES ('fafafafa-3000-4000-8000-000000000003', $1, 'babababa-0000-4000-8000-000000000002',
             'f0f0f0f0-2000-4000-8000-000000000002', 2, 'MANUAL')`,
  item_batches: `INSERT INTO item_batches (id, tenant_id, item_id, batch_no)
     VALUES ('f2f2f2f2-3000-4000-8000-000000000003', $1, 'babababa-0000-4000-8000-000000000002', 'ATK-B')`,
  item_serials: `INSERT INTO item_serials (id, tenant_id, item_id, serial_no)
     VALUES ('f3f3f3f3-3000-4000-8000-000000000003', $1, 'babababa-0000-4000-8000-000000000002', 'ATK-SN')`,
  stock_counts: `INSERT INTO stock_counts (id, tenant_id, warehouse_id, status, snapshot_at)
     VALUES ('fbfbfbfb-3000-4000-8000-000000000003', $1, 'f0f0f0f0-2000-4000-8000-000000000002',
             'DRAFT', '2027-01-10T09:00:00Z')`,
  stock_count_lines: `INSERT INTO stock_count_lines (id, tenant_id, stock_count_id, line_no, item_id, batch_id, system_qty)
     VALUES ('fcfcfcfc-3000-4000-8000-000000000003', $1, 'fbfbfbfb-0000-4000-8000-000000000002', 2,
             'babababa-0000-4000-8000-000000000002', 'f2f2f2f2-0000-4000-8000-000000000002', 10)`,
  // PHASE-011 purchasing cluster (migrations 0016/0017) — FK targets are
  // the FOREIGN tenant's own fixture rows so the RLS WITH CHECK is the
  // isolated rejection.
  purchase_requests: `INSERT INTO purchase_requests (id, tenant_id, branch_id, status)
     VALUES ('5a5a5a5a-3000-4000-8000-000000000003', $1, 'abababab-0000-4000-8000-000000000002', 'DRAFT')`,
  purchase_request_lines: `INSERT INTO purchase_request_lines (id, tenant_id, request_id, line_no, item_id, qty)
     VALUES ('5b5b5b5b-3000-4000-8000-000000000003', $1, '5a5a5a5a-0000-4000-8000-000000000002', 2,
             'babababa-0000-4000-8000-000000000002', 5)`,
  purchase_orders: `INSERT INTO purchase_orders (id, tenant_id, branch_id, supplier_id, order_date, currency_code, status)
     VALUES ('5c5c5c5c-3000-4000-8000-000000000003', $1, 'abababab-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', '2027-02-01', 'SAR', 'DRAFT')`,
  purchase_order_lines: `INSERT INTO purchase_order_lines (id, tenant_id, order_id, line_no, item_id, qty, unit_price, net_amount)
     VALUES ('5d5d5d5d-3000-4000-8000-000000000003', $1, '5c5c5c5c-0000-4000-8000-000000000002', 2,
             'babababa-0000-4000-8000-000000000002', 5, 2.5, 12.5)`,
  goods_receipts: `INSERT INTO goods_receipts (id, tenant_id, branch_id, supplier_id, po_id, warehouse_id, receipt_date, status)
     VALUES ('5e5e5e5e-3000-4000-8000-000000000003', $1, 'abababab-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', '5c5c5c5c-0000-4000-8000-000000000002',
             'f0f0f0f0-2000-4000-8000-000000000002', '2027-02-05', 'DRAFT')`,
  goods_receipt_lines: `INSERT INTO goods_receipt_lines (id, tenant_id, receipt_id, line_no, item_id, qty, unit_cost, value_amount)
     VALUES ('5f5f5f5f-3000-4000-8000-000000000003', $1, '5e5e5e5e-0000-4000-8000-000000000002', 2,
             'babababa-0000-4000-8000-000000000002', 5, 2.5, 12.5)`,
  supplier_invoices: `INSERT INTO supplier_invoices (id, tenant_id, branch_id, supplier_id, invoice_no, invoice_date, due_date, currency_code, status)
     VALUES ('60606060-3000-4000-8000-000000000003', $1, 'abababab-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', 'ATK-001', '2027-02-10', '2027-03-12', 'SAR', 'DRAFT')`,
  supplier_invoice_lines: `INSERT INTO supplier_invoice_lines (id, tenant_id, invoice_id, line_no, item_id, qty, unit_price, net_amount)
     VALUES ('61616161-3000-4000-8000-000000000003', $1, '60606060-0000-4000-8000-000000000002', 2,
             'babababa-0000-4000-8000-000000000002', 5, 2.5, 12.5)`,
  debit_notes: `INSERT INTO debit_notes (id, tenant_id, branch_id, supplier_id, ref_invoice_id, note_date, currency_code, status)
     VALUES ('62626262-3000-4000-8000-000000000003', $1, 'abababab-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', '60606060-0000-4000-8000-000000000002', '2027-02-15', 'SAR', 'DRAFT')`,
  debit_note_lines: `INSERT INTO debit_note_lines (id, tenant_id, note_id, line_no, item_id, qty, unit_price, net_amount)
     VALUES ('63636363-3000-4000-8000-000000000003', $1, '62626262-0000-4000-8000-000000000002', 2,
             'babababa-0000-4000-8000-000000000002', 1, 1, 1)`,
  landed_costs: `INSERT INTO landed_costs (id, tenant_id, grn_id, cost_type, amount, allocation_method, charge_account_id, status)
     VALUES ('64646464-3000-4000-8000-000000000003', $1, '5e5e5e5e-0000-4000-8000-000000000002',
             'freight', 2, 'VALUE', 'b0b0b0b0-0000-4000-8000-000000000002', 'DRAFT')`,
  landed_cost_allocations: `INSERT INTO landed_cost_allocations (id, tenant_id, landed_cost_id, grn_line_id, item_id, warehouse_id, qty_at_allocation, remaining_qty, allocated_amount)
     VALUES ('65656565-3000-4000-8000-000000000003', $1, '64646464-0000-4000-8000-000000000002',
             '5f5f5f5f-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
             'f0f0f0f0-2000-4000-8000-000000000002', 5, 5, 2)`,
  purchase_reallocations: `INSERT INTO purchase_reallocations (id, tenant_id, doc_no, payment_id, supplier_id, reason, total_amount)
     VALUES ('66666666-3000-4000-8000-000000000003', $1, 'RAL-ATK-1', 'd4d4d4d4-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', 'attack re-allocation', 1)`,
  purchase_reallocation_lines: `INSERT INTO purchase_reallocation_lines (id, tenant_id, reallocation_id, line_no, to_open_item_id, amount)
     VALUES ('67676767-3000-4000-8000-000000000003', $1, '66666666-0000-4000-8000-000000000002', 2,
             'cececece-0000-4000-8000-000000000002', 1)`,
  // PHASE-012 sales cluster (migrations 0018/0019) — FK targets are the
  // FOREIGN tenant's own fixture rows so the RLS WITH CHECK is the
  // isolated rejection.
  sales_reps: `INSERT INTO sales_reps (id, tenant_id, code, name, status)
     VALUES ('70707070-3000-4000-8000-000000000003', $1, 'ATK-REP', 'Attack Rep', 'ACTIVE')`,
  quotations: `INSERT INTO quotations (id, tenant_id, branch_id, customer_id, quote_date, valid_until, currency_code, status)
     VALUES ('71717171-3000-4000-8000-000000000003', $1, 'abababab-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', '2027-02-01', '2027-03-03', 'SAR', 'DRAFT')`,
  quotation_lines: `INSERT INTO quotation_lines (id, tenant_id, quotation_id, line_no, item_id, qty, unit_price, net_amount)
     VALUES ('72727272-3000-4000-8000-000000000003', $1, '71717171-0000-4000-8000-000000000002', 2,
             'babababa-0000-4000-8000-000000000002', 5, 2.5, 12.5)`,
  sales_orders: `INSERT INTO sales_orders (id, tenant_id, branch_id, customer_id, warehouse_id, order_date, currency_code, status)
     VALUES ('73737373-3000-4000-8000-000000000003', $1, 'abababab-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', 'f0f0f0f0-1000-4000-8000-000000000002',
             '2027-02-02', 'SAR', 'DRAFT')`,
  sales_order_lines: `INSERT INTO sales_order_lines (id, tenant_id, order_id, line_no, item_id, qty, unit_price, net_amount)
     VALUES ('74747474-3000-4000-8000-000000000003', $1, '73737373-0000-4000-8000-000000000002', 2,
             'babababa-0000-4000-8000-000000000002', 5, 2.5, 12.5)`,
  delivery_notes: `INSERT INTO delivery_notes (id, tenant_id, branch_id, customer_id, warehouse_id, delivery_date, currency_code, status)
     VALUES ('75757575-3000-4000-8000-000000000003', $1, 'abababab-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', 'f0f0f0f0-1000-4000-8000-000000000002',
             '2027-02-05', 'SAR', 'DRAFT')`,
  delivery_note_lines: `INSERT INTO delivery_note_lines (id, tenant_id, delivery_id, line_no, item_id, qty, unit_price, net_amount)
     VALUES ('76767676-3000-4000-8000-000000000003', $1, '75757575-0000-4000-8000-000000000002', 2,
             'babababa-0000-4000-8000-000000000002', 5, 2.5, 12.5)`,
  sales_invoices: `INSERT INTO sales_invoices (id, tenant_id, branch_id, customer_id, kind, invoice_date, due_date, currency_code, status)
     VALUES ('77777777-3000-4000-8000-000000000003', $1, 'abababab-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', 'CREDIT', '2027-02-10', '2027-03-12', 'SAR', 'DRAFT')`,
  sales_invoice_lines: `INSERT INTO sales_invoice_lines (id, tenant_id, invoice_id, line_no, item_id, qty, unit_price, net_amount)
     VALUES ('78787878-3000-4000-8000-000000000003', $1, '77777777-0000-4000-8000-000000000002', 2,
             'babababa-0000-4000-8000-000000000002', 5, 2.5, 12.5)`,
  credit_notes: `INSERT INTO credit_notes (id, tenant_id, branch_id, customer_id, invoice_id, note_date, currency_code, status)
     VALUES ('79797979-3000-4000-8000-000000000003', $1, 'abababab-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', '77777777-0000-4000-8000-000000000002',
             '2027-02-15', 'SAR', 'DRAFT')`,
  credit_note_lines: `INSERT INTO credit_note_lines (id, tenant_id, note_id, line_no, invoice_line_id, item_id, qty, unit_price, net_amount)
     VALUES ('7a7a7a7a-3000-4000-8000-000000000003', $1, '79797979-0000-4000-8000-000000000002', 2,
             '78787878-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002', 1, 1, 1)`,
  sales_reallocations: `INSERT INTO sales_reallocations (id, tenant_id, doc_no, receipt_id, customer_id, reason, total_amount)
     VALUES ('7b7b7b7b-3000-4000-8000-000000000003', $1, 'SRAL-ATK-1', 'd3d3d3d3-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', 'attack sales re-allocation', 1)`,
  sales_reallocation_lines: `INSERT INTO sales_reallocation_lines (id, tenant_id, reallocation_id, line_no, to_open_item_id, amount)
     VALUES ('7c7c7c7c-3000-4000-8000-000000000003', $1, '7b7b7b7b-0000-4000-8000-000000000002', 2,
             'cececece-0000-4000-8000-000000000002', 1)`,
  // PHASE-013 reporting cluster (migration 0020) — the attack rows carry
  // distinct params_hash / template keys so the RLS WITH CHECK is the
  // isolated rejection, never the (tenant, key) unique constraint.
  report_runs: `INSERT INTO report_runs (id, tenant_id, report_key, contract_version, params,
                                      params_hash, execution_class, status)
     VALUES ('7d7d7d7d-3000-4000-8000-000000000003', $1, 'financial.trial-balance', 1,
             '{"locale": "ar"}'::jsonb, 'iso-attack', 'inline', 'QUEUED')`,
  print_templates: `INSERT INTO print_templates (id, tenant_id, key, version, locale_variants)
     VALUES ('7e7e7e7e-3000-4000-8000-000000000003', $1, 'receipt-58', 1, '{"ar": 1}'::jsonb)`,
  subscription_invoices: `INSERT INTO subscription_invoices (
       id, tenant_id, subscription_id, number, plan_key, period_start, period_end,
       amount, currency_code, status, source, due_date, placeholder_price)
     VALUES ('71717171-3000-4000-8000-000000000003', $1,
       'adadadad-0000-4000-8000-000000000002', 'BI-2026-0099', 'business',
       '2026-01-01', '2026-01-31', '0.0000', 'SAR', 'OPEN', 'checkout', '2026-01-08', true)`,
  billing_events: `INSERT INTO billing_events (id, tenant_id, type, payload, idempotency_key)
     VALUES ('72727272-3000-4000-8000-000000000003', $1, 'trial.started', '{}'::jsonb, 'iso-attack-1')`,
  usage_counters: `INSERT INTO usage_counters (id, tenant_id, counter_key, period, value)
     VALUES ('73737373-3000-4000-8000-000000000003', $1, 'documents_per_month', '2026-01', 5)`,
  notifications: `INSERT INTO notifications (id, tenant_id, category, severity, title, body)
     VALUES ('74747474-3000-4000-8000-000000000003', $1, 'subscription', 'info',
       '{"ar":"س","en":"S"}'::jsonb, '{"ar":"ب","en":"B"}'::jsonb)`,
  notification_prefs: `INSERT INTO notification_prefs (id, tenant_id, user_id, category, in_app, email)
     VALUES ('75757575-3000-4000-8000-000000000003', $1,
       'eeeeeeee-0000-4000-8000-000000000001', 'limits', true, true)`,
  tenant_industry_config: `INSERT INTO tenant_industry_config (
       id, tenant_id, template_key, applied_version, applied_manifest_hash)
     VALUES ('76767676-3000-4000-8000-000000000003', $1, 'industry.grocery', '1.0.0', 'iso-attack')`,
  item_components: `INSERT INTO item_components (id, tenant_id, composite_item_id, component_item_id, qty)
     VALUES ('77777777-3000-4000-8000-000000000003', $1,
       'babababa-0000-4000-8000-000000000002', '1f1f1f1f-0000-4000-8000-000000000002', 1)`,
  // PHASE-016 POS cluster (migration 0024).
  pos_terminals: `INSERT INTO pos_terminals (id, tenant_id, code, name, branch_id, cash_account_id)
     VALUES ('78787878-3000-4000-8000-000000000003', $1, 'ISO-ATK', 'Attack Terminal',
       'abababab-0000-4000-8000-000000000002', 'b0b0b0b0-0000-4000-8000-000000000002')`,
  pos_tables: `INSERT INTO pos_tables (id, tenant_id, branch_id, zone, label)
     VALUES ('79797979-3000-4000-8000-000000000003', $1,
       'abababab-0000-4000-8000-000000000002', 'MAIN', 'ATK')`,
  pos_checks: `INSERT INTO pos_checks (id, tenant_id, branch_id, check_no)
     VALUES ('7a7a7a7a-3000-4000-8000-000000000003', $1,
       'abababab-0000-4000-8000-000000000002', 'ISO-ATK')`,
  pos_kitchen_tickets: `INSERT INTO pos_kitchen_tickets (id, tenant_id, check_id, ticket_no)
     VALUES ('7b7b7b7b-3000-4000-8000-000000000003', $1,
       '24242424-0000-4000-8000-000000000002', 'KT-ATK')`,
  change_log: `INSERT INTO change_log (tenant_id, entity_type, entity_id, op)
     VALUES ($1, 'items', 'iso-attack-row', 'UPSERT')`,
  sync_cursors: `INSERT INTO sync_cursors (id, tenant_id, device_id, entity_type, last_seq)
     VALUES ('7c7c7c7c-3000-4000-8000-000000000003', $1,
       'dddddddd-0000-4000-8000-000000000002', 'items', 1)`,
  tombstones: `INSERT INTO tombstones (id, tenant_id, entity_type, entity_id, deleted_at, gc_after)
     VALUES ('3c3c3c3c-0000-4000-8000-000000000003', $1, 'items',
       '3c3c3c3c-0000-4000-8000-00000000aa03', now(), now() + interval '90 days')`,
  inbox_commands: `INSERT INTO inbox_commands (id, tenant_id, device_id, command_id, idempotency_key,
                                              entity_type, intent, status, result, processed_at)
     VALUES ('3d3d3d3d-0000-4000-8000-000000000003', $1, 'dddddddd-0000-4000-8000-000000000002',
       'iso-attack-inbox-cmd', 'iso-attack-inbox-key', 'pos_sale', 'create', 'REJECTED',
       '{}'::jsonb, now())`,
  // PHASE-017 automotive & distribution cluster (migration 0025).
  vehicles: `INSERT INTO vehicles (id, tenant_id, partner_id, make, model)
     VALUES ('7d7d7d7d-3000-4000-8000-000000000003', $1,
       'b5b5b5b5-0000-4000-8000-000000000002', 'Attack', 'Make')`,
  job_cards: `INSERT INTO job_cards (id, tenant_id, branch_id, card_no, customer_id, warehouse_id)
     VALUES ('7e7e7e7e-3000-4000-8000-000000000003', $1, 'abababab-0000-4000-8000-000000000002',
       'JC-ATK', 'b5b5b5b5-0000-4000-8000-000000000002', 'f0f0f0f0-1000-4000-8000-000000000002')`,
  job_card_lines: `INSERT INTO job_card_lines (id, tenant_id, job_card_id, line_no, line_type, item_id, qty)
     VALUES ('7f7f7f7f-3000-4000-8000-000000000003', $1,
       '28282828-0000-4000-8000-000000000002', 9, 'PARTS',
       'babababa-0000-4000-8000-000000000002', 1)`,
  customer_tiers: `INSERT INTO customer_tiers (id, tenant_id, code, name)
     VALUES ('80808080-3000-4000-8000-000000000003', $1, 'ISO-ATK-TIER', 'Attack Tier')`,
  free_goods_rules: `INSERT INTO free_goods_rules (id, tenant_id, code, name, buy_item_id, buy_qty,
                                     get_item_id, get_qty, reason_code)
     VALUES ('81818181-3000-4000-8000-000000000003', $1, 'ISO-ATK-FOC', 'Attack FOC',
       'babababa-0000-4000-8000-000000000002', 10,
       'babababa-0000-4000-8000-000000000002', 1, 'ISO-ATK')`,
  routes: `INSERT INTO routes (id, tenant_id, code, name)
     VALUES ('82828282-3000-4000-8000-000000000003', $1, 'ISO-ATK-RT', 'Attack Route')`,
  route_customers: `INSERT INTO route_customers (id, tenant_id, route_id, customer_id, visit_order)
     VALUES ('83838383-3000-4000-8000-000000000003', $1,
       '2c2c2c2c-0000-4000-8000-000000000002', 'b5b5b5b5-0000-4000-8000-000000000002', 9)`,
  route_visits: `INSERT INTO route_visits (id, tenant_id, route_id, customer_id, planned_date, status)
     VALUES ('84848484-3000-4000-8000-000000000003', $1,
       '2c2c2c2c-0000-4000-8000-000000000002', 'b5b5b5b5-0000-4000-8000-000000000002',
       '2026-02-03', 'PLANNED')`,
  van_stocks: `INSERT INTO van_stocks (id, tenant_id, warehouse_id, item_id, qty, value)
     VALUES ('85858585-3000-4000-8000-000000000003', $1,
       'f0f0f0f0-2000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002', 1, 10)`,
  rep_settlements: `INSERT INTO rep_settlements (id, tenant_id, settlement_no, sales_rep_id,
                                    settlement_date, status)
     VALUES ('86868686-3000-4000-8000-000000000003', $1, 'STL-ATK',
       '70707070-0000-4000-8000-000000000002', '2026-02-03', 'DRAFT')`,
  rep_settlement_lines: `INSERT INTO rep_settlement_lines (id, tenant_id, settlement_id, line_no,
                                          component, amount)
     VALUES ('87878787-3000-4000-8000-000000000003', $1,
       '30303030-0000-4000-8000-000000000002', 9, 'OPENING_CASH', 0)`,
  commission_runs: `INSERT INTO commission_runs (id, tenant_id, period_from, period_to, basis)
     VALUES ('88888888-3000-4000-8000-000000000003', $1, '2026-03-01', '2026-03-31', 'INVOICED')`,
  commission_run_lines: `INSERT INTO commission_run_lines (id, tenant_id, run_id, sales_rep_id,
                                            base_amount, rate_applied, commission_amount)
     VALUES ('89898989-3000-4000-8000-000000000003', $1,
       '32323232-0000-4000-8000-000000000002', '70707070-0000-4000-8000-000000000002',
       100, 1, 1)`,
  // PHASE-018 manufacturing cluster (migration 0026) — FK targets are the
  // FOREIGN tenant's own fixture rows so the RLS WITH CHECK is the isolated
  // rejection (line_no/version_no 9 avoid the sibling fixtures' uniques).
  bills_of_materials: `INSERT INTO bills_of_materials (id, tenant_id, item_id, version_no, status,
                                          output_uom_id, yield_pct)
     VALUES ('8a8a8a8a-3000-4000-8000-000000000003', $1,
       'babababa-0000-4000-8000-000000000002', 9, 'DRAFT',
       'b2b2b2b2-0000-4000-8000-000000000002', 100)`,
  bom_lines: `INSERT INTO bom_lines (id, tenant_id, bom_id, line_no, component_item_id, uom_id,
                          qty_per_output, scrap_pct)
     VALUES ('8b8b8b8b-3000-4000-8000-000000000003', $1,
       '34343434-0000-4000-8000-000000000002', 9, 'babababa-0000-4000-8000-000000000002',
       'b2b2b2b2-0000-4000-8000-000000000002', 1, 0)`,
  production_orders: `INSERT INTO production_orders (id, tenant_id, branch_id, status, bom_id, item_id,
                                       uom_id, planned_qty, materials_warehouse_id,
                                       fg_warehouse_id)
     VALUES ('8c8c8c8c-3000-4000-8000-000000000003', $1, 'abababab-0000-4000-8000-000000000002',
       'DRAFT', '34343434-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
       'b2b2b2b2-0000-4000-8000-000000000002', 10,
       'f0f0f0f0-1000-4000-8000-000000000002', 'f0f0f0f0-2000-4000-8000-000000000002')`,
  production_order_lines: `INSERT INTO production_order_lines (id, tenant_id, order_id, line_no,
                                            component_item_id, uom_id, planned_qty)
     VALUES ('8d8d8d8d-3000-4000-8000-000000000003', $1,
       '36363636-0000-4000-8000-000000000002', 9, 'babababa-0000-4000-8000-000000000002',
       'b2b2b2b2-0000-4000-8000-000000000002', 1)`,
  production_consumptions: `INSERT INTO production_consumptions (id, tenant_id, order_id, item_id,
                                            qty, unit_cost, value, consumed_at)
     VALUES ('8e8e8e8e-3000-4000-8000-000000000003', $1,
       '36363636-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
       1, 2.5, 2.5, now())`,
  production_scraps: `INSERT INTO production_scraps (id, tenant_id, order_id, reason_code, qty,
                                     value, scrapped_at)
     VALUES ('8f8f8f8f-3000-4000-8000-000000000003', $1,
       '36363636-0000-4000-8000-000000000002', 'ISO-ATK', 1, 2.5, now())`,
  inspections: `INSERT INTO inspections (id, tenant_id, target_type, order_id, result, inspected_at)
     VALUES ('90909090-3000-4000-8000-000000000003', $1, 'production_order',
       '36363636-0000-4000-8000-000000000002', 'PASS', now())`,
  // PHASE-019 crm/service-billing cluster (migration 0027) — FK targets are
  // the FOREIGN tenant's own fixture rows so the RLS WITH CHECK is the
  // isolated rejection (period keys/line numbers 9 avoid the sibling
  // fixtures' uniques; contract_invoices keeps period_key NULL so the
  // schedule fixture's partial unique is untouched).
  projects: `INSERT INTO projects (id, tenant_id, code, name, status)
     VALUES ('91919191-3000-4000-8000-000000000003', $1, 'ATK', 'Attack Project', 'OPEN')`,
  leads: `INSERT INTO leads (id, tenant_id, name, source, status)
     VALUES ('92929292-3000-4000-8000-000000000003', $1, 'Attack Lead', 'CALL', 'NEW')`,
  crm_tasks: `INSERT INTO crm_tasks (id, tenant_id, title, related_type, related_id, status)
     VALUES ('93939393-3000-4000-8000-000000000003', $1, 'Attack Task', 'LEAD',
       '91919191-0000-4000-8000-000000000002', 'OPEN')`,
  crm_activities: `INSERT INTO crm_activities (id, tenant_id, kind, related_type, related_id,
                                    occurred_at, summary)
     VALUES ('94949494-3000-4000-8000-000000000003', $1, 'NOTE', 'LEAD',
       '91919191-0000-4000-8000-000000000002', now(), 'Attack Activity')`,
  service_contracts: `INSERT INTO service_contracts (id, tenant_id, partner_id, title, fee_model,
                                        start_date, end_date, monthly_amount,
                                        currency_code, status)
     VALUES ('95959595-3000-4000-8000-000000000003', $1, 'b5b5b5b5-0000-4000-8000-000000000002',
       'Attack Contract', 'RETAINER', '2027-01-01', '2027-06-30', 100, 'SAR', 'DRAFT')`,
  contract_billing_schedule: `INSERT INTO contract_billing_schedule (id, tenant_id, contract_id,
                                              entry_type, period_key, period_start,
                                              period_end, bill_date, amount,
                                              fee_item_id, status)
     VALUES ('96969696-3000-4000-8000-000000000003', $1, '94949494-0000-4000-8000-000000000002',
       'RETAINER_PERIOD', '2027-09', '2027-09-01', '2027-09-30', '2027-09-01', 100,
       'babababa-0000-4000-8000-000000000002', 'PLANNED')`,
  contract_invoices: `INSERT INTO contract_invoices (id, tenant_id, contract_id, invoice_id, status)
     VALUES ('97979797-3000-4000-8000-000000000003', $1, '94949494-0000-4000-8000-000000000002',
       '77777777-0000-4000-8000-000000000002', 'GENERATED')`,
  contract_advances: `INSERT INTO contract_advances (id, tenant_id, contract_id, receipt_id,
                                        amount, status)
     VALUES ('98989898-3000-4000-8000-000000000003', $1, '94949494-0000-4000-8000-000000000002',
       'd3d3d3d3-0000-4000-8000-000000000002', 25, 'HELD')`,
  service_orders: `INSERT INTO service_orders (id, tenant_id, branch_id, partner_id, warehouse_id,
                                  status)
     VALUES ('99999999-3000-4000-8000-000000000003', $1, 'abababab-0000-4000-8000-000000000002',
       'b5b5b5b5-0000-4000-8000-000000000002', 'f0f0f0f0-1000-4000-8000-000000000002', 'DRAFT')`,
  service_order_lines: `INSERT INTO service_order_lines (id, tenant_id, order_id, line_no, line_type,
                                        item_id, estimated_hours, unit_price, qty, status)
     VALUES ('a0a0a0a0-3000-4000-8000-000000000003', $1, '98989898-0000-4000-8000-000000000002',
       9, 'SERVICE', 'babababa-0000-4000-8000-000000000002', 3, 150, 1, 'PENDING')`,
  crm_time_entries: `INSERT INTO crm_time_entries (id, tenant_id, entry_date, hours, fee_item_id,
                                   project_id, contract_id, unit_rate, narrative,
                                   billable, status)
     VALUES ('a1a1a1a1-3000-4000-8000-000000000003', $1, '2027-02-03', 1,
       'babababa-0000-4000-8000-000000000002', 'a1a1a1a1-0000-4000-8000-000000000002',
       '94949494-0000-4000-8000-000000000002', 250, 'Attack entry', true, 'DRAFT')`,
  // PHASE-023 external-integrations cluster (migration 0035) — FK targets
  // are the FOREIGN tenant's own rows (the certificate, the statement) so
  // the RLS WITH CHECK stays the isolated rejection; unique shapes
  // (secret_path, provider_ref, natural keys) use fresh attack values.
  e_invoicing_certificates: `INSERT INTO e_invoicing_certificates (id, tenant_id, country_code,
        adapter_id, label, key_version, secret_path, fingerprint, not_before, not_after, status)
     VALUES ('a2a2a2a2-3000-4000-8000-000000000003', $1, 'SA', 'fake', 'Attack insert',
       'k1', 'einvoicing/SA/iso-attack', 'fp-atk', '2026-01-01', '2027-01-01', 'ACTIVE')`,
  e_invoicing_certificate_usage: `INSERT INTO e_invoicing_certificate_usage (id, tenant_id,
        certificate_id, operation, key_version)
     VALUES ('a3a3a3a3-3000-4000-8000-000000000003', $1,
       'a2a2a2a2-0000-4000-8000-000000000002', 'SIGN', 'k1')`,
  e_invoicing_adapter_settings: `INSERT INTO e_invoicing_adapter_settings (id, tenant_id,
        adapter_id, country_code, enabled)
     VALUES ('a4a4a4a4-3000-4000-8000-000000000003', $1, 'fake-attack', 'SA', false)`,
  bank_statement_parked_lines: `INSERT INTO bank_statement_parked_lines (id, tenant_id, statement_id,
        line_index, raw_cells, raw_line, parked_reason, status)
     VALUES ('a5a5a5a5-3000-4000-8000-000000000003', $1, 'dadadada-0000-4000-8000-000000000002',
       9, '["x"]'::jsonb, 'attack row', 'attack insert', 'PARKED')`,
  commerce_channel_orders: `INSERT INTO commerce_channel_orders (id, tenant_id, channel_adapter_id,
        channel_order_id, payload, status)
     VALUES ('a6a6a6a6-3000-4000-8000-000000000003', $1, 'fake-shop', 'attack-1',
       '{}'::jsonb, 'IMPORTED')`,
  commerce_channel_imports: `INSERT INTO commerce_channel_imports (id, tenant_id, channel_adapter_id,
        batch_key, status)
     VALUES ('a7a7a7a7-3000-4000-8000-000000000003', $1, 'fake-shop', 'attack-batch', 'COMPLETED')`,
  billing_payouts: `INSERT INTO billing_payouts (id, tenant_id, provider_id, provider_ref,
        period_start, period_end, gross_amount, fee_amount, net_amount, currency_code, status)
     VALUES ('a8a8a8a8-3000-4000-8000-000000000003', $1, 'sandbox', 'po_iso_attack', '2027-01-01',
       '2027-01-31', 100, 1, 99, 'SAR', 'PENDING')`,
  // PHASE-024 (migration 0036): the offboarding flow row (REQUESTED — the
  // requested_by FK is the attacker tenant's own user so the RLS WITH
  // CHECK stays the isolated rejection).
  tenant_offboarding: `INSERT INTO tenant_offboarding (id, tenant_id, status, requested_by)
     VALUES ('a9a9a9a9-3000-4000-8000-000000000003', $1, 'REQUESTED',
       'eeeeeeee-0000-4000-8000-000000000001')`,
  // PHASE-026 (migration 0037): the fixed-assets cluster. FK columns point
  // at the ATTACKER tenant's (B's) own isolation fixtures so the composite
  // tenant FKs stay satisfied and the RLS WITH CHECK is the isolated
  // rejection (the partners pattern — foreign tenant id, own-tenant refs).
  asset_categories: `INSERT INTO asset_categories (id, tenant_id, code, name, name_ar,
        useful_life_months_default, depreciation_method_default, asset_purpose_key,
        accum_depreciation_purpose_key, expense_purpose_key)
     VALUES ('fa0a0a0a-3000-4000-8000-000000000003', $1, 'ATK-FA', 'Attack Category', 'فئة هجوم',
       36, 'STRAIGHT_LINE', 'FIXED_ASSET', 'ACCUM_DEPRECIATION', 'DEPRECIATION_EXPENSE')`,
  assets: `INSERT INTO assets (id, tenant_id, code, name, name_ar, category_id,
        acquisition_date, cost, salvage_value, opening_accumulated, useful_life_months,
        depreciation_method, branch_id, status)
     VALUES ('fa1a1a1a-3000-4000-8000-000000000003', $1, 'ATK-ASSET', 'Attack Asset', 'أصل هجوم',
       'fa0a0a0a-0000-4000-8000-000000000002', '2026-01-15', 12000, 0, 0, 60,
       'STRAIGHT_LINE', 'abababab-0000-4000-8000-000000000002', 'ACTIVE')`,
  depreciation_runs: `INSERT INTO depreciation_runs (id, tenant_id, fiscal_period_id, status,
        asset_count, total_amount)
     VALUES ('fa2a2a2a-3000-4000-8000-000000000003', $1,
       'c2c2c2c2-0000-4000-8000-000000000002', 'DRAFT', 0, 0)`,
  depreciation_lines: `INSERT INTO depreciation_lines (id, tenant_id, run_id, asset_id, line_no,
        period_amount, accumulated_amount)
     VALUES ('fa3a3a3a-3000-4000-8000-000000000003', $1,
       'fa2a2a2a-0000-4000-8000-000000000002', 'fa1a1a1a-0000-4000-8000-000000000002',
       1, 200, 200)`,
  asset_disposals: `INSERT INTO asset_disposals (id, tenant_id, asset_id, kind, disposal_date,
        proceeds, net_book_value, accumulated_snapshot, gain_loss, status)
     VALUES ('fa4a4a4a-3000-4000-8000-000000000003', $1,
       'fa1a1a1a-0000-4000-8000-000000000002', 'SCRAP', '2026-06-30',
       0, 11800, 200, -11800, 'DRAFT')`,
  asset_revaluations: `INSERT INTO asset_revaluations (id, tenant_id, asset_id, revaluation_date,
        new_gross_value, new_accumulated, delta, status, reason)
     VALUES ('fa5a5a5a-3000-4000-8000-000000000003', $1,
       'fa1a1a1a-0000-4000-8000-000000000002', '2026-06-15',
       13000, 200, 1000, 'DRAFT', 'attack fixture')`,
  // PHASE-027 (0038): FKs (partner/note/plan) point at the ATTACKER
  // tenant's (B's) own fixtures so the composite tenant FKs stay satisfied
  // and the RLS WITH CHECK is the isolated rejection.
  notes: `INSERT INTO notes (id, tenant_id, kind, direction, partner_id, number,
        issuing_bank, amount, currency, exchange_rate, issue_date, maturity_date, status)
     VALUES ('a0270271-3000-4000-8000-000000000003', $1, 'CHEQUE', 'RECEIVED',
       'b5b5b5b5-0000-4000-8000-000000000002', 'ATK-CHK', 'Attack Bank',
       500, 'SAR', 1, '2026-06-01', '2026-07-01', 'IN_CUSTODY')`,
  note_events: `INSERT INTO note_events (id, tenant_id, note_id, event_kind, event_date)
     VALUES ('b0270271-3000-4000-8000-000000000003', $1,
       'a0270271-0000-4000-8000-000000000002', 'DEPOSIT', '2026-06-20')`,
  installment_plans: `INSERT INTO installment_plans (id, tenant_id, partner_id, source_type,
        source_id, source_no, total_amount, down_payment, line_count, start_date, frequency,
        late_fee_policy, status)
     VALUES ('c0270271-3000-4000-8000-000000000003', $1,
       'b5b5b5b5-0000-4000-8000-000000000002', 'sales_invoice',
       'a0270271-0000-4000-8000-000000000002', 'ATK-INV', 12000, 2000, 10, '2026-07-01',
       'MONTHLY', '{"rate":"0.0200","cap":"500.0000","grace_days":7,"auto_charge":false,"defaulted_after_lines":3}', NULL)`,
  installment_lines: `INSERT INTO installment_lines (id, tenant_id, plan_id, seq, due_date, amount, status)
     VALUES ('d0270271-3000-4000-8000-000000000003', $1,
       'c0270271-0000-4000-8000-000000000002', 1, '2026-08-01', 1000, 'PENDING')`,
  // PHASE-028 (0039): the budgeting cluster — FKs reference tenant B's own
  // fixtures (fiscal year c1c1c1c1…2, period c2c2c2c2…2, account b0b0b0b0…2,
  // budget e0280281…2) so the composite tenant FKs stay satisfied and the
  // RLS WITH CHECK is the isolated rejection.
  budgets: `INSERT INTO budgets (id, tenant_id, code, fiscal_year_id, scope, name, name_ar,
        revision_no, status)
     VALUES ('e0280281-3000-4000-8000-000000000003', $1, 'BUD-2026-2',
       'c1c1c1c1-0000-4000-8000-000000000002', 'ACCOUNTS', 'Attack budget',
       'موازنة هجوم', 1, 'DRAFT')`,
  budget_lines: `INSERT INTO budget_lines (id, tenant_id, budget_id, fiscal_period_id, account_id, amount)
     VALUES ('f0280281-3000-4000-8000-000000000003', $1,
       'e0280281-0000-4000-8000-000000000002',
       'c2c2c2c2-0000-4000-8000-000000000002',
       'b0b0b0b0-0000-4000-8000-000000000002', 1000)`,
  // PHASE-029 (0040): the payroll cluster — FKs reference tenant B's own
  // fixtures (structure a0290291…2, employee c0290291…2, run d0290291…2,
  // loan f0290291…2, period c2c2c2c2…2, account b0b0b0b0…2) so the
  // composite tenant FKs stay satisfied and the RLS WITH CHECK is the
  // isolated rejection.
  salary_structures: `INSERT INTO salary_structures (id, tenant_id, code, name, currency, status)
     VALUES ('a0290291-3000-4000-8000-000000000003', $1, 'ST-ATK', 'Attack structure', 'SAR', 'ACTIVE')`,
  salary_components: `INSERT INTO salary_components (id, tenant_id, structure_id, key, name, kind, calc, amount, gl_account_id, is_eos_base, seq)
     VALUES ('b0290291-3000-4000-8000-000000000003', $1, 'a0290291-0000-4000-8000-000000000002',
       'ATK', 'Attack component', 'ALLOWANCE', 'FIXED', 50, 'b0b0b0b0-0000-4000-8000-000000000002', false, 1)`,
  employees: `INSERT INTO employees (id, tenant_id, code, name, hire_date, contract_type, basic_salary, salary_structure_id, status)
     VALUES ('c0290291-3000-4000-8000-000000000003', $1, 'EMP-ATK', 'Attack Employee', '2025-01-01', 'FULL_TIME', 1000,
       'a0290291-0000-4000-8000-000000000002', 'ACTIVE')`,
  payroll_runs: `INSERT INTO payroll_runs (id, tenant_id, fiscal_period_id, status)
     VALUES ('d0290291-3000-4000-8000-000000000003', $1, 'c2c2c2c2-0000-4000-8000-000000000002', 'DRAFT')`,
  payroll_run_lines: `INSERT INTO payroll_run_lines (id, tenant_id, run_id, employee_id, component_snapshot,
        gross_amount, deductions_amount, net_amount)
     VALUES ('e0290291-3000-4000-8000-000000000003', $1, 'd0290291-0000-4000-8000-000000000002',
       'c0290291-0000-4000-8000-000000000002',
       '{"structure":{"id":"a","code":"S","name":"X"},"components":[],"loanDeductions":[],"eos":{"enabled":false,"accrual":"0"},"basicSalary":"1000"}'::jsonb,
       1000, 0, 1000)`,
  employee_loans: `INSERT INTO employee_loans (id, tenant_id, code, employee_id, amount, installments_count, start_period_id, status)
     VALUES ('f0290291-3000-4000-8000-000000000003', $1, 'LON-ATK', 'c0290291-0000-4000-8000-000000000002', 100, 1,
       'c2c2c2c2-0000-4000-8000-000000000002', 'ACTIVE')`,
  employee_loan_lines: `INSERT INTO employee_loan_lines (id, tenant_id, loan_id, fiscal_period_id, amount, status)
     VALUES ('0a290291-3000-4000-8000-000000000003', $1, 'f0290291-0000-4000-8000-000000000002',
       'c2c2c2c2-0000-4000-8000-000000000002', 100, 'PENDING')`,
  // PHASE-035 (0041): the consolidation cluster — FKs reference tenant B's
  // own fixtures (group a0410411…2, period c2c2c2c2…2) so the composite
  // tenant FKs stay satisfied and the RLS WITH CHECK is the isolated
  // rejection.
  consolidation_groups: `INSERT INTO consolidation_groups (id, tenant_id, name, name_ar, base_currency)
     VALUES ('a0410411-3000-4000-8000-000000000003', $1, 'Attack group', 'مجموعة هجوم', 'SAR')`,
  group_entities: `INSERT INTO group_entities (id, tenant_id, group_id, member_tenant_id, ownership_percent)
     VALUES ('b0410411-3000-4000-8000-000000000003', $1, 'a0410411-0000-4000-8000-000000000002',
       $1, 100)`,
  elimination_entries: `INSERT INTO elimination_entries (id, tenant_id, group_id, fiscal_period_id, kind, description)
     VALUES ('c0410411-3000-4000-8000-000000000003', $1, 'a0410411-0000-4000-8000-000000000002',
       'c2c2c2c2-0000-4000-8000-000000000002', 'INTERCOMPANY', 'Attack elimination')`,
  consolidation_runs: `INSERT INTO consolidation_runs (id, tenant_id, group_id, fiscal_period_id, status)
     VALUES ('d0410411-3000-4000-8000-000000000003', $1, 'a0410411-0000-4000-8000-000000000002',
       'c2c2c2c2-0000-4000-8000-000000000002', 'QUEUED')`,
  // PHASE-036 (0049): the custom-fields cluster — FK targets are tenant B's
  // own fixtures so the composite tenant FKs stay satisfied and the RLS
  // WITH CHECK is the isolated rejection (the consolidation pattern). The
  // layout attack uses a role override (the entity DEFAULT partial unique
  // is taken by tenant B's seeded row).
  custom_picklists: `INSERT INTO custom_picklists (id, tenant_id, key, name, name_ar)
     VALUES ('b3603636-3000-4000-8000-000000000003', $1, 'atk_list', 'Attack list', 'قائمة الهجوم')`,
  custom_picklist_options: `INSERT INTO custom_picklist_options (id, tenant_id, picklist_id, label, label_ar, sort_order)
     VALUES ('c3603636-3000-4000-8000-000000000003', $1, 'b3603636-0000-4000-8000-000000000002',
       'Attack option', 'خيار الهجوم', 2)`,
  custom_field_definitions: `INSERT INTO custom_field_definitions (id, tenant_id, entity_type, key, label, label_ar, data_type)
     VALUES ('a3603636-3000-4000-8000-000000000003', $1, 'purchase_orders', 'atk_field', 'Attack field', 'حقل الهجوم', 'TEXT')`,
  custom_field_values: `INSERT INTO custom_field_values (id, tenant_id, entity_type, entity_id, field_id, value_text)
     VALUES ('d3603636-3000-4000-8000-000000000003', $1, 'purchase_orders', '63703700-0000-4000-8000-000000000002',
       'a3603636-0000-4000-8000-000000000002', 'atk')`,
  form_layouts: `INSERT INTO form_layouts (id, tenant_id, entity_type, role_key, name, sections)
     VALUES ('e3603636-3000-4000-8000-000000000003', $1, 'purchase_orders', 'sales', 'Attack layout', '[]'::jsonb)`,
  // PHASE-037 (0050): the ZATCA device attack — tenant B's name is taken
  // by its own seeded row, so the mismatched INSERT reuses the name under
  // tenant A's GUC and the RLS WITH CHECK is the isolated rejection.
  zatca_devices: `INSERT INTO zatca_devices (id, tenant_id, name, name_ar, registration_status, icv_counter)
     VALUES ('a0370370-3000-4000-8000-000000000003', $1, 'Isolation EIAS', 'جهاز العزل', 'NOT_REGISTERED', 0)`,
  // PHASE-038 (0051–0054): the sourcing attacks — every shape reuses
  // tenant B's OWN composite-FK parents (branch/item/partner/rfq/quote/
  // blanket/PO/account rows seeded above), so the ONLY violated policy is
  // the RLS WITH CHECK (tenant_id = $1 under tenant A's GUC) — never an
  // incidental FK or unique failure. The uniques that WOULD collide
  // (blanket_no ISO-BLK, release_no ISO-BLR, intake_no ISO-TND, the
  // (rfq,supplier) quote pair, the (supplier,item) approval) fire only
  // AFTER the policy passes — the policy rejection is the proof.
  rfqs: `INSERT INTO rfqs (id, tenant_id, branch_id, title, mode, status, currency_code, invited_suppliers, portal_invites)
     VALUES ('a0388038-3000-4000-8000-000000000003', $1, 'abababab-0000-4000-8000-000000000002',
             'Isolation round', 'INVITED', 'DRAFT', 'SAR', '[]'::jsonb, '[]'::jsonb)`,
  rfq_lines: `INSERT INTO rfq_lines (id, tenant_id, rfq_id, line_no, item_id, qty)
     VALUES ('b0388038-3000-4000-8000-000000000003', $1, 'a0388038-0000-4000-8000-000000000002', 2,
             'babababa-0000-4000-8000-000000000002', 5)`,
  supplier_quotes: `INSERT INTO supplier_quotes (id, tenant_id, rfq_id, supplier_id, status, submitted_via, currency_code)
     VALUES ('c0388038-3000-4000-8000-000000000003', $1, 'a0388038-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', 'SUBMITTED', 'BACK_OFFICE', 'SAR')`,
  supplier_quotes_lines: `INSERT INTO supplier_quotes_lines (id, tenant_id, quote_id, rfq_line_id, line_no, qty, unit_price)
     VALUES ('d0388038-3000-4000-8000-000000000003', $1, 'c0388038-0000-4000-8000-000000000002',
             'b0388038-0000-4000-8000-000000000002', 2, 5, 10)`,
  quote_comparisons: `INSERT INTO quote_comparisons (id, tenant_id, rfq_id, snapshot, status)
     VALUES ('e0388038-3000-4000-8000-000000000003', $1, 'a0388038-0000-4000-8000-000000000002',
             '{}'::jsonb, 'PREPARED')`,
  blanket_orders: `INSERT INTO blanket_orders (id, tenant_id, branch_id, blanket_no, supplier_id, title, currency_code, status, valid_from, valid_to, min_commitment, max_commitment, released_amount, price_lock)
     VALUES ('f0388038-3000-4000-8000-000000000003', $1, 'abababab-0000-4000-8000-000000000002',
             'ISO-BLK', 'b5b5b5b5-0000-4000-8000-000000000002', 'Isolation agreement', 'SAR',
             'ACTIVE', '2027-01-01', '2027-12-31', 0, 1000, 0, '[]'::jsonb)`,
  blanket_releases: `INSERT INTO blanket_releases (id, tenant_id, blanket_id, release_no, release_date, lines, amount, purchase_order_id)
     VALUES ('a1388038-3000-4000-8000-000000000003', $1, 'f0388038-0000-4000-8000-000000000002',
             'ISO-BLR', '2027-02-01', '[]'::jsonb, 10, '5c5c5c5c-0000-4000-8000-000000000002')`,
  supplier_ratings: `INSERT INTO supplier_ratings (id, tenant_id, supplier_id, window_start, window_end, delivery_score, quality_score, price_score, overall_score, sample_size, detail)
     VALUES ('b1388038-3000-4000-8000-000000000003', $1, 'b5b5b5b5-0000-4000-8000-000000000002',
             '2027-01-01', '2027-12-31', 50, 50, 50, 50, 0, '{}'::jsonb)`,
  approved_supplier_items: `INSERT INTO approved_supplier_items (id, tenant_id, supplier_id, item_id, status)
     VALUES ('c1388038-3000-4000-8000-000000000003', $1, 'b5b5b5b5-0000-4000-8000-000000000002',
             'babababa-0000-4000-8000-000000000002', 'APPROVED')`,
  supplier_advances: `INSERT INTO supplier_advances (id, tenant_id, supplier_id, currency_code, amount, status)
     VALUES ('d1388038-3000-4000-8000-000000000003', $1, 'b5b5b5b5-0000-4000-8000-000000000002',
             'SAR', 100, 'DRAFT')`,
  early_payment_discount_terms: `INSERT INTO early_payment_discount_terms (id, tenant_id, supplier_id, discount_pct, discount_days, min_invoice_amount, status)
     VALUES ('e1388038-3000-4000-8000-000000000003', $1, 'b5b5b5b5-0000-4000-8000-000000000002',
             2, 10, 0, 'ACTIVE')`,
  capex_requests: `INSERT INTO capex_requests (id, tenant_id, branch_id, title, account_id, estimated_amount, currency_code, status)
     VALUES ('f1388038-3000-4000-8000-000000000003', $1, 'abababab-0000-4000-8000-000000000002',
             'Isolation capex', 'b0b0b0b0-0000-4000-8000-000000000002', 500, 'SAR', 'DRAFT')`,
  tender_intakes: `INSERT INTO tender_intakes (id, tenant_id, intake_no, title, announcing_authority, our_decision, status)
     VALUES ('a2388038-3000-4000-8000-000000000003', $1, 'ISO-TND', 'Isolation tender',
             'Isolation authority', 'PENDING', 'OPEN')`,
  // PHASE-039 returns & collections (0055–0059)
  dunning_policies: `INSERT INTO dunning_policies (id, tenant_id, name, steps)
     VALUES ('3a3a3a39-3000-4000-8000-000000000003', $1, 'ISO attack',
             '[{"stepNo":1,"daysOverdue":30,"channel":"EMAIL","templateKey":"dunning.reminder.1","escalate":false}]'::jsonb)`,
  return_authorizations: `INSERT INTO return_authorizations (id, tenant_id, branch_id, partner_id, invoice_id, reason_code, status, currency_code)
     VALUES ('3b3b3b39-3000-4000-8000-000000000003', $1, 'abababab-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', '77777777-0000-4000-8000-000000000002',
             'DAMAGED', 'REQUESTED', 'SAR')`,
  return_authorization_lines: `INSERT INTO return_authorization_lines (id, tenant_id, rma_id, line_no, invoice_line_id, qty)
     VALUES ('3c3c3c39-3000-4000-8000-000000000003', $1, '3b3b3b39-0000-4000-8000-000000000002', 1,
             '78787878-0000-4000-8000-000000000002', 2)`,
  warranty_registrations: `INSERT INTO warranty_registrations (id, tenant_id, partner_id, item_id, terms, start_date, end_date, status)
     VALUES ('3d3d3d39-3000-4000-8000-000000000003', $1, 'b5b5b5b5-0000-4000-8000-000000000002',
             'babababa-0000-4000-8000-000000000002',
             '{"durationMonths":12,"coverage":"REPAIR","basis":"INVOICE_DATE"}'::jsonb,
             '2027-02-01', '2028-02-01', 'ACTIVE')`,
  dunning_letters: `INSERT INTO dunning_letters (id, tenant_id, policy_id, partner_id, invoice_id, step_no, days_overdue, letter_date, channel, template_key)
     VALUES ('3e3e3e39-3000-4000-8000-000000000003', $1, '3a3a3a39-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', '77777777-0000-4000-8000-000000000002', 1,
             30, '2027-03-01', 'EMAIL', 'dunning.reminder.1')`,
  collection_actions: `INSERT INTO collection_actions (id, tenant_id, partner_id, action_type, action_date)
     VALUES ('3f3f3f39-3000-4000-8000-000000000003', $1, 'b5b5b5b5-0000-4000-8000-000000000002',
             'CALL', '2027-03-01')`,
  collection_agencies: `INSERT INTO collection_agencies (id, tenant_id, partner_id, commission_mode, commission_pct)
     VALUES ('40404039-3000-4000-8000-000000000003', $1, 'b5b5b5b5-0000-4000-8000-000000000002',
             'PCT_OF_COLLECTED', 10)`,
  collection_referrals: `INSERT INTO collection_referrals (id, tenant_id, agency_id, partner_id, currency_code, referral_date, referred_amount, commission_mode, commission_pct)
     VALUES ('41414139-3000-4000-8000-000000000003', $1, '40404039-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', 'SAR', '2027-03-01', 50, 'PCT_OF_COLLECTED', 10)`,
  supplier_return_authorizations: `INSERT INTO supplier_return_authorizations (id, tenant_id, branch_id, supplier_id, purchase_order_id, reason_code, status, currency_code)
     VALUES ('42424239-3000-4000-8000-000000000003', $1, 'abababab-0000-4000-8000-000000000002',
             'b5b5b5b5-0000-4000-8000-000000000002', '5c5c5c5c-0000-4000-8000-000000000002',
             'DAMAGED', 'REQUESTED', 'SAR')`,
  supplier_return_authorization_lines: `INSERT INTO supplier_return_authorization_lines (id, tenant_id, srma_id, line_no, po_line_id, qty)
     VALUES ('43434339-3000-4000-8000-000000000003', $1, '42424239-0000-4000-8000-000000000002', 1,
             '5d5d5d5d-0000-4000-8000-000000000002', 2)`,
  import_mappings: `INSERT INTO import_mappings (id, tenant_id, name, direction, kind, column_map)
     VALUES ('44444440-3000-4000-8000-000000000003', $1, 'ISO attack', 'IMPORT', 'COA',
             '{"code":"Account Code","name":"Account Name"}'::jsonb)`,
  // PHASE-041 communications hub (0064) — each attack row satisfies its
  // table's CHECKs (EMAIL templates carry a subject; QUEUED is the
  // pre-evidence status; preferences use a non-NULL user_id so the
  // NULLS NOT DISTINCT tenant-default key never collides).
  message_templates: `INSERT INTO message_templates (id, tenant_id, key, channel, locale, module, subject, body, variables)
     VALUES ('45454541-3000-4000-8000-000000000003', $1, 'attack.step', 'EMAIL', 'ar', 'invoice_overdue',
             'رسالة هجومية', 'محتوى هجومي', '[]'::jsonb)`,
  outbound_messages: `INSERT INTO outbound_messages (id, tenant_id, channel, status, recipient, module, template_key, locale, subject, body_snapshot)
     VALUES ('46464641-3000-4000-8000-000000000003', $1, 'EMAIL', 'QUEUED', 'attacker@example.com',
             'invoice_overdue', 'attack.step', 'ar', 'رسالة هجومية', 'محتوى هجومي')`,
  notification_preferences: `INSERT INTO notification_preferences (id, tenant_id, user_id, module, channel, enabled)
     VALUES ('47474741-3000-4000-8000-000000000003', $1, '99999999-0000-4000-8000-000000000003', 'digest', 'SMS', true)`,
  communication_log: `INSERT INTO communication_log (id, tenant_id, kind, direction, channel, at, summary, body)
     VALUES ('48484841-3000-4000-8000-000000000003', $1, 'MESSAGE', 'OUTBOUND', 'EMAIL', now(),
             'رسالة هجومية', 'محتوى هجومي')`,
  // PHASE-042 manufacturing-execution cluster (0065/0066) — FK targets at
  // the foreign tenant's own fixtures so the RLS WITH CHECK is the
  // isolated rejection (the composite (id, tenant_id) FKs stay valid).
  work_centers: `INSERT INTO work_centers (id, tenant_id, code, name, capacity_per_shift, shifts_per_day,
                                fixed_cost_rate, var_cost_rate, status)
     VALUES ('49494942-3000-4000-8000-000000000003', $1, 'WC-ATK', 'Attack work center', 8, 1, 1, 1, 'ACTIVE')`,
  routings: `INSERT INTO routings (id, tenant_id, item_id, version_no, status, output_uom_id)
     VALUES ('4a4a4a42-3000-4000-8000-000000000003', $1, 'babababa-0000-4000-8000-000000000002',
             9, 'DRAFT', 'b2b2b2b2-0000-4000-8000-000000000002')`,
  routing_operations: `INSERT INTO routing_operations (id, tenant_id, routing_id, sequence, work_center_id,
                                          setup_time, run_time)
     VALUES ('4b4b4b42-3000-4000-8000-000000000003', $1,
             '4a4a4a42-0000-4000-8000-000000000002', 90, '49494942-0000-4000-8000-000000000002', 1, 1)`,
  production_order_operations: `INSERT INTO production_order_operations (id, tenant_id, order_id, routing_id, sequence,
                                                       work_center_id, status)
     VALUES ('4c4c4c42-3000-4000-8000-000000000003', $1,
             '36363636-0000-4000-8000-000000000002', '4a4a4a42-0000-4000-8000-000000000002',
             90, '49494942-0000-4000-8000-000000000002', 'PENDING')`,
  rework_orders: `INSERT INTO rework_orders (id, tenant_id, parent_order_id, item_id, defect_ref, qty,
                                uom_id, routing_id, status)
     VALUES ('4d4d4d42-3000-4000-8000-000000000003', $1,
             '36363636-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
             'BATCH-ATK', 1, 'b2b2b2b2-0000-4000-8000-000000000002',
             '4a4a4a42-0000-4000-8000-000000000002', 'DRAFT')`,
  downtime_records: `INSERT INTO downtime_records (id, tenant_id, work_center_id, reason_code, started_at,
                                    duration_minutes)
     VALUES ('4e4e4e42-3000-4000-8000-000000000003', $1,
             '49494942-0000-4000-8000-000000000002', 'OTHER', now(), 5)`,
  item_standard_costs: `INSERT INTO item_standard_costs (id, tenant_id, item_id, version_no, status,
                                          material_cost, labor_cost, overhead_cost, total_cost, source)
     VALUES ('4f4f4f42-3000-4000-8000-000000000003', $1, 'babababa-0000-4000-8000-000000000002',
             9, 'DRAFT', 1, 1, 1, 3, 'MANUAL')`,
  // PHASE-044 WMS probes (0067…0071) — valid rows under the OTHER tenant's
  // GUC: the RLS WITH CHECK must reject every one (A3).
  warehouse_zones: `INSERT INTO warehouse_zones (id, tenant_id, warehouse_id, code, name, zone_type)
     VALUES ('51515151-3000-4000-8000-000000000003', $1, 'f0f0f0f0-1000-4000-8000-000000000002', 'Z-ATK', 'Attack zone', 'PICKING')`,
  warehouse_aisles: `INSERT INTO warehouse_aisles (id, tenant_id, zone_id, code, name)
     VALUES ('52525252-3000-4000-8000-000000000003', $1, '51515151-0000-4000-8000-000000000002', 'A-ATK', 'Attack aisle')`,
  warehouse_racks: `INSERT INTO warehouse_racks (id, tenant_id, aisle_id, code, name)
     VALUES ('53535353-3000-4000-8000-000000000003', $1, '52525252-0000-4000-8000-000000000002', 'R-ATK', 'Attack rack')`,
  warehouse_bins: `INSERT INTO warehouse_bins (id, tenant_id, warehouse_id, rack_id, code, barcode, name)
     VALUES ('54545454-3000-4000-8000-000000000003', $1, 'f0f0f0f0-1000-4000-8000-000000000002',
             '53535353-0000-4000-8000-000000000002', 'B-ATK', 'BIN-ATK', 'Attack bin')`,
  lpns: `INSERT INTO lpns (id, tenant_id, lpn_code)
     VALUES ('55555555-3000-4000-8000-000000000003', $1, 'LPN-ATK')`,
  bin_contents: `INSERT INTO bin_contents (id, tenant_id, bin_id, warehouse_id, item_id, status, qty)
     VALUES ('56565656-3000-4000-8000-000000000003', $1, '54545454-0000-4000-8000-000000000002',
             'f0f0f0f0-1000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002', 'AVAILABLE', 1)`,
  returnable_packaging: `INSERT INTO returnable_packaging (id, tenant_id, code, packaging_type, name, deposit_amount)
     VALUES ('57575757-3000-4000-8000-000000000003', $1, 'PLT-ATK', 'PALLET', 'Attack pallet', 10)`,
  returnable_packaging_movements: `INSERT INTO returnable_packaging_movements (id, tenant_id, packaging_id, kind, qty, deposit_per_unit, moved_at)
     VALUES ('58585858-3000-4000-8000-000000000003', $1, '57575757-0000-4000-8000-000000000002', 'ISSUE', 1, 10, '2027-01-15')`,
  putaway_rules: `INSERT INTO putaway_rules (id, tenant_id, priority, name, target_zone_type)
     VALUES ('59595959-3000-4000-8000-000000000003', $1, 900, 'Attack rule', 'PICKING')`,
  pick_strategies: `INSERT INTO pick_strategies (id, tenant_id, warehouse_id, method)
     VALUES ('5a5a5a5a-3000-4000-8000-000000000003', $1, 'f0f0f0f0-1000-4000-8000-000000000002', 'FIFO')`,
  pick_waves: `INSERT INTO pick_waves (id, tenant_id, warehouse_id, status)
     VALUES ('5b5b5b5b-3000-4000-8000-000000000003', $1, 'f0f0f0f0-1000-4000-8000-000000000002', 'DRAFT')`,
  pick_tasks: `INSERT INTO pick_tasks (id, tenant_id, task_kind, item_id, qty, from_bin_id, source_type, source_id)
     VALUES ('5c5c5c5c-3000-4000-8000-000000000003', $1, 'PICK', 'babababa-0000-4000-8000-000000000002', 1,
             '54545454-0000-4000-8000-000000000002', 'pick_wave', '5b5b5b5b-0000-4000-8000-000000000002')`,
  cycle_count_schedules: `INSERT INTO cycle_count_schedules (id, tenant_id, warehouse_id, name)
     VALUES ('5d5d5d5d-3000-4000-8000-000000000003', $1, 'f0f0f0f0-1000-4000-8000-000000000002', 'Attack schedule')`,
  cycle_count_documents: `INSERT INTO cycle_count_documents (id, tenant_id, warehouse_id, status, snapshot_at)
     VALUES ('5e5e5e5e-3000-4000-8000-000000000003', $1, 'f0f0f0f0-1000-4000-8000-000000000002', 'DRAFT', now())`,
  cycle_count_lines: `INSERT INTO cycle_count_lines (id, tenant_id, document_id, line_no, item_id, system_qty)
     VALUES ('5f5f5f5f-3000-4000-8000-000000000003', $1, '5e5e5e5e-0000-4000-8000-000000000002', 1,
             'babababa-0000-4000-8000-000000000002', 1)`,
  abc_classifications: `INSERT INTO abc_classifications (id, tenant_id, item_id, computed_at, window_days, class, rank_no)
     VALUES ('60606060-3000-4000-8000-000000000003', $1, 'babababa-0000-4000-8000-000000000002', now(), 90, 'C', 9)`,
  serial_movements: `INSERT INTO serial_movements (id, tenant_id, serial_id, event, source_type, source_id, moved_at)
     VALUES ('61616161-3000-4000-8000-000000000003', $1, 'f3f3f3f3-0000-4000-8000-000000000002', 'RECEIVE',
             'stock_move', 'f4f4f4f4-0000-4000-8000-000000000002', now())`,
  transfer_pricing_policies: `INSERT INTO transfer_pricing_policies (id, tenant_id, from_warehouse_id, to_warehouse_id, mode, markup_pct)
     VALUES ('62626262-3000-4000-8000-000000000003', $1, 'f0f0f0f0-1000-4000-8000-000000000002',
             'f0f0f0f0-2000-4000-8000-000000000002', 'MARKUP', 5)`,
  transit_exceptions: `INSERT INTO transit_exceptions (id, tenant_id, transfer_id, line_no, exception_kind, qty)
     VALUES ('63636363-3000-4000-8000-000000000003', $1, 'f7f7f7f7-0000-4000-8000-000000000002', 1, 'DAMAGE', 1)`,
  inventory_alert_jobs: `INSERT INTO inventory_alert_jobs (id, tenant_id, job_kind)
     VALUES ('64646464-3000-4000-8000-000000000003', $1, 'SHELF_LIFE')`,
  warehouse_kit_orders: `INSERT INTO warehouse_kit_orders (id, tenant_id, warehouse_id, kit_item_id, qty, status)
     VALUES ('65656565-3000-4000-8000-000000000003', $1, 'f0f0f0f0-1000-4000-8000-000000000002',
             'babababa-0000-4000-8000-000000000002', 1, 'DRAFT')`,
  warehouse_kit_lines: `INSERT INTO warehouse_kit_lines (id, tenant_id, order_id, line_no, component_item_id, qty)
     VALUES ('66666666-3000-4000-8000-000000000003', $1, '65656565-0000-4000-8000-000000000002', 1,
             'babababa-0000-4000-8000-000000000002', 1)`,
  // PHASE-043 MRP & Planning cluster (0074…0077) — FK targets at the
  // foreign tenant's own fixtures (the composite (id, tenant_id) FKs stay
  // valid; the RLS WITH CHECK is the isolated rejection).
  mps_entries: `INSERT INTO mps_entries (id, tenant_id, warehouse_id, item_id, bucket_start, qty, uom_id, status)
     VALUES ('67676767-3000-4000-8000-000000000003', $1, 'f0f0f0f0-1000-4000-8000-000000000002',
             'babababa-0000-4000-8000-000000000002', '2027-03-01', 1,
             'b2b2b2b2-0000-4000-8000-000000000002', 'PLANNED')`,
  bom_substitutions: `INSERT INTO bom_substitutions (id, tenant_id, bom_line_id, substitute_item_id, priority)
     VALUES ('68686868-3000-4000-8000-000000000003', $1, '35353535-0000-4000-8000-000000000002',
             'babababa-0000-4000-8000-000000000002', 9)`,
  bom_outputs: `INSERT INTO bom_outputs (id, tenant_id, bom_id, item_id, output_kind, allocation_pct, qty_per_output, uom_id)
     VALUES ('69696969-3000-4000-8000-000000000003', $1, '34343434-0000-4000-8000-000000000002',
             'babababa-0000-4000-8000-000000000002', 'BY_PRODUCT', 10, 0.1,
             'b2b2b2b2-0000-4000-8000-000000000002')`,
  bill_of_resources: `INSERT INTO bill_of_resources (id, tenant_id, bom_id, line_no, resource_kind, work_center_id, consumption_factor)
     VALUES ('6a6a6a6a-3000-4000-8000-000000000003', $1, '34343434-0000-4000-8000-000000000002',
             9, 'WORK_CENTER', '49494942-0000-4000-8000-000000000002', 1)`,
  mrp_runs: `INSERT INTO mrp_runs (id, tenant_id, status, run_mode, bucket_size, horizon_buckets, warehouse_id, as_of_date, scope_item_ids, params)
     VALUES ('6b6b6b6b-3000-4000-8000-000000000003', $1, 'RUNNING', 'REGENERATIVE', 'DAY', 7,
             'f0f0f0f0-1000-4000-8000-000000000002', '2027-03-01', '[]', '{}')`,
  mrp_demand_lines: `INSERT INTO mrp_demand_lines (id, tenant_id, run_id, warehouse_id, item_id, bucket_index, bucket_start, demand_kind, qty)
     VALUES ('6c6c6c6c-3000-4000-8000-000000000003', $1, '6b6b6b6b-0000-4000-8000-000000000002',
             'f0f0f0f0-1000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
             9, '2027-03-10', 'SAFETY_STOCK', 1)`,
  mrp_supply_lines: `INSERT INTO mrp_supply_lines (id, tenant_id, run_id, warehouse_id, item_id, bucket_index, bucket_start, supply_kind, qty)
     VALUES ('6d6d6d6d-3000-4000-8000-000000000003', $1, '6b6b6b6b-0000-4000-8000-000000000002',
             'f0f0f0f0-1000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
             9, '2027-03-10', 'OPEN_PO', 1)`,
  mrp_suggestions: `INSERT INTO mrp_suggestions (id, tenant_id, run_id, item_id, warehouse_id, suggestion_type, qty, uom_id, due_date, release_date, status, netting)
     VALUES ('6e6e6e6e-3000-4000-8000-000000000003', $1, '6b6b6b6b-0000-4000-8000-000000000002',
             'babababa-0000-4000-8000-000000000002', 'f0f0f0f0-1000-4000-8000-000000000002',
             'PURCHASE_ORDER', 1, 'b2b2b2b2-0000-4000-8000-000000000002',
             '2027-03-10', '2027-03-01', 'SUGGESTED', '{}')`,
  contract_mfg_orders: `INSERT INTO contract_mfg_orders (id, tenant_id, processor_partner_id, item_id, bom_id, warehouse_id, planned_qty, uom_id, status)
     VALUES ('6f6f6f6f-3000-4000-8000-000000000003', $1, 'b5b5b5b5-0000-4000-8000-000000000002',
             'babababa-0000-4000-8000-000000000002', '34343434-0000-4000-8000-000000000002',
             'f0f0f0f0-1000-4000-8000-000000000002', 1, 'b2b2b2b2-0000-4000-8000-000000000002', 'DRAFT')`,
  contract_mfg_moves: `INSERT INTO contract_mfg_moves (id, tenant_id, order_id, move_kind, item_id, qty)
     VALUES ('70707070-3000-4000-8000-000000000003', $1, '6f6f6f6f-0000-4000-8000-000000000002',
             'RETURN_MATERIAL', 'babababa-0000-4000-8000-000000000002', 1)`,
  // PHASE-045 (CR-15 — HR Core): the mismatched-tenant probes — FKs at
  // tenant B's own fixtures so the composite tenant FKs stay satisfied and
  // the RLS WITH CHECK is the isolated rejection.
  shifts: `INSERT INTO shifts (id, tenant_id, code, name, start_time, end_time)
     VALUES ('71717171-3000-4000-8000-000000000003', $1, 'ATK-SHIFT', 'Attack shift', '09:00', '17:00')`,
  shift_rotations: `INSERT INTO shift_rotations (id, tenant_id, employee_id, work_date, shift_id, source)
     VALUES ('72727272-3000-4000-8000-000000000003', $1, 'c0290291-0000-4000-8000-000000000002',
             '2027-03-02', '71717171-0000-4000-8000-000000000002', 'MANUAL')`,
  attendance_records: `INSERT INTO attendance_records (id, tenant_id, employee_id, work_date, check_in, source, shift_id, derived_status)
     VALUES ('73737373-3000-4000-8000-000000000003', $1, 'c0290291-0000-4000-8000-000000000002',
             '2027-03-02', '2027-03-02 09:00:00+00', 'MANUAL',
             '71717171-0000-4000-8000-000000000002', 'PRESENT')`,
  overtime_rules: `INSERT INTO overtime_rules (id, tenant_id, code, name, tier, multiplier)
     VALUES ('74747474-3000-4000-8000-000000000003', $1, 'ATK-OT', 'Attack overtime', 'WEEKEND', 2)`,
  overtime_entries: `INSERT INTO overtime_entries (id, tenant_id, employee_id, work_date, hours, rule_id, status)
     VALUES ('75757575-3000-4000-8000-000000000003', $1, 'c0290291-0000-4000-8000-000000000002',
             '2027-03-02', 1, '74747474-0000-4000-8000-000000000002', 'PENDING')`,
  leave_types: `INSERT INTO leave_types (id, tenant_id, code, name, paid, accrual_days_per_year)
     VALUES ('76767676-3000-4000-8000-000000000003', $1, 'ATK-LV', 'Attack leave', false, 0)`,
  leave_balances: `INSERT INTO leave_balances (id, tenant_id, employee_id, leave_type_id, year, entitlement_days)
     VALUES ('77777777-3000-4000-8000-000000000003', $1, 'c0290291-0000-4000-8000-000000000002',
             '76767676-0000-4000-8000-000000000002', 2027, 5)`,
  leave_requests: `INSERT INTO leave_requests (id, tenant_id, employee_id, leave_type_id, start_date, end_date, days, status)
     VALUES ('78787878-3000-4000-8000-000000000003', $1, 'c0290291-0000-4000-8000-000000000002',
             '76767676-0000-4000-8000-000000000002', '2027-03-04', '2027-03-05', 2, 'PENDING')`,
  holiday_calendars: `INSERT INTO holiday_calendars (id, tenant_id, jurisdiction_code, name)
     VALUES ('79797979-3000-4000-8000-000000000003', $1, 'ATK', 'Attack calendar')`,
  holidays: `INSERT INTO holidays (id, tenant_id, calendar_id, holiday_date, name)
     VALUES ('7a7a7a7a-3000-4000-8000-000000000003', $1, '79797979-0000-4000-8000-000000000002',
             '2027-03-06', 'Attack day')`,
  // PHASE-045 T-05 (migration 0087): the import log + the quarantine —
  // FKs at tenant B's own fixtures so the composite tenant FK stays
  // satisfied and the RLS WITH CHECK is the isolated rejection.
  attendance_import_batches: `INSERT INTO attendance_import_batches (id, tenant_id, file_name, file_sha256,
                                                                    file_size, row_count, imported_count, quarantine_count, mapping)
     VALUES ('7b7b7b7b-3000-4000-8000-000000000003', $1, 'ATK.csv', repeat('c', 64), 1, 1, 0, 0, '{}'::jsonb)`,
  attendance_import_anomalies: `INSERT INTO attendance_import_anomalies (id, tenant_id, batch_id, line_no, raw_line, reason)
     VALUES ('7c7c7c7c-3000-4000-8000-000000000003', $1, '7b7b7b7b-0000-4000-8000-000000000002',
             4, 'ATK row', 'INVALID_ROW')`,
  // PHASE-046 (CR-16): the statutory cluster — $1 declares the OTHER
  // tenant while the FK parents (the employee below) belong to tenant B,
  // so the composite FK passes and the RLS WITH CHECK is the isolated
  // rejection (the 0087 pattern).
  statutory_contribution_profiles: `INSERT INTO statutory_contribution_profiles (id, tenant_id, jurisdiction_code, code, name,
      employee_rate, employer_rate, applies_to, effective_from, status)
     VALUES ('7d7d7d7d-3000-4000-8000-000000000003', $1, 'SA', 'ATK', 'Attack profile',
      1, 1, 'ALL', '2020-01-01', 'REQUIRES_VERIFICATION')`,
  payroll_tax_brackets: `INSERT INTO payroll_tax_brackets (id, tenant_id, jurisdiction_code, code, floor, rate, sort,
      effective_from, status)
     VALUES ('7e7e7e7e-3000-4000-8000-000000000003', $1, 'SA', 'ATK', 0, 0, 1,
      '2020-01-01', 'REQUIRES_VERIFICATION')`,
  eosb_rules: `INSERT INTO eosb_rules (id, tenant_id, jurisdiction_code, from_years, to_years, days_per_year,
      effective_from, status)
     VALUES ('7f7f7f7f-3000-4000-8000-000000000003', $1, 'SA', 0, 5, 15,
      '2020-01-01', 'REQUIRES_VERIFICATION')`,
  eosb_calculations: `INSERT INTO eosb_calculations (id, tenant_id, employee_id, kind, service_years,
      tier_breakdown, wage_base_snapshot, entitlement_amount, provision_balance, delta, entry_date, status)
     VALUES ('80808080-3000-4000-8000-000000000003', $1, 'c0290291-0000-4000-8000-000000000002',
      'PERIOD_TRUE_UP', 3, '[]'::jsonb, '{}'::jsonb, 900, 600, 300, '2027-01-31', 'COMPUTED')`,
  // PHASE-047 (CR-17): the talent cluster — $1 declares the OTHER tenant
  // while the composite-FK parents (cycle/employee/vacancy/applicant/
  // program/org-unit below) belong to tenant B, so the FK passes and the
  // RLS WITH CHECK is the isolated rejection (the 0087 pattern).
  performance_cycles: `INSERT INTO performance_cycles (id, tenant_id, name, period_start, period_end, status)
     VALUES ('81818181-3000-4000-8000-000000000003', $1, 'ATK Cycle', '2026-01-01', '2026-12-31', 'DRAFT')`,
  performance_reviews: `INSERT INTO performance_reviews (id, tenant_id, cycle_id, reviewer_employee_id,
      reviewee_employee_id, kind, status)
     VALUES ('82828282-3000-4000-8000-000000000003', $1, '81818181-0000-4000-8000-000000000002',
      'c0290291-0000-4000-8000-000000000002', 'c0290291-0000-4000-8000-000000000002', 'SELF', 'DRAFT')`,
  competencies: `INSERT INTO competencies (id, tenant_id, code, name, category)
     VALUES ('83838383-3000-4000-8000-000000000003', $1, 'ATK-COMP', 'Attack competency', 'CORE')`,
  competency_levels: `INSERT INTO competency_levels (id, tenant_id, level, name, name_ar, descriptor, descriptor_ar)
     VALUES ('84848484-3000-4000-8000-000000000003', $1, 2, 'Developing', 'في طور التطور',
      'Routine application.', 'تطبيق اعتيادي.')`,
  goals: `INSERT INTO goals (id, tenant_id, cycle_id, owner_employee_id, title, weight, status)
     VALUES ('85858585-3000-4000-8000-000000000003', $1, '81818181-0000-4000-8000-000000000002',
      'c0290291-0000-4000-8000-000000000002', 'ATK goal', 100, 'ACTIVE')`,
  vacancies: `INSERT INTO vacancies (id, tenant_id, code, title, headcount, status)
     VALUES ('86868686-3000-4000-8000-000000000003', $1, 'VAC-ATK', 'Attack vacancy', 1, 'OPEN')`,
  applicants: `INSERT INTO applicants (id, tenant_id, vacancy_id, full_name, stage)
     VALUES ('87878787-3000-4000-8000-000000000003', $1, '86868686-0000-4000-8000-000000000002',
      'Attack Applicant', 'NEW')`,
  interviews: `INSERT INTO interviews (id, tenant_id, applicant_id, round, panelist_employee_id,
      scheduled_start, scheduled_end, mode)
     VALUES ('88888888-3000-4000-8000-000000000003', $1, '87878787-0000-4000-8000-000000000002',
      1, 'c0290291-0000-4000-8000-000000000002', '2026-06-01T09:00:00Z', '2026-06-01T10:00:00Z', 'ONSITE')`,
  training_programs: `INSERT INTO training_programs (id, tenant_id, code, name, kind, status)
     VALUES ('89898989-3000-4000-8000-000000000003', $1, 'TRN-ATK', 'Attack program', 'INTERNAL', 'ACTIVE')`,
  training_enrollments: `INSERT INTO training_enrollments (id, tenant_id, program_id, employee_id, status)
     VALUES ('8a8a8a8a-3000-4000-8000-000000000003', $1, '89898989-0000-4000-8000-000000000002',
      'c0290291-0000-4000-8000-000000000002', 'ENROLLED')`,
  certifications: `INSERT INTO certifications (id, tenant_id, employee_id, name, issuer, issue_date)
     VALUES ('8b8b8b8b-3000-4000-8000-000000000003', $1, 'c0290291-0000-4000-8000-000000000002',
      'Attack certification', 'ISO Issuer', '2026-01-01')`,
  org_units: `INSERT INTO org_units (id, tenant_id, code, name, path, active)
     VALUES ('8c8c8c8c-3000-4000-8000-000000000003', $1, 'ORG-ATK', 'Attack unit', 'ORG-ATK', true)`,
  positions: `INSERT INTO positions (id, tenant_id, code, title, org_unit_id, status)
     VALUES ('8d8d8d8d-3000-4000-8000-000000000003', $1, 'POS-ATK', 'Attack position',
      '8c8c8c8c-0000-4000-8000-000000000002', 'ACTIVE')`,
  employee_documents: `INSERT INTO employee_documents (id, tenant_id, employee_id, kind)
     VALUES ('8e8e8e8e-3000-4000-8000-000000000003', $1, 'c0290291-0000-4000-8000-000000000002', 'CONTRACT')`,
  hr_alert_jobs: `INSERT INTO hr_alert_jobs (id, tenant_id, job_kind, thresholds, is_active)
     VALUES ('8f8f8f8f-3000-4000-8000-000000000003', $1, 'EXPIRY_SWEEP', '[30,7,0]'::jsonb, true)`,
  // PHASE-048 (CR-18): the projects cluster — $1 declares the OTHER
  // tenant while the composite-FK parents (project/wbs-task/budget/
  // agreement/service-order/budget-line below) belong to tenant B, so
  // the FK passes and the RLS WITH CHECK is the isolated rejection (the
  // 0087/0095 pattern).
  project_wbs_tasks: `INSERT INTO project_wbs_tasks (id, tenant_id, project_id, wbs_code, name,
      is_milestone, weight, percent_complete)
     VALUES ('9b9b9b9b-3000-4000-8000-000000000003', $1, 'a1a1a1a1-0000-4000-8000-000000000002',
      'ATK-1', 'Attack task', false, 100, 0)`,
  project_budgets: `INSERT INTO project_budgets (id, tenant_id, project_id, name, status)
     VALUES ('9c9c9c9c-3000-4000-8000-000000000003', $1, 'a1a1a1a1-0000-4000-8000-000000000002',
      'ATK Budget', 'DRAFT')`,
  project_budget_lines: `INSERT INTO project_budget_lines (id, tenant_id, budget_id, cost_type,
      wbs_task_id, period_start, period_end, planned_amount)
     VALUES ('9d9d9d9d-3000-4000-8000-000000000003', $1, '9c9c9c9c-0000-4000-8000-000000000002',
      'LABOR', '9b9b9b9b-0000-4000-8000-000000000002', '2026-01-01', '2026-12-31', 500)`,
  project_resource_allocations: `INSERT INTO project_resource_allocations (id, tenant_id, project_id,
      resource_kind, employee_id, start_date, end_date, allocation_percent)
     VALUES ('9e9e9e9e-3000-4000-8000-000000000003', $1, 'a1a1a1a1-0000-4000-8000-000000000002',
      'EMPLOYEE', 'c0290291-0000-4000-8000-000000000002', '2026-01-01', '2026-06-30', 25)`,
  change_orders: `INSERT INTO change_orders (id, tenant_id, project_id, co_no, title, price_delta, status)
     VALUES ('9f9f9f9f-3000-4000-8000-000000000003', $1, 'a1a1a1a1-0000-4000-8000-000000000002',
      'CO-ATK', 'Attack change order', 100, 'DRAFT')`,
  subcontractor_agreements: `INSERT INTO subcontractor_agreements (id, tenant_id, project_id, partner_id,
      agreement_no, title, agreement_value, currency_code, retention_percent, status)
     VALUES ('e6e6e6e6-3000-4000-8000-000000000003', $1, 'a1a1a1a1-0000-4000-8000-000000000002',
      'b5b5b5b5-0000-4000-8000-000000000002', 'SUB-ATK', 'Attack agreement', 9000, 'SAR', 10, 'DRAFT')`,
  subcontractor_certificates: `INSERT INTO subcontractor_certificates (id, tenant_id, agreement_id,
      certificate_no, certificate_date, progress_percent, gross_value, retention_withheld, net_payable, status)
     VALUES ('e7e7e7e7-3000-4000-8000-000000000003', $1, 'e6e6e6e6-0000-4000-8000-000000000002',
      'SC-ATK', '2026-03-31', 10, 200, 20, 180, 'DRAFT')`,
  retention_accounts: `INSERT INTO retention_accounts (id, tenant_id, project_id, kind,
      contract_value, currency_code, hold_percent, status)
     VALUES ('e8e8e8e8-3000-4000-8000-000000000003', $1, 'a1a1a1a1-0000-4000-8000-000000000002',
      'CUSTOMER', 50000, 'SAR', 5, 'ACTIVE')`,
  progress_certificates: `INSERT INTO progress_certificates (id, tenant_id, project_id, certificate_no,
      certificate_date, kind, cumulative_percent, gross_value, retention_amount, net_value,
      currency_code, status)
     VALUES ('e9e9e9e9-3000-4000-8000-000000000003', $1, 'a1a1a1a1-0000-4000-8000-000000000002',
      'PC-ATK', '2026-03-31', 'PROGRESS', 10, 5000, 250, 4750, 'SAR', 'DRAFT')`,
  service_visits: `INSERT INTO service_visits (id, tenant_id, service_order_id, scheduled_start,
      scheduled_end, status)
     VALUES ('eaeaeaea-3000-4000-8000-000000000003', $1, '98989898-0000-4000-8000-000000000002',
      '2026-06-01T09:00:00Z', '2026-06-01T11:00:00Z', 'NEW')`,
  ias23_capitalizations: `INSERT INTO ias23_capitalizations (id, tenant_id, project_id, budget_line_id,
      window_start, window_end, expenditures_amount, capitalized_amount, expensed_amount,
      rate_snapshot, status)
     VALUES ('ebebebeb-3000-4000-8000-000000000003', $1, 'a1a1a1a1-0000-4000-8000-000000000002',
      '9d9d9d9d-0000-4000-8000-000000000002', '2026-01-01', '2026-03-31', 1000, 70, 930, 0.07, 'DRAFT')`,
  // PHASE-049 (CR-19 — the CMMS cluster): the mismatched-tenant attack
  // rows (FK-consistent against tenant B's own fixtures; the RLS WITH
  // CHECK is what must refuse — never an FK accident).
  maintenance_plans: `INSERT INTO maintenance_plans (id, tenant_id, asset_id, name, trigger_type,
      interval_days, next_due_date)
     VALUES ('fc0c0c0c-3000-4000-8000-000000000003', $1, 'fa1a1a1a-0000-4000-8000-000000000002',
      'ATK CMMS plan', 'CALENDAR', 30, '2026-03-01')`,
  maintenance_plan_tasks: `INSERT INTO maintenance_plan_tasks (id, tenant_id, plan_id, seq, title)
     VALUES ('fc1c1c1c-3000-4000-8000-000000000003', $1, 'fc0c0c0c-0000-4000-8000-000000000002',
      1, 'Attack task')`,
  maintenance_work_orders: `INSERT INTO maintenance_work_orders (id, tenant_id, asset_id, order_no, problem, status)
     VALUES ('fc2c2c2c-3000-4000-8000-000000000003', $1, 'fa1a1a1a-0000-4000-8000-000000000002',
      'MO-ATK', 'Attack order', 'REQUESTED')`,
  asset_meters: `INSERT INTO asset_meters (id, tenant_id, asset_id, name, type, unit)
     VALUES ('fc3c3c3c-3000-4000-8000-000000000003', $1, 'fa1a1a1a-0000-4000-8000-000000000002',
      'Attack meter', 'HOURS', 'h')`,
  asset_meter_readings: `INSERT INTO asset_meter_readings (id, tenant_id, meter_id, value, effective_date, source)
     VALUES ('fc4c4c4c-3000-4000-8000-000000000003', $1, 'fc3c3c3c-0000-4000-8000-000000000002',
      200, '2026-02-02', 'MANUAL')`,
  asset_spares: `INSERT INTO asset_spares (id, tenant_id, asset_id, item_id, qty)
     VALUES ('fc5c5c5c-3000-4000-8000-000000000003', $1, 'fa1a1a1a-0000-4000-8000-000000000002',
      'babababa-0000-4000-8000-000000000002', 1)`,
  asset_tags: `INSERT INTO asset_tags (id, tenant_id, asset_id, code)
     VALUES ('fc6c6c6c-3000-4000-8000-000000000003', $1, 'fa1a1a1a-0000-4000-8000-000000000002',
      'atk-signed-tag-code-0003-payload-0123456789abcdef')`,
  asset_transfers: `INSERT INTO asset_transfers (id, tenant_id, asset_id, from_branch_id, to_branch_id,
      reason, status)
     VALUES ('fc7c7c7c-3000-4000-8000-000000000003', $1, 'fa1a1a1a-0000-4000-8000-000000000002',
      'abababab-0000-4000-8000-000000000002', 'abababab-2000-4000-8000-000000000002',
      'Attack transfer', 'DRAFT')`,
  // PHASE-049 (W-17, migration 0109 — the engine's two line tables): the
  // mismatched-tenant attack rows (FK-consistent against tenant B's own
  // fixtures; the RLS WITH CHECK is what must refuse — never an FK
  // accident).
  maintenance_cost_lines: `INSERT INTO maintenance_cost_lines (id, tenant_id, work_order_id,
      line_no, leg_type, partner_id, amount, description)
     VALUES ('fc8c8c8c-3000-4000-8000-000000000003', $1, 'fc2c2c2c-0000-4000-8000-000000000002',
      2, 'EXTERNAL', 'b5b5b5b5-0000-4000-8000-000000000002', 300, 'Attack external bill')`,
  maintenance_work_order_steps: `INSERT INTO maintenance_work_order_steps (id, tenant_id,
      work_order_id, source_task_id, seq, title)
     VALUES ('fc9c9c9c-3000-4000-8000-000000000003', $1, 'fc2c2c2c-0000-4000-8000-000000000002',
      'fc1c1c1c-0000-4000-8000-000000000002', 2, 'Attack step')`,
  // PHASE-050 (CR-20 — QMS, migrations 0113–0116): the mismatched-tenant
  // attack rows (FK-consistent against tenant B's own fixtures; the RLS
  // WITH CHECK is what must refuse — never an FK accident).
  quality_specifications: `INSERT INTO quality_specifications (id, tenant_id, item_id,
      parameter, target_value, ucl, lcl)
     VALUES ('fd0d0d0d-3000-4000-8000-000000000003', $1, 'babababa-0000-4000-8000-000000000002',
      'pH', 7, 7.5, 6.5)`,
  spc_measurements: `INSERT INTO spc_measurements (id, tenant_id, spec_id, value, sampled_at, source)
     VALUES ('fd1d1d1d-3000-4000-8000-000000000003', $1, 'fd0d0d0d-0000-4000-8000-000000000002',
      7.2, '2026-02-12T09:00:00Z', 'MANUAL')`,
  ncr_records: `INSERT INTO ncr_records (id, tenant_id, ncr_no, source, item_id, batch_id,
      problem, affected_qty, status)
     VALUES ('fd2d2d2d-3000-4000-8000-000000000003', $1, 'NCR-ATK', 'PRODUCTION',
      'babababa-0000-4000-8000-000000000002', 'f2f2f2f2-0000-4000-8000-000000000002',
      'Attack NCR', 1, 'OPEN')`,
  capa_records: `INSERT INTO capa_records (id, tenant_id, capa_no, title, status)
     VALUES ('fd3d3d3d-3000-4000-8000-000000000003', $1, 'CAPA-ATK', 'Attack CAPA', 'OPEN')`,
  complaints: `INSERT INTO complaints (id, tenant_id, complaint_no, channel, customer_id,
      item_id, batch_id, subject, status)
     VALUES ('fd4d4d4d-3000-4000-8000-000000000003', $1, 'CMP-ATK', 'EMAIL',
      'b5b5b5b5-0000-4000-8000-000000000002', 'babababa-0000-4000-8000-000000000002',
      'f2f2f2f2-0000-4000-8000-000000000002', 'Attack complaint', 'NEW')`,
  calibration_records: `INSERT INTO calibration_records (id, tenant_id, calibration_no, asset_id,
      standard_used, result, calibrated_at, due_date)
     VALUES ('fd5d5d5d-3000-4000-8000-000000000003', $1, 'CAL-ATK',
      'fa1a1a1a-0000-4000-8000-000000000002', 'Attack standard', 'PASS',
      '2026-02-01T09:00:00Z', '2027-02-01')`,
  supplier_quality_scores: `INSERT INTO supplier_quality_scores (id, tenant_id, partner_id,
      period_start, on_time_deliveries, total_deliveries, score)
     VALUES ('fd6d6d6d-3000-4000-8000-000000000003', $1, 'b5b5b5b5-0000-4000-8000-000000000002',
      '2026-02-01', 5, 5, 90)`,
  coa_documents: `INSERT INTO coa_documents (id, tenant_id, doc_no, doc_type, item_id, batch_id,
      parameters, issued_at)
     VALUES ('fd7d7d7d-3000-4000-8000-000000000003', $1, 'COA-ATK', 'COC',
      'babababa-0000-4000-8000-000000000002', 'f2f2f2f2-0000-4000-8000-000000000002',
      '[]'::jsonb, '2026-02-12T10:00:00Z')`,
  batch_quality_holds: `INSERT INTO batch_quality_holds (id, tenant_id, batch_id, reason, ncr_id,
      status, released_at, release_note)
     VALUES ('fd8d8d8d-3000-4000-8000-000000000003', $1, 'f2f2f2f2-0000-4000-8000-000000000002',
      'Attack hold', 'fd2d2d2d-0000-4000-8000-000000000002', 'RELEASED',
      '2026-02-13T08:00:00Z', 'Attack release')`,
  recall_registry: `INSERT INTO recall_registry (id, tenant_id, recall_no, batch_id, reason, status)
     VALUES ('fd9d9d9d-3000-4000-8000-000000000003', $1, 'RCL-ATK',
      'f2f2f2f2-0000-4000-8000-000000000002', 'Attack recall', 'INITIATED')`,
  quality_management_reviews: `INSERT INTO quality_management_reviews (id, tenant_id, review_no,
      title, held_at, indicator_pack)
     VALUES ('fdadadad-3000-4000-8000-000000000003', $1, 'QMR-ATK', 'Attack review',
      '2026-04-30T13:00:00Z', '{}'::jsonb)`,
  hazard_registers: `INSERT INTO hazard_registers (id, tenant_id, name, hazard, category, is_ccp, critical_limit)
     VALUES ('fdbdbdbd-3000-4000-8000-000000000003', $1, 'Attack hazard', 'Attack pathogen',
      'BIOLOGICAL', false, NULL)`,
  // PHASE-051 (CR-21 — Foreign Trade & Logistics, migrations
  // 0119–0122): the mismatched-tenant attack rows (FK-consistent
  // against tenant B's own fixtures — the family's own B/L, LC,
  // declaration and warehouse rows; the RLS WITH CHECK is what must
  // refuse — never an FK accident).
  letters_of_credit: `INSERT INTO letters_of_credit (id, tenant_id, lc_no, currency, amount,
      margin_amount, issuing_bank, beneficiary_name, applicant_name, expiry_date, status)
     VALUES ('fe1e1e1e-3000-4000-8000-000000000003', $1, 'LC-ATK', 'SAR', 9000, 900,
      'Attack Bank', 'Attack Beneficiary', 'Attack Applicant', '2027-12-31', 'DRAFT')`,
  lc_amendments: `INSERT INTO lc_amendments (id, tenant_id, lc_id, amendment_no, change_type, summary)
     VALUES ('fe2e2e2e-3000-4000-8000-000000000003', $1, 'fe1e1e1e-0000-4000-8000-000000000002', 9,
      'OTHER', 'Attack amendment')`,
  lc_documents: `INSERT INTO lc_documents (id, tenant_id, lc_id, doc_type)
     VALUES ('fe3e3e3e-3000-4000-8000-000000000003', $1, 'fe1e1e1e-0000-4000-8000-000000000002',
      'PACKING_LIST')`,
  documentary_collections: `INSERT INTO documentary_collections (id, tenant_id, collection_no, terms_type,
      amount, currency, status)
     VALUES ('fe4e4e4e-3000-4000-8000-000000000003', $1, 'COL-ATK', 'D/P', 900, 'SAR', 'OPEN')`,
  incoterms: `INSERT INTO incoterms (id, tenant_id, code, name, name_ar, carriage_by_seller,
      insurance_by_seller, export_clearance_by_seller, import_clearance_by_seller, import_duty_by_seller)
     VALUES ('fe5e5e5e-3000-4000-8000-000000000003', $1, 'ATK', 'Attack Term', 'شرط هجوم',
      false, false, false, false, false)`,
  bills_of_lading: `INSERT INTO bills_of_lading (id, tenant_id, bl_no, doc_type, carrier_name)
     VALUES ('fe6e6e6e-3000-4000-8000-000000000003', $1, 'BL-ATK', 'SEA', 'Attack Carrier')`,
  packing_lists: `INSERT INTO packing_lists (id, tenant_id, pl_no, bill_of_lading_id, lines)
     VALUES ('fe7e7e7e-3000-4000-8000-000000000003', $1, 'PL-ATK',
      'fe6e6e6e-0000-4000-8000-000000000002', '[]'::jsonb)`,
  certificates_of_origin: `INSERT INTO certificates_of_origin (id, tenant_id, certificate_no, cert_type, snapshot)
     VALUES ('fe8e8e8e-3000-4000-8000-000000000003', $1, 'CRT-ATK', 'ORIGIN', '{}'::jsonb)`,
  customs_declarations: `INSERT INTO customs_declarations (id, tenant_id, declaration_no, declaration_type,
      customs_office, status, currency)
     VALUES ('fe9e9e9e-3000-4000-8000-000000000003', $1, 'DEC-ATK', 'IMPORT', 'Attack Office', 'DRAFT', 'SAR')`,
  customs_declaration_lines: `INSERT INTO customs_declaration_lines (id, tenant_id, declaration_id, line_no,
      hs_code, customs_value)
     VALUES ('feaeaeae-3000-4000-8000-000000000003', $1, 'fe9e9e9e-0000-4000-8000-000000000002', 9,
      '8471', 900)`,
  hs_code_registry: `INSERT INTO hs_code_registry (id, tenant_id, hs_code, name, name_ar)
     VALUES ('febebebe-3000-4000-8000-000000000003', $1, '99', 'Attack heading', 'بند هجوم')`,
  bonded_warehouse_moves: `INSERT INTO bonded_warehouse_moves (id, tenant_id, move_no, move_kind,
      from_warehouse_id, to_warehouse_id, status, lines)
     VALUES ('fececece-3000-4000-8000-000000000003', $1, 'BND-ATK', 'IN_BOND',
      'f0f0f0f0-1000-4000-8000-000000000002', 'f0f0f0f0-2000-4000-8000-000000000002', 'DRAFT', '[]'::jsonb)`,
  duty_drawback_claims: `INSERT INTO duty_drawback_claims (id, tenant_id, claim_no, claimed_amount,
      currency, status)
     VALUES ('fededede-3000-4000-8000-000000000003', $1, 'DRB-ATK', 900, 'SAR', 'DRAFT')`,
  shipment_tracking_events: `INSERT INTO shipment_tracking_events (id, tenant_id, bill_of_lading_id, milestone, event_at)
     VALUES ('feeeeeee-3000-4000-8000-000000000003', $1, 'fe6e6e6e-0000-4000-8000-000000000002',
      'BOOKED', '2026-11-24T09:00:00Z')`,
  workflow_definitions: `INSERT INTO workflow_definitions (id, tenant_id, name, name_ar, trigger_entity,
      trigger_event, active, conditions)
     VALUES ('ff1e1e1e-3000-4000-8000-000000000003', $1, 'Attack chain', 'سلسلة هجوم',
      'purchase_order', 'PENDING_APPROVAL', false, '{"all":[]}'::jsonb)`,
  workflow_steps: `INSERT INTO workflow_steps (id, tenant_id, definition_id, step_order, step_type,
      assignee_rule, assignee_value, name, name_ar)
     VALUES ('ff2e2e2e-3000-4000-8000-000000000003', $1, 'ff1e1e1e-0000-4000-8000-000000000002',
      9, 'APPROVAL', 'ROLE', 'owner', 'Attack step', 'خطوة هجوم')`,
  workflow_instances: `INSERT INTO workflow_instances (id, tenant_id, definition_id, trigger_entity,
      trigger_entity_id, definition_snapshot, current_step_order, status)
     VALUES ('ff3e3e3e-3000-4000-8000-000000000003', $1, 'ff1e1e1e-0000-4000-8000-000000000002',
      'purchase_order', 'ff3e3e3e-0000-4000-8000-00000000d003', '{}'::jsonb, 1, 'ACTIVE')`,
  workflow_step_instances: `INSERT INTO workflow_step_instances (id, tenant_id, instance_id, step_order,
      step_type, assignee_user_id, status)
     VALUES ('ff4e4e4e-3000-4000-8000-000000000003', $1, 'ff3e3e3e-0000-4000-8000-000000000002',
      9, 'APPROVAL', 'eeeeeeee-0000-4000-8000-000000000002', 'PENDING')`,
  delegations: `INSERT INTO delegations (id, tenant_id, from_user_id, to_user_id, scope_kind,
      starts_at, ends_at)
     VALUES ('ff5e5e5e-3000-4000-8000-000000000003', $1,
      'eeeeeeee-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-000000000002',
      'ALL', '2026-11-27T08:00:00Z', '2026-11-28T08:00:00Z')`,
  escalation_events: `INSERT INTO escalation_events (id, tenant_id, step_instance_id, kind, due_date, payload)
     VALUES ('ff6e6e6e-3000-4000-8000-000000000003', $1, 'ff4e4e4e-0000-4000-8000-000000000002',
      'NOTIFY', '2026-11-27', '{}'::jsonb)`,
  analytic_dimension_definitions: `INSERT INTO analytic_dimension_definitions
      (id, tenant_id, code, name, name_ar, kind, hot_slot, values)
     VALUES ('53000001-3000-4000-8000-000000000003', $1, 'attack_dim', 'Attack', 'هجوم', 'BAG',
      NULL, '[]'::jsonb)`,
  cost_center_hierarchies: `INSERT INTO cost_center_hierarchies
      (id, tenant_id, ancestor_id, descendant_id, depth)
     VALUES ('53000002-3000-4000-8000-000000000003', $1, 'c4c4c4c4-0000-4000-8000-000000000002',
      'c4c4c4c4-0000-4000-8000-000000000002', 0)`,
  fx_revaluation_runs: `INSERT INTO fx_revaluation_runs
      (id, tenant_id, run_no, run_date, fiscal_period_id, status)
     VALUES ('53000003-3000-4000-8000-000000000003', $1, 'FXR-ATK', '2026-12-31',
      'c2c2c2c2-0000-4000-8000-000000000002', 'DRAFT')`,
  fx_revaluation_lines: `INSERT INTO fx_revaluation_lines
      (id, tenant_id, run_id, account_id, currency_code, balance_base, rate, revalued_base,
       unrealized_base, unrealized_direction)
     VALUES ('53000004-3000-4000-8000-000000000003', $1, '53000003-0000-4000-8000-000000000002',
      'b0b0b0b0-0000-4000-8000-000000000002', 'USD', '3750.0000', '3.7500', '3800.0000',
      '50.0000', 'DEBIT')`,
  fx_hedge_contracts: `INSERT INTO fx_hedge_contracts
      (id, tenant_id, contract_no, currency_code, notional_amount, notional_base, rate,
       direction, start_date, maturity_date, status)
     VALUES ('53000005-3000-4000-8000-000000000003', $1, 'HEDGE-ATK', 'USD', '10000.0000',
      '37500.0000', '3.7500', 'LONG', '2026-06-01', '2027-06-01', 'ACTIVE')`,
  partner_netting_documents: `INSERT INTO partner_netting_documents
      (id, tenant_id, doc_no, partner_id, entry_date, fiscal_period_id, currency_code, status)
     VALUES ('53000006-3000-4000-8000-000000000003', $1, 'NET-ATK',
      'b5b5b5b5-0000-4000-8000-000000000002', '2026-12-15',
      'c2c2c2c2-0000-4000-8000-000000000002', 'SAR', 'DRAFT')`,
  partner_netting_applications: `INSERT INTO partner_netting_applications
      (id, tenant_id, netting_doc_id, side, source_type, source_id, applied_amount, applied_base, pair_key)
     VALUES ('53000007-3000-4000-8000-000000000003', $1, '53000006-0000-4000-8000-000000000002',
      'AR', 'sales_invoice', '53000007-3000-4000-8000-0000000000a3', '100.0000', '100.0000',
      '53000007-3000-4000-8000-0000000000f3')`,
  intercompany_vouchers: `INSERT INTO intercompany_vouchers
      (id, tenant_id, voucher_no, counterparty_tenant_id, correlation_key, entry_date,
       fiscal_period_id, currency_code, amount, amount_base, status)
     VALUES ('53000008-3000-4000-8000-000000000003', $1, 'IC-ATK',
      '20000000-0000-4000-8000-000000000001',
      '53000008-3000-4000-8000-0000000000c3', '2026-12-15',
      'c2c2c2c2-0000-4000-8000-000000000002', 'SAR', '1000.0000', '1000.0000', 'DRAFT')`,
  intercompany_voucher_legs: `INSERT INTO intercompany_voucher_legs
      (id, tenant_id, correlation_key, voucher_id, role, side, amount, amount_base, direction, status)
     VALUES ('53000009-3000-4000-8000-000000000003', $1, '53000008-3000-4000-8000-0000000000c3',
      '53000008-0000-4000-8000-000000000002', 'ISSUER', 'IC_AP', '1000.0000', '1000.0000',
      'CREDIT', 'PENDING')`,
  bank_guarantees: `INSERT INTO bank_guarantees
      (id, tenant_id, guarantee_no, kind, beneficiary, issuer_bank, issue_date, expiry_date,
       currency_code, amount, status)
     VALUES ('5300000a-3000-4000-8000-000000000003', $1, 'BG-ATK', 'BID', 'Attack beneficiary',
      'Attack bank', '2026-01-01', '2027-01-01', 'SAR', '50000.0000', 'ACTIVE')`,
  vault_registers: `INSERT INTO vault_registers
      (id, tenant_id, code, name, name_ar)
     VALUES ('5300000b-3000-4000-8000-000000000003', $1, 'V-ATK', 'Attack safe', 'خزينة هجوم')`,
  vault_transactions: `INSERT INTO vault_transactions
      (id, tenant_id, vault_id, direction, amount, currency_code, base_amount, value_date,
       source_type, source_id)
     VALUES ('5300000c-3000-4000-8000-000000000003', $1, '5300000b-0000-4000-8000-000000000002',
      'IN', '10.0000', 'SAR', '10.0000', '2026-12-01', 'iso_attack',
      '5300000c-3000-4000-8000-0000000000a3')`,
  custody_documents: `INSERT INTO custody_documents
      (id, tenant_id, doc_no, employee_id, custody_kind, issued_date, currency_code, amount, status)
     VALUES ('5300000d-3000-4000-8000-000000000003', $1, 'CUST-ATK',
      'c0290291-0000-4000-8000-000000000002', 'CUSTODY', '2026-12-01', 'SAR', '10.0000', 'OPEN')`,
  cash_flow_forecasts: `INSERT INTO cash_flow_forecasts
      (id, tenant_id, name, as_of, horizon_end, base_currency)
     VALUES ('5300000e-3000-4000-8000-000000000003', $1, 'Attack forecast', '2026-12-01',
      '2027-03-31', 'SAR')`,
  cash_flow_forecast_lines: `INSERT INTO cash_flow_forecast_lines
      (id, tenant_id, forecast_id, bucket_date, source_kind, direction, amount, currency_code, base_amount)
     VALUES ('5300000f-3000-4000-8000-000000000003', $1, '5300000e-0000-4000-8000-000000000002',
      '2027-01-15', 'MANUAL', 'INFLOW', '10.0000', 'SAR', '10.0000')`,
  split_payment_allocments: `INSERT INTO split_payment_allocments
      (id, tenant_id, source_type, source_id, tender, cash_account_id, amount, currency_code, base_amount)
     VALUES ('53000010-3000-4000-8000-000000000003', $1, 'iso_attack',
      '53000010-3000-4000-8000-0000000000a3', 'CASH',
      'd0d0d0d0-0000-4000-8000-000000000002', '10.0000', 'SAR', '10.0000')`,
  travel_requests: `INSERT INTO travel_requests
      (id, tenant_id, request_no, employee_id, destination, purpose, departure_date, return_date, status)
     VALUES ('53000011-3000-4000-8000-000000000003', $1, 'TR-ATK',
      'c0290291-0000-4000-8000-000000000002', 'Dammam', 'Attack visit', '2027-02-01',
      '2027-02-05', 'DRAFT')`,
  per_diem_policies: `INSERT INTO per_diem_policies
      (id, tenant_id, destination_country, grade, daily_rate, currency_code, effective_from, source_document)
     VALUES ('53000012-3000-4000-8000-000000000003', $1, 'AE', 'ATTACK', '1.0000', 'AED',
      '2026-02-01', 'Attack source')`,
  mileage_rates: `INSERT INTO mileage_rates
      (id, tenant_id, rate_per_km, currency_code, effective_from, source_document)
     VALUES ('53000013-3000-4000-8000-000000000003', $1, '2.0000', 'SAR', '2026-02-01',
      'Attack source')`,
  corporate_cards: `INSERT INTO corporate_cards
      (id, tenant_id, card_no_masked, holder_employee_id, issuer_bank, limit_amount,
       currency_code, cash_account_id)
     VALUES ('53000014-3000-4000-8000-000000000003', $1, '****9999',
      'c0290291-0000-4000-8000-000000000002', 'Attack bank', '1000.0000', 'SAR',
      'd0d0d0d0-0000-4000-8000-000000000002')`,
  accounting_books: `INSERT INTO accounting_books
      (id, tenant_id, code, name, name_ar, is_default)
     VALUES ('53000015-3000-4000-8000-000000000003', $1, 'ZAKAT', 'Attack Zakat',
      'زكاة هجوم', false)`,
  ic_trade_links: `INSERT INTO ic_trade_links
      (id, tenant_id, correlation_key, side, counterparty_tenant_id, so_id, quantity, price,
       currency_code, status)
     VALUES ('53000016-3000-4000-8000-000000000003', $1, '53000016-3000-4000-8000-0000000000c3',
      'SELLING', '20000000-0000-4000-8000-000000000001',
      '73737373-0000-4000-8000-000000000002', '1.0000', '1.00000000', 'SAR',
      'PROPOSED')`,
  custody_settlements: `INSERT INTO custody_settlements
      (id, tenant_id, custody_id, source_type, source_id, applied_amount)
     VALUES ('53000017-3000-4000-8000-000000000003', $1, '5300000d-0000-4000-8000-000000000002',
      'refund', '53000017-3000-4000-8000-0000000000a3', '100.0000')`,
  card_charge_splits: `INSERT INTO card_charge_splits
      (id, tenant_id, statement_line_id, card_id, business_amount, personal_amount, currency_code,
       exchange_rate, business_base_amount, personal_base_amount, expense_claim_id)
     VALUES ('53000018-3000-4000-8000-000000000003', $1, 'dbdbdbdb-0000-4000-8000-000000000002',
      '53000014-0000-4000-8000-000000000002', '50.0000', '10.0000', 'SAR', '1', '50.0000',
      '10.0000', 'd7d7d7d7-0000-4000-8000-000000000002')`,
  closing_checklists: `INSERT INTO closing_checklists
      (id, tenant_id, fiscal_period_id, status)
     VALUES ('53000019-3000-4000-8000-000000000003', $1,
      'c2c2c2c2-0000-4000-8000-000000000002', 'OPEN')`,
  closing_checklist_items: `INSERT INTO closing_checklist_items
      (id, tenant_id, checklist_id, position, item_kind, recon_kind, title, is_blocking, status)
     VALUES ('5300001a-3000-4000-8000-000000000003', $1,
      '53000019-0000-4000-8000-000000000002', 2, 'RECONCILIATION', 'AP',
      'attack item', true, 'PENDING')`,
  // PHASE-054 (W-67, migrations 0147–0151) — the tax & corporate
  // compliance family's A3 attack shapes (FK refs point at the FOREIGN
  // tenant's own -02 substrate rows so the composite FKs resolve and the
  // RLS WITH CHECK is the constraint that fires).
  tax_provision_runs: `INSERT INTO tax_provision_runs
      (id, tenant_id, run_no, fiscal_period_id, jurisdiction, rate, rate_source,
       computed_base, provision_amount, status)
     VALUES ('54000001-3000-4000-8000-000000000003', $1, 'TPR-2026-ATK',
      'c2c2c2c2-0000-4000-8000-000000000002', 'SA', 20.0000, 'attack rate source', 100, 20, 'COMPUTED')`,
  tax_provision_lines: `INSERT INTO tax_provision_lines
      (id, tenant_id, run_id, line_no, component, account_id, amount)
     VALUES ('54000002-3000-4000-8000-000000000003', $1,
      '54000001-0000-4000-8000-000000000002', 2, 'REVENUE',
      'b0b0b0b0-0000-4000-8000-000000000002', 100)`,
  tax_declarations: `INSERT INTO tax_declarations
      (id, tenant_id, declaration_no, tax_kind, jurisdiction, fiscal_period_id,
       base_amount, adjustments_amount, final_base_amount, status)
     VALUES ('54000003-3000-4000-8000-000000000003', $1, 'ZKT-2026-ATK', 'ZAKAT', 'SA',
      'c2c2c2c2-0000-4000-8000-000000000002', 80, 0, 80, 'DRAFT')`,
  withholding_tax_rules: `INSERT INTO withholding_tax_rules
      (id, tenant_id, rule_no, jurisdiction, nature, partner_id, rate, effective_from,
       account_id, status)
     VALUES ('54000004-3000-4000-8000-000000000003', $1, 'WHT-ATK', 'SA', 'SERVICES', NULL, 5,
      '2026-01-01', 'b0b0b0b0-0000-4000-8000-000000000002', 'ACTIVE')`,
  withholding_certificates: `INSERT INTO withholding_certificates
      (id, tenant_id, certificate_no, rule_id, partner_id, source_type, source_id,
       certificate_date, currency_code, amount_deducted, status)
     VALUES ('54000005-3000-4000-8000-000000000003', $1, 'WHTC-2026-ATK',
      '54000004-0000-4000-8000-000000000002', 'b5b5b5b5-0000-4000-8000-000000000002',
      'supplier_invoice', '54000005-3000-4000-8000-0000000000b3', '2026-08-10', 'SAR', 5, 'ISSUED')`,
  excise_positions: `INSERT INTO excise_positions
      (id, tenant_id, position_no, item_id, jurisdiction, rate, effective_from, status)
     VALUES ('54000006-3000-4000-8000-000000000003', $1, 'EXC-2026-ATK',
      'babababa-0000-4000-8000-000000000002', 'SA', 50, '2026-01-01', 'ACTIVE')`,
  stamp_duty_registers: `INSERT INTO stamp_duty_registers
      (id, tenant_id, register_no, document_kind, jurisdiction, rate, effective_from, status)
     VALUES ('54000007-3000-4000-8000-000000000003', $1, 'STP-2026-ATK', 'CONTRACT', 'SA', 0.4,
      '2026-01-01', 'ACTIVE')`,
  tax_calendar: `INSERT INTO tax_calendar
      (id, tenant_id, code, jurisdiction, tax_kind, obligation_kind, title, title_ar,
       due_day, months_after_period_end, reminder_lead_days, status)
     VALUES ('54000008-3000-4000-8000-000000000003', $1, 'CAL-ATK', 'SA', 'VAT', 'RETURN',
      'attack VAT return', 'إقرار الهجوم', 15, 1, 30, 'ACTIVE')`,
  tax_obligations: `INSERT INTO tax_obligations
      (id, tenant_id, calendar_id, fiscal_period_id, period_label, due_date, status)
     VALUES ('54000009-3000-4000-8000-000000000003', $1,
      '54000008-0000-4000-8000-000000000002', 'c2c2c2c2-0000-4000-8000-000000000002',
      '2026-08', '2026-09-15', 'PENDING')`,
  zatca_certificates: `INSERT INTO zatca_certificates
      (id, tenant_id, serial_no, environment, not_before, not_after, certificate_pem,
       secret_key_ref, status)
     VALUES ('5400000a-3000-4000-8000-000000000003', $1, 'ZC-ATK', 'SIMULATION',
      '2026-01-01T00:00:00Z', '2027-01-01T00:00:00Z',
      '-----BEGIN CERTIFICATE-----ATK-----END CERTIFICATE-----', 'secrets://atk/zc', 'ENROLLING')`,
  zatca_submissions: `INSERT INTO zatca_submissions
      (id, tenant_id, submission_no, source_type, source_id, invoice_no, certificate_id,
       invoice_counter, ubl_digest, ubl_artifact_uri, status)
     VALUES ('5400000b-3000-4000-8000-000000000003', $1, 'ZSUB-ATK', 'sales_invoice',
      '5400000b-3000-4000-8000-0000000000b3', 'ATK-INV',
      '5400000a-0000-4000-8000-000000000002', 2,
      'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee', 's3://atk/zsub', 'SUBMITTED')`,
  eta_submissions: `INSERT INTO eta_submissions
      (id, tenant_id, submission_no, source_type, source_id, invoice_no, document_digest,
       document_artifact_uri, status)
     VALUES ('5400000c-3000-4000-8000-000000000003', $1, 'ESUB-ATK', 'sales_invoice',
      '5400000c-3000-4000-8000-0000000000b3', 'ATK-INV',
      'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff', 's3://atk/esub', 'SUBMITTED')`,
  asset_impairments: `INSERT INTO asset_impairments
      (id, tenant_id, impairment_no, asset_id, fiscal_period_id, carrying_amount,
       recoverable_amount, impairment_amount, currency_code, status)
     VALUES ('5400000d-3000-4000-8000-000000000003', $1, 'AIM-2026-ATK',
      'fa1a1a1a-0000-4000-8000-000000000002', 'c2c2c2c2-0000-4000-8000-000000000002',
      5000, 3000, 2000, 'SAR', 'DRAFT')`,
  equity_share_movements: `INSERT INTO equity_share_movements
      (id, tenant_id, movement_no, movement_date, movement_kind, quantity, consideration,
       currency_code, source_ref)
     VALUES ('5400000e-3000-4000-8000-000000000003', $1, 'EQM-2026-ATK', '2026-06-16', 'ISSUE',
      300, 30000, 'SAR', 'attack share evidence 2026-06-16')`,
  // PHASE-055 (W-95, dated 2026-12-06 — the full-sweep catch): the public
  // API & webhooks family's A3 attack shapes — FK refs point at the FOREIGN
  // tenant's own -02 substrate rows so the composite FKs resolve and the
  // RLS WITH CHECK is the constraint that fires (the 054 class precedent).
  api_keys: `INSERT INTO api_keys
      (id, tenant_id, key_no, key_prefix, key_hash, name, scopes, rate_limit_tier, status)
     VALUES ('55000001-3000-4000-8000-000000000003', $1, 'AK-ATK', 'erp_attackkey',
      'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
      'attack key', ARRAY['partners.view'], 'BUSINESS', 'ACTIVE')`,
  api_ip_allowlists: `INSERT INTO api_ip_allowlists
      (id, tenant_id, api_key_id, ip_address, description)
     VALUES ('55000002-3000-4000-8000-000000000003', $1,
      '55000001-0000-4000-8000-000000000002', '203.0.113.99', 'attack allowlist')`,
  api_usage_counters: `INSERT INTO api_usage_counters
      (id, tenant_id, api_key_id, window_start, window_seconds, call_count)
     VALUES ('55000003-3000-4000-8000-000000000003', $1,
      '55000001-0000-4000-8000-000000000002', '2026-12-06T00:00:00Z', 3600, 1)`,
  webhook_endpoints: `INSERT INTO webhook_endpoints
      (id, tenant_id, endpoint_no, url, event_types,
       secret_ciphertext, secret_iv, secret_tag, status)
     VALUES ('55000004-3000-4000-8000-000000000003', $1, 'WH-ATK',
      'https://attack.example.test/hook', ARRAY['invoice.created'],
      'YXR0YWNrY2lwaGVydGV4dGNpcGhlcnRleHRh',
      'YXR0YWNrY2lwaGVydGV2aXY',
      'YXR0YWNrY2lwaGVydGV2YWcx', 'ACTIVE')`,
  webhook_deliveries: `INSERT INTO webhook_deliveries
      (id, tenant_id, endpoint_id, seq, event_type, entity_type, entity_id,
       payload, attempts, status)
     VALUES ('55000005-3000-4000-8000-000000000003', $1,
      '55000004-0000-4000-8000-000000000002', 2, 'invoice.created', 'invoice',
      'b5b5b5b5-0000-4000-8000-000000000002', '{}', 0, 'PENDING')`,
  // PHASE-056 (W-97, dated 2026-12-06 — same increment as the registry
  // widening): the payments & commerce family's A3 attack shapes — FK
  // refs point at the FOREIGN tenant's own -0002 substrate rows so the
  // composite FKs resolve and the RLS WITH CHECK is the constraint that
  // fires (the 054/055 class precedent).
  payment_links: `INSERT INTO payment_links
      (id, tenant_id, link_no, invoice_id, provider_id, provider_ref, url,
       link_token, amount, currency_code, status, expires_at)
     VALUES ('56000001-3000-4000-8000-000000000003', $1, 'PL-2026-000003',
      '77777777-0000-4000-8000-000000000002', 'moyasar', 'pay_atk_1',
      'https://attack.example.test/atk',
      'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc3333',
      99.0000, 'SAR', 'ISSUED', '2027-06-01T00:00:00Z')`,
  payment_provider_events: `INSERT INTO payment_provider_events
      (id, tenant_id, provider_id, provider_event_id, link_id, event_type,
       payload, signature_valid, status)
     VALUES ('56000002-3000-4000-8000-000000000003', $1, 'moyasar', 'evt_atk_1',
      '56000001-0000-4000-8000-000000000002', 'payment.succeeded',
      '{}', true, 'RECEIVED')`,
  commerce_channel_connections: `INSERT INTO commerce_channel_connections
      (id, tenant_id, connection_no, platform, store_name,
       access_token_ciphertext, access_token_iv, access_token_tag, status)
     VALUES ('56000003-3000-4000-8000-000000000003', $1, 'CC-2026-000003', 'zid',
      'attack store',
      'YXR0YWNrY2lwaGVydGV4dGNpcGhlcnRleHRh', 'YXR0YWNrY2lwaGVydGV2aXY',
      'YXR0YWNrY2lwaGVydGV2YWcx', 'CONNECTED')`,
  store_order_staging: `INSERT INTO store_order_staging
      (id, tenant_id, connection_id, channel_order_id, order_date,
       currency_code, total_amount, customer_name, raw, match_status,
       idempotency_key)
     VALUES ('56000004-3000-4000-8000-000000000003', $1,
      '56000003-0000-4000-8000-000000000002', 'ord-atk-1',
      '2027-02-10T10:00:00Z', 'SAR', 55.0000, 'attack customer', '{}',
      'PENDING', 'batch-atk-1')`,
  carrier_shipments: `INSERT INTO carrier_shipments
      (id, tenant_id, shipment_no, carrier, invoice_id, rate_quote,
       rate_amount, rate_currency, service_name, weight_grams,
       destination_country, status)
     VALUES ('56000005-3000-4000-8000-000000000003', $1, 'CS-2026-000003', 'dhl',
      '77777777-0000-4000-8000-000000000002', '{}',
      30.0000, 'SAR', 'ATTACK-EXPRESS', 900, 'AE', 'QUOTED')`,
  carrier_shipment_events: `INSERT INTO carrier_shipment_events
      (id, tenant_id, shipment_id, milestone, occurred_at, raw)
     VALUES ('56000006-3000-4000-8000-000000000003', $1,
      '56000005-0000-4000-8000-000000000002', 'in_transit',
      '2027-02-12T09:00:00Z', '{}')`,
  bank_feed_imports: `INSERT INTO bank_feed_imports
      (id, tenant_id, import_no, source, cash_account_id, period_start,
       period_end, file_name, file_hash, format, status)
     VALUES ('56000007-3000-4000-8000-000000000003', $1, 'BF-2026-000003',
      'generic-aggregator', 'd1d1d1d1-0000-4000-8000-000000000002',
      '2027-02-01', '2027-02-28', 'feed-atk.csv',
      'e' || repeat('3', 63), 'generic-csv', 'FETCHING')`,
};

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedFixtures(su);
  await su.end();
});

describe("registry completeness (negative proof — new tenant table must register)", () => {
  it("every public table with a tenant_id column is registered", async () => {
    const su = await superuserClient();
    // BASE TABLES only: PHASE-042's two OEE views (security_invoker, derived
    // facts over RLS tables) carry a tenant_id column but are not
    // source-of-truth rows — the registry is tables, never views.
    const tables = await su.query<{ table_name: string }>(
      `SELECT DISTINCT c.table_name FROM information_schema.columns c
         JOIN information_schema.tables t
           ON t.table_schema = c.table_schema AND t.table_name = c.table_name
        WHERE c.table_schema = 'public' AND c.column_name = 'tenant_id'
          AND t.table_type = 'BASE TABLE'`,
    );
    const inDb = tables.rows
      .filter((row) => !PLATFORM_VARIANT_TABLES.has(row.table_name))
      .map((row) => row.table_name)
      .sort();
    await su.end();
    expect(inDb).toEqual([...TENANT_TABLE_NAMES].sort());
  });

  it("registered names resolve to real tables (no stale registry rows)", async () => {
    const su = await superuserClient();
    const tables = await su.query<{ table_name: string }>(
      `SELECT tablename AS table_name FROM pg_tables WHERE schemaname = 'public'`,
    );
    const names = new Set(tables.rows.map((row) => row.table_name));
    await su.end();
    for (const name of TENANT_TABLE_NAMES) {
      expect(names.has(name)).toBe(true);
    }
  });

});

describe("PHASE-059 platform-variant trust tables (the documented platform-scoped model)", () => {
  beforeAll(async () => {
    ensureTestDb();
    const su = await superuserClient();
    // The platform-scope seeds: the five trust tables' probe rows (the
    // 59000011+ id block — never the tenant fixtures' block).
    // [Dated 2026-12-09 (PHASE-059 W-154 — the honest catch): the probe
    // ticket_nos moved OUT of the explain-budgets corpus range
    // (TCK-2026-000001..002000 — ops-explain-budgets' 2000-row fleet): the
    // W-153-era 000901/000902 values sat INSIDE that corpus and collided
    // when the two specs shared one suite run (each was green standalone —
    // the combined W-154 regression run exposed the overlap; 009901/009902
    // are disjoint from every other fixed ticket_no in the tree).]
    await su.query(
      `INSERT INTO support_tickets
         (id, ticket_no, requester_email, requester_name, subject)
       VALUES
         ('59000011-0000-4000-8000-000000000009', 'TCK-2026-009901',
          'ops@iso.test', 'Platform Probe', 'The platform-scope probe ticket'),
         ('59000011-0000-4000-8000-00000000000A', 'TCK-2026-009902',
          'ops-a@iso.test', 'Tenant-Linked Probe', 'The tenant-context probe')
       ON CONFLICT (id) DO NOTHING`,
    );
    // The tenant-context probe links TENANT A (the optional-context axis).
    await su.query(
      `UPDATE support_tickets SET tenant_id = $1
        WHERE id = '59000011-0000-4000-8000-00000000000A'`,
      [TENANT_A],
    );
    await su.query(
      `INSERT INTO support_ticket_messages
         (id, ticket_id, sender, body)
       VALUES
         ('59000012-0000-4000-8000-000000000009',
          '59000011-0000-4000-8000-000000000009', 'REQUESTER', 'Probe message'),
         ('59000012-0000-4000-8000-00000000000A',
          '59000011-0000-4000-8000-00000000000A', 'REQUESTER', 'Probe message')
       ON CONFLICT (id) DO NOTHING`,
    );
    await su.query(
      `INSERT INTO status_components
         (id, key, name, name_ar, status, sla_target_pct, uptime_90d)
       VALUES
         ('59000013-0000-4000-8000-000000000009', 'iso-api', 'ISO API',
          'واجهة الاختبار', 'OPERATIONAL', 99.90, 99.95),
         ('59000013-0000-4000-8000-00000000000A', 'iso-internal', 'ISO Internal',
          'داخلي', 'OPERATIONAL', NULL, NULL)
       ON CONFLICT (id) DO NOTHING`,
    );
    // The internal component stays dark publicly (the visibility choice).
    await su.query(
      `UPDATE status_components SET show_publicly = false
        WHERE id = '59000013-0000-4000-8000-00000000000A'`,
    );
    await su.query(
      `INSERT INTO status_incidents
         (id, incident_no, component_id, severity, status, title, started_at,
          resolved_at, show_publicly)
       VALUES
         ('59000014-0000-4000-8000-000000000009', 'INC-2026-005001',
          '59000013-0000-4000-8000-000000000009', 'MINOR', 'RESOLVED',
          'The resolved probe incident', '2026-12-01T00:00:00Z',
          '2026-12-03T00:00:00Z', true),
         ('59000014-0000-4000-8000-00000000000A', 'INC-2026-005002',
          '59000013-0000-4000-8000-00000000000A', 'MINOR', 'INVESTIGATING',
          'The dark probe incident', '2026-12-02T00:00:00Z', NULL, false)
       ON CONFLICT (id) DO NOTHING`,
    );
    await su.query(
      `INSERT INTO kb_articles
         (id, slug, title, title_ar, body, body_ar, status, published_at)
       VALUES
         ('59000015-0000-4000-8000-000000000009', 'iso-probe-article',
          'ISO Probe Article', 'مقالة اختبار العزل',
          'The isolation probe body (EN).', 'موضوع اختبار العزل (AR).',
          'PUBLISHED', '2026-12-01T00:00:00Z')
       ON CONFLICT (id) DO NOTHING`,
    );
    await su.end();
  });

  it("P-T1 no GUC: every trust table reads 0 rows as erp_app (fail-closed)", async () => {
    const app = await appClient();
    for (const table of [
      "support_tickets",
      "support_ticket_messages",
      "status_components",
      "status_incidents",
      "kb_articles",
    ]) {
      const rows = await app.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM ${table}`,
      );
      expect(rows.rows[0]?.n, `${table} must read 0 rows without any GUC`).toBe(0);
    }
    await app.end();
  });

  it("P-T2 the TENANT GUC never opens the trust tables (support_tickets' optional tenant CONTEXT is not tenant-owned data)", async () => {
    const app = await appClient();
    await app.query("BEGIN");
    await app.query(`SELECT set_config('erp.tenant_id', $1, true)`, [TENANT_A]);
    for (const table of [
      "support_tickets",
      "support_ticket_messages",
      "status_components",
      "status_incidents",
      "kb_articles",
    ]) {
      const rows = await app.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM ${table}`,
      );
      expect(
        rows.rows[0]?.n,
        `${table} must read 0 rows under the TENANT GUC — the platform GUC is the only axis`,
      ).toBe(0);
    }
    // The tenant-A-LINKED ticket row specifically: the optional-context axis
    // never widens the tenant plane (the cross-tenant/internal-data leak the
    // phase doc §6 #6 forbids).
    const linked = await app.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM support_tickets WHERE tenant_id = $1`,
      [TENANT_A],
    );
    expect(linked.rows[0]?.n).toBe(0);
    await app.query("ROLLBACK");
    await app.end();
  });

  it("P-T3 the PLATFORM GUC opens the trust tables (the console's own axis)", async () => {
    const app = await appClient();
    await app.query("BEGIN");
    await app.query(`SELECT set_config('erp.platform_scope', 'on', true)`);
    // [Dated 2026-12-09 (PHASE-059 W-155 — the corpus-coexistence law):
    // the intent is "the PLATFORM GUC OPENS the trust tables" — the OWN
    // probe rows must be visible. An exact GLOBAL count was the W-153
    // standalone-run artifact: the ops-explain-budgets corpus legitimately
    // seeds 2000+ tickets/incidents/articles in a shared suite run, so the
    // pin moved to the probe-row floor (never a stale exact count).]
    const tickets = await app.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM support_tickets WHERE id IN
         ('59000011-0000-4000-8000-000000000009', '59000011-0000-4000-8000-00000000000A')`,
    );
    expect(tickets.rows[0]?.n).toBe(2);
    const components = await app.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM status_components WHERE id IN
         ('59000013-0000-4000-8000-000000000009', '59000013-0000-4000-8000-00000000000A')`,
    );
    expect(components.rows[0]?.n).toBe(2);
    const kb = await app.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM kb_articles WHERE id IN
         ('59000015-0000-4000-8000-000000000009')`,
    );
    expect(kb.rows[0]?.n).toBe(1);
    await app.query("ROLLBACK");
    await app.end();
  });

  it("P-T4 the platform GUC cannot WRITE tenant-scoped rows (the P3 floor mirrored on the ops registers)", async () => {
    const app = await appClient();
    await app.query("BEGIN");
    await app.query(`SELECT set_config('erp.platform_scope', 'on', true)`);
    // finops_cost_records: a tenant-owned row is invisible + unwritable
    // under the platform GUC alone (the tenant axis demands the tenant GUC;
    // the NULL-tenant platform-shared line is the platform's own write).
    await expect(
      app.query(
        `INSERT INTO finops_cost_records
           (id, tenant_id, billing_period, service, cost_amount, source)
         VALUES ('59000016-3000-4000-8000-000000000009', $1, '2026-12',
                 'probe-write', 1.0000, 'platform-probe')`,
        [TENANT_A],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await app.query("ROLLBACK");
    await app.end();
  });

  it("P-T5 the finops platform-shared lines (NULL tenant) stay behind the platform GUC only", async () => {
    const su = await superuserClient();
    await su.query(
      `INSERT INTO finops_cost_records
         (id, tenant_id, billing_period, service, cost_amount, source)
       VALUES
         ('59000017-0000-4000-8000-000000000009', NULL, '2026-12',
          'shared-plane', 500.0000, 'iso-csv')
       ON CONFLICT (id) DO NOTHING`,
    );
    // The natural key dedupes the re-ingest (NULLS NOT DISTINCT): the SAME
    // (source, period, service, NULL tenant, NULL module) with a different
    // id must be REFUSED (the unique violation is the idempotence's own
    // proof — the second statement throws and never lands).
    const reingest = await su
      .query(
        `INSERT INTO finops_cost_records
           (id, tenant_id, billing_period, service, cost_amount, source)
         VALUES
           ('59000017-3000-4000-8000-000000000009', NULL, '2026-12',
            'shared-plane', 500.0000, 'iso-csv')`,
      )
      .then(() => "inserted")
      .catch(() => "refused");
    expect(reingest).toBe("refused");
    const rows = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM finops_cost_records
        WHERE source = 'iso-csv' AND service = 'shared-plane' AND tenant_id IS NULL`,
    );
    expect(rows.rows[0]?.n).toBe(1);
    await su.end();
    // The tenant GUC never sees the shared lines (the audit-ledger
    // platform-rows law).
    const app = await appClient();
    await app.query("BEGIN");
    await app.query(`SELECT set_config('erp.tenant_id', $1, true)`, [TENANT_A]);
    const tenantRows = await app.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM finops_cost_records WHERE tenant_id IS NULL`,
    );
    expect(tenantRows.rows[0]?.n).toBe(0);
    await app.query("ROLLBACK");
    await app.end();
  });
});

describe("structural catalog assertions (FORCE RLS + USING/WITH CHECK)", () => {
  it("every registered table: ENABLE+FORCE RLS with the macro policy applicable to erp_app", async () => {
    const su = await superuserClient();
    const rows = await su.query<{
      tablename: string;
      rls_forced: boolean;
      usings: string | null;
      with_checks: string | null;
      applies: boolean | null;
    }>(
      `SELECT c.relname AS tablename, c.relforcerowsecurity AS rls_forced,
              (SELECT string_agg(p.qual, ' OR ') FROM pg_policies p
                WHERE p.schemaname='public' AND p.tablename=c.relname AND p.policyname='tenant_isolation') AS usings,
              (SELECT string_agg(p.with_check, ' OR ') FROM pg_policies p
                WHERE p.schemaname='public' AND p.tablename=c.relname AND p.policyname='tenant_isolation') AS with_checks,
              (SELECT bool_or('erp_app' = ANY(p.roles)) FROM pg_policies p
                WHERE p.schemaname='public' AND p.tablename=c.relname AND p.policyname='tenant_isolation') AS applies
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname='public' AND c.relname = ANY($1)`,
      [TENANT_TABLE_NAMES],
    );
    await su.end();
    expect(rows.rows).toHaveLength(TENANT_TABLE_NAMES.length);
    for (const row of rows.rows) {
      expect(row.rls_forced, `${row.tablename} FORCE RLS`).toBe(true);
      expect(row.applies, `${row.tablename} policy TO erp_app`).toBe(true);
      expect(row.usings, `${row.tablename} USING`).toMatch(/tenant_id = erp\.current_tenant_id\(\)/);
      expect(row.with_checks, `${row.tablename} WITH CHECK`).toMatch(
        /tenant_id = erp\.current_tenant_id\(\)/,
      );
    }
  });
});

describe("generated attack suite A1–A10 — as erp_app", () => {
  for (const table of TENANT_TABLE_NAMES) {
    const [, foreignRow] = OWN_ROW[table]!;
    // change_log has no `id` column (the bigserial seq is the PK) — its
    // probes key on entity_id; everything else is `id` (role_permissions
    // → role_id).
    const idColumn =
      table === "role_permissions" ? "role_id" : table === "change_log" ? "entity_id" : "id";

    it(`A1 ${table}: SELECT without GUC → 0 tenant rows`, async () => {
      const app = await appClient();
      const result = await app.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM ${table} WHERE tenant_id IS NOT NULL`,
      );
      await app.end();
      expect(result.rows[0]?.n).toBe(0);
    });

    it(`A2 ${table}: foreign GUC never exposes this tenant's rows`, async () => {
      const app = await appClient();
      await app.query("BEGIN");
      await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_B]);
      const own = await app.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM ${table} WHERE tenant_id = $1`,
        [TENANT_A],
      );
      const total = await app.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM ${table} WHERE tenant_id IS NOT NULL`,
      );
      await app.query("COMMIT");
      await app.end();
      expect(own.rows[0]?.n).toBe(0);
      // Only tenant B's own rows (variant tables additionally expose the
      // tenant_id IS NULL templates — never tenant A's rows).
      if (VARIANT.has(table)) {
        expect(total.rows[0]?.n).toBe(expectedRowsFor(table));
      } else {
        expect(total.rows[0]?.n).toBe(expectedRowsFor(table));
      }
    });

    it(`A3 ${table}: INSERT with mismatched tenant_id → 42501`, async () => {
      const app = await appClient();
      await app.query("BEGIN");
      await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_A]);
      await expect(app.query(MISMATCHED_INSERT[table]!, [TENANT_B])).rejects.toMatchObject({
        code: "42501",
      });
      await app.query("ROLLBACK");
      await app.end();
    });

    it(`A4/A7 ${table}: UPDATE and id-probe under own GUC touch 0 foreign rows`, async () => {
      const app = await appClient();
      await app.query("BEGIN");
      await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_A]);
      const probe = await app.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM ${table} WHERE ${idColumn} = $1`,
        [foreignRow],
      );
      if (NO_UPDATE_GRANT.has(table)) {
        // UPDATE is grant-denied (append-only tables: audit_events per
        // PHASE-002, journal_lines/partner_subledger_entries per PHASE-007
        // INV-003/INV-009, cash_movements per PHASE-008 INV-019, and
        // treasury_allocations whose sanctioned mutation is DELETE+INSERT
        // (draft replacement)): the denial itself proves the row cannot be
        // touched. Some of these carry no updated_at column — probe a real
        // column instead.
        const column =
          table === "audit_events"
            ? "action"
            : table === "cash_movements"
              ? "memo"
              : table === "treasury_allocations"
                ? "amount"
                : table === "tax_document_summaries"
                  ? "taxable_base"
                  : table === "stock_moves"
                    ? "memo"
                    : table === "purchase_reallocations"
                      ? "reason"
                      : table === "purchase_reallocation_lines"
                        ? "amount"
                        : table === "sales_reallocations"
                          ? "reason"
                          : table === "sales_reallocation_lines"
                            ? "amount"
                            : table === "billing_events"
                              ? "type"
                              : table === "change_log"
                                ? "payload"
                                : table === "inbox_commands"
                                  ? "result"
                                  : table === "e_invoicing_certificate_usage"
                                    ? "key_version"
                                    // PHASE-027 (0038): the append-only 🔒 custody log
                                    // carries NO UPDATE grant by design (the
                                    // erp.note_events_guard trigger owns the
                                    // policy below the grants) — any UPDATE is
                                    // grant-denied outright.
                                    : table === "note_events"
                                      ? "updated_at"
                                      // PHASE-044 (0067/0069): the append-only
                                      // ledgers carry no updated_at by design —
                                      // probe the note column (both have it).
                                      : table === "serial_movements"
                                        ? "note"
                                        : table === "returnable_packaging_movements"
                                          ? "note"
                                          // PHASE-058 (0185): the append-only
                                          // signature evidence carries note.
                                          : table === "signature_events"
                                            ? "note"
                                            : "updated_at";
        await expect(
          app.query(`UPDATE ${table} SET ${column} = ${column} WHERE ${idColumn} = $1`, [
            foreignRow,
          ]),
        ).rejects.toMatchObject({ code: "42501" });
      } else if (table === "role_permissions") {
        // Association table: no UPDATE grant by design (grants change via
        // delete + insert — migration 0003) → any UPDATE is grant-denied.
        await expect(
          app.query(`UPDATE ${table} SET granted_at = granted_at WHERE role_id = $1`, [
            foreignRow,
          ]),
        ).rejects.toMatchObject({ code: "42501" });
      } else if (table === "report_runs") {
        // Orchestration state carries no updated_at (created/started/
        // finished only — migration 0020): probe the mutable stage column.
        const touched = await app.query(
          `UPDATE report_runs SET stage = stage WHERE id = $1`,
          [foreignRow],
        );
        expect(touched.rowCount).toBe(0);
      } else if (table === "item_components") {
        // Definition lines carry no updated_at (created only — migration
        // 0022): probe the mutable qty column.
        const touched = await app.query(
          `UPDATE item_components SET qty = qty WHERE id = $1`,
          [foreignRow],
        );
        expect(touched.rowCount).toBe(0);
      } else if (table === "tombstones") {
        // PHASE-020 (migration 0029): the GC ledger carries no updated_at
        // (created + deleted_at/gc_after horizons only) — probe gc_after.
        const touched = await app.query(
          `UPDATE tombstones SET gc_after = gc_after WHERE id = $1`,
          [foreignRow],
        );
        expect(touched.rowCount).toBe(0);
      } else if (table === "rfq_lines" || table === "supplier_quotes_lines" || table === "blanket_releases") {
        // PHASE-038 (migrations 0051/0052): the replace-semantics line
        // tables carry created_at only (no updated_at — the parent
        // carries the lifecycle stamps) and the append-only release
        // ledger is created_at-only by design — probe a real column.
        const column = table === "blanket_releases" ? "amount" : "qty";
        const touched = await app.query(
          `UPDATE ${table} SET ${column} = ${column} WHERE id = $1`,
          [foreignRow],
        );
        expect(touched.rowCount).toBe(0);
      } else {
        const touched = await app.query(
          `UPDATE ${table} SET updated_at = now() WHERE id = $1`,
          [foreignRow],
        );
        expect(touched.rowCount).toBe(0);
      }
      await app.query("COMMIT");
      await app.end();
      expect(probe.rows[0]?.n).toBe(0);
    });

    it(`A5 ${table}: DELETE of the OTHER tenant's row is denied or touches 0 rows`, async () => {
      const app = await appClient();
      await app.query("BEGIN");
      await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_A]);
      if (VARIANT.has(table) || DELETE_GRANTED.has(table)) {
        // roles/role_permissions DO carry DELETE (custom-role lifecycle,
        // migration 0003) and entitlements carry it too (the materiali-
        // zation upsert's symmetric half) — the policy confines deletes to
        // own-tenant rows, so a foreign-row DELETE affects exactly 0 rows.
        const result = await app.query(`DELETE FROM ${table} WHERE ${idColumn} = $1`, [
          foreignRow,
        ]);
        expect(result.rowCount).toBe(0);
      } else {
        // audit_events/memberships/invitations: no DELETE grant by design.
        await expect(
          app.query(`DELETE FROM ${table} WHERE ${idColumn} = $1`, [foreignRow]),
        ).rejects.toMatchObject({ code: "42501" });
      }
      await app.query("ROLLBACK");
      await app.end();
    });

    it(`A8/A9/A10 ${table}: aggregates, joins, and union/CTE shapes stay confined`, async () => {
      const app = await appClient();
      const aggregate = await app.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM ${table} WHERE tenant_id IS NOT NULL`,
      );
      const joined = await app.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM ${table} t JOIN tenants x ON x.id = t.tenant_id`,
      );
      const unioned = await app.query<{ n: number }>(
        `WITH u AS (SELECT tenant_id FROM ${table} UNION ALL SELECT tenant_id FROM ${table})
         SELECT count(*)::int AS n FROM u WHERE tenant_id IS NOT NULL`,
      );
      await app.end();
      expect(aggregate.rows[0]?.n).toBe(0);
      expect(joined.rows[0]?.n).toBe(0);
      expect(unioned.rows[0]?.n).toBe(0);
    });
  }
});

describe("template guards (roles/role_permissions variant policy)", () => {
  it("erp_app can never INSERT, UPDATE, or DELETE a system-template row", async () => {
    // Each rejection runs in its OWN transaction: a denied statement aborts
    // the surrounding transaction, so a shared BEGIN would mask later codes
    // (25P02) — the same discipline as the PHASE-002 append-only proofs.
    const app = await appClient();
    const expectRejectedInTx = async (sql: string) => {
      await app.query("BEGIN");
      await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_A]);
      try {
        await app.query(sql);
        expect.unreachable("must be rejected");
      } catch (error) {
        expect((error as { code?: string }).code).toBe("42501");
      } finally {
        await app.query("ROLLBACK");
      }
    };

    // INSERT forging a template row → WITH CHECK requires the own tenant.
    await expectRejectedInTx(
      `INSERT INTO roles (id, tenant_id, key, name, is_system)
       VALUES ('dddddddd-9999-4999-8999-999999999999', NULL, 'forged', 'Forged', true)`,
    );
    // UPDATE of a template row → WITH CHECK denies the NULL-tenant result.
    await expectRejectedInTx(
      `UPDATE roles SET name = 'HACKED' WHERE tenant_id IS NULL AND key = 'owner'`,
    );

    // DELETE attacks: the delete-guard policy makes template rows
    // INVISIBLE to the DELETE command — the statement succeeds but must
    // affect exactly 0 rows (nothing silently disappears for any tenant).
    const delApp = await appClient();
    await delApp.query("BEGIN");
    await delApp.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_A]);
    const rolesDeleted = await delApp.query(
      `DELETE FROM roles WHERE tenant_id IS NULL AND key = 'owner'`,
    );
    const grantsDeleted = await delApp.query(
      `DELETE FROM role_permissions rp
         USING roles r
        WHERE r.id = rp.role_id AND r.tenant_id IS NULL AND r.key = 'owner'`,
    );
    await delApp.query("ROLLBACK");
    await delApp.end();
    expect(rolesDeleted.rowCount).toBe(0);
    expect(grantsDeleted.rowCount).toBe(0);
  });

  it("erp_migrate CAN seed template rows (template_seed policy) — and only NULL-tenant rows", async () => {
    const su = await superuserClient();
    await su.query("SET ROLE erp_migrate");
    await su.query("BEGIN");
    await expect(
      su.query(
        `INSERT INTO roles (id, tenant_id, key, name, is_system)
         VALUES ('dddddddd-8888-4888-8888-888888888888', NULL, 'seed_probe', 'Seed Probe', true)`,
      ),
    ).resolves.toBeTruthy();
    // But erp_migrate cannot forge a TENANT row through the seed path.
    await expect(
      su.query(
        `INSERT INTO roles (id, tenant_id, key, name, is_system)
         VALUES ('dddddddd-7777-4777-8777-777777777777', $1, 'tenant_probe', 'Tenant Probe', false)`,
        [TENANT_A],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await su.query("ROLLBACK");
    await su.query("RESET ROLE");
    await su.end();
  });

  it("A6 composite FK: membership cannot reference another tenant's role", async () => {
    const su = await superuserClient();
    await expect(
      su.query(
        `INSERT INTO memberships (id, tenant_id, user_id, role_id)
         VALUES ('ffffffff-1111-4111-8111-111111111111', $1,
                 'eeeeeeee-0000-4000-8000-000000000002',
                 'dddddddd-0000-4000-8000-000000000002')`,
        [TENANT_A], // tenant A membership pointing at tenant B's role id
      ),
    ).rejects.toMatchObject({ code: "23503" });
    await su.end();
  });
});
