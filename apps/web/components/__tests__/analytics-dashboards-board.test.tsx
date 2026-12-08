/**
 * PHASE-057 (W-124 — T-09, D-16) THE DASHBOARDS BOARD's component tests
 * (the payment-links-board pattern):
 *
 * - THE RESOLVED LAYOUT renders VERBATIM (the widgets + the axis source —
 *   the resolution's own truth, never a silent fallback).
 * - THE SAVE ACT posts the exact widgets body (the structured widget
 *   shape — the closed-catalog refs ride the ids, never SQL text).
 * - THE KPI TILE renders the honest reads (the latest MATERIALIZED
 *   snapshot + the target; a no-snapshot tile renders the honest EMPTY
 *   wording — never a fabricated zero).
 * - THE REPORT WIDGET renders the rows VERBATIM over the REAL wire (the
 *   d_/m_ alias law — W-123) + THE DRAG REORDER re-flows the slots the
 *   save posts.
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type {
  DashboardCatalogView,
  DashboardWidgetRunView,
  KpiTileView,
} from "../../lib/api-types";
import { AnalyticsDashboardsBoard } from "../analytics-dashboards-board";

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

const CATALOG: DashboardCatalogView = {
  reports: [
    {
      id: "11111111-1111-4111-8111-111111111111",
      definitionNo: "RD-2026-000001",
      name: "Monthly net sales",
      nameAr: "صافي المبيعات الشهري",
      chartType: "table",
    },
  ],
  kpis: [
    {
      id: "22222222-2222-4222-8222-222222222222",
      kpiNo: "KPI-2026-000001",
      key: "sales.net.monthly",
      name: "Monthly net",
      nameAr: "الصافي الشهري",
    },
  ],
};

const TILE: KpiTileView = {
  kpi: {
    id: "22222222-2222-4222-8222-222222222222",
    kpiNo: "KPI-2026-000001",
    key: "sales.net.monthly",
    name: "Monthly net",
    nameAr: "الصافي الشهري",
    datasetId: "sales",
    measureId: "net_total",
    targetValue: "1000.0000",
    direction: "HIGHER_IS_BETTER",
    periodGrain: "MONTH",
    active: true,
  },
  current: {
    id: "33333333-3333-4333-8333-333333333333",
    kpiId: "22222222-2222-4222-8222-222222222222",
    periodStart: "2026-02-01",
    periodEnd: "2026-02-28",
    value: "250.0000",
    targetValue: "1000.0000",
    status: "OK",
    errorDetail: null,
    computedAt: "2026-02-28T23:00:00.000Z",
  },
  trend: [
    {
      id: "44444444-4444-4444-8444-444444444444",
      kpiId: "22222222-2222-4222-8222-222222222222",
      periodStart: "2026-01-01",
      periodEnd: "2026-01-31",
      value: "1500.0000",
      targetValue: "1000.0000",
      status: "OK",
      errorDetail: null,
      computedAt: "2026-01-31T23:00:00.000Z",
    },
    {
      id: "33333333-3333-4333-8333-333333333333",
      kpiId: "22222222-2222-4222-8222-222222222222",
      periodStart: "2026-02-01",
      periodEnd: "2026-02-28",
      value: "250.0000",
      targetValue: "1000.0000",
      status: "OK",
      errorDetail: null,
      computedAt: "2026-02-28T23:00:00.000Z",
    },
  ],
};

const RUN: DashboardWidgetRunView = {
  definitionId: "11111111-1111-4111-8111-111111111111",
  runId: "55555555-5555-4555-8555-555555555555",
  status: "SUCCEEDED",
  result: {
    columns: [
      { id: "month", kind: "dimension", label: { ar: "الشهر", en: "Month" }, dataType: "text" },
      { id: "net_total", kind: "measure", label: { ar: "إجمالي الصافي", en: "Net total" }, dataType: "text" },
    ],
    rows: [{ d_month: "2026-01", m_net_total: "1500.0000" }],
    rowCount: 1,
    estimatedCost: 12.5,
    durationMs: 8,
    paramsHash: "abc",
  },
};

function ok<T>(data: T): { ok: true; data: T; status: number } {
  return { ok: true, data, status: 200 };
}

/** The default fetch routing: the tile read + the widget run. */
function mockDataReads(): void {
  bffFetchMock.mockImplementation(async (path: string) => {
    if (path.includes("analytics/dashboards/tiles/")) {
      return ok(TILE) as never;
    }
    if (path.includes("/run")) {
      return ok(RUN) as never;
    }
    return ok({}) as never;
  });
}

function renderBoard(
  layout: { axis: "USER" | "ROLE" | "EMPTY"; name: string | null; widgets: Parameters<typeof AnalyticsDashboardsBoard>[0]["layout"]["widgets"] },
): void {
  render(
    <ToastProvider>
      <AnalyticsDashboardsBoard
        locale="en"
        catalog={CATALOG}
        layout={layout}
        loadError={null}
      />
    </ToastProvider>,
  );
}

describe("PHASE-057 W-124 — the dashboards board", () => {
  it("THE RESOLVED LAYOUT renders VERBATIM (the widgets + the axis source)", async () => {
    mockDataReads();
    renderBoard({
      axis: "ROLE",
      name: "The manager board",
      widgets: [
        { type: "kpi", kpiId: CATALOG.kpis[0]!.id, w: 3, x: 0, y: 0 },
        { type: "report", reportId: CATALOG.reports[0]!.id, w: 6, x: 3, y: 0 },
      ],
    });
    // The axis names the source (the resolution's own truth).
    expect(screen.getByText(/Source: Role template/)).toBeTruthy();
    // The widgets render with their catalog names (the palette's own
    // Select trigger carries the same names — the assertions accept
    // both renderings).
    expect(screen.getAllByText("Monthly net").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Monthly net sales").length).toBeGreaterThan(0);
    // The KPI tile's honest current + target arrive.
    expect(await screen.findByText("250.0000")).toBeTruthy();
    expect(screen.getByText(/1000.0000/)).toBeTruthy();
    // The report widget's rows render VERBATIM (the d_/m_ wire aliases).
    expect(await screen.findByText("1500.0000")).toBeTruthy();
  });

  it("THE SAVE ACT posts the exact widgets body (the structured shape only)", async () => {
    mockDataReads();
    renderBoard({ axis: "EMPTY", name: null, widgets: [] });
    // Add a report widget + a KPI tile from the palette (the defaults).
    fireEvent.click(screen.getByRole("button", { name: "Add report widget" }));
    fireEvent.click(screen.getByRole("button", { name: "Add KPI tile" }));
    fireEvent.click(screen.getByRole("button", { name: "Save board" }));
    await waitFor(() =>
      expect(
        bffFetchMock.mock.calls.some(([path]) => path === "analytics/dashboards/layout" && true),
      ).toBe(true),
    );
    const call = bffFetchMock.mock.calls.find(
      ([path, init]) => path === "analytics/dashboards/layout" && init?.method === "PUT",
    );
    expect(call).toBeDefined();
    const body = JSON.parse(String(call![1]!.body)) as {
      name: string;
      widgets: Array<Record<string, unknown>>;
    };
    // The structured widget shape ONLY — the closed-catalog refs ride the
    // ids; there is no SQL text anywhere (the raw-SQL ban's own face).
    expect(body.name).toBe("My board");
    expect(body.widgets).toEqual([
      { type: "report", reportId: CATALOG.reports[0]!.id, w: 6, x: 0, y: 0 },
      { type: "kpi", kpiId: CATALOG.kpis[0]!.id, w: 3, x: 6, y: 0 },
    ]);
  });

  it("THE KPI TILE renders the honest EMPTY (no snapshot yet — never a fabricated zero)", async () => {
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path.includes("analytics/dashboards/tiles/")) {
        return ok({ ...TILE, current: null, trend: [] }) as never;
      }
      return ok({}) as never;
    });
    renderBoard({
      axis: "USER",
      name: "My board",
      widgets: [{ type: "kpi", kpiId: CATALOG.kpis[0]!.id, w: 3, x: 0, y: 0 }],
    });
    expect(
      await screen.findByText("No snapshot yet — awaiting the materialization sweep"),
    ).toBeTruthy();
  });

  it("THE DRAG REORDER re-flows the slots the save posts", async () => {
    mockDataReads();
    renderBoard({
      axis: "USER",
      name: "My board",
      widgets: [
        { type: "kpi", kpiId: CATALOG.kpis[0]!.id, w: 3, x: 0, y: 0 },
        { type: "report", reportId: CATALOG.reports[0]!.id, w: 6, x: 3, y: 0 },
      ],
    });
    // Drag the report widget (index 1) onto the KPI tile (index 0) — the
    // report takes the first slot, the KPI flows to the next free one.
    const target = document.querySelector('[data-widget-index="0"]');
    expect(target).not.toBeNull();
    fireEvent.drop(target!, {
      dataTransfer: { getData: () => "1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save board" }));
    await waitFor(() => {
      const call = bffFetchMock.mock.calls.find(
        ([path, init]) => path === "analytics/dashboards/layout" && init?.method === "PUT",
      );
      expect(call).toBeDefined();
    });
    const call = bffFetchMock.mock.calls.find(
      ([path, init]) => path === "analytics/dashboards/layout" && init?.method === "PUT",
    )!;
    const body = JSON.parse(String(call[1]!.body)) as {
      widgets: Array<Record<string, unknown>>;
    };
    expect(body.widgets[0]).toMatchObject({ type: "report", x: 0, y: 0 });
    expect(body.widgets[1]).toMatchObject({ type: "kpi", x: 6, y: 0 });
  });

  it("THE AR PARITY renders Arabic-first (+ the publish act posts the role key)", async () => {
    mockDataReads();
    render(
      <ToastProvider>
        <AnalyticsDashboardsBoard
          locale="ar"
          catalog={CATALOG}
          layout={{
            axis: "ROLE",
            name: "لوحة المديرين",
            widgets: [{ type: "kpi", kpiId: CATALOG.kpis[0]!.id, w: 3, x: 0, y: 0 }],
          }}
          loadError={null}
        />
      </ToastProvider>,
    );
    expect(screen.getByText("لوحات المعلومات")).toBeTruthy();
    expect(screen.getByText(/المصدر: قالب الدور/)).toBeTruthy();
    // The catalog's Arabic names render (the AR-first pick — the palette
    // trigger and the widget title both carry them).
    expect((await screen.findAllByText("الصافي الشهري")).length).toBeGreaterThan(0);
    // The publish act: the role key + the exact widgets body.
    const inputs = screen.getAllByRole("textbox");
    // [board name, role key] — the publish key is the last input.
    fireEvent.change(inputs[inputs.length - 1]!, {
      target: { value: "manager" },
    });
    fireEvent.click(screen.getByRole("button", { name: "نشر كقالب دور" }));
    await waitFor(() => {
      expect(
        bffFetchMock.mock.calls.some(
          ([path, init]) =>
            path === "analytics/dashboards/role-layouts/manager" && init?.method === "PUT",
        ),
      ).toBe(true);
    });
    const call = bffFetchMock.mock.calls.find(
      ([path, init]) =>
        path === "analytics/dashboards/role-layouts/manager" && init?.method === "PUT",
    )!;
    const body = JSON.parse(String(call[1]!.body)) as {
      name: string;
      widgets: Array<Record<string, unknown>>;
    };
    expect(body.widgets).toEqual([
      { type: "kpi", kpiId: CATALOG.kpis[0]!.id, w: 3, x: 0, y: 0 },
    ]);
  });
});
