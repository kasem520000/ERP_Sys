/* W-298 chain-from-zero proof — boot a scratch embedded PG, apply the FULL
 * migration chain (259 at this head — the SIX-slot 066 tail 0254…0259 on
 * top of the W-286 five-slot foundation 0249…0253; every diff disclosed at
 * the verification block below) from zero, verify schema_version = journal
 * count (BOTH pinned at 259 — the live journal is the authority, the plan's
 * "(253)" was plan-time at W-285), verify the 0253 IFRS GRANTS BLOCK live
 * (the ELEVEN ifrs permission keys seeded — ifrs.related-parties.manage ·
 * ifrs.grants.manage · ifrs.held-for-sale.manage ·
 * ifrs.investment-property.manage · ifrs.goodwill.manage ·
 * ifrs.provisions.manage · ifrs.impairment.manage · ifrs.impairment.approve
 * · ifrs.going-concern.manage · ifrs.disclosures.read · ifrs.ecl.manage —
 * with the permissions total 494 and the role grants: the OWNER template
 * ALL ELEVEN [the approver class], the ACCOUNTANT template TEN [the daily
 * author class — all EXCEPT ifrs.impairment.approve, the SoD split: the
 * approver ≠ the author, the D-10/D-15 law], the VIEWER template ONE
 * [ifrs.disclosures.read, the 0142 §1 read-only law], the SALES template
 * NONE, the PLATFORM_ADMIN template NONE [there is NO platform-plane IFRS
 * register this phase — the D-02 disclosure]), the TWO family feature flags
 * — ifrs.measurements (business + enterprise — the measurement family) +
 * ifrs.disclosures (enterprise ONLY — the disclosure-pack tier) — with the
 * F1 underscore law, the THIRTEEN ifrs family tables live (the ELEVEN W-286
 * tables across 0249/0250/0251/0252 + the TWO later-window allocation
 * ledgers: cgu_asset_allocations [0256, W-290] + goodwill_cgu_allocations
 * [0257, W-291] — the append-only allocation windows), run check:rls (the
 * 517-catalog head), stop. Run twice (the W-174/W-199/W-202/W-203/W-205/
 * W-226/W-230/W-244/W-264/W-282 precedent verbatim — the counts render from
 * the live journal).
 *
 * THE W-298 ADAPTATION vs the W-282 harness (disclosed, every diff): the
 * 0239 growth grants-block + 11-growth-tables verification REPLACED by the
 * 0253 IFRS grants-block + 13-ifrs-tables verification (this head's own
 * proof — the 066 mandate's D-02/D-05/D-10 numbers, re-authored not
 * copied); the chain head PINNED at 259 (the W-282 proof pinned 248); the
 * port base 16085 (runs 1/2 → 16086/16087; the W-203 base 16015, the
 * W-205 base 16025, the W-226 base 16035, the W-230 base 16045, the
 * W-244 base 16055, the W-264 base 16065, the W-282 base 16075 — the
 * collision-avoidance ladder); the check-rls expected table count DERIVED
 * LIVE from docs/database/ENTITY_CATALOG.md (the SAME regex check-rls itself
 * reads — the W-282 discipline kept: this head renders 517, pinned as the
 * D-01 number) and the run-tag/data-dir strings. The createRequire base is
 * the W-230 depth fix ("../../apps/api/package.json" — the real workspace
 * package whose node_modules carries embedded-postgres). Everything else
 * verbatim: the scratch embedded PG, the drizzle-kit migrate from zero, the
 * applied === journalCount === schema_version assertion, the check-rls
 * invocation + parse, the clean stop. */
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
const dataDir = join(tmpdir(), `erp-w298-chain-${run}`);
rmSync(dataDir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: 16085 + Number(run),
  persistent: false,
});

await pg.initialise();
await pg.start();
await pg.createDatabase("erp");

const migrateUrl = `postgres://postgres:postgres@127.0.0.1:${16085 + Number(run)}/erp`;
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

/* THE 0253 IFRS GRANTS BLOCK VERIFIED LIVE (every number from the live DB —
 * the 066 head's own proof, D-02/D-05/D-10, NOT the 065 shape):
 * - the permissions total 494 (the 483 baseline + the ELEVEN ifrs keys);
 * - the ELEVEN keys all present (the IFRS Advanced Compliance I family —
 *   ALL tenant-plane accountant keys, the D-10 law, with the SoD approval
 *   key ifrs.impairment.approve split out for the owner alone);
 * - the role grants: the OWNER template ALL ELEVEN (the approver class) ·
 *   the ACCOUNTANT template TEN (the daily author class — everything EXCEPT
 *   ifrs.impairment.approve, the SoD split) · the VIEWER template ONE
 *   (ifrs.disclosures.read — the 0142 §1 read-only law) · the SALES
 *   template NONE · the PLATFORM_ADMIN template NONE (no platform-plane
 *   IFRS register this phase, the D-02 disclosure);
 * - the flags: ifrs.measurements on business + enterprise (starter does
 *   NOT get the measurement family — the declared neutral zero) ·
 *   ifrs.disclosures on enterprise ONLY (ALL underscore segments, the F1
 *   law re-pinned at the first authoring, the 0232 correction class never
 *   re-hit). */
const IFRS_KEYS = [
  "ifrs.related-parties.manage",
  "ifrs.grants.manage",
  "ifrs.held-for-sale.manage",
  "ifrs.investment-property.manage",
  "ifrs.goodwill.manage",
  "ifrs.provisions.manage",
  "ifrs.impairment.manage",
  "ifrs.impairment.approve",
  "ifrs.going-concern.manage",
  "ifrs.disclosures.read",
  "ifrs.ecl.manage",
];
const IFRS_FLAGS = ["ifrs.measurements", "ifrs.disclosures"];
const permTotal = (
  await client.query("SELECT count(*)::int AS n FROM permissions")
).rows[0].n;
const elevenCount = (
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
/* THE THIRTEEN IFRS FAMILY TABLES verified live (information_schema) — the
 * ELEVEN W-286 tables (the four slots 0249…0252) + the TWO later-window
 * append-only allocation ledgers (the 0256/0257 slots): the FIVE 0249
 * measurement-core tables (related_party_relations · government_grants ·
 * provisions · provision_movements — the append-only movement ledger — ·
 * contingencies — disclosure-only by construction, no journal link column
 * at all) · the THREE 0250 impairment-family tables (cgus — the D-15
 * approval-gated register — · impairment_tests · goodwill_records) · the
 * ONE 0251 going-concern table (going_concern_assessments) · the TWO 0252
 * ECL tables (ecl_rates — the evidenced-rate register — · ecl_runs — the
 * append-only run ledger) · the 0256 cgu_asset_allocations + the 0257
 * goodwill_cgu_allocations (the append-only allocation windows with the
 * one-open-window law). */
const IFRS_TABLES = [
  "related_party_relations",
  "government_grants",
  "provisions",
  "provision_movements",
  "contingencies",
  "cgus",
  "impairment_tests",
  "goodwill_records",
  "going_concern_assessments",
  "ecl_rates",
  "ecl_runs",
  "cgu_asset_allocations",
  "goodwill_cgu_allocations",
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
  `[chain-run-${run}] 0253 grants: permissions_total=${permTotal} · eleven_keys=${elevenCount} · owner=${ownerGrants} · accountant=${accountantGrants} · viewer=${viewerGrants} · sales=${salesGrants} · platform_admin=${platformAdminGrants}`,
);
console.log(
  `[chain-run-${run}] flags: starter=[${flagsByPlan.starter}] · business=[${flagsByPlan.business}] · enterprise=[${flagsByPlan.enterprise}]`,
);
console.log(
  `[chain-run-${run}] ifrs tables live: ${ifrsTablesLive.length}/13 ${ifrsTablesLive.length === 13 ? "(ALL THIRTEEN)" : `MISSING: ${IFRS_TABLES.filter((t) => !ifrsTablesLive.includes(t)).join(",")}`}`,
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
  journalCount !== 259 ||
  rls.status !== 0 ||
  permTotal !== 494 ||
  elevenCount !== 11 ||
  ownerGrants !== 11 ||
  accountantGrants !== 10 ||
  viewerGrants !== 1 ||
  salesGrants !== 0 ||
  platformAdminGrants !== 0 ||
  flagsByPlan.starter?.length !== 0 ||
  flagsByPlan.business?.length !== 1 ||
  flagsByPlan.enterprise?.length !== 2 ||
  ifrsTablesLive.length !== 13 ||
  expectedTables !== 517 ||
  !rlsLine.includes(`${expectedTables} catalog tables`)
) {
  process.exit(1);
}
