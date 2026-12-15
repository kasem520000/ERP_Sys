import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-063 (W-236 — T-06, D-05): THE SEASONS FLAG'S FAIL-CLOSED OFF
 * FLOOR — the resolveSeasonsSurface read's own laws (the
 * resolveTafqeetSurface precedent class, tested at its seam):
 *
 * - GRANTED → true (the board + the pack cards render);
 * - the flag ABSENT → false (the W-230 closed catalog's tenant
 *   off-switch — an unflagged tenant gets NO seasonal surfaces);
 * - a FAILED entitlements read → false (the honest not-enabled state,
 *   never an error page — the api's own gates stay the enforcement
 *   either way).
 */
import { resolveSeasonsSurface, SEASONS_FEATURE_FLAG } from "../../lib/calendar-preference";
import { fetchApi } from "../../lib/server-api";
import type { DerivedEntitlements } from "../../lib/api-types";

vi.mock("../../lib/server-api", () => ({
  fetchApi: vi.fn(),
}));

const fetchApiMock = vi.mocked(fetchApi);

const ENTITLED: DerivedEntitlements = {
  featureKeys: ["localization.seasons", "budgeting.budgets"],
} as unknown as DerivedEntitlements;

const UNFLAGGED: DerivedEntitlements = {
  featureKeys: ["budgeting.budgets"],
} as unknown as DerivedEntitlements;

function ok(data: DerivedEntitlements) {
  return { ok: true, data, status: 200 } as Awaited<ReturnType<typeof fetchApi>>;
}

function fail() {
  return {
    ok: false,
    status: 503,
    error: { code: "UNAVAILABLE", message: "x" },
  } as Awaited<ReturnType<typeof fetchApi>>;
}

beforeEach(() => {
  fetchApiMock.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("PHASE-063 W-236 — the seasons flag surface resolution (the fail-closed OFF floor)", () => {
  it("the family's own closed-catalog key is the exact W-230 registration", () => {
    expect(SEASONS_FEATURE_FLAG).toBe("localization.seasons");
  });

  it("a flagged tenant resolves true (the board renders)", async () => {
    fetchApiMock.mockResolvedValue(ok(ENTITLED));
    await expect(resolveSeasonsSurface()).resolves.toBe(true);
    expect(fetchApiMock).toHaveBeenCalledWith("tenancy/entitlements");
  });

  it("an UNFLAGGED tenant resolves false (the tenant off-switch — NO seasonal surfaces)", async () => {
    fetchApiMock.mockResolvedValue(ok(UNFLAGGED));
    await expect(resolveSeasonsSurface()).resolves.toBe(false);
  });

  it("a FAILED entitlements read resolves false (the honest not-enabled state, never an error page)", async () => {
    fetchApiMock.mockResolvedValue(fail());
    await expect(resolveSeasonsSurface()).resolves.toBe(false);
  });
});
