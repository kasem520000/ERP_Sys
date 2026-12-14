/**
 * PHASE-062 (W-212 — T-04, D-05): THE BULK OPERATIONS STORE — the ONLY
 * writer of `bulk_operations` (the 0221 register): the per-tenant batch
 * job register — the accepted job (the service floor validated it),
 * the runner's live progress (the counters the panel polls — and the
 * realtime channel pushes at W-220), and the undo chain (undo_of).
 *
 * Every statement runs in the caller's ambient tenant UoW (the
 * stores-before-pattern); the 0221 RLS grants enforce the tenant
 * isolation (S/I/U — the job history carries NO app-role DELETE, the
 * report_runs precedent: the register is the audit evidence of every
 * batch act; the cancel is an UPDATE stamp).
 *
 * THE PROGRESS LAW: the runner bumps progress_done and appends the
 * per-row result ATOMICALLY per row (the single UPDATE's own
 * increment + jsonb concat) — the panel's poll reads a consistent
 * (done, total, results) triple, never a torn window.
 */
import { sql } from "drizzle-orm";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";
import { publishRealtimeEvent } from "../../../infra/realtime/notify";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("bulk operations access requires an ambient tenant scope");
  }
  return context.tx;
}

export type BulkOperationStatus =
  | "pending"
  | "running"
  | "completed"
  | "completed_with_errors"
  | "cancelled";

export interface BulkOperationRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
  readonly id: string;
  readonly createdBy: string;
  readonly op: string;
  readonly surfaceKey: string;
  readonly targetIds: ReadonlyArray<string>;
  readonly params: Record<string, unknown>;
  readonly status: BulkOperationStatus;
  readonly progressDone: number;
  readonly progressTotal: number;
  readonly results: ReadonlyArray<Record<string, unknown>>;
  readonly undoOf: string | null;
  readonly error: string | null;
  readonly startedAt: string | null;
  readonly finishedAt: string | null;
  readonly createdAt: string;
}

const SELECT_COLUMNS = sql`id, created_by AS "createdBy", op, surface_key AS "surfaceKey",
  target_ids AS "targetIds", params, status, progress_done AS "progressDone",
  progress_total AS "progressTotal", results, undo_of AS "undoOf", error,
  started_at AS "startedAt", finished_at AS "finishedAt", created_at AS "createdAt"`;

/** The accepted job's INSERT (the service floor validated the op and
 * the targets before this call — the register stores the ACCEPTED job
 * only, the 0221 migration's own letter). */
export async function insertBulkOperation(input: {
  readonly id: string;
  readonly createdBy: string;
  readonly op: string;
  readonly surfaceKey: string;
  readonly targetIds: ReadonlyArray<string>;
  readonly undoOf?: string | null;
}): Promise<BulkOperationRow> {
  const rows = await tenantTx().execute<BulkOperationRow>(sql`
    INSERT INTO bulk_operations (id, created_by, op, surface_key, target_ids, params,
      status, progress_done, progress_total)
    VALUES (${input.id}, ${input.createdBy}, ${input.op}, ${input.surfaceKey},
      ${JSON.stringify(input.targetIds)}::jsonb, '{}'::jsonb, 'pending', 0, ${input.targetIds.length})
    RETURNING ${SELECT_COLUMNS}`);
  const row = rows.rows[0];
  if (row === undefined) {
    throw new Error("bulk operation insert returned no row");
  }
  return row;
}

export async function findBulkOperationById(id: string): Promise<BulkOperationRow | undefined> {
  const rows = await tenantTx().execute<BulkOperationRow>(sql`
    SELECT ${SELECT_COLUMNS} FROM bulk_operations WHERE id = ${id} LIMIT 1`);
  return rows.rows[0];
}

/** The caller's job history — newest first (the EXPLAIN budget row P3). */
export async function listRecentBulkOperations(limit: number): Promise<BulkOperationRow[]> {
  const rows = await tenantTx().execute<BulkOperationRow>(sql`
    SELECT ${SELECT_COLUMNS} FROM bulk_operations
    ORDER BY created_at DESC LIMIT ${limit}`);
  return rows.rows;
}

/**
 * THE RUNNER'S CLAIM: pending → running — atomically, rowcount-guarded.
 * A cancelled job (the cancel's own UPDATE ... WHERE status = 'pending')
 * can never be claimed; a re-driven job (pg-boss's idempotent jobId
 * re-delivery) sees rowcount 0 and exits — the runner never double-runs.
 */
export async function claimPendingBulkOperation(id: string): Promise<BulkOperationRow | undefined> {
  const rows = await tenantTx().execute<BulkOperationRow>(sql`
    UPDATE bulk_operations SET status = 'running', started_at = now(), updated_at = now(),
      version = version + 1
    WHERE id = ${id} AND status = 'pending'
    RETURNING ${SELECT_COLUMNS}`);
  return rows.rows[0];
}

/**
 * THE LIVE PROGRESS BUMP: done+1 and the per-row result appended in the
 * SAME statement (the progress law — a consistent (done, total,
 * results) triple for every poll). PHASE-062 (W-220 — T-12): the SAME
 * UoW carries the REALTIME PROGRESS PUSH (PP-31) — the NOTIFY fires at
 * the bump's COMMIT, the API process's LISTEN bridge fans it to the
 * tenant's connected sockets, and the panel's poll (the floor) reads
 * the same triple it always did (the realtime channel pushes the same
 * counters — the store's own comment law, honored verbatim).
 */
export async function bumpBulkProgress(
  id: string,
  result: Record<string, unknown>,
): Promise<void> {
  const tx = tenantTx();
  const rows = await tx.execute<{ progressDone: number; progressTotal: number; op: string }>(sql`
    UPDATE bulk_operations SET
      progress_done = progress_done + 1,
      results = results || ${JSON.stringify([result])}::jsonb,
      updated_at = now(), version = version + 1
    WHERE id = ${id}
    RETURNING progress_done AS "progressDone", progress_total AS "progressTotal", op`);
  const row = rows.rows[0];
  if (row !== undefined) {
    await publishRealtimeEvent(tx, {
      kind: "bulk-progress",
      tenantId: requireTenantContext().tenantId,
      jobId: id,
      op: row.op,
      status: "running",
      progressDone: Number(row.progressDone),
      progressTotal: Number(row.progressTotal),
    }).catch(() => undefined);
  }
}

/** The terminal stamp (completed | completed_with_errors | cancelled).
 * PHASE-062 (W-220): the terminal transition pushes the SAME realtime
 * frame — the panel's live badge lands the finished state without a
 * poll tick (the poll still refreshes the history list). */
export async function finishBulkOperation(
  id: string,
  status: "completed" | "completed_with_errors" | "cancelled",
  error?: string | null,
): Promise<void> {
  const tx = tenantTx();
  const rows = await tx.execute<{ progressDone: number; progressTotal: number; op: string }>(sql`
    UPDATE bulk_operations SET status = ${status}::text, error = ${error ?? null},
      finished_at = now(), updated_at = now(), version = version + 1
    WHERE id = ${id}
    RETURNING progress_done AS "progressDone", progress_total AS "progressTotal", op`);
  const row = rows.rows[0];
  if (row !== undefined) {
    await publishRealtimeEvent(tx, {
      kind: "bulk-progress",
      tenantId: requireTenantContext().tenantId,
      jobId: id,
      op: row.op,
      status,
      progressDone: Number(row.progressDone),
      progressTotal: Number(row.progressTotal),
    }).catch(() => undefined);
  }
}

/** The cancel act — pending only, rowcount-guarded (a running job
 * completes; the honest window the plan's own ladder names). */
export async function cancelPendingBulkOperation(id: string): Promise<BulkOperationRow | undefined> {
  const rows = await tenantTx().execute<BulkOperationRow>(sql`
    UPDATE bulk_operations SET status = 'cancelled', finished_at = now(), updated_at = now(),
      version = version + 1
    WHERE id = ${id} AND status = 'pending'
    RETURNING ${SELECT_COLUMNS}`);
  return rows.rows[0];
}

/** The undo-chain probe: the source job's existing undo row, if any
 * (exactly one undo per source — the chain's own law). */
export async function findUndoOf(operationId: string): Promise<BulkOperationRow | undefined> {
  const rows = await tenantTx().execute<BulkOperationRow>(sql`
    SELECT ${SELECT_COLUMNS} FROM bulk_operations WHERE undo_of = ${operationId} LIMIT 1`);
  return rows.rows[0];
}
