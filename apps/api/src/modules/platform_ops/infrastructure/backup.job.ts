import type PgBoss from "pg-boss";

import { getBoss } from "../../../infra/jobs/boss";
import { childLogger } from "../../../infra/observability/logger";

import { BackupService, PLATFORM_BACKUP_RUN_QUEUE } from "../application/backup-service";

/**
 * PHASE-059 (W-154 — T-02, CR-29/H-19, dated 2026-12-09): THE BACKUP
 * WORKER TRANSPORT — the pg-boss pair the register's own migration
 * names («the backup/export jobs ride pg-boss as the queue of record»):
 *
 * `platform.backup-run` — the on-demand lane: the console's create act
 * (and the drill launch) enqueues `{ tenantId, jobId }`; the worker
 * executes the row through the SAME implementations the DB-spec drill
 * drives (`runBackupJob` — the snapshot export or the recorded drill by
 * the row's own is_drill axis; the F-7 law: one path, never two).
 *
 * The queue registration is the retention-sweep's own degraded-boot
 * discipline verbatim (createQueue idempotent → work → the registration
 * failure never takes the module down; the pg-boss engine itself is
 * NEVER modified — the phase doc §2's fence).
 */

const log = childLogger({ module: "platform-backup-jobs" });

interface BackupRunJobPayload {
  readonly tenantId: string;
  readonly jobId: string;
}

export async function registerBackupRunJob(backups: BackupService): Promise<void> {
  const boss: PgBoss = getBoss();
  try {
    await boss.createQueue(PLATFORM_BACKUP_RUN_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(PLATFORM_BACKUP_RUN_QUEUE, async (payload: unknown) => {
    const input = payload as BackupRunJobPayload;
    if (
      typeof input?.tenantId !== "string" ||
      typeof input?.jobId !== "string"
    ) {
      log.warn({ action: "backup-run-malformed-payload" }, "backup run payload malformed");
      return;
    }
    try {
      await backups.runBackupJob(input.jobId, input.tenantId);
    } catch (error) {
      // The row already carries the FAILED record (the register is the
      // evidence); the worker's throw would only retry a completed
      // failure — log and succeed so the queue does not redeliver.
      log.warn(
        { action: "backup-run-failed", jobId: input.jobId, err: error },
        "backup run failed — the job row records the outcome",
      );
    }
  });
}
