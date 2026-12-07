/**
 * PHASE-057 (W-121 — T-06, CR-27; D-07 of the master plan): the report-alert
 * evaluation sweep (pg-boss, ADR-0008 — the scorecard-sweep shape): per
 * ACTIVE tenant with the analytics.self_service entitlement, evaluate every
 * ACTIVE alert (the dataset's own aggregation through the executor — the
 * DATA-SLOT law), ISOLATED per-alert (one failure never kills the batch).
 * The dedupe windows prevent repeat spam (a breach inside the window NEVER
 * re-fires — the acceptance #3 law).
 */
import type PgBoss from "pg-boss";
import { sql } from "drizzle-orm";

import type { TenantDb } from "../../../infra/db/client";
import { listActiveTenantIds } from "../../../infra/jobs/system-tenants";
import { withTenant } from "../../../infra/db/tenant-context";
import { AlertService } from "../application/alert-service";

export const ALERT_EVAL_SWEEP_QUEUE = "analytics.report-alert-eval-sweep";
/** Every five minutes (the phase doc's own cadence). */
export const ALERT_EVAL_SWEEP_CRON = "*/5 * * * *";

export async function runAlertEvalSweep(alerts: AlertService): Promise<void> {
  for (const tenantId of await listActiveTenantIds()) {
    await withTenant(tenantId, async (tx) => {
      const entitled = await tenantHasAnalytics(tx);
      if (!entitled) return;
      await alerts.evaluateAllAlerts();
    }).catch(() => undefined);
  }
}

/** The entitlement gate (the kpi-sweep law, carried verbatim). */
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

export async function registerAlertEvalSweepJob(
  boss: PgBoss,
  alerts: AlertService,
): Promise<void> {
  try {
    await boss.createQueue(ALERT_EVAL_SWEEP_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(ALERT_EVAL_SWEEP_QUEUE, async () => {
    await runAlertEvalSweep(alerts);
  });
  await boss.schedule(ALERT_EVAL_SWEEP_QUEUE, ALERT_EVAL_SWEEP_CRON, { system: true }).catch(
    () => undefined,
  );
}
