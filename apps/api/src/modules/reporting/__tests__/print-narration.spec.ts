import { describe, expect, it } from "vitest";

import { tafqeetMoney } from "../../localization/domain/tafqeet";
import { reportBottomLineTafqeet } from "../application/print-narration";

/**
 * PHASE-063 (W-235 — T-05, DF-03): THE REPORT PRINT'S TAFQEET
 * COMPOSITION — the a4-report print plane's bottom-line selection (the
 * plan's own reports surface): the LAST check-kind total narrated in
 * the run's base currency; flag-gated (the tenant off-switch); a
 * report with NO check total fabricates NO line; the typed narrator
 * refusals degrade to the absent line (never a broken report print).
 */
describe("PHASE-063 W-235 — the report print's bottom-line narration", () => {
  const trialBalanceTotals = [
    { amount: "11880.0000", kind: "sum" },
    { amount: "0.0000", kind: "check" },
  ];

  it("narrates the LAST check-kind total in the run's base currency (the platform's own words)", () => {
    const line = reportBottomLineTafqeet({
      totals: trialBalanceTotals,
      baseCurrency: "SAR",
      tafqeetEntitled: true,
    });
    expect(line).not.toBeUndefined();
    expect(line!.words).toBe(tafqeetMoney("0.0000", "SAR").words);
    expect(line!.words).toBe("صفر ريال");
    expect(line!.pendingReview).toBe(true);
  });

  it("picks the LAST check total when several ride the envelope", () => {
    const line = reportBottomLineTafqeet({
      totals: [
        { amount: "100.0000", kind: "sum" },
        { amount: "1234.5600", kind: "check" },
        { amount: "250.0000", kind: "check" },
      ],
      baseCurrency: "SAR",
      tafqeetEntitled: true,
    });
    expect(line!.words).toBe(tafqeetMoney("250.0000", "SAR").words);
    expect(line!.words).toBe("مائتان وخمسون ريالاً");
  });

  it("renders NO line for a report without a check total (never a fabricated bottom line)", () => {
    expect(
      reportBottomLineTafqeet({
        totals: [{ amount: "11880.0000", kind: "sum" }],
        baseCurrency: "SAR",
        tafqeetEntitled: true,
      }),
    ).toBeUndefined();
    expect(
      reportBottomLineTafqeet({ totals: [], baseCurrency: "SAR", tafqeetEntitled: true }),
    ).toBeUndefined();
  });

  it("keeps the narration OFF for an unflagged tenant (the off-switch)", () => {
    expect(
      reportBottomLineTafqeet({
        totals: trialBalanceTotals,
        baseCurrency: "SAR",
        tafqeetEntitled: false,
      }),
    ).toBeUndefined();
  });

  it("degrades honestly on a typed narrator refusal — the absent line, never a broken print", () => {
    // An unmapped base currency (outside the shipped nine-code map).
    expect(
      reportBottomLineTafqeet({
        totals: trialBalanceTotals,
        baseCurrency: "USD",
        tafqeetEntitled: true,
      }),
    ).toBeUndefined();
    // A real sub-minor precision digit on the 2-dp grid.
    expect(
      reportBottomLineTafqeet({
        totals: [{ amount: "1234.567", kind: "check" }],
        baseCurrency: "SAR",
        tafqeetEntitled: true,
      }),
    ).toBeUndefined();
  });
});
