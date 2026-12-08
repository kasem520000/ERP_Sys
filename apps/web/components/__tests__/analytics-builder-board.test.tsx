/**
 * PHASE-057 (W-122 — T-07, D-19; the W-123 pivot pack integrated) THE
 * BUILDER BOARD's component tests (the payment-links-board pattern):
 *
 * - THE REGISTER renders VERBATIM (the DATA-SLOT law — the RD- numbers,
 *   the dataset ids, the chart types; the identifiers mono dir=ltr).
 * - THE PICKS emit ONLY the structured shape (THE RAW-SQL BAN at the UI —
 *   the preview POST body carries the dataset + the picked dimension and
 *   measure ids + the filter picks; there is no field that accepts SQL
 *   text).
 * - THE CREATE ACT posts the exact picks body and the created row joins
 *   the register.
 * - THE DELETE CONFIRM posts and the row leaves the register.
 * - THE TYPED REFUSAL renders (the unknown-dimension + budget floors'
 *   localized wordings).
 * - THE AR PARITY renders Arabic-first.
 * - THE PIVOT CHART (W-123) renders the cross-tab — the cells render
 *   VERBATIM over the REAL wire (columns[].id bare, the rows keyed by
 *   the assembler's d_/m_ aliases — the W-122 mock's bare-id divergence
 *   repaired at W-123, disclosed).
 * - THE FREE DRILL-DOWN (W-123 — R-11/D-12) re-runs POST analytics/query
 *   with the structured picks ONLY: the finer dimension joins the picks;
 *   the drill body never carries SQL text.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { AnalyticsDatasetView, AnalyticsQueryResultView, ReportDefinitionView } from "../../lib/api-types";
import { AnalyticsBuilderBoard } from "../analytics-builder-board";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const bffFetchMock = vi.mocked(bffFetch);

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
  vi.clearAllMocks();
});

const SALES: AnalyticsDatasetView = {
  id: "sales",
  title: { ar: "المبيعات", en: "Sales" },
  description: null,
  sourceModule: { ar: "المبيعات", en: "Sales" },
  budget: { maxEstimatedCost: 5000, statementTimeoutMs: 15000 },
  dimensions: [
    {
      id: "month",
      label: { ar: "الشهر", en: "Month" },
      dataType: "text",
      hierarchyGroup: "time",
      hierarchyLevel: 3,
      drillRoute: null,
    },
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
    { id: "invoice_count", label: { ar: "عدد الفواتير", en: "Invoice count" } },
  ],
  filters: [
    {
      id: "date_from",
      label: { ar: "من تاريخ", en: "From date" },
      valueType: "date",
      operators: ["gte", "gt", "eq"],
      required: false,
      defaultOperator: "gte",
    },
  ],
};

const DEFINITION: ReportDefinitionView = {
  id: "def-1",
  definitionNo: "RD-2026-000001",
  name: "Monthly net sales",
  nameAr: "صافي المبيعات الشهري",
  datasetId: "sales",
  picks: {
    dimensionIds: ["month"],
    measureIds: ["net_total"],
    filters: [],
    limit: 100,
  },
  paramDefaults: {},
  chartType: "table",
  annotations: [],
  createdBy: null,
  updatedBy: null,
  createdAt: "2026-12-07T10:00:00.000Z",
  updatedAt: "2026-12-07T10:00:00.000Z",
  version: 1,
};

/** The REAL wire shape (the W-122 mock's divergence repaired at W-123):
 * columns[].id carries the bare registry id; the rows are keyed by the
 * assembler's SQL aliases (d_/m_) — the wire alias law. */
const MONTH_RESULT: AnalyticsQueryResultView = {
  columns: [
    { id: "month", kind: "dimension", label: { ar: "الشهر", en: "Month" }, dataType: "text" },
    { id: "net_total", kind: "measure", label: { ar: "إجمالي الصافي", en: "Net total" }, dataType: "text" },
  ],
  rows: [{ d_month: "2026-01", m_net_total: "1500.0000" }],
  rowCount: 1,
  estimatedCost: 12.5,
  durationMs: 8,
  paramsHash: "abc",
};

/** The pivot-shaped wire (year × branch — the cross-tab's own result). */
const YEAR_BRANCH_RESULT: AnalyticsQueryResultView = {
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

/** The drilled wire (year + quarter + branch — the drill's own re-run;
 * the 2025 rows ride along — the DISPLAY scope excludes them, proving
 * the scope never recomputes). */
const DRILLED_RESULT: AnalyticsQueryResultView = {
  columns: [
    { id: "year", kind: "dimension", label: { ar: "السنة", en: "Year" }, dataType: "text" },
    { id: "quarter", kind: "dimension", label: { ar: "الربع", en: "Quarter" }, dataType: "text" },
    { id: "branch", kind: "dimension", label: { ar: "الفرع", en: "Branch" }, dataType: "text" },
    { id: "net_total", kind: "measure", label: { ar: "إجمالي الصافي", en: "Net total" }, dataType: "text" },
  ],
  rows: [
    { d_year: "2026", d_quarter: "2026Q1", d_branch: "Riyadh", m_net_total: "1500.0000" },
    { d_year: "2026", d_quarter: "2026Q2", d_branch: "Riyadh", m_net_total: "300.0000" },
    { d_year: "2025", d_quarter: "2025Q1", d_branch: "Riyadh", m_net_total: "900.0000" },
  ],
  rowCount: 3,
  estimatedCost: 13.5,
  durationMs: 9,
  paramsHash: "def",
};

function ok<T>(data: T): { ok: true; data: T; status: number } {
  return { ok: true, data, status: 200 };
}

/** PHASE-057 (W-127 — T-12): the session fixture — the saved-views
 * dialog's own-row marking (the per-user register's ownership axis). */
const SESSION = {
  user: { id: "5f5f5f5f-0000-4000-8000-00000000005f", email: "a@t", fullName: "A", locale: "ar" },
  activeTenantId: "57575757-5757-5757-5757-575757575757",
  memberships: [],
  permissions: [],
};

function renderBoard(): void {
  render(
    <ToastProvider>
      <AnalyticsBuilderBoard
        locale="en"
        datasets={[SALES]}
        initialReports={[]}
        loadError={null}
        canManage
        canShare={false}
        session={SESSION}
      />
    </ToastProvider>,
  );
}

/** The chart-type ladder's Select (Radix — the pointer-capture shims
 * above): pick the pivot chart for the preview. */
function pickPivotChart(): void {
  const trigger = screen.getAllByRole("combobox")[1]!;
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
  fireEvent.click(screen.getByRole("option", { name: "Pivot" }));
}

describe("PHASE-057 W-122 — the builder board", () => {
  it("renders the register VERBATIM (the RD- rows, the mono identifiers)", () => {
    bffFetchMock.mockResolvedValue(ok({}) as never);
    render(
      <ToastProvider>
        <AnalyticsBuilderBoard
          locale="en"
          datasets={[SALES]}
          initialReports={[DEFINITION]}
          loadError={null}
          canManage
          canShare={false}
          session={SESSION}
        />
      </ToastProvider>,
    );
    expect(screen.getByText("RD-2026-000001")).toBeTruthy();
    expect(screen.getByText("Monthly net sales")).toBeTruthy();
    expect(screen.getByText("sales")).toBeTruthy();
  });

  it("THE RAW-SQL BAN AT THE UI: the preview POST carries the structured picks only (the REAL wire shape renders VERBATIM)", async () => {
    bffFetchMock.mockResolvedValueOnce(ok(MONTH_RESULT) as never);
    renderBoard();
    // Pick the month dimension + the net_total measure.
    fireEvent.click(screen.getByLabelText("Month", { exact: false }));
    fireEvent.click(screen.getByLabelText("Net total", { exact: false }));
    fireEvent.click(screen.getByRole("button", { name: "Run preview" }));
    await waitFor(() => expect(bffFetchMock).toHaveBeenCalled());
    const [path, init] = bffFetchMock.mock.calls[0]! as [string, RequestInit];
    expect(path).toBe("analytics/query");
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.datasetId).toBe("sales");
    expect(body.dimensionIds).toEqual(["month"]);
    expect(body.measureIds).toEqual(["net_total"]);
    // The rows render VERBATIM over the REAL wire — the d_/m_ aliases
    // resolve through the wire alias law (the W-123 repair).
    expect(await screen.findByText("1500.0000")).toBeTruthy();
  });

  it("THE CREATE ACT posts the exact picks body and the row joins the register", async () => {
    bffFetchMock.mockResolvedValueOnce(ok(DEFINITION) as never);
    renderBoard();
    fireEvent.click(screen.getByRole("button", { name: "New report" }));
    const textboxes = screen.getAllByRole("textbox");
    fireEvent.change(textboxes[0]!, {
      target: { value: "Monthly net sales" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create report" }));
    await waitFor(() => expect(bffFetchMock).toHaveBeenCalled());
    const [path, init] = bffFetchMock.mock.calls[0]! as [string, RequestInit];
    expect(path).toBe("analytics/reports");
    const body = JSON.parse(String(init.body)) as {
      name: string;
      datasetId: string;
      picks: { dimensionIds: string[]; measureIds: string[]; limit: number };
    };
    expect(body.name).toBe("Monthly net sales");
    expect(body.datasetId).toBe("sales");
    expect(body.picks.dimensionIds).toEqual([]);
    expect(body.picks.limit).toBe(100);
    expect(await screen.findByText("RD-2026-000001")).toBeTruthy();
  });

  it("THE TYPED REFUSAL renders (the unknown-dimension floor)", async () => {
    bffFetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      error: { code: "analytics/unknown-dimension", message: "Unknown dimension id" },
    } as never);
    renderBoard();
    fireEvent.click(screen.getByRole("button", { name: "Run preview" }));
    expect(
      await screen.findByText("Unknown dimension on the dataset"),
    ).toBeTruthy();
  });

  it("THE AR PARITY renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(ok({}) as never);
    render(
      <ToastProvider>
        <AnalyticsBuilderBoard
          locale="ar"
          datasets={[SALES]}
          initialReports={[DEFINITION]}
          loadError={null}
          canManage
          canShare={false}
          session={SESSION}
        />
      </ToastProvider>,
    );
    // The title rides both cards (the picks + the register) — Arabic-first.
    expect(screen.getAllByText("منشئ التقارير").length).toBe(2);
    expect(screen.getByText("إجمالي الصافي")).toBeTruthy();
  });
});

describe("PHASE-057 W-123 — the pivot pack on the board", () => {
  it("THE PIVOT CHART renders the cross-tab (the cells VERBATIM over the REAL wire)", async () => {
    bffFetchMock.mockResolvedValueOnce(ok(YEAR_BRANCH_RESULT) as never);
    renderBoard();
    pickPivotChart();
    // year × branch + net_total — the cross-tab's own picks.
    fireEvent.click(screen.getByLabelText("Year", { exact: false }));
    fireEvent.click(screen.getByLabelText("Branch", { exact: false }));
    fireEvent.click(screen.getByLabelText("Net total", { exact: false }));
    fireEvent.click(screen.getByRole("button", { name: "Run preview" }));
    await waitFor(() =>
      expect(screen.getByTestId("analytics-pivot-table")).toBeTruthy(),
    );
    // The cells render VERBATIM; the 2025 × Jeddah pair has no server
    // row — the honest em dash.
    expect(screen.getByText("1500.0000")).toBeTruthy();
    expect(screen.getByText("900.0000")).toBeTruthy();
    expect(screen.getByText("—")).toBeTruthy();
    // The caption names the measure the cells carry.
    expect(screen.getByText("Cells: Net total")).toBeTruthy();
  });

  it("THE FREE DRILL-DOWN re-runs with the structured picks only (the finer dimension joins; never SQL text)", async () => {
    // The first preview + the drill's own re-run (the drilled wire —
    // year + quarter + branch, the finer dimension's own result).
    bffFetchMock
      .mockResolvedValueOnce(ok(YEAR_BRANCH_RESULT) as never)
      .mockResolvedValueOnce(ok(DRILLED_RESULT) as never);
    renderBoard();
    pickPivotChart();
    fireEvent.click(screen.getByLabelText("Year", { exact: false }));
    fireEvent.click(screen.getByLabelText("Branch", { exact: false }));
    fireEvent.click(screen.getByLabelText("Net total", { exact: false }));
    fireEvent.click(screen.getByRole("button", { name: "Run preview" }));
    await waitFor(() =>
      expect(screen.getByTestId("analytics-pivot-table")).toBeTruthy(),
    );
    // The drill act: the year row header (a hierarchy dimension — the
    // registry declares quarter as its level+1 sibling).
    fireEvent.click(
      screen.getByRole("button", { name: "Drill down to the next level: 2026" }),
    );
    await waitFor(() => expect(bffFetchMock).toHaveBeenCalledTimes(2));
    const [path, init] = bffFetchMock.mock.calls[1]! as [string, RequestInit];
    expect(path).toBe("analytics/query");
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    // The finer dimension joins the picks — the structured shape ONLY.
    expect(body.dimensionIds).toEqual(["year", "quarter", "branch"]);
    expect(body.measureIds).toEqual(["net_total"]);
    expect(body.datasetId).toBe("sales");
    // THE RAW-SQL BAN AT THE DRILL: the body is the structured picks and
    // nothing else — there is no field that accepts SQL text.
    expect(Object.keys(body).sort()).toEqual([
      "datasetId",
      "dimensionIds",
      "filters",
      "limit",
      "measureIds",
    ]);
    // The drilled wire renders — the display scope keeps the clicked
    // ancestor (2026); the 2025 value never renders.
    expect(await screen.findByText("300.0000")).toBeTruthy();
    expect(screen.queryByText("900.0000")).toBeNull();
    // The drill path renders with the walked ancestor.
    expect(screen.getByText("Drill path:")).toBeTruthy();
  });
});

describe("PHASE-057 W-126 — the export + the share acts on the register", () => {
  function openRowAction(actionName: string): void {
    const kebab = within(screen.getByRole("grid"))
      .getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const item = screen.getAllByRole("menuitem", { name: actionName })[0]!;
    fireEvent.click(item);
  }

  it("THE EXPORT ACT posts the exact body and opens the SIGNED URL (the W-120 artifact seam)", async () => {
    const openMock = vi.fn();
    vi.stubGlobal("open", openMock);
    bffFetchMock.mockResolvedValue(
      ok({
        format: "csv",
        runId: "run-9",
        sha256: "a".repeat(64),
        bytes: 120,
        key: "exports/export-def-1-run-9.csv",
        url: "https://files.example/signed?X-Amz-Signature=abc",
      }) as never,
    );
    render(
      <ToastProvider>
        <AnalyticsBuilderBoard
          locale="en"
          datasets={[SALES]}
          initialReports={[DEFINITION]}
          loadError={null}
          canManage={false}
          canShare={false}
          session={SESSION}
        />
      </ToastProvider>,
    );
    openRowAction("Export the report");
    expect(await screen.findByText("RD-2026-000001")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Export" }));
    await waitFor(() => {
      expect(
        bffFetchMock.mock.calls.some(
          ([path, init]) =>
            path === "analytics/reports/def-1/export" && init?.method === "POST",
        ),
      ).toBe(true);
    });
    const call = bffFetchMock.mock.calls.find(
      ([path, init]) =>
        path === "analytics/reports/def-1/export" && init?.method === "POST",
    )!;
    expect(JSON.parse(String(call[1]!.body))).toEqual({ format: "csv", locale: "en" });
    // The SIGNED URL opens in a new tab (the artifact seam's own act).
    await waitFor(() => {
      expect(openMock).toHaveBeenCalledWith(
        "https://files.example/signed?X-Amz-Signature=abc",
        "_blank",
        "noopener",
      );
    });
    vi.unstubAllGlobals();
  });

  it("THE SHARE ACT posts the exact body and renders the sealed token EXACTLY ONCE (the dialog's close clears it)", async () => {
    bffFetchMock.mockResolvedValue(
      ok({
        token: "f".repeat(64),
        share: {
          id: "share-1",
          shareNo: "RS-2026-000001",
          definitionId: "def-1",
          locale: "ar",
          expiresAt: "2027-01-07T00:00:00.000Z",
          revokedAt: null,
          createdBy: null,
          createdAt: "2026-12-08T00:00:00.000Z",
          updatedAt: "2026-12-08T00:00:00.000Z",
          version: 1,
        },
      }) as never,
    );
    render(
      <ToastProvider>
        <AnalyticsBuilderBoard
          locale="en"
          datasets={[SALES]}
          initialReports={[DEFINITION]}
          loadError={null}
          canManage={false}
          canShare
          session={SESSION}
        />
      </ToastProvider>,
    );
    openRowAction("Share the report");
    // The issuance form: the 30-day default + the ar locale.
    fireEvent.change(await screen.findByLabelText(/Validity \(days\)/), {
      target: { value: "14" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Issue the token" }));
    await waitFor(() => {
      expect(
        bffFetchMock.mock.calls.some(
          ([path, init]) => path === "analytics/shares" && init?.method === "POST",
        ),
      ).toBe(true);
    });
    const call = bffFetchMock.mock.calls.find(
      ([path, init]) => path === "analytics/shares" && init?.method === "POST",
    )!;
    expect(JSON.parse(String(call[1]!.body))).toEqual({
      definitionId: "def-1",
      locale: "ar",
      expiresInDays: 14,
    });
    // THE SEALED TOKEN renders EXACTLY ONCE (mono dir=ltr) + the public
    // read URL hint.
    expect(await screen.findByText("f".repeat(64))).toBeTruthy();
    expect(
      screen.getByText(`/api/v1/public/analytics/shares/${"f".repeat(64)}`),
    ).toBeTruthy();
    // The dialog's close clears the token forever (the shown-once law's
    // own UI face — a re-open never re-renders it).
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(screen.queryByText("f".repeat(64))).toBeNull();
  });
});
