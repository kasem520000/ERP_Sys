import { DomainError } from "@erp/domain-core";

/**
 * PHASE-059 (W-154 — T-02, CR-29/H-19): the backup/restore plane's
 * TYPED refusals (the domain-errors convention — every failure is a
 * named, readable error, never a bare 500; the console renders the
 * message, the DB spec asserts the type).
 */

/** A scope class is not part of the documented snapshot catalog. */
export class BackupClassUnknownError extends DomainError {
  constructor(key: string) {
    super(
      "platform_ops/backup-class-unknown",
      `scope class '${key}' is not part of the documented snapshot catalog`,
    );
  }
}

/**
 * An entity-scoped selection is not dependency-closed: restoring it
 * would break the composite FK anchors (the closure law — named
 * edges, never a mid-restore surprise).
 */
export class BackupScopeNotClosedError extends DomainError {
  constructor(missing: readonly string[]) {
    super(
      "platform_ops/backup-scope-not-closed",
      `the entity-scoped selection is missing its dependency-closing classes: ${missing.join(", ")}`,
    );
  }
}

/** The snapshot job is not in the state the act requires. */
export class BackupJobStateError extends DomainError {
  constructor(jobNo: string, act: string, status: string) {
    super(
      "platform_ops/backup-job-state",
      `backup job ${jobNo} is ${status} — ${act} requires a different state`,
    );
  }
}

/** The backup job does not exist (or is invisible in the caller's scope). */
export class BackupJobNotFoundError extends DomainError {
  constructor(jobId: string) {
    super("platform_ops/backup-job-not-found", `backup job ${jobId} does not exist`);
  }
}

/** The restore target is not fresh — a restore NEVER grafts onto live
 * data (the two-plane honesty: the drill provisions its own tenant;
 * a directed restore requires a catalog-clean target). */
export class BackupTargetNotFreshError extends DomainError {
  constructor(tenantName: string, occupied: readonly { key: string; count: number }[]) {
    super(
      "platform_ops/backup-target-not-fresh",
      `restore target '${tenantName}' already holds catalog data ` +
        `(${occupied.map((row) => `${row.key}=${row.count}`).join(", ")}) — a restore requires a fresh target`,
    );
  }
}

/** The artifact is missing or unreadable — the job row is evidence but
 * the bytes must exist for a restorable claim (byte-verifiable, never
 * a configuration claim). */
export class BackupArtifactMissingError extends DomainError {
  constructor(jobNo: string) {
    super(
      "platform_ops/backup-artifact-missing",
      `backup job ${jobNo} has no readable artifact — a restore claim requires the bytes`,
    );
  }
}

/** The bundle is not the format the restore path pins on. */
export class BackupBundleFormatError extends DomainError {
  constructor(format: string) {
    super(
      "platform_ops/backup-bundle-format",
      `bundle format '${format}' is not supported by this restore path (expected 'erp.snapshot/1')`,
    );
  }
}

/** The drift reconciliation detected a mismatch — the recorded drill
 * surfaces the delta (rows · digests · the drifted classes) instead of
 * claiming success. */
export class BackupDriftError extends DomainError {
  constructor(
    driftRowCount: number,
    sourceChecksum: string,
    targetChecksum: string,
    driftedClasses: readonly string[] = [],
  ) {
    super(
      "platform_ops/backup-drift",
      `restore drift detected: row delta ${driftRowCount}, source canonical ${sourceChecksum}, ` +
        `target canonical ${targetChecksum}` +
        (driftedClasses.length > 0 ? `, drifted classes: ${driftedClasses.join(", ")}` : ""),
    );
  }
}

/** The source tenant does not exist (or is not visible on the
 * platform plane). */
export class BackupTenantNotFoundError extends DomainError {
  constructor(tenantId: string) {
    super(
      "platform_ops/backup-tenant-not-found",
      `tenant ${tenantId} does not exist`,
    );
  }
}
