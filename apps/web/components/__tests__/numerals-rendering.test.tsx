import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

/**
 * PHASE-063 (W-243 — T-13, OA-01; D-10): THE NUMERALS RENDERING —
 * the preference-driven rendering proofs on the plan's own surface
 * classes (lists · documents · prints · reports' sibling here · KPI
 * chips/dashboards), plus THE EXPORTS' ASCII LAW asserted at the
 * list's own CSV seam. The asserted laws:
 *
 * - THE PREFERENCE-DRIVEN RENDER: an arabic-indic user sees ٠١٢٣٤٥٦٧٨٩
 *   on every wired numeric surface (the 062-stored
 *   user_ui_preferences.numerals flag the pages resolve through
 *   resolveNumeralsPreference — the picker's STORAGE surface at 062
 *   now the RENDERING plane at 063, the OA-01 completion).
 * - THE BYTE-IDENTICAL FLOOR: the DEFAULT 'western' keeps an
 *   un-wired embed byte-identical to today (the column's own
 *   DEFAULT; every surface's numerals prop is optional).
 * - THE ALWAYS-LATN CLASS: identifiers (SKUs, check numbers, receipt
 *   numbers, document numbers) NEVER localize digits (RTL_AND_LTR
 *   §5) — asserted beside the mapped values on the same surfaces.
 * - THE EXPORTS' ASCII LAW: the list's own CSV export carries the
 *   RAW canonical ASCII strings for the same row whose DISPLAY cell
 *   renders Arabic-Indic — machine-readable fields never localize
 *   digits (parsability preserved; the plan's own law).
 */
import { InvoiceLinesTable } from "../invoice-lines-table";
import { OwnerDashboard } from "../owner-dashboard";
import { PartnersTable } from "../partners-table";
import { PosFloor } from "../pos-floor";
import { bffFetch } from "../../lib/client-api";
import { downloadCsv } from "../../lib/list-export";
import type { BranchRow, PartnerRow, PosCheckRow, SalesInvoiceLineRow } from "../../lib/api-types";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("../../lib/list-export", () => ({
  downloadCsv: vi.fn(),
  listToCsv: vi.fn(),
}));

import { hasArabicIndicDigits } from "../../lib/numerals";

const bffFetchMock = vi.mocked(bffFetch);
const downloadCsvMock = vi.mocked(downloadCsv);

/** Any read that is not the widgets' POST degrades honestly (ok:false). */
function degradeEverything(): void {
  bffFetchMock.mockImplementation(async () => ({ ok: false, status: 403 }) as never);
}

beforeEach(() => {
  // The ui overlays (Radix) pointer-capture + scroll seams (the
  // report-workspace precedent's own mocks).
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
  bffFetchMock.mockReset();
  downloadCsvMock.mockReset();
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PHASE-063 W-243 the numerals rendering — the DOCUMENT surface (the invoice card's lines table)", () => {
  const LINES: readonly SalesInvoiceLineRow[] = [
    {
      id: "l1",
      lineNo: 2,
      itemId: "i1",
      description: "Widgets",
      descriptionAr: null,
      qty: "3.5",
      unitPrice: "24.5000",
      netAmount: "85.7500",
      taxAmount: "0.0000",
      note: null,
    },
  ];

  it("renders the line cells in Arabic-Indic for an arabic-indic user (٠١٢٣٤٥٦٧٨٩ — the 062-stored flag consumed)", () => {
    render(<InvoiceLinesTable locale="en" lines={LINES} numerals="arabic-indic" />);
    // lineNo · qty · unit price · net — every display digit maps.
    expect(screen.getByText("٢")).toBeTruthy();
    expect(screen.getByText("٣.٥")).toBeTruthy();
    expect(screen.getByText("٢٤.٥٠٠٠")).toBeTruthy();
    expect(screen.getByText("٨٥.٧٥٠٠")).toBeTruthy();
    // The description text is untouched (only digits map).
    expect(screen.getByText("Widgets")).toBeTruthy();
  });

  it("THE BYTE-IDENTICAL FLOOR — the DEFAULT 'western' renders the canonical ASCII cells (an un-wired embed unchanged)", () => {
    render(<InvoiceLinesTable locale="en" lines={LINES} />);
    expect(screen.getByText("2")).toBeTruthy();
    expect(screen.getByText("3.5")).toBeTruthy();
    expect(screen.getByText("24.5000")).toBeTruthy();
    expect(screen.getByText("85.7500")).toBeTruthy();
  });
});

describe("PHASE-063 W-243 the numerals rendering — the LIST surface + THE EXPORTS' ASCII LAW (the partners list)", () => {
  const PARTNER: PartnerRow = {
    id: "p1",
    code: "P-001",
    name: "Gulf Trading",
    nameAr: "شركة الخليج",
    kind: "CUSTOMER",
    status: "ACTIVE",
    creditLimit: "1234.56",
    deletedAt: null,
  } as unknown as PartnerRow;

  function renderTable(numerals?: "western" | "arabic-indic"): void {
    // The applied-view read degrades honestly (the plain table); the
    // server-rendered rows ARE the table's data. The ToastProvider is
    // the app-shell's own wrapper (the accountant-polish precedent).
    degradeEverything();
    render(
      <ToastProvider testMode={true}>
        <PartnersTable
          locale="en"
          initialRows={[PARTNER]}
          initialHasMore={false}
          numerals={numerals}
        />
      </ToastProvider>,
    );
  }

  it("renders the credit-limit cell in Arabic-Indic for an arabic-indic user", async () => {
    renderTable("arabic-indic");
    // formatMoneyDisplay("1234.56", 2) = "1,234.56" → ١,٢٣٤.٥٦ — the
    // grouping separator stays (RTL §8: the separators are physical).
    expect(await screen.findByText("١,٢٣٤.٥٦")).toBeTruthy();
    // The partner code (an identifier — the always-latn class) stays
    // ASCII beside the mapped value on the SAME surface.
    expect(screen.getByText("P-001")).toBeTruthy();
  });

  it("THE BYTE-IDENTICAL FLOOR — the DEFAULT renders the ASCII cell (an un-wired embed unchanged)", async () => {
    renderTable();
    expect(await screen.findByText("1,234.56")).toBeTruthy();
  });

  it("THE EXPORTS' ASCII LAW — the SAME row whose display cell renders Arabic-Indic exports RAW canonical ASCII digits (machine-readable fields never localize digits)", async () => {
    renderTable("arabic-indic");
    expect(await screen.findByText("١,٢٣٤.٥٦")).toBeTruthy();

    // The export act: the visible columns' cells through downloadCsv.
    fireEvent.click(await screen.findByRole("button", { name: "Export CSV" }));
    await waitFor(() => {
      expect(downloadCsvMock).toHaveBeenCalledTimes(1);
    });
    const [filename, headers, rows] = downloadCsvMock.mock.calls[0] ?? [];
    expect(filename).toBe("partners.csv");
    // Every exported cell — the whole CSV body — answers the export
    // law's checker: ZERO Arabic-Indic digits (parsability preserved).
    for (const row of rows ?? []) {
      for (const cell of row) {
        expect(hasArabicIndicDigits(String(cell))).toBe(false);
      }
    }
    // The credit-limit column exports the RAW canonical string —
    // "1234.56", never "١,٢٣٤.٥٦" — while the display shows the
    // mapped digits for the same row (the two laws, one surface).
    expect((rows ?? [])[0]).toContain("1234.56");
    expect(JSON.stringify(rows)).not.toContain("١");
    expect(headers).toContain("Credit limit");
  });
});

describe("PHASE-063 W-243 the numerals rendering — the PRINT surface (the POS guest check: screen = paper, ADR-0011)", () => {
  const CHECK: PosCheckRow = {
    id: "c1",
    branchId: "b1",
    checkNo: "CHK-0042",
    tableId: null,
    orderType: "TAKEAWAY",
    guestCount: 4,
    status: "OPEN",
    lines: [
      {
        lineNo: 1,
        itemId: "i1",
        name: "Coffee",
        nameAr: "قهوة",
        qty: "2",
        unitPrice: "24.5000",
        note: null,
        sentToKitchen: false,
      },
    ],
    openedBy: null,
    openedAt: "2026-12-15T10:00:00Z",
    closedAt: null,
    invoiceId: null,
    note: null,
  };

  const BRANCH: BranchRow = {
    id: "b1",
    code: "B1",
    name: "Main",
    nameAr: null,
    isActive: true,
    country: null,
    city: null,
    address: null,
    phone: null,
    email: null,
    taxNumber: null,
    deletedAt: null,
  } as unknown as BranchRow;

  function renderFloor(numerals?: "western" | "arabic-indic"): void {
    // The kitchen-tickets read degrades honestly; zones are empty (a
    // tableless takeaway check renders in the open-checks card).
    degradeEverything();
    render(
      <PosFloor
        locale="ar"
        branches={[BRANCH]}
        initialBranchId="b1"
        initialZones={[]}
        initialChecks={[CHECK]}
        items={[]}
        numerals={numerals}
      />,
    );
  }

  it("renders the check's on-screen figures in Arabic-Indic for an arabic-indic user", async () => {
    renderFloor("arabic-indic");
    // The tableless open check opens by its own button (the checkNo is
    // the locale-independent selector).
    fireEvent.click(await screen.findByRole("button", { name: /CHK-0042/ }));
    // The total (2 × 24.50 = 49.00) renders in Arabic-Indic inside the
    // check card — the cart line total AND the check total both map
    // (2 × 24.50 = 49.00 either way).
    expect((await screen.findAllByText(/٤٩\.٠٠/)).length).toBeGreaterThan(0);
    expect(screen.getByText("عدد الضيوف: ٤")).toBeTruthy();
    // The checkNo identifier stays ASCII (the always-latn class).
    expect(screen.getAllByText(/CHK-0042/).length).toBeGreaterThan(0);
  });

  it("the guest-check PRINT payload carries the SAME Arabic-Indic figures the screen shows (screen = paper) while the checkNo stays ASCII", async () => {
    renderFloor("arabic-indic");
    fireEvent.click(await screen.findByRole("button", { name: /CHK-0042/ }));
    await screen.findAllByText(/٤٩\.٠٠/);

    // The guest-check act opens the print preview dialog.
    fireEvent.click(await screen.findByRole("button", { name: "حساب الضيف" }));
    const frame = await screen.findByTitle("حساب الضيف");
    const html = frame.getAttribute("srcdoc") ?? "";
    expect(hasArabicIndicDigits(html)).toBe(true);
    // The unit price ٢٤.٥٠ and the total ٤٩.٠٠ ride the paper payload.
    expect(html).toContain("٢٤.٥٠");
    expect(html).toContain("٤٩.٠٠");
    // The checkNo identifier stays ASCII verbatim on the paper face.
    expect(html).toContain("CHK-0042");
    expect(html).not.toContain("٤٢");
  });

  it("THE BYTE-IDENTICAL FLOOR — the DEFAULT renders the ASCII figures (an un-wired embed unchanged)", async () => {
    renderFloor();
    fireEvent.click(await screen.findByRole("button", { name: /CHK-0042/ }));
    expect((await screen.findAllByText(/49\.00/)).length).toBeGreaterThan(0);
  });
});

describe("PHASE-063 W-243 the numerals rendering — the DASHBOARD surface (the owner dashboard's KPI figures)", () => {
  function widgetEnvelope(amount: string): unknown {
    return {
      runId: "r1",
      result: {
        reportId: "sales.daily-revenue",
        contractVersion: 1,
        runId: "r1",
        paramsEcho: {},
        columns: [{ id: "netSales", label: { ar: "الصافي", en: "Net" }, numeric: true, type: "money" }],
        groups: [],
        rows: [],
        totals: [{ id: "netSales", kind: "sum", label: { ar: "الصافي", en: "Net" }, amount }],
        assertions: [],
        freshness: { computedAt: "2026-12-15T00:00:00Z", cacheState: "fresh" },
        formatting: { baseCurrency: "SAR", numerals: "western", locale: "ar" },
      },
    };
  }

  function renderDashboard(numerals?: "western" | "arabic-indic"): void {
    // The four widget runs resolve an inline envelope; every other
    // read (the CRM summary) degrades honestly.
    bffFetchMock.mockImplementation(async (path: string, init?: { method?: string }) => {
      if (path === "reporting/report-runs" && init?.method === "POST") {
        return { ok: true, status: 200, data: widgetEnvelope("1234.5600") } as never;
      }
      return { ok: false, status: 403 } as never;
    });
    render(<OwnerDashboard locale="ar" today="2026-12-15" usage={null} canCrm={false} numerals={numerals} />);
  }

  it("renders the KPI figure in Arabic-Indic for an arabic-indic user", async () => {
    renderDashboard("arabic-indic");
    // The widget's KPI: the envelope's own total amount "1234.5600"
    // rendered through the per-user preference → ١٢٣٤.٥٦٠٠.
    await waitFor(() => {
      expect(screen.getAllByText("١٢٣٤.٥٦٠٠").length).toBeGreaterThan(0);
    });
  });

  it("THE BYTE-IDENTICAL FLOOR — the DEFAULT renders the ASCII KPI figure (an un-wired embed unchanged)", async () => {
    renderDashboard();
    await waitFor(() => {
      expect(screen.getAllByText("1234.5600").length).toBeGreaterThan(0);
    });
  });
});
