import { describe, expect, it } from "vitest";

import {
  checkPairing,
  checkZeroSum,
  convertAtDocumentRate,
  remainingAfterApplication,
  type NettingApplicationRow,
} from "./netting-math";

/**
 * PHASE-053 (W-52 — the unit-first law) the netting fold's own proofs
 * (G-69's pure half): the zero-sum, the pairing law, the partial
 * carry, and the document-rate conversion — the acceptance #6 arm's
 * fold-level laws (the dual-role partner's DB proof lands at W-56's
 * spec).
 */

function rows(...entries: readonly [string, "AR" | "AP", string][]): NettingApplicationRow[] {
  return entries.map(([pairKey, side, appliedAmount]) => ({
    side,
    pairKey,
    appliedAmount,
    appliedBase: appliedAmount,
  }));
}

describe("checkZeroSum (G-69 — the zero-sum on both subledgers)", () => {
  it("the balanced pair passes (the AR Σ = the AP Σ)", () => {
    const result = checkZeroSum(rows(["p1", "AR", "100.0000"], ["p1", "AP", "100.0000"]));
    expect(result.ok).toBe(true);
    expect(result.arSum).toBe("100.0000");
    expect(result.apSum).toBe("100.0000");
    expect(result.refusal).toBeNull();
  });

  it("multiple pairs on both sides sum together (the document's own figure)", () => {
    const result = checkZeroSum(
      rows(
        ["p1", "AR", "60.0000"],
        ["p2", "AR", "40.0000"],
        ["p1", "AP", "70.0000"],
        ["p2", "AP", "30.0000"],
      ),
    );
    expect(result.ok).toBe(true);
    expect(result.arSum).toBe("100.0000");
    expect(result.apSum).toBe("100.0000");
  });

  it("the mismatch is the typed G69_REFUSED naming both sums (never a silent trim)", () => {
    const result = checkZeroSum(rows(["p1", "AR", "100.0000"], ["p1", "AP", "99.0000"]));
    expect(result.ok).toBe(false);
    expect(result.refusal).toEqual({
      kind: "G69_REFUSED",
      arSum: "100.0000",
      apSum: "99.0000",
      delta: "1.0000",
    });
  });

  it("a one-sided document is refused (the AR alone cannot net)", () => {
    const result = checkZeroSum(rows(["p1", "AR", "50.0000"]));
    expect(result.ok).toBe(false);
    expect(result.refusal?.kind).toBe("G69_REFUSED");
  });
});

describe("checkPairing (the pairing law — one AR row + one AP row per pair)", () => {
  it("the complete pair passes", () => {
    expect(checkPairing(rows(["p1", "AR", "1.0000"], ["p1", "AP", "1.0000"]))).toEqual([]);
  });

  it("an AR-only pair is refused naming the pair key", () => {
    const refusals = checkPairing(rows(["p1", "AR", "1.0000"], ["p2", "AP", "1.0000"]));
    expect(refusals).toHaveLength(2);
    expect(refusals.map((r) => r.pairKey).sort()).toEqual(["p1", "p2"]);
    expect(refusals.every((r) => r.kind === "PAIRING_REFUSED")).toBe(true);
  });

  it("a duplicated side is refused (never merged silently)", () => {
    const refusals = checkPairing(
      rows(["p1", "AR", "1.0000"], ["p1", "AR", "1.0000"], ["p1", "AP", "1.0000"]),
    );
    expect(refusals).toEqual([
      {
        kind: "PAIRING_REFUSED",
        pairKey: "p1",
        reason: "the pair must carry exactly one AR row and one AP row (got AR=2, AP=1)",
      },
    ]);
  });
});

describe("remainingAfterApplication (the partial carry)", () => {
  it("the partial application leaves the remainder to age on", () => {
    const result = remainingAfterApplication("100.0000", ["40.0000", "25.0000"]);
    expect(result.remaining).toBe("35.0000");
    expect(result.refusal).toBeNull();
  });

  it("the full application closes the item", () => {
    const result = remainingAfterApplication("100.0000", ["100.0000"]);
    expect(result.remaining).toBe("0.0000");
    expect(result.refusal).toBeNull();
  });

  it("the over-application is the typed refusal (never a negative balance)", () => {
    const result = remainingAfterApplication("100.0000", ["60.0000", "60.0000"]);
    expect(result.refusal).toEqual({
      kind: "OVER_APPLICATION_REFUSED",
      openAmount: "100.0000",
      appliedTotal: "120.0000",
    });
  });
});

describe("convertAtDocumentRate (the document-rate conversion)", () => {
  it("the applied amount converts at the document rate with the FX difference named", () => {
    const result = convertAtDocumentRate("100.0000", "3.7600", "375.0000");
    expect(result.appliedBase).toBe("376.0000");
    expect(result.fxDifference).toBe("1.0000");
  });

  it("the base-currency document carries no difference", () => {
    const result = convertAtDocumentRate("100.0000", "1.0000", "100.0000");
    expect(result.appliedBase).toBe("100.0000");
    expect(result.fxDifference).toBe("0.0000");
  });
});
