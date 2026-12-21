import { Decimal } from "@erp/domain-core";

import {
  ScheduleGridIncompleteError,
  ScheduleInputInvalidError,
} from "./allocation-errors";

/**
 * PHASE-068 (W-320 — T-02, CR-44): THE ALLOCATION-SCHEDULE ENGINE'S
 * PURE DOMAIN — the period-grid generation over the 0267 registers'
 * vocabulary (infrastructure-free, the posting-engine's own domain
 * discipline: money travels as canonical decimal STRINGS, dates as ISO
 * calendar dates — never a JS float near money).
 *
 * THE FOUR RULES (0267 §1's own ladder):
 * - `RATABLY_OVER_PERIODS` — the amount split evenly across the window's
 *   monthly period grid;
 * - `BY_MILESTONES` / `BY_DELIVERABLES` — explicit weighted lines (the
 *   bilingual labels ride the line; the weights carry the split);
 * - `STRAIGHT_LINE_UNITS` — amortization by the per-period unit
 *   consumption pattern (the units column carries each slice's
 *   consumption).
 *
 * THE ROUNDING LAW (the house convention mirrored EXACTLY — the 066
 * grants release schedule `computeGrantReleaseSchedule`'s own letter):
 * rows 1…N−1 carry the quotient at 4dp (HALF_UP); the LAST row carries
 * the remainder (amount − Σ previous) — Σ the grid = the amount
 * EXACTLY, always, every rule. THE COMPLETENESS LAW: a grid whose Σ ≠
 * the schedule amount is the typed SCHEDULE_GRID_INCOMPLETE refusal —
 * no partial schedules, no silent remainders.
 *
 * THE PERIOD GRID (the clippedCalendarMonths house convention — the
 * 019 contract-billing precedent): the calendar months of
 * [start_date, end_date], each clipped to the term, the period key
 * `YYYY-MM`. ONE ROW PER (schedule, period) EVER — the partial unique's
 * own law: two explicit lines mapping to the same monthly period are
 * the typed authoring refusal (the collision surfaced BEFORE the SQL,
 * the house floor-before-SQL discipline), because the grid's exactly-once
 * guard binds at the (schedule, period) pair itself (D-06/BR-117).
 */

export const ALLOCATION_RULES = [
  "RATABLY_OVER_PERIODS",
  "BY_MILESTONES",
  "BY_DELIVERABLES",
  "STRAIGHT_LINE_UNITS",
] as const;
export type AllocationRule = (typeof ALLOCATION_RULES)[number];

export const ALLOCATION_SCHEDULE_KINDS = [
  "DEFERRED_REVENUE",
  "REVENUE_RECOGNITION",
  "PREPAID_EXPENSE",
  "SBP_VESTING",
  "GRANT_TIME_RELEASE",
  "PROVISION_TIME_RELEASE",
] as const;
export type AllocationScheduleKind = (typeof ALLOCATION_SCHEDULE_KINDS)[number];

export const ALLOCATION_SOURCE_DOC_TYPES = [
  "SALES_INVOICE_LINE",
  "SUPPLIER_INVOICE_LINE",
  "SBP_GRANT",
  "GOVERNMENT_GRANT",
  "PROVISION",
  "SERVICE_CONTRACT",
] as const;
export type AllocationSourceDocType = (typeof ALLOCATION_SOURCE_DOC_TYPES)[number];

export const ALLOCATION_SCHEDULE_STATUSES = ["DRAFT", "ACTIVE", "COMPLETED", "RETIRED"] as const;
export const ALLOCATION_LINE_STATUSES = ["PENDING", "POSTED", "REVERSED"] as const;

/** The monthly period key shape (`YYYY-MM` — the 0267 varchar(10)). */
export const PERIOD_KEY_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONEY_RE = /^\d{1,15}(\.\d{1,4})?$/;

/** The engine's own calendar slice (one month of the term). */
export interface CalendarPeriod {
  periodKey: string;
  periodStart: string;
  periodEnd: string;
}

/** One generated grid row (the allocation_schedule_lines' own shape). */
export interface AllocationGridLine {
  periodKey: string;
  periodStart: string;
  periodEnd: string;
  sequence: number;
  amount: string;
  weight: string | null;
  units: string | null;
  label: string | null;
  labelAr: string | null;
}

/** An explicit weighted/units line on the wire (BY_MILESTONES /
 * BY_DELIVERABLES carry the weight; STRAIGHT_LINE_UNITS the units). */
export interface AllocationLineInput {
  label: string | null;
  labelAr?: string | null;
  weight?: string;
  units?: string;
  /** The slice's own due date — the calendar month it posts in. */
  dueDate: string;
}

// -- the shared floors --------------------------------------------------------

/** ISO-calendar-date floor (shape + the real-calendar round-trip — the
 * grants provisionIsoDateFloor convention). */
export function allocationIsoDateFloor(value: string, field: string): string {
  if (typeof value !== "string" || !DATE_RE.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    throw new ScheduleInputInvalidError(
      `${field} must be an ISO calendar date (YYYY-MM-DD) — received ${String(value)}`,
      { field, value: String(value) },
    );
  }
  return value;
}

/** Positive ≤4dp money floor. */
export function allocationAmountFloor(value: string, field: string): string {
  if (typeof value !== "string" || !MONEY_RE.test(value) || new Decimal(value).lessThanOrEqualTo(0)) {
    throw new ScheduleInputInvalidError(
      `${field} must be a positive decimal string at ≤4dp — received ${String(value)}`,
      { field, value: String(value) },
    );
  }
  return value;
}

/** The monthly period key of an ISO date. */
export function monthOf(isoDate: string): string {
  return isoDate.slice(0, 7);
}

/** Exact 4dp sum (Decimal — never a JS float). */
export function sumExact(values: readonly string[]): string {
  return values.reduce((acc, value) => acc.plus(new Decimal(value)), new Decimal(0)).toFixed(4);
}

/** Compare two canonical decimal strings exactly. */
export function equalsExact(a: string, b: string): boolean {
  return new Decimal(a).eq(new Decimal(b));
}

// -- the period grid (the clippedCalendarMonths house convention) -------------

/**
 * The calendar months of [start, end], each clipped to the term (the
 * 019 contract-billing precedent verbatim — deterministic UTC month
 * math, never the host timezone).
 */
export function clippedCalendarMonths(startDate: string, endDate: string): CalendarPeriod[] {
  allocationIsoDateFloor(startDate, "startDate");
  allocationIsoDateFloor(endDate, "endDate");
  if (endDate < startDate) {
    throw new ScheduleInputInvalidError(
      `the window is inverted — endDate ${endDate} precedes startDate ${startDate} (0267's own ck_allocation_schedules_window)`,
      { startDate, endDate },
    );
  }
  const months: CalendarPeriod[] = [];
  let cursor = new Date(`${startDate}T00:00:00Z`);
  const termEnd = new Date(`${endDate}T00:00:00Z`);
  while (cursor <= termEnd) {
    const year = cursor.getUTCFullYear();
    const month = cursor.getUTCMonth();
    const monthStart = new Date(Date.UTC(year, month, 1));
    const monthEnd = new Date(Date.UTC(year, month + 1, 0)); // the last day
    const periodStart =
      monthStart.getTime() <= Date.parse(`${startDate}T00:00:00Z`)
        ? startDate
        : monthStart.toISOString().slice(0, 10);
    const periodEnd =
      monthEnd > termEnd ? endDate : monthEnd.toISOString().slice(0, 10);
    months.push({ periodKey: `${year}-${String(month + 1).padStart(2, "0")}`, periodStart, periodEnd });
    cursor = new Date(Date.UTC(year, month + 1, 1));
  }
  return months;
}

/** The last-slice residue law (the grants release-schedule letter
 * verbatim): rows 1…N−1 the quotient at 4dp HALF_UP, the LAST row the
 * remainder — Σ = the amount EXACTLY. The zero-slice floor: a non-last
 * quotient of 0 would strand an unpostable slice (the engine never
 * posts a zero journal) — the typed refusal names it. */
export function splitAcrossPeriods(
  amount: string,
  count: number,
): string[] {
  if (!Number.isInteger(count) || count < 1) {
    throw new ScheduleInputInvalidError(`the period count must be an integer ≥ 1 — received ${String(count)}`);
  }
  const total = new Decimal(amount);
  const shares: string[] = [];
  let left = total;
  for (let index = 1; index <= count; index += 1) {
    const last = index === count;
    const share = last
      ? left.toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      : total.dividedBy(count).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    if (share.lessThanOrEqualTo(0)) {
      throw new ScheduleInputInvalidError(
        `the amount ${amount} over ${String(count)} periods rounds to a zero slice at 4dp — the engine never posts a zero journal (raise the amount or shorten the window)`,
        { amount, count },
      );
    }
    if (!last) {
      left = left.minus(share);
    }
    shares.push(share.toFixed(4));
  }
  return shares;
}

/** The per-line splits for the weighted/units rules: rows 1…N−1 carry
 * amount × (share_i ÷ Σ shares) at 4dp HALF_UP, the LAST row the
 * remainder — Σ = the amount EXACTLY (the same residue law). */
export function splitByShares(
  amount: string,
  shares: readonly string[],
): string[] {
  if (shares.length === 0) {
    throw new ScheduleInputInvalidError("the explicit lines are empty — the grid needs at least one");
  }
  const total = new Decimal(amount);
  const weightsSum = shares.reduce((acc, share) => acc.plus(new Decimal(share)), new Decimal(0));
  if (weightsSum.lessThanOrEqualTo(0)) {
    throw new ScheduleInputInvalidError(
      `Σ the explicit lines' shares must be > 0 — received ${weightsSum.toFixed(6)}`,
    );
  }
  const amounts: string[] = [];
  let left = total;
  for (let index = 0; index < shares.length; index += 1) {
    const last = index === shares.length - 1;
    const slice = last
      ? left.toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      : total.times(new Decimal(shares[index]!)).dividedBy(weightsSum).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    if (slice.lessThanOrEqualTo(0)) {
      throw new ScheduleInputInvalidError(
        `the explicit split rounds to a zero slice at 4dp — the engine never posts a zero journal (raise the amount or the line's share)`,
        { amount, shares },
      );
    }
    if (!last) {
      left = left.minus(slice);
    }
    amounts.push(slice.toFixed(4));
  }
  return amounts;
}

// -- the four rules' grid builders --------------------------------------------

/** THE RULE/AMOUNT FLOOR shared by every builder: the explicit lines'
 * due months must be DISTINCT (the partial unique's own law — the
 * collision is the typed authoring refusal BEFORE the SQL) and sit
 * inside the window's own period grid. */
function floorExplicitLines(
  lines: readonly AllocationLineInput[],
  window: readonly CalendarPeriod[],
  rule: AllocationRule,
): { periodKeys: string[]; inputs: AllocationLineInput[] } {
  if (lines.length === 0) {
    throw new ScheduleGridIncompleteError(
      `the ${rule} rule requires explicit weighted lines — none were supplied`,
      { rule, lineCount: 0 },
    );
  }
  const windowKeys = new Set(window.map((period) => period.periodKey));
  const seen = new Set<string>();
  const ordered = [...lines].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const periodKeys: string[] = [];
  for (const line of ordered) {
    allocationIsoDateFloor(line.dueDate, "dueDate");
    if (typeof line.label !== "string" || line.label.trim().length === 0) {
      throw new ScheduleInputInvalidError(
        `each ${rule} line requires a label (the bilingual milestone/deliverable labels — 0267's own columns)`,
      );
    }
    const key = monthOf(line.dueDate);
    if (seen.has(key)) {
      throw new ScheduleInputInvalidError(
        `two ${rule} lines fall in the same monthly period ${key} — the grid carries ONE row per (schedule, period) EVER (the 0267 partial unique's own law, BR-117)`,
        { periodKey: key },
      );
    }
    if (!windowKeys.has(key)) {
      throw new ScheduleInputInvalidError(
        `the line ${line.label} is due ${line.dueDate} — outside the schedule's own window (the due month ${key} is not one of the window's periods)`,
        { dueDate: line.dueDate, periodKey: key },
      );
    }
    seen.add(key);
    periodKeys.push(key);
  }
  return { periodKeys, inputs: ordered };
}

/** RATABLY_OVER_PERIODS: the even split across the window's own period
 * grid (the residue law above). */
export function buildRatablyGrid(input: {
  amount: string;
  startDate: string;
  endDate: string;
}): AllocationGridLine[] {
  allocationAmountFloor(input.amount, "amount");
  const window = clippedCalendarMonths(input.startDate, input.endDate);
  const shares = splitAcrossPeriods(input.amount, window.length);
  return window.map((period, index) => ({
    periodKey: period.periodKey,
    periodStart: period.periodStart,
    periodEnd: period.periodEnd,
    sequence: index + 1,
    amount: shares[index]!,
    weight: null,
    units: null,
    label: null,
    labelAr: null,
  }));
}

/** BY_MILESTONES / BY_DELIVERABLES: the explicit weighted lines —
 * amount × weight ÷ Σweights per line, the residue law above. */
export function buildWeightedGrid(input: {
  amount: string;
  startDate: string;
  endDate: string;
  lines: readonly AllocationLineInput[];
  rule: "BY_MILESTONES" | "BY_DELIVERABLES";
}): AllocationGridLine[] {
  allocationAmountFloor(input.amount, "amount");
  const window = clippedCalendarMonths(input.startDate, input.endDate);
  const { periodKeys, inputs } = floorExplicitLines(input.lines, window, input.rule);
  for (const line of inputs) {
    if (line.weight === undefined) {
      throw new ScheduleInputInvalidError(
        `the ${input.rule} line ${line.label} requires its weight (the explicit weighted lines law)`,
      );
    }
    const weight = new Decimal(line.weight);
    if (weight.lessThanOrEqualTo(0)) {
      throw new ScheduleInputInvalidError(
        `the ${input.rule} line ${line.label} weight must be > 0 — received ${line.weight}`,
      );
    }
  }
  const amounts = splitByShares(
    input.amount,
    inputs.map((line) => line.weight!),
  );
  const byKey = new Map(window.map((period) => [period.periodKey, period]));
  return inputs.map((line, index) => {
    const period = byKey.get(periodKeys[index]!)!;
    return {
      periodKey: period.periodKey,
      periodStart: period.periodStart,
      periodEnd: period.periodEnd,
      sequence: index + 1,
      amount: amounts[index]!,
      weight: line.weight!,
      units: null,
      label: line.label,
      labelAr: line.labelAr ?? null,
    };
  });
}

/** STRAIGHT_LINE_UNITS: amortization by the unit consumption pattern —
 * amount × units ÷ Σunits per period, the residue law above. */
export function buildUnitsGrid(input: {
  amount: string;
  startDate: string;
  endDate: string;
  lines: readonly AllocationLineInput[];
}): AllocationGridLine[] {
  allocationAmountFloor(input.amount, "amount");
  const window = clippedCalendarMonths(input.startDate, input.endDate);
  const { periodKeys, inputs } = floorExplicitLines(input.lines, window, "STRAIGHT_LINE_UNITS");
  for (const line of inputs) {
    if (line.units === undefined) {
      throw new ScheduleInputInvalidError(
        `the STRAIGHT_LINE_UNITS line ${line.label} requires its units (the unit consumption pattern)`,
      );
    }
    const units = new Decimal(line.units);
    if (units.lessThanOrEqualTo(0)) {
      throw new ScheduleInputInvalidError(
        `the STRAIGHT_LINE_UNITS line ${line.label} units must be > 0 — received ${line.units}`,
      );
    }
  }
  const amounts = splitByShares(
    input.amount,
    inputs.map((line) => line.units!),
  );
  const byKey = new Map(window.map((period) => [period.periodKey, period]));
  return inputs.map((line, index) => {
    const period = byKey.get(periodKeys[index]!)!;
    return {
      periodKey: period.periodKey,
      periodStart: period.periodStart,
      periodEnd: period.periodEnd,
      sequence: index + 1,
      amount: amounts[index]!,
      weight: null,
      units: line.units!,
      label: line.label,
      labelAr: line.labelAr ?? null,
    };
  });
}

/** The completeness law's own fold: Σ grid = the amount EXACTLY, else
 * the typed rejection (the service re-proves every generated grid —
 * the belt to the builders' own construction). */
export function requireGridComplete(
  grid: readonly AllocationGridLine[],
  amount: string,
  detail: string,
): void {
  const total = sumExact(grid.map((line) => line.amount));
  if (!equalsExact(total, amount)) {
    throw new ScheduleGridIncompleteError(
      `${detail} — Σ the grid ${total} ≠ the amount ${amount}`,
      { gridTotal: total, amount, lineCount: grid.length },
    );
  }
}

/** THE D-05 AMENDMENT TAIL RE-GRID: the unposted tail (the PENDING
 * lines from the effective period on) carries the NEW distribution over
 * the SAME period window — the posted slices are untouchable facts, so
 * the period set never changes, only each pending row's own slice
 * (amount/weight/units/label). RATABLY: the remaining amount split
 * evenly across the tail periods (the residue law); the weighted rules:
 * the caller's new lines cover the tail periods EXACTLY (each tail
 * period one line, in due-date order). */
export function buildAmendmentTailGrid(input: {
  remainingAmount: string;
  tailPeriods: readonly CalendarPeriod[];
  rule: AllocationRule;
  lines?: readonly AllocationLineInput[];
}): AllocationGridLine[] {
  allocationAmountFloor(input.remainingAmount, "remainingAmount");
  if (input.tailPeriods.length === 0) {
    throw new ScheduleGridIncompleteError(
      "the unposted tail is empty — nothing to re-grid (the window's periods are all posted)",
      { tailCount: 0 },
    );
  }
  if (input.rule === "RATABLY_OVER_PERIODS") {
    const shares = splitAcrossPeriods(input.remainingAmount, input.tailPeriods.length);
    return input.tailPeriods.map((period, index) => ({
      periodKey: period.periodKey,
      periodStart: period.periodStart,
      periodEnd: period.periodEnd,
      sequence: index + 1,
      amount: shares[index]!,
      weight: null,
      units: null,
      label: null,
      labelAr: null,
    }));
  }
  if (input.lines === undefined || input.lines.length === 0) {
    throw new ScheduleGridIncompleteError(
      `the amended ${input.rule} rule requires the new explicit lines over the tail periods`,
      { rule: input.rule, tailCount: input.tailPeriods.length },
    );
  }
  const tailKeys = input.tailPeriods.map((period) => period.periodKey);
  const ordered = [...input.lines].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const covered = ordered.map((line) => monthOf(allocationIsoDateFloor(line.dueDate, "dueDate")));
  // THE COVERAGE LAW: the new lines cover the tail periods EXACTLY —
  // one line per tail period, in order (an uncovered or foreign period
  // is the typed incompleteness refusal — the period window never
  // changes under an amendment, D-05's own letter).
  for (let index = 0; index < Math.max(covered.length, tailKeys.length); index += 1) {
    if (covered[index] !== tailKeys[index]) {
      throw new ScheduleGridIncompleteError(
        `the amended lines must cover the tail periods exactly — expected ${tailKeys[index] ?? "(end)"} at position ${String(index + 1)}, received ${covered[index] ?? "(end)"} (the period window never changes under an amendment)`,
        { expected: tailKeys[index] ?? null, received: covered[index] ?? null },
      );
    }
  }
  const shares = ordered.map((line) => {
    if (input.rule === "STRAIGHT_LINE_UNITS") {
      if (line.units === undefined) {
        throw new ScheduleInputInvalidError(
          `the STRAIGHT_LINE_UNITS line ${String(line.label)} requires its units`,
        );
      }
      return line.units;
    }
    if (line.weight === undefined) {
      throw new ScheduleInputInvalidError(
        `the ${input.rule} line ${String(line.label)} requires its weight`,
      );
    }
    return line.weight;
  });
  const amounts = splitByShares(input.remainingAmount, shares);
  return input.tailPeriods.map((period, index) => {
    const line = ordered[index]!;
    return {
      periodKey: period.periodKey,
      periodStart: period.periodStart,
      periodEnd: period.periodEnd,
      sequence: index + 1,
      amount: amounts[index]!,
      weight: input.rule === "STRAIGHT_LINE_UNITS" ? null : (shares[index] ?? null),
      units: input.rule === "STRAIGHT_LINE_UNITS" ? (shares[index] ?? null) : null,
      label: line.label,
      labelAr: line.labelAr ?? null,
    };
  });
}
