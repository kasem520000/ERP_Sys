import { beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, superuserClient } from "../test-db";

/**
 * PHASE-060 (W-174 — T-01, 2026-12-12) ·
 * `crm-depth-explain-budgets.db.spec` — THE OA-06 EXPLAIN BUDGETS over the
 * Sales & CRM Depth registers' documented hot paths (the phase acceptance
 * #9's own gate; the 059 ops-explain-budgets precedent's shape, the
 * W-174 index-first foundation): every hot path the pipeline board + the
 * price resolution + the campaign ROI + the target boards + the rebate
 * console + the portal login ride must use its dedicated index — no
 * seq-scan on a hot path.
 *
 * - P1 the stage ladder read: the board's (tenant, is_active, position)
 *   ordered scan;
 * - P2 the pipeline aggregation: the board's (tenant, stage) scan (INV-043's
 *   own derivation source);
 * - P3 THE RESOLUTION HOT PATH: the (tenant, item, validity window)
 *   agreement probe (the precedence engine's layer-1 lookup);
 * - P4 the formula rules scan: the (tenant, list, position) evaluation
 *   order;
 * - P5 the channel registry lookup: the (tenant, code) unique probe;
 * - P6 the campaign ROI reads: the (tenant, campaign) members + costs
 *   scans;
 * - P7 the target board: the (tenant, period) axis scan;
 * - P8 the territory resolution: the (tenant, partner) assignment probe
 *   (the newest active window — D-06);
 * - P9 the rebate accrual sweep: the (tenant, agreement, period) history
 *   (G-75's own reconciliation source);
 * - P10 the drop-ship lane: the (tenant, status) fulfillment scan;
 * - P11 the forecast period lookup: the (tenant, period) snapshot read;
 * - P12 the portal token lookup: the GLOBALLY-unique token_hash probe
 *   (the scoped-session plane's ONE read);
 * - P13 the credit history scan: the (tenant, partner, computed_at DESC)
 *   newest-first read (D-15).
 *
 * The budgets run EXPLAIN (FORMAT JSON) as the superuser against the
 * migrated schema (RLS applies to erp_app; the PLAN SHAPE — which index a
 * query rides — is role-independent, the 050 precedent's own disclosure).
 * The corpus seeds a bulk probe load per register (the 050/059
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
const T = "60000060-0000-4000-8000-000000000060";

const PROBE_UOM = "60000061-0000-4000-8000-000000000060";
const PROBE_CATEGORY = "60000062-0000-4000-8000-000000000060";
const PROBE_BRANCH = "60000063-0000-4000-8000-000000000060";
const PROBE_WAREHOUSE = "60000064-0000-4000-8000-000000000060";
const PROBE_PARTNER = "60000065-0000-4000-8000-000000000060";
const PROBE_ITEM = "60000066-0000-4000-8000-000000000060";
const PROBE_LIST = "60000067-0000-4000-8000-000000000060";
const PROBE_ORDER = "60000068-0000-4000-8000-000000000060";
/** The probe ladder's FIRST stage ('60000072-…-01' — the P2 probe binds it). */
const PROBE_STAGE = "60000072-0000-4000-8000-000000000001";
const PROBE_CAMPAIGN = "6000006a-0000-4000-8000-000000000060";
/** The probe rebate agreement ('6000007e-…-01' — the P9 probe binds it). */
const PROBE_AGREEMENT = "6000007e-0000-4000-8000-000000000001";
const PROBE_TERRITORY = "6000006c-0000-4000-8000-000000000060";

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  // The probe tenant (idempotent; the FK floor for the tenant-scoped rows).
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'CRM Explain Probe Tenant', 'مستأجر فحص العمق', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [T],
  );
  // The synthetic tenant fleet (the planner prefers the indexes at a
  // realistic scale — the 050/059 world-building law).
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     SELECT ('60000070-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            'CRM Fleet ' || g, 'أسطول العمق ' || g, 'SAR', 'SA', 'Asia/Riyadh'
     FROM generate_series(1, 2000) g
     ON CONFLICT (id) DO NOTHING`,
  );
  // The FK chain floors (the isolation-fixture shapes): uom → category →
  // branch/warehouse → partner/item → list/order.
  await su.query(
    `INSERT INTO uoms (id, tenant_id, code, name, name_ar, is_system)
     VALUES ($1, $2, 'EA60', 'Each', 'وحدة', false)
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PROBE_UOM, T],
  );
  await su.query(
    `INSERT INTO item_categories (id, tenant_id, code, name, name_ar)
     VALUES ($1, $2, 'CAT60', 'Category 60', 'فئة ٦٠')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PROBE_CATEGORY, T],
  );
  await su.query(
    `INSERT INTO branches (id, tenant_id, code, name, name_ar)
     VALUES ($1, $2, 'MAIN60', 'Branch 60', 'فرع ٦٠')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PROBE_BRANCH, T],
  );
  await su.query(
    `INSERT INTO warehouses (id, tenant_id, branch_id, code, name)
     VALUES ($1, $2, $3, 'WH60', 'Warehouse 60')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PROBE_WAREHOUSE, T, PROBE_BRANCH],
  );
  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name)
     VALUES ($1, $2, 'CUSTOMER', 'P-60', 'Probe Partner')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PROBE_PARTNER, T],
  );
  await su.query(
    `INSERT INTO items (id, tenant_id, sku, name, kind, uom_id, category_id)
     VALUES ($1, $2, 'SKU-60', 'Probe Item', 'STOCK', $3, $4)
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PROBE_ITEM, T, PROBE_UOM, PROBE_CATEGORY],
  );
  await su.query(
    `INSERT INTO price_lists (id, tenant_id, name, kind, currency_code)
     VALUES ($1, $2, 'Probe List', 'SALE', 'SAR')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PROBE_LIST, T],
  );
  await su.query(
    `INSERT INTO sales_orders (id, tenant_id, branch_id, customer_id, warehouse_id,
                               order_date, currency_code, status, total_net, total_tax, total_gross)
     VALUES ($1, $2, $3, $4, $5, '2026-12-01', 'SAR', 'DRAFT', 0, 0, 0)
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PROBE_ORDER, T, PROBE_BRANCH, PROBE_PARTNER, PROBE_WAREHOUSE],
  );

  // P1/P2 — the stage ladder + the opportunity corpus: 2000 fleet stages
  // (one per fleet tenant — the (tenant, position) unique holds) + the
  // probe ladder's eight + 3000 probe opportunities spread over the eight
  // probe stages + 3000 fleet opportunities on their own tenant's stage.
  await su.query(
    `INSERT INTO sales_pipeline_stages (id, tenant_id, name, position, kind, probability_default)
     SELECT ('60000071-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            ('60000070-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            'Fleet Stage ' || g, 1, 'OPEN', 10
     FROM generate_series(1, 2000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
  );
  await su.query(
    `INSERT INTO sales_pipeline_stages (id, tenant_id, name, position, kind, probability_default)
     SELECT ('60000072-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1,
            'Probe Stage ' || g, g,
            CASE WHEN g = 8 THEN 'LOST' WHEN g = 7 THEN 'WON' ELSE 'OPEN' END,
            CASE WHEN g = 7 THEN 100 WHEN g = 8 THEN 0 ELSE g * 10 END
     FROM generate_series(1, 8) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T],
  );
  await su.query(
    `INSERT INTO opportunities (id, tenant_id, title, stage_id, value, currency_code)
     SELECT ('60000073-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1,
            'Probe Opportunity ' || g,
            ('60000072-0000-4000-8000-' || lpad(((g % 8) + 1)::text, 12, '0'))::uuid,
            1000 + g, 'SAR'
     FROM generate_series(1, 3000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T],
  );
  await su.query(
    `INSERT INTO opportunities (id, tenant_id, title, stage_id, value, currency_code)
     SELECT ('60000074-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            ('60000070-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            'Fleet Opportunity ' || g,
            ('60000071-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            500 + g, 'SAR'
     FROM generate_series(1, 2000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
  );

  // P3 — the price-agreement corpus: 30 bulk items (the probe item +
  // 29 more — the same uom/category floors) + 3000 agreements SPREAD
  // across them (100 per item; the item probe stays selective — the
  // 050/059 selectivity law: a probe matching the WHOLE table is a
  // seq-scan by the planner's own honesty).
  await su.query(
    `INSERT INTO items (id, tenant_id, sku, name, kind, uom_id, category_id)
     SELECT ('60000085-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1,
            'SKU-60-' || lpad(g::text, 3, '0'), 'Bulk Item ' || g, 'STOCK', $2, $3
     FROM generate_series(1, 29) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T, PROBE_UOM, PROBE_CATEGORY],
  );
  await su.query(
    `INSERT INTO price_agreements (id, tenant_id, agreement_no, partner_id, item_id,
                                   unit_price, currency_code, valid_from, valid_to, priority)
     SELECT ('60000075-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1,
            'PA-60-' || lpad(g::text, 6, '0'), $2,
            CASE WHEN g <= 100 THEN $3
                 ELSE ('60000085-0000-4000-8000-' || lpad(((g - 101) / 100 + 1)::text, 12, '0'))::uuid
            END,
            5 + (g % 90), 'SAR', '2026-01-01', '2026-12-31', g
     FROM generate_series(1, 3000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T, PROBE_PARTNER, PROBE_ITEM],
  );

  // P4 — the formula-rule corpus: 20 bulk lists (the probe list + 19
  // more) with 100 rules each (the list probe stays selective).
  await su.query(
    `INSERT INTO price_lists (id, tenant_id, name, kind, currency_code)
     SELECT ('60000086-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1,
            'Bulk List ' || g, 'SALE', 'SAR'
     FROM generate_series(1, 19) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T],
  );
  await su.query(
    `INSERT INTO price_list_rules (id, tenant_id, price_list_id, rule_kind,
                                   margin_percent, position)
     SELECT ('60000076-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1,
            CASE WHEN g <= 100 THEN $2
                 ELSE ('60000086-0000-4000-8000-' || lpad(((g - 101) / 100 + 1)::text, 12, '0'))::uuid
            END,
            'COST_PLUS_MARGIN', 10 + (g % 30), g
     FROM generate_series(1, 2000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T, PROBE_LIST],
  );

  // P5 — the channel corpus: 2000 probe channels (distinct codes).
  await su.query(
    `INSERT INTO sales_channels (id, tenant_id, code, name, price_list_id)
     SELECT ('60000077-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1,
            'CH-60-' || lpad(g::text, 5, '0'), 'Channel ' || g, $2
     FROM generate_series(1, 2000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T, PROBE_LIST],
  );

  // P6 — the campaign corpus: the probe campaign + 29 bulk campaigns
  // (the campaign probe stays selective) with 100 lead members each
  // (3000 bulk leads seeded first — the natural key (campaign, LEAD,
  // lead) stays distinct) + 500 cost rows spread over the 30 campaigns.
  await su.query(
    `INSERT INTO campaigns (id, tenant_id, name, status, starts_on, ends_on)
     VALUES ($1, $2, 'Probe Campaign', 'ACTIVE', '2026-01-01', '2026-12-31')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PROBE_CAMPAIGN, T],
  );
  await su.query(
    `INSERT INTO campaigns (id, tenant_id, name, status, starts_on, ends_on)
     SELECT ('60000087-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1,
            'Bulk Campaign ' || g, 'ACTIVE', '2026-01-01', '2026-12-31'
     FROM generate_series(1, 29) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T],
  );
  await su.query(
    `INSERT INTO leads (id, tenant_id, name, source, status)
     SELECT ('60000078-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1,
            'Probe Lead ' || g, 'OTHER', 'NEW'
     FROM generate_series(1, 3000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T],
  );
  await su.query(
    `INSERT INTO campaign_members (id, tenant_id, campaign_id, member_type, lead_id)
     SELECT ('60000079-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1,
            CASE WHEN g <= 100 THEN $2
                 ELSE ('60000087-0000-4000-8000-' || lpad(((g - 101) / 100 + 1)::text, 12, '0'))::uuid
            END,
            'LEAD',
            ('60000078-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid
     FROM generate_series(1, 3000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T, PROBE_CAMPAIGN],
  );
  await su.query(
    `INSERT INTO campaign_costs (id, tenant_id, campaign_id, incurred_on, amount, currency_code)
     SELECT ('6000007a-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1,
            CASE WHEN g <= 20 THEN $2
                 ELSE ('60000087-0000-4000-8000-' || lpad(((((g - 21) / 16) % 29) + 1)::text, 12, '0'))::uuid
            END,
            '2026-06-01'::date + (g % 180), 50 + g, 'SAR'
     FROM generate_series(1, 500) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T, PROBE_CAMPAIGN],
  );

  // P7 — the target corpus: 3000 TEAM targets (distinct (label, year,
  // month) natural keys — 250 labels × 12 months; the CHECK month floor
  // honored).
  await su.query(
    `INSERT INTO sales_targets (id, tenant_id, target_kind, team_label, period_year,
                                period_month, amount, currency_code)
     SELECT ('6000007b-0000-4000-8000-' || lpad(((lg * 12 + pm))::text, 12, '0'))::uuid,
            $1, 'TEAM', 'Team ' || lg, 2026, pm, 10000 + lg * 100 + pm, 'SAR'
     FROM generate_series(0, 249) lg, generate_series(1, 12) pm
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T],
  );

  // P8 — the territory corpus: the probe territory + 2000 bulk partners +
  // 2000 assignment windows (one per partner).
  await su.query(
    `INSERT INTO territories (id, tenant_id, code, name)
     VALUES ($1, $2, 'TERR-60', 'Probe Territory')
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [PROBE_TERRITORY, T],
  );
  await su.query(
    `INSERT INTO partners (id, tenant_id, kind, code, name)
     SELECT ('6000007c-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1,
            'CUSTOMER', 'P-60-' || lpad(g::text, 5, '0'), 'Bulk Partner ' || g
     FROM generate_series(1, 2000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T],
  );
  await su.query(
    `INSERT INTO territory_assignments (id, tenant_id, territory_id, partner_id, valid_from)
     SELECT ('6000007d-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1,
            $2, ('6000007c-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            '2026-01-01'::date + (g % 300)
     FROM generate_series(1, 2000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T, PROBE_TERRITORY],
  );

  // P9 — the rebate corpus: 10 probe agreements + 3000 accrual rows
  // (10 agreements × 25 years × 12 months — the natural key holds).
  await su.query(
    `INSERT INTO rebate_agreements (id, tenant_id, agreement_no, partner_id, item_id,
                                    status, starts_on, ends_on, scale)
     SELECT ('6000007e-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1,
            'RBA-60-' || g, $2, $3, 'ACTIVE', '2020-01-01', '2030-12-31',
            '[{"min_qty": 100, "rate_percent": 2}, {"min_qty": 1000, "rate_percent": 5}]'
     FROM generate_series(1, 10) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T, PROBE_PARTNER, PROBE_ITEM],
  );
  await su.query(
    `INSERT INTO rebate_accruals (id, tenant_id, agreement_id, period_year, period_month,
                                  qualifying_amount, tier_rate, accrual_amount, currency_code)
     SELECT ('6000007f-0000-4000-8000-'
              || lpad((((ag - 1) * 300 + (yr - 1) * 12 + mo))::text, 12, '0'))::uuid,
            $1,
            ('6000007e-0000-4000-8000-' || lpad(ag::text, 12, '0'))::uuid,
            2000 + yr, mo, 10000 * mo, 2, 200 * mo, 'SAR'
     FROM generate_series(1, 10) ag, generate_series(1, 25) yr, generate_series(1, 12) mo
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T],
  );

  // P10 — the drop-ship corpus: 2000 order lines (distinct line_no on the
  // probe order) + 2000 links (one per line).
  await su.query(
    `INSERT INTO sales_order_lines (id, tenant_id, order_id, line_no, item_id, qty,
                                   unit_price, net_amount)
     SELECT ('60000080-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1, $2,
            g, $3, 1, 10, 10
     FROM generate_series(1, 2000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T, PROBE_ORDER, PROBE_ITEM],
  );
  await su.query(
    `INSERT INTO drop_ship_links (id, tenant_id, order_id, order_line_id, status, quantity)
     SELECT ('60000081-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1, $2,
            ('60000080-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            -- CANCELLED (not SHIPPED): the shape floor requires
            -- ship_confirmed_at + cogs_journal_id for SHIPPED rows; the
            -- lane probe only needs the status mix.
            CASE WHEN g % 3 = 0 THEN 'CANCELLED' ELSE 'PENDING' END, 1
     FROM generate_series(1, 2000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T, PROBE_ORDER],
  );

  // P11 — the forecast corpus: 2000 snapshot rows (the append-only law:
  // multiple rows per period allowed by design).
  await su.query(
    `INSERT INTO sales_forecasts (id, tenant_id, period_year, period_month,
                                  weighted_value, baseline_value, opportunity_count)
     SELECT ('60000082-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1,
            2020 + (g % 10), 1 + (g % 12), 100000 + g * 10, 90000 + g * 9, g % 50
     FROM generate_series(1, 2000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T],
  );

  // P12 — the portal corpus: 2000 accounts (distinct GLOBALLY-unique
  // token hashes: md5 || md5 = 64 hex chars).
  await su.query(
    `INSERT INTO portal_accounts (id, tenant_id, partner_id, display_name,
                                  token_hash, token_salt, status)
     SELECT ('60000083-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1,
            ('6000007c-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            'Portal Contact ' || g,
            md5(g::text) || md5((g + 1)::text), md5((g + 2)::text), 'ACTIVE'
     FROM generate_series(1, 2000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T],
  );

  // P13 — the credit corpus: 1 score row per BULK partner (2000 rows
  // spread — the probe partner's history stays selective) + 50 rows on
  // the probe partner itself (the append-only history).
  await su.query(
    `INSERT INTO partner_credit_scores (id, tenant_id, partner_id, score, score_class,
                                        computed_at)
     SELECT ('60000084-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, $1,
            ('6000007c-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            50 + (g % 50), CASE WHEN g % 4 = 0 THEN 'D' WHEN g % 4 = 1 THEN 'C'
                                WHEN g % 4 = 2 THEN 'B' ELSE 'A' END,
            now() - (g || ' hours')::interval
     FROM generate_series(1, 2000) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T],
  );
  await su.query(
    `INSERT INTO partner_credit_scores (id, tenant_id, partner_id, score, score_class,
                                        computed_at)
     SELECT ('60000084-0000-4000-8000-e' || lpad(g::text, 11, '0'))::uuid, $1, $2,
            50 + (g % 50), CASE WHEN g % 4 = 0 THEN 'D' WHEN g % 4 = 1 THEN 'C'
                                WHEN g % 4 = 2 THEN 'B' ELSE 'A' END,
            now() - (g || ' minutes')::interval
     FROM generate_series(1, 50) g
     ON CONFLICT (id, tenant_id) DO NOTHING`,
    [T, PROBE_PARTNER],
  );

  await su.query("ANALYZE");
  await su.end();
}, 240_000);

describe("PHASE-060 crm-depth OA-06 EXPLAIN budgets (W-174)", () => {
  it("P1: the stage ladder read rides the (tenant, is_active, position) index — or the (tenant, position) unique (the planner's own choice: both serve the ordered ladder with the tenant prefix; the honest plan-shape law: an index, never a seq-scan)", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT * FROM sales_pipeline_stages
        WHERE tenant_id = '${T}' AND is_active = true
        ORDER BY position`,
    );
    await su.end();
    const all = names.join(",");
    expect(
      all.includes("ix_sales_pipeline_stages_tenant_active_position") ||
        all.includes("uq_sales_pipeline_stages_tenant_position"),
    ).toBe(true);
  });

  it("P2: the pipeline aggregation rides the (tenant, stage) index", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT stage_id, sum(value) FROM opportunities
        WHERE tenant_id = '${T}' AND stage_id = '${PROBE_STAGE}'
        GROUP BY stage_id`,
    );
    await su.end();
    expect(names.join(",")).toContain("ix_opportunities_tenant_stage");
  });

  it("P3: THE RESOLUTION HOT PATH rides the (tenant, item, validity) index", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT * FROM price_agreements
        WHERE tenant_id = '${T}' AND item_id = '${PROBE_ITEM}'
          AND valid_from <= '2026-06-15' AND valid_to >= '2026-06-15'
        ORDER BY priority DESC`,
    );
    await su.end();
    expect(names.join(",")).toContain("ix_price_agreements_tenant_item_dates");
  });

  it("P4: the formula rules scan rides the (tenant, list, position) index", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT * FROM price_list_rules
        WHERE tenant_id = '${T}' AND price_list_id = '${PROBE_LIST}'
        ORDER BY position`,
    );
    await su.end();
    expect(names.join(",")).toContain("ix_price_list_rules_tenant_list_position");
  });

  it("P5: the channel registry lookup rides the (tenant, code) unique", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT * FROM sales_channels WHERE tenant_id = '${T}' AND code = 'CH-60-00042'`,
    );
    await su.end();
    expect(names.join(",")).toContain("uq_sales_channels_tenant_code");
  });

  it("P6a: the campaign members read rides the (tenant, campaign) index", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT * FROM campaign_members
        WHERE tenant_id = '${T}' AND campaign_id = '${PROBE_CAMPAIGN}'`,
    );
    await su.end();
    expect(names.join(",")).toContain("ix_campaign_members_tenant_campaign");
  });

  it("P6b: the campaign costs read rides the (tenant, campaign) index", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT sum(amount) FROM campaign_costs
        WHERE tenant_id = '${T}' AND campaign_id = '${PROBE_CAMPAIGN}'`,
    );
    await su.end();
    expect(names.join(",")).toContain("ix_campaign_costs_tenant_campaign");
  });

  it("P7: the target board rides the (tenant, period) index", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT * FROM sales_targets
        WHERE tenant_id = '${T}' AND period_year = 2026 AND period_month = 6`,
    );
    await su.end();
    expect(names.join(",")).toContain("ix_sales_targets_tenant_period");
  });

  it("P8: the territory resolution rides the (tenant, partner) index", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT * FROM territory_assignments
        WHERE tenant_id = '${T}' AND partner_id = '${PROBE_PARTNER}'
        ORDER BY valid_from DESC`,
    );
    await su.end();
    expect(names.join(",")).toContain("ix_territory_assignments_tenant_partner");
  });

  it("P9: the rebate accrual sweep rides the (tenant, agreement, period) index", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT * FROM rebate_accruals
        WHERE tenant_id = '${T}' AND agreement_id = '${PROBE_AGREEMENT}'
          AND period_year = 2025 AND period_month = 6`,
    );
    await su.end();
    expect(names.join(",")).toContain("ix_rebate_accruals_tenant_agreement_period");
  });

  it("P10: the drop-ship lane rides the (tenant, status) index", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT * FROM drop_ship_links WHERE tenant_id = '${T}' AND status = 'CANCELLED'`,
    );
    await su.end();
    expect(names.join(",")).toContain("ix_drop_ship_links_tenant_status");
  });

  it("P11: the forecast period lookup rides the (tenant, period) index", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT * FROM sales_forecasts
        WHERE tenant_id = '${T}' AND period_year = 2026 AND period_month = 6
        ORDER BY snapshot_at DESC`,
    );
    await su.end();
    expect(names.join(",")).toContain("ix_sales_forecasts_tenant_period");
  });

  it("P12: the portal token lookup rides the GLOBALLY-unique token_hash index", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      // The g=1 corpus row's own hash (md5('1') || md5('2') — the corpus's
      // own shape), precomputed to a literal: the planner folds a literal
      // constant into the unique-index probe at plan time (a stable
      // function call may ride a one-time filter instead — the literal
      // keeps the probe honest).
      `SELECT * FROM portal_accounts WHERE token_hash = 'c4ca4238a0b923820dcc509a6f75849bc81e728d9d4c2f636f067f89cc14862c'`,
    );
    await su.end();
    expect(names.join(",")).toContain("uq_portal_accounts_token_hash");
  });

  it("P13: the credit history scan rides the (tenant, partner, computed_at) index", async () => {
    const su = await superuserClient();
    const names = await indexesUsed(
      su,
      `SELECT * FROM partner_credit_scores
        WHERE tenant_id = '${T}' AND partner_id = '${PROBE_PARTNER}'
        ORDER BY computed_at DESC`,
    );
    await su.end();
    expect(names.join(",")).toContain("ix_partner_credit_scores_tenant_partner");
  });
});
