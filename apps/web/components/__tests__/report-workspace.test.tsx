import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * PHASE-063 (W-232 — T-02, D-02; CR-33 DF-01): THE REPORT WORKSPACE'S
 * HIJRI-AWARE PERIOD FILTER — the parameter bar accepts a Hijri range
 * (the shipped table's own years + the canonical month names) and maps
 * it ONTO THE EXISTING dateFrom/dateTo params the report engine
 * already consumes: the filter NEVER creates a second engine (the
 * fiscal machinery stays Gregorian — D-02), and the family flag gates
 * the whole control (default OFF keeps an un-wired embed
 * byte-identical to today).
 */
import { ReportWorkspace } from "../../components/report-workspace";
import { bffFetch } from "../../lib/client-api";
import type { ReportRegistryItem } from "../../lib/api-types";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

const REGISTRY: readonly ReportRegistryItem[] = [
  {
    id: "test.report",
    title: { ar: "تقرير اختباري", en: "Test report" },
    category: "TEST",
    requiredPermission: "test.reports.view",
    version: 1,
    executionClass: "inline",
    exportFormats: ["csv"],
    semantics: "current",
  },
];

function renderWorkspace(overrides: Record<string, unknown> = {}): void {
  // The loose overrides bag spreads AFTER the required props — the
  // component's own required props are all provided above.
  render(
    <ReportWorkspace
      locale="en"
      registry={REGISTRY}
      initialRuns={[]}
      permissions={["test.reports.view"]}
      canExport={false}
      {...overrides}
    />,
  );
}

describe("PHASE-063 W-232 the report workspace's Hijri-aware period filter", () => {
  beforeAll(() => {
    // The ui Select (Radix) pointer-capture + scroll seams (the
    // grid-paste precedent's own mocks).
    if (!Element.prototype.hasPointerCapture) {
      Object.defineProperty(Element.prototype, "hasPointerCapture", {
        value: () => false,
        writable: true,
        configurable: true,
      });
    }
    if (!Element.prototype.setPointerCapture) {
      Object.defineProperty(Element.prototype, "setPointerCapture", {
        value: () => {},
        writable: true,
        configurable: true,
      });
    }
    if (!Element.prototype.releasePointerCapture) {
      Object.defineProperty(Element.prototype, "releasePointerCapture", {
        value: () => {},
        writable: true,
        configurable: true,
      });
    }
    if (typeof Element.prototype.scrollIntoView !== "function") {
      Object.defineProperty(Element.prototype, "scrollIntoView", {
        value: () => {},
        writable: true,
        configurable: true,
      });
    }
  });
  beforeEach(() => {
    bffFetchMock.mockReset();
    window.localStorage.clear();
  });
  afterEach(() => cleanup());

  it("the family flag OFF keeps the parameter bar byte-identical (no Hijri filter — the fail-closed floor)", async () => {
    const user = userEvent.setup();
    renderWorkspace({ hijriFamily: false });

    // A report is selected through the registry catalog.
    await waitFor(() => {
      expect(screen.getByText("Test report")).toBeTruthy();
    });
    await user.click(screen.getByText("Test report"));

    await waitFor(() => {
      expect(screen.getByText("Run report")).toBeTruthy();
    });
    expect(screen.queryByTestId("hijri-month-filter")).toBeNull();
  });

  it("the family flag ON renders the Hijri month filter; applying it maps the month's tabular window onto the EXISTING dateFrom/dateTo params", async () => {
    const user = userEvent.setup();
    renderWorkspace({ hijriFamily: true });

    await waitFor(() => {
      expect(screen.getByText("Test report")).toBeTruthy();
    });
    await user.click(screen.getByText("Test report"));

    const filter = await screen.findByTestId("hijri-month-filter");
    expect(filter).toBeTruthy();
    // The note's resting state is the D-02 boundary note.
    expect(screen.getByTestId("hijri-filter-note").textContent).toContain(
      "fiscal periods stay Gregorian",
    );

    // Pick Ramadan 1447 (= 2026-02-18 … 2026-03-19 in the shipped
    // tabular table) through the year + month Selects — the month's
    // window becomes the parameter bar's own dateFrom/dateTo values
    // (the engine's Gregorian range).
    await user.click(screen.getByRole("combobox", { name: /Hijri year/ }));
    await user.click(await screen.findByText("1447هـ"));
    await user.click(screen.getByRole("combobox", { name: /Hijri month/ }));
    await user.click(await screen.findByText("Ramadan"));
    await user.click(screen.getByRole("button", { name: "Apply Hijri month" }));

    await waitFor(() => {
      expect(screen.getByTestId("hijri-filter-note").textContent).toContain(
        "Ramadan 1447 AH: 2026-02-18 … 2026-03-19",
      );
    });
    // The dateFrom/dateTo inputs themselves now carry the mapped
    // Gregorian window (the engine's own params — the user-visible
    // truth, the DatePicker's controlled-value sync).
    const dateInputs = screen
      .getAllByRole("textbox")
      .map((input) => (input as HTMLInputElement).value)
      .filter((value) => value.startsWith("2026-"));
    expect(dateInputs).toContain("2026-02-18");
    expect(dateInputs).toContain("2026-03-19");
  });
});

describe("PHASE-063 W-243 the report workspace's numerals rendering (T-13, OA-01)", () => {
  beforeAll(() => {
    if (!Element.prototype.hasPointerCapture) {
      Object.defineProperty(Element.prototype, "hasPointerCapture", {
        value: () => false,
        writable: true,
        configurable: true,
      });
    }
    if (!Element.prototype.setPointerCapture) {
      Object.defineProperty(Element.prototype, "setPointerCapture", {
        value: () => {},
        writable: true,
        configurable: true,
      });
    }
    if (!Element.prototype.releasePointerCapture) {
      Object.defineProperty(Element.prototype, "releasePointerCapture", {
        value: () => {},
        writable: true,
        configurable: true,
      });
    }
    if (typeof Element.prototype.scrollIntoView !== "function") {
      Object.defineProperty(Element.prototype, "scrollIntoView", {
        value: () => {},
        writable: true,
        configurable: true,
      });
    }
  });
  beforeEach(() => {
    bffFetchMock.mockReset();
    window.localStorage.clear();
  });
  afterEach(() => cleanup());

  /** The run result: one numeric column (money), one date column, one
   * identifier column — the three classes the numerals laws govern
   * (numeric values map; ISO dates + identifiers stay ASCII), plus a
   * totals row. */
  const NUMERALS_ENVELOPE = {
    runId: "run-1",
    result: {
      reportId: "test.report",
      contractVersion: 1,
      runId: "run-1",
      paramsEcho: {},
      columns: [
        { id: "docNo", label: { ar: "المستند", en: "Document" }, type: "text", numeric: false },
        { id: "docDate", label: { ar: "التاريخ", en: "Date" }, type: "date", numeric: false },
        { id: "amount", label: { ar: "المبلغ", en: "Amount" }, type: "money", numeric: true },
      ],
      groups: [],
      rows: [
        {
          key: "row-1",
          values: { docNo: "INV-0042", docDate: "2026-02-18", amount: "1234.5600" },
        },
      ],
      totals: [
        { id: "total", kind: "sum", label: { ar: "الإجمالي", en: "Total" }, amount: "1234.5600" },
      ],
      assertions: [],
      freshness: { computedAt: "2026-12-15T00:00:00Z", cacheState: "fresh" },
      formatting: { baseCurrency: "SAR", numerals: "western", locale: "ar" },
    },
  };

  function mockRun(): void {
    bffFetchMock.mockImplementation(async (_path: string, init?: { method?: string }) => {
      if (init?.method === "POST") {
        return { ok: true, status: 200, data: NUMERALS_ENVELOPE } as never;
      }
      return { ok: false, status: 403 } as never;
    });
  }

  it("renders the numeric cells + the totals in Arabic-Indic for an arabic-indic user, while the ISO date + the identifier stay ASCII (RTL_AND_LTR §5)", async () => {
    const user = userEvent.setup();
    mockRun();
    renderWorkspace({ numerals: "arabic-indic" });

    await user.click(await screen.findByText("Test report"));
    await user.click(await screen.findByRole("button", { name: "Run report" }));

    // The numeric cell 1234.5600 → ١٢٣٤.٥٦٠٠ (the preference-driven
    // display) — the cell AND the totals row both map.
    expect(await screen.findAllByText("١٢٣٤.٥٦٠٠")).not.toHaveLength(0);
    // The ISO date stays the canonical ASCII string (the report dates
    // are the always-latn machine-matched class) — and the document
    // identifier never localizes its digits.
    expect(screen.getAllByText("2026-02-18").length).toBeGreaterThan(0);
    expect(screen.getAllByText("INV-0042").length).toBeGreaterThan(0);
  });

  it("THE BYTE-IDENTICAL FLOOR — the DEFAULT 'western' renders the canonical ASCII cells (an un-wired embed unchanged)", async () => {
    const user = userEvent.setup();
    mockRun();
    renderWorkspace({});

    await user.click(await screen.findByText("Test report"));
    await user.click(await screen.findByRole("button", { name: "Run report" }));

    expect(await screen.findAllByText("1234.5600")).not.toHaveLength(0);
    expect(screen.queryByText("١٢٣٤.٥٦٠٠")).toBeNull();
  });
});

describe("PHASE-064 W-261 the report workspace's narration block (T-13, DF-32)", () => {
  beforeAll(() => {
    if (!Element.prototype.hasPointerCapture) {
      Object.defineProperty(Element.prototype, "hasPointerCapture", {
        value: () => false,
        writable: true,
        configurable: true,
      });
    }
    if (!Element.prototype.setPointerCapture) {
      Object.defineProperty(Element.prototype, "setPointerCapture", {
        value: () => {},
        writable: true,
        configurable: true,
      });
    }
    if (!Element.prototype.releasePointerCapture) {
      Object.defineProperty(Element.prototype, "releasePointerCapture", {
        value: () => {},
        writable: true,
        configurable: true,
      });
    }
    if (typeof Element.prototype.scrollIntoView !== "function") {
      Object.defineProperty(Element.prototype, "scrollIntoView", {
        value: () => {},
        writable: true,
        configurable: true,
      });
    }
  });
  beforeEach(() => {
    bffFetchMock.mockReset();
    window.localStorage.clear();
  });
  afterEach(() => cleanup());

  /** The run result (the same envelope shape the numerals spec rides —
   * the narration's own subject). */
  const NARRATION_ENVELOPE = {
    runId: "run-1",
    result: {
      reportId: "test.report",
      contractVersion: 1,
      runId: "run-1",
      paramsEcho: {},
      columns: [
        { id: "docNo", label: { ar: "المستند", en: "Document" }, type: "text", numeric: false },
        { id: "amount", label: { ar: "المبلغ", en: "Amount" }, type: "money", numeric: true },
      ],
      groups: [],
      rows: [
        { key: "row-1", values: { docNo: "INV-0042", amount: "1234.5600" } },
      ],
      totals: [
        { id: "total", kind: "sum", label: { ar: "الإجمالي", en: "Total" }, amount: "1234.5600" },
      ],
      assertions: [],
      freshness: { computedAt: "2026-12-15T00:00:00Z", cacheState: "fresh" },
      formatting: { baseCurrency: "SAR", numerals: "western", locale: "en" },
    },
  };

  function mockRunAndNarration(narration: string | null, error?: { code: string }) {
    bffFetchMock.mockImplementation(async (path: string, init?: { method?: string; body?: unknown }) => {
      if (typeof path === "string" && path.startsWith("ai/narration/report")) {
        if (error !== undefined) {
          return { ok: false, status: 422, error, retryAfterSeconds: null } as never;
        }
        return {
          ok: true,
          status: 200,
          data: {
            narration,
            labelAr: "سرد مولَّد",
            labelEn: "Generated narration",
            subject: "test.report",
          },
        } as never;
      }
      if (init?.method === "POST") {
        return { ok: true, status: 200, data: NARRATION_ENVELOPE } as never;
      }
      return { ok: false, status: 403 } as never;
    });
  }

  /** The narration act rides a completed run: select → run → narrate. */
  async function runAndOpenNarration(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByText("Test report"));
    await user.click(await screen.findByRole("button", { name: "Run report" }));
    await user.click(await screen.findByRole("button", { name: "Narrate this report" }));
  }

  it("the flag floor OFF renders NO narration block — the workspace stays byte-identical (the fail-closed law)", async () => {
    const user = userEvent.setup();
    mockRunAndNarration("فقرة سردية");
    renderWorkspace({ narrationEnabled: false });

    await user.click(await screen.findByText("Test report"));
    await user.click(await screen.findByRole("button", { name: "Run report" }));
    expect(await screen.findAllByText("1234.5600")).not.toHaveLength(0);

    expect(screen.queryByTestId("report-narration-block")).toBeNull();
    expect(screen.queryByRole("button", { name: "Narrate this report" })).toBeNull();
  });

  it("the flag floor ON + the act: the paragraph renders BENEATH the numbers with the bilingual «سرد مولَّد» label — the numbers stay the contract output", async () => {
    const user = userEvent.setup();
    mockRunAndNarration("يُظهر التقرير مستند INV-0042 بمبلغ 1234.5600، والإجمالي مطابق.");
    renderWorkspace({ narrationEnabled: true });

    await runAndOpenNarration(user);

    const block = await screen.findByTestId("report-narration-block");
    expect(block.textContent).toContain("سرد مولَّد");
    expect(block.textContent).toContain("Generated narration");
    const text = await screen.findByTestId("report-narration-text");
    expect(text.textContent).toContain("1234.5600");
    // THE NUMBERS STAY: the result table above still renders its own
    // canonical cell (the contract output never moves).
    expect(screen.getAllByText("1234.5600").length).toBeGreaterThan(0);
    // The act button flips to the regenerate label.
    expect(screen.getByRole("button", { name: "Re-narrate" })).toBeTruthy();
  });

  it("a typed refusal surfaces the honest notice — the workspace itself never breaks (the fail-closed floor)", async () => {
    const user = userEvent.setup();
    mockRunAndNarration(null, { code: "AI_NOT_OPTED_IN" });
    renderWorkspace({ narrationEnabled: true });

    await runAndOpenNarration(user);

    const error = await screen.findByTestId("report-narration-error");
    expect(error.textContent).toBeTruthy();
    expect(screen.queryByTestId("report-narration-text")).toBeNull();
    // The result table stays intact (the numbers are still there).
    expect(screen.getAllByText("1234.5600").length).toBeGreaterThan(0);
  });
});
