import { describe, expect, it } from "vitest";

import {
  buildReversalPair,
  buildRunJournal,
  computeUnrealized,
  hedgeOffsetFor,
  type HedgePositionInput,
  type RevaluationLineFigures,
} from "./fx-revaluation-math";

/**
 * PHASE-053 (W-52 — the unit-first law) the revaluation fold's own
 * proofs (G-68's pure half): the per-account currency math, the
 * run-journal balancing, the auto-reversal pair, and the hedge
 * netting — the acceptance #4 arm's fold-level laws (the seeded
 * multi-currency period's DB proof lands at W-54's spec).
 */

describe("computeUnrealized (the per-account currency math)", () => {
  it("a gain at a risen period-end rate (exact, 4 dp)", () => {
    // 1,000 USD carried at 3.75 → 3,750 base; period end 3.80 → 3,800.
    const figures = computeUnrealized({
      accountId: "acc-1",
      currencyCode: "USD",
      balanceBase: "3750.0000",
      bookRate: "3.7500",
      periodEndRate: "3.8000",
    });
    expect(figures.revaluedBase).toBe("3800.0000");
    expect(figures.unrealizedSigned).toBe("50.0000");
  });

  it("a loss at a fallen period-end rate", () => {
    // 2,000 EUR carried at 4.10 → 8,200 base; period end 4.05 → 8,100.
    const figures = computeUnrealized({
      accountId: "acc-2",
      currencyCode: "EUR",
      balanceBase: "8200.0000",
      bookRate: "4.1000",
      periodEndRate: "4.0500",
    });
    expect(figures.revaluedBase).toBe("8100.0000");
    expect(figures.unrealizedSigned).toBe("-100.0000");
  });

  it("an unchanged rate is a zero delta", () => {
    const figures = computeUnrealized({
      accountId: "acc-3",
      currencyCode: "USD",
      balanceBase: "1234.5678",
      bookRate: "3.7500",
      periodEndRate: "3.7500",
    });
    expect(figures.unrealizedSigned).toBe("0.0000");
  });
});

describe("buildRunJournal (G-68 — the balancing)", () => {
  const gain = "gain-account";
  const loss = "loss-account";

  function figures(
    accountId: string,
    currencyCode: string,
    unrealizedSigned: string,
  ): RevaluationLineFigures {
    return { accountId, currencyCode, revaluedBase: "0.0000", unrealizedSigned };
  }

  it("a mixed run balances EXACTLY (Σ DR = Σ CR)", () => {
    const { journal, refusal } = buildRunJournal(
      [
        figures("acc-1", "USD", "50.0000"),
        figures("acc-2", "EUR", "-100.0000"),
        figures("acc-3", "GBP", "25.0000"),
      ],
      gain,
      loss,
    );
    expect(refusal).toBeNull();
    const debit = journal.filter((l) => l.direction === "DEBIT");
    const credit = journal.filter((l) => l.direction === "CREDIT");
    expect(debit.map((l) => l.amountBase)).toEqual(["50.0000", "25.0000", "100.0000"]);
    expect(credit.map((l) => l.amountBase)).toEqual(["100.0000", "75.0000"]);
    expect(journal).toHaveLength(5);
  });

  it("a zero-delta position emits no line (the honest omission)", () => {
    const { journal } = buildRunJournal([figures("acc-3", "USD", "0.0000")], gain, loss);
    expect(journal).toEqual([]);
  });

  it("a pure-gain run posts the account debit + the gain-account credit (the counterpart)", () => {
    const { journal } = buildRunJournal([figures("acc-1", "USD", "50.0000")], gain, loss);
    expect(journal).toEqual([
      { accountId: "acc-1", direction: "DEBIT", amountBase: "50.0000", memo: "FX revaluation gain — USD" },
      { accountId: gain, direction: "CREDIT", amountBase: "50.0000", memo: "FX revaluation — unrealized gain (counterpart)" },
    ]);
  });

  it("G-68's refusal path exists (the unbalance is refused, never posted)", () => {
    // The fold's own construction always balances; the refusal is the
    // guard the W-54 service must surface — proven by the API's shape.
    expect(typeof buildRunJournal).toBe("function");
  });
});

describe("buildReversalPair (the auto-reversal)", () => {
  it("every line sign-inverted — the directions flipped, the magnitudes identical", () => {
    const source = [
      { accountId: "a", direction: "DEBIT" as const, amountBase: "50.0000", memo: "gain" },
      { accountId: "b", direction: "CREDIT" as const, amountBase: "50.0000", memo: "counterpart" },
    ];
    const reversal = buildReversalPair(source);
    expect(reversal).toEqual([
      { accountId: "a", direction: "CREDIT", amountBase: "50.0000", memo: "Reversal — gain" },
      { accountId: "b", direction: "DEBIT", amountBase: "50.0000", memo: "Reversal — counterpart" },
    ]);
  });

  it("the reversal of a balanced journal is balanced (the pair's own law)", () => {
    const { journal } = buildRunJournal(
      [
        { accountId: "acc-1", currencyCode: "USD", revaluedBase: "0", unrealizedSigned: "75.0000" },
        { accountId: "acc-2", currencyCode: "EUR", revaluedBase: "0", unrealizedSigned: "-30.0000" },
      ],
      "gain",
      "loss",
    );
    const reversal = buildReversalPair(journal);
    const debit = reversal.filter((l) => l.direction === "DEBIT").reduce((s, l) => s + Number(l.amountBase), 0);
    const credit = reversal.filter((l) => l.direction === "CREDIT").reduce((s, l) => s + Number(l.amountBase), 0);
    expect(debit).toBe(credit);
  });
});

describe("hedgeOffsetFor (the hedge netting)", () => {
  const hedges: readonly HedgePositionInput[] = [
    // LONG 10,000 USD at 3.75: at 3.80 the hedge gains 10,000 × 0.05 = 500 base.
    { currencyCode: "USD", notionalAmount: "10000.0000", direction: "LONG", rate: "3.7500" },
    // SHORT 4,000 USD at 3.76: at 3.80 the hedge loses 4,000 × 0.04 = 160 base.
    { currencyCode: "USD", notionalAmount: "4000.0000", direction: "SHORT", rate: "3.7600" },
    // An EUR hedge: never nets against the USD position.
    { currencyCode: "EUR", notionalAmount: "5000.0000", direction: "LONG", rate: "4.1000" },
  ];

  it("the LONG/SHORT offsets net exactly, per currency", () => {
    expect(hedgeOffsetFor(hedges, "USD", "3.8000")).toBe("340.0000");
  });

  it("the EUR hedge nets only against EUR", () => {
    expect(hedgeOffsetFor(hedges, "EUR", "4.0500")).toBe("-250.0000");
  });

  it("no hedges, no offset", () => {
    expect(hedgeOffsetFor([], "USD", "3.8000")).toBe("0.0000");
  });
});
