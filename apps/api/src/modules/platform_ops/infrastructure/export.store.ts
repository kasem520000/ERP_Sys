import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import {
  requireTenantContext,
  withTenantOnTx,
  type TenantDb,
} from "../../../infra/db/tenant-context";

/**
 * PHASE-059 (W-155 — T-03, CR-29/TB-32, dated 2026-12-09): THE EXPORT
 * STORE — the ONLY writer of `tenant_export_jobs` (0192's portability
 * register, the W-153 foundation). Every statement runs in the caller's
 * ambient tenant UoW (the stores-before pattern; the backup store's own
 * class, the W-154 twin).
 *
 * THE EVIDENCE DISCIPLINE (0192's own grants): SELECT + INSERT + UPDATE
 * only — a job row is the RECORD, never deleted; the `EXP-YYYY-NNNNNN`
 * number is per-tenant gap-free by construction (the uq backstop catches
 * any race); the entity_counts jsonb is the reconstruction drill's own
 * reconciliation evidence.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("tenant export job access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The register row (the console's wire shape). The export register
 * carries NO phase_timings column (0192's own shape: the timings law is
 * the BACKUP register's — the export register's evidence is
 * duration_ms + the entity_counts reconciliation set). */
export interface TenantExportJobRow {
  readonly id: string;
  readonly tenantId: string;
  readonly jobNo: string;
  readonly format: "JSON" | "CSV" | "BOTH";
  readonly schemaManifestVersion: number;
  readonly status: "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED";
  readonly entityCounts: Record<string, number> | null;
  readonly artifactUri: string | null;
  /** bigint over the wire — pg renders it as text. */
  readonly artifactBytes: string | null;
  readonly checksumSha256: string | null;
  readonly durationMs: number | null;
  readonly startedAt: string | null;
  readonly completedAt: string | null;
  readonly error: string | null;
  readonly createdAt: string;
  readonly createdBy: string | null;
}

const EXPORT_COLUMNS = sql`id, tenant_id AS "tenantId", job_no AS "jobNo", format,
  schema_manifest_version AS "schemaManifestVersion", status,
  entity_counts AS "entityCounts", artifact_uri AS "artifactUri",
  artifact_bytes AS "artifactBytes", checksum_sha256 AS "checksumSha256",
  duration_ms AS "durationMs", started_at AS "startedAt",
  completed_at AS "completedAt", error,
  created_at AS "createdAt", created_by AS "createdBy"`;

/** The next number in the tenant's export sequence (the `EXP-YYYY-NNNNNN`
 * shape the CHECK constraint pins — the BK- class, verbatim). */
export async function nextExportJobNo(tx: TenantDb): Promise<string> {
  const result = await tx.execute<{ n: string }>(
    sql`SELECT (count(*) + 1)::text AS n FROM "tenant_export_jobs"
      WHERE tenant_id = ${requireTenantContext().tenantId}`,
  );
  const n = result.rows[0]?.n ?? "1";
  return `EXP-${new Date().getUTCFullYear()}-${String(n).padStart(6, "0")}`;
}

export interface InsertExportJobInput {
  readonly format: "JSON" | "CSV" | "BOTH";
  readonly schemaManifestVersion: number;
  readonly createdBy: string | null;
}

/** Insert a QUEUED job row in the ambient tenant scope. */
export async function insertExportJob(
  tx: TenantDb,
  input: InsertExportJobInput,
): Promise<string> {
  const id = generateUuidV7();
  const jobNo = await nextExportJobNo(tx);
  await tx.execute(sql`
    INSERT INTO "tenant_export_jobs" ("id", "tenant_id", "created_by",
      "job_no", "format", "schema_manifest_version", "status")
    VALUES (${id}, ${requireTenantContext().tenantId}, ${input.createdBy}, ${jobNo},
      ${input.format}, ${input.schemaManifestVersion}, 'QUEUED')
  `);
  return id;
}

/** One job row in the ambient tenant scope; undefined when invisible. */
export async function findExportJobById(
  id: string,
): Promise<TenantExportJobRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${EXPORT_COLUMNS} FROM "tenant_export_jobs" WHERE "id" = ${id}
  `);
  return (rows.rows as unknown as TenantExportJobRow[])[0];
}

/** The tenant's job register page (the console board; the BK- twin). */
export async function listExportJobs(
  input: {
    readonly cursor?: { readonly createdAt: string; readonly id: string };
    readonly limit: number;
  },
): Promise<readonly TenantExportJobRow[]> {
  const cursorFilter =
    input.cursor === undefined
      ? sql`true`
      : sql`(created_at, id) < (${input.cursor.createdAt}::timestamptz, ${input.cursor.id}::uuid)`;
  const rows = await tenantTx().execute(sql`
    SELECT ${EXPORT_COLUMNS} FROM "tenant_export_jobs"
    WHERE ${cursorFilter}
    ORDER BY created_at DESC, id DESC
    LIMIT ${input.limit}
  `);
  return rows.rows as unknown as TenantExportJobRow[];
}

/** Mark RUNNING (the started_at floor the CHECK pins). */
export async function markExportRunning(tx: TenantDb, id: string): Promise<void> {
  await tx.execute(sql`
    UPDATE "tenant_export_jobs" SET status = 'RUNNING', started_at = now(),
      updated_at = now(), version = version + 1
    WHERE "id" = ${id}
  `);
}

export interface CompleteExportJobInput {
  readonly artifactUri: string;
  readonly artifactBytes: number;
  readonly checksumSha256: string;
  readonly durationMs: number;
  readonly entityCounts: Record<string, number>;
}

/** Mark COMPLETED (the shape floor: completed_at + artifact_uri +
 * checksum — the CHECK's own law; the entity counts land as the
 * reconstruction drill's own reconciliation evidence). */
export async function markExportCompleted(
  tx: TenantDb,
  id: string,
  input: CompleteExportJobInput,
): Promise<void> {
  await tx.execute(sql`
    UPDATE "tenant_export_jobs" SET status = 'COMPLETED',
      completed_at = now(), updated_at = now(), version = version + 1,
      artifact_uri = ${input.artifactUri}, artifact_bytes = ${input.artifactBytes},
      checksum_sha256 = ${input.checksumSha256}, duration_ms = ${input.durationMs},
      entity_counts = ${JSON.stringify(input.entityCounts)}::jsonb
    WHERE "id" = ${id}
  `);
}

/** Mark FAILED (the shape floor: error + completed_at). */
export async function markExportFailed(
  tx: TenantDb,
  id: string,
  error: string,
): Promise<void> {
  await tx.execute(sql`
    UPDATE "tenant_export_jobs" SET status = 'FAILED',
      completed_at = now(), updated_at = now(), version = version + 1,
      error = ${error}
    WHERE "id" = ${id}
  `);
}

/** Cancel a QUEUED row (the operator's stop act). */
export async function markExportCancelled(tx: TenantDb, id: string): Promise<void> {
  await tx.execute(sql`
    UPDATE "tenant_export_jobs" SET status = 'CANCELLED',
      updated_at = now(), version = version + 1
    WHERE "id" = ${id} AND status = 'QUEUED'
  `);
}

/**
 * THE PER-OPERATION PLATFORM BRIDGE (the §3.10 pattern — the backup
 * store's own twin): read one row / the register page from the platform
 * UoW under the target tenant's scope, never a blanket GUC.
 */
export async function platformFindExportJob(
  tx: TenantDb,
  tenantId: string,
  jobId: string,
): Promise<TenantExportJobRow | undefined> {
  return withTenantOnTx(tenantId, tx, async () => findExportJobById(jobId));
}

export async function platformListExportJobs(
  tx: TenantDb,
  tenantId: string,
  input: {
    readonly cursor?: { readonly createdAt: string; readonly id: string };
    readonly limit: number;
  },
): Promise<readonly TenantExportJobRow[]> {
  return withTenantOnTx(tenantId, tx, async () => listExportJobs(input));
}
