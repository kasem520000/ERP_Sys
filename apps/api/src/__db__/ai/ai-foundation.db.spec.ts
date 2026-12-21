import { beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, seedTenants, superuserClient, appClient, TENANT_A, TENANT_B } from "../test-db";

/**
 * PHASE-064 (W-248 — T-01, the foundation wave, 2026-12-16) ·
 * `ai-foundation.db.spec` — THE AI Copilot & Intelligent Automation
 * FOUNDATION's structural + isolation + seeds + budgets spec (the W-209
 * ux-foundation / W-230 localization-foundation precedent's shape; the
 * master plan's §0b honest inventory): the FOUR registers + the 0234
 * data-only grants block, proven at the migrated head (schema_version
 * 234).
 *
 * - L1 the structural floor: every register exists with tenant_id, RLS
 *   ENABLED + FORCE, the tenant policy applied (the A1–A10 family's
 *   registry arm);
 * - L3 the constraint floors: the INV-045 schema floors — the opt-in
 *   DEFAULT FALSE backfill (a fresh tenant is OFF by construction) ·
 *   the disposition/type/status domains · the review pair law
 *   (reviewed_by ⇔ reviewed_at complete together) · the confidence band
 *   · the non-negative cap/threshold/tokens floors;
 * - L4 the RLS isolation: cross-tenant reads stay empty + cross-tenant
 *   writes refuse (the A2/A3 arms over the new registers);
 * - L5 the grants shape: the APPEND-ONLY pair (ai_interactions +
 *   ai_cost_ledgers) carries NO app-role UPDATE and NO DELETE — INSERT
 *   + SELECT only (the print_events/finops_cost_records precedent);
 *   ai_settings/ai_suggestions carry S/I/U with NO DELETE (the
 *   retained-records discipline);
 * - L6 the 0234 seeds: the FIVE keys + the drift 477 + the role grants
 *   (owner ALL FIVE · accountant the THREE working keys · the other
 *   templates NONE) + the THREE flags on business+enterprise (starter
 *   none — the F1 law; ALL underscore segments — the 0232 correction
 *   class never re-hit) + the dual default-OFF floor proven at the
 *   schema (the settings row backfills opt_in FALSE + cap 0);
 * - L8 the OA-06 EXPLAIN budgets P1–P5: the new hot paths ride their
 *   dedicated indexes (the corpus law — a realistic load + ANALYZE
 *   before every probe).
 */

const AI_TABLES = [
  "ai_settings",
  "ai_interactions",
  "ai_suggestions",
  "ai_cost_ledgers",
] as const;

/** The probe users (the interactions' actor FK — the audit ledger's
 * own acting-user axis; the 6401xxxx id block — disjoint from the
 * identity-isolation 6400000N and the localization-foundation
 * 640000b0…64000100 blocks). */
const AI_USER_A = "64010000-0000-4000-8000-000000000064";
const AI_USER_B = "64010000-0000-4000-8000-000000000065";

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su);
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'ai-foundation-a@testerp.local', 'AI Probe A', 'x', 'ACTIVE'),
            ($2, 'ai-foundation-b@testerp.local', 'AI Probe B', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [AI_USER_A, AI_USER_B],
  );
  await su.end();
});

describe("PHASE-064 W-248 L1 — the structural floor (the A1–A10 registry arm)", () => {
  it("every register exists with tenant_id + RLS ENABLED + FORCE + the tenant policy", async () => {
    const su = await superuserClient();
    for (const table of AI_TABLES) {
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

describe("PHASE-064 W-248 L3 — the constraint floors (the INV-045 schema floors)", () => {
  it("the settings floors: the opt-in DEFAULT FALSE + the cap DEFAULT 0 backfill (the fail-closed floor); the CHECK domains hold", async () => {
    const su = await superuserClient();
    // The dual default-OFF floor at the schema: a fresh settings row
    // backfills opt_in FALSE + monthly_cost_cap 0 — INV-045's own
    // floor (a fresh tenant is OFF by construction and every
    // billable call hard-stops until the owner raises the cap).
    const defaulted = await su.query<{ opt_in: boolean; monthly_cost_cap: string }>(
      `INSERT INTO ai_settings (id, tenant_id)
       VALUES ('64010001-0000-4000-8000-000000000064', $1)
       ON CONFLICT (id) DO NOTHING RETURNING opt_in, monthly_cost_cap`,
      [TENANT_A],
    );
    if (defaulted.rows[0] !== undefined) {
      expect(defaulted.rows[0].opt_in).toBe(false);
      // numeric(19,4) returns the 4-dp money shape (ADR-0009's own law
      // — the honest authoring catch: the first run's "0" expectation
      // missed the scale; the assertion now pins the money-decimals
      // output shape).
      expect(defaulted.rows[0].monthly_cost_cap).toBe("0.0000");
    }
    // The CHECK domains: the threshold band + the cap floor.
    await expect(
      su.query(
        `INSERT INTO ai_settings (id, tenant_id, monthly_cost_cap)
         VALUES ('64010001-0000-4000-8000-000000000065', $1, -5.0)`,
        [TENANT_A],
      ),
    ).rejects.toThrow();
    await expect(
      su.query(
        `INSERT INTO ai_settings (id, tenant_id, alert_threshold_pct)
         VALUES ('64010001-0000-4000-8000-000000000066', $1, 101.0)`,
        [TENANT_A],
      ),
    ).rejects.toThrow();
    // ONE row per tenant (the UNIQUE floor).
    await expect(
      su.query(
        `INSERT INTO ai_settings (id, tenant_id)
         VALUES ('64010001-0000-4000-8000-000000000067', $1)`,
        [TENANT_A],
      ),
    ).rejects.toThrow();
    await su.end();
  });

  it("the interaction floors: the disposition domain refuses unknown members; the tokens stay non-negative", async () => {
    const su = await superuserClient();
    await su.query(
      `INSERT INTO ai_interactions (id, tenant_id, actor_user_id, feature, provider_id, model, disposition)
       VALUES ('64010002-0000-4000-8000-000000000064', $1, $2, 'copilot', 'scripted', 'probe', 'answered')`,
      [TENANT_A, AI_USER_A],
    );
    await expect(
      su.query(
        `INSERT INTO ai_interactions (id, tenant_id, actor_user_id, feature, provider_id, model, disposition)
         VALUES ('64010002-0000-4000-8000-000000000065', $1, $2, 'copilot', 'scripted', 'probe', 'hallucinated')`,
        [TENANT_A, AI_USER_A],
      ),
    ).rejects.toThrow();
    await expect(
      su.query(
        `INSERT INTO ai_interactions (id, tenant_id, feature, provider_id, model, disposition, prompt_tokens)
         VALUES ('64010002-0000-4000-8000-000000000066', $1, 'copilot', 'scripted', 'probe', 'answered', -10)`,
        [TENANT_A],
      ),
    ).rejects.toThrow();
    await su.end();
  });

  it("the suggestion floors: the type/status domains; the confidence band; the review pair law", async () => {
    const su = await superuserClient();
    const interaction = await su.query<{ id: string }>(
      `SELECT id FROM ai_interactions WHERE tenant_id = $1 LIMIT 1`,
      [TENANT_A],
    );
    const interactionId = interaction.rows[0]?.id;
    await su.query(
      `INSERT INTO ai_suggestions (id, tenant_id, type, status, confidence, ai_interaction_id)
       VALUES ('64010003-0000-4000-8000-000000000064', $1, 'gl_account', 'pending', 0.9, $2)`,
      [TENANT_A, interactionId],
    );
    await expect(
      su.query(
        `INSERT INTO ai_suggestions (id, tenant_id, type, status)
         VALUES ('64010003-0000-4000-8000-000000000065', $1, 'magic_wand', 'pending')`,
        [TENANT_A],
      ),
    ).rejects.toThrow();
    await expect(
      su.query(
        `INSERT INTO ai_suggestions (id, tenant_id, type, status)
         VALUES ('64010003-0000-4000-8000-000000000066', $1, 'gl_account', 'forgotten')`,
        [TENANT_A],
      ),
    ).rejects.toThrow();
    await expect(
      su.query(
        `INSERT INTO ai_suggestions (id, tenant_id, type, confidence)
         VALUES ('64010003-0000-4000-8000-000000000067', $1, 'gl_account', 1.5)`,
        [TENANT_A],
      ),
    ).rejects.toThrow();
    // The review pair law: reviewed_by without reviewed_at refuses.
    await expect(
      su.query(
        `INSERT INTO ai_suggestions (id, tenant_id, type, reviewed_by)
         VALUES ('64010003-0000-4000-8000-000000000068', $1, 'gl_account', $2)`,
        [TENANT_A, AI_USER_A],
      ),
    ).rejects.toThrow();
    await su.end();
  });

  it("the cost-ledger floors: the cost stays non-negative; the tokens stay non-negative", async () => {
    const su = await superuserClient();
    const interaction = await su.query<{ id: string }>(
      `SELECT id FROM ai_interactions WHERE tenant_id = $1 LIMIT 1`,
      [TENANT_A],
    );
    const interactionId = interaction.rows[0]?.id;
    await expect(
      su.query(
        `INSERT INTO ai_cost_ledgers (id, tenant_id, ai_interaction_id, feature, provider_id,
            model, cost_amount, period_start)
         VALUES ('64010004-0000-4000-8000-000000000064', $1, $2, 'copilot', 'scripted', 'probe', -0.5, '2027-01-01')`,
        [TENANT_A, interactionId],
      ),
    ).rejects.toThrow();
    await expect(
      su.query(
        `INSERT INTO ai_cost_ledgers (id, tenant_id, ai_interaction_id, feature, provider_id,
            model, input_tokens, cost_amount, period_start)
         VALUES ('64010004-0000-4000-8000-000000000065', $1, $2, 'copilot', 'scripted', 'probe', -3, 0.5, '2027-01-01')`,
        [TENANT_A, interactionId],
      ),
    ).rejects.toThrow();
    await su.end();
  });
});

describe("PHASE-064 W-248 L4 — the RLS isolation (the A2/A3 arms over the new registers)", () => {
  it("a tenant GUC sees only its own rows; a foreign GUC never reads them; no GUC reads nothing", async () => {
    const su = await superuserClient();
    // The probe row for tenant A.
    await su.query(
      `INSERT INTO ai_interactions (id, tenant_id, actor_user_id, feature, provider_id, model, disposition)
       VALUES ('64010007-0000-4000-8000-000000000064', $1, $2, 'copilot', 'scripted', 'rls-probe', 'answered')
       ON CONFLICT (id) DO NOTHING`,
      [TENANT_A, AI_USER_A],
    );
    await su.end();

    const own = await appClient();
    await own.query("BEGIN");
    await own.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_A]);
    const ownRows = await own.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM ai_interactions WHERE tenant_id = $1",
      [TENANT_A],
    );
    expect(ownRows.rows[0]?.n).toBeGreaterThan(0);
    await own.query("COMMIT");
    await own.query("BEGIN");
    await own.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_B]);
    const otherRows = await own.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM ai_interactions WHERE tenant_id = $1",
      [TENANT_A],
    );
    expect(otherRows.rows[0]?.n).toBe(0);
    await own.query("COMMIT");
    await own.end();
    // A2: no GUC → fail closed.
    const fresh = await appClient();
    const noGuc = await fresh.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM ai_interactions",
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
        `INSERT INTO ai_interactions (id, tenant_id, feature, provider_id, model, disposition)
         VALUES ('64010007-0000-4000-8000-000000000065', $1, 'copilot', 'scripted', 'injected', 'answered')`,
        [TENANT_A],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await attacker.query("ROLLBACK");
    await attacker.end();
  });
});

describe("PHASE-064 W-248 L5 — the grants shape (the A5/A4 arms)", () => {
  it("the APPEND-ONLY pair carries INSERT+SELECT only; settings/suggestions carry S/I/U (NO DELETE on any of the four)", async () => {
    const su = await superuserClient();
    for (const table of AI_TABLES) {
      const { rows } = await su.query<{ privilege_type: string }>(
        `SELECT privilege_type FROM information_schema.role_table_grants
          WHERE grantee = 'erp_app' AND table_name = $1 AND privilege_type IN ('DELETE', 'INSERT', 'SELECT', 'UPDATE')`,
        [table],
      );
      const privs = rows.map((r) => r.privilege_type).sort();
      if (table === "ai_interactions" || table === "ai_cost_ledgers") {
        expect(
          privs,
          `${table} carries INSERT + SELECT ONLY (the append-only floor — an audit row is a fact, a cost line is never edited)`,
        ).toEqual(["INSERT", "SELECT"]);
      } else {
        expect(
          privs,
          `${table} carries S/I/U with NO DELETE (the retained-records discipline)`,
        ).toEqual(["INSERT", "SELECT", "UPDATE"]);
      }
    }
    await su.end();
  });
});

describe("PHASE-064 W-248 L6 — the 0234 seeds (the FIVE keys + the THREE flags)", () => {
  const FIVE_KEYS = [
    "ai.copilot.use",
    "ai.ocr.use",
    "ai.suggestions.review",
    "ai.settings.manage",
    "ai.audit.view",
  ];

  it("the FIVE keys exist; the drift count is 477 (the zero-drift floor)", async () => {
    const su = await superuserClient();
    const { rows } = await su.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM permissions",
    );
    expect(rows[0]?.n).toBe(512); // [dated 2026-12-21 — PHASE-068 W-331: the 0270_accrual_recurring_grants seed (W-319) landed the NINE 068 keys (matrix §3.44: the accrual engine, revenue recognition & recurring-commerce family — owner ALL NINE · accountant ALL NINE · sales the FOUR sales.* manage keys · viewer the TWO read keys) 503 → 512 — this reader's copy lagged the 068 waves, the W-189 all-pin-sites law honored at the gates wave (the full sweep surfaced what the per-wave touched-family gates could not)] // [dated 2026-12-20 — PHASE-067 W-315: the 0265_ifrs_ownership_grants seed (W-302) landed the NINE ifrs-ownership keys (matrix §3.43) 494 → 503 — this reader's copy lagged the 067 waves, the W-189 all-pin-sites law honored at the gates wave (the full sweep surfaced what the per-wave touched-family gates could not); the 494 before it was the W-298 re-anchor of the 0253 066 ifrs seed's 483 → 494]
    for (const key of FIVE_KEYS) {
      const found = await su.query<{ key: string }>(
        "SELECT key FROM permissions WHERE key = $1",
        [key],
      );
      expect(found.rows, `${key} seeded`).toHaveLength(1);
    }
    await su.end();
  });

  it("the role grants: owner ALL FIVE; accountant the THREE working keys; the other templates NONE", async () => {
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
    expect(byRole.get("accountant")).toBe(3);
    expect(byRole.has("sales")).toBe(false);
    expect(byRole.has("purchasing")).toBe(false);
    expect(byRole.has("warehouse")).toBe(false);
    expect(byRole.has("cashier")).toBe(false);
    expect(byRole.has("viewer")).toBe(false);
    expect(byRole.has("payroll_officer")).toBe(false);
    await su.end();
  });

  it("the THREE flags on business + enterprise; starter at the declared neutral zero (the F1 law; ALL underscore segments)", async () => {
    const su = await superuserClient();
    const flags = await su.query<{ key: string; feature_keys: string[] }>(
      `SELECT key, feature_keys FROM plans WHERE key IN ('starter', 'business', 'enterprise')`,
    );
    const byPlan = new Map(flags.rows.map((row) => [row.key, row.feature_keys]));
    expect(
      byPlan.get("business"),
      "business carries the three AI family flags",
    ).toEqual(expect.arrayContaining(["ai.copilot", "ai.ocr", "ai.suggest"]));
    expect(
      byPlan.get("enterprise"),
      "enterprise carries the three AI family flags",
    ).toEqual(expect.arrayContaining(["ai.copilot", "ai.ocr", "ai.suggest"]));
    const starter = byPlan.get("starter") ?? [];
    expect(
      starter,
      "starter carries NO AI flag (the declared neutral zero — the F1 law)",
    ).not.toContain("ai.copilot");
    expect(starter).not.toContain("ai.ocr");
    expect(starter).not.toContain("ai.suggest");
    await su.end();
  });
});

describe("PHASE-064 W-248 L8 — the OA-06 EXPLAIN budgets (the hot paths' own indexes)", () => {
  /**
   * The corpus law (the 050/059/060/062/063 world-building precedent):
   * the planner prefers seq scans over tiny tables AND over
   * non-selective probes — every register carries a realistic load with
   * SELECTIVITY on the probed axis (a realistic pending-fraction among
   * the suggestions corpus · a single actor among the interactions
   * corpus · the current period among the cost corpus) + ANALYZE
   * before the probes.
   */
  beforeAll(async () => {
    const su = await superuserClient();
    // The per-actor corpus law (the 063 L8 selectivity class, honored
    // from the first authoring): a working tenant's audit ledger has
    // MANY actors with a FEW calls each — 40 probe users × 10 calls
    // (the first run's flat 2-actor corpus let the planner serve the
    // per-user review off the (tenant, created_at) index + filter;
    // the reshaped corpus gives the actor axis its real selectivity).
    await su.query(
      `INSERT INTO users (id, email, full_name, password_hash, status)
       SELECT ('64010050-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              'ai-corpus-' || g || '@testerp.local', 'AI Corpus ' || g, 'x', 'ACTIVE'
         FROM generate_series(1, 40) g
       ON CONFLICT (id) DO NOTHING`,
    );
    // The interactions corpus: 400 calls across 40 actors × 10 each
    // over the newest-first window axis (the audit listing's own
    // shape — the per-actor selectivity the P2 probe demands).
    await su.query(
      `INSERT INTO ai_interactions (id, tenant_id, actor_user_id, feature, provider_id, model, disposition)
       SELECT ('64010020-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              $1,
              ('64010050-0000-4000-8000-' || lpad(((((g - 1) % 40) + 1))::text, 12, '0'))::uuid,
              (ARRAY['copilot','ocr','narration','voice'])[1 + (g % 4)],
              'scripted', 'corpus-' || (g % 8),
              CASE WHEN g % 5 = 0 THEN 'refused' ELSE 'answered' END
         FROM generate_series(1, 400) g`,
      [TENANT_A],
    );
    // The suggestions corpus: 400 staged rows across the four types
    // with the REALISTIC review-state distribution a working tenant
    // carries (the long accepted/rejected tail + the live pending
    // head: g%10=0 → 40 pending).
    await su.query(
      `INSERT INTO ai_suggestions (id, tenant_id, type, status, confidence)
       SELECT ('64010030-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              $1,
              (ARRAY['gl_account','bank_match','reorder_recommendation','ocr_invoice_draft'])[1 + (g % 4)],
              CASE WHEN g % 10 = 0 THEN 'pending'
                   WHEN g % 10 = 1 THEN 'dismissed'
                   WHEN g % 10 = 2 THEN 'rejected'
                   ELSE 'accepted' END,
              round((0.5 + ((g % 50)::numeric / 100)), 4)
         FROM generate_series(1, 400) g`,
      [TENANT_A],
    );
    // The cost corpus: 400 lines over the periods axis.
    await su.query(
      `INSERT INTO ai_cost_ledgers (id, tenant_id, feature, provider_id, model,
          input_tokens, output_tokens, cost_amount, period_start)
       SELECT ('64010040-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              $1, 'copilot', 'scripted', 'corpus-' || (g % 8),
              100 + g, 40 + (g % 30), 0.001 + (g % 40)::numeric / 10000,
              ('2027-01-01'::date + (((g % 12)) || ' months')::interval)::date
         FROM generate_series(1, 400) g`,
      [TENANT_A],
    );
    await su.query("ANALYZE ai_interactions");
    await su.query("ANALYZE ai_suggestions");
    await su.query("ANALYZE ai_cost_ledgers");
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

  it("P1 the audit listing rides ix_ai_interactions_tenant_created", async () => {
    const names = await indexesUsed(
      `SELECT * FROM ai_interactions
        WHERE tenant_id = '${TENANT_A}' AND created_at >= '2027-06-01'
        ORDER BY created_at DESC LIMIT 50`,
    );
    expect(names).toContain("ix_ai_interactions_tenant_created");
  });

  it("P2 the per-user review rides ix_ai_interactions_tenant_actor", async () => {
    const names = await indexesUsed(
      `SELECT * FROM ai_interactions
        WHERE tenant_id = '${TENANT_A}' AND actor_user_id = '64010050-0000-4000-8000-000000000005'
        ORDER BY created_at DESC LIMIT 50`,
    );
    expect(names).toContain("ix_ai_interactions_tenant_actor");
  });

  it("P3 the review board's queue rides ix_ai_suggestions_tenant_type_status", async () => {
    const names = await indexesUsed(
      `SELECT * FROM ai_suggestions
        WHERE tenant_id = '${TENANT_A}' AND type = 'gl_account' AND status = 'pending'
        ORDER BY created_at DESC LIMIT 50`,
    );
    expect(names).toContain("ix_ai_suggestions_tenant_type_status");
  });

  it("P4 the contextual lookup rides ix_ai_suggestions_tenant_target", async () => {
    const names = await indexesUsed(
      `SELECT * FROM ai_suggestions
        WHERE tenant_id = '${TENANT_A}' AND target_entity_type = 'supplier_invoice_line'
          AND target_entity_id = '64010030-0000-4000-8000-000000000005'`,
    );
    expect(names).toContain("ix_ai_suggestions_tenant_target");
  });

  it("P5 the cap check + the activity report's period probe rides ix_ai_cost_ledgers_tenant_period", async () => {
    const names = await indexesUsed(
      `SELECT sum(cost_amount) FROM ai_cost_ledgers
        WHERE tenant_id = '${TENANT_A}' AND period_start = '2027-05-01'`,
    );
    expect(names).toContain("ix_ai_cost_ledgers_tenant_period");
  });
});

