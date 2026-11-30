/**
 * PHASE-053 (W-52 — the unit-first law, 2026-11-30) THE IC-PAIRING
 * FOLD (A-10/D-09, G-70 — a PURE fold: no infrastructure, no SQL,
 * zero Date.now()): the mirrored/sign-inverted figure derivation and
 * the pairing check.
 *
 * G-70 (`deriveCounterpartyLeg` + `checkPairing`): the intercompany
 * voucher's two legs are MIRRORED AND SIGN-INVERTED — the issuing
 * tenant's leg carries IC AP, the counterparty tenant's leg carries
 * IC AR; the figures are identical in magnitude and OPPOSITE in
 * direction (the issuer's debit is the counterparty's credit); the
 * correlation keys are shared. The fold derives the counterpart from
 * the one side and verifies the pair — a mismatch is the typed
 * G70_REFUSED refusal (never a silent repair).
 *
 * THE ZERO CROSS-TENANT WRITES LAW is structural (the legs are
 * tenant-local rows; the counterparty's voucher reference is a bare
 * uuid) — this fold computes ONLY over the figures; the RLS proof is
 * the dedicated attack test's own (W-65's proof pack).
 *
 * Decimal policy (ADR-0009): @erp/domain-core's exact Decimal over
 * canonical 4-dp strings — never binary floats.
 */

import { Decimal } from "@erp/domain-core";

function dec(value: string): Decimal {
  return new Decimal(value);
}

/** A leg's figures (the intercompany_voucher_legs row's own shape —
 * the magnitudes as canonical 4-dp strings, the direction the
 * DEBIT/CREDIT stamp). */
export interface IcLegFigures {
  readonly correlationKey: string;
  readonly role: "ISSUER" | "COUNTERPARTY";
  readonly side: "IC_AP" | "IC_AR";
  readonly amount: string;
  readonly amountBase: string;
  readonly direction: "DEBIT" | "CREDIT";
}

/** G-70's typed refusal (the mismatch named — never a silent
 * repair). */
export interface G70Refused {
  readonly kind: "G70_REFUSED";
  readonly reason: string;
}

/**
 * Derive the counterparty leg from the issuer's leg — MIRRORED AND
 * SIGN-INVERTED (G-70): the same magnitudes, the OPPOSITE direction,
 * the complementary role/side pair, the SHARED correlation key.
 */
export function deriveCounterpartyLeg(issuerLeg: IcLegFigures): IcLegFigures {
  return {
    correlationKey: issuerLeg.correlationKey,
    role: "COUNTERPARTY",
    side: "IC_AR",
    amount: issuerLeg.amount,
    amountBase: issuerLeg.amountBase,
    direction: issuerLeg.direction === "DEBIT" ? "CREDIT" : "DEBIT",
  };
}

/**
 * The G-70 pairing check over the two legs: the correlation keys
 * equal, the roles/sides complementary (ISSUER/IC_AP against
 * COUNTERPARTY/IC_AR), the magnitudes IDENTICAL (the amount and the
 * base), and the directions OPPOSITE. Any mismatch is the typed
 * refusal.
 */
export function checkPairing(
  legA: IcLegFigures,
  legB: IcLegFigures,
): { readonly ok: boolean; readonly refusal: G70Refused | null } {
  if (legA.correlationKey !== legB.correlationKey) {
    return {
      ok: false,
      refusal: { kind: "G70_REFUSED", reason: "the legs' correlation keys differ" },
    };
  }
  const pairRoleSides =
    (legA.role === "ISSUER" && legA.side === "IC_AP" && legB.role === "COUNTERPARTY" && legB.side === "IC_AR") ||
    (legB.role === "ISSUER" && legB.side === "IC_AP" && legA.role === "COUNTERPARTY" && legA.side === "IC_AR");
  if (!pairRoleSides) {
    return {
      ok: false,
      refusal: { kind: "G70_REFUSED", reason: "the legs' role/side pair is not the complementary ISSUER/IC_AP ↔ COUNTERPARTY/IC_AR" },
    };
  }
  if (dec(legA.amount).cmp(dec(legB.amount)) !== 0 || dec(legA.amountBase).cmp(dec(legB.amountBase)) !== 0) {
    return {
      ok: false,
      refusal: { kind: "G70_REFUSED", reason: "the legs' magnitudes differ (the mirror requires identical figures)" },
    };
  }
  if (legA.direction === legB.direction) {
    return {
      ok: false,
      refusal: { kind: "G70_REFUSED", reason: "the legs' directions are not sign-inverted" },
    };
  }
  return { ok: true, refusal: null };
}
