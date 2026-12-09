/* W-153 chain-from-zero proof — boot a scratch embedded PG, apply the
 * FULL migration chain (195) from zero, verify schema_version = journal
 * count, verify the PHASE-059 tables (10/10) + the catalog, run
 * check-rls, stop. Run twice (chain-from-zero-1 / -2). */
import { rmSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(
  new URL("../../apps/api/package.json", import.meta.url),
);
const ROOT = new URL("../..", import.meta.url).pathname; // the repo root
const API = join(ROOT, "apps", "api");
const EmbeddedPostgres = require("embedded-postgres").default;
const { Client } = require("pg");

const run = process.argv[2] ?? "1";
const dataDir = join(tmpdir(), `erp-w153-chain-${run}`);
rmSync(dataDir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: 16590 + Number(run),
  persistent: false,
});

await pg.initialise();
await pg.start();
await pg.createDatabase("erp");

const migrateUrl = `postgres://postgres:postgres@127.0.0.1:${16590 + Number(run)}/erp`;
const migrate = spawnSync("pnpm", ["exec", "drizzle-kit", "migrate"], {
  cwd: API,
  env: { ...process.env, MIGRATE_DATABASE_URL: migrateUrl, PATH: process.env.PATH },
  encoding: "utf8",
  timeout: 300_000,
});
if (migrate.status !== 0) {
  console.error(`[chain-run-${run}] MIGRATE FAILED:\n${migrate.stdout}\n${migrate.stderr}`);
  await pg.stop();
  process.exit(1);
}

const journal = JSON.parse(
  readFileSync(
    join(API, "migrations", "meta", "_journal.json"),
    "utf8",
  ),
);
const journalCount = journal.entries.length;

const client = new Client({ connectionString: migrateUrl });
await client.connect();
const versionRows = await client.query(
  "SELECT count(*)::int AS applied FROM drizzle.__drizzle_migrations",
);
const applied = versionRows.rows[0].applied;
const catalogTables = await client.query(
  "SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public'",
);
const phase059Tables = await client.query(
  `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('tenant_backup_jobs','tenant_export_jobs','support_tickets','support_ticket_messages','status_components','status_incidents','kb_articles','tenant_quotas','archival_jobs','finops_cost_records')`,
);
const permsCount = await client.query(
  `SELECT count(*)::int AS n FROM permissions`,
);
const adminGrants = await client.query(
  `SELECT count(*)::int AS n FROM role_permissions rp JOIN roles r ON r.id = rp.role_id
    WHERE r.tenant_id IS NULL AND r.key = 'platform_admin' AND rp.permission_id LIKE 'platform.%' AND rp.permission_id IN ('platform.backups','platform.exports','platform.quotas','platform.jobs','platform.support','platform.status','platform.kb','platform.finops','platform.archival','platform.sandboxes')`,
);
const opsFlag = await client.query(
  `SELECT count(*)::int AS n FROM plans WHERE 'platform.ops_console' = ANY(feature_keys)`,
);
await client.end();

console.log(`[chain-run-${run}] CHAIN_${applied}_APPLIED — schema_version=${applied} · journal=${journalCount}`);
console.log(`[chain-run-${run}] catalog tables=${catalogTables.rows[0].n} · PHASE-059 tables=${phase059Tables.rows[0].n}/10`);
console.log(`[chain-run-${run}] permissions=${permsCount.rows[0].n} · platform_admin ops grants=${adminGrants.rows[0].n}/10 · plans with platform.ops_console=${opsFlag.rows[0].n}/2`);

const rls = spawnSync("pnpm", ["run", "check:rls"], {
  cwd: ROOT,
  env: { ...process.env, MIGRATE_DATABASE_URL: migrateUrl, PATH: process.env.PATH },
  encoding: "utf8",
  timeout: 300_000,
});
const rlsOut = (rls.stdout || "") + (rls.stderr || "");
const rlsLine = rlsOut.split("\n").filter((l) => l.includes("check-rls")).join(" | ");
console.log(`[chain-run-${run}] [check-rls] exit=${rls.status} :: ${rlsLine}`);

await pg.stop();
console.log(`[chain-run-${run}] SCRATCH_STOPPED exit=0`);
// The catalog count renders from the check-rls CLI's own count (the information_schema
// count includes/excludes differently — never asserted here, the 057 precedent).
if (
  applied !== journalCount
  || rls.status !== 0
  || phase059Tables.rows[0].n !== 10
  || permsCount.rows[0].n !== 441
  || adminGrants.rows[0].n !== 10
  || opsFlag.rows[0].n !== 2
) {
  process.exit(1);
}
