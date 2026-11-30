/**
 * PHASE-053 (W-52 — the unit-first law, 2026-11-30) THE NETTING FOLD
 * (A-09/D-08, G-69 — a PURE fold: no infrastructure, no SQL, zero
 * Date.now()): the paired-application arithmetic, the zero-sum check,
 * the partial-application carry, and the document-rate conversion.
 *
 * G-69 (`checkZeroSum`): a netting document's applications sum to
 * ZERO on both subledgers — the AR applications' Σ = the AP
 * applications' Σ = the document's net figure. The fold computes the
 * two sums and refuses the mismatch (the typed G69_REFUSED failure
 * naming both sums — never a silent trim, never a fabricated
 * balancing row).
 *
 * THE PAIRING LAW (D-08): every application is a PAIR — the AR row
 * and its AP counterpart share the pair_key, one transaction, both
 * sides. `pairApplications` validates the pairing (every pair has
 * exactly one AR row and one AP row) and computes the paired
 * figures.
 *
 * THE PARTIAL CARRY (`remainingAfterApplication`): the open item's
 * remaining balance after a partial application — the remaining
 * balances age on (the over-application refusal: the applied total
 * may never exceed the open amount).
 *
 * THE CONVERSION (`convertAtDocumentRate`): the applied amount
 * converted at the document's rate with the realized FX difference —
 * the difference rides the platform's realized-FX account mapping
 * (never a fabricated rate: an unresolvable rate is a typed refusal,
 * the caller's own).
 *
 * Decimal policy (ADR-0009): @erp/domain-core's exact Decimal over
 * canonical 4-dp strings — never binary floats.
 */

import { Decimal } from "@erp/domain-core";

function dec(value: string): Decimal {
  return new Decimal(value);
}

function money(value: Decimal): string {
  return value.toFixed(4);
}

/** A raw application row (the partner_netting_applications shape). */
export interface NettingApplicationRow {
  readonly side: "AR" | "AP";
  readonly pairKey: string;
  readonly appliedAmount: string;
  readonly appliedBase: string;
}

/** G-69's typed refusal (the sums named — never a silent trim). */
export interface G69Refused {
  readonly kind: "G69_REFUSED";
  readonly arSum: string;
  readonly apSum: string;
  readonly delta: string;
}

/** G-69's own check: the applications sum to zero on both
 * subledgers (the AR Σ = the AP Σ, both in the document currency). */
export function checkZeroSum(
  applications: readonly NettingApplicationRow[],
): { readonly ok: boolean; readonly arSum: string; readonly apSum: string; readonly refusal: G69Refused | null } {
  let ar = new Decimal("0.0000");
  let ap = new Decimal("0.0000");
  for (const row of applications) {
    if (row.side === "AR") ar = ar.plus(dec(row.appliedAmount));
    else ap = ap.plus(dec(row.appliedAmount));
  }
  const delta = ar.minus(ap);
  if (!delta.isZero()) {
    return {
      ok: false,
      arSum: money(ar),
      apSum: money(ap),
      refusal: { kind: "G69_REFUSED", arSum: money(ar), apSum: money(ap), delta: money(delta) },
    };
  }
  return { ok: true, arSum: money(ar), apSum: money(ap), refusal: null };
}

/** The pairing law's typed refusal. */
export interface PairingRefused {
  readonly kind: "PAIRING_REFUSED";
  readonly pairKey: string;
  readonly reason: string;
}

/**
 * THE PAIRING LAW: every pair carries EXACTLY one AR row and one AP
 * row — an unpaired row (either side alone) is a typed refusal naming
 * the pair key; the fold never invents the missing counterpart.
 */
export function checkPairing(
  applications: readonly NettingApplicationRow[],
): readonly PairingRefused[] {
  const byPair = new Map<string, { ar: number; ap: number }>();
  for (const row of applications) {
    const bucket = byPair.get(row.pairKey) ?? { ar: 0, ap: 0 };
    if (row.side === "AR") bucket.ar += 1;
    else bucket.ap += 1;
    byPair.set(row.pairKey, bucket);
  }
  const refusals: PairingRefused[] = [];
  for (const [pairKey, bucket] of byPair) {
    if (bucket.ar !== 1 || bucket.ap !== 1) {
      refusals.push({
        kind: "PAIRING_REFUSED",
        pairKey,
        reason: `the pair must carry exactly one AR row and one AP row (got AR=${bucket.ar}, AP=${bucket.ap})`,
      });
    }
  }
  return refusals;
}

/** The over-application typed refusal. */
export interface OverApplicationRefused {
  readonly kind: "OVER_APPLICATION_REFUSED";
  readonly openAmount: string;
  readonly appliedTotal: string;
}

/** The partial-application carry: the open item's remaining balance
 * after the applications — the applied total may never exceed the
 * open amount (the typed refusal; the remaining balance ages on). */
export function remainingAfterApplication(
  openAmount: string,
  appliedTotals: readonly string[],
): { readonly remaining: string; readonly refusal: OverApplicationRefused | null } {
  let applied = new Decimal("0.0000");
  for (const total of appliedTotals) {
    applied = applied.plus(dec(total));
  }
  const open = dec(openAmount);
  if (applied.greaterThan(open)) {
    return {
      remaining: "0.0000",
      refusal: { kind: "OVER_APPLICATION_REFUSED", openAmount, appliedTotal: money(applied) },
    };
  }
  return { remaining: money(open.minus(applied)), refusal: null };
}

/** The conversion result (the applied base + the realized FX
 * difference the platform's account mapping absorbs). */
export interface DocumentRateConversion {
  readonly appliedBase: string;
  readonly fxDifference: string;
}

/** The document-rate conversion: the applied amount (the document
 * currency) converted at the DOCUMENT rate vs the SOURCE row's own
 * carried base — the difference is the realized FX figure that rides
 * the platform's realized-FX account mapping (never a fabricated
 * rate; the rates arrive as inputs, the unresolvable-rate refusal is
 * the caller's own typed law). */
export function convertAtDocumentRate(
  appliedAmount: string,
  documentRate: string,
  sourceCarriedBase: string,
): DocumentRateConversion {
  const applied = dec(appliedAmount);
  const rate = dec(documentRate);
  const atDocumentRate = applied.times(rate);
  const carried = dec(sourceCarriedBase);
  return {
    appliedBase: money(atDocumentRate),
    fxDifference: money(atDocumentRate.minus(carried)),
  };
}
