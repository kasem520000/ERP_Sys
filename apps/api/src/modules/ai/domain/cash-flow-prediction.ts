/**
 * PHASE-064 (W-259 — T-11, dated 2026-12-18) — THE CASH-FLOW
 * PREDICTION'S PURE KERNEL (the master plan's D-06 THE DETERMINISTIC
 * SUBSTRATE; the phase doc §2 item 4 + DF-31 + acceptance: "explicit
 * confidence ranges"): the history-calibrated projection of the open
 * AR/AP items + the recurring cash schedule, in THREE explicit delay
 * scenarios with the confidence block the panel renders verbatim.
 *
 * THE LAW: the projection NEVER fabricates a settlement date — an open
 * item's expected settlement = its OWN due date shifted by the
 * tenant's OWN settlement-history delay percentile (the nearest-rank
 * method over the sorted delay-day samples — deterministic, no
 * interpolation, no smoothing); a tenant with NO history samples
 * projects at the due dates verbatim with the honest thin-history
 * disclosure (never a guessed delay). The recurring cash legs ride
 * their OWN machinery dates verbatim in every scenario (the cadence
 * is the schedule's own, not delay-calibrated). ADVISORY ONLY: the
 * output is a projection shape, never a posting, never a commitment —
 * the caller (the forecast panel) renders it beneath the advisory
 * banner; no financial record is ever written by this computation.
 *
 * Determinism: no clock, no locale, no DB — the same inputs always
 * produce the same weeks, in the same order; every money figure is a
 * Decimal-exact 4dp string (ADR-0009).
 */
import { Decimal } from "@erp/domain-core";

/** The percentile method's own floor: below this sample count the
 * side's delay percentiles stay at 0 (the due-date-only projection)
 * with the thin-history flag raised (the honest disclosure — never a
 * delay invented from a handful of samples). */
export const THIN_HISTORY_FLOOR = 5;

/** One settled-invoice delay sample (the settlement date − the due
 * date, whole days; a negative value = an EARLY settlement). */
export interface SettlementDelaySample {
  readonly delayDays: number;
}

/** One open item as the feeds read it (the modules' own open-items
 * reads — the outstanding face + the due date; an undated item rides
 * the forecast's own due-NOW fallback). */
export interface OpenCashItem {
  readonly outstandingBase: string;
  readonly dueDate: string | null;
}

/** One recurring cash leg (the machinery's own walk — the date, the
 * direction, the base amount; never delay-calibrated). */
export interface RecurringCashLeg {
  readonly bucketDate: string;
  readonly direction: "INFLOW" | "OUTFLOW";
  readonly amountBase: string;
}

/** THE NEAREST-RANK PERCENTILE over the sorted delay samples
 * (deterministic, no interpolation): rank = ceil(p × n), 1-indexed —
 * the rank arithmetic rides the Decimal away-from-zero rounding (the
 * ADR-0009 floor bans every JS floating rounding; THE PROBE'S OWN
 * CATCH, disclosed: decimal.js's ROUND_CEILING on 1.25 at 0dp returns
 * 1 — the library's own ceiling quirk — so the rank uses ROUND_UP,
 * which for the always-non-negative p × n is exactly the ceiling:
 * 1.25 → 2 · 2.5 → 3 · 3.75 → 4, verified). An empty sample set → 0
 * (the due-date-only projection). */
export function nearestRankPercentile(
  samples: readonly number[],
  p: number,
): number {
  if (samples.length === 0) {
    return 0;
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const rank = Math.max(
    1,
    new Decimal(p).times(sorted.length).toDecimalPlaces(0, Decimal.ROUND_UP).toNumber(),
  );
  return sorted[rank - 1]!;
}

/** The three sides' own percentile block (p25 · p50 · p75). */
export function delayPercentiles(samples: readonly number[]): {
  readonly p25: number;
  readonly p50: number;
  readonly p75: number;
} {
  return {
    p25: nearestRankPercentile(samples, 0.25),
    p50: nearestRankPercentile(samples, 0.5),
    p75: nearestRankPercentile(samples, 0.75),
  };
}

/** The Monday-start ISO week of an ISO date (the bucket key — UTC
 * arithmetic only, exact by construction). */
export function isoWeekStart(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  const day = date.getUTCDay(); // 0 = Sunday
  const shift = day === 0 ? -6 : 1 - day;
  return new Date(date.getTime() + shift * 86_400_000).toISOString().slice(0, 10);
}

/** One projected week (the scenario's own row — Decimal-exact 4dp
 * strings; the panel renders them verbatim, zero client-side math). */
export interface PredictedWeek {
  readonly weekStart: string;
  readonly inflowBase: string;
  readonly outflowBase: string;
  readonly netBase: string;
}

/** One complete scenario (the three-scenario set is the prediction's
 * own explicit confidence range: the optimistic P25 settles EARLIEST,
 * the conservative P75 LATEST — the range between them IS the
 * confidence). */
export interface PredictionScenario {
  readonly name: "optimistic" | "median" | "conservative";
  readonly arDelayDays: number;
  readonly apDelayDays: number;
  readonly weeks: readonly PredictedWeek[];
  /** The items whose projected settlement fell OUTSIDE the horizon —
   * the honest exclusion count (never a forced bucket). */
  readonly excludedOutsideHorizon: number;
  /** The undated items riding the due-NOW fallback (the forecast's own
   * law — due NOW, disclosed). */
  readonly undatedFallback: number;
}

/** The confidence block — the EXPLICIT ranges the acceptance demands:
 * the sample sizes, the percentiles, the thin flags, the method, and
 * the advisory marker (never a posting, never a commitment). */
export interface PredictionConfidence {
  readonly arSampleCount: number;
  readonly apSampleCount: number;
  readonly arDelay: { readonly p25: number; readonly p50: number; readonly p75: number };
  readonly apDelay: { readonly p25: number; readonly p50: number; readonly p75: number };
  readonly arThin: boolean;
  readonly apThin: boolean;
  readonly method: "nearest-rank percentile over the tenant's own settlement history";
  readonly advisory: true;
}

export interface CashFlowPrediction {
  readonly asOf: string;
  readonly horizonEnd: string;
  readonly baseCurrency: string;
  readonly scenarios: readonly PredictionScenario[];
  readonly confidence: PredictionConfidence;
}

/** Whole UTC calendar days between two ISO dates (absolute — the
 * delay direction is the sample's own sign). The day count rides the
 * sanctioned Decimal helper (the ADR-0009 lint floor bans every JS
 * floating rounding — the bank-match service's own precedent). */
function daysBetween(a: string, b: string): number {
  const from = new Date(`${a}T00:00:00Z`).getTime();
  const to = new Date(`${b}T00:00:00Z`).getTime();
  return new Decimal(Math.abs(to - from)).div(86_400_000).toDecimalPlaces(0).toNumber();
}

/** The 4dp money shape (the forecast assembly's own discipline). */
function money(value: Decimal): string {
  return value.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

function addDays(isoDate: string, days: number): string {
  return new Date(new Date(`${isoDate}T00:00:00Z`).getTime() + days * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

/** THE SCENARIO PROJECTION (pure): the open AR items (INFLOW) + the
 * open AP items (OUTFLOW) each settle at their due date shifted by
 * the scenario's own delay percentile (an undated item rides the
 * due-NOW fallback, unshifted — a delay never applies to a date the
 * item does not carry); the recurring legs bucket at their own dates
 * verbatim; the weeks walk the horizon Monday-start, the running net
 * per week. */
export function projectScenario(input: {
  readonly name: "optimistic" | "median" | "conservative";
  readonly asOf: string;
  readonly horizonEnd: string;
  readonly arItems: readonly OpenCashItem[];
  readonly apItems: readonly OpenCashItem[];
  readonly recurring: readonly RecurringCashLeg[];
  readonly arDelayDays: number;
  readonly apDelayDays: number;
}): PredictionScenario {
  const weeks = new Map<string, { inflow: Decimal; outflow: Decimal }>();
  let excluded = 0;
  let undated = 0;

  const bucketOf = (date: string): void => {
    const weekStart = isoWeekStart(date);
    const entry = weeks.get(weekStart) ?? { inflow: new Decimal(0), outflow: new Decimal(0) };
    weeks.set(weekStart, entry);
  };

  const place = (item: OpenCashItem, direction: "INFLOW" | "OUTFLOW", delayDays: number): void => {
    const effective =
      item.dueDate === null ? input.asOf : addDays(item.dueDate, delayDays);
    if (item.dueDate === null) {
      undated += 1;
    }
    if (effective < input.asOf || effective > input.horizonEnd) {
      excluded += 1;
      return;
    }
    const weekStart = isoWeekStart(effective);
    const entry = weeks.get(weekStart) ?? { inflow: new Decimal(0), outflow: new Decimal(0) };
    const amount = new Decimal(item.outstandingBase);
    if (direction === "INFLOW") {
      entry.inflow = entry.inflow.plus(amount);
    } else {
      entry.outflow = entry.outflow.plus(amount);
    }
    weeks.set(weekStart, entry);
  };

  for (const item of input.arItems) {
    place(item, "INFLOW", input.arDelayDays);
  }
  for (const item of input.apItems) {
    place(item, "OUTFLOW", input.apDelayDays);
  }
  for (const leg of input.recurring) {
    if (leg.bucketDate < input.asOf || leg.bucketDate > input.horizonEnd) {
      continue;
    }
    bucketOf(leg.bucketDate);
    const entry = weeks.get(isoWeekStart(leg.bucketDate))!;
    const amount = new Decimal(leg.amountBase);
    if (leg.direction === "INFLOW") {
      entry.inflow = entry.inflow.plus(amount);
    } else {
      entry.outflow = entry.outflow.plus(amount);
    }
  }

  const horizonWeeks: PredictedWeek[] = [];
  let cursor = isoWeekStart(input.asOf);
  const seen = new Set<string>();
  while (cursor <= input.horizonEnd) {
    seen.add(cursor);
    const entry = weeks.get(cursor);
    const inflow = entry?.inflow ?? new Decimal(0);
    const outflow = entry?.outflow ?? new Decimal(0);
    horizonWeeks.push({
      weekStart: cursor,
      inflowBase: money(inflow),
      outflowBase: money(outflow),
      netBase: money(inflow.minus(outflow)),
    });
    cursor = addDays(cursor, 7);
  }
  // Defensive: a bucket landing before the as-of week (the delay
  // projection can never produce one — the place() gate above holds —
  // but a recurring leg date inside the horizon always buckets inside
  // the horizon weeks by construction).
  for (const [weekStart, entry] of weeks) {
    if (!seen.has(weekStart)) {
      horizonWeeks.push({
        weekStart,
        inflowBase: money(entry.inflow),
        outflowBase: money(entry.outflow),
        netBase: money(entry.inflow.minus(entry.outflow)),
      });
    }
  }
  horizonWeeks.sort((a, b) => (a.weekStart < b.weekStart ? -1 : 1));

  return {
    name: input.name,
    arDelayDays: input.arDelayDays,
    apDelayDays: input.apDelayDays,
    weeks: horizonWeeks,
    excludedOutsideHorizon: excluded,
    undatedFallback: undated,
  };
}

/** THE PREDICTION (pure): the three explicit delay scenarios
 * (optimistic P25 · median P50 · conservative P75 per side — a side
 * with a thin history keeps its percentile block at 0 with the honest
 * flag) + the confidence block. The scenario set IS the explicit
 * confidence range the acceptance demands. */
export function predictCashFlow(input: {
  readonly asOf: string;
  readonly horizonEnd: string;
  readonly arItems: readonly OpenCashItem[];
  readonly apItems: readonly OpenCashItem[];
  readonly recurring: readonly RecurringCashLeg[];
  readonly arSamples: readonly number[];
  readonly apSamples: readonly number[];
}): CashFlowPrediction {
  const arDelay = delayPercentiles(input.arSamples);
  const apDelay = delayPercentiles(input.apSamples);
  const arThin = input.arSamples.length < THIN_HISTORY_FLOOR;
  const apThin = input.apSamples.length < THIN_HISTORY_FLOOR;
  const scenarios: PredictionScenario[] = [
    projectScenario({
      name: "optimistic",
      asOf: input.asOf,
      horizonEnd: input.horizonEnd,
      arItems: input.arItems,
      apItems: input.apItems,
      recurring: input.recurring,
      arDelayDays: arThin ? 0 : arDelay.p25,
      apDelayDays: apThin ? 0 : apDelay.p75,
    }),
    projectScenario({
      name: "median",
      asOf: input.asOf,
      horizonEnd: input.horizonEnd,
      arItems: input.arItems,
      apItems: input.apItems,
      recurring: input.recurring,
      arDelayDays: arThin ? 0 : arDelay.p50,
      apDelayDays: apThin ? 0 : apDelay.p50,
    }),
    projectScenario({
      name: "conservative",
      asOf: input.asOf,
      horizonEnd: input.horizonEnd,
      arItems: input.arItems,
      apItems: input.apItems,
      recurring: input.recurring,
      arDelayDays: arThin ? 0 : arDelay.p75,
      apDelayDays: apThin ? 0 : apDelay.p25,
    }),
  ];
  return {
    asOf: input.asOf,
    horizonEnd: input.horizonEnd,
    // The base currency marker — the service fills it (the pure
    // kernel never reads the tenancy).
    baseCurrency: "",
    scenarios,
    confidence: {
      arSampleCount: input.arSamples.length,
      apSampleCount: input.apSamples.length,
      arDelay,
      apDelay,
      arThin,
      apThin,
      method: "nearest-rank percentile over the tenant's own settlement history",
      advisory: true,
    },
  };
}

// The daysBetween export (the unit battery's own assertion helper).
export { daysBetween };
