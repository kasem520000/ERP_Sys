/**
 * PHASE-053 (W-63 — T-13 + the book picker) THE FINANCIAL-STATEMENTS
 * BOARD's component tests (the workflow-inbox-board pattern):
 *
 * - THE LOAD ACT posts the exact query (the segment clause + the book
 *   param together; the consolidated default omits both).
 * - THE SEGMENT P&L renders the engine's own totals VERBATIM (zero
 *   client-side recomputation).
 * - THE BOOK PICKER rides the query (IFRS the default — absent param;
 *   ZAKAT the alternate).
 * - THE COMPARE VIEW posts the prior window (the one-click compare's
 *   own params).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type {
  AccountingBookRow,
  PeriodComparisonView,
  SegmentIncomeStatementView,
  SegmentPickerDefinition,
} from "../../lib/api-types";
import { AccountingStatementsBoard } from "../accounting-statements-board";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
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

const BRANCH: SegmentPickerDefinition = {
  id: "def-1",
  code: "branch",
  name: "Branch",
  nameAr: "الفرع",
  kind: "HOT",
  hotSlot: "CHANNEL",
  valueSource: "REGISTER",
  values: [
    { code: "riyadh", name: "Riyadh", nameAr: "الرياض" },
    { code: "jeddah", name: "Jeddah", nameAr: "جدة" },
  ],
};

const EMPLOYEE_DIM: SegmentPickerDefinition = {
  id: "def-2",
  code: "employee",
  name: "Employee",
  nameAr: "الموظف",
  kind: "HOT",
  hotSlot: "EMPLOYEE",
  valueSource: "EMPLOYEES_REGISTRY",
  values: [],
};

const BOOKS: readonly AccountingBookRow[] = [
  {
    id: "book-ifrs",
    code: "IFRS",
    name: "IFRS",
    nameAr: "المعايير الدولية",
    isDefault: true,
    status: "ACTIVE",
    note: null,
  },
  {
    id: "book-zakat",
    code: "ZAKAT",
    name: "Zakat base",
    nameAr: "قاعدة الزكاة",
    isDefault: false,
    status: "ACTIVE",
    note: null,
  },
];

const PNL: SegmentIncomeStatementView = {
  revenue: [
    {
      accountId: "acc-1",
      code: "4100",
      name: "Sales revenue",
      nameAr: "إيرادات المبيعات",
      purposeKeys: [],
      presented: "10000.0000",
      ytd: "10000.0000",
      isContra: false,
    },
  ],
  cogs: [],
  expenses: [],
  totals: {
    grossRevenue: "10000.0000",
    contraTotal: "0.0000",
    netRevenue: "10000.0000",
    cogsTotal: "0.0000",
    grossProfit: "10000.0000",
    expenseTotal: "0.0000",
    netIncome: "10000.0000",
    ytdNetIncome: "10000.0000",
  },
  ytdRevenue: "10000.0000",
  ytdNet: "10000.0000",
};

const COMPARE: PeriodComparisonView = {
  current: PNL,
  prior: PNL,
  variance: {
    totals: {
      grossRevenue: { current: "10000.0000", prior: "8000.0000", delta: "2000.0000" },
      contraTotal: { current: "0.0000", prior: "0.0000", delta: "0.0000" },
      netRevenue: { current: "10000.0000", prior: "8000.0000", delta: "2000.0000" },
      cogsTotal: { current: "0.0000", prior: "0.0000", delta: "0.0000" },
      grossProfit: { current: "10000.0000", prior: "8000.0000", delta: "2000.0000" },
      expenseTotal: { current: "0.0000", prior: "0.0000", delta: "0.0000" },
      netIncome: { current: "10000.0000", prior: "8000.0000", delta: "2000.0000" },
    },
    revenue: [],
    cogs: [],
    expenses: [],
  },
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-053 W-63 — the financial-statements board", () => {
  it("(a) THE LOAD ACT omits the segment clause at the consolidated default and posts the exact window", async () => {
    bffFetchMock.mockResolvedValue(resultOk(PNL) as never);
    render(
      <ToastProvider>
        <AccountingStatementsBoard
          locale="en"
          initialDefinitions={[BRANCH]}
          definitionsError={null}
          initialBooks={BOOKS}
          booksError={null}
        />
      </ToastProvider>,
    );
    const dateInputs = screen.getAllByLabelText(/date/i);
    fireEvent.change(dateInputs[0]!, { target: { value: "2026-01-01" } });
    fireEvent.change(dateInputs[1]!, { target: { value: "2026-01-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Load" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "accounting/statements/segment-pnl?from=2026-01-01&to=2026-01-31",
      );
    });
  });

  it("(b) THE SEGMENT + BOOK clause rides the exact query (the ZAKAT alternate + the registered value)", async () => {
    bffFetchMock.mockResolvedValue(resultOk(PNL) as never);
    render(
      <ToastProvider>
        <AccountingStatementsBoard
          locale="en"
          initialDefinitions={[BRANCH]}
          definitionsError={null}
          initialBooks={BOOKS}
          booksError={null}
        />
      </ToastProvider>,
    );
    const selects = screen.getAllByRole("combobox");
    // [segment, value (hidden until dimension), book, view]
    fireEvent.change(selects[0]!, { target: { value: "branch" } });
    const valueSelects = screen.getAllByRole("combobox");
    fireEvent.change(valueSelects[1]!, { target: { value: "riyadh" } });
    fireEvent.change(valueSelects[2]!, { target: { value: "ZAKAT" } });
    fireEvent.click(screen.getByRole("button", { name: "Load" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        expect.stringContaining("dimensionCode=branch&valueId=riyadh"),
      );
      expect(bffFetchMock).toHaveBeenCalledWith(expect.stringContaining("book=ZAKAT"));
    });
  });

  it("(c) THE SEGMENT P&L renders the engine's own totals VERBATIM", async () => {
    bffFetchMock.mockResolvedValue(resultOk(PNL) as never);
    render(
      <ToastProvider>
        <AccountingStatementsBoard
          locale="en"
          initialDefinitions={[BRANCH]}
          definitionsError={null}
          initialBooks={BOOKS}
          booksError={null}
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Load" }));
    await waitFor(() => {
      // presented + ytd + the totals box all render the engine's figure.
      expect(screen.getAllByText("10000.0000").length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByText("Sales revenue")).toBeTruthy();
  });

  it("(d) THE COMPARE VIEW posts the prior window (the one-click compare's own params)", async () => {
    bffFetchMock.mockResolvedValue(resultOk(COMPARE) as never);
    render(
      <ToastProvider>
        <AccountingStatementsBoard
          locale="en"
          initialDefinitions={[BRANCH]}
          definitionsError={null}
          initialBooks={BOOKS}
          booksError={null}
        />
      </ToastProvider>,
    );
    const selects = screen.getAllByRole("combobox");
    fireEvent.change(selects[selects.length - 1]!, { target: { value: "compare" } });
    const dateInputs = screen.getAllByLabelText(/period/i);
    fireEvent.change(dateInputs[0]!, { target: { value: "2025-01-01" } });
    fireEvent.change(dateInputs[1]!, { target: { value: "2025-01-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Load" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        expect.stringContaining("priorFrom=2025-01-01&priorTo=2025-01-31"),
      );
    });
    await waitFor(() => {
      // The variance totals' deltas render the engine's own figures.
      expect(screen.getAllByText("2000.0000").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("(e) THE EMPLOYEE SLOT binds the employees-registry uuid input (the W-55 picker-only law)", async () => {
    bffFetchMock.mockResolvedValue(resultOk(PNL) as never);
    render(
      <ToastProvider>
        <AccountingStatementsBoard
          locale="en"
          initialDefinitions={[EMPLOYEE_DIM]}
          definitionsError={null}
          initialBooks={BOOKS}
          booksError={null}
        />
      </ToastProvider>,
    );
    const selects = screen.getAllByRole("combobox");
    fireEvent.change(selects[0]!, { target: { value: "employee" } });
    expect(screen.getByPlaceholderText("00000000-0000-0000-0000-000000000000")).toBeTruthy();
    expect(screen.getByText(/Enter an ACTIVE employee id/)).toBeTruthy();
  });
});
