import { describe, expect, it } from "vitest";

/**
 * PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21) THE ACCRUAL &
 * RECURRING-COMMERCE CONSOLE SECTION'S NAVIGATION ROWS — the registry
 * tests (the ownership-nav-rows pattern verbatim — the NAV_ITEMS
 * contract is BINDING data; this pin keeps the family's SEVEN rows
 * exactly as the wave declared them, the D-12 nav law: the count bound
 * at authoring + the count block + the nav-icons registry-coverage
 * guard):
 *
 * - THE SEVEN DECLARED ROWS: every row carries its route under the
 *   TWENTY-FIRST group `accrual`, its 0270-seeded permission key, and
 *   its feature flag (the FOUR accounting-family rows on
 *   `accounting.accrual_engine`, the recurring pair on
 *   `sales.recurring_billing`, the subscriptions row on
 *   `sales.subscriptions_depth` — the closed-catalog registration, the
 *   F1 law).
 * - THE GROUP: NAV_GROUPS 20 → 21 (the TWENTY-FIRST group, after
 *   ownership — the producer → consumer adjacency: the family reads
 *   what the W-320…W-328 engines post and feeds what the reports
 *   render).
 * - THE VANISHING LAW: without the family entitlements the rows
 *   vanish ENTIRELY (never a half family); with the entitlement but
 *   without a per-surface key, only that row drops.
 * - THE REGISTRY COUNT: NAV_ITEMS 226 → 233 (the D-12 bind at this
 *   wave's authoring).
 * - BOTH LABEL SIDES present (real Arabic on the ar side — Arabic-first).
 */
import { NAV_GROUPS, NAV_ITEMS, resolveNavigation } from "@erp/contracts";

/** The accrual & recurring-commerce family — the SEVEN rows (the D-12
 * bind's own authored set: one per 0267…0270-seeded family surface). */
const ACCRUAL_ROWS = [
  {
    id: "accrual.schedules",
    route: "/accrual/schedules",
    permission: "accounting.allocation.read",
    featureKey: "accounting.accrual_engine",
    icon: "calendar-clock",
    order: 10,
  },
  {
    id: "accrual.balances",
    route: "/accrual/balances",
    permission: "accounting.allocation.read",
    featureKey: "accounting.accrual_engine",
    icon: "wallet-cards",
    order: 20,
  },
  {
    id: "accrual.templates",
    route: "/accrual/templates",
    permission: "accounting.allocation.read",
    featureKey: "accounting.accrual_engine",
    icon: "clipboard-check",
    order: 30,
  },
  {
    id: "accrual.recurring",
    route: "/accrual/recurring",
    permission: "sales.recurring.manage",
    featureKey: "sales.recurring_billing",
    icon: "calendar-days",
    order: 40,
  },
  {
    id: "accrual.standing-orders",
    route: "/accrual/standing-orders",
    permission: "sales.standing-orders.manage",
    featureKey: "sales.recurring_billing",
    icon: "list-ordered",
    order: 50,
  },
  {
    id: "accrual.subscriptions",
    route: "/accrual/subscriptions",
    permission: "sales.usage.manage",
    featureKey: "sales.subscriptions_depth",
    icon: "activity",
    order: 60,
  },
  {
    id: "accrual.contract-balances",
    route: "/accrual/contract-balances",
    permission: "sales.contract-balances.read",
    featureKey: "accounting.accrual_engine",
    icon: "scale",
    order: 70,
  },
] as const;

const ACCRUAL_PERMISSIONS = new Set(ACCRUAL_ROWS.map((row) => row.permission));
const ACCRUAL_FEATURES = new Set(ACCRUAL_ROWS.map((row) => row.featureKey));

describe("PHASE-068 W-330 — the accrual & recurring-commerce console section's navigation rows (NAV_ITEMS)", () => {
  it("(a) the SEVEN declared rows carry their exact id, route, group, permission, feature flag and icon", () => {
    for (const expected of ACCRUAL_ROWS) {
      const row = NAV_ITEMS.find((item) => item.id === expected.id);
      expect(row, `NAV row ${expected.id}`).toBeDefined();
      expect(row!.route).toBe(expected.route);
      expect(row!.parentGroup).toBe("accrual");
      expect(row!.permission).toBe(expected.permission);
      expect(row!.featureKey).toBe(expected.featureKey);
      expect(row!.icon).toBe(expected.icon);
      expect(row!.order).toBe(expected.order);
      expect(row!.branchScoped).toBe(false);
    }
  });

  it("(b) the THREE family flags ride their own rows — the FOUR accounting-family rows on accounting.accrual_engine, the recurring pair on sales.recurring_billing, the subscriptions row on sales.subscriptions_depth (the closed-catalog registration, the F1 law)", () => {
    const engineRows = NAV_ITEMS.filter(
      (item) =>
        item.parentGroup === "accrual" && item.featureKey === "accounting.accrual_engine",
    );
    expect(engineRows.map((row) => row.id)).toEqual([
      "accrual.schedules",
      "accrual.balances",
      "accrual.templates",
      "accrual.contract-balances",
    ]);
    const recurringRows = NAV_ITEMS.filter(
      (item) => item.parentGroup === "accrual" && item.featureKey === "sales.recurring_billing",
    );
    expect(recurringRows.map((row) => row.id)).toEqual([
      "accrual.recurring",
      "accrual.standing-orders",
    ]);
    const subscriptions = NAV_ITEMS.find((item) => item.id === "accrual.subscriptions");
    expect(subscriptions!.featureKey).toBe("sales.subscriptions_depth");
    expect(subscriptions!.permission).toBe("sales.usage.manage");
    expect(subscriptions!.archetype).toBe("list-search");
  });

  it("(c) the TWENTY-FIRST group sits after ownership (the producer → consumer adjacency: the family reads what the W-320…W-328 engines post and feeds what the reports render)", () => {
    expect(NAV_GROUPS).toHaveLength(21);
    const ids = NAV_GROUPS.map((group) => group.id);
    expect(ids.indexOf("accrual")).toBe(ids.indexOf("ownership") + 1);
    expect(ids.indexOf("reports")).toBe(ids.indexOf("accrual") + 1);
  });

  it("(d) the vanishing law — without the family entitlements the SEVEN rows vanish ENTIRELY from the group (never a half family); a session with the entitlements but without a per-surface key drops only that row", () => {
    // A session without the accrual entitlements (a STARTER tenant — the
    // flags are BUSINESS+ENTERPRISE): the whole group vanishes.
    const unentitled = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set([]),
      permissions: new Set(ACCRUAL_PERMISSIONS),
    });
    expect(unentitled.groups.find((group) => group.id === "accrual")).toBeUndefined();

    // A session with ONE family flag only: that family's rows render,
    // the other families' rows vanish (the per-flag floor).
    const engineOnly = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["accounting.accrual_engine"]),
      permissions: new Set(ACCRUAL_PERMISSIONS),
    });
    const engineGroup = engineOnly.groups.find((g) => g.id === "accrual");
    expect(engineGroup).toBeDefined();
    expect(engineGroup!.items.map((item) => item.id)).toEqual([
      "accrual.schedules",
      "accrual.balances",
      "accrual.templates",
      "accrual.contract-balances",
    ]);

    // An entitled + permissioned session: all SEVEN render in order.
    const entitled = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(ACCRUAL_FEATURES),
      permissions: new Set(ACCRUAL_PERMISSIONS),
    });
    const group = entitled.groups.find((g) => g.id === "accrual");
    expect(group).toBeDefined();
    expect(group!.items.map((item) => item.id)).toEqual(ACCRUAL_ROWS.map((row) => row.id));

    // An entitled session WITHOUT the usage key: the subscriptions row
    // drops alone, its six sisters stand (the per-key floor).
    const partial = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(ACCRUAL_FEATURES),
      permissions: new Set([...ACCRUAL_PERMISSIONS].filter((key) => key !== "sales.usage.manage")),
    });
    const partialGroup = partial.groups.find((g) => g.id === "accrual");
    expect(partialGroup).toBeDefined();
    expect(partialGroup!.items).toHaveLength(6);
    expect(partialGroup!.items.find((item) => item.id === "accrual.subscriptions")).toBeUndefined();
  });

  it("(e) both label sides present on every row (real Arabic on the ar side — Arabic-first)", () => {
    for (const row of NAV_ITEMS.filter((item) => item.parentGroup === "accrual")) {
      expect(row.label.ar.length).toBeGreaterThan(0);
      expect(row.label.en.length).toBeGreaterThan(0);
      expect(row.label.ar).not.toBe(row.label.en);
    }
  });

  it("(f) the registry count — NAV_ITEMS 226 → 233 (+7 accrual — the TWENTY-FIRST group's SEVEN rows: the allocation-schedule workspace + the deferred/prepaid balances + the accrual templates & close checklist + the recurring invoice templates & runs + the customer standing orders + the subscriptions & usage board + the contract balances/RPO; THE D-12 BIND AT THIS WAVE'S AUTHORING)", () => {
    expect(NAV_ITEMS).toHaveLength(233);
    expect(NAV_ITEMS.filter((item) => item.parentGroup === "accrual")).toHaveLength(7);
  });

  it("(g) the routes mirror the api family routes the boards read (the web console rides the EXISTING api routes — ZERO new api routes at this web wave)", () => {
    const routes = NAV_ITEMS.filter((item) => item.parentGroup === "accrual").map(
      (item) => item.route,
    );
    expect(routes).toEqual([
      "/accrual/schedules",
      "/accrual/balances",
      "/accrual/templates",
      "/accrual/recurring",
      "/accrual/standing-orders",
      "/accrual/subscriptions",
      "/accrual/contract-balances",
    ]);
  });
});
