import { DomainError } from "@erp/domain-core";

/**
 * PHASE-059 (W-167 — T-15, CR-29/PL-17/TB-33, dated 2026-12-11): THE
 * ARCHIVAL ERROR FAMILY (D-18's own letter: «archival_jobs per entity
 * class after N years (the policy register: entity class + retention
 * years), the cold-storage export path, and the documented
 * restore-from-archive runbook path») — the typed refusals of the
 * policy seam + the job ladder's own floors.
 *
 * THE CLASS-CATALOG MEMBERSHIP (0194's own §2 comment, carried
 * verbatim): the entity class is validated against THE DOCUMENTED
 * EXPORT CATALOG (the snapshot catalog — DATA_EXPORT_SCHEMA.md §2);
 * an undocumented class is refused typed BEFORE any row lands, the
 * refusal naming the catalog. THE ARCHIVAL LAW is honored by
 * construction — the cold archive is an ADDITIONAL copy (the service
 * NEVER deletes; the INV-042 discipline carried; the classes the 058
 * retention substrate pins to ANONYMIZE stay the retention job's own).
 */

/** The class-catalog membership refusal (the documented catalog named
 * in the message — the operator's own list to pick from). */
export class ArchivalClassInvalidError extends DomainError {
  constructor(entityClass: string, catalog: readonly string[]) {
    super(
      "platform/archival-class-invalid",
      `entity class '${entityClass}' is not in the documented export catalog [${catalog.join(", ")}]`,
      { entityClass, catalog },
    );
  }
}

/** The retention-years floor (0194's own CHECK: years >= 1 — refused
 * typed at the service seam, never a DB bounce). */
export class ArchivalYearsInvalidError extends DomainError {
  constructor(years: number) {
    super(
      "platform/archival-years-invalid",
      `retention years must be an integer >= 1 (got ${years})`,
    );
  }
}

/** The register's not-found (A7 parity). */
export class ArchivalJobNotFoundError extends DomainError {
  constructor(jobId: string) {
    super("platform/archival-job-not-found", `no archival job ${jobId}`);
  }
}

/** The operated tenant's not-found (the create/list acts' own floor —
 * the backup tenant-not-found class, never a job-shaped confusion). */
export class ArchivalTenantNotFoundError extends DomainError {
  constructor(tenantId: string) {
    super("platform/archival-tenant-not-found", `no tenant ${tenantId}`);
  }
}

/** The ladder's state refusal (the 0194 status floor — QUEUED →
 * RUNNING → COMPLETED | FAILED | CANCELLED; an act on a terminal row
 * refuses typed naming the state, never an implicit overwrite). */
export class ArchivalJobStateError extends DomainError {
  constructor(jobNo: string, act: string, status: string) {
    super(
      "platform/archival-job-state",
      `archival job ${jobNo} cannot '${act}' in status ${status}`,
      { jobNo, act, status },
    );
  }
}

/** The restore-note act's floor (the evidence note is required text —
 * never an empty claim on the restore path). */
export class ArchivalRestoreNoteInvalidError extends DomainError {
  constructor(reason: string) {
    super("platform/archival-restore-note-invalid", reason);
  }
}

/** The artifact's byte-verification refusal (the restore note is only
 * recorded against a VERIFIED artifact — the checksum mismatch
 * refuses typed; never a restore claim on unreadable/corrupt bytes). */
export class ArchivalArtifactChecksumError extends DomainError {
  constructor(jobNo: string) {
    super(
      "platform/archival-artifact-checksum",
      `the cold artifact of archival job ${jobNo} failed its checksum verification`,
      { jobNo },
    );
  }
}
