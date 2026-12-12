import { describe, expect, it } from "vitest";

import { NAV_GROUPS, NAV_ITEMS, resolveNavigation } from "../navigation";

/**
 * PHASE-060 (W-188 — T-15, dated 2026-12-12) ·
 * `navigation-registry.test` — THE OA-04 ⌘K REGISTRATION AUDIT (the
 * remaining-screens wave's own proof): the ⌘K command menu rides the
 * SERVER-RESOLVED registry (GET /tenancy/navigation → resolveNavigation —
 * the sidebar + the palette consume the ONE payload; the
 * NAVIGATION_MODEL §2 registry-driven law). This suite proves the whole
 * PHASE-060 console family is registered — every row reachable through
 * the palette's source set with the honest entitlement + permission
 * gates, and the family VANISHES for a tenant without the crm.depth
 * entitlement (never a broken empty group).
 *
 * - R1 THE REGISTRY SHAPE: NAV_ITEMS 188 + NAV_GROUPS 16 — the pins the
 *   three nav-count test copies carry, asserted here at the source.
 * - R2 THE NINE CONSOLES: every PHASE-060 console row carries its exact
 *   route + the crm.depth feature key + its 0206/0210-seeded permission
 *   key (the ⌘K source set — the palette renders these verbatim).
 * - R3 THE RESOLVED PAYLOAD (OA-04's own letter): with the entitlement +
 *   the permission keys, resolveNavigation renders ALL NINE rows in
 *   their five groups; without the crm.depth entitlement, the depth
 *   family vanishes ENTIRELY (the honest gate — never a half-empty
 *   shell) while the non-depth rows stand.
 * - R4 THE PORTAL'S OWN SHELL: the customer portal rides OUTSIDE the
 *   staff registry (the W-186 law — its own shell, never an AppShell
 *   NAV row; the /{locale}/portal plane never enters the palette).
 */

/** The PHASE-060 console family — the nine registry rows. */
const CONSOLES = [
  { id: "crm.opportunities", route: "/crm/opportunities", permission: "crm.opportunities", group: "crm" },
  { id: "crm.campaigns", route: "/crm/campaigns", permission: "crm.campaigns", group: "crm" },
  { id: "sales.territories", route: "/sales/territories", permission: "sales.territories", group: "sales" },
  { id: "sales.targets", route: "/sales/targets", permission: "sales.targets", group: "sales" },
  { id: "sales.forecasts", route: "/sales/forecasts", permission: "sales.forecasts", group: "sales" },
  { id: "pricing.agreements", route: "/pricing/agreements", permission: "pricing.agreements", group: "pricing" },
  { id: "pricing.channels", route: "/pricing/channels", permission: "sales.channels", group: "pricing" },
  { id: "pricing.rules", route: "/pricing/rules", permission: "pricing.rules", group: "pricing" },
  { id: "partners.credit", route: "/partners/credit", permission: "partners.credit_scoring", group: "partners" },
] as const;

const DEPTH_PERMISSIONS = new Set(CONSOLES.map((row) => row.permission));

describe("PHASE-060 W-188 the navigation registry (T-15 — the OA-04 ⌘K audit)", () => {
  it("R1: the registry shape — NAV_ITEMS 188 + NAV_GROUPS 16 (the source pins)", () => {
    expect(NAV_ITEMS).toHaveLength(188);
    expect(NAV_GROUPS).toHaveLength(16);
    // No duplicate ids, no orphan rows (every item's parentGroup exists).
    const ids = new Set(NAV_ITEMS.map((item) => item.id));
    expect(ids.size).toBe(NAV_ITEMS.length);
    const groupIds = new Set(NAV_GROUPS.map((group) => group.id));
    for (const item of NAV_ITEMS) {
      expect(groupIds.has(item.parentGroup), `${item.id} → group ${item.parentGroup}`).toBe(true);
    }
  });

  it("R2: the NINE consoles carry their exact route + the crm.depth gate + their permission key (the ⌘K source set)", () => {
    for (const expected of CONSOLES) {
      const row = NAV_ITEMS.find((item) => item.id === expected.id);
      expect(row, `NAV row ${expected.id}`).toBeDefined();
      expect(row!.route).toBe(expected.route);
      expect(row!.parentGroup).toBe(expected.group);
      expect(row!.featureKey).toBe("crm.depth");
      expect(row!.permission).toBe(expected.permission);
    }
  });

  it("R3: the resolved payload renders ALL NINE with the entitlement; the depth family vanishes without crm.depth (never a broken group)", () => {
    // The entitled + permissioned session: all nine render in their
    // groups (the palette's source payload carries them).
    const entitled = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["crm.depth", "partners.directory", "items.price_lists", "sales.dunning"]),
      permissions: new Set([...DEPTH_PERMISSIONS, "partners.view"]),
    });
    for (const expected of CONSOLES) {
      const group = entitled.groups.find((candidate) => candidate.id === expected.group);
      expect(group, `group ${expected.group}`).toBeDefined();
      const row = group!.items.find((item) => item.id === expected.id);
      expect(row, `resolved row ${expected.id}`).toBeDefined();
      expect(row!.route).toBe(expected.route);
    }
    // A session WITHOUT the crm.depth entitlement: the whole depth family
    // vanishes — but the groups that still carry non-depth rows render
    // them (never an empty group, never a half-broken shell).
    const unentitled = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["partners.directory", "items.price_lists"]),
      permissions: new Set([...DEPTH_PERMISSIONS, "partners.view"]),
    });
    const unentitledIds = new Set(
      unentitled.groups.flatMap((group) => group.items.map((item) => item.id)),
    );
    for (const expected of CONSOLES) {
      expect(unentitledIds.has(expected.id), `unentitled must NOT render ${expected.id}`).toBe(false);
    }
    // The partners group still renders its non-depth rows (directory).
    const partnersGroup = unentitled.groups.find((group) => group.id === "partners");
    expect(partnersGroup).toBeDefined();
    expect(partnersGroup!.items.map((item) => item.id)).toContain("partners.directory");
    // A group whose EVERY row rides the depth gate NEVER renders empty.
    const crmGroup = unentitled.groups.find((group) => group.id === "crm");
    expect(crmGroup).toBeUndefined();
  });

  it("R4: the customer portal rides OUTSIDE the staff registry (the W-186 own-shell law)", () => {
    expect(NAV_ITEMS.find((item) => item.route === "/portal")).toBeUndefined();
    expect(NAV_ITEMS.find((item) => item.id.startsWith("portal."))).toBeUndefined();
  });
});
