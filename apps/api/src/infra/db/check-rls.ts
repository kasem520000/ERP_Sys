/**
 * PHASE-002 CI checkers (PHASE-002 §2.3/§2.9), fail-closed:
 *
 * 1. RLS presence: every table in `public` bearing a `tenant_id` column must
 *    have FORCE RLS + the `tenant_isolation` policy (USING and WITH CHECK)
 *    applicable to `erp_app` (TENANT_ISOLATION §2); the platform table
 *    `tenants` additionally allows its documented id-based variant.
 *    PHASE-059 (W-153): the documented PLATFORM-VARIANT class — tables whose
 *    `tenant_id` is OPTIONAL CONTEXT (nullable, `ON DELETE SET NULL`), never
 *    tenant-owned data: `support_tickets` (the phase doc §2 item 9's own law:
 *    "Support-ticket and status tables are platform-scoped (not tenant RLS)").
 *    These carry FORCE RLS + the `platform_scope_only` policy whose BOTH
 *    USING and WITH CHECK predicates read `erp.platform_scope_active()` — the platform GUC the
 *    only axis, exactly like the no-tenant_id trust tables; the purge path
 *    never touches them (the offboarded tenant's FK SET NULLs, the row
 *    survives as platform evidence). Attacked by the platform-scope tests
 *    (a tenant GUC reads 0 rows).
 * 2. Catalog drift: every table in `public` must be documented in
 *    docs/database/ENTITY_CATALOG.md (README sync rule; MIGRATION_STRATEGY
 *    §6) — a migration creating an undocumented tenant-owned table fails
 *    the build.
 *
 * Consumers: the CI checker CLI (`scripts/check-rls.ts`), the local gate,
 * ci-db.yml, and the DB suite (negative proof: a probe table without the
 * policy is flagged, then passes after `erp.apply_tenant_policy()`).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { Client } from "pg";

/**
 * PHASE-002 CI checkers (PHASE-002 §2.3/§2.9), both fail-closed:
 *
 * 1. RLS presence: every table in `public` bearing a `tenant_id` column must
 *    have FORCE ROW LEVEL SECURITY + the `tenant_isolation` policy (USING and
 *    WITH CHECK) applicable to `erp_app` (TENANT_ISOLATION §2). The platform
 *    table `tenants` additionally allows its documented id-based variant;
 *    the PHASE-059 PLATFORM-VARIANT class (support_tickets — optional
 *    tenant CONTEXT, platform-scoped per the phase doc) carries the
 *    documented platform_scope-only variant instead.
 * 2. Catalog drift: every table in `public` must be documented in
 *    docs/database/ENTITY_CATALOG.md (README sync rule; MIGRATION_STRATEGY
 *    §6) — a migration creating an undocumented tenant-owned table fails
 *    the build.
 *
 * Runs after migrations in the ci-db workflow and from the local gate; the DB
 * suite additionally proves the checker itself: a probe table without the
 * policy is flagged (negative proof), then passes after
 * `erp.apply_tenant_policy()`.
 */

interface TableCheckRow {
  table_name: string;
  has_tenant_id: boolean;
  rls_enabled: boolean;
  rls_forced: boolean;
  /** concatenated USING expressions of the tenant_isolation policy (null: none) */
  policy_usings: string | null;
  /** concatenated WITH CHECK expressions (null: none) */
  policy_with_checks: string | null;
  /** true when the policy applies to erp_app */
  policy_applies_to_app: boolean | null;
  /** PHASE-059: concatenated USING of the platform_scope_only policy (null: none). */
  pv_policy_usings: string | null;
  /** PHASE-059: concatenated WITH CHECK of the platform_scope_only policy. */
  pv_policy_with_checks: string | null;
  /** PHASE-059: true when the platform_scope_only policy applies to erp_app. */
  pv_policy_applies_to_app: boolean | null;
  /** PHASE-024: true when the purge_path_delete policy applies to erp_migrate. */
  purge_delete_applies_to_migrate: boolean | null;
  /** PHASE-024: true when the purge_path_update policy applies to erp_migrate. */
  purge_update_applies_to_migrate: boolean | null;
}

export interface CheckResult {
  ok: boolean;
  violations: string[];
  catalogTables: string[];
}

const PLATFORM_TABLE = "tenants";

/**
 * PHASE-059 (W-153): the documented PLATFORM-VARIANT class — tables bearing
 * a NULLABLE `tenant_id` that is OPTIONAL CONTEXT, never tenant-owned data
 * (the phase doc §2 item 9: "Support-ticket and status tables are
 * platform-scoped (not tenant RLS)"). Members carry FORCE RLS + the
 * `platform_scope_only` policy whose BOTH USING and WITH CHECK read
 * `erp.platform_scope_active()` — the platform GUC the only axis; no
 * tenant-predicate expectations, no purge-path expectations (the offboarded
 * tenant's FK SET NULLs; the row survives as platform evidence). A new
 * member requires a dated row here + the ENTITY_CATALOG row + the
 * platform-scope attack arms — the same-increment law.
 *
 * PHASE-065 (W-268, dated 2026-12-17 — the class's platform-attribution
 * extension, disclosed): the Growth Platform family adds TWO members whose
 * `tenant_id` is a PLATFORM-OWNED attribution axis, not optional context —
 * `customer_health_scores` (ONE advisory row per tenant, D-13) and
 * `partner_tenant_links` (the attribution + RECORDED-CONSENT link, D-09).
 * Both are platform-scoped per the phase doc's own D-03 law (a tenant GUC
 * NEVER opens them; the platform GUC is the only policy axis) and both
 * carry the same platform_scope_only floor as the 059 class; the purge
 * path never touches them (the health row is platform evidence; the
 * partner link's tenant FK is ON DELETE RESTRICT — the offboarding flow
 * resolves links before the tenant, never a SET-NULL survival question).
 * Attacked by the growth-foundation platform arms (a tenant GUC reads 0
 * rows on both).
 */
const PLATFORM_VARIANT_TABLES = new Set([
  "support_tickets",
  "customer_health_scores",
  "partner_tenant_links",
]);

export async function runChecks(
  migrateUrl: string,
  entityCatalogPath: string,
): Promise<CheckResult> {
  const client = new Client({ connectionString: migrateUrl });
  await client.connect();

  const tables = await client.query<TableCheckRow>(`
    SELECT
      c.relname AS table_name,
      EXISTS (
        SELECT 1 FROM information_schema.columns col
        WHERE col.table_schema = 'public' AND col.table_name = c.relname
          AND col.column_name = 'tenant_id'
      ) AS has_tenant_id,
      c.relrowsecurity AS rls_enabled,
      c.relforcerowsecurity AS rls_forced,
      (
        SELECT string_agg(pol.qual, ' OR ') FROM pg_policies pol
        WHERE pol.schemaname = 'public' AND pol.tablename = c.relname
          AND pol.policyname = 'tenant_isolation'
      ) AS policy_usings,
      (
        SELECT string_agg(pol.with_check, ' OR ') FROM pg_policies pol
        WHERE pol.schemaname = 'public' AND pol.tablename = c.relname
          AND pol.policyname = 'tenant_isolation'
      ) AS policy_with_checks,
      (
        SELECT bool_or('erp_app' = ANY(pol.roles)) FROM pg_policies pol
        WHERE pol.schemaname = 'public' AND pol.tablename = c.relname
          AND pol.policyname = 'tenant_isolation'
      ) AS policy_applies_to_app,
      (
        SELECT string_agg(pol.qual, ' OR ') FROM pg_policies pol
        WHERE pol.schemaname = 'public' AND pol.tablename = c.relname
          AND pol.policyname = 'platform_scope_only'
      ) AS pv_policy_usings,
      (
        SELECT string_agg(pol.with_check, ' OR ') FROM pg_policies pol
        WHERE pol.schemaname = 'public' AND pol.tablename = c.relname
          AND pol.policyname = 'platform_scope_only'
      ) AS pv_policy_with_checks,
      (
        SELECT bool_or('erp_app' = ANY(pol.roles)) FROM pg_policies pol
        WHERE pol.schemaname = 'public' AND pol.tablename = c.relname
          AND pol.policyname = 'platform_scope_only'
      ) AS pv_policy_applies_to_app,
      (
        SELECT bool_or('erp_migrate' = ANY(pol.roles)) FROM pg_policies pol
        WHERE pol.schemaname = 'public' AND pol.tablename = c.relname
          AND pol.policyname = 'purge_path_delete'
      ) AS purge_delete_applies_to_migrate,
      (
        SELECT bool_or('erp_migrate' = ANY(pol.roles)) FROM pg_policies pol
        WHERE pol.schemaname = 'public' AND pol.tablename = c.relname
          AND pol.policyname = 'purge_path_update'
      ) AS purge_update_applies_to_migrate
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
    ORDER BY c.relname
  `);

  const violations: string[] = [];
  for (const row of tables.rows) {
    if (PLATFORM_VARIANT_TABLES.has(row.table_name)) {
      // The PHASE-059 platform-variant class: FORCE RLS + the
      // tenant_isolation-named policy with BOTH predicates
      // platform_scope_active(), applicable to erp_app — the documented
      // platform-scoped model (0193's platform_scope_only policy name).
      if (!row.rls_enabled || !row.rls_forced) {
        violations.push(
          `${row.table_name}: platform-variant table without RLS ENABLE+FORCE (the PHASE-059 documented model)`,
        );
      }
      const pvUsings = row.pv_policy_usings ?? "";
      const pvChecks = row.pv_policy_with_checks ?? "";
      if (
        row.pv_policy_usings === null
        || row.pv_policy_with_checks === null
        || row.pv_policy_applies_to_app !== true
        || !/platform_scope_active\(\)/.test(pvUsings)
        || !/platform_scope_active\(\)/.test(pvChecks)
      ) {
        violations.push(
          `${row.table_name}: the platform-variant floor is the platform_scope_only policy with platform_scope_active() on BOTH USING and WITH CHECK, applicable to erp_app (the PHASE-059 documented model)`,
        );
      }
      continue;
    }
    if (row.has_tenant_id) {
      if (!row.rls_enabled || !row.rls_forced) {
        violations.push(
          `${row.table_name}: tenant_id present but RLS not ENABLE+FORCE (TENANT_ISOLATION §2)`,
        );
      }
      if (row.policy_usings === null || row.policy_with_checks === null) {
        violations.push(
          `${row.table_name}: missing tenant_isolation policy (USING and WITH CHECK both required)`,
        );
      } else {
        const usings = row.policy_usings ?? "";
        const checks = row.policy_with_checks ?? "";
        if (row.policy_applies_to_app !== true) {
          violations.push(`${row.table_name}: policy does not apply to erp_app`);
        }
        const expected =
          row.table_name === PLATFORM_TABLE
            ? /current_tenant_id\(\)|platform_scope_active\(\)/
            : /tenant_id = erp\.current_tenant_id\(\)/;
        if (!expected.test(usings) || !expected.test(checks)) {
          violations.push(
            `${row.table_name}: policy predicate must match the documented macro (${row.table_name === PLATFORM_TABLE ? "id/platform variant" : "tenant_id = erp.current_tenant_id()"}), got USING=${usings}`,
          );
        }
      }
      // PHASE-024 (migration 0036): the explicit purge path — every
      // tenant-owned table carries `purge_path_delete` + `purge_path_update`
      // for erp_migrate (command-scoped; NO insert policy by design) so the
      // offboarding purge can reach exactly the GUC-named tenant's rows on
      // the migration-scope connection (DATA_PROTECTION §4 step 6).
      // Drift-checking the policies here keeps a future table from silently
      // shipping without them.
      if (row.table_name === "tenants") {
        // The id-keyed platform table: update-only (the OFFBOARDED marking).
        if (row.purge_update_applies_to_migrate !== true) {
          violations.push(
            `${row.table_name}: missing purge_path_update policy for erp_migrate (PHASE-024 purge path — the id-scoped tenants variant)`,
          );
        }
      } else if (
        row.purge_delete_applies_to_migrate !== true ||
        row.purge_update_applies_to_migrate !== true
      ) {
        violations.push(
          `${row.table_name}: missing purge_path_delete/purge_path_update policies for erp_migrate (PHASE-024 purge path — DATA_PROTECTION §4 step 6)`,
        );
      }
    }
  }

  // Catalog drift (README sync rule): public tables must be documented.
  const catalog = readFileSync(entityCatalogPath, "utf8");
  const catalogTables = [...catalog.matchAll(/^\s*\|\s*`([a-z0-9_]+)`/gm)].map(
    (match) => match[1] as string,
  );
  const documented = new Set(catalogTables);
  for (const row of tables.rows) {
    if (!documented.has(row.table_name)) {
      violations.push(
        `${row.table_name}: present in the database but missing from ENTITY_CATALOG.md (schema-docs sync rule, MIGRATION_STRATEGY §6)`,
      );
    }
  }

  await client.end();
  return { ok: violations.length === 0, violations, catalogTables };
}


/** Resolve ENTITY_CATALOG.md from the package or the monorepo root. */
function resolveEntityCatalog(): string {
  const candidates = [
    join(process.cwd(), "docs", "database", "ENTITY_CATALOG.md"),
    join(process.cwd(), "..", "..", "docs", "database", "ENTITY_CATALOG.md"),
  ];
  for (const candidate of candidates) {
    try {
      readFileSync(candidate);
      return candidate;
    } catch {
      // try the next candidate
    }
  }
  throw new Error(`ENTITY_CATALOG.md not found from ${process.cwd()}`);
}

/** CLI entry (scripts/check-rls.ts): exit code 1 on any violation. */
export async function main(): Promise<void> {
  const url = process.env.MIGRATE_DATABASE_URL;
  if (url === undefined || url === "") {
    throw new Error(
      "MIGRATE_DATABASE_URL is required (migrate/bootstrap role connection)",
    );
  }
  const result = await runChecks(url, resolveEntityCatalog());
  for (const violation of result.violations) {
    console.error(`[check-rls] VIOLATION ${violation}`);
  }
  console.log(
    `[check-rls] ${result.ok ? "OK" : "FAILED"} — ${result.catalogTables.length} catalog tables`,
  );
  if (!result.ok) {
    process.exitCode = 1;
  }
}
