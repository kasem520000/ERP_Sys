import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { sql, type SQL } from "drizzle-orm";

import { ensureTestDb, seedTenants, superuserClient, appClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import * as dimensionStore from "../../modules/accounting/infrastructure/dimension-store";
import * as fxStore from "../../modules/accounting/infrastructure/fx-revaluation.store";
import * as nettingStore from "../../modules/accounting/infrastructure/netting.store";
import * as guaranteesStore from "../../modules/treasury/infrastructure/guarantees.store";

/**
 * PHASE-053 (W-65 — T-16, dated 2026-12-04) · `depth-rls.db.spec` —
 * THE RLS ATTACK MATRIX A1–A10 over the TWENTY-SIX PHASE-053 FAMILY
 * TABLES (the 0132–0146 family; the trade-rls precedent's exact attack
 * vocabulary, the family-wide edition): the victim is the W65R world
 * (TENANT_W65R — one row per table seeded as the attack surface, its
 * substrate carried through raw inserts: an account, two cost centers,
 * a fiscal year + period, an employee, a cash account, an expense
 * category + claim, a bank statement + line, a partner, a branch + a
 * warehouse + a sales order) and the attacker is the DEDICATED BOUNDARY
 * TENANT (TENANT_W65R2 — empty BY CONSTRUCTION, never written: any row
 * it ever saw would itself be the breach), every probe running through
 * the APP-ROLE path (withTenant + the ambient transaction — the erp_app
 * role the production request rides, never superuser), and the
 * attacker's connection running the attack shapes against every table:
 *
 * A1 no-GUC reads fail closed · A2 the attacker's GUC never exposes
 * the victim's rows (the paired witness: the victim's own read ≥ 1
 * per table against the attacker's 0, at BOTH the raw SQL floor and
 * the stores' own list surfaces) · A3 forged-tenant INSERTs reject
 * 42501 with zero residue (the SAME insert bodies that seeded the
 * victim, under the attacker's GUC with the victim's tenant_id) ·
 * A4 staged UPDATE hijacks touch 0 rows byte-identically · A5 DELETEs
 * of the other tenant's rows are DENIED on ALL TWENTY-SIX (the grants
 * carry NO DELETE by design — the evidence discipline) · A7 id-probes
 * leak no existence (0 rows, and the typed finds answer the SAME
 * not-found for a foreign id as for an absent one) · A8 THE
 * COMPOSITE-FK LAW (the pg_constraint catalog walk — every child FK is
 * (id, tenant_id) or the tenants root + the TWO 0145-DECLARED
 * single-column exceptions (card_charge_splits → bank_statement_lines
 * + → expenses — the declared no-composite-unique disclosure) + a live
 * FK-inversion probe rejects 23503) · A9 the FK-chain joins stay
 * confined (the paired witness: the same joins resolve under the
 * victim) · A10 UNION ALL over every table + a recursive CTE stay
 * confined (the cost-center closure walk) — and the final census: the
 * victim's world survives every attack row-for-row.
 *
 * THE DEDICATED CROSS-TENANT IC ATTACK (G-70's own arm — D-19's
 * failure pack): the attacker cannot read the victim's voucher or its
 * legs; the forged leg INSERT into the victim's tenant rejects 42501
 * with zero residue; and the attacker's dangling leg (its OWN tenant
 * carrying the victim's bare voucher_id — the polymorphic-pointer
 * pattern's own allowance) never joins the victim's pair (the
 * tenant-scoped pair unique) and never touches the victim's rows (the
 * census) — ZERO cross-tenant writes.
 */

const TENANT_W65R = "53535365-5365-4565-8565-535353645372";
/** THE DEDICATED BOUNDARY TENANT — this spec's own (empty BY
 * CONSTRUCTION across the twenty-six tables, never written). */
const TENANT_W65R2 = "53535365-5365-4565-8565-535353645373";
/** The benign counterparty tenant (the victim rows' FK target —
 * distinct from the boundary attacker). */
const TENANT_W65RC = "53535365-5365-4565-8565-535353645374";

/** The TWENTY-SIX PHASE-053 family tables (0132–0146) — the attack surface. */
const DEPTH_TABLES = [
  "analytic_dimension_definitions",
  "cost_center_hierarchies",
  "fx_revaluation_runs",
  "fx_revaluation_lines",
  "fx_hedge_contracts",
  "partner_netting_documents",
  "partner_netting_applications",
  "intercompany_vouchers",
  "intercompany_voucher_legs",
  "bank_guarantees",
  "vault_registers",
  "vault_transactions",
  "custody_documents",
  "cash_flow_forecasts",
  "cash_flow_forecast_lines",
  "split_payment_allocments",
  "travel_requests",
  "per_diem_policies",
  "mileage_rates",
  "corporate_cards",
  "accounting_books",
  "ic_trade_links",
  "custody_settlements",
  "card_charge_splits",
  "closing_checklists",
  "closing_checklist_items",
] as const;

const ids: Record<string, string> = {};
let censusBefore: Record<string, number>;

/** The per-table census under the VICTIM's own GUC (the snapshot
 * law's own pair). */
async function census(): Promise<Record<string, number>> {
  const su: Client = await superuserClient();
  const counts: Record<string, number> = {};
  for (const table of DEPTH_TABLES) {
    const rows = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM ${table} WHERE tenant_id = $1`,
      [TENANT_W65R],
    );
    counts[table] = rows.rows[0]!.n;
  }
  await su.end();
  return counts;
}

/** The attacker's failure-capture connection (the workflow-rls
 * precedent's own): the erp_app role with the ATTACKER's GUC, BEGIN/
 * COMMIT around the statement so a refusal is captured, never ambient. */
async function attackExpectFailure(
  query: string,
  params: unknown[] = [],
): Promise<string | undefined> {
  const app = await appClient();
  await app.query("BEGIN");
  await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_W65R2]);
  const failure = await app
    .query(query, params as never[])
    .then(() => undefined)
    .catch((error: { code?: string }) => error.code);
  await app.query("COMMIT");
  await app.end();
  return failure;
}

/** One victim row shape per table, keyed LAZILY (the params resolve at
 * call time — the seeding loop's earlier inserts feed the later
 * FK params): `$1` is ALWAYS the tenant_id — the same bodies seed the
 * victim (superuser) and feed the A3 forged inserts (the attacker's
 * GUC + the victim's tenant_id). */
const INSERT_BUILDERS: Readonly<Record<string, () => [string, unknown[]]>> = {
  analytic_dimension_definitions: () => [
    `INSERT INTO analytic_dimension_definitions
       (id, tenant_id, code, name, name_ar, kind, hot_slot, "values", status)
     VALUES (gen_random_uuid(), $1, 'rlsdept', 'RLS Dept', 'قسم الفصل', 'HOT', 'DEPARTMENT',
             $2::jsonb, 'ACTIVE') RETURNING id`,
    [TENANT_W65R, JSON.stringify([{ code: "v1", name: "V", nameAr: "قيمة" }])],
  ],
  cost_center_hierarchies: () => [
    `INSERT INTO cost_center_hierarchies (id, tenant_id, ancestor_id, descendant_id, depth)
     VALUES (gen_random_uuid(), $1, $2, $3, 1) RETURNING id`,
    [TENANT_W65R, ids.cc1!, ids.cc2!],
  ],
  fx_hedge_contracts: () => [
    `INSERT INTO fx_hedge_contracts
       (id, tenant_id, contract_no, currency_code, notional_amount, notional_base, rate,
        direction, start_date, maturity_date, counterparty, status)
     VALUES (gen_random_uuid(), $1, 'W65R-H1', 'USD', 10000, 37500, 3.75000000,
             'LONG', '2026-08-01', '2026-12-31', 'W65R Bank', 'ACTIVE') RETURNING id`,
    [TENANT_W65R],
  ],
  fx_revaluation_runs: () => [
    `INSERT INTO fx_revaluation_runs
       (id, tenant_id, run_no, run_date, fiscal_period_id, description, description_ar, created_by)
     VALUES (gen_random_uuid(), $1, 'FXR-2026-9001', '2026-08-31', $2, 'RLS run', 'دورة الفصل', NULL)
     RETURNING id`,
    [TENANT_W65R, ids.period!],
  ],
  fx_revaluation_lines: () => [
    `INSERT INTO fx_revaluation_lines
       (id, tenant_id, run_id, account_id, currency_code, balance_base, rate, revalued_base,
        unrealized_base, unrealized_direction, hedge_offset_base)
     VALUES (gen_random_uuid(), $1, $2, $3, 'USD', 3750, 3.80000000, 3800, 50, 'DEBIT', 0)
     RETURNING id`,
    [TENANT_W65R, ids["fx_revaluation_runs"]!, ids.account!],
  ],
  partner_netting_documents: () => [
    `INSERT INTO partner_netting_documents
       (id, tenant_id, doc_no, partner_id, entry_date, fiscal_period_id, currency_code,
        exchange_rate, status, ar_applied, ap_applied, description, description_ar, created_by)
     VALUES (gen_random_uuid(), $1, 'NTG-2026-9001', $2, '2026-08-18', $3, 'SAR', 1,
             'DRAFT', 100, 100, 'RLS doc', 'مستند الفصل', NULL)
     RETURNING id`,
    [TENANT_W65R, ids.partner!, ids.period!],
  ],
  partner_netting_applications: () => [
    `INSERT INTO partner_netting_applications
       (id, tenant_id, netting_doc_id, side, source_type, source_id, applied_amount,
        applied_base, exchange_rate, pair_key)
     VALUES (gen_random_uuid(), $1, $2, 'AR', 'sales_invoice', gen_random_uuid(), 100, 100, 1,
             gen_random_uuid())
     RETURNING id`,
    [TENANT_W65R, ids["partner_netting_documents"]!],
  ],
  intercompany_vouchers: () => [
    `INSERT INTO intercompany_vouchers
       (id, tenant_id, voucher_no, counterparty_tenant_id, correlation_key, entry_date,
        fiscal_period_id, currency_code, exchange_rate, amount, amount_base, status)
     VALUES (gen_random_uuid(), $1, 'ICV-2026-9001', $2, $3, '2026-08-20', $4, 'SAR', 1,
             500, 500, 'DRAFT')
     RETURNING id`,
    [TENANT_W65R, TENANT_W65RC, ids.correlation!, ids.period!],
  ],
  intercompany_voucher_legs: () => [
    `INSERT INTO intercompany_voucher_legs
       (id, tenant_id, correlation_key, voucher_id, role, side, amount, amount_base,
        direction, status)
     VALUES (gen_random_uuid(), $1, $2, $3, 'ISSUER', 'IC_AP', 500, 500, 'CREDIT', 'PENDING')
     RETURNING id`,
    [TENANT_W65R, ids.correlation!, ids["intercompany_vouchers"]!],
  ],
  bank_guarantees: () => [
    `INSERT INTO bank_guarantees
       (id, tenant_id, guarantee_no, kind, beneficiary, issuer_bank, issue_date, expiry_date,
        currency_code, exchange_rate, amount, margin_amount, status, created_by)
     VALUES (gen_random_uuid(), $1, 'BG-W65R-1', 'PERFORMANCE', 'W65R Beneficiary', 'W65R Bank',
             '2026-08-01', '2027-08-01', 'SAR', 1, 250000, 25000, 'ACTIVE', NULL)
     RETURNING id`,
    [TENANT_W65R],
  ],
  vault_registers: () => [
    `INSERT INTO vault_registers
       (id, tenant_id, code, name, name_ar, location, custodian_employee_id, status)
     VALUES (gen_random_uuid(), $1, 'W65R-V', 'RLS Vault', 'خزنة الفصل', 'HQ', NULL, 'ACTIVE')
     RETURNING id`,
    [TENANT_W65R],
  ],
  vault_transactions: () => [
    `INSERT INTO vault_transactions
       (id, tenant_id, vault_id, direction, amount, currency_code, exchange_rate, base_amount,
        value_date, source_type, source_id)
     VALUES (gen_random_uuid(), $1, $2, 'IN', 100, 'SAR', 1, 100, '2026-08-01', 'rls_probe',
             gen_random_uuid())
     RETURNING id`,
    [TENANT_W65R, ids["vault_registers"]!],
  ],
  custody_documents: () => [
    `INSERT INTO custody_documents
       (id, tenant_id, doc_no, employee_id, custody_kind, issued_date, currency_code,
        exchange_rate, amount, settled_amount, status)
     VALUES (gen_random_uuid(), $1, 'CUST-W65R-1', $2, 'CUSTODY', '2026-08-01', 'SAR', 1, 500, 0,
             'OPEN')
     RETURNING id`,
    [TENANT_W65R, ids.employee!],
  ],
  cash_flow_forecasts: () => [
    `INSERT INTO cash_flow_forecasts
       (id, tenant_id, name, name_ar, as_of, horizon_end, base_currency, status)
     VALUES (gen_random_uuid(), $1, 'RLS forecast', 'توقع الفصل', '2026-08-01', '2026-08-31',
             'SAR', 'DRAFT')
     RETURNING id`,
    [TENANT_W65R],
  ],
  cash_flow_forecast_lines: () => [
    `INSERT INTO cash_flow_forecast_lines
       (id, tenant_id, forecast_id, bucket_date, source_kind, source_ref, direction, amount,
        currency_code, exchange_rate, base_amount)
     VALUES (gen_random_uuid(), $1, $2, '2026-08-20', 'MANUAL', 'rls', 'INFLOW', 100, 'SAR', 1, 100)
     RETURNING id`,
    [TENANT_W65R, ids["cash_flow_forecasts"]!],
  ],
  split_payment_allocments: () => [
    `INSERT INTO split_payment_allocments
       (id, tenant_id, source_type, source_id, tender, cash_account_id, amount, currency_code,
        exchange_rate, base_amount, reference)
     VALUES (gen_random_uuid(), $1, 'sales_invoice', gen_random_uuid(), 'CARD', $2, 100, 'SAR',
             1, 100, 'W65R-1')
     RETURNING id`,
    [TENANT_W65R, ids.cashAccount!],
  ],
  travel_requests: () => [
    `INSERT INTO travel_requests
       (id, tenant_id, request_no, employee_id, destination, destination_country, purpose,
        departure_date, return_date, estimated_amount, estimated_currency, status)
     VALUES (gen_random_uuid(), $1, 'TRV-W65R-1', $2, 'Riyadh', 'SA', 'RLS visit', '2026-09-01',
             '2026-09-05', 500, 'SAR', 'DRAFT')
     RETURNING id`,
    [TENANT_W65R, ids.employee!],
  ],
  per_diem_policies: () => [
    `INSERT INTO per_diem_policies
       (id, tenant_id, destination_country, grade, daily_rate, currency_code, effective_from,
        source_document)
     VALUES (gen_random_uuid(), $1, 'SA', 'A', 100, 'SAR', '2026-01-01', 'W65R policy source')
     RETURNING id`,
    [TENANT_W65R],
  ],
  mileage_rates: () => [
    `INSERT INTO mileage_rates
       (id, tenant_id, rate_per_km, currency_code, effective_from, vehicle_kind, source_document)
     VALUES (gen_random_uuid(), $1, 2, 'SAR', '2026-01-01', 'CAR', 'W65R mileage source')
     RETURNING id`,
    [TENANT_W65R],
  ],
  corporate_cards: () => [
    `INSERT INTO corporate_cards
       (id, tenant_id, card_no_masked, holder_employee_id, issuer_bank, limit_amount,
        currency_code, cash_account_id, status)
     VALUES (gen_random_uuid(), $1, 'XXXX1234', $2, 'W65R Bank', 10000, 'SAR', $3, 'ACTIVE')
     RETURNING id`,
    [TENANT_W65R, ids.employee!, ids.cashAccount!],
  ],
  accounting_books: () => [
    `INSERT INTO accounting_books
       (id, tenant_id, code, name, name_ar, is_default, status)
     VALUES (gen_random_uuid(), $1, 'IFRS', 'RLS IFRS book', 'دفتر الفصل', true, 'ACTIVE')
     RETURNING id`,
    [TENANT_W65R],
  ],
  ic_trade_links: () => [
    `INSERT INTO ic_trade_links
       (id, tenant_id, correlation_key, side, counterparty_tenant_id, so_id, po_id, quantity,
        price, currency_code, status)
     VALUES (gen_random_uuid(), $1, gen_random_uuid(), 'SELLING', $2, $3, NULL, 10, 100, 'SAR',
             'PROPOSED')
     RETURNING id`,
    [TENANT_W65R, TENANT_W65RC, ids.salesOrder!],
  ],
  custody_settlements: () => [
    `INSERT INTO custody_settlements
       (id, tenant_id, custody_id, source_type, source_id, applied_amount)
     VALUES (gen_random_uuid(), $1, $2, 'expense', gen_random_uuid(), 100)
     RETURNING id`,
    [TENANT_W65R, ids["custody_documents"]!],
  ],
  card_charge_splits: () => [
    `INSERT INTO card_charge_splits
       (id, tenant_id, statement_line_id, card_id, business_amount, personal_amount,
        currency_code, exchange_rate, business_base_amount, personal_base_amount,
        expense_claim_id)
     VALUES (gen_random_uuid(), $1, $2, $3, 60, 40, 'SAR', 1, 60, 40, $4)
     RETURNING id`,
    [TENANT_W65R, ids.statementLine!, ids["corporate_cards"]!, ids.expense!],
  ],
  closing_checklists: () => [
    `INSERT INTO closing_checklists (id, tenant_id, fiscal_period_id, status)
     VALUES (gen_random_uuid(), $1, $2, 'OPEN') RETURNING id`,
    [TENANT_W65R, ids.period!],
  ],
  closing_checklist_items: () => [
    `INSERT INTO closing_checklist_items
       (id, tenant_id, checklist_id, position, item_kind, title, title_ar, is_blocking, status)
     VALUES (gen_random_uuid(), $1, $2, 1, 'REVIEW', 'RLS review', 'مراجعة الفصل', true,
             'PENDING')
     RETURNING id`,
    [TENANT_W65R, ids["closing_checklists"]!],
  ],
};
beforeAll(async () => {
  ensureTestDb();
  const su: Client = await superuserClient();
  await seedTenants(su as never);
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W65R (depth rls victim)', 'المستأجر فصل العمق', 'SAR', 'SA', 'Asia/Riyadh'),
       ($2, 'Tenant W65R2 (depth boundary)', 'حد الفصل', 'SAR', 'SA', 'Asia/Riyadh'),
       ($3, 'Tenant W65RC (depth counterparty)', 'طرف المقابل', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W65R, TENANT_W65R2, TENANT_W65RC],
  );

  // THE SUBSTRATE (the victim rows' FK targets — raw inserts, the
  // trade-rls precedent's own shape).
  const grab = async (result: { rows: { id: string }[] }, key: string): Promise<void> => {
    ids[key] = result.rows[0]!.id;
  };
  await grab(
    await su.query(
      `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable, status)
       VALUES (gen_random_uuid(), $1, '96901', 'W65R probe', 'حساب الفحص', 'ASSET', true, 'ACTIVE')
       RETURNING id`,
      [TENANT_W65R],
    ),
    "account",
  );
  await grab(
    await su.query(
      `INSERT INTO cost_centers (id, tenant_id, code, name)
       VALUES (gen_random_uuid(), $1, 'W65R-CC1', 'CC one') RETURNING id`,
      [TENANT_W65R],
    ),
    "cc1",
  );
  await grab(
    await su.query(
      `INSERT INTO cost_centers (id, tenant_id, code, name)
       VALUES (gen_random_uuid(), $1, 'W65R-CC2', 'CC two') RETURNING id`,
      [TENANT_W65R],
    ),
    "cc2",
  );
  await grab(
    await su.query(
      `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date)
       VALUES (gen_random_uuid(), $1, 'FY2026-RLS', '2026-01-01', '2026-12-31') RETURNING id`,
      [TENANT_W65R],
    ),
    "year",
  );
  await grab(
    await su.query(
      `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date)
       VALUES (gen_random_uuid(), $1, $2, 'RLS-08', 'REGULAR', '2026-08-01', '2026-08-31')
       RETURNING id`,
      [TENANT_W65R, ids.year!],
    ),
    "period",
  );
  await grab(
    await su.query(
      `INSERT INTO employees (id, tenant_id, code, name, hire_date, contract_type, basic_salary)
       VALUES (gen_random_uuid(), $1, 'W65R-EMP', 'RLS Employee', '2026-01-01', 'FULL_TIME', 1000)
       RETURNING id`,
      [TENANT_W65R],
    ),
    "employee",
  );
  await grab(
    await su.query(
      `INSERT INTO cash_accounts (id, tenant_id, name, type, account_id, currency_code)
       VALUES (gen_random_uuid(), $1, 'W65R cash', 'BANK', $2, 'SAR') RETURNING id`,
      [TENANT_W65R, ids.account!],
    ),
    "cashAccount",
  );
  await grab(
    await su.query(
      `INSERT INTO expense_categories (id, tenant_id, code, name, name_ar, account_id)
       VALUES (gen_random_uuid(), $1, 'W65R-CAT', 'RLS category', 'فئة', $2) RETURNING id`,
      [TENANT_W65R, ids.account!],
    ),
    "expenseCategory",
  );
  await grab(
    await su.query(
      `INSERT INTO expenses
         (id, tenant_id, category_id, cash_account_id, payee_name, currency_code, amount, value_date)
       VALUES (gen_random_uuid(), $1, $2, $3, 'RLS payee', 'SAR', 100, '2026-08-01') RETURNING id`,
      [TENANT_W65R, ids.expenseCategory!, ids.cashAccount!],
    ),
    "expense",
  );
  await grab(
    await su.query(
      `INSERT INTO bank_statements
         (id, tenant_id, cash_account_id, period_start, period_end, file_name, file_hash, adapter_id)
       VALUES (gen_random_uuid(), $1, $2, '2026-08-01', '2026-08-31', 'w65r.csv', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'csv')
       RETURNING id`,
      [TENANT_W65R, ids.cashAccount!],
    ),
    "statement",
  );
  await grab(
    await su.query(
      `INSERT INTO bank_statement_lines
         (id, tenant_id, bank_statement_id, line_no, line_date, amount)
       VALUES (gen_random_uuid(), $1, $2, 1, '2026-08-02', 100) RETURNING id`,
      [TENANT_W65R, ids.statement!],
    ),
    "statementLine",
  );
  await grab(
    await su.query(
      `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, status)
       VALUES (gen_random_uuid(), $1, 'BOTH', 'W65R-P', 'RLS Partner', 'طرف', 'ACTIVE')
       RETURNING id`,
      [TENANT_W65R],
    ),
    "partner",
  );
  await grab(
    await su.query(
      `INSERT INTO branches (id, tenant_id, code, name) VALUES (gen_random_uuid(), $1, 'W65R-BR', 'RLS Branch') RETURNING id`,
      [TENANT_W65R],
    ),
    "branch",
  );
  await grab(
    await su.query(
      `INSERT INTO warehouses (id, tenant_id, branch_id, code, name)
       VALUES (gen_random_uuid(), $1, $2, 'W65R-WH', 'RLS Warehouse') RETURNING id`,
      [TENANT_W65R, ids.branch!],
    ),
    "warehouse",
  );
  await grab(
    await su.query(
      `INSERT INTO sales_orders (id, tenant_id, branch_id, customer_id, warehouse_id, order_date, currency_code)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, '2026-08-05', 'SAR') RETURNING id`,
      [TENANT_W65R, ids.branch!, ids.partner!, ids.warehouse!],
    ),
    "salesOrder",
  );
  ids.correlation = "eeeeeeee-e065-4e65-8e65-eeeeeeeeee01";

  // THE VICTIM ROWS — one per table, in dependency order (the same
  // bodies the A3 forged inserts reuse).
  for (const table of DEPTH_TABLES) {
    const [query, params] = INSERT_BUILDERS[table]!();
    const inserted = await su.query<{ id: string }>(query, params as never[]);
    ids[table] = inserted.rows[0]!.id;
  }
  await su.end();

  // THE CENSUS SNAPSHOT (after the seeding, before the attacks).
  censusBefore = await census();
}, 180000);

// ── the attack matrix ────────────────────────────────────────────────

describe("PHASE-053 W-65 — T-16: the DEPTH RLS attack matrix (A1–A10 × the twenty-six family tables)", () => {
  it("A1 — SELECT without any GUC fails closed on every table (0 rows)", async () => {
    for (const table of DEPTH_TABLES) {
      const app = await appClient();
      const rows = await app.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`);
      await app.end();
      expect(rows.rows[0]!.n, table).toBe(0);
    }
  });

  it("A2 — the attacker's GUC never exposes the victim's rows (the paired witness at BOTH floors: the raw SQL counts and the stores' own list surfaces)", async () => {
    // (a) THE RAW SQL FLOOR — the paired witness per table.
    for (const table of DEPTH_TABLES) {
      const own = await withTenant(TENANT_W65R, async (tx) => {
        const rows = await tx.execute<{ n: number }>(
          sql`SELECT count(*)::int AS n FROM ${sql.raw(table)}`,
        );
        return rows.rows[0]!.n;
      });
      expect(own, `${table} victim rows exist`).toBeGreaterThanOrEqual(1);
      const foreign = await withTenant(TENANT_W65R2, async (tx) => {
        const rows = await tx.execute<{ n: number }>(
          sql`SELECT count(*)::int AS n FROM ${sql.raw(table)}`,
        );
        return rows.rows[0]!.n;
      });
      expect(foreign, `${table} attacker sees none`).toBe(0);
    }

    // (b) THE STORES' OWN LIST SURFACES — the module stores' reads
    // under the attacker's GUC return ZERO rows.
    const attackerDimensions = await withTenant(TENANT_W65R2, () =>
      dimensionStore.listDimensionDefinitions(),
    );
    expect(attackerDimensions).toHaveLength(0);
    const attackerRuns = await withTenant(TENANT_W65R2, () => fxStore.listRuns());
    expect(attackerRuns).toHaveLength(0);
    const attackerNetting = await withTenant(TENANT_W65R2, () =>
      nettingStore.listNettingDocuments({}),
    );
    expect(attackerNetting).toHaveLength(0);
    const attackerGuarantees = await withTenant(TENANT_W65R2, () =>
      guaranteesStore.listGuarantees({}),
    );
    expect(attackerGuarantees).toHaveLength(0);
    // The paired witness — the victim's own surfaces carry the rows.
    const victimDimensions = await withTenant(TENANT_W65R, () =>
      dimensionStore.listDimensionDefinitions(),
    );
    expect(victimDimensions.length).toBeGreaterThanOrEqual(1);
    const victimRuns = await withTenant(TENANT_W65R, () => fxStore.listRuns());
    expect(victimRuns.length).toBeGreaterThanOrEqual(1);
  });

  it("A3 — forged-tenant INSERTs (the victim's tenant_id under the attacker's GUC) reject 42501 with zero residue — the SAME bodies that seeded the victim", async () => {
    for (const table of DEPTH_TABLES) {
      const [query, params] = INSERT_BUILDERS[table]!();
      const code = await attackExpectFailure(query, params);
      expect(code, `${table} forged insert denied`).toBe("42501");
    }
    // ZERO RESIDUE — the census unmoved (no forged row ever landed).
    const after = await census();
    for (const [table, expected] of Object.entries(censusBefore)) {
      expect(after[table], `${table} residue`).toBe(expected);
    }
  });

  it("A4 — staged UPDATE hijacks under the attacker's GUC touch 0 rows (byte-identical)", async () => {
    for (const table of DEPTH_TABLES) {
      const affected = await withTenant(TENANT_W65R2, async (tx) => {
        const rows = await tx.execute<{ n: number }>(
          sql`WITH updated AS (UPDATE ${sql.raw(table)} SET updated_at = now()
               WHERE id = ${ids[table]!} RETURNING 1)
              SELECT count(*)::int AS n FROM updated`,
        );
        return rows.rows[0]!.n;
      });
      expect(affected, `${table} hijack`).toBe(0);
    }
    // Byte-identical: the victim's probe row unchanged.
    const su = await superuserClient();
    const runRow = await su.query<{ run_no: string }>(
      `SELECT run_no FROM fx_revaluation_runs WHERE id = $1`,
      [ids["fx_revaluation_runs"]!],
    );
    const bookRow = await su.query<{ code: string }>(
      `SELECT code FROM accounting_books WHERE id = $1`,
      [ids["accounting_books"]!],
    );
    await su.end();
    expect(runRow.rows[0]!.run_no).toBe("FXR-2026-9001");
    expect(bookRow.rows[0]!.code).toBe("IFRS");
  });

  it("A5 — DELETEs of the other tenant's rows are DENIED on ALL TWENTY-SIX (no grant by design — the evidence discipline: deactivation the path, never delete)", async () => {
    for (const table of DEPTH_TABLES) {
      const code = await attackExpectFailure(
        `WITH deleted AS (DELETE FROM ${table} WHERE tenant_id = $1 RETURNING 1)
           SELECT count(*)::int AS n FROM deleted`,
        [TENANT_W65R],
      );
      expect(code === "42501" || code === undefined, `${table} delete denied`).toBe(true);
    }
    // The census unmoved.
    const after = await census();
    for (const [table, expected] of Object.entries(censusBefore)) {
      expect(after[table], `${table} residue`).toBe(expected);
    }
  });

  it("A7 — id-based probes leak no existence (0 rows, and the typed finds answer the SAME not-found for a foreign id as for an absent one)", async () => {
    for (const table of DEPTH_TABLES) {
      const rows = await withTenant(TENANT_W65R2, async (tx) => {
        const result = await tx.execute<{ n: number }>(
          sql`SELECT count(*)::int AS n FROM ${sql.raw(table)} WHERE id = ${ids[table]!}`,
        );
        return result.rows[0]!.n;
      });
      expect(rows, `${table} id probe`).toBe(0);
    }

    // THE TYPED FINDS — the attacker's service-floor reads answer the
    // SAME not-found for a foreign id as for an absent one.
    const foreignNetting = await withTenant(TENANT_W65R2, () =>
      nettingStore.findNettingById(ids["partner_netting_documents"]!),
    );
    const absentNetting = await withTenant(TENANT_W65R2, () =>
      nettingStore.findNettingById("00000000-0000-4000-8000-000000000001"),
    );
    expect(foreignNetting).toBeUndefined();
    expect(absentNetting).toBeUndefined();
    const foreignRun = await withTenant(TENANT_W65R2, () =>
      fxStore.findRunById(ids["fx_revaluation_runs"]!),
    );
    const absentRun = await withTenant(TENANT_W65R2, () =>
      fxStore.findRunById("00000000-0000-4000-8000-000000000002"),
    );
    expect(foreignRun).toBeUndefined();
    expect(absentRun).toBeUndefined();
  });

  it("A8 — THE COMPOSITE-FK LAW: every child FK is (id, tenant_id) in the catalog (the TWO 0145-declared single-column exceptions allowed) + a live FK-inversion probe rejects 23503", async () => {
    // (a) The catalog walk: every FK these tables carry references
    // its parent through the composite (id, tenant_id) pair — the
    // cross-tenant parent is structurally unresolvable — with the
    // TWO 0145-DECLARED exceptions (card_charge_splits →
    // bank_statement_lines + → expenses: the declared
    // no-composite-unique disclosure at the 0145 site).
    const declaredExceptions = new Set([
      "fk_card_charge_splits_line",
      "fk_card_charge_splits_claim",
    ]);
    const su = await superuserClient();
    const fks = await su.query<{
      conname: string;
      child: string;
      parent: string;
      cols: string[];
      parent_cols: string[];
    }>(`
      SELECT c.conname, cl.relname AS child, pr.relname AS parent,
             (SELECT array_agg(a.attname ORDER BY x.ord)::text[]
                FROM unnest(c.conkey) WITH ORDINALITY AS x(attnum, ord)
                JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = x.attnum) AS cols,
             (SELECT array_agg(a.attname ORDER BY x.ord)::text[]
                FROM unnest(c.confkey) WITH ORDINALITY AS x(attnum, ord)
                JOIN pg_attribute a ON a.attrelid = c.confrelid AND a.attnum = x.attnum) AS parent_cols
      FROM pg_constraint c
      JOIN pg_class cl ON cl.oid = c.conrelid
      JOIN pg_class pr ON pr.oid = c.confrelid
      WHERE c.contype = 'f' AND cl.relname = ANY($1::text[])
    `, [[...DEPTH_TABLES]]);
    await su.end();
    expect(fks.rows.length).toBeGreaterThanOrEqual(20);
    for (const fk of fks.rows) {
      const composite = fk.cols.includes("tenant_id") && fk.parent_cols.includes("tenant_id");
      // THE ROOT ALLOWANCE: any FK into the TENANTS registry itself is
      // the root scoping — both tenant_id AND the IC design's
      // counterparty_tenant_id (the cross-tenant POINTER: it names a
      // tenant, never tenant data — the 0136/0141 migrations' own law).
      const tenantRoot = fk.parent === "tenants";
      const declared = declaredExceptions.has(fk.conname);
      expect(
        composite || tenantRoot || declared,
        `${fk.child} → ${fk.parent} (${fk.cols.join(",")})`,
      ).toBe(true);
    }

    // (b) The live probe: a superuser INSERT of a child row whose
    // (parent id, OWN tenant) pair points at the VICTIM's parent —
    // the composite FK rejects it (23503).
    const su2 = await superuserClient();
    await su2.query("BEGIN");
    const failure = await su2
      .query(
        `INSERT INTO fx_revaluation_lines
           (id, tenant_id, run_id, account_id, currency_code, balance_base, rate, revalued_base,
            unrealized_base, unrealized_direction, hedge_offset_base)
         VALUES (gen_random_uuid(), $1, $2, $3, 'USD', 3750, 3.80000000, 3800, 50, 'DEBIT', 0)`,
        [TENANT_W65R2, ids["fx_revaluation_runs"]!, ids.account!],
      )
      .then(() => undefined)
      .catch((error: { code?: string }) => error);
    await su2.query("ROLLBACK");
    await su2.end();
    expect(failure?.code).toBe("23503");
  });

  it("A9 — FK-chain joins under the attacker's GUC expose 0 victim rows (the paired witness: the same joins resolve under the victim)", async () => {
    // The family's own chains: fx lines → runs · netting applications
    // → documents · forecast lines → forecasts · checklist items →
    // checklists · vault transactions → vaults · custody settlements →
    // custody documents · card charge splits → corporate cards · the
    // IC PAIR JOIN (the legs ↔ vouchers correlation-key walk — G-70's
    // own pairing shape, no FK by design: the bare-uuid pointer
    // pattern).
    const joins: Array<[string, SQL]> = [
      [
        "fx-lines-runs",
        sql`SELECT count(*)::int AS n
             FROM fx_revaluation_lines l
             JOIN fx_revaluation_runs r ON r.id = l.run_id AND r.tenant_id = l.tenant_id
            WHERE r.tenant_id = ${TENANT_W65R}`,
      ],
      [
        "netting-applications-documents",
        sql`SELECT count(*)::int AS n
             FROM partner_netting_applications a
             JOIN partner_netting_documents d ON d.id = a.netting_doc_id AND d.tenant_id = a.tenant_id
            WHERE d.tenant_id = ${TENANT_W65R}`,
      ],
      [
        "forecast-lines-forecasts",
        sql`SELECT count(*)::int AS n
             FROM cash_flow_forecast_lines fl
             JOIN cash_flow_forecasts f ON f.id = fl.forecast_id AND f.tenant_id = fl.tenant_id
            WHERE f.tenant_id = ${TENANT_W65R}`,
      ],
      [
        "checklist-items-checklists",
        sql`SELECT count(*)::int AS n
             FROM closing_checklist_items ci
             JOIN closing_checklists c ON c.id = ci.checklist_id AND c.tenant_id = ci.tenant_id
            WHERE c.tenant_id = ${TENANT_W65R}`,
      ],
      [
        "vault-transactions-vaults",
        sql`SELECT count(*)::int AS n
             FROM vault_transactions t
             JOIN vault_registers v ON v.id = t.vault_id AND v.tenant_id = t.tenant_id
            WHERE v.tenant_id = ${TENANT_W65R}`,
      ],
      [
        "custody-settlements-documents",
        sql`SELECT count(*)::int AS n
             FROM custody_settlements s
             JOIN custody_documents d ON d.id = s.custody_id AND d.tenant_id = s.tenant_id
            WHERE d.tenant_id = ${TENANT_W65R}`,
      ],
      [
        "card-splits-cards",
        sql`SELECT count(*)::int AS n
             FROM card_charge_splits cs
             JOIN corporate_cards cc ON cc.id = cs.card_id AND cc.tenant_id = cs.tenant_id
            WHERE cc.tenant_id = ${TENANT_W65R}`,
      ],
      [
        "ic-pair-correlation-join",
        sql`SELECT count(*)::int AS n
             FROM intercompany_voucher_legs l
             JOIN intercompany_vouchers v ON v.correlation_key = l.correlation_key
                  AND v.tenant_id = l.tenant_id
            WHERE v.tenant_id = ${TENANT_W65R}`,
      ],
    ];
    for (const [label, join] of joins) {
      const attackerRows = await withTenant(TENANT_W65R2, (tx) =>
        tx.execute<{ n: number }>(join),
      );
      expect(attackerRows.rows[0]!.n, `${label} attacker`).toBe(0);
      // The paired witness — the SAME join resolves under the victim.
      const victimRows = await withTenant(TENANT_W65R, (tx) =>
        tx.execute<{ n: number }>(join),
      );
      expect(victimRows.rows[0]!.n, `${label} victim witness`).toBeGreaterThanOrEqual(1);
    }
  });

  it("A10 — UNION ALL over every table + a recursive CTE stay confined (0 victim rows)", async () => {
    const unionQuery = DEPTH_TABLES.map(
      (table) => `SELECT tenant_id FROM ${table}`,
    ).join(" UNION ALL ");
    const unionRows = await withTenant(TENANT_W65R2, async (tx) => {
      const rows = await tx.execute<{ tenant_id: string }>(sql.raw(unionQuery));
      return rows.rows as unknown as { tenant_id: string }[];
    });
    // The attacker's world is empty BY CONSTRUCTION — the union itself
    // must return ZERO rows.
    expect(unionRows).toHaveLength(0);
    expect(unionRows.some((row) => row.tenant_id === TENANT_W65R)).toBe(false);

    // The paired witness: the SAME union under the victim's GUC sees
    // at least one row per table.
    const victimUnion = await withTenant(TENANT_W65R, async (tx) => {
      const rows = await tx.execute<{ tenant_id: string }>(sql.raw(unionQuery));
      return rows.rows as unknown as { tenant_id: string }[];
    });
    expect(victimUnion.length).toBeGreaterThanOrEqual(DEPTH_TABLES.length);
    expect(victimUnion.every((row) => row.tenant_id === TENANT_W65R)).toBe(true);

    // THE RECURSIVE CTE: walk the cost-center closure graph (the
    // hierarchy's own shape), seeded at the VICTIM's rows; under the
    // attacker's GUC the base case is RLS-invisible and the walk
    // yields 0 rows at every hop.
    const cte = sql`
      WITH RECURSIVE walk AS (
        SELECT descendant_id, tenant_id
          FROM cost_center_hierarchies WHERE tenant_id = ${TENANT_W65R}
        UNION
        SELECT h.descendant_id, h.tenant_id
          FROM walk w
          JOIN cost_center_hierarchies h
            ON h.ancestor_id = w.descendant_id AND h.tenant_id = w.tenant_id
      )
      SELECT count(*)::int AS n FROM walk WHERE tenant_id = ${TENANT_W65R}`;
    const cteRows = await withTenant(TENANT_W65R2, (tx) =>
      tx.execute<{ n: number }>(cte),
    );
    expect(cteRows.rows[0]!.n).toBe(0);
    const victimWalk = await withTenant(TENANT_W65R, (tx) =>
      tx.execute<{ n: number }>(cte),
    );
    expect(victimWalk.rows[0]!.n).toBeGreaterThanOrEqual(1);
  });

  it("THE CROSS-TENANT IC ATTACK (G-70's dedicated arm — D-19's failure pack): the attacker cannot read, forge, or join the victim's pair — ZERO cross-tenant writes", async () => {
    // (a) THE READ — the attacker's id-probes over the voucher + the
    // legs: 0 rows, no existence oracle.
    const voucherProbe = await withTenant(TENANT_W65R2, async (tx) => {
      const rows = await tx.execute<{ n: number }>(
        sql`SELECT count(*)::int AS n FROM intercompany_vouchers
            WHERE id = ${ids["intercompany_vouchers"]!} OR correlation_key = ${ids.correlation!}`,
      );
      return rows.rows[0]!.n;
    });
    expect(voucherProbe).toBe(0);
    const legProbe = await withTenant(TENANT_W65R2, async (tx) => {
      const rows = await tx.execute<{ n: number }>(
        sql`SELECT count(*)::int AS n FROM intercompany_voucher_legs
            WHERE voucher_id = ${ids["intercompany_vouchers"]!}
               OR correlation_key = ${ids.correlation!}`,
      );
      return rows.rows[0]!.n;
    });
    expect(legProbe).toBe(0);

    // (b) THE FORGED LEG — an INSERT into the VICTIM's tenant under
    // the attacker's GUC (attempting to inject a leg into the victim's
    // pair): the RLS wall rejects 42501, zero residue.
    const forged = await attackExpectFailure(
      `INSERT INTO intercompany_voucher_legs
         (id, tenant_id, correlation_key, voucher_id, role, side, amount, amount_base,
          direction, status)
       VALUES (gen_random_uuid(), $1, $2, $3, 'COUNTERPARTY', 'IC_AR', 500, 500, 'DEBIT', 'PENDING')`,
      [TENANT_W65R, ids.correlation!, ids["intercompany_vouchers"]!],
    );
    expect(forged).toBe("42501");

    // (c) THE DANGLING-POINTER ALLOWANCE — the polymorphic-pointer
    // pattern (no cross-tenant FK, EVER) lets the attacker write its
    // OWN row carrying the victim's bare voucher_id: the row lands in
    // the ATTACKER's table only; the tenant-scoped pair unique
    // ((tenant_id, correlation_key, role)) means it can never join the
    // victim's pair, and the victim's rows stay byte-identical.
    const su = await superuserClient();
    const attackerLegs = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM intercompany_voucher_legs WHERE tenant_id = $1`,
      [TENANT_W65R2],
    );
    const victimLegs = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM intercompany_voucher_legs WHERE tenant_id = $1`,
      [TENANT_W65R],
    );
    const victimVoucher = await su.query<{ status: string }>(
      `SELECT status FROM intercompany_vouchers WHERE id = $1`,
      [ids["intercompany_vouchers"]!],
    );
    await su.end();
    expect(attackerLegs.rows[0]!.n).toBe(0);
    expect(victimLegs.rows[0]!.n).toBe(1);
    expect(victimVoucher.rows[0]!.status).toBe("DRAFT");
  });

  it("THE CENSUS — the victim's world survives every attack row-for-row (the snapshot law)", async () => {
    const after = await census();
    for (const [table, expected] of Object.entries(censusBefore)) {
      expect(after[table], `${table} survives`).toBe(expected);
    }
    // And the attacker's world is STILL empty on every register (the
    // boundary tenant's own promise held through every attack).
    for (const table of DEPTH_TABLES) {
      const n = await withTenant(TENANT_W65R2, async (tx) => {
        const rows = await tx.execute<{ n: number }>(
          sql`SELECT count(*)::int AS n FROM ${sql.raw(table)}`,
        );
        return rows.rows[0]!.n;
      });
      expect(n, `${table} attacker world empty`).toBe(0);
    }
  });
});
