/* W-205 chain-from-zero proof — boot a scratch embedded PG, apply the FULL
 * migration chain (0219 at this head) from zero, verify schema_version =
 * journal count, verify the 0219 RETAIL MANIFEST ENABLEMENT live (the
 * stored industry.retail manifest's required_feature_keys contain
 * pos.retail_suite EXACTLY ONCE — the guarded jsonb_set append; the
 * other twelve templates' manifests untouched by the append), run
 * check-rls, stop. Run twice (the W-174/W-199/W-202/W-203 precedent
 * verbatim — the counts render from the live journal). The createRequire
 * shape is the W-193/W-198/W-199/W-202 law. */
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
const dataDir = join(tmpdir(), `erp-w205-chain-${run}`);
rmSync(dataDir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: 16025 + Number(run),
  persistent: false,
});

await pg.initialise();
await pg.start();
await pg.createDatabase("erp");

const migrateUrl = `postgres://postgres:postgres@127.0.0.1:${16025 + Number(run)}/erp`;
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
/* THE 0219 ENABLEMENT VERIFIED LIVE: the stored retail manifest's
 * required_feature_keys carry pos.retail_suite EXACTLY ONCE (the guarded
 * append; a double-apply leaves it once — the `? 'pos.retail_suite'`
 * guard); the other templates' stored manifests carry NONE of it. */
const retailManifest = await client.query(
  `SELECT manifest FROM industry_templates WHERE key = 'industry.retail'`,
);
const retailKeys = retailManifest.rows[0]?.manifest?.required_feature_keys ?? [];
const retailCount = retailKeys.filter((key) => key === "pos.retail_suite").length;
const otherRows = await client.query(
  `SELECT count(*)::int AS n FROM industry_templates
    WHERE key <> 'industry.retail'
      AND manifest->'required_feature_keys' ? 'pos.retail_suite'`,
);
const otherCount = otherRows.rows[0].n;
await client.end();

console.log(
  `[chain-run-${run}] CHAIN_${applied}_APPLIED — schema_version=${schemaState.rows[0]?.value} · journal=${journalCount}`,
);
console.log(
  `[chain-run-${run}] 0219 enablement: retail_keys=${retailKeys.length} · pos_retail_suite_count=${retailCount} · other_templates=${otherCount}`,
);
console.log(`[chain-run-${run}] retail required_feature_keys :: ${JSON.stringify(retailKeys)}`);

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
  retailCount !== 1 ||
  otherCount !== 0
) {
  process.exit(1);
}
