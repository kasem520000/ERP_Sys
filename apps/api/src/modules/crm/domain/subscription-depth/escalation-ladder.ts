import { Decimal } from "@erp/domain-core";

/**
 * PHASE-068 (W-327 — T-09, CR-44) · `subscription-depth` — **THE
 * ESCALATION LADDER DOMAIN (the pure pricing law, D-05 future-only +
 * the OQ-002 discipline)**: one effective-dated price-escalation
 * clause per service contract, its ladder applied to a base price at a
 * target date:
 *
 * - **FIXED_STEP** — a % (`stepPercent`, compounding) or an absolute
 *   (`stepAmount`, additive) step at each **ANNUAL** anniversary or
 *   each **PERIOD** (monthly boundary) from the clause's effective
 *   date: the FIRST step lands at the effective date itself («the
 *   escalation applies to the contract's pricing FROM its effective
 *   date» — the plan's own letter), the ladder compounds forward;
 * - **INDEXED** — escalates by an index factor: **a user-supplied
 *   effective-dated input, SOURCED** (`indexSource` — the
 *   no-fabricated-rates law: the factor never travels without its
 *   source label; a later factor is a new authoring act at its own
 *   effective date, each act re-pricing the tail from ITS date).
 *
 * The ladder's MONEY law: every escalated price lands at 4dp
 * HALF-UP (the house precision law, the salesLineNetAmount class —
 * `@erp/domain-core` Decimal end to end, no float ever).
 *
 * THE FUTURE-ONLY LAW (D-05): the ladder is evaluated per target date
 * — a date BEFORE the effective date returns the base unchanged (the
 * pre-effective-date billing stays at the old price); the re-price act
 * (the service layer) touches ONLY the unposted PLANNED tail from the
 * effective date, posted INVOICED history is never rewritten.
 */

/** The clause kinds (migration 0271's own CHECK vocabulary). */
export type EscalationKind = "FIXED_STEP" | "INDEXED";

/** The FIXED_STEP ladder's step cadence (each anniversary | each
 * billing period). */
export type EscalationCadence = "ANNUAL" | "PERIOD";

/** The stored clause (the 0271 columns' projection — all NULL kind =
 * no clause). */
export interface EscalationClause {
  readonly kind: EscalationKind;
  /** ISO calendar date — the clause's own effective date. */
  readonly effectiveDate: string;
  /** FIXED_STEP only (null on INDEXED). */
  readonly cadence: EscalationCadence | null;
  /** FIXED_STEP % — compounding (null when the absolute step rides). */
  readonly stepPercent: string | null;
  /** FIXED_STEP absolute step — additive (null when the % rides). */
  readonly stepAmount: string | null;
  /** INDEXED — the user-supplied effective-dated factor. */
  readonly indexFactor: string | null;
  /** INDEXED — the factor's own source label (never fabricated). */
  readonly indexSource: string | null;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const RATE6_RE = /^\d+(\.\d{1,6})?$/;
const MONEY4_RE = /^\d+(\.\d{1,4})?$/;

/** UTC-safe calendar parts of an ISO date. */
function partsOf(iso: string): { year: number; month: number; day: number } {
  return {
    year: Number(iso.slice(0, 4)),
    month: Number(iso.slice(5, 7)),
    day: Number(iso.slice(8, 10)),
  };
}

/** Whole calendar months from `from` to `to` (both ISO dates,
 * `from <= to` — the clipped-calendar law's own arithmetic: 2026-01-15
 * → 2026-02-14 is 0 months, → 2026-02-15 is 1). */
export function calendarMonthsBetween(from: string, to: string): number {
  const a = partsOf(from);
  const b = partsOf(to);
  const months = (b.year - a.year) * 12 + (b.month - a.month);
  return b.day < a.day ? months - 1 : months;
}

/** A valid ISO calendar date or null (the canonical floor). */
export function escalationIsoDate(raw: string): string | null {
  if (!DATE_RE.test(raw) || Number.isNaN(Date.parse(`${raw}T00:00:00Z`))) return null;
  return raw;
}

/** The clause-shape floor (the authoring validation — mirrors migration
 * 0271's CHECKs at the service boundary): returns the normalized clause
 * or the typed refusal's reason (the caller renders the typed error). */
export function normalizeEscalationClause(input: {
  kind: string;
  effectiveDate: string;
  cadence?: string | null;
  stepPercent?: string | null;
  stepAmount?: string | null;
  indexFactor?: string | null;
  indexSource?: string | null;
}): { clause: EscalationClause } | { reason: string } {
  if (input.kind !== "FIXED_STEP" && input.kind !== "INDEXED") {
    return { reason: `the escalation kind must be FIXED_STEP or INDEXED — received ${input.kind}` };
  }
  if (escalationIsoDate(input.effectiveDate) === null) {
    return { reason: `the effectiveDate must be an ISO calendar date (YYYY-MM-DD): ${input.effectiveDate}` };
  }
  if (input.kind === "INDEXED") {
    if (input.indexFactor === undefined || input.indexFactor === null || !RATE6_RE.test(input.indexFactor)) {
      return {
        reason: `an INDEXED clause requires an indexFactor — a positive decimal (≤ 6dp), user-supplied: ${String(input.indexFactor)}`,
      };
    }
    if (new Decimal(input.indexFactor).lessThanOrEqualTo(0)) {
      return { reason: `the indexFactor must be positive — received ${input.indexFactor}` };
    }
    const source = (input.indexSource ?? "").trim();
    if (source.length < 1 || source.length > 200) {
      return {
        reason:
          "an INDEXED clause requires its source label (1..200 characters) — the factor is a user-supplied effective-dated input, never a fabricated index number",
      };
    }
    return {
      clause: {
        kind: "INDEXED",
        effectiveDate: input.effectiveDate,
        cadence: null,
        stepPercent: null,
        stepAmount: null,
        indexFactor: new Decimal(input.indexFactor).toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toFixed(6),
        indexSource: source,
      },
    };
  }
  // FIXED_STEP — exactly one step shape (a % or an absolute step).
  const cadence = input.cadence ?? null;
  if (cadence !== "ANNUAL" && cadence !== "PERIOD") {
    return {
      reason: `a FIXED_STEP clause requires its cadence (ANNUAL — each anniversary · PERIOD — each billing period): ${String(cadence)}`,
    };
  }
  const percent = input.stepPercent ?? null;
  const amount = input.stepAmount ?? null;
  const percentPresent = percent !== null && percent !== "";
  const amountPresent = amount !== null && amount !== "";
  if (percentPresent === amountPresent) {
    return {
      reason:
        "a FIXED_STEP clause carries EXACTLY ONE step shape — stepPercent (a compounding %) or stepAmount (an absolute additive step), never both, never neither",
    };
  }
  if (percentPresent) {
    if (!RATE6_RE.test(percent!) || new Decimal(percent!).lessThanOrEqualTo(0)) {
      return { reason: `the stepPercent must be a positive decimal (≤ 6dp): ${percent}` };
    }
  }
  if (amountPresent && (!MONEY4_RE.test(amount!) || new Decimal(amount!).lessThanOrEqualTo(0))) {
    return { reason: `the stepAmount must be a positive decimal (≤ 4dp): ${amount}` };
  }
  return {
    clause: {
      kind: "FIXED_STEP",
      effectiveDate: input.effectiveDate,
      cadence,
      stepPercent: percentPresent
        ? new Decimal(percent!).toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toFixed(6)
        : null,
      stepAmount: amountPresent
        ? new Decimal(amount!).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4)
        : null,
      indexFactor: null,
      indexSource: null,
    },
  };
}

/** The number of ladder steps that have landed by a target date (the
 * first step AT the effective date; 0 before it — the effective-dating
 * floor). */
export function escalationStepsUpTo(clause: EscalationClause, targetDate: string): number {
  if (targetDate < clause.effectiveDate) return 0;
  if (clause.kind === "INDEXED") return 1;
  const months = calendarMonthsBetween(clause.effectiveDate, targetDate);
  const cadenceMonths = clause.cadence === "ANNUAL" ? 12 : 1;
  // ADR-0009: the integer step count rides the Decimal floor (the
  // free-goods-service precedent — no float division ever).
  return new Decimal(months).div(cadenceMonths).floor().toNumber() + 1;
}

/** The ladder factor at a target date (the multiplicative clauses —
 * FIXED_STEP % and INDEXED; the factor rides full precision into the
 * price fold; a pre-effective-date target returns 1). */
export function escalationFactorAt(clause: EscalationClause, targetDate: string): Decimal {
  const steps = escalationStepsUpTo(clause, targetDate);
  if (steps === 0) return new Decimal(1);
  if (clause.kind === "INDEXED") return new Decimal(clause.indexFactor!);
  if (clause.stepPercent !== null) {
    // Compounding: (1 + p/100)^steps.
    return new Decimal(1).plus(new Decimal(clause.stepPercent).div(100)).pow(steps);
  }
  return new Decimal(1);
}

/** The escalated price of a base at a target date (the MONEY law: 4dp
 * HALF-UP — the house precision law; FIXED_STEP absolute steps are
 * additive, everything else multiplicative; a pre-effective-date
 * target returns the base unchanged — the effective-dating floor). */
export function escalatedPriceAt(
  clause: EscalationClause,
  base: string,
  targetDate: string,
): string {
  const steps = escalationStepsUpTo(clause, targetDate);
  if (steps === 0) return new Decimal(base).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
  if (clause.kind === "FIXED_STEP" && clause.stepAmount !== null) {
    return new Decimal(base)
      .plus(new Decimal(clause.stepAmount).times(steps))
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
  }
  return new Decimal(base)
    .times(escalationFactorAt(clause, targetDate))
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
    .toFixed(4);
}
