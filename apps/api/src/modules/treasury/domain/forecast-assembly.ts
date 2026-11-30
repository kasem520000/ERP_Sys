/**
 * PHASE-053 (W-52 — the unit-first law, 2026-11-30) THE
 * FORECAST-ASSEMBLY FOLD (A-08/D-11 — a PURE fold: no infrastructure,
 * no SQL, zero Date.now()): the three feeds' merge and the daily
 * bucket arithmetic.
 *
 * THE THREE FEEDS (D-11): the AR/AP AGING (the open items' due-date
 * buckets — the AR an INFLOW, the AP an OUTFLOW), the RECURRING
 * entries (the existing recurring-journal machinery's schedule), and
 * the BUDGET schedules (the budgeting module's period figures —
 * A-15's feed, never the what-if scenarios (057's)). The MANUAL class
 * joins them (the analyst's own adjustments).
 *
 * THE MERGE (`mergeFeeds`): the feeds' lines merged and grouped BY
 * BUCKET DATE — per date, the INFLOW and OUTFLOW totals in the base
 * currency (each line's per-currency magnitude converted at its own
 * rate — never a fabricated conversion; the rate arrives WITH the
 * feed line).
 *
 * THE BUCKET ARITHMETIC (`dailyBuckets`): the merged buckets walked
 * over the horizon with the RUNNING POSITION — each day's net (the
 * inflows minus the outflows) and the cumulative cash position from
 * the opening balance (the daily cash-position dashboard's own
 * substrate; the per-account/per-currency drill-down is the service
 * layer's read, never this fold's).
 *
 * THE HORIZON LAW: the buckets span [asOf, horizonEnd] INCLUSIVELY —
 * a feed line outside the horizon is EXCLUDED (the typed discard
 * count the caller discloses, never a silent drop).
 *
 * Decimal policy (ADR-0009): @erp/domain-core's exact Decimal over
 * canonical 4-dp strings — never binary floats.
 */

import { Decimal } from "@erp/domain-core";

function dec(value: string): Decimal {
  return new Decimal(value);
}

function money(value: Decimal): string {
  return value.toFixed(4);
}

/** A raw feed line (the service layer's own reads of the three
 * feeds + the manual class). */
export interface ForecastFeedLine {
  readonly bucketDate: string;
  readonly sourceKind: "AR_AGING" | "AP_AGING" | "RECURRING" | "BUDGET" | "MANUAL";
  readonly direction: "INFLOW" | "OUTFLOW";
  /** The magnitude in the line's own currency (positive). */
  readonly amount: string;
  readonly currencyCode: string;
  /** The line's own rate (base per 1 foreign; 1 for the base). */
  readonly exchangeRate: string;
}

/** A merged daily bucket (the base-currency totals per date). */
export interface ForecastBucket {
  readonly bucketDate: string;
  readonly inflowBase: string;
  readonly outflowBase: string;
  readonly netBase: string;
  readonly cumulativeBase: string;
}

/** The line's base magnitude (the exact conversion at the line's own
 * rate). */
export function toBase(line: Pick<ForecastFeedLine, "amount" | "exchangeRate">): string {
  return money(dec(line.amount).times(dec(line.exchangeRate)));
}

function compareDates(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * The merge: the feeds' lines converted to base and grouped by bucket
 * date (the inflow/outflow totals per day), walked over the horizon
 * with the running position from the opening balance. Lines outside
 * [asOf, horizonEnd] are excluded — the discard count returned for
 * the caller's honest disclosure.
 */
export function assembleDailyBuckets(
  lines: readonly ForecastFeedLine[],
  asOf: string,
  horizonEnd: string,
  openingBase: string,
): { readonly buckets: readonly ForecastBucket[]; readonly discarded: number } {
  const inflows = new Map<string, Decimal>();
  const outflows = new Map<string, Decimal>();
  let discarded = 0;
  for (const line of lines) {
    if (compareDates(line.bucketDate, asOf) < 0 || compareDates(line.bucketDate, horizonEnd) > 0) {
      discarded += 1;
      continue;
    }
    const base = dec(toBase(line));
    const bucket = line.direction === "INFLOW" ? inflows : outflows;
    bucket.set(line.bucketDate, (bucket.get(line.bucketDate) ?? new Decimal("0.0000")).plus(base));
  }
  const dates = [...new Set([...inflows.keys(), ...outflows.keys()])].sort(compareDates);
  let cumulative = dec(openingBase);
  const buckets: ForecastBucket[] = [];
  for (const date of dates) {
    const inflow = inflows.get(date) ?? new Decimal("0.0000");
    const outflow = outflows.get(date) ?? new Decimal("0.0000");
    const net = inflow.minus(outflow);
    cumulative = cumulative.plus(net);
    buckets.push({
      bucketDate: date,
      inflowBase: money(inflow),
      outflowBase: money(outflow),
      netBase: money(net),
      cumulativeBase: money(cumulative),
    });
  }
  return { buckets, discarded };
}
