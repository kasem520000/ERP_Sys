import { beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { appClient, ensureTestDb, superuserClient } from "../test-db";

/**
 * PHASE-068 (W-329 — T-11, CR-44, dated 2026-12-21) ·
 * `accrual-family-rls.db.spec` — THE CROSS-TENANT SUITE THE CANON CITES
 * (JOURNAL_RULES note 34's closing law + ID_LEDGER's W-329 row + the
 * BR-117…BR-120 evidence cells): the RLS A1–A10 family teeth over the
 * SEVEN 068 tenant-scoped tables (migrations 0267/0268/0269 — the D-02
 * tenant-plane law: ENABLE + FORCE + erp.apply_tenant_policy on every
 * register), ONE ARM PER TABLE — the identity-isolation harness mirrored
 * exactly (the erp_app attacker connection + the `erp.tenant_id` GUC;
 * superuser ONLY for the migration-shaped substrate seeding, never for
 * an attack):
 *
 *   allocation_schedules · allocation_schedule_lines ·
 *   recurring_invoice_templates · recurring_invoice_runs ·
 *   standing_orders · subscription_usage_events · contract_balances
 *
 * THE TENANT PAIR — the DEDICATED W-329 owner/neighbor pair (the
 * depth-rls family-suite discipline): identity-isolation's A2 arm owns
 * the EXACT per-table counts of the shared 1111/2222 pair, so a family
 * suite that commits fixture rows binds its own pair — every row this
 * suite writes lives on tenants no standing suite counts, keeping the
 * DB suite's file order independent.
 *
 * THE ARM (the house law per table — the owning tenant is the OWNER,
 * the neighbor is the NEIGHBOR, BOTH tenants' worlds seeded with the
 * SAME bodies so a refusal is always the isolation law, never a broken
 * fixture — the depth-rls paired-witness discipline):
 *
 * - A1 NO GUC FAILS CLOSED — the app role without a tenant GUC reads 0
 *   of the owner's rows (the policy's own fail-closed default);
 * - A2/A7 NO READ — the neighbor's session reads the owner's plane:
 *   the tenant-scoped count is 0 and the id-probe returns the EMPTY
 *   result (no existence oracle — unknown and foreign ids
 *   indistinguishable);
 * - A3 NO FORGED WRITE — the owner's own body (the owner's tenant_id +
 *   the owner's FK refs, a fresh code so the denial is never the
 *   unique) under the neighbor's GUC rejects 42501 (the RLS WITH CHECK
 *   law) with ZERO residue;
 * - THE COMPOSITE-KEY LAW — the neighbor's OWN-tenant insert carrying
 *   the owner's parent refs (the dangling pointer) rejects 23503: the
 *   cross-tenant parent is structurally unresolvable — every child FK
 *   in the family is the (id, tenant_id) pair, the schema floor itself;
 * - A4/A5 NO CROSS-WRITE — the neighbor's staged UPDATE hijack of the
 *   owner's row touches 0 rows (the TWO append-only fact ledgers —
 *   recurring_invoice_runs + contract_balances, the INSERT+SELECT-only
 *   grants class — deny the UPDATE outright: 42501); the DELETE of the
 *   owner's row is grant-denied 42501 on ALL SEVEN (NO app-role DELETE
 *   anywhere in the family, the D-03 floor);
 * - THE NEIGHBOR'S OWN PLANE GREEN — the same bodies seeded the
 *   neighbor's own rows through the SAME app-role path: the isolation
 *   failures above are the RLS law, never a broken plane (and the
 *   isolation is MUTUAL — the owner's id-probe of the neighbor's row is
 *   the empty result too);
 * - THE WITNESS CENSUS — the owner still reads its own row
 *   byte-identical after every attack.
 *
 * THE TWO EXTENSIONS (the 0267 additive columns on the EXISTING
 * registers — the 0264 assets-additive precedent: NO policy of their
 * own, they ride the registers' standing tenant policies; pinned INSIDE
 * the two natural arms, never extra tests — the canon's 7/7 count):
 * - the recurring_journals auto-reversal columns (reversal_mode +
 *   accrual_kind + the accrual/reversal journal pair links) — the
 *   recurring_invoice_templates arm: the neighbor reads ZERO of the
 *   owner's AT_CLOSE registers while its own stays green;
 * - the invoice-line deferral columns (sales_invoice_lines.is_deferred
 *   + deferral_schedule_id) — the allocation_schedules arm: the
 *   neighbor can neither see the owner's linked line nor point ITS OWN
 *   line at the owner's schedule (the composite FK refuses — THE A4
 *   LINKAGE ARM).
 */

const OWNER = "53533329-3329-4329-8329-535353543331";
const NEIGHBOR = "53533329-3329-4329-8329-535353543332";

/** The SEVEN 068 tenant-scoped tables (the D-02 family) — the arms. */
const ACCRUAL_FAMILY_TABLES = [
  "allocation_schedules",
  "allocation_schedule_lines",
  "recurring_invoice_templates",
  "recurring_invoice_runs",
  "standing_orders",
  "subscription_usage_events",
  "contract_balances",
] as const;

type FamilyTable = (typeof ACCRUAL_FAMILY_TABLES)[number];

/** The append-only pair — INSERT + SELECT only, any UPDATE is
 * grant-denied outright (the actuarial_runs/xbrl_tagged_facts class;
 * the 0268/0269 grants). */
const UPDATE_DENIED = new Set<FamilyTable>(["recurring_invoice_runs", "contract_balances"]);

/** The witness column each table's byte-identity census reads back. */
const WITNESS: Record<FamilyTable, [column: string, value: string]> = {
  allocation_schedules: ["status", "ACTIVE"],
  allocation_schedule_lines: ["status", "PENDING"],
  recurring_invoice_templates: ["status", "ACTIVE"],
  recurring_invoice_runs: ["outcome", "SKIPPED"],
  standing_orders: ["status", "ACTIVE"],
  subscription_usage_events: ["rated_status", "UNRATED"],
  contract_balances: ["balance_kind", "CONTRACT_LIABILITY"],
};

/**
 * Everything one tenant's world needs: the migration-shaped substrate
 * (seeded as superuser, FK-consistent) + the seven family rows + the
 * extension rows (seeded through the SAME app-role path production
 * rides).
 */
interface Fixture {
  debitAccount: string;
  creditAccount: string;
  customer: string;
  uom: string;
  feeItem: string;
  contract: string;
  branch: string;
  invoice: string;
  invoiceLine: string;
  recurringJournal: string;
  [key: string]: string;
}

const fixtures: Record<string, Fixture> = { [OWNER]: {} as Fixture, [NEIGHBOR]: {} as Fixture };

/**
 * The per-table INSERT bodies. ONE body per table, parameterized by the
 * row's tenant + the tenant world it references + the variant:
 * - `seed` — the canonical row (both tenants' own worlds);
 * - `forged` — the A3 attack body: the OWNER's tenant_id + the OWNER's
 *   refs with a fresh code (the denial is the RLS law, never the
 *   unique — the identity fresh-code discipline);
 * - `dangling` — the composite-key attack body: the NEIGHBOR's own
 *   tenant_id carrying the OWNER's parent refs (fresh codes again).
 */
type Variant = "seed" | "forged" | "dangling";

const CODE: Record<Variant, string> = { seed: "1", forged: "A3", dangling: "FK" };
/** The grid period each variant lands at (fresh periods keep the
 * partial uniques clear so the composite-FK refusal is never masked). */
const GRID: Record<Variant, { key: string; start: string; end: string }> = {
  seed: { key: "2026-03", start: "2026-03-01", end: "2026-03-31" },
  forged: { key: "2026-07", start: "2026-07-01", end: "2026-07-31" },
  dangling: { key: "2026-09", start: "2026-09-01", end: "2026-09-30" },
};

const BODIES: Record<
  FamilyTable,
  (variant: Variant, tenant: string, world: Fixture) => [string, unknown[]]
> = {
  allocation_schedules: (v, tenant, world) => [
    `INSERT INTO allocation_schedules
       (id, tenant_id, code, name, name_ar, description, source_doc_type, source_doc_id,
        schedule_kind, rule, amount, start_date, end_date, currency_code,
        debit_account_id, credit_account_id, status)
     VALUES (gen_random_uuid(), $1, $2, 'The cross-tenant arm schedule', 'جدول العزل العابر',
             'the W-329 RLS fixture', 'SERVICE_CONTRACT', $3, 'DEFERRED_REVENUE',
             'RATABLY_OVER_PERIODS', 12000, '2026-01-01', '2026-12-31', 'SAR', $4, $5, 'ACTIVE')
     RETURNING id`,
    [tenant, `AS-RLS-${CODE[v]}`, world.contract, world.debitAccount, world.creditAccount],
  ],
  allocation_schedule_lines: (v, tenant, world) => [
    `INSERT INTO allocation_schedule_lines
       (id, tenant_id, schedule_id, period_key, period_start, period_end, sequence, amount, status)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 1, 1000, 'PENDING')
     RETURNING id`,
    [tenant, world.allocation_schedules, GRID[v].key, GRID[v].start, GRID[v].end],
  ],
  recurring_invoice_templates: (v, tenant, world) => [
    `INSERT INTO recurring_invoice_templates
       (id, tenant_id, code, name, name_ar, customer_id, cycle, start_date, next_run_date,
        lines, currency_code, status)
     VALUES (gen_random_uuid(), $1, $2, 'The cross-tenant arm template', 'قالب العزل العابر',
             $3, 'MONTHLY', '2026-01-01', '2026-04-01', '[]'::jsonb, 'SAR', 'ACTIVE')
     RETURNING id`,
    [tenant, `RIT-RLS-${CODE[v]}`, world.customer],
  ],
  recurring_invoice_runs: (v, tenant, world) => [
    `INSERT INTO recurring_invoice_runs (id, tenant_id, template_id, period_key, outcome)
     VALUES (gen_random_uuid(), $1, $2, $3, 'SKIPPED')
     RETURNING id`,
    [tenant, world.recurring_invoice_templates, GRID[v].key],
  ],
  standing_orders: (v, tenant, world) => [
    `INSERT INTO standing_orders
       (id, tenant_id, standing_no, customer_id, title, title_ar, cycle, valid_from, valid_to,
        next_release_date, max_commitment_amount, released_amount, price_locked, lines,
        currency_code, status)
     VALUES (gen_random_uuid(), $1, $2, $3, 'The cross-tenant arm order', 'أمر العزل العابر',
             'MONTHLY', '2026-01-01', '2026-12-31', '2026-04-01', 50000, 0, true,
             '[]'::jsonb, 'SAR', 'ACTIVE')
     RETURNING id`,
    [tenant, `STO-RLS-${CODE[v]}`, world.customer],
  ],
  // BR-120's own register arm: the metered ingestion act's UNRATED row —
  // NO price ever rides the event (D-07; the register carries no
  // code/period discriminator — every variant's body is byte-identical,
  // the gen_random_uuid id keeps the uniques clear). The dangling body
  // IS the neighbor's ingestion on a foreign contract: the composite FK
  // refuses it (23503) — the schema floor's honest not-found under the
  // typed not-found the service floor answers above it.
  subscription_usage_events: (_v, tenant, world) => [
    `INSERT INTO subscription_usage_events
       (id, tenant_id, contract_id, fee_item_id, occurred_at, quantity, unit, rated_status)
     VALUES (gen_random_uuid(), $1, $2, $3, '2026-03-15T10:00:00Z', 40, 'HOUR', 'UNRATED')
     RETURNING id`,
    [tenant, world.contract, world.feeItem],
  ],
  contract_balances: (v, tenant, world) => [
    `INSERT INTO contract_balances
       (id, tenant_id, code, contract_id, obligation_schedule_id, balance_kind, as_of,
        period_key, recognized_amount, billed_amount, balance_amount, currency_code, computation)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, 'CONTRACT_LIABILITY', '2026-01-31', '2026-01',
             0, 100, 100, 'SAR', '{}'::jsonb)
     RETURNING id`,
    [tenant, `CB-RLS-${CODE[v]}`, world.contract, world.allocation_schedules],
  ],
};

/**
 * The app-role session under a tenant GUC — the erp_app connection
 * exactly as the production request rides it (the identity-isolation
 * discipline: BEGIN → set_config → statements → COMMIT/ROLLBACK, so the
 * GUC can never leak and a refusal is captured, never ambient).
 */
async function asTenant<T>(
  tenant: string,
  fn: (client: Client) => Promise<T>,
  commit = false,
): Promise<T> {
  const client = await appClient();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('erp.tenant_id', $1, true)", [tenant]);
    return await fn(client);
  } finally {
    await client.query(commit ? "COMMIT" : "ROLLBACK").catch(() => undefined);
    await client.end();
  }
}

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  // The dedicated W-329 pair (the depth-rls provision shape): the owner
  // + the cross-tenant boundary neighbor.
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant W329A (the accrual family owner)', 'مستأجر عائلة الاستحقاق أ', 'SAR', 'SA', 'Asia/Riyadh'),
       ($2, 'Tenant W329B (the accrual family neighbor)', 'مستأجر عائلة الاستحقاق ب', 'YER', 'YE', 'Asia/Aden')
     ON CONFLICT (id) DO NOTHING`,
    [OWNER, NEIGHBOR],
  );

  // ── THE MIGRATION-SHAPED SUBSTRATE (superuser — FK targets only,
  //    exactly like identity-isolation seeds its fixture worlds).
  const seedWorld = async (tenant: string, slot: string): Promise<void> => {
    const world = fixtures[tenant]!;
    const grab = async (result: { rows: { id: string }[] }, key: string): Promise<void> => {
      world[key] = result.rows[0]!.id;
    };
    await grab(
      await su.query(
        `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable, status)
         VALUES (gen_random_uuid(), $1, $2, 'RLS arm debit', 'حساب العزل مدين', 'ASSET', true, 'ACTIVE')
         RETURNING id`,
        [tenant, `9692${slot}`],
      ),
      "debitAccount",
    );
    await grab(
      await su.query(
        `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable, status)
         VALUES (gen_random_uuid(), $1, $2, 'RLS arm credit', 'حساب العزل دائن', 'LIABILITY', true, 'ACTIVE')
         RETURNING id`,
        [tenant, `9693${slot}`],
      ),
      "creditAccount",
    );
    await grab(
      await su.query(
        `INSERT INTO uoms (id, tenant_id, code, name, name_ar, is_system)
         VALUES (gen_random_uuid(), $1, 'HOUR', 'Hour', 'ساعة', true) RETURNING id`,
        [tenant],
      ),
      "uom",
    );
    await grab(
      await su.query(
        `INSERT INTO items (id, tenant_id, sku, name, name_ar, kind, uom_id)
         VALUES (gen_random_uuid(), $1, $2, 'RLS arm fee item', 'خدمة القياس', 'SERVICE', $3)
         RETURNING id`,
        [tenant, `RLS-FEE-${slot}`, world.uom],
      ),
      "feeItem",
    );
    await grab(
      await su.query(
        `INSERT INTO partners (id, tenant_id, kind, code, name, name_ar, status)
         VALUES (gen_random_uuid(), $1, 'CUSTOMER', $2, 'RLS arm customer', 'عميل العزل', 'ACTIVE')
         RETURNING id`,
        [tenant, `RLS-CUST-${slot}`],
      ),
      "customer",
    );
    await grab(
      await su.query(
        `INSERT INTO service_contracts (id, tenant_id, partner_id, title, fee_model, start_date,
                                        end_date, monthly_amount, currency_code, status)
         VALUES (gen_random_uuid(), $1, $2, 'The RLS arm contract', 'RETAINER', '2026-01-01',
                 '2026-12-31', 100, 'SAR', 'DRAFT')
         RETURNING id`,
        [tenant, world.customer],
      ),
      "contract",
    );
    await grab(
      await su.query(
        `INSERT INTO branches (id, tenant_id, code, name)
         VALUES (gen_random_uuid(), $1, $2, 'RLS arm branch') RETURNING id`,
        [tenant, `RLS-BR-${slot}`],
      ),
      "branch",
    );
    await grab(
      await su.query(
        `INSERT INTO sales_invoices (id, tenant_id, branch_id, customer_id, kind, invoice_date,
                                     due_date, currency_code, status, total_net, total_tax,
                                     total_gross)
         VALUES (gen_random_uuid(), $1, $2, $3, 'CREDIT', '2026-03-10', '2026-04-09', 'SAR',
                 'DRAFT', 250, 0, 250)
         RETURNING id`,
        [tenant, world.branch, world.customer],
      ),
      "invoice",
    );
    await grab(
      await su.query(
        `INSERT INTO sales_invoice_lines (id, tenant_id, invoice_id, line_no, item_id, qty,
                                          unit_price, net_amount)
         VALUES (gen_random_uuid(), $1, $2, 1, $3, 10, 25, 250) RETURNING id`,
        [tenant, world.invoice, world.feeItem],
      ),
      "invoiceLine",
    );
  };
  await seedWorld(OWNER, "1");
  await seedWorld(NEIGHBOR, "2");
  await su.end();

  // ── THE FAMILY ROWS — BOTH tenants' worlds seeded through the SAME
  //    app-role path as production (the owner's plane green: erp_app +
  //    the tenant GUC, never superuser), in dependency order; plus the
  //    recurring-journals extension rows (the 0267 §3 additive columns'
  //    AT_CLOSE shape, the ck_auto_reversal law's own row).
  const seedFamily = async (tenant: string): Promise<void> => {
    await asTenant(
      tenant,
      async (client) => {
        for (const table of ACCRUAL_FAMILY_TABLES) {
          const [query, params] = BODIES[table]("seed", tenant, fixtures[tenant]!);
          const inserted = await client.query<{ id: string }>(query, params as never[]);
          fixtures[tenant]![table] = inserted.rows[0]!.id;
        }
        const journal = await client.query<{ id: string }>(
          `INSERT INTO recurring_journals (id, tenant_id, name, template, schedule, start_date,
                                          next_run_date, status, reversal_mode, accrual_kind)
           VALUES (gen_random_uuid(), $1, 'The RLS arm accrual',
                   '{"lines": []}'::jsonb, 'MONTHLY', '2026-01-01', '2026-01-31', 'ACTIVE',
                   'AT_CLOSE', 'EXPENSE_ACCRUAL')
           RETURNING id`,
          [tenant],
        );
        fixtures[tenant]!.recurringJournal = journal.rows[0]!.id;
      },
      true,
    );
  };
  await seedFamily(OWNER);
  await seedFamily(NEIGHBOR);

  // The invoice-line deferral extension (0267 §4): the OWNER's line
  // linked to the owner's own schedule through the app-role path.
  await asTenant(
    OWNER,
    async (client) => {
      const linked = await client.query(
        `UPDATE sales_invoice_lines SET is_deferred = true, deferral_schedule_id = $1
          WHERE id = $2 RETURNING id`,
        [fixtures[OWNER]!.allocation_schedules, fixtures[OWNER]!.invoiceLine],
      );
      expect(linked.rowCount).toBe(1);
    },
    true,
  );
}, 180_000);

describe("PHASE-068 W-329 — the accrual family's cross-tenant RLS arms (A1/A2/A3/A4/A5/A7 + the composite-key law, one per 068 table)", () => {
  for (const table of ACCRUAL_FAMILY_TABLES) {
    const [witnessColumn, witnessValue] = WITNESS[table];

    it(`${table} — the neighbor reads nothing, writes nothing cross-tenant, and the owner's row survives byte-identical`, async () => {
      // Captured LAZILY at test time (the describe body runs at
      // collection, before beforeAll seeds the worlds — the depth-rls
      // `ids` map's own discipline).
      const ownRow = fixtures[OWNER]![table]!;
      const neighborRow = fixtures[NEIGHBOR]![table]!;
      // A1 — NO GUC FAILS CLOSED: the app role without a tenant GUC
      // reads 0 of the owner's rows (the policy's fail-closed default).
      const noGuc = await appClient();
      const closed = await noGuc.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM ${table} WHERE tenant_id = $1`,
        [OWNER],
      );
      await noGuc.end();
      expect(closed.rows[0]!.n, `${table} A1 fail-closed`).toBe(0);

      // A2/A7 — NO READ: the neighbor's session sees neither the
      // owner's plane (0 rows tenant-scoped) nor the row itself (the
      // EMPTY id-probe — no existence oracle).
      await asTenant(NEIGHBOR, async (client) => {
        const scoped = await client.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM ${table} WHERE tenant_id = $1`,
          [OWNER],
        );
        expect(scoped.rows[0]!.n, `${table} A2 no tenant rows visible`).toBe(0);
        const probed = await client.query<{ id: string }>(
          `SELECT id FROM ${table} WHERE id = $1`,
          [ownRow],
        );
        expect(probed.rows, `${table} A7 empty id-probe`).toHaveLength(0);
      });

      // A3 — NO FORGED WRITE: the owner's own body (the owner's
      // tenant_id + the owner's FK refs, a fresh code so the denial is
      // never the unique) under the neighbor's GUC rejects 42501 — the
      // RLS WITH CHECK law itself, zero residue.
      const [forgedSql, forgedParams] = BODIES[table]("forged", OWNER, fixtures[OWNER]!);
      const forged = await asTenant(NEIGHBOR, async (client) =>
        client
          .query(forgedSql, forgedParams as never[])
          .then(() => undefined)
          .catch((error: { code?: string }) => error.code),
      );
      expect(forged, `${table} A3 forged insert 42501`).toBe("42501");

      // THE COMPOSITE-KEY LAW: the neighbor's OWN-tenant insert carrying
      // the owner's parent refs (the dangling pointer) rejects 23503 —
      // the cross-tenant parent structurally unresolvable, every child
      // FK in the family the (id, tenant_id) pair.
      const [danglingSql, danglingParams] = BODIES[table]("dangling", NEIGHBOR, fixtures[OWNER]!);
      const dangling = await asTenant(NEIGHBOR, async (client) =>
        client
          .query(danglingSql, danglingParams as never[])
          .then(() => undefined)
          .catch((error: { code?: string }) => error.code),
      );
      expect(dangling, `${table} composite FK 23503`).toBe("23503");

      // A4 — NO CROSS-WRITE (UPDATE): the neighbor's staged hijack of
      // the owner's row. The two append-only ledgers carry no UPDATE
      // grant at all (the grant denial itself proves the row
      // untouchable); every other register's UPDATE matches 0 rows.
      await asTenant(NEIGHBOR, async (client) => {
        if (UPDATE_DENIED.has(table)) {
          await expect(
            client.query(`UPDATE ${table} SET updated_at = now() WHERE id = $1`, [ownRow]),
          ).rejects.toMatchObject({ code: "42501" });
        } else {
          const touched = await client.query(
            `UPDATE ${table} SET updated_at = now() WHERE id = $1`,
            [ownRow],
          );
          expect(touched.rowCount, `${table} A4 zero rows touched`).toBe(0);
        }
      });

      // A5 — NO DELETE: the family carries NO app-role DELETE anywhere
      // (the D-03 floor) — the grant denial is the proof. (Runs in its
      // OWN transaction: a denied statement aborts the surrounding one.)
      await asTenant(NEIGHBOR, async (client) => {
        await expect(client.query(`DELETE FROM ${table} WHERE id = $1`, [ownRow])).rejects.toMatchObject(
          { code: "42501" },
        );
      });

      // THE NEIGHBOR'S OWN PLANE GREEN — the same body seeded the
      // neighbor's own row through the same app-role path: the
      // isolation refusals above are the RLS law, never a broken
      // plane. And the isolation is MUTUAL — the owner's id-probe of
      // the neighbor's row is the empty result too.
      await asTenant(NEIGHBOR, async (client) => {
        const own = await client.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM ${table} WHERE id = $1`,
          [neighborRow],
        );
        expect(own.rows[0]!.n, `${table} neighbor's own plane alive`).toBe(1);
      });
      await asTenant(OWNER, async (client) => {
        const mirror = await client.query<{ id: string }>(
          `SELECT id FROM ${table} WHERE id = $1`,
          [neighborRow],
        );
        expect(mirror.rows, `${table} mutual isolation`).toHaveLength(0);
      });

      // THE WITNESS CENSUS — the owner still reads its own row
      // byte-identical after every attack (zero residue: the forged and
      // dangling bodies never landed, the hijacks never touched).
      await asTenant(OWNER, async (client) => {
        const census = await client.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM ${table} WHERE id = $1 AND ${witnessColumn} = $2`,
          [ownRow, witnessValue],
        );
        expect(census.rows[0]!.n, `${table} the owner's row survives`).toBe(1);
      });

      // ── THE EXTENSION RIDE-ALONG PROBES (inside the natural arms) ──

      if (table === "allocation_schedules") {
        // THE INVOICE-LINE DEFERRAL EXTENSION (0267 §4 — the additive
        // columns on the EXISTING sales_invoice_lines register: no
        // policy of their own, they ride the standing tenant policy):
        // the neighbor cannot even SEE the owner's linked line, and
        // THE A4 LINKAGE ARM — the neighbor's OWN line (its own plane,
        // granted) can never point at the owner's schedule: the
        // composite FK (deferral_schedule_id, tenant_id) refuses
        // (23503), the cross-tenant linkage structurally unresolvable.
        await asTenant(NEIGHBOR, async (client) => {
          const linked = await client.query<{ n: number }>(
            `SELECT count(*)::int AS n FROM sales_invoice_lines WHERE deferral_schedule_id = $1`,
            [ownRow],
          );
          expect(linked.rows[0]!.n, "the owner's linked line invisible").toBe(0);
        });
        const linkage = await asTenant(NEIGHBOR, async (client) =>
          client
            .query(
              `UPDATE sales_invoice_lines SET is_deferred = true, deferral_schedule_id = $1
                WHERE id = $2`,
              [ownRow, fixtures[NEIGHBOR]!.invoiceLine],
            )
            .then(() => undefined)
            .catch((error: { code?: string }) => error.code),
        );
        expect(linkage, "the linkage hijack refuses 23503").toBe("23503");
        // The owner's own linkage still reads green — the extension
        // rides the standing policy, the owner unaffected.
        await asTenant(OWNER, async (client) => {
          const own = await client.query<{ n: number }>(
            `SELECT count(*)::int AS n FROM sales_invoice_lines
              WHERE id = $1 AND is_deferred = true AND deferral_schedule_id = $2`,
            [fixtures[OWNER]!.invoiceLine, ownRow],
          );
          expect(own.rows[0]!.n).toBe(1);
        });
      }

      if (table === "recurring_invoice_templates") {
        // THE RECURRING_JOURNALS AUTO-REVERSAL EXTENSION (0267 §3 — the
        // additive columns on the EXISTING 0010 register: reversal_mode
        // + accrual_kind + the journal pair links ride the standing
        // tenant policy, never a second policy): the neighbor reads
        // ZERO of the owner's AT_CLOSE registers while its own stays
        // green, and the owner's own extension row reads green.
        await asTenant(NEIGHBOR, async (client) => {
          const visible = await client.query<{ n: number }>(
            `SELECT count(*)::int AS n FROM recurring_journals
              WHERE tenant_id = $1 AND reversal_mode = 'AT_CLOSE'`,
            [OWNER],
          );
          expect(visible.rows[0]!.n, "the owner's AT_CLOSE registers invisible").toBe(0);
          const own = await client.query<{ n: number }>(
            `SELECT count(*)::int AS n FROM recurring_journals
              WHERE id = $1 AND reversal_mode = 'AT_CLOSE' AND accrual_kind = 'EXPENSE_ACCRUAL'`,
            [fixtures[NEIGHBOR]!.recurringJournal],
          );
          expect(own.rows[0]!.n, "the neighbor's own AT_CLOSE register alive").toBe(1);
        });
        await asTenant(OWNER, async (client) => {
          const own = await client.query<{ n: number }>(
            `SELECT count(*)::int AS n FROM recurring_journals
              WHERE id = $1 AND reversal_mode = 'AT_CLOSE' AND accrual_kind = 'EXPENSE_ACCRUAL'`,
            [fixtures[OWNER]!.recurringJournal],
          );
          expect(own.rows[0]!.n).toBe(1);
        });
      }
    });
  }
});
