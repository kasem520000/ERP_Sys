import { describe, expect, it } from "vitest";

/**
 * PHASE-062 (W-224 — T-18): THE MAPS SERVICE'S LAWS (R-13 — the
 * v3.2 trio's second arm):
 *
 * - THE PROVIDER-PORT LAW: the tile configuration arrives from the
 *   deployment's environment ONLY — never a hard-coded third-party
 *   provider in the code; unset → { tileUrl: null } → the web map
 *   surface degrades to the list view honestly (the offline-safe
 *   fallback — never a fabricated external call).
 * - THE COMPOSITION READ'S CONTEXT FLOOR: the store's acts fail on
 *   the AMBIENT TENANT CONTEXT absence in a unit run (the store's
 *   own context error — the same proof shape as the sync-conflicts
 *   floor: the service accepted the shape and reached the store).
 */
import { mapsConfig, MapsService } from "../application/maps-service";

describe("PHASE-062 W-224 the maps provider port's disclosure", () => {
  it("unset MAP_TILE_URL → tileUrl: null (the honest degradation, never a fabricated provider)", () => {
    const config = mapsConfig();
    expect(config.tileUrl).toBeNull();
    expect(config.maxZoom).toBeGreaterThan(0);
    expect(config.maxZoom).toBeLessThanOrEqual(21);
  });

  it("the disclosure shape carries the template + the attribution + the ceiling as the deployment set them", () => {
    // The default env in the test container carries the unset shape;
    // the template's own law ({z}/{x}/{y}) is the WEB canvas's
    // interpolation contract (the mercator spec's own proof).
    expect(typeof mapsConfig().attribution).toBe("string");
    expect(Number.isInteger(mapsConfig().maxZoom)).toBe(true);
  });

  it("the route-points composition reaches the store's ambient-context floor (the service accepted the shape)", async () => {
    const service = new MapsService();
    await expect(service.routePoints("t-1")).rejects.toThrow(
      /ambient tenant scope|tenant context/i,
    );
  });
});
