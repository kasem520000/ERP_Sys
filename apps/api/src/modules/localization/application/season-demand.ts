/**
 * PHASE-063 (W-236 — T-06, D-05 + DF-02): THE SEASONAL DEMAND LIFT —
 * the PURE computation the 043 MRP engine's demand hook consumes (the
 * localization module owns the LIFT math; the NETTING math stays 043's
 * own — 063 never re-implements reorder math).
 *
 * THE LAW: a season demand profile LIFTS the item's DIRECT in-horizon
 * demand (the MPS + unreserved firm-sales terms the engine already
 * assembled) IN PLACE — every direct term of a profiled item is
 * multiplied by the profile's multiplier,
 *
 *   multiplier     = (1 + upliftPct / 100) × (demandFactor ?? 1)
 *   lifted(item)   = direct(item) × multiplier
 *
 * so the run's total demand for a profiled item is exactly
 * direct × multiplier (a 40% Ramadan uplift on 100 units of demand
 * nets as 140 — the acceptance's own "a profile lifts a seeded item's
 * reorder suggestion"). The lift is Decimal-exact at the house quanta
 * (qty 6dp half-up, the netting kernel's own discipline); an identity
 * multiplier (uplift 0 and no factor) is INERT (the term rides
 * unchanged); the window gate itself (ACTIVE pack whose window covers
 * the run's as-of date) lives at the STORE read — the pure helper
 * receives only the already-gated profile. The lifted term keeps its
 * OWN kind + lineage verbatim (an MPS row stays an MPS row with its
 * mps_entry_id — the run's snapshot stays the 043 evidence shape: the
 * committed schema's demand_kind catalog — MPS · SALES_ORDER ·
 * SAFETY_STOCK · BOM_EXPLOSION · SUBSTITUTION, 0076's own CHECK —
 * admits no parallel kind, and a seasonal lift is a MULTIPLIER on the
 * direct terms, never a second demand row).
 *
 * Determinism: no clock, no locale, no DB — the same terms + the same
 * profile always produce the same lifted terms, in the same order.
 */
import { Decimal } from "@erp/domain-core";

/** One direct-demand term as the engine's hook reads it (the structural
 * subset of the 043 netting kernel's DemandTerm — itemId/bucketIndex/
 * qty; the lift preserves every OTHER member verbatim: the kind, the
 * lineage ids). */
export interface SeasonalBaseDemandTerm {
  readonly itemId: string;
  readonly bucketIndex: number;
  readonly qty: string;
}

/** One item's seasonal profile as the engine's hook reads it (the
 * store's own gated projection: ACTIVE packs whose window covers the
 * run's as-of date only). */
export interface SeasonalDemandProfileInput {
  readonly itemId: string;
  /** The seasonal uplift, percent (e.g. "40.0000" = +40%). */
  readonly upliftPct: string;
  /** The optional direct whole-season demand multiplier (e.g. "1.5"
   * = the season's demand is 1.5× the base — applied ON TOP of the
   * uplift percentage). */
  readonly demandFactor: string | null;
}

/** Canonical 6dp half-up (the netting kernel's own round6 discipline). */
export function roundSeasonalQty(value: Decimal): Decimal {
  return value.toDecimalPlaces(6, Decimal.ROUND_HALF_UP);
}

/** The multiplier of one profile: (1 + upliftPct/100) × (factor ?? 1).
 * A malformed profile quantity collapses to the identity (×1) — the
 * profile was already validated at its own write seam; the pure helper
 * is TOTAL and never guesses a lift on top of a malformed row
 * (fail-closed inert — a bad string never throws into the engine's
 * run, the decimal constructor's own refusal included). */
export function seasonalMultiplier(profile: SeasonalDemandProfileInput): Decimal {
  try {
    const uplift = new Decimal(profile.upliftPct);
    const factor = profile.demandFactor === null ? null : new Decimal(profile.demandFactor);
    if (!uplift.isFinite() || uplift.isNegative()) {
      return new Decimal(1);
    }
    if (factor !== null && (!factor.isFinite() || factor.lessThanOrEqualTo(0))) {
      return new Decimal(1);
    }
    const byUplift = new Decimal(1).plus(uplift.dividedBy(100));
    return factor === null ? byUplift : byUplift.times(factor);
  } catch {
    // The decimal constructor's own refusal (a malformed string) — the
    // identity multiplier, never a thrown error into the run.
    return new Decimal(1);
  }
}

/**
 * THE LIFT, IN PLACE: the profiled item's direct terms with every qty
 * multiplied by the profile's multiplier — kind + lineage + order
 * preserved VERBATIM (the run's snapshot stays the 043 evidence shape;
 * the lift is a multiplier on the direct demand, never a second demand
 * row). Items without a profile never reach this helper; an identity
 * multiplier (×1) returns the terms UNCHANGED (inert — never a
 * re-written qty that would pretend a lift happened); a malformed base
 * qty rides unchanged too (the helper is total — a bad string never
 * throws into the engine's run).
 */
export function liftDirectTerms<T extends SeasonalBaseDemandTerm>(
  terms: readonly T[],
  profile: SeasonalDemandProfileInput,
): T[] {
  const multiplier = seasonalMultiplier(profile);
  if (multiplier.lessThanOrEqualTo(1)) {
    // No lift: the identity multiplier (or the fail-closed collapse)
    // rides the terms unchanged — never a guessed lift.
    return [...terms];
  }
  return terms.map((term) => {
    let qty: Decimal;
    try {
      qty = new Decimal(term.qty);
    } catch {
      return { ...term }; // a malformed base string rides unchanged (the helper stays total)
    }
    if (!qty.isFinite() || qty.isNegative()) {
      return { ...term };
    }
    const lifted = roundSeasonalQty(qty.times(multiplier));
    return { ...term, qty: lifted.toFixed(6) };
  });
}
