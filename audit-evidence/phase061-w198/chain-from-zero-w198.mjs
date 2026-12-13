/* W-198 chain-from-zero proof — boot a scratch embedded PG, apply the FULL
 * migration chain (0216 at this head) from zero, verify schema_version =
 * journal count, verify the widened outbound source_type union (11 members,
 * POS_E_RECEIPT admitted), run check-rls, stop. Run twice (the W-174
 * precedent verbatim — the counts render from the live journal).
 *
 * THE HONEST FIX disclosed: the first run attempt imported
 * `embedded-postgres` bare from THIS evidence folder (ERR_MODULE_NOT_FOUND
 * — the package lives in apps/api's node_modules); re-bound to the W-193
 * `createRequire` resolution shape (resolve against apps/api/package.json)
 * in the same session — the class the W-193 script already pinned. */
import { rmSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(
  new URL("../../apps/api/package.json", import.meta.url),
);
const EmbeddedPostgres = require("embedded-postgres").default;
const { Client } = require("pg");

const run = process.argv[2] ?? "1";
const dataDir = join(tmpdir(), `erp-w198-chain-${run}`);
rmSync(dataDir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: 15893 + Number(run),
  persistent: false,
});

await pg.initialise();
await pg.start();
await pg.createDatabase("erp");

const migrateUrl = `postgres://postgres:postgres@127.0.0.1:${15893 + Number(run)}/erp`;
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
const sourceTypeCheck = await client.query(
  `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
    WHERE conname = 'ck_outbound_messages_source_type'`,
);
const def = sourceTypeCheck.rows[0]?.def ?? "";
const members = def.match(/'([A-Z_]+)'/g)?.map((m) => m.replace(/'/g, "")) ?? [];
const schemaState = await client.query(
  "SELECT value FROM erp._schema_state WHERE key = 'schema_version'",
);
await client.end();

console.log(`[chain-run-${run}] CHAIN_${applied}_APPLIED — schema_version=${schemaState.rows[0]?.value} · journal=${journalCount}`);
console.log(`[chain-run-${run}] outbound source_type union members=${members.length} · POS_E_RECEIPT=${members.includes("POS_E_RECEIPT")}`);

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
  members.length !== 11 ||
  !members.includes("POS_E_RECEIPT")
) {
  process.exit(1);
}
