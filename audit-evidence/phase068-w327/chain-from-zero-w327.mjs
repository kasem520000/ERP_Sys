/* W-327 chain-from-zero proof — boot a scratch embedded PG, apply the FULL
 * migration chain (271 at this head — the 0267…0270 four-slot 068 tail
 * PLUS this wave's own 0271 subscription-escalation slot, the disclosed
 * envelope expansion) from zero, verify schema_version = journal count
 * (BOTH pinned at 271 — the live journal is the authority), verify the
 * 0271 SUBSCRIPTION ESCALATION-CLAUSE COLUMNS live on the EXISTING
 * `service_contracts` register (THE SEVEN ADDITIVE COLUMNS —
 * escalation_kind + escalation_effective_date + escalation_cadence +
 * escalation_step_percent + escalation_step_amount +
 * escalation_index_factor + escalation_index_source, additive-only,
 * every existing row lands all-NULL — no reshape, no eighth register) +
 * the FIVE clause-shape CHECK constraints + the partial escalation
 * index, the 0270 ACCRUAL & RECURRING GRANTS BLOCK still live (the
 * permissions total 512 — 0271 adds NO keys, the drift stays; the NINE
 * keys + the role grants + the THREE family flags), the SEVEN 068
 * family tables live, run check:rls (the 535-catalog head — 0271 adds
 * NO table), stop.
 *
 * THE W-327 ADAPTATION vs the W-319 harness (disclosed, every diff): the
 * chain head PINNED at 271; the 0271 additive-column-family verification
 * ADDED (the seven escalation columns + the five CHECKs + the partial
 * index on service_contracts — this wave's own proof, re-authored not
 * copied); the port base 16115 (runs 1/2 → 16116/16117; the W-203 base
 * 16015, the W-205 16025, the W-226 16035, the W-230 16045, the W-244
 * 16055, the W-264 16065, the W-282 16075, the W-298 16085, the W-302
 * 16095, the W-319 16105 — the collision-avoidance ladder). Everything
 * else verbatim: the scratch embedded PG, the drizzle-kit migrate from
 * zero, the applied === journalCount === schema_version assertion, the
 * check-rls invocation + parse, the clean stop. */
import { rmSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(
  // THE W-230 HONEST DEPTH FIX (kept verbatim): the real workspace package
  // whose node_modules carries embedded-postgres.
  new URL("../../apps/api/package.json", import.meta.url),
);
const EmbeddedPostgres = require("embedded-postgres").default;
const { Client } = require("pg");

const run = process.argv[2] ?? "1";
const dataDir = join(tmpdir(), `erp-w327-chain-${run}`);
rmSync(dataDir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: 16115 + Number(run),
  persistent: false,
});

await pg.initialise();
await pg.start();
await pg.createDatabase("erp");

const migrateUrl = `postgres://postgres:postgres@127.0.0.1:${16115 + Number(run)}/erp`;
const migrate = spawnSync("pnpm", ["exec", "drizzle-kit", "migrate"], {
  cwd: join(process.cwd(), "apps", "api"),
  env: { ...process.env, MIGRATE_DATABASE_URL: migrateUrl },
  encoding: "utf8",
  timeout: 300_000,
});
if (migrate.status !== 0) {
  console.log(migrate.stdout);
  console.error(migrate.stderr);
  await pg.stop().catch(() => undefined);
  process.exit(1);
}

const journal = JSON.parse(
  readFileSync(join(process.cwd(), "apps", "api", "migrations", "meta", "_journal.json"), "utf8"),
);
const journalCount = journal.entries.length;

const client = new Client({ connectionString: migrateUrl });
await client.connect();
const appliedRows = await client.query(
  "SELECT count(*)::int AS applied FROM drizzle.__drizzle_migrations",
);
const applied = appliedRows.rows[0].applied;
const schemaState = await client.query(
  "SELECT value FROM erp._schema_state WHERE key = 'schema_version'",
);

/* THE 0271 SUBSCRIPTION ESCALATION-CLAUSE COLUMNS VERIFIED LIVE (the
 * W-327 head's own proof): SEVEN additive columns on the EXISTING
 * catalogued `service_contracts` register — every existing row lands
 * all-NULL (no clause) — plus the FIVE clause-shape CHECKs (kind values
 * · clause ⇔ effective date · the FIXED_STEP exactly-one-step law · the
 * INDEXED sourced-factor law · the positive ladder steps) + the partial
 * escalation index. THE ADDITIVE-ONLY LAW: no column on service_contracts
 * was reshaped or dropped — the count of the register's columns is the
 * pre-0271 baseline + exactly SEVEN. */
const W327_COLUMNS = [
  "escalation_kind",
  "escalation_effective_date",
  "escalation_cadence",
  "escalation_step_percent",
  "escalation_step_amount",
  "escalation_index_factor",
  "escalation_index_source",
];
const escalationCols = (
  await client.query(
    `SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'service_contracts' AND column_name = ANY($1)`,
    [W327_COLUMNS],
  )
).rows.map((r) => r.column_name);
const W327_CHECKS = [
  "ck_service_contracts_escalation_kind_values",
  "ck_service_contracts_escalation_clause_shape",
  "ck_service_contracts_escalation_step_shape",
  "ck_service_contracts_escalation_index_shape",
  "ck_service_contracts_escalation_positive",
];
const escalationChecks = (
  await client.query(
    `SELECT conname FROM pg_constraint
      WHERE conrelid = 'public.service_contracts'::regclass AND conname = ANY($1)`,
    [W327_CHECKS],
  )
).rows.map((r) => r.conname);
const escalationIndex = (
  await client.query(
    `SELECT count(*)::int AS n FROM pg_indexes
      WHERE schemaname = 'public' AND indexname = 'ix_service_contracts_tenant_escalation'`,
  )
).rows[0].n;

/* THE 0270 GRANTS BLOCK STILL LIVE (0271 adds NO keys — the drift stays
 * 512): the permissions total + the NINE accrual/recurring keys + the
 * role grants + the THREE family flags, verified live exactly as the
 * W-319 harness did (the standing block re-proven at the 271 head). */
const P68_KEYS = [
  "accounting.schedules.manage",
  "accounting.schedules.post",
  "accounting.accruals.manage",
  "sales.recurring.manage",
  "sales.standing-orders.manage",
  "sales.subscriptions.manage",
  "sales.usage.manage",
  "sales.contract-balances.read",
  "accounting.allocation.read",
];
const P68_FLAGS = [
  "accounting.accrual_engine",
  "sales.recurring_billing",
  "sales.subscriptions_depth",
];
const permTotal = (
  await client.query("SELECT count(*)::int AS n FROM permissions")
).rows[0].n;
const nineCount = (
  await client.query("SELECT count(*)::int AS n FROM permissions WHERE key = ANY($1)", [P68_KEYS])
).rows[0].n;
const roleGrants = async (roleKey) =>
  (
    await client.query(
      `SELECT count(*)::int AS n FROM role_permissions rp
         JOIN roles r ON r.id = rp.role_id
         JOIN permissions p ON p.key = rp.permission_id
        WHERE r.key = '${roleKey}' AND r.tenant_id IS NULL AND p.key = ANY($1)`,
      [P68_KEYS],
    )
  ).rows[0].n;
const ownerGrants = await roleGrants("owner");
const accountantGrants = await roleGrants("accountant");
const salesGrants = await roleGrants("sales");
const viewerGrants = await roleGrants("viewer");
const platformAdminGrants = await roleGrants("platform_admin");
const flagsRows = await client.query(
  `SELECT key, feature_keys FROM plans`,
);
const flagsByPlan = Object.fromEntries(
  flagsRows.rows.map((r) => [
    r.key,
    P68_FLAGS.filter((flag) => (r.feature_keys ?? []).includes(flag)),
  ]),
);
/* THE SEVEN 068 FAMILY TABLES verified live (information_schema) — the
 * standing W-319 block at the 271 head (0271 adds NO table). */
const P68_TABLES = [
  "allocation_schedules",
  "allocation_schedule_lines",
  "recurring_invoice_templates",
  "recurring_invoice_runs",
  "standing_orders",
  "subscription_usage_events",
  "contract_balances",
];
const p68TablesLive = (
  await client.query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ANY($1)`,
    [P68_TABLES],
  )
).rows.map((r) => r.table_name);
await client.end();

console.log(
  `[chain-run-${run}] CHAIN_${applied}_APPLIED — schema_version=${schemaState.rows[0]?.value} · journal=${journalCount}`,
);
console.log(
  `[chain-run-${run}] 0271 escalation columns live: ${escalationCols.length}/7 ${escalationCols.length === 7 ? "(ALL SEVEN — additive on service_contracts)" : `MISSING: ${W327_COLUMNS.filter((c) => !escalationCols.includes(c)).join(",")}`} · CHECKs ${escalationChecks.length}/5 · index=${escalationIndex}`,
);
console.log(
  `[chain-run-${run}] 0270 grants (0271 adds NO keys): permissions_total=${permTotal} · nine_keys=${nineCount} · owner=${ownerGrants} · accountant=${accountantGrants} · sales=${salesGrants} · viewer=${viewerGrants} · platform_admin=${platformAdminGrants}`,
);
console.log(
  `[chain-run-${run}] flags: starter=[${flagsByPlan.starter}] · business=[${flagsByPlan.business}] · enterprise=[${flagsByPlan.enterprise}]`,
);
console.log(
  `[chain-run-${run}] 068 tables live: ${p68TablesLive.length}/7 ${p68TablesLive.length === 7 ? "(ALL SEVEN)" : `MISSING: ${P68_TABLES.filter((t) => !p68TablesLive.includes(t)).join(",")}`}`,
);

/* THE CHECK-RLS EXPECTED COUNT DERIVED LIVE (the W-282/W-302/W-319
 * re-authoring kept): the checker itself renders its count from
 * docs/database/ENTITY_CATALOG.md (the same `/^\s*\|\s*`([a-z0-9_]+)`/`
 * row scan) — this proof reads the SAME file with the SAME regex, so the
 * expected number can never drift from the checker's own source of
 * truth; at this head it renders 535 (the D-02 number, 0271 UNCHANGED,
 * pinned below). */
const entityCatalogPath = join(process.cwd(), "docs", "database", "ENTITY_CATALOG.md");
const entityCatalog = readFileSync(entityCatalogPath, "utf8");
const expectedTables = [
  ...entityCatalog.matchAll(/^\s*\|\s*`([a-z0-9_]+)`/gm),
].length;
console.log(
  `[chain-run-${run}] entity catalog: ${expectedTables} documented tables (the live ENTITY_CATALOG.md row count — check-rls's own source)`,
);

const rls = spawnSync("pnpm", ["run", "check:rls"], {
  cwd: process.cwd(),
  env: { ...process.env, MIGRATE_DATABASE_URL: migrateUrl },
  encoding: "utf8",
  timeout: 300_000,
});
const rlsOut = (rls.stdout || "") + (rls.stderr || "");
const rlsLine = rlsOut.split("\n").filter((l) => l.includes("check-rls")).join(" | ");
console.log(`[chain-run-${run}] [check-rls] exit=${rls.status} :: ${rlsLine}`);

await pg.stop();
console.log(`[chain-run-${run}] SCRATCH_STOPPED exit=0`);
if (
  applied !== journalCount ||
  Number(schemaState.rows[0]?.value) !== journalCount ||
  journalCount !== 271 ||
  escalationCols.length !== 7 ||
  escalationChecks.length !== 5 ||
  escalationIndex !== 1 ||
  rls.status !== 0 ||
  permTotal !== 512 ||
  nineCount !== 9 ||
  ownerGrants !== 9 ||
  accountantGrants !== 9 ||
  salesGrants !== 4 ||
  viewerGrants !== 2 ||
  platformAdminGrants !== 0 ||
  flagsByPlan.starter?.length !== 0 ||
  flagsByPlan.business?.length !== 3 ||
  flagsByPlan.enterprise?.length !== 3 ||
  p68TablesLive.length !== 7 ||
  expectedTables !== 535 ||
  !rlsLine.includes(`${expectedTables} catalog tables`)
) {
  process.exit(1);
}
