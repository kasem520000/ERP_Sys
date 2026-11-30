/**
 * PHASE-053 (W-52 — the unit-first law, 2026-11-30) THE REVALUATION
 * FOLD (A-03/D-07, G-68 — a PURE fold: no infrastructure, no SQL,
 * zero Date.now()): the per-account currency math, the run-journal
 * assembly with G-68's balancing, the auto-reversal pair, and the
 * hedge netting.
 *
 * THE PER-ACCOUNT MATH (`computeUnrealized`): an account's foreign
 * balance is carried at the BOOK rate (balance_base); at the period
 * end it revalues at the PERIOD-END rate — the unrealized delta is
 * the difference, exact at the canonical 4-dp scale:
 *   revalued_base = balance_foreign × period_end_rate
 *   unrealized    = revalued_base − balance_base
 * where balance_foreign = balance_base / book_rate (the carried
 * position's own foreign magnitude, recovered exactly).
 *
 * G-68 (`buildRunJournal`): every run's journal balances EXACTLY —
 * Σ DR = Σ CR over the assembled lines (the per-account adjustment
 * lines + the unrealized gain/loss counterpart lines). The fold
 * REFUSES to emit an unbalanced journal (the typed G-68_REFUSED
 * failure — the arithmetic that cannot balance is a bug, never a
 * posted run).
 *
 * THE AUTO-REVERSAL PAIR (`buildReversalPair`): the next period's own
 * paired entry — every line sign-inverted (the direction flipped, the
 * magnitudes identical), the reversal_of linkage the service layer
 * stamps. The platform's existing reversal machinery, computed here.
 *
 * THE HEDGE NETTING (`hedgeOffsetFor`): the ACTIVE hedges' net
 * position against a currency at the period-end rate — a LONG hedge
 * (buying the foreign notional forward) gains when the foreign
 * currency rises; a SHORT hedge loses; the offset is the exact signed
 * sum that nets into the run's per-currency unrealized.
 *
 * Decimal policy (ADR-0009): @erp/domain-core's exact Decimal over
 * canonical 4-dp strings — never binary floats.
 */

import { Decimal } from "@erp/domain-core";

/** A revaluation position input (the service layer's read of the
 * account's carried balance + the two rates). */
export interface RevaluationPositionInput {
  readonly accountId: string;
  readonly currencyCode: string;
  /** The carried base balance (canonical 4-dp string, signed). */
  readonly balanceBase: string;
  /** The book rate the balance was carried at (foreign per 1 base…
   * no — BASE per 1 foreign, the exchange_rates law: rate = base per
   * 1 foreign, INV-008). */
  readonly bookRate: string;
  /** The period-end rate (the delivered FX core's own row). */
  readonly periodEndRate: string;
}

/** The computed per-account figures (the fx_revaluation_lines row's
 * own shape). */
export interface RevaluationLineFigures {
  readonly accountId: string;
  readonly currencyCode: string;
  readonly revaluedBase: string;
  /** The SIGNED unrealized delta (positive = gain). */
  readonly unrealizedSigned: string;
}

export function dec(value: string): Decimal {
  return new Decimal(value);
}

function money(value: Decimal): string {
  return value.toFixed(4);
}

/** The per-account math (exact, 4 dp). */
export function computeUnrealized(position: RevaluationPositionInput): RevaluationLineFigures {
  const book = dec(position.bookRate);
  const end = dec(position.periodEndRate);
  const carried = dec(position.balanceBase);
  const foreign = carried.dividedBy(book);
  const revalued = foreign.times(end);
  const unrealized = revalued.minus(carried);
  return {
    accountId: position.accountId,
    currencyCode: position.currencyCode,
    revaluedBase: money(revalued),
    unrealizedSigned: money(unrealized),
  };
}

/** A hedge position input (the fx_hedge_contracts row's own shape). */
export interface HedgePositionInput {
  readonly currencyCode: string;
  readonly notionalAmount: string;
  readonly direction: "LONG" | "SHORT";
  readonly rate: string;
}

/** The hedge offset against a currency at the period-end rate: the
 * exact signed sum (LONG positive on a rising foreign, SHORT
 * negative) — the figure that nets into the run's per-currency
 * unrealized (the line's hedge_offset_base). */
export function hedgeOffsetFor(
  hedges: readonly HedgePositionInput[],
  currencyCode: string,
  periodEndRate: string,
): string {
  let total = new Decimal("0.0000");
  const end = dec(periodEndRate);
  for (const hedge of hedges) {
    if (hedge.currencyCode !== currencyCode) continue;
    const notional = dec(hedge.notionalAmount);
    const contracted = dec(hedge.rate);
    const delta = notional.times(end.minus(contracted));
    total = hedge.direction === "LONG" ? total.plus(delta) : total.minus(delta);
  }
  return money(total);
}

/** The assembled journal line (the posting engine's own input shape —
 * the direction/magnitude discipline, never signed amounts). */
export interface RunJournalLine {
  readonly accountId: string;
  readonly direction: "DEBIT" | "CREDIT";
  readonly amountBase: string;
  readonly memo: string;
}

/** G-68's typed refusal (the arithmetic that cannot balance). */
export interface G68Refused {
  readonly kind: "G68_REFUSED";
  readonly debitTotal: string;
  readonly creditTotal: string;
}

/**
 * Build the run's journal from the per-account unrealized figures:
 * each account's adjustment line (debit on a gain, credit on a loss)
 * + the counterpart lines on the unrealized gain/loss accounts. G-68:
 * the emitted journal balances EXACTLY or the fold refuses.
 */
export function buildRunJournal(
  lines: readonly RevaluationLineFigures[],
  unrealizedGainAccountId: string,
  unrealizedLossAccountId: string,
): { readonly journal: readonly RunJournalLine[]; readonly refusal: G68Refused | null } {
  const journal: RunJournalLine[] = [];
  let gainTotal = new Decimal("0.0000");
  let lossTotal = new Decimal("0.0000");
  for (const line of lines) {
    const unrealized = dec(line.unrealizedSigned);
    if (unrealized.isZero()) continue;
    if (unrealized.isPositive()) {
      // A gain: debit the account (its carried balance rises).
      journal.push({
        accountId: line.accountId,
        direction: "DEBIT",
        amountBase: money(unrealized),
        memo: `FX revaluation gain — ${line.currencyCode}`,
      });
      gainTotal = gainTotal.plus(unrealized);
    } else {
      const magnitude = unrealized.abs();
      journal.push({
        accountId: line.accountId,
        direction: "CREDIT",
        amountBase: money(magnitude),
        memo: `FX revaluation loss — ${line.currencyCode}`,
      });
      lossTotal = lossTotal.plus(magnitude);
    }
  }
  // The counterpart: the gains credited, the losses debited (the
  // unrealized gain/loss accounts the account purposes map).
  if (!gainTotal.isZero()) {
    journal.push({
      accountId: unrealizedGainAccountId,
      direction: "CREDIT",
      amountBase: money(gainTotal),
      memo: "FX revaluation — unrealized gain (counterpart)",
    });
  }
  if (!lossTotal.isZero()) {
    journal.push({
      accountId: unrealizedLossAccountId,
      direction: "DEBIT",
      amountBase: money(lossTotal),
      memo: "FX revaluation — unrealized loss (counterpart)",
    });
  }
  let debit = new Decimal("0.0000");
  let credit = new Decimal("0.0000");
  for (const line of journal) {
    if (line.direction === "DEBIT") debit = debit.plus(dec(line.amountBase));
    else credit = credit.plus(dec(line.amountBase));
  }
  if (!debit.eq(credit)) {
    return {
      journal: [],
      refusal: { kind: "G68_REFUSED", debitTotal: money(debit), creditTotal: money(credit) },
    };
  }
  return { journal, refusal: null };
}

/**
 * The auto-reversal pair (the next period's own entry): every line
 * sign-inverted — the direction flipped, the magnitudes identical,
 * the memos marked as the reversal. Balanced BY CONSTRUCTION (the
 * source journal balances; the inversion preserves the balance).
 */
export function buildReversalPair(journal: readonly RunJournalLine[]): readonly RunJournalLine[] {
  return journal.map((line) => ({
    accountId: line.accountId,
    direction: line.direction === "DEBIT" ? ("CREDIT" as const) : ("DEBIT" as const),
    amountBase: line.amountBase,
    memo: `Reversal — ${line.memo}`,
  }));
}
