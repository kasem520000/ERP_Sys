import { describe, expect, it } from "vitest";

import { computeVariance } from "../application/comparison-service";

/**
 * PHASE-057 (W-125 — T-10, CR-27) · the honest-variance unit laws (PP-25
 * — the pure-math seam, the W-124 forecast precedent):
 *
 * - DECIMAL-SAFE math through domain-core's Decimal (the ADR-0009 law —
 *   NO binary floating point: 0.3 − 0.1 is EXACTLY 0.2);
 * - the four-decimal wire scale (the kpi_snapshots numeric(20,4)
 *   convention);
 * - the honest nulls: a missing side value, a boolean (non-numeric)
 *   value, or a ZERO baseline percentage — never a fabricated zero,
 *   never a divide-by-zero.
 */
describe("PHASE-057 W-125 — the honest variance laws (computeVariance)", () => {
  it("decimal-safe: 0.3 − 0.1 is EXACTLY 0.2 at the four-decimal wire scale", () => {
    expect(computeVariance("0.1", "0.3")).toEqual({
      absVariance: "0.2000",
      pctVariance: "200.0000",
    });
    // The classic float trap — 0.1 + 0.2 in binary floating point gives
    // 0.30000000000000004; the decimal string stays exact.
    expect(computeVariance("0.1", "0.2").absVariance).toBe("0.1000");
  });

  it("the absolute variance: alternate − baseline, the sign follows the direction", () => {
    expect(computeVariance("1500.0000", "250.0000")).toEqual({
      absVariance: "-1250.0000",
      pctVariance: "-83.3333",
    });
    expect(computeVariance("250.0000", "1500.0000")).toEqual({
      absVariance: "1250.0000",
      pctVariance: "500.0000",
    });
  });

  it("the integer measures ride the same wire scale", () => {
    expect(computeVariance(3, 1)).toEqual({
      absVariance: "-2.0000",
      pctVariance: "-66.6667",
    });
  });

  it("THE HONEST NULLS: a zero baseline renders pct null — never a divide-by-zero; the absolute still computes", () => {
    expect(computeVariance("0", "300")).toEqual({
      absVariance: "300.0000",
      pctVariance: null,
    });
    expect(computeVariance("0.0000", "0.0000")).toEqual({
      absVariance: "0.0000",
      pctVariance: null,
    });
  });

  it("a missing side value renders both variances null — never a fabricated zero", () => {
    expect(computeVariance(null, "300")).toEqual({
      absVariance: null,
      pctVariance: null,
    });
    expect(computeVariance("300", null)).toEqual({
      absVariance: null,
      pctVariance: null,
    });
  });

  it("a non-numeric wire value (a text/boolean measure) renders the variance honestly null — the sides still render verbatim", () => {
    expect(computeVariance(true, false)).toEqual({
      absVariance: null,
      pctVariance: null,
    });
    expect(computeVariance("not-a-number", "300")).toEqual({
      absVariance: null,
      pctVariance: null,
    });
  });
});
