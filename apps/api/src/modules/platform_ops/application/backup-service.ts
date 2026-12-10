import { createHash } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";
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
import { listActiveTenantIds } from "../../../infra/jobs/system-tenants";
import { InboxService } from "../../notifications/application/inbox-service";

import {
  SCHEMA_MANIFEST_VERSION,
  SNAPSHOT_FORMAT,
  fullScopeKeys,
  closedScopeKeys,
  scopeClosureGap,
  snapshotClass,
  type SnapshotClass,
} from "./snapshot-catalog";
import {
  BackupArtifactMissingError,
  BackupBundleFormatError,
  BackupClassUnknownError,
  BackupDriftError,
  BackupJobNotFoundError,
  BackupJobStateError,
  BackupScopeNotClosedError,
  BackupTargetNotFreshError,
  BackupTenantNotFoundError,
} from "../domain/backup-errors";
import {
  insertJob,
  latestAutoDrill,
  latestCompletedBackup,
  markCancelled,
  markCompleted,
  markFailed,
  markRunning,
  platformFindJob,
  platformListJobs,
  findJobById,
  stashDrillPlan,
  type TenantBackupJobRow,
} from "../infrastructure/backup.store";
import {
  countClassRows,
  exportSnapshotClasses,
  extractBundleCanonicalRows,
  extractBundleClassArrays,
  extractBundleRowIds,
  loadRestoreColumns,
  normalizeCanonicalRows,
  platformTenantExists,
  provisionDrillTenant,
  readBundleEnvelope,
  restoreSnapshotRows,
  type ExportedSnapshotClass,
  type RestoreColumn,
} from "../infrastructure/snapshot.store";

/**
 * PHASE-059 (W-154 — T-02, CR-29/H-19, dated 2026-12-09): THE
 * BACKUP/RESTORE SERVICE — D-02's honesty law made executable:
 *
 * «H-19 closes on a RECORDED restore drill with timings end-to-end — a
 * DB-spec drill that exports, restores into a fresh schema, and
 * reconciles row/sum parity with the timings in the evidence log; never
 * a configuration claim.»
 *
 * THE THREE ACTS:
 * - THE SNAPSHOT EXPORT (create + runBackupJob): the per-tenant bundle
 *   over the documented catalog (full or entity-scoped), assembled
 *   byte-exact (raw PG jsonb row texts, never a JS float), sealed to
 *   the files substrate with the SHA-256 artifact digest on the job
 *   row — byte-verifiable, never a claim.
 * - THE RECORDED DRILL (launchDrill + runDrillJob): provisions its own
 *   disposable SANDBOX drill tenant (0060's plane — reaped by the
 *   phase's own T-09 sweep), restores the artifact into it, then
 *   RE-EXPORTS the target and reconciles: per-class row counts, the
 *   canonical digest (the tenant-stripped rows — byte equality), and
 *   the money-axis sums; the phase timings (restore · verify) and the
 *   drift record land on the drill's own row.
 * - THE CONSOLE FAMILY (create · list · get · cancel · drill): every
 *   act audited on the platform ledger; every row read through the
 *   per-operation tenant scoping (the §3.10 precedent — never a
 *   blanket GUC).
 *
 * PHASE-059 (W-156 — T-04, CR-29/PL-16/G-14, dated 2026-12-10): THE
 * AUTO-DR VERIFICATION DRILLS join (D-04's letter): the scheduled sweep
 * (launchAutoDrill + runAutoDrillSweep — the platform.auto-drill-sweep
 * queue's worker drives it) re-runs the SAME recorded-drill machinery
 * on cadence per ACTIVE tenant against its LATEST COMPLETED snapshot —
 * the system-provenance drill row (created_by NULL, phase_timings.auto
 * true), the same platform audit act, the same enqueue onto the backup
 * run queue (the F-7 law: one path, never two). The drift verdict and
 * the failed run ALERT through the notification center under the
 * 'platform' category (migration 0196, the first writer landing in the
 * SAME increment — D-23): the drift record IS the alert's evidence,
 * the alert never a configuration claim. The BCP document
 * (docs/operations/BCP.md) links the runbook family — the scheduled
 * drill's cadence + the drift alerting path + the evidence surfaces.
 *
 * THE TWO-TIER HONESTY: this is the APPLICATION-level per-tenant
 * snapshot; the instance-level recovery plane stays the PHASE-014
 * pg_dump/pg_restore runbook (BACKUP_RESTORE_RUNBOOK §3/§4 — its own
 * recorded drill). The DATA_EXPORT_SCHEMA.md documents both planes and
 * the v1 catalog's deliberate coverage.
 */

const log = childLogger({ module: "platform-backups" });

/** The worker queue of record for snapshot runs and recorded drills
 * (pg-boss — the queue engine itself is never modified; the row is the
 * source of truth, the enqueue best-effort). */
export const PLATFORM_BACKUP_RUN_QUEUE = "platform.backup-run";

/**
 * PHASE-059 (W-156 — T-04, D-04): the auto-DR eligibility window — the
 * scheduled sweep launches AT MOST ONE verification drill per tenant
 * per window (the queue's redelivery + a schedule re-fire never launch
 * twice inside the cadence; the window is the weekly drill cadence's
 * own guard, the BCP §4 document's own law).
 */
export const AUTO_DRILL_WINDOW_DAYS = 7;

interface BackupRunPayload {
  readonly tenantId: string;
  readonly jobId: string;
}

/** The S3 artifact URI of a stored key (`s3://<bucket>/<key>`). */
function artifactUriOf(key: string): string {
  return `s3://${env.S3_BUCKET}/${key}`;
}

/** The storage key parsed back out of the artifact URI. */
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

/** The assembled bundle + its digests (the pure assembly — string
 * concatenation ONLY: the rows stay PG-exact, never a JS number). */
export interface AssembledBundle {
  readonly bundleText: string;
  /** The ARTIFACT digest (byte-verify the stored bytes). */
  readonly artifactSha256: string;
  /** The CANONICAL digest (tenant-stripped rows — the drill's drift proof). */
  readonly canonicalSha256: string;
  readonly rowCount: number;
  readonly entityCounts: Record<string, number>;
  readonly classSums: Record<string, Record<string, string | null>>;
}

function assembleBundle(
  classes: readonly ExportedSnapshotClass[],
  meta: { kind: "FULL" | "ENTITY_SCOPED"; scopeClasses: readonly string[]; sourceTenantId: string; takenAt: string },
): AssembledBundle {
  const entityCounts: Record<string, number> = {};
  const classSums: Record<string, Record<string, string | null>> = {};
  const classTexts: string[] = [];
  let canonicalInput = "";
  let rowCount = 0;
  for (const exported of classes) {
    const entry = exported.entry;
    entityCounts[entry.key] = exported.count;
    classSums[entry.key] = exported.sums;
    rowCount += exported.count;
    const rowsText = exported.rawRows.length === 0 ? "[]" : `[${exported.rawRows.join(",")}]`;
    classTexts.push(
      `{"key":${JSON.stringify(entry.key)},` +
        `"table":${JSON.stringify(entry.table)},` +
        `"count":${exported.count},` +
        `"rows":${rowsText}}`,
    );
    canonicalInput += `${entry.key}\n${exported.count}\n${exported.canonicalRows.join("\n")}\n`;
  }
  const canonicalSha256 = sha256(canonicalInput);
  const bundleText =
    `{` +
    `"format":${JSON.stringify(SNAPSHOT_FORMAT)},` +
    `"schemaManifestVersion":${SCHEMA_MANIFEST_VERSION},` +
    `"kind":${JSON.stringify(meta.kind)},` +
    `"scopeClasses":${JSON.stringify(meta.scopeClasses)},` +
    `"sourceTenantId":${JSON.stringify(meta.sourceTenantId)},` +
    `"takenAt":${JSON.stringify(meta.takenAt)},` +
    `"canonicalSha256":${JSON.stringify(canonicalSha256)},` +
    `"entityCounts":${JSON.stringify(entityCounts)},` +
    `"classSums":${JSON.stringify(classSums)},` +
    `"classes":[${classTexts.join(",")}]` +
    `}`;
  return {
    bundleText,
    artifactSha256: sha256(bundleText),
    canonicalSha256,
    rowCount,
    entityCounts,
    classSums,
  };
}

/** The ordered SnapshotClass list for a validated scope. */
function scopeClassesOf(scope: readonly string[]): readonly SnapshotClass[] {
  return scope.map((key) => snapshotClass(key)).filter((entry): entry is SnapshotClass => entry !== undefined);
}

export interface BackupDeps {
  readonly audit: AuditService;
  readonly files: FilesService;
  readonly now?: () => Date;
}

@Injectable()
export class BackupService {
  constructor(@Inject(AuditService) private readonly audit: AuditService,
    @Inject(FilesService) private readonly files: FilesService) {}

  private now(): Date {
    return new Date();
  }

  // -----------------------------------------------------------------------
  // THE VALIDATION SEAM (the closed-catalog law — typed refusals, never
  // a mid-restore surprise).
  // -----------------------------------------------------------------------

  /** Resolve the ordered scope for a create act (FULL = the catalog). */
  private resolveScope(
    kind: "FULL" | "ENTITY_SCOPED",
    scopeClasses: readonly string[] | undefined,
  ): readonly string[] {
    if (kind === "FULL") {
      return fullScopeKeys();
    }
    const scope = scopeClasses ?? [];
    if (scope.length === 0) {
      throw new BackupScopeNotClosedError(fullScopeKeys());
    }
    for (const key of scope) {
      if (snapshotClass(key) === undefined) {
        throw new BackupClassUnknownError(key);
      }
    }
    const ordered = closedScopeKeys(scope);
    if (ordered.length !== scope.length) {
      throw new BackupScopeNotClosedError(scopeClosureGap(scope));
    }
    const gap = scopeClosureGap(scope);
    if (gap.length > 0) {
      throw new BackupScopeNotClosedError(gap);
    }
    return ordered;
  }

  // -----------------------------------------------------------------------
  // THE CONSOLE FAMILY (platform-scope; every act audited).
  // -----------------------------------------------------------------------

  /** Create a snapshot job (QUEUED) + the pg-boss enqueue. */
  async create(
    actorId: string,
    input: {
      readonly tenantId: string;
      readonly kind?: "FULL" | "ENTITY_SCOPED";
      readonly scopeClasses?: readonly string[];
    },
  ): Promise<TenantBackupJobRow> {
    const kind = input.kind ?? "FULL";
    const scope = this.resolveScope(kind, input.scopeClasses);
    return withPlatformScope(async (tx) => {
      if (!(await platformTenantExists(tx, input.tenantId))) {
        throw new BackupTenantNotFoundError(input.tenantId);
      }
      const jobId = await withTenantOnTx(input.tenantId, tx, async () =>
        insertJob(tx, {
          kind,
          scopeClasses: kind === "FULL" ? [] : [...scope],
          isDrill: false,
          createdBy: actorId,
        }),
      );
      const job = await platformFindJob(tx, input.tenantId, jobId);
      if (job === undefined) {
        throw new BackupJobNotFoundError(jobId);
      }
      await this.audit.recordPlatform({
        action: "platform.backup.created",
        entityType: "tenant_backup_jobs",
        entityId: jobId,
        actorId,
        after: {
          tenantId: input.tenantId,
          jobNo: job.jobNo,
          kind,
          scopeClasses: kind === "FULL" ? null : [...scope],
        },
      });
      await enqueueBackupRun(input.tenantId, jobId).catch(() => undefined);
      return job;
    });
  }

  /** The console board: the tenant's job register page. */
  async list(
    actorId: string,
    input: {
      readonly tenantId: string;
      readonly isDrill?: boolean;
      readonly cursor?: { readonly createdAt: string; readonly id: string };
      readonly limit?: number;
    },
  ): Promise<{ rows: readonly TenantBackupJobRow[]; hasMore: boolean; nextCursor?: string }> {
    const limit = Math.min(200, Math.max(1, input.limit ?? 50));
    return withPlatformScope(async (tx) => {
      if (!(await platformTenantExists(tx, input.tenantId))) {
        throw new BackupTenantNotFoundError(input.tenantId);
      }
      const page = await platformListJobs(tx, input.tenantId, {
        isDrill: input.isDrill,
        cursor: input.cursor,
        limit: limit + 1,
      });
      const hasMore = page.length > limit;
      const rows = page.slice(0, limit);
      // The console board read is a list act — the §3.10 per-use audit.
      await this.audit.recordPlatform({
        action: "platform.backup.listed",
        entityType: "tenant_backup_jobs",
        entityId: input.tenantId,
        actorId,
        after: { tenantId: input.tenantId, count: rows.length, isDrill: input.isDrill ?? null },
      });
      const last = rows[rows.length - 1];
      const nextCursor =
        hasMore && last !== undefined
          ? JSON.stringify({ createdAt: last.createdAt, id: last.id })
          : undefined;
      return { rows, hasMore, nextCursor };
    });
  }

  /** One job row (the console detail). */
  async get(
    actorId: string,
    tenantId: string,
    jobId: string,
  ): Promise<TenantBackupJobRow> {
    return withPlatformScope(async (tx) => {
      const job = await platformFindJob(tx, tenantId, jobId);
      if (job === undefined) {
        throw new BackupJobNotFoundError(jobId);
      }
      await this.audit.recordPlatform({
        action: "platform.backup.viewed",
        entityType: "tenant_backup_jobs",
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
  ): Promise<TenantBackupJobRow> {
    return withPlatformScope(async (tx) => {
      const job = await platformFindJob(tx, tenantId, jobId);
      if (job === undefined) {
        throw new BackupJobNotFoundError(jobId);
      }
      if (job.status !== "QUEUED") {
        throw new BackupJobStateError(job.jobNo, "cancel", job.status);
      }
      await withTenantOnTx(tenantId, tx, async () => markCancelled(tx, jobId));
      await this.audit.recordPlatform({
        action: "platform.backup.cancelled",
        entityType: "tenant_backup_jobs",
        entityId: jobId,
        actorId,
        after: { tenantId, jobNo: job.jobNo },
      });
      const cancelled = await platformFindJob(tx, tenantId, jobId);
      if (cancelled === undefined) {
        throw new BackupJobNotFoundError(jobId);
      }
      return cancelled;
    });
  }

  /**
   * THE DRILL LAUNCH: provision the disposable drill tenant + the
   * drill's own QUEUED row (the target identity stashed on the row's
   * phase_timings — the row is the record, never the queue payload) +
   * the enqueue. The source backup must be COMPLETED and byte-present.
   */
  async launchDrill(
    actorId: string,
    tenantId: string,
    backupJobId: string,
  ): Promise<{ job: TenantBackupJobRow; drillTenantId: string; drillTenantName: string }> {
    return withPlatformScope(async (tx) => {
      const source = await platformFindJob(tx, tenantId, backupJobId);
      if (source === undefined) {
        throw new BackupJobNotFoundError(backupJobId);
      }
      if (source.isDrill || source.status !== "COMPLETED" || source.artifactUri === null) {
        throw new BackupJobStateError(source.jobNo, "drill", source.status);
      }
      const drill = await provisionDrillTenant(tx, {
        jobNo: source.jobNo,
        sourceTenantId: tenantId,
      });
      const drillJobId = await withTenantOnTx(tenantId, tx, async () =>
        insertJob(tx, {
          kind: source.kind,
          scopeClasses: source.scopeClasses,
          isDrill: true,
          createdBy: actorId,
        }),
      );
      await withTenantOnTx(tenantId, tx, async () =>
        stashDrillPlan(tx, drillJobId, {
          drillTenantId: drill.id,
          sourceArtifactUri: source.artifactUri!,
        }),
      );
      await this.audit.recordPlatform({
        action: "platform.backup.drill_launched",
        entityType: "tenant_backup_jobs",
        entityId: drillJobId,
        actorId,
        after: {
          tenantId,
          sourceJobNo: source.jobNo,
          sourceJobId: backupJobId,
          drillTenantId: drill.id,
          drillTenantName: drill.name,
        },
      });
      await enqueueBackupRun(tenantId, drillJobId).catch(() => undefined);
      const job = await platformFindJob(tx, tenantId, drillJobId);
      if (job === undefined) {
        throw new BackupJobNotFoundError(drillJobId);
      }
      return { job, drillTenantId: drill.id, drillTenantName: drill.name };
    });
  }

  // -----------------------------------------------------------------------
  // THE AUTO-DR VERIFICATION DRILLS (PHASE-059 W-156 — T-04, D-04): the
  // scheduled sweep re-runs the SAME recorded-drill machinery on
  // cadence — one system-provenance drill row per eligible tenant per
  // window, enqueued onto the SAME worker queue, alerted through the
  // 'platform' notification category on drift (D-23's first writer).
  // -----------------------------------------------------------------------

  /**
   * THE SCHEDULED DRILL LAUNCH: the sweep's per-tenant act — the
   * system-provenance twin of the console's launchDrill (created_by
   * NULL — no session actor; the auto flag stashed on the plan; the
   * platform audit act carries the sweep's own vocabulary). The SAME
   * machinery verbatim: the disposable SANDBOX drill tenant, the
   * drill's own QUEUED row, the stashed plan, the enqueue onto the
   * backup run queue (the F-7 law: one path, never two — the worker
   * and the DB spec drive the same runDrillJob).
   *
   * Returns undefined when the tenant is NOT eligible: no COMPLETED
   * snapshot to verify, or an auto drill already ran inside the
   * window (the cadence's own dedupe).
   */
  async launchAutoDrill(
    tenantId: string,
  ): Promise<
    { job: TenantBackupJobRow; drillTenantId: string; drillTenantName: string } | undefined
  > {
    const eligible = await withTenant(tenantId, async (tx) => {
      const backup = await latestCompletedBackup(tx);
      if (backup === undefined) {
        return undefined;
      }
      const prior = await latestAutoDrill(tx);
      if (prior !== undefined) {
        const ageMs = Date.now() - new Date(prior.createdAt).getTime();
        if (ageMs < AUTO_DRILL_WINDOW_DAYS * 24 * 60 * 60 * 1000) {
          return undefined;
        }
      }
      return backup.id;
    });
    if (eligible === undefined) {
      return undefined;
    }
    return withPlatformScope(async (tx) => {
      const source = await platformFindJob(tx, tenantId, eligible);
      if (
        source === undefined ||
        source.isDrill ||
        source.status !== "COMPLETED" ||
        source.artifactUri === null
      ) {
        return undefined;
      }
      const drill = await provisionDrillTenant(tx, {
        jobNo: source.jobNo,
        sourceTenantId: tenantId,
      });
      const drillJobId = await withTenantOnTx(tenantId, tx, async () =>
        insertJob(tx, {
          kind: source.kind,
          scopeClasses: source.scopeClasses,
          isDrill: true,
          createdBy: null,
        }),
      );
      await withTenantOnTx(tenantId, tx, async () =>
        stashDrillPlan(tx, drillJobId, {
          drillTenantId: drill.id,
          sourceArtifactUri: source.artifactUri!,
          auto: true,
        }),
      );
      await this.audit.recordPlatform({
        action: "platform.backup.auto_drill_launched",
        entityType: "tenant_backup_jobs",
        entityId: drillJobId,
        after: {
          tenantId,
          sourceJobNo: source.jobNo,
          sourceJobId: source.id,
          drillTenantId: drill.id,
          drillTenantName: drill.name,
          windowDays: AUTO_DRILL_WINDOW_DAYS,
        },
      });
      await enqueueBackupRun(tenantId, drillJobId).catch(() => undefined);
      const job = await platformFindJob(tx, tenantId, drillJobId);
      if (job === undefined) {
        throw new BackupJobNotFoundError(drillJobId);
      }
      return { job, drillTenantId: drill.id, drillTenantName: drill.name };
    });
  }

  /**
   * THE SCHEDULED SWEEP (the queue's worker entry): every ACTIVE
   * tenant, the retention-sweep's own laws verbatim — the entitlement
   * of the batch, never of the tenant: one launch failure NEVER kills
   * the run (the isolation law), the per-tenant UoW re-established per
   * tenant (ADR-0005), and the drill itself rides the SAME worker
   * queue the console's drills ride (the sweep launches; the queue
   * executes; the alerting rides the drill's own outcome — never a
   * second path).
   */
  async runAutoDrillSweep(): Promise<void> {
    for (const tenantId of await listActiveTenantIds()) {
      const launched = await this.launchAutoDrill(tenantId).catch((error: unknown) => {
        // THE ISOLATION LAW: one tenant's launch failure never kills the
        // batch (the standing sweep discipline verbatim).
        log.warn(
          { action: "auto-drill-launch-failed", tenantId, err: error },
          "auto-DR drill launch failed for one tenant — the sweep continues",
        );
        return undefined;
      });
      if (launched !== undefined) {
        log.info(
          {
            action: "auto-drill-launched",
            tenantId,
            jobNo: launched.job.jobNo,
            drillTenantId: launched.drillTenantId,
          },
          "auto-DR verification drill launched",
        );
      }
    }
  }

  // -----------------------------------------------------------------------
  // THE WORKER PATHS (the queue's handlers; the SAME implementations the
  // DB-spec drill drives — the F-7 law: one path, never two).
  // -----------------------------------------------------------------------

  /**
   * THE SNAPSHOT RUN (the worker entry): QUEUED → RUNNING → the export
   * phases → COMPLETED with the artifact digest, or FAILED with the
   * recorded error. The phase timings (exportMs) are the row's own
   * evidence; `duration_ms` is the end-to-end wall.
   */
  async runBackupJob(jobId: string, tenantId: string): Promise<TenantBackupJobRow> {
    let job = await withTenant(tenantId, async (tx) => {
      const row = await findJobById(jobId);
      if (row === undefined) {
        throw new BackupJobNotFoundError(jobId);
      }
      if (row.status !== "QUEUED") {
        throw new BackupJobStateError(row.jobNo, "run", row.status);
      }
      await markRunning(tx, jobId);
      return row;
    });
    if (job.isDrill) {
      return this.runDrillJob(jobId, tenantId);
    }
    const startedAt = Date.now();
    try {
      const scope = scopeClassesOf(
        job.kind === "FULL" ? fullScopeKeys() : closedScopeKeys(job.scopeClasses),
      );
      const exported = await exportSnapshotClasses(tenantId, scope);
      const exportMs = Date.now() - startedAt;
      const assembled = assembleBundle(exported, {
        kind: job.kind,
        scopeClasses: job.kind === "FULL" ? [] : [...job.scopeClasses],
        sourceTenantId: tenantId,
        takenAt: this.now().toISOString(),
      });
      const key = await this.files.writeArtifact(
        tenantId,
        "backup_snapshot",
        `${job.jobNo}.snapshot.json`,
        Buffer.from(assembled.bundleText, "utf8"),
      );
      const durationMs = Date.now() - startedAt;
      job = await withTenant(tenantId, async (tx) => {
        await markCompleted(tx, jobId, {
          artifactUri: artifactUriOf(key),
          artifactBytes: Buffer.byteLength(assembled.bundleText, "utf8"),
          checksumSha256: assembled.artifactSha256,
          rowCount: assembled.rowCount,
          durationMs,
          phaseTimings: { exportMs, totalMs: durationMs },
        });
        return (await findJobById(jobId))!;
      });
      log.info(
        { action: "backup-completed", jobNo: job.jobNo, rows: assembled.rowCount, exportMs },
        "per-tenant snapshot sealed",
      );
      return job;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      log.error({ action: "backup-failed", jobId, err: error }, "per-tenant snapshot failed");
      await withTenant(tenantId, async (tx) => {
        await markFailed(tx, jobId, message);
      }).catch(() => undefined);
      throw error;
    }
  }

  /**
   * THE RECORDED RESTORE DRILL (the worker path; the DB spec drives the
   * same function): restore the source artifact into the drill's own
   * fresh SANDBOX tenant, then RE-EXPORT the target and reconcile —
   * per-class row counts + the canonical digest (byte equality over the
   * tenant-stripped rows) + the money-axis sums. The drift record
   * (drift_row_count + drift_checksum) and the phase timings
   * (restoreMs · verifyMs) land on the drill's own row; a drift is a
   * FAILED drill with the delta recorded (H-19's evidence is exact,
   * never approximate).
   *
   * THE AUTO-DR ALERTING (W-156 — T-04, D-04/D-23): when the drill row
   * is the sweep's own (plan.auto), the outcome ALERTS through the
   * SOURCE tenant's notification center under the 'platform' category —
   * a drift verdict is CRITICAL (the restore path is unproven for the
   * tenant's latest snapshot), any other failed run is WARNING (the
   * drill could not complete — continuity readiness unproven). A
   * passing drill is QUIET (the row is the evidence; alerting on
   * success would be noise — the row's own register is the operator's
   * read). The manual console drill NEVER alerts (the operator reads
   * its outcome live — the alert is the scheduled path's own act).
   */
  async runDrillJob(drillJobId: string, tenantId: string): Promise<TenantBackupJobRow> {
    const drill = await withTenant(tenantId, async (tx) => {
      const row = await findJobById(drillJobId);
      if (row === undefined) {
        throw new BackupJobNotFoundError(drillJobId);
      }
      if (!row.isDrill) {
        throw new BackupJobStateError(row.jobNo, "drill-run", row.status);
      }
      if (row.status !== "QUEUED" && row.status !== "RUNNING") {
        throw new BackupJobStateError(row.jobNo, "drill-run", row.status);
      }
      if (row.status === "QUEUED") {
        await markRunning(tx, drillJobId);
      }
      return row;
    });
    const plan = readDrillPlan(drill);
    const targetTenantId = plan.drillTenantId;
    const startedAt = Date.now();
    try {
      // The artifact bytes — the restore's own source of truth (the SOURCE
      // backup's sealed object, anchored on the drill row's own plan).
      const stored = await this.files.readObject(tenantId, artifactKeyOf(plan.sourceArtifactUri));
      const bundleText = stored.body.toString("utf8");
      const envelope = await withTenant(tenantId, async (tx) =>
        readBundleEnvelope(tx, bundleText),
      );
      if (envelope.format !== SNAPSHOT_FORMAT) {
        throw new BackupBundleFormatError(envelope.format);
      }
      const scope = scopeClassesOf(
        envelope.kind === "FULL" ? fullScopeKeys() : closedScopeKeys(envelope.scopeClasses),
      );
      // ---- Phase RESTORE: the fresh-target probe + the typed inserts
      // with the ID TRANSLATION (fresh uuidv7 per source row, every
      // in-catalog FK edge re-pointing at the translated row — the
      // global-PK law: two tenants can never share an id in one
      // database, so the re-graft is content-verbatim with fresh ids).
      const classArrays = await withTenant(tenantId, async (tx) =>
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
        // The typed projection derived from the LIVE schema (never a
        // hand-maintained column copy that could drift).
        columnsByTable = await loadRestoreColumns(tx, scope);
        // The translation map: a fresh uuidv7 per source row, allocated
        // in the bundle's own id order (uuidv7 preserves allocation
        // order — the verify's canonical order holds by construction).
        for (const entry of scope) {
          const bundle = rowsByKey.get(entry.key);
          if (bundle === undefined) {
            throw new BackupArtifactMissingError(drill.jobNo);
          }
          const ids = await extractBundleRowIds(tx, bundle.rows);
          for (const sourceId of ids) {
            const newId = generateUuidV7();
            idMap.set(sourceId, newId);
            inverseMap.set(newId, sourceId);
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
              `restore class ${entry.key}: inserted ${inserted} rows, bundle carries ${bundle.count}`,
            );
          }
        }
      });
      const restoreMs = Date.now() - restoreStartedAt;
      // ---- Phase VERIFY: the re-export + the INVERSE-TRANSLATED content
      // parity (row counts · the canonical digest byte-for-byte through
      // the inverse map · the money-axis sums).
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
        const normalized = await withTenant(tenantId, async (tx) =>
          normalizeCanonicalRows(
            tx,
            exported.entry,
            columnsByTable.get(exported.entry.table)!,
            exported.canonicalRows.length === 0 ? "[]" : `[${exported.canonicalRows.join(",")}]`,
            inverseMapJson,
          ),
        );
        // THE PER-CLASS CONTENT PROOF: the inverse-translated rows must
        // be byte-identical to the bundle's own canonical rows — the
        // drifted class names land in the drift evidence (never a bare
        // digest mismatch).
        const bundleCanonical = await withTenant(tenantId, async (tx) =>
          extractBundleCanonicalRows(tx, bundle.rows),
        );
        if (
          countDrift !== 0 ||
          normalized.length !== bundleCanonical.length ||
          normalized.some((row, index) => row !== bundleCanonical[index])
        ) {
          driftedClasses.push(exported.entry.key);
        }
        canonicalInput += `${exported.entry.key}\n${exported.count}\n${normalized.join("\n")}\n`;
      }
      const verifyDigest = sha256(canonicalInput);
      const sumsMatch = sumsEqual(envelope.classSums, targetSums);
      const verifyMs = Date.now() - verifyStartedAt;
      const durationMs = Date.now() - startedAt;
      // [dated 2026-12-10 — the W-156 same-session correction, the
      // register-evidence law]: markCompleted REPLACES phase_timings
      // wholesale, and the completion timings as first written dropped
      // the stashed plan's keys — TWO victims of the one root cause,
      // both caught live this session: (1) the completed drill row lost
      // its own sourceArtifactUri anchor (a record that forgot which
      // artifact it verified — the row-is-the-record law); (2) the row
      // lost its `auto` flag, which is BOTH the sweep's 7-day window
      // dedupe key (latestAutoDrill matches phase_timings->>'auto' =
      // 'true' — a completed pass went invisible and the next sweep
      // re-launched inside the cadence) AND the alerting eligibility
      // axis. The completion now carries the plan forward — the anchor
      // + the timings land together, never one overwriting the other.
      const timings = {
        restoreMs,
        verifyMs,
        totalMs: durationMs,
        drillTenantId: targetTenantId,
        sourceArtifactUri: plan.sourceArtifactUri,
        auto: plan.auto,
        sumsParity: sumsMatch,
      };
      if (driftRowCount !== 0 || verifyDigest !== envelope.canonicalSha256) {
        const driftError = new BackupDriftError(
          driftRowCount,
          envelope.canonicalSha256,
          verifyDigest,
          driftedClasses,
        );
        await withTenant(tenantId, async (tx) => {
          await markFailed(tx, drillJobId, driftError.message, {
            driftRowCount,
            driftChecksum: verifyDigest,
          });
        }).catch(() => undefined);
        // THE AUTO-DRIFT ALERT (D-04): the recorded drift verdict alerts
        // the source tenant through the 'platform' category (D-23) —
        // the drift record is the alert's own evidence.
        if (plan.auto) {
          await alertAutoDrill(tenantId, drill.jobNo, {
            kind: "DRIFT",
            driftRowCount,
            expected: envelope.canonicalSha256,
            actual: verifyDigest,
            classes: driftedClasses,
          }).catch(() => undefined);
        }
        throw driftError;
      }
      logDrillRecord(drill.jobNo, {
        drillTenantId: targetTenantId,
        rows: restoredTotal,
        restoreMs,
        verifyMs,
        totalMs: durationMs,
        canonicalSha256: verifyDigest,
        sumsParity: sumsMatch,
      });
      return await withTenant(tenantId, async (tx) => {
        await markCompleted(tx, drillJobId, {
          artifactUri: plan.sourceArtifactUri,
          artifactBytes: stored.body.byteLength,
          checksumSha256: sha256(bundleText),
          rowCount: restoredTotal,
          durationMs,
          phaseTimings: timings,
          driftRowCount,
          driftChecksum: verifyDigest,
        });
        return (await findJobById(drillJobId))!;
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      log.error({ action: "drill-failed", drillJobId, err: error }, "recorded restore drill failed");
      await withTenant(tenantId, async (tx) => {
        await markFailed(tx, drillJobId, message);
      }).catch(() => undefined);
      // THE AUTO-FAILURE ALERT (D-04): a failed AUTO drill that is NOT
      // the drift verdict (that branch alerted above) is the WARNING —
      // the drill could not complete; continuity readiness is unproven.
      if (plan.auto && !(error instanceof BackupDriftError)) {
        await alertAutoDrill(tenantId, drill.jobNo, {
          kind: "FAILED",
          message,
        }).catch(() => undefined);
      }
      throw error;
    }
  }
}

/** The drill's stashed plan (the row's own record — never the queue):
 * the provisioned target tenant + the SOURCE backup's artifact anchor
 * + the AUTO axis (W-156: true on the scheduled verification drill's
 * rows — the alerting eligibility; absent/false on the console's
 * manual drills). */
function readDrillPlan(row: TenantBackupJobRow): {
  drillTenantId: string;
  sourceArtifactUri: string;
  auto: boolean;
} {
  const drillTenantId = row.phaseTimings?.drillTenantId;
  const sourceArtifactUri = row.phaseTimings?.sourceArtifactUri;
  if (typeof drillTenantId !== "string" || drillTenantId.length === 0) {
    throw new BackupJobStateError(row.jobNo, "drill-run", row.status);
  }
  if (typeof sourceArtifactUri !== "string" || sourceArtifactUri.length === 0) {
    throw new BackupJobStateError(row.jobNo, "drill-run", row.status);
  }
  return { drillTenantId, sourceArtifactUri, auto: row.phaseTimings?.auto === true };
}

/**
 * THE AUTO-DRILL ALERTS (W-156 — T-04, D-04 + D-23): the scheduled
 * verification drill's own outcome feeding the notification center —
 * recorded in the SOURCE tenant's scope (the tenant's admins are the
 * audience: their tenant's restore readiness is the fact at stake)
 * under the 'platform' category (migration 0196's first writer, the
 * same-increment law). The once-per-event dedupe key rides the drill's
 * own jobNo (uq_notifications_dedupe — a redelivered queue run never
 * double-alerts). The bilingual body carries the recorded evidence —
 * the drift delta + the digest pair, never an adjective.
 */
async function alertAutoDrill(
  tenantId: string,
  jobNo: string,
  input:
    | {
        kind: "DRIFT";
        driftRowCount: number;
        expected: string;
        actual: string;
        classes: readonly string[];
      }
    | { kind: "FAILED"; message: string },
): Promise<void> {
  const inbox = new InboxService();
  await withTenant(tenantId, async () => {
    if (input.kind === "DRIFT") {
      await inbox.record({
        category: "platform",
        severity: "critical",
        title: {
          en: "Auto-DR verification drill: RESTORE DRIFT DETECTED",
          ar: "تدريب التحقق التلقائي للتعافي: تم رصد انحراف في الاستعادة",
        },
        body: {
          en: `The scheduled restore drill ${jobNo} found drift against the tenant's latest snapshot: ${input.driftRowCount} row(s) delta${input.classes.length > 0 ? ` in ${input.classes.join(", ")}` : ""}; expected canonical digest ${input.expected}, got ${input.actual}. The restore path is unproven until a drill passes — see the backup register and the BCP (docs/operations/BCP.md).`,
          ar: `رصد تدريب الاستعادة المجدول ${jobNo} انحرافًا عن أحدث لقطة للمستأجر: فرق ${input.driftRowCount} صفًا${input.classes.length > 0 ? ` في ${input.classes.join(", ")}` : ""}؛ البصمة الكانونية المتوقعة ${input.expected} والمقاسة ${input.actual}. مسار الاستعادة غير مثبت حتى ينجح تدريب — راجع سجل النسخ الاحتياطي وخطة استمرارية الأعمال (docs/operations/BCP.md).`,
        },
        dedupeKey: `auto-drill-drift-${jobNo}`,
      });
      return;
    }
    await inbox.record({
      category: "platform",
      severity: "warning",
      title: {
        en: "Auto-DR verification drill: FAILED to complete",
        ar: "تدريب التحقق التلقائي للتعافي: فشل في الاكتمال",
      },
      body: {
        en: `The scheduled restore drill ${jobNo} could not complete: ${input.message}. Continuity readiness is unproven until a drill passes — see the backup register and the BCP (docs/operations/BCP.md).`,
        ar: `لم يستطع تدريب الاستعادة المجدول ${jobNo} الاكتمال: ${input.message}. جاهزية الاستمرارية غير مثبتة حتى ينجح تدريب — راجع سجل النسخ الاحتياطي وخطة استمرارية الأعمال (docs/operations/BCP.md).`,
      },
      dedupeKey: `auto-drill-failed-${jobNo}`,
    });
  });
}

/** The money-axis sums compared verbatim as wire text (both sides the
 * bundle's own render — byte equality, never a float compare). */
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

/** The drill record's console line (the evidence log's own shape). */
function logDrillRecord(
  jobNo: string,
  record: {
    drillTenantId: string;
    rows: number;
    restoreMs: number;
    verifyMs: number;
    totalMs: number;
    canonicalSha256: string;
    sumsParity: boolean;
  },
): void {
  log.info(
    { action: "drill-record", jobNo, ...record },
    "RESTORE DRILL RECORD — restore/verify timings end-to-end with row/sum parity",
  );
}

/** The pg-boss enqueue (best-effort — the row is the source of truth;
 * a degraded enqueue surfaces on the console as a QUEUED row a worker
 * sweep or operator retry picks up). */
async function enqueueBackupRun(tenantId: string, jobId: string): Promise<void> {
  const boss = getBoss();
  await boss
    .createQueue(PLATFORM_BACKUP_RUN_QUEUE)
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      if (!/exist/i.test(message)) {
        throw error;
      }
    });
  await boss.send(PLATFORM_BACKUP_RUN_QUEUE, { tenantId, jobId } satisfies BackupRunPayload);
}
