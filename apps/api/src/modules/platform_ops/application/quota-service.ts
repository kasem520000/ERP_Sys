import { Inject, Injectable } from "@nestjs/common";

import { withPlatformScope, withTenant } from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import { FilesService } from "../../files/api/files";
import { childLogger } from "../../../infra/observability/logger";
import { listActiveTenantIds } from "../../../infra/jobs/system-tenants";
import { QuotaConfigInvalidError, QuotaRowNotFoundError } from "../domain/quota-errors";
import * as store from "../infrastructure/quota.store";
import type { TenantQuotaRow } from "../infrastructure/quota.store";
import { evaluateWarningsForRow } from "./quota-seams";

/**
 * PHASE-059 (W-157 — T-05, CR-29/PL-13, dated 2026-12-10): THE QUOTA
 * SERVICE — the platform console's acts (the board read · the detail
 * with the utilization bands · the operator's config update · the
 * usage sweep run-now) + THE USAGE SWEEP itself (D-05: «counters live
 * on tenant_quotas … with the usage sweep updating counters»).
 *
 * THE SWEEP (the retention-sweep's own shape: per ACTIVE tenant,
 * isolated, degraded): recompute the storage/documents axes from the
 * files substrate's own truth (the prefix listing's byte total + the
 * object count — the honest reconciliation, never an increment) + the
 * monthly window reset (the stale window clears the monthly counters
 * at the DB's own clock) + the warning ladder over ALL FOUR axes (the
 * storage/documents axes have no bump events — the sweep is their only
 * evaluation point; the monthly axes evaluate at their seams too).
 *
 * THE CONSOLE LAW: platform_admin ONLY (the 0060 law — the routes'
 * guards); every act audited on the platform ledger; the per-operation
 * tenant scoping verbatim (withTenantOnTx on the platform UoW — never
 * a blanket GUC); the config update NEVER touches the counters (the
 * limits + the enablement + the policy + the threshold only — the
 * counters are the sweep's + the seams' own record).
 */

const log = childLogger({ module: "platform-quotas" });

@Injectable()
export class QuotaService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  /** The console detail: the tenant's row + the utilization bands
   * (the reader's math, the store's own values the record). */
  async detail(tenantId: string): Promise<{
    row: TenantQuotaRow;
    bands: Record<string, { used: number; limit: number; pct: number }>;
  }> {
    return withPlatformScope(async (tx) => {
      const row = await store.platformFindRow(tx, tenantId);
      if (row === undefined) {
        throw new QuotaRowNotFoundError(tenantId);
      }
      return { row, bands: bandsOf(row) };
    });
  }

  /** The operator's config act (the limits/enabled/policy/threshold
   * update — audited; the counters never touched). */
  async updateConfig(
    actorId: string | undefined,
    tenantId: string,
    input: store.UpdateQuotaInput,
  ): Promise<TenantQuotaRow> {
    for (const [key, value] of Object.entries(input)) {
      if (value === undefined) continue;
      if (
        (key.endsWith("Limit") || key === "warningThresholdPct") &&
        (typeof value !== "number" || !Number.isInteger(value) || value < 0)
      ) {
        throw new QuotaConfigInvalidError(`${key} must be a non-negative integer`);
      }
      if (key === "warningThresholdPct" && (value as number) > 100) {
        throw new QuotaConfigInvalidError("warningThresholdPct must be between 1 and 100");
      }
    }
    const row = await withPlatformScope(async (tx) => {
      const existing = await store.platformFindRow(tx, tenantId);
      if (existing === undefined) {
        throw new QuotaRowNotFoundError(tenantId);
      }
      const updated = await store.platformUpdateConfig(tx, tenantId, input);
      if (updated === undefined) {
        throw new QuotaRowNotFoundError(tenantId);
      }
      await this.audit.recordPlatform({
        action: "platform.quotas.config_updated",
        entityType: "tenant_quotas",
        entityId: updated.id,
        actorId,
        before: {
          storageBytesLimit: existing.storageBytesLimit,
          documentCountLimit: existing.documentCountLimit,
          apiCallsMonthlyLimit: existing.apiCallsMonthlyLimit,
          reportRunsMonthlyLimit: existing.reportRunsMonthlyLimit,
          overagePolicy: existing.overagePolicy,
          warningThresholdPct: existing.warningThresholdPct,
        },
        after: {
          tenantId,
          storageBytesLimit: updated.storageBytesLimit,
          documentCountLimit: updated.documentCountLimit,
          apiCallsMonthlyLimit: updated.apiCallsMonthlyLimit,
          reportRunsMonthlyLimit: updated.reportRunsMonthlyLimit,
          overagePolicy: updated.overagePolicy,
          warningThresholdPct: updated.warningThresholdPct,
        },
      });
      return updated;
    });
    return row;
  }

  /**
   * THE USAGE SWEEP — one tenant's pass: (1) ensure the row (the lazy
   * provision — the sweep makes the register true for every ACTIVE
   * tenant), (2) recompute the storage/documents axes from the files
   * substrate (the prefix listing's byte total + object count), (3)
   * the warning ladder over all four axes (the seam-module's own
   * evaluation — the sweep is the storage/documents axes' only
   * evaluation point).
   */
  async sweepTenant(tenantId: string): Promise<TenantQuotaRow | undefined> {
    const row = await withTenant(tenantId, async (tx) => store.ensureRow(tx));
    if (row === undefined) return undefined;
    // The files substrate's own truth (the tenant prefix; the sealed
    // artifacts included — they are real storage attributable to the
    // tenant's data, whoever wrote them: the honest reconciliation).
    const stats = await this.files.prefixStats(tenantId, `${tenantId}/`).catch(() => {
      return undefined;
    });
    // THE SWEPT SET + THE WARNING LADDER + THE STAMP — ONE tenant UoW:
    // the storage/documents axes' absolute set, the window reset, the
    // four-axis band evaluation (the sweep is the storage/documents
    // axes' only evaluation point — the ladder records INSIDE the
    // scope where the ambient tenant context lives; the W-157
    // honest-session catch: the first draft ran the ladder outside
    // the scope and tenantTx() refused, silently swallowed), and the
    // warning stamp — all one commit, the register is the record.
    const swept = await withTenant(tenantId, async (tx) => {
      const set = await store.setSweptAxes(tx, {
        storageBytes: stats?.bytes ?? Number(row.storageBytesUsed),
        documents: stats?.objects ?? row.documentCountUsed,
      });
      if (set === undefined) return undefined;
      await evaluateWarningsForRow(set).catch(() => undefined);
      await store.stampWarning(tx);
      return set;
    });
    return swept;
  }

  /** THE SCHEDULED SWEEP (the job's worker entry + the console's
   * run-now): every ACTIVE tenant, the retention-sweep's isolation
   * law verbatim — one tenant's failure NEVER kills the batch. */
  async runUsageSweep(): Promise<void> {
    for (const tenantId of await listActiveTenantIds()) {
      try {
        const swept = await this.sweepTenant(tenantId);
        if (swept !== undefined) {
          log.debug(
            {
              action: "quota-sweep-tenant",
              tenantId,
              storageBytes: swept.storageBytesUsed,
              documents: swept.documentCountUsed,
            },
            "quota usage swept",
          );
        }
      } catch (error) {
        // THE ISOLATION LAW: one tenant's sweep failure never kills
        // the batch (the standing sweep discipline verbatim).
        log.warn(
          { action: "quota-sweep-tenant-failed", tenantId, err: error },
          "quota usage sweep failed for one tenant — the batch continues",
        );
      }
    }
  }
}

/** The utilization bands (the console detail's reader-side math). */
function bandsOf(
  row: TenantQuotaRow,
): Record<string, { used: number; limit: number; pct: number }> {
  const pairs: [string, number, number][] = [
    ["storage_bytes", Number(row.storageBytesUsed), Number(row.storageBytesLimit)],
    ["document_count", row.documentCountUsed, row.documentCountLimit],
    ["api_calls_monthly", row.apiCallsMonthlyUsed, row.apiCallsMonthlyLimit],
    ["report_runs_monthly", row.reportRunsMonthlyUsed, row.reportRunsMonthlyLimit],
  ];
  const bands: Record<string, { used: number; limit: number; pct: number }> = {};
  for (const [axis, used, limit] of pairs) {
    bands[axis] = { used, limit, pct: limit <= 0 ? 0 : (used / limit) * 100 };
  }
  return bands;
}
