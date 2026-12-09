import type PgBoss from "pg-boss";

import { sql } from "drizzle-orm";

import type { TenantDb } from "../../../infra/db/client";
import { listActiveTenantIds } from "../../../infra/jobs/system-tenants";
import { withTenant } from "../../../infra/db/tenant-context";
import { InboxService } from "../../notifications/application/inbox-service";
import * as store from "./v31.store";

/**
 * PHASE-058 (W-146 — T-13b, CR-46 L1-19, dated 2026-12-09): THE
 * CONTRACT-OBLIGATION RENEWAL/EXPIRY ALERT SWEEP (the retention-sweep
 * shape verbatim: per ACTIVE tenant, entitlement-gated, degraded-boot,
 * isolated failures never kill the batch): the daily renewal alert
 * feeding the notification center.
 *
 * - THE CADENCE: daily at 05:15 UTC (after the signature expiry sweep's
 *   own slot — the same business-day discipline).
 * - THE ENTITLEMENT GATE: only tenants with the governance.suite
 *   entitlement (the 0187 §2 plan grants) get the sweep.
 * - THE ALERTS: each ACTIVE obligation due within 30 days (the
 *   renewal/expiry window) records ONE notification (the 'governance'
 *   category the 0191 widening added; the once-per-event dedupe key
 *   `obligation-due-{no}-{nextDueAt}` — the uq_notifications_dedupe
 *   law) + the obligation row's own last_alert_at stamp (the register's
 *   own alerting evidence).
 * - THE ISOLATION LAW + THE DEGRADED BOOT: the standing sweep laws.
 */

export const OBLIGATION_ALERT_SWEEP_QUEUE = "governance.obligation-alert-sweep";
export const OBLIGATION_ALERT_SWEEP_CRON = "15 5 * * *";

export const OBLIGATION_ALERT_WINDOW_DAYS = 30;

const inbox = new InboxService();

export async function runObligationAlertSweep(): Promise<void> {
  for (const tenantId of await listActiveTenantIds()) {
    await withTenant(tenantId, async (tx) => {
      const entitled = await tenantHasGovernanceSuite(tx);
      if (!entitled) return;
      const due = await store.listDueForAlert(tx, OBLIGATION_ALERT_WINDOW_DAYS);
      for (const obligation of due) {
        // THE ISOLATION LAW: one failure never kills the batch.
        await alertOne(obligation).catch(() => undefined);
      }
    }).catch(() => undefined);
  }
}

async function alertOne(obligation: store.ObligationRow): Promise<void> {
  const dueDate = obligation.nextDueAt ?? "";
  await inbox.record({
    category: "governance",
    severity: "warning",
    title: {
      en: `Contract obligation due: ${obligation.duty}`,
      ar: `التزام تعاقدي مستحق: ${obligation.dutyAr ?? obligation.duty}`,
    },
    body: {
      en: `The obligation ${obligation.obligationNo} (${obligation.contractFamily}) is due on ${dueDate}. The renewal/expiry alert is the register's own act.`,
      ar: `الالتزام ${obligation.obligationNo} (${obligation.contractFamily}) مستحق في ${dueDate}. تنبيه التجديد/الانتهاء من السجل نفسه.`,
    },
    actionUrl: "/governance/contracts",
    dedupeKey: `obligation-due-${obligation.obligationNo}-${dueDate}`,
  });
  await store.updateObligation(obligation.id, {
    lastAlertAt: new Date().toISOString(),
    updatedBy: null,
  });
}

/** The entitlement gate: the tenant's materialized entitlements carry
 * the feature key (the 0187 §2 plan grants — business + enterprise). */
async function tenantHasGovernanceSuite(tx: TenantDb): Promise<boolean> {
  const rows = await tx.execute(sql`
    SELECT 1 FROM entitlements
    WHERE tenant_id = erp.current_tenant_id()
      AND feature_key = 'governance.suite'
      AND (expires_at IS NULL OR expires_at > now())
    LIMIT 1
  `);
  return (rows.rows as unknown as unknown[]).length > 0;
}

export async function registerObligationAlertSweepJob(boss: PgBoss): Promise<void> {
  try {
    await boss.createQueue(OBLIGATION_ALERT_SWEEP_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(OBLIGATION_ALERT_SWEEP_QUEUE, async () => {
    await runObligationAlertSweep();
  });
  await boss
    .schedule(OBLIGATION_ALERT_SWEEP_QUEUE, OBLIGATION_ALERT_SWEEP_CRON, { system: true })
    .catch(() => undefined);
}
