/**
 * PHASE-053 (W-63 — T-12's web half) THE CLOSING CONSOLE'S navigation
 * row pins (the workflow-nav-rows pattern: the NAV_ITEMS contract is
 * BINDING data — the sidebar, the command menu (⌘K — OA-04) and the
 * mobile tabs all consume it): the declared row carries the exact id,
 * route, feature key and the W-52-seeded permission key
 * (accounting.periods.compare — the period close/compare plane's own
 * key), and BOTH label sides present (real Arabic on the ar side —
 * Arabic-first).
 */
import { describe, expect, it } from "vitest";

import { NAV_ITEMS } from "@erp/contracts";

function rowByRoute(route: string) {
  return NAV_ITEMS.find((item) => item.route === route);
}

describe("PHASE-053 W-63 — the closing console's navigation row (NAV_ITEMS)", () => {
  it("(a) the declared row carries the exact id, route, feature key and the W-52-seeded permission", () => {
    expect(rowByRoute("/accounting/closing")).toMatchObject({
      id: "accounting.closing",
      featureKey: "accounting.fiscal_calendar",
      permission: "accounting.periods.compare",
      route: "/accounting/closing",
      parentGroup: "accounting",
    });
  });

  it("(b) BOTH label sides present (real Arabic on the ar side — Arabic-first)", () => {
    const row = rowByRoute("/accounting/closing");
    expect(row?.label.ar.length).toBeGreaterThan(3);
    expect(row?.label.en.length).toBeGreaterThan(3);
    expect(row?.label.ar).not.toBe(row?.label.en);
  });
});
