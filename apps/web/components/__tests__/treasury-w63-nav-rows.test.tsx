/**
 * PHASE-053 (W-63 — T-14) THE TREASURY BOARDS' navigation row pins
 * (the workflow-nav-rows pattern: the NAV_ITEMS contract is BINDING
 * data — the sidebar, the command menu (⌘K — OA-04) and the mobile
 * tabs all consume it): every declared row carries the exact id,
 * route, feature key and the W-52-seeded permission key, and BOTH
 * label sides present (real Arabic on the ar side — Arabic-first).
 */
import { describe, expect, it } from "vitest";

import { NAV_ITEMS } from "@erp/contracts";

function rowByRoute(route: string) {
  return NAV_ITEMS.find((item) => item.route === route);
}

const ROWS: ReadonlyArray<{
  route: string;
  id: string;
  featureKey: string;
  permission: string;
}> = [
  {
    route: "/treasury/forecasts",
    id: "treasury.forecasts",
    featureKey: "treasury.forecasts",
    permission: "treasury.forecasts.manage",
  },
  {
    route: "/treasury/position",
    id: "treasury.position",
    featureKey: "treasury.position",
    permission: "treasury.position.view",
  },
  {
    route: "/treasury/guarantees",
    id: "treasury.guarantees",
    featureKey: "treasury.guarantees",
    permission: "treasury.guarantees.manage",
  },
  {
    route: "/treasury/vaults",
    id: "treasury.vaults",
    featureKey: "treasury.vaults",
    permission: "treasury.vaults.manage",
  },
];

describe("PHASE-053 W-63 — the treasury boards' navigation rows (NAV_ITEMS)", () => {
  for (const row of ROWS) {
    it(`(${row.id}) the declared row carries the exact id, route, feature key and the W-52-seeded permission`, () => {
      expect(rowByRoute(row.route)).toMatchObject({
        id: row.id,
        featureKey: row.featureKey,
        permission: row.permission,
        route: row.route,
        parentGroup: "treasury",
      });
    });

    it(`(${row.id}) BOTH label sides present (real Arabic on the ar side — Arabic-first)`, () => {
      const navRow = rowByRoute(row.route);
      expect(navRow?.label.ar.length).toBeGreaterThan(3);
      expect(navRow?.label.en.length).toBeGreaterThan(3);
      expect(navRow?.label.ar).not.toBe(navRow?.label.en);
    });
  }
});
