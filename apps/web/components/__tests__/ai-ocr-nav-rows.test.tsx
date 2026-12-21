import { describe, expect, it } from "vitest";

/**
 * PHASE-064 (W-254 — T-07, D-12) — the OCR review board's registry row
 * (the NAV_ITEMS contract is BINDING data: the sidebar, the command
 * menu and the mobile tabs all consume it — these pins keep the AI
 * family's second row exactly as the wave declared it):
 *
 * - THE DECLARED ROW: ai.ocr — the W-248-registered closed-catalog flag
 *   `ai.ocr` (default OFF, BUSINESS+ENTERPRISE) + the family's
 *   0234-seeded surface key `ai.ocr.use`, the EIGHTEENTH group الذكاء
 *   الاصطناعي (the second of the plan's NAV budget +5).
 * - BOTH LABEL SIDES present (real Arabic on the ar side — Arabic-first).
 * - THE COUNTS: NAV_ITEMS 199 → 200 · NAV_GROUPS 18 unchanged (the
 *   group itself landed at W-252).
 * - THE NO-AUTO-WRITE NOTE: the row's surface is the REVIEW queue —
 *   the accept act creates an AP DRAFT through the existing AP service
 *   under the confirming user's identity (the registry row is never a
 *   posting authority, INV-045 clause (1)).
 */
import { NAV_GROUPS, NAV_ITEMS } from "@erp/contracts";

describe("PHASE-064 W-254 — the OCR review board navigation row (the AI family's second)", () => {
  it("the declared row carries its exact id, route, feature key and the family's surface key", () => {
    const row = NAV_ITEMS.find((item) => item.id === "ai.ocr");
    expect(row, "the ai.ocr registry row exists").toBeDefined();
    expect(row).toMatchObject({
      id: "ai.ocr",
      parentGroup: "ai",
      route: "/ai/ocr",
      featureKey: "ai.ocr",
      permission: "ai.ocr.use",
      branchScoped: false,
      archetype: "list-search",
    });
    // BOTH LABEL SIDES (Arabic-first — the nav payload carries both so
    // a locale switch never refetches).
    expect(row!.label.ar).toBe("فواتير الموردين الواردة");
    expect(row!.label.en).toBe("Supplier invoice OCR");
    // The file-up glyph is an EXISTING registry icon (the imports-hub's
    // own document-upload glyph — the registry carries no file-scan
    // glyph; non-directional, never mirrors).
    expect(row!.icon).toBe("file-up");
    // The AI family's binding order: the copilot first, the OCR second.
    expect(row!.order).toBeGreaterThan(NAV_ITEMS.find((item) => item.id === "ai.copilot")!.order);
  });

  it("the EIGHTEENTH group carries ALL FIVE family rows (the copilot + the OCR board + the suggestions review + the settings + the audit)", () => {
    const group = NAV_GROUPS.find((entry) => entry.id === "ai");
    expect(group).toBeDefined();
    expect(group!.label.ar).toBe("الذكاء الاصطناعي");
    expect(group!.label.en).toBe("AI");
    const familyRows = NAV_ITEMS.filter((item) => item.parentGroup === "ai");
    // PHASE-064 (W-263 — T-15, dated 2026-12-18): the family's remaining
    // THREE rows joined (the shared suggestions review board + the
    // owner's settings control plane + the audit trio) — the honest
    // family-membership re-anchor (the same-increment pin-site law).
    expect(familyRows.map((row) => row.id)).toEqual([
      "ai.copilot",
      "ai.ocr",
      "ai.suggestions",
      "ai.settings",
      "ai.audit",
    ]);
  });

  it("the counts: NAV_ITEMS 200 → 203 (the plan's NAV budget's last three of the +5) · NAV_GROUPS 18 unchanged", () => {
    // PHASE-064 (W-263 — T-15, dated 2026-12-18): re-anchored 200 → 203
    // (+3 ai — ai.suggestions + ai.settings + ai.audit, the AI family's
    // remaining three rows; the pin-site sweep law honored in the SAME
    // increment).
    // PHASE-065 (W-277 — T-10, dated 2026-12-18): re-anchored 203 → 206
    // (+2 — the W-274/W-276 growth console rows whose pin-site sweep
    // was missed [the W-189 lag class] + this wave's platform.trust row
    // — the pin-site law honored in THIS increment).
    expect(NAV_ITEMS).toHaveLength(233); // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): the TWENTY-FIRST group `accrual` (the accrual & recurring-commerce family, inserted after ownership) joins the registry — the count pin re-anchored in the SAME increment // PHASE-067 (W-313 — T-12, D-15, dated 2026-12-20): the TWENTIETH group `ownership` (the ownership & structured-reporting family, inserted after ifrs) joins the registry — the count pin re-anchored in the SAME increment    // PHASE-065 (W-279 — T-12, dated 2026-12-18): re-anchored 206 → 207 (this wave's platform.feedback row — the D-12 budget's fifth landing); // PHASE-065 (W-281 — T-14, D-12 THE NAV BIND, dated 2026-12-18): re-anchored 207 → 209 (+2 — the growth family's closing pair platform.partners + platform.referrals, the settings group — THE D-12 BUDGET'S CLOSURE); // PHASE-066 (W-297 — T-11, D-12, dated 2026-12-20): re-anchored 209 → 219 (+10 ifrs — the NINETEENTH group's TEN rows: the IFRS compliance console family [the registers + the tests + the disclosure pack + the ECL board], the D-12 count bound at T-11's own authoring);

    expect(NAV_GROUPS).toHaveLength(21); // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): +accrual (21 groups — the TWENTY-FIRST, the accrual & recurring-commerce family, inserted after ownership; this test's own adjacency unchanged) // PHASE-066 (W-297 — T-11, D-12, dated 2026-12-20): +ifrs (19 groups — the NINETEENTH, the IFRS compliance family, inserted after tax; this test's own ai adjacency unchanged)
  });
});
