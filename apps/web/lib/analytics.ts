/**
 * PHASE-057 (W-123 — T-08, D-12 + PP-21 of the master plan): the pure
 * helpers of THE PIVOT PACK — the cross-tab's axis planner, the wire
 * column-key law, and the hierarchy-child lookup the free drill-down
 * walks. Pure by construction (no React, no network) so every law is
 * unit-provable without a render.
 *
 * THE LAWS:
 *
 * 1. THE WIRE ALIAS LAW (`cellKey`): the executor's rows are keyed by the
 *    assembler's SQL aliases — `d_<dimensionId>` / `m_<measureId>` (the
 *    query-assembler's `AS d_…`/`AS m_…` law) — while `columns[].id`
 *    carries the registry id unprefixed. Every board-side lookup goes
 *    through `cellKey`, the one place the alias lives.
 * 2. THE FREE DRILL-DOWN (D-12 — R-11): a dimension declares
 *    `hierarchyGroup`/`hierarchyLevel`; drilling a value re-runs the SAME
 *    structured query with the finer dimension (level + 1 of the same
 *    group) ADDED to the picks — always through the whitelist (POST
 *    analytics/query), never client SQL. The parent stays in the picks so
 *    the re-run's rows carry the ancestor column for the display scoping
 *    (a DISPLAY filter over verbatim rows — zero recomputation).
 * 3. THE DRILL-THROUGH (PP-21): a dimension may declare `drillRoute`
 *    (the owning module's screen + the query-param name); the
 *    navigation target is `/${locale}${route}?${param}=${value}` with the
 *    row's own value, URI-encoded verbatim.
 */
import type {
  AnalyticsDatasetView,
  AnalyticsQueryResultView,
} from "./api-types";

/** The wire alias law — `d_<id>` / `m_<id>` (the assembler's SQL aliases). */
export function cellKey(column: {
  id: string;
  kind: "dimension" | "measure";
}): string {
  return column.kind === "dimension" ? `d_${column.id}` : `m_${column.id}`;
}

/** One dimension of the governed registry's catalog view (the wire's own
 * shape — the structured drillRoute + the hierarchy declaration). */
export type DatasetDimensionView =
  AnalyticsDatasetView["dimensions"][number];

/**
 * The free drill-down's map (D-12): the level+1 sibling of the SAME
 * hierarchy group the registry declares, or null when the dimension is a
 * leaf (no declared finer level) — the drill affordance never renders on
 * a leaf.
 */
export function hierarchyChild(
  dataset: Pick<AnalyticsDatasetView, "dimensions">,
  dimensionId: string,
): DatasetDimensionView | null {
  const dimension = dataset.dimensions.find((d) => d.id === dimensionId);
  if (dimension === undefined) return null;
  const { hierarchyGroup, hierarchyLevel } = dimension;
  if (hierarchyGroup === null || hierarchyLevel === null) {
    return null;
  }
  return (
    dataset.dimensions.find(
      (d) =>
        d.hierarchyGroup === hierarchyGroup &&
        d.hierarchyLevel === hierarchyLevel + 1,
    ) ?? null
  );
}

/** One step of the walked drill path (the clicked ancestor's own record). */
export interface DrillPathEntry {
  /** The dimension whose value was clicked (e.g. `year`). */
  readonly parentDimensionId: string;
  /** The finer dimension the click drilled into (e.g. `quarter`). */
  readonly childDimensionId: string;
  /** The clicked value, verbatim (e.g. `"2026"`). */
  readonly value: string;
}

export interface PivotCellFilter {
  /** The wire alias key (`d_year`) to scope on. */
  readonly key: string;
  readonly value: string;
}

export interface PivotPlan {
  /** The row-axis dimension id (the cross-tab's left edge). */
  readonly rowDimensionId: string;
  /** The column-axis dimension id (the cross-tab's top edge). */
  readonly columnDimensionId: string;
  /** The measure id rendered in the cells (the first picked measure). */
  readonly measureId: string;
  /** The display scope (the drill path's ancestors — a DISPLAY filter
   * over the verbatim rows; zero recomputation). */
  readonly filters: readonly PivotCellFilter[];
  /** True when the picked shape cannot form a cross-tab (fewer than two
   * free dimensions after the drill path, or no measure). */
  readonly insufficient: boolean;
}

/**
 * THE CROSS-TAB PLANNER (pure): resolves the picked shape + the walked
 * drill path into the axes. The row axis is the FINEST drilled dimension
 * when a path exists (the children of the clicked ancestor), else the
 * first picked dimension; the column axis is the first picked dimension
 * that is neither the row axis nor a drill-path ancestor.
 */
export function pivotPlan(input: {
  dimensionIds: readonly string[];
  measureIds: readonly string[];
  drillPath: readonly DrillPathEntry[];
}): PivotPlan {
  const pathParents = new Set(
    input.drillPath.map((entry) => entry.parentDimensionId),
  );
  const pathChildren = new Set(
    input.drillPath.map((entry) => entry.childDimensionId),
  );
  const [lastEntry] = input.drillPath.slice(-1);
  const rowDimensionId =
    lastEntry !== undefined ? lastEntry.childDimensionId : input.dimensionIds[0] ?? "";
  const columnDimensionId =
    input.dimensionIds.find(
      (id) => id !== rowDimensionId && !pathParents.has(id) && !pathChildren.has(id),
    ) ?? "";
  const measureId = input.measureIds[0] ?? "";
  const insufficient =
    rowDimensionId === "" || columnDimensionId === "" || measureId === "";
  return {
    rowDimensionId,
    columnDimensionId,
    measureId,
    filters: input.drillPath.map((entry) => ({
      key: `d_${entry.parentDimensionId}`,
      value: entry.value,
    })),
    insufficient,
  };
}

/**
 * The cross-tab matrix (pure): rows × columns × the measure cell, each
 * value VERBATIM from its own server row (the server GROUPs BY every
 * picked dimension, so each (row, column) pair maps to exactly one row —
 * the layout transform recomputes NOTHING). A pair without a server row
 * renders the em dash through `missing`.
 */
export function pivotMatrix(
  result: Pick<AnalyticsQueryResultView, "rows">,
  plan: PivotPlan,
): {
  rowValues: string[];
  columnValues: string[];
  cell: (
    rowValue: string,
    columnValue: string,
  ) => string | number | boolean | null | typeof MISSING;
  /** The verbatim server row behind a pair (null when absent) — the
   * drill-through's own context carrier, never a recomputation. */
  sourceRow: (
    rowValue: string,
    columnValue: string,
  ) => Record<string, string | number | boolean | null> | null;
} {
  const rowKey = `d_${plan.rowDimensionId}`;
  const columnKey = `d_${plan.columnDimensionId}`;
  const measureKey = `m_${plan.measureId}`;
  const scoped = result.rows.filter((row) =>
    plan.filters.every((filter) => String(row[filter.key]) === filter.value),
  );
  const rowValues: string[] = [];
  const columnValues: string[] = [];
  for (const row of scoped) {
    const rowValue = String(row[rowKey] ?? "");
    const columnValue = String(row[columnKey] ?? "");
    if (rowValue !== "" && !rowValues.includes(rowValue)) rowValues.push(rowValue);
    if (columnValue !== "" && !columnValues.includes(columnValue)) columnValues.push(columnValue);
  }
  const index = new Map<
    string,
    { value: string | number | boolean | null; row: Record<string, string | number | boolean | null> }
  >();
  for (const row of scoped) {
    const rowValue = String(row[rowKey] ?? "");
    const columnValue = String(row[columnKey] ?? "");
    index.set(`${rowValue}\u0000${columnValue}`, {
      value: row[measureKey] ?? null,
      row,
    });
  }
  return {
    rowValues,
    columnValues,
    cell: (rowValue, columnValue) =>
      index.get(`${rowValue}\u0000${columnValue}`)?.value ?? MISSING,
    sourceRow: (rowValue, columnValue) =>
      index.get(`${rowValue}\u0000${columnValue}`)?.row ?? null,
  };
}

/** The honest empty-cell marker (never a fabricated zero). */
export const MISSING = Symbol("pivot-missing-cell");
