import type PgBoss from "pg-boss";

import { getBoss } from "../../../infra/jobs/boss";
import { childLogger } from "../../../infra/observability/logger";

import type { QuotaService } from "../application/quota-service";

/**
 * PHASE-059 (W-157 — T-05, CR-29/PL-13, dated 2026-12-10): THE QUOTA
 * USAGE SWEEP TRANSPORT — the pg-boss scheduled pair (D-05: «counters
 * live on tenant_quotas … with the usage sweep updating counters»):
 *
 * `platform.quota-sweep` — daily at 04:45 UTC (the maintenance-cluster
 * class: after the retention sweep 03:15 + the signature expiry 04:15,
 * before the obligation alerts 05:15 — the same business-day
 * discipline): per ACTIVE tenant the sweep recomputes the
 * storage/documents axes from the files substrate's own truth (the
 * prefix listing's byte total + object count), resets a stale monthly
 * window at the DB's own clock, and evaluates the warning ladder over
 * all four axes (the storage/documents axes' only evaluation point).
 *
 * The queue registration is the retention-sweep's own degraded-boot
 * discipline verbatim (createQueue idempotent → work → schedule; a
 * registration failure never takes the module down; the pg-boss engine
 * itself is NEVER modified — the phase doc §2's fence). The worker
 * entry is the SAME implementation the console's run-now route rides
 * (the F-7 law: one path, never two); the per-tenant isolation lives
 * inside the service (one tenant's failure never kills the batch).
 */

const log = childLogger({ module: "platform-quota-sweep" });

export const PLATFORM_QUOTA_SWEEP_QUEUE = "platform.quota-sweep";
/** Daily 04:45 UTC — the maintenance cluster's own window. */
export const PLATFORM_QUOTA_SWEEP_CRON = "45 4 * * *";

export async function registerQuotaSweepJob(quotas: QuotaService): Promise<void> {
  const boss: PgBoss = getBoss();
  try {
    await boss.createQueue(PLATFORM_QUOTA_SWEEP_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(PLATFORM_QUOTA_SWEEP_QUEUE, async () => {
    try {
      await quotas.runUsageSweep();
    } catch (error) {
      // The per-tenant passes are already isolated inside the sweep
      // (the retention-sweep law); a failure here is the sweep's own
      // transport record — logged, never a redelivery loop.
      log.warn(
        { action: "quota-sweep-failed", err: error },
        "quota usage sweep failed — the register is the record",
      );
    }
  });
  await boss
    .schedule(PLATFORM_QUOTA_SWEEP_QUEUE, PLATFORM_QUOTA_SWEEP_CRON, { system: true })
    .catch(() => undefined);
}
