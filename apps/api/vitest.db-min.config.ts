import { defineConfig } from "vitest/config";

import { decoratorMetadataTransform } from "./vitest.decorator-metadata";

// PHASE-068 (W-331, dated 2026-12-21 — the standing environmental repair
// [B]): the same pipeline repair as the sibling configs (see
// vitest.decorator-metadata.ts).
export default defineConfig({
  esbuild: false,
  plugins: [decoratorMetadataTransform()],
  test: {
    environment: "node",
    include: ["src/__db__/**/*.spec.ts"],
    globalSetup: ["src/__db__/stub-setup.ts"],
  },
});
