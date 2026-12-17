/**
 * PHASE-065 (W-274 — T-07, D-12/D-14) THE GROWTH ANALYTICS CONSOLE'S
 * NAVIGATION ROW'S registry tests (the sandboxes-console-nav-rows
 * pattern verbatim — the NAV_ITEMS contract is BINDING data; this pin
 * keeps the console's row exactly as the wave declared it, the
 * W-159 precedent's own dual-gate letter):
 *
 * - THE DECLARED ROW: platform.growth-analytics — the exact
 *   0239-seeded permission key (growth.analytics.view — platform_admin
 *   template ONLY, matrix §3.41's own law) AND the 0195-seeded
 *   ENTITLEMENT key (platform.ops_console — the documented
 *   entitlement/authorization divergence).
 * - THE ORDER SLOT after platform.archival (the platform family's own
 *   tail, the W-167 row's successor).
 * - BOTH LABEL SIDES present (real Arabic on the ar side — Arabic-first).
 */
import { describe, expect, it } from "vitest";

import { NAV_ITEMS } from "@erp/contracts";

function rowByRoute(route: string) {
  return NAV_ITEMS.find((item) => item.route === route);
}

describe("PHASE-065 W-274 — the growth analytics console's navigation row (NAV_ITEMS)", () => {
  it("(a) the declared row carries the exact id, route, feature key and permission", () => {
    expect(rowByRoute("/platform/growth")).toMatchObject({
      id: "platform.growth-analytics",
      parentGroup: "settings",
      featureKey: "platform.ops_console",
      permission: "growth.analytics.view",
      route: "/platform/growth",
      archetype: "dashboard",
      icon: "trending-up",
      branchScoped: false,
    });
  });

  it("(b) the row orders after platform.archival (the W-167 row's successor slot)", () => {
    const archival = NAV_ITEMS.find((item) => item.id === "platform.archival");
    const growth = rowByRoute("/platform/growth");
    expect(archival?.order).toBe(105);
    expect(growth?.order).toBe(106);
  });

  it("(c) both label sides present (real Arabic on the ar side — Arabic-first)", () => {
    const growth = rowByRoute("/platform/growth");
    expect(growth?.label.ar).toBe("تحليلات النمو — الإيرادات");
    expect(growth?.label.en).toBe("Growth analytics");
  });
});
