import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import { withPlatformScope } from "../../../../infra/db/tenant-context";

/**
 * PHASE-065 (W-274 — T-07, dated 2026-12-18) · the growth query surface
 * for the TWO 065 revenue report contracts (registry/growth/):
 * `growth.revenue-overview` · `growth.churn-cohorts` — the registry
 * query-service convention (the 064 ai / 063 localization / 059
 * platform-ops pattern verbatim) with ONE disclosed plane difference:
 * the reads are PLATFORM-SCOPE aggregates (D-04 — the 0243 definer
 * folds over the WHOLE fleet's billing + subscription registers), so
 * they open their OWN withPlatformScope UoW — NEVER the ambient tenant
 * transaction (which cannot carry the platform GUC: the folds'
 * in-body erp.platform_scope_active() guard would refuse it; the
 * reporting engine's outer tenant UoW — the run row's own register —
 * stays untouched, the W-273 health service's platform-lane
 * precedent). Every figure is the definer SQL's own (the DATA-SLOT
 * law — zero parallel computation; the run path executes in the
 * operator's session: the @PlatformScope console route drives the
 * engine with the operator's permission set + the platformDriven
 * exemption — the platform.quota-usage precedent's class, D-14).
 *
 * THE DECIMAL LAW: every money figure renders from the SQL's own
 * numeric text (round(..., 4) inside the folds — never a JavaScript
 * float on any axis; the counts are the DB's own ints). The churn
 * RATE is the service's own derived figure (the 0243 fold's own
 * COMMENT discloses the reading: the caller computes it — a 4dp
 * half-up division over integers, never a JS float; a zero base
 * renders the honest 0.0000, never a division error).
 *
 * THE WINDOW LAW: the churn window rides the month ladder
 * generate_series (p_from's month through p_to's month, inclusive on
 * both edges); the MRR fold renders the single month p_month's own
 * row. Both refuse nothing silently — an empty month renders the
 * honest zero row with the absent NULL currency (the quota-band
 * precedent's own honest-absent class).
 */

/** The 0243 MRR fold's own row (the wire type — every figure the definer
 * SQL's own: the monthly-share fold at 4dp, ARR the derived × 12, the
 * active count the DB's own bigint, the currency the dominant group's
 * code — NULL for an empty month, the honest absent). */
export interface GrowthMrrFoldRow {
  readonly month: string;
  readonly mrr: string;
  readonly arr: string;
  readonly activeTenants: string;
  readonly currency: string | null;
}

/** The 0243 D-15 reconciliation row (the tie is the caller's block-on-fail
 * assertion's own input — the raw line-by-line dominant-currency sum vs
 * the fold's aggregate). */
export interface GrowthReconcileRow {
  readonly invoiceSum: string;
  readonly foldMrr: string;
  readonly tie: boolean;
}

/** One churn-month row (the 0243 fold's month shape; the rate is THIS
 * service's own derived figure — never computed in the SQL). */
export interface GrowthChurnMonthRow {
  readonly month: string;
  readonly activeAtStart: number;
  readonly churned: number;
  /** churned ÷ active_at_start at 4dp — "0.0000" for a zero base (the
   * honest absent, never a division error). */
  readonly churnRate: string;
}

/** One signup-cohort row (the 0243 fold's cohort shape: the tenants'
 * created_at month with the retained-MRR fold at the window's anchor). */
export interface GrowthCohortRow {
  readonly cohortMonth: string;
  readonly tenants: number;
  readonly retainedMrr: string;
}

@Injectable()
export class GrowthRevenueQueriesService {
  /**
   * `growth.revenue-overview` — the MRR/ARR fold row + THE D-15
   * RECONCILIATION read (both folds called through ONE platform-scope
   * UoW — the same guard, the same consistent snapshot).
   */
  async revenueOverviewRead(month: string): Promise<{
    readonly fold: GrowthMrrFoldRow;
    readonly reconcile: GrowthReconcileRow;
  }> {
    return withPlatformScope(async (tx) => {
      const foldRows = await tx.execute<Record<string, unknown>>(sql`
        SELECT f.month::text AS "month",
               f.mrr::text AS "mrr",
               f.arr::text AS "arr",
               f.active_tenants::text AS "activeTenants",
               f.currency::text AS "currency"
          FROM erp.growth_mrr_fold(${month}::date) f
      `);
      const fold = (foldRows.rows as unknown as GrowthMrrFoldRow[])[0] ?? {
        month,
        mrr: "0.0000",
        arr: "0.0000",
        activeTenants: "0",
        currency: null,
      };
      const reconcileRows = await tx.execute<Record<string, unknown>>(sql`
        SELECT r.invoice_sum::text AS "invoiceSum",
               r.fold_mrr::text AS "foldMrr",
               r.tie AS "tie"
          FROM erp.growth_revenue_reconcile(${month}::date) r
      `);
      const reconcile =
        (reconcileRows.rows as unknown as GrowthReconcileRow[])[0] ?? {
          invoiceSum: "0.0000",
          foldMrr: "0.0000",
          tie: true,
        };
      return { fold, reconcile };
    });
  }

  /**
   * `growth.churn-cohorts` — the churn-month ladder + the signup-cohort
   * rows over the window (the 0243 fold's two row shapes split by
   * cohort_month IS NULL; the churn rate derived HERE at the 4dp
   * integer path — never a JavaScript float).
   */
  async churnCohortsRead(fromMonth: string, toMonth: string): Promise<{
    readonly months: readonly GrowthChurnMonthRow[];
    readonly cohorts: readonly GrowthCohortRow[];
  }> {
    const rows = await withPlatformScope(async (tx) => {
      const foldRows = await tx.execute<Record<string, unknown>>(sql`
        SELECT c.month::text AS "month",
               c.cohort_month::text AS "cohortMonth",
               c.active_tenants AS "activeTenants",
               c.churned_tenants AS "churnedTenants",
               c.retained_mrr::text AS "retainedMrr"
          FROM erp.growth_churn_cohorts_fold(${fromMonth}::date, ${toMonth}::date) c
      `);
      return foldRows.rows as unknown as {
        month: string | null;
        cohortMonth: string | null;
        activeTenants: number;
        churnedTenants: number | null;
        retainedMrr: string | null;
      }[];
    });
    const months: GrowthChurnMonthRow[] = [];
    const cohorts: GrowthCohortRow[] = [];
    for (const row of rows) {
      if (row.month !== null) {
        months.push({
          month: row.month,
          activeAtStart: Number(row.activeTenants),
          churned: Number(row.churnedTenants ?? 0),
          // THE SERVICE-COMPUTED RATE (the 0243 fold's own COMMENT): the
          // 4dp half-up division over integers; a zero base renders the
          // honest 0.0000 — never a division error, never a fabricated
          // rate (the ADR-0009 law's own integer path, never a JS float).
          churnRate: churnRateAt4dp(Number(row.churnedTenants ?? 0), Number(row.activeTenants)),
        });
      } else if (row.cohortMonth !== null) {
        cohorts.push({
          cohortMonth: row.cohortMonth,
          tenants: Number(row.activeTenants),
          retainedMrr: row.retainedMrr ?? "0.0000",
        });
      }
    }
    return { months, cohorts };
  }
}

/** The churn rate at 4dp (the service's own derived figure — the pure
 * integer path: (churned × 10^4) ÷ active with half-up on the remainder;
 * a zero base renders the honest 0.0000; never a JavaScript float).
 * PHASE-065 (W-274): exported for the churn contract's shape assertion —
 * ONE definition, both sites (the contract re-proves the rendered rows
 * against the SAME derivation, never a parallel formula). */
export function churnRateAt4dp(churned: number, active: number): string {
  if (active <= 0) {
    return "0.0000";
  }
  const scaled = churned * 10_000;
  // The |0 integer truncation convention (positive integer domain — the rate-limiter's own floor, never a float round).
  const whole = (scaled / active) | 0;
  const remainder = scaled % active;
  const rounded = remainder * 2 >= active ? whole + 1 : whole;
  return `${(rounded / 10_000) | 0}.${String((rounded % 10_000) | 0).padStart(4, "0")}`;
}
