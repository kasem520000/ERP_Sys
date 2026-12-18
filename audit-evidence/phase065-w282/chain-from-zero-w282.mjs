/* W-282 chain-from-zero proof — boot a scratch embedded PG, apply the FULL
 * migration chain (248 at this head — the 13-slot growth tail 0236…0248 on
 * top of the W-268 0239 grants block over the 0236–0238 growth core; every
 * diff disclosed at the verification block below) from zero, verify
 * schema_version = journal count (BOTH pinned at 248 — the live journal is
 * the authority, the plan's "(239)" was plan-time), verify the 0239 GROWTH
 * GRANTS BLOCK live (the SIX growth-platform permission keys seeded —
 * growth.referrals.manage · growth.partners.manage · growth.campaigns.manage
 * · growth.analytics.view · growth.feedback.moderate ·
 * platform.trust.manage — with the permissions total 483 and the role
 * grants: the platform_admin template ALL SIX, the owner/accountant/sales
 * templates NONE — D-05's platform-plane-only reading, the tenant surfaces
 * need no new keys), the TWO family feature flags — growth.referrals +
 * growth.tips — on ALL THREE plans (starter + business + enterprise —
 * D-06's public-plane reading, the F1 underscore law re-pinned), the
 * ELEVEN growth tables live (the 0236–0239 slots: the FIVE 0236 channel
 * tables + the FOUR 0237 telemetry/health/campaign tables + the TWO 0238
 * feedback tables), run check:rls (the 504-catalog head), stop. Run twice
 * (the W-174/W-199/W-202/W-203/W-205/W-226/W-230/W-244/W-264 precedent
 * verbatim — the counts render from the live journal).
 *
 * THE W-282 ADAPTATION vs the W-264 harness (disclosed, every diff): the
 * 0234 AI grants-block + 4-ai-tables + opt_in-column verification REPLACED
 * by the 0239 growth grants-block + 11-growth-tables verification (this
 * head's own proof — the 065 mandate's D-05/D-06 numbers, re-authored not
 * copied); the chain head PINNED at 248 (the W-264 proof trusted the
 * applied===journal===schema_version law alone — this proof keeps the law
 * AND pins the head's own number, so a tree drift fails loudly); the
 * port base 16075 (runs 1/2 → 16076/16077; the W-203 base 16015, the
 * W-205 base 16025, the W-226 base 16035, the W-230 base 16045, the
 * W-244 base 16055, the W-264 base 16065 — the collision-avoidance
 * ladder); the check-rls expected table count DERIVED LIVE from
 * docs/database/ENTITY_CATALOG.md (the SAME regex check-rls itself reads —
 * the W-264 proof hardcoded its 493; this head renders 504, pinned as the
 * D-01 number) and the run-tag/data-dir strings. The createRequire base is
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
const dataDir = join(tmpdir(), `erp-w282-chain-${run}`);
rmSync(dataDir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: 16075 + Number(run),
  persistent: false,
});

await pg.initialise();
await pg.start();
await pg.createDatabase("erp");

const migrateUrl = `postgres://postgres:postgres@127.0.0.1:${16075 + Number(run)}/erp`;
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

/* THE 0239 GROWTH GRANTS BLOCK VERIFIED LIVE (every number from the live
 * DB — the 065 head's own proof, D-05/D-06, NOT the 064 shape):
 * - the permissions total 483 (the 477 baseline + the SIX growth keys);
 * - the SIX keys all present (the five growth.* family keys + the
 *   platform.trust.manage key the growth plane's public surfaces ride —
 *   ALL platform-plane operator keys, the matrix §3.10 law);
 * - the role grants: the PLATFORM_ADMIN template ALL SIX (the
 *   platform-plane-only reading — the tenant-plane surfaces [the referral
 *   card, the tips, the voting, the trust pages, the changelog] need NO
 *   new tenant keys) · the OWNER/ACCOUNTANT/SALES templates NONE of the
 *   six (D-05's own disclosed reading);
 * - the flags: ALL THREE plans (starter + business + enterprise — the
 *   public-plane reading, D-06) carry BOTH family flags
 *   (growth.referrals + growth.tips — ALL underscore segments, the F1
 *   law re-pinned at the first authoring, the 0232 correction class
 *   never re-hit). */
const GROWTH_KEYS = [
  "growth.referrals.manage",
  "growth.partners.manage",
  "growth.campaigns.manage",
  "growth.analytics.view",
  "growth.feedback.moderate",
  "platform.trust.manage",
];
const GROWTH_FLAGS = ["growth.referrals", "growth.tips"];
const permTotal = (
  await client.query("SELECT count(*)::int AS n FROM permissions")
).rows[0].n;
const sixCount = (
  await client.query("SELECT count(*)::int AS n FROM permissions WHERE key = ANY($1)", [GROWTH_KEYS])
).rows[0].n;
const platformAdminGrants = (
  await client.query(
    `SELECT count(*)::int AS n FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id
       JOIN permissions p ON p.key = rp.permission_id
      WHERE r.key = 'platform_admin' AND r.tenant_id IS NULL AND p.key = ANY($1)`,
    [GROWTH_KEYS],
  )
).rows[0].n;
const ownerGrants = (
  await client.query(
    `SELECT count(*)::int AS n FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id
       JOIN permissions p ON p.key = rp.permission_id
      WHERE r.key = 'owner' AND r.tenant_id IS NULL AND p.key = ANY($1)`,
    [GROWTH_KEYS],
  )
).rows[0].n;
const accountantGrants = (
  await client.query(
    `SELECT count(*)::int AS n FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id
       JOIN permissions p ON p.key = rp.permission_id
      WHERE r.key = 'accountant' AND r.tenant_id IS NULL AND p.key = ANY($1)`,
    [GROWTH_KEYS],
  )
).rows[0].n;
const salesGrants = (
  await client.query(
    `SELECT count(*)::int AS n FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id
       JOIN permissions p ON p.key = rp.permission_id
      WHERE r.key = 'sales' AND r.tenant_id IS NULL AND p.key = ANY($1)`,
    [GROWTH_KEYS],
  )
).rows[0].n;
const flagsRows = await client.query(
  `SELECT key, feature_keys FROM plans`,
);
const flagsByPlan = Object.fromEntries(
  flagsRows.rows.map((r) => [
    r.key,
    GROWTH_FLAGS.filter((flag) => (r.feature_keys ?? []).includes(flag)),
  ]),
);
/* THE ELEVEN GROWTH TABLES verified live (information_schema) — the
 * 0236–0239 slots (the four slots' +11 together, the D-01 law): the FIVE
 * 0236 channel tables (referral_codes · reward_credits — the append-only
 * credit ledger — · partner_accounts · partner_tenant_links — the
 * RECORDED-consent law — · partner_commission_statements) · the FOUR
 * 0237 telemetry/health/campaign tables (growth_settings — the ONE row
 * per tenant telemetry opt-out floor — · usage_events ·
 * customer_health_scores · announcement_campaigns) · the TWO 0238
 * feedback tables (feature_requests · feature_request_votes). */
const GROWTH_TABLES = [
  "referral_codes",
  "reward_credits",
  "partner_accounts",
  "partner_tenant_links",
  "partner_commission_statements",
  "growth_settings",
  "usage_events",
  "customer_health_scores",
  "announcement_campaigns",
  "feature_requests",
  "feature_request_votes",
];
const growthTablesLive = (
  await client.query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ANY($1)`,
    [GROWTH_TABLES],
  )
).rows.map((r) => r.table_name);
await client.end();

console.log(
  `[chain-run-${run}] CHAIN_${applied}_APPLIED — schema_version=${schemaState.rows[0]?.value} · journal=${journalCount}`,
);
console.log(
  `[chain-run-${run}] 0239 grants: permissions_total=${permTotal} · six_keys=${sixCount} · platform_admin=${platformAdminGrants} · owner=${ownerGrants} · accountant=${accountantGrants} · sales=${salesGrants}`,
);
console.log(
  `[chain-run-${run}] flags: starter=[${flagsByPlan.starter}] · business=[${flagsByPlan.business}] · enterprise=[${flagsByPlan.enterprise}]`,
);
console.log(
  `[chain-run-${run}] growth tables live: ${growthTablesLive.length}/11 ${growthTablesLive.length === 11 ? "(ALL ELEVEN)" : `MISSING: ${GROWTH_TABLES.filter((t) => !growthTablesLive.includes(t)).join(",")}`}`,
);

/* THE CHECK-RLS EXPECTED COUNT DERIVED LIVE (the W-282 re-authoring): the
 * checker itself renders its count from docs/database/ENTITY_CATALOG.md
 * (the same `/^\s*\|\s*`([a-z0-9_]+)`/` row scan) — this proof reads the
 * SAME file with the SAME regex, so the expected number can never drift
 * from the checker's own source of truth; at this head it renders 504 (the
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
  journalCount !== 248 ||
  rls.status !== 0 ||
  permTotal !== 483 ||
  sixCount !== 6 ||
  platformAdminGrants !== 6 ||
  ownerGrants !== 0 ||
  accountantGrants !== 0 ||
  salesGrants !== 0 ||
  flagsByPlan.starter?.length !== 2 ||
  flagsByPlan.business?.length !== 2 ||
  flagsByPlan.enterprise?.length !== 2 ||
  growthTablesLive.length !== 11 ||
  expectedTables !== 504 ||
  !rlsLine.includes(`${expectedTables} catalog tables`)
) {
  process.exit(1);
}
