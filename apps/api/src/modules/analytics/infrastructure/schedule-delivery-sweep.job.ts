/**
 * PHASE-057 (W-120 — T-05, CR-27; D-06 of the master plan): the scheduled-
 * delivery sweep (pg-boss, ADR-0008 — the 041 outbox sweep's own shape, the
 * every-minute cadence): per ACTIVE tenant with the analytics.self_service
 * entitlement, claim the due schedules (FOR UPDATE SKIP LOCKED — the due
 * axis advanced AT the claim) and fire each in isolation (one failure never
 * kills the batch). The worker subscription + the cron are idempotent
 * upserts by name — re-booting replaces, never duplicates.
 */
import type PgBoss from "pg-boss";
import { sql } from "drizzle-orm";

import type { TenantDb } from "../../../infra/db/client";
import { listActiveTenantIds } from "../../../infra/jobs/system-tenants";
import { withTenant } from "../../../infra/db/tenant-context";
import { ScheduleService } from "../application/schedule-service";

export const SCHEDULE_SWEEP_QUEUE = "analytics.report-schedule-sweep";
/** Every minute: the cron due axis can be as fine as the minute grain. */
export const SCHEDULE_SWEEP_CRON = "* * * * *";

export async function runScheduleDeliverySweep(
  schedules: ScheduleService,
): Promise<void> {
  for (const tenantId of await listActiveTenantIds()) {
    await withTenant(tenantId, async (tx) => {
      const entitled = await tenantHasAnalytics(tx);
      if (!entitled) return;
      await schedules.runDueSchedules(tenantId);
    }).catch(() => undefined);
  }
}

/** The entitlement gate (the kpi-sweep law, carried verbatim): the tenant's
 * materialized entitlements carry the feature key (the 0179 §2 plan
 * grants — business + enterprise). */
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

export async function registerScheduleDeliverySweepJob(
  boss: PgBoss,
  schedules: ScheduleService,
): Promise<void> {
  try {
    await boss.createQueue(SCHEDULE_SWEEP_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(SCHEDULE_SWEEP_QUEUE, async () => {
    await runScheduleDeliverySweep(schedules);
  });
  await boss.schedule(SCHEDULE_SWEEP_QUEUE, SCHEDULE_SWEEP_CRON, { system: true }).catch(
    () => undefined,
  );
}
