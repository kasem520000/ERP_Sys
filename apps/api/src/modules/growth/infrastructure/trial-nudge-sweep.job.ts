import type PgBoss from "pg-boss";

import { getBoss } from "../../../infra/jobs/boss";
import { childLogger } from "../../../infra/observability/logger";

import { TrialNudgeService } from "../application/trial-nudge-service";

/**
 * PHASE-065 (W-280 — T-13, D-20 THE CONVERSION LAW, dated 2026-12-18):
 * THE TRIAL-EXPIRY NUDGE SWEEP — the scheduled conversion-guidance lane
 * (the 059 sweep class: the queue of record is pg-boss, the engine never
 * modified — the campaign-sweep.job shape verbatim, this family's own
 * second scheduled lane).
 *
 * - THE CADENCE: daily at 06:15 UTC — the slot AFTER this family's own
 *   campaigns lane (06:00 — the platform outbound cluster's head) and
 *   clear of every operational sweep (the health recompute 05:45 · the
 *   guarantees 05:30 · the obligation alerts 05:15 · the quota usage
 *   04:45 · the assets 04:30 · the signature expiry 04:15 · the sync
 *   retention 04:10 · the digest nudges 04:00 · the purge 03:50 · the
 *   digests 03:30 · the gift cards 03:20 · the retention 03:15 · the
 *   auto-drill Sundays 03:10 · the loyalty expiry 03:05 · the credit
 *   scoring 02:55 · the budgeting control 02:50 · the sandbox expiry
 *   02:45 · the scorecard 02:40): the trial nudges are the growth
 *   family's SECOND outbound lane, riding after the campaigns' own
 *   pass, never interleaved with an operational sweep.
 * - THE ONE-PATH LAW: the worker lane runs the SAME implementation the
 *   specs drive (TrialNudgeService.sweep — the F-7 law); the per-tenant
 *   passes are isolated inside the sweep (one tenant's failure never
 *   kills the batch), and the per-mark dedupe (uq_notifications_dedupe
 *   + the email-leg probe) makes the daily pass idempotent — a covered
 *   (mark, tenant, owner) never receives a second row.
 * - THE DEGRADED BOOT: the registration failure never takes the module
 *   down (the createQueue idempotence + the swallowed schedule — the
 *   retention-sweep's own discipline; the next boot re-registers).
 * - THE REGISTER IS THE RECORD: the sweep's evidence is the delivered
 *   rows themselves (the 062 notifications rows + the 041 NUDGE outbox
 *   rows) + the log line's counts — NO audit row (the tips class: the
 *   nudge is advisory guidance, never a state-changing business act;
 *   the quota run-now precedent).
 */

const log = childLogger({ module: "growth-trial-nudges-sweep" });

export const GROWTH_TRIAL_NUDGES_SWEEP_QUEUE = "platform.growth-trial-nudges-sweep";
/** Daily 06:15 UTC — after the campaigns lane (06:00), the growth
 * family's second outbound slot (disclosed at the file header). */
export const GROWTH_TRIAL_NUDGES_SWEEP_CRON = "15 6 * * *";

export async function registerGrowthTrialNudgesSweepJob(
  nudges: TrialNudgeService,
): Promise<void> {
  const boss: PgBoss = getBoss();
  try {
    await boss.createQueue(GROWTH_TRIAL_NUDGES_SWEEP_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(GROWTH_TRIAL_NUDGES_SWEEP_QUEUE, async () => {
    try {
      await nudges.sweep();
    } catch (error) {
      // The per-tenant passes are already isolated inside the sweep
      // (the standing sweep law); a failure here is the sweep's own
      // transport record — logged, never a redelivery loop.
      log.warn(
        { action: "growth-trial-nudges-sweep-failed", err: error },
        "trial nudge sweep failed — the delivered rows are the record",
      );
    }
  });
  await boss
    .schedule(GROWTH_TRIAL_NUDGES_SWEEP_QUEUE, GROWTH_TRIAL_NUDGES_SWEEP_CRON, { system: true })
    .catch(() => undefined);
}
