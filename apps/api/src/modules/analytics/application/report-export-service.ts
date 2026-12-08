/**
 * PHASE-057 (W-126 — T-11, CR-27; PP-26 of the phase doc): the report
 * export service — the builder report's own artifact export (CSV/XLSX
 * via the reporting module's existing renderers; PDF via the
 * `@erp/ui/print` + Chromium pipeline — the plan's own letter, the
 * W-120 scheduled-artifact pipeline verbatim: "the artifact a scheduled
 * delivery emails IS the artifact a user exports by hand").
 *
 * THE LAWS:
 *
 * 1. THE RE-RUN LAW (the DATA-SLOT law): the export runs through the
 *    SAME `BuilderService.runDefinition` the builder board rides — the
 *    run ledger row (report_key = builder:{id}) + the whitelisted
 *    assembly + the OA-06 budget; the export NEVER re-implements
 *    execution.
 * 2. THE PURE PROJECTION (the W-120 adapter law): the builder result maps
 *    onto the reporting render envelope value-for-value — no
 *    recomputation, no fabricated totals (the envelope records their
 *    emptiness honestly).
 * 3. THE ARTIFACT HONESTY: the stored object's sha256 + bytes + the
 *    signed download URL ride the response verbatim — the artifact is
 *    evidence, the same files-store seam the scheduled delivery rides.
 */

import { createHash } from "node:crypto";

import { DomainError } from "@erp/domain-core";
import { z } from "zod";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import { FilesService } from "../../files/api/files";
import type { BuilderService } from "./builder-service";
import {
  builderResultToEnvelope,
  renderScheduleArtifact,
  SCHEDULE_ARTIFACT_CONTENT_TYPES,
  type ScheduleArtifactFormat,
} from "./schedule-artifact";

export const EXPORT_FORMATS = ["csv", "xlsx", "pdf"] as const;
export type ExportFormat = ScheduleArtifactFormat;

export const exportFormatSchema = z.enum(EXPORT_FORMATS);

export class ExportFormatInvalidError extends DomainError {
  constructor(format: string) {
    super(
      "analytics/export-format-invalid",
      `The export format '${format}' is not one of csv | xlsx | pdf.`,
      { format },
    );
  }
}

export interface ExportResult {
  readonly format: ExportFormat;
  readonly runId: string;
  readonly sha256: string;
  readonly bytes: number;
  readonly key: string;
  readonly url: string;
}

export class ReportExportService {
  constructor(
    private readonly builder: BuilderService,
    private readonly files: FilesService,
  ) {}

  /**
   * THE EXPORT: run the definition (optionally with structured parameter
   * overrides) → render the artifact → write it through the files store →
   * the signed download URL. The artifact IS the W-120 artifact (the same
   * adapter + the same renderers — never a parallel render path).
   */
  async exportDefinition(input: {
    definitionId: string;
    format: string;
    filters?: ReadonlyArray<{
      filterId: string;
      operator: string;
      values: ReadonlyArray<string | number | boolean | null>;
    }>;
    limit?: number;
    locale: "ar" | "en";
    requestedBy: string | null;
  }): Promise<ExportResult> {
    if (!EXPORT_FORMATS.includes(input.format as ExportFormat)) {
      throw new ExportFormatInvalidError(input.format);
    }
    const format = input.format as ExportFormat;
    const tenantId = requireTenantContext().tenantId;
    // THE RUN (the same executor the builder board rides — the run ledger
    // row + the whitelisted assembly + the OA-06 budget).
    const run = await this.builder.runDefinition(input.definitionId, {
      filters: input.filters as never,
      limit: input.limit,
      requestedBy: input.requestedBy,
    });
    // THE ARTIFACT (the W-120 pipeline verbatim — the pure projection + the
    // reporting module's own renderers).
    const envelope = builderResultToEnvelope({
      result: run.result,
      reportKey: `builder:${input.definitionId}`,
      runId: run.runId,
      locale: input.locale,
      computedAt: new Date().toISOString(),
    });
    const buffer = await renderScheduleArtifact(envelope, format);
    const sha256 = createHash("sha256").update(buffer).digest("hex");
    // The files store's own filename floor: [A-Za-z0-9._-] only — the
    // definition's plain id (never the builder:{id} key with its colon).
    const filename = `export-${input.definitionId}-${run.runId}.${format}`;
    const { key } = await this.files.writeObject(
      tenantId,
      filename,
      buffer,
      SCHEDULE_ARTIFACT_CONTENT_TYPES[format],
    );
    const url = await this.files.issueDownloadUrl(tenantId, key);
    return {
      format,
      runId: run.runId,
      sha256,
      bytes: buffer.byteLength,
      key,
      url,
    };
  }
}
