import { describe, expect, it } from "vitest";

import { computeCrossingNotices, periodStartOf } from "../application/ai-usage-service";

/**
 * PHASE-064 (W-250 — T-03) — the usage plane's PURE arms (the unit
 * battery; the DB-bound teeth live in __db__/ai/ai-guardrails.db.spec):
 * the period axis + THE CROSSING-EDGE LAW (a notice fires when a call
 * crosses the spend into the threshold band or the cap — at most once
 * each per period by construction).
 */
describe("PHASE-064 T-03 — the usage plane's pure arms", () => {
  it("periodStartOf: the UTC month key (the cap's period axis)", () => {
    expect(periodStartOf(new Date("2026-12-16T23:59:59.999Z"))).toBe("2026-12-01");
    expect(periodStartOf(new Date("2027-01-01T00:00:00.000Z"))).toBe("2027-01-01");
    expect(periodStartOf(new Date("2027-11-30T12:00:00.000Z"))).toBe("2027-11-01");
  });

  it("THE CROSSING-EDGE LAW: the threshold edge fires exactly at the crossing call", () => {
    // cap 100, threshold 80% → the band edge at 80.
    const before = { spentBefore: 79.9, thisCost: 0.2, cap: 100, thresholdPct: 80 };
    expect(computeCrossingNotices(before)).toEqual({ crossedThreshold: true, crossedCap: false });
    const after = { spentBefore: 80.1, thisCost: 0.2, cap: 100, thresholdPct: 80 };
    expect(computeCrossingNotices(after)).toEqual({ crossedThreshold: false, crossedCap: false });
    // A spend already inside the band never re-fires (the at-most-once
    // law — the edge is the crossing moment only).
    const inside = { spentBefore: 85, thisCost: 5, cap: 100, thresholdPct: 80 };
    expect(computeCrossingNotices(inside)).toEqual({ crossedThreshold: false, crossedCap: false });
  });

  it("THE CROSSING-EDGE LAW: one call can cross BOTH edges (spent < threshold, after ≥ cap); a spend already past the threshold fires only the cap edge", () => {
    // 79 → 104: crosses the threshold edge (79 < 80, 104 ≥ 80) AND the
    // cap edge (79 < 100, 104 ≥ 100) in ONE call.
    const bothEdges = { spentBefore: 79, thisCost: 25, cap: 100, thresholdPct: 80 };
    expect(computeCrossingNotices(bothEdges)).toEqual({ crossedThreshold: true, crossedCap: true });
    // 90 → 105: the threshold was crossed in an EARLIER call — only the
    // cap edge fires now (the at-most-once-each law).
    const capOnly = { spentBefore: 90, thisCost: 15, cap: 100, thresholdPct: 80 };
    expect(computeCrossingNotices(capOnly)).toEqual({ crossedThreshold: false, crossedCap: true });
    const beyond = { spentBefore: 100, thisCost: 1, cap: 100, thresholdPct: 80 };
    expect(computeCrossingNotices(beyond)).toEqual({ crossedThreshold: false, crossedCap: false });
  });

  it("the zero-cap floor: a cap of zero fires NOTHING (the fail-closed cap is the pre-call gate's own refusal)", () => {
    expect(computeCrossingNotices({ spentBefore: 0, thisCost: 1, cap: 0, thresholdPct: 80 })).toEqual(
      { crossedThreshold: false, crossedCap: false },
    );
  });
});
