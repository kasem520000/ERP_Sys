/**
 * PHASE-062 (W-220 — T-12, D-11; TB-02/DF-13) THE PWA SHELL's asset
 * laws — the honest-headless class (the W-200 precedent: the file
 * surfaces are proven exactly as shipped; the live install rides the
 * browser's own install flow):
 *
 * - THE MANIFEST parses, carries the app identity, and the
 *   standalone display + the start_url + BOTH icon purposes;
 * - THE SERVICE WORKER's source carries the SHELL LAW: the offline
 *   landing precache + the navigate-only fallback + the passthrough
 *   (never a business-data cache — the sync clients stay the deep
 *   offline story);
 * - THE OFFLINE LANDING exists as a self-contained document (no
 *   network dependency inside it), bilingual AR/EN;
 * - THE REGISTRATION component is production-only (the dev HMR
 *   boundary).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const publicDir = resolve(__dirname, "../../public");

describe("PHASE-062 W-220 the PWA shell assets (TB-02/DF-13)", () => {
  const manifest = JSON.parse(
    readFileSync(resolve(publicDir, "manifest.webmanifest"), "utf8"),
  ) as Record<string, unknown>;

  it("the manifest carries the app identity + the standalone display", () => {
    expect(manifest.display).toBe("standalone");
    expect(manifest.start_url).toBe("/ar");
    expect(manifest.dir).toBe("auto");
    expect(typeof manifest.name).toBe("string");
    expect(typeof manifest.short_name).toBe("string");
  });

  it("the manifest carries BOTH icon purposes (any + maskable)", () => {
    const icons = manifest.icons as Array<{ src: string; purpose: string }>;
    expect(icons.some((icon) => icon.purpose === "any")).toBe(true);
    expect(icons.some((icon) => icon.purpose === "maskable")).toBe(true);
    for (const icon of icons) {
      expect(readFileSync(resolve(publicDir, icon.src.replace(/^\//, "")), "utf8")).toContain(
        "<svg",
      );
    }
  });

  it("the service worker carries THE SHELL LAW (navigate-only, the offline landing, the passthrough)", () => {
    const sw = readFileSync(resolve(publicDir, "sw.js"), "utf8");
    expect(sw).toContain("offline.html");
    // Navigations ONLY — never a business-data cache.
    expect(sw).toContain('request.mode !== "navigate"');
    expect(sw).toContain("SHELL_CACHE");
    expect(sw).toContain("caches");
    expect(sw).toContain("fetch(request)");
  });

  it("the offline landing is a self-contained bilingual document", () => {
    const html = readFileSync(resolve(publicDir, "offline.html"), "utf8");
    expect(html).toContain("dir=\"rtl\"");
    expect(html).toContain("lang=\"ar\"");
    expect(html).toContain("lang=\"en\"");
    // Self-contained: styles inline, no external src/href dependency.
    expect(html).not.toMatch(/<script[^>]+src=/);
    expect(html).not.toMatch(/<link[^>]+href=/);
  });

  it("the registration component is production-only (the dev HMR boundary)", () => {
    const source = readFileSync(
      resolve(__dirname, "../pwa-register.tsx"),
      "utf8",
    );
    expect(source).toContain("NODE_ENV !== \"production\"");
    expect(source).toContain("/sw.js");
  });
});
