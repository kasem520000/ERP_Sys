import { describe, expect, it } from "vitest";

import { checkPairing, deriveCounterpartyLeg, type IcLegFigures } from "./intercompany-pairing";

/**
 * PHASE-053 (W-52 — the unit-first law) the IC-pairing fold's own
 * proofs (G-70's pure half): the mirrored/sign-inverted derivation
 * and the pairing check — the acceptance #7 arm's fold-level laws
 * (the paired-journals DB proof + the cross-tenant attack test land
 * at W-57's spec and W-65's proof pack).
 */

const issuerLeg: IcLegFigures = {
  correlationKey: "corr-1",
  role: "ISSUER",
  side: "IC_AP",
  amount: "1000.0000",
  amountBase: "3760.0000",
  direction: "CREDIT",
};

describe("deriveCounterpartyLeg (the mirrored/sign-inverted derivation)", () => {
  it("the counterpart carries the same magnitudes, the OPPOSITE direction, the complementary pair", () => {
    expect(deriveCounterpartyLeg(issuerLeg)).toEqual({
      correlationKey: "corr-1",
      role: "COUNTERPARTY",
      side: "IC_AR",
      amount: "1000.0000",
      amountBase: "3760.0000",
      direction: "DEBIT",
    });
  });

  it("the derivation is an involution over the roles (the mirror of the mirror is the source)", () => {
    const counterpart = deriveCounterpartyLeg(issuerLeg);
    expect(counterpart.role).toBe("COUNTERPARTY");
    // The roles/sides are structural inputs; the figure laws hold both ways.
    const reDerived: IcLegFigures = {
      correlationKey: counterpart.correlationKey,
      role: "ISSUER",
      side: "IC_AP",
      amount: counterpart.amount,
      amountBase: counterpart.amountBase,
      direction: counterpart.direction === "DEBIT" ? "CREDIT" : "DEBIT",
    };
    expect(checkPairing(reDerived, counterpart).ok).toBe(true);
  });
});

describe("checkPairing (G-70's own check)", () => {
  it("the correctly mirrored pair passes", () => {
    const counterpart = deriveCounterpartyLeg(issuerLeg);
    const result = checkPairing(issuerLeg, counterpart);
    expect(result.ok).toBe(true);
    expect(result.refusal).toBeNull();
  });

  it("differing correlation keys are refused", () => {
    const counterpart = deriveCounterpartyLeg(issuerLeg);
    const result = checkPairing(issuerLeg, { ...counterpart, correlationKey: "corr-2" });
    expect(result.ok).toBe(false);
    expect(result.refusal?.kind).toBe("G70_REFUSED");
  });

  it("non-complementary role/side pairs are refused", () => {
    // BOTH legs ISSUER/IC_AP — the complementary pair law's refusal.
    const result = checkPairing(issuerLeg, { ...issuerLeg, direction: "DEBIT" });
    expect(result.ok).toBe(false);
    expect(result.refusal?.reason).toContain("complementary");
  });

  it("differing magnitudes are refused (the mirror requires identical figures)", () => {
    const counterpart = deriveCounterpartyLeg(issuerLeg);
    const result = checkPairing(issuerLeg, { ...counterpart, amountBase: "3761.0000" });
    expect(result.ok).toBe(false);
    expect(result.refusal?.reason).toContain("magnitudes differ");
  });

  it("same-direction legs are refused (the sign inversion is the law)", () => {
    const counterpart = deriveCounterpartyLeg(issuerLeg);
    const result = checkPairing(issuerLeg, { ...counterpart, direction: "CREDIT" });
    expect(result.ok).toBe(false);
    expect(result.refusal?.reason).toContain("sign-inverted");
  });
});
