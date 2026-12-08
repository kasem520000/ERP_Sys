/**
 * PHASE-057 (W-125 — T-10, D-13/D-14) THE COMPARISON BOARD's component
 * tests (the payment-links-board pattern):
 *
 * - THE VARIANCE TABLE renders VERBATIM (the sides' own values + the
 *   SERVER's decimal-safe variance strings with the sign-following tint;
 *   a value missing on a side renders the honest dash — never a
 *   fabricated zero).
 * - THE RUN ACT posts the exact structured body (the period windows as
 *   structured filter picks + the WHAT-IF scenario's label — there is
 *   no field that accepts SQL text, the raw-SQL ban's own face).
 * - THE COMPANY MODE posts the branch ids as the structured branch
 *   filter + renders the same-tenant honesty hint (never cross-tenant).
 * - THE ANNOTATE ACT posts the exact typed body (the side + the rowKey +
 *   the note — PP-23) and the pinned list renders verbatim.
 * - THE AR PARITY renders Arabic-first + THE BENCHMARK PLACEHOLDER
 *   (D-14 — the PLACEHOLDER-marked input, no fabricated data).
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type {
  ComparisonAnnotationView,
  ComparisonRunView,
  ReportDefinitionView,
} from "../../lib/api-types";
import { AnalyticsCompareBoard } from "../analytics-compare-board";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const bffFetchMock = vi.mocked(bffFetch);

// jsdom lacks the PointerEvent + pointer-capture APIs Radix Select needs
// to open its listbox (the standard Radix+jsdom workaround — documented
// upstream); without these the trigger's pointerDown never opens.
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
  // jsdom lacks scrollIntoView too — Radix Select scrolls the selected
  // option into view on open (the same workaround class).
  if (!Element.prototype.scrollIntoView) {
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      value: () => {},
      writable: true,
      configurable: true,
    });
  }
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const REPORT: ReportDefinitionView = {
  id: "11111111-1111-4111-8111-111111111111",
  definitionNo: "RD-2026-000001",
  name: "Monthly net sales",
  nameAr: "صافي المبيعات الشهري",
  datasetId: "sales",
  picks: {
    dimensionIds: ["branch"],
    measureIds: ["net_total"],
    filters: [],
    limit: 100,
  },
  paramDefaults: {},
  chartType: "table",
  annotations: [],
  createdBy: null,
  updatedBy: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  version: 1,
};

const BRANCHES = [
  { id: "58585858-0000-4000-8000-000000000001", name: "HQ" },
  { id: "58585858-0000-4000-8000-000000000014", name: "Store 2" },
];

const COMPARISON: ComparisonRunView = {
  definitionId: REPORT.id,
  dimensionIds: ["branch"],
  measureIds: ["net_total"],
  baseline: {
    label: "January 2026",
    runId: "55555555-5555-4555-8555-555555555555",
    status: "SUCCEEDED",
    result: {
      columns: [
        { id: "branch", kind: "dimension", label: { ar: "الفرع", en: "Branch" }, dataType: "text" },
        { id: "net_total", kind: "measure", label: { ar: "إجمالي الصافي", en: "Net total" }, dataType: "text" },
      ],
      rows: [{ d_branch: "HQ", m_net_total: "1500.0000" }],
      rowCount: 1,
      estimatedCost: 12.5,
      durationMs: 8,
      paramsHash: "abc",
    },
  },
  alternate: {
    label: "what-if: February",
    runId: "66666666-6666-4666-8666-666666666666",
    status: "SUCCEEDED",
    result: {
      columns: [
        { id: "branch", kind: "dimension", label: { ar: "الفرع", en: "Branch" }, dataType: "text" },
        { id: "net_total", kind: "measure", label: { ar: "إجمالي الصافي", en: "Net total" }, dataType: "text" },
      ],
      rows: [{ d_branch: "HQ", m_net_total: "250.0000" }],
      rowCount: 1,
      estimatedCost: 11.5,
      durationMs: 7,
      paramsHash: "def",
    },
  },
  variance: [
    {
      rowKey: "HQ",
      cells: {
        net_total: {
          baselineValue: "1500.0000",
          alternateValue: "250.0000",
          absVariance: "-1250.0000",
          pctVariance: "-83.3333",
        },
      },
    },
    {
      rowKey: "Store 2",
      cells: {
        net_total: {
          baselineValue: null,
          alternateValue: "300.0000",
          absVariance: null,
          pctVariance: null,
        },
      },
    },
  ],
};

const ANNOTATION: ComparisonAnnotationView = {
  id: "77777777-7777-4777-8777-777777777777",
  side: "BASELINE",
  rowKey: "HQ",
  note: "January carried the discount campaign",
  createdAt: "2026-12-08T00:00:00.000Z",
  createdBy: null,
};

function ok<T>(data: T): { ok: true; data: T; status: number } {
  return { ok: true, data, status: 200 };
}

/** The default fetch routing: the run + the annotations read. */
function mockDataReads(): void {
  bffFetchMock.mockImplementation(async (path: string, init?: { method?: string }) => {
    if (path === "analytics/comparisons/run" && init?.method === "POST") {
      return ok(COMPARISON) as never;
    }
    if (path.includes("/annotations") && init?.method === undefined) {
      return ok({ annotations: [] }) as never;
    }
    return ok({}) as never;
  });
}

function renderBoard(locale: "en" | "ar" = "en"): void {
  render(
    <ToastProvider>
      <AnalyticsCompareBoard
        locale={locale}
        reports={[REPORT]}
        branches={BRANCHES}
        loadError={null}
      />
    </ToastProvider>,
  );
}

/** Fill the four period window inputs (the baseline first, the alternate
 * after — the DOM order the sides render in; the locale's own labels). */
function fillPeriods(
  baseline: [string, string],
  alternate: [string, string],
  labels: [string, string] = ["Date from", "Date to"],
): void {
  const froms = screen.getAllByLabelText(labels[0]);
  const tos = screen.getAllByLabelText(labels[1]);
  fireEvent.change(froms[0]!, { target: { value: baseline[0] } });
  fireEvent.change(tos[0]!, { target: { value: baseline[1] } });
  fireEvent.change(froms[1]!, { target: { value: alternate[0] } });
  fireEvent.change(tos[1]!, { target: { value: alternate[1] } });
}

describe("PHASE-057 W-125 — the comparison board", () => {
  it("THE VARIANCE TABLE renders VERBATIM (the sides' values + the server's variance strings + the honest dash)", async () => {
    mockDataReads();
    renderBoard();
    fillPeriods(["2026-01-01", "2026-01-31"], ["2026-02-01", "2026-02-28"]);
    fireEvent.click(screen.getByRole("button", { name: "Compare" }));

    // The variance rows render: the rowKey mono + the sides' own values
    // VERBATIM (the wire's numeric strings, never reformatted). The rowKey
    // renders on BOTH the variance table and the sides' own tables — the
    // findAllByText accepts every rendering.
    expect((await screen.findAllByText("HQ")).length).toBeGreaterThan(0);
    // The value renders on the variance table AND the side's own table —
    // every rendering accepted.
    expect(screen.getAllByText("1500.0000").length).toBeGreaterThan(0);
    expect(screen.getAllByText("250.0000").length).toBeGreaterThan(0);
    // THE SERVER's variance strings render verbatim (the abs + the pct
    // with the % suffix).
    expect(screen.getByText("-1250.0000")).toBeTruthy();
    expect(screen.getByText("-83.3333%")).toBeTruthy();
    // THE HONEST DASH: the row missing on the baseline renders the dash —
    // never a fabricated zero.
    expect(screen.getByText("Store 2")).toBeTruthy();
    expect(screen.getByText("300.0000")).toBeTruthy();
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(3);
    // THE SIDES' OWN ROWS render side by side (the same wire envelope,
    // the d_/m_ alias law).
    expect(screen.getByText("The results side by side")).toBeTruthy();
    expect(screen.getByText("January 2026")).toBeTruthy();
    expect(screen.getByText("what-if: February")).toBeTruthy();
  });

  it("THE RUN ACT posts the exact structured body (the period windows as structured picks + the what-if label — never SQL text)", async () => {
    mockDataReads();
    renderBoard();
    // The what-if scenario's own name on the alternate side.
    fireEvent.change(screen.getByLabelText("The baseline side's name"), {
      target: { value: "January 2026" },
    });
    fireEvent.change(screen.getByLabelText("The alternate side's name"), {
      target: { value: "what-if: February" },
    });
    fillPeriods(["2026-01-01", "2026-01-31"], ["2026-02-01", "2026-02-28"]);
    fireEvent.click(screen.getByRole("button", { name: "Compare" }));

    await waitFor(() =>
      expect(
        bffFetchMock.mock.calls.some(
          ([path, init]) => path === "analytics/comparisons/run" && init?.method === "POST",
        ),
      ).toBe(true),
    );
    const call = bffFetchMock.mock.calls.find(
      ([path, init]) => path === "analytics/comparisons/run" && init?.method === "POST",
    );
    expect(call).toBeDefined();
    const body = JSON.parse(String(call![1]!.body)) as {
      definitionId: string;
      baseline: { label: string; filters: unknown };
      alternate: { label: string; filters: unknown };
    };
    // The structured shape ONLY — the date windows ride the SAME filter
    // picks the builder rides; there is no SQL text anywhere (the
    // raw-SQL ban's own face at the comparison seam).
    expect(body).toEqual({
      definitionId: REPORT.id,
      baseline: {
        label: "January 2026",
        filters: [
          { filterId: "date_from", operator: "gte", values: ["2026-01-01"] },
          { filterId: "date_to", operator: "lte", values: ["2026-01-31"] },
        ],
      },
      alternate: {
        label: "what-if: February",
        filters: [
          { filterId: "date_from", operator: "gte", values: ["2026-02-01"] },
          { filterId: "date_to", operator: "lte", values: ["2026-02-28"] },
        ],
      },
    });
  });

  it("THE COMPANY MODE posts the branch ids as the structured branch filter + renders the same-tenant honesty hint", async () => {
    mockDataReads();
    renderBoard();
    // Switch the axis to the company mode (the Radix select's jsdom
    // workaround — focus + Enter opens the listbox).
    const modeSelect = screen.getByRole("combobox", { name: /comparison axis/i });
    modeSelect.focus();
    fireEvent.keyDown(modeSelect, { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: /Two companies/ }));
    // The same-tenant honesty hint renders (never cross-tenant).
    expect(screen.getByText(/stays WITHIN the tenant/)).toBeTruthy();
    // Pick the two same-tenant companies.
    const branchSelects = screen.getAllByRole("combobox", { name: /branch \/ company/i });
    branchSelects[0]!.focus();
    fireEvent.keyDown(branchSelects[0]!, { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "HQ" }));
    const branchSelectsAfter = screen.getAllByRole("combobox", { name: /branch \/ company/i });
    branchSelectsAfter[1]!.focus();
    fireEvent.keyDown(branchSelectsAfter[1]!, { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "Store 2" }));
    fireEvent.click(screen.getByRole("button", { name: "Compare" }));

    await waitFor(() =>
      expect(
        bffFetchMock.mock.calls.some(
          ([path, init]) => path === "analytics/comparisons/run" && init?.method === "POST",
        ),
      ).toBe(true),
    );
    const call = bffFetchMock.mock.calls.find(
      ([path, init]) => path === "analytics/comparisons/run" && init?.method === "POST",
    );
    const body = JSON.parse(String(call![1]!.body)) as {
      baseline: { label: string; filters: Array<{ filterId: string; operator: string; values: string[] }> };
      alternate: { label: string; filters: Array<{ filterId: string; operator: string; values: string[] }> };
    };
    // The branch ids ride the structured branch filter — the same-tenant
    // companies compared adjacently, never cross-tenant.
    expect(body.baseline.filters).toEqual([
      { filterId: "branch", operator: "eq", values: [BRANCHES[0]!.id] },
    ]);
    expect(body.alternate.filters).toEqual([
      { filterId: "branch", operator: "eq", values: [BRANCHES[1]!.id] },
    ]);
    // The default labels ride the branch names (the user's own naming
    // stays optional).
    expect(body.baseline.label).toBe("HQ");
    expect(body.alternate.label).toBe("Store 2");
  });

  it("THE ANNOTATE ACT posts the exact typed body (side + rowKey + note — PP-23) and the pinned list renders verbatim", async () => {
    bffFetchMock.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path === "analytics/comparisons/run" && init?.method === "POST") {
        return ok(COMPARISON) as never;
      }
      if (path.endsWith("/annotations") && init?.method === "POST") {
        return ok(ANNOTATION) as never;
      }
      if (path.includes("/annotations")) {
        return ok({ annotations: [] }) as never;
      }
      return ok({}) as never;
    });
    renderBoard();
    fillPeriods(["2026-01-01", "2026-01-31"], ["2026-02-01", "2026-02-28"]);
    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    // The variance table must be rendered before the row action opens.
    expect((await screen.findAllByText("HQ")).length).toBeGreaterThan(0);

    // Open the FIRST variance row's annotate action (the kebab menu's
    // jsdom workaround) — the variance table is the FIRST grid.
    const varianceGrid = screen.getAllByRole("grid")[0]!;
    const kebab = within(varianceGrid)
      .getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Annotate" }));

    // The dialog carries the row's own key (the mono chip) + the note
    // input; the rowKey now renders on the grid, the sides, AND the
    // dialog — every rendering accepted. The required note label carries
    // the FieldShell's own " *" marker.
    expect(screen.getAllByText("HQ").length).toBeGreaterThanOrEqual(3);
    fireEvent.change(await screen.findByLabelText(/The note/), {
      target: { value: "January carried the discount campaign" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Pin" }));

    await waitFor(() =>
      expect(
        bffFetchMock.mock.calls.some(
          ([path, init]) =>
            path === `analytics/comparisons/${REPORT.id}/annotations` &&
            init?.method === "POST",
        ),
      ).toBe(true),
    );
    const call = bffFetchMock.mock.calls.find(
      ([path, init]) =>
        path === `analytics/comparisons/${REPORT.id}/annotations` &&
        init?.method === "POST",
    );
    expect(JSON.parse(String(call![1]!.body))).toEqual({
      side: "BASELINE",
      rowKey: "HQ",
      note: "January carried the discount campaign",
    });
    // The pinned list renders the register's own entry verbatim.
    expect(await screen.findByText("January carried the discount campaign")).toBeTruthy();
  });

  it("THE AR PARITY renders Arabic-first + THE BENCHMARK PLACEHOLDER (no fabricated data)", async () => {
    mockDataReads();
    renderBoard("ar");
    fillPeriods(
      ["2026-01-01", "2026-01-31"],
      ["2026-02-01", "2026-02-28"],
      ["من تاريخ", "إلى تاريخ"],
    );
    fireEvent.click(screen.getByRole("button", { name: "قارنوا" }));
    // The Arabic-first faces render: the variance table's title and the
    // benchmark PLACEHOLDER hint (D-14's own letter — no fabricated
    // numbers, the input stays PLACEHOLDER-marked).
    expect(screen.getByText("جدول الفروقات")).toBeTruthy();
    expect(screen.getByText(/مدخل مُعلَّم PLACEHOLDER/)).toBeTruthy();
    // The benchmark title renders on the card AND the PLACEHOLDER input's
    // own label — every rendering accepted.
    expect(screen.getAllByText("المعايير الخارجية").length).toBeGreaterThan(0);
    expect((await screen.findAllByText("HQ")).length).toBeGreaterThan(0);
    expect(screen.getByText("-83.3333%")).toBeTruthy();
  });
});
