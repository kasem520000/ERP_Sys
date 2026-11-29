/**
 * PHASE-053 W-0 — THE STANDALONE SCRATCH PROOF (the W-19/W-22/W-0/
 * W-33/W-34/W-36/W-37/W-40/052-W0 shape): initdb a scratch embedded PG16 →
 * apply the 131-chain from zero (the 052 closure head 9f6681c's own count
 * STANDING — the plan wave is DOCS-ONLY: zero migrations move, the chain
 * stays at the 0131 head; verified against the tree before the claim:
 * 131 SQL files · 131 journal entries) → run check-rls against it → clean
 * shutdown. One process, one log. Run TWICE (السلسلة من الصفر مرتين) —
 * both logs kept; run 2 at its own SCRATCH_PORT.
 *
 * Invocation (this session, disclosed in the wave README): from the
 * apps/api cwd — `pnpm exec tsx
 * ../../audit-evidence/phase053-plan/scratch-rls-proof.ts` — the process cwd
 * is apps/api, so the drizzle-kit binary is invoked DIRECTLY
 * (node_modules/.bin) and check-rls runs through the repo root's tsx on
 * the documented script path.
 */
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "pg";
import EmbeddedPostgres from "embedded-postgres";

const PORT = Number(process.env.SCRATCH_PORT ?? 5499); // run 2 overrides to 5498

async function main(): Promise<number> {
  const dataDir = join(tmpdir(), `erp-api-scratch-rls-${PORT}`);
  rmSync(dataDir, { recursive: true, force: true });

  console.log("SCRATCH_INITDB");
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "postgres",
    password: "postgres",
    port: PORT,
    persistent: false,
  });
  await pg.initialise();
  console.log("SCRATCH_READY");
  await pg.start();
  await pg.createDatabase("erp");

  const url = `postgres://postgres:postgres@127.0.0.1:${PORT}/erp`;
  const client = new Client({ connectionString: url });
  await client.connect();
  console.log("CHAIN_APPLYING");
  await client.end();

  const drizzleBin = join(process.cwd(), "node_modules", ".bin", "drizzle-kit");
  const migrate = spawnSync(drizzleBin, ["migrate"], {
    cwd: process.cwd(),
    env: { ...process.env, MIGRATE_DATABASE_URL: url },
    encoding: "utf8",
    timeout: 180_000,
  });
  if (migrate.status !== 0) {
    console.log(migrate.stdout);
    console.error(migrate.stderr);
    await pg.stop();
    return 1;
  }
  console.log("CHAIN_131_APPLIED");

  console.log("RLS_CHECK");
  const rootTsx = join(process.cwd(), "..", "..", "node_modules", ".bin", "tsx");
  const rls = spawnSync(rootTsx, ["scripts/check-rls.ts"], {
    cwd: join(process.cwd(), "..", ".."),
    env: { ...process.env, MIGRATE_DATABASE_URL: url },
    encoding: "utf8",
    timeout: 120_000,
  });
  console.log(rls.stdout);
  console.error(rls.stderr);

  console.log("SCRATCH_STOPPING");
  await pg.stop();
  console.log("SCRATCH_STOPPED");
  return rls.status ?? 1;
}

main()
  .then((code) => {
    process.exit(code);
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
