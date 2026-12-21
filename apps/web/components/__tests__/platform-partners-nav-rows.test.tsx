import { describe, expect, it } from "vitest";

/**
 * PHASE-065 (W-281 — T-14, D-12 THE NAV BIND) THE PARTNER PROGRAM
 * CONSOLE'S NAVIGATION ROW'S registry tests (the platform-feedback-nav-
 * rows pattern verbatim — the NAV_ITEMS contract is BINDING data; this
 * pin keeps the console's row exactly as the wave declared it, the
 * W-159 precedent's own dual-gate letter):
 *
 * - THE DECLARED ROW: platform.partners — the exact 0239-seeded
 *   permission key (growth.partners.manage — platform_admin template
 *   ONLY, matrix §3.41's own law) AND the 0195-seeded ENTITLEMENT key
 *   (platform.ops_console — the documented entitlement/authorization
 *   divergence).
 * - THE ORDER SLOT after platform.feedback (the W-279 row's successor).
 * - BOTH LABEL SIDES present (real Arabic on the ar side — Arabic-first).
 */
import { NAV_ITEMS } from "@erp/contracts";

function rowByRoute(route: string) {
  return NAV_ITEMS.find((item) => item.route === route);
}

describe("PHASE-065 W-281 — the partner program console's navigation row (NAV_ITEMS)", () => {
  it("(a) the declared row carries the exact id, route, feature key and permission", () => {
    expect(rowByRoute("/platform/partners")).toMatchObject({
      id: "platform.partners",
      parentGroup: "settings",
      featureKey: "platform.ops_console",
      permission: "growth.partners.manage",
      route: "/platform/partners",
      archetype: "list-search",
      icon: "users",
      branchScoped: false,
    });
  });

  it("(b) the row orders after platform.feedback (the W-279 row's successor slot)", () => {
    const feedback = NAV_ITEMS.find((item) => item.id === "platform.feedback");
    const partners = rowByRoute("/platform/partners");
    expect(feedback?.order).toBe(109);
    expect(partners?.order).toBe(110);
  });

  it("(c) both label sides present (real Arabic on the ar side — Arabic-first)", () => {
    const partners = rowByRoute("/platform/partners");
    expect(partners?.label.ar).toBe("برنامج الشركاء");
    expect(partners?.label.en).toBe("Partner program");
  });

  it("(d) the registry count — NAV_ITEMS 207 → 209 (the growth family's closing pair; THE D-12 BUDGET'S CLOSURE)", () => {
    expect(NAV_ITEMS).toHaveLength(233); // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): the TWENTY-FIRST group `accrual` (the accrual & recurring-commerce family, inserted after ownership) joins the registry — the count pin re-anchored in the SAME increment // PHASE-067 (W-313 — T-12, D-15, dated 2026-12-20): the TWENTIETH group `ownership` (the ownership & structured-reporting family, inserted after ifrs) joins the registry — the count pin re-anchored in the SAME increment // PHASE-066 (W-297 — T-11, D-12, dated 2026-12-20): re-anchored 209 → 219 (+10 ifrs — the NINETEENTH group's TEN rows: the IFRS compliance console family [the registers + the tests + the disclosure pack + the ECL board], the D-12 count bound at T-11's own authoring);
  });
});
