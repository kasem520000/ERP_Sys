import { defineConfig } from "vitest/config";

import { decoratorMetadataTransform } from "./vitest.decorator-metadata";

// Unit + property suite (fast, no infrastructure): every spec file under
// src/ EXCEPT the database suite in src/__db__/, which runs against a real
// PostgreSQL 16 through `pnpm test:db` (vitest.db.config.ts), mirroring the
// CI split (ci.yml `unit` job vs ci-db.yml).
//
// PHASE-068 (W-331, dated 2026-12-21 — the standing environmental repair
// [B]): `esbuild: false` + the decorator-metadata transform — the SAME
// pipeline repair as vitest.db.config.ts (vite's esbuild pipeline never
// passes emitDecoratorMetadata, so design:paramtypes was absent for every
// class here too; this suite only stayed green because no unit spec boots
// the full AppModule). Restored at the pipeline level so both pipelines
// carry the tsconfig's decorator semantics identically.
export default defineConfig({
  esbuild: false,
  plugins: [decoratorMetadataTransform()],
  test: {
    environment: "node",
    include: ["src/**/*.spec.ts"],
    exclude: ["src/__db__/**"],
  },
});
