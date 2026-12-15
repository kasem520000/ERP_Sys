/**
 * PHASE-063 (W-238 — T-08, D-06 + D-07 + DF-10): THE ISLAMIC FINANCE
 * DOMAIN — the pure shape laws of the murabaha/tawarruq instrument
 * pack (the 0230 registers' own laws re-expressed at the seam):
 *
 * - THE STRUCTURE LAW: an instrument is a murabaha (cost-plus disclosed
 *   markup) or a tawarruq (the commodity-deferred-sale shape) product
 *   TEMPLATE binding THREE pairwise-distinct account refs to the chart
 *   of accounts — the cost account (the goods' carrying account), the
 *   markup-receivable account (the customer's deferred receivable at
 *   cost + FIXED markup), and the Islamic-finance-profit account (the
 *   fixed markup recognized ONCE as profit, never re-valued with time).
 *   The three refs are pairwise distinct by construction (G-79's own
 *   shape — the 0230 CHECK floor re-expressed at the seam).
 * - THE NO-INTEREST LAW (G-79 — this phase's own golden, landing ATOMIC
 *   with THIS writer): every murabaha/tawarruq posting set is
 *   interest-free BY CONSTRUCTION — cost + fixed markup posts to the
 *   designated markup-receivable and Islamic-finance-profit accounts,
 *   ZERO postings to any interest-bearing purpose, and the deferred
 *   installment markup is recognized ONCE as fixed profit and NEVER
 *   re-valued with time. No interest-bearing structure exists in the
 *   pack (the phase doc's own design law); the platform ships
 *   accounting structures, NOT religious rulings (the Sharia-board
 *   disclaimer on every surface is W-239's letter).
 * - THE SOD LAW (the phase doc's own law: creator ≠ poster): the
 *   AUTHORING plane (the products register, the contracts, the
 *   installment schedules) and the POSTING plane (the posting act
 *   through the standing engine) are SEPARATED twice — at the
 *   permission plane (localization.islamic-finance.manage vs
 *   localization.islamic-finance.post, the 0231-seeded keys) AND at the
 *   register plane (the contract's own created_by stamp: the creator
 *   never posts what they authored — the service's typed refusal).
 * - THE SCHEDULE LAW: the installment schedule is DERIVED at authoring
 *   from (cost, fixed markup, count, start) — Decimal-exact at 4dp
 *   with the REMAINDER ON THE LAST installment (the house discipline:
 *   Σ installments = cost + markup to the cent, never a rounding
 *   drift), each installment carrying the cost/markup/total split with
 *   the murabaha identity at its own floor (total = cost + markup —
 *   the 0230 CHECK), monthly due dates from the commencement date.
 * - THE LIFECYCLE: the product register active → retired (the template
 *   board; a retired template never authors new contracts); the
 *   contract draft → active (ONLY through the posting act — the SoD
 *   stamps land with the journal) → completed (when the last
 *   installment settles) · draft → cancelled (the author's abort — an
 *   ACTIVE contract is NEVER cancelled through this machine: its
 *   journals reverse through the standing engine's reversal flow, the
 *   reversals-only undo law); the installment scheduled → paid (the
 *   settle act) with paid_on.
 */
import { Decimal } from "@erp/domain-core";

/** The instrument structures (the 0230 CHECK re-expressed at the seam). */
export const ISLAMIC_FINANCE_STRUCTURES = ["murabaha", "tawarruq"] as const;
export type IslamicFinanceStructure = (typeof ISLAMIC_FINANCE_STRUCTURES)[number];

/** The product-template lifecycle (the 0230 CHECK re-expressed). */
export const ISLAMIC_FINANCE_PRODUCT_STATUSES = ["active", "retired"] as const;
export type IslamicFinanceProductStatus = (typeof ISLAMIC_FINANCE_PRODUCT_STATUSES)[number];

/** The contract lifecycle (the 0230 CHECK re-expressed). */
export const ISLAMIC_FINANCE_CONTRACT_STATUSES = [
  "draft",
  "active",
  "completed",
  "cancelled",
] as const;
export type IslamicFinanceContractStatus = (typeof ISLAMIC_FINANCE_CONTRACT_STATUSES)[number];

/** The installment lifecycle (the 0230 CHECK re-expressed). */
export const ISLAMIC_FINANCE_INSTALLMENT_STATUSES = [
  "scheduled",
  "due",
  "paid",
  "waived",
  "cancelled",
] as const;
export type IslamicFinanceInstallmentStatus =
  (typeof ISLAMIC_FINANCE_INSTALLMENT_STATUSES)[number];

/**
 * The contract lifecycle's legal transitions (the frozen machine): the
 * ONLY entry into `active` is the POSTING ACT (draft → active with the
 * SoD stamps + the engine's journal set); `completed` lands when the
 * last installment settles; `cancelled` is the DRAFT abort alone — an
 * active contract's journals reverse through the standing engine
 * (the reversals-only undo law), never a register flip.
 */
export const ISLAMIC_FINANCE_CONTRACT_TRANSITIONS: Readonly<
  Record<IslamicFinanceContractStatus, readonly IslamicFinanceContractStatus[]>
> = Object.freeze({
  draft: ["active", "cancelled"],
  active: ["completed"],
  completed: [],
  cancelled: [],
});

/** The family's feature flag (W-230's closed catalog, CONSUMED at the
 * controller's RequireFeature — never re-registered; the 0231 spelling
 * carries the underscore). */
export const ISLAMIC_FINANCE_FEATURE_FLAG = "localization.islamic_finance";

/** The family's two 0231-seeded permission keys (consumed, never
 * re-registered): the AUTHORING plane vs the SoD POSTER key. */
export const ISLAMIC_FINANCE_MANAGE_KEY = "localization.islamic-finance.manage";
export const ISLAMIC_FINANCE_POST_KEY = "localization.islamic-finance.post";

/** The honest ceilings (the 0230 CHECK floors re-expressed at the
 * seam, so the refusal message carries the law's own voice). */
export const ISLAMIC_FINANCE_MAX_INSTALLMENTS = 480;

/** One derived installment (the schedule law's own shape). */
export interface DerivedInstallment {
  readonly seqNo: number;
  /** ISO date — the month-anniversary due date (clamped to the month's
   * own last day: a 31st commencement never rolls into the next month). */
  readonly dueDate: string;
  /** The cost share (Decimal-exact at 4dp; the remainder on the last). */
  readonly costAmount: string;
  /** The fixed-markup share (recognized proportionally across the
   * schedule; the TOTAL markup is fixed at authoring and NEVER
   * re-valued with time). */
  readonly markupAmount: string;
  /** cost + markup (the murabaha identity per installment). */
  readonly totalAmount: string;
}

/** The ISO date shape (the 0230 date columns re-expressed). */
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** A uuid shape (the FK floors at the seam). */
const UUID_RE =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
/** Money, non-negative, at most 4dp (ADR-0009 — no binary floats). */
const MONEY_RE = /^\d+(\.\d{1,4})?$/;

/** True when a value is a real ISO calendar date (YYYY-MM-DD) — the
 * UTC round-trip check (a rolled-over date like 2026-02-30 is NOT a
 * calendar date). */
export function isIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }
  return (
    parsed.getUTCFullYear() === Number.parseInt(value.slice(0, 4), 10) &&
    parsed.getUTCMonth() === Number.parseInt(value.slice(5, 7), 10) - 1 &&
    parsed.getUTCDate() === Number.parseInt(value.slice(8, 10), 10)
  );
}

/** True when a value is a uuid-shaped string. */
export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

/** True when a value is a non-negative money string at most 4dp. */
export function isMoney(value: string): boolean {
  return MONEY_RE.test(value);
}

/**
 * Month addition with day clamping (pure — the schedule's due-date
 * engine): 2026-01-31 + 1 month = 2026-02-28 (never a roll-over into
 * March). The commencement date's own day-of-month is preserved
 * whenever the target month has it.
 */
export function addMonthsClamped(isoDate: string, months: number): string {
  const year = Number.parseInt(isoDate.slice(0, 4), 10);
  const month = Number.parseInt(isoDate.slice(5, 7), 10); // 1…12
  const day = Number.parseInt(isoDate.slice(8, 10), 10);
  const total = (year * 12 + (month - 1)) + months;
  // Pure integer arithmetic (ADR-0009's spirit extends past money: no
  // floating-point rounding anywhere in the pack; total is ≥ 0 for
  // every real date, so the remainder fold IS the floor).
  const targetYear = (total - (total % 12)) / 12;
  const targetMonth = (total % 12) + 1; // 1…12
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const targetDay = Math.min(day, lastDay);
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(targetDay).padStart(2, "0")}`;
}

/**
 * THE SCHEDULE DERIVATION (pure; exported for the unit battery + the
 * G-79 golden): N installments, the first due one month after the
 * commencement date, each carrying the cost/markup/total split with
 * the murabaha identity at its own floor (total = cost + markup — the
 * 0230 CHECK), the per-leg amounts Decimal-exact at 4dp with the
 * REMAINDER ON THE LAST installment (Σ cost shares = cost EXACTLY ·
 * Σ markup shares = markup EXACTLY · Σ totals = cost + markup EXACTLY
 * — never a rounding drift), the due dates the month-anniversaries of
 * the commencement (clamped). The markup is split PROPORTIONALLY
 * across the schedule (the same remainder law) — it is FIXED at
 * authoring (the total never moves with time; G-79's own
 * never-re-valued letter) and recognized ONCE as profit at the
 * posting act, never per-installment.
 */
export function deriveInstallmentSchedule(input: {
  structure: IslamicFinanceStructure;
  costAmount: string;
  markupAmount: string;
  installmentCount: number;
  startDate: string;
}): DerivedInstallment[] {
  const count = input.installmentCount;
  if (!Number.isInteger(count) || count < 1 || count > ISLAMIC_FINANCE_MAX_INSTALLMENTS) {
    throw new Error(
      `deriveInstallmentSchedule: installmentCount must be an integer 1…${ISLAMIC_FINANCE_MAX_INSTALLMENTS} — received ${String(count)}`,
    );
  }
  void input.structure; // the split law is structure-independent (the
  // murabaha identity binds BOTH structures — the 0230 CHECK).
  const cost = new Decimal(input.costAmount);
  const markup = new Decimal(input.markupAmount);
  const schedule: DerivedInstallment[] = [];
  let costLeft = cost;
  let markupLeft = markup;
  for (let seq = 1; seq <= count; seq += 1) {
    const last = seq === count;
    const costShare = last
      ? costLeft.toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      : cost.dividedBy(count).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    const markupShare = last
      ? markupLeft.toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      : markup.dividedBy(count).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
    if (!last) {
      costLeft = costLeft.minus(costShare);
      markupLeft = markupLeft.minus(markupShare);
    }
    schedule.push({
      seqNo: seq,
      dueDate: addMonthsClamped(input.startDate, seq),
      costAmount: costShare.toFixed(4),
      markupAmount: markupShare.toFixed(4),
      totalAmount: costShare.plus(markupShare).toFixed(4),
    });
  }
  return schedule;
}

/**
 * THE G-79 RECOGNITION JOURNAL'S OWN SHAPE (pure; the posting template
 * the service posts through the STANDING engine — never a second
 * posting path): ONE journal per contract post —
 *
 *   DR the designated markup-receivable account   at cost + markup
 *   CR the designated cost account                at cost
 *   CR the designated Islamic-finance-profit      at markup
 *
 * (the murabaha recognition: the deferred receivable booked at the
 * full sale amount, the goods' cost carried out, the FIXED markup
 * recognized ONCE as profit — zero interest by construction: no line
 * exists outside the product's three designated accounts, and nothing
 * in the set depends on time). Exported for the G-79 golden suite.
 */
export interface G79RecognitionLegs {
  readonly receivableAmount: string;
  readonly costAmount: string;
  readonly profitAmount: string;
}

/** The recognition legs at the contract's own amounts (Decimal-exact
 * at 4dp; Σ debit = Σ credit by construction). */
export function g79RecognitionLegs(input: {
  costAmount: string;
  markupAmount: string;
}): G79RecognitionLegs {
  const cost = new Decimal(input.costAmount);
  const markup = new Decimal(input.markupAmount);
  return {
    receivableAmount: cost.plus(markup).toFixed(4),
    costAmount: cost.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
    profitAmount: markup.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4),
  };
}
