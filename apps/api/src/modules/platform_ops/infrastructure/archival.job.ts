import type PgBoss from "pg-boss";

import { getBoss } from "../../../infra/jobs/boss";

import { ArchivalService } from "../application/archival-service";

/**
 * PHASE-059 (W-167 — T-15, CR-29/PL-17/TB-33, dated 2026-12-11): THE
 * ARCHIVAL WORKER TRANSPORT — the export queue's own twin:
 *
 * `platform.archival-run` — the on-demand lane: the console's policy
 * create enqueues `{ tenantId, jobId }`; the worker executes the row
 * through the SAME implementation the DB-spec cold-run drives
 * (`runArchivalJob` — the cold bundle: the dormant rows of the ONE
 * documented class, sealed through the files substrate, the artifact
 * discipline recorded; the F-7 law: one path, never two).
 *
 * The queue registration is the retention-sweep's own degraded-boot
 * discipline verbatim (createQueue idempotent → work → the
 * registration failure never takes the module down; the pg-boss
 * engine itself is NEVER modified — the phase doc §2's fence).
 */

export async function registerArchivalRunJob(archival: ArchivalService): Promise<void> {
  const boss: PgBoss = getBoss();
  try {
    await boss.createQueue("platform.archival-run");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work("platform.archival-run", async (payload: unknown) => {
    const input = payload as { readonly tenantId?: unknown; readonly jobId?: unknown };
    if (
      typeof input?.tenantId !== "string" ||
      typeof input?.jobId !== "string"
    ) {
      return;
    }
    try {
      await archival.runArchivalJob(input.jobId, input.tenantId);
    } catch {
      // The row already carries the FAILED record (the register is the
      // evidence); swallow so the queue does not redeliver — the export
      // worker's own discipline verbatim.
    }
  });
}
