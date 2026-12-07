/**
 * PHASE-057 (W-123 — T-08, D-12 + PP-21) THE PIVOT PACK's component tests
 * (the payment-links-board pattern):
 *
 * - THE CROSS-TAB renders the cells VERBATIM (the DATA-SLOT law — every
 *   cell value is its own server row's own string; a pair without a server
 *   row renders the em dash, never a fabricated zero).
 * - THE FREE DRILL-DOWN affordance (R-11/D-12): a hierarchy row header is a
 *   drill button (the click emits the structured drill act); a leaf header
 *   renders no drill button.
 * - THE DRILL-THROUGH (PP-21): the cell — the figure itself — and the row
 *   header's arrow navigate to the registry's declared route with the
 *   row's own value (`/${locale}/sales/invoices?branch=Riyadh`).
 * - THE DRILL-UP: the walked path renders with the breadcrumb + the
 *   drill-up act; the matrix display-scopes to the clicked ancestor.
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import type {
  AnalyticsDatasetView,
  AnalyticsQueryResultView,
} from "../../lib/api-types";
import { AnalyticsPivotTable } from "../analytics-pivot-table";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: pushMock }),
}));

beforeAll(() => {
  if (!Element.prototype.hasPointerCapture) {
    Object.defineProperty(Element.prototype, "hasPointerCapture", {
      value: () => false,
      writable: true,
      configurable: true,
    });
  }
  if (!Element.prototype.setPointerCapture) {
    Object.defineProperty(Element.prototype, "setPointerCapture", { value: () => {}, writable: true, configurable: true });
  }
  if (!Element.prototype.releasePointerCapture) {
    Object.defineProperty(Element.prototype, "releasePointerCapture", { value: () => {}, writable: true, configurable: true });
  }
});

afterEach(() => {
  cleanup();
  pushMock.mockReset();
});

/** The governed sales dataset (the registry's own declarations — the
 * time hierarchy year→quarter + the branch's PP-21 drill route). */
const SALES: AnalyticsDatasetView = {
  id: "sales",
  title: { ar: "المبيعات", en: "Sales" },
  description: null,
  sourceModule: { ar: "المبيعات", en: "Sales" },
  budget: { maxEstimatedCost: 5000, statementTimeoutMs: 15000 },
  dimensions: [
    {
      id: "year",
      label: { ar: "السنة", en: "Year" },
      dataType: "text",
      hierarchyGroup: "time",
      hierarchyLevel: 1,
      drillRoute: null,
    },
    {
      id: "quarter",
      label: { ar: "الربع", en: "Quarter" },
      dataType: "text",
      hierarchyGroup: "time",
      hierarchyLevel: 2,
      drillRoute: null,
    },
    {
      id: "month",
      label: { ar: "الشهر", en: "Month" },
      dataType: "text",
      hierarchyGroup: "time",
      hierarchyLevel: 3,
      drillRoute: null,
    },
    {
      id: "branch",
      label: { ar: "الفرع", en: "Branch" },
      dataType: "text",
      hierarchyGroup: null,
      hierarchyLevel: null,
      drillRoute: { route: "/sales/invoices", param: "branch" },
    },
  ],
  measures: [
    { id: "net_total", label: { ar: "إجمالي الصافي", en: "Net total" } },
  ],
  filters: [],
};

/** The wire rows are keyed by the assembler's SQL aliases (d_/m_) —
 * the W-123 wire alias law; the 2025 × Jeddah pair is deliberately
 * absent (the em dash's own slot). */
const RESULT: AnalyticsQueryResultView = {
  columns: [
    { id: "year", kind: "dimension", label: { ar: "السنة", en: "Year" }, dataType: "text" },
    { id: "branch", kind: "dimension", label: { ar: "الفرع", en: "Branch" }, dataType: "text" },
    { id: "net_total", kind: "measure", label: { ar: "إجمالي الصافي", en: "Net total" }, dataType: "text" },
  ],
  rows: [
    { d_year: "2026", d_branch: "Riyadh", m_net_total: "1500.0000" },
    { d_year: "2026", d_branch: "Jeddah", m_net_total: "250.0000" },
    { d_year: "2025", d_branch: "Riyadh", m_net_total: "900.0000" },
  ],
  rowCount: 3,
  estimatedCost: 12.5,
  durationMs: 8,
  paramsHash: "abc",
};

/** The drilled wire (year + quarter + branch — the free drill-down's own
 * re-run shape; the 2025 rows ride along and the DISPLAY scope excludes
 * them, proving the scope never recomputes). */
const DRILLED_RESULT: AnalyticsQueryResultView = {
  columns: [
    { id: "year", kind: "dimension", label: { ar: "السنة", en: "Year" }, dataType: "text" },
    { id: "quarter", kind: "dimension", label: { ar: "الربع", en: "Quarter" }, dataType: "text" },
    { id: "branch", kind: "dimension", label: { ar: "الفرع", en: "Branch" }, dataType: "text" },
    { id: "net_total", kind: "measure", label: { ar: "إجمالي الصافي", en: "Net total" }, dataType: "text" },
  ],
  rows: [
    { d_year: "2026", d_quarter: "2026Q1", d_branch: "Riyadh", m_net_total: "1500.0000" },
    { d_year: "2026", d_quarter: "2026Q1", d_branch: "Jeddah", m_net_total: "250.0000" },
    { d_year: "2026", d_quarter: "2026Q2", d_branch: "Riyadh", m_net_total: "300.0000" },
    { d_year: "2025", d_quarter: "2025Q1", d_branch: "Riyadh", m_net_total: "900.0000" },
  ],
  rowCount: 4,
  estimatedCost: 13.5,
  durationMs: 9,
  paramsHash: "def",
};

function renderPivot(
  props: Partial<Parameters<typeof AnalyticsPivotTable>[0]> = {},
): ReturnType<typeof render> {
  const all = {
    locale: "en" as const,
    dataset: SALES,
    result: RESULT,
    dimensionIds: ["year", "branch"],
    measureIds: ["net_total"],
    drillPath: [],
    onDrillDown: vi.fn(),
    onDrillUp: vi.fn(),
    ...props,
  };
  return render(
    <ToastProvider>
      <AnalyticsPivotTable {...all} />
    </ToastProvider>,
  );
}

describe("PHASE-057 W-123 — the pivot pack", () => {
  it("THE CROSS-TAB renders the cells VERBATIM (a missing pair renders the em dash, never a fabricated zero)", () => {
    renderPivot();
    // The row axis = year (first pick); the column axis = branch.
    // Every cell value is the wire's own string — VERBATIM.
    expect(screen.getByText("1500.0000")).toBeTruthy();
    expect(screen.getByText("250.0000")).toBeTruthy();
    expect(screen.getByText("900.0000")).toBeTruthy();
    // The 2025 × Jeddah pair has NO server row — the honest em dash.
    expect(screen.getByText("—")).toBeTruthy();
    // The column headers render the branch values; the caption names the
    // measure the cells carry.
    expect(screen.getByText("Riyadh")).toBeTruthy();
    expect(screen.getByText("Jeddah")).toBeTruthy();
    expect(screen.getByText("Cells: Net total")).toBeTruthy();
  });

  it("THE FREE DRILL-DOWN affordance: the hierarchy row header is a drill button; the leaf renders none", () => {
    const onDrillDown = vi.fn();
    renderPivot({ onDrillDown });
    // year (time/1) has quarter (time/2) — both 2025 and 2026 are buttons.
    fireEvent.click(screen.getByRole("button", { name: "Drill down to the next level: 2026" }));
    expect(onDrillDown).toHaveBeenCalledWith("year", "2026");
    // Reorder the picks — the row axis becomes the leaf branch: NO drill
    // button renders (the dimension declares no child level). The prior
    // instance leaves the document first (the standard between-renders
    // cleanup within a spec).
    cleanup();
    const onDrillDownNone = vi.fn();
    renderPivot({
      dimensionIds: ["branch", "year"],
      onDrillDown: onDrillDownNone,
    });
    expect(
      screen.queryByRole("button", { name: /Drill down to the next level/ }),
    ).toBeNull();
    expect(onDrillDownNone).not.toHaveBeenCalled();
  });

  it("THE DRILL-THROUGH lands on the source documents (PP-21 — the figure itself is the link)", () => {
    renderPivot({ dimensionIds: ["branch", "year"] });
    // The cell (Riyadh, 2026) — the figure's own link to the owning
    // module's screen with the registry's declared route + param + value.
    fireEvent.click(screen.getByRole("link", { name: "Open the source documents: Riyadh / 2026" }));
    expect(pushMock).toHaveBeenCalledWith("/en/sales/invoices?branch=Riyadh");
    // The row header's own arrow — the branch's declared route again.
    fireEvent.click(screen.getByRole("link", { name: "Open the source documents: Riyadh" }));
    expect(pushMock).toHaveBeenCalledWith("/en/sales/invoices?branch=Riyadh");
  });

  it("THE DRILL-UP: the walked path renders with the breadcrumb; the matrix display-scopes to the clicked ancestor", () => {
    const onDrillUp = vi.fn();
    renderPivot({
      result: DRILLED_RESULT,
      dimensionIds: ["year", "quarter", "branch"],
      drillPath: [
        { parentDimensionId: "year", childDimensionId: "quarter", value: "2026" },
      ],
      onDrillUp,
    });
    // The breadcrumb renders the walked ancestor verbatim.
    expect(screen.getByText("Drill path:")).toBeTruthy();
    expect(screen.getByText("2026")).toBeTruthy();
    // The matrix display-scopes to year = 2026 — the 2025 row's value
    // never renders (a DISPLAY scope over verbatim rows, never a
    // recomputation).
    expect(screen.queryByText("900.0000")).toBeNull();
    expect(screen.getByText("1500.0000")).toBeTruthy();
    // The drill-up act emits.
    fireEvent.click(screen.getByRole("button", { name: "Drill up one level" }));
    expect(onDrillUp).toHaveBeenCalled();
  });

  it("THE AR PARITY renders Arabic-first", () => {
    renderPivot({
      locale: "ar",
      result: DRILLED_RESULT,
      dimensionIds: ["year", "quarter", "branch"],
      drillPath: [
        { parentDimensionId: "year", childDimensionId: "quarter", value: "2026" },
      ],
    });
    expect(screen.getByText("مسار التنقيب:")).toBeTruthy();
    expect(screen.getByText("رجوع مستوى")).toBeTruthy();
    expect(screen.getByText("الخلايا: إجمالي الصافي")).toBeTruthy();
    // The drill buttons' own wording — Arabic.
    expect(
      screen.getByRole("button", { name: "تنقيب إلى المستوى الأدنى: 2026Q1" }),
    ).toBeTruthy();
  });
});
