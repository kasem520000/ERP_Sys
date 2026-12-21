import { beforeAll, describe, expect, it } from "vitest";

import { ensureTestDb, seedTenants, superuserClient, appClient, TENANT_A, TENANT_B } from "../test-db";

/**
 * PHASE-062 (W-209 — T-01, 2026-12-13) ·
 * `ux-foundation.db.spec` — THE UX Excellence & Document Design
 * FOUNDATION's structural + isolation + seeds + budgets spec (the W-193
 * pos-foundation precedent's shape; the master plan's §0b honest
 * inventory): the TWELVE new registers + the FOUR additive extensions +
 * the 0228 data-only grants block, proven at the migrated head.
 *
 * - U1 the structural floor: every register exists with tenant_id, RLS
 *   ENABLED + FORCE, the tenant policy applied (the A1–A10 family's
 *   registry arm);
 * - U2 the FOUR extensions: the report_views column-chooser/sort/default
 *   columns · the file_objects folder/supersedes columns · the
 *   print_templates designer columns · the notifications realtime
 *   delivery columns;
 * - U3 the category widening: both CHECK domains (notifications +
 *   notification_prefs) accept 'ux' (the union 25 → 26, the 0196
 *   same-increment law) and refuse an unknown member;
 * - U4 the constraint floors: the theme/numerals/density values · the
 *   bulk progress/finished shapes · the reprint-reason floor · the
 *   NULLS NOT DISTINCT draft dedupe · the paired checklist stamps ·
 *   the published/version shapes · the resolved shapes;
 * - U5 the RLS isolation: cross-tenant reads stay empty + cross-tenant
 *   writes refuse (the A2/A3 arms over the new registers);
 * - U6 the grants shape: the FIVE delete-less registers deny the
 *   app-role DELETE (the A5 arm — the append-only/history disciplines);
 * - U7 the 0228 seeds: the EIGHT keys + the drift 467 (the 062-era
 *   baseline; the standing count now 477 after the 064 W-248 five-key
 *   localization seed — the dated note at the assertion site) + the role
 *   grants (owner ALL EIGHT · accountant the print studio · sales the
 *   comments create) + the FOUR flags on business+enterprise (starter
 *   none — the F1 law);
 * - U8 the OA-06 EXPLAIN budgets: the new hot paths ride their
 *   dedicated indexes (the corpus law — a realistic load + ANALYZE
 *   before every probe).
 */

const UX_TABLES = [
  "user_ui_preferences",
  "tenant_branding",
  "document_drafts",
  "bulk_operations",
  "record_comments",
  "print_events",
  "barcode_label_templates",
  "onboarding_checklist_states",
  "changelog_entries",
  "problem_reports",
  "locale_packs",
  "sync_conflict_resolutions",
] as const;

/** The probe tenant's fixed ids (the corpus seeds them once). */
const UX_USER = "62000000-0000-4000-8000-000000000062";
const UX_USER_2 = "62000000-0000-4000-8000-000000000063";

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su);
  // The probe users (the plain users FK — one row per user; the
  // master-data-flows fixtures' own shape).
  await su.query(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, 'ux-foundation-a@testerp.local', 'UX Probe A', 'x', 'ACTIVE'),
            ($2, 'ux-foundation-b@testerp.local', 'UX Probe B', 'x', 'ACTIVE')
     ON CONFLICT (id) DO NOTHING`,
    [UX_USER, UX_USER_2],
  );
  await su.end();
});

describe("PHASE-062 W-209 U1 — the structural floor (the A1–A10 registry arm)", () => {
  it("every register exists with tenant_id + RLS ENABLED + FORCE + the tenant policy", async () => {
    const su = await superuserClient();
    for (const table of UX_TABLES) {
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

describe("PHASE-062 W-209 U2 — the FOUR additive extensions", () => {
  it("report_views carries columns/sort/is_default", async () => {
    const su = await superuserClient();
    const { rows } = await su.query<{ attname: string }>(
      `SELECT attname FROM pg_attribute
        WHERE attrelid = '"report_views"'::regclass
          AND attname IN ('columns', 'sort', 'is_default') AND NOT attisdropped`,
    );
    expect(rows.map((r) => r.attname).sort()).toEqual(["columns", "is_default", "sort"]);
    await su.end();
  });

  it("file_objects carries folder/supersedes; print_templates carries the designer columns; notifications carries the delivery columns", async () => {
    const su = await superuserClient();
    const files = await su.query<{ attname: string }>(
      `SELECT attname FROM pg_attribute
        WHERE attrelid = '"file_objects"'::regclass
          AND attname IN ('folder', 'supersedes') AND NOT attisdropped`,
    );
    expect(files.rows.map((r) => r.attname).sort()).toEqual(["folder", "supersedes"]);
    const templates = await su.query<{ attname: string }>(
      `SELECT attname FROM pg_attribute
        WHERE attrelid = '"print_templates"'::regclass
          AND attname IN ('doc_type', 'layout', 'watermark', 'draft_stamp', 'barcode_qr')
          AND NOT attisdropped`,
    );
    expect(templates.rows.map((r) => r.attname).sort()).toEqual([
      "barcode_qr",
      "doc_type",
      "draft_stamp",
      "layout",
      "watermark",
    ]);
    const notifs = await su.query<{ attname: string }>(
      `SELECT attname FROM pg_attribute
        WHERE attrelid = '"notifications"'::regclass
          AND attname IN ('delivered_at', 'seen_at', 'payload') AND NOT attisdropped`,
    );
    expect(notifs.rows.map((r) => r.attname).sort()).toEqual(["delivered_at", "payload", "seen_at"]);
    await su.end();
  });
});

describe("PHASE-062 W-209 U3 — the category widening (the 0196 same-increment law)", () => {
  it("both CHECK domains accept 'ux' and refuse an unknown member", async () => {
    const su = await superuserClient();
    await su.query(
      `INSERT INTO notifications (id, tenant_id, user_id, category, severity, title, body)
       VALUES ('62000001-0000-4000-8000-000000000062', $1, $2, 'ux', 'info',
               '{"ar":"تجربة","en":"probe"}'::jsonb, '{}'::jsonb)`,
      [TENANT_A, UX_USER],
    );
    await expect(
      su.query(
        `INSERT INTO notifications (id, tenant_id, user_id, category, severity, title, body)
         VALUES ('62000001-0000-4000-8000-000000000063', $1, $2, 'bogus', 'info',
                 '{"ar":"تجربة","en":"probe"}'::jsonb, '{}'::jsonb)`,
        [TENANT_A, UX_USER],
      ),
    ).rejects.toThrow();
    await expect(
      su.query(
        `INSERT INTO notification_prefs (id, tenant_id, user_id, category)
         VALUES ('62000002-0000-4000-8000-000000000063', $1, $2, 'bogus')`,
        [TENANT_A, UX_USER],
      ),
    ).rejects.toThrow();
    await su.query(
      `INSERT INTO notification_prefs (id, tenant_id, user_id, category)
       VALUES ('62000002-0000-4000-8000-000000000062', $1, $2, 'ux')`,
      [TENANT_A, UX_USER],
    );
    await su.end();
  });
});

describe("PHASE-062 W-209 U4 — the constraint floors", () => {
  it("the theme/numerals/density CHECKs refuse unknown members; one row per user", async () => {
    const su = await superuserClient();
    await su.query(
      `INSERT INTO user_ui_preferences (id, tenant_id, user_id) VALUES
         ('62000003-0000-4000-8000-000000000062', $1, $2)`,
      [TENANT_A, UX_USER],
    );
    await expect(
      su.query(
        `INSERT INTO user_ui_preferences (id, tenant_id, user_id, theme)
         VALUES ('62000003-0000-4000-8000-000000000063', $1, $2, 'neon')`,
        [TENANT_A, UX_USER],
      ),
    ).rejects.toThrow();
    await expect(
      su.query(
        `INSERT INTO user_ui_preferences (id, tenant_id, user_id)
         VALUES ('62000003-0000-4000-8000-000000000064', $1, $2)`,
        [TENANT_A, UX_USER],
      ),
    ).rejects.toThrow();
    await su.end();
  });

  it("the bulk operations floors: progress ≤ total, finished ⇒ terminal status, running ⇒ started", async () => {
    const su = await superuserClient();
    await su.query(
      `INSERT INTO bulk_operations (id, tenant_id, created_by, op, surface_key, target_ids,
         progress_done, progress_total, status)
       VALUES ('62000004-0000-4000-8000-000000000062', $1, $2, 'sales.invoices.approve',
         'sales.invoices', '[]'::jsonb, 0, 5, 'pending')`,
      [TENANT_A, UX_USER],
    );
    await expect(
      su.query(
        `INSERT INTO bulk_operations (id, tenant_id, created_by, op, surface_key, target_ids,
           progress_done, progress_total)
         VALUES ('62000004-0000-4000-8000-000000000063', $1, $2, 'sales.invoices.approve',
           'sales.invoices', '[]'::jsonb, 6, 5)`,
        [TENANT_A, UX_USER],
      ),
    ).rejects.toThrow();
    await expect(
      su.query(
        `INSERT INTO bulk_operations (id, tenant_id, created_by, op, surface_key, target_ids, status, finished_at)
         VALUES ('62000004-0000-4000-8000-000000000064', $1, $2, 'sales.invoices.approve',
           'sales.invoices', '[]'::jsonb, 'pending', now())`,
        [TENANT_A, UX_USER],
      ),
    ).rejects.toThrow();
    await su.end();
  });

  it("the print events floor: a reprint REQUIRES a reason (FD-26's own gate)", async () => {
    const su = await superuserClient();
    await expect(
      su.query(
        `INSERT INTO print_events (id, tenant_id, printed_by, kind, document_type, document_id)
         VALUES ('62000005-0000-4000-8000-000000000062', $1, $2, 'REPRINT', 'invoice', $3)`,
        [TENANT_A, UX_USER, TENANT_A],
      ),
    ).rejects.toThrow();
    await su.query(
      `INSERT INTO print_events (id, tenant_id, printed_by, kind, document_type, document_id, reason)
       VALUES ('62000005-0000-4000-8000-000000000063', $1, $2, 'REPRINT', 'invoice', $3, 'customer lost the original')`,
      [TENANT_A, UX_USER, TENANT_A],
    );
    await su.end();
  });

  it("the drafts dedupe: NULLS NOT DISTINCT over (tenant, user, surface, entity)", async () => {
    const su = await superuserClient();
    await su.query(
      `INSERT INTO document_drafts (id, tenant_id, user_id, surface_key, entity_id, payload)
       VALUES ('62000006-0000-4000-8000-000000000062', $1, $2, 'sales.invoices.new', NULL, '{}'::jsonb)`,
      [TENANT_A, UX_USER],
    );
    await expect(
      su.query(
        `INSERT INTO document_drafts (id, tenant_id, user_id, surface_key, entity_id, payload)
         VALUES ('62000006-0000-4000-8000-000000000063', $1, $2, 'sales.invoices.new', NULL, '{}'::jsonb)`,
        [TENANT_A, UX_USER],
      ),
    ).rejects.toThrow();
    await su.end();
  });

  it("the onboarding paired stamps + the completed rollup floor", async () => {
    const su = await superuserClient();
    await expect(
      su.query(
        `INSERT INTO onboarding_checklist_states (id, tenant_id, user_id, item_created)
         VALUES ('62000007-0000-4000-8000-000000000062', $1, $2, true)`,
        [TENANT_A, UX_USER],
      ),
    ).rejects.toThrow();
    await expect(
      su.query(
        `INSERT INTO onboarding_checklist_states (id, tenant_id, user_id, completed_at)
         VALUES ('62000007-0000-4000-8000-000000000063', $1, $2, now())`,
        [TENANT_A, UX_USER],
      ),
    ).rejects.toThrow();
    await su.end();
  });

  it("the changelog published shape + the problem reports resolved shape", async () => {
    const su = await superuserClient();
    await expect(
      su.query(
        `INSERT INTO changelog_entries (id, tenant_id, entry_version, title, is_published)
         VALUES ('62000008-0000-4000-8000-000000000062', $1, '1.0.0',
           '{"ar":"إصدار","en":"Release"}'::jsonb, true)`,
        [TENANT_A],
      ),
    ).rejects.toThrow();
    await expect(
      su.query(
        `INSERT INTO problem_reports (id, tenant_id, user_id, screen_route, description, status)
         VALUES ('62000009-0000-4000-8000-000000000062', $1, $2, '/sales/invoices', 'button stuck', 'RESOLVED')`,
        [TENANT_A, UX_USER],
      ),
    ).rejects.toThrow();
    await su.end();
  });
});

describe("PHASE-062 W-209 U5 — the RLS isolation (the A2/A3 arms over the new registers)", () => {
  it("a tenant GUC sees only its own rows; a foreign GUC never reads them; no GUC reads nothing", async () => {
    const su = await superuserClient();
    await su.query(
      `INSERT INTO record_comments (id, tenant_id, created_by, record_type, record_id, body)
       VALUES ('6200000a-0000-4000-8000-000000000062', $1, $2, 'sales_invoice', $3, 'probe comment')`,
      [TENANT_A, UX_USER, TENANT_A],
    );
    await su.end();

    const own = await appClient();
    await own.query("BEGIN");
    await own.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_A]);
    const ownRows = await own.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM record_comments WHERE record_id = $1",
      [TENANT_A],
    );
    expect(ownRows.rows[0]?.n).toBe(1);
    await own.query("COMMIT");
    await own.query("BEGIN");
    await own.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_B]);
    const otherRows = await own.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM record_comments WHERE record_id = $1",
      [TENANT_A],
    );
    expect(otherRows.rows[0]?.n).toBe(0);
    await own.query("COMMIT");
    await own.end();
    // A2: no GUC → fail closed.
    const fresh = await appClient();
    const noGuc = await fresh.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM record_comments",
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
        `INSERT INTO record_comments (id, tenant_id, created_by, record_type, record_id, body)
         VALUES ('6200000a-0000-4000-8000-000000000063', $1, $2, 'sales_invoice', $3, 'injected')`,
        [TENANT_A, UX_USER, TENANT_A],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await attacker.query("ROLLBACK");
    await attacker.end();
  });
});

describe("PHASE-062 W-209 U6 — the grants shape (the A5 arm)", () => {
  it("the delete-less registers deny the app-role DELETE; print_events is append-only S/I; the rest allow full CRUD", async () => {
    const su = await superuserClient();
    const iuTables = ["bulk_operations", "record_comments", "problem_reports", "sync_conflict_resolutions"];
    for (const table of [...iuTables, "print_events", "user_ui_preferences"]) {
      const { rows } = await su.query<{ privilege_type: string }>(
        `SELECT privilege_type FROM information_schema.role_table_grants
          WHERE grantee = 'erp_app' AND table_name = $1 AND privilege_type IN ('DELETE', 'INSERT', 'SELECT', 'UPDATE')`,
        [table],
      );
      const privs = rows.map((r) => r.privilege_type).sort();
      if (table === "print_events") {
        expect(privs, `${table} carries SELECT/INSERT only (append-only)`).toEqual(["INSERT", "SELECT"]);
      } else if (iuTables.includes(table)) {
        expect(privs, `${table} carries no app-role DELETE`).toEqual(["INSERT", "SELECT", "UPDATE"]);
      } else {
        expect(privs, `${table} carries full CRUD`).toEqual(["DELETE", "INSERT", "SELECT", "UPDATE"]);
      }
    }
    await su.end();
  });
});

describe("PHASE-062 W-209 U7 — the 0228 seeds (the EIGHT keys + the FOUR flags)", () => {
  const EIGHT_KEYS = [
    "ux.print-templates.manage",
    "ux.labels.manage",
    "ux.comments.create",
    "ux.comments.moderate",
    "ux.bulk-operations.execute",
    "ux.attachments.manage",
    "platform.branding.manage",
    "platform.locales.manage",
  ];

  it("the EIGHT keys exist; the drift count is 477 (the zero-drift floor)", async () => {
    // [dated 2026-12-16 — PHASE-064 W-248: the 0234_ai_grants seed landed the FIVE
    // ai.* keys (ai.copilot.use · ai.ocr.use · ai.suggestions.review ·
    // ai.settings.manage · ai.audit.view) 472 → 477 — THIS reader copy extends
    // in the SAME increment (the W-134 mirror class honored from the FIRST
    // increment, never a re-learned lag).]
    const su = await superuserClient();
    const { rows } = await su.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM permissions",
    );
    // [dated 2026-12-14 — PHASE-063 W-230: the 0231_localization_grants seed
    // (this wave) landed the FIVE localization.* keys 467 → 472 — THIS
    // reader's copy extends in the SAME increment (the W-134 mirror class
    // honored from the FIRST increment; the 467 that was this spec's OWN
    // zero-drift floor at W-209 is now the 062-era baseline, kept in the
    // history above).]
    // [dated 2026-12-17 — PHASE-065 W-268: the 0239_growth_grants seed landed
    // the SIX growth-plane keys 477 → 483 (platform_admin template only,
    // matrix §3.41) — the pin extended at the W-271 verification window
    // (the W-268 window's gate list missed this reader — the W-189 lag
    // class, disclosed; the branding fallback's W-271 touch of the ux
    // family re-ran this spec and caught it), re-proven in the same
    // increment.]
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
    for (const key of EIGHT_KEYS) {
      const found = await su.query<{ key: string }>(
        "SELECT key FROM permissions WHERE key = $1",
        [key],
      );
      expect(found.rows, `${key} seeded`).toHaveLength(1);
    }
    await su.end();
  });

  it("the role grants: owner ALL EIGHT; accountant the print studio; sales the comments create", async () => {
    const su = await superuserClient();
    const grants = await su.query<{ role_key: string; n: number }>(
      `SELECT r.key AS role_key, count(*)::int AS n
         FROM role_permissions rp
         JOIN roles r ON r.id = rp.role_id
         JOIN permissions p ON p.key = rp.permission_id
        WHERE r.tenant_id IS NULL AND p.key = ANY($1)
        GROUP BY r.key`,
      [EIGHT_KEYS],
    );
    const byRole = new Map(grants.rows.map((row) => [row.role_key, row.n]));
    expect(byRole.get("owner")).toBe(8);
    expect(byRole.get("accountant")).toBe(1);
    expect(byRole.get("sales")).toBe(1);
    expect(byRole.has("cashier")).toBe(false);
    expect(byRole.has("warehouse")).toBe(false);
    expect(byRole.has("viewer")).toBe(false);
    await su.end();
  });

  it("the FOUR flags on business + enterprise; starter at the declared neutral zero (the F1 law)", async () => {
    const su = await superuserClient();
    const { rows } = await su.query<{ key: string; feature_keys: string[] }>(
      "SELECT key, feature_keys FROM plans WHERE key IN ('starter', 'business', 'enterprise')",
    );
    const byPlan = new Map(rows.map((row) => [row.key, row.feature_keys]));
    for (const flag of [
      "ux.excellence_suite",
      "ux.print_studio",
      "platform.theming.branding",
      "platform.theming.locales",
    ]) {
      expect(byPlan.get("starter")).not.toContain(flag);
      expect(byPlan.get("business")).toContain(flag);
      expect(byPlan.get("enterprise")).toContain(flag);
    }
    await su.end();
  });
});

describe("PHASE-062 W-209 U8 — the OA-06 EXPLAIN budgets (the hot paths' own indexes)", () => {
  /**
   * The corpus law (the 050/059/060 world-building precedent): the
   * planner prefers seq scans over tiny tables — every register carries
   * a realistic load + ANALYZE before the probes.
   */
  beforeAll(async () => {
    const su = await superuserClient();
    // The corpus law (the 050/059/060 world-building precedent): the
    // planner prefers seq scans over tiny tables AND over non-selective
    // probes — every register carries a realistic load with SELECTIVITY
    // on the probed axis (40 distinct records, 20 undelivered rows among
    // 400) + ANALYZE before the probes.
    await su.query(
      `INSERT INTO bulk_operations (id, tenant_id, created_by, op, surface_key, target_ids, status, progress_done, progress_total)
       SELECT ('620000b0-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              $1, $2, 'sales.invoices.approve', 'sales.invoices', '[]'::jsonb,
              CASE WHEN g % 4 = 0 THEN 'completed' ELSE 'pending' END, 0, 5
         FROM generate_series(1, 400) g`,
      [TENANT_A, UX_USER],
    );
    await su.query(
      `INSERT INTO record_comments (id, tenant_id, created_by, record_type, record_id, body)
       SELECT ('620000c0-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              $1, $2, 'sales_invoice',
              ('62000c00-0000-4000-8000-' || lpad((g % 40)::text, 12, '0'))::uuid,
              'تعليق رقم ' || g
         FROM generate_series(1, 400) g`,
      [TENANT_A, UX_USER],
    );
    await su.query(
      `INSERT INTO print_events (id, tenant_id, printed_by, kind, document_type, document_id)
       SELECT ('620000d0-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              $1, $2, 'PRINT', 'invoice',
              ('62000d00-0000-4000-8000-' || lpad((g % 40)::text, 12, '0'))::uuid
         FROM generate_series(1, 400) g`,
      [TENANT_A, UX_USER],
    );
    await su.query(
      `INSERT INTO notifications (id, tenant_id, user_id, category, severity, title, body, delivered_at)
       SELECT ('620000e0-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              $1, $2, 'ux', 'info',
              '{"ar":"عنوان","en":"title"}'::jsonb, '{}'::jsonb,
              CASE WHEN g % 20 = 0 THEN NULL ELSE now() END
         FROM generate_series(1, 400) g`,
      [TENANT_A, UX_USER],
    );
    // The preferences corpus users (the FK floor: the users exist first).
    await su.query(
      `INSERT INTO users (id, email, full_name, password_hash, status)
       SELECT ('6200000f-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              'ux-corpus-' || g || '@testerp.local', 'UX Corpus ' || g, 'x', 'ACTIVE'
         FROM generate_series(1, 2000) g
       ON CONFLICT (id) DO NOTHING`,
    );
    await su.query(
      `INSERT INTO user_ui_preferences (id, tenant_id, user_id)
       SELECT ('62000f00-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid,
              $1, ('6200000f-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid
         FROM generate_series(1, 2000) g
        WHERE NOT EXISTS (
          SELECT 1 FROM user_ui_preferences p
           WHERE p.user_id = ('6200000f-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid
        )`,
      [TENANT_A],
    );
    await su.query("ANALYZE bulk_operations");
    await su.query("ANALYZE record_comments");
    await su.query("ANALYZE print_events");
    await su.query("ANALYZE notifications");
    await su.query("ANALYZE user_ui_preferences");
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

  it("P1 the bulk history scan rides ix_bulk_operations_tenant_status_created", async () => {
    const names = await indexesUsed(
      `SELECT * FROM bulk_operations WHERE tenant_id = '${TENANT_A}' AND status = 'pending' ORDER BY created_at DESC LIMIT 50`,
    );
    expect(names).toContain("ix_bulk_operations_tenant_status_created");
  });

  it("P2 the record timeline scan rides ix_record_comments_record_created", async () => {
    const names = await indexesUsed(
      `SELECT * FROM record_comments WHERE tenant_id = '${TENANT_A}' AND record_type = 'sales_invoice' AND record_id = '62000c00-0000-4000-8000-000000000005' ORDER BY created_at`,
    );
    expect(names).toContain("ix_record_comments_record_created");
  });

  it("P3 the print history scan rides ix_print_events_tenant_document", async () => {
    const names = await indexesUsed(
      `SELECT * FROM print_events WHERE tenant_id = '${TENANT_A}' AND document_type = 'invoice' AND document_id = '62000d00-0000-4000-8000-000000000005' ORDER BY created_at DESC`,
    );
    expect(names).toContain("ix_print_events_tenant_document");
  });

  it("P4 the realtime unread scan rides ix_notifications_tenant_user_delivered", async () => {
    const names = await indexesUsed(
      `SELECT * FROM notifications WHERE tenant_id = '${TENANT_A}' AND user_id = '${UX_USER}' AND delivered_at IS NULL ORDER BY created_at DESC LIMIT 50`,
    );
    expect(names).toContain("ix_notifications_tenant_user_delivered");
  });

  it("P5 the user preferences seam rides uq_user_ui_preferences_user", async () => {
    const names = await indexesUsed(
      `SELECT * FROM user_ui_preferences WHERE user_id = '6200000f-0000-4000-8000-000000000010'`,
    );
    expect(names.some((n) => n.includes("user_ui_preferences_user"))).toBe(true);
  });
});
