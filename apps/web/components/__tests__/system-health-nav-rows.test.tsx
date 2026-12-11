/**
 * PHASE-059 (W-164 — T-12, D-13) THE SYSTEM-HEALTH PANEL'S NAVIGATION
 * ROW'S registry tests (the kb-console-nav-rows pattern verbatim — the
 * NAV_ITEMS contract is BINDING data; this pin keeps the tenant plane's
 * row exactly as the wave declared it — the notifications.inbox
 * precedent's own no-gate letter):
 *
 * - THE DECLARED ROW: home.system-health — NO permission key and NO
 *   feature gate (the BR-039 derived-only law, matrix §3.35's own
 *   letter: «every tenant member reads their own aggregate; NO
 *   permission key, NO platform leak» — the SESSION_ROUTES class).
 * - THE ORDER SLOT after workflow.tasks (the home family's own tail).
 * - BOTH LABEL SIDES present (real Arabic on the ar side — Arabic-first).
 */
import { describe, expect, it } from "vitest";

import { NAV_ITEMS } from "@erp/contracts";

function rowByRoute(route: string) {
  return NAV_ITEMS.find((item) => item.route === route);
}

describe("PHASE-059 W-164 — the system-health panel's navigation row (NAV_ITEMS)", () => {
  it("(a) the declared row carries the exact id, route and NO gates (the derived-only law)", () => {
    const row = rowByRoute("/system-health");
    expect(row).toMatchObject({
      id: "home.system-health",
      parentGroup: "home",
      route: "/system-health",
      archetype: "dashboard",
      icon: "activity",
      branchScoped: false,
    });
    // THE NO-GATE LAW: no permission key, no feature key — every tenant
    // member reads their own aggregate (SESSION_ROUTES, matrix §3.35).
    expect(row).not.toHaveProperty("permission");
    expect(row).not.toHaveProperty("featureKey");
  });

  it("(b) the row orders after workflow.tasks (the home family's tail slot)", () => {
    const tasks = NAV_ITEMS.find((item) => item.id === "workflow.tasks");
    const health = rowByRoute("/system-health");
    expect(tasks?.order).toBe(40);
    expect(health?.order).toBe(45);
  });

  it("(c) both label sides present (real Arabic on the ar side — Arabic-first)", () => {
    const health = rowByRoute("/system-health");
    expect(health?.label.ar).toBe("حالة النظام");
    expect(health?.label.en).toBe("System health");
  });
});
