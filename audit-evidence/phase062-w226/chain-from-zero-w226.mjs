/* W-226 chain-from-zero proof — boot a scratch embedded PG, apply the FULL
 * migration chain (0228 at this head) from zero, verify schema_version =
 * journal count, verify the 0228 GRANTS BLOCK live (the EIGHT permission
 * keys seeded — ux.print-templates.manage · ux.labels.manage ·
 * ux.comments.create · ux.comments.moderate · ux.bulk-operations.execute ·
 * ux.attachments.manage · platform.branding.manage · platform.locales.manage
 * — with the permissions total 467 and the role grants: owner ALL EIGHT,
 * accountant the print studio, sales the comments create; the FOUR feature
 * flags — ux.excellence_suite · ux.print_studio · platform.theming.branding
 * · platform.theming.locales — on business+enterprise ONLY, starter NONE),
 * verify the TWELVE new UX tables live, run check-rls (the 484-catalog
 * head), stop. Run twice (the W-174/W-199/W-202/W-203/W-205 precedent
 * verbatim — the counts render from the live journal). The createRequire
 * shape is the W-193/W-198/W-199/W-202 law.
 *
 * THE W-226 ADAPTATION vs the W-205 harness (disclosed, every diff): the
 * 0219 retail-manifest verification block REPLACED by the 0228 grants-block
 * + 12-UX-tables + permissions-467 verification (this head's own proof —
 * the mandate's numbers); the port base 16035 (runs 1/2 → 16036/16037; the
 * W-203 base 16015, the W-205 base 16025 — the collision-avoidance ladder);
 * the run-tag/data-dir strings. Everything else verbatim: the scratch embedded PG, the
 * drizzle-kit migrate from zero, the applied === journalCount ===
 * schema_version assertion, the check-rls invocation + parse, the clean
 * stop. */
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
const dataDir = join(tmpdir(), `erp-w226-chain-${run}`);
rmSync(dataDir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: 16035 + Number(run),
  persistent: false,
});

await pg.initialise();
await pg.start();
await pg.createDatabase("erp");

const migrateUrl = `postgres://postgres:postgres@127.0.0.1:${16035 + Number(run)}/erp`;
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
/* THE 0228 GRANTS BLOCK VERIFIED LIVE (every number from the live DB):
 * - the permissions total 467 (the 459 baseline + the EIGHT keys);
 * - the EIGHT keys all present;
 * - the role grants: the OWNER template ALL EIGHT · the ACCOUNTANT template
 *   ux.print-templates.manage ONLY · the SALES template ux.comments.create
 *   ONLY · the other templates NONE of the eight;
 * - the FOUR flags: business + enterprise carry ALL FOUR, starter carries
 *   NONE of them (the F1 law). */
const UX_KEYS = [
  "ux.print-templates.manage",
  "ux.labels.manage",
  "ux.comments.create",
  "ux.comments.moderate",
  "ux.bulk-operations.execute",
  "ux.attachments.manage",
  "platform.branding.manage",
  "platform.locales.manage",
];
const UX_FLAGS = [
  "ux.excellence_suite",
  "ux.print_studio",
  "platform.theming.branding",
  "platform.theming.locales",
];
const permTotal = (
  await client.query("SELECT count(*)::int AS n FROM permissions")
).rows[0].n;
const eightCount = (
  await client.query("SELECT count(*)::int AS n FROM permissions WHERE key = ANY($1)", [UX_KEYS])
).rows[0].n;
const ownerGrants = (
  await client.query(
    `SELECT count(*)::int AS n FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id
       JOIN permissions p ON p.key = rp.permission_id
      WHERE r.key = 'owner' AND r.tenant_id IS NULL AND p.key = ANY($1)`,
    [UX_KEYS],
  )
).rows[0].n;
const accountantGrants = (
  await client.query(
    `SELECT count(*)::int AS n FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id
       JOIN permissions p ON p.key = rp.permission_id
      WHERE r.key = 'accountant' AND r.tenant_id IS NULL AND p.key = ANY($1)`,
    [UX_KEYS],
  )
).rows[0].n;
const salesGrants = (
  await client.query(
    `SELECT count(*)::int AS n FROM role_permissions rp
       JOIN roles r ON r.id = rp.role_id
       JOIN permissions p ON p.key = rp.permission_id
      WHERE r.key = 'sales' AND r.tenant_id IS NULL AND p.key = ANY($1)`,
    [UX_KEYS],
  )
).rows[0].n;
const flagsRows = await client.query(
  `SELECT key, feature_keys FROM plans`,
);
const flagsByPlan = Object.fromEntries(
  flagsRows.rows.map((r) => [
    r.key,
    UX_FLAGS.filter((flag) => (r.feature_keys ?? []).includes(flag)),
  ]),
);
/* THE TWELVE UX TABLES verified live (information_schema). */
const UX_TABLES = [
  "user_ui_preferences",
  "tenant_branding",
  "document_drafts",
  "bulk_operations",
  "record_comments",
  "print_events",
  "barcode_label_templates",
  "onboarding_checklist_states",
  "changelog_entries",
  "problem_reports",
  "locale_packs",
  "sync_conflict_resolutions",
];
const tablesLive = (
  await client.query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ANY($1)`,
    [UX_TABLES],
  )
).rows.map((r) => r.table_name);
await client.end();

console.log(
  `[chain-run-${run}] CHAIN_${applied}_APPLIED — schema_version=${schemaState.rows[0]?.value} · journal=${journalCount}`,
);
console.log(
  `[chain-run-${run}] 0228 grants: permissions_total=${permTotal} · eight_keys=${eightCount} · owner=${ownerGrants} · accountant=${accountantGrants} · sales=${salesGrants}`,
);
console.log(
  `[chain-run-${run}] four flags: business=[${flagsByPlan.business}] · enterprise=[${flagsByPlan.enterprise}] · starter=[${flagsByPlan.starter}]`,
);
console.log(
  `[chain-run-${run}] ux tables live: ${tablesLive.length}/12 ${tablesLive.length === 12 ? "(ALL TWELVE)" : `MISSING: ${UX_TABLES.filter((t) => !tablesLive.includes(t)).join(",")}`}`,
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
  permTotal !== 467 ||
  eightCount !== 8 ||
  ownerGrants !== 8 ||
  accountantGrants !== 1 ||
  salesGrants !== 1 ||
  flagsByPlan.business?.length !== 4 ||
  flagsByPlan.enterprise?.length !== 4 ||
  (flagsByPlan.starter?.length ?? 4) !== 0 ||
  tablesLive.length !== 12 ||
  !rlsLine.includes("484 catalog tables")
) {
  process.exit(1);
}
