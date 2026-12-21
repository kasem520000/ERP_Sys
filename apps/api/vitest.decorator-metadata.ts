import ts from "typescript";
import type { Plugin } from "vitest/config";

/**
 * PHASE-068 (W-331 — dated 2026-12-21, the standing environmental repair
 * [B]): THE DECORATOR-METADATA TRANSFORM. The vitest pipeline's TS
 * transform (vitest 3.2.7 → vite 7.3.7's `vite:esbuild`) never passes
 * `emitDecoratorMetadata` to esbuild — vite's `transformWithEsbuild`
 * whitelists `experimentalDecorators` but not `emitDecoratorMetadata`, and
 * vitest's own config layer rebuilds the esbuild option keeping only
 * `target` — so `design:paramtypes` is absent for every decorated class
 * under every vitest run. The unit suite never noticed (manual
 * constructions + explicit `@Inject` everywhere — the W-226
 * RecordPlaneController house law), but the full-AppModule DB boots
 * (`NestFactory.create(AppModule)` in the crm specs' beforeAll) die at the
 * first plain-type constructor param — `UndefinedDependencyException:
 * SupplierInvoiceService (…, ?, …)` at index [1] PostingService, the
 * standing crash since W-327, proven pre-existing at clean HEAD there.
 *
 * THE REPAIR: the consuming vitest configs set `esbuild: false` (the one
 * esbuild option vitest preserves verbatim) and mount this plugin as the
 * TS transform — TypeScript's own `transpileModule` with the tsconfig's
 * exact decorator semantics (`experimentalDecorators` +
 * `emitDecoratorMetadata` + `useDefineForClassFields: false`), the same
 * metadata `tsc` compiles into the production artifact (main.ts boots the
 * AppModule fine against the built dist — the test pipeline now matches
 * the artifact, instead of silently disagreeing with it).
 *
 * `module: ESNext` (not the tsconfig's `commonjs`, which serves the dist
 * build) because the vitest/vite dev pipeline executes ESM. Zero new
 * dependencies: `typescript` ^5.9.3 is already this package's own
 * devDependency.
 */
export function decoratorMetadataTransform(): Plugin {
  const tsFileRE = /\.[cm]?ts$/;
  return {
    name: "erp:ts-decorator-metadata",
    enforce: "pre",
    transform(code, id) {
      const file = id.split("?")[0];
      if (file === undefined || !tsFileRE.test(file)) return null;
      if (file.endsWith(".d.ts") || file.includes("/node_modules/")) return null;
      const result = ts.transpileModule(code, {
        fileName: file,
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
          useDefineForClassFields: false,
          isolatedModules: true,
          sourceMap: true,
        },
      });
      const map =
        result.sourceMapText === undefined ? undefined : (JSON.parse(result.sourceMapText) as unknown);
      return { code: result.outputText, map };
    },
  };
}
