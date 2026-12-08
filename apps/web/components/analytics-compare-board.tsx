"use client";

/**
 * PHASE-057 (W-125 — T-10, CR-27; D-13/D-14 of the master plan) — the
 * comparison board (the 054/055/056 board conventions — the DATA-SLOT
 * law): the SAME saved report re-run TWICE side by side — two periods,
 * two same-tenant companies/branches, or a named WHAT-IF scenario —
 * over the SAME builder executor (every side rides the same
 * runDefinition the builder board rides; the board NEVER re-implements
 * execution).
 *
 * THE LAWS AT THE BOARD:
 *
 * - THE RAW-SQL BAN (the acceptance #1 law's own face): the sides emit
 *   ONLY structured filter picks (date windows or a branch id) — there
 *   is no field that accepts SQL text.
 * - THE VERBATIM RENDER: the sides' rows render exactly as the wire
 *   carried them (the d_/m_ alias law); the variance cells' values
 *   render VERBATIM and the two variances render the SERVER's own
 *   decimal-safe strings — zero client-side recomputation.
 * - THE HONEST NULLS (PP-25): a value missing on a side renders the
 *   honest dash — never a fabricated zero; the tint follows the SIGN,
 *   never a judgment about the measure's direction.
 * - THE CROSS-COMPANY HONESTY (R-14/PP-24): the company mode compares
 *   SAME-TENANT branches (companies) — the honest hint renders; never
 *   cross-tenant, the consolidation path untouched.
 * - THE WHAT-IF (D-14): the alternate side carries the NAMED parameter
 *   override set — the scenario's label rides the run verbatim.
 * - THE BENCHMARK PLACEHOLDER (D-14): the benchmark panel ships
 *   PLACEHOLDER-marked inputs — no fabricated data (external feeds are a
 *   later owner decision).
 * - THE ANNOTATIONS (PP-23): the notes pin to the comparison sides'
 *   rows — the dialog posts the typed shape, the list renders the
 *   register's own entries verbatim.
 */
import { useEffect, useState } from "react";
import type { JSX } from "react";

import {
  Button,
  DataTable,
  Dialog,
  Input,
  Select,
  useToast,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  ComparisonAnnotationView,
  ComparisonRunView,
  ReportDefinitionView,
} from "../lib/api-types";
import { cellKey } from "../lib/analytics";
import { bffFetch } from "../lib/client-api";
import { formatDateTime } from "../lib/messages";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

type CompareMode = "PERIOD" | "COMPANY";

interface BranchOption {
  id: string;
  name: string;
}

export function AnalyticsCompareBoard({
  locale,
  reports,
  branches,
  loadError,
}: {
  locale: Locale;
  reports: readonly ReportDefinitionView[];
  /** The best-effort tenancy branches read (the company mode's own axis —
   * the empty fallback renders the honest hint, the period mode always
   * available). */
  branches: readonly BranchOption[];
  loadError: string | null;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();

  const [notice, setNotice] = useState<string | null>(loadError);
  const [definitionId, setDefinitionId] = useState(reports[0]?.id ?? "");
  const [mode, setMode] = useState<CompareMode>("PERIOD");

  // -- the sides' own state ------------------------------------------------
  const [baselineLabel, setBaselineLabel] = useState("");
  const [alternateLabel, setAlternateLabel] = useState("");
  const [baselineFrom, setBaselineFrom] = useState("");
  const [baselineTo, setBaselineTo] = useState("");
  const [alternateFrom, setAlternateFrom] = useState("");
  const [alternateTo, setAlternateTo] = useState("");
  const [baselineBranch, setBaselineBranch] = useState("");
  const [alternateBranch, setAlternateBranch] = useState("");

  // -- the run + the annotations -------------------------------------------
  const [run, setRun] = useState<ComparisonRunView | null>(null);
  const [running, setRunning] = useState(false);
  const [annotations, setAnnotations] = useState<readonly ComparisonAnnotationView[]>([]);
  const [annotating, setAnnotating] = useState<ComparisonRunView["variance"][number] | null>(null);
  const [annotationSide, setAnnotationSide] = useState<"BASELINE" | "ALTERNATE">("BASELINE");
  const [annotationNote, setAnnotationNote] = useState("");
  const [removing, setRemoving] = useState<ComparisonAnnotationView | null>(null);

  // The selected definition's own picks (the variance table's shape gate).
  const definition = reports.find((row) => row.id === definitionId);

  useEffect(() => {
    // The label inputs re-default when the picked report changes (the
    // user's own edits stay until the pick moves — never under their
    // feet mid-edit).
    setBaselineLabel("");
    setAlternateLabel("");
  }, [definitionId]);

  function localizedCompareError(code: string, fallback: string): string {
    if (code === "analytics/unknown-filter") return d.analyticsCompareErrUnknownFilter;
    if (code === "analytics/unknown-dimension") return d.analyticsCompareErrUnknownFilter;
    if (code === "analytics/unknown-measure") return d.analyticsCompareErrUnknownFilter;
    if (code === "analytics/budget-exceeded") return d.analyticsCompareErrBudget;
    if (code === "analytics/definition-not-found") return d.analyticsCompareErrDefinition;
    return fallback;
  }

  /** The sides' structured filter picks ONLY (the raw-SQL ban at the UI —
   * date windows in the PERIOD mode, the branch id in the COMPANY mode). */
  function sideFilters(side: "baseline" | "alternate"):
    | Array<{ filterId: string; operator: string; values: string[] }>
    | undefined {
    if (mode === "PERIOD") {
      const from = side === "baseline" ? baselineFrom : alternateFrom;
      const to = side === "baseline" ? baselineTo : alternateTo;
      const filters: Array<{ filterId: string; operator: string; values: string[] }> = [];
      if (from !== "") filters.push({ filterId: "date_from", operator: "gte", values: [from] });
      if (to !== "") filters.push({ filterId: "date_to", operator: "lte", values: [to] });
      return filters.length > 0 ? filters : undefined;
    }
    const branch = side === "baseline" ? baselineBranch : alternateBranch;
    return branch !== ""
      ? [{ filterId: "branch", operator: "eq", values: [branch] }]
      : undefined;
  }

  function sideReady(): boolean {
    if (definitionId === "") return false;
    if (mode === "PERIOD") {
      return baselineFrom !== "" && alternateFrom !== "";
    }
    return baselineBranch !== "" && alternateBranch !== "";
  }

  async function loadAnnotations(id: string): Promise<void> {
    const result = await bffFetch<{ annotations: readonly ComparisonAnnotationView[] }>(
      `analytics/comparisons/${id}/annotations`,
    );
    if (result.ok) {
      setAnnotations(result.data.annotations);
    }
  }

  async function runComparison(): Promise<void> {
    setRunning(true);
    try {
      const result = await bffFetch<ComparisonRunView>("analytics/comparisons/run", {
        method: "POST",
        body: JSON.stringify({
          definitionId,
          baseline: {
            label:
              baselineLabel !== ""
                ? baselineLabel
                : mode === "PERIOD"
                  ? `${d.analyticsCompareDateFrom} ${baselineFrom}`
                  : branches.find((b) => b.id === baselineBranch)?.name ?? baselineBranch,
            filters: sideFilters("baseline"),
          },
          alternate: {
            label:
              alternateLabel !== ""
                ? alternateLabel
                : mode === "PERIOD"
                  ? `${d.analyticsCompareDateFrom} ${alternateFrom}`
                  : branches.find((b) => b.id === alternateBranch)?.name ?? alternateBranch,
            filters: sideFilters("alternate"),
          },
        }),
      });
      if (result.ok) {
        setRun(result.data);
        setNotice(null);
        await loadAnnotations(definitionId);
      } else {
        setNotice(
          localizedCompareError(
            result.error.code,
            result.error.message ?? String(result.error.code),
          ),
        );
      }
    } finally {
      setRunning(false);
    }
  }

  async function pinAnnotation(): Promise<void> {
    if (annotating === null || definitionId === "") return;
    const result = await bffFetch<ComparisonAnnotationView>(
      `analytics/comparisons/${definitionId}/annotations`,
      {
        method: "POST",
        body: JSON.stringify({
          side: annotationSide,
          rowKey: annotating.rowKey,
          note: annotationNote,
        }),
      },
    );
    if (result.ok) {
      setAnnotations((current) => [result.data, ...current]);
      setAnnotating(null);
      setAnnotationNote("");
      toast({ tone: "success", title: d.analyticsCompareAnnotationToast });
    } else {
      setNotice(
        localizedCompareError(
          result.error.code,
          result.error.message ?? String(result.error.code),
        ),
      );
    }
  }

  async function removeAnnotation(): Promise<void> {
    if (removing === null) return;
    const result = await bffFetch<unknown>(
      `analytics/comparisons/${definitionId}/annotations/${removing.id}`,
      { method: "DELETE" },
    );
    if (result.ok) {
      setAnnotations((current) => current.filter((row) => row.id !== removing.id));
      setRemoving(null);
      toast({ tone: "success", title: d.analyticsCompareAnnotationRemovedToast });
    } else {
      setNotice(result.error.message ?? String(result.error.code));
    }
  }

  /** The variance tint follows the SIGN (PP-25's highlighting) — never a
   * judgment about the measure's direction. */
  function varianceClass(value: string | null): string {
    if (value === null) return "text-muted-foreground";
    return value.startsWith("-") ? "text-red-700 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400";
  }

  function renderSideValue(
    value: string | number | boolean | null,
  ): string {
    if (value === null) return d.analyticsCompareMissingValue;
    return String(value);
  }

  // -- the variance table's own columns -------------------------------------
  const measureIds = run?.measureIds ?? definition?.picks.measureIds ?? [];
  const varianceColumns = [
    {
      id: "rowKey",
      header: { ar: d.analyticsCompareColRowKey, en: d.analyticsCompareColRowKey },
      accessor: (row: ComparisonRunView["variance"][number]) => row.rowKey,
      render: (row: ComparisonRunView["variance"][number]) => (
        <span dir="ltr" className="font-mono text-xs">{row.rowKey}</span>
      ),
    },
    ...measureIds.flatMap((measureId) => [
      {
        id: `${measureId}-baseline`,
        header: {
          ar: `${d.analyticsCompareColBaseline}`,
          en: `${d.analyticsCompareColBaseline}`,
        },
        accessor: (row: ComparisonRunView["variance"][number]) =>
          renderSideValue(row.cells[measureId]?.baselineValue ?? null),
        render: (row: ComparisonRunView["variance"][number]) => (
          <span dir="ltr" className="font-mono text-xs">
            {renderSideValue(row.cells[measureId]?.baselineValue ?? null)}
          </span>
        ),
      },
      {
        id: `${measureId}-alternate`,
        header: { ar: d.analyticsCompareColAlternate, en: d.analyticsCompareColAlternate },
        accessor: (row: ComparisonRunView["variance"][number]) =>
          renderSideValue(row.cells[measureId]?.alternateValue ?? null),
        render: (row: ComparisonRunView["variance"][number]) => (
          <span dir="ltr" className="font-mono text-xs">
            {renderSideValue(row.cells[measureId]?.alternateValue ?? null)}
          </span>
        ),
      },
      {
        id: `${measureId}-abs`,
        header: { ar: d.analyticsCompareColAbs, en: d.analyticsCompareColAbs },
        accessor: (row: ComparisonRunView["variance"][number]) =>
          row.cells[measureId]?.absVariance ?? d.analyticsCompareMissingValue,
        render: (row: ComparisonRunView["variance"][number]) => (
          <span
            dir="ltr"
            className={`font-mono text-xs ${varianceClass(row.cells[measureId]?.absVariance ?? null)}`}
          >
            {row.cells[measureId]?.absVariance ?? d.analyticsCompareMissingValue}
          </span>
        ),
      },
      {
        id: `${measureId}-pct`,
        header: { ar: d.analyticsCompareColPct, en: d.analyticsCompareColPct },
        accessor: (row: ComparisonRunView["variance"][number]) =>
          row.cells[measureId]?.pctVariance
            ? `${row.cells[measureId]!.pctVariance}%`
            : d.analyticsCompareMissingValue,
        render: (row: ComparisonRunView["variance"][number]) => {
          const pct = row.cells[measureId]?.pctVariance ?? null;
          return (
            <span
              dir="ltr"
              className={`font-mono text-xs ${varianceClass(pct)}`}
            >
              {pct === null ? d.analyticsCompareMissingValue : `${pct}%`}
            </span>
          );
        },
      },
    ]),
  ];

  return (
    <div className="space-y-6">
      {notice !== null && <ErrorNotice>{notice}</ErrorNotice>}

      {/* -- the setup (the structured picks ONLY — never SQL) ------------- */}
      <Card title={d.analyticsCompareTitle} description={d.analyticsCompareSubtitle}>
        <div className="grid gap-4 md:grid-cols-2">
          <Select
            label={d.analyticsCompareReportLabel}
            value={definitionId}
            onValueChange={setDefinitionId}
            options={reports.map((row) => ({
              value: row.id,
              label: locale === "ar" && row.nameAr !== null ? row.nameAr : row.name,
            }))}
          />
          <Select
            label={d.analyticsCompareModeLabel}
            value={mode}
            onValueChange={(value) => setMode(value as CompareMode)}
            options={[
              { value: "PERIOD", label: d.analyticsCompareModePeriod },
              { value: "COMPANY", label: d.analyticsCompareModeCompany },
            ]}
          />
        </div>

        {reports.length === 0 && (
          <p className="text-muted-foreground mt-4 text-sm">{d.analyticsCompareReportEmpty}</p>
        )}

        {mode === "COMPANY" && (
          <p className="text-muted-foreground mt-4 text-xs">{d.analyticsCompareCompanyHint}</p>
        )}
        {mode === "COMPANY" && branches.length === 0 && (
          <p className="text-muted-foreground mt-2 text-xs">{d.analyticsCompareBranchEmpty}</p>
        )}

        {definitionId !== "" && (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {/* -- side A: the baseline ------------------------------------ */}
            <div className="space-y-2 rounded-lg border p-4">
              <p className="text-sm font-medium">{d.analyticsCompareSideBaseline}</p>
              <Input
                label={d.analyticsCompareLabelBaseline}
                value={baselineLabel}
                onValueChange={setBaselineLabel}
                bidiIsolate
              />
              {mode === "PERIOD" ? (
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1 text-sm">
                    <span>{d.analyticsCompareDateFrom}</span>
                    <input
                      type="date"
                      value={baselineFrom}
                      onChange={(event) => setBaselineFrom(event.target.value)}
                      className="rounded-md border border-input bg-background px-3 py-2"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-sm">
                    <span>{d.analyticsCompareDateTo}</span>
                    <input
                      type="date"
                      value={baselineTo}
                      onChange={(event) => setBaselineTo(event.target.value)}
                      className="rounded-md border border-input bg-background px-3 py-2"
                    />
                  </label>
                </div>
              ) : (
                <Select
                  label={d.analyticsCompareBranch}
                  value={baselineBranch}
                  onValueChange={setBaselineBranch}
                  options={branches.map((branch) => ({
                    value: branch.id,
                    label: branch.name,
                  }))}
                />
              )}
            </div>

            {/* -- side B: the alternate (the what-if carrier) -------------- */}
            <div className="space-y-2 rounded-lg border p-4">
              <p className="text-sm font-medium">{d.analyticsCompareSideAlternate}</p>
              <Input
                label={d.analyticsCompareLabelAlternate}
                value={alternateLabel}
                onValueChange={setAlternateLabel}
                bidiIsolate
              />
              <p className="text-muted-foreground text-xs">{d.analyticsCompareLabelHint}</p>
              {mode === "PERIOD" ? (
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1 text-sm">
                    <span>{d.analyticsCompareDateFrom}</span>
                    <input
                      type="date"
                      value={alternateFrom}
                      onChange={(event) => setAlternateFrom(event.target.value)}
                      className="rounded-md border border-input bg-background px-3 py-2"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-sm">
                    <span>{d.analyticsCompareDateTo}</span>
                    <input
                      type="date"
                      value={alternateTo}
                      onChange={(event) => setAlternateTo(event.target.value)}
                      className="rounded-md border border-input bg-background px-3 py-2"
                    />
                  </label>
                </div>
              ) : (
                <Select
                  label={d.analyticsCompareBranch}
                  value={alternateBranch}
                  onValueChange={setAlternateBranch}
                  options={branches.map((branch) => ({
                    value: branch.id,
                    label: branch.name,
                  }))}
                />
              )}
            </div>
          </div>
        )}

        <div className="mt-4">
          <Button onClick={() => void runComparison()} disabled={running || !sideReady()}>
            {running ? d.analyticsCompareRunning : d.analyticsCompareRunButton}
          </Button>
        </div>
      </Card>

      {/* -- THE VARIANCE TABLE (the server's own strings VERBATIM) -------- */}
      <Card title={d.analyticsCompareResultTitle} description={d.analyticsCompareResultSubtitle}>
        <DataTable
          columns={varianceColumns}
          rows={run !== null ? [...run.variance] : []}
          rowKey={(row) => row.rowKey}
          rowActions={[
            {
              id: "annotate",
              label: d.analyticsCompareAnnotateButton,
              onSelect: (row) => {
                setAnnotating(row);
                setAnnotationSide("BASELINE");
              },
            },
          ]}
          empty={{
            title: d.analyticsCompareVarianceEmpty,
            description: d.analyticsCompareSubtitle,
          }}
        />
      </Card>

      {/* -- THE ANNOTATIONS (PP-23 — pinned to the sides' rows) ----------- */}
      <Card title={d.analyticsCompareAnnotationListTitle}>
        {annotations.length === 0 ? (
          <p className="text-muted-foreground py-6 text-center text-sm">
            {d.analyticsCompareAnnotationEmpty}
          </p>
        ) : (
          <ul className="space-y-2">
            {annotations.map((annotation) => (
              <li
                key={annotation.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={
                        annotation.side === "BASELINE"
                          ? "rounded bg-primary/10 px-2 py-0.5 text-xs"
                          : "rounded bg-muted px-2 py-0.5 text-xs"
                      }
                    >
                      {annotation.side === "BASELINE"
                        ? d.analyticsCompareAnnotationSideBaseline
                        : d.analyticsCompareAnnotationSideAlternate}
                    </span>
                    <span dir="ltr" className="font-mono text-xs">{annotation.rowKey}</span>
                    <span className="text-muted-foreground text-xs">
                      {formatDateTime(annotation.createdAt, locale)}
                    </span>
                  </div>
                  <p className="text-sm">{annotation.note}</p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setRemoving(annotation)}
                >
                  {d.analyticsCompareAnnotationRemove}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* -- THE SIDES' OWN ROWS (the results side by side, VERBATIM) ------- */}
      {run !== null && (
        <Card title={d.analyticsCompareSidesTitle}>
          <div className="grid gap-4 md:grid-cols-2">
            {[run.baseline, run.alternate].map((side) => (
              <div key={side.runId} className="space-y-2">
                <p className="text-sm font-medium">{side.label}</p>
                <DataTable
                  rows={[...side.result.rows]}
                  rowKey={(row) =>
                    // The row's own dimension tuple (the same keying the
                    // variance join rides), with the verbatim row JSON
                    // as the unique fallback (a zero-dimension report).
                    run.dimensionIds
                      .map((id) => row[`d_${id}`] ?? "")
                      .join("|") || JSON.stringify(row)
                  }
                  columns={side.result.columns.map((column) => ({
                    id: column.id,
                    header: { ar: column.label.ar, en: column.label.en },
                    // THE WIRE ALIAS LAW: the executor's rows are keyed
                    // d_/m_ — the assembler's SQL aliases.
                    accessor: (row: Record<string, string | number | boolean | null>) =>
                      String(row[cellKey(column)] ?? ""),
                  }))}
                  empty={{
                    title: d.analyticsCompareVarianceEmpty,
                    description: side.label,
                  }}
                />
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* -- THE BENCHMARK PLACEHOLDER (D-14 — no fabricated data) --------- */}
      <Card title={d.analyticsCompareBenchmarkTitle}>
        <div className="space-y-2">
          <p className="text-muted-foreground text-xs">{d.analyticsCompareBenchmarkHint}</p>
          <fieldset disabled className="space-y-2 opacity-60">
            <Input label={d.analyticsCompareBenchmarkTitle} value="" onValueChange={() => {}} />
          </fieldset>
        </div>
      </Card>

      {/* -- the annotate dialog --------------------------------------------- */}
      <Dialog
        open={annotating !== null}
        onOpenChange={(open) => {
          if (!open) setAnnotating(null);
        }}
        title={d.analyticsCompareAnnotationTitle}
      >
        <div className="space-y-4">
          {annotating !== null && (
            <p dir="ltr" className="rounded-md bg-muted px-3 py-2 font-mono text-xs">
              {annotating.rowKey}
            </p>
          )}
          <Select
            label={d.analyticsCompareAnnotationSide}
            value={annotationSide}
            onValueChange={(value) =>
              setAnnotationSide(value as "BASELINE" | "ALTERNATE")
            }
            options={[
              { value: "BASELINE", label: d.analyticsCompareAnnotationSideBaseline },
              { value: "ALTERNATE", label: d.analyticsCompareAnnotationSideAlternate },
            ]}
          />
          <Input
            label={d.analyticsCompareAnnotationNote}
            value={annotationNote}
            onValueChange={setAnnotationNote}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAnnotating(null)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void pinAnnotation()} disabled={annotationNote === ""}>
              {d.analyticsCompareAnnotationConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* -- the remove confirm ---------------------------------------------- */}
      <Dialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title={d.analyticsCompareAnnotationListTitle}
      >
        <p className="text-sm">{removing?.note}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setRemoving(null)}>
            {d.commonCancel}
          </Button>
          <Button variant="danger" onClick={() => void removeAnnotation()}>
            {d.analyticsCompareAnnotationRemove}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
