/**
 * PHASE-064 (W-258 — T-09, dated 2026-12-18) — THE SMART REORDER
 * RECOMMENDATIONS (the master plan's D-06 THE DETERMINISTIC SUBSTRATE;
 * the phase doc §2 item 3 + DF-30 + acceptance #6): the 063 season
 * demand profiles layered on the 043 engine, surfaced as REVIEWABLE
 * ai_suggestions rows of type reorder_recommendation on the EXISTING
 * reorder surface (the MRP suggestions board's adjacency).
 *
 * THE LAW THIS SERVICE FOLLOWS (the master plan's own letter — "the
 * in-place lift law consumed, never a second demand row"): the
 * recommendations READ the 043 engine's own output — the latest
 * COMPLETED run's SUGGESTED suggestions, whose netting ALREADY carries
 * the seasonal lift (the W-236 hook multiplies the profiled item's
 * direct demand IN PLACE; the committed 0076 demand_kind catalog admits
 * no parallel kind). This service NEVER re-implements the reorder
 * math, never reads the raw demand, never writes a demand row: the
 * engine's suggestion IS the seasonality-aware recommendation; the
 * service's act is the staging of the reviewable ai_suggestions row
 * that POINTS at it (the human disposes on the MRP board through the
 * EXISTING accept path — the INV-030 conversion; BR-019's no-PO law
 * holds: the recommendation NEVER creates a purchase order, and
 * INV-045 clause (1): the row proposes only).
 *
 * THE RECOMMENDATION'S SUBSTRATE (each field deterministic):
 * - WHICH items: the run's SUGGESTED suggestions whose item carries an
 *   ACTIVE season profile at the RUN'S OWN as-of date — the same gated
 *   read the engine's lift used (consistency by construction: a
 *   recommendation can only ever point at a suggestion the lift itself
 *   touched).
 * - THE CONFIDENCE: the seasonality signal strength — the profile's
 *   own multiplier above identity, capped at 1.0
 *   (multiplier = (1 + upliftPct/100) × (demandFactor ?? 1); a 40%
 *   Ramadan uplift → 0.4; a 25% uplift with a 1.2 factor → 0.5; ≥100%
 *   → 1.0; an identity profile → 0 — honest, deterministic, disclosed).
 * - THE DEDUPE: ONE ai_suggestions row per MRP suggestion, EVER — the
 *   staged-mrp-id set is read across ALL statuses (a re-generate is a
 *   no-op; a NEW run creates NEW suggestion ids, so a fresh
 *   recommendation set stages naturally without ever duplicating).
 *
 * THE DETERMINISTIC SUBSTRATE LAW (D-06, disclosed): NO model call —
 * no adapter, no ai_interactions row, no cost row. The staging is a
 * deterministic function of the tenant's own rows.
 *
 * THE REVIEW: the family's SHARED resolve (POST
 * /api/v1/ai/suggestions/:id/resolve — W-256, ANY suggestion type):
 * accept/reject/dismiss records the human disposition in the ledger;
 * the ACT of reordering stays the MRP board's own accept (the
 * existing conversion), never bypassed by this surface.
 */
import { Decimal } from "@erp/domain-core";
import { Injectable } from "@nestjs/common";

import * as planningStore from "../../manufacturing/infrastructure/planning.store";
import { SEASONS_FEATURE_FLAG } from "../../localization/domain/season-packs";
import * as seasonPacksStore from "../../localization/infrastructure/season-packs.store";
import { tenantActiveEntitlements } from "../../tenancy/infrastructure/tenancy.store";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import * as store from "../infrastructure/ai.store";

/** The reviewable recommendation's type + source. */
export const REORDER_RECOMMENDATION_TYPE = "reorder_recommendation";
export const REORDER_RECOMMENDATION_SOURCE = "mrp_engine";

/** The latest-run window + the suggestions read the generate consumes. */
const LATEST_RUN_LIMIT = 1;
const SUGGESTION_LIMIT = 500;

/**
 * THE SEASONALITY SIGNAL STRENGTH (the recommendation's own confidence,
 * pure): the profile's multiplier above identity, capped at 1.0 — a
 * 40% uplift → 0.4; a 100%+ uplift → 1.0; an identity profile → 0
 * (an identity lift carries no seasonality signal; the engine's
 * suggestion still stages — the season is ON — with the honest 0
 * confidence). A malformed profile quantity collapses to the identity
 * by the multiplier's own construction (the pure helper never guesses).
 */
export function seasonalityStrength(profile: {
  readonly upliftPct: string;
  readonly demandFactor: string | null;
}): number {
  try {
    const uplift = new Decimal(profile.upliftPct);
    const factor = profile.demandFactor === null ? null : new Decimal(profile.demandFactor);
    if (!uplift.isFinite() || uplift.isNegative()) {
      return 0;
    }
    if (factor !== null && (!factor.isFinite() || factor.lessThanOrEqualTo(0))) {
      return 0;
    }
    const multiplier = new Decimal(1)
      .plus(uplift.dividedBy(100))
      .times(factor ?? new Decimal(1));
    if (!multiplier.isFinite() || multiplier.lessThanOrEqualTo(1)) {
      return 0;
    }
    const strength = multiplier.minus(new Decimal(1));
    return strength.greaterThan(1) ? 1 : strength.toNumber();
  } catch {
    // The malformed-string refusal (a bad decimal) — the honest 0,
    // never a throw into the staging loop.
    return 0;
  }
}

/** The staged payload's own shape (the panel renders it verbatim). */
export interface ReorderRecommendationPayload {
  readonly run: {
    readonly id: string;
    readonly asOfDate: string;
    readonly runMode: string;
    readonly bucketSize: string;
  };
  readonly item: {
    readonly id: string;
    readonly sku: string;
    readonly name: string;
    readonly nameAr: string | null;
  };
  readonly warehouse: {
    readonly id: string;
    readonly code: string;
    readonly name: string;
  };
  readonly season: {
    readonly packId: string;
    readonly packName: string;
    readonly packNameAr: string | null;
    readonly windowStart: string;
    readonly windowEnd: string;
    readonly upliftPct: string;
    readonly demandFactor: string | null;
  };
  readonly mrpSuggestion: {
    readonly id: string;
    readonly suggestionType: string;
    readonly qty: string;
    readonly dueDate: string;
    readonly releaseDate: string;
  };
}

/** The generate's own result (the route returns it as the staging
 * report + the fresh pending queue for the panel). */
export interface ReorderGenerateResult {
  readonly runId: string | null;
  readonly staged: number;
  readonly skippedAlreadyStaged: number;
  readonly recommendations: readonly store.AiSuggestionRow[];
}

@Injectable()
export class ReorderRecommendationService {
  /**
   * THE GENERATE (on demand, idempotent by the dedupe law): read the
   * latest COMPLETED run → its SUGGESTED suggestions → the ACTIVE
   * season profiles at the run's as-of → ONE pending row per profiled,
   * not-yet-staged suggestion. An honest empty when no run exists (no
   * engine output, no recommendations — never a fabricated row).
   */
  async generate(): Promise<ReorderGenerateResult> {
    // (0) THE SEASONS FLAG FLOOR (the honest-substrate gate): the
    // recommendations claim a SEASONALITY-AWARE engine output — on a
    // tenant without the localization.seasons family flag the run's
    // suggestions were NEVER lifted (the W-236 hook is flag-gated), so
    // a "seasonality-aware" row would be a false statement. No flag →
    // the honest empty (the same fail-closed-inert law the engine's
    // own hook follows; a failed entitlement read degrades the same
    // way — never a fabricated claim).
    const context = requireTenantContext();
    const entitled = (
      await tenantActiveEntitlements(context.tenantId)
    ).some((row) => row.featureKey === SEASONS_FEATURE_FLAG);
    if (!entitled) {
      return {
        runId: null,
        staged: 0,
        skippedAlreadyStaged: 0,
        recommendations: [],
      };
    }

    // (1) THE LATEST COMPLETED RUN — the substrate (no run → the
    // honest empty: the recommendation surface has nothing to point
    // at; the user runs the engine first).
    const runs = await planningStore.listMrpRuns({
      status: "COMPLETED",
      limit: LATEST_RUN_LIMIT,
    });
    const run = runs[0];
    if (run === undefined) {
      return {
        runId: null,
        staged: 0,
        skippedAlreadyStaged: 0,
        recommendations: [],
      };
    }

    // (2) THE RUN'S SUGGESTED SUGGESTIONS — the still-open plan (an
    // ACCEPTED suggestion is already acted on; a DISMISSED one was
    // declined; a SUPERSEDED one is a dead run's row — none of them is
    // a live recommendation).
    const suggestions = await planningStore.listMrpSuggestions({
      runId: run.id,
      status: "SUGGESTED",
      limit: SUGGESTION_LIMIT,
    });
    if (suggestions.length === 0) {
      return { runId: run.id, staged: 0, skippedAlreadyStaged: 0, recommendations: [] };
    }

    // (3) THE ACTIVE SEASON PROFILES at the RUN'S OWN as-of date — the
    // same gated read the engine's lift used (a recommendation can
    // only ever point at a suggestion the lift itself touched;
    // consistency by construction).
    const itemIds = [...new Set(suggestions.map((row) => row.itemId))];
    const profiles = await seasonPacksStore.listActiveSeasonProfiles(itemIds, run.asOfDate);
    if (profiles.length === 0) {
      // No profiled items — no seasonality signal to surface (the
      // engine's suggestions stay on the MRP board, unaccompanied).
      return { runId: run.id, staged: 0, skippedAlreadyStaged: 0, recommendations: [] };
    }
    const profileByItem = new Map(profiles.map((profile) => [profile.itemId, profile]));

    // (4) THE DISPLAY CONTEXT — the item/warehouse/pack enrichments
    // (the payload is self-contained: the panel renders it without a
    // second join; the pack names carry the bilingual display).
    const warehouseIds = [...new Set(suggestions.map((row) => row.warehouseId))];
    const [itemRows, warehouseRows, packRows] = await Promise.all([
      store.listReorderItems(itemIds),
      store.listReorderWarehouses(warehouseIds),
      Promise.all(
        [...new Set(profiles.map((profile) => profile.packId))].map((packId) =>
          seasonPacksStore.findSeasonPackById(packId),
        ),
      ),
    ]);
    const itemById = new Map(itemRows.map((row) => [row.id, row]));
    const warehouseById = new Map(warehouseRows.map((row) => [row.id, row]));
    const packById = new Map(
      packRows
        .filter((pack): pack is NonNullable<typeof pack> => pack !== undefined)
        .map((pack) => [pack.id, pack]),
    );

    // (5) THE DEDUPE SET — the MRP suggestion ids that already carry a
    // reorder_recommendation row (ALL statuses: one row per MRP
    // suggestion, ever — a re-generate is a no-op, never a duplicate).
    const stagedMrpIds = new Set(await store.listStagedReorderMrpIds());

    // (6) THE STAGING LOOP — ONE pending row per profiled, live,
    // not-yet-staged suggestion.
    let staged = 0;
    let skippedAlreadyStaged = 0;
    for (const suggestion of suggestions) {
      const profile = profileByItem.get(suggestion.itemId);
      if (profile === undefined) {
        continue;
      }
      if (stagedMrpIds.has(suggestion.id)) {
        skippedAlreadyStaged += 1;
        continue;
      }
      const item = itemById.get(suggestion.itemId);
      const warehouse = warehouseById.get(suggestion.warehouseId);
      const pack = packById.get(profile.packId);
      // The honest degradation: a missing display row (deleted out from
      // under the run) skips the staging — the recommendation payload
      // is self-contained or it does not land.
      if (item === undefined || warehouse === undefined || pack === undefined) {
        continue;
      }
      const payload: ReorderRecommendationPayload = {
        run: {
          id: run.id,
          asOfDate: run.asOfDate,
          runMode: run.runMode,
          bucketSize: run.bucketSize,
        },
        item: {
          id: item.id,
          sku: item.sku,
          name: item.name,
          nameAr: item.nameAr,
        },
        warehouse: { id: warehouse.id, code: warehouse.code, name: warehouse.name },
        season: {
          packId: pack.id,
          packName: pack.name,
          packNameAr: pack.nameAr,
          windowStart: pack.windowStart,
          windowEnd: pack.windowEnd,
          upliftPct: profile.upliftPct,
          demandFactor: profile.demandFactor,
        },
        mrpSuggestion: {
          id: suggestion.id,
          suggestionType: suggestion.suggestionType,
          qty: suggestion.qty,
          dueDate: suggestion.dueDate,
          releaseDate: suggestion.releaseDate,
        },
      };
      await store.insertSuggestion({
        type: REORDER_RECOMMENDATION_TYPE,
        payload: payload as unknown as Record<string, unknown>,
        status: "pending",
        confidence: seasonalityStrength(profile),
        targetEntityType: "mrp_suggestion",
        targetEntityId: suggestion.id,
        // D-06: no model call, no interaction row, no cost row.
        aiInteractionId: null,
        source: REORDER_RECOMMENDATION_SOURCE,
      });
      staged += 1;
    }

    // (7) THE FRESH PENDING QUEUE — the panel's read (the shared
    // queue's own axis, type-scoped, pending-only, newest first).
    const recommendations = (
      await store.listSuggestions({
        type: REORDER_RECOMMENDATION_TYPE,
        status: "pending",
        limit: SUGGESTION_LIMIT,
      })
    ).rows;
    return { runId: run.id, staged, skippedAlreadyStaged, recommendations };
  }
}
