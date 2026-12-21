/* W-331 Task 23 — the check:rls CLI's own scratch proof (the W-0/W-39/
 * W-319/W-327 precedent: the CLI needs a LIVE migrated DB via
 * MIGRATE_DATABASE_URL — no standing local PG in this box — so the
 * documented local-gate invocation boots a scratch embedded PG16, applies
 * the FULL chain (271 at this head, rendered live from the journal, never
 * hardcoded), runs the ROOT PACKAGE SCRIPT `pnpm check:rls` against it,
 * stops. The port rides the collision-avoidance ladder's next rung after
 * the W-331 chain runs (16125/16126 → 16135). NOTHING else is proved here
 * — the chain-from-zero ×2 proofs are Task 22's own logs. */
import { rmSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(
  // the real workspace package whose node_modules carries embedded-postgres
  new URL("../../apps/api/package.json", import.meta.url),
);
const EmbeddedPostgres = require("embedded-postgres").default;

const PORT = 16135;
const dataDir = join(tmpdir(), "erp-w331-rls");
rmSync(dataDir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: PORT,
  persistent: false,
});

await pg.initialise();
console.log("SCRATCH_INITDB");
await pg.start();
await pg.createDatabase("erp");
console.log("SCRATCH_READY");

const migrateUrl = `postgres://postgres:postgres@127.0.0.1:${PORT}/erp`;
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
console.log(`CHAIN_${journal.entries.length}_APPLIED (journal rendered live)`);

console.log("RLS_CHECK — the root package script: pnpm check:rls");
const rls = spawnSync("pnpm", ["run", "check:rls"], {
  cwd: process.cwd(),
  env: { ...process.env, MIGRATE_DATABASE_URL: migrateUrl },
  encoding: "utf8",
  timeout: 300_000,
});
console.log(rls.stdout);
console.error(rls.stderr);

console.log("SCRATCH_STOPPING");
await pg.stop();
console.log("SCRATCH_STOPPED exit=0");
process.exit(rls.status ?? 1);
