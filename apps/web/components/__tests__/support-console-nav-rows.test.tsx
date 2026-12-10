/**
 * PHASE-059 (W-163 — T-11, D-11) THE SUPPORT AGENT WORKSPACE'S NAV
 * ROW'S registry tests (the status-console-nav-rows pattern verbatim
 * — the NAV_ITEMS contract is BINDING data; this pin keeps the
 * console's row exactly as the wave declared it, the W-159
 * precedent's own dual-gate letter):
 *
 * - THE DECLARED ROW: platform.support — the exact 0195-seeded
 *   permission key (platform.support — platform_admin only, the 0060
 *   law) AND the 0195-seeded ENTITLEMENT key (platform.ops_console —
 *   matrix §3.35's documented entitlement/authorization divergence).
 * - THE ORDER SLOT after platform.status (the platform family's own
 *   tail, the W-162 row's successor).
 * - BOTH LABEL SIDES present (real Arabic on the ar side — Arabic-first).
 */
import { describe, expect, it } from "vitest";

import { NAV_ITEMS } from "@erp/contracts";

function rowByRoute(route: string) {
  return NAV_ITEMS.find((item) => item.route === route);
}

describe("PHASE-059 W-163 — the support workspace's navigation row (NAV_ITEMS)", () => {
  it("(a) the declared row carries the exact id, route, feature key and permission", () => {
    expect(rowByRoute("/platform/support")).toMatchObject({
      id: "platform.support",
      parentGroup: "settings",
      featureKey: "platform.ops_console",
      permission: "platform.support",
      route: "/platform/support",
      archetype: "list-search",
      icon: "inbox",
      branchScoped: false,
    });
  });

  it("(b) the row orders after platform.status (the W-162 row's successor slot)", () => {
    const status = NAV_ITEMS.find((item) => item.id === "platform.status");
    const support = rowByRoute("/platform/support");
    expect(status?.order).toBe(101);
    expect(support?.order).toBe(102);
  });

  it("(c) both label sides present (real Arabic on the ar side — Arabic-first)", () => {
    const support = rowByRoute("/platform/support");
    expect(support?.label.ar).toBe("الدعم — مساحة الوكيل");
    expect(support?.label.en).toBe("Support workspace");
  });
});
