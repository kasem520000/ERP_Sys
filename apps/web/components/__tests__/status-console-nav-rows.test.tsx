/**
 * PHASE-059 (W-162 — T-10, D-10) THE STATUS OPS CONSOLE'S NAVIGATION
 * ROW'S registry tests (the sandboxes-console-nav-rows pattern verbatim
 * — the NAV_ITEMS contract is BINDING data; this pin keeps the
 * console's row exactly as the wave declared it, the W-159
 * precedent's own dual-gate letter):
 *
 * - THE DECLARED ROW: platform.status — the exact 0195-seeded
 *   permission key (platform.status — platform_admin only, the 0060
 *   law) AND the 0195-seeded ENTITLEMENT key (platform.ops_console —
 *   matrix §3.35's documented entitlement/authorization divergence).
 * - THE ORDER SLOT after platform.sandboxes (the platform family's own
 *   tail, the W-161 row's successor).
 * - BOTH LABEL SIDES present (real Arabic on the ar side — Arabic-first).
 */
import { describe, expect, it } from "vitest";

import { NAV_ITEMS } from "@erp/contracts";

function rowByRoute(route: string) {
  return NAV_ITEMS.find((item) => item.route === route);
}

describe("PHASE-059 W-162 — the status ops console's navigation row (NAV_ITEMS)", () => {
  it("(a) the declared row carries the exact id, route, feature key and permission", () => {
    expect(rowByRoute("/platform/status")).toMatchObject({
      id: "platform.status",
      parentGroup: "settings",
      featureKey: "platform.ops_console",
      permission: "platform.status",
      route: "/platform/status",
      archetype: "list-search",
      icon: "activity",
      branchScoped: false,
    });
  });

  it("(b) the row orders after platform.sandboxes (the W-161 row's successor slot)", () => {
    const sandboxes = NAV_ITEMS.find((item) => item.id === "platform.sandboxes");
    const status = rowByRoute("/platform/status");
    expect(sandboxes?.order).toBe(100);
    expect(status?.order).toBe(101);
  });

  it("(c) both label sides present (real Arabic on the ar side — Arabic-first)", () => {
    const status = rowByRoute("/platform/status");
    expect(status?.label.ar).toBe("حالة المنصة والتشغيل");
    expect(status?.label.en).toBe("Platform status ops");
  });
});
