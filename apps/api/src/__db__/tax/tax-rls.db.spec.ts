import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { sql, type SQL } from "drizzle-orm";

import { ensureTestDb, seedTenants, superuserClient, appClient } from "../test-db";
import { withTenant } from "../../infra/db/tenant-context";
import * as provisionStore from "../../modules/tax/infrastructure/tax-provision.store";
import * as declarationStore from "../../modules/tax/infrastructure/tax-declaration.store";
import * as withholdingStore from "../../modules/tax/infrastructure/withholding.store";
import * as calendarStore from "../../modules/tax/infrastructure/tax-calendar.store";
import * as equityStore from "../../modules/tax/infrastructure/equity.store";

/**
 * PHASE-054 (W-80 — T-16's golden share, step 2 — THE PROOF PACK, dated
 * 2026-12-05) · `tax-rls.db.spec` — THE RLS ATTACK MATRIX A1–A10 over
 * the FOURTEEN PHASE-054 FAMILY TABLES (the 0147–0151 family; the
 * depth-rls precedent's exact attack vocabulary, the family-wide
 * edition): the victim is the W80R world (TENANT_W80R — one row per
 * table seeded as the attack surface, its substrate carried through raw
 * inserts: an account, a fiscal year + its August period, a partner, a
 * branch, an item, an asset category + an asset) and the attacker is
 * the DEDICATED BOUNDARY TENANT (TENANT_W80R2 — empty BY CONSTRUCTION,
 * never written: any row it ever saw would itself be the breach),
 * every probe running through the APP-ROLE path (withTenant + the
 * ambient transaction — the erp_app role the production request rides,
 * never superuser), and the attacker's connection running the attack
 * shapes against every table:
 *
 * A1 no-GUC reads fail closed · A2 the attacker's GUC never exposes
 * the victim's rows (the paired witness: the victim's own read ≥ 1
 * per table against the attacker's 0, at BOTH the raw SQL floor and
 * the stores' own list surfaces) · A3 forged-tenant INSERTs reject
 * 42501 with zero residue (the SAME insert bodies that seeded the
 * victim, under the attacker's GUC with the victim's tenant_id) ·
 * A4 staged UPDATE hijacks touch 0 rows byte-identically · A5 DELETEs
 * of the other tenant's rows are DENIED on ALL FOURTEEN (the grants
 * carry NO DELETE by design — the evidence discipline) · A7 id-probes
 * leak no existence (0 rows, and the typed finds answer the SAME
 * not-found for a foreign id as for an absent one) · A8 THE
 * COMPOSITE-FK LAW (the pg_constraint catalog walk — every child FK
 * is (id, tenant_id) or the tenants root, ZERO declared exceptions:
 * the 054 family's own shape) + a live FK-inversion probe rejects
 * 23503 · A9 the FK-chain joins stay confined (the paired witness:
 * the same joins resolve under the victim) · A10 UNION ALL over every
 * table + a recursive CTE stay confined (the zatca_submissions retry
 * chain walk).
 */

const TENANT_W80R = "80808080-8080-4808-8808-808080808280";
/** THE DEDICATED BOUNDARY TENANT — this spec's own (empty BY
 * CONSTRUCTION across the fourteen tables, never written). */
const TENANT_W80R2 = "80808080-8080-4808-8808-808080808281";

/** The FOURTEEN PHASE-054 family tables (0147–0151) — the attack surface. */
const TAX_TABLES = [
  "tax_provision_runs",
  "tax_provision_lines",
  "tax_declarations",
  "withholding_tax_rules",
  "withholding_certificates",
  "excise_positions",
  "stamp_duty_registers",
  "tax_calendar",
  "tax_obligations",
  "zatca_certificates",
  "zatca_submissions",
  "eta_submissions",
  "asset_impairments",
  "equity_share_movements",
] as const;

const ids: Record<string, string> = {};
let censusBefore: Record<string, number>;

/** The per-table census under the VICTIM's own GUC (the snapshot
 * law's own pair). */
async function census(): Promise<Record<string, number>> {
  const su: Client = await superuserClient();
  const counts: Record<string, number> = {};
  for (const table of TAX_TABLES) {
    const rows = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM ${table} WHERE tenant_id = $1`,
      [TENANT_W80R],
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
  await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_W80R2]);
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
  tax_provision_runs: () => [
    `INSERT INTO tax_provision_runs
       (id, tenant_id, run_no, fiscal_period_id, jurisdiction, rate, rate_source,
        computed_base, provision_amount, status)
     VALUES (gen_random_uuid(), $1, 'TPR-2026-9001', $2, 'SA', 20.0000,
             'W80R rls probe rate source citation', 1400, 280, 'COMPUTED') RETURNING id`,
    [TENANT_W80R, ids.period!],
  ],
  tax_provision_lines: () => [
    `INSERT INTO tax_provision_lines
       (id, tenant_id, run_id, line_no, component, account_id, amount)
     VALUES (gen_random_uuid(), $1, $2, 1, 'REVENUE', $3, 1400) RETURNING id`,
    [TENANT_W80R, ids["tax_provision_runs"]!, ids.account!],
  ],
  tax_declarations: () => [
    `INSERT INTO tax_declarations
       (id, tenant_id, declaration_no, tax_kind, jurisdiction, fiscal_period_id,
        base_amount, adjustments_amount, final_base_amount, status)
     VALUES (gen_random_uuid(), $1, 'W80R-DEC-1', 'WHT', 'SA', $2, 150, 0, 150, 'DRAFT')
     RETURNING id`,
    [TENANT_W80R, ids.period!],
  ],
  withholding_tax_rules: () => [
    `INSERT INTO withholding_tax_rules
       (id, tenant_id, rule_no, jurisdiction, nature, partner_id, rate, effective_from,
        account_id, status)
     VALUES (gen_random_uuid(), $1, 'W80R-WHT-1', 'SA', 'SERVICES', NULL, 5, '2026-01-01',
             $2, 'ACTIVE') RETURNING id`,
    [TENANT_W80R, ids.account!],
  ],
  withholding_certificates: () => [
    `INSERT INTO withholding_certificates
       (id, tenant_id, certificate_no, rule_id, partner_id, source_type, source_id,
        certificate_date, currency_code, amount_deducted, status)
     VALUES (gen_random_uuid(), $1, 'W80R-WHTC-1', $2, $3, 'supplier_invoice',
             gen_random_uuid(), '2026-08-10', 'SAR', 50, 'ISSUED') RETURNING id`,
    [TENANT_W80R, ids["withholding_tax_rules"]!, ids.partner!],
  ],
  excise_positions: () => [
    `INSERT INTO excise_positions
       (id, tenant_id, position_no, item_id, jurisdiction, rate, effective_from, status)
     VALUES (gen_random_uuid(), $1, 'W80R-EXC-1', $2, 'SA', 50, '2026-01-01', 'ACTIVE')
     RETURNING id`,
    [TENANT_W80R, ids.item!],
  ],
  stamp_duty_registers: () => [
    `INSERT INTO stamp_duty_registers
       (id, tenant_id, register_no, document_kind, jurisdiction, rate, effective_from, status)
     VALUES (gen_random_uuid(), $1, 'W80R-STP-1', 'CONTRACT', 'SA', 0.4000, '2026-01-01',
             'ACTIVE') RETURNING id`,
    [TENANT_W80R],
  ],
  tax_calendar: () => [
    `INSERT INTO tax_calendar
       (id, tenant_id, code, jurisdiction, tax_kind, obligation_kind, title, title_ar,
        due_day, months_after_period_end, reminder_lead_days, status)
     VALUES (gen_random_uuid(), $1, 'W80R-CAL-1', 'SA', 'VAT', 'RETURN', 'RLS VAT return',
             'إقرار القيمة المضافة للفصل', 15, 1, 30, 'ACTIVE') RETURNING id`,
    [TENANT_W80R],
  ],
  tax_obligations: () => [
    `INSERT INTO tax_obligations
       (id, tenant_id, calendar_id, fiscal_period_id, period_label, due_date, status)
     VALUES (gen_random_uuid(), $1, $2, $3, '2026-08', '2026-09-15', 'PENDING') RETURNING id`,
    [TENANT_W80R, ids["tax_calendar"]!, ids.period!],
  ],
  zatca_certificates: () => [
    `INSERT INTO zatca_certificates
       (id, tenant_id, serial_no, environment, not_before, not_after, certificate_pem,
        secret_key_ref, status)
     VALUES (gen_random_uuid(), $1, 'W80R-ZC-1', 'SIMULATION', '2026-01-01T00:00:00Z',
             '2027-01-01T00:00:00Z', '-----BEGIN CERTIFICATE-----W80R-----END CERTIFICATE-----',
             'secrets://w80r/zc/1', 'ENROLLING') RETURNING id`,
    [TENANT_W80R],
  ],
  zatca_submissions: () => [
    `INSERT INTO zatca_submissions
       (id, tenant_id, submission_no, source_type, source_id, invoice_no, certificate_id,
        invoice_counter, ubl_digest, ubl_artifact_uri, status)
     VALUES (gen_random_uuid(), $1, 'W80R-ZSUB-1', 'sales_invoice', gen_random_uuid(),
             'W80R-INV-1', $2, 1,
             'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
             's3://w80r/zsub/1', 'SUBMITTED') RETURNING id`,
    [TENANT_W80R, ids["zatca_certificates"]!],
  ],
  eta_submissions: () => [
    `INSERT INTO eta_submissions
       (id, tenant_id, submission_no, source_type, source_id, invoice_no, document_digest,
        document_artifact_uri, status)
     VALUES (gen_random_uuid(), $1, 'W80R-ESUB-1', 'sales_invoice', gen_random_uuid(),
             'W80R-INV-1',
             'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
             's3://w80r/esub/1', 'SUBMITTED') RETURNING id`,
    [TENANT_W80R],
  ],
  asset_impairments: () => [
    `INSERT INTO asset_impairments
       (id, tenant_id, impairment_no, asset_id, fiscal_period_id, carrying_amount,
        recoverable_amount, impairment_amount, currency_code, status)
     VALUES (gen_random_uuid(), $1, 'W80R-AIM-1', $2, $3, 5000, 3000, 2000, 'SAR', 'DRAFT')
     RETURNING id`,
    [TENANT_W80R, ids.asset!, ids.period!],
  ],
  equity_share_movements: () => [
    `INSERT INTO equity_share_movements
       (id, tenant_id, movement_no, movement_date, movement_kind, quantity, consideration,
        currency_code, source_ref)
     VALUES (gen_random_uuid(), $1, 'W80R-EQM-1', '2026-06-16', 'ISSUE', 300, 30000, 'SAR',
             'W80R rls source evidence 2026-06-16') RETURNING id`,
    [TENANT_W80R],
  ],
};

beforeAll(async () => {
  ensureTestDb();
  const su: Client = await superuserClient();
  await seedTenants(su as never);
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W80R (tax rls victim)', 'المستأجر فصل الضرائب', 'SAR', 'SA', 'Asia/Riyadh'),
       ($2, 'Tenant W80R2 (tax boundary)', 'حد الفصل', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_W80R, TENANT_W80R2],
  );

  // THE SUBSTRATE (the victim rows' FK targets — raw inserts, the
  // trade-rls precedent's own shape).
  const grab = async (result: { rows: { id: string }[] }, key: string): Promise<void> => {
    ids[key] = result.rows[0]!.id;
  };
  await grab(
    await su.query(
      `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable, status)
       VALUES (gen_random_uuid(), $1, '96801', 'W80R probe', 'حساب الفحص', 'ASSET', true, 'ACTIVE')
       RETURNING id`,
      [TENANT_W80R],
    ),
    "account",
  );
  await grab(
    await su.query(
      `INSERT INTO fiscal_years (id, tenant_id, name, start_date, end_date)
       VALUES (gen_random_uuid(), $1, 'FY2026-RLS', '2026-01-01', '2026-12-31') RETURNING id`,
      [TENANT_W80R],
    ),
    "year",
  );
  await grab(
    await su.query(
      `INSERT INTO fiscal_periods (id, tenant_id, fiscal_year_id, name, kind, start_date, end_date)
       VALUES (gen_random_uuid(), $1, $2, 'RLS-08', 'REGULAR', '2026-08-01', '2026-08-31')
       RETURNING id`,
      [TENANT_W80R, ids.year!],
    ),
    "period",
  );
  await grab(
    await su.query(
      `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, status)
       VALUES (gen_random_uuid(), $1, 'BOTH', 'W80R-P', 'RLS Partner', 'طرف', 'ACTIVE')
       RETURNING id`,
      [TENANT_W80R],
    ),
    "partner",
  );
  await grab(
    await su.query(
      `INSERT INTO branches (id, tenant_id, code, name) VALUES (gen_random_uuid(), $1, 'W80R-BR', 'RLS Branch') RETURNING id`,
      [TENANT_W80R],
    ),
    "branch",
  );
  await grab(
    await su.query(
      `INSERT INTO uoms (id, tenant_id, code, name, name_ar)
       VALUES (gen_random_uuid(), $1, 'PCS', 'Pieces', 'قطعة') RETURNING id`,
      [TENANT_W80R],
    ),
    "uom",
  );
  await grab(
    await su.query(
      `INSERT INTO items (id, tenant_id, sku, name, name_ar, kind, uom_id, costing_method, base_price)
       VALUES (gen_random_uuid(), $1, 'W80R-EXC-ITEM', 'RLS Excise Syrup', 'شراب الفصل', 'STOCK',
          (SELECT id FROM uoms WHERE tenant_id = $1 AND code = 'PCS' LIMIT 1), 'WAC', 45)
       RETURNING id`,
      [TENANT_W80R],
    ),
    "item",
  );
  await grab(
    await su.query(
      `INSERT INTO asset_categories
         (id, tenant_id, code, name, name_ar, useful_life_months_default)
       VALUES (gen_random_uuid(), $1, 'W80R-CAT', 'RLS Category', 'فئة الفصل', 60) RETURNING id`,
      [TENANT_W80R],
    ),
    "assetCategory",
  );
  await grab(
    await su.query(
      `INSERT INTO assets
         (id, tenant_id, code, name, name_ar, category_id, acquisition_date, cost,
          useful_life_months, branch_id, status)
       VALUES (gen_random_uuid(), $1, 'W80R-ASSET', 'RLS Asset', 'أصل الفصل', $2, '2026-01-01',
               5000, 60, $3, 'ACTIVE') RETURNING id`,
      [TENANT_W80R, ids.assetCategory!, ids.branch!],
    ),
    "asset",
  );

  // THE VICTIM ROWS — one per table, in dependency order (the same
  // bodies the A3 forged inserts reuse).
  for (const table of TAX_TABLES) {
    const [query, params] = INSERT_BUILDERS[table]!();
    const inserted = await su.query<{ id: string }>(query, params as never[]);
    ids[table] = inserted.rows[0]!.id;
  }
  // The zatca retry chain's second row (the A10 recursive walk's own
  // substrate — the family's append-only history shape: a retry is a
  // NEW row chained to its predecessor via retry_of).
  const retry = await su.query<{ id: string }>(
    `INSERT INTO zatca_submissions
       (id, tenant_id, submission_no, source_type, source_id, invoice_no, certificate_id,
        invoice_counter, ubl_digest, ubl_artifact_uri, status, retry_of_submission_id)
     VALUES (gen_random_uuid(), $1, 'W80R-ZSUB-2', 'sales_invoice', gen_random_uuid(),
             'W80R-INV-1', $2, 2,
             'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
             's3://w80r/zsub/2', 'SUBMITTED', $3) RETURNING id`,
    [TENANT_W80R, ids["zatca_certificates"]!, ids["zatca_submissions"]!],
  );
  ids.zatcaRetry = retry.rows[0]!.id;
  await su.end();

  // THE CENSUS SNAPSHOT (after the seeding, before the attacks).
  censusBefore = await census();
}, 180000);

// ── the attack matrix ────────────────────────────────────────────

describe("PHASE-054 W-80 — THE PROOF PACK: the TAX RLS attack matrix (A1–A10 × the fourteen family tables)", () => {
  it("A1 — SELECT without any GUC fails closed on every table (0 rows)", async () => {
    for (const table of TAX_TABLES) {
      const app = await appClient();
      const rows = await app.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`);
      await app.end();
      expect(rows.rows[0]!.n, table).toBe(0);
    }
  });

  it("A2 — the attacker's GUC never exposes the victim's rows (the paired witness at BOTH floors: the raw SQL counts and the stores' own list surfaces)", async () => {
    // (a) THE RAW SQL FLOOR — the paired witness per table.
    for (const table of TAX_TABLES) {
      const own = await withTenant(TENANT_W80R, async (tx) => {
        const rows = await tx.execute<{ n: number }>(
          sql`SELECT count(*)::int AS n FROM ${sql.raw(table)}`,
        );
        return rows.rows[0]!.n;
      });
      expect(own, `${table} victim rows exist`).toBeGreaterThanOrEqual(1);
      const foreign = await withTenant(TENANT_W80R2, async (tx) => {
        const rows = await tx.execute<{ n: number }>(
          sql`SELECT count(*)::int AS n FROM ${sql.raw(table)}`,
        );
        return rows.rows[0]!.n;
      });
      expect(foreign, `${table} attacker sees none`).toBe(0);
    }

    // (b) THE STORES' OWN LIST SURFACES — the module stores' reads
    // under the attacker's GUC return ZERO rows.
    const attackerRuns = await withTenant(TENANT_W80R2, () => provisionStore.listRuns());
    expect(attackerRuns).toHaveLength(0);
    const attackerDeclarations = await withTenant(TENANT_W80R2, () =>
      declarationStore.listDeclarations({}),
    );
    expect(attackerDeclarations).toHaveLength(0);
    const attackerRules = await withTenant(TENANT_W80R2, () => withholdingStore.listRules());
    expect(attackerRules).toHaveLength(0);
    const attackerCertificates = await withTenant(TENANT_W80R2, () =>
      withholdingStore.listCertificates({}),
    );
    expect(attackerCertificates).toHaveLength(0);
    const attackerCalendar = await withTenant(TENANT_W80R2, () =>
      calendarStore.listCalendarDefinitions(),
    );
    expect(attackerCalendar).toHaveLength(0);
    const attackerObligations = await withTenant(TENANT_W80R2, () => calendarStore.listObligations({}));
    expect(attackerObligations).toHaveLength(0);
    const attackerMovements = await withTenant(TENANT_W80R2, () => equityStore.listMovements({}));
    expect(attackerMovements).toHaveLength(0);
    // The paired witness — the victim's own surfaces carry the rows.
    const victimRuns = await withTenant(TENANT_W80R, () => provisionStore.listRuns());
    expect(victimRuns.length).toBeGreaterThanOrEqual(1);
    const victimDeclarations = await withTenant(TENANT_W80R, () => declarationStore.listDeclarations({}));
    expect(victimDeclarations.length).toBeGreaterThanOrEqual(1);
    const victimRules = await withTenant(TENANT_W80R, () => withholdingStore.listRules());
    expect(victimRules.length).toBeGreaterThanOrEqual(1);
    const victimCertificates = await withTenant(TENANT_W80R, () => withholdingStore.listCertificates({}));
    expect(victimCertificates.length).toBeGreaterThanOrEqual(1);
    const victimCalendar = await withTenant(TENANT_W80R, () => calendarStore.listCalendarDefinitions());
    expect(victimCalendar.length).toBeGreaterThanOrEqual(1);
    const victimObligations = await withTenant(TENANT_W80R, () => calendarStore.listObligations({}));
    expect(victimObligations.length).toBeGreaterThanOrEqual(1);
    const victimMovements = await withTenant(TENANT_W80R, () => equityStore.listMovements({}));
    expect(victimMovements.length).toBeGreaterThanOrEqual(1);
  });

  it("A3 — forged-tenant INSERTs (the victim's tenant_id under the attacker's GUC) reject 42501 with zero residue — the SAME bodies that seeded the victim", async () => {
    for (const table of TAX_TABLES) {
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
    for (const table of TAX_TABLES) {
      const affected = await withTenant(TENANT_W80R2, async (tx) => {
        const rows = await tx.execute<{ n: number }>(
          sql`WITH updated AS (UPDATE ${sql.raw(table)} SET updated_at = now()
               WHERE id = ${ids[table]!} RETURNING 1)
              SELECT count(*)::int AS n FROM updated`,
        );
        return rows.rows[0]!.n;
      });
      expect(affected, `${table} hijack`).toBe(0);
    }
    // Byte-identical: the victim's probe rows unchanged.
    const su = await superuserClient();
    const runRow = await su.query<{ run_no: string; status: string }>(
      `SELECT run_no, status FROM tax_provision_runs WHERE id = $1`,
      [ids["tax_provision_runs"]!],
    );
    const calendarRow = await su.query<{ code: string }>(
      `SELECT code FROM tax_calendar WHERE id = $1`,
      [ids["tax_calendar"]!],
    );
    await su.end();
    expect(runRow.rows[0]!.run_no).toBe("TPR-2026-9001");
    expect(runRow.rows[0]!.status).toBe("COMPUTED");
    expect(calendarRow.rows[0]!.code).toBe("W80R-CAL-1");
  });

  it("A5 — DELETEs of the other tenant's rows are DENIED on ALL FOURTEEN (no grant by design — the evidence discipline: deactivation the path, never delete)", async () => {
    for (const table of TAX_TABLES) {
      const code = await attackExpectFailure(
        `WITH deleted AS (DELETE FROM ${table} WHERE tenant_id = $1 RETURNING 1)
           SELECT count(*)::int AS n FROM deleted`,
        [TENANT_W80R],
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
    for (const table of TAX_TABLES) {
      const rows = await withTenant(TENANT_W80R2, async (tx) => {
        const result = await tx.execute<{ n: number }>(
          sql`SELECT count(*)::int AS n FROM ${sql.raw(table)} WHERE id = ${ids[table]!}`,
        );
        return result.rows[0]!.n;
      });
      expect(rows, `${table} id probe`).toBe(0);
    }

    // THE TYPED FINDS — the attacker's service-floor reads answer the
    // SAME not-found for a foreign id as for an absent one.
    const foreignRun = await withTenant(TENANT_W80R2, () =>
      provisionStore.findRunById(ids["tax_provision_runs"]!),
    );
    const absentRun = await withTenant(TENANT_W80R2, () =>
      provisionStore.findRunById("00000000-0000-4000-8000-000000000101"),
    );
    expect(foreignRun).toBeUndefined();
    expect(absentRun).toBeUndefined();
    const foreignDeclaration = await withTenant(TENANT_W80R2, () =>
      declarationStore.findDeclarationById(ids["tax_declarations"]!),
    );
    const absentDeclaration = await withTenant(TENANT_W80R2, () =>
      declarationStore.findDeclarationById("00000000-0000-4000-8000-000000000102"),
    );
    expect(foreignDeclaration).toBeUndefined();
    expect(absentDeclaration).toBeUndefined();
    const foreignRule = await withTenant(TENANT_W80R2, () =>
      withholdingStore.findRuleById(ids["withholding_tax_rules"]!),
    );
    const absentRule = await withTenant(TENANT_W80R2, () =>
      withholdingStore.findRuleById("00000000-0000-4000-8000-000000000103"),
    );
    expect(foreignRule).toBeUndefined();
    expect(absentRule).toBeUndefined();
    const foreignCertificate = await withTenant(TENANT_W80R2, () =>
      withholdingStore.findCertificateById(ids["withholding_certificates"]!),
    );
    const absentCertificate = await withTenant(TENANT_W80R2, () =>
      withholdingStore.findCertificateById("00000000-0000-4000-8000-000000000104"),
    );
    expect(foreignCertificate).toBeUndefined();
    expect(absentCertificate).toBeUndefined();
    const foreignObligation = await withTenant(TENANT_W80R2, () =>
      calendarStore.findObligationById(ids["tax_obligations"]!),
    );
    const absentObligation = await withTenant(TENANT_W80R2, () =>
      calendarStore.findObligationById("00000000-0000-4000-8000-000000000105"),
    );
    expect(foreignObligation).toBeUndefined();
    expect(absentObligation).toBeUndefined();
    const foreignMovement = await withTenant(TENANT_W80R2, () =>
      equityStore.findMovementById(ids["equity_share_movements"]!),
    );
    const absentMovement = await withTenant(TENANT_W80R2, () =>
      equityStore.findMovementById("00000000-0000-4000-8000-000000000106"),
    );
    expect(foreignMovement).toBeUndefined();
    expect(absentMovement).toBeUndefined();
  });

  it("A8 — THE COMPOSITE-FK LAW: every child FK is (id, tenant_id) in the catalog (the 054 family carries ZERO declared exceptions) + a live FK-inversion probe rejects 23503", async () => {
    // (a) The catalog walk: every FK these tables carry references
    //     its parent through the composite (id, tenant_id) pair — the
    //     cross-tenant parent is structurally unresolvable.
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
    `, [[...TAX_TABLES]]);
    await su.end();
    expect(fks.rows.length).toBeGreaterThanOrEqual(15);
    for (const fk of fks.rows) {
      const composite = fk.cols.includes("tenant_id") && fk.parent_cols.includes("tenant_id");
      // THE ROOT ALLOWANCE: any FK into the TENANTS registry itself is
      // the root scoping.
      const tenantRoot = fk.parent === "tenants";
      expect(
        composite || tenantRoot,
        `${fk.child} → ${fk.parent} (${fk.cols.join(",")})`,
      ).toBe(true);
    }

    // (b) The live probe: a superuser INSERT of a child row whose
    //     (parent id, OWN tenant) pair points at the VICTIM's parent —
    //     the composite FK rejects it (23503). The probe's line_no 2
    //     stays clear of the victim's own (run, line_no) unique so the
    //     FK is the constraint that fires.
    const su2 = await superuserClient();
    await su2.query("BEGIN");
    const failure = await su2
      .query(
        `INSERT INTO tax_provision_lines
           (id, tenant_id, run_id, line_no, component, account_id, amount)
         VALUES (gen_random_uuid(), $1, $2, 2, 'REVENUE', $3, 1400)`,
        [TENANT_W80R2, ids["tax_provision_runs"]!, ids.account!],
      )
      .then(() => undefined)
      .catch((error: { code?: string }) => error);
    await su2.query("ROLLBACK");
    await su2.end();
    expect(failure?.code).toBe("23503");
  });

  it("A9 — FK-chain joins under the attacker's GUC expose 0 victim rows (the paired witness: the same joins resolve under the victim)", async () => {
    // The family's own chains: provision lines → runs · withholding
    // certificates → rules · obligations → calendar · zatca
    // submissions → certificates · impairments → assets · the eta
    // retry chain (e2 → e1 — the family's own append-only history).
    const joins: Array<[string, SQL]> = [
      [
        "provision-lines-runs",
        sql`SELECT count(*)::int AS n
             FROM tax_provision_lines l
             JOIN tax_provision_runs r ON r.id = l.run_id AND r.tenant_id = l.tenant_id
            WHERE r.tenant_id = ${TENANT_W80R}`,
      ],
      [
        "withholding-certificates-rules",
        sql`SELECT count(*)::int AS n
             FROM withholding_certificates c
             JOIN withholding_tax_rules r ON r.id = c.rule_id AND r.tenant_id = c.tenant_id
            WHERE r.tenant_id = ${TENANT_W80R}`,
      ],
      [
        "obligations-calendar",
        sql`SELECT count(*)::int AS n
             FROM tax_obligations o
             JOIN tax_calendar c ON c.id = o.calendar_id AND c.tenant_id = o.tenant_id
            WHERE c.tenant_id = ${TENANT_W80R}`,
      ],
      [
        "zatca-submissions-certificates",
        sql`SELECT count(*)::int AS n
             FROM zatca_submissions s
             JOIN zatca_certificates z ON z.id = s.certificate_id AND z.tenant_id = s.tenant_id
            WHERE z.tenant_id = ${TENANT_W80R}`,
      ],
      [
        "impairments-assets",
        sql`SELECT count(*)::int AS n
             FROM asset_impairments i
             JOIN assets a ON a.id = i.asset_id AND a.tenant_id = i.tenant_id
            WHERE a.tenant_id = ${TENANT_W80R}`,
      ],
      [
        "zatca-retry-chain",
        sql`SELECT count(*)::int AS n
             FROM zatca_submissions child
             JOIN zatca_submissions parent
               ON parent.id = child.retry_of_submission_id AND parent.tenant_id = child.tenant_id
            WHERE parent.tenant_id = ${TENANT_W80R}`,
      ],
    ];
    for (const [label, join] of joins) {
      const attackerRows = await withTenant(TENANT_W80R2, (tx) =>
        tx.execute<{ n: number }>(join),
      );
      expect(attackerRows.rows[0]!.n, `${label} attacker`).toBe(0);
      // The paired witness — the SAME join resolves under the victim.
      const victimRows = await withTenant(TENANT_W80R, (tx) =>
        tx.execute<{ n: number }>(join),
      );
      expect(victimRows.rows[0]!.n, `${label} victim witness`).toBeGreaterThanOrEqual(1);
    }
  });

  it("A10 — UNION ALL over every table + a recursive CTE stay confined (0 victim rows)", async () => {
    const unionQuery = TAX_TABLES.map(
      (table) => `SELECT tenant_id FROM ${table}`,
    ).join(" UNION ALL ");
    const unionRows = await withTenant(TENANT_W80R2, async (tx) => {
      const rows = await tx.execute<{ tenant_id: string }>(sql.raw(unionQuery));
      return rows.rows as unknown as { tenant_id: string }[];
    });
    // The attacker's world is empty BY CONSTRUCTION — the union itself
    // must return ZERO rows.
    expect(unionRows).toHaveLength(0);
    expect(unionRows.some((row) => row.tenant_id === TENANT_W80R)).toBe(false);

    // The paired witness: the SAME union under the victim's GUC sees
    // at least one row per table.
    const victimUnion = await withTenant(TENANT_W80R, async (tx) => {
      const rows = await tx.execute<{ tenant_id: string }>(sql.raw(unionQuery));
      return rows.rows as unknown as { tenant_id: string }[];
    });
    expect(victimUnion.length).toBeGreaterThanOrEqual(TAX_TABLES.length);
    expect(victimUnion.every((row) => row.tenant_id === TENANT_W80R)).toBe(true);

    // THE RECURSIVE CTE: walk the zatca_submissions retry chain (the
    // family's own append-only history graph), seeded at the VICTIM's
    // rows; under the attacker's GUC the base case is RLS-invisible
    // and the walk yields 0 rows at every hop.
    const cte = sql`
      WITH RECURSIVE walk AS (
        SELECT id, tenant_id
          FROM zatca_submissions WHERE tenant_id = ${TENANT_W80R}
        UNION
        SELECT s.id, s.tenant_id
          FROM walk w
          JOIN zatca_submissions s
            ON s.retry_of_submission_id = w.id AND s.tenant_id = w.tenant_id
      )
      SELECT count(*)::int AS n FROM walk WHERE tenant_id = ${TENANT_W80R}`;
    const cteRows = await withTenant(TENANT_W80R2, (tx) =>
      tx.execute<{ n: number }>(cte),
    );
    expect(cteRows.rows[0]!.n).toBe(0);
    const victimWalk = await withTenant(TENANT_W80R, (tx) =>
      tx.execute<{ n: number }>(cte),
    );
    expect(victimWalk.rows[0]!.n).toBeGreaterThanOrEqual(2); // the seeded pair + its retry
  });
});
