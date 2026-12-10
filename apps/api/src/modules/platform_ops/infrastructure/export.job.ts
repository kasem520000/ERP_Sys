import { getBoss } from "../../../infra/jobs/boss";
import { childLogger } from "../../../infra/observability/logger";

import { ExportService, PLATFORM_EXPORT_RUN_QUEUE } from "../application/export-service";

/**
 * PHASE-059 (W-155 — T-03, CR-29/TB-32, dated 2026-12-09): THE EXPORT
 * WORKER TRANSPORT — the backup queue's own twin:
 *
 * `platform.export-run` — the on-demand lane: the console's create act
 * enqueues `{ tenantId, jobId }`; the worker executes the row through
 * the SAME implementation the DB-spec reconstruction drill drives
 * (`runExportJob` — the portability bundle: JSON + CSV per class over
 * the documented catalog, the manifest version, the entity-counts
 * evidence; the F-7 law: one path, never two).
 *
 * The queue registration is the retention-sweep's own degraded-boot
 * discipline verbatim (createQueue idempotent → work → the registration
 * failure never takes the module down; the pg-boss engine itself is
 * NEVER modified — the phase doc §2's fence).
 */

const log = childLogger({ module: "platform-export-jobs" });

interface ExportRunJobPayload {
  readonly tenantId: string;
  readonly jobId: string;
}

export async function registerExportRunJob(exports: ExportService): Promise<void> {
  const boss = getBoss();
  try {
    await boss.createQueue(PLATFORM_EXPORT_RUN_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(PLATFORM_EXPORT_RUN_QUEUE, async (payload: unknown) => {
    const input = payload as ExportRunJobPayload;
    if (typeof input?.tenantId !== "string" || typeof input?.jobId !== "string") {
      log.warn({ action: "export-run-malformed-payload" }, "export run payload malformed");
      return;
    }
    try {
      await exports.runExportJob(input.jobId, input.tenantId);
    } catch (error) {
      // The row already carries the FAILED record (the register is the
      // evidence); log and succeed so the queue does not redeliver.
      log.warn(
        { action: "export-run-failed", jobId: input.jobId, err: error },
        "export bundle run failed — the job row records the outcome",
      );
    }
  });
}
