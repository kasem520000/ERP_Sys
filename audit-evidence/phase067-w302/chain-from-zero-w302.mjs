/* W-302 chain-from-zero proof — boot a scratch embedded PG, apply the FULL
 * migration chain (265 at this head — the SIX-slot 067 tail 0260…0265 on
 * top of the W-286/W-290/W-291/W-292/W-294/W-297/W-298 066 chain; every
 * diff disclosed at the verification block below) from zero, verify
 * schema_version = journal count (BOTH pinned at 265 — the live journal is
 * the authority), verify the 0265 IFRS OWNERSHIP GRANTS BLOCK live (the
 * NINE ifrs permission keys seeded — ifrs.combinations.manage ·
 * ifrs.combinations.approve · ifrs.sbp.manage · ifrs.db-plans.manage ·
 * ifrs.actuarial.manage · ifrs.hyperinflation.manage · ifrs.nci.manage ·
 * ifrs.xbrl.manage · ifrs.xbrl.export — with the permissions total 503 and
 * the role grants: the OWNER template ALL NINE [the approver class], the
 * ACCOUNTANT template EIGHT [the daily author class — all EXCEPT
 * ifrs.combinations.approve, the SoD split: the approver ≠ the author, the
 * D-05/D-12 law], the VIEWER template NONE [the disclosure surfaces ride
 * the 066 ifrs.disclosures.read key], the SALES template NONE, the
 * PLATFORM_ADMIN template NONE [there is NO platform-plane IFRS register
 * this phase — the D-02 disclosure]), the TWO family feature flags —
 * ifrs.ownership + ifrs.structured-reporting (BOTH enterprise ONLY — the
 * phase doc §4's own letter, the F1 underscore law), the ELEVEN 067 IFRS
 * family tables live + the group_entities OWNERSHIP ADDITIVE COLUMNS
 * present (nci_percentage + ownership_evidence + ownership_formalized_at —
 * all three NULL-landing additive columns on the 0041 register, the D-10
 * law), run check:rls (the 528-catalog head), stop.
 *
 * THE W-302 ADAPTATION vs the W-298 harness (disclosed, every diff): the
 * 0253 IFRS grants-block + 13-ifrs-tables verification REPLACED by the
 * 0265 IFRS ownership grants-block + 11-ifrs-tables + the group_entities
 * additive-columns verification (this head's own proof — the 067 mandate's
 * D-02/D-05/D-10/D-12/D-13 numbers, re-authored not copied); the chain head
 * PINNED at 265; the port base 16095 (runs 1/2 → 16096/16097; the W-203
 * base 16015, the W-205 base 16025, the W-226 base 16035, the W-230 base
 * 16045, the W-244 base 16055, the W-264 base 16065, the W-282 base 16075,
 * the W-298 base 16085 — the collision-avoidance ladder); the check-rls
 * expected table count DERIVED LIVE from docs/database/ENTITY_CATALOG.md
 * (the SAME regex check-rls itself reads — the W-282 discipline kept: this
 * head renders 528, pinned as the D-02 number). Everything else verbatim:
 * the scratch embedded PG, the drizzle-kit migrate from zero, the
 * applied === journalCount === schema_version assertion, the check-rls
 * invocation + parse, the clean stop. */
import { rmSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(
  // THE W-230 HONEST DEPTH FIX (kept verbatim): the real workspace package
  // whose node_modules carries embedded-postgres.
  new URL("../../apps/api/package.json", import.meta.url),
);
const EmbeddedPostgres = require("embedded-postgres").default;
const { Client } = require("pg");

const run = process.argv[2] ?? "1";
const dataDir = join(tmpdir(), `erp-w302-chain-${run}`);
rmSync(dataDir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: 16095 + Number(run),
  persistent: false,
});

await pg.initialise();
await pg.start();
await pg.createDatabase("erp");

const migrateUrl = `postgres://postgres:postgres@127.0.0.1:${16095 + Number(run)}/erp`;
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

/* THE 0265 IFRS OWNERSHIP GRANTS BLOCK VERIFIED LIVE (every number from the
 * live DB — the 067 head's own proof, D-02/D-05/D-10/D-12/D-13, NOT the
 * 066 shape): the permissions total 503 (the 494 baseline + the NINE ifrs
 * ownership keys); the NINE keys all present; the role grants: the OWNER
 * template ALL NINE (the approver class) · the ACCOUNTANT template EIGHT
 * (the daily author class — everything EXCEPT ifrs.combinations.approve,
 * the SoD split) · the VIEWER template NONE (the disclosure surfaces ride
 * the 066 ifrs.disclosures.read key) · the SALES template NONE · the
 * PLATFORM_ADMIN template NONE (no platform-plane IFRS register this
 * phase, the D-02 disclosure); the flags: ifrs.ownership + ifrs.
 * structured-reporting on enterprise ONLY (ALL underscore segments, the F1
 * law re-pinned at the first authoring). */
const IFRS_KEYS = [
  "ifrs.combinations.manage",
  "ifrs.combinations.approve",
  "ifrs.sbp.manage",
  "ifrs.db-plans.manage",
  "ifrs.actuarial.manage",
  "ifrs.hyperinflation.manage",
  "ifrs.nci.manage",
  "ifrs.xbrl.manage",
  "ifrs.xbrl.export",
];
const IFRS_FLAGS = ["ifrs.ownership", "ifrs.structured-reporting"];
const permTotal = (
  await client.query("SELECT count(*)::int AS n FROM permissions")
).rows[0].n;
const nineCount = (
  await client.query("SELECT count(*)::int AS n FROM permissions WHERE key = ANY($1)", [IFRS_KEYS])
).rows[0].n;
const roleGrants = async (roleKey) =>
  (
    await client.query(
      `SELECT count(*)::int AS n FROM role_permissions rp
         JOIN roles r ON r.id = rp.role_id
         JOIN permissions p ON p.key = rp.permission_id
        WHERE r.key = '${roleKey}' AND r.tenant_id IS NULL AND p.key = ANY($1)`,
      [IFRS_KEYS],
    )
  ).rows[0].n;
const ownerGrants = await roleGrants("owner");
const accountantGrants = await roleGrants("accountant");
const viewerGrants = await roleGrants("viewer");
const salesGrants = await roleGrants("sales");
const platformAdminGrants = await roleGrants("platform_admin");
const flagsRows = await client.query(
  `SELECT key, feature_keys FROM plans`,
);
const flagsByPlan = Object.fromEntries(
  flagsRows.rows.map((r) => [
    r.key,
    IFRS_FLAGS.filter((flag) => (r.feature_keys ?? []).includes(flag)),
  ]),
);
/* THE ELEVEN 067 IFRS FAMILY TABLES verified live (information_schema) —
 * the TWO 0260 combination tables (business_combinations · ppa_allocations
 * — the append-only PPA worksheet ledger) · the TWO 0261 SBP tables
 * (sbp_plans · sbp_grants) · the THREE 0262 IAS 19 tables (db_plans ·
 * actuarial_assumptions · actuarial_runs — the append-only run-history
 * ledger) · the TWO 0263 IAS 29 tables (inflation_indices ·
 * hyperinflation_runs — the append-only restatement register) · the TWO
 * 0264 L2-18 tables (xbrl_mappings · xbrl_tagged_facts — the append-only
 * tagged-fact run artifact). PLUS the group_entities OWNERSHIP ADDITIVE
 * COLUMNS (nci_percentage + ownership_evidence + ownership_formalized_at)
 * verified present on the 0041 register (the D-10 additive law). */
const IFRS_TABLES = [
  "business_combinations",
  "ppa_allocations",
  "sbp_plans",
  "sbp_grants",
  "db_plans",
  "actuarial_assumptions",
  "actuarial_runs",
  "inflation_indices",
  "hyperinflation_runs",
  "xbrl_mappings",
  "xbrl_tagged_facts",
];
const ifrsTablesLive = (
  await client.query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ANY($1)`,
    [IFRS_TABLES],
  )
).rows.map((r) => r.table_name);
const ownershipCols = (
  await client.query(
    `SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'group_entities'
        AND column_name IN ('nci_percentage', 'ownership_evidence', 'ownership_formalized_at')`,
  )
).rows.map((r) => r.column_name);
await client.end();

console.log(
  `[chain-run-${run}] CHAIN_${applied}_APPLIED — schema_version=${schemaState.rows[0]?.value} · journal=${journalCount}`,
);
console.log(
  `[chain-run-${run}] 0265 grants: permissions_total=${permTotal} · nine_keys=${nineCount} · owner=${ownerGrants} · accountant=${accountantGrants} · viewer=${viewerGrants} · sales=${salesGrants} · platform_admin=${platformAdminGrants}`,
);
console.log(
  `[chain-run-${run}] flags: starter=[${flagsByPlan.starter}] · business=[${flagsByPlan.business}] · enterprise=[${flagsByPlan.enterprise}]`,
);
console.log(
  `[chain-run-${run}] ifrs 067 tables live: ${ifrsTablesLive.length}/11 ${ifrsTablesLive.length === 11 ? "(ALL ELEVEN)" : `MISSING: ${IFRS_TABLES.filter((t) => !ifrsTablesLive.includes(t)).join(",")}`}`,
);
console.log(
  `[chain-run-${run}] group_entities ownership additive columns: ${ownershipCols.length}/3 ${ownershipCols.length === 3 ? "(nci_percentage · ownership_evidence · ownership_formalized_at)" : `MISSING: ${["nci_percentage", "ownership_evidence", "ownership_formalized_at"].filter((c) => !ownershipCols.includes(c)).join(",")}`}`,
);

/* THE CHECK-RLS EXPECTED COUNT DERIVED LIVE (the W-282 re-authoring kept):
 * the checker itself renders its count from docs/database/ENTITY_CATALOG.md
 * (the same `/^\s*\|\s*`([a-z0-9_]+)`/` row scan) — this proof reads the
 * SAME file with the SAME regex, so the expected number can never drift
 * from the checker's own source of truth; at this head it renders 528 (the
 * D-02 number, pinned below). */
const entityCatalogPath = join(process.cwd(), "docs", "database", "ENTITY_CATALOG.md");
const entityCatalog = readFileSync(entityCatalogPath, "utf8");
const expectedTables = [
  ...entityCatalog.matchAll(/^\s*\|\s*`([a-z0-9_]+)`/gm),
].length;
console.log(
  `[chain-run-${run}] entity catalog: ${expectedTables} documented tables (the live ENTITY_CATALOG.md row count — check-rls's own source)`,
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
  journalCount !== 265 ||
  rls.status !== 0 ||
  permTotal !== 503 ||
  nineCount !== 9 ||
  ownerGrants !== 9 ||
  accountantGrants !== 8 ||
  viewerGrants !== 0 ||
  salesGrants !== 0 ||
  platformAdminGrants !== 0 ||
  flagsByPlan.starter?.length !== 0 ||
  flagsByPlan.business?.length !== 0 ||
  flagsByPlan.enterprise?.length !== 2 ||
  ifrsTablesLive.length !== 11 ||
  ownershipCols.length !== 3 ||
  expectedTables !== 528 ||
  !rlsLine.includes(`${expectedTables} catalog tables`)
) {
  process.exit(1);
}
