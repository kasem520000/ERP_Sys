import type PgBoss from "pg-boss";

import { getBoss } from "../../../infra/jobs/boss";
import { childLogger } from "../../../infra/observability/logger";

import type { BackupService } from "../application/backup-service";

/**
 * PHASE-059 (W-156 — T-04, CR-29/PL-16/G-14, dated 2026-12-10): THE
 * AUTO-DR VERIFICATION SWEEP TRANSPORT — the pg-boss scheduled pair the
 * wave's own register names (D-04: «the auto-DR verification job
 * re-runs the restore path on schedule and records the drift check»):
 *
 * `platform.auto-drill-sweep` — the scheduled lane: Sundays 03:10 UTC
 * (a quiet slot after the weekly storage snapshot — the BCP §4's own
 * cadence); the worker runs `runAutoDrillSweep()` (every ACTIVE
 * tenant, the retention-sweep's own isolation law), and each eligible
 * tenant's drill is LAUNCHED onto the SAME `platform.backup-run`
 * worker queue the console's drills ride (the F-7 law: one run path,
 * never two — the sweep decides, the queue executes, the alerting
 * rides the drill's own recorded outcome).
 *
 * The queue registration is the retention-sweep's own degraded-boot
 * discipline verbatim (createQueue idempotent → work → schedule; a
 * registration failure never takes the module down; the pg-boss engine
 * itself is NEVER modified — the phase doc §2's fence).
 */

const log = childLogger({ module: "platform-auto-drill-sweep" });

export const PLATFORM_AUTO_DRILL_SWEEP_QUEUE = "platform.auto-drill-sweep";

/** The cadence: weekly, Sundays 03:10 UTC (the BCP §4 document's own
 * law — the same constant the docs reference; the 7-day eligibility
 * window on the service side is its guard). */
export const PLATFORM_AUTO_DRILL_SWEEP_CRON = "10 3 * * 0";

export async function registerAutoDrillSweepJob(backups: BackupService): Promise<void> {
  const boss: PgBoss = getBoss();
  try {
    await boss.createQueue(PLATFORM_AUTO_DRILL_SWEEP_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(PLATFORM_AUTO_DRILL_SWEEP_QUEUE, async () => {
    try {
      await backups.runAutoDrillSweep();
    } catch (error) {
      // The per-tenant launches are already isolated inside the sweep
      // (the retention-sweep law); a failure here is the sweep's own
      // transport record — logged, never a redelivery loop.
      log.warn(
        { action: "auto-drill-sweep-failed", err: error },
        "auto-DR verification sweep failed — the register is the record",
      );
    }
  });
  await boss
    .schedule(PLATFORM_AUTO_DRILL_SWEEP_QUEUE, PLATFORM_AUTO_DRILL_SWEEP_CRON, { system: true })
    .catch(() => undefined);
}
