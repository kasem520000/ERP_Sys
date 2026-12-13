/* W-199 chain-from-zero proof — boot a scratch embedded PG, apply the FULL
 * migration chain (0217 at this head) from zero, verify schema_version =
 * journal count, verify the 0217 definer projection (pos_api_token_by_hash
 * exists, executable by erp_app, NEVER by PUBLIC), run check-rls, stop.
 * Run twice (the W-174 precedent verbatim — the counts render from the
 * live journal). The createRequire shape is the W-193/W-198 law. */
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
const dataDir = join(tmpdir(), `erp-w199-chain-${run}`);
rmSync(dataDir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: 15993 + Number(run),
  persistent: false,
});

await pg.initialise();
await pg.start();
await pg.createDatabase("erp");

const migrateUrl = `postgres://postgres:postgres@127.0.0.1:${15993 + Number(run)}/erp`;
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
const fnExists = await client.query(
  `SELECT proname, prosecdef::text AS definer_fn FROM pg_proc p
     JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'erp' AND p.proname = 'pos_api_token_by_hash'`,
);
const fnGrants = await client.query(
  `SELECT grantee, privilege_type FROM information_schema.routine_privileges
    WHERE routine_schema = 'erp' AND routine_name = 'pos_api_token_by_hash'
    ORDER BY grantee`,
);
const union = await client.query(
  `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
    WHERE conname = 'ck_outbound_messages_source_type'`,
);
const members = (union.rows[0]?.def ?? "").match(/'([A-Z_]+)'/g)?.map((m) => m.replace(/'/g, "")) ?? [];
await client.end();

console.log(`[chain-run-${run}] CHAIN_${applied}_APPLIED — schema_version=${schemaState.rows[0]?.value} · journal=${journalCount}`);
console.log(`[chain-run-${run}] pos_api_token_by_hash exists=${fnExists.rows.length === 1} · security_definer=${fnExists.rows[0]?.definer_fn === "true"}`);
console.log(`[chain-run-${run}] fn grants: ${fnGrants.rows.map((r) => `${r.grantee}:${r.privilege_type}`).join(" | ")}`);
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
const grantRows = fnGrants.rows;
const hasAppExecute = grantRows.some((r) => r.grantee === "erp_app" && r.privilege_type === "EXECUTE");
const hasPublicExecute = grantRows.some((r) => r.grantee === "PUBLIC" && r.privilege_type === "EXECUTE");
if (
  applied !== journalCount ||
  Number(schemaState.rows[0]?.value) !== journalCount ||
  rls.status !== 0 ||
  fnExists.rows.length !== 1 ||
  fnExists.rows[0]?.definer_fn !== "true" ||
  !hasAppExecute ||
  hasPublicExecute ||
  members.length !== 11 ||
  !members.includes("POS_E_RECEIPT")
) {
  process.exit(1);
}
