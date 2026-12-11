import { getPool } from "../../../infra/db/client";

/**
 * PHASE-059 (W-164 — T-12, D-13, dated 2026-12-10) · `health.store` —
 * THE SYSTEM-HEALTH PANEL'S OWN READS (D-13's own letter: «the job
 * lag/queue-depth reads scoped to the platform's honest aggregate (never
 * cross-tenant payload data)»).
 *
 * THE HONEST-AGGREGATE LAW: the boss schema is the queue of record's own
 * catalog — RLS-exempt by design (migration 0001; `scripts/check-rls.ts`'s
 * documented exclusion) — and this read surfaces ONLY the per-queue
 * aggregates a tenant member may honestly see (the pending depth, the
 * active count, the failed count, the OLDEST-PENDING age — the lag): NO
 * payload body, NO tenant ids, NO correlation ids, NO per-tenant
 * breakdowns (the jobs-console store's payload discipline narrowed one
 * step further — the console's contract axes are ALSO withheld here; a
 * tenant member sees the platform's own queue vitals, never another
 * tenant's evidence). Every read here is a SELECT — the ONLY writes to
 * boss tables anywhere in the product go through pg-boss's own API
 * surface (the engine itself never modified — the phase doc §2's fence).
 */

/** One queue's honest vitals for the tenant-facing panel. */
export interface HealthQueueRow {
  readonly name: string;
  /** The pending depth: created + retry (the waiting backlog). */
  readonly pending: number;
  /** The in-flight count. */
  readonly active: number;
  /** The dead-letter-facing failure count. */
  readonly failed: number;
  /** THE LAG: the age in seconds of the oldest pending job (created +
   * retry) — null when the queue carries no pending work. A future-dated
   * startAfter floors at 0 (a scheduled job is not backlog). */
  readonly oldestPendingSeconds: number | null;
}

/** The queues' honest aggregate — ONE query, folded at the DB's own clock
 * (the outer-join over the catalog: a queue with zero live jobs shows
 * all-zero counts, never a missing row; the OA-06 discipline carried). */
export async function queueHealth(): Promise<readonly HealthQueueRow[]> {
  const result = await getPool().query<{
    name: string;
    pending: string;
    active: string;
    failed: string;
    oldest_pending_seconds: string | null;
  }>(
    `SELECT q.name,
            COALESCE(c.pending, 0)     AS pending,
            COALESCE(c.active, 0)      AS active,
            COALESCE(c.failed, 0)      AS failed,
            c.oldest_pending_seconds  AS oldest_pending_seconds
       FROM boss.queue q
       LEFT JOIN (
         SELECT name,
                count(*) FILTER (WHERE state IN ('created', 'retry')) AS pending,
                count(*) FILTER (WHERE state = 'active')              AS active,
                count(*) FILTER (WHERE state = 'failed')              AS failed,
                GREATEST(0, max(extract(epoch FROM (now() - start_after)))
                         FILTER (WHERE state IN ('created', 'retry')))::bigint
                                                                   AS oldest_pending_seconds
           FROM boss.job
          GROUP BY name
       ) c ON c.name = q.name
      ORDER BY q.name`,
  );
  return result.rows.map((row) => ({
    name: row.name,
    pending: Number(row.pending),
    active: Number(row.active),
    failed: Number(row.failed),
    oldestPendingSeconds: row.oldest_pending_seconds === null ? null : Number(row.oldest_pending_seconds),
  }));
}
