"use client";

/**
 * PHASE-057 (W-123 — T-08, D-12 + PP-21) — THE CROSS-TAB RENDERER (the
 * pivot pack's own face): the picked shape renders as rows × columns ×
 * the measure cell, every value VERBATIM from its own server row (the
 * DATA-SLOT law — the server GROUPs BY every picked dimension, so each
 * (row, column) pair maps to exactly one wire row; the layout transform
 * recomputes NOTHING; a missing pair renders the em dash, never a
 * fabricated zero).
 *
 * THE FREE DRILL-DOWN (R-11, D-12): a row-header value whose dimension
 * declares a hierarchy child (the level+1 sibling of the same group —
 * `hierarchyChild`) is a drill button; the click re-runs the SAME
 * structured query with the finer dimension added (the board owns the
 * POST — the raw-SQL ban holds; never client SQL). The walked path
 * renders as the breadcrumb with the drill-up affordance.
 *
 * THE DRILL-THROUGH (PP-21): a row header whose dimension declares a
 * `drillRoute` carries the source-documents link; a CELL whose pair
 * carries a declared route is itself the link — from the figure to the
 * owning module's screen (`/${locale}${route}?${param}=${value}`, the
 * registry's own declaration).
 */
import { useMemo } from "react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";

import { Button } from "@erp/ui";

import { getDictionary, type Locale } from "../i18n/dictionaries";
import type {
  AnalyticsDatasetView,
  AnalyticsQueryResultView,
} from "../lib/api-types";
import {
  MISSING,
  hierarchyChild,
  pivotMatrix,
  pivotPlan,
  type DrillPathEntry,
} from "../lib/analytics";

export function AnalyticsPivotTable({
  locale,
  dataset,
  result,
  dimensionIds,
  measureIds,
  drillPath,
  onDrillDown,
  onDrillUp,
}: {
  locale: Locale;
  dataset: AnalyticsDatasetView;
  result: AnalyticsQueryResultView;
  dimensionIds: readonly string[];
  measureIds: readonly string[];
  drillPath: readonly DrillPathEntry[];
  /** The drill-down act (the board re-runs the structured query). */
  onDrillDown: (dimensionId: string, value: string) => void;
  /** The drill-up act (the board pops the finest level + re-runs). */
  onDrillUp: () => void;
}): JSX.Element {
  const d = getDictionary(locale);
  const router = useRouter();

  const plan = useMemo(
    () => pivotPlan({ dimensionIds, measureIds, drillPath }),
    [dimensionIds, measureIds, drillPath],
  );
  const matrix = useMemo(
    () => pivotMatrix(result, plan),
    [result, plan],
  );

  const rowDimension = dataset.dimensions.find(
    (item) => item.id === plan.rowDimensionId,
  );
  const columnDimension = dataset.dimensions.find(
    (item) => item.id === plan.columnDimensionId,
  );
  const measure = dataset.measures.find((item) => item.id === plan.measureId);
  const child = rowDimension !== undefined ? hierarchyChild(dataset, rowDimension.id) : null;

  /** The row header's own drill-through (the dimension's declared route
   * + the row's own value, URI-encoded verbatim). */
  function rowHref(rowValue: string): string | null {
    if (rowDimension === undefined || rowDimension.drillRoute === null) return null;
    const { route, param } = rowDimension.drillRoute;
    return `/${locale}${route}?${param}=${encodeURIComponent(rowValue)}`;
  }

  /** The cell's drill-through (PP-21 — from the figure to the source
   * documents): the row axis's declared route first; the column axis's
   * param joins only on the SAME route (never a cross-screen merge). */
  function cellHref(rowValue: string, columnValue: string): string | null {
    if (rowDimension === undefined || columnDimension === undefined) return null;
    const parts: Array<{ route: string; param: string; value: string }> = [];
    if (rowDimension.drillRoute !== null) {
      parts.push({
        route: rowDimension.drillRoute.route,
        param: rowDimension.drillRoute.param,
        value: rowValue,
      });
    }
    if (
      columnDimension.drillRoute !== null &&
      (parts[0] === undefined || columnDimension.drillRoute.route === parts[0].route)
    ) {
      parts.push({
        route: columnDimension.drillRoute.route,
        param: columnDimension.drillRoute.param,
        value: columnValue,
      });
    }
    if (parts.length === 0) return null;
    const search = parts
      .map((part) => `${part.param}=${encodeURIComponent(part.value)}`)
      .join("&");
    return `/${locale}${parts[0]!.route}?${search}`;
  }

  function cellText(value: string | number | boolean | null | typeof MISSING): string {
    if (value === MISSING) return "—";
    return String(value);
  }

  return (
    <div className="space-y-3" data-testid="analytics-pivot-table">
      {/* -- the drill path (the walked hierarchy) -------------------------- */}
      {drillPath.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">{d.analyticsPivotPathLabel}:</span>
          {drillPath.map((entry) => {
            const parent = dataset.dimensions.find(
              (item) => item.id === entry.parentDimensionId,
            );
            return (
              <span key={entry.parentDimensionId} className="text-muted-foreground">
                {parent !== undefined ? parent.label[locale] : entry.parentDimensionId}
                {" = "}
                <span dir="ltr" className="font-mono text-xs">{entry.value}</span>
              </span>
            );
          })}
          <Button size="sm" variant="secondary" onClick={onDrillUp}>
            {d.analyticsPivotDrillUpLabel}
          </Button>
        </div>
      )}

      {/* -- the cross-tab (the cells render VERBATIM) ---------------------- */}
      <div className="overflow-x-auto rounded-lg border border-subtle">
        <table className="w-full border-collapse text-sm" aria-label={d.analyticsBuilderChartPivot}>
          <thead>
            <tr className="bg-surface-sunken">
              <th scope="col" className="border-b border-subtle px-3 py-2 text-start text-xs font-medium text-gray-600">
                <span className="font-mono text-xs" dir="ltr">
                  {rowDimension !== undefined ? rowDimension.label[locale] : ""} \{" "}
                  {columnDimension !== undefined ? columnDimension.label[locale] : ""}
                </span>
              </th>
              {matrix.columnValues.map((columnValue) => (
                <th
                  key={columnValue}
                  scope="col"
                  className="border-b border-subtle px-3 py-2 text-end text-xs font-medium text-gray-600"
                >
                  <span dir="ltr" className="font-mono text-xs">{columnValue}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.rowValues.map((rowValue) => (
              <tr key={rowValue} className="border-b border-subtle last:border-b-0">
                <th scope="row" className="px-3 py-2 text-start text-xs">
                  <span className="flex flex-wrap items-center gap-1">
                    {child !== null ? (
                      <button
                        type="button"
                        aria-label={`${d.analyticsPivotDrillDownLabel}: ${rowValue}`}
                        title={d.analyticsPivotDrillDownLabel}
                        onClick={() => onDrillDown(plan.rowDimensionId, rowValue)}
                        className="font-mono text-xs underline decoration-dotted underline-offset-4 hover:text-primary-700"
                        dir="ltr"
                      >
                        {rowValue}
                      </button>
                    ) : (
                      <span dir="ltr" className="font-mono text-xs">{rowValue}</span>
                    )}
                    {(() => {
                      const href = rowHref(rowValue);
                      return href !== null ? (
                        <a
                          href={href}
                          aria-label={`${d.analyticsPivotDrillThroughLabel}: ${rowValue}`}
                          title={d.analyticsPivotDrillThroughLabel}
                          onClick={(event) => {
                            event.preventDefault();
                            router.push(href);
                          }}
                          className="text-primary-700 hover:underline"
                        >
                          <span aria-hidden="true">↗</span>
                        </a>
                      ) : null;
                    })()}
                  </span>
                </th>
                {matrix.columnValues.map((columnValue) => {
                  const value = matrix.cell(rowValue, columnValue);
                  const href = cellHref(rowValue, columnValue);
                  return (
                    <td key={columnValue} className="px-3 py-2 text-end">
                      {href !== null && value !== MISSING ? (
                        <a
                          href={href}
                          aria-label={`${d.analyticsPivotDrillThroughLabel}: ${rowValue} / ${columnValue}`}
                          onClick={(event) => {
                            event.preventDefault();
                            router.push(href);
                          }}
                          className="font-mono text-xs tabular-nums text-primary-700 hover:underline"
                          dir="ltr"
                        >
                          {cellText(value)}
                        </a>
                      ) : (
                        <span
                          dir="ltr"
                          className={
                            value === MISSING
                              ? "font-mono text-xs text-muted-foreground"
                              : "font-mono text-xs tabular-nums"
                          }
                        >
                          {cellText(value)}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* -- the honest caption (which measure the cells carry) ------------- */}
      <p className="text-muted-foreground text-xs">
        {`${d.analyticsPivotCellsLabel}: ${
          measure !== undefined ? measure.label[locale] : plan.measureId
        }`}
      </p>
    </div>
  );
}
