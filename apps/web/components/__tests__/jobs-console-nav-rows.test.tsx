/**
 * PHASE-059 (W-159 — T-07, D-07) THE JOBS CONSOLE'S NAVIGATION ROW'S
 * registry tests (the api-platform-nav-rows pattern: the NAV_ITEMS
 * contract is BINDING data — the sidebar, the command menu (⌘K) and the
 * mobile tabs all consume it; this pin keeps the console's row exactly
 * as the wave declared it, D-07's own letter — the entitlement key AND
 * the permission key both on the row):
 *
 * - THE DECLARED ROW: platform.jobs — the exact 0195-seeded permission
 *   key (platform.jobs — platform_admin only, the 0060 law) AND the
 *   0195-seeded ENTITLEMENT key (platform.ops_console — matrix §3.35's
 *   documented entitlement/authorization divergence: the web plane
 *   resolves the feature key against the operator's plan, the API plane
 *   is permission-gated).
 * - THE ORDER SLOT after platform.slo (the platform family's own tail).
 * - BOTH LABEL SIDES present (real Arabic on the ar side — Arabic-first).
 */
import { describe, expect, it } from "vitest";

import { NAV_ITEMS } from "@erp/contracts";

function rowByRoute(route: string) {
  return NAV_ITEMS.find((item) => item.route === route);
}

describe("PHASE-059 W-159 — the jobs console's navigation row (NAV_ITEMS)", () => {
  it("(a) the declared row carries the exact id, route, feature key and permission", () => {
    expect(rowByRoute("/platform/jobs")).toMatchObject({
      id: "platform.jobs",
      parentGroup: "settings",
      featureKey: "platform.ops_console",
      permission: "platform.jobs",
      route: "/platform/jobs",
      archetype: "list-search",
      icon: "layers",
      branchScoped: false,
    });
  });

  it("(b) the row orders after platform.slo (the platform family's own tail slot)", () => {
    const slo = NAV_ITEMS.find((item) => item.id === "platform.slo");
    const jobs = rowByRoute("/platform/jobs");
    expect(slo?.order).toBe(98);
    expect(jobs?.order).toBe(99);
  });

  it("(c) both label sides present (real Arabic on the ar side — Arabic-first)", () => {
    const jobs = rowByRoute("/platform/jobs");
    expect(jobs?.label.ar).toBe("وحدة المهام في الخلفية");
    expect(jobs?.label.en).toBe("Background jobs");
  });
});
