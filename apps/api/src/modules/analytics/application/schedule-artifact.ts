/**
 * PHASE-057 (W-120 — T-05, CR-27; D-06 of the master plan): the scheduled
 * delivery's artifact render — the builder result adapted onto the
 * reporting module's OWN render envelope so the scheduled artifact IS the
 * artifact a user exports by hand (CSV/XLSX via the existing renderers,
 * PDF via the `@erp/ui/print` + Chromium pipeline — the plan's own letter:
 * "CSV/XLSX via the existing renderers; PDF via the `@erp/ui/print` +
 * Chromium pipeline"). The adapter is pure projection: no recomputation,
 * no fabricated totals or assertions (the builder result carries none —
 * the envelope records their emptiness honestly).
 */

import type { ReportResult, ReportColumn, ReportRow } from "../../reporting/application/contract";
import { renderCsv } from "../../reporting/application/export/csv";
import { renderXlsx } from "../../reporting/application/export/xlsx";
import { renderReportPdf } from "../../reporting/application/export/pdf-print";
import type { DatasetQueryResult } from "./dataset-executor";

export type ScheduleArtifactFormat = "csv" | "xlsx" | "pdf";

export const SCHEDULE_ARTIFACT_CONTENT_TYPES: Readonly<
  Record<ScheduleArtifactFormat, string>
> = Object.freeze({
  csv: "text/csv",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
});

/**
 * The builder result → the reporting render envelope (the pure projection
 * the renderers consume): the whitelisted columns' bilingual labels carry
 * over verbatim, the rows map value-for-value, the totals and assertions
 * arrays are EMPTY (the builder result carries none — rendered honestly,
 * never fabricated), and the freshness stamp is the run's own computedAt.
 */
export function builderResultToEnvelope(input: {
  result: DatasetQueryResult;
  reportKey: string;
  runId: string;
  locale: "ar" | "en";
  computedAt: string;
}): ReportResult {
  const columns: ReportColumn[] = input.result.columns.map((column) => ({
    id: column.id,
    label: column.label,
    // The registry declares each measure's dataType; the numeric typing
    // rides it (the typed-column render discipline — the registry's own
    // numeric/integer grain), everything else is text-shaped for the
    // artifact.
    type:
      column.kind === "measure" && (column.dataType === "numeric" || column.dataType === "integer")
        ? "qty"
        : "text",
    numeric: column.kind === "measure",
  }));
  const rows: ReportRow[] = input.result.rows.map((row, index) => ({
    key: `${input.runId}:${index}`,
    values: Object.fromEntries(
      columns.map((column) => [column.id, row[column.id] ?? null]),
    ) as Record<string, string | number | null>,
  }));
  return {
    reportId: input.reportKey,
    contractVersion: 1,
    runId: input.runId,
    paramsEcho: {},
    columns,
    groups: [],
    rows,
    totals: [],
    assertions: [],
    freshness: { computedAt: input.computedAt, asOf: null, cacheState: "fresh" },
    formatting: { baseCurrency: "SAR", numerals: "western", locale: input.locale },
  };
}

/** Render the scheduled artifact through the reporting module's renderers. */
export async function renderScheduleArtifact(
  envelope: ReportResult,
  format: ScheduleArtifactFormat,
): Promise<Buffer> {
  if (format === "csv") {
    return renderCsv(envelope);
  }
  if (format === "xlsx") {
    return renderXlsx(envelope);
  }
  return renderReportPdf(envelope, "a4-report");
}
