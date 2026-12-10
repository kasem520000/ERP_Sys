/**
 * PHASE-059 (W-161 — T-09, D-09) THE SANDBOX LIFECYCLE CONSOLE'S
 * NAVIGATION ROW'S registry tests (the jobs-console-nav-rows pattern
 * verbatim — the NAV_ITEMS contract is BINDING data; this pin keeps the
 * console's row exactly as the wave declared it, the W-159 precedent's
 * own dual-gate letter):
 *
 * - THE DECLARED ROW: platform.sandboxes — the exact 0195-seeded
 *   permission key (platform.sandboxes — platform_admin only, the 0060
 *   law) AND the 0195-seeded ENTITLEMENT key (platform.ops_console —
 *   matrix §3.35's documented entitlement/authorization divergence).
 * - THE ORDER SLOT after platform.jobs (the platform family's own tail,
 *   the W-159 row's successor).
 * - BOTH LABEL SIDES present (real Arabic on the ar side — Arabic-first).
 */
import { describe, expect, it } from "vitest";

import { NAV_ITEMS } from "@erp/contracts";

function rowByRoute(route: string) {
  return NAV_ITEMS.find((item) => item.route === route);
}

describe("PHASE-059 W-161 — the sandbox lifecycle console's navigation row (NAV_ITEMS)", () => {
  it("(a) the declared row carries the exact id, route, feature key and permission", () => {
    expect(rowByRoute("/platform/sandboxes")).toMatchObject({
      id: "platform.sandboxes",
      parentGroup: "settings",
      featureKey: "platform.ops_console",
      permission: "platform.sandboxes",
      route: "/platform/sandboxes",
      archetype: "list-search",
      icon: "boxes",
      branchScoped: false,
    });
  });

  it("(b) the row orders after platform.jobs (the W-159 row's successor slot)", () => {
    const jobs = NAV_ITEMS.find((item) => item.id === "platform.jobs");
    const sandboxes = rowByRoute("/platform/sandboxes");
    expect(jobs?.order).toBe(99);
    expect(sandboxes?.order).toBe(100);
  });

  it("(c) both label sides present (real Arabic on the ar side — Arabic-first)", () => {
    const sandboxes = rowByRoute("/platform/sandboxes");
    expect(sandboxes?.label.ar).toBe("الصناديق المعزولة");
    expect(sandboxes?.label.en).toBe("Sandbox tenants");
  });
});
