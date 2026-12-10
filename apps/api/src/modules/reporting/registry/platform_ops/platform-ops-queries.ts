import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import {
  requireTenantContext,
  type TenantContext,
} from "../../../../infra/db/tenant-context";

/**
 * PHASE-059 (W-157 — T-05, CR-29/D-21, dated 2026-12-10) · the
 * platform-ops query surface for the two 059 report contracts
 * (registry/platform_ops/): `platform.quota-usage` ·
 * `platform.backup-history` — the registry query-service convention
 * (the 058 governance / 057 analytics / 052 workflow / 055 api-platform
 * pattern verbatim): read-only over the ambient tenant transaction,
 * composing the platform-ops module's own registers VERBATIM (the
 * DATA-SLOT law — zero parallel computation; every figure is the
 * register's own read), stateless, zero injected dependencies.
 *
 * THE UTILIZATION-BAND LAW (the 058 clock law's own class): the quota
 * percentages fold inside the SQL at the DATABASE'S OWN numeric
 * arithmetic (round(...,1) over the register's own limit/used columns —
 * never a JavaScript float on any axis); a zero limit renders a NULL
 * pct (the honest absent band, never a division error, never a
 * fabricated zero).
 *
 * THE EVIDENCE LAW: the backup register's phase_timings jsonb renders
 * ONLY its recorded restoreMs/verifyMs axes (extracted inside the SQL);
 * the drill's plan keys never recomputed; the error column renders
 * verbatim (the register's own recorded verdict, never a re-derivation).
 */

/** The quota-usage row (the DB's own pct math — the wire types). */
export interface QuotaUsageRow {
  readonly storageBytesLimit: string;
  readonly storageBytesUsed: string;
  readonly storagePct: string | null;
  readonly documentCountLimit: number;
  readonly documentCountUsed: number;
  readonly documentPct: string | null;
  readonly apiCallsMonthlyLimit: number;
  readonly apiCallsMonthlyUsed: number;
  readonly apiCallsPct: string | null;
  readonly reportRunsMonthlyLimit: number;
  readonly reportRunsMonthlyUsed: number;
  readonly reportRunsPct: string | null;
  readonly storageEnabled: boolean;
  readonly documentsEnabled: boolean;
  readonly apiCallsEnabled: boolean;
  readonly reportRunsEnabled: boolean;
  readonly warningThresholdPct: number;
  readonly overagePolicy: "BLOCK" | "WARN";
  readonly usageWindowStart: string;
  readonly lastSweepAt: string | null;
}

/** The backup-history row (the register's own columns + the
 * SQL-extracted timings). */
export interface BackupHistoryRow {
  readonly id: string;
  readonly jobNo: string;
  readonly kind: "FULL" | "ENTITY_SCOPED";
  readonly status: string;
  readonly isDrill: boolean;
  readonly artifactBytes: string | null;
  readonly checksumSha256: string | null;
  readonly rowCount: number | null;
  readonly durationMs: number | null;
  readonly driftRowCount: number | null;
  readonly driftChecksum: string | null;
  readonly restoreMs: string | null;
  readonly verifyMs: string | null;
  readonly error: string | null;
  readonly createdAt: string;
  readonly completedAt: string | null;
}

@Injectable()
export class PlatformOpsReportQueriesService {
  private requireTx(): NonNullable<TenantContext["tx"]> {
    const context = requireTenantContext();
    if (context.tx === undefined) {
      throw new Error("platform-ops report queries require an ambient tenant scope");
    }
    return context.tx;
  }

  /**
   * `platform.quota-usage` — the tenant's ONE quota row with the four
   * canon axes' limit/used pairs + the utilization bands folded inside
   * the SQL (the pct at the DB's own round(...,1); a zero limit renders
   * NULL — the honest absent band).
   */
  async quotaUsage(): Promise<QuotaUsageRow | undefined> {
    const tx = this.requireTx();
    const rows = await tx.execute<Record<string, unknown>>(sql`
      SELECT storage_bytes_limit::text AS "storageBytesLimit",
        storage_bytes_used::text AS "storageBytesUsed",
        CASE WHEN storage_bytes_limit > 0
          THEN round((storage_bytes_used::numeric / storage_bytes_limit) * 100, 1)::text
        END AS "storagePct",
        document_count_limit AS "documentCountLimit", document_count_used AS "documentCountUsed",
        CASE WHEN document_count_limit > 0
          THEN round((document_count_used::numeric / document_count_limit) * 100, 1)::text
        END AS "documentPct",
        api_calls_monthly_limit AS "apiCallsMonthlyLimit", api_calls_monthly_used AS "apiCallsMonthlyUsed",
        CASE WHEN api_calls_monthly_limit > 0
          THEN round((api_calls_monthly_used::numeric / api_calls_monthly_limit) * 100, 1)::text
        END AS "apiCallsPct",
        report_runs_monthly_limit AS "reportRunsMonthlyLimit", report_runs_monthly_used AS "reportRunsMonthlyUsed",
        CASE WHEN report_runs_monthly_limit > 0
          THEN round((report_runs_monthly_used::numeric / report_runs_monthly_limit) * 100, 1)::text
        END AS "reportRunsPct",
        storage_enabled AS "storageEnabled", documents_enabled AS "documentsEnabled",
        api_calls_enabled AS "apiCallsEnabled", report_runs_enabled AS "reportRunsEnabled",
        warning_threshold_pct AS "warningThresholdPct", overage_policy AS "overagePolicy",
        usage_window_start::text AS "usageWindowStart", last_sweep_at AS "lastSweepAt"
      FROM tenant_quotas
      WHERE tenant_id = erp.current_tenant_id()
    `);
    return rows.rows[0] as QuotaUsageRow | undefined;
  }

  /**
   * `platform.backup-history` — the tenant's backup register within the
   * window (the source rows AND the drill rows — the recorded-drill
   * evidence: the drift record + the SQL-extracted restore/verify
   * timings, the register's own columns verbatim).
   */
  async backupHistory(from: string, to: string): Promise<readonly BackupHistoryRow[]> {
    const tx = this.requireTx();
    const rows = await tx.execute<Record<string, unknown>>(sql`
      SELECT id, job_no AS "jobNo", kind, status, is_drill AS "isDrill",
        artifact_bytes::text AS "artifactBytes", checksum_sha256 AS "checksumSha256",
        row_count AS "rowCount", duration_ms AS "durationMs",
        drift_row_count AS "driftRowCount", drift_checksum AS "driftChecksum",
        (phase_timings->>'restoreMs')::bigint::text AS "restoreMs",
        (phase_timings->>'verifyMs')::bigint::text AS "verifyMs",
        error, created_at AS "createdAt", completed_at AS "completedAt"
      FROM tenant_backup_jobs
      WHERE tenant_id = erp.current_tenant_id()
        AND created_at >= ${from}::date AND created_at < (${to}::date + 1)
      ORDER BY created_at DESC, id DESC
      LIMIT 500
    `);
    return rows.rows as unknown as readonly BackupHistoryRow[];
  }
}
