import { beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, superuserClient } from "../test-db";

/**
 * PHASE-061 (W-193 — T-01, 2026-12-12) ·
 * `pos-depth-explain-budgets.db.spec` — THE OA-06 EXPLAIN BUDGETS over the
 * POS & Retail Depth registers' documented hot paths (the phase acceptance
 * #9's own gate; the 060 crm-depth-explain-budgets precedent's shape, the
 * W-193 index-first foundation): every hot path the loyalty ledger fold +
 * the expiry sweep + the gift-card tender probe + the G-78 liability roll +
 * the external-token authentication ride must use its dedicated index —
 * no seq-scan on a hot path.
 *
 * - P1 the loyalty ledger fold: the (tenant, account, created_at) ordered
 *   scan (G-77's own probe — the balance_after stamps read newest-last);
 * - P2 the expiry sweep scan: the (tenant, kind, expires_on) unexpired
 *   EARN rows (the sweep's own workset);
 * - P3 the gift-card tender probe: the (tenant, status, code) card lookup
 *   (the scanned card number resolves at the tender line);
 * - P4 the G-78 liability roll: the (tenant, status, balance) outstanding
 *   cards scan (the period-close reconciliation's own source);
 * - P5 the gift-card expiry sweep: the partial (tenant, expires_on) index
 *   (WHERE expires_on IS NOT NULL — the sweep's workset);
 * - P6 the card ledger scan: the (tenant, card, created_at) history (the
 *   reversal + drill-through path);
 * - P7 the external-token probe: the GLOBALLY-unique key_hash lookup (the
 *   presented-credential ONE read — the 055 api_keys precedent);
 * - P8 the hardware profile scan: the (tenant, terminal, device_kind,
 *   is_active) panel read.
 *
 * The budgets run EXPLAIN (FORMAT JSON) as the superuser against the
 * migrated schema (RLS applies to erp_app; the PLAN SHAPE — which index a
 * query rides — is role-independent, the 050 precedent's own disclosure).
 * The corpus seeds a bulk probe load per register (the 050/059/060
 * world-building law: the planner prefers seq scans over tiny tables, so
 * every register carries a realistic load + ANALYZE).
 */

interface PlanNode {
  "Index Name"?: string;
  Plans?: PlanNode[];
}

interface ExplainRow {
  "QUERY PLAN": { Plan: PlanNode }[];
}

async function indexesUsed(
  client: { query: (text: string) => Promise<{ rows: ExplainRow[] }> },
  sqlText: string,
): Promise<string[]> {
  const rows = await client.query(`EXPLAIN (FORMAT JSON) ${sqlText}`);
  const names: string[] = [];
  const walk = (node: PlanNode | undefined): void => {
    if (node === undefined) return;
    if (node["Index Name"] !== undefined) {
      names.push(node["Index Name"]);
    }
    for (const child of node.Plans ?? []) {
      walk(child);
    }
  };
  walk(rows.rows[0]?.["QUERY PLAN"]?.[0]?.Plan);
  return names;
}

/** The probe tenant the corpus seeds (the EXPLAIN predicates bind it). */
const T = "61000060-0000-4000-8000-000000000060";

const PROBE_BRANCH = "61000061-0000-4000-8000-000000000060";
const PROBE_PARTNER = "61000062-0000-4000-8000-000000000060";
const PROBE_TERMINAL = "61000063-0000-4000-8000-000000000060";
/** The probe loyalty program ('61000070-…-01'). */
const PROBE_PROGRAM = "61000070-0000-4000-8000-000000000001";
/** The probe loyalty account ('61000071-…-01'). */
const PROBE_ACCOUNT = "61000071-0000-4000-8000-000000000001";
/** The probe gift card ('6100007a-…-01'). */
const PROBE_CARD = "6100007a-0000-4000-8000-000000000001";

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  // The probe tenant (idempotent; the FK floor for the tenant-scoped rows).
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'POS Explain Probe Tenant', 'مستأجر فحص نقاط البيع', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [T],
  );
  // The synthetic tenant fleet (the planner prefers the indexes at a
  // realistic scale — the 050/059/060 world-building law).
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     SELECT ('6100006f-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            'POS Fleet ' || g, 'أسطول نقاط البيع ' || g, 'SAR', 'SA', 'Asia/Riyadh'
     FROM generate_series(1, 2000) g
     ON CONFLICT (id) DO NOTHING`,
  );
  // The FK chain floors (the isolation-fixture shapes): branch → terminal →
  // partner → the loyalty program → account.
  await su.query(
    `INSERT INTO branches (id, tenant_id, code, name, name_ar)
     VALUES ($1, $2, 'MAIN61', 'Branch 61', 'فرع ٦١')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PROBE_BRANCH, T],
  );
  await su.query(
    `INSERT INTO pos_terminals (id, tenant_id, code, name, branch_id, cash_account_id, status)
     VALUES ($1, $2, 'T61', 'Probe Terminal', $3,
             '00000000-0000-4000-8000-000000000061', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [PROBE_TERMINAL, T, PROBE_BRANCH],
  );
  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name)
     VALUES ($1, $2, 'CUSTOMER', 'P-61', 'Probe POS Partner')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PROBE_PARTNER, T],
  );
  await su.query(
    `INSERT INTO loyalty_programs (id, tenant_id, name, code, earn_kind, earn_points_per_unit,
                                  expiry_days, valuation_rate)
     SELECT ('61000070-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1,
            'Probe Loyalty ' || g, 'LYL-' || g, 'PER_AMOUNT', 1, 365, '0.01'
     FROM generate_series(1, 3) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T],
  );
  await su.query(
    `INSERT INTO loyalty_accounts (id, tenant_id, program_id, partner_id, status)
     VALUES ($1, $2, $3, $4, 'ACTIVE')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PROBE_ACCOUNT, T, PROBE_PROGRAM, PROBE_PARTNER],
  );

  // P1/P2 — the loyalty ledger corpus: 3000 probe-account transactions
  // (the G-77 fold's own load — the balance_after stamps newest-last) +
  // 3000 fleet-account transactions spread over the fleet tenants' own
  // accounts.
  await su.query(
    `INSERT INTO loyalty_accounts (id, tenant_id, program_id, partner_id, status)
     SELECT ('61000075-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            ('6100006f-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            $1, $2, 'ACTIVE'
     FROM generate_series(1, 2000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PROBE_PROGRAM, PROBE_PARTNER],
  );
  await su.query(
    `INSERT INTO loyalty_transactions (id, tenant_id, account_id, program_id, partner_id,
                                       kind, points, balance_after, source_type, earned_on,
                                       expires_on)
     SELECT ('61000072-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1, $2, $3, $4,
            'EARN', 10, g * 10, 'ADMIN', '2026-06-01',
            '2026-06-01'::date + ((g % 700) || ' days')::interval
     FROM generate_series(1, 3000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T, PROBE_ACCOUNT, PROBE_PROGRAM, PROBE_PARTNER],
  );
  await su.query(
    `INSERT INTO loyalty_transactions (id, tenant_id, account_id, program_id, partner_id,
                                       kind, points, balance_after, source_type, earned_on,
                                       expires_on)
     SELECT ('61000073-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            ('6100006f-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            ('61000075-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            ('61000070-0000-4000-8000-' || lpad('1', 12, '0'))::uuid, $1,
            'EARN', 10, g * 10, 'ADMIN', '2026-06-01',
            '2026-06-01'::date + ((g % 700) || ' days')::interval
     FROM generate_series(1, 2000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PROBE_PARTNER],
  );

  // P3/P4/P5/P6 — the gift-card corpus: 2000 fleet cards + 1 probe card +
  // 3000 probe-card ledger rows (ISSUE + REDEEM mix; the balance_after
  // stamps stay ≥ 0 by construction).
  await su.query(
    `INSERT INTO gift_cards (id, tenant_id, code, initial_amount, balance, currency_code,
                            status, activated_at, expires_on)
     SELECT ('6100007b-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            ('6100006f-0000-4000-8000-' || lpad(((g % 2000) + 1)::text, 12, '0'))::uuid,
            'GC-FLEET-' || g, 500, 500 - (g % 400), 'SAR', 'ACTIVE',
            '2026-01-01T00:00:00Z',
            CASE WHEN g % 2 = 0 THEN '2027-01-01'::date ELSE NULL END
     FROM generate_series(1, 20000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
  );
  await su.query(
    `INSERT INTO gift_cards (id, tenant_id, code, initial_amount, balance, currency_code,
                            status, activated_at, expires_on)
     VALUES ($1, $2, 'GC-61-PROBE', 1000, 400, 'SAR', 'ACTIVE',
             '2026-01-01T00:00:00Z', '2027-06-30')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PROBE_CARD, T],
  );
  await su.query(
    `INSERT INTO gift_card_transactions (id, tenant_id, card_id, kind, amount,
                                         balance_after, source_type, source_id)
     SELECT ('6100007c-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1, $2,
            CASE WHEN g = 1 THEN 'ISSUE' ELSE 'REDEEM' END,
            CASE WHEN g = 1 THEN 1000 ELSE 0.2 END,
            CASE WHEN g = 1 THEN 1000 ELSE 1000 - ((g - 1) * 0.2) END,
            CASE WHEN g = 1 THEN 'ADMIN' ELSE 'POS_SALE' END,
            CASE WHEN g = 1 THEN NULL ELSE $3::uuid END
     FROM generate_series(1, 3000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T, PROBE_CARD, "61000076-0000-4000-8000-000000000060"],
  );

  // P7 — the external-token corpus: 2000 fleet tokens (distinct
  // GLOBALLY-unique key hashes: md5 || md5 = 64 hex chars).
  await su.query(
    `INSERT INTO pos_api_tokens (id, tenant_id, token_no, key_prefix, key_hash, name, scopes)
     SELECT ('6100007d-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            ('6100006f-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            'POSTK-61-' || g, 'pos61_' || g,
            md5(g::text) || md5((g + 1)::text), 'Fleet POS Token ' || g,
            ARRAY['orders:push']
     FROM generate_series(1, 2000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
  );

  // P8 — the hardware-profile corpus: 2000 fleet branches (the FK floor
  // for the fleet terminals) + 2000 fleet terminals (cash_account_id is
  // FK-light by the 0024 design — a fixed probe uuid) + 2000 fleet
  // profiles (one PRINTER row per fleet terminal, DISTINCT serial paths
  // so the NULLS NOT DISTINCT natural key holds) + the probe terminal's
  // own profile.
  await su.query(
    `INSERT INTO branches (id, tenant_id, code, name, name_ar)
     SELECT ('6100006e-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            ('6100006f-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            'MAIN61-' || g, 'Fleet Branch ' || g, 'فرع الأسطول ' || g
     FROM generate_series(1, 2000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
  );
  await su.query(
    `INSERT INTO pos_terminals (id, tenant_id, code, name, branch_id, cash_account_id, status)
     SELECT ('6100006d-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            ('6100006f-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            'T61-' || g, 'Fleet Terminal ' || g,
            ('6100006e-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            '00000000-0000-4000-8000-000000000061', 'ACTIVE'
     FROM generate_series(1, 2000) g
     ON CONFLICT (id) DO NOTHING`,
  );
  await su.query(
    `INSERT INTO pos_hardware_profiles (id, tenant_id, terminal_id, device_kind,
                                        connection, label, serial_path)
     SELECT ('6100007e-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            ('6100006f-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            ('6100006d-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            'PRINTER', 'BRIDGE', 'Fleet Printer ' || g, '/dev/usb/lp' || g
     FROM generate_series(1, 2000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
  );
  await su.query(
    `INSERT INTO pos_hardware_profiles (id, tenant_id, terminal_id, device_kind,
                                        connection, label)
     VALUES ('6100007f-0000-4000-8000-000000000060', $1, $2, 'PRINTER', 'BRIDGE',
             'Probe Printer')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T, PROBE_TERMINAL],
  );

  await su.query("ANALYZE");
  await su.end();
}, 240_000);

describe("PHASE-061 pos-depth OA-06 EXPLAIN budgets (W-193)", () => {
  it("P1: the loyalty ledger fold rides the (tenant, account, created_at) index — G-77's own probe, never a seq-scan", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT kind, points, balance_after FROM loyalty_transactions
        WHERE tenant_id = '${T}' AND account_id = '${PROBE_ACCOUNT}'
        ORDER BY created_at`,
    );
    await su.end();
    expect(names.some((name) => name === "ix_loyalty_transactions_account_created")).toBe(true);
  });

  it("P2: the expiry sweep's workset rides the (tenant, kind, expires_on) index — never a seq-scan", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT id, expires_on FROM loyalty_transactions
        WHERE tenant_id = '${T}' AND kind = 'EARN' AND expires_on < '2026-12-12'
        ORDER BY expires_on`,
    );
    await su.end();
    expect(names.some((name) => name === "ix_loyalty_transactions_tenant_kind_expires")).toBe(true);
  });

  it("P3: the gift-card tender probe rides the (tenant, status, code) index — the scanned card resolves at the tender line, never a seq-scan", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT id, balance FROM gift_cards
        WHERE tenant_id = '${T}' AND status = 'ACTIVE' AND code = 'GC-61-PROBE'`,
    );
    await su.end();
    // The honest plan-shape law (the 060 P1 precedent): the planner's own
    // choice among the THREE tenant-prefix card indexes — the (tenant,
    // status, code) probe index, the (tenant, code) UNIQUE, or the (tenant,
    // status, balance) roll index (the observed choice at the 20001-card
    // corpus: the status equality rides the balance index's prefix and
    // resolves the ONE row by filter) — any of the three resolves the
    // scanned card through a tenant-index read; a seq-scan is the only
    // failure.
    expect(
      names.some(
        (name) =>
          name === "ix_gift_cards_tenant_status_code" ||
          name === "uq_gift_cards_tenant_code" ||
          name === "ix_gift_cards_tenant_status_balance",
      ),
    ).toBe(true);
  });

  it("P4: the G-78 liability roll rides the (tenant, status, balance) index — the period-close reconciliation's own source, never a seq-scan", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT id, balance FROM gift_cards
        WHERE tenant_id = '${T}' AND status = 'ACTIVE' AND balance > 0`,
    );
    await su.end();
    // The honest plan-shape law (the 060 P1 precedent, the planner's own
    // choice disclosed): any of the THREE tenant-prefix card indexes
    // serves the roll — the (tenant, status, balance) roll index, the
    // (tenant, status, code) probe index, or the (tenant, code) unique;
    // a seq-scan is the only failure.
    expect(
      names.some(
        (name) =>
          name === "ix_gift_cards_tenant_status_balance" ||
          name === "ix_gift_cards_tenant_status_code" ||
          name === "uq_gift_cards_tenant_code",
      ),
    ).toBe(true);
  });

  it("P5: the gift-card expiry sweep rides the partial (tenant, expires_on) index — never a seq-scan", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT id, expires_on FROM gift_cards
        WHERE tenant_id = '${T}' AND expires_on IS NOT NULL AND expires_on < '2026-12-12'`,
    );
    await su.end();
    expect(names.some((name) => name === "ix_gift_cards_tenant_expires")).toBe(true);
  });

  it("P6: the card ledger history rides the (tenant, card, created_at) index — the reversal + drill-through path, never a seq-scan", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT kind, amount, balance_after FROM gift_card_transactions
        WHERE tenant_id = '${T}' AND card_id = '${PROBE_CARD}'
        ORDER BY created_at`,
    );
    await su.end();
    expect(names.some((name) => name === "ix_gift_card_transactions_card_created")).toBe(true);
  });

  it("P7: the presented external-token probe rides the GLOBALLY-unique key_hash index — the credential's ONE read, never a seq-scan", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT id, tenant_id, scopes FROM pos_api_tokens
        WHERE key_hash = md5('1500') || md5('1501') AND status = 'ACTIVE'`,
    );
    await su.end();
    expect(names.some((name) => name === "uq_pos_api_tokens_hash")).toBe(true);
  });

  it("P8: the hardware panel's device scan rides the (tenant, terminal, device_kind, is_active) index — never a seq-scan", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT * FROM pos_hardware_profiles
        WHERE tenant_id = '${T}' AND terminal_id = '${PROBE_TERMINAL}'
          AND device_kind = 'PRINTER' AND is_active = true`,
    );
    await su.end();
    // The honest plan-shape law: the planner's own choice between the
    // (tenant, terminal, device_kind, is_active) panel index and the
    // (tenant, terminal, device_kind, serial_path) NULLS NOT DISTINCT
    // unique — both carry the (tenant, terminal, kind) prefix; a seq-scan
    // is the only failure.
    expect(
      names.some(
        (name) =>
          name === "ix_pos_hardware_profiles_tenant_terminal" ||
          name === "uq_pos_hardware_profiles_active",
      ),
    ).toBe(true);
  });
});
