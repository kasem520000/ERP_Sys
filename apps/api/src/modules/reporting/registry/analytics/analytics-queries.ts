import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import {
  requireTenantContext,
  type TenantContext,
} from "../../../../infra/db/tenant-context";

/**
 * PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08) · the analytics query
 * surface for the two W-128 report contracts (registry/analytics/):
 * `analytics.schedule-deliveries` · `analytics.kpi-snapshot-history` —
 * the registry query-service convention (the 052 workflow / 055
 * api-platform / 056 payments-integrations pattern verbatim): read-only
 * over the ambient tenant transaction, composing the analytics module's
 * own registers VERBATIM (the DATA-SLOT law — zero parallel computation;
 * every figure is the register's own read), stateless, zero injected
 * dependencies.
 *
 * THE CLOCK LAW (carried verbatim from the 052 convention): the report
 * renders the registers' own rows only — no JavaScript clock anywhere in
 * this file; the delivery evidence's own stamps (fired_at · computed_at)
 * are the sweep's own records as it wrote them.
 */

/** One schedule-delivery row: the F-7 closure's own evidence ledger —
 * one row per scheduled RUN (report_runs with a schedule linkage), with
 * the schedule register's axes joined and the delivery jsonb's own
 * artifact + per-recipient dispatch counts folded inside the SQL (the
 * sweep's own records, never recomputed here). */
export interface ScheduleDeliveryRow {
  readonly runId: string;
  readonly scheduleId: string;
  readonly scheduleNo: string;
  readonly scheduleName: string;
  readonly reportKey: string;
  readonly cronExpr: string;
  readonly channels: readonly string[];
  readonly format: string;
  readonly runStatus: string;
  readonly ranAt: string;
  /** The artifact record's own axes (null when the run carries no
   * delivery record — a failed fire leaves no artifact). */
  readonly artifactFormat: string | null;
  readonly artifactBytes: number | null;
  readonly artifactSha256: string | null;
  /** The per-recipient dispatch counts folded from the delivery jsonb's
   * own recipients array (the QUEUED / SKIPPED_NO_ADDRESS /
   * ENQUEUE_FAILED ladder the fire path itself wrote). */
  readonly recipientCount: number;
  readonly queuedCount: number;
  readonly skippedCount: number;
  readonly failedCount: number;
}

/** One kpi-snapshot-history row: the KPI trend export — one row per
 * materialized snapshot with the definition's own axes (kpiNo · key ·
 * grain · direction) + the snapshot's own value/target/status/error
 * (the honest status ladder: a FAILED row carries its error detail,
 * an OK row carries its value — never a silent zero). */
export interface KpiSnapshotHistoryRow {
  readonly kpiId: string;
  readonly kpiNo: string;
  readonly kpiKey: string;
  readonly kpiName: string;
  readonly datasetId: string;
  readonly measureId: string;
  readonly periodGrain: string;
  readonly direction: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly value: string | null;
  readonly targetValue: string | null;
  readonly status: string;
  readonly errorDetail: string | null;
  readonly computedAt: string;
}

@Injectable()
export class AnalyticsReportQueriesService {
  private requireTx(): NonNullable<TenantContext["tx"]> {
    const context = requireTenantContext();
    if (context.tx === undefined) {
      throw new Error("analytics report queries require an ambient tenant scope");
    }
    return context.tx;
  }

  /** `analytics.schedule-deliveries` — the delivery audit log over
   * report_schedules × report_runs.delivery: one row per scheduled run
   * in the window, with the schedule register's axes + the delivery
   * evidence's own artifact axes + the per-recipient dispatch counts
   * folded inside the SQL from the delivery jsonb's own recipients
   * array (the F-7 closure's evidence ledger — the sweep's own records,
   * zero parallel computation). */
  async scheduleDeliveries(range: {
    from: string;
    to: string;
  }): Promise<readonly ScheduleDeliveryRow[]> {
    const rows = await this.requireTx().execute(sql`
      SELECT r.id AS "runId", s.id AS "scheduleId",
             s.schedule_no AS "scheduleNo", s.name AS "scheduleName",
             r.report_key AS "reportKey", s.cron_expr AS "cronExpr",
             s.channels AS "channels", s.format AS "format",
             r.status AS "runStatus", r.created_at::text AS "ranAt",
             r.delivery->'artifact'->>'format' AS "artifactFormat",
             (r.delivery->'artifact'->>'bytes')::bigint::int AS "artifactBytes",
             r.delivery->'artifact'->>'sha256' AS "artifactSha256",
             COALESCE(jsonb_array_length(r.delivery->'recipients'), 0)::int AS "recipientCount",
             COALESCE((
               SELECT count(*)::int FROM jsonb_array_elements(r.delivery->'recipients') AS rec
               WHERE rec->>'status' = 'QUEUED'
             ), 0)::int AS "queuedCount",
             COALESCE((
               SELECT count(*)::int FROM jsonb_array_elements(r.delivery->'recipients') AS rec
               WHERE rec->>'status' = 'SKIPPED_NO_ADDRESS'
             ), 0)::int AS "skippedCount",
             COALESCE((
               SELECT count(*)::int FROM jsonb_array_elements(r.delivery->'recipients') AS rec
               WHERE rec->>'status' = 'ENQUEUE_FAILED'
             ), 0)::int AS "failedCount"
      FROM report_runs r
      JOIN report_schedules s ON s.id = r.schedule_id AND s.tenant_id = r.tenant_id
      WHERE r.schedule_id IS NOT NULL
        AND r.created_at >= ${range.from}::date
        AND r.created_at < (${range.to}::date + 1)
      ORDER BY r.created_at DESC, r.id
      LIMIT 500
    `);
    return rows.rows as unknown as ScheduleDeliveryRow[];
  }

  /** `analytics.kpi-snapshot-history` — the KPI trend export: one row per
   * materialized snapshot in the window with the definition's own axes —
   * the tiles' own spark source (the snapshots ascending), the honest
   * status ladder carried verbatim (a FAILED row's error detail rides
   * its own column; an OK row's value never a silent zero). */
  async kpiSnapshotHistory(range: {
    from: string;
    to: string;
  }): Promise<readonly KpiSnapshotHistoryRow[]> {
    const rows = await this.requireTx().execute(sql`
      SELECT d.id AS "kpiId", d.kpi_no AS "kpiNo", d.key AS "kpiKey",
             d.name AS "kpiName", d.dataset_id AS "datasetId",
             d.measure_id AS "measureId", d.period_grain AS "periodGrain",
             d.direction AS "direction",
             k.period_start::text AS "periodStart", k.period_end::text AS "periodEnd",
             k.value::text AS "value", k.target_value::text AS "targetValue",
             k.status AS "status", k.error_detail AS "errorDetail",
             k.computed_at::text AS "computedAt"
      FROM kpi_snapshots k
      JOIN kpi_definitions d ON d.id = k.kpi_id AND d.tenant_id = k.tenant_id
      WHERE k.period_start >= ${range.from}::date
        AND k.period_start <= ${range.to}::date
      ORDER BY d.kpi_no ASC, k.period_start ASC
      LIMIT 1000
    `);
    return rows.rows as unknown as KpiSnapshotHistoryRow[];
  }
}
