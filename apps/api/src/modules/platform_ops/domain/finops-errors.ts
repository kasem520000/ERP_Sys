import { DomainError } from "@erp/domain-core";

/**
 * PHASE-059 (W-167 — T-15, CR-29/PL-12, dated 2026-12-11): THE FINOPS
 * ERROR FAMILY (D-17's own letter: the cloud-billing ingestion over the
 * documented CSV shape + the allocation views) — the typed refusals of
 * the ingestion seam (never a mid-import surprise) + the console's own
 * floors.
 *
 * The ingestion is APPEND-ONLY EVIDENCE (0194's own grants discipline:
 * INSERT + SELECT only — a cost line is never edited, corrections arrive
 * as new lines), so every refusal is a VALIDATION-time act: the CSV
 * shape, the period shape, the money floor, the currency shape, the
 * tenant axis, the source label — each refused typed BEFORE any row
 * lands, and the refusal names the line number (the operator fixes the
 * export, never the register).
 */

/** The ingestion CSV's shape refusal (the documented header contract —
 * docs/operations/FINOPS.md §2). */
export class FinopsCsvShapeError extends DomainError {
  constructor(reason: string) {
    super("platform/finops-csv-shape", reason);
  }
}

/** One CSV line's validation refusal (the line number + the reason —
 * the operator's own evidence trail; NO partial ingest: the refusal
 * precedes every INSERT, the register never lands a half-import). */
export class FinopsLineInvalidError extends DomainError {
  constructor(lineNo: number, reason: string) {
    super(
      "platform/finops-line-invalid",
      `line ${lineNo}: ${reason}`,
      { lineNo, reason },
    );
  }
}

/** The source label's floor (0194's own CHECK: 1..40 chars — refused
 * typed at the service seam, never a DB CHECK bounce). */
export class FinopsSourceInvalidError extends DomainError {
  constructor(source: string) {
    super(
      "platform/finops-source-invalid",
      `source label must be 1..40 chars (got '${source}')`,
    );
  }
}

/** The allocation board's period shape (YYYY-MM — the register's own
 * billing_period CHECK shape, refused at the read seam). */
export class FinopsPeriodInvalidError extends DomainError {
  constructor(period: string) {
    super(
      "platform/finops-period-invalid",
      `billing period must be YYYY-MM (got '${period}')`,
    );
  }
}

/** The register read's honest not-found (never a fabricated row). */
export class FinopsRecordNotFoundError extends DomainError {
  constructor(id: string) {
    super("platform/finops-record-not-found", `no finops cost record ${id}`);
  }
}
