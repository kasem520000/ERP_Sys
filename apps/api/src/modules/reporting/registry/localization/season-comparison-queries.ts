import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import {
  requireTenantContext,
  type TenantContext,
} from "../../../../infra/db/tenant-context";

/**
 * PHASE-063 (W-237 — T-07, D-05 + DF-02, dated 2026-12-15) · the
 * localization query surface for the ONE 063 report contract
 * (registry/localization/): `localization.season-comparison` — the
 * registry query-service convention (the 059 platform-ops / 058
 * governance pattern verbatim): read-only over the ambient tenant
 * transaction, composing the seasonal register's own rows VERBATIM
 * (the DATA-SLOT law — zero parallel computation; every figure is a
 * fold over the 0229 registers the W-236 service writes), stateless,
 * zero injected dependencies.
 *
 * THE SEASON-OVER-SEASON LAW: the comparison pairs each pack with the
 * PREVIOUS pack of the SAME KIND by window start (the register's own
 * axis — Ramadan over Ramadan, never Ramadan over Hajj), folded
 * ENTIRELY inside the SQL (the LAG window over the per-pack folds);
 * the FIRST season of a kind carries the honest NULL (no fabricated
 * baseline, never a zero). The window filter selects the packs whose
 * Gregorian windows OVERLAP the requested range (window_start <= to
 * AND window_end >= from) — the same overlap law the store's own
 * 043 hook read rides.
 *
 * THE DECIMAL LAW: every money/percentage figure renders from the
 * SQL's own numeric text (round(...,4) on the budget-template fold,
 * round(...,2) on the uplift average — the W-157 quota-band class:
 * never a JavaScript float on any axis).
 */

/** One season-comparison row (the per-pack folds + the same-kind LAG — the wire types). */
export interface SeasonComparisonRow {
  readonly id: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly kind: string;
  readonly status: string;
  readonly windowStart: string;
  readonly windowEnd: string;
  readonly windowDays: number;
  /** Σ the budget_template lines' amounts at the DB's own 4dp round; an un-authored template folds to 0.0000. */
  readonly budgetTotal: string;
  readonly profileCount: number;
  /** The pack's demand-profile average uplift at the DB's own 2dp round; no profiles = the honest NULL. */
  readonly avgUpliftPct: string | null;
  /** The previous pack of the SAME KIND (NULL when this is the kind's first rendered season). */
  readonly prevName: string | null;
  /** window_days − the previous season's window_days (NULL on the kind's first). */
  readonly daysDelta: number | null;
  /** budget_total − the previous season's budget_total (NULL on the kind's first). */
  readonly budgetDelta: string | null;
  /** avg_uplift − the previous season's avg_uplift (NULL on the kind's first or an uplift-less pair). */
  readonly upliftDelta: string | null;
  /** window_start − the previous season's window_end (the year-over-year gap in days; NULL on the kind's first). */
  readonly gapDays: number | null;
}

@Injectable()
export class SeasonComparisonQueriesService {
  private requireTx(): NonNullable<TenantContext["tx"]> {
    const context = requireTenantContext();
    if (context.tx === undefined) {
      throw new Error("localization season-comparison queries require an ambient tenant scope");
    }
    return context.tx;
  }

  /**
   * `localization.season-comparison` — the season register's own history
   * within the window: one row per pack (the window/calendar folds + the
   * budget-template Σ + the demand-profile counts/averages, all inside the
   * SQL) with the same-kind season-over-season deltas folded through the
   * LAG window — never a second pass in JavaScript.
   */
  async seasonComparison(from: string, to: string): Promise<readonly SeasonComparisonRow[]> {
    const tx = this.requireTx();
    const rows = await tx.execute<Record<string, unknown>>(sql`
      WITH pack_folds AS (
        SELECT p.id, p.name, p.name_ar, p.kind, p.status,
          p.window_start::text AS window_start,
          p.window_end::text AS window_end,
          (p.window_end - p.window_start + 1) AS window_days,
          COALESCE((
            SELECT round(sum((line->>'amount')::numeric), 4)::text
            FROM jsonb_array_elements(p.budget_template->'lines') AS line
          ), '0.0000') AS budget_total,
          (SELECT count(*)::int FROM season_demand_profiles d
             WHERE d.pack_id = p.id AND d.tenant_id = p.tenant_id) AS profile_count,
          (SELECT round(avg(d.uplift_pct), 2)::text FROM season_demand_profiles d
             WHERE d.pack_id = p.id AND d.tenant_id = p.tenant_id) AS avg_uplift_pct
        FROM season_packs p
        WHERE p.tenant_id = erp.current_tenant_id()
          AND p.window_start <= ${to}::date
          AND p.window_end >= ${from}::date
      )
      SELECT pf.id, pf.name, pf.name_ar AS "nameAr", pf.kind, pf.status,
        pf.window_start AS "windowStart", pf.window_end AS "windowEnd",
        pf.window_days AS "windowDays", pf.budget_total AS "budgetTotal",
        pf.profile_count AS "profileCount", pf.avg_uplift_pct AS "avgUpliftPct",
        LAG(pf.name) OVER w AS "prevName",
        (pf.window_days - LAG(pf.window_days) OVER w) AS "daysDelta",
        (pf.budget_total::numeric - LAG(pf.budget_total::numeric) OVER w)::text AS "budgetDelta",
        (pf.avg_uplift_pct::numeric - LAG(pf.avg_uplift_pct::numeric) OVER w)::text AS "upliftDelta",
        (pf.window_start::date - LAG(pf.window_end::date) OVER w) AS "gapDays"
      FROM pack_folds pf
      WINDOW w AS (PARTITION BY pf.kind ORDER BY pf.window_start, pf.id)
      ORDER BY pf.kind, pf.window_start, pf.id
      LIMIT 500
    `);
    return rows.rows as unknown as readonly SeasonComparisonRow[];
  }
}
