import { defineConfig } from "vitest/config";

import { decoratorMetadataTransform } from "./vitest.decorator-metadata";

/**
 * Database suite (PHASE-002 §6): real PostgreSQL 16 + real migrations + RLS
 * attack tests + pg-boss + s3rver-backed files tests. Boots once per run in
 * `src/__db__/global-setup.ts`:
 * - `TEST_DATABASE_URL` set → use that server (Testcontainers CI job); the
 *   migration-tests runner has already applied migrations.
 * - unset (sandbox/local) → boot an embedded PostgreSQL 16 (same major as the
 *   compose stack) and apply `drizzle-kit migrate` against it.
 *
 * singleFork + no isolation: one worker process, one PG boot, sequential
 * specs — attack tests stay deterministic.
 *
 * PHASE-068 (W-331, dated 2026-12-21 — the standing environmental repair
 * [B]): `esbuild: false` + the decorator-metadata transform — vite's
 * esbuild pipeline never passes emitDecoratorMetadata (design:paramtypes
 * absent for every class), so the full-AppModule boots in this suite died
 * at the first plain-type constructor param (the W-327 disclosure). The
 * transform plugin (vitest.decorator-metadata.ts) restores the tsconfig's
 * decorator semantics at the pipeline level — no per-spec workaround.
 */
export default defineConfig({
  esbuild: false,
  plugins: [decoratorMetadataTransform()],
  test: {
    environment: "node",
    include: ["src/__db__/**/*.spec.ts"],
    globalSetup: ["src/__db__/global-setup.ts"],
    pool: "forks",
    poolOptions: {
      forks: { singleFork: true },
    },
    isolate: false,
    sequence: { concurrent: false },
    hookTimeout: 180_000,
    testTimeout: 60_000,
    teardownTimeout: 60_000,
  },
});
