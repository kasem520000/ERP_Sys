import { describe, expect, it } from "vitest";

/**
 * PHASE-063 (W-242 — T-12, D-15) — the jofotara row's registry
 * tests (the NAV_ITEMS contract is BINDING data: the sidebar, the
 * command menu and the mobile tabs all consume it — these pins keep
 * the localization family's third row exactly as the wave declared
 * it):
 *
 * - THE DECLARED ROW: localization.jofotara — the exact W-230
 *   closed-catalog family flag + the country-pack family's single
 *   0231-seeded key `localization.country-packs.manage` (the §12
 *   module-register reuse: consumed never re-registered, NO new key
 *   — the drift stays 472 = 472), group 10 tax (the ZATCA Phase-2 +
 *   Egypt ETA adjacency — the gated e-invoicing rails' own row).
 * - BOTH LABEL SIDES present (real Arabic on the ar side — Arabic-first).
 * - THE COUNT: NAV_ITEMS 197 → 198 (the plan's NAV budget's third of
 *   the +3 — فوترة الأردن JoFotara / Jordan e-invoicing — the D-15
 *   bind closes at 198).
 */
import { NAV_ITEMS } from "@erp/contracts";

describe("PHASE-063 W-242 — the jofotara navigation row (the localization family's third)", () => {
  it("the declared row carries its exact id, route, feature key and the country-pack family key", () => {
    const row = NAV_ITEMS.find((item) => item.id === "localization.jofotara");
    expect(row, "the localization.jofotara registry row exists").toBeDefined();
    expect(row).toMatchObject({
      id: "localization.jofotara",
      parentGroup: "tax",
      route: "/tax/jofotara",
      featureKey: "localization.jofotara",
      permission: "localization.country-packs.manage",
      branchScoped: false,
      archetype: "dashboard",
    });
    // BOTH LABEL SIDES (Arabic-first — the nav payload carries both so
    // a locale switch never refetches).
    expect(row!.label.ar).toBe("فوترة الأردن — JoFotara");
    expect(row!.label.en).toBe("Jordan e-invoicing (JoFotara)");
  });

  it("the registry count: NAV_ITEMS 197 → 198 (the plan's NAV budget's third of the +3 — the D-15 bind closes at 198)", () => {
    expect(NAV_ITEMS).toHaveLength(233); // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): the TWENTY-FIRST group `accrual` (the accrual & recurring-commerce family, inserted after ownership) joins the registry — the count pin re-anchored in the SAME increment // PHASE-067 (W-313 — T-12, D-15, dated 2026-12-20): the TWENTIETH group `ownership` (the ownership & structured-reporting family, inserted after ifrs) joins the registry — the count pin re-anchored in the SAME increment // PHASE-065 (W-277 — T-10, dated 2026-12-18): re-anchored 203 → 206 (+2 — the W-274/W-276 growth console rows whose pin-site sweep was missed [the W-189 lag class] + this wave's platform.trust row); // PHASE-064 (W-263 — T-15, dated 2026-12-18): 200 → 203 (+3 ai — ai.suggestions + ai.settings + ai.audit, the AI family's remaining three rows: the shared suggestions review board + the owner's settings control plane + the audit trio — the pin-site sweep law honored in the SAME increment); // PHASE-064 (W-254 — T-07, dated 2026-12-16): 199 → 200 (+1 ai — ai.ocr, the OCR review board, the AI group's second item: the W-248-registered ai.ocr flag + the 0234-seeded ai.ocr.use key — the re-anchor missed at W-254's ocr-only window, caught at the W-257 full battery, the pin-site law honored in this increment); // PHASE-064 (W-252 — T-04, dated 2026-12-16): 198 → 199 (+1 ai — ai.copilot, the AI copilot board, the EIGHTEENTH group's first item: the W-248-registered ai.copilot flag + the 0234-seeded ai.copilot.use key);    // PHASE-065 (W-279 — T-12, dated 2026-12-18): re-anchored 206 → 207 (this wave's platform.feedback row — the D-12 budget's fifth landing); // PHASE-065 (W-281 — T-14, D-12 THE NAV BIND, dated 2026-12-18): re-anchored 207 → 209 (+2 — the growth family's closing pair platform.partners + platform.referrals, the settings group — THE D-12 BUDGET'S CLOSURE); // PHASE-066 (W-297 — T-11, D-12, dated 2026-12-20): re-anchored 209 → 219 (+10 ifrs — the NINETEENTH group's TEN rows: the IFRS compliance console family [the registers + the tests + the disclosure pack + the ECL board], the D-12 count bound at T-11's own authoring);

  });
});
