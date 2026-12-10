import type PgBoss from "pg-boss";

import { getBoss } from "../../../infra/jobs/boss";

import { SandboxExpiryService } from "../application/sandbox-expiry-service";

/**
 * PHASE-059 (W-161 — T-09, D-09, dated 2026-12-10): THE SANDBOX-EXPIRY
 * SWEEP — the scheduled auto-expiry lane over the 0060 SANDBOX plane
 * (the 0112 isolate class: the retention-sweep's own shape verbatim —
 * the queue of record is pg-boss, the engine never modified).
 *
 * - THE CADENCE: daily at 02:45 UTC — before the fleet's early-morning
 *   class (the auto-drill 03:10 Sundays · the retention sweep 03:15 ·
 *   the purge sweep 03:50 · the sync retention 04:10): an expired
 *   sandbox's access is cut at the day's first sweep, ahead of every
 *   other automated act.
 * - THE DEGRADED BOOT: the registration failure never takes the module
 *   down (the schedule is an idempotent replace — the retention
 *   sweep's own discipline); the worker lane runs the SAME three acts
 *   the spec drives (`SandboxExpiryService.sweep`).
 * - THE 040 FENCE: the provisioning plane stands untouched — this file
 *   registers the EXPIRY lane only (the 0060 plane's own sweep), a new
 *   file in the operations module, never a modification of the
 *   provisioning surface.
 */

export const SANDBOX_EXPIRY_SWEEP_QUEUE = "platform.sandbox-expiry";
export const SANDBOX_EXPIRY_SWEEP_CRON = "45 2 * * *";

export async function registerSandboxExpirySweepJob(
  sandboxes: SandboxExpiryService,
): Promise<void> {
  const boss: PgBoss = getBoss();
  try {
    await boss.createQueue(SANDBOX_EXPIRY_SWEEP_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(SANDBOX_EXPIRY_SWEEP_QUEUE, async () => {
    await sandboxes.sweep();
  });
  await boss.schedule(SANDBOX_EXPIRY_SWEEP_QUEUE, SANDBOX_EXPIRY_SWEEP_CRON, { system: true }).catch(
    () => undefined,
  );
}
