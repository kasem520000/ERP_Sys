/* W-129 chain-from-zero proof — boot a scratch embedded PG, apply the
 * FULL migration chain from zero, verify schema_version = journal count,
 * run check-rls, stop. Run twice (chain-from-zero-1 / -2). */
import { rmSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

// Resolve packages from the api workspace (the script lives in the envelope).
const require = createRequire(
  new URL("../../apps/api/package.json", import.meta.url),
);
const EmbeddedPostgres = require("embedded-postgres").default;
const { Client } = require("pg");

const run = process.argv[2] ?? "1";
const dataDir = join(tmpdir(), `erp-w129-chain-${run}`);
rmSync(dataDir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: 15490 + Number(run),
  persistent: false,
});

await pg.initialise();
await pg.start();
await pg.createDatabase("erp");

const migrateUrl = `postgres://postgres:postgres@127.0.0.1:${15490 + Number(run)}/erp`;
const migrate = spawnSync("pnpm", ["exec", "drizzle-kit", "migrate"], {
  cwd: process.cwd(),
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

// Journal count from the manifest of record.
const journal = JSON.parse(
  readFileSync(join(process.cwd(), "migrations/meta/_journal.json"), "utf8"),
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
const analyticsTables = await client.query(
  `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('report_definitions','report_views','report_shares','dashboard_layouts','report_schedules','report_alerts','kpi_definitions','kpi_snapshots')`,
);
await client.end();

console.log(`[chain-run-${run}] CHAIN_${applied}_APPLIED — schema_version=${applied} · journal=${journalCount}`);
console.log(`[chain-run-${run}] catalog tables=${catalogTables.rows[0].n} · analytics tables=${analyticsTables.rows[0].n}/8`);

// check-rls against the scratch head
const rls = spawnSync("pnpm", ["run", "check:rls"], {
  cwd: join(process.cwd(), "..", ".."),
  env: { ...process.env, MIGRATE_DATABASE_URL: migrateUrl },
  encoding: "utf8",
  timeout: 300_000,
});
const rlsOut = (rls.stdout || "") + (rls.stderr || "");
const rlsLine = rlsOut.split("\n").filter((l) => l.includes("check-rls")).join(" | ");
console.log(`[chain-run-${run}] [check-rls] exit=${rls.status} :: ${rlsLine}`);

await pg.stop();
console.log(`[chain-run-${run}] SCRATCH_STOPPED exit=0`);
if (applied !== journalCount || rls.status !== 0 || analyticsTables.rows[0].n !== 8) {
  process.exit(1);
}
