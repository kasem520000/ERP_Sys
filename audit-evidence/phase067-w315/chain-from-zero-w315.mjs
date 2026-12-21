/* W-315 chain-from-zero proof — boot a scratch embedded PG, apply the FULL
 * migration chain (266 at this head — the W-302 SIX-slot 067 tail 0260…0265
 * + the W-315 0266 key-shape correction on top of the W-286 five-slot 066
 * foundation 0249…0253 + the 066 purpose-pair tail 0254…0259; every diff
 * disclosed at the verification block below) from zero, verify
 * schema_version = journal count (BOTH pinned at 266 — the live journal
 * is the authority), verify the 0265
 * IFRS-OWNERSHIP GRANTS BLOCK live (the NINE 067 permission keys seeded —
 * ifrs.combinations.manage · ifrs.combinations.approve · ifrs.sbp.manage ·
 * ifrs.db-plans.manage · ifrs.actuarial.manage ·
 * ifrs.hyperinflation.manage · ifrs.nci.manage · ifrs.xbrl.manage ·
 * ifrs.xbrl.export — with the permissions total 503 [the 494 baseline +
 * the NINE keys] and the role grants: the OWNER template ALL NINE [the
 * approver class], the ACCOUNTANT template EIGHT [the daily author class —
 * all EXCEPT ifrs.combinations.approve, the SoD split: the approver ≠ the
 * author, the D-05/D-12 law], the VIEWER template NONE [no new read key
 * this family — the disclosure surfaces ride the 066
 * ifrs.disclosures.read key + the report contracts], the SALES template
 * NONE, the PLATFORM_ADMIN template NONE [there is NO platform-plane IFRS
 * register this phase — the D-02 disclosure]), the TWO family feature
 * flags — ifrs.ownership (enterprise ONLY — the business/ownership
 * family: combinations · SBP · DB plans · actuarial · hyperinflation ·
 * NCI) + ifrs.structured_reporting (enterprise ONLY — the XBRL family,
 * the 0266 key-shape correction of the 0265 hyphen) — with the F1 underscore law, the ELEVEN 067 ifrs family
 * tables live (the W-302 SIX-slot tail across 0260/0261/0262/0263/0264 —
 * the THIRTEEN 066 family tables stand verified at the W-298 harness,
 * never re-proven here, the append-only chain law), run check-rls (the
 * 528-catalog head), stop. Run twice (the W-174/W-199/W-202/W-203/W-205/
 * W-226/W-230/W-244/W-264/W-282/W-298 precedent verbatim — the counts
 * render from the live journal).
 *
 * THE W-315 ADAPTATION vs the W-298 harness (disclosed, every diff): the
 * 0253 IFRS grants-block + 13-ifrs-tables verification REPLACED by the
 * 0265 IFRS-OWNERSHIP grants-block + 11-067-tables verification (this
 * head's own proof — the 067 mandate's D-02/D-05/D-10/D-12 numbers,
 * re-authored not copied); the chain head PINNED at 265 (the W-298 proof
 * pinned 259); the port base 16095 (runs 1/2 → 16096/16097; the W-203
 * base 16015, the W-205 base 16025, the W-226 base 16035, the W-230 base
 * 16045, the W-244 base 16055, the W-264 base 16065, the W-282 base
 * 16075, the W-298 base 16085 — the collision-avoidance ladder); the
 * check-rls expected table count DERIVED LIVE from
 * docs/database/ENTITY_CATALOG.md (the SAME regex check-rls itself reads
 * — the W-282 discipline kept: this head renders 528, pinned as the D-01
 * number) and the run-tag/data-dir strings. The createRequire base is
 * the W-230 depth fix ("../../apps/api/package.json" — the real workspace
 * package whose node_modules carries embedded-postgres). Everything else
 * verbatim: the scratch embedded PG, the drizzle-kit migrate from zero,
 * the applied === journalCount === schema_version assertion, the
 * check-rls invocation + parse, the clean stop. */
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
const dataDir = join(tmpdir(), `erp-w315-chain-${run}`);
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

/* THE 0265 IFRS-OWNERSHIP GRANTS BLOCK VERIFIED LIVE (every number from the
 * live DB — the 067 head's own proof, D-02/D-05/D-10/D-12, NOT the 066 shape):
 * - the permissions total 503 (the 494 baseline + the NINE 067 ifrs keys);
 * - the NINE keys all present (the IFRS Advanced Compliance II family —
 *   ALL tenant-plane accountant keys, the D-08 law, with the SoD approval
 *   key ifrs.combinations.approve split out for the owner alone);
 * - the role grants: the OWNER template ALL NINE (the approver class) ·
 *   the ACCOUNTANT template EIGHT (the daily author class — everything
 *   EXCEPT ifrs.combinations.approve, the SoD split) · the VIEWER template
 *   NONE (no new read key this family — the disclosures ride the 066
 *   ifrs.disclosures.read key + the report contracts) · the SALES template
 *   NONE · the PLATFORM_ADMIN template NONE (no platform-plane IFRS
 *   register this phase, disclosed at D-02).
 * - the flags rendered over the FULL ifrs family posture (all four):
 *   starter NONE (the declared neutral zero) · business [ifrs.measurements
 *   alone — the 0253 wiring stands, the 067 flags NEVER reach business] ·
 *   enterprise ALL FOUR [ifrs.measurements, ifrs.disclosures,
 *   ifrs.ownership, ifrs.structured-reporting — the 0265 pair both
 *   enterprise-only] (ALL underscore segments, the F1 law re-pinned at
 *   the first authoring, the 0232 correction class never re-hits). */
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
const IFRS_FLAGS = ["ifrs.measurements", "ifrs.disclosures", "ifrs.ownership", "ifrs.structured_reporting"];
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
/* THE ELEVEN 067 IFRS-OWNERSHIP FAMILY TABLES verified live
 * (information_schema) — the SIX-slot W-302 tail: the 0260 IFRS 3 pair
 * (business_combinations — the acquisition register with the SoD approval
 * pair + the contingent-consideration fields + the NCI-at-acquisition
 * election · ppa_allocations — the APPEND-ONLY PPA worksheet, the
 * ORIGINAL/REVERSAL line-kind law) · the 0261 IFRS 2 pair (sbp_plans —
 * the EQUITY_SETTLED/CASH_SETTLED class law · sbp_grants) · the 0262
 * IAS 19 family three (db_plans · actuarial_assumptions — the versioned
 * sourced register · actuarial_runs — the append-only run history) · the
 * 0263 IAS 29 pair (inflation_indices — the designation-gated series
 * register with the NOT-NULL official evidence · hyperinflation_runs —
 * the bounded run ledger) · the 0264 L2-18 pair (xbrl_mappings — the
 * taxonomy mapping layer · xbrl_tagged_facts). */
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
  `[chain-run-${run}] ifrs tables live: ${ifrsTablesLive.length}/11 ${ifrsTablesLive.length === 11 ? "(ALL ELEVEN)" : `MISSING: ${IFRS_TABLES.filter((t) => !ifrsTablesLive.includes(t)).join(",")}`}`,
);

/* THE CHECK-RLS EXPECTED COUNT DERIVED LIVE (the W-282 re-authoring kept):
 * the checker itself renders its count from docs/database/ENTITY_CATALOG.md
 * (the same `/^\s*\|\s*`([a-z0-9_]+)`/` row scan) — this proof reads the
 * SAME file with the SAME regex, so the expected number can never drift
 * from the checker's own source of truth; at this head it renders 517 (the
 * D-01 number, pinned below). */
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
  journalCount !== 266 ||
  rls.status !== 0 ||
  permTotal !== 503 ||
  nineCount !== 9 ||
  ownerGrants !== 9 ||
  accountantGrants !== 8 ||
  viewerGrants !== 0 ||
  salesGrants !== 0 ||
  platformAdminGrants !== 0 ||
  flagsByPlan.starter?.length !== 0 ||
  flagsByPlan.business?.length !== 1 ||
  flagsByPlan.enterprise?.length !== 4 ||
  ifrsTablesLive.length !== 11 ||
  expectedTables !== 528 ||
  !rlsLine.includes(`${expectedTables} catalog tables`)
) {
  process.exit(1);
}
