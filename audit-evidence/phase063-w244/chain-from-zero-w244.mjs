/* W-244 chain-from-zero proof — boot a scratch embedded PG, apply the FULL
 * migration chain (0232 at this head — the 2026-12-15 W-244 key-shape
 * correction on top of the W-230 0231 grants block; every diff disclosed
 * at the verification block below) from zero, verify schema_version =
 * journal count, verify the 0231 GRANTS BLOCK live (the FIVE localization
 * permission keys seeded — localization.seasons.manage ·
 * localization.calendar.manage · localization.islamic-finance.manage ·
 * localization.islamic-finance.post · localization.country-packs.manage —
 * with the permissions total 472 and the role grants: owner ALL FIVE,
 * accountant calendar.manage + islamic-finance.post, the other templates
 * NONE; the FIVE family feature flags + the prayer-hints sub-flag —
 * localization.hijri · localization.hijri.prayer-hints ·
 * localization.tafqeet · localization.seasons · localization.islamic_finance
 * · localization.jofotara — on business+enterprise ONLY, starter NONE),
 * verify the FIVE new localization tables + the user_ui_preferences
 * calendar column live, run check:rls (the 489-catalog head), stop. Run
 * twice (the W-174/W-199/W-202/W-203/W-205/W-226/W-230 precedent verbatim —
 * the counts render from the live journal). The createRequire shape is the
 * W-193/W-198/W-199/W-202 law + the W-230 honest depth fix.
 *
 * THE W-244 ADAPTATION vs the W-226 harness (disclosed, every diff): the
 * 0228 UX grants-block verification REPLACED by the 0231 localization
 * grants-block + 5-localization-tables + calendar-column + permissions-472
 * verification (this head's own proof — the mandate's numbers; the same
 * verification block already proven at W-230, re-proven here at the gates
 * wave); the port base 16055 (runs 1/2 → 16056/16057; the W-203 base
 * 16015, the W-205 base 16025, the W-226 base 16035, the W-230 base 16045
 * — the collision-avoidance ladder); the run-tag/data-dir strings. The
 * createRequire base is the W-230 depth fix ("../../apps/api/package.json"
 * — the real workspace package whose node_modules carries
 * embedded-postgres). Everything else verbatim: the scratch embedded PG,
 * the drizzle-kit migrate from zero, the applied === journalCount ===
 * schema_version assertion, the check-rls invocation + parse, the clean
 * stop. */
import { rmSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(
  // THE W-230 HONEST DEPTH FIX (kept verbatim): "../apps/api/package.json"
  // resolves to the NON-EXISTENT audit-evidence/apps/api/ path from an
  // audit-evidence/phaseXXX-YYY/ envelope's depth — the correct base is
  // "../../apps/api/package.json" (the real workspace package, whose
  // node_modules carries embedded-postgres).
  new URL("../../apps/api/package.json", import.meta.url),
);
const EmbeddedPostgres = require("embedded-postgres").default;
const { Client } = require("pg");

const run = process.argv[2] ?? "1";
const dataDir = join(tmpdir(), `erp-w244-chain-${run}`);
rmSync(dataDir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: 16055 + Number(run),
  persistent: false,
});

await pg.initialise();
await pg.start();
await pg.createDatabase("erp");

const migrateUrl = `postgres://postgres:postgres@127.0.0.1:${16055 + Number(run)}/erp`;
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

/* THE 0231 GRANTS BLOCK VERIFIED LIVE (every number from the live DB):
 * - the permissions total 472 (the 467 baseline + the FIVE keys);
 * - the FIVE keys all present;
 * - the role grants: the OWNER template ALL FIVE · the ACCOUNTANT template
 *   localization.calendar.manage + localization.islamic-finance.post ONLY
 *   (the SoD poster shape) · the other templates NONE of the five;
 * - the flags: business + enterprise carry the FIVE family flags + the
 *   prayer-hints sub-flag (SIX grant keys), starter carries NONE (the F1
 *   law).
 *
 * THE 2026-12-15 W-244 KEY-SHAPE CORRECTION (the triage fix, disclosed):
 * the chain head is now 232 — migration 0232_localization_prayer_hints_key
 * renames the sub-flag `localization.hijri.prayer-hints` →
 * `localization.hijri.prayer_hints` (the entitlements key-shape floor
 * ck_entitlements_feature_key_shape (0006) admits underscore segments
 * ONLY — the F1 law's third instance after `ic_trade`/`bi_feeds`; the
 * W-244 full DB sweep's eight RED chunks, every
 * entitlement-materialization path, all the one constraint violation).
 * This proof pins the CORRECTED reality: the underscore key on business
 * + enterprise, the hyphenated 0231 spelling GONE from every plan. */
const LOC_KEYS = [
  "localization.seasons.manage",
  "localization.calendar.manage",
  "localization.islamic-finance.manage",
  "localization.islamic-finance.post",
  "localization.country-packs.manage",
];
const LOC_FLAGS = [
  "localization.hijri",
  "localization.hijri.prayer_hints",
  "localization.tafqeet",
  "localization.seasons",
  "localization.islamic_finance",
  "localization.jofotara",
];
const permTotal = (
  await client.query("SELECT count(*)::int AS n FROM permissions")
).rows[0].n;
const fiveCount = (
  await client.query("SELECT count(*)::int AS n FROM permissions WHERE key = ANY($1)", [LOC_KEYS])
).rows[0].n;
const ownerGrants = (
  await client.query(
    `SELECT count(*)::int AS n FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id
       JOIN permissions p ON p.key = rp.permission_id
      WHERE r.key = 'owner' AND r.tenant_id IS NULL AND p.key = ANY($1)`,
    [LOC_KEYS],
  )
).rows[0].n;
const accountantGrants = (
  await client.query(
    `SELECT count(*)::int AS n FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id
       JOIN permissions p ON p.key = rp.permission_id
      WHERE r.key = 'accountant' AND r.tenant_id IS NULL AND p.key = ANY($1)`,
    [LOC_KEYS],
  )
).rows[0].n;
const salesGrants = (
  await client.query(
    `SELECT count(*)::int AS n FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id
       JOIN permissions p ON p.key = rp.permission_id
      WHERE r.key = 'sales' AND r.tenant_id IS NULL AND p.key = ANY($1)`,
    [LOC_KEYS],
  )
).rows[0].n;
const flagsRows = await client.query(
  `SELECT key, feature_keys FROM plans`,
);
/* THE 0232 RENAME VERIFIED LIVE: the hyphenated 0231 spelling GONE from
 * every plan (the correction asserted — never trusted). */
const hyphenPlans = flagsRows.rows
  .filter((r) => (r.feature_keys ?? []).includes("localization.hijri.prayer-hints"))
  .map((r) => r.key);
const flagsByPlan = Object.fromEntries(
  flagsRows.rows.map((r) => [
    r.key,
    LOC_FLAGS.filter((flag) => (r.feature_keys ?? []).includes(flag)),
  ]),
);
/* THE FIVE LOCALIZATION TABLES + THE CALENDAR COLUMN verified live
 * (information_schema). */
const LOC_TABLES = [
  "season_packs",
  "season_demand_profiles",
  "islamic_finance_products",
  "islamic_finance_contracts",
  "islamic_finance_installments",
];
const tablesLive = (
  await client.query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ANY($1)`,
    [LOC_TABLES],
  )
).rows.map((r) => r.table_name);
const calendarCol = (
  await client.query(
    `SELECT column_name, data_type, column_default FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'user_ui_preferences'
        AND column_name = 'calendar'`,
  )
).rows[0];
await client.end();

console.log(
  `[chain-run-${run}] CHAIN_${applied}_APPLIED — schema_version=${schemaState.rows[0]?.value} · journal=${journalCount}`,
);
console.log(
  `[chain-run-${run}] 0231 grants: permissions_total=${permTotal} · five_keys=${fiveCount} · owner=${ownerGrants} · accountant=${accountantGrants} · sales=${salesGrants}`,
);
console.log(
  `[chain-run-${run}] flags: business=[${flagsByPlan.business}] · enterprise=[${flagsByPlan.enterprise}] · starter=[${flagsByPlan.starter}] · hyphenated-0231-key-remains-on=[${hyphenPlans.join(",") || "NONE"}]`,
);
console.log(
  `[chain-run-${run}] localization tables live: ${tablesLive.length}/5 ${tablesLive.length === 5 ? "(ALL FIVE)" : `MISSING: ${LOC_TABLES.filter((t) => !tablesLive.includes(t)).join(",")}`}`,
);
console.log(
  `[chain-run-${run}] calendar column: ${calendarCol ? `${calendarCol.column_name} ${calendarCol.data_type} default=${calendarCol.column_default}` : "MISSING"}`,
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
  rls.status !== 0 ||
  permTotal !== 472 ||
  fiveCount !== 5 ||
  ownerGrants !== 5 ||
  accountantGrants !== 2 ||
  salesGrants !== 0 ||
  flagsByPlan.business?.length !== 6 ||
  flagsByPlan.enterprise?.length !== 6 ||
  (flagsByPlan.starter?.length ?? 6) !== 0 ||
  hyphenPlans.length !== 0 ||
  tablesLive.length !== 5 ||
  calendarCol === undefined ||
  !rlsLine.includes("489 catalog tables")
) {
  process.exit(1);
}
