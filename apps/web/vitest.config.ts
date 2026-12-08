import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

/**
 * PHASE-021 T2-b — the apps/web component-test stack (mirrors
 * packages/ui/vitest.config.ts: jsdom, css off, explicit vitest imports —
 * `globals: false`): covers the browser-safe shell layer
 * (lib/shell/__tests__), the offline components
 * (components/offline/__tests__), and the schema-parity guard at the
 * package root (__tests__/local-schema-parity.test.ts, a Node test that
 * imports `@erp/desktop` as a devDependency). The include glob covers
 * every nested suite directory.
 *
 * PHASE-057 (W-127 — T-12): the `@/*` tsconfig paths join the resolver —
 * the BFF route handler's own spec (lib/__tests__/bff-204.test.ts, the
 * disclosed 204 repair) imports the route through the same alias the
 * app rides.
 */
export default defineConfig({
  // apps/web's tsconfig uses Next's `jsx: "preserve"`; vitest's esbuild
  // needs an explicit transform — the automatic runtime matches packages/ui
  // (react-jsx): no `React` in scope required.
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: {
      "@": resolve(__dirname),
    },
  },
  test: {
    environment: "jsdom",
    globals: false,
    include: ["**/__tests__/**/*.test.{ts,tsx}"],
    css: false,
  },
});
