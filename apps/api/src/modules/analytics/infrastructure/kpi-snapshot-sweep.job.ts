/**
 * PHASE-057 (W-119 — T-04, CR-27): the KPI snapshot nightly sweep (pg-boss,
 * ADR-0008 — the scorecard-sweep shape verbatim): per ACTIVE tenant with the
 * analytics.self_service entitlement, materialize every ACTIVE KPI
 * definition's current-period snapshot. THE ISOLATION LAWS: per-tenant
 * `withTenant` scopes (a failure never kills the sweep), per-KPI isolation
 * inside the batch (a broken measure records its FAILED snapshot and never
 * touches the others — the acceptance #4 honesty law). Idempotency: the
 * upsert REPLACES the period's snapshot — a re-run converges, nothing
 * accumulates.
 */
import type PgBoss from "pg-boss";
import { sql } from "drizzle-orm";

import type { TenantDb } from "../../../infra/db/client";
import { listActiveTenantIds } from "../../../infra/jobs/system-tenants";
import { withTenant } from "../../../infra/db/tenant-context";
import { KpiService } from "../application/kpi-service";

export const KPI_SWEEP_QUEUE = "analytics.kpi-snapshot-sweep";
export const KPI_SWEEP_CRON = "20 2 * * *";

export async function runKpiSnapshotSweep(
  kpis: KpiService,
): Promise<void> {
  for (const tenantId of await listActiveTenantIds()) {
    await withTenant(tenantId, async (tx) => {
      const entitled = await tenantHasAnalytics(tx);
      if (!entitled) return;
      await kpis.materializeAllKpis();
    }).catch(() => undefined);
  }
}

/** The entitlement gate: the tenant's materialized entitlements carry the
 * feature key (the 0179 §2 plan grants — business + enterprise). */
async function tenantHasAnalytics(tx: TenantDb): Promise<boolean> {
  const rows = await tx.execute(sql`
    SELECT 1 FROM entitlements
    WHERE tenant_id = erp.current_tenant_id()
      AND feature_key = 'analytics.self_service'
      AND (expires_at IS NULL OR expires_at > now())
    LIMIT 1
  `);
  return (rows.rows as unknown as unknown[]).length > 0;
}

export async function registerKpiSnapshotSweepJob(
  boss: PgBoss,
  kpis: KpiService,
): Promise<void> {
  try {
    await boss.createQueue(KPI_SWEEP_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(KPI_SWEEP_QUEUE, async () => {
    await runKpiSnapshotSweep(kpis);
  });
  await boss.schedule(KPI_SWEEP_QUEUE, KPI_SWEEP_CRON, { system: true }).catch(
    () => undefined,
  );
}
