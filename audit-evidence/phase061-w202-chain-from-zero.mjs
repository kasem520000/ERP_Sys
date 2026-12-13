/* W-202 chain-from-zero proof — boot a scratch embedded PG, apply the FULL
 * migration chain (0218 at this head) from zero, verify schema_version =
 * journal count, verify the 0218 ACTIVE-unique repair (the
 * uq_pos_hardware_profiles_active PARTIAL unique index exists with
 * NULLS NOT DISTINCT + the WHERE is_active predicate; no constraint of
 * that name remains), run check-rls, stop. Run twice (the W-174/W-199
 * precedent verbatim — the counts render from the live journal). The
 * createRequire shape is the W-193/W-198/W-199 law. */
import { rmSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(
  new URL("../apps/api/package.json", import.meta.url),
);
const EmbeddedPostgres = require("embedded-postgres").default;
const { Client } = require("pg");

const run = process.argv[2] ?? "1";
const dataDir = join(tmpdir(), `erp-w202-chain-${run}`);
rmSync(dataDir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: 15995 + Number(run),
  persistent: false,
});

await pg.initialise();
await pg.start();
await pg.createDatabase("erp");

const migrateUrl = `postgres://postgres:postgres@127.0.0.1:${15995 + Number(run)}/erp`;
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
/* THE 0218 REPAIR VERIFIED LIVE: the partial unique INDEX (not a
 * constraint) with NULLS NOT DISTINCT + the ACTIVE predicate. */
const indexDef = await client.query(
  `SELECT pg_get_indexdef(i.oid) AS def
     FROM pg_class i
     JOIN pg_namespace n ON n.oid = i.relnamespace
    WHERE n.nspname = 'public' AND i.relname = 'uq_pos_hardware_profiles_active'`,
);
const def = indexDef.rows[0]?.def ?? "";
const isPartial = def.includes("WHERE (is_active = true)") || def.includes("WHERE is_active");
const isNullsNotDistinct = def.includes("NULLS NOT DISTINCT");
const isUnique = def.startsWith("CREATE UNIQUE INDEX");
const constraintRemnant = await client.query(
  `SELECT count(*)::int AS n FROM pg_constraint WHERE conname = 'uq_pos_hardware_profiles_active'`,
);
const remnantCount = constraintRemnant.rows[0].n;
await client.end();

console.log(
  `[chain-run-${run}] CHAIN_${applied}_APPLIED — schema_version=${schemaState.rows[0]?.value} · journal=${journalCount}`,
);
console.log(
  `[chain-run-${run}] 0218 repair: unique_index=${isUnique} · nulls_not_distinct=${isNullsNotDistinct} · partial_active=${isPartial} · constraint_remnant=${remnantCount}`,
);
console.log(`[chain-run-${run}] indexdef :: ${def}`);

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
  rls.status !== 0 ||
  !isUnique ||
  !isNullsNotDistinct ||
  !isPartial ||
  remnantCount !== 0
) {
  process.exit(1);
}
