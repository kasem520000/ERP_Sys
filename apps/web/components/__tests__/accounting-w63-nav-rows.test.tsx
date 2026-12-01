/**
 * PHASE-053 (W-63 — T-13) THE FOUR ACCOUNTING BOARDS' navigation row
 * pins (the workflow-nav-rows pattern: the NAV_ITEMS contract is
 * BINDING data — the sidebar, the command menu (⌘K — OA-04) and the
 * mobile tabs all consume it): every declared row carries the exact
 * id, route, feature key and the W-52-seeded permission key, and
 * BOTH label sides present (real Arabic on the ar side —
 * Arabic-first).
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
    route: "/accounting/dimensions",
    id: "accounting.dimensions",
    featureKey: "accounting.dimensions",
    permission: "accounting.dimensions.manage",
  },
  {
    route: "/accounting/netting",
    id: "accounting.netting",
    featureKey: "accounting.netting",
    permission: "accounting.netting.manage",
  },
  {
    route: "/accounting/intercompany",
    id: "accounting.intercompany",
    featureKey: "accounting.intercompany",
    permission: "accounting.intercompany.manage",
  },
  {
    route: "/accounting/statements",
    id: "accounting.statements",
    featureKey: "accounting.dualbook",
    permission: "accounting.journal_entries.view",
  },
];

describe("PHASE-053 W-63 — the accounting boards' navigation rows (NAV_ITEMS)", () => {
  for (const row of ROWS) {
    it(`(${row.id}) the declared row carries the exact id, route, feature key and the W-52-seeded permission`, () => {
      expect(rowByRoute(row.route)).toMatchObject({
        id: row.id,
        featureKey: row.featureKey,
        permission: row.permission,
        route: row.route,
        parentGroup: "accounting",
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
