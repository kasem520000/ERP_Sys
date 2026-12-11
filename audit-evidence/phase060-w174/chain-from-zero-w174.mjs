/* W-174 chain-from-zero proof — boot a scratch embedded PG, apply the
 * FULL migration chain (0206 at this head) from zero, verify schema_version
 * = journal count, verify the governance tables (17/17) + the 060 crm
 * tables (17/17), run check-rls, stop. Run twice (chain-from-zero-1 / -2).
 * The W-170 precedent verbatim — the counts render from the live journal
 * (200 → 206 self-adapting). */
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
const dataDir = join(tmpdir(), `erp-w174-chain-${run}`);
rmSync(dataDir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: 15740 + Number(run),
  persistent: false,
});

await pg.initialise();
await pg.start();
await pg.createDatabase("erp");

const migrateUrl = `postgres://postgres:postgres@127.0.0.1:${15740 + Number(run)}/erp`;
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
const governanceTables = await client.query(
  `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('sso_configurations','ldap_configurations','scim_tokens','user_passkeys','data_subject_requests','consent_records','retention_policies','internal_audit_programs','risk_registers','fraud_rules','fraud_cases','sod_rules','signature_requests','signature_events','signing_authority_rules','board_resolutions','contract_obligations')`,
);
const crmTables = await client.query(
  `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('sales_pipeline_stages','opportunities','campaigns','campaign_members','campaign_costs','sales_targets','territories','territory_assignments','sales_forecasts','price_agreements','price_list_rules','sales_channels','rebate_agreements','rebate_accruals','drop_ship_links','portal_accounts','partner_credit_scores')`,
);
const schemaState = await client.query(
  "SELECT value FROM erp._schema_state WHERE key = 'schema_version'",
);
await client.end();

console.log(`[chain-run-${run}] CHAIN_${applied}_APPLIED — schema_version=${schemaState.rows[0]?.value} · journal=${journalCount}`);
console.log(`[chain-run-${run}] catalog tables=${catalogTables.rows[0].n} · governance tables=${governanceTables.rows[0].n}/17 · crm-depth tables=${crmTables.rows[0].n}/17`);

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
// The catalog count renders from the check-rls CLI's own count (the information_schema
// count includes/excludes differently — never asserted here, the 057 precedent).
if (
  applied !== journalCount ||
  Number(schemaState.rows[0]?.value) !== journalCount ||
  rls.status !== 0 ||
  governanceTables.rows[0].n !== 17 ||
  crmTables.rows[0].n !== 17
) {
  process.exit(1);
}
