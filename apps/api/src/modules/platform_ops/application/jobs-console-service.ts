import { Inject, Injectable } from "@nestjs/common";

import { withPlatformScope } from "../../../infra/db/tenant-context";
import { getBoss } from "../../../infra/jobs/boss";
import { childLogger } from "../../../infra/observability/logger";
import { AuditService } from "../../audit/api/audit";
import {
  JobNotFoundError,
  JobQueueNotFoundError,
  JobRetryInvalidError,
} from "../domain/jobs-console-errors";
import * as store from "../infrastructure/jobs-console.store";
import type { BossJobRow } from "../infrastructure/jobs-console.store";

/**
 * PHASE-059 (W-159 — T-07, CR-29/PL-05, dated 2026-12-10) ·
 * `jobs-console-service` — THE JOBS CONSOLE (D-07's own letter:
 * «reads walk the boss schema's own tables (queue list, counts); the
 * retry/dead-letter ACTIONS go through pg-boss's own API surface (never
 * raw UPDATEs on boss tables), every action audited through the
 * platform audit ledger»).
 *
 * THE SURFACE: the queue board (the catalog + the live per-state
 * counts), the dead-letter inspection (the FAILED rows — the engine's
 * own failure record: state, attempts, timestamps, the `output` it
 * wrote, the payload's CONTRACT axes only: tenantId + correlationId —
 * never the payload body), the single-job inspection, and THE RETRY
 * ACT — pg-boss's own `retry()` (the plan that moves FAILED rows to
 * `retry` and bumps the budget), preceded by a state read for the
 * typed refusal and followed by the platform-ledger audit row.
 *
 * THE ACT LAW: the boss engine's tables are NEVER written by this
 * service (the only SQL here is SELECT — the reads D-07 permits); the
 * retry goes through `boss.retry()` exactly as pg-boss ships it, and
 * the act's evidence is the platform audit row (`platform.jobs.retried`
 * — before/after states, actor, the queue + job axes). The act and the
 * audit row are two commits by necessity (the engine's own driver owns
 * the job write; the platform UoW owns the ledger) — the audit row is
 * written only AFTER the engine confirms the move (`affected === 1`),
 * and a ledger failure surfaces loudly (never a silent act).
 *
 * THE GATE LAW (the console's guards, not this service): the routes
 * are `platform.jobs`-keyed + `@PlatformScope()` (platform_admin only —
 * the 0060 law); reads carry no audit row (the SLO precedent — only
 * state changes do), every ACT does.
 */

const log = childLogger({ module: "platform-jobs-console" });

/**
 * pg-boss v10's own typings under-declare `retry` (`Promise<void>` in
 * types.d.ts) while the runtime returns the command response
 * (`{ jobs, requested, affected }` — manager.mapCommandResponse over the
 * retry plan's `SELECT COUNT(*) from results`). The console reads the
 * engine's honest `affected` count through this local narrowing of that
 * one seam — never by re-implementing the plan, never by writing the
 * tables itself.
 */
interface BossRetryResponse {
  jobs: string[];
  requested: number;
  affected: number;
}

/** The dead-letter list's honest cap (the paginated-reader floor). */
export const MAX_FAILED_LIST = 200;

@Injectable()
export class JobsConsoleService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  /** The queue board: every catalog queue + its live per-state counts. */
  async overview(): Promise<readonly store.QueueBoardRow[]> {
    return store.listQueueBoard();
  }

  /**
   * THE DEAD-LETTER INSPECTION: the queue's FAILED rows (the board's
   * honest not-found first — an unknown queue is a typed 404, never a
   * misleading empty list).
   */
  async failedJobs(queue: string, limit: number): Promise<readonly BossJobRow[]> {
    const catalogRow = await store.findQueue(queue);
    if (catalogRow === undefined) {
      throw new JobQueueNotFoundError(queue);
    }
    return store.listFailedJobs(queue, Math.min(limit, MAX_FAILED_LIST));
  }

  /** One job's inspection row (the queue's honest not-founds first). */
  async jobDetail(queue: string, jobId: string): Promise<BossJobRow> {
    const catalogRow = await store.findQueue(queue);
    if (catalogRow === undefined) {
      throw new JobQueueNotFoundError(queue);
    }
    const row = await store.findJob(queue, jobId);
    if (row === undefined) {
      throw new JobNotFoundError(queue, jobId);
    }
    return row;
  }

  /**
   * THE RETRY ACT — the console's one state change: read the row (the
   * typed state guard + the before evidence), move it through
   * pg-boss's own retry plan, audit the act on the platform ledger,
   * return the row as it stands after the engine's move.
   */
  async retryJob(
    actorId: string | undefined,
    queue: string,
    jobId: string,
  ): Promise<BossJobRow> {
    const catalogRow = await store.findQueue(queue);
    if (catalogRow === undefined) {
      throw new JobQueueNotFoundError(queue);
    }
    const before = await store.findJob(queue, jobId);
    if (before === undefined) {
      throw new JobNotFoundError(queue, jobId);
    }
    if (before.state !== "failed") {
      throw new JobRetryInvalidError(queue, jobId, before.state);
    }
    // THE ACT — pg-boss's own API surface, never a raw UPDATE: the
    // engine's retry plan moves FAILED rows to `retry` and bumps the
    // budget (`retry_limit + 1`); `affected` is the engine's own
    // count of the rows it moved.
    const outcome = (await getBoss().retry(queue, jobId)) as unknown as BossRetryResponse;
    if (outcome.affected !== 1) {
      // The honest race disclosure: the row moved between the read and
      // the engine's plan (another operator retried it, or a worker
      // flipped the state) — a typed refusal, never a silent no-op.
      log.warn(
        { action: "jobs-console-retry-race", queue, jobId, affected: outcome.affected },
        "the retry plan moved no rows (state changed under the read)",
      );
      throw new JobRetryInvalidError(queue, jobId, "changed-under-read");
    }
    const after = await store.findJob(queue, jobId);
    if (after === undefined) {
      throw new JobNotFoundError(queue, jobId);
    }
    // The act's ledger row — the platform UoW (the engine's own
    // driver already committed the move; the ledger records the act
    // with the before/after the engine produced).
    await withPlatformScope(async () => {
      await this.audit.recordPlatform({
        action: "platform.jobs.retried",
        entityType: "boss.job",
        entityId: jobId,
        actorId,
        before: {
          queue,
          state: before.state,
          retryCount: before.retryCount,
          retryLimit: before.retryLimit,
        },
        after: {
          queue,
          state: after.state,
          retryCount: after.retryCount,
          retryLimit: after.retryLimit,
          startAfter: after.startAfter,
        },
      });
    });
    return after;
  }
}
