/**
 * PHASE-057 (W-123 — T-08) THE PIVOT PACK's pure helpers (the lib specs —
 * the coa-print pattern): every law of the cross-tab planner proven
 * directly, without a render:
 *
 * - THE WIRE ALIAS LAW (`cellKey`): d_/m_ — the assembler's SQL aliases.
 * - THE FREE DRILL-DOWN'S MAP (`hierarchyChild`): the level+1 sibling of
 *   the same group; the leaf maps to null.
 * - THE CROSS-TAB PLANNER (`pivotPlan`): the row/column axes + the drill
 *   path's display scope + the insufficient-shape flag.
 * - THE MATRIX (`pivotMatrix`): the cells VERBATIM — each pair its own
 *   server row's own value; the absent pair the MISSING marker (never a
 *   fabricated zero); `sourceRow` carries the drill-through's own row.
 */
import { describe, expect, it } from "vitest";

import type { AnalyticsDatasetView } from "../api-types";
import {
  MISSING,
  cellKey,
  hierarchyChild,
  pivotMatrix,
  pivotPlan,
} from "../analytics";

const SALES: AnalyticsDatasetView = {
  id: "sales",
  title: { ar: "المبيعات", en: "Sales" },
  description: null,
  sourceModule: { ar: "المبيعات", en: "Sales" },
  budget: { maxEstimatedCost: 5000, statementTimeoutMs: 15000 },
  dimensions: [
    { id: "year", label: { ar: "السنة", en: "Year" }, dataType: "text", hierarchyGroup: "time", hierarchyLevel: 1, drillRoute: null },
    { id: "quarter", label: { ar: "الربع", en: "Quarter" }, dataType: "text", hierarchyGroup: "time", hierarchyLevel: 2, drillRoute: null },
    { id: "branch", label: { ar: "الفرع", en: "Branch" }, dataType: "text", hierarchyGroup: null, hierarchyLevel: null, drillRoute: { route: "/sales/invoices", param: "branch" } },
  ],
  measures: [{ id: "net_total", label: { ar: "إجمالي الصافي", en: "Net total" } }],
  filters: [],
};

const WIRE_ROWS = [
  { d_year: "2026", d_branch: "Riyadh", m_net_total: "1500.0000" },
  { d_year: "2025", d_branch: "Riyadh", m_net_total: "900.0000" },
];

describe("PHASE-057 W-123 — the pivot pack's pure helpers", () => {
  it("(a) THE WIRE ALIAS LAW: cellKey resolves the assembler's d_/m_ SQL aliases", () => {
    expect(cellKey({ id: "year", kind: "dimension" })).toBe("d_year");
    expect(cellKey({ id: "net_total", kind: "measure" })).toBe("m_net_total");
  });

  it("(b) THE FREE DRILL-DOWN'S MAP: the level+1 sibling of the same group; the leaf maps to null", () => {
    expect(hierarchyChild(SALES, "year")?.id).toBe("quarter");
    // A leaf (no declared finer level) never drills.
    expect(hierarchyChild(SALES, "branch")).toBeNull();
    // An unknown id never drills.
    expect(hierarchyChild(SALES, "nope")).toBeNull();
  });

  it("(c) THE CROSS-TAB PLANNER: the axes + the drill scope + the insufficient flag", () => {
    const base = pivotPlan({
      dimensionIds: ["year", "branch"],
      measureIds: ["net_total"],
      drillPath: [],
    });
    expect(base.rowDimensionId).toBe("year");
    expect(base.columnDimensionId).toBe("branch");
    expect(base.measureId).toBe("net_total");
    expect(base.insufficient).toBe(false);
    // The drilled plan: the row axis becomes the child; the column axis
    // skips the walked ancestors; the scope carries the clicked value.
    const drilled = pivotPlan({
      dimensionIds: ["year", "quarter", "branch"],
      measureIds: ["net_total"],
      drillPath: [
        { parentDimensionId: "year", childDimensionId: "quarter", value: "2026" },
      ],
    });
    expect(drilled.rowDimensionId).toBe("quarter");
    expect(drilled.columnDimensionId).toBe("branch");
    expect(drilled.filters).toEqual([{ key: "d_year", value: "2026" }]);
    // The insufficient shape (one dimension, no measure) never forms a
    // cross-tab — the honest flag the board's fallback reads.
    expect(
      pivotPlan({ dimensionIds: ["year"], measureIds: [], drillPath: [] }).insufficient,
    ).toBe(true);
  });

  it("(d) THE MATRIX: the cells VERBATIM + the MISSING marker + the sourceRow", () => {
    const plan = pivotPlan({
      dimensionIds: ["year", "branch"],
      measureIds: ["net_total"],
      drillPath: [],
    });
    const matrix = pivotMatrix({ rows: WIRE_ROWS }, plan);
    expect(matrix.rowValues).toEqual(["2026", "2025"]);
    expect(matrix.columnValues).toEqual(["Riyadh"]);
    // The present pair renders its own row's own string — VERBATIM.
    expect(matrix.cell("2026", "Riyadh")).toBe("1500.0000");
    // The absent pair is the MISSING marker — never a fabricated zero.
    expect(matrix.cell("2026", "Jeddah")).toBe(MISSING);
    // The sourceRow carries the drill-through's own context.
    expect(matrix.sourceRow("2026", "Riyadh")).toEqual({
      d_year: "2026",
      d_branch: "Riyadh",
      m_net_total: "1500.0000",
    });
    // The drill path's display scope excludes the other ancestor's rows.
    const scoped = pivotPlan({
      dimensionIds: ["year", "quarter", "branch"],
      measureIds: ["net_total"],
      drillPath: [
        { parentDimensionId: "year", childDimensionId: "quarter", value: "2026" },
      ],
    });
    const scopedMatrix = pivotMatrix(
      {
        rows: [
          { d_year: "2026", d_quarter: "2026Q1", d_branch: "Riyadh", m_net_total: "1500.0000" },
          { d_year: "2025", d_quarter: "2025Q1", d_branch: "Riyadh", m_net_total: "900.0000" },
        ],
      },
      scoped,
    );
    expect(scopedMatrix.rowValues).toEqual(["2026Q1"]);
    expect(scopedMatrix.cell("2026Q1", "Riyadh")).toBe("1500.0000");
  });
});
