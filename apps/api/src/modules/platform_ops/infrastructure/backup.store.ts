import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import {
  requireTenantContext,
  withTenantOnTx,
  type TenantDb,
} from "../../../infra/db/tenant-context";

/**
 * PHASE-059 (W-154 — T-02, CR-29/H-19, dated 2026-12-09): THE BACKUP
 * STORE — the ONLY writer of `tenant_backup_jobs` (0192's own register,
 * the W-153 foundation). Every statement runs in the caller's ambient
 * tenant UoW (the stores-before pattern; the retention store's own
 * class) — the register is tenant-scoped RLS, so the platform console
 * reaches it through the per-operation tenant scoping (withTenantOnTx
 * on the platform UoW — the §3.10 precedent, never a blanket GUC).
 *
 * THE EVIDENCE DISCIPLINE (0192's own grants): SELECT + INSERT +
 * UPDATE only — a job row is the RECORD, never deleted; the artifact is
 * reproducible, the row is the audit.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("tenant backup job access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The register row (the console's wire shape). */
export interface TenantBackupJobRow {
  readonly id: string;
  readonly tenantId: string;
  readonly jobNo: string;
  readonly kind: "FULL" | "ENTITY_SCOPED";
  readonly scopeClasses: readonly string[];
  readonly status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED";
  readonly isDrill: boolean;
  readonly artifactUri: string | null;
  /** bigint over the wire — pg renders it as text (the honest wire type). */
  readonly artifactBytes: string | null;
  readonly checksumSha256: string | null;
  readonly rowCount: number | null;
  readonly durationMs: number | null;
  readonly phaseTimings: Record<string, unknown> | null;
  readonly driftRowCount: number | null;
  readonly driftChecksum: string | null;
  readonly startedAt: string | null;
  readonly completedAt: string | null;
  readonly error: string | null;
  readonly createdAt: string;
  readonly createdBy: string | null;
}

const BACKUP_COLUMNS = sql`id, tenant_id AS "tenantId", job_no AS "jobNo", kind,
  scope_classes AS "scopeClasses", status, is_drill AS "isDrill",
  artifact_uri AS "artifactUri", artifact_bytes AS "artifactBytes",
  checksum_sha256 AS "checksumSha256", row_count AS "rowCount",
  duration_ms AS "durationMs", phase_timings AS "phaseTimings",
  drift_row_count AS "driftRowCount", drift_checksum AS "driftChecksum",
  started_at AS "startedAt", completed_at AS "completedAt", error,
  created_at AS "createdAt", created_by AS "createdBy"`;

/** The next number in the tenant's backup sequence (per-tenant, the
 * `BK-YYYY-NNNNNN` shape the CHECK constraint pins; the uq backstop
 * catches any race — the 009 nextPolicyNo class). */
export async function nextJobNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "tenant_backup_jobs"
      WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `BK-${new Date().getUTCFullYear()}-${String(n).padStart(6, "0")}`;
}

export interface InsertBackupJobInput {
  readonly kind: "FULL" | "ENTITY_SCOPED";
  readonly scopeClasses: readonly string[];
  readonly isDrill: boolean;
  /** The drill row's provenance (the audited launch); null on system rows. */
  readonly createdBy: string | null;
}

/** The house text[] binding (the passkey store's own class): the array
 * as an ARRAY[...] literal with per-item parameters — never a record. */
function textArray(values: readonly string[]): ReturnType<typeof sql> {
  if (values.length === 0) {
    return sql`'{}'::text[]`;
  }
  return sql`ARRAY[${sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  )}]::text[]`;
}

/** Insert a QUEUED job row in the ambient tenant scope. */
export async function insertJob(
  tx: TenantDb,
  input: InsertBackupJobInput,
): Promise<string> {
  const id = generateUuidV7();
  const jobNo = await nextJobNo(tx);
  await tx.execute(sql`
    INSERT INTO "tenant_backup_jobs" ("id", "tenant_id", "created_by",
      "job_no", "kind", "scope_classes", "status", "is_drill")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${jobNo},
      ${input.kind}, ${textArray(input.scopeClasses)}, 'QUEUED', ${input.isDrill})
  `);
  return id;
}

/** One job row in the ambient tenant scope; undefined when invisible. */
export async function findJobById(id: string): Promise<TenantBackupJobRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${BACKUP_COLUMNS} FROM "tenant_backup_jobs" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as TenantBackupJobRow[])[0];
}

/** The tenant's job register page (the console board; cursor-paginated
 * on (created_at, id) — the platformListTenants class). */
export async function listJobs(
  input: {
    readonly isDrill?: boolean;
    readonly cursor?: { readonly createdAt: string; readonly id: string };
    readonly limit: number;
  },
): Promise<readonly TenantBackupJobRow[]> {
  const isDrillFilter =
    input.isDrill === undefined
      ? sql`true`
      : sql`is_drill = ${input.isDrill}`;
  const cursorFilter =
    input.cursor === undefined
      ? sql`true`
      : sql`(created_at, id) < (${input.cursor.createdAt}::timestamptz, ${input.cursor.id}::uuid)`;
  const rows = await tenantTx().execute(sql`
    SELECT ${BACKUP_COLUMNS} FROM "tenant_backup_jobs"
    WHERE ${isDrillFilter} AND ${cursorFilter}
    ORDER BY created_at DESC, id DESC
    LIMIT ${input.limit}
  `);
  return rows.rows as unknown as TenantBackupJobRow[];
}

/** Mark RUNNING (the started_at floor the CHECK pins). */
export async function markRunning(tx: TenantDb, id: string): Promise<void> {
  await tx.execute(sql`
    UPDATE "tenant_backup_jobs" SET status = 'RUNNING', started_at = now(),
      updated_at = now(), version = version + 1
    WHERE "id" = ${id}
  `);
}

export interface CompleteJobInput {
  readonly artifactUri: string;
  readonly artifactBytes: number;
  readonly checksumSha256: string;
  readonly rowCount: number;
  readonly durationMs: number;
  readonly phaseTimings: Record<string, unknown>;
  /** The drill's drift record (rows delta + the target's canonical digest). */
  readonly driftRowCount?: number;
  readonly driftChecksum?: string;
}

/** Mark COMPLETED (the shape floor: completed_at + artifact_uri +
 * checksum + duration — the CHECK's own law). */
export async function markCompleted(
  tx: TenantDb,
  id: string,
  input: CompleteJobInput,
): Promise<void> {
  await tx.execute(sql`
    UPDATE "tenant_backup_jobs" SET status = 'COMPLETED',
      completed_at = now(), updated_at = now(), version = version + 1,
      artifact_uri = ${input.artifactUri}, artifact_bytes = ${input.artifactBytes},
      checksum_sha256 = ${input.checksumSha256}, row_count = ${input.rowCount},
      duration_ms = ${input.durationMs},
      phase_timings = ${JSON.stringify(input.phaseTimings)}::jsonb,
      drift_row_count = COALESCE(${input.driftRowCount ?? null}, drift_row_count),
      drift_checksum = COALESCE(${input.driftChecksum ?? null}, drift_checksum)
    WHERE "id" = ${id}
  `);
}

/** Mark FAILED (the shape floor: error + completed_at; the drill's
 * drift record may land on the same update — the delta is evidence,
 * the failure is the verdict). */
export async function markFailed(
  tx: TenantDb,
  id: string,
  error: string,
  drift?: { readonly driftRowCount: number; readonly driftChecksum: string },
): Promise<void> {
  await tx.execute(sql`
    UPDATE "tenant_backup_jobs" SET status = 'FAILED',
      completed_at = now(), updated_at = now(), version = version + 1,
      error = ${error},
      drift_row_count = COALESCE(${drift?.driftRowCount ?? null}, drift_row_count),
      drift_checksum = COALESCE(${drift?.driftChecksum ?? null}, drift_checksum)
    WHERE "id" = ${id}
  `);
}

/** Cancel a QUEUED row (the operator's stop act). */
export async function markCancelled(tx: TenantDb, id: string): Promise<void> {
  await tx.execute(sql`
    UPDATE "tenant_backup_jobs" SET status = 'CANCELLED',
      updated_at = now(), version = version + 1
    WHERE "id" = ${id} AND status = 'QUEUED'
  `);
}

/** The drill row's stashed plan (the row is the record — the drill's
 * provisioned target identity + the SOURCE backup's artifact anchor land
 * on phase_timings BEFORE the run, never on the queue payload). The
 * AUTO axis (PHASE-059 W-156 — T-04): the scheduled verification drill's
 * rows carry auto: true — the sweep's own provenance (the row is its
 * own alerting eligibility + the window dedupe key). */
export async function stashDrillPlan(
  tx: TenantDb,
  id: string,
  plan: {
    readonly drillTenantId: string;
    readonly sourceArtifactUri: string;
    /** The auto-DR sweep's own marker (D-04: the scheduled drills). */
    readonly auto?: boolean;
  },
): Promise<void> {
  await tx.execute(sql`
    UPDATE "tenant_backup_jobs"
    SET phase_timings = jsonb_set(
          jsonb_set(
            jsonb_set(phase_timings, '{drillTenantId}', to_jsonb(${plan.drillTenantId}::uuid)),
            '{sourceArtifactUri}', to_jsonb(${plan.sourceArtifactUri}::text)),
          '{auto}', to_jsonb(${plan.auto === true}::boolean)),
        updated_at = now(), version = version + 1
    WHERE "id" = ${id}
  `);
}

/**
 * THE AUTO-DRILL ELIGIBILITY READS (PHASE-059 W-156 — T-04, D-04): the
 * latest COMPLETED non-drill snapshot with its artifact present (the
 * candidate the scheduled verification drill re-restores), and the
 * tenant's latest AUTO drill row (the 7-day window dedupe — a queue
 * redelivery or a schedule re-fire never launches twice inside the
 * cadence). Both in the ambient tenant scope (the sweep re-establishes
 * the per-tenant UoW — the ADR-0005 law).
 */
export async function latestCompletedBackup(tx: TenantDb): Promise<TenantBackupJobRow | undefined> {
  const rows = await tx.execute(sql`
    SELECT ${BACKUP_COLUMNS} FROM "tenant_backup_jobs"
    WHERE is_drill = false AND status = 'COMPLETED' AND artifact_uri IS NOT NULL
    ORDER BY completed_at DESC, id DESC
    LIMIT 1
  `);
  return (rows.rows as unknown as TenantBackupJobRow[])[0];
}

export async function latestAutoDrill(tx: TenantDb): Promise<TenantBackupJobRow | undefined> {
  const rows = await tx.execute(sql`
    SELECT ${BACKUP_COLUMNS} FROM "tenant_backup_jobs"
    WHERE is_drill = true AND phase_timings->>'auto' = 'true'
    ORDER BY created_at DESC, id DESC
    LIMIT 1
  `);
  return (rows.rows as unknown as TenantBackupJobRow[])[0];
}

/** The per-operation platform BRIDGE: read one row from the platform
 * UoW (the §3.10 pattern — enter the TARGET tenant's scope on the
 * shared platform transaction, never a blanket GUC). Returns undefined
 * when the row does not exist.
 */
export async function platformFindJob(
  tx: TenantDb,
  tenantId: string,
  jobId: string,
): Promise<TenantBackupJobRow | undefined> {
  return withTenantOnTx(tenantId, tx, async () => findJobById(jobId));
}

/**
 * THE PER-OPERATION PLATFORM BRIDGE for the whole console family: open
 * the row list from the platform UoW under the target tenant's scope.
 */
export async function platformListJobs(
  tx: TenantDb,
  tenantId: string,
  input: {
    readonly isDrill?: boolean;
    readonly cursor?: { readonly createdAt: string; readonly id: string };
    readonly limit: number;
  },
): Promise<readonly TenantBackupJobRow[]> {
  return withTenantOnTx(tenantId, tx, async () => listJobs(input));
}
