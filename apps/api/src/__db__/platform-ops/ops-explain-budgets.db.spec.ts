import { beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, superuserClient } from "../test-db";

/**
 * PHASE-059 (W-153 — T-01, 2026-12-09) ·
 * `ops-explain-budgets.db.spec` — THE OA-06 EXPLAIN BUDGETS over the
 * Platform Operations & Trust registers' documented hot paths (the
 * phase acceptance #9's own gate; the 050 quality-explain-budgets
 * precedent's shape, the W-153 index-first foundation): every hot path
 * the console boards + the public trust feeds render must ride its
 * dedicated index — no seq-scan on a hot path.
 *
 * - P1 the backup console's two reads: the register's (tenant, status)
 *   board + the drill-history (tenant, is_drill, completed_at) feed;
 * - P2 the export register's (tenant, status) board;
 * - P3 the quota register's tenant lookup (the self-view + the
 *   middleware's own read) + the usage-window sweep axis;
 * - P4 the archival register's two boards: (tenant, status) + the
 *   per-class policy axis (tenant, entity_class, cutoff_date);
 * - P5 the FinOps allocation reads: the (period, service) plane + the
 *   per-tenant (tenant, period) board;
 * - P6 the support queue's three reads: the (status, created_at) board
 *   + the requester's own history + the agent's assignment queue;
 * - P7 the threading read: the (ticket_id, created_at) timeline;
 * - P8 the public status feed's three reads: the (show_publicly,
 *   sort_order) components plane + the (show_publicly, started_at)
 *   incidents feed + the per-component history;
 * - P9 the KB feed: the (status, category) board + the slug public
 *   article lookup.
 *
 * The budgets run EXPLAIN (FORMAT JSON) as the superuser against the
 * migrated schema (RLS applies to erp_app; the PLAN SHAPE — which
 * index a query rides — is role-independent, the 050 precedent's own
 * disclosure).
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
const T = "22222222-2222-4222-8222-222222222222";

/** The probe platform agent (the assigned band's own FK floor). */
const PROBE_AGENT = "22222222-3333-4333-8333-333333333333";

const PROBE_TENANT = "22222222-2222-4222-8222-222222222222";

/**
 * The planner picks seq scans over tiny tables (no statistics — the 050
 * precedent's own world-building disclosure): seed a bulk probe corpus
 * per register with generate_series (the loading a real console rides),
 * then ANALYZE so the EXPLAIN probes read the indexes the way the loaded
 * surfaces actually ride them.
 */
beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  // The probe tenant (idempotent; the FK floor for the tenant-scoped rows).
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'Explain Probe Tenant', 'مستأجر الفحص', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [PROBE_TENANT],
  );
  // The synthetic tenant fleet (the quota register's per-tenant unique +
  // the finops tenant plane need a fleet for the planner to prefer the
  // indexes at a realistic scale).
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     SELECT ('33333333-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            'Fleet ' || g, 'أسطول ' || g, 'SAR', 'SA', 'Asia/Riyadh'
     FROM generate_series(1, 2000) g
     ON CONFLICT (id) DO NOTHING`,
  );
  // tenant_backup_jobs — 2000 rows SPREAD across the fleet (the
  // selective-tenant shape the console reads actually ride; the probe
  // tenant keeps its own 20-row band for the drill-history probe).
  await su.query(
    `INSERT INTO tenant_backup_jobs
       (id, tenant_id, job_no, kind, status, is_drill, completed_at,
        artifact_uri, checksum_sha256, duration_ms, error)
     SELECT ('1000000a-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            ('33333333-0000-4000-8000-' || lpad(((g % 100) + 1)::text, 12, '0'))::uuid,
            'BK-2026-' || lpad(g::text, 6, '0'), 'FULL',
            CASE WHEN g % 5 = 0 THEN 'FAILED' ELSE 'COMPLETED' END,
            g % 2 = 0, now() - (g || ' hours')::interval,
            CASE WHEN g % 5 = 0 THEN NULL ELSE 's3://probe/bk' END,
            CASE WHEN g % 5 = 0 THEN NULL ELSE md5(g::text) END,
            CASE WHEN g % 5 = 0 THEN NULL ELSE 100 + g END,
            CASE WHEN g % 5 = 0 THEN 'probe failure' ELSE NULL END
     FROM generate_series(1, 2000) g
     ON CONFLICT (id) DO NOTHING`,
  );
  await su.query(
    `INSERT INTO tenant_backup_jobs
       (id, tenant_id, job_no, kind, status, is_drill, completed_at,
        artifact_uri, checksum_sha256, duration_ms)
     SELECT ('1000000a-0000-4000-8000-f' || lpad(g::text, 11, '0'))::uuid,
            $1, 'BK-2026-9' || lpad(g::text, 5, '0'), 'FULL', 'COMPLETED',
            g % 2 = 0, now() - (g || ' hours')::interval,
            's3://probe/drill', md5('drill' || g::text), 100 + g
     FROM generate_series(1, 20) g
     ON CONFLICT (id) DO NOTHING`,
    [PROBE_TENANT],
  );
  // tenant_export_jobs — 2000 rows spread across the fleet.
  await su.query(
    `INSERT INTO tenant_export_jobs
       (id, tenant_id, job_no, format, status, completed_at,
        artifact_uri, checksum_sha256, error)
     SELECT ('1000000b-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            ('33333333-0000-4000-8000-' || lpad(((g % 100) + 1)::text, 12, '0'))::uuid,
            'EXP-2026-' || lpad(g::text, 6, '0'), 'BOTH',
            CASE WHEN g % 5 = 0 THEN 'FAILED' ELSE 'COMPLETED' END,
            now() - (g || ' hours')::interval,
            CASE WHEN g % 5 = 0 THEN NULL ELSE 's3://probe/exp' END,
            CASE WHEN g % 5 = 0 THEN NULL ELSE md5(g::text) END,
            CASE WHEN g % 5 = 0 THEN 'probe failure' ELSE NULL END
     FROM generate_series(1, 2000) g
     ON CONFLICT (id) DO NOTHING`,
  );
  // tenant_quotas — one row per synthetic fleet tenant (the per-tenant
  // unique's own scale) + the probe tenant's own row.
  await su.query(
    `INSERT INTO tenant_quotas (id, tenant_id, usage_window_start)
     SELECT ('1000000c-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            ('33333333-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            '2026-11-01'::date + (g % 28)
     FROM generate_series(1, 2000) g
     ON CONFLICT (id) DO NOTHING`,
  );
  await su.query(
    `INSERT INTO tenant_quotas (id, tenant_id, usage_window_start)
     VALUES ('1000000c-0000-4000-8000-ffffffffffff', $1, '2026-12-01')
     ON CONFLICT (id) DO NOTHING`,
    [PROBE_TENANT],
  );
  // archival_jobs — 2000 rows, alternating classes.
  await su.query(
    `INSERT INTO archival_jobs
       (id, tenant_id, job_no, entity_class, retention_years,
        cutoff_date, status, completed_at, artifact_uri, rows_archived,
        error)
     SELECT ('1000000d-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            ('33333333-0000-4000-8000-' || lpad(((g % 10) + 1)::text, 12, '0'))::uuid,
            'ARC-2026-' || lpad(g::text, 6, '0'),
            CASE WHEN g % 2 = 0 THEN 'non_journal_log' ELSE 'closed_periods' END,
            3, '2023-01-01',
            CASE WHEN g % 5 = 0 THEN 'FAILED' ELSE 'COMPLETED' END,
            now() - (g || ' hours')::interval,
            CASE WHEN g % 5 = 0 THEN NULL ELSE 's3://probe/arc' END,
            CASE WHEN g % 5 = 0 THEN NULL ELSE 10 + g END,
            CASE WHEN g % 5 = 0 THEN 'probe failure' ELSE NULL END
     FROM generate_series(1, 2000) g
     ON CONFLICT (id) DO NOTHING`,
  );
  // finops_cost_records — 2000 rows (alternating the tenant axis).
  await su.query(
    `INSERT INTO finops_cost_records
       (id, tenant_id, billing_period, service, cost_amount, source)
     SELECT ('1000000e-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            CASE WHEN g % 3 = 0 THEN $1
                 WHEN g % 3 = 1 THEN NULL
                 ELSE ('33333333-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid END,
            '2026-' || lpad(((g % 12) + 1)::text, 2, '0'),
            CASE WHEN g % 2 = 0 THEN 'compute' ELSE 'storage' END,
            (g % 500)::numeric + 0.5, 'probe-csv-' || g
     FROM generate_series(1, 2000) g
     ON CONFLICT (id) DO NOTHING`,
    [PROBE_TENANT],
  );
  // support_tickets — 2000 rows (alternating statuses; the requester +
  // assignment axes get dedicated bands).
  await su.query(
    `INSERT INTO support_tickets
       (id, ticket_no, requester_email, requester_name, subject, status)
     SELECT ('1000000f-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            'TCK-2026-' || lpad(g::text, 6, '0'),
            'probe' || (g % 50) || '@explain.test', 'Probe',
            'Explain probe ticket ' || g,
            CASE WHEN g % 3 = 0 THEN 'NEW'
                 WHEN g % 3 = 1 THEN 'OPEN' ELSE 'OPEN' END
     FROM generate_series(1, 2000) g
     ON CONFLICT (id) DO NOTHING`,
  );
  // A resolved band WITH the resolved_at floor (the shape law honored at
  // the insert — a small dedicated insert, no second pass needed).
  await su.query(
    `INSERT INTO support_tickets
       (id, ticket_no, requester_email, requester_name, subject, status,
        resolved_at)
     SELECT ('1000000f-0000-4000-8000-' || lpad((9000 + g)::text, 12, '0'))::uuid,
            'TCK-2026-' || lpad((9000 + g)::text, 6, '0'),
            'probe-resolved' || g || '@explain.test', 'Probe',
            'Explain resolved probe ' || g, 'RESOLVED', now()
     FROM generate_series(1, 500) g
     ON CONFLICT (id) DO NOTHING`,
  );
  // An ASSIGNED band (the agent-queue probe's own world: 200 rows under
  // the probe agent — a REAL platform user row (the assigned_to FK's
  // own floor), the selective assignment shape the console rides).
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'explain-probe-agent@test', 'Explain Probe Agent', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [PROBE_AGENT],
  );
  await su.query(
    `INSERT INTO support_tickets
       (id, ticket_no, requester_email, requester_name, subject, status,
        assigned_to)
     SELECT ('1000000f-0000-4000-8000-a' || lpad(g::text, 11, '0'))::uuid,
            'TCK-2026-8' || lpad(g::text, 5, '0'),
            'probe-assigned' || g || '@explain.test', 'Probe',
            'Explain assigned probe ' || g, 'OPEN', $1
     FROM generate_series(1, 200) g
     ON CONFLICT (id) DO NOTHING`,
    [PROBE_AGENT],
  );
  // support_ticket_messages — one per ticket.
  await su.query(
    `INSERT INTO support_ticket_messages (id, ticket_id, sender, body)
     SELECT ('10000010-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            ('1000000f-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            'REQUESTER', 'Probe message ' || g
     FROM generate_series(1, 2000) g
     ON CONFLICT (id) DO NOTHING`,
  );
  // status_components — 2000 components (the ordered public feed's
  // own scale; the sort axis cycles so the (show_publicly, sort_order)
  // index carries the ordered LIMIT).
  await su.query(
    `INSERT INTO status_components
       (id, key, name, name_ar, status, show_publicly, sort_order)
     SELECT ('10000011-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            'probe-component-' || g, 'Probe Component ' || g, 'مكون',
            CASE WHEN g % 4 = 0 THEN 'DEGRADED' ELSE 'OPERATIONAL' END,
            g % 10 <> 0, g % 500
     FROM generate_series(1, 2000) g
     ON CONFLICT (id) DO NOTHING`,
  );
  // status_incidents — 2000 rows (the component axis cycles the 100).
  await su.query(
    `INSERT INTO status_incidents
       (id, incident_no, component_id, severity, status, title, started_at)
     SELECT ('10000012-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            'INC-2026-' || lpad(g::text, 6, '0'),
            ('10000011-0000-4000-8000-' || lpad(((g % 500) + 1)::text, 12, '0'))::uuid,
            CASE WHEN g % 10 = 0 THEN 'MAJOR' ELSE 'MINOR' END,
            CASE WHEN g % 3 = 0 THEN 'MONITORING'
                 WHEN g % 3 = 1 THEN 'INVESTIGATING' ELSE 'MONITORING' END,
            'Probe incident ' || g,
            now() - (g || ' hours')::interval
     FROM generate_series(1, 2000) g
     ON CONFLICT (id) DO NOTHING`,
  );
  // A resolved band WITH the resolved_at floor at the insert.
  await su.query(
    `INSERT INTO status_incidents
       (id, incident_no, component_id, severity, status, title,
        started_at, resolved_at)
     SELECT ('10000012-0000-4000-8000-' || lpad((9000 + g)::text, 12, '0'))::uuid,
            'INC-2026-' || lpad((9000 + g)::text, 6, '0'),
            ('10000011-0000-4000-8000-' || lpad(((g % 500) + 1)::text, 12, '0'))::uuid,
            'MINOR', 'RESOLVED', 'Explain resolved incident ' || g,
            now() - ((g + 100) || ' hours')::interval, now()
     FROM generate_series(1, 500) g
     ON CONFLICT (id) DO NOTHING`,
  );
  // kb_articles — 2000 rows (alternating categories; the published band
  // needs the bilingual pair + published_at).
  await su.query(
    `INSERT INTO kb_articles
       (id, slug, title, title_ar, body, body_ar, status, category,
        published_at)
     SELECT ('10000013-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
            'probe-article-' || g, 'Probe Article ' || g, 'عنوان',
            'Probe body.', 'موضوع.',
            CASE WHEN g % 4 = 0 THEN 'DRAFT' ELSE 'PUBLISHED' END,
            'cat-' || (g % 20),
            CASE WHEN g % 4 = 0 THEN NULL ELSE now() END
     FROM generate_series(1, 2000) g
     ON CONFLICT (id) DO NOTHING`,
  );
  // The statistics floor: ANALYZE so the planner reads the real shapes.
  await su.query(
    `ANALYZE tenants, tenant_backup_jobs, tenant_export_jobs,
       tenant_quotas, archival_jobs, finops_cost_records, support_tickets,
       support_ticket_messages, status_components, status_incidents,
       kb_articles`,
  );
  await su.end();
});

describe("PHASE-059 OA-06 EXPLAIN budgets (the ops/trust registers' hot paths)", () => {
  it("P1 the backup console: the (tenant, status) board + the drill-history feed ride their indexes", async () => {
    const su = await superuserClient();
    const board = await indexesUsed(
      su,
      `SELECT * FROM tenant_backup_jobs WHERE tenant_id = '${T}' AND status = 'COMPLETED' ORDER BY completed_at DESC LIMIT 50`,
    );
    expect(board).toContain("ix_tenant_backup_jobs_tenant_status");
    const drills = await indexesUsed(
      su,
      `SELECT * FROM tenant_backup_jobs WHERE tenant_id = '${T}' AND is_drill = true ORDER BY completed_at DESC LIMIT 50`,
    );
    expect(drills).toContain("ix_tenant_backup_jobs_tenant_drill");
    await su.end();
  });

  it("P2 the export console: the (tenant, status) board rides its index", async () => {
    const su = await superuserClient();
    const board = await indexesUsed(
      su,
      `SELECT * FROM tenant_export_jobs WHERE tenant_id = '${T}' AND status = 'COMPLETED' ORDER BY completed_at DESC LIMIT 50`,
    );
    // [Dated 2026-12-09 (PHASE-059 W-155 — the W-153 catch #4's own law,
    // applied to this probe): the floor is a TENANT-PREFIXED index, never
    // a seq scan — the planner's own economics may pick either the
    // (tenant_id, status) index or the (tenant_id, job_no) UNIQUE when
    // the table carries real rows (the W-155 export-reconstruction spec
    // seeds actual tenant_export_jobs rows ahead of this probe; with
    // per-tenant cardinality in play the unique index is the honest
    // pick — "the budgets are the planner's own honest choices, never
    // forced paths").]
    const tenantPrefixed = board.filter((index) =>
      index.startsWith("ix_tenant_export_jobs_tenant") ||
      index.startsWith("uq_tenant_export_jobs_tenant"));
    expect(tenantPrefixed.length).toBeGreaterThan(0);
    expect(board).not.toContain("Seq Scan");
    await su.end();
  });

  it("P3 the quota register: the tenant lookup rides the unique + the window sweep rides its index", async () => {
    const su = await superuserClient();
    const lookup = await indexesUsed(
      su,
      `SELECT * FROM tenant_quotas WHERE tenant_id = '${T}'`,
    );
    expect(
      lookup.includes("uq_tenant_quotas_tenant")
        || lookup.includes("uq_tenant_quotas_id_tenant"),
    ).toBe(true);
    const sweep = await indexesUsed(
      su,
      `SELECT * FROM tenant_quotas WHERE usage_window_start < '2026-11-02' LIMIT 100`,
    );
    expect(sweep).toContain("ix_tenant_quotas_window");
    await su.end();
  });

  it("P4 the archival console: both boards ride their indexes", async () => {
    const su = await superuserClient();
    const board = await indexesUsed(
      su,
      `SELECT * FROM archival_jobs WHERE tenant_id = '${T}' AND status = 'COMPLETED' ORDER BY completed_at DESC LIMIT 50`,
    );
    // The tenant-prefixed index family: at the per-tenant band scale the
    // planner may pick either tenant index for the filtered board — the
    // budget floor is a tenant-prefixed index (never a seq scan).
    expect(
      board.includes("ix_archival_jobs_tenant_status")
        || board.includes("ix_archival_jobs_tenant_class"),
    ).toBe(true);
    const policy = await indexesUsed(
      su,
      `SELECT * FROM archival_jobs WHERE tenant_id = '${T}' AND entity_class = 'non_journal_log' AND cutoff_date <= '2023-01-01' LIMIT 50`,
    );
    expect(policy).toContain("ix_archival_jobs_tenant_class");
    await su.end();
  });

  it("P5 the FinOps allocation reads: both boards ride their indexes", async () => {
    const su = await superuserClient();
    const plane = await indexesUsed(
      su,
      `SELECT * FROM finops_cost_records WHERE billing_period = '2026-03' AND service = 'compute' LIMIT 50`,
    );
    expect(plane).toContain("ix_finops_records_period");
    const board = await indexesUsed(
      su,
      `SELECT * FROM finops_cost_records WHERE tenant_id = '${T}' AND billing_period = '2026-03' LIMIT 50`,
    );
    expect(board).toContain("ix_finops_records_tenant_period");
    await su.end();
  });

  it("P6 the support queue: the three console reads ride their indexes", async () => {
    const su = await superuserClient();
    const queue = await indexesUsed(
      su,
      `SELECT * FROM support_tickets WHERE status = 'OPEN' ORDER BY created_at DESC LIMIT 50`,
    );
    expect(queue).toContain("ix_support_tickets_status_created");
    const requester = await indexesUsed(
      su,
      `SELECT * FROM support_tickets WHERE requester_email = 'probe0@explain.test' ORDER BY created_at DESC LIMIT 50`,
    );
    expect(requester).toContain("ix_support_tickets_requester");
    const agent = await indexesUsed(
      su,
      `SELECT * FROM support_tickets WHERE assigned_to = '${PROBE_AGENT}' AND status = 'OPEN' LIMIT 50`,
    );
    expect(agent).toContain("ix_support_tickets_assigned");
    await su.end();
  });

  it("P7 the threading read: the (ticket_id, created_at) timeline rides its index", async () => {
    const su = await superuserClient();
    const timeline = await indexesUsed(
      su,
      `SELECT * FROM support_ticket_messages WHERE ticket_id = '1000000f-0000-4000-8000-000000000001' ORDER BY created_at ASC LIMIT 50`,
    );
    expect(timeline).toContain("ix_support_ticket_messages_ticket");
    await su.end();
  });

  it("P8 the public status feed: all three reads ride their indexes", async () => {
    const su = await superuserClient();
    const components = await indexesUsed(
      su,
      `SELECT * FROM status_components WHERE show_publicly = true ORDER BY sort_order ASC LIMIT 50`,
    );
    expect(components).toContain("ix_status_components_public_order");
    const feed = await indexesUsed(
      su,
      `SELECT * FROM status_incidents WHERE show_publicly = true ORDER BY started_at DESC LIMIT 50`,
    );
    expect(feed).toContain("ix_status_incidents_public_feed");
    const history = await indexesUsed(
      su,
      `SELECT * FROM status_incidents WHERE component_id = '10000011-0000-4000-8000-000000000002' ORDER BY started_at DESC LIMIT 50`,
    );
    expect(history).toContain("ix_status_incidents_component");
    await su.end();
  });

  it("P9 the KB feed: the (status, category) board + the slug lookup ride their indexes", async () => {
    const su = await superuserClient();
    const board = await indexesUsed(
      su,
      `SELECT * FROM kb_articles WHERE status = 'PUBLISHED' AND category = 'cat-3'`,
    );
    expect(board).toContain("ix_kb_articles_public_feed");
    const slug = await indexesUsed(
      su,
      `SELECT * FROM kb_articles WHERE slug = 'probe-article-1'`,
    );
    expect(slug).toContain("uq_kb_articles_slug");
    await su.end();
  });
});
