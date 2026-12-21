import { Decimal } from "@erp/domain-core";

import { AccrualTemplateInputInvalidError } from "./accrual-errors";

/**
 * PHASE-068 (W-324 — T-06, CR-44): THE ACCRUAL AUTO-REVERSAL PAIR'S
 * PURE DOMAIN (infrastructure-free, the allocation-grid's own
 * discipline: money travels as canonical decimal STRINGS, dates as ISO
 * calendar dates — never a JS float near money).
 *
 * **THE PAIR (BR-119/D-06)**: an accrual template (a `recurring_journals`
 * row carrying the 0267 §3 auto-reversal columns — reversal_mode
 * AT_CLOSE + accrual_kind) accrues AT CLOSE — the accrual DRAFT lands
 * through the standing recurring machinery and rides the standing
 * approval path (submit → approve → post) — and its REVERSAL lands on
 * THE FIRST DAY OF THE NEXT PERIOD: the exact mirror of the posted
 * accrual (debits ↔ credits, Σ DR = Σ CR — the pair's own shape floor).
 *
 * THE MIRROR LAW: the reversal journal is the accrual's legs with every
 * direction swapped and NOTHING else touched — the same accounts, the
 * same amounts, the same analytic stamps. A balanced accrual mirrors to
 * a balanced reversal BY CONSTRUCTION; the authoring floor proves the
 * template's balance (Σ DR = Σ CR) so the mirror never carries a
 * residue the engine would have to refuse.
 */

/** The accrual-kind ladder (migration 0267 §3's own CHECK
 * vocabulary — ck_recurring_journals_accrual_kind_values). */
export const ACCRUAL_KINDS = [
  "EXPENSE_ACCRUAL",
  "REVENUE_ACCRUAL",
  "OTHER",
] as const;
export type AccrualKind = (typeof ACCRUAL_KINDS)[number];

/** The accrual cadence: the monthly accrual convention (L1-05's own
 * letter — «monthly accrual templates»; the close/period machinery is
 * the monthly calendar grid, and the reversal lands on the first day
 * of the next calendar month). */
export const ACCRUAL_SCHEDULE = "MONTHLY" as const;

/** One template line (the standing recurring-journal template's own
 * line shape — carried verbatim, never re-shaped). */
export interface AccrualTemplateLine {
  accountId: string;
  direction: "DEBIT" | "CREDIT";
  amount: string;
  partnerId?: string | null;
  itemId?: string | null;
  costCenterId?: string | null;
  projectId?: string | null;
  taxCodeId?: string | null;
  memo?: string | null;
  memoAr?: string | null;
}

/** The ISO-date floor (the allocation-grid's own shape). */
export function accrualIsoDateFloor(value: string, field: string): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    throw new AccrualTemplateInputInvalidError(
      `the ${field} must be an ISO calendar date (YYYY-MM-DD) — received ${String(value)}`,
      { field, value: String(value) },
    );
  }
  return value;
}

/** The monthly period key of an ISO date — `YYYY-MM` (the clipped-
 * calendar convention's own key). */
export function periodKeyOf(isoDate: string): string {
  return isoDate.slice(0, 7);
}

/** **THE REVERSAL LEG'S INV-013 OPERATION KEY** — the engine's own
 * source-key vocabulary per accrual period: `reverse_{YYYYMM}` (the
 * 0011 ck_journal_entries_operation_shape band
 * `^[a-z_][a-z0-9_]{1,29}$` — no colons, the ias23 `post_{YYYYMMDD}`
 * + the asset-extensions `reverse_{seq}` house conventions; one
 * operation per (template, accrual period) — the unique
 * uq_journal_entries_tenant_source_op floor is the leg's own
 * exactly-once record). */
export function reversalOperationOf(periodKey: string): string {
  return `reverse_${periodKey.replaceAll("-", "")}`;
}

/** The first day of the CALENDAR MONTH FOLLOWING an ISO date — the
 * auto-reversal's landing date («reverse first day of the next
 * period»): the 2026-01-31 accrual reverses on 2026-02-01. */
export function nextPeriodFirstDay(isoDate: string): string {
  const date = new Date(`${accrualIsoDateFloor(isoDate, "entryDate")}T00:00:00Z`);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1))
    .toISOString()
    .slice(0, 10);
}

/** **THE MONTHLY CADENCE ADVANCE (the clipped-calendar convention)** —
 * the next run lands on the SAME day of the NEXT calendar month,
 * clipped to that month's length: exactly ONE accrual per calendar
 * month, never a skipped month (the standing `advanceSchedule`'s
 * setUTCMonth rolls a 2026-01-31 MONTHLY advance over to 2026-03-03 —
 * the JS month-end overflow; the accrual family's own clipped advance
 * lands 2026-02-28, the clippedCalendarMonths law). */
export function nextMonthlyRun(from: string): string {
  const date = new Date(`${accrualIsoDateFloor(from, "nextRunDate")}T00:00:00Z`);
  const nextMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
  const daysInNextMonth = new Date(
    Date.UTC(nextMonth.getUTCFullYear(), nextMonth.getUTCMonth() + 1, 0),
  ).getUTCDate();
  nextMonth.setUTCDate(Math.min(date.getUTCDate(), daysInNextMonth));
  return nextMonth.toISOString().slice(0, 10);
}

/** The [start, end] ISO window of a monthly period key — the calendar
 * month grid (the clipped-calendar convention's own window). */
export function monthWindowOf(periodKey: string): { periodStart: string; periodEnd: string } {
  const [year, month] = periodKey.split("-").map((part) => Number(part));
  if (year === undefined || month === undefined || month < 1 || month > 12) {
    throw new AccrualTemplateInputInvalidError(
      `the periodKey must be the monthly shape YYYY-MM — received ${periodKey}`,
      { periodKey },
    );
  }
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  return {
    periodStart: start.toISOString().slice(0, 10),
    periodEnd: end.toISOString().slice(0, 10),
  };
}

/** The [start, end] ISO window of the monthly period BEFORE a period
 * key — the reversal run's own accrual window (the run at period Q
 * reverses the accruals of Q−1). */
export function priorMonthWindow(periodKey: string): { periodStart: string; periodEnd: string; periodKey: string } {
  const [year, month] = periodKey.split("-").map((part) => Number(part));
  if (year === undefined || month === undefined || month < 1 || month > 12) {
    throw new AccrualTemplateInputInvalidError(
      `the periodKey must be the monthly shape YYYY-MM — received ${periodKey}`,
      { periodKey },
    );
  }
  const start = new Date(Date.UTC(year, month - 2, 1));
  const end = new Date(Date.UTC(year, month - 1, 0));
  return {
    periodKey: `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, "0")}`,
    periodStart: start.toISOString().slice(0, 10),
    periodEnd: end.toISOString().slice(0, 10),
  };
}

/** **THE BALANCE FLOOR** — the template's lines must carry Σ DR = Σ CR
 * EXACTLY (the mirror's own floor: a balanced accrual mirrors to a
 * balanced reversal by construction; the typed refusal otherwise). */
export function requireBalancedTemplateLines(lines: readonly AccrualTemplateLine[]): void {
  if (lines.length < 2) {
    throw new AccrualTemplateInputInvalidError(
      `the template needs >= 2 lines — received ${lines.length}`,
      { lineCount: lines.length },
    );
  }
  let debit = new Decimal(0);
  let credit = new Decimal(0);
  for (const line of lines) {
    const amount = new Decimal(line.amount);
    if (amount.lessThanOrEqualTo(0)) {
      throw new AccrualTemplateInputInvalidError(
        `every line amount must be > 0 — received ${line.amount}`,
        { amount: line.amount },
      );
    }
    if (line.direction === "DEBIT") {
      debit = debit.plus(amount);
    } else {
      credit = credit.plus(amount);
    }
  }
  if (!debit.eq(credit)) {
    throw new AccrualTemplateInputInvalidError(
      `the template lines are unbalanced — Σ DR ${debit.toFixed(4)} ≠ Σ CR ${credit.toFixed(4)} (the mirror law: a balanced accrual reverses to a balanced reversal BY CONSTRUCTION)`,
      { debitTotal: debit.toFixed(4), creditTotal: credit.toFixed(4) },
    );
  }
}

/** **THE MIRROR** — the accrual's legs with every direction swapped and
 * NOTHING else touched (the same accounts, the same amounts, the same
 * analytic stamps; the 4dp canonical money carried verbatim). */
export function mirrorTemplateLines(
  lines: readonly AccrualTemplateLine[],
): AccrualTemplateLine[] {
  return lines.map((line) => ({
    ...line,
    direction: line.direction === "DEBIT" ? ("CREDIT" as const) : ("DEBIT" as const),
  }));
}
