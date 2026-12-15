import { describe, expect, it } from "vitest";

import { updatePreferences } from "../application/ui-preferences-service";

/**
 * PHASE-062 (W-210 — T-02): the UI preferences service's VALIDATION
 * FLOOR — the pure functions unit-tested without the container: the
 * enum shapes (theme/numerals/density), the landing route shape, the
 * sidebar order shape, the tour states shape; the OWN-ROW LAW (the
 * userId comes from the session — the store layer's WHERE user_id; the
 * upsert contract itself is proven by the ux-foundation DB spec's U4).
 */
describe("PHASE-062 W-210 the ui preferences validation floor", () => {
  it("REFUSES an unknown theme member (the 422 floor)", () => {
    expect(updatePreferences("u1", { theme: "neon" })).rejects.toMatchObject({
      code: "UI_PREFERENCES_INVALID",
    });
  });

  it("REFUSES an unknown numerals member (the OA-01 flag's own floor)", () => {
    expect(updatePreferences("u1", { numerals: "hindi" })).rejects.toMatchObject({
      code: "UI_PREFERENCES_INVALID",
    });
  });

  it("REFUSES an unknown density member", () => {
    expect(updatePreferences("u1", { density: "cozy" })).rejects.toMatchObject({
      code: "UI_PREFERENCES_INVALID",
    });
  });

  // PHASE-063 (W-232 — T-02, D-02): the calendar preference's enum
  // floor — the 0229 CHECK constraint's own vocabulary ('julian' and
  // any other member refuse typed; the three legal members pass).
  it("REFUSES an unknown calendar member (the dual-calendar floor — 'julian' is not a member)", () => {
    expect(updatePreferences("u1", { calendar: "julian" })).rejects.toMatchObject({
      code: "UI_PREFERENCES_INVALID",
    });
    expect(updatePreferences("u1", { calendar: "both" })).rejects.toMatchObject({
      code: "UI_PREFERENCES_INVALID",
    });
  });

  it("the three legal calendar members PASS validation (the store context error — never the validation error — proves the floor accepted)", () => {
    for (const calendar of ["gregorian", "hijri", "dual"] as const) {
      expect(updatePreferences("u1", { calendar })).rejects.not.toMatchObject({
        code: "UI_PREFERENCES_INVALID",
      });
    }
  });

  it("REFUSES a malformed landing route key", () => {
    expect(updatePreferences("u1", { defaultLanding: "/sales/invoices" })).rejects.toMatchObject({
      code: "UI_PREFERENCES_INVALID",
    });
  });

  it("REFUSES a non-array sidebar order and oversized arrays", () => {
    expect(updatePreferences("u1", { sidebarOrder: "sales" })).rejects.toMatchObject({
      code: "UI_PREFERENCES_INVALID",
    });
    expect(
      updatePreferences("u1", { sidebarOrder: Array.from({ length: 101 }, (_, i) => `k${i}`) }),
    ).rejects.toMatchObject({ code: "UI_PREFERENCES_INVALID" });
  });

  it("REFUSES a non-flat tour states record and oversized records", () => {
    expect(updatePreferences("u1", { tourStates: ["done"] })).rejects.toMatchObject({
      code: "UI_PREFERENCES_INVALID",
    });
    expect(
      updatePreferences("u1", {
        tourStates: Object.fromEntries(
          Array.from({ length: 51 }, (_, i) => [`t${i}`, true]),
        ),
      }),
    ).rejects.toMatchObject({ code: "UI_PREFERENCES_INVALID" });
  });

  it("the three legal theme members PASS validation (the store context error — never the validation error — proves the floor accepted)", () => {
    for (const theme of ["light", "dark", "system"] as const) {
      expect(updatePreferences("u1", { theme })).rejects.not.toMatchObject({
        code: "UI_PREFERENCES_INVALID",
      });
    }
  });
});
