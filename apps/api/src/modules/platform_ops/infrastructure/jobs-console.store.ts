import { getPool } from "../../../infra/db/client";

/**
 * PHASE-059 (W-159 — T-07, CR-29/PL-05, dated 2026-12-10) ·
 * `jobs-console.store` — THE JOBS CONSOLE'S READS (D-07's own letter:
 * «reads walk the boss schema's own tables (queue list, counts)»).
 *
 * THE READ LAW: the boss schema is the queue of record's own catalog —
 * RLS-exempt by design (migration 0001; `scripts/check-rls.ts`'s
 * documented exclusion: "queue tables carry no tenant data in SQL"), and
 * raw SQL reads over it are the established pattern (`isQueueLive`, the
 * perf suites' state histograms, `jobs.db.spec`). Every read here is a
 * SELECT — the ONLY writes to boss tables anywhere in the product go
 * through pg-boss's own API surface (the service's retry act); the
 * engine itself is never modified (the phase doc §2's fence).
 *
 * THE PAYLOAD DISCIPLINE: the console surfaces the payload's contract
 * axes ONLY (tenantId + correlationId — the PHASE-002 §2.6 headers every
 * payload carries), never the payload body: the operator sees the
 * failure evidence (state, attempts, timestamps, the engine's own
 * `output`), not the tenant's business data the payload may carry.
 */

/** The boss catalog's queue row (the engine's own `boss.queue` columns). */
export interface BossQueueRow {
  readonly name: string;
  readonly retryLimit: number | null;
  readonly retryDelay: number | null;
  readonly retryBackoff: boolean | null;
  readonly expireSeconds: number | null;
  readonly retentionMinutes: number | null;
  readonly deadLetter: string | null;
  readonly createdOn: string;
  readonly updatedOn: string;
}

/** The per-state counts of one queue's live jobs (the console's board axes). */
export interface BossQueueCounts {
  readonly created: number;
  readonly retry: number;
  readonly active: number;
  readonly completed: number;
  readonly cancelled: number;
  readonly failed: number;
}

/** The board row: the queue catalog row + the live per-state counts. */
export interface QueueBoardRow extends BossQueueRow {
  readonly counts: BossQueueCounts;
}

/** A dead-letter/failed job row (the inspection evidence — the engine's
 * own failure record: state, attempts, timestamps, the `output` the
 * engine wrote at the failure, and the payload's contract axes only). */
export interface BossJobRow {
  readonly id: string;
  readonly queue: string;
  readonly state: string;
  readonly priority: number;
  readonly retryLimit: number;
  readonly retryCount: number;
  readonly retryDelay: number;
  readonly retryBackoff: boolean;
  readonly createdOn: string;
  readonly startedOn: string | null;
  readonly completedOn: string | null;
  readonly startAfter: string;
  readonly deadLetter: string | null;
  readonly output: unknown;
  readonly tenantId: string | null;
  readonly correlationId: string | null;
}

/** The queue board: every catalog queue + its live per-state counts,
 * folded at the DB's own clock in ONE query (the outer-join over the
 * catalog — a queue with zero live jobs shows all-zero counts, never a
 * missing row; the OA-06 discipline carried). */
export async function listQueueBoard(): Promise<readonly QueueBoardRow[]> {
  const result = await getPool().query<{
    name: string;
    retry_limit: number | null;
    retry_delay: number | null;
    retry_backoff: boolean | null;
    expire_seconds: number | null;
    retention_minutes: number | null;
    dead_letter: string | null;
    created_on: Date;
    updated_on: Date;
    created: string;
    retry: string;
    active: string;
    completed: string;
    cancelled: string;
    failed: string;
  }>(
    `SELECT q.name,
            q.retry_limit, q.retry_delay, q.retry_backoff,
            q.expire_seconds, q.retention_minutes, q.dead_letter,
            q.created_on, q.updated_on,
            COALESCE(c.created, 0)     AS created,
            COALESCE(c.retry, 0)       AS retry,
            COALESCE(c.active, 0)      AS active,
            COALESCE(c.completed, 0)   AS completed,
            COALESCE(c.cancelled, 0)    AS cancelled,
            COALESCE(c.failed, 0)       AS failed
       FROM boss.queue q
       LEFT JOIN (
         SELECT name,
                count(*) FILTER (WHERE state = 'created')   AS created,
                count(*) FILTER (WHERE state = 'retry')     AS retry,
                count(*) FILTER (WHERE state = 'active')    AS active,
                count(*) FILTER (WHERE state = 'completed') AS completed,
                count(*) FILTER (WHERE state = 'cancelled') AS cancelled,
                count(*) FILTER (WHERE state = 'failed')    AS failed
           FROM boss.job
          GROUP BY name
       ) c ON c.name = q.name
      ORDER BY q.name`,
  );
  return result.rows.map((row) => ({
    name: row.name,
    retryLimit: row.retry_limit,
    retryDelay: row.retry_delay,
    retryBackoff: row.retry_backoff,
    expireSeconds: row.expire_seconds,
    retentionMinutes: row.retention_minutes,
    deadLetter: row.dead_letter,
    createdOn: new Date(row.created_on).toISOString(),
    updatedOn: new Date(row.updated_on).toISOString(),
    counts: {
      created: Number(row.created),
      retry: Number(row.retry),
      active: Number(row.active),
      completed: Number(row.completed),
      cancelled: Number(row.cancelled),
      failed: Number(row.failed),
    },
  }));
}

/** One queue's catalog row (the honest not-found evidence). */
export async function findQueue(name: string): Promise<BossQueueRow | undefined> {
  const result = await getPool().query<{
    name: string;
    retry_limit: number | null;
    retry_delay: number | null;
    retry_backoff: boolean | null;
    expire_seconds: number | null;
    retention_minutes: number | null;
    dead_letter: string | null;
    created_on: Date;
    updated_on: Date;
  }>(
    `SELECT name, retry_limit, retry_delay, retry_backoff,
            expire_seconds, retention_minutes, dead_letter,
            created_on, updated_on
       FROM boss.queue WHERE name = $1`,
    [name],
  );
  const row = result.rows[0];
  if (row === undefined) return undefined;
  return {
    name: row.name,
    retryLimit: row.retry_limit,
    retryDelay: row.retry_delay,
    retryBackoff: row.retry_backoff,
    expireSeconds: row.expire_seconds,
    retentionMinutes: row.retention_minutes,
    deadLetter: row.dead_letter,
    createdOn: new Date(row.created_on).toISOString(),
    updatedOn: new Date(row.updated_on).toISOString(),
  };
}

const JOB_COLUMNS = `id, name, state, priority,
     retry_limit, retry_count, retry_delay, retry_backoff,
     created_on, started_on, completed_on, start_after,
     dead_letter, output,
     data->>'tenantId' AS tenant_id,
     data->>'correlationId' AS correlation_id`;

interface JobSqlRow {
  id: string;
  name: string;
  state: string;
  priority: number;
  retry_limit: number;
  retry_count: number;
  retry_delay: number;
  retry_backoff: boolean;
  created_on: Date;
  started_on: Date | null;
  completed_on: Date | null;
  start_after: Date;
  dead_letter: string | null;
  output: unknown;
  tenant_id: string | null;
  correlation_id: string | null;
}

function toJobRow(row: JobSqlRow): BossJobRow {
  return {
    id: row.id,
    queue: row.name,
    state: row.state,
    priority: row.priority,
    retryLimit: row.retry_limit,
    retryCount: row.retry_count,
    retryDelay: row.retry_delay,
    retryBackoff: row.retry_backoff,
    createdOn: new Date(row.created_on).toISOString(),
    startedOn: row.started_on === null ? null : new Date(row.started_on).toISOString(),
    completedOn: row.completed_on === null ? null : new Date(row.completed_on).toISOString(),
    startAfter: new Date(row.start_after).toISOString(),
    deadLetter: row.dead_letter,
    output: row.output,
    tenantId: row.tenant_id,
    correlationId: row.correlation_id,
  };
}

/**
 * THE DEAD-LETTER INSPECTION LIST: the queue's FAILED rows — in this
 * codebase's posture (no queue configures a `deadLetter` target today)
 * the failed state IS the dead-letter lane the console inspects; where a
 * queue DOES name one, the row's own `dead_letter` axis surfaces the
 * routing (the board shows the config column too). Ordered oldest-first
 * (the operator's triage order — the oldest failure is the one that
 * stopped a business flow first).
 */
export async function listFailedJobs(
  queue: string,
  limit: number,
): Promise<readonly BossJobRow[]> {
  const result = await getPool().query<JobSqlRow>(
    `SELECT ${JOB_COLUMNS}
       FROM boss.job
      WHERE name = $1 AND state = 'failed'
      ORDER BY created_on ASC
      LIMIT $2`,
    [queue, limit],
  );
  return result.rows.map(toJobRow);
}

/** One job's row (the inspection + the retry act's before/after evidence). */
export async function findJob(
  queue: string,
  jobId: string,
): Promise<BossJobRow | undefined> {
  const result = await getPool().query<JobSqlRow>(
    `SELECT ${JOB_COLUMNS}
       FROM boss.job
      WHERE name = $1 AND id = $2`,
    [queue, jobId],
  );
  const row = result.rows[0];
  return row === undefined ? undefined : toJobRow(row);
}
