/**
 * PHASE-054 (W-79 — T-14/T-15) THE TAX & COMPLIANCE BOARDS' navigation
 * row pins (the treasury-w63-nav-rows pattern: the NAV_ITEMS contract
 * is BINDING data — the sidebar, the command menu (⌘K — OA-04) and the
 * mobile tabs all consume it): every declared row carries the exact
 * id, route, feature key (the SIX 0152-seeded flags) and the
 * 0152-seeded permission key, and BOTH label sides present (real
 * Arabic on the ar side — Arabic-first). The tax group itself rides
 * NAV_GROUPS (the structural proof in behavior.test.ts).
 */
import { describe, expect, it } from "vitest";

import { NAV_GROUPS, NAV_ITEMS } from "@erp/contracts";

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
    route: "/tax/provisions",
    id: "tax.provisions",
    featureKey: "tax.corporate",
    permission: "tax.provisions.view",
  },
  {
    route: "/tax/declarations",
    id: "tax.declarations",
    featureKey: "tax.corporate",
    permission: "tax.declarations.view",
  },
  {
    route: "/tax/equity",
    id: "tax.equity",
    featureKey: "tax.corporate",
    permission: "tax.provisions.view",
  },
  {
    route: "/tax/withholding",
    id: "tax.withholding",
    featureKey: "tax.withholding",
    permission: "tax.withholding.manage",
  },
  {
    route: "/tax/excise",
    id: "tax.excise",
    featureKey: "tax.corporate",
    permission: "tax.excise.manage",
  },
  {
    route: "/tax/stamp",
    id: "tax.stamp",
    featureKey: "tax.corporate",
    permission: "tax.stamp.manage",
  },
  {
    route: "/tax/calendar",
    id: "tax.calendar",
    featureKey: "tax.calendar",
    permission: "tax.calendar.view",
  },
  {
    route: "/tax/audit-file",
    id: "tax.audit_file",
    featureKey: "tax.audit_file",
    permission: "tax.audit_file.export",
  },
  {
    route: "/tax/zatca",
    id: "tax.zatca",
    featureKey: "tax.zatca_phase2",
    permission: "tax.zatca.submit",
  },
  {
    route: "/tax/eta",
    id: "tax.eta",
    featureKey: "tax.eta",
    permission: "tax.eta.manage",
  },
];

describe("PHASE-054 W-79 — the tax & compliance boards' navigation rows (NAV_ITEMS)", () => {
  it("the tax group ships in the binding group order (after treasury, before the IFRS compliance group)", () => {
    const order = NAV_GROUPS.map((group) => group.id);
    expect(order.indexOf("tax")).toBe(order.indexOf("treasury") + 1);
    expect(order.indexOf("tax")).toBe(order.indexOf("ifrs") - 1); // PHASE-066 (W-297 — T-11, D-12, dated 2026-12-20): the tax adjacency re-anchored — the NINETEENTH group `ifrs` (the IFRS compliance family) inserts AFTER tax, before reports (the producer → consumer adjacency: the IFRS surfaces read what the ledgers post); tax keeps its after-treasury seat, the before-reports neighbor is now `ifrs`
    expect(NAV_GROUPS.length).toBe(21); // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): +accrual (21 groups — the TWENTY-FIRST, the accrual & recurring-commerce family, inserted after ownership; this test’s own tax-after-treasury adjacency unchanged) // PHASE-067 (W-313 — T-12, D-15, dated 2026-12-20): +ownership (20 groups — the TWENTIETH, the ownership & structured-reporting family, inserted after ifrs; this test's own tax-after-treasury adjacency unchanged) // PHASE-066 (W-297 — T-11, D-12, dated 2026-12-20): +ifrs (19 groups — the NINETEENTH, the IFRS compliance family, inserted after tax; this test's own tax-after-treasury adjacency unchanged); // PHASE-064 (W-252 — T-04, dated 2026-12-16): +ai (18 groups — the EIGHTEENTH, the AI family, inserted after pricing; this test's own adjacency unchanged); // PHASE-061 (W-203 — T-13, dated 2026-12-13): +pos (17 groups — the SEVENTEENTH, inserted after crm; the tax adjacency unchanged) // PHASE-060 (W-185 — T-12, dated 2026-12-12): the sales group's forecast row (+sales.forecasts, NAV_ITEMS 185 → 186) — the GROUP count unchanged; // PHASE-060 (W-182 — T-09, dated 2026-12-12): the pricing group's channels row (+pricing.channels, NAV_ITEMS 184 → 185) — the GROUP count unchanged; // PHASE-060 (W-180 — T-07, dated 2026-12-12): +pricing (16 groups — the pricing shell, D-01's own letter); // PHASE-057 W-127: +analytics; PHASE-058 W-147: +governance; PHASE-060 W-176: +crm (15 groups); PHASE-060 W-177: the crm group's second row (+crm.campaigns, NAV_ITEMS 180 → 181); PHASE-060 W-178: the sales group's territories + targets rows (NAV_ITEMS 181 → 183) — the GROUP count unchanged
  });

  for (const row of ROWS) {
    it(`(${row.id}) the declared row carries the exact id, route, feature key and the 0152-seeded permission`, () => {
      expect(rowByRoute(row.route)).toMatchObject({
        id: row.id,
        featureKey: row.featureKey,
        permission: row.permission,
        route: row.route,
        parentGroup: "tax",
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
