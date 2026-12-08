"use client";

/**
 * PHASE-057 (W-124 — T-09, D-16) — THE DASHBOARDS BOARD: the self-service
 * widget grid — the palette (the saved report definitions + the KPI
 * definitions — the dashboards' OWN catalog read, never the admin keys) +
 * the 12-column drag-and-drop grid + the persistence acts (save the own
 * layout / clear / publish as the role template — the resolution order's
 * own faces) + THE KPI TILES (the honest current + target + the trend
 * spark — the latest MATERIALIZED snapshot, never a fabricated zero) +
 * THE REPORT WIDGETS (the SAME runDefinition the builder rides — the rows
 * render VERBATIM, the DATA-SLOT law).
 *
 * THE WIRE ALIAS LAW (W-123): the report widget's result rows are keyed
 * d_/m_ — every accessor goes through cellKey.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { JSX } from "react";

import { Button, DataTable, Input, Select, useToast } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  DashboardCatalogView,
  DashboardLayoutRowView,
  DashboardWidgetRunView,
  DashboardWidgetView,
  KpiTileView,
} from "../lib/api-types";
import { cellKey } from "../lib/analytics";
import { bffFetch } from "../lib/client-api";
import { Card } from "./card";
import { ErrorNotice } from "./notices";

/** The width ladder the stepper cycles (a third / half / full row). */
const WIDTHS = [3, 6, 12] as const;

export function AnalyticsDashboardsBoard({
  locale,
  catalog,
  layout,
  loadError,
}: {
  locale: Locale;
  catalog: DashboardCatalogView;
  layout: { axis: "USER" | "ROLE" | "EMPTY"; name: string | null; widgets: readonly DashboardWidgetView[] };
  loadError: string | null;
}): JSX.Element {
  const d = getDictionary(locale);
  const { toast } = useToast();

  const [widgets, setWidgets] = useState<readonly DashboardWidgetView[]>(layout.widgets);
  const [name, setName] = useState(layout.name ?? d.analyticsDashboardsDefaultName);
  const [notice, setNotice] = useState<string | null>(loadError);
  const [saving, setSaving] = useState(false);

  // The tile data cache (the honest KPI reads — one per kpi widget).
  const [tiles, setTiles] = useState<ReadonlyMap<string, KpiTileView>>(new Map());
  // The report widget runs (the same runDefinition envelope).
  const [runs, setRuns] = useState<ReadonlyMap<string, DashboardWidgetRunView>>(new Map());
  const [running, setRunning] = useState<ReadonlySet<string>>(new Set());

  // -- the palette state ---------------------------------------------------
  const [pickReportId, setPickReportId] = useState(catalog.reports[0]?.id ?? "");
  const [pickKpiId, setPickKpiId] = useState(catalog.kpis[0]?.id ?? "");

  // -- the publish dialog state -------------------------------------------
  const [roleKey, setRoleKey] = useState("");

  // The KPI tiles read once per widget set (the honest snapshot reads).
  const tileSeq = useMemo(
    () =>
      widgets
        .filter((widget): widget is Extract<DashboardWidgetView, { type: "kpi" }> => widget.type === "kpi")
        .map((widget) => widget.kpiId),
    [widgets],
  );
  useEffect(() => {
    for (const kpiId of tileSeq) {
      if (tiles.has(kpiId)) continue;
      void bffFetch<KpiTileView>(`analytics/dashboards/tiles/${kpiId}`).then((result) => {
        if (result.ok) {
          setTiles((current) => new Map(current).set(kpiId, result.data));
        }
      });
    }
  }, [tileSeq, tiles]);

  const reportNames = useMemo(() => {
    const map = new Map<string, { name: string; nameAr: string | null; definitionNo: string }>();
    for (const report of catalog.reports) {
      map.set(report.id, { name: report.name, nameAr: report.nameAr, definitionNo: report.definitionNo });
    }
    return map;
  }, [catalog.reports]);

  const kpiNames = useMemo(() => {
    const map = new Map<string, { name: string; nameAr: string | null; kpiNo: string }>();
    for (const kpi of catalog.kpis) {
      map.set(kpi.id, { name: kpi.name, nameAr: kpi.nameAr, kpiNo: kpi.kpiNo });
    }
    return map;
  }, [catalog.kpis]);

  const runSeq = useRef(0);
  const runWidget = useCallback(
    (reportId: string) => {
      setRunning((current) => new Set(current).add(reportId));
      const seq = ++runSeq.current;
      void bffFetch<DashboardWidgetRunView>(`analytics/dashboards/widgets/${reportId}/run`, {
        method: "POST",
        body: JSON.stringify({}),
      }).then((result) => {
        if (seq !== runSeq.current) return;
        if (result.ok) {
          setRuns((current) => new Map(current).set(reportId, result.data));
        } else {
          setNotice(result.error.message ?? String(result.error.code));
        }
        setRunning((current) => {
          const next = new Set(current);
          next.delete(reportId);
          return next;
        });
      });
    },
    [],
  );

  // The report widgets run once per widget set (the same run envelope).
  useEffect(() => {
    for (const widget of widgets) {
      if (widget.type !== "report") continue;
      if (runs.has(widget.reportId)) continue;
      runWidget(widget.reportId);
    }
  }, [widgets, runs, runWidget]);

  function nextSlot(w: number): { x: number; y: number } {
    // The next free slot on the 12-col grid (first-fit by (y, x)).
    const rows = new Map<number, Set<number>>();
    for (const widget of widgets) {
      const taken = rows.get(widget.y) ?? new Set<number>();
      for (let i = 0; i < widget.w; i += 1) taken.add(widget.x + i);
      rows.set(widget.y, taken);
    }
    for (let y = 0; y < 64; y += 1) {
      const taken = rows.get(y) ?? new Set<number>();
      for (let x = 0; x + w <= 12; x += 1) {
        let free = true;
        for (let i = 0; i < w; i += 1) if (taken.has(x + i)) free = false;
        if (free) return { x, y };
      }
    }
    return { x: 0, y: 0 };
  }

  function addReportWidget(): void {
    if (pickReportId === "") return;
    const slot = nextSlot(6);
    setWidgets((current) => [
      ...current,
      { type: "report", reportId: pickReportId, w: 6, x: slot.x, y: slot.y },
    ]);
  }

  function addKpiTile(): void {
    if (pickKpiId === "") return;
    const slot = nextSlot(3);
    setWidgets((current) => [
      ...current,
      { type: "kpi", kpiId: pickKpiId, w: 3, x: slot.x, y: slot.y },
    ]);
  }

  function removeWidget(index: number): void {
    setWidgets((current) => current.filter((_, i) => i !== index));
  }

  function cycleWidth(index: number): void {
    setWidgets((current) =>
      current.map((widget, i) => {
        if (i !== index) return widget;
        const currentWidth = WIDTHS.indexOf(widget.w as (typeof WIDTHS)[number]);
        const next =
          currentWidth === -1 ? 6 : WIDTHS[(currentWidth + 1) % WIDTHS.length] ?? 6;
        const x = Math.min(widget.x, 12 - next);
        return { ...widget, w: next, x };
      }),
    );
  }

  /** The drag-and-drop reorder: the dragged widget takes the target's
   * slot; the target (and everything after) flows to the next free slot. */
  function onDrop(targetIndex: number, draggedIndex: number): void {
    if (targetIndex === draggedIndex) return;
    setWidgets((current) => {
      const next = [...current];
      const [dragged] = next.splice(draggedIndex, 1);
      if (dragged === undefined) return current;
      next.splice(targetIndex, 0, dragged);
      // Re-flow the (x, y) slots in the new order (first-fit).
      const rows = new Map<number, Set<number>>();
      return next.map((widget) => {
        for (let y = 0; y < 64; y += 1) {
          const taken = rows.get(y) ?? new Set<number>();
          for (let x = 0; x + widget.w <= 12; x += 1) {
            let free = true;
            for (let i = 0; i < widget.w; i += 1) if (taken.has(x + i)) free = false;
            if (free) {
              for (let i = 0; i < widget.w; i += 1) taken.add(x + i);
              rows.set(y, taken);
              return { ...widget, x, y };
            }
          }
        }
        return widget;
      });
    });
  }

  async function saveLayout(): Promise<void> {
    setSaving(true);
    try {
      const result = await bffFetch<DashboardLayoutRowView>("analytics/dashboards/layout", {
        method: "PUT",
        body: JSON.stringify({ name, widgets }),
      });
      if (result.ok) {
        toast({ tone: "success", title: d.analyticsDashboardsSavedToast });
        setNotice(null);
      } else {
        setNotice(
          result.error.code === "analytics/unknown-dashboard-widget"
            ? d.analyticsDashboardsErrUnknownWidget
            : result.error.message ?? String(result.error.code),
        );
      }
    } finally {
      setSaving(false);
    }
  }

  async function clearLayout(): Promise<void> {
    const result = await bffFetch<unknown>("analytics/dashboards/layout", {
      method: "DELETE",
    });
    if (result.ok) {
      setWidgets([]);
      toast({ tone: "success", title: d.analyticsDashboardsClearedToast });
    } else {
      setNotice(result.error.message ?? String(result.error.code));
    }
  }

  async function publishRoleLayout(): Promise<void> {
    const result = await bffFetch<DashboardLayoutRowView>(
      `analytics/dashboards/role-layouts/${encodeURIComponent(roleKey)}`,
      { method: "PUT", body: JSON.stringify({ name, widgets }) },
    );
    if (result.ok) {
      toast({ tone: "success", title: d.analyticsDashboardsPublishedToast });
      setNotice(null);
    } else {
      setNotice(
        result.error.code === "analytics/invalid-role-key"
          ? d.analyticsDashboardsErrRoleKey
          : result.error.message ?? String(result.error.code),
      );
    }
  }

  const axisLabel =
    layout.axis === "USER"
      ? d.analyticsDashboardsAxisUser
      : layout.axis === "ROLE"
        ? d.analyticsDashboardsAxisRole
        : d.analyticsDashboardsAxisEmpty;

  const sorted = useMemo(
    () => widgets.map((widget, index) => ({ widget, index })).sort((a, b) => a.widget.y - b.widget.y || a.widget.x - b.widget.x),
    [widgets],
  );

  return (
    <div className="space-y-6">
      {notice !== null && <ErrorNotice>{notice}</ErrorNotice>}

      {/* -- the palette (the dashboards' OWN catalog read) ---------------- */}
      <Card
        title={d.analyticsDashboardsTitle}
        description={d.analyticsDashboardsSubtitle}
      >
        <p className="text-muted-foreground pb-2 text-xs">
          {d.analyticsDashboardsAxisLabel}: {axisLabel} · {d.analyticsDashboardsDragHint}
        </p>
        {catalog.reports.length === 0 && catalog.kpis.length === 0 ? (
          <p className="text-muted-foreground py-6 text-center text-sm">
            {d.analyticsDashboardsWidgetEmpty}
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Select
                label={d.analyticsDashboardsPickReport}
                value={pickReportId}
                onValueChange={setPickReportId}
                options={catalog.reports.map((report) => ({
                  value: report.id,
                  label: locale === "ar" && report.nameAr !== null ? report.nameAr : report.name,
                }))}
              />
              <Button size="sm" onClick={addReportWidget} disabled={pickReportId === ""}>
                {d.analyticsDashboardsAddReport}
              </Button>
            </div>
            <div className="space-y-2">
              <Select
                label={d.analyticsDashboardsPickKpi}
                value={pickKpiId}
                onValueChange={setPickKpiId}
                options={catalog.kpis.map((kpi) => ({
                  value: kpi.id,
                  label: locale === "ar" && kpi.nameAr !== null ? kpi.nameAr : kpi.name,
                }))}
              />
              <Button size="sm" onClick={addKpiTile} disabled={pickKpiId === ""}>
                {d.analyticsDashboardsAddKpi}
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* -- the widget grid (the 12-column drag-and-drop) --------------- */}
      <Card title={d.analyticsDashboardsGridTitle} description={d.analyticsDashboardsGridSubtitle}>
        {sorted.length === 0 ? (
          <p className="text-muted-foreground py-10 text-center text-sm">
            {d.analyticsDashboardsGridEmpty}
          </p>
        ) : (
          <div className="grid grid-cols-12 gap-4">
            {sorted.map(({ widget, index }) => (
              <div
                key={`${widget.type}:${widget.type === "report" ? widget.reportId : widget.kpiId}:${index}`}
                className="col-span-12"
                style={{ gridColumn: `span ${Math.min(widget.w, 12)} / span ${Math.min(widget.w, 12)}` }}
                draggable
                data-widget-index={index}
                onDragStart={(event) =>
                  event.dataTransfer.setData("text/plain", String(index))
                }
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const dragged = Number(event.dataTransfer.getData("text/plain"));
                  if (!Number.isNaN(dragged)) onDrop(index, dragged);
                }}
              >
                <div className="rounded-lg border border-subtle bg-surface-card p-4 shadow-e1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {widget.type === "report" ? (
                      <span className="text-sm font-medium">
                        {(() => {
                          const report = reportNames.get(widget.reportId);
                          if (report === undefined) {
                            return d.analyticsDashboardsStaleWidget;
                          }
                          return locale === "ar" && report.nameAr !== null ? report.nameAr : report.name;
                        })()}
                      </span>
                    ) : (
                      <span className="text-sm font-medium">
                        {(() => {
                          const kpi = kpiNames.get(widget.kpiId);
                          if (kpi === undefined) {
                            return d.analyticsDashboardsStaleWidget;
                          }
                          return locale === "ar" && kpi.nameAr !== null ? kpi.nameAr : kpi.name;
                        })()}
                      </span>
                    )}
                    <span className="flex items-center gap-1">
                      <Button size="sm" variant="secondary" onClick={() => cycleWidth(index)}>
                        {d.analyticsDashboardsWidth}: {widget.w}
                      </Button>
                      {widget.type === "report" && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => runWidget(widget.reportId)}
                        >
                          {running.has(widget.reportId)
                            ? d.analyticsDashboardsRunning
                            : d.analyticsDashboardsRerun}
                        </Button>
                      )}
                      <Button size="sm" variant="danger" onClick={() => removeWidget(index)}>
                        {d.analyticsDashboardsRemove}
                      </Button>
                    </span>
                  </div>
                  <div className="mt-3">
                    {widget.type === "kpi" ? (
                      <KpiTile locale={locale} tile={tiles.get(widget.kpiId) ?? null} />
                    ) : (
                      <ReportWidgetBody
                        locale={locale}
                        run={runs.get(widget.reportId) ?? null}
                      />
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* -- the persistence acts ----------------------------------------- */}
      <Card title={d.analyticsDashboardsSaveTitle} description={d.analyticsDashboardsSaveSubtitle}>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-64">
            <Input
              label={d.analyticsDashboardsNameLabel}
              value={name}
              onValueChange={setName}
            />
          </div>
          <Button onClick={() => void saveLayout()} disabled={saving || name === ""}>
            {saving ? d.analyticsDashboardsSaving : d.analyticsDashboardsSaveButton}
          </Button>
          <Button variant="secondary" onClick={() => void clearLayout()}>
            {d.analyticsDashboardsClearButton}
          </Button>
        </div>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div className="w-64">
            <Input
              label={d.analyticsDashboardsPublishKeyLabel}
              value={roleKey}
              onValueChange={setRoleKey}
              placeholder="manager"
            />
          </div>
          <Button variant="secondary" onClick={() => void publishRoleLayout()} disabled={roleKey === ""}>
            {d.analyticsDashboardsPublishButton}
          </Button>
        </div>
      </Card>
    </div>
  );
}

/** THE KPI TILE — the honest current + target + the trend spark (the
 * latest MATERIALIZED snapshot; EMPTY when the sweep has not run; the
 * FAILED error verbatim — never a fabricated zero). */
function KpiTile({ locale, tile }: { locale: Locale; tile: KpiTileView | null }): JSX.Element {
  const d = getDictionary(locale);
  if (tile === null) {
    return (
      <p className="text-muted-foreground py-6 text-center text-xs">
        {d.analyticsDashboardsTileLoading}
      </p>
    );
  }
  if (tile.current === null) {
    return (
      <p className="text-muted-foreground py-6 text-center text-xs">
        {d.analyticsDashboardsTileEmpty}
      </p>
    );
  }
  if (tile.current.status !== "OK") {
    return (
      <div className="py-4 text-center">
        <p className="text-sm font-medium">{d.analyticsDashboardsTileFailed}</p>
        <p dir="ltr" className="text-muted-foreground mt-1 text-xs">
          {tile.current.errorDetail}
        </p>
      </div>
    );
  }
  return (
    <div data-testid="kpi-tile-body">
      <p dir="ltr" className="font-mono text-2xl font-semibold tabular-nums">
        {tile.current.value}
      </p>
      {tile.current.targetValue !== null && (
        <p className="text-muted-foreground text-xs">
          {d.analyticsDashboardsTileTarget}:{" "}
          <span dir="ltr" className="font-mono tabular-nums">
            {tile.current.targetValue}
          </span>
        </p>
      )}
      <TrendSpark values={tile.trend.map((snapshot) => snapshot.value)} />
    </div>
  );
}

/** The trend spark — an inline polyline over the OK snapshots' values
 * (display GEOMETRY only; the value text always renders verbatim). */
function TrendSpark({ values }: { values: readonly (string | null)[] }): JSX.Element | null {
  const points = values.filter((value): value is string => value !== null);
  if (points.length < 2) return null;
  const width = 160;
  const height = 36;
  let min = Number(points[0]);
  let max = Number(points[0]);
  for (const point of points) {
    const value = Number(point);
    if (value < min) min = value;
    if (value > max) max = value;
  }
  const span = max - min;
  const step = span === 0 ? 0 : (height - 8) / span;
  const coords = points.map((point, index) => {
    const x = (index / (points.length - 1)) * width;
    const y = height - 4 - (Number(point) - min) * step;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="mt-2 h-9 w-40"
      role="img"
      aria-hidden="true"
      style={{ direction: "ltr" }}
    >
      <polyline
        points={coords.join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        className="text-primary-700"
      />
    </svg>
  );
}

/** THE REPORT WIDGET BODY — the same runDefinition envelope the builder
 * board renders: the rows VERBATIM through the wire alias law. */
function ReportWidgetBody({
  locale: _locale,
  run,
}: {
  locale: Locale;
  run: DashboardWidgetRunView | null;
}): JSX.Element {
  const d = getDictionary(_locale);
  if (run === null) {
    return (
      <p className="text-muted-foreground py-6 text-center text-xs">
        {d.analyticsDashboardsWidgetRunning}
      </p>
    );
  }
  if (run.status !== "SUCCEEDED") {
    return (
      <p className="text-muted-foreground py-6 text-center text-xs">
        {d.analyticsDashboardsWidgetFailed}
      </p>
    );
  }
  return (
    <div className="max-h-72 overflow-y-auto">
      <DataTable
        rows={[...run.result.rows]}
        rowKey={(row) =>
          run.result.columns
            .map((column) => String(row[cellKey(column)] ?? ""))
            .join("|")
        }
        columns={run.result.columns.map((column) => ({
          id: column.id,
          header: { ar: column.label.ar, en: column.label.en },
          numeric: column.kind === "measure",
          accessor: (row: Record<string, string | number | boolean | null>) =>
            String(row[cellKey(column)] ?? ""),
        }))}
        empty={{
          title: d.analyticsDashboardsWidgetNoRows,
          description: undefined,
        }}
      />
    </div>
  );
}
