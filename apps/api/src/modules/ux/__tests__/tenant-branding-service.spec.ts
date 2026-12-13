import { describe, expect, it } from "vitest";

import { updateBranding } from "../application/tenant-branding-service";

/**
 * PHASE-062 (W-211 — T-03): the branding service's VALIDATION FLOOR —
 * the HEX shapes, the loginConfig's known keys, the enabled boolean; the
 * DB's own enabled floor (a color or a logo) is proven at the 0220
 * migration spec (ux-foundation U1/U4).
 */
describe("PHASE-062 W-211 the branding validation floor", () => {
  it("REFUSES a malformed primary accent", () => {
    expect(updateBranding("t1", { accentPrimary: "teal" })).rejects.toMatchObject({
      code: "TENANT_BRANDING_INVALID",
    });
  });

  it("REFUSES a short HEX (the 6-digit floor)", () => {
    // eslint-disable-next-line erp-ui/no-raw-design-values -- the validation probe's invalid-shape fixture (a DB payload value, never a rendered design token).
    expect(updateBranding("t1", { accentPrimary: "#0F766" })).rejects.toMatchObject({
      code: "TENANT_BRANDING_INVALID",
    });
  });

  it("REFUSES a non-boolean enabled", () => {
    expect(updateBranding("t1", { enabled: "yes" })).rejects.toMatchObject({
      code: "TENANT_BRANDING_INVALID",
    });
  });

  it("REFUSES an unknown loginConfig key (the closed config vocabulary)", () => {
    expect(updateBranding("t1", { loginConfig: { tagline: "x", secret: "y" } })).rejects.toMatchObject({
      code: "TENANT_BRANDING_INVALID",
    });
  });

  it("REFUSES an empty logo storage key (null clears, empty never)", () => {
    expect(updateBranding("t1", { logoStorageKey: "" })).rejects.toMatchObject({
      code: "TENANT_BRANDING_INVALID",
    });
  });

  it("the legal shapes pass validation (the store context error — never the validation error — proves the floor accepted)", () => {
    expect(
      updateBranding("t1", {
        // eslint-disable-next-line erp-ui/no-raw-design-values -- the validation probe's legal-HEX fixture (a DB payload value, never a rendered design token).
        accentPrimary: "#0F766E",
        loginConfig: { tagline: "Acme ERP" },
        enabled: true,
      }),
    ).rejects.not.toMatchObject({ code: "TENANT_BRANDING_INVALID" });
  });
});
