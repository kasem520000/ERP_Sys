/* W-193 chain-from-zero proof — boot a scratch embedded PG, apply the
 * FULL migration chain (0215 at this head) from zero, verify schema_version
 * = journal count, verify the governance tables (17/17) + the 061 POS
 * & retail tables (7/7), run check-rls, stop. Run twice (the W-174
 * precedent verbatim — the counts render from the live journal). */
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
const dataDir = join(tmpdir(), `erp-w193-chain-${run}`);
rmSync(dataDir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: 15793 + Number(run),
  persistent: false,
});

await pg.initialise();
await pg.start();
await pg.createDatabase("erp");

const migrateUrl = `postgres://postgres:postgres@127.0.0.1:${15793 + Number(run)}/erp`;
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
const versionRows = await client.query(
  "SELECT count(*)::int AS applied FROM drizzle.__drizzle_migrations",
);
const applied = versionRows.rows[0].applied;
const governanceTables = await client.query(
  `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('sso_configurations','ldap_configurations','scim_tokens','user_passkeys','data_subject_requests','consent_records','retention_policies','internal_audit_programs','risk_registers','fraud_rules','fraud_cases','sod_rules','signature_requests','signature_events','signing_authority_rules','board_resolutions','contract_obligations')`,
);
const posTables = await client.query(
  `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('loyalty_programs','loyalty_accounts','loyalty_transactions','gift_cards','gift_card_transactions','pos_api_tokens','pos_hardware_profiles')`,
);
const purposeMarkers = await client.query(
  `SELECT count(*)::int AS n FROM chart_of_accounts_template WHERE purpose_key IN ('LOYALTY_POINTS_LIABILITY','LOYALTY_EXPENSE','GIFT_CARD_LIABILITY','GIFT_CARD_BREAKAGE')`,
);
const assetDisposal = await client.query(
  `SELECT purpose_key FROM chart_of_accounts_template WHERE code = '4910'`,
);
const schemaState = await client.query(
  "SELECT value FROM erp._schema_state WHERE key = 'schema_version'",
);
await client.end();

console.log(`[chain-run-${run}] CHAIN_${applied}_APPLIED — schema_version=${schemaState.rows[0]?.value} · journal=${journalCount}`);
console.log(`[chain-run-${run}] governance tables=${governanceTables.rows[0].n}/17 · pos-depth tables=${posTables.rows[0].n}/7 · purpose markers=${purposeMarkers.rows[0].n}/4 · 4910=${assetDisposal.rows[0]?.purpose_key} (the honest catch's proof: ASSET_DISPOSAL_GAIN untouched)`);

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
  governanceTables.rows[0].n !== 17 ||
  posTables.rows[0].n !== 7 ||
  purposeMarkers.rows[0].n !== 4 ||
  assetDisposal.rows[0]?.purpose_key !== "ASSET_DISPOSAL_GAIN"
) {
  process.exit(1);
}
