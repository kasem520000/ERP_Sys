/**
 * PHASE-053 (W-63 — T-14) THE DAILY CASH-POSITION BOARD's component
 * tests (the workflow-inbox-board pattern):
 *
 * - THE TOTALS render the position service's own arithmetic VERBATIM
 *   (expectedBase = posted + pendingIn − pendingOut, the engine's own
 *   figure — zero client-side recomputation).
 * - THE LOAD ACT posts the exact asOf query.
 * - THE ACCOUNT DETAIL renders the per-currency posted balances.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { CashPositionView } from "../../lib/api-types";
import { TreasuryPositionBoard } from "../treasury-position-board";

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

const POSITION: CashPositionView = {
  asOf: "2026-12-04T00:00:00.000Z",
  baseCurrency: "SAR",
  accounts: [
    {
      id: "acc-1",
      name: "Main bank",
      nameAr: "البنك الرئيسي",
      type: "BANK",
      currencyCode: "SAR",
      status: "ACTIVE",
      postedByCurrency: [
        { currencyCode: "SAR", balance: "10000.0000", baseBalance: "10000.0000" },
        { currencyCode: "USD", balance: "200.0000", baseBalance: "750.0000" },
      ],
      postedBalance: "10000.0000",
      postedBase: "10750.0000",
      pendingIn: {
        plane: "IN",
        dueByAsOf: "500.0000",
        baseDueByAsOf: "500.0000",
        upcoming: "300.0000",
        baseUpcoming: "300.0000",
        countDueByAsOf: 2,
        countUpcoming: 1,
      },
      pendingOut: {
        plane: "OUT",
        dueByAsOf: "200.0000",
        baseDueByAsOf: "200.0000",
        upcoming: "0.0000",
        baseUpcoming: "0.0000",
        countDueByAsOf: 1,
        countUpcoming: 0,
      },
      expectedBase: "11050.0000",
    },
  ],
  openItems: {
    arOpen: [{ currencyCode: "SAR", baseTotal: "800.0000", itemCount: 3 }],
    apOpen: [{ currencyCode: "SAR", baseTotal: "400.0000", itemCount: 2 }],
  },
  totals: {
    postedBase: "10750.0000",
    pendingInBase: "500.0000",
    pendingOutBase: "200.0000",
    expectedBase: "11050.0000",
    upcomingInBase: "300.0000",
    upcomingOutBase: "0.0000",
    arOpenBase: "800.0000",
    apOpenBase: "400.0000",
  },
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-053 W-63 — the daily cash-position board", () => {
  it("(a) THE TOTALS render the engine's own expectedBase VERBATIM (zero recomputation)", () => {
    bffFetchMock.mockResolvedValue(resultOk(POSITION) as never);
    render(
      <ToastProvider>
        <TreasuryPositionBoard locale="en" initialPosition={POSITION} positionError={null} />
      </ToastProvider>,
    );
    expect(screen.getAllByText("11050.0000").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("10750.0000").length).toBeGreaterThanOrEqual(1);
  });

  it("(b) THE LOAD ACT posts the exact asOf query", async () => {
    bffFetchMock.mockResolvedValue(resultOk(POSITION) as never);
    render(
      <ToastProvider>
        <TreasuryPositionBoard locale="en" initialPosition={POSITION} positionError={null} />
      </ToastProvider>,
    );
    const dateInput = screen.getByLabelText("As of");
    fireEvent.change(dateInput, { target: { value: "2026-12-04" } });
    fireEvent.click(screen.getByRole("button", { name: "Load" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("treasury/cash-position?asOf=2026-12-04");
    });
  });

  it("(c) THE ACCOUNT DETAIL renders the per-currency posted balances", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TreasuryPositionBoard locale="en" initialPosition={POSITION} positionError={null} />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Account detail" }));
    await waitFor(() => {
      expect(screen.getByText("200.0000 (750.0000)")).toBeTruthy();
    });
    expect(screen.getAllByText(/Pending in \(due\)/).length).toBeGreaterThanOrEqual(1);
  });
});
