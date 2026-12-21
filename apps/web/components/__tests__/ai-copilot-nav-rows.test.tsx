import { describe, expect, it } from "vitest";

/**
 * PHASE-064 (W-252 — T-04, D-12) — the AI copilot row's registry tests
 * (the NAV_ITEMS contract is BINDING data: the sidebar, the command menu
 * and the mobile tabs all consume it — these pins keep the AI family's
 * first row exactly as the wave declared it):
 *
 * - THE DECLARED ROW: ai.copilot — the exact W-248-registered
 *   closed-catalog flag `ai.copilot` (default OFF, BUSINESS+ENTERPRISE)
 *   + the family's 0234-seeded surface key `ai.copilot.use`, the
 *   EIGHTEENTH group الذكاء الاصطناعي (the first of the plan's NAV
 *   budget +5).
 * - BOTH LABEL SIDES present (real Arabic on the ar side — Arabic-first).
 * - THE COUNTS: NAV_ITEMS 198 → 199 · NAV_GROUPS 17 → 18 (the
 *   EIGHTEENTH group — the first group insertion since PHASE-061's
 *   SEVENTEENTH).
 * - THE DUAL-SCOPING LAW NOTE: the row's permission gates the SURFACE
 *   only — every tool call inside the copilot re-checks the acting
 *   user's OWN data permissions (the registry row is not a data grant).
 */
import { NAV_GROUPS, NAV_ITEMS } from "@erp/contracts";

describe("PHASE-064 W-252 — the AI copilot navigation row (the AI family's first)", () => {
  it("the declared row carries its exact id, route, feature key and the family's surface key", () => {
    const row = NAV_ITEMS.find((item) => item.id === "ai.copilot");
    expect(row, "the ai.copilot registry row exists").toBeDefined();
    expect(row).toMatchObject({
      id: "ai.copilot",
      parentGroup: "ai",
      route: "/ai/copilot",
      featureKey: "ai.copilot",
      permission: "ai.copilot.use",
      branchScoped: false,
      archetype: "dashboard",
    });
    // BOTH LABEL SIDES (Arabic-first — the nav payload carries both so
    // a locale switch never refetches).
    expect(row!.label.ar).toBe("المساعد الذكي");
    expect(row!.label.en).toBe("AI Copilot");
  });

  it("the EIGHTEENTH group: ai ships LAST (after pricing) with its bilingual label + the sparkles icon", () => {
    const group = NAV_GROUPS.find((entry) => entry.id === "ai");
    expect(group).toBeDefined();
    expect(group!.label.ar).toBe("الذكاء الاصطناعي");
    expect(group!.label.en).toBe("AI");
    // The binding order: pricing stays the seventeenth, ai the last.
    expect(NAV_GROUPS.indexOf(group!)).toBe(NAV_GROUPS.length - 1);
    expect(NAV_GROUPS.findIndex((entry) => entry.id === "pricing")).toBe(NAV_GROUPS.length - 2);
  });

  it("the counts: NAV_ITEMS 200 → 203 (the plan's NAV budget's last three of the +5) · NAV_GROUPS 18 stands (the EIGHTEENTH)", () => {
    // PHASE-064 (W-254 — T-07, dated 2026-12-16): re-anchored 199 → 200
    // (+1 ai — ai.ocr, the OCR review board, the AI group's second
    // item) — the re-anchor was missed at W-254's ocr-only test window
    // and caught at THIS wave's (W-257) full web battery; the pin-site
    // law honored in this increment (disclosed in w257-gates.log).
    // PHASE-064 (W-263 — T-15, dated 2026-12-18): re-anchored 200 → 203
    // (+3 ai — ai.suggestions + ai.settings + ai.audit, the AI family's
    // remaining three rows: the shared suggestions review board + the
    // owner's settings control plane + the audit trio; D-12's NAV
    // budget's last three of the +5 — the pin-site sweep law honored in
    // the SAME increment).
    // PHASE-065 (W-277 — T-10, dated 2026-12-18): re-anchored 203 → 206
    // (+2 — the W-274/W-276 growth console rows whose pin-site sweep
    // was missed [the W-189 lag class] + this wave's platform.trust row
    // — the pin-site law honored in THIS increment).
    expect(NAV_ITEMS).toHaveLength(233); // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): the TWENTY-FIRST group `accrual` (the accrual & recurring-commerce family, inserted after ownership) joins the registry — the count pin re-anchored in the SAME increment // PHASE-067 (W-313 — T-12, D-15, dated 2026-12-20): the TWENTIETH group `ownership` (the ownership & structured-reporting family, inserted after ifrs) joins the registry — the count pin re-anchored in the SAME increment    // PHASE-065 (W-279 — T-12, dated 2026-12-18): re-anchored 206 → 207 (this wave's platform.feedback row — the D-12 budget's fifth landing); // PHASE-065 (W-281 — T-14, D-12 THE NAV BIND, dated 2026-12-18): re-anchored 207 → 209 (+2 — the growth family's closing pair platform.partners + platform.referrals, the settings group — THE D-12 BUDGET'S CLOSURE); // PHASE-066 (W-297 — T-11, D-12, dated 2026-12-20): re-anchored 209 → 219 (+10 ifrs — the NINETEENTH group's TEN rows: the IFRS compliance console family [the registers + the tests + the disclosure pack + the ECL board], the D-12 count bound at T-11's own authoring);

    expect(NAV_GROUPS).toHaveLength(21); // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): +accrual (21 groups — the TWENTY-FIRST, the accrual & recurring-commerce family, inserted after ownership; this test's own adjacency unchanged) // PHASE-066 (W-297 — T-11, D-12, dated 2026-12-20): +ifrs (19 groups — the NINETEENTH, the IFRS compliance family, inserted after tax; this test's own ai adjacency unchanged)
  });
});
