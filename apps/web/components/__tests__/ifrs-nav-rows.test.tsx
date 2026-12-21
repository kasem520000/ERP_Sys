import { describe, expect, it } from "vitest";

/**
 * PHASE-066 (W-297 — T-11, D-12, dated 2026-12-20) THE IFRS COMPLIANCE
 * CONSOLE SECTION'S NAVIGATION ROWS — the registry tests (the
 * platform-referrals-nav-rows pattern verbatim — the NAV_ITEMS contract
 * is BINDING data; this pin keeps the family's TEN rows exactly as the
 * wave declared them, the D-12 nav law: the count bound at authoring +
 * the count block + the nav-icons registry-coverage guard):
 *
 * - THE TEN DECLARED ROWS: every row carries its route under the
 *   NINETEENTH group `ifrs`, its 0253-seeded permission key, and its
 *   feature flag (the NINE measurement rows on `ifrs.measurements`,
 *   the disclosure pack on `ifrs.disclosures` — the enterprise-only
 *   entitlement).
 * - THE GROUP: NAV_GROUPS 18 → 19 (the NINETEENTH group, after tax —
 *   the producer → consumer adjacency).
 * - THE VANISHING LAW: without the `ifrs.measurements` entitlement the
 *   group vanishes ENTIRELY (never a half family); with the entitlement
 *   but without a per-surface key, only that row drops.
 * - THE REGISTRY COUNT: NAV_ITEMS 209 → 219 (the D-12 bind at this
 *   wave's authoring).
 * - BOTH LABEL SIDES present (real Arabic on the ar side — Arabic-first).
 */
import { NAV_GROUPS, NAV_ITEMS, resolveNavigation } from "@erp/contracts";

/** The IFRS compliance family — the TEN rows (the D-12 bind's own
 * authored set: the registers + the tests + the disclosure pack + the
 * ECL board). */
const IFRS_ROWS = [
  {
    id: "ifrs.related-parties",
    route: "/ifrs/related-parties",
    permission: "ifrs.related-parties.manage",
    icon: "network",
    order: 10,
  },
  {
    id: "ifrs.grants",
    route: "/ifrs/grants",
    permission: "ifrs.grants.manage",
    icon: "stamp",
    order: 20,
  },
  {
    id: "ifrs.held-for-sale",
    route: "/ifrs/held-for-sale",
    permission: "ifrs.held-for-sale.manage",
    icon: "archive",
    order: 30,
  },
  {
    id: "ifrs.investment-property",
    route: "/ifrs/investment-property",
    permission: "ifrs.investment-property.manage",
    icon: "building",
    order: 40,
  },
  {
    id: "ifrs.impairment",
    route: "/ifrs/impairment",
    permission: "ifrs.impairment.manage",
    icon: "flask-conical",
    order: 50,
  },
  {
    id: "ifrs.goodwill",
    route: "/ifrs/goodwill",
    permission: "ifrs.goodwill.manage",
    icon: "pyramid",
    order: 60,
  },
  {
    id: "ifrs.provisions",
    route: "/ifrs/provisions",
    permission: "ifrs.provisions.manage",
    icon: "shield",
    order: 70,
  },
  {
    id: "ifrs.going-concern",
    route: "/ifrs/going-concern",
    permission: "ifrs.going-concern.manage",
    icon: "activity",
    order: 80,
  },
  {
    id: "ifrs.ecl",
    route: "/ifrs/ecl",
    permission: "ifrs.ecl.manage",
    icon: "percent",
    order: 90,
  },
  {
    id: "ifrs.disclosures",
    route: "/ifrs/disclosures",
    permission: "ifrs.disclosures.read",
    icon: "file-text",
    order: 100,
  },
] as const;

const IFRS_PERMISSIONS = new Set(IFRS_ROWS.map((row) => row.permission));

describe("PHASE-066 W-297 — the IFRS compliance console section's navigation rows (NAV_ITEMS)", () => {
  it("(a) the TEN declared rows carry their exact id, route, group, permission and icon", () => {
    for (const expected of IFRS_ROWS) {
      const row = NAV_ITEMS.find((item) => item.id === expected.id);
      expect(row, `NAV row ${expected.id}`).toBeDefined();
      expect(row!.route).toBe(expected.route);
      expect(row!.parentGroup).toBe("ifrs");
      expect(row!.permission).toBe(expected.permission);
      expect(row!.icon).toBe(expected.icon);
      expect(row!.order).toBe(expected.order);
      expect(row!.branchScoped).toBe(false);
    }
  });

  it("(b) the NINE measurement rows ride ifrs.measurements; the disclosure pack rides ifrs.disclosures (the enterprise-only entitlement)", () => {
    const measurementRows = NAV_ITEMS.filter(
      (item) => item.parentGroup === "ifrs" && item.id !== "ifrs.disclosures",
    );
    expect(measurementRows).toHaveLength(9);
    for (const row of measurementRows) {
      expect(row.featureKey).toBe("ifrs.measurements");
    }
    const pack = NAV_ITEMS.find((item) => item.id === "ifrs.disclosures");
    expect(pack!.featureKey).toBe("ifrs.disclosures");
    expect(pack!.permission).toBe("ifrs.disclosures.read");
    expect(pack!.archetype).toBe("report");
  });

  it("(c) the NINETEENTH group sits after tax (the producer → consumer adjacency: the family reads what the ledgers post and feeds what the reports render)", () => {
    expect(NAV_GROUPS).toHaveLength(21); // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): +accrual (21 groups — the TWENTY-FIRST, the accrual & recurring-commerce family, inserted after ownership)
    const ids = NAV_GROUPS.map((group) => group.id);
    expect(ids.indexOf("ifrs")).toBe(ids.indexOf("tax") + 1);
    // PHASE-067 (W-313 — T-12, D-15, dated 2026-12-20): the TWENTIETH group
    // `ownership` (the ownership & structured-reporting family) inserts
    // after ifrs, before reports — the ifrs group keeps its after-tax
    // seat, its before-reports neighbor is now `ownership`.
    // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): the TWENTY-FIRST
    // group `accrual` (the accrual & recurring-commerce family) inserts
    // after ownership, before reports — the ifrs group keeps its
    // after-tax seat, its before-reports neighbor chain is now
    // `ownership` then `accrual`.
    expect(ids.indexOf("ownership")).toBe(ids.indexOf("ifrs") + 1);
    expect(ids.indexOf("accrual")).toBe(ids.indexOf("ownership") + 1);
    expect(ids.indexOf("reports")).toBe(ids.indexOf("accrual") + 1);
  });

  it("(d) the vanishing law — without the ifrs.measurements entitlement the group vanishes ENTIRELY (never a half family); a session with the entitlement but without a per-surface key drops only that row", () => {
    // A session without the measurement entitlement (a STARTER tenant):
    // the group vanishes entirely, the disclosure pack included (the
    // ifrs.disclosures flag is enterprise-only too).
    const unentitled = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set([]),
      permissions: new Set(IFRS_PERMISSIONS),
    });
    expect(unentitled.groups.find((group) => group.id === "ifrs")).toBeUndefined();

    // An entitled + permissioned session: all TEN render in order.
    const entitled = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["ifrs.measurements", "ifrs.disclosures"]),
      permissions: new Set(IFRS_PERMISSIONS),
    });
    const group = entitled.groups.find((g) => g.id === "ifrs");
    expect(group).toBeDefined();
    expect(group!.items.map((item) => item.id)).toEqual(IFRS_ROWS.map((row) => row.id));

    // An entitled session WITHOUT the goodwill key: the goodwill row
    // drops alone, its nine sisters stand (the per-key floor).
    const partial = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["ifrs.measurements", "ifrs.disclosures"]),
      permissions: new Set([...IFRS_PERMISSIONS].filter((key) => key !== "ifrs.goodwill.manage")),
    });
    const partialGroup = partial.groups.find((g) => g.id === "ifrs");
    expect(partialGroup).toBeDefined();
    expect(partialGroup!.items).toHaveLength(9);
    expect(partialGroup!.items.find((item) => item.id === "ifrs.goodwill")).toBeUndefined();
  });

  it("(e) both label sides present on every row (real Arabic on the ar side — Arabic-first)", () => {
    for (const row of NAV_ITEMS.filter((item) => item.parentGroup === "ifrs")) {
      expect(row.label.ar.length).toBeGreaterThan(0);
      expect(row.label.en.length).toBeGreaterThan(0);
      expect(row.label.ar).not.toBe(row.label.en);
    }
  });

  it("(f) the registry count — NAV_ITEMS 209 → 219 (+10 ifrs — the NINETEENTH group's TEN rows: the registers + the tests + the disclosure pack + the ECL board; THE D-12 BIND AT THIS WAVE'S AUTHORING)", () => {
    expect(NAV_ITEMS).toHaveLength(233); // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): the TWENTY-FIRST group `accrual` (the accrual & recurring-commerce family, inserted after ownership) joins the registry — the count pin re-anchored in the SAME increment // PHASE-067 (W-313 — T-12, D-15, dated 2026-12-20): the TWENTIETH group `ownership` (the ownership & structured-reporting family, inserted after ifrs) joins the registry — the count pin re-anchored in the SAME increment
    expect(NAV_ITEMS.filter((item) => item.parentGroup === "ifrs")).toHaveLength(10);
  });
});
