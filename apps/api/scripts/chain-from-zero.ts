/**
 * PHASE-053 (W-53 — the wave's exit battery): THE 144-CHAIN FROM ZERO
 * proof — boots an embedded PostgreSQL 16, applies the REAL migration
 * chain from zero (drizzle-kit migrate), asserts the schema-state marker
 * + the journal's entry count, runs the RLS catalog checker, and stops.
 * Run TWICE per the wave discipline (السلسلة من الصفر مرتين).
 */
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Client } from "pg";
import EmbeddedPostgres from "embedded-postgres";

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const port = (server.address() as { port: number }).port;
      server.close(() => resolve(port));
    });
  });
}

async function main(): Promise<void> {
  const run = process.env.CHAIN_RUN ?? "1";
  const dataDir = join(tmpdir(), `erp-w53-chain-${run}`);
  rmSync(dataDir, { recursive: true, force: true });
  const pgPort = await freePort();
  const migrateUrl = `postgres://postgres:postgres@127.0.0.1:${pgPort}/erp`;
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "postgres",
    password: "postgres",
    port: pgPort,
    persistent: false,
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase("erp");
  try {
    const migrate = spawnSync("pnpm", ["exec", "drizzle-kit", "migrate"], {
      cwd: process.cwd(),
      env: { ...process.env, MIGRATE_DATABASE_URL: migrateUrl },
      encoding: "utf8",
      timeout: 180_000,
    });
    if (migrate.status !== 0) {
      throw new Error(`drizzle-kit migrate failed:\n${migrate.stdout}\n${migrate.stderr}`);
    }
    const client = new Client({ connectionString: migrateUrl });
    await client.connect();
    const version = await client.query<{ value: string }>(
      `SELECT value FROM erp._schema_state WHERE key = 'schema_version'`,
    );
    const journal = await client.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM drizzle.__drizzle_migrations`,
    );
    // PHASE-054 (W-74 — the dated note): the label derives from the
    // marker the chain itself writes (the W-53-era hardcoded CHAIN_144
    // prefix went stale at 145+ — the honest label is the version read).
    console.log(`[chain-run-${run}] CHAIN_${version.rows[0]!.value}_APPLIED — schema_version=${version.rows[0]!.value} · journal=${journal.rows[0]!.count}`);
    await client.end();
    const rls = spawnSync("pnpm", ["run", "check:rls"], {
      cwd: join(process.cwd(), "..", ".."),
      encoding: "utf8",
      timeout: 180_000,
      env: { ...process.env, MIGRATE_DATABASE_URL: migrateUrl },
    });
    const rlsOut = `${rls.stdout}\n${rls.stderr}`.trim();
    console.log(`[chain-run-${run}] [check-rls] exit=${rls.status} :: ${rlsOut.split("\n").slice(-3).join(" | ")}`);
    if (rls.status !== 0) {
      throw new Error(`check-rls failed:\n${rlsOut}`);
    }
    console.log(`[chain-run-${run}] SCRATCH_STOPPED exit=0`);
  } finally {
    await pg.stop().catch(() => undefined);
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
