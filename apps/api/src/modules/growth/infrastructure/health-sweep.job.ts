import type PgBoss from "pg-boss";

import { getBoss } from "../../../infra/jobs/boss";
import { childLogger } from "../../../infra/observability/logger";

import { HealthScoringService } from "../application/health-service";

/**
 * PHASE-065 (W-273 — T-06, D-13, dated 2026-12-18): THE CUSTOMER-HEALTH
 * RECOMPUTE SWEEP — the scheduled advisory lane (the 059 sweep class:
 * the queue of record is pg-boss, the engine never modified — the
 * sandbox-expiry.job / quota-sweep.job shape verbatim).
 *
 * - THE CADENCE: daily at 05:45 UTC — the LAST slot of the fleet's
 *   early-morning maintenance cluster (the scorecard 02:40 · the
 *   sandbox expiry 02:45 · the budgeting control 02:50 · the credit
 *   scoring 02:55 · the loyalty expiry 03:05 · the auto-drill Sundays
 *   03:10 · the retention 03:15 · the gift cards 03:20 · the digests
 *   03:30 · the purge 03:50 · the nudges 04:00 · the sync retention
 *   04:10 · the signature expiry 04:15 · the assets 04:30 · the quota
 *   usage 04:45 · the obligation alerts 05:15 · the guarantees + the
 *   CRM reminders 05:30 — the health recompute is ADVISORY by law, so
 *   it rides AFTER every operational sweep: a day's signals settle
 *   first, the score recomputes last).
 * - THE DEGRADED BOOT: the registration failure never takes the module
 *   down (the createQueue idempotence + the swallowed schedule — the
 *   retention-sweep's own discipline; the next boot re-registers);
 *   the worker lane runs the SAME implementation the console's manual
 *   all-tenants act + the specs drive (HealthScoringService.
 *   recomputeAll — the F-7 one-path law).
 * - THE REGISTER IS THE RECORD: the sweep's evidence is the
 *   customer_health_scores rows themselves (computed_by 'SWEEP' +
 *   computed_at) — no audit row, the quota run-now precedent (an
 *   advisory recompute, never a state-changing business act).
 */

const log = childLogger({ module: "growth-health-sweep" });

export const GROWTH_HEALTH_SWEEP_QUEUE = "platform.growth-health-sweep";
/** Daily 05:45 UTC — after the whole maintenance cluster (disclosed at
 * the file header: the advisory lane rides last). */
export const GROWTH_HEALTH_SWEEP_CRON = "45 5 * * *";

export async function registerGrowthHealthSweepJob(
  health: HealthScoringService,
): Promise<void> {
  const boss: PgBoss = getBoss();
  try {
    await boss.createQueue(GROWTH_HEALTH_SWEEP_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(GROWTH_HEALTH_SWEEP_QUEUE, async () => {
    try {
      await health.recomputeAll();
    } catch (error) {
      // The per-tenant passes are already isolated inside the sweep
      // (the standing sweep law); a failure here is the sweep's own
      // transport record — logged, never a redelivery loop.
      log.warn(
        { action: "growth-health-sweep-failed", err: error },
        "customer health sweep failed — the register is the record",
      );
    }
  });
  await boss
    .schedule(GROWTH_HEALTH_SWEEP_QUEUE, GROWTH_HEALTH_SWEEP_CRON, { system: true })
    .catch(() => undefined);
}
