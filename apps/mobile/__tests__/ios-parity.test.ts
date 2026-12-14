import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import appConfig from "../app.config";

/**
 * PHASE-062 (W-223 — T-15, UX-11; D-14): THE iOS TARGET'S PARITY
 * FLOOR — the Expo iOS target over the EXISTING mobile API surface.
 *
 * THE PARITY LAW: the same flows the mobile parity suite pins (the
 * six §8 field-intent families — van-sale capture, field
 * collection, van load/unload confirmations, the return
 * credit-note draft, the stock-count lines, the route-visit
 * view-model) are PLATFORM-INDEPENDENT TypeScript: the contracts'
 * zod schemas parse the same payloads and sync-core's applyResult
 * transitions the same states on both platforms — the ios-release
 * CI job runs the SAME gates (typecheck + lint + the parity suite +
 * the shell/tokens/i18n CLIs) the android job runs.
 *
 * THE HONEST HEADLESS CLASS (the W-200 precedent, disclosed): the
 * headless gates prove the config, the build definition, and the
 * parity tests; the TestFlight UPLOAD itself rides the owner's
 * on-site checklist (an Apple developer account + a signed upload
 * cannot happen from this environment) — the acceptance bar is
 * the TestFlight-READY pipeline, never a fabricated submission
 * claim.
 */
const here = __dirname;
const workflow = readFileSync(join(here, "../../../.github/workflows/mobile-release.yml"), "utf8");
const flowsSuite = readFileSync(join(here, "flows.test.ts"), "utf8");
const flowsDocumentsSuite = readFileSync(join(here, "flows-documents.test.ts"), "utf8");
const flowsRouteVisitsSuite = readFileSync(join(here, "flows-route-visits.test.ts"), "utf8");

describe("PHASE-062 W-223 the iOS target's config floor", () => {
  it("carries BOTH platforms — the iOS target joins android (the same app, the same id)", () => {
    expect(appConfig.platforms).toContain("android");
    expect(appConfig.platforms).toContain("ios");
    expect(appConfig.ios?.bundleIdentifier).toBe("com.erp.field");
    expect(appConfig.android?.package).toBe(appConfig.ios?.bundleIdentifier);
  });
});

describe("PHASE-062 W-223 the iOS parity law (the same flows, the same gates)", () => {
  it("the parity suite still pins the golden flow families (the §8 field intents)", () => {
    // The honest state machine + the van-sale capture (row 6).
    expect(flowsSuite).toContain("the honest state machine");
    expect(flowsSuite).toContain("the van-sale capture");
    // The field collection (row 9) + the van confirmations (row 12) +
    // the credit-note draft (row 27) + the stock-count lines (row 11).
    expect(flowsDocumentsSuite).toContain("the field collection");
    expect(flowsDocumentsSuite).toContain("the van load/unload confirmations");
    expect(flowsDocumentsSuite).toContain("the return credit-note draft");
    expect(flowsDocumentsSuite).toContain("the stock-count lines");
    // The route-visit view-model (Journey G2/G3).
    expect(flowsRouteVisitsSuite).toContain("the route-visit view-model");
  });

  it("the parity suite carries the zod parse proof (the contracts are platform-independent)", () => {
    expect(flowsSuite).toContain("the zod parse proof");
  });

  it("the ios-release CI job runs the SAME gates the android job runs (the parity is enforced, not asserted)", () => {
    const iosJob = workflow.slice(workflow.indexOf("ios-release:"), workflow.indexOf("device-farm:"));
    expect(iosJob).toContain("pnpm --filter @erp/mobile typecheck");
    expect(iosJob).toContain("pnpm --filter @erp/mobile lint");
    expect(iosJob).toContain("pnpm --filter @erp/mobile test");
    expect(iosJob).toContain("pnpm check:mobile-shell");
    expect(iosJob).toContain("pnpm check:mobile-tokens");
    expect(iosJob).toContain("pnpm check:mobile-i18n");
    expect(iosJob).toContain("--platform ios --profile production");
  });

  it("the TestFlight track is the pipeline definition (the honest headless class — never a submission claim)", () => {
    // The submit leg runs ONLY with the provisioned Apple key and
    // warns-and-continues otherwise — the owner's on-site checklist
    // carries the account + the first submission decision (UX-11:
    // the public App Store launch remains an owner decision).
    const iosJob = workflow.slice(workflow.indexOf("ios-release:"), workflow.indexOf("device-farm:"));
    expect(iosJob).toContain("--profile testflight");
    expect(iosJob).toMatch(/::warning::TestFlight submit skipped/);
    const eas = JSON.parse(readFileSync(join(here, "../eas.json"), "utf8")) as {
      submit?: { testflight?: { ios?: { ascApiKeyPath?: string } } };
    };
    expect(eas.submit?.testflight?.ios?.ascApiKeyPath).toContain(".p8");
  });
});
