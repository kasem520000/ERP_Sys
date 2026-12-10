import { createHash } from "node:crypto";

import { Inject } from "@nestjs/common";
import { generateUuidV7 } from "@erp/domain-core";

import { env } from "../../../config/env";
import { getBoss } from "../../../infra/jobs/boss";
import {
  withPlatformScope,
  withTenant,
  withTenantOnTx,
} from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import { FilesService } from "../../files/api/files";
import { childLogger } from "../../../infra/observability/logger";

import {
  SCHEMA_MANIFEST_VERSION,
  SNAPSHOT_CATALOG,
  fullScopeKeys,
  type SnapshotClass,
} from "./snapshot-catalog";
import {
  BackupArtifactMissingError,
  BackupBundleFormatError,
  BackupDriftError,
  BackupJobNotFoundError,
  BackupJobStateError,
  BackupTargetNotFreshError,
  BackupTenantNotFoundError,
} from "../domain/backup-errors";
import { ExportClassUnknownError, ExportNotReconstructibleError } from "../domain/export-errors";
import {
  findExportJobById,
  insertExportJob,
  markExportCancelled,
  markExportCompleted,
  markExportFailed,
  markExportRunning,
  platformFindExportJob,
  platformListExportJobs,
  type TenantExportJobRow,
} from "../infrastructure/export.store";
import {
  countClassRows,
  exportSnapshotClasses,
  extractBundleClassArrays,
  extractBundleRowIds,
  loadRestoreColumns,
  normalizeCanonicalRows,
  platformTenantExists,
  readExportBundleEnvelope,
  restoreSnapshotRows,
  selectClassFieldRows,
  type RestoreColumn,
} from "../infrastructure/snapshot.store";

/**
 * PHASE-059 (W-155 — T-03, CR-29/TB-32, dated 2026-12-09): THE EXPORT
 * BUNDLE SERVICE — D-03's portability law made executable:
 *
 * «the export bundle: JSON + CSV per entity + a versioned schema
 * manifest + a documented entity list (the export catalog doc); the
 * reconstruction drill provisions a fresh tenant from the bundle in a
 * DB spec (TB-32's honest proof).»
 *
 * THE SUBSTRATE IS SHARED (D-02's own letter: "the snapshot format: the
 * documented per-entity JSON bundle (the T-03 export substrate
 * shared)"): the bundle rides the W-154 snapshot catalog + the SAME
 * raw-row extraction (`exportSnapshotClasses`) + the SAME restore
 * machinery (`restoreSnapshotRows` — the id-translation re-graft, the
 * live-schema projection, the wire laws) — one substrate, never two
 * write paths. THE DIFFERENCE IS THE CONTRACT: the snapshot is the
 * recovery artifact; the export bundle is the PORTABILITY package —
 * `erp.export/1` carries BOTH the machine rows (JSON, the
 * reconstruction source) and the human alternates (CSV per class, the
 * spreadsheet portability), under the register's own single artifact
 * + digest discipline.
 *
 * THE RECONSTRUCTION (TB-32): provisions nothing itself in the service
 * — the DB-spec drill drives `reconstructFromBundle` against a fresh
 * fixture tenant and reconciles the register's own evidence
 * (entity_counts · the money sums · the canonical digest), the honest
 * proof that a fresh tenant is rebuildable from the bundle.
 */

const log = childLogger({ module: "platform-exports" });

/** The export bundle's format discriminator. */
export const EXPORT_BUNDLE_FORMAT = "erp.export/1";

/** The worker queue of record for export bundle runs (the backup
 * queue's twin; pg-boss — the engine itself is never modified). */
export const PLATFORM_EXPORT_RUN_QUEUE = "platform.export-run";

interface ExportRunPayload {
  readonly tenantId: string;
  readonly jobId: string;
}

function artifactUriOf(key: string): string {
  return `s3://${env.S3_BUCKET}/${key}`;
}

function artifactKeyOf(uri: string): string {
  const prefix = `s3://${env.S3_BUCKET}/`;
  if (!uri.startsWith(prefix)) {
    throw new BackupArtifactMissingError(uri);
  }
  return uri.slice(prefix.length);
}

function sha256(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

/** THE RFC4180-LITE CSV FIELD QUOTE (the JS side touches TEXT only —
 * the exact field values arrive from PG as strings; no numeric ever
 * rides a JS number on this path). */
function csvQuote(value: string | null): string {
  if (value === null) {
    return "";
  }
  if (/["\n\r,]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

/** One class's CSV alternate: the header (the live schema's column
 * order) + the rows, LF-joined, no trailing newline (deterministic). */
function assembleClassCsv(
  columns: readonly RestoreColumn[],
  fieldRows: readonly (string | null)[][],
): string {
  const header = columns.map((column) => csvQuote(column.name)).join(",");
  const lines = fieldRows.map((fields) => fields.map((field) => csvQuote(field)).join(","));
  return lines.length === 0 ? header : `${header}\n${lines.join("\n")}`;
}

/** The canonical digest input — the SAME formula as the snapshot
 * bundle's (the substrate shared; the drift proofs compare like with
 * like). Kept as the documented formula anchor: the run and the
 * reconstruction build the same input inline over their own loops
 * (the per-class ordering is the catalog's). */

export class ExportService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  // -----------------------------------------------------------------------
  // THE CONSOLE FAMILY (platform-scope; every act audited).
  // -----------------------------------------------------------------------

  /** Create an export bundle job (QUEUED) + the pg-boss enqueue. */
  async create(
    actorId: string,
    input: {
      readonly tenantId: string;
      readonly format?: "JSON" | "CSV" | "BOTH";
    },
  ): Promise<TenantExportJobRow> {
    const format = input.format ?? "BOTH";
    return withPlatformScope(async (tx) => {
      if (!(await platformTenantExists(tx, input.tenantId))) {
        throw new BackupTenantNotFoundError(input.tenantId);
      }
      const jobId = await withTenantOnTx(input.tenantId, tx, async () =>
        insertExportJob(tx, {
          format,
          schemaManifestVersion: SCHEMA_MANIFEST_VERSION,
          createdBy: actorId,
        }),
      );
      const job = await platformFindExportJob(tx, input.tenantId, jobId);
      if (job === undefined) {
        throw new BackupJobNotFoundError(jobId);
      }
      await this.audit.recordPlatform({
        action: "platform.export.created",
        entityType: "tenant_export_jobs",
        entityId: jobId,
        actorId,
        after: { tenantId: input.tenantId, jobNo: job.jobNo, format },
      });
      await enqueueExportRun(input.tenantId, jobId).catch(() => undefined);
      return job;
    });
  }

  /** The console board: the tenant's export register page. */
  async list(
    actorId: string,
    input: {
      readonly tenantId: string;
      readonly cursor?: { readonly createdAt: string; readonly id: string };
      readonly limit?: number;
    },
  ): Promise<{ rows: readonly TenantExportJobRow[]; hasMore: boolean; nextCursor?: string }> {
    const limit = Math.min(200, Math.max(1, input.limit ?? 50));
    return withPlatformScope(async (tx) => {
      if (!(await platformTenantExists(tx, input.tenantId))) {
        throw new BackupTenantNotFoundError(input.tenantId);
      }
      const page = await platformListExportJobs(tx, input.tenantId, {
        cursor: input.cursor,
        limit: limit + 1,
      });
      const hasMore = page.length > limit;
      const rows = page.slice(0, limit);
      await this.audit.recordPlatform({
        action: "platform.export.listed",
        entityType: "tenant_export_jobs",
        entityId: input.tenantId,
        actorId,
        after: { tenantId: input.tenantId, count: rows.length },
      });
      const last = rows[rows.length - 1];
      const nextCursor =
        hasMore && last !== undefined
          ? JSON.stringify({ createdAt: last.createdAt, id: last.id })
          : undefined;
      return { rows, hasMore, nextCursor };
    });
  }

  /** One job row (the console detail — the counts evidence). */
  async get(
    actorId: string,
    tenantId: string,
    jobId: string,
  ): Promise<TenantExportJobRow> {
    return withPlatformScope(async (tx) => {
      const job = await platformFindExportJob(tx, tenantId, jobId);
      if (job === undefined) {
        throw new BackupJobNotFoundError(jobId);
      }
      await this.audit.recordPlatform({
        action: "platform.export.viewed",
        entityType: "tenant_export_jobs",
        entityId: jobId,
        actorId,
        after: { tenantId, jobNo: job.jobNo },
      });
      return job;
    });
  }

  /** Cancel a QUEUED job (the operator's stop act). */
  async cancel(
    actorId: string,
    tenantId: string,
    jobId: string,
  ): Promise<TenantExportJobRow> {
    return withPlatformScope(async (tx) => {
      const job = await platformFindExportJob(tx, tenantId, jobId);
      if (job === undefined) {
        throw new BackupJobNotFoundError(jobId);
      }
      if (job.status !== "QUEUED") {
        throw new BackupJobStateError(job.jobNo, "cancel", job.status);
      }
      await withTenantOnTx(tenantId, tx, async () => markExportCancelled(tx, jobId));
      await this.audit.recordPlatform({
        action: "platform.export.cancelled",
        entityType: "tenant_export_jobs",
        entityId: jobId,
        actorId,
        after: { tenantId, jobNo: job.jobNo },
      });
      const cancelled = await platformFindExportJob(tx, tenantId, jobId);
      if (cancelled === undefined) {
        throw new BackupJobNotFoundError(jobId);
      }
      return cancelled;
    });
  }

  /**
   * THE DOWNLOAD: the presigned GET for the bundle artifact (the A11
   * tenant-prefix law — the URL can never fetch another tenant's
   * object), audited as a per-use platform read.
   */
  async download(
    actorId: string,
    tenantId: string,
    jobId: string,
  ): Promise<{ url: string; expiresInSeconds: number; job: TenantExportJobRow }> {
    return withPlatformScope(async (tx) => {
      const job = await platformFindExportJob(tx, tenantId, jobId);
      if (job === undefined) {
        throw new BackupJobNotFoundError(jobId);
      }
      if (job.status !== "COMPLETED" || job.artifactUri === null) {
        throw new BackupJobStateError(job.jobNo, "download", job.status);
      }
      await this.audit.recordPlatform({
        action: "platform.export.download_issued",
        entityType: "tenant_export_jobs",
        entityId: jobId,
        actorId,
        after: { tenantId, jobNo: job.jobNo },
      });
      const url = await this.files.issueDownloadUrl(tenantId, artifactKeyOf(job.artifactUri));
      return { url, expiresInSeconds: env.SIGNED_URL_TTL_SECONDS, job };
    });
  }

  // -----------------------------------------------------------------------
  // THE WORKER PATH (the queue's handler; the DB-spec reconstruction
  // drill drives the SAME implementations — the F-7 law).
  // -----------------------------------------------------------------------

  /**
   * THE BUNDLE RUN: the portability package over the documented catalog
   * — the machine rows (JSON, verbatim PG wire) + the human alternates
   * (CSV per class) per the requested format, the manifest version, the
   * entity counts evidence, the artifact digest — QUEUED → RUNNING →
   * COMPLETED with the phase timings recorded, or FAILED with the
   * recorded error.
   */
  async runExportJob(jobId: string, tenantId: string): Promise<TenantExportJobRow> {
    let job = await withTenant(tenantId, async (tx) => {
      const row = await findExportJobById(jobId);
      if (row === undefined) {
        throw new BackupJobNotFoundError(jobId);
      }
      if (row.status !== "QUEUED") {
        throw new BackupJobStateError(row.jobNo, "run", row.status);
      }
      await markExportRunning(tx, jobId);
      return row;
    });
    const startedAt = Date.now();
    try {
      const scope = fullScopeKeys().map((key) => {
        const entry = SNAPSHOT_CATALOG.find((candidate) => candidate.key === key);
        if (entry === undefined) {
          throw new ExportClassUnknownError(key);
        }
        return entry;
      });
      // The shared substrate: ONE REPEATABLE READ export over the
      // documented catalog (the W-154 machinery, verbatim).
      const exported = await exportSnapshotClasses(tenantId, scope);
      const entityCounts: Record<string, number> = {};
      const classSums: Record<string, Record<string, string | null>> = {};
      const columnsByTable = new Map<string, readonly RestoreColumn[]>();
      const classTexts: string[] = [];
      let rowCount = 0;
      let canonicalRowsByClass = "";
      const wantJson = job.format === "JSON" || job.format === "BOTH";
      const wantCsv = job.format === "CSV" || job.format === "BOTH";
      for (const entry of scope) {
        columnsByTable.set(
          entry.table,
          await withTenant(tenantId, async (tx) => loadRestoreColumns(tx, scope)).then(
            (byTable) => byTable.get(entry.table)!,
          ),
        );
      }
      for (const exportedClass of exported) {
        const entry = exportedClass.entry;
        entityCounts[entry.key] = exportedClass.count;
        classSums[entry.key] = exportedClass.sums;
        rowCount += exportedClass.count;
        const parts: string[] = [
          `{"key":${JSON.stringify(entry.key)}`,
          `"table":${JSON.stringify(entry.table)}`,
          `"count":${exportedClass.count}`,
        ];
        if (wantJson) {
          parts.push(
            `"rows":${exportedClass.rawRows.length === 0 ? "[]" : `[${exportedClass.rawRows.join(",")}]`}`,
          );
        }
        if (wantCsv) {
          const fieldRows = await withTenant(tenantId, async (tx) =>
            selectClassFieldRows(
              tx,
              columnsByTable.get(entry.table)!,
              exportedClass.rawRows.length === 0
                ? "[]"
                : `[${exportedClass.rawRows.join(",")}]`,
            ),
          );
          parts.push(
            `"csv":${JSON.stringify(assembleClassCsv(columnsByTable.get(entry.table)!, fieldRows))}`,
          );
        }
        classTexts.push(`${parts.join(",")}}`);
        canonicalRowsByClass += `${entry.key}\n${exportedClass.count}\n${exportedClass.canonicalRows.join("\n")}\n`;
      }
      const bundleText =
        `{` +
        `"format":${JSON.stringify(EXPORT_BUNDLE_FORMAT)},` +
        `"schemaManifestVersion":${SCHEMA_MANIFEST_VERSION},` +
        `"formatKind":${JSON.stringify(job.format)},` +
        `"sourceTenantId":${JSON.stringify(tenantId)},` +
        `"takenAt":${JSON.stringify(new Date().toISOString())},` +
        `"canonicalSha256":${JSON.stringify(sha256(canonicalRowsByClass))},` +
        `"entityCounts":${JSON.stringify(entityCounts)},` +
        `"classSums":${JSON.stringify(classSums)},` +
        `"classes":[${classTexts.join(",")}]` +
        `}`;
      const key = await this.files.writeArtifact(
        tenantId,
        "export_bundle",
        `${job.jobNo}.export.json`,
        Buffer.from(bundleText, "utf8"),
      );
      const durationMs = Date.now() - startedAt;
      job = await withTenant(tenantId, async (tx) => {
        await markExportCompleted(tx, jobId, {
          artifactUri: artifactUriOf(key),
          artifactBytes: Buffer.byteLength(bundleText, "utf8"),
          checksumSha256: sha256(bundleText),
          durationMs,
          entityCounts,
        });
        return (await findExportJobById(jobId))!;
      });
      log.info(
        { action: "export-completed", jobNo: job.jobNo, rows: rowCount, format: job.format },
        "the portability bundle sealed",
      );
      return job;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      log.error({ action: "export-failed", jobId, err: error }, "the export bundle run failed");
      await withTenant(tenantId, async (tx) => {
        await markExportFailed(tx, jobId, message);
      }).catch(() => undefined);
      throw error;
    }
  }

  /**
   * THE RECONSTRUCTION (TB-32 — the fresh-tenant proof): the bundle's
   * machine rows rebuilt into a FRESH target through the SAME restore
   * machinery as the recorded drill (the id-translation re-graft + the
   * live-schema projection), then the SAME verify reconciliation (the
   * entity counts · the canonical digest through the inverse map · the
   * money sums). Returns the reconstruction evidence; a drift is a
   * typed refusal naming the drifted classes.
   */
  async reconstructFromBundle(
    targetTenantId: string,
    bundleText: string,
  ): Promise<{
    rowCount: number;
    entityCounts: Record<string, number>;
    sumsParity: boolean;
    canonicalSha256: string;
  }> {
    const envelope = await withTenant(targetTenantId, async (tx) =>
      readExportBundleEnvelope(tx, bundleText),
    );
    if (envelope.format !== EXPORT_BUNDLE_FORMAT) {
      throw new BackupBundleFormatError(envelope.format);
    }
    if (envelope.formatKind === "CSV") {
      throw new ExportNotReconstructibleError(
        "a CSV-only bundle carries no machine rows — the reconstruction requires the JSON kind",
      );
    }
    const scope = envelope.classes.map(
      (key: string): SnapshotClass => {
        const entry = SNAPSHOT_CATALOG.find((candidate) => candidate.key === key);
        if (entry === undefined) {
          throw new ExportClassUnknownError(key);
        }
        return entry;
      },
    );
    const classArrays = await withTenant(targetTenantId, async (tx) =>
      extractBundleClassArrays(tx, bundleText),
    );
    const rowsByKey = new Map(classArrays.map((row) => [row.key, row]));
    const idMap = new Map<string, string>();
    const inverseMap = new Map<string, string>();
    let columnsByTable = new Map<string, readonly RestoreColumn[]>();
    const restoreStartedAt = Date.now();
    await withTenant(targetTenantId, async (tx) => {
      const occupied: { key: string; count: number }[] = [];
      for (const entry of scope) {
        const count = await countClassRows(tx, entry);
        if (count > 0) {
          occupied.push({ key: entry.key, count });
        }
      }
      if (occupied.length > 0) {
        throw new BackupTargetNotFreshError(targetTenantId, occupied);
      }
      columnsByTable = await loadRestoreColumns(tx, scope);
      for (const entry of scope) {
        const bundle = rowsByKey.get(entry.key);
        if (bundle === undefined) {
          throw new BackupArtifactMissingError(entry.key);
        }
        const ids = await extractBundleRowIds(tx, bundle.rows);
        for (const sourceId of ids) {
          const fresh = generateUuidV7();
          idMap.set(sourceId, fresh);
          inverseMap.set(fresh, sourceId);
        }
      }
      const idMapJson = JSON.stringify(Object.fromEntries(idMap));
      for (const entry of scope) {
        const bundle = rowsByKey.get(entry.key)!;
        const inserted = await restoreSnapshotRows(
          tx,
          targetTenantId,
          entry,
          columnsByTable.get(entry.table)!,
          bundle.rows,
          idMapJson,
        );
        if (inserted !== bundle.count) {
          throw new Error(
            `reconstruction class ${entry.key}: inserted ${inserted} rows, bundle carries ${bundle.count}`,
          );
        }
      }
    });
    const restoreMs = Date.now() - restoreStartedAt;
    // ---- THE VERIFY RECONCILIATION (the recorded drill's own shape).
    const verifyStartedAt = Date.now();
    const reExported = await exportSnapshotClasses(targetTenantId, scope);
    const inverseMapJson = JSON.stringify(Object.fromEntries(inverseMap));
    let driftRowCount = 0;
    let canonicalInput = "";
    let restoredTotal = 0;
    const targetSums: Record<string, Record<string, string | null>> = {};
    const driftedClasses: string[] = [];
    for (const exported of reExported) {
      const bundle = rowsByKey.get(exported.entry.key)!;
      const countDrift = Math.abs(bundle.count - exported.count);
      driftRowCount += countDrift;
      restoredTotal += exported.count;
      targetSums[exported.entry.key] = exported.sums;
      const normalized = await withTenant(targetTenantId, async (tx) =>
        normalizeCanonicalRows(
          tx,
          exported.entry,
          columnsByTable.get(exported.entry.table)!,
          exported.canonicalRows.length === 0 ? "[]" : `[${exported.canonicalRows.join(",")}]`,
          inverseMapJson,
        ),
      );
      if (countDrift !== 0 || normalized.length !== bundle.count) {
        driftedClasses.push(exported.entry.key);
      }
      canonicalInput += `${exported.entry.key}\n${exported.count}\n${normalized.join("\n")}\n`;
    }
    const verifyDigest = sha256(canonicalInput);
    const sumsParity = sumsEqual(envelope.classSums, targetSums);
    const verifyMs = Date.now() - verifyStartedAt;
    log.info(
      {
        action: "reconstruction-record",
        targetTenantId,
        rows: restoredTotal,
        restoreMs,
        verifyMs,
        canonicalSha256: verifyDigest,
        sumsParity,
        driftRowCount,
      },
      "EXPORT RECONSTRUCTION RECORD — the fresh-tenant rebuild reconciled",
    );
    if (driftRowCount !== 0 || verifyDigest !== envelope.canonicalSha256) {
      throw new BackupDriftError(
        driftRowCount,
        envelope.canonicalSha256,
        verifyDigest,
        driftedClasses,
      );
    }
    return {
      rowCount: restoredTotal,
      entityCounts: envelope.entityCounts,
      sumsParity,
      canonicalSha256: verifyDigest,
    };
  }
}

/** The money-axis sums compared verbatim as wire text (the W-154
 * helper's own twin — byte equality, never a float compare). */
function sumsEqual(
  source: Record<string, Record<string, string | null>>,
  target: Record<string, Record<string, string | null>>,
): boolean {
  for (const [key, axes] of Object.entries(source)) {
    const targetAxes = target[key];
    if (targetAxes === undefined) {
      return false;
    }
    for (const [axis, total] of Object.entries(axes)) {
      if (targetAxes[axis] !== total) {
        return false;
      }
    }
  }
  return true;
}

/** The pg-boss enqueue (best-effort — the row is the source of truth). */
async function enqueueExportRun(tenantId: string, jobId: string): Promise<void> {
  const boss = getBoss();
  await boss
    .createQueue(PLATFORM_EXPORT_RUN_QUEUE)
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      if (!/exist/i.test(message)) {
        throw error;
      }
    });
  await boss.send(PLATFORM_EXPORT_RUN_QUEUE, { tenantId, jobId } satisfies ExportRunPayload);
}
