"use client";

/**
 * PHASE-057 (W-122 — T-07, D-19; the W-123 pivot pack integrated) — the
 * report-builder board (the 054/055/056 board conventions — the DATA-SLOT
 * law): the governed-dataset picker + the structured dimension/measure/filter
 * picks + the chart-type choice + THE LIVE PREVIEW (POST /analytics/query —
 * the same whitelist + OA-06 budget the server owns) + THE PIVOT PACK (the
 * cross-tab renderer + the free drill-down + the drill-through — W-123) + the
 * saved-reports register (the RD- rows render VERBATIM).
 *
 * THE RAW-SQL BAN AT THE UI (the acceptance #1 law's own face): the board
 * emits ONLY structured picks — there is no field that accepts SQL text;
 * the result rows render verbatim (zero client-side recomputation; the
 * numeric strings render as the wire carries them).
 *
 * THE FREE DRILL-DOWN (W-123 — R-11/D-12): drilling a hierarchy value
 * re-runs the SAME structured query with the finer dimension added — the
 * drill never emits anything but picks (the same POST analytics/query).
 */
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";

import {
  Button,
  DataTable,
  Dialog,
  Input,
  Select,
  useToast,
  type DataTableSort,
} from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  AnalyticsDatasetView,
  AnalyticsQueryResultView,
  ReportDefinitionView,
  ReportExportView,
  ShareIssuanceView,
} from "../lib/api-types";
import {
  cellKey,
  hierarchyChild,
  pivotPlan,
  type DrillPathEntry,
} from "../lib/analytics";
import { bffFetch } from "../lib/client-api";
import { formatDateTime } from "../lib/messages";
import { AnalyticsPivotTable } from "./analytics-pivot-table";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

type ChartType = ReportDefinitionView["chartType"];

interface FilterDraft {
  filterId: string;
  operator: string;
  value: string;
}

export function AnalyticsBuilderBoard({
  locale,
  datasets,
  initialReports,
  loadError,
  canManage,
  canShare,
}: {
  locale: Locale;
  datasets: readonly AnalyticsDatasetView[];
  initialReports: readonly ReportDefinitionView[];
  loadError: string | null;
  /** analytics.report_builder — the create/delete family's gate. */
  canManage: boolean;
  /** analytics.shares — the share issuance's gate (the owner-template class). */
  canShare: boolean;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();
  const { toast } = useToast();

  const [reports, setReports] = useState<readonly ReportDefinitionView[]>(initialReports);
  const [sort, setSort] = useState<DataTableSort[]>([]);
  const [notice, setNotice] = useState<string | null>(loadError);

  // -- the builder state --------------------------------------------------
  const [datasetId, setDatasetId] = useState(datasets[0]?.id ?? "");
  const dataset = datasets.find((item) => item.id === datasetId);
  const [dimensionIds, setDimensionIds] = useState<readonly string[]>([]);
  const [measureIds, setMeasureIds] = useState<readonly string[]>([]);
  const [filters, setFilters] = useState<FilterDraft[]>([]);
  const [limit, setLimit] = useState(100);
  const [chartType, setChartType] = useState<ChartType>("table");

  // -- the walked drill path (W-123 — the free drill-down's own memory) ---
  const [drillPath, setDrillPath] = useState<readonly DrillPathEntry[]>([]);

  // -- the live preview ---------------------------------------------------
  const [preview, setPreview] = useState<AnalyticsQueryResultView | null>(null);
  const [previewing, setPreviewing] = useState(false);

  // -- the create dialog --------------------------------------------------
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [deleting, setDeleting] = useState<ReportDefinitionView | null>(null);

  // -- PHASE-057 (W-126 — T-11): the export + the share acts ---------------
  const [exporting, setExporting] = useState<ReportDefinitionView | null>(null);
  const [exportFormat, setExportFormat] = useState<"csv" | "xlsx" | "pdf">("csv");
  const [exportRunning, setExportRunning] = useState(false);
  const [sharing, setSharing] = useState<ReportDefinitionView | null>(null);
  const [shareDays, setShareDays] = useState(30);
  const [shareLocale, setShareLocale] = useState<"ar" | "en">("ar");
  const [shareRunning, setShareRunning] = useState(false);
  /** THE SEALED TOKEN — rendered EXACTLY ONCE (never re-fetched; the
   * dialog's own close clears it forever). */
  const [issuedToken, setIssuedToken] = useState<string | null>(null);

  const datasetTitle = useMemo(
    () => (dataset ? dataset.title[locale] : ""),
    [dataset, locale],
  );

  function localizedBuilderError(code: string, fallback: string): string {
    if (code === "analytics/unknown-dimension") return d.analyticsBuilderErrUnknownDimension;
    if (code === "analytics/unknown-measure") return d.analyticsBuilderErrUnknownMeasure;
    if (code === "analytics/unknown-filter") return d.analyticsBuilderErrUnknownFilter;
    if (code === "analytics/budget-exceeded") return d.analyticsBuilderErrBudget;
    if (code === "analytics/definition-name-exists") return d.analyticsBuilderErrNameExists;
    return fallback;
  }

  function chartLabel(type: ChartType): string {
    if (type === "bar") return d.analyticsBuilderChartBar;
    if (type === "line") return d.analyticsBuilderChartLine;
    if (type === "pie") return d.analyticsBuilderChartPie;
    if (type === "pivot") return d.analyticsBuilderChartPivot;
    if (type === "kpi") return d.analyticsBuilderChartKpi;
    return d.analyticsBuilderChartTable;
  }

  function toggle(list: readonly string[], id: string): readonly string[] {
    return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  }

  /** The structured filter shape ONLY (the raw-SQL ban at the UI). */
  function structuredFilters(): FilterDraft[] {
    return filters.filter((f) => f.filterId !== "" && f.value !== "");
  }

  async function runPreview(
    override?: { dimensionIds?: readonly string[] },
  ): Promise<void> {
    if (dataset === undefined) return;
    setPreviewing(true);
    try {
      const result = await bffFetch<AnalyticsQueryResultView>("analytics/query", {
        method: "POST",
        body: JSON.stringify({
          datasetId,
          dimensionIds: override?.dimensionIds ?? dimensionIds,
          measureIds,
          filters: structuredFilters().map((f) => ({
            filterId: f.filterId,
            operator: f.operator,
            values: [f.value],
          })),
          limit,
        }),
      });
      if (result.ok) {
        setPreview(result.data);
        setNotice(null);
      } else {
        setNotice(
          localizedBuilderError(
            result.error.code,
            result.error.message ?? String(result.error.code),
          ),
        );
      }
    } finally {
      setPreviewing(false);
    }
  }

  /** THE FREE DRILL-DOWN (W-123 — R-11/D-12): the clicked hierarchy value
   * re-runs the SAME structured query with the finer dimension added
   * (the parent stays — the re-run's rows carry the ancestor column for
   * the pivot's display scoping). The drill emits ONLY structured picks —
   * the raw-SQL ban holds at the drill seam. */
  function drillDown(dimensionId: string, value: string): void {
    if (dataset === undefined) return;
    const child = hierarchyChild(dataset, dimensionId);
    if (child === null) return;
    const nextDimensionIds = dimensionIds.includes(child.id)
      ? dimensionIds
      : [
          ...dimensionIds.slice(0, dimensionIds.indexOf(dimensionId) + 1),
          child.id,
          ...dimensionIds.slice(dimensionIds.indexOf(dimensionId) + 1),
        ];
    setDimensionIds(nextDimensionIds);
    setDrillPath((current) => [
      ...current,
      { parentDimensionId: dimensionId, childDimensionId: child.id, value },
    ]);
    void runPreview({ dimensionIds: nextDimensionIds });
  }

  /** THE DRILL-UP (W-123): pop the finest walked level — the child the
   * drill added leaves the picks, then the same structured re-run. */
  function drillUp(): void {
    if (drillPath.length === 0) return;
    const last = drillPath[drillPath.length - 1]!;
    const nextDimensionIds = dimensionIds.filter(
      (id) => id !== last.childDimensionId,
    );
    setDimensionIds(nextDimensionIds);
    setDrillPath((current) => current.slice(0, -1));
    void runPreview({ dimensionIds: nextDimensionIds });
  }

  async function createReport(): Promise<void> {
    const result = await bffFetch<ReportDefinitionView>("analytics/reports", {
      method: "POST",
      body: JSON.stringify({
        name,
        nameAr: nameAr === "" ? null : nameAr,
        datasetId,
        picks: {
          dimensionIds,
          measureIds,
          filters: structuredFilters().map((f) => ({
            filterId: f.filterId,
            operator: f.operator,
            values: [f.value],
          })),
          limit,
        },
        chartType,
      }),
    });
    if (result.ok) {
      setReports((current) => [result.data, ...current]);
      setCreateOpen(false);
      setName("");
      setNameAr("");
      toast({ tone: "success", title: d.analyticsBuilderNewToast });
      router.refresh();
    } else {
      setNotice(
        localizedBuilderError(
          result.error.code,
          result.error.message ?? String(result.error.code),
        ),
      );
    }
  }

  async function deleteReport(): Promise<void> {
    if (deleting === null) return;
    const result = await bffFetch<unknown>(`analytics/reports/${deleting.id}`, {
      method: "DELETE",
    });
    if (result.ok) {
      setReports((current) => current.filter((row) => row.id !== deleting.id));
      setDeleting(null);
      toast({ tone: "success", title: d.analyticsBuilderDeleteToast });
      router.refresh();
    } else {
      setNotice(result.error.message ?? String(result.error.code));
    }
  }

  /** PHASE-057 (W-126 — T-11; PP-26): THE EXPORT — the artifact rides the
   * W-120 pipeline (the same renderers the scheduled delivery emails); the
   * signed URL opens in a new tab. */
  async function runExport(): Promise<void> {
    if (exporting === null) return;
    setExportRunning(true);
    try {
      const result = await bffFetch<ReportExportView>(
        `analytics/reports/${exporting.id}/export`,
        {
          method: "POST",
          body: JSON.stringify({ format: exportFormat, locale }),
        },
      );
      if (result.ok) {
        setExporting(null);
        window.open(result.data.url, "_blank", "noopener");
        toast({ tone: "success", title: d.analyticsExportToast });
      } else {
        setNotice(
          result.error.code === "analytics/export-format-invalid"
            ? d.analyticsExportErrFormat
            : (result.error.message ?? String(result.error.code)),
        );
      }
    } finally {
      setExportRunning(false);
    }
  }

  /** PHASE-057 (W-126 — T-11; PP-27): THE SHARE ISSUANCE — the plaintext
   * token renders EXACTLY ONCE on this act's own response (the sealed-token
   * law; the dialog's close clears it forever). */
  async function runShare(): Promise<void> {
    if (sharing === null) return;
    setShareRunning(true);
    try {
      const result = await bffFetch<ShareIssuanceView>("analytics/shares", {
        method: "POST",
        body: JSON.stringify({
          definitionId: sharing.id,
          locale: shareLocale,
          expiresInDays: shareDays,
        }),
      });
      if (result.ok) {
        setIssuedToken(result.data.token);
        toast({ tone: "success", title: d.analyticsShareTitle });
      } else {
        setNotice(
          result.error.code === "analytics/definition-not-found"
            ? d.analyticsShareErrNotFound
            : (result.error.message ?? String(result.error.code)),
        );
      }
    } finally {
      setShareRunning(false);
    }
  }

  const reportColumns = [
    {
      id: "definitionNo",
      header: {
        ar: d.analyticsBuilderColDefinitionNo,
        en: d.analyticsBuilderColDefinitionNo,
      },
      accessor: (row: ReportDefinitionView) => row.definitionNo,
      render: (row: ReportDefinitionView) => (
        <span dir="ltr" className="font-mono text-xs">{row.definitionNo}</span>
      ),
    },
    {
      id: "name",
      header: { ar: d.analyticsBuilderColName, en: d.analyticsBuilderColName },
      accessor: (row: ReportDefinitionView) => row.name,
    },
    {
      id: "datasetId",
      header: { ar: d.analyticsBuilderColDataset, en: d.analyticsBuilderColDataset },
      accessor: (row: ReportDefinitionView) => row.datasetId,
      render: (row: ReportDefinitionView) => (
        <span dir="ltr" className="font-mono text-xs">{row.datasetId}</span>
      ),
    },
    {
      id: "chartType",
      header: {
        ar: d.analyticsBuilderColChartType,
        en: d.analyticsBuilderColChartType,
      },
      accessor: (row: ReportDefinitionView) => row.chartType,
      render: (row: ReportDefinitionView) => chartLabel(row.chartType),
    },
    {
      id: "createdAt",
      header: {
        ar: d.analyticsBuilderColCreatedAt,
        en: d.analyticsBuilderColCreatedAt,
      },
      accessor: (row: ReportDefinitionView) => row.createdAt,
      sortable: true,
      render: (row: ReportDefinitionView) => formatDateTime(row.createdAt, locale),
    },
  ];

  const rowActions = [
    ...(canManage
      ? [
          {
            id: "delete",
            label: d.analyticsBuilderDeleteButton,
            onSelect: (row: ReportDefinitionView) => setDeleting(row),
          },
        ]
      : []),
    // PHASE-057 (W-126 — T-11): the export + the share row acts.
    {
      id: "export",
      label: d.analyticsExportTitle,
      onSelect: (row: ReportDefinitionView) => {
        setExportFormat("csv");
        setExporting(row);
      },
    },
    ...(canShare
      ? [
          {
            id: "share",
            label: d.analyticsShareTitle,
            onSelect: (row: ReportDefinitionView) => {
              setIssuedToken(null);
              setSharing(row);
            },
          },
        ]
      : []),
  ];

  const previewRows = preview !== null ? [...preview.rows] : [];

  // THE PIVOT PACK's shape gate (W-123): the cross-tab needs a row axis, a
  // column axis, and a measure (after the drill path's ancestors resolve).
  const pivotShapeOk =
    !pivotPlan({ dimensionIds, measureIds, drillPath }).insufficient;

  return (
    <div className="space-y-6">
      {notice !== null && <ErrorNotice>{notice}</ErrorNotice>}

      {/* -- the picks (the structured shape ONLY — never SQL) ------------ */}
      <Card
        title={d.analyticsBuilderTitle}
        description={d.analyticsBuilderSubtitle}
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setCreateOpen(true)} disabled={datasetId === ""}>
              {d.analyticsBuilderNewButton}
            </Button>
          ) : null
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Select
            label={d.analyticsBuilderFieldDataset}
            value={datasetId}
            onValueChange={(value) => {
              setDatasetId(value);
              setDimensionIds([]);
              setMeasureIds([]);
              setFilters([]);
              setPreview(null);
              setDrillPath([]);
            }}
            options={datasets.map((item) => ({
              value: item.id,
              label: item.title[locale],
            }))}
          />
          <Select
            label={d.analyticsBuilderFieldChartType}
            value={chartType}
            onValueChange={(value) => setChartType(value as ChartType)}
            options={[
              { value: "table", label: d.analyticsBuilderChartTable },
              { value: "bar", label: d.analyticsBuilderChartBar },
              { value: "line", label: d.analyticsBuilderChartLine },
              { value: "pie", label: d.analyticsBuilderChartPie },
              { value: "pivot", label: d.analyticsBuilderChartPivot },
              { value: "kpi", label: d.analyticsBuilderChartKpi },
            ]}
          />
        </div>

        {dataset !== undefined && (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">
                {d.analyticsBuilderPickDimensions}
              </legend>
              {dataset.dimensions.map((dimension) => (
                <label key={dimension.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={dimensionIds.includes(dimension.id)}
                    onChange={() => setDimensionIds(toggle(dimensionIds, dimension.id))}
                  />
                  <span>{dimension.label[locale]}</span>
                </label>
              ))}
            </fieldset>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">
                {d.analyticsBuilderPickMeasures}
              </legend>
              {dataset.measures.map((measure) => (
                <label key={measure.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={measureIds.includes(measure.id)}
                    onChange={() => setMeasureIds(toggle(measureIds, measure.id))}
                  />
                  <span>{measure.label[locale]}</span>
                </label>
              ))}
            </fieldset>
          </div>
        )}

        {dataset !== undefined && dataset.filters.length > 0 && (
          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">{d.analyticsBuilderPickFilters}</span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  setFilters((current) => [
                    ...current,
                    {
                      filterId: dataset.filters[0]!.id,
                      operator: dataset.filters[0]!.defaultOperator,
                      value: "",
                    },
                  ])
                }
              >
                {d.analyticsBuilderFilterAdd}
              </Button>
            </div>
            {filters.map((filter, index) => (
              <div key={index} className="grid gap-2 md:grid-cols-4">
                <Select
                  value={filter.filterId}
                  onValueChange={(value) =>
                    setFilters((current) =>
                      current.map((f, i) => (i === index ? { ...f, filterId: value } : f)),
                    )
                  }
                  options={dataset.filters.map((item) => ({
                    value: item.id,
                    label: item.label[locale],
                  }))}
                />
                <Select
                  value={filter.operator}
                  onValueChange={(value) =>
                    setFilters((current) =>
                      current.map((f, i) => (i === index ? { ...f, operator: value } : f)),
                    )
                  }
                  options={(
                    dataset.filters.find((f) => f.id === filter.filterId)?.operators ?? ["eq"]
                  ).map((operator) => ({ value: operator, label: operator }))}
                />
                <Input
                  value={filter.value}
                  onValueChange={(value) =>
                    setFilters((current) =>
                      current.map((f, i) => (i === index ? { ...f, value } : f)),
                    )
                  }
                  placeholder={d.analyticsBuilderFilterValue}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setFilters((current) => current.filter((_, i) => i !== index))}
                >
                  {d.analyticsBuilderFilterRemove}
                </Button>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div className="w-40">
            <Input
              label={d.analyticsBuilderLimitLabel}
              value={String(limit)}
              onValueChange={(value) => setLimit(Number(value) || 100)}
            />
          </div>
          <Button onClick={() => void runPreview()} disabled={previewing || datasetId === ""}>
            {previewing ? d.analyticsBuilderPreviewRunning : d.analyticsBuilderRunButton}
          </Button>
        </div>
      </Card>

      {/* -- the live preview (the rows render VERBATIM) ------------------ */}
      <Card title={d.analyticsBuilderPreviewTitle} description={datasetTitle}>
        {preview === null ? (
          <div className="py-10 text-center">
            <p className="text-sm font-medium">{d.analyticsBuilderPreviewEmptyTitle}</p>
            <p className="text-muted-foreground text-sm">
              {d.analyticsBuilderPreviewEmptyDescription}
            </p>
          </div>
        ) : (
          <>
            <div className="text-muted-foreground flex gap-4 pb-3 text-xs">
              <span>
                {preview.rowCount} {d.analyticsBuilderPreviewRows}
              </span>
              <span>
                {d.analyticsBuilderPreviewDuration}: {preview.durationMs}
              </span>
              <span>
                {d.analyticsBuilderPreviewCost}: {preview.estimatedCost}
              </span>
            </div>
            {/* -- THE PIVOT PACK (W-123): the cross-tab renderer + the free
                drill-down + the drill-through; the insufficient shape falls
                back to the flat table with the honest hint ----------------- */}
            {chartType === "pivot" && dataset !== undefined && pivotShapeOk ? (
              <AnalyticsPivotTable
                locale={locale}
                dataset={dataset}
                result={preview}
                dimensionIds={dimensionIds}
                measureIds={measureIds}
                drillPath={drillPath}
                onDrillDown={drillDown}
                onDrillUp={drillUp}
              />
            ) : (
              <>
                {chartType === "pivot" && (
                  <p className="text-muted-foreground pb-3 text-xs">
                    {d.analyticsPivotNeedShape}
                  </p>
                )}
                <DataTable
                  rows={previewRows}
                  rowKey={(row) =>
                    String(
                      (preview?.columns[0] !== undefined
                        ? row[cellKey(preview.columns[0])]
                        : "") ?? "",
                    )
                  }
                  columns={preview.columns.map((column) => ({
                    id: column.id,
                    header: { ar: column.label.ar, en: column.label.en },
                    // THE WIRE ALIAS LAW (the W-122 gap repaired at W-123):
                    // the executor's rows are keyed d_/m_ — the assembler's
                    // SQL aliases — never the bare registry id.
                    accessor: (row: Record<string, string | number | boolean | null>) =>
                      String(row[cellKey(column)] ?? ""),
                  }))}
                  empty={{
                    title: d.analyticsBuilderPreviewEmptyTitle,
                    description: d.analyticsBuilderPreviewEmptyDescription,
                  }}
                />
              </>
            )}
          </>
        )}
      </Card>

      {/* -- the saved register (the RD- rows VERBATIM) -------------------- */}
      <Card title={d.analyticsBuilderTitle} description={d.analyticsBuilderSubtitle}>
        <DataTable
          columns={reportColumns}
          rows={[...reports]}
          rowKey={(row) => row.id}
          sort={sort}
          onSortChange={setSort}
          rowActions={rowActions}
          empty={{
            title: d.analyticsBuilderEmptyTitle,
            description: d.analyticsBuilderEmptyDescription,
          }}
        />
      </Card>

      {/* -- the create dialog --------------------------------------------- */}
      <Dialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title={d.analyticsBuilderNewTitle}
      >
        <div className="space-y-4">
          <Input
            label={d.analyticsBuilderFieldName}
            value={name}
            onValueChange={setName}
            required
          />
          <Input
            label={d.analyticsBuilderFieldNameAr}
            value={nameAr}
            onValueChange={setNameAr}
            bidiIsolate
          />
          <p className="text-muted-foreground text-xs">{d.analyticsBuilderRequiredHint}</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void createReport()} disabled={name === ""}>
              {d.analyticsBuilderNewConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* -- the delete confirm --------------------------------------------- */}
      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={d.analyticsBuilderDeleteTitle}
      >
        <p className="text-sm">{d.analyticsBuilderDeleteBody}</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleting(null)}>
            {d.commonCancel}
          </Button>
          <Button variant="danger" onClick={() => void deleteReport()}>
            {d.analyticsBuilderDeleteConfirm}
          </Button>
        </div>
      </Dialog>

      {/* -- PHASE-057 (W-126 — T-11; PP-26): THE EXPORT dialog ------------ */}
      <Dialog
        open={exporting !== null}
        onOpenChange={(open) => {
          if (!open) setExporting(null);
        }}
        title={d.analyticsExportTitle}
      >
        <div className="space-y-4">
          <p className="text-muted-foreground text-xs">
            {exporting?.definitionNo} — {exporting?.name}
          </p>
          <Select
            label={d.analyticsExportFormatLabel}
            value={exportFormat}
            onValueChange={(value) => setExportFormat(value as "csv" | "xlsx" | "pdf")}
            options={[
              { value: "csv", label: d.analyticsExportFormatCsv },
              { value: "xlsx", label: d.analyticsExportFormatXlsx },
              { value: "pdf", label: d.analyticsExportFormatPdf },
            ]}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setExporting(null)}>
              {d.commonCancel}
            </Button>
            <Button onClick={() => void runExport()} disabled={exportRunning}>
              {exportRunning ? d.analyticsExportRunning : d.analyticsExportConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* -- PHASE-057 (W-126 — T-11; PP-27): THE SHARE dialog — the
          sealed token renders EXACTLY ONCE (the dialog's close clears it
          forever) ------------------------------------------------------ */}
      <Dialog
        open={sharing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSharing(null);
            setIssuedToken(null);
          }
        }}
        title={d.analyticsShareTitle}
      >
        <div className="space-y-4">
          {issuedToken === null ? (
            <>
              <p className="text-muted-foreground text-xs">{d.analyticsShareSubtitle}</p>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label={d.analyticsShareExpiresLabel}
                  value={String(shareDays)}
                  onValueChange={(value) =>
                    setShareDays(Math.min(365, Math.max(1, Number(value) || 30)))
                  }
                />
                <Select
                  label={d.analyticsShareLocaleLabel}
                  value={shareLocale}
                  onValueChange={(value) => setShareLocale(value as "ar" | "en")}
                  options={[
                    { value: "ar", label: "العربية" },
                    { value: "en", label: "English" },
                  ]}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setSharing(null)}>
                  {d.commonCancel}
                </Button>
                <Button onClick={() => void runShare()} disabled={shareRunning}>
                  {shareRunning ? d.analyticsShareRunning : d.analyticsShareConfirm}
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm font-medium">{d.analyticsShareTokenTitle}</p>
              <p className="text-muted-foreground text-xs">{d.analyticsShareTokenHint}</p>
              <div className="space-y-2">
                <p dir="ltr" className="rounded-md bg-muted px-3 py-2 font-mono text-xs break-all">
                  {issuedToken}
                </p>
                <p className="text-muted-foreground text-xs">{d.analyticsShareUrlHint}</p>
                <p dir="ltr" className="rounded-md bg-muted px-3 py-2 font-mono text-xs break-all">
                  /api/v1/public/analytics/shares/{issuedToken}
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  variant="secondary"
                  onClick={() => {
                    void navigator.clipboard?.writeText(issuedToken);
                    toast({ tone: "success", title: d.analyticsShareCopiedToast });
                  }}
                >
                  {d.analyticsShareCopy}
                </Button>
                <Button
                  onClick={() => {
                    setSharing(null);
                    setIssuedToken(null);
                  }}
                >
                  {d.commonConfirm}
                </Button>
              </div>
            </>
          )}
        </div>
      </Dialog>
    </div>
  );
}
