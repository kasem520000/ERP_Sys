import type PgBoss from "pg-boss";

import { getBoss } from "../../../infra/jobs/boss";
import { childLogger } from "../../../infra/observability/logger";

import { CampaignService } from "../application/campaign-service";

/**
 * PHASE-065 (W-276 — T-09, D-16, dated 2026-12-18): THE CAMPAIGN
 * DELIVERY SWEEP — the scheduled delivery lane (the 059 sweep class:
 * the queue of record is pg-boss, the engine never modified — the
 * health-sweep.job shape verbatim, this family's own precedent).
 *
 * - THE CADENCE: daily at 06:00 UTC — the FIRST slot AFTER the fleet's
 *   whole early-morning maintenance cluster (the scorecard 02:40 ·
 *   the sandbox expiry 02:50 · the budgeting control 02:50 · the
 *   credit scoring 02:55 · the loyalty expiry 03:05 · the auto-drill
 *   Sundays 03:10 · the retention 03:15 · the gift cards 03:20 · the
 *   digests 03:30 · the purge 03:50 · the nudges 04:00 · the sync
 *   retention 04:10 · the signature expiry 04:15 · the assets 04:30 ·
 *   the quota usage 04:45 · the obligation alerts 05:15 · the
 *   guarantees + the CRM reminders 05:30 · the advisory health
 *   recompute 05:45): the campaigns ride AFTER every signal has
 *   settled AND after the health recompute — the segment's usage arm
 *   reads usage_events directly (never the advisory register), but
 *   the platform's own outbound lane keeps its place at the cluster's
 *   tail, never interleaved with an operational sweep.
 * - THE TWO LANES (the service's sweep method — the SAME
 *   implementation the console's manual acts drive, the F-7 one-path
 *   law): the SCHEDULED campaigns whose scheduled_at has arrived
 *   activate, then every ACTIVE campaign delivers (the per-tenant
 *   dedupe makes the daily pass idempotent — a covered tenant never
 *   receives a second row).
 * - THE DEGRADED BOOT: the registration failure never takes the
 *   module down (the createQueue idempotence + the swallowed
 *   schedule — the retention-sweep's own discipline; the next boot
 *   re-registers).
 * - THE REGISTER IS THE RECORD: the sweep's evidence is the
 *   announcement_campaigns rows themselves (published_at +
 *   delivered_count + the status ladder) + the 062/041 delivery rows
 *   the act writes — no audit row (the quota run-now precedent: the
 *   register's own stamps are the evidence, never an operator
 *   identity the CHECK-closed writer columns cannot carry).
 */

const log = childLogger({ module: "growth-campaigns-sweep" });

export const GROWTH_CAMPAIGNS_SWEEP_QUEUE = "platform.growth-campaigns-sweep";
/** Daily 06:00 UTC — after the whole maintenance cluster (disclosed
 * at the file header: the platform's outbound lane rides last). */
export const GROWTH_CAMPAIGNS_SWEEP_CRON = "0 6 * * *";

export async function registerGrowthCampaignsSweepJob(
  campaigns: CampaignService,
): Promise<void> {
  const boss: PgBoss = getBoss();
  try {
    await boss.createQueue(GROWTH_CAMPAIGNS_SWEEP_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(GROWTH_CAMPAIGNS_SWEEP_QUEUE, async () => {
    try {
      await campaigns.sweep();
    } catch (error) {
      // The per-tenant passes are already isolated inside the sweep
      // (the standing sweep law); a failure here is the sweep's own
      // transport record — logged, never a redelivery loop.
      log.warn(
        { action: "growth-campaigns-sweep-failed", err: error },
        "campaign sweep failed — the register is the record",
      );
    }
  });
  await boss
    .schedule(GROWTH_CAMPAIGNS_SWEEP_QUEUE, GROWTH_CAMPAIGNS_SWEEP_CRON, { system: true })
    .catch(() => undefined);
}
