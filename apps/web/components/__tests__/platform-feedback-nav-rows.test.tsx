import { describe, expect, it } from "vitest";

/**
 * PHASE-065 (W-279 — T-12, CR-35/D-12/D-19) THE FEEDBACK MODERATION
 * CONSOLE'S NAVIGATION ROW'S registry tests (the platform-growth-nav-rows
 * pattern verbatim — the NAV_ITEMS contract is BINDING data; this pin
 * keeps the console's row exactly as the wave declared it, the W-159
 * precedent's own dual-gate letter):
 *
 * - THE DECLARED ROW: platform.feedback — the exact 0239-seeded
 *   permission key (growth.feedback.moderate — platform_admin template
 *   ONLY, matrix §3.41's own law) AND the 0195-seeded ENTITLEMENT key
 *   (platform.ops_console — the documented entitlement/authorization
 *   divergence).
 * - THE ORDER SLOT after platform.trust (the W-277 row's successor).
 * - BOTH LABEL SIDES present (real Arabic on the ar side — Arabic-first).
 */
import { NAV_ITEMS } from "@erp/contracts";

function rowByRoute(route: string) {
  return NAV_ITEMS.find((item) => item.route === route);
}

describe("PHASE-065 W-279 — the feedback moderation console's navigation row (NAV_ITEMS)", () => {
  it("(a) the declared row carries the exact id, route, feature key and permission", () => {
    expect(rowByRoute("/platform/feedback")).toMatchObject({
      id: "platform.feedback",
      parentGroup: "settings",
      featureKey: "platform.ops_console",
      permission: "growth.feedback.moderate",
      route: "/platform/feedback",
      archetype: "list-search",
      icon: "message-square",
      branchScoped: false,
    });
  });

  it("(b) the row orders after platform.trust (the W-277 row's successor slot)", () => {
    const trust = NAV_ITEMS.find((item) => item.id === "platform.trust");
    const feedback = rowByRoute("/platform/feedback");
    expect(trust?.order).toBe(108);
    expect(feedback?.order).toBe(109);
  });

  it("(c) both label sides present (real Arabic on the ar side — Arabic-first)", () => {
    const feedback = rowByRoute("/platform/feedback");
    expect(feedback?.label.ar).toBe("لوحة الاقتراحات — الإشراف");
    expect(feedback?.label.en).toBe("Feedback moderation");
  });

  it("(d) the registry count — NAV_ITEMS 206 → 207 (this wave's ONE row — the D-12 budget's fifth landing; the partners/referrals console rows ride their own waves)", () => {
    expect(NAV_ITEMS).toHaveLength(233); // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): the TWENTY-FIRST group `accrual` (the accrual & recurring-commerce family, inserted after ownership) joins the registry — the count pin re-anchored in the SAME increment // PHASE-067 (W-313 — T-12, D-15, dated 2026-12-20): the TWENTIETH group `ownership` (the ownership & structured-reporting family, inserted after ifrs) joins the registry — the count pin re-anchored in the SAME increment // PHASE-065 (W-281 — T-14, D-12 THE NAV BIND, dated 2026-12-18): re-anchored 207 → 209 (+2 — the growth family's closing pair platform.partners + platform.referrals, the settings group — THE D-12 BUDGET'S CLOSURE); // PHASE-066 (W-297 — T-11, D-12, dated 2026-12-20): re-anchored 209 → 219 (+10 ifrs — the NINETEENTH group's TEN rows: the IFRS compliance console family [the registers + the tests + the disclosure pack + the ECL board], the D-12 count bound at T-11's own authoring);
  });
});
