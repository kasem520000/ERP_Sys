import { createHash } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";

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
import { platformTenantExists } from "../infrastructure/snapshot.store";
import { snapshotClass, snapshotClassKeys } from "./snapshot-catalog";
import {
  ArchivalArtifactChecksumError,
  ArchivalClassInvalidError,
  ArchivalJobNotFoundError,
  ArchivalTenantNotFoundError,
  ArchivalJobStateError,
  ArchivalRestoreNoteInvalidError,
  ArchivalYearsInvalidError,
} from "../domain/archival-errors";
import {
  enqueueArchivalRun,
  exportClassRowsBefore,
  findJob,
  insertJob,
  markCancelled,
  markCompleted,
  markFailed,
  markRunning,
  platformFindJob,
  platformListJobs,
  stampRestoreNote,
  type ArchivalJobRow,
} from "../infrastructure/archival.store";

/**
 * PHASE-059 (W-167 — T-15, CR-29/PL-17/TB-33, dated 2026-12-11): THE
 * ARCHIVAL SERVICE — the cold-storage policy plane (D-18's letter:
 * «archival_jobs per entity class after N years (the policy register:
 * entity class + retention years), the cold-storage export path (the
 * S3 substrate — the files module's own bucket discipline), and the
 * documented restore-from-archive runbook path»).
 *
 * THE POLICY ACT (the console's create): the operator picks the entity
 * class FROM THE DOCUMENTED EXPORT CATALOG (the snapshot catalog —
 * DATA_EXPORT_SCHEMA.md §2; the class-catalog membership is refused
 * typed, the catalog named in the refusal) + the retention years
 * (>= 1); the cutoff date is DERIVED at the DB's own clock inside the
 * INSERT — the row records the exact archive boundary. The job rides
 * the pg-boss lane (`platform.archival-run` — the export queue's own
 * twin; the row is the record, the queue the transport).
 *
 * THE RUN (the worker path + the DB spec's drive — the F-7 law, one
 * implementation): the dormant rows (`created_at < cutoff`) of the ONE
 * class read in a REPEATABLE READ point-in-time transaction (the
 * snapshot substrate's own shape), assemble into the cold bundle
 * (`erp.archive/1` — the SAME per-class rows wire as the recovery
 * snapshot + the export bundle: to_jsonb row texts, canonical
 * tenant-stripped rows, the money-axis sums, the canonical digest —
 * the substrate-shared law), and seal through the files module's
 * SEALED write path (`writeArtifact` — never a widened upload
 * allow-list; the artifact folder `cold_archive`). QUEUED → RUNNING
 * → COMPLETED (the 0194 shape floors) or FAILED with the recorded
 * error.
 *
 * THE ARCHIVAL LAW (0194 §2's own comment, carried verbatim; INV-042
 * carried): the cold archive is an ADDITIONAL copy — this service has
 * ZERO delete paths. The rows STAY in the live register; the dormant
 * classes the 058 retention substrate rules stay the retention job's
 * own (ANONYMIZE, never a hard delete); the journal-bearing rows are
 * never touched. The policy register records WHAT was copied, WHEN,
 * against WHICH boundary — the artifact discipline (URI + SHA-256 +
 * row count) is the evidence.
 *
 * THE RESTORE PATH (the documented runbook —
 * docs/operations/ARCHIVAL_RUNBOOK.md): the operator download-presigns
 * the sealed artifact (COMPLETED jobs only), and the RESTORE-NOTE ACT
 * records the restore evidence AGAINST A BYTE-VERIFIED artifact: the
 * service reads the artifact back through the files substrate and
 * asserts the SHA-256 BEFORE the note lands (a restore claim on
 * unreadable or corrupt bytes refuses typed — never a fabricated
 * green). The note carries the runbook's own discipline (the checksum
 * + the operator's note); the full history is the platform audit
 * ledger (every act audited).
 */

const log = childLogger({ module: "platform-archival" });

/** The cold bundle's format discriminator (DATA_EXPORT_SCHEMA.md §7 —
 * the third bundle over the SAME per-class rows substrate). */
export const ARCHIVE_BUNDLE_FORMAT = "erp.archive/1";

function sha256(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

function artifactUriOf(key: string): string {
  return `s3://${env.S3_BUCKET}/${key}`;
}

function artifactKeyOf(uri: string): string {
  const prefix = `s3://${env.S3_BUCKET}/`;
  if (!uri.startsWith(prefix)) {
    throw new ArchivalArtifactChecksumError(uri);
  }
  return uri.slice(prefix.length);
}

/** The restore-note evidence floor (the runbook's own discipline). */
const RESTORE_NOTE_MAX = 500;

@Injectable()
export class ArchivalService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  // -----------------------------------------------------------------------
  // THE CONSOLE FAMILY (platform-scope; every act audited).
  // -----------------------------------------------------------------------

  /**
   * THE POLICY ACT (the create): the class validated against the
   * documented catalog, the years floored, the cutoff derived at the
   * DB's own clock, the row QUEUED, the run enqueued (best-effort —
   * the row is the record).
   */
  async create(
    actorId: string | undefined,
    input: {
      readonly tenantId: string;
      readonly entityClass: string;
      readonly retentionYears: number;
    },
  ): Promise<ArchivalJobRow> {
    if (!Number.isInteger(input.retentionYears) || input.retentionYears < 1) {
      throw new ArchivalYearsInvalidError(input.retentionYears);
    }
    if (snapshotClass(input.entityClass) === undefined) {
      throw new ArchivalClassInvalidError(input.entityClass, snapshotClassKeys());
    }
    return withPlatformScope(async (tx) => {
      if (!(await platformTenantExists(tx, input.tenantId))) {
        throw new ArchivalTenantNotFoundError(input.tenantId);
      }
      const jobId = await withTenantOnTx(input.tenantId, tx, async () =>
        insertJob(tx, {
          entityClass: input.entityClass,
          retentionYears: input.retentionYears,
          createdBy: actorId ?? null,
        }),
      );
      const job = await platformFindJob(tx, input.tenantId, jobId);
      if (job === undefined) {
        throw new ArchivalJobNotFoundError(jobId);
      }
      await this.audit.recordPlatform({
        action: "platform.archival.created",
        entityType: "archival_jobs",
        entityId: jobId,
        actorId,
        after: {
          tenantId: input.tenantId,
          jobNo: job.jobNo,
          entityClass: input.entityClass,
          retentionYears: input.retentionYears,
          cutoffDate: job.cutoffDate,
        },
      });
      await enqueueArchivalRun(getBoss(), input.tenantId, jobId).catch(() => undefined);
      return job;
    });
  }

  /** The console board: the tenant's archival register page. */
  async list(
    actorId: string | undefined,
    input: {
      readonly tenantId: string;
      readonly cursor?: { readonly createdAt: string; readonly id: string };
      readonly limit?: number;
    },
  ): Promise<{ rows: readonly ArchivalJobRow[]; hasMore: boolean; nextCursor?: string }> {
    const limit = Math.min(200, Math.max(1, input.limit ?? 50));
    return withPlatformScope(async (tx) => {
      if (!(await platformTenantExists(tx, input.tenantId))) {
        throw new ArchivalTenantNotFoundError(input.tenantId);
      }
      const page = await platformListJobs(tx, input.tenantId, {
        cursor: input.cursor,
        limit: limit + 1,
      });
      const hasMore = page.length > limit;
      const rows = page.slice(0, limit);
      await this.audit.recordPlatform({
        action: "platform.archival.listed",
        entityType: "archival_jobs",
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

  /** Cancel a QUEUED policy job (the operator's stop act). */
  async cancel(
    actorId: string | undefined,
    tenantId: string,
    jobId: string,
  ): Promise<ArchivalJobRow> {
    return withPlatformScope(async (tx) => {
      const job = await platformFindJob(tx, tenantId, jobId);
      if (job === undefined) {
        throw new ArchivalJobNotFoundError(jobId);
      }
      if (job.status !== "QUEUED") {
        throw new ArchivalJobStateError(job.jobNo, "cancel", job.status);
      }
      await withTenantOnTx(tenantId, tx, async () => markCancelled(tx, jobId));
      await this.audit.recordPlatform({
        action: "platform.archival.cancelled",
        entityType: "archival_jobs",
        entityId: jobId,
        actorId,
        after: { tenantId, jobNo: job.jobNo },
      });
      const cancelled = await platformFindJob(tx, tenantId, jobId);
      if (cancelled === undefined) {
        throw new ArchivalJobNotFoundError(jobId);
      }
      return cancelled;
    });
  }

  /**
   * THE ARTIFACT DOWNLOAD (the restore path's first leg — a presigned
   * read of the sealed cold bundle; COMPLETED jobs only).
   */
  async download(
    actorId: string | undefined,
    tenantId: string,
    jobId: string,
  ): Promise<{ url: string; expiresInSeconds: number; job: ArchivalJobRow }> {
    const job = await withPlatformScope(async (tx) => {
      const row = await platformFindJob(tx, tenantId, jobId);
      if (row === undefined) {
        throw new ArchivalJobNotFoundError(jobId);
      }
      if (row.status !== "COMPLETED" || row.artifactUri === null) {
        throw new ArchivalJobStateError(row.jobNo, "download", row.status);
      }
      await this.audit.recordPlatform({
        action: "platform.archival.download_issued",
        entityType: "archival_jobs",
        entityId: jobId,
        actorId,
        after: { tenantId, jobNo: row.jobNo },
      });
      return row;
    });
    const url = await this.files.issueDownloadUrl(tenantId, artifactKeyOf(job.artifactUri!));
    return { url, expiresInSeconds: env.SIGNED_URL_TTL_SECONDS, job };
  }

  /**
   * THE RESTORE-NOTE ACT (the restore evidence, recorded against a
   * BYTE-VERIFIED artifact): the sealed bundle reads back through the
   * files substrate and the SHA-256 asserts BEFORE the note lands —
   * a restore claim on unreadable or corrupt bytes refuses typed (a
   * fabricated green is never recorded). The note carries the
   * timestamped discipline; the FULL history is the platform audit
   * ledger (this act included).
   */
  async recordRestoreNote(
    actorId: string | undefined,
    tenantId: string,
    jobId: string,
    note: string,
  ): Promise<ArchivalJobRow> {
    const trimmed = note.trim();
    if (trimmed.length < 1 || trimmed.length > RESTORE_NOTE_MAX) {
      throw new ArchivalRestoreNoteInvalidError(
        `the restore note must be 1..${RESTORE_NOTE_MAX} chars`,
      );
    }
    const verified = await withPlatformScope(async (tx) => {
      const job = await platformFindJob(tx, tenantId, jobId);
      if (job === undefined) {
        throw new ArchivalJobNotFoundError(jobId);
      }
      if (job.status !== "COMPLETED" || job.artifactUri === null || job.checksumSha256 === null) {
        throw new ArchivalJobStateError(job.jobNo, "restore-note", job.status);
      }
      return job;
    });
    // THE BYTE-VERIFY (the honest proof — the artifact reads back and
    // the checksum asserts; only then does the note land).
    const stored = await this.files.readObject(tenantId, artifactKeyOf(verified.artifactUri!));
    const digest = createHash("sha256").update(stored.body).digest("hex");
    if (digest !== verified.checksumSha256) {
      throw new ArchivalArtifactChecksumError(verified.jobNo);
    }
    const restoreNote = `${new Date().toISOString()} — ${trimmed} (sha256 verified)`;
    return withPlatformScope(async (tx) => {
      await withTenantOnTx(tenantId, tx, async () =>
        stampRestoreNote(tx, jobId, restoreNote),
      );
      await this.audit.recordPlatform({
        action: "platform.archival.restore_recorded",
        entityType: "archival_jobs",
        entityId: jobId,
        actorId,
        after: { tenantId, jobNo: verified.jobNo, note: trimmed, sha256: digest },
      });
      const stamped = await platformFindJob(tx, tenantId, jobId);
      if (stamped === undefined) {
        throw new ArchivalJobNotFoundError(jobId);
      }
      return stamped;
    });
  }

  // -----------------------------------------------------------------------
  // THE WORKER PATH (the queue's handler; the DB-spec drives the SAME
  // implementation — the F-7 law).
  // -----------------------------------------------------------------------

  /**
   * THE COLD-BUNDLE RUN: the dormant rows of the ONE class (created_at
   * < cutoff — the policy's own boundary, read from the register row)
   * assemble into the `erp.archive/1` bundle and seal through the
   * files module's sealed write path. QUEUED → RUNNING → COMPLETED
   * with the artifact discipline (URI + SHA-256 + row count) or FAILED
   * with the recorded error. NO DELETES — the cold archive is an
   * ADDITIONAL copy (the law; the live rows stay untouched).
   */
  async runArchivalJob(jobId: string, tenantId: string): Promise<ArchivalJobRow> {
    let job = await withTenant(tenantId, async (tx) => {
      const row = await findJob(tx, jobId);
      if (row === undefined) {
        throw new ArchivalJobNotFoundError(jobId);
      }
      if (row.status !== "QUEUED") {
        throw new ArchivalJobStateError(row.jobNo, "run", row.status);
      }
      await markRunning(tx, jobId);
      return row;
    });
    try {
      const entry = snapshotClass(job.entityClass);
      if (entry === undefined) {
        // The catalog moved under a queued row (a documented-class
        // retirement): the honest FAILURE, never a silent skip.
        throw new ArchivalClassInvalidError(job.entityClass, snapshotClassKeys());
      }
      // THE DORMANT-ROWS READ (the point-in-time export — the snapshot
      // substrate's own REPEATABLE READ shape with the cutoff
      // predicate; the boundary is the REGISTER ROW's own record).
      const archived = await exportClassRowsBefore(tenantId, entry, job.cutoffDate);
      const canonicalInput = `${entry.key}\n${archived.count}\n${archived.canonicalRows.join("\n")}\n`;
      const bundleText =
        `{` +
        `"format":${JSON.stringify(ARCHIVE_BUNDLE_FORMAT)},` +
        `"sourceTenantId":${JSON.stringify(tenantId)},` +
        `"entityClass":${JSON.stringify(entry.key)},` +
        `"retentionYears":${job.retentionYears},` +
        `"cutoffDate":${JSON.stringify(job.cutoffDate)},` +
        `"takenAt":${JSON.stringify(new Date().toISOString())},` +
        `"canonicalSha256":${JSON.stringify(sha256(canonicalInput))},` +
        `"rowsArchived":${archived.count},` +
        `"classSums":${JSON.stringify(archived.sums)},` +
        `"classes":[${`{"key":${JSON.stringify(entry.key)},` +
          `"table":${JSON.stringify(entry.table)},` +
          `"count":${archived.count},` +
          `"rows":${archived.rawRows.length === 0 ? "[]" : `[${archived.rawRows.join(",")}]`}}`}]` +
        `}`;
      const key = await this.files.writeArtifact(
        tenantId,
        "cold_archive",
        `${job.jobNo}.archive.json`,
        Buffer.from(bundleText, "utf8"),
      );
      job = await withTenant(tenantId, async (tx) => {
        await markCompleted(tx, jobId, {
          artifactUri: artifactUriOf(key),
          rowsArchived: archived.count,
          checksumSha256: sha256(bundleText),
        });
        const row = await findJob(tx, jobId);
        if (row === undefined) {
          throw new ArchivalJobNotFoundError(jobId);
        }
        return row;
      });
      log.info(
        { action: "archival-completed", jobNo: job.jobNo, rows: archived.count },
        "the cold bundle sealed",
      );
      return job;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      log.error({ action: "archival-failed", jobId, err: error }, "the cold bundle run failed");
      await withTenant(tenantId, async (tx) => {
        await markFailed(tx, jobId, message);
      }).catch(() => undefined);
      throw error;
    }
  }
}
