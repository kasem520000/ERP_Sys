import { RecurringTemplateInputInvalidError } from "./recurring-invoice-errors";

/**
 * PHASE-068 (W-325 — T-07, CR-44): THE GENERIC RECURRING SALES-INVOICE
 * TEMPLATE'S PURE CYCLE DOMAIN (infrastructure-free, the accrual-pair +
 * allocation-grid discipline: dates as ISO calendar dates, deterministic
 * UTC math — never the host timezone, never a JS float near money).
 *
 * **THE REGISTER (the spec §2.6's own letter)**: a recurring invoice
 * template is customer + lines + cycle + validity — **NOT tied to a
 * service contract** (the contract-bound recurring billing stays the
 * shipped `contract_invoices` machinery of the 012/019 cluster —
 * extended, never re-implemented; this register is the generic surface).
 *
 * **THE HOUSE CALENDAR LAW (the clippedCalendarMonths convention)**: the
 * next run lands on the same day of the NEXT cycle period, CLIPPED to
 * that period's length — exactly one run per period, never a skipped
 * period (the standing JS `setUTCMonth` rolls 2026-01-31 + 1 month over
 * to 2026-03-03: the month-end overflow; the clipped advance lands
 * 2026-02-28). The cycle vocabulary is migration 0268 §1's own CHECK
 * band: DAILY · WEEKLY · MONTHLY · QUARTERLY · YEARLY.
 *
 * **THE PERIOD KEY (the cycle's own calendar bucket)** — the idempotency
 * key the runs ledger's unique floor binds (one run row per
 * (template, period_key) EVER, D-06 — the `contract_invoices` precedent
 * generalized): DAILY → `YYYY-MM-DD` · WEEKLY → `YYYY-Www` (the ISO
 * week) · MONTHLY → `YYYY-MM` · QUARTERLY → `YYYY-Qn` · YEARLY →
 * `YYYY`. Every shape fits the 0268 varchar(10) band.
 */

/** The cycle ladder (migration 0268 §1's own CHECK vocabulary —
 * ck_recurring_invoice_templates_cycle_values). */
export const RECURRING_CYCLES = [
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "QUARTERLY",
  "YEARLY",
] as const;
export type RecurringCycle = (typeof RECURRING_CYCLES)[number];

/** One template line — **THE SAME LINE SHAPE THE INVOICE AUTHORING
 * CONSUMES** (`SalesInvoiceService.create`'s `InvoiceLineInput`), minus
 * the one-shot links (the copy-document floor's own law: a delivery
 * invoices exactly once — `deliveryLineId`; a serialized unit issues
 * once — `serialIds`; a specific batch is one stock moment —
 * `batchId`): the recurring line is the durable charge (item or
 * account, description, qty, price, discount, tax code, note) and every
 * authoring floor re-runs at generation — the generated invoice is a
 * FRESH document through the standard create, never a clone of state. */
export interface RecurringTemplateLine {
  itemId: string | null;
  accountId: string | null;
  description: string | null;
  descriptionAr: string | null;
  qty: string;
  unitPrice: string;
  discountAmount: string | null;
  taxCodeId: string | null;
  note: string | null;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const QTY_RE = /^\d+(\.\d{1,6})?$/;
const PRICE_RE = /^\d+(\.\d{1,6})?$/;

/** The house integer-division law (the ADR-0009 Math.* ban's own
 * answer — the W-224 map-canvas / umm-alqura-construction precedent,
 * with the negative arm): pure integer arithmetic, never a JS float
 * rounding near a calendar bucket. */
function floorDiv(value: number, tile: number): number {
  const quotient = (value - (value % tile)) / tile;
  return quotient * tile > value ? quotient - 1 : quotient;
}

/** The exact week distance of two midnight-UTC Thursdays (both
 * operands whole multiples of the week — the floorDiv is the exact
 * quotient, never a rounded float). */
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** The ISO-calendar-date floor (the accrual/allocation convention:
 * shape + the real-calendar round-trip). */
export function recurringIsoDateFloor(value: string, field: string): string {
  if (
    typeof value !== "string" ||
    !ISO_DATE_RE.test(value) ||
    Number.isNaN(Date.parse(`${value}T00:00:00Z`))
  ) {
    throw new RecurringTemplateInputInvalidError(
      `the ${field} must be an ISO calendar date (YYYY-MM-DD) — received ${String(value)}`,
      { field, value: String(value) },
    );
  }
  return value;
}

/** The cycle floor (the 0268 CHECK band). */
export function requireCycle(cycle: string): RecurringCycle {
  if (!(RECURRING_CYCLES as readonly string[]).includes(cycle)) {
    throw new RecurringTemplateInputInvalidError(
      `the cycle must be one of ${RECURRING_CYCLES.join(" / ")} — received ${String(cycle)}`,
      { cycle: String(cycle) },
    );
  }
  return cycle as RecurringCycle;
}

/** The [year, week] of the ISO 8601 week calendar (the to_char
 * 'IYYY-"W"IW' convention — Monday the first day, week 1 the week of
 * the first Thursday; deterministic UTC math). */
function isoWeekOf(date: Date): { year: number; week: number } {
  const dayNr = (date.getUTCDay() + 6) % 7; // Monday=0 … Sunday=6
  const thursday = new Date(date.getTime());
  thursday.setUTCDate(thursday.getUTCDate() - dayNr + 3);
  const firstThursday = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 4));
  const firstDayNr = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNr + 3);
  const week = 1 + floorDiv(thursday.getTime() - firstThursday.getTime(), WEEK_MS);
  return { year: thursday.getUTCFullYear(), week };
}

/** **THE PERIOD KEY — the cycle's own calendar bucket of a run date**
 * (the runs ledger's idempotency key, D-06): DAILY → `YYYY-MM-DD` ·
 * WEEKLY → `YYYY-Www` (the ISO week) · MONTHLY → `YYYY-MM` ·
 * QUARTERLY → `YYYY-Qn` · YEARLY → `YYYY`. Exactly one generated
 * invoice per bucket per template — the replay the graceful SKIPPED on
 * the runs ledger, the concurrent double-fire the partial-unique skip
 * (the `contract_invoices` precedent generalized). */
export function periodKeyOfCycle(cycle: RecurringCycle, isoDate: string): string {
  const date = new Date(`${recurringIsoDateFloor(isoDate, "runDate")}T00:00:00Z`);
  const year = date.getUTCFullYear();
  switch (cycle) {
    case "DAILY":
      return isoDate;
    case "WEEKLY": {
      const { year: weekYear, week } = isoWeekOf(date);
      return `${weekYear}-W${String(week).padStart(2, "0")}`;
    }
    case "MONTHLY":
      return `${year}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    case "QUARTERLY":
      return `${year}-Q${floorDiv(date.getUTCMonth(), 3) + 1}`;
    case "YEARLY":
      return `${year}`;
  }
}

/** **THE CLIPPED CADENCE ADVANCE (the house calendar law)** — the next
 * run lands on the SAME day of the NEXT cycle period, clipped to that
 * period's length: exactly one run per period, never a skipped period
 * (DAILY +1 day · WEEKLY +7 days · MONTHLY +1 clipped month ·
 * QUARTERLY +3 clipped months · YEARLY +12 clipped months — the JS
 * month-end overflow [2026-01-31 → 2026-03-03] never happens; the
 * clipped advance lands 2026-02-28). */
export function nextRunOfCycle(cycle: RecurringCycle, from: string): string {
  const date = new Date(`${recurringIsoDateFloor(from, "nextRunDate")}T00:00:00Z`);
  const day = date.getUTCDate();
  let next: Date;
  if (cycle === "DAILY") {
    next = new Date(date.getTime() + 24 * 60 * 60 * 1000);
  } else if (cycle === "WEEKLY") {
    next = new Date(date.getTime() + 7 * 24 * 60 * 60 * 1000);
  } else {
    const monthStep = cycle === "MONTHLY" ? 1 : cycle === "QUARTERLY" ? 3 : 12;
    const firstOfNext = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + monthStep, 1),
    );
    const daysInNext = new Date(
      Date.UTC(firstOfNext.getUTCFullYear(), firstOfNext.getUTCMonth() + 1, 0),
    ).getUTCDate();
    next = new Date(
      Date.UTC(firstOfNext.getUTCFullYear(), firstOfNext.getUTCMonth(), Math.min(day, daysInNext)),
    );
  }
  return next.toISOString().slice(0, 10);
}

/** **THE LINE PAYLOAD FLOOR** — the same shape the invoice authoring
 * consumes, floored early at authoring (every authoring floor re-runs
 * at generation through the standard create — the early floor is the
 * honest authoring surface, never a bypass): each line targets exactly
 * one of item (stock/revenue) or account (service/charge) — the create's
 * own xor law — with a positive qty and a non-negative price. */
export function requireTemplateLines(lines: readonly RecurringTemplateLine[]): void {
  if (!Array.isArray(lines) || lines.length === 0) {
    throw new RecurringTemplateInputInvalidError(
      `the template needs at least one line — received ${Array.isArray(lines) ? lines.length : String(lines)}`,
      { lineCount: Array.isArray(lines) ? lines.length : -1 },
    );
  }
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]!;
    if ((line.itemId === null) === (line.accountId === null)) {
      throw new RecurringTemplateInputInvalidError(
        `line ${String(index + 1)} targets exactly one of item (stock/revenue) or account (service/charge) — the invoice authoring's own xor law`,
        { lineNo: index + 1 },
      );
    }
    if (typeof line.qty !== "string" || !QTY_RE.test(line.qty) || Number(line.qty) <= 0) {
      throw new RecurringTemplateInputInvalidError(
        `line ${String(index + 1)} qty must be positive (≤ 6dp) — received ${String(line.qty)}`,
        { lineNo: index + 1, qty: String(line.qty) },
      );
    }
    if (
      typeof line.unitPrice !== "string" ||
      !PRICE_RE.test(line.unitPrice) ||
      Number(line.unitPrice) < 0
    ) {
      throw new RecurringTemplateInputInvalidError(
        `line ${String(index + 1)} unit price must be non-negative — received ${String(line.unitPrice)}`,
        { lineNo: index + 1, unitPrice: String(line.unitPrice) },
      );
    }
  }
}
