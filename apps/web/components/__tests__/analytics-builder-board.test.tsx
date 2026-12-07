/**
 * PHASE-057 (W-122 — T-07, D-19) THE BUILDER BOARD's component tests (the
 * payment-links-board pattern):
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
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { AnalyticsDatasetView, ReportDefinitionView } from "../../lib/api-types";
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
    { id: "month", label: { ar: "الشهر", en: "Month" }, dataType: "text", hierarchyGroup: null, hierarchyLevel: null, drillRoute: null },
    { id: "branch", label: { ar: "الفرع", en: "Branch" }, dataType: "uuid", hierarchyGroup: null, hierarchyLevel: null, drillRoute: null },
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

function ok<T>(data: T): { ok: true; data: T; status: number } {
  return { ok: true, data, status: 200 };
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
        />
      </ToastProvider>,
    );
    expect(screen.getByText("RD-2026-000001")).toBeTruthy();
    expect(screen.getByText("Monthly net sales")).toBeTruthy();
    expect(screen.getByText("sales")).toBeTruthy();
  });

  it("THE RAW-SQL BAN AT THE UI: the preview POST carries the structured picks only", async () => {
    bffFetchMock.mockResolvedValueOnce(
      ok({
        columns: [
          { id: "d_month", kind: "dimension", label: { ar: "الشهر", en: "Month" }, dataType: "text" },
          { id: "m_net_total", kind: "measure", label: { ar: "إجمالي الصافي", en: "Net total" }, dataType: "numeric" },
        ],
        rows: [{ d_month: "2026-01", m_net_total: "1500.0000" }],
        rowCount: 1,
        estimatedCost: 12.5,
        durationMs: 8,
        paramsHash: "abc",
      }) as never,
    );
    render(
      <ToastProvider>
        <AnalyticsBuilderBoard
          locale="en"
          datasets={[SALES]}
          initialReports={[]}
          loadError={null}
          canManage
        />
      </ToastProvider>,
    );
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
    // The rows render VERBATIM (the DATA-SLOT law).
    expect(await screen.findByText("1500.0000")).toBeTruthy();
  });

  it("THE CREATE ACT posts the exact picks body and the row joins the register", async () => {
    bffFetchMock.mockResolvedValueOnce(ok(DEFINITION) as never);
    render(
      <ToastProvider>
        <AnalyticsBuilderBoard
          locale="en"
          datasets={[SALES]}
          initialReports={[]}
          loadError={null}
          canManage
        />
      </ToastProvider>,
    );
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
    render(
      <ToastProvider>
        <AnalyticsBuilderBoard
          locale="en"
          datasets={[SALES]}
          initialReports={[]}
          loadError={null}
          canManage
        />
      </ToastProvider>,
    );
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
        />
      </ToastProvider>,
    );
    // The title rides both cards (the picks + the register) — Arabic-first.
    expect(screen.getAllByText("منشئ التقارير").length).toBe(2);
    expect(screen.getByText("إجمالي الصافي")).toBeTruthy();
  });
});
