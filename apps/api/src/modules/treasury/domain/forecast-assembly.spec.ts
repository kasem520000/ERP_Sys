import { describe, expect, it } from "vitest";

import { assembleDailyBuckets, toBase, type ForecastFeedLine } from "./forecast-assembly";

/**
 * PHASE-053 (W-52 — the unit-first law) the forecast-assembly fold's
 * own proofs (D-11's pure half): the three feeds' merge, the bucket
 * arithmetic with the running position, and the horizon law — the
 * acceptance #8 forecast arms' fold-level laws (the seeded-fixture DB
 * proof lands at W-59's spec).
 */

function feed(
  bucketDate: string,
  sourceKind: ForecastFeedLine["sourceKind"],
  direction: ForecastFeedLine["direction"],
  amount: string,
  currencyCode = "SAR",
  exchangeRate = "1.00000000",
): ForecastFeedLine {
  return { bucketDate, sourceKind, direction, amount, currencyCode, exchangeRate };
}

describe("toBase (the exact conversion)", () => {
  it("converts at the line's own rate (never a fabricated conversion)", () => {
    expect(toBase({ amount: "100.0000", exchangeRate: "3.7600" })).toBe("376.0000");
  });
});

describe("assembleDailyBuckets (the merge + the bucket arithmetic)", () => {
  it("the three feeds merge into per-date buckets with the running position", () => {
    const { buckets, discarded } = assembleDailyBuckets(
      [
        feed("2026-12-01", "AR_AGING", "INFLOW", "100.0000"),
        feed("2026-12-01", "AP_AGING", "OUTFLOW", "40.0000"),
        feed("2026-12-02", "RECURRING", "OUTFLOW", "10.0000"),
        feed("2026-12-03", "BUDGET", "INFLOW", "25.0000"),
        feed("2026-12-03", "MANUAL", "OUTFLOW", "5.0000"),
      ],
      "2026-12-01",
      "2026-12-31",
      "1000.0000",
    );
    expect(discarded).toBe(0);
    expect(buckets).toEqual([
      { bucketDate: "2026-12-01", inflowBase: "100.0000", outflowBase: "40.0000", netBase: "60.0000", cumulativeBase: "1060.0000" },
      { bucketDate: "2026-12-02", inflowBase: "0.0000", outflowBase: "10.0000", netBase: "-10.0000", cumulativeBase: "1050.0000" },
      { bucketDate: "2026-12-03", inflowBase: "25.0000", outflowBase: "5.0000", netBase: "20.0000", cumulativeBase: "1070.0000" },
    ]);
  });

  it("the per-currency lines convert at their own rates before the bucket sum", () => {
    const { buckets } = assembleDailyBuckets(
      [
        feed("2026-12-01", "AR_AGING", "INFLOW", "100.0000", "USD", "3.7600"),
        feed("2026-12-01", "AR_AGING", "INFLOW", "200.0000", "SAR", "1.00000000"),
      ],
      "2026-12-01",
      "2026-12-01",
      "0.0000",
    );
    expect(buckets[0]?.inflowBase).toBe("576.0000");
    expect(buckets[0]?.cumulativeBase).toBe("576.0000");
  });

  it("THE HORIZON LAW: the lines outside [asOf, horizonEnd] are excluded with the honest count", () => {
    const { buckets, discarded } = assembleDailyBuckets(
      [
        feed("2026-11-30", "AR_AGING", "INFLOW", "100.0000"), // before the horizon
        feed("2026-12-01", "AR_AGING", "INFLOW", "50.0000"), // the as-of day itself: INCLUDED
        feed("2027-01-01", "AR_AGING", "INFLOW", "70.0000"), // after the horizon
      ],
      "2026-12-01",
      "2026-12-31",
      "0.0000",
    );
    expect(discarded).toBe(2);
    expect(buckets).toHaveLength(1);
    expect(buckets[0]?.bucketDate).toBe("2026-12-01");
  });

  it("an empty feed set yields no buckets (the opening stands)", () => {
    const { buckets, discarded } = assembleDailyBuckets([], "2026-12-01", "2026-12-31", "500.0000");
    expect(buckets).toEqual([]);
    expect(discarded).toBe(0);
  });
});
