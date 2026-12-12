import { describe, expect, it } from "vitest";

import {
  CREDIT_TRIGGER_AGED_DAYS,
  CREDIT_TRIGGER_EXPOSURE_RATIO,
  CREDIT_TRIGGER_ON_TIME_RATIO,
  deriveCreditScore,
  type CreditFactorBundle,
} from "../application/credit-scoring-service";

/**
 * PHASE-060 (W-187 — T-14, D-15) · `credit-scoring.spec` — THE PURE
 * DERIVATION'S OWN LAWS (the preview-parity class — the unit suite pins
 * every arm; the service never recomputes anywhere else):
 *
 * - the weighted fold: the three factors' points sum at the documented
 *   weights (40 payment behavior · 30 exposure · 30 aging);
 * - THE RENORMALIZATION LAW: an absent factor (no invoice history → the
 *   on-time null; no credit limit → the exposure null) NEVER punishes —
 *   the score renormalizes over the PRESENT weights;
 * - the aging factor is ALWAYS present (nothing owed → nothing aged →
 *   the full 30 — the honest best case);
 * - THE CLASS BANDS: A ≥ 85 · B ≥ 70 · C ≥ 50 · D < 50;
 * - THE TRIGGER LAWS: the exposure ≥ 90% floor, the aged-past-60-days
 *   bucket, the on-time < 60% floor (only when history exists), and the
 *   class-D catch-all — each fires its own named trigger, and a healthy
 *   partner fires NONE.
 */

function bundle(overrides: Partial<CreditFactorBundle> = {}): CreditFactorBundle {
  return {
    onTimeRatio: 1,
    invoiced: "1000.0000",
    settled: "1000.0000",
    settledOnTime: "1000.0000",
    openArBase: "0.0000",
    creditLimitBase: "10000.0000",
    exposureRatio: 0,
    aging: { current: "0.0000", d1_30: "0.0000", d31_60: "0.0000", d61_90: "0.0000", over90: "0.0000" },
    ...overrides,
  };
}

describe("PHASE-060 W-187 the credit derivation (T-14 — the pure laws)", () => {
  it("the healthy partner: all factors at their best — score 100, class A, no triggers", () => {
    const outcome = deriveCreditScore(bundle());
    expect(outcome.score).toBe(100);
    expect(outcome.scoreClass).toBe("A");
    expect(outcome.factors.triggers).toEqual([]);
    expect(outcome.factors.weights).toEqual({
      paymentBehavior: 40,
      exposure: 30,
      aging: 30,
      renormalizedOver: 100,
    });
  });

  it("the weighted fold: each factor lands its documented weight's points", () => {
    // on-time 50% → 20 of 40; exposure 50% → 15 of 30; nothing aged → 30.
    const outcome = deriveCreditScore(
      bundle({ onTimeRatio: 0.5, openArBase: "5000.0000", exposureRatio: 0.5 }),
    );
    expect(outcome.score).toBe(65); // 20 + 15 + 30
    expect(outcome.scoreClass).toBe("C");
  });

  it("THE RENORMALIZATION LAW: no invoice history never punishes — the fold rides the present weights", () => {
    // onTimeRatio null (no posted invoices in the window): 30 exposure +
    // 30 aging renormalized to the 100 scale.
    const outcome = deriveCreditScore(bundle({ onTimeRatio: null }));
    expect(outcome.score).toBe(100);
    expect(outcome.scoreClass).toBe("A");
    expect(outcome.factors.weights).toEqual({
      paymentBehavior: null,
      exposure: 30,
      aging: 30,
      renormalizedOver: 60,
    });
  });

  it("no credit limit set: the exposure factor renders null and renormalizes away", () => {
    const outcome = deriveCreditScore(bundle({ creditLimitBase: null, exposureRatio: null }));
    expect(outcome.score).toBe(100);
    expect(outcome.factors.weights).toEqual({
      paymentBehavior: 40,
      exposure: null,
      aging: 30,
      renormalizedOver: 70,
    });
  });

  it("the aging factor is ALWAYS present: nothing owed → nothing aged → the full 30", () => {
    const outcome = deriveCreditScore(bundle({ onTimeRatio: null, creditLimitBase: null, exposureRatio: null }));
    expect(outcome.score).toBe(100);
    expect(outcome.factors.weights.renormalizedOver).toBe(30);
  });

  it("the aged share: open AR aged past 30 days cuts the aging points proportionally", () => {
    // Half the open AR aged past 30 → aging 15 of 30.
    const outcome = deriveCreditScore(
      bundle({
        openArBase: "4000.0000",
        exposureRatio: 0.4,
        aging: { current: "2000.0000", d1_30: "0.0000", d31_60: "2000.0000", d61_90: "0.0000", over90: "0.0000" },
      }),
    );
    // 40 (on-time) + 30 * (1 - 0.4) = 18 + 15 = 73.
    expect(outcome.score).toBe(73);
    // The 31-60 bucket alone never fires the aged trigger (60 is the floor).
    expect(outcome.factors.triggers).toEqual([]);
  });

  it("THE CLASS BANDS: A ≥ 85 · B ≥ 70 · C ≥ 50 · D < 50 — pinned at the integer boundaries (half-up at 0dp)", () => {
    // With the exposure + aging factors at their best (60 points), the
    // on-time ratio moves the fold: 40·r + 60, recorded as the INTEGER
    // score (half-up at 0dp — 84.8 lands 85).
    expect(deriveCreditScore(bundle({ onTimeRatio: 0.625 })).score).toBe(85); // the A floor, exactly
    expect(deriveCreditScore(bundle({ onTimeRatio: 0.625 })).scoreClass).toBe("A");
    expect(deriveCreditScore(bundle({ onTimeRatio: 0.62 })).score).toBe(85); // 84.8 half-up
    expect(deriveCreditScore(bundle({ onTimeRatio: 0.5 })).score).toBe(80);
    expect(deriveCreditScore(bundle({ onTimeRatio: 0.5 })).scoreClass).toBe("B");
    expect(deriveCreditScore(bundle({ onTimeRatio: 0.25 })).score).toBe(70); // the B floor, exactly
    expect(deriveCreditScore(bundle({ onTimeRatio: 0.25 })).scoreClass).toBe("B");
    expect(deriveCreditScore(bundle({ onTimeRatio: 0.125 })).score).toBe(65); // the C band
    expect(deriveCreditScore(bundle({ onTimeRatio: 0.125 })).scoreClass).toBe("C");
    // The C floor, exactly: fully exposed + half paid on time.
    const cFloor = deriveCreditScore(
      bundle({ onTimeRatio: 0.5, openArBase: "10000.0000", exposureRatio: 1 }),
    );
    expect(cFloor.score).toBe(50);
    expect(cFloor.scoreClass).toBe("C");
    // D: below 50 needs the aging/exposure arms to bleed too.
    const dFloor = deriveCreditScore(
      bundle({
        onTimeRatio: 0,
        openArBase: "4000.0000",
        exposureRatio: 0.5,
        aging: { current: "0.0000", d1_30: "0.0000", d31_60: "4000.0000", d61_90: "0.0000", over90: "0.0000" },
      }),
    );
    expect(dFloor.score).toBe(15); // 0 + 15 + 0
    expect(dFloor.scoreClass).toBe("D");
  });

  it("THE TRIGGER LAWS: each threshold fires its own named trigger", () => {
    // Exposure at exactly 90% of the limit.
    const exposure = deriveCreditScore(bundle({ openArBase: "9000.0000", exposureRatio: 0.9 }));
    expect(exposure.factors.triggers).toContain("EXPOSURE_AT_LIMIT");
    expect(CREDIT_TRIGGER_EXPOSURE_RATIO).toBe(0.9);
    // An open item aged past 60 days (the 61-90 bucket).
    const aged = deriveCreditScore(
      bundle({
        openArBase: "1000.0000",
        exposureRatio: 0.1,
        aging: { current: "0.0000", d1_30: "0.0000", d31_60: "0.0000", d61_90: "1000.0000", over90: "0.0000" },
      }),
    );
    expect(aged.factors.triggers).toContain(`AGED_PAST_${CREDIT_TRIGGER_AGED_DAYS}_DAYS`);
    // The 90+ bucket fires the same trigger.
    const over90 = deriveCreditScore(
      bundle({
        openArBase: "1000.0000",
        exposureRatio: 0.1,
        aging: { current: "0.0000", d1_30: "0.0000", d31_60: "0.0000", d61_90: "0.0000", over90: "1000.0000" },
      }),
    );
    expect(over90.factors.triggers).toContain(`AGED_PAST_${CREDIT_TRIGGER_AGED_DAYS}_DAYS`);
    // The on-time floor (only when history exists).
    const late = deriveCreditScore(bundle({ onTimeRatio: 0.59 }));
    expect(late.factors.triggers).toContain("ON_TIME_BELOW_FLOOR");
    expect(CREDIT_TRIGGER_ON_TIME_RATIO).toBe(0.6);
    // No history → the on-time trigger NEVER fires.
    const noHistory = deriveCreditScore(bundle({ onTimeRatio: null }));
    expect(noHistory.factors.triggers).not.toContain("ON_TIME_BELOW_FLOOR");
  });

  it("THE CLASS-D CATCH-ALL: a D score always fires the review trigger", () => {
    const outcome = deriveCreditScore(
      bundle({
        onTimeRatio: 0.2,
        openArBase: "10000.0000",
        exposureRatio: 1,
        aging: { current: "0.0000", d1_30: "0.0000", d31_60: "0.0000", d61_90: "0.0000", over90: "10000.0000" },
      }),
    );
    // 8 + 0 + 0 = 8 → D.
    expect(outcome.scoreClass).toBe("D");
    expect(outcome.factors.triggers).toContain("CLASS_D");
    expect(outcome.factors.triggers).toContain("EXPOSURE_AT_LIMIT");
    expect(outcome.factors.triggers).toContain(`AGED_PAST_${CREDIT_TRIGGER_AGED_DAYS}_DAYS`);
    expect(outcome.factors.triggers).toContain("ON_TIME_BELOW_FLOOR");
  });

  it("the clamp: over-limit exposure and out-of-range ratios never leave [0,1]", () => {
    const over = deriveCreditScore(bundle({ openArBase: "20000.0000", exposureRatio: 2 }));
    // 40 + 0 + 30 = 70 (the exposure floor is 0, never negative).
    expect(over.score).toBe(70);
  });
});
