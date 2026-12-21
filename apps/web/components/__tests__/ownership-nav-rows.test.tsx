import { describe, expect, it } from "vitest";

/**
 * PHASE-067 (W-313 — T-12, D-15, dated 2026-12-20) THE OWNERSHIP &
 * STRUCTURED-REPORTING CONSOLE SECTION'S NAVIGATION ROWS — the registry
 * tests (the ifrs-nav-rows pattern verbatim — the NAV_ITEMS contract is
 * BINDING data; this pin keeps the family's SEVEN rows exactly as the
 * wave declared them, the D-15 nav law: the count bound at authoring +
 * the count block + the nav-icons registry-coverage guard):
 *
 * - THE SEVEN DECLARED ROWS: every row carries its route under the
 *   TWENTIETH group `ownership`, its 0265-seeded permission key, and
 *   its feature flag (the SIX ownership rows on `ifrs.ownership`, the
 *   XBRL row on `ifrs.structured_reporting` — both ENTERPRISE-only
 *   entitlements, the closed catalog).
 * - THE GROUP: NAV_GROUPS 19 → 20 (the TWENTIETH group, after ifrs —
 *   the producer → consumer adjacency: the family reads what the
 *   measurement family posts and feeds what the reports render).
 * - THE VANISHING LAW: without the `ifrs.ownership` entitlement the SIX
 *   ownership rows vanish ENTIRELY (never a half family); with the
 *   entitlement but without a per-surface key, only that row drops.
 * - THE REGISTRY COUNT: NAV_ITEMS 219 → 226 (the D-15 bind at this
 *   wave's authoring).
 * - BOTH LABEL SIDES present (real Arabic on the ar side — Arabic-first).
 */
import { NAV_GROUPS, NAV_ITEMS, resolveNavigation } from "@erp/contracts";

/** The ownership & structured-reporting family — the SEVEN rows (the
 * D-15 bind's own authored set: one per 0265-seeded family surface). */
const OWNERSHIP_ROWS = [
  {
    id: "ownership.combinations",
    route: "/ifrs/combinations",
    permission: "ifrs.combinations.manage",
    icon: "git-compare-arrows",
    order: 10,
  },
  {
    id: "ownership.sbp",
    route: "/ifrs/sbp",
    permission: "ifrs.sbp.manage",
    icon: "stamp",
    order: 20,
  },
  {
    id: "ownership.db-plans",
    route: "/ifrs/db-plans",
    permission: "ifrs.db-plans.manage",
    icon: "calculator",
    order: 30,
  },
  {
    id: "ownership.actuarial",
    route: "/ifrs/actuarial",
    permission: "ifrs.actuarial.manage",
    icon: "gauge",
    order: 40,
  },
  {
    id: "ownership.hyperinflation",
    route: "/ifrs/hyperinflation",
    permission: "ifrs.hyperinflation.manage",
    icon: "trending-up",
    order: 50,
  },
  {
    id: "ownership.nci",
    route: "/ifrs/nci",
    permission: "ifrs.nci.manage",
    icon: "pie-chart",
    order: 60,
  },
  {
    id: "ownership.xbrl",
    route: "/ifrs/xbrl",
    permission: "ifrs.xbrl.manage",
    icon: "barcode",
    order: 70,
  },
] as const;

const OWNERSHIP_PERMISSIONS = new Set(OWNERSHIP_ROWS.map((row) => row.permission));

describe("PHASE-067 W-313 — the ownership & structured-reporting console section's navigation rows (NAV_ITEMS)", () => {
  it("(a) the SEVEN declared rows carry their exact id, route, group, permission and icon", () => {
    for (const expected of OWNERSHIP_ROWS) {
      const row = NAV_ITEMS.find((item) => item.id === expected.id);
      expect(row, `NAV row ${expected.id}`).toBeDefined();
      expect(row!.route).toBe(expected.route);
      expect(row!.parentGroup).toBe("ownership");
      expect(row!.permission).toBe(expected.permission);
      expect(row!.icon).toBe(expected.icon);
      expect(row!.order).toBe(expected.order);
      expect(row!.branchScoped).toBe(false);
    }
  });

  it("(b) the SIX ownership rows ride ifrs.ownership (the ENTERPRISE-only closed-catalog flag); the XBRL row rides ifrs.structured_reporting", () => {
    const ownershipRows = NAV_ITEMS.filter(
      (item) => item.parentGroup === "ownership" && item.id !== "ownership.xbrl",
    );
    expect(ownershipRows).toHaveLength(6);
    for (const row of ownershipRows) {
      expect(row.featureKey).toBe("ifrs.ownership");
    }
    const xbrl = NAV_ITEMS.find((item) => item.id === "ownership.xbrl");
    expect(xbrl!.featureKey).toBe("ifrs.structured_reporting");
    expect(xbrl!.permission).toBe("ifrs.xbrl.manage");
    expect(xbrl!.archetype).toBe("list-search");
  });

  it("(c) the TWENTIETH group sits after ifrs (the producer → consumer adjacency: the family reads what the measurement family posts and feeds what the reports render)", () => {
    expect(NAV_GROUPS).toHaveLength(21); // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): +accrual (21 groups — the TWENTY-FIRST, the accrual & recurring-commerce family, inserted after ownership)
    const ids = NAV_GROUPS.map((group) => group.id);
    expect(ids.indexOf("ownership")).toBe(ids.indexOf("ifrs") + 1);
    // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): the TWENTY-FIRST
    // group `accrual` inserts after ownership, before reports — the
    // ownership group keeps its after-ifrs seat, its before-reports
    // neighbor is now `accrual`.
    expect(ids.indexOf("accrual")).toBe(ids.indexOf("ownership") + 1);
    expect(ids.indexOf("reports")).toBe(ids.indexOf("accrual") + 1);
  });

  it("(d) the vanishing law — without the ifrs.ownership entitlement the SIX rows vanish ENTIRELY from the group (never a half family); a session with the entitlement but without a per-surface key drops only that row", () => {
    // A session without the ownership entitlement (a business tenant —
    // the flag is ENTERPRISE-only): the six ownership rows vanish; the
    // XBRL row is on its own ENTERPRISE-only flag, so the whole group
    // vanishes entirely.
    const unentitled = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set([]),
      permissions: new Set(OWNERSHIP_PERMISSIONS),
    });
    expect(unentitled.groups.find((group) => group.id === "ownership")).toBeUndefined();

    // An entitled + permissioned session: all SEVEN render in order.
    const entitled = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["ifrs.ownership", "ifrs.structured_reporting"]),
      permissions: new Set(OWNERSHIP_PERMISSIONS),
    });
    const group = entitled.groups.find((g) => g.id === "ownership");
    expect(group).toBeDefined();
    expect(group!.items.map((item) => item.id)).toEqual(OWNERSHIP_ROWS.map((row) => row.id));

    // An entitled session WITHOUT the nci key: the nci row drops
    // alone, its six sisters stand (the per-key floor).
    const partial = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["ifrs.ownership", "ifrs.structured_reporting"]),
      permissions: new Set([...OWNERSHIP_PERMISSIONS].filter((key) => key !== "ifrs.nci.manage")),
    });
    const partialGroup = partial.groups.find((g) => g.id === "ownership");
    expect(partialGroup).toBeDefined();
    expect(partialGroup!.items).toHaveLength(6);
    expect(partialGroup!.items.find((item) => item.id === "ownership.nci")).toBeUndefined();
  });

  it("(e) both label sides present on every row (real Arabic on the ar side — Arabic-first)", () => {
    for (const row of NAV_ITEMS.filter((item) => item.parentGroup === "ownership")) {
      expect(row.label.ar.length).toBeGreaterThan(0);
      expect(row.label.en.length).toBeGreaterThan(0);
      expect(row.label.ar).not.toBe(row.label.en);
    }
  });

  it("(f) the registry count — NAV_ITEMS 219 → 226 (+7 ownership — the TWENTIETH group's SEVEN rows: the combination register + the SBP console + the DB-plan position + the actuarial board + the hyperinflation runs + the NCI ownership + the XBRL layer; THE D-15 BIND AT THIS WAVE'S AUTHORING)", () => {
    expect(NAV_ITEMS).toHaveLength(233); // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): re-anchored 226 → 233 (+7 accrual — the TWENTY-FIRST group `accrual`, the D-12 bind at that wave's authoring)
    expect(NAV_ITEMS.filter((item) => item.parentGroup === "ownership")).toHaveLength(7);
  });

  it("(g) the routes mirror the api family routes the boards read (the web console rides the EXISTING api routes — ZERO new api routes at this web wave)", () => {
    const routes = NAV_ITEMS.filter((item) => item.parentGroup === "ownership").map(
      (item) => item.route,
    );
    expect(routes).toEqual([
      "/ifrs/combinations",
      "/ifrs/sbp",
      "/ifrs/db-plans",
      "/ifrs/actuarial",
      "/ifrs/hyperinflation",
      "/ifrs/nci",
      "/ifrs/xbrl",
    ]);
  });
});
