import { sql } from "drizzle-orm";
import type PgBoss from "pg-boss";

import { getDb } from "../../../infra/db/client";
import {
  requireTenantContext,
  withTenantOnTx,
  type TenantDb,
} from "../../../infra/db/tenant-context";
import { generateUuidV7 } from "@erp/domain-core";

import type { SnapshotClass } from "../application/snapshot-catalog";

/**
 * PHASE-059 (W-167 — T-15, CR-29/PL-17/TB-33, dated 2026-12-11): THE
 * ARCHIVAL STORE — the ONLY writer of `archival_jobs` (0194's own
 * register: the per-entity-class cold-storage policy, the `ARC-YYYY-
 * NNNNNN` number, the status ladder's shape floors) + the CUTOFF
 * EXPORT (the cold bundle's own point-in-time read of the dormant
 * rows). Every statement runs in the caller's ambient tenant UoW (the
 * stores-before pattern; the export store's own class); the platform
 * console reaches the register through the per-operation tenant
 * scoping (withTenantOnTx on the platform UoW — the §3.10 precedent).
 *
 * THE ARCHIVAL LAW (0194 §2's own comment, carried verbatim): «the
 * archival NEVER deletes journal-bearing rows (the INV-042 discipline
 * carried verbatim — the classes the retention substrate pins to
 * ANONYMIZE stay the retention job's own; the cold archive is an
 * ADDITIONAL copy for the dormant-after-N-years classes, the service
 * enforces the class-catalog membership)». This store carries ZERO
 * delete paths — the register UPDATEs to progress (never DELETE: the
 * job row is the record), the class tables only ever SELECT.
 *
 * THE CUTOFF DERIVATION (the policy's own honesty): `cutoff_date` is
 * derived at the DB's own clock inside the INSERT —
 * `(current_date - make_interval(years => N))::date` — so the policy
 * row records exactly what the run archived against, never a
 * service-clock guess that could drift from the run's own plane.
 */

/** The register row (the console's wire shape). */
export interface ArchivalJobRow {
  readonly id: string;
  readonly tenantId: string;
  readonly jobNo: string;
  readonly entityClass: string;
  readonly retentionYears: number;
  readonly cutoffDate: string;
  readonly status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED";
  readonly rowsArchived: number | null;
  readonly artifactUri: string | null;
  readonly checksumSha256: string | null;
  readonly restoreNote: string | null;
  readonly startedAt: string | null;
  readonly completedAt: string | null;
  readonly error: string | null;
  readonly createdAt: string;
  readonly createdBy: string | null;
}

const ARCHIVAL_COLUMNS = sql`id, tenant_id AS "tenantId", job_no AS "jobNo",
  entity_class AS "entityClass", retention_years AS "retentionYears",
  cutoff_date::text AS "cutoffDate", status, rows_archived AS "rowsArchived",
  artifact_uri AS "artifactUri", checksum_sha256 AS "checksumSha256",
  restore_note AS "restoreNote", started_at AS "startedAt",
  completed_at AS "completedAt", error, created_at AS "createdAt",
  created_by AS "createdBy"`;

async function findRow(tx: TenantDb, jobId: string): Promise<ArchivalJobRow | undefined> {
  const rows = await tx.execute(sql`
    SELECT ${ARCHIVAL_COLUMNS} FROM "archival_jobs"
    WHERE tenant_id = ${requireTenantContext().tenantId} AND id = ${jobId}
  `);
  return (rows.rows as unknown as ArchivalJobRow[])[0];
}

/** One job row in the AMBIENT tenant scope (the worker path's own read
 * — the run drives inside the tenant UoW, never the platform bridge). */
export async function findJob(tx: TenantDb, jobId: string): Promise<ArchivalJobRow | undefined> {
  return findRow(tx, jobId);
}

/** The next number in the tenant's archival sequence (the
 * `ARC-YYYY-NNNNNN` shape the CHECK constraint pins — the export
 * sequence's own twin). */
export async function nextArchivalJobNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "archival_jobs"
      WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `ARC-${new Date().getUTCFullYear()}-${String(n).padStart(6, "0")}`;
}

export interface InsertArchivalJobInput {
  readonly entityClass: string;
  readonly retentionYears: number;
  readonly createdBy: string | null;
}

/**
 * Insert a QUEUED policy job in the ambient tenant scope — the cutoff
 * derived at the DB's own clock (`current_date - N years`), so the row
 * records the exact archive boundary the run will walk.
 */
export async function insertJob(
  tx: TenantDb,
  input: InsertArchivalJobInput,
): Promise<string> {
  const id = generateUuidV7();
  const jobNo = await nextArchivalJobNo(tx);
  await tx.execute(sql`
    INSERT INTO "archival_jobs" ("id", "tenant_id", "created_by", "job_no",
      "entity_class", "retention_years", "cutoff_date", "status")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${jobNo},
      ${input.entityClass}, ${input.retentionYears},
      (current_date - make_interval(years => ${input.retentionYears}))::date, 'QUEUED')
  `);
  return id;
}

/** QUEUED → RUNNING (the 0194 running-shape floor: started_at stamped). */
export async function markRunning(tx: TenantDb, jobId: string): Promise<void> {
  await tx.execute(sql`
    UPDATE "archival_jobs" SET status = 'RUNNING', started_at = now(),
      updated_at = now(), version = version + 1
    WHERE tenant_id = ${requireTenantContext().tenantId} AND id = ${jobId}
  `);
}

/** → COMPLETED (the 0194 completed-shape floor: completed_at +
 * artifact_uri + rows_archived — the CHECK enforces the triple). */
export async function markCompleted(
  tx: TenantDb,
  jobId: string,
  outcome: {
    readonly artifactUri: string;
    readonly rowsArchived: number;
    readonly checksumSha256: string;
  },
): Promise<void> {
  await tx.execute(sql`
    UPDATE "archival_jobs" SET status = 'COMPLETED', completed_at = now(),
      rows_archived = ${outcome.rowsArchived}, artifact_uri = ${outcome.artifactUri},
      checksum_sha256 = ${outcome.checksumSha256},
      updated_at = now(), version = version + 1
    WHERE tenant_id = ${requireTenantContext().tenantId} AND id = ${jobId}
  `);
}

/** → FAILED (the 0194 failed-shape floor: error + completed_at). */
export async function markFailed(tx: TenantDb, jobId: string, error: string): Promise<void> {
  await tx.execute(sql`
    UPDATE "archival_jobs" SET status = 'FAILED', error = ${error}, completed_at = now(),
      updated_at = now(), version = version + 1
    WHERE tenant_id = ${requireTenantContext().tenantId} AND id = ${jobId}
  `);
}

/** → CANCELLED (the operator's stop act on a QUEUED row). */
export async function markCancelled(tx: TenantDb, jobId: string): Promise<void> {
  await tx.execute(sql`
    UPDATE "archival_jobs" SET status = 'CANCELLED',
      updated_at = now(), version = version + 1
    WHERE tenant_id = ${requireTenantContext().tenantId} AND id = ${jobId}
  `);
}

/** Stamp the restore evidence (the latest act's own record — the FULL
 * history is the platform audit ledger, every act audited). */
export async function stampRestoreNote(
  tx: TenantDb,
  jobId: string,
  restoreNote: string,
): Promise<void> {
  await tx.execute(sql`
    UPDATE "archival_jobs" SET restore_note = ${restoreNote},
      updated_at = now(), version = version + 1
    WHERE tenant_id = ${requireTenantContext().tenantId} AND id = ${jobId}
  `);
}

/** The ambient-scope register page (keyset, newest first). */
export async function listJobs(
  tx: TenantDb,
  input: {
    readonly limit: number;
    readonly cursor?: { readonly createdAt: string; readonly id: string };
  },
): Promise<readonly ArchivalJobRow[]> {
  const cursorFilter = input.cursor
    ? sql` AND (created_at, id) < (${input.cursor.createdAt}::timestamptz, ${input.cursor.id})`
    : sql``;
  const rows = await tx.execute(sql`
    SELECT ${ARCHIVAL_COLUMNS} FROM "archival_jobs"
    WHERE tenant_id = ${requireTenantContext().tenantId}${cursorFilter}
    ORDER BY created_at DESC, id DESC
    LIMIT ${input.limit}
  `);
  return rows.rows as unknown as ArchivalJobRow[];
}

// ---------------------------------------------------------------------------
// THE PLATFORM BRIDGE (the per-operation scoping — §3.10, never a
// blanket GUC).
// ---------------------------------------------------------------------------

export async function platformFindJob(
  tx: TenantDb,
  tenantId: string,
  jobId: string,
): Promise<ArchivalJobRow | undefined> {
  return withTenantOnTx(tenantId, tx, async () => findRow(tx, jobId));
}

export async function platformListJobs(
  tx: TenantDb,
  tenantId: string,
  input: {
    readonly limit: number;
    readonly cursor?: { readonly createdAt: string; readonly id: string };
  },
): Promise<readonly ArchivalJobRow[]> {
  return withTenantOnTx(tenantId, tx, async () => listJobs(tx, input));
}

// ---------------------------------------------------------------------------
// THE CUTOFF EXPORT (the cold bundle's own point-in-time read — the
// snapshot substrate's REPEATABLE READ shape with the cutoff
// predicate; the rows stay PG-exact, never a JS number).
// ---------------------------------------------------------------------------

/** One exported class's cold payload (the same wire discipline as the
 * snapshot substrate: raw + canonical row texts, ordered by id). */
export interface ArchivedClassRows {
  readonly rawRows: readonly string[];
  readonly canonicalRows: readonly string[];
  readonly count: number;
  /** The class's money-axis sums over the ARCHIVED rows (exact wire
   * text — the cold bundle's own parity evidence). */
  readonly sums: Record<string, string | null>;
}

/**
 * THE DORMANT-ROWS READ: one class's rows with `created_at < cutoff`,
 * in ONE REPEATABLE READ transaction with the tenant GUC
 * transaction-local (the exportSnapshotClasses shape verbatim — a
 * committed write mid-export can never straddle the cold bundle).
 * READ-ONLY by construction: this path has no second arm.
 */
export async function exportClassRowsBefore(
  tenantId: string,
  entry: SnapshotClass,
  cutoffDate: string,
): Promise<ArchivedClassRows> {
  const db = getDb();
  return db.transaction(async (tx) => {
    await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ`);
    await tx.execute(sql`SELECT set_config('erp.tenant_id', ${tenantId}, true)`);
    const rows = await tx.execute<{ raw: string; canonical: string }>(sql`
      SELECT to_jsonb(t.*)::text AS raw,
        (to_jsonb(t.*) - 'tenant_id')::text AS canonical
      FROM ${sql.identifier(entry.table)} t
      WHERE t.created_at < ${cutoffDate}::date
      ORDER BY t.id
    `);
    const sums: Record<string, string | null> = {};
    for (const axis of entry.sumAxes) {
      const result = await tx.execute<{ total: string | null }>(sql`
        SELECT sum(${sql.identifier(axis)})::text AS total
        FROM ${sql.identifier(entry.table)} t
        WHERE t.created_at < ${cutoffDate}::date
      `);
      sums[axis] = result.rows[0]?.total ?? null;
    }
    return {
      rawRows: rows.rows.map((row) => row.raw),
      canonicalRows: rows.rows.map((row) => row.canonical),
      count: rows.rows.length,
      sums,
    };
  });
}

/** The queue of record for archival runs (pg-boss — the engine itself
 * is never modified; the export queue's own twin). */
export const PLATFORM_ARCHIVAL_RUN_QUEUE = "platform.archival-run";

/** The pg-boss enqueue (the create act's transport — the job row is
 * the record, the queue the transport; a degraded enqueue NEVER fails
 * the create: the run can be re-driven). */
export async function enqueueArchivalRun(
  boss: PgBoss,
  tenantId: string,
  jobId: string,
): Promise<void> {
  await boss.send(PLATFORM_ARCHIVAL_RUN_QUEUE, { tenantId, jobId });
}
