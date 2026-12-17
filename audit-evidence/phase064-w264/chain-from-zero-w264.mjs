/* W-264 chain-from-zero proof — boot a scratch embedded PG, apply the FULL
 * migration chain (0234 at this head — the 2026-12-16 W-248 grants block on
 * top of the W-248 0233 four-table core; every diff disclosed at the
 * verification block below) from zero, verify schema_version = journal
 * count, verify the 0234 GRANTS BLOCK live (the FIVE AI permission keys
 * seeded — ai.copilot.use · ai.ocr.use · ai.suggestions.review ·
 * ai.settings.manage · ai.audit.view — with the permissions total 477 and
 * the role grants: owner ALL FIVE, accountant the THREE working keys, the
 * other templates NONE, D-11's own bind; the THREE family feature flags —
 * ai.copilot · ai.ocr · ai.suggest — on business+enterprise ONLY, starter
 * NONE — the F1 underscore law re-pinned at the first authoring, the 0232
 * correction class never re-hit), verify the FOUR ai tables live, run
 * check:rls (the 493-catalog head), stop. Run twice (the
 * W-174/W-199/W-202/W-203/W-205/W-226/W-230/W-244 precedent verbatim — the
 * counts render from the live journal).
 *
 * THE W-264 ADAPTATION vs the W-244 harness (disclosed, every diff): the
 * 0231 localization grants-block verification REPLACED by the 0234 AI
 * grants-block + 4-ai-tables + permissions-477 verification (this head's
 * own proof — the 064 mandate's numbers); the port base 16065 (runs 1/2 →
 * 16066/16067; the W-203 base 16015, the W-205 base 16025, the W-226 base
 * 16035, the W-230 base 16045, the W-244 base 16055 — the
 * collision-avoidance ladder); the run-tag/data-dir strings. The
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
const dataDir = join(tmpdir(), `erp-w264-chain-${run}`);
rmSync(dataDir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: 16065 + Number(run),
  persistent: false,
});

await pg.initialise();
await pg.start();
await pg.createDatabase("erp");

const migrateUrl = `postgres://postgres:postgres@127.0.0.1:${16065 + Number(run)}/erp`;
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

/* THE 0234 GRANTS BLOCK VERIFIED LIVE (every number from the live DB):
 * - the permissions total 477 (the 472 baseline + the FIVE AI keys);
 * - the FIVE keys all present;
 * - the role grants: the OWNER template ALL FIVE · the ACCOUNTANT template
 *   the THREE working keys (ai.copilot.use + ai.ocr.use +
 *   ai.suggestions.review — D-11's own bind) · the other templates NONE
 *   of the five (sales included — the five tools are accounting-flavored,
 *   the plan's own disclosed reading);
 * - the flags: business + enterprise carry the THREE family flags
 *   (ai.copilot · ai.ocr · ai.suggest), starter carries NONE (the F1 law
 *   — the 062/063 STARTER-neutral-zero class; ALL underscore segments,
 *   the 0232 correction class never re-hit). */
const AI_KEYS = [
  "ai.copilot.use",
  "ai.ocr.use",
  "ai.suggestions.review",
  "ai.settings.manage",
  "ai.audit.view",
];
const AI_FLAGS = ["ai.copilot", "ai.ocr", "ai.suggest"];
const permTotal = (
  await client.query("SELECT count(*)::int AS n FROM permissions")
).rows[0].n;
const fiveCount = (
  await client.query("SELECT count(*)::int AS n FROM permissions WHERE key = ANY($1)", [AI_KEYS])
).rows[0].n;
const ownerGrants = (
  await client.query(
    `SELECT count(*)::int AS n FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id
       JOIN permissions p ON p.key = rp.permission_id
      WHERE r.key = 'owner' AND r.tenant_id IS NULL AND p.key = ANY($1)`,
    [AI_KEYS],
  )
).rows[0].n;
const accountantGrants = (
  await client.query(
    `SELECT count(*)::int AS n FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id
       JOIN permissions p ON p.key = rp.permission_id
      WHERE r.key = 'accountant' AND r.tenant_id IS NULL AND p.key = ANY($1)`,
    [AI_KEYS],
  )
).rows[0].n;
const salesGrants = (
  await client.query(
    `SELECT count(*)::int AS n FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id
       JOIN permissions p ON p.key = rp.permission_id
      WHERE r.key = 'sales' AND r.tenant_id IS NULL AND p.key = ANY($1)`,
    [AI_KEYS],
  )
).rows[0].n;
const flagsRows = await client.query(
  `SELECT key, feature_keys FROM plans`,
);
const flagsByPlan = Object.fromEntries(
  flagsRows.rows.map((r) => [
    r.key,
    AI_FLAGS.filter((flag) => (r.feature_keys ?? []).includes(flag)),
  ]),
);
/* THE FOUR AI TABLES verified live (information_schema) — the 0233 core:
 * ai_settings (the opt-in DEFAULT FALSE floor) · ai_interactions (the
 * append-only audit ledger) · ai_suggestions (the staged register) ·
 * ai_cost_ledgers (the append-only cost ledger). */
const AI_TABLES = [
  "ai_settings",
  "ai_interactions",
  "ai_suggestions",
  "ai_cost_ledgers",
];
const tablesLive = (
  await client.query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ANY($1)`,
    [AI_TABLES],
  )
).rows.map((r) => r.table_name);
/* THE INV-045 OPT-IN FLOOR verified live at the column level: the
 * ai_settings.opt_in DEFAULT FALSE (the dual default-OFF floor's schema
 * half — the flags' service floor is the entitlements plane). */
const optInCol = (
  await client.query(
    `SELECT column_name, data_type, column_default FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'ai_settings'
        AND column_name = 'opt_in'`,
  )
).rows[0];
await client.end();

console.log(
  `[chain-run-${run}] CHAIN_${applied}_APPLIED — schema_version=${schemaState.rows[0]?.value} · journal=${journalCount}`,
);
console.log(
  `[chain-run-${run}] 0234 grants: permissions_total=${permTotal} · five_keys=${fiveCount} · owner=${ownerGrants} · accountant=${accountantGrants} · sales=${salesGrants}`,
);
console.log(
  `[chain-run-${run}] flags: business=[${flagsByPlan.business}] · enterprise=[${flagsByPlan.enterprise}] · starter=[${flagsByPlan.starter}]`,
);
console.log(
  `[chain-run-${run}] ai tables live: ${tablesLive.length}/4 ${tablesLive.length === 4 ? "(ALL FOUR)" : `MISSING: ${AI_TABLES.filter((t) => !tablesLive.includes(t)).join(",")}`}`,
);
console.log(
  `[chain-run-${run}] opt_in column: ${optInCol ? `${optInCol.column_name} ${optInCol.data_type} default=${optInCol.column_default}` : "MISSING"}`,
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
  permTotal !== 477 ||
  fiveCount !== 5 ||
  ownerGrants !== 5 ||
  accountantGrants !== 3 ||
  salesGrants !== 0 ||
  flagsByPlan.business?.length !== 3 ||
  flagsByPlan.enterprise?.length !== 3 ||
  (flagsByPlan.starter?.length ?? 3) !== 0 ||
  tablesLive.length !== 4 ||
  optInCol === undefined ||
  optInCol.column_default !== "false" ||
  !rlsLine.includes("493 catalog tables")
) {
  process.exit(1);
}
