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
 * - R1 THE REGISTRY SHAPE: NAV_ITEMS 192 + NAV_GROUPS 17 — the pins the
 *   (PHASE-062 W-211: 191 → 192 — settings.branding, the white-label
 *   studio's own item)
 *   three nav-count test copies carry, asserted here at the source
 *   (PHASE-061 W-203 — T-13, dated 2026-12-13: the pins extended in the
 *   SAME increment — the SEVENTEENTH group `pos` + its THREE rows; the
 *   061 family's own arms at the file's tail, the W-188 shape).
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
  it("R1: the registry shape — NAV_ITEMS 191 + NAV_GROUPS 17 (the source pins)", () => {
    // PHASE-061 (W-203 — T-13, dated 2026-12-13): the pins extended in the
    // SAME increment — the SEVENTEENTH group `pos` (NAV_GROUPS 16 → 17) +
    // its THREE rows (NAV_ITEMS 188 → 191); the 061 arms live in their own
    // describe below (the W-188 precedent's shape — one audit per family).
    // PHASE-062 (W-218 — T-10, dated 2026-12-15): the pin extended in the
    // SAME increment — the print-studio console row (192 → 193, the
    // settings group; ux.print_studio + ux.print-templates.manage).
    // PHASE-062 (W-221 — T-13, dated 2026-12-14): the pin extended in the
    // SAME increment — the guidance family's TWO home rows (193 → 195:
    // home.whats-new + home.help — the session-plane reads, no key, no
    // flag — the 0228 least-privilege floor's own letter).
    // PHASE-063 (W-236 — T-06, dated 2026-12-15): the pin extended in the
    // SAME increment — the season packs board row (195 → 196:
    // localization.seasons — the localization family flag + the 0231-seeded
    // localization.seasons.manage key, group 8 accounting).
    // PHASE-063 (W-239 — T-09, dated 2026-12-15): the pin extended in the
    // SAME increment — the islamic finance board row (196 → 197:
    // localization.islamic-finance — the W-230 family flag with the 0231
    // underscore spelling + the authoring key, group 8 accounting).
    // PHASE-063 (W-242 — T-12, dated 2026-12-15): the pin extended in the
    // SAME increment — the Jordan e-invoicing gate board row (197 → 198:
    // localization.jofotara — the W-230 family flag + the country-pack
    // family's single 0231-seeded key localization.country-packs.manage,
    // group 10 tax, the ZATCA/ETA adjacency; the plan's NAV budget's third
    // of the +3 — the D-15 bind closes at 198).
    // PHASE-064 (W-252 — T-04, dated 2026-12-16): the pin extended in the
    // SAME increment — the AI family's EIGHTEENTH group `ai` (NAV_GROUPS
    // 17 → 18) + its FIRST row (NAV_ITEMS 198 → 199: ai.copilot — the AI
    // copilot board, the W-248-registered ai.copilot flag + the
    // 0234-seeded ai.copilot.use key, D-12's NAV budget's first of the +5).
    // PHASE-064 (W-254 — T-07, dated 2026-12-16): the pin re-anchored
    // 199 → 200 — the family's SECOND row ai.ocr (the supplier-invoice
    // OCR review queue; the pin-site sweep law honored in the SAME
    // increment as the nav row).
    // PHASE-064 (W-263 — T-15, dated 2026-12-18): the pin extended in
    // the SAME increment — the AI family's remaining THREE rows
    // (200 → 203: ai.suggestions + ai.settings + ai.audit — the shared
    // suggestions review board + the owner's settings control plane +
    // the audit trio; D-12's NAV budget's last three of the +5).
    // PHASE-065 (W-274 — T-07, dated 2026-12-18): the pin extended in the
    // SAME increment — the growth analytics console row (203 → 204:
    // platform.growth-analytics, the settings group — the FIRST
    // platform-plane report console; growth.analytics.view +
    // platform.ops_console, the 059 dual-gate precedent).
    // PHASE-065 (W-276 — T-09, dated 2026-12-18): the pin extended in the
    // SAME increment — the campaigns console row (204 → 205:
    // platform.growth-campaigns, the settings group; growth.campaigns.
    // manage + platform.ops_console).
    // PHASE-065 (W-277 — T-10, dated 2026-12-18): the pin extended in the
    // SAME increment — the trust content console row (205 → 206:
    // platform.trust, the settings group; platform.trust.manage +
    // platform.ops_console — the owner sign-off gate over the trust
    // center; this reader also repairs the W-274/W-276 pin-site sweep
    // MISS in the web family tests — the W-189 lag class, caught +
    // repaired + re-proven in THIS increment).
    // PHASE-065 (W-279 — T-12, dated 2026-12-18): the pin extended in the SAME
    // increment — the feedback moderation console row (206 → 207:
    // platform.feedback, the settings group; growth.feedback.moderate +
    // platform.ops_console — the D-12 budget's fifth landing).
    // PHASE-065 (W-281 — T-14, D-12 THE NAV BIND, dated 2026-12-18): the pin
    // extended in the SAME increment — the growth family's CLOSING pair
    // (207 → 209: platform.partners + platform.referrals, the settings
    // group; growth.partners.manage + growth.referrals.manage, both on
    // platform.ops_console — THE D-12 BUDGET'S CLOSURE).
    // PHASE-066 (W-297 — T-11, D-12, dated 2026-12-20): the pin extended in
    // the SAME increment — the IFRS compliance family (209 → 219: TEN rows
    // under the NINETEENTH group `ifrs` — the registers + the tests + the
    // disclosure pack + the ECL board; the D-12 bind's own count bound at
    // this wave's authoring, NAV_GROUPS 18 → 19).
    // PHASE-067 (W-313 — T-12, D-15, dated 2026-12-20): the pin extended in
    // the SAME increment — the ownership & structured-reporting family
    // (219 → 226: SEVEN rows under the TWENTIETH group `ownership` — the
    // combinations register + the SBP console + the DB-plan position + the
    // actuarial board + the hyperinflation runs + the NCI ownership + the
    // XBRL layer; the D-15 bind's own count bound at this wave's authoring,
    // NAV_GROUPS 19 → 20).
    // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): the pin extended in
    // the SAME increment — the accrual & recurring-commerce family
    // (226 → 233: SEVEN rows under the TWENTY-FIRST group `accrual` — the
    // allocation-schedule workspace + the deferred/prepaid balances +
    // the accrual templates & the close checklist + the recurring invoice
    // templates & runs + the customer standing orders + the subscriptions
    // & usage board + the contract balances/RPO; the D-12 bind's own
    // count bound at this wave's authoring, NAV_GROUPS 20 → 21).
    expect(NAV_ITEMS).toHaveLength(233);
    expect(NAV_GROUPS).toHaveLength(21);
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

/**
 * PHASE-061 (W-203 — T-13, dated 2026-12-13) ·
 * `navigation-registry.test` — THE OA-04 ⌘K REGISTRATION AUDIT, the pos
 * family's own arms (the W-188 precedent's shape — the command menu
 * rides the SERVER-RESOLVED registry; the sidebar + the palette consume
 * the ONE payload; the NAVIGATION_MODEL §2 registry-driven law):
 *
 * - P1 THE REGISTRY SHAPE (R1's own extension, re-asserted here at the
 *   family's source): NAV_ITEMS 191 + NAV_GROUPS 17, the `pos` group at
 *   the BINDING position 4 (after crm — the producer→consumer
 *   adjacency), no orphan rows.
 * - P2 THE THREE CONSOLES (the ⌘K source set): every row carries its
 *   exact route + the 0215-seeded `pos.retail_suite` feature key + its
 *   0215-seeded permission key (pos.loyalty / pos.gift_cards /
 *   pos.hardware) + its registry icon (the palette renders these
 *   verbatim).
 * - P3 THE RESOLVED PAYLOAD (OA-04's own letter): with the entitlement
 *   + the keys, resolveNavigation renders the THREE rows in their ONE
 *   group at the binding position; WITHOUT the pos.retail_suite
 *   entitlement the group vanishes ENTIRELY (the honest gate — never a
 *   half-empty shell); WITHOUT a permission key the row vanishes but
 *   its sisters stand (the per-key least-privilege floor).
 * - P4 THE CASHIER FAMILY STAYS OUTSIDE (audit §21 untouched — D-14's
 *   own letter): the counter/floor/reconciliation/terminals screens
 *   are NEVER NAV_ITEMS rows (they ride the retail template's L9
 *   groups + the shell's documented fallback) — asserted at the
 *   registry source, the W-188 R4 law's class.
 */
const POS_CONSOLES = [
  { id: "pos.loyalty", route: "/pos/loyalty", permission: "pos.loyalty", icon: "stamp" },
  { id: "pos.gift_cards", route: "/pos/gift-cards", permission: "pos.gift_cards", icon: "wallet-cards" },
  { id: "pos.hardware", route: "/pos/hardware", permission: "pos.hardware", icon: "printer" },
] as const;

const POS_PERMISSIONS = new Set(POS_CONSOLES.map((row) => row.permission));

describe("PHASE-061 W-203 the pos navigation group (T-13 — the OA-04 ⌘K audit, the four arms)", () => {
  it("P1: the family's registry shape — 192 items + 17 groups, `pos` at the BINDING position 4 after crm", () => {
    // PHASE-062 (W-218 — T-10, dated 2026-12-15): 192 → 193 — the print-
    // studio console row joins the settings group (the pos pins re-anchored
    // in the same increment — the pin-site law).
    // PHASE-062 (W-221 — T-13, dated 2026-12-14): 193 → 195 — the guidance
    // family's home rows (home.whats-new + home.help; the pos pins
    // re-anchored in the same increment — the pin-site law).
    // PHASE-063 (W-236 — T-06, dated 2026-12-15): 195 → 196 — the season
    // packs board row (localization.seasons, the accounting group — the
    // pos pins re-anchored in the same increment, the pin-site law).
    // PHASE-063 (W-239 — T-09, dated 2026-12-15): 196 → 197 — the islamic
    // finance board row (localization.islamic-finance, the accounting
    // group — the pos pins re-anchored in the same increment, the
    // pin-site law).
    // PHASE-063 (W-242 — T-12, dated 2026-12-15): 197 → 198 — the Jordan
    // e-invoicing gate board row (localization.jofotara, the tax group —
    // the pos pins re-anchored in the same increment, the pin-site law).
    // PHASE-064 (W-252 — T-04, dated 2026-12-16): 198 → 199 + 17 → 18 — the
    // AI family's EIGHTEENTH group `ai` (inserted LAST, after pricing) +
    // its first row ai.copilot (the pos pins re-anchored in the same
    // increment, the pin-site law).
    // PHASE-064 (W-254 — T-07, dated 2026-12-16): re-anchored 199 → 200
    // (the family's second row ai.ocr — the same-increment pin-site law).
    // PHASE-064 (W-263 — T-15, dated 2026-12-18): re-anchored 200 → 203
    // (the family's remaining THREE rows — ai.suggestions + ai.settings
    // + ai.audit — the same-increment pin-site law).
    // PHASE-065 (W-274 — T-07, dated 2026-12-18): extended 203 → 204 — the
    // growth analytics console row (platform.growth-analytics).
    // PHASE-065 (W-276 — T-09, dated 2026-12-18): extended 204 → 205 — the
    // campaigns console row (platform.growth-campaigns).
    // PHASE-065 (W-277 — T-10, dated 2026-12-18): extended 205 → 206 — the
    // trust content console row (platform.trust; the W-274/W-276 rows'
    // pin-site sweep miss in the web family tests repaired in the SAME
    // increment — the W-189 lag class).
    // PHASE-065 (W-279 — T-12, dated 2026-12-18): extended 206 → 207 — the
    // feedback moderation console row (platform.feedback).
    // PHASE-065 (W-281 — T-14, D-12 THE NAV BIND, dated 2026-12-18): extended
    // 207 → 209 — the growth family's closing pair (platform.partners +
    // platform.referrals — THE D-12 BUDGET'S CLOSURE; NAV_GROUPS 18
    // UNCHANGED, both rows ride the settings group).
    // PHASE-066 (W-297 — T-11, D-12, dated 2026-12-20): extended 209 → 219 —
    // the IFRS compliance family's TEN rows under the NINETEENTH group
    // `ifrs` (inserted after tax, before reports — the producer → consumer
    // adjacency; the D-12 bind's own count bound at this wave's authoring,
    // NAV_GROUPS 18 → 19).
    // PHASE-067 (W-313 — T-12, D-15, dated 2026-12-20): extended 219 → 226 —
    // the ownership & structured-reporting family's SEVEN rows under the
    // TWENTIETH group `ownership` (inserted after ifrs, before reports — the
    // same producer → consumer adjacency: the family reads what the
    // measurement family posts and feeds what the reports render; the D-15
    // bind's own count bound at this wave's authoring, NAV_GROUPS 19 → 20).
    // PHASE-068 (W-330 — T-12, D-12, dated 2026-12-21): extended 226 → 233 —
    // the accrual & recurring-commerce family's SEVEN rows under the
    // TWENTY-FIRST group `accrual` (inserted after ownership, before
    // reports — the same producer → consumer adjacency: the family reads
    // what the W-320…W-328 engines post and feeds what the reports render;
    // the D-12 bind's own count bound at this wave's authoring,
    // NAV_GROUPS 20 → 21).
    expect(NAV_ITEMS).toHaveLength(233);
    expect(NAV_GROUPS).toHaveLength(21);
    expect(NAV_GROUPS.map((group) => group.id)).toEqual([
      "home",
      "sales",
      "crm",
      "pos",
      "purchasing",
      "inventory",
      "manufacturing",
      "accounting",
      "treasury",
      "tax",
      "ifrs",
      "ownership",
      "accrual",
      "reports",
      "analytics",
      "governance",
      "partners",
      "settings",
      "hr",
      "pricing",
      "ai",
    ]);
    // No orphan rows for the new group (R1's own law at the family).
    const posRows = NAV_ITEMS.filter((item) => item.parentGroup === "pos");
    expect(posRows.map((row) => row.id)).toEqual(POS_CONSOLES.map((row) => row.id));
  });

  it("P2: the THREE consoles carry their exact route + the pos.retail_suite gate + their 0215-seeded key + the registry icon (the ⌘K source set)", () => {
    for (const expected of POS_CONSOLES) {
      const row = NAV_ITEMS.find((item) => item.id === expected.id);
      expect(row, `NAV row ${expected.id}`).toBeDefined();
      expect(row!.route).toBe(expected.route);
      expect(row!.parentGroup).toBe("pos");
      expect(row!.featureKey).toBe("pos.retail_suite");
      expect(row!.permission).toBe(expected.permission);
      expect(row!.icon).toBe(expected.icon);
    }
  });

  it("P3: the resolved payload renders the THREE with the entitlement; the group vanishes without pos.retail_suite; the per-key floor drops its own row only", () => {
    // The entitled + permissioned session: all three render in their ONE
    // group (the palette's source payload; the binding group ORDER is
    // P1's own arm — the resolver preserves NAV_GROUPS order by
    // construction, the standing resolver law).
    const entitled = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["pos.retail_suite", "platform.registration"]),
      permissions: new Set([...POS_PERMISSIONS, "reporting.reports.run"]),
    });
    const posGroup = entitled.groups.find((group) => group.id === "pos");
    expect(posGroup).toBeDefined();
    expect(posGroup!.items.map((item) => item.id)).toEqual(POS_CONSOLES.map((row) => row.id));
    // A session WITHOUT the pos.retail_suite entitlement: the group
    // vanishes ENTIRELY (never an empty group, never half a shell) —
    // the honest STARTER floor (the flag is BUSINESS+ENTERPRISE only).
    const unentitled = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["platform.registration"]),
      permissions: new Set([...POS_PERMISSIONS, "reporting.reports.run"]),
    });
    expect(unentitled.groups.find((group) => group.id === "pos")).toBeUndefined();
    // A session WITH the entitlement but WITHOUT the pos.gift_cards
    // permission key: the gift-card row vanishes, its two sisters stand
    // (the per-key least-privilege floor — the accountant class).
    const partial = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["pos.retail_suite", "platform.registration"]),
      permissions: new Set(["pos.loyalty", "pos.hardware"]),
    });
    const partialGroup = partial.groups.find((group) => group.id === "pos");
    expect(partialGroup).toBeDefined();
    expect(partialGroup!.items.map((item) => item.id)).toEqual(["pos.loyalty", "pos.hardware"]);
  });

  it("P4: the cashier family stays OUTSIDE the staff registry (audit §21 — the counter/floor/reconciliation/terminals screens are never NAV_ITEMS rows)", () => {
    for (const id of ["pos.counter", "pos.floor", "pos.reconciliation", "pos.terminals"] as const) {
      expect(NAV_ITEMS.find((item) => item.id === id), `${id} must not be a registry row`).toBeUndefined();
    }
  });
});

/**
 * PHASE-063 (W-236 — T-06, D-15): THE SEASON PACKS ROW — the seasonal
 * register's own NAV row (the plan's NAV budget's first of the +3):
 *
 * - THE DECLARED ROW: localization.seasons — the exact W-230
 *   closed-catalog family flag (localization.seasons, BUSINESS+
 *   ENTERPRISE) + the family's single 0231-seeded management key
 *   (localization.seasons.manage — the sales.rebates one-key
 *   precedent), group 8 accounting (the budgets adjacency).
 * - THE VANISHING LAW: an unflagged tenant NEVER sees the row (the
 *   closed catalog's own tenant off-switch); a flagged tenant
 *   without the management key sees NEITHER the row NOR the board
 *   (the key is the family's single viewer-and-actor floor).
 */
describe("PHASE-063 W-236 the season packs navigation row (T-06 — the NAV budget's first of the +3)", () => {
  it("S1: the declared row carries its exact route + the family flag + the single management key + the accounting group", () => {
    const row = NAV_ITEMS.find((item) => item.id === "localization.seasons");
    expect(row).toBeDefined();
    expect(row!.route).toBe("/accounting/season-packs");
    expect(row!.parentGroup).toBe("accounting");
    expect(row!.featureKey).toBe("localization.seasons");
    expect(row!.permission).toBe("localization.seasons.manage");
    expect(row!.label).toEqual({ ar: "المواسم", en: "Season packs" });
  });

  it("S2: the vanishing law — an unflagged tenant never sees the row; an unpermissioned session on a flagged tenant sees neither", () => {
    // The flagged + permissioned session: the row renders in the
    // accounting group (the budgets adjacency, order 81 — after
    // accounting.budgets at 80).
    const entitled = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["localization.seasons", "budgeting.budgets"]),
      permissions: new Set(["localization.seasons.manage", "budgeting.budgets.view"]),
    });
    const accounting = entitled.groups.find((group) => group.id === "accounting");
    expect(accounting).toBeDefined();
    const ids = accounting!.items.map((item) => item.id);
    expect(ids).toContain("localization.seasons");
    expect(ids.indexOf("localization.seasons")).toBeGreaterThan(ids.indexOf("accounting.budgets"));
    // A session WITHOUT the localization.seasons entitlement: the row
    // vanishes (the closed catalog's tenant off-switch) while the
    // budgets row still stands (never a half-broken group).
    const unflagged = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["budgeting.budgets"]),
      permissions: new Set(["localization.seasons.manage", "budgeting.budgets.view"]),
    });
    const unflaggedIds = new Set(
      unflagged.groups.flatMap((group) => group.items.map((item) => item.id)),
    );
    expect(unflaggedIds.has("localization.seasons")).toBe(false);
    expect(unflaggedIds.has("accounting.budgets")).toBe(true);
    // A flagged session WITHOUT the management key: the row vanishes
    // too (the family's single key is the row's own viewer floor).
    const unpermissioned = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["localization.seasons", "budgeting.budgets"]),
      permissions: new Set(["budgeting.budgets.view"]),
    });
    const unpermissionedIds = new Set(
      unpermissioned.groups.flatMap((group) => group.items.map((item) => item.id)),
    );
    expect(unpermissionedIds.has("localization.seasons")).toBe(false);
  });
});

/**
 * PHASE-063 (W-242 — T-12, D-15): THE JOFOTARA ROW — the Jordan
 * e-invoicing family's own NAV row (the plan's NAV budget's third of
 * the +3 — the D-15 bind closes at 198):
 *
 * - THE DECLARED ROW: localization.jofotara — the exact W-230
 *   closed-catalog family flag (stub-gated, BUSINESS+ENTERPRISE) + the
 *   country-pack family's single 0231-seeded management key
 *   (localization.country-packs.manage — the §12 module-register reuse:
 *   consumed never re-registered, NO new key), group 10 tax (the ZATCA
 *   Phase-2 + Egypt ETA adjacency — the gated e-invoicing rails).
 * - THE VANISHING LAW: an unflagged tenant NEVER sees the row (the
 *   closed catalog's own tenant off-switch); a flagged tenant without
 *   the family key sees NEITHER the row NOR the board.
 */
describe("PHASE-063 W-242 the jofotara navigation row (T-12 — the NAV budget's third of the +3)", () => {
  it("J1: the declared row carries its exact route + the family flag + the country-pack family key + the tax group", () => {
    const row = NAV_ITEMS.find((item) => item.id === "localization.jofotara");
    expect(row).toBeDefined();
    expect(row!.route).toBe("/tax/jofotara");
    expect(row!.parentGroup).toBe("tax");
    expect(row!.featureKey).toBe("localization.jofotara");
    expect(row!.permission).toBe("localization.country-packs.manage");
    expect(row!.label).toEqual({ ar: "فوترة الأردن — JoFotara", en: "Jordan e-invoicing (JoFotara)" });
  });

  it("J2: the vanishing law — an unflagged tenant never sees the row; an unpermissioned session on a flagged tenant sees neither", () => {
    // The flagged + permissioned session: the row renders in the tax
    // group (the ZATCA/ETA adjacency, order 110 — after tax.eta at 100).
    const entitled = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["localization.jofotara", "tax.zatca_phase2"]),
      permissions: new Set(["localization.country-packs.manage", "tax.zatca.submit"]),
    });
    const tax = entitled.groups.find((group) => group.id === "tax");
    expect(tax).toBeDefined();
    const ids = tax!.items.map((item) => item.id);
    expect(ids).toContain("localization.jofotara");
    expect(ids.indexOf("localization.jofotara")).toBeGreaterThan(ids.indexOf("tax.eta"));
    // A session WITHOUT the localization.jofotara entitlement: the row
    // vanishes (the closed catalog's tenant off-switch) while the ZATCA
    // row still stands (never a half-broken group).
    const unflagged = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["tax.zatca_phase2"]),
      permissions: new Set(["localization.country-packs.manage", "tax.zatca.submit"]),
    });
    const unflaggedIds = new Set(
      unflagged.groups.flatMap((group) => group.items.map((item) => item.id)),
    );
    expect(unflaggedIds.has("localization.jofotara")).toBe(false);
    expect(unflaggedIds.has("tax.zatca")).toBe(true);
    // A flagged session WITHOUT the family key: the row vanishes too
    // (the family's single key is the row's own viewer floor).
    const unpermissioned = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["localization.jofotara", "tax.zatca_phase2"]),
      permissions: new Set(["tax.zatca.submit"]),
    });
    const unpermissionedIds = new Set(
      unpermissioned.groups.flatMap((group) => group.items.map((item) => item.id)),
    );
    expect(unpermissionedIds.has("localization.jofotara")).toBe(false);
    expect(unpermissionedIds.has("tax.zatca")).toBe(true);
  });
});

/**
 * PHASE-063 (W-239 — T-09, D-15): THE ISLAMIC FINANCE ROW — the
 * murabaha/tawarruq family's own NAV row (the plan's NAV budget's
 * second of the +3):
 *
 * - THE DECLARED ROW: localization.islamic-finance — the exact W-230
 *   closed-catalog family flag `localization.islamic_finance` (the
 *   0231 underscore spelling, BUSINESS+ENTERPRISE) + the family's
 *   AUTHORING key `localization.islamic-finance.manage` (the register
 *   read's own floor — the TWO financial acts ride the SoD poster key
 *   at the api's RequirePermissions, never a nav row), group 8
 *   accounting (the budgets/seasons adjacency).
 * - THE VANISHING LAW: an unflagged tenant NEVER sees the row (the
 *   closed catalog's own tenant off-switch); a flagged tenant without
 *   the authoring key sees NEITHER the row NOR the board.
 */
describe("PHASE-063 W-239 the islamic finance navigation row (T-09 — the NAV budget's second of the +3)", () => {
  it("IF1: the declared row carries its exact route + the family flag + the authoring key + the accounting group", () => {
    const row = NAV_ITEMS.find((item) => item.id === "localization.islamic-finance");
    expect(row).toBeDefined();
    expect(row!.route).toBe("/accounting/islamic-finance");
    expect(row!.parentGroup).toBe("accounting");
    expect(row!.featureKey).toBe("localization.islamic_finance");
    expect(row!.permission).toBe("localization.islamic-finance.manage");
    expect(row!.label).toEqual({ ar: "التمويل الإسلامي", en: "Islamic finance" });
  });

  it("IF2: the vanishing law — an unflagged tenant never sees the row; an unpermissioned session on a flagged tenant sees neither", () => {
    // The flagged + permissioned session: the row renders in the
    // accounting group (the budgets/seasons adjacency, order 82 —
    // after localization.seasons at 81).
    const entitled = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["localization.islamic_finance", "localization.seasons", "budgeting.budgets"]),
      permissions: new Set([
        "localization.islamic-finance.manage",
        "localization.seasons.manage",
        "budgeting.budgets.view",
      ]),
    });
    const accounting = entitled.groups.find((group) => group.id === "accounting");
    expect(accounting).toBeDefined();
    const ids = accounting!.items.map((item) => item.id);
    expect(ids).toContain("localization.islamic-finance");
    expect(ids.indexOf("localization.islamic-finance")).toBeGreaterThan(
      ids.indexOf("localization.seasons"),
    );
    // A session WITHOUT the localization.islamic_finance entitlement:
    // the row vanishes (the closed catalog's tenant off-switch) while
    // the seasons row still stands (never a half-broken group).
    const unflagged = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["localization.seasons", "budgeting.budgets"]),
      permissions: new Set([
        "localization.islamic-finance.manage",
        "localization.seasons.manage",
        "budgeting.budgets.view",
      ]),
    });
    const unflaggedIds = new Set(
      unflagged.groups.flatMap((group) => group.items.map((item) => item.id)),
    );
    expect(unflaggedIds.has("localization.islamic-finance")).toBe(false);
    expect(unflaggedIds.has("localization.seasons")).toBe(true);
    // A flagged session WITHOUT the authoring key: the row vanishes
    // too (the family's authoring key is the row's own viewer floor).
    const unpermissioned = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["localization.islamic_finance", "budgeting.budgets"]),
      permissions: new Set(["budgeting.budgets.view"]),
    });
    const unpermissionedIds = new Set(
      unpermissioned.groups.flatMap((group) => group.items.map((item) => item.id)),
    );
    expect(unpermissionedIds.has("localization.islamic-finance")).toBe(false);
  });
});

/**
 * PHASE-064 (W-263 — T-15, dated 2026-12-18) ·
 * `navigation-registry.test` — THE AI FAMILY'S REMAINING THREE ROWS (the
 * W-252/W-254 copilot + ocr rows' own pins live in the web battery's
 * ai-copilot-nav-rows/ai-ocr-nav-rows; these are the trio this wave
 * lands, pinned here at the registry source — the family-arm shape the
 * 061 pos precedent set):
 *
 * - A1 THE DECLARED ROWS: the exact id/route/permission triples —
 *   ai.suggestions (featureKey ai.suggest + ai.suggestions.review),
 *   ai.settings (NO featureKey + ai.settings.manage — the owner's
 *   control plane, the W-250 controller's own disclosed reading),
 *   ai.audit (NO featureKey + ai.audit.view — the one-key law).
 * - A2 THE GROUP MEMBERSHIP + ORDER: the EIGHTEENTH group carries all
 *   FIVE family rows in the binding order 10–50.
 * - A3 THE RESOLVED PAYLOAD: with the entitlement + the keys the trio
 *   renders; without the ai.suggest entitlement the suggestions row
 *   vanishes while its two unflagged sisters stand (the settings +
 *   audit rows ride their OWN permission keys only — an unentitled
 *   tenant configures but never uses, INV-045's three floors).
 */
describe("PHASE-064 W-263 the AI family's remaining three rows (T-15 — the registry arms)", () => {
  it("A1: the declared rows carry their exact routes + gates (the suggestions flag rides its row only; the settings + audit rows ride their own keys)", () => {
    const suggestions = NAV_ITEMS.find((item) => item.id === "ai.suggestions");
    expect(suggestions, "the ai.suggestions registry row exists").toBeDefined();
    expect(suggestions).toMatchObject({
      id: "ai.suggestions",
      parentGroup: "ai",
      route: "/ai/suggestions",
      featureKey: "ai.suggest",
      permission: "ai.suggestions.review",
      branchScoped: false,
      archetype: "list-search",
    });
    expect(suggestions!.label.ar).toBe("مراجعة الاقتراحات");
    expect(suggestions!.label.en).toBe("Suggestions review");

    const settings = NAV_ITEMS.find((item) => item.id === "ai.settings");
    expect(settings, "the ai.settings registry row exists").toBeDefined();
    expect(settings).toMatchObject({
      id: "ai.settings",
      parentGroup: "ai",
      route: "/ai/settings",
      permission: "ai.settings.manage",
      branchScoped: false,
      archetype: "create-edit",
    });
    // The owner's control plane carries NO family flag (the W-250 law).
    expect(settings!.featureKey).toBeUndefined();
    expect(settings!.label.ar).toBe("إعدادات الذكاء الاصطناعي");
    expect(settings!.label.en).toBe("AI settings");

    const audit = NAV_ITEMS.find((item) => item.id === "ai.audit");
    expect(audit, "the ai.audit registry row exists").toBeDefined();
    expect(audit).toMatchObject({
      id: "ai.audit",
      parentGroup: "ai",
      route: "/ai/audit",
      permission: "ai.audit.view",
      branchScoped: false,
      archetype: "list-search",
    });
    expect(audit!.featureKey).toBeUndefined();
    expect(audit!.label.ar).toBe("تدقيق الذكاء الاصطناعي");
    expect(audit!.label.en).toBe("AI audit");
  });

  it("A2: the EIGHTEENTH group carries ALL FIVE family rows in the binding order (the copilot 10 → the audit 50)", () => {
    const familyRows = NAV_ITEMS.filter((item) => item.parentGroup === "ai");
    expect(familyRows.map((row) => row.id)).toEqual([
      "ai.copilot",
      "ai.ocr",
      "ai.suggestions",
      "ai.settings",
      "ai.audit",
    ]);
    const orders = familyRows.map((row) => row.order);
    expect(orders).toEqual([10, 20, 30, 40, 50]);
  });

  it("A3: the resolved payload — without the ai.suggest entitlement the suggestions row vanishes while its two unflagged sisters stand (the owner's control plane + the audit read stay)", () => {
    const entitled = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["ai.suggest", "ai.copilot"]),
      permissions: new Set([
        "ai.copilot.use",
        "ai.suggestions.review",
        "ai.settings.manage",
        "ai.audit.view",
      ]),
    });
    const aiGroup = entitled.groups.find((group) => group.id === "ai");
    expect(aiGroup).toBeDefined();
    expect(aiGroup!.items.map((item) => item.id)).toEqual([
      "ai.copilot",
      "ai.suggestions",
      "ai.settings",
      "ai.audit",
    ]);
    // The unentitled session: the suggestions row vanishes (the closed
    // catalog's tenant off-switch) while the settings + audit rows
    // stand (their own permission keys only — INV-045's three floors).
    const unentitled = resolveNavigation(NAV_ITEMS, {
      featureKeys: new Set(["ai.copilot"]),
      permissions: new Set([
        "ai.copilot.use",
        "ai.suggestions.review",
        "ai.settings.manage",
        "ai.audit.view",
      ]),
    });
    const unentitledGroup = unentitled.groups.find((group) => group.id === "ai");
    expect(unentitledGroup!.items.map((item) => item.id)).toEqual([
      "ai.copilot",
      "ai.settings",
      "ai.audit",
    ]);
  });
});
