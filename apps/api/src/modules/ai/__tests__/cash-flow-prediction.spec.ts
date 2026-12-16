import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  THIN_HISTORY_FLOOR,
  delayPercentiles,
  isoWeekStart,
  nearestRankPercentile,
  predictCashFlow,
} from "../domain/cash-flow-prediction";
import { CashFlowPredictionService } from "../application/cash-flow-prediction-service";

/**
 * PHASE-064 (W-259 — T-11) · `cash-flow-prediction.spec` — THE
 * CASH-FLOW PREDICTION over the pure kernel + the faked feeds (the
 * unit law: no DB, no Nest container):
 *
 * - (i) THE NEAREST-RANK PERCENTILE: deterministic, no interpolation
 *   (rank = ceil(p × n), 1-indexed); the empty set → 0; the early
 *   (negative) delays ride verbatim.
 * - (ii) THE ISO WEEK KEY: Monday-start on both edges (a Sunday
 *   belongs to the PRECEDING Monday; a Monday is its own key).
 * - (iii) THE SCENARIO MAPPING: the optimistic = AR P25 (earliest
 *   inflow) + AP P75 (latest outflow); the median = P50/P50; the
 *   conservative = AR P75 + AP P25 — the three-scenario set IS the
 *   explicit confidence range.
 * - (iv) THE PROJECTION: an open item settles at due + delay (the
 *   undated item rides the due-NOW fallback UNshifted — a delay never
 *   applies to a date the item does not carry); an item projected
 *   outside the horizon is EXCLUDED (counted, never a forced bucket);
 *   the recurring legs bucket at their OWN dates verbatim in every
 *   scenario; the weeks walk Monday-start with the Decimal-exact 4dp
 *   sums.
 * - (v) THE THIN HISTORY: < 5 samples → the side's percentiles stay
 *   unapplied (the due-date-only projection) with the honest flag.
 * - (vi) THE SERVICE over the faked feeds: the settlement samples +
 *   the open items + the recurring legs + the base currency compose
 *   the prediction; ADVISORY ONLY (the shape carries the marker; the
 *   caller never writes).
 */

vi.mock("../../../infra/settings/setting-reader", () => ({
  ownTenantBaseCurrency: vi.fn(async () => "SAR"),
}));
vi.mock("../../accounting/infrastructure/accounting.store", () => ({
  listRecurringJournals: vi.fn(),
}));
vi.mock("../../accounting/application/journal-service", () => ({
  advanceSchedule: vi.fn((_schedule: string, from: string) => {
    // A simple +30-day cadence for the test's own walk.
    return new Date(new Date(`${from}T00:00:00Z`).getTime() + 30 * 86_400_000)
      .toISOString()
      .slice(0, 10);
  }),
}));
vi.mock("../../sales/infrastructure/sales.store", () => ({
  arOpenItemsAsOf: vi.fn(),
}));
vi.mock("../../purchasing/infrastructure/purchasing.store", () => ({
  apOpenItemsAsOf: vi.fn(),
}));
vi.mock("../../treasury/infrastructure/forecast.store", () => ({
  activeCashAccountIds: vi.fn(async () => ["cash-account-1"]),
}));
vi.mock("../infrastructure/ai.store", () => ({
  listArSettlementDelays: vi.fn(),
  listApSettlementDelays: vi.fn(),
}));

import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { listRecurringJournals } from "../../accounting/infrastructure/accounting.store";
import { arOpenItemsAsOf } from "../../sales/infrastructure/sales.store";
import { apOpenItemsAsOf } from "../../purchasing/infrastructure/purchasing.store";
import { activeCashAccountIds } from "../../treasury/infrastructure/forecast.store";
import * as aiStore from "../infrastructure/ai.store";

const ownTenantBaseCurrencyMock = vi.mocked(ownTenantBaseCurrency);
const listRecurringJournalsMock = vi.mocked(listRecurringJournals);
const arOpenItemsAsOfMock = vi.mocked(arOpenItemsAsOf);
const apOpenItemsAsOfMock = vi.mocked(apOpenItemsAsOf);
const activeCashAccountIdsMock = vi.mocked(activeCashAccountIds);
const listArSettlementDelaysMock = vi.mocked(aiStore.listArSettlementDelays);
const listApSettlementDelaysMock = vi.mocked(aiStore.listApSettlementDelays);

describe("PHASE-064 W-259 — the nearest-rank percentile + the ISO week key (pure)", () => {
  it("(i) the percentile: rank = ceil(p × n), 1-indexed; the empty set → 0; negatives ride verbatim", () => {
    // [-3, 0, 5, 10, 20]: p25 → rank 2 → 0; p50 → rank 3 → 5; p75 → rank 4 → 10.
    expect(nearestRankPercentile([-3, 0, 5, 10, 20], 0.25)).toBe(0);
    expect(nearestRankPercentile([-3, 0, 5, 10, 20], 0.5)).toBe(5);
    expect(nearestRankPercentile([-3, 0, 5, 10, 20], 0.75)).toBe(10);
    // Unsorted input sorts internally (determinism).
    expect(nearestRankPercentile([20, -3, 10, 5, 0], 0.5)).toBe(5);
    // The empty set → 0 (the due-date-only projection).
    expect(nearestRankPercentile([], 0.5)).toBe(0);
    // A single sample: every percentile is that sample.
    expect(nearestRankPercentile([7], 0.25)).toBe(7);
    expect(nearestRankPercentile([7], 0.75)).toBe(7);
    // The block shape.
    expect(delayPercentiles([-3, 0, 5, 10, 20])).toEqual({ p25: 0, p50: 5, p75: 10 });
    expect(delayPercentiles([])).toEqual({ p25: 0, p50: 0, p75: 0 });
  });

  it("(ii) the ISO week key: Monday-start; a Sunday belongs to the preceding Monday; a Monday is its own key", () => {
    expect(isoWeekStart("2026-03-02")).toBe("2026-03-02"); // Monday
    expect(isoWeekStart("2026-03-04")).toBe("2026-03-02"); // Wednesday
    expect(isoWeekStart("2026-03-08")).toBe("2026-03-02"); // Sunday
    expect(isoWeekStart("2026-03-09")).toBe("2026-03-09"); // Monday
  });
});

describe("PHASE-064 W-259 — the three-scenario projection (the pure kernel)", () => {
  it("(iii) the scenario mapping: optimistic = AR P25 + AP P75; median = P50/P50; conservative = AR P75 + AP P25", () => {
    const prediction = predictCashFlow({
      asOf: "2026-03-02",
      horizonEnd: "2026-03-29",
      arItems: [{ outstandingBase: "1000.0000", dueDate: "2026-03-05" }],
      apItems: [{ outstandingBase: "600.0000", dueDate: "2026-03-05" }],
      recurring: [],
      // AR delays: [-3, 0, 5, 10, 20] → p25 0 · p50 5 · p75 10.
      // AP delays: [0, 1, 2, 14, 14] → p25 1 · p50 2 · p75 14.
      arSamples: [-3, 0, 5, 10, 20],
      apSamples: [0, 1, 2, 14, 14],
    });
    expect(prediction.scenarios).toHaveLength(3);
    const [optimistic, median, conservative] = prediction.scenarios;
    expect(optimistic!.name).toBe("optimistic");
    expect(optimistic!.arDelayDays).toBe(0);
    expect(optimistic!.apDelayDays).toBe(14);
    expect(median!.name).toBe("median");
    expect(median!.arDelayDays).toBe(5);
    expect(median!.apDelayDays).toBe(2);
    expect(conservative!.name).toBe("conservative");
    expect(conservative!.arDelayDays).toBe(10);
    expect(conservative!.apDelayDays).toBe(1);
    // The confidence block: the samples + the percentiles + the
    // explicit method + the advisory marker.
    expect(prediction.confidence.arSampleCount).toBe(5);
    expect(prediction.confidence.apSampleCount).toBe(5);
    expect(prediction.confidence.arDelay).toEqual({ p25: 0, p50: 5, p75: 10 });
    expect(prediction.confidence.apDelay).toEqual({ p25: 1, p50: 2, p75: 14 });
    expect(prediction.confidence.arThin).toBe(false);
    expect(prediction.confidence.apThin).toBe(false);
    expect(prediction.confidence.advisory).toBe(true);
  });

  it("(iv) the projection: due + delay buckets; the undated fallback UNshifted; the outside-horizon EXCLUDED (counted); the recurring legs verbatim; the Decimal-exact weeks", () => {
    const prediction = predictCashFlow({
      asOf: "2026-03-02", // Monday
      horizonEnd: "2026-03-15",
      arItems: [
        // 2026-03-05 + 10 days → 2026-03-15 (inside; the last week).
        { outstandingBase: "1000.0000", dueDate: "2026-03-05" },
        // Undated → the due-NOW fallback (the as-of week, UNshifted).
        { outstandingBase: "500.0000", dueDate: null },
        // Due 2026-03-10 + 10 → 2026-03-20 (outside → excluded).
        { outstandingBase: "3000.0000", dueDate: "2026-03-10" },
      ],
      apItems: [
        // 2026-03-06 + 1 day → 2026-03-07 (the first week).
        { outstandingBase: "600.0000", dueDate: "2026-03-06" },
      ],
      recurring: [
        // The machinery's own date — verbatim in every scenario.
        { bucketDate: "2026-03-09", direction: "OUTFLOW", amountBase: "200.0000" },
      ],
      arSamples: [10, 10, 10, 10, 10],
      apSamples: [1, 1, 1, 1, 1],
    });
    const conservative = prediction.scenarios[2]!;
    expect(conservative.arDelayDays).toBe(10);
    expect(conservative.apDelayDays).toBe(1);
    expect(conservative.undatedFallback).toBe(1);
    expect(conservative.excludedOutsideHorizon).toBe(1);
    // The weeks walk Monday-start: 2026-03-02 + 2026-03-09.
    expect(conservative.weeks.map((week) => week.weekStart)).toEqual([
      "2026-03-02",
      "2026-03-09",
    ]);
    // Week 1: the undated AR 500 (due-NOW) + the AP 600 outflow.
    expect(conservative.weeks[0]!.inflowBase).toBe("500.0000");
    expect(conservative.weeks[0]!.outflowBase).toBe("600.0000");
    expect(conservative.weeks[0]!.netBase).toBe("-100.0000");
    // Week 2: the delayed AR 1000 + the recurring 200 outflow.
    expect(conservative.weeks[1]!.inflowBase).toBe("1000.0000");
    expect(conservative.weeks[1]!.outflowBase).toBe("200.0000");
    expect(conservative.weeks[1]!.netBase).toBe("800.0000");
    // The recurring legs ride VERBATIM in every scenario (the
    // optimistic week 2 carries the same 200 outflow).
    const optimistic = prediction.scenarios[0]!;
    const optimisticWeek2 = optimistic.weeks.find((week) => week.weekStart === "2026-03-09");
    expect(optimisticWeek2!.outflowBase).toBe("200.0000");
  });

  it("(v) THE THIN HISTORY: < 5 samples → the side stays at the due dates with the honest flag", () => {
    expect(THIN_HISTORY_FLOOR).toBe(5);
    const prediction = predictCashFlow({
      asOf: "2026-03-02",
      horizonEnd: "2026-03-15",
      arItems: [{ outstandingBase: "1000.0000", dueDate: "2026-03-05" }],
      apItems: [],
      recurring: [],
      arSamples: [10, 10], // Thin.
      apSamples: [1, 2, 3, 4, 5], // Thick.
    });
    expect(prediction.confidence.arThin).toBe(true);
    expect(prediction.confidence.apThin).toBe(false);
    // The AR side stays at the due dates (the delay unapplied).
    for (const scenario of prediction.scenarios) {
      expect(scenario.arDelayDays).toBe(0);
    }
    // The AP side applies its percentiles: [1,2,3,4,5] → p25 2 · p50 3 · p75 4.
    expect(prediction.scenarios[0]!.apDelayDays).toBe(4);
    expect(prediction.scenarios[2]!.apDelayDays).toBe(2);
  });
});

describe("PHASE-064 W-259 — the service over the faked feeds", () => {
  let service: CashFlowPredictionService;

  beforeEach(() => {
    vi.resetAllMocks();
    service = new CashFlowPredictionService();
    ownTenantBaseCurrencyMock.mockResolvedValue("SAR");
    activeCashAccountIdsMock.mockResolvedValue(["cash-account-1"]);
    listRecurringJournalsMock.mockResolvedValue([
      {
        id: "rec-1",
        name: "Monthly rent",
        template: {
          lines: [
            { accountId: "cash-account-1", direction: "CREDIT", amount: "250.0000" },
          ],
        },
        schedule: "MONTHLY",
        startDate: "2026-01-01",
        endDate: null,
        nextRunDate: "2026-03-10",
        lastRunAt: null,
        status: "ACTIVE",
      },
      // A RE_ENTER template → the honest skip.
      {
        id: "rec-2",
        name: "Re-enter accrual",
        template: { amountPolicy: "RE_ENTER" },
        schedule: "MONTHLY",
        startDate: "2026-01-01",
        endDate: null,
        nextRunDate: "2026-03-10",
        lastRunAt: null,
        status: "ACTIVE",
      },
    ]);
    arOpenItemsAsOfMock.mockResolvedValue([
      {
        id: "ar-1",
        partnerId: "p1",
        entryDate: "2026-03-01",
        direction: "DEBIT" as const,
        amount: "1000.0000",
        baseAmount: "1000.0000",
        currencyCode: "SAR",
        exchangeRate: "1",
        sourceType: "sales_invoice",
        sourceId: "si-1",
        memo: null,
        settledAmount: "0.0000",
        outstanding: "1000.0000",
        dueDate: "2026-03-05",
      },
    ]);
    apOpenItemsAsOfMock.mockResolvedValue([
      {
        id: "ap-1",
        partnerId: "p2",
        entryDate: "2026-03-01",
        direction: "CREDIT" as const,
        amount: "600.0000",
        baseAmount: "600.0000",
        currencyCode: "SAR",
        exchangeRate: "1",
        sourceType: "supplier_invoice",
        sourceId: "pi-1",
        memo: null,
        settledAmount: "0.0000",
        outstanding: "600.0000",
        dueDate: "2026-03-06",
      },
    ]);
    listArSettlementDelaysMock.mockResolvedValue([10, 10, 10, 10, 10]);
    listApSettlementDelaysMock.mockResolvedValue([1, 1, 1, 1, 1]);
  });

  it("(vi) the composed prediction: the feeds + the samples + the recurring walk + the base currency; ADVISORY ONLY", async () => {
    const prediction = await service.predict({
      asOf: "2026-03-02",
      horizonEnd: "2026-03-29",
    });
    expect(prediction.baseCurrency).toBe("SAR");
    expect(prediction.asOf).toBe("2026-03-02");
    expect(prediction.horizonEnd).toBe("2026-03-29");
    expect(prediction.confidence.advisory).toBe(true);
    // The AR delay applied: the median 10 → 2026-03-05 + 10 = 2026-03-15.
    const median = prediction.scenarios[1]!;
    expect(median.arDelayDays).toBe(10);
    const medianWeek1 = median.weeks.find((week) => week.weekStart === "2026-03-02");
    // The AP (2026-03-06 + 1 day) = 2026-03-07 → week 1's outflow.
    expect(medianWeek1!.outflowBase).toBe("600.0000");
    const medianWeek2 = median.weeks.find((week) => week.weekStart === "2026-03-09");
    expect(medianWeek2!.inflowBase).toBe("1000.0000");
    // The recurring rent: 2026-03-10 (the first occurrence) buckets in
    // week 2; the +30-day walk lands 2026-04-09 — outside the horizon
    // (the walk stops); the week-2 outflow is the rent alone.
    expect(medianWeek2!.outflowBase).toBe("250.0000");
    // The honest skips: the RE_ENTER template never appears (counted
    // nowhere — its amounts are unknown until re-entry).
    expect(listRecurringJournalsMock).toHaveBeenCalled();
  });
});
