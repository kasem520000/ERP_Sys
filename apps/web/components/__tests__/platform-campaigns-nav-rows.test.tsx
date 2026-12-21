import { describe, expect, it } from "vitest";

/**
 * PHASE-065 (W-276 — T-09) — THE CAMPAIGNS CONSOLE'S NAV ROW (the
 * platform-growth-nav-rows pattern verbatim — the NAV_ITEMS contract is
 * BINDING data): the declared row's exact shape + the successor slot
 * after platform.growth-analytics.
 */
import { NAV_ITEMS } from "@erp/contracts";

function rowByRoute(route: string) {
  return NAV_ITEMS.find((item) => item.route === route);
}

describe("PHASE-065 W-276 — the campaigns console's navigation row (NAV_ITEMS)", () => {
  it("(a) the declared row carries the exact id, route, feature key and permission", () => {
    expect(rowByRoute("/platform/growth/campaigns")).toMatchObject({
      id: "platform.growth-campaigns",
      parentGroup: "settings",
      permission: "growth.campaigns.manage",
      featureKey: "platform.ops_console",
      branchScoped: false,
      archetype: "list-search",
    });
  });

  it("(b) the row orders after platform.growth-analytics (the W-274 row's successor slot)", () => {
    const analytics = NAV_ITEMS.find((item) => item.id === "platform.growth-analytics");
    const campaigns = NAV_ITEMS.find((item) => item.id === "platform.growth-campaigns");
    expect(analytics?.order).toBe(106);
    expect(campaigns?.order).toBe(107);
  });

  it("(c) the row count pins 206 (the 065 growth additions: +1 W-274, +1 W-276, +1 W-277 — the trust content console's row, this reader's own increment)", () => {
    expect(NAV_ITEMS).toHaveLength(233); // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): the TWENTY-FIRST group `accrual` (the accrual & recurring-commerce family, inserted after ownership) joins the registry — the count pin re-anchored in the SAME increment // PHASE-067 (W-313 — T-12, D-15, dated 2026-12-20): the TWENTIETH group `ownership` (the ownership & structured-reporting family, inserted after ifrs) joins the registry — the count pin re-anchored in the SAME increment    // PHASE-065 (W-279 — T-12, dated 2026-12-18): re-anchored 206 → 207 (this wave's platform.feedback row — the D-12 budget's fifth landing); // PHASE-065 (W-281 — T-14, D-12 THE NAV BIND, dated 2026-12-18): re-anchored 207 → 209 (+2 — the growth family's closing pair platform.partners + platform.referrals, the settings group — THE D-12 BUDGET'S CLOSURE); // PHASE-066 (W-297 — T-11, D-12, dated 2026-12-20): re-anchored 209 → 219 (+10 ifrs — the NINETEENTH group's TEN rows: the IFRS compliance console family [the registers + the tests + the disclosure pack + the ECL board], the D-12 count bound at T-11's own authoring);

  });
});
