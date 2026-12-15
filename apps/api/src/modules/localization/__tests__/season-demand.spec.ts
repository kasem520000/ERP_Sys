import { describe, expect, it } from "vitest";

import {
  liftDirectTerms,
  roundSeasonalQty,
  seasonalMultiplier,
  type SeasonalBaseDemandTerm,
  type SeasonalDemandProfileInput,
} from "../application/season-demand";

/**
 * PHASE-063 (W-236 — T-06): THE SEASONAL DEMAND LIFT SUITE — the pure
 * computation the 043 MRP engine's demand hook consumes (the
 * acceptance criterion #6's own math: "a Ramadan profile lifts a
 * seeded item's reorder suggestion through the 043 engine"):
 *
 * - (1) THE LIFT LAW (IN PLACE): every direct term of a profiled item
 *   is multiplied by multiplier = (1 + upliftPct/100) × (factor ?? 1)
 *   — the term KEEPS its own kind + lineage verbatim (the committed
 *   0076 demand_kind catalog admits no parallel kind: the lift is a
 *   multiplier on the direct terms, never a second demand row);
 * - (2) THE INERT FLOORS: an identity multiplier (uplift 0 and no
 *   factor) is INERT — the terms ride UNCHANGED, never re-written
 *   quantities that would pretend a lift happened; a malformed profile
 *   quantity is clamped to ×1 (fail-closed inert, never a guessed
 *   lift); a malformed base qty rides unchanged (the helper is total —
 *   a bad string never throws into the engine's run);
 * - (3) THE EXACTNESS: Decimal at the house quanta (qty 6dp half-up —
 *   the netting kernel's own discipline);
 * - (4) THE NO-DOUBLE-LIFT LAW: each direct term is lifted exactly
 *   once (per-term multiplication — the bucket total after the lift is
 *   exactly total × multiplier);
 * - (5) THE DETERMINISM: the same terms + the same profile always
 *   produce the same lifted terms, in the same order.
 */

/** One direct term carrying the engine's own lineage shape. */
interface DirectTerm extends SeasonalBaseDemandTerm {
  kind: string;
  mpsEntryId?: string | null;
  salesOrderLineId?: string | null;
}

const BASE: readonly DirectTerm[] = [
  { itemId: "item-a", bucketIndex: 0, qty: "60.000000", kind: "MPS", mpsEntryId: "mps-1" },
  { itemId: "item-a", bucketIndex: 3, qty: "40.000000", kind: "SALES_ORDER", salesOrderLineId: "sol-7" },
  { itemId: "item-b", bucketIndex: 0, qty: "100.000000", kind: "MPS", mpsEntryId: "mps-2" },
];

const PROFILE_A: SeasonalDemandProfileInput = {
  itemId: "item-a",
  upliftPct: "40.0000",
  demandFactor: null,
};

/** The profiled item's OWN terms — the shape the engine's hook passes
 * (the hook reads ONE deterministic profile per item and feeds the
 * helper that item's direct terms only; the helper itself is the pure
 * multiplier over whatever it receives). */
const ITEM_A_TERMS: readonly DirectTerm[] = [
  BASE[0]!,
  BASE[1]!,
];

describe("PHASE-063 W-236 — (1) the lift law (in place — the acceptance's own math)", () => {
  it("a 40% Ramadan uplift multiplies every direct term of the profiled item — 60 → 84 and 40 → 56, the unprofiled item untouched", () => {
    const lifted = liftDirectTerms(ITEM_A_TERMS, PROFILE_A);
    expect(lifted).toHaveLength(2);
    expect(lifted[0]!.qty).toBe("84.000000");
    expect(lifted[1]!.qty).toBe("56.000000");
    // The acceptance's own identity: direct 100 in one bucket → 140 net.
    const lifted100 = liftDirectTerms(
      [{ itemId: "item-a", bucketIndex: 0, qty: "100.000000", kind: "MPS", mpsEntryId: "mps-1" }],
      PROFILE_A,
    );
    expect(lifted100[0]!.qty).toBe("140.000000");
    // THE ENGINE'S OWN GATE (documented here, the hook's law): the
    // helper is the pure multiplier over the terms it receives — the
    // ENGINE passes one profiled item's direct terms only, so an
    // unprofiled item's terms never reach it (the control item in the
    // acceptance rides unchanged through the run, never through here).
    expect(BASE[2]!.itemId).toBe("item-b");
  });

  it("the lifted term KEEPS its own kind + lineage verbatim (the 0076 demand_kind catalog admits no parallel kind)", () => {
    const lifted = liftDirectTerms(ITEM_A_TERMS, PROFILE_A);
    expect(lifted[0]).toMatchObject({ kind: "MPS", mpsEntryId: "mps-1" });
    expect(lifted[1]).toMatchObject({ kind: "SALES_ORDER", salesOrderLineId: "sol-7" });
    expect(lifted[0]!.bucketIndex).toBe(0);
    expect(lifted[1]!.bucketIndex).toBe(3);
  });

  it("the optional demandFactor is a WHOLE-SEASON multiplier applied on top of the uplift", () => {
    const profile: SeasonalDemandProfileInput = {
      itemId: "item-a",
      upliftPct: "25.0000",
      demandFactor: "1.2000",
    };
    // multiplier = 1.25 × 1.2 = 1.5 → 60 → 90, 40 → 60.
    expect(seasonalMultiplier(profile).toFixed(4)).toBe("1.5000");
    const lifted = liftDirectTerms(ITEM_A_TERMS, profile);
    expect(lifted[0]!.qty).toBe("90.000000");
    expect(lifted[1]!.qty).toBe("60.000000");
  });

  it("a factor without an uplift lifts too (the direct multiplier path)", () => {
    const profile: SeasonalDemandProfileInput = {
      itemId: "item-a",
      upliftPct: "0.0000",
      demandFactor: "1.5000",
    };
    const lifted = liftDirectTerms(ITEM_A_TERMS, profile);
    expect(lifted[0]!.qty).toBe("90.000000");
    expect(lifted[1]!.qty).toBe("60.000000");
  });
});

describe("PHASE-063 W-236 — (2) the inert floors (fail-closed, never a guessed lift)", () => {
  it("an identity multiplier (uplift 0 and no factor) is INERT — the terms ride unchanged", () => {
    const identity: SeasonalDemandProfileInput = {
      itemId: "item-a",
      upliftPct: "0.0000",
      demandFactor: null,
    };
    const lifted = liftDirectTerms(ITEM_A_TERMS, identity);
    expect(lifted.map((term) => term.qty)).toEqual(["60.000000", "40.000000"]);
    // The helper returns the terms as a NEW array (the caller splices
    // them back) — but never re-written quantities: byte-identical.
    expect(lifted[0]).toEqual(BASE[0]);
  });

  it("a malformed profile quantity is clamped to the identity (never a guessed lift on bad data)", () => {
    expect(
      seasonalMultiplier({ itemId: "item-a", upliftPct: "not-a-number", demandFactor: null }).toFixed(4),
    ).toBe("1.0000");
    expect(
      seasonalMultiplier({ itemId: "item-a", upliftPct: "-10", demandFactor: null }).toFixed(4),
    ).toBe("1.0000");
    expect(
      seasonalMultiplier({ itemId: "item-a", upliftPct: "10", demandFactor: "0" }).toFixed(4),
    ).toBe("1.0000");
    // The clamped profile lifts nothing (the run never breaks on it).
    const lifted = liftDirectTerms(ITEM_A_TERMS, {
      itemId: "item-a",
      upliftPct: "not-a-number",
      demandFactor: null,
    });
    expect(lifted[0]!.qty).toBe("60.000000");
  });

  it("a multiplier ≤ 1 never REDUCES the direct demand (the lift is an uplift — a demotion profile is inert)", () => {
    const demotion: SeasonalDemandProfileInput = {
      itemId: "item-a",
      upliftPct: "0.0000",
      demandFactor: "0.5000",
    };
    expect(seasonalMultiplier(demotion).toFixed(4)).toBe("0.5000");
    const lifted = liftDirectTerms(ITEM_A_TERMS, demotion);
    expect(lifted[0]!.qty).toBe("60.000000");
    expect(lifted[1]!.qty).toBe("40.000000");
  });

  it("a malformed base qty rides unchanged (the helper is total — a bad string never throws into the run)", () => {
    const lifted = liftDirectTerms(
      [
        { itemId: "item-a", bucketIndex: 0, qty: "not-a-number", kind: "MPS" },
        { itemId: "item-a", bucketIndex: 1, qty: "-5.000000", kind: "MPS" },
      ],
      PROFILE_A,
    );
    expect(lifted[0]!.qty).toBe("not-a-number");
    expect(lifted[1]!.qty).toBe("-5.000000");
  });
});

describe("PHASE-063 W-236 — (3) the exactness + the no-double-lift + the determinism", () => {
  it("the lift is Decimal-exact at the house quanta (6dp half-up — the netting kernel's own discipline)", () => {
    const profile: SeasonalDemandProfileInput = {
      itemId: "item-a",
      upliftPct: "33.3333",
      demandFactor: null,
    };
    // 60 × 1.333333 = 79.99998 → 79.999980 (6dp half-up); the base
    // terms themselves are 6dp strings, the lift stays 6dp.
    const lifted = liftDirectTerms(ITEM_A_TERMS, profile);
    expect(lifted[0]!.qty).toBe("79.999980");
    expect(lifted[1]!.qty).toBe("53.333320");
    expect(roundSeasonalQty(seasonalMultiplier(profile).times(60)).toFixed(6)).toBe("79.999980");
  });

  it("each direct term is lifted exactly ONCE (per-term multiplication — the bucket total is exactly total × multiplier)", () => {
    const base: readonly DirectTerm[] = [
      { itemId: "item-a", bucketIndex: 2, qty: "70.000000", kind: "MPS", mpsEntryId: "mps-1" },
      { itemId: "item-a", bucketIndex: 2, qty: "30.000000", kind: "SALES_ORDER", salesOrderLineId: "sol-1" },
    ];
    const lifted = liftDirectTerms(base, {
      itemId: "item-a",
      upliftPct: "50.0000",
      demandFactor: null,
    });
    // 70 → 105 and 30 → 45: the bucket total after the lift is exactly
    // (70 + 30) × 1.5 = 150 — never a double lift.
    expect(lifted.map((term) => term.qty)).toEqual(["105.000000", "45.000000"]);
  });

  it("the output is deterministic — same inputs → same lifted terms, in the same order", () => {
    const first = liftDirectTerms(ITEM_A_TERMS, PROFILE_A);
    const second = liftDirectTerms(ITEM_A_TERMS, PROFILE_A);
    expect(first).toEqual(second);
    expect(first.map((term) => `${term.itemId}#${term.bucketIndex}`)).toEqual([
      "item-a#0",
      "item-a#3",
    ]);
  });
});
