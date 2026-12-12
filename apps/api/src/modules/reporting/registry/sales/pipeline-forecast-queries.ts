import { sql } from "drizzle-orm";

import { Decimal } from "@erp/domain-core";

import type { TenantDb } from "../../../../infra/db/client";
import { requireTenantContext } from "../../../../infra/db/tenant-context";
import { PipelineService } from "../../../crm/application/pipeline-service";
import { ForecastService } from "../../../crm/application/forecast-service";

/**
 * PHASE-060 (W-185 — T-12) · the pipeline-forecast query surface for the
 * `sales.pipeline-forecast` report contract (REPORT_CATALOG §3 addition —
 * the master plan's D-17: ALL PIN SITES TOGETHER at the wave): the
 * per-period snapshot register (the 0202 append-only rows verbatim) + the
 * LIVE derivation (the current forecast read — the weighted pipeline
 * through INV-043's ONE shared function + the trailing-closed-periods
 * baseline through the governed `sales` dataset) + **the INV-043
 * consistency tie**: the by-stage fold versus the flat total derive the
 * IDENTICAL number to the decimal or the assertion blocks the export (the
 * REPORT_RECONCILIATION block-on-fail law).
 *
 * The live reads go through the CRM module's application services (the
 * reporting locator's projects precedent — never another module's
 * infrastructure); the register rows read the ambient tenant transaction
 * directly (the registry query-service convention).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("reporting access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface ForecastSnapshotReportRow {
  snapshotId: string;
  periodYear: number;
  periodMonth: number | null;
  weightedValue: string;
  baselineValue: string;
  opportunityCount: number;
  snapshotAt: string;
  note: string | null;
}

export interface PipelineForecastRegisterSummary {
  rows: ForecastSnapshotReportRow[];
  /** The LIVE weighted total — the pipeline store's flat fold (INV-043's
   * ONE shared derivation; the same SQL the board reads). */
  liveWeighted: string;
  /** The by-stage fold over the SAME rows (the consistency tie's other
   * side — the two SQL shapes must agree at the register's scale). */
  byStageFold: string;
  /** The INV-043 tie itself: the live flat total equals the by-stage fold
   * at the register's own 4-dp scale (the numeric(19,4) floor the 0202
   * table stores — Decimal-exact, never a JS float). */
  inv043Tied: boolean;
  /** The LIVE history baseline (the trailing 3 closed periods' invoiced
   * net total through the governed `sales` dataset). */
  liveBaseline: string;
  /** The baseline window bounds (ISO dates). */
  baselineFrom: string;
  baselineTo: string;
  /** The OPEN opportunity count the live weighted read carried. */
  openOpportunityCount: number;
}

export class PipelineForecastQueriesService {
  constructor(
    private readonly pipeline: PipelineService,
    private readonly forecasts: ForecastService,
  ) {}

  /** The snapshot register per period, windowed by the period year (the
   * register's own period columns are the axis — never a raw date scan). */
  async snapshotRegister(params: { yearFrom: number; yearTo: number }): Promise<PipelineForecastRegisterSummary> {
    const rows = await tenantTx().execute(sql`
      SELECT id AS "snapshotId", period_year AS "periodYear", period_month AS "periodMonth",
             weighted_value::text AS "weightedValue", baseline_value::text AS "baselineValue",
             opportunity_count AS "opportunityCount", snapshot_at::text AS "snapshotAt", note
      FROM sales_forecasts
      WHERE period_year BETWEEN ${params.yearFrom} AND ${params.yearTo}
      ORDER BY period_year DESC, period_month DESC NULLS FIRST, snapshot_at DESC
    `);
    // INV-043's ONE shared derivation — the live reads go through the CRM
    // services (never a recomputation here); the by-stage fold rides the
    // SAME store's grouped shape for the consistency tie — folded with
    // Decimal arithmetic (the exact numeric law — JS floats never touch a
    // money fold), compared at the register's own 4-dp storage scale (the
    // numeric(19,4) floor the 0202 table carries; the pg division's high
    // scale renders — "545.2500000…" — never defeats the value tie).
    const current = await this.forecasts.currentForecast();
    const byStage = await this.pipeline.weightedPipelineByStage();
    let fold = new Decimal(0);
    for (const row of byStage) {
      fold = fold.plus(row.weightedValue);
    }
    const foldAtScale = fold.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
    const liveAtScale = new Decimal(current.weighted)
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
      .toFixed(4);
    return {
      rows: rows.rows as unknown as ForecastSnapshotReportRow[],
      liveWeighted: current.weighted,
      byStageFold: foldAtScale,
      inv043Tied: liveAtScale === foldAtScale,
      liveBaseline: current.baseline,
      baselineFrom: current.baselineFrom,
      baselineTo: current.baselineTo,
      openOpportunityCount: current.openOpportunityCount,
    };
  }
}
