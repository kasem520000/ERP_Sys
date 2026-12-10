import { DomainError } from "@erp/domain-core";

/**
 * PHASE-059 (W-155 — T-03, CR-29/TB-32): the export bundle plane's TYPED
 * refusals (the domain-errors convention — every failure is a named,
 * readable error, never a bare 500).
 */

/** A bundle class is not part of the documented export catalog. */
export class ExportClassUnknownError extends DomainError {
  constructor(key: string) {
    super(
      "platform_ops/export-class-unknown",
      `bundle class '${key}' is not part of the documented export catalog`,
    );
  }
}

/**
 * The bundle cannot reconstruct a fresh tenant — the CSV-only kind
 * carries no machine rows (the human alternates are the spreadsheet
 * contract; the reconstruction is the JSON rows' own act, the
 * DATA_EXPORT_SCHEMA.md §drill letter).
 */
export class ExportNotReconstructibleError extends DomainError {
  constructor(reason: string) {
    super(
      "platform_ops/export-not-reconstructible",
      `the export bundle cannot reconstruct a tenant: ${reason}`,
    );
  }
}
