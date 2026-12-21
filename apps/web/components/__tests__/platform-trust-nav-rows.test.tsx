import { describe, expect, it } from "vitest";

/**
 * PHASE-065 (W-277 — T-10, CR-35/D-12/D-17) THE TRUST CONTENT CONSOLE'S
 * NAVIGATION ROW'S registry tests (the platform-growth-nav-rows pattern
 * verbatim — the NAV_ITEMS contract is BINDING data; this pin keeps the
 * console's row exactly as the wave declared it, the W-159 precedent's
 * own dual-gate letter):
 *
 * - THE DECLARED ROW: platform.trust — the exact 0239-seeded permission
 *   key (platform.trust.manage — platform_admin template ONLY, matrix
 *   §3.41's own law) AND the 0195-seeded ENTITLEMENT key
 *   (platform.ops_console — the documented entitlement/authorization
 *   divergence).
 * - THE ORDER SLOT after platform.growth-campaigns (the W-276 row's
 *   successor slot).
 * - BOTH LABEL SIDES present (real Arabic on the ar side — Arabic-first).
 */
import { NAV_ITEMS } from "@erp/contracts";

function rowByRoute(route: string) {
  return NAV_ITEMS.find((item) => item.route === route);
}

describe("PHASE-065 W-277 — the trust content console's navigation row (NAV_ITEMS)", () => {
  it("(a) the declared row carries the exact id, route, feature key and permission", () => {
    expect(rowByRoute("/platform/trust")).toMatchObject({
      id: "platform.trust",
      parentGroup: "settings",
      featureKey: "platform.ops_console",
      permission: "platform.trust.manage",
      route: "/platform/trust",
      archetype: "list-search",
      icon: "shield",
      branchScoped: false,
    });
  });

  it("(b) the row orders after platform.growth-campaigns (the W-276 row's successor slot)", () => {
    const campaigns = NAV_ITEMS.find((item) => item.id === "platform.growth-campaigns");
    const trust = rowByRoute("/platform/trust");
    expect(campaigns?.order).toBe(107);
    expect(trust?.order).toBe(108);
  });

  it("(c) both label sides present (real Arabic on the ar side — Arabic-first)", () => {
    const trust = rowByRoute("/platform/trust");
    expect(trust?.label.ar).toBe("الثقة والمحتوى العام");
    expect(trust?.label.en).toBe("Trust & public content");
  });

  it("(d) the registry count — NAV_ITEMS 205 → 206 (this wave's ONE row; the W-274/W-276 lag re-anchored here: their rows landed 203 → 205 with the older family pins missed — the W-189 pin-site lag class, caught + repaired + re-proven in THIS increment)", () => {
    expect(NAV_ITEMS).toHaveLength(233); // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): the TWENTY-FIRST group `accrual` (the accrual & recurring-commerce family, inserted after ownership) joins the registry — the count pin re-anchored in the SAME increment // PHASE-067 (W-313 — T-12, D-15, dated 2026-12-20): the TWENTIETH group `ownership` (the ownership & structured-reporting family, inserted after ifrs) joins the registry — the count pin re-anchored in the SAME increment    // PHASE-065 (W-279 — T-12, dated 2026-12-18): re-anchored 206 → 207 (this wave's platform.feedback row — the D-12 budget's fifth landing); // PHASE-065 (W-281 — T-14, D-12 THE NAV BIND, dated 2026-12-18): re-anchored 207 → 209 (+2 — the growth family's closing pair platform.partners + platform.referrals, the settings group — THE D-12 BUDGET'S CLOSURE); // PHASE-066 (W-297 — T-11, D-12, dated 2026-12-20): re-anchored 209 → 219 (+10 ifrs — the NINETEENTH group's TEN rows: the IFRS compliance console family [the registers + the tests + the disclosure pack + the ECL board], the D-12 count bound at T-11's own authoring);

  });
});
