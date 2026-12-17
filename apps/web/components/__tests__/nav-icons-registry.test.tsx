import { describe, expect, it } from "vitest";

import { NAV_ITEMS } from "@erp/contracts";
import { ICON_REGISTRY } from "@erp/ui";

/**
 * PHASE-065 (W-279 — T-12 — dated 2026-12-18) · THE NAV-ICONS
 * REGISTRY-COVERAGE GUARD — the icon-name registry-review law made
 * STRUCTURAL (the standing pin-site class, closed forever here):
 * every NAV_ITEMS row's icon name must resolve in @erp/ui's
 * ICON_REGISTRY — an unregistered name renders `undefined` through the
 * sidebar's `<Icon name=…/>`, crashing the whole shell for every user
 * whose nav includes the row.
 *
 * THE CATCH THIS GUARD CLOSES (disclosed, repaired in the SAME
 * increment): the W-276 campaigns row declared `icon: "megaphone"` — a
 * name that was never added to the registry (the one-line registry
 * review entry law never ran at that window); the sidebar render would
 * have crashed on the campaigns row for every platform operator. The
 * entry is repaired in this wave's icons.tsx (megaphone +
 * message-square); THIS test pins the law so the class never recurs
 * (the W-189 pin-site lesson applied to the icon plane).
 */
describe("PHASE-065 W-279 — the nav icons registry-coverage guard", () => {
  it("every NAV_ITEMS icon name resolves in the ICON_REGISTRY (the sidebar never crashes on an unregistered glyph)", () => {
    const missing: string[] = [];
    for (const item of NAV_ITEMS) {
      if (!(item.icon in ICON_REGISTRY)) {
        missing.push(`${item.id} → ${item.icon}`);
      }
    }
    expect(missing, `unregistered nav icons: ${missing.join(", ")}`).toEqual([]);
  });

  it("the W-276 megaphone repair + this wave's message-square stand registered (the closed catch)", () => {
    expect("megaphone" in ICON_REGISTRY).toBe(true);
    expect("message-square" in ICON_REGISTRY).toBe(true);
  });
});
