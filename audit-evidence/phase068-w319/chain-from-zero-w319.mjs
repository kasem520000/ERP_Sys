/* W-319 chain-from-zero proof — boot a scratch embedded PG, apply the FULL
 * migration chain (270 at this head — the FOUR-slot 068 tail 0267…0270 on
 * top of the 067 chain; every diff disclosed at the verification block
 * below) from zero, verify schema_version = journal count (BOTH pinned at
 * 270 — the live journal is the authority), verify the 0270 ACCRUAL &
 * RECURRING GRANTS BLOCK live (the NINE keys — accounting.schedules.manage
 * · accounting.schedules.post · accounting.accruals.manage ·
 * sales.recurring.manage · sales.standing-orders.manage ·
 * sales.subscriptions.manage · sales.usage.manage ·
 * sales.contract-balances.read · accounting.allocation.read — with the
 * permissions total 512 and the role grants: the OWNER template ALL NINE
 * · the ACCOUNTANT template ALL NINE [no SoD key this family — the
 * posting rides the standing accounting keys] · the SALES template the
 * FOUR sales.* manage keys [the matrix sales.commissions.manage
 * namespace precedent] · the VIEWER template the TWO read keys, the
 * PLATFORM_ADMIN template NONE [there is NO platform-plane register this
 * phase — the D-02 disclosure]), the THREE family feature flags —
 * accounting.accrual_engine + sales.recurring_billing +
 * sales.subscriptions_depth (ALL business + enterprise — the tier-4
 * precedent; ALL underscore segments, the F1 law shipped at the FIRST
 * authoring), the SEVEN 068 family tables live + the ADDITIVE columns on
 * the three EXISTING registers (recurring_journals reversal_mode +
 * accrual_kind + accrual_journal_id + reversal_journal_id ·
 * sales_invoice_lines is_deferred + deferral_schedule_id ·
 * supplier_invoice_lines is_prepaid + prepaid_schedule_id), run
 * check:rls (the 535-catalog head), stop.
 *
 * THE W-319 ADAPTATION vs the W-302 harness (disclosed, every diff): the
 * 0265 grants-block + 11-ifrs-tables verification REPLACED by the 0270
 * grants-block + 7-068-tables + the three additive-column-family
 * verification (this head's own proof — the 068 mandate's D-01/D-02/D-09/
 * D-10 numbers, re-authored not copied); the chain head PINNED at 270;
 * the port base 16105 (runs 1/2 → 16106/16107; the W-203 base 16015, the
 * W-205 16025, the W-226 16035, the W-230 16045, the W-244 16055, the
 * W-264 16065, the W-282 16075, the W-298 16085, the W-302 16095 — the
 * collision-avoidance ladder); the check-rls expected table count DERIVED
 * LIVE from docs/database/ENTITY_CATALOG.md (the SAME regex check-rls
 * itself reads — the W-282/W-302 discipline kept: this head renders 535,
 * pinned as the D-02 number). Everything else verbatim: the scratch
 * embedded PG, the drizzle-kit migrate from zero, the applied ===
 * journalCount === schema_version assertion, the check-rls invocation +
 * parse, the clean stop. */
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
const dataDir = join(tmpdir(), `erp-w319-chain-${run}`);
rmSync(dataDir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: 16105 + Number(run),
  persistent: false,
});

await pg.initialise();
await pg.start();
await pg.createDatabase("erp");

const migrateUrl = `postgres://postgres:postgres@127.0.0.1:${16105 + Number(run)}/erp`;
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

/* THE 0270 ACCRUAL & RECURRING GRANTS BLOCK VERIFIED LIVE (every number
 * from the live DB — the 068 head's own proof, D-02/D-09/D-10, NOT the
 * 067 shape): the permissions total 512 (the 503 baseline + the NINE
 * accrual/recurring keys); the NINE keys all present; the role grants:
 * the OWNER template ALL NINE (no SoD key this family) · the ACCOUNTANT
 * ALL NINE (the accounting plane's daily user + the sales-plane keys per
 * the matrix precedent) · the SALES template the FOUR sales.* manage
 * keys · the VIEWER template the TWO read keys · the PLATFORM_ADMIN
 * template NONE (no platform-plane register this phase, the D-02
 * disclosure); the flags: accounting.accrual_engine +
 * sales.recurring_billing + sales.subscriptions_depth on business +
 * enterprise ONLY (ALL underscore segments — the F1 law shipped at the
 * FIRST authoring, the 0266 lesson). */
const P68_KEYS = [
  "accounting.schedules.manage",
  "accounting.schedules.post",
  "accounting.accruals.manage",
  "sales.recurring.manage",
  "sales.standing-orders.manage",
  "sales.subscriptions.manage",
  "sales.usage.manage",
  "sales.contract-balances.read",
  "accounting.allocation.read",
];
const P68_FLAGS = [
  "accounting.accrual_engine",
  "sales.recurring_billing",
  "sales.subscriptions_depth",
];
const permTotal = (
  await client.query("SELECT count(*)::int AS n FROM permissions")
).rows[0].n;
const nineCount = (
  await client.query("SELECT count(*)::int AS n FROM permissions WHERE key = ANY($1)", [P68_KEYS])
).rows[0].n;
const roleGrants = async (roleKey) =>
  (
    await client.query(
      `SELECT count(*)::int AS n FROM role_permissions rp
         JOIN roles r ON r.id = rp.role_id
         JOIN permissions p ON p.key = rp.permission_id
        WHERE r.key = '${roleKey}' AND r.tenant_id IS NULL AND p.key = ANY($1)`,
      [P68_KEYS],
    )
  ).rows[0].n;
const ownerGrants = await roleGrants("owner");
const accountantGrants = await roleGrants("accountant");
const salesGrants = await roleGrants("sales");
const viewerGrants = await roleGrants("viewer");
const platformAdminGrants = await roleGrants("platform_admin");
const flagsRows = await client.query(
  `SELECT key, feature_keys FROM plans`,
);
const flagsByPlan = Object.fromEntries(
  flagsRows.rows.map((r) => [
    r.key,
    P68_FLAGS.filter((flag) => (r.feature_keys ?? []).includes(flag)),
  ]),
);
/* THE SEVEN 068 FAMILY TABLES verified live (information_schema) — the
 * TWO 0267 allocation tables (allocation_schedules +
 * allocation_schedule_lines — the period grid with the partial-unique
 * exactly-once guard) · the THREE 0268 recurring-commerce tables
 * (recurring_invoice_templates + recurring_invoice_runs [the
 * append-only idempotent run ledger] + standing_orders [the
 * blanket_orders discipline mirrored, no eighth register]) · the TWO
 * 0269 usage/balance tables (subscription_usage_events [the honest
 * naming deviation: the plan's "usage_events" is already the 065 growth
 * telemetry register] + contract_balances [the append-only IFRS-15
 * derived register]). PLUS the ADDITIVE COLUMN FAMILIES on the three
 * EXISTING registers verified present: recurring_journals (reversal_mode
 * + accrual_kind + accrual_journal_id + reversal_journal_id — the
 * auto-reversal pair) + sales_invoice_lines (is_deferred +
 * deferral_schedule_id) + supplier_invoice_lines (is_prepaid +
 * prepaid_schedule_id — the deferral/prepaid flags). */
const P68_TABLES = [
  "allocation_schedules",
  "allocation_schedule_lines",
  "recurring_invoice_templates",
  "recurring_invoice_runs",
  "standing_orders",
  "subscription_usage_events",
  "contract_balances",
];
const p68TablesLive = (
  await client.query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = ANY($1)`,
    [P68_TABLES],
  )
).rows.map((r) => r.table_name);
const additiveCols = async (table, cols) =>
  (
    await client.query(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1 AND column_name = ANY($2)`,
      [table, cols],
    )
  ).rows.map((r) => r.column_name);
const recurringCols = await additiveCols("recurring_journals", [
  "reversal_mode",
  "accrual_kind",
  "accrual_journal_id",
  "reversal_journal_id",
]);
const salesLineCols = await additiveCols("sales_invoice_lines", [
  "is_deferred",
  "deferral_schedule_id",
]);
const supplierLineCols = await additiveCols("supplier_invoice_lines", [
  "is_prepaid",
  "prepaid_schedule_id",
]);
await client.end();

console.log(
  `[chain-run-${run}] CHAIN_${applied}_APPLIED — schema_version=${schemaState.rows[0]?.value} · journal=${journalCount}`,
);
console.log(
  `[chain-run-${run}] 0270 grants: permissions_total=${permTotal} · nine_keys=${nineCount} · owner=${ownerGrants} · accountant=${accountantGrants} · sales=${salesGrants} · viewer=${viewerGrants} · platform_admin=${platformAdminGrants}`,
);
console.log(
  `[chain-run-${run}] flags: starter=[${flagsByPlan.starter}] · business=[${flagsByPlan.business}] · enterprise=[${flagsByPlan.enterprise}]`,
);
console.log(
  `[chain-run-${run}] 068 tables live: ${p68TablesLive.length}/7 ${p68TablesLive.length === 7 ? "(ALL SEVEN)" : `MISSING: ${P68_TABLES.filter((t) => !p68TablesLive.includes(t)).join(",")}`}`,
);
console.log(
  `[chain-run-${run}] additive columns: recurring_journals ${recurringCols.length}/4 · sales_invoice_lines ${salesLineCols.length}/2 · supplier_invoice_lines ${supplierLineCols.length}/2`,
);

/* THE CHECK-RLS EXPECTED COUNT DERIVED LIVE (the W-282/W-302
 * re-authoring kept): the checker itself renders its count from
 * docs/database/ENTITY_CATALOG.md (the same `/^\s*\|\s*`([a-z0-9_]+)`/`
 * row scan) — this proof reads the SAME file with the SAME regex, so the
 * expected number can never drift from the checker's own source of
 * truth; at this head it renders 535 (the D-02 number, pinned below). */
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
  journalCount !== 270 ||
  rls.status !== 0 ||
  permTotal !== 512 ||
  nineCount !== 9 ||
  ownerGrants !== 9 ||
  accountantGrants !== 9 ||
  salesGrants !== 4 ||
  viewerGrants !== 2 ||
  platformAdminGrants !== 0 ||
  flagsByPlan.starter?.length !== 0 ||
  flagsByPlan.business?.length !== 3 ||
  flagsByPlan.enterprise?.length !== 3 ||
  p68TablesLive.length !== 7 ||
  recurringCols.length !== 4 ||
  salesLineCols.length !== 2 ||
  supplierLineCols.length !== 2 ||
  expectedTables !== 535 ||
  !rlsLine.includes(`${expectedTables} catalog tables`)
) {
  process.exit(1);
}
