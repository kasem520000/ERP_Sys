import { beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, seedTenants, superuserClient, appClient, TENANT_A, TENANT_B } from "../test-db";

/**
 * PHASE-063 (W-230 — the plan-own foundation wave, 2026-12-14) ·
 * `localization-foundation.db.spec` — THE Gulf & Arabic Differentiators
 * FOUNDATION's structural + isolation + seeds + budgets spec (the W-209
 * ux-foundation precedent's shape; the master plan's §0b honest
 * inventory): the FIVE new registers + the user_ui_preferences calendar
 * EXTENSION + the 0231 data-only grants block, proven at the migrated
 * head (schema_version 231 at W-230; 232 after the 2026-12-15 W-244
 * key-shape correction — migration 0232, the data-only rename of the
 * prayer-hints sub-flag `prayer-hints` → `prayer_hints`: the 0006
 * entitlements key-shape floor admits underscore segments ONLY (the F1
 * law's third instance after `ic_trade`/`bi_feeds`), and the W-244 full
 * DB sweep caught every entitlement-materialization path failing on
 * the hyphen).
 *
 * - L1 the structural floor: every register exists with tenant_id, RLS
 *   ENABLED + FORCE, the tenant policy applied (the A1–A10 family's
 *   registry arm);
 * - L2 the calendar EXTENSION (D-02 — the honest re-bind): the
 *   user_ui_preferences.calendar column with its CHECK domain and the
 *   DEFAULT 'dual' backfill;
 * - L3 the constraint floors: the season kind/window/status values + the
 *   pack-item unique · the murabaha structure/status + the THREE
 *   pairwise-distinct account refs (G-79's own shape) · the contract
 *   amounts/installment bounds/posted pair (the SoD stamps) · the
 *   installment seq/identity/paid pair (total = cost + markup — the
 *   murabaha identity at the SQL floor);
 * - L4 the RLS isolation: cross-tenant reads stay empty + cross-tenant
 *   writes refuse (the A2/A3 arms over the new registers);
 * - L5 the grants shape: the FINANCIAL-RECORD pair (contracts +
 *   installments) deny the app-role DELETE (the A5 arm — a contract is
 *   cancelled, never deleted; the reversals-only spirit); the three
 *   live-config registers carry full CRUD;
 * - L6 the 0231 seeds: the FIVE keys + the drift 472 (now 477 after the 064 W-248 five ai.* keys — every reader extends in the same increment) + the role grants
 *   (owner ALL FIVE · accountant the closing-calendar + SoD-poster pair
 *   · the other templates NONE) + the flags on business+enterprise
 *   (starter none — the F1 law; the prayer-hints sub-flag riding its
 *   parent family's grant, disclosed; the 0232 underscore spelling
 *   pinned below — the W-244 key-shape correction);
 * - L7 the money-decimals floor: every Islamic-finance amount column is
 *   numeric(19,4) (ADR-0009's own law);
 * - L8 the OA-06 EXPLAIN budgets P1–P5: the new hot paths ride their
 *   dedicated indexes (the corpus law — a realistic load + ANALYZE
 *   before every probe).
 */

const LOC_TABLES = [
  "season_packs",
  "season_demand_profiles",
  "islamic_finance_products",
  "islamic_finance_contracts",
  "islamic_finance_installments",
] as const;

/** The probe tenant's fixed ids (the corpus seeds them once). */
const LOC_USER = "64000000-0000-4000-8000-000000000064";
const LOC_USER_2 = "64000000-0000-4000-8000-000000000065";

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su);
  // The probe users (the plain users FK — the contracts' SoD stamps).
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'loc-foundation-a@testerp.local', 'LOC Probe A', 'x', 'ACTIVE'),
            ($2, 'loc-foundation-b@testerp.local', 'LOC Probe B', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [LOC_USER, LOC_USER_2],
  );
  // The murabaha accounts (the products' pairwise-distinct CHECK needs
  // THREE distinct refs; the chart of accounts' five-type floor
  // ASSET/LIABILITY/EQUITY/REVENUE/EXPENSE — the profit account rides
  // REVENUE).
  await su.query(
    `INSERT INTO accounts (id, tenant_id, code, name, name_ar, type, is_postable)
     VALUES
       ('64000900-0000-4000-8000-000000000001', $1, '3901', 'Murabaha Cost', 'تكلفة المرابحة', 'ASSET', false),
       ('64000900-1000-4000-8000-000000000001', $1, '3902', 'Markup Receivable', 'ذمم الربح', 'ASSET', false),
       ('64000900-2000-4000-8000-000000000001', $1, '3903', 'Islamic Finance Profit', 'ربح التمويل الإسلامي', 'REVENUE', false)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A],
  );
  // The item axis (the demand profiles' RESTRICT FK — the 0009 shapes,
  // instantiated exactly like onboarding does on a fresh boot).
  await su.query(
    `INSERT INTO uoms (id, tenant_id, code, name, name_ar, is_system)
     VALUES ('64000901-0000-4000-8000-000000000001', $1, 'PCS', 'Pieces', 'حبة', true)
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A],
  );
  await su.query(
    `INSERT INTO item_categories (id, tenant_id, code, name, name_ar)
     VALUES ('64000902-0000-4000-8000-000000000001', $1, 'LOC-CAT', 'LOC Category', 'فئة الفحص')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A],
  );
  await su.query(
    `INSERT INTO items (id, tenant_id, sku, name, name_ar, kind, uom_id, category_id)
     SELECT ('64000c00-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            $1, 'LOC-ITEM-' || lpad(g::text, 2, '0'), 'LOC Item ' || g, 'صنف ' || g, 'STOCK',
            '64000901-0000-4000-8000-000000000001', '64000902-0000-4000-8000-000000000001'
       FROM generate_series(1, 10) g
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A],
  );
  // The customer axis (the contracts' partners FK).
  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name)
     SELECT ('64000f00-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            $1, 'CUSTOMER', 'LOC-CUST-' || lpad(g::text, 2, '0'), 'LOC Customer ' || g
       FROM generate_series(1, 40) g
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_A],
  );
  await su.end();
});

describe("PHASE-063 W-230 L1 — the structural floor (the A1–A10 registry arm)", () => {
  it("every register exists with tenant_id + RLS ENABLED + FORCE + the tenant policy", async () => {
    const su = await superuserClient();
    for (const table of LOC_TABLES) {
      const cols = await su.query<{ attname: string }>(
        `SELECT attname FROM pg_attribute
          WHERE attrelid = $1::regclass AND attname = 'tenant_id' AND NOT attisdropped`,
        [`"${table}"`],
      );
      expect(cols.rows, `${table} carries tenant_id`).toHaveLength(1);
      const rls = await su.query<{ relrowsecurity: boolean; relforcerowsecurity: boolean }>(
        `SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = $1`,
        [table],
      );
      expect(rls.rows[0]?.relrowsecurity, `${table} RLS enabled`).toBe(true);
      expect(rls.rows[0]?.relforcerowsecurity, `${table} RLS forced`).toBe(true);
      const policy = await su.query<{ policyname: string }>(
        `SELECT policyname FROM pg_policies
          WHERE tablename = $1 AND policyname = 'tenant_isolation'`,
        [table],
      );
      expect(policy.rows, `${table} tenant policy`).toHaveLength(1);
    }
    await su.end();
  });
});

describe("PHASE-063 W-230 L2 — the calendar EXTENSION (D-02, the honest re-bind)", () => {
  it("user_ui_preferences carries the calendar column with its CHECK domain and DEFAULT 'dual'", async () => {
    const su = await superuserClient();
    const col = await su.query<{
      column_name: string;
      data_type: string;
      is_nullable: string;
      column_default: string | null;
    }>(
      `SELECT column_name, data_type, is_nullable, column_default
         FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'user_ui_preferences'
          AND column_name = 'calendar'`,
    );
    expect(col.rows).toHaveLength(1);
    expect(col.rows[0]?.data_type).toBe("text");
    expect(col.rows[0]?.is_nullable).toBe("NO");
    expect(col.rows[0]?.column_default).toBe("'dual'::text");
    // The 062 columns are UNTOUCHED (the additive law).
    const existing = await su.query<{ attname: string }>(
      `SELECT attname FROM pg_attribute
        WHERE attrelid = '"user_ui_preferences"'::regclass
          AND attname IN ('theme', 'numerals', 'density', 'default_landing', 'sidebar_order', 'tour_states')
          AND NOT attisdropped`,
    );
    expect(existing.rows.map((r) => r.attname).sort()).toEqual([
      "default_landing",
      "density",
      "numerals",
      "sidebar_order",
      "theme",
      "tour_states",
    ]);
    await su.end();
  });

  it("the calendar CHECK refuses unknown members; the DEFAULT backfills 'dual'", async () => {
    const su = await superuserClient();
    await su.query(
      `INSERT INTO user_ui_preferences (id, tenant_id, user_id, calendar)
       VALUES ('64000001-0000-4000-8000-000000000064', $1, $2, 'hijri')
       ON CONFLICT (id) DO NOTHING`,
      [TENANT_A, LOC_USER],
    );
    const defaulted = await su.query<{ calendar: string }>(
      `INSERT INTO user_ui_preferences (id, tenant_id, user_id)
       VALUES ('64000001-0000-4000-8000-000000000065', $1, $2)
       ON CONFLICT (id) DO NOTHING RETURNING calendar`,
      [TENANT_A, LOC_USER_2],
    );
    // The default backfills 'dual' (D-02's own letter — the product is
    // Arabic-canonical, the phase's letter is dual-calendar everywhere).
    if (defaulted.rows[0] !== undefined) {
      expect(defaulted.rows[0].calendar).toBe("dual");
    }
    await expect(
      su.query(
        `INSERT INTO user_ui_preferences (id, tenant_id, user_id, calendar)
         VALUES ('64000001-0000-4000-8000-000000000066', $1, $2, 'julian')`,
        [TENANT_A, LOC_USER],
      ),
    ).rejects.toThrow();
    await su.end();
  });
});

describe("PHASE-063 W-230 L3 — the constraint floors", () => {
  it("the season floors: kind/status refuse unknown members; the window order holds; one profile per pack per item", async () => {
    const su = await superuserClient();
    await su.query(
      `INSERT INTO season_packs (id, tenant_id, name, kind, window_start, window_end)
       VALUES ('64000002-0000-4000-8000-000000000064', $1, 'Ramadan probe', 'ramadan', '2027-02-10', '2027-03-11')`,
      [TENANT_A],
    );
    await expect(
      su.query(
        `INSERT INTO season_packs (id, tenant_id, name, kind, window_start, window_end)
         VALUES ('64000002-0000-4000-8000-000000000065', $1, 'bad kind', 'summer', '2027-06-01', '2027-06-30')`,
        [TENANT_A],
      ),
    ).rejects.toThrow();
    await expect(
      su.query(
        `INSERT INTO season_packs (id, tenant_id, name, kind, window_start, window_end)
         VALUES ('64000002-0000-4000-8000-000000000066', $1, 'bad window', 'eid', '2027-05-10', '2027-05-01')`,
        [TENANT_A],
      ),
    ).rejects.toThrow();
    const itemA = await su.query<{ id: string }>(`SELECT id FROM items LIMIT 1`);
    const itemId = itemA.rows[0]?.id ?? TENANT_A;
    await su.query(
      `INSERT INTO season_demand_profiles (id, tenant_id, pack_id, item_id, uplift_pct)
       VALUES ('64000003-0000-4000-8000-000000000064', $1,
               '64000002-0000-4000-8000-000000000064', $2, 40.0)`,
      [TENANT_A, itemId],
    );
    await expect(
      su.query(
        `INSERT INTO season_demand_profiles (id, tenant_id, pack_id, item_id, uplift_pct)
         VALUES ('64000003-0000-4000-8000-000000000065', $1,
                 '64000002-0000-4000-8000-000000000064', $2, 10.0)`,
        [TENANT_A, itemId],
      ),
    ).rejects.toThrow();
    await expect(
      su.query(
        `INSERT INTO season_demand_profiles (id, tenant_id, pack_id, item_id, uplift_pct)
         VALUES ('64000003-0000-4000-8000-000000000066', $1,
                 '64000002-0000-4000-8000-000000000064', $2, -5.0)`,
        [TENANT_A, itemId],
      ),
    ).rejects.toThrow();
    await su.end();
  });

  it("the murabaha floors: the THREE account refs are pairwise distinct (G-79's own shape); the structure/status domains hold", async () => {
    const su = await superuserClient();
    const accounts = await su.query<{ id: string }>(
      `SELECT id FROM accounts WHERE tenant_id = $1 ORDER BY code LIMIT 3`,
      [TENANT_A],
    );
    expect(accounts.rows.length).toBeGreaterThanOrEqual(3);
    const [cost, receivable, profit] = accounts.rows.map((r) => r.id);
    await su.query(
      `INSERT INTO islamic_finance_products (id, tenant_id, code, name, structure,
          cost_account_id, markup_receivable_account_id, profit_account_id)
       VALUES ('64000004-0000-4000-8000-000000000064', $1, 'MUR-PROBE', 'Murabaha probe', 'murabaha', $2, $3, $4)`,
      [TENANT_A, cost, receivable, profit],
    );
    // The SAME account twice → the pairwise-distinct floor refuses.
    await expect(
      su.query(
        `INSERT INTO islamic_finance_products (id, tenant_id, code, name, structure,
            cost_account_id, markup_receivable_account_id, profit_account_id)
         VALUES ('64000004-0000-4000-8000-000000000065', $1, 'MUR-DUP', 'dup', 'murabaha', $2, $2, $3)`,
        [TENANT_A, cost, profit],
      ),
    ).rejects.toThrow();
    await expect(
      su.query(
        `INSERT INTO islamic_finance_products (id, tenant_id, code, name, structure,
            cost_account_id, markup_receivable_account_id, profit_account_id)
         VALUES ('64000004-0000-4000-8000-000000000066', $1, 'MUR-BAD', 'bad', 'riba', $2, $3, $4)`,
        [TENANT_A, cost, receivable, profit],
      ),
    ).rejects.toThrow();
    await su.end();
  });

  it("the contract floors: the amounts ≥ 0 · the installment bounds · the SoD posted pair; the installment identity total = cost + markup", async () => {
    const su = await superuserClient();
    const accounts = await su.query<{ id: string }>(
      `SELECT id FROM accounts WHERE tenant_id = $1 ORDER BY code LIMIT 3`,
      [TENANT_A],
    );
    const [cost, receivable, profit] = accounts.rows.map((r) => r.id);
    await su.query(
      `INSERT INTO islamic_finance_products (id, tenant_id, code, name, structure,
          cost_account_id, markup_receivable_account_id, profit_account_id)
       VALUES ('64000004-1000-4000-8000-000000000064', $1, 'MUR-C1', 'Contract probe', 'murabaha', $2, $3, $4)`,
      [TENANT_A, cost, receivable, profit],
    );
    const partner = await su.query<{ id: string }>(
      `SELECT id FROM partners WHERE tenant_id = $1 LIMIT 1`,
      [TENANT_A],
    );
    await su.query(
      `INSERT INTO islamic_finance_contracts (id, tenant_id, contract_no, customer_id, product_id,
          cost_amount, markup_amount, installment_count, start_date, created_by)
       VALUES ('64000005-0000-4000-8000-000000000064', $1, 'IF-PROBE-1', $2,
               '64000004-1000-4000-8000-000000000064', 100000.0, 5000.0, 12, '2027-01-01', $3)`,
      [TENANT_A, partner.rows[0]?.id ?? TENANT_A, LOC_USER],
    );
    // The SoD pair: posted_at without posted_by refuses (creator ≠ poster —
    // the phase doc's own law, the stamps complete together).
    await expect(
      su.query(
        `UPDATE islamic_finance_contracts SET posted_at = now()
          WHERE id = '64000005-0000-4000-8000-000000000064'`,
      ),
    ).rejects.toThrow();
    await expect(
      su.query(
        `INSERT INTO islamic_finance_contracts (id, tenant_id, contract_no, customer_id, product_id,
            cost_amount, markup_amount, installment_count, start_date)
         VALUES ('64000005-0000-4000-8000-000000000065', $1, 'IF-PROBE-2', $2,
                 '64000004-1000-4000-8000-000000000064', -1.0, 500.0, 12, '2027-01-01')`,
        [TENANT_A, partner.rows[0]?.id ?? TENANT_A],
      ),
    ).rejects.toThrow();
    // The murabaha identity: total = cost + markup at the SQL floor.
    await su.query(
      `INSERT INTO islamic_finance_installments (id, tenant_id, contract_id, seq_no, due_date,
          total_amount, cost_amount, markup_amount)
       VALUES ('64000006-0000-4000-8000-000000000064', $1, '64000005-0000-4000-8000-000000000064',
               1, '2027-02-01', 8750.0, 8333.33, 416.67)`,
      [TENANT_A],
    );
    await expect(
      su.query(
        `INSERT INTO islamic_finance_installments (id, tenant_id, contract_id, seq_no, due_date,
            total_amount, cost_amount, markup_amount)
         VALUES ('64000006-0000-4000-8000-000000000065', $1, '64000005-0000-4000-8000-000000000064',
                 1, '2027-03-01', 9000.0, 8333.33, 416.67)`,
        [TENANT_A],
      ),
    ).rejects.toThrow();
    await expect(
      su.query(
        `INSERT INTO islamic_finance_installments (id, tenant_id, contract_id, seq_no, due_date,
            total_amount, cost_amount, markup_amount, paid_on)
         VALUES ('64000006-0000-4000-8000-000000000066', $1, '64000005-0000-4000-8000-000000000064',
                 2, '2027-03-01', 8750.0, 8333.33, 416.67, '2027-03-02')`,
        [TENANT_A],
      ),
    ).rejects.toThrow();
    await su.end();
  });
});

describe("PHASE-063 W-230 L4 — the RLS isolation (the A2/A3 arms over the new registers)", () => {
  it("a tenant GUC sees only its own rows; a foreign GUC never reads them; no GUC reads nothing", async () => {
    const su = await superuserClient();
    await su.query(
      `INSERT INTO season_packs (id, tenant_id, name, kind, window_start, window_end)
       VALUES ('64000007-0000-4000-8000-000000000064', $1, 'RLS probe A', 'ramadan', '2027-02-10', '2027-03-11')`,
      [TENANT_A],
    );
    await su.end();

    const own = await appClient();
    await own.query("BEGIN");
    await own.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_A]);
    const ownRows = await own.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM season_packs WHERE tenant_id = $1",
      [TENANT_A],
    );
    expect(ownRows.rows[0]?.n).toBeGreaterThan(0);
    await own.query("COMMIT");
    await own.query("BEGIN");
    await own.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_B]);
    const otherRows = await own.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM season_packs WHERE tenant_id = $1",
      [TENANT_A],
    );
    expect(otherRows.rows[0]?.n).toBe(0);
    await own.query("COMMIT");
    await own.end();
    // A2: no GUC → fail closed.
    const fresh = await appClient();
    const noGuc = await fresh.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM season_packs",
    );
    expect(noGuc.rows[0]?.n).toBe(0);
    await fresh.end();
  });

  it("a foreign tenant GUC cannot write another tenant's register rows (A3)", async () => {
    const attacker = await appClient();
    await attacker.query("BEGIN");
    await attacker.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_B]);
    await expect(
      attacker.query(
        `INSERT INTO season_packs (id, tenant_id, name, kind, window_start, window_end)
         VALUES ('64000007-0000-4000-8000-000000000065', $1, 'injected', 'ramadan', '2027-02-10', '2027-03-11')`,
        [TENANT_A],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await attacker.query("ROLLBACK");
    await attacker.end();
  });
});

describe("PHASE-063 W-230 L5 — the grants shape (the A5 arm)", () => {
  it("the FINANCIAL-RECORD pair denies the app-role DELETE; the three live-config registers allow full CRUD", async () => {
    const su = await superuserClient();
    for (const table of LOC_TABLES) {
      const { rows } = await su.query<{ privilege_type: string }>(
        `SELECT privilege_type FROM information_schema.role_table_grants
          WHERE grantee = 'erp_app' AND table_name = $1 AND privilege_type IN ('DELETE', 'INSERT', 'SELECT', 'UPDATE')`,
        [table],
      );
      const privs = rows.map((r) => r.privilege_type).sort();
      if (table === "islamic_finance_contracts" || table === "islamic_finance_installments") {
        expect(privs, `${table} carries no app-role DELETE (the financial-record discipline)`).toEqual([
          "INSERT",
          "SELECT",
          "UPDATE",
        ]);
      } else {
        expect(privs, `${table} carries full CRUD (the live-config plane)`).toEqual([
          "DELETE",
          "INSERT",
          "SELECT",
          "UPDATE",
        ]);
      }
    }
    await su.end();
  });
});

describe("PHASE-063 W-230 L6 — the 0231 seeds (the FIVE keys + the flags)", () => {
  const FIVE_KEYS = [
    "localization.seasons.manage",
    "localization.calendar.manage",
    "localization.islamic-finance.manage",
    "localization.islamic-finance.post",
    "localization.country-packs.manage",
  ];

  it("the FIVE keys exist; the drift count is 477 (the zero-drift floor)", async () => {
    // [dated 2026-12-18 — PHASE-065 W-282: the 0239_growth_grants seed (W-274)
    // landed the six growth keys (the five growth.* family +
    // platform.trust.manage) 477 → 483 — this reader's copy lagged the 065
    // growth waves, the W-189 all-pin-sites law honored at the gates wave.]
    // [dated 2026-12-16 — PHASE-064 W-248: the 0234_ai_grants seed landed the
    // FIVE ai.* keys (ai.copilot.use · ai.ocr.use · ai.suggestions.review ·
    // ai.settings.manage · ai.audit.view) 472 → 477 — every reader of the
    // standing count extends in the SAME increment (the W-134 mirror class
    // honored from the FIRST increment, never a re-learned lag).]
    const su = await superuserClient();
    const { rows } = await su.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM permissions",
    );
    // [dated 2026-12-20 — PHASE-066 W-298: the 0253_ifrs_grants seed (W-286)
    // landed the ELEVEN ifrs.* keys (matrix §3.42) 483 → 494 — this
    // reader's copy lagged the 066 ifrs waves, the W-189 all-pin-sites law
    // honored at the gates wave (the full sweep surfaced what the per-wave
    // touched-family gates could not).]
        // [dated 2026-12-20 — PHASE-067 W-315: the 0265_ifrs_ownership_grants
    // seed (W-302) landed the NINE ifrs-ownership keys (matrix §3.43)
    // 494 → 503 — this reader's copy lagged the 067 waves, the W-189
    // all-pin-sites law honored at the gates wave.]
    // [dated 2026-12-21 — PHASE-068 W-331: the 0270_accrual_recurring_grants
    // seed (W-319) landed the NINE 068 keys (matrix §3.44: the accrual
    // engine, revenue recognition & recurring-commerce family — owner ALL
    // NINE · accountant ALL NINE · sales the FOUR sales.* manage keys ·
    // viewer the TWO read keys) 503 → 512 — this reader's copy lagged the
    // 068 waves, the W-189 all-pin-sites law honored at the gates wave (the
    // full sweep surfaced what the per-wave touched-family gates could
    // not).]
    expect(rows[0]?.n).toBe(512);
    for (const key of FIVE_KEYS) {
      const found = await su.query<{ key: string }>(
        "SELECT key FROM permissions WHERE key = $1",
        [key],
      );
      expect(found.rows, `${key} seeded`).toHaveLength(1);
    }
    await su.end();
  });

  it("the role grants: owner ALL FIVE; accountant the closing-calendar + SoD-poster pair; the other templates NONE", async () => {
    const su = await superuserClient();
    const grants = await su.query<{ role_key: string; n: number }>(
      `SELECT r.key AS role_key, count(*)::int AS n
         FROM role_permissions rp
         JOIN roles r ON r.id = rp.role_id
         JOIN permissions p ON p.key = rp.permission_id
        WHERE r.tenant_id IS NULL AND p.key = ANY($1)
        GROUP BY r.key`,
      [FIVE_KEYS],
    );
    const byRole = new Map(grants.rows.map((row) => [row.role_key, row.n]));
    expect(byRole.get("owner")).toBe(5);
    expect(byRole.get("accountant")).toBe(2);
    expect(byRole.has("sales")).toBe(false);
    expect(byRole.has("purchasing")).toBe(false);
    expect(byRole.has("warehouse")).toBe(false);
    expect(byRole.has("cashier")).toBe(false);
    expect(byRole.has("viewer")).toBe(false);
    await su.end();
  });

  it("the flags on business + enterprise (the FIVE family + the prayer-hints sub-flag); starter at the declared neutral zero (the F1 law)", async () => {
    const su = await superuserClient();
    const { rows } = await su.query<{ key: string; feature_keys: string[] }>(
      "SELECT key, feature_keys FROM plans WHERE key IN ('starter', 'business', 'enterprise')",
    );
    const byPlan = new Map(rows.map((row) => [row.key, row.feature_keys]));
    // The 2026-12-15 W-244 key-shape correction (the F1 underscore law,
    // migration 0232): the sub-flag's spelling is `prayer_hints` — the
    // 0006 entitlements key-shape floor refuses hyphenated segments, and
    // the hyphenated 0231 spelling broke every entitlement
    // materialization (the eight RED chunks of the W-244 sweep). The
    // assertion pins the corrected reality; the hyphen form is asserted
    // ABSENT — never weakened, the rename proven.
    for (const flag of [
      "localization.hijri",
      "localization.hijri.prayer_hints",
      "localization.tafqeet",
      "localization.seasons",
      "localization.islamic_finance",
      "localization.jofotara",
    ]) {
      expect(byPlan.get("starter")).not.toContain(flag);
      expect(byPlan.get("business")).toContain(flag);
      expect(byPlan.get("enterprise")).toContain(flag);
    }
    // The corrected key's own shape law: the underscore form present on
    // business + enterprise, the hyphenated 0231 form GONE from every
    // plan (the migration's rename, asserted — never trusted).
    for (const plan of ["starter", "business", "enterprise"]) {
      expect(byPlan.get(plan)).not.toContain("localization.hijri.prayer-hints");
    }
    await su.end();
  });
});

describe("PHASE-063 W-230 L7 — the money-decimals floor (ADR-0009)", () => {
  it("every Islamic-finance amount column is numeric(19,4)", async () => {
    const su = await superuserClient();
    const probes: Array<[string, string]> = [
      ["islamic_finance_contracts", "cost_amount"],
      ["islamic_finance_contracts", "markup_amount"],
      ["islamic_finance_installments", "total_amount"],
      ["islamic_finance_installments", "cost_amount"],
      ["islamic_finance_installments", "markup_amount"],
    ];
    for (const [table, column] of probes) {
      const { rows } = await su.query<{ data_type: string; numeric_precision: string; numeric_scale: string }>(
        `SELECT data_type, numeric_precision::text, numeric_scale::text
           FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`,
        [table, column],
      );
      expect(rows[0]?.data_type, `${table}.${column} is numeric`).toBe("numeric");
      expect(rows[0]?.numeric_precision, `${table}.${column} precision 19`).toBe("19");
      expect(rows[0]?.numeric_scale, `${table}.${column} scale 4`).toBe("4");
    }
    await su.end();
  });
});

describe("PHASE-063 W-230 L8 — the OA-06 EXPLAIN budgets (the hot paths' own indexes)", () => {
  /**
   * The corpus law (the 050/059/060/062 world-building precedent): the
   * planner prefers seq scans over tiny tables AND over non-selective
   * probes — every register carries a realistic load with SELECTIVITY on
   * the probed axis (distinct packs/contracts/customers among 400) +
   * ANALYZE before the probes.
   */
  beforeAll(async () => {
    const su = await superuserClient();
    // The packs corpus: 400 packs across 4 kinds × 100 windows.
    await su.query(
      `INSERT INTO season_packs (id, tenant_id, name, kind, window_start, window_end)
       SELECT ('640000b0-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              $1, 'Corpus pack ' || g,
              (ARRAY['ramadan','hajj','eid','custom'])[1 + (g % 4)],
              ('2026-01-01'::date + ((g % 100) * 7 || ' days')::interval)::date,
              ('2026-01-08'::date + ((g % 100) * 7 || ' days')::interval)::date
         FROM generate_series(1, 400) g`,
      [TENANT_A],
    );
    // The demand-profile corpus: 400 profiles over 40 packs × 10 items
    // (the 043 reorder join's own source — the OA-06 P2 row; the
    // (pack, item) pairs are DISTINCT by construction: pack = (g-1)%40+1,
    // item = ((g-1)/40)%10+1 — INTEGER division throughout: the first
    // run's floor() resolved to double precision and died at the `%`
    // (dp % int has no operator) — the honest authorship catch, repaired
    // + re-proven in the same increment).
    await su.query(
      `INSERT INTO season_demand_profiles (id, tenant_id, pack_id, item_id, uplift_pct)
       SELECT ('640000c0-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              $1,
              ('640000b0-0000-4000-8000-' || lpad((((g - 1) % 40) + 1)::text, 12, '0'))::uuid,
              ('64000c00-0000-4000-8000-' || lpad((((g - 1) / 40 % 10 + 1))::int::text, 12, '0'))::uuid,
              (g % 100)::numeric
         FROM generate_series(1, 400) g`,
      [TENANT_A],
    );
    // The Islamic-finance corpus: 40 products × 400 contracts over 40
    // customers × 400 installments (the (contract, seq) pairs DISTINCT by
    // construction: contract = (g-1)%40+1, seq = (g-1)/40+1).
    const accounts = await su.query<{ id: string }>(
      `SELECT id FROM accounts WHERE tenant_id = $1 ORDER BY code LIMIT 3`,
      [TENANT_A],
    );
    const [cost, receivable, profit] = accounts.rows.map((r) => r.id);
    // The products corpus: 400 templates with the REALISTIC lifecycle a
    // template register carries — the long retired tail + the handful of
    // ACTIVE offerings (g%20=0 → 20 active, the murabaha∩active board at
    // ~10 rows: a real tenant's live financing templates, never 400 live
    // ones). The probed axis (structure × status) gets the SELECTIVITY
    // the corpus law demands — the first run's flat 40-row all-active
    // corpus let the planner keep its seq scan (the honest catch,
    // repaired + re-proven in the same increment; the assertion itself
    // UNTOUCHED — the board scan must still ride the dedicated index).
    await su.query(
      `INSERT INTO islamic_finance_products (id, tenant_id, code, name, structure,
          cost_account_id, markup_receivable_account_id, profit_account_id, status)
       SELECT ('640000e0-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              $1, 'MUR-CORP-' || g, 'Corpus product ' || g,
              CASE WHEN g % 2 = 0 THEN 'murabaha' ELSE 'tawarruq' END,
              $2, $3, $4,
              CASE WHEN g % 20 = 0 THEN 'active' ELSE 'retired' END
         FROM generate_series(1, 400) g`,
      [TENANT_A, cost, receivable, profit],
    );
    await su.query(
      `INSERT INTO islamic_finance_contracts (id, tenant_id, contract_no, customer_id, product_id,
          cost_amount, markup_amount, installment_count, start_date, status)
       SELECT ('640000f0-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              $1, 'IF-CORP-' || lpad(g::text, 6, '0'),
              ('64000f00-0000-4000-8000-' || lpad(((g - 1) % 40 + 1)::text, 12, '0'))::uuid,
              ('640000e0-0000-4000-8000-' || lpad(((g - 1) % 40 + 1)::text, 12, '0'))::uuid,
              1000.0 + g, 50.0 + g, 12, '2027-01-01',
              CASE WHEN g % 3 = 0 THEN 'completed' WHEN g % 3 = 1 THEN 'active' ELSE 'draft' END
         FROM generate_series(1, 400) g`,
      [TENANT_A],
    );
    await su.query(
      `INSERT INTO islamic_finance_installments (id, tenant_id, contract_id, seq_no, due_date,
          total_amount, cost_amount, markup_amount)
       SELECT ('64000100-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              $1,
              ('640000f0-0000-4000-8000-' || lpad(((g - 1) % 40 + 1)::text, 12, '0'))::uuid,
              ((g - 1) / 40 + 1)::int,
              ('2027-01-01'::date + ((g % 120) || ' days')::interval)::date,
              100.0 + g, 90.0 + g, 10.0
         FROM generate_series(1, 400) g`,
      [TENANT_A],
    );
    await su.query("ANALYZE season_packs");
    await su.query("ANALYZE season_demand_profiles");
    await su.query("ANALYZE islamic_finance_products");
    await su.query("ANALYZE islamic_finance_contracts");
    await su.query("ANALYZE islamic_finance_installments");
    await su.end();
  });

  interface PlanNode {
    "Index Name"?: string;
    Plans?: PlanNode[];
    "Node Type"?: string;
  }
  interface ExplainRow {
    "QUERY PLAN": { Plan: PlanNode }[];
  }

  async function indexesUsed(sqlText: string): Promise<string[]> {
    const su = await superuserClient();
    const rows = await su.query<ExplainRow>(`EXPLAIN (FORMAT JSON) ${sqlText}`);
    await su.end();
    const names: string[] = [];
    const walk = (node: PlanNode | undefined): void => {
      if (node === undefined) return;
      if (node["Index Name"] !== undefined) names.push(node["Index Name"]);
      for (const child of node.Plans ?? []) walk(child);
    };
    walk(rows.rows[0]?.["QUERY PLAN"]?.[0]?.Plan);
    return names;
  }

  it("P1 the seasonal-board scan rides ix_season_packs_tenant_kind_window", async () => {
    const names = await indexesUsed(
      `SELECT * FROM season_packs WHERE tenant_id = '${TENANT_A}' AND kind = 'ramadan'
         AND window_start >= '2026-06-01' ORDER BY window_start DESC LIMIT 50`,
    );
    expect(names).toContain("ix_season_packs_tenant_kind_window");
  });

  it("P2 the 043 reorder join's source rides uq_season_demand_profiles_pack_item", async () => {
    const names = await indexesUsed(
      `SELECT p.*, d.uplift_pct FROM season_demand_profiles d
         JOIN season_packs p ON p.id = d.pack_id AND p.tenant_id = d.tenant_id
        WHERE d.tenant_id = '${TENANT_A}' AND d.pack_id = '640000b0-0000-4000-8000-000000000005'
          AND d.item_id = '64000c00-0000-4000-8000-000000000005'`,
    );
    expect(names.some((n) => n.includes("season_demand_profiles_pack_item"))).toBe(true);
  });

  it("P3 the customer-portfolio scan rides ix_islamic_finance_contracts_tenant_status_customer", async () => {
    const names = await indexesUsed(
      `SELECT * FROM islamic_finance_contracts
        WHERE tenant_id = '${TENANT_A}' AND status = 'active'
          AND customer_id = '64000f00-0000-4000-8000-000000000005' ORDER BY created_at DESC`,
    );
    expect(names).toContain("ix_islamic_finance_contracts_tenant_status_customer");
  });

  it("P4 the schedule scan rides ix_islamic_finance_installments_tenant_contract_due", async () => {
    const names = await indexesUsed(
      `SELECT * FROM islamic_finance_installments
        WHERE tenant_id = '${TENANT_A}' AND contract_id = '640000f0-0000-4000-8000-000000000005'
        ORDER BY due_date`,
    );
    expect(names).toContain("ix_islamic_finance_installments_tenant_contract_due");
  });

  it("P5 the template-board scan rides ix_islamic_finance_products_tenant_structure", async () => {
    const names = await indexesUsed(
      `SELECT * FROM islamic_finance_products
        WHERE tenant_id = '${TENANT_A}' AND structure = 'murabaha' AND status = 'active'`,
    );
    expect(names).toContain("ix_islamic_finance_products_tenant_structure");
  });
});
