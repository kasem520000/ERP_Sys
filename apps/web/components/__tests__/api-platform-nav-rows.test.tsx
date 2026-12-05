/**
 * PHASE-055 (W-91 — T-11, D-15) THE PUBLIC API PLATFORM'S NAVIGATION ROWS'
 * registry tests (the workflow-nav-rows pattern: the NAV_ITEMS contract is
 * BINDING data — the sidebar, the command menu (⌘K) and the mobile tabs
 * all consume it; these pins keep the platform's rows exactly as the wave
 * declared them, D-15's own letter):
 *
 * - THE DECLARED +2: settings.api_keys · settings.webhooks — the exact
 *   0158-seeded feature keys (D-04's four-flag family: platform.api.keys
 *   / platform.api.webhooks) and the exact matrix permission keys (the
 *   W-84 namespace law: the keys ship as api.* — api.keys.manage /
 *   api.webhooks.manage).
 * - THE ORDER SLOT after settings.workflows (the plan's own letter: the
 *   two rows order after the workflow plane's settings row — 128/129).
 * - BOTH LABEL SIDES present (real Arabic on the ar side — Arabic-first).
 */
import { describe, expect, it } from "vitest";

import { NAV_ITEMS } from "@erp/contracts";

function rowByRoute(route: string) {
  return NAV_ITEMS.find((item) => item.route === route);
}

describe("PHASE-055 W-91 — the public API platform's navigation rows (NAV_ITEMS)", () => {
  it("(a) the declared +2 carry the exact ids, routes, feature keys and permissions", () => {
    expect(rowByRoute("/settings/api-keys")).toMatchObject({
      id: "settings.api_keys",
      parentGroup: "settings",
      featureKey: "platform.api.keys",
      permission: "api.keys.manage",
      route: "/settings/api-keys",
      archetype: "settings",
      icon: "lock",
    });
    expect(rowByRoute("/settings/webhooks")).toMatchObject({
      id: "settings.webhooks",
      parentGroup: "settings",
      featureKey: "platform.api.webhooks",
      permission: "api.webhooks.manage",
      route: "/settings/webhooks",
      archetype: "settings",
      icon: "send",
    });
  });

  it("(b) the two rows order after settings.workflows (the plan's own letter — the 128/129 slots)", () => {
    const workflows = NAV_ITEMS.find((item) => item.id === "settings.workflows");
    const apiKeys = rowByRoute("/settings/api-keys");
    const webhooks = rowByRoute("/settings/webhooks");
    expect(workflows?.order).toBe(127);
    expect(apiKeys?.order).toBe(128);
    expect(webhooks?.order).toBe(129);
  });

  it("(c) both label sides present (real Arabic on the ar side — Arabic-first)", () => {
    const apiKeys = rowByRoute("/settings/api-keys");
    expect(apiKeys?.label.ar).toBe("مفاتيح الـ API");
    expect(apiKeys?.label.en).toBe("API keys");
    const webhooks = rowByRoute("/settings/webhooks");
    expect(webhooks?.label.ar).toBe("الويب هوكس");
    expect(webhooks?.label.en).toBe("Webhooks");
  });

  it("(d) the branchScoped floor holds (settings-plane rows are never branch-scoped)", () => {
    expect(rowByRoute("/settings/api-keys")?.branchScoped).toBe(false);
    expect(rowByRoute("/settings/webhooks")?.branchScoped).toBe(false);
  });
});
