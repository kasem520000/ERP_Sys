/**
 * PHASE-059 (W-163 — T-11, D-12) THE KB AUTHORING CONSOLE'S NAV ROW'S
 * registry tests (the support-console-nav-rows pattern verbatim — the
 * NAV_ITEMS contract is BINDING data; this pin keeps the console's
 * row exactly as the wave declared it, the W-159 precedent's own
 * dual-gate letter):
 *
 * - THE DECLARED ROW: platform.kb — the exact 0195-seeded permission
 *   key (platform.kb — platform_admin only, the 0060 law) AND the
 *   0195-seeded ENTITLEMENT key (platform.ops_console — matrix
 *   §3.35's documented entitlement/authorization divergence).
 * - THE ORDER SLOT after platform.support (the platform family's own
 *   tail, the W-163 support row's successor).
 * - BOTH LABEL SIDES present (real Arabic on the ar side — Arabic-first).
 */
import { describe, expect, it } from "vitest";

import { NAV_ITEMS } from "@erp/contracts";

function rowByRoute(route: string) {
  return NAV_ITEMS.find((item) => item.route === route);
}

describe("PHASE-059 W-163 — the KB authoring console's navigation row (NAV_ITEMS)", () => {
  it("(a) the declared row carries the exact id, route, feature key and permission", () => {
    expect(rowByRoute("/platform/kb")).toMatchObject({
      id: "platform.kb",
      parentGroup: "settings",
      featureKey: "platform.ops_console",
      permission: "platform.kb",
      route: "/platform/kb",
      archetype: "list-search",
      icon: "book-check",
      branchScoped: false,
    });
  });

  it("(b) the row orders after platform.support (the W-163 support row's successor slot)", () => {
    const support = NAV_ITEMS.find((item) => item.id === "platform.support");
    const kb = rowByRoute("/platform/kb");
    expect(support?.order).toBe(102);
    expect(kb?.order).toBe(103);
  });

  it("(c) both label sides present (real Arabic on the ar side — Arabic-first)", () => {
    const kb = rowByRoute("/platform/kb");
    expect(kb?.label.ar).toBe("تحرير قاعدة المعرفة");
    expect(kb?.label.en).toBe("KB authoring");
  });
});
