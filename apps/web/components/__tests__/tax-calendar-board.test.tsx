/**
 * PHASE-054 (W-79 — T-14) THE TAX CALENDAR BOARD's component tests
 * (the treasury-forecasts-board pattern):
 *
 * - THE OBLIGATIONS TABLE renders the engine's own values VERBATIM
 *   (the due dates + the completion states — G-08).
 * - THE COMPLETE ACT posts the exact body (absent optionals when
 *   empty).
 * - THE AR PARITY renders Arabic-first.
 * - THE DEFINITIONS TABLE renders the due rule VERBATIM.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { TaxCalendarRow, TaxObligationRow } from "../../lib/api-types";
import { TaxCalendarBoard } from "../tax-calendar-board";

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
  vi.spyOn(window, "confirm").mockRestore();
});

const DEFINITION: TaxCalendarRow = {
  id: "cal-1",
  code: "SA-CIT-RET",
  jurisdiction: "SA",
  taxKind: "CIT",
  obligationKind: "RETURN",
  title: "Saudi CIT annual return",
  titleAr: "إقرار الضريبة السعودي السنوي",
  dueDay: 15,
  monthsAfterPeriodEnd: 1,
  reminderLeadDays: 30,
  status: "ACTIVE",
  description: null,
  descriptionAr: null,
};

const PENDING: TaxObligationRow = {
  id: "obl-1",
  calendarId: "cal-1",
  fiscalPeriodId: "period-1",
  periodLabel: "2026-P12",
  dueDate: "2027-01-15",
  status: "PENDING",
  completedAt: null,
  completedBy: null,
  declarationId: null,
  completionNote: null,
  description: null,
  descriptionAr: null,
};

const COMPLETED: TaxObligationRow = {
  ...PENDING,
  id: "obl-2",
  status: "COMPLETED",
  completedAt: "2027-01-10T09:30:00.000Z",
  declarationId: "decl-9",
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-054 W-79 — the tax calendar board", () => {
  it("(a) the obligations table renders the engine's own values VERBATIM", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxCalendarBoard
          locale="en"
          initialDefinitions={[DEFINITION]}
          definitionsError={null}
          initialObligations={[PENDING, COMPLETED]}
          obligationsError={null}
          canManage
        />
      </ToastProvider>,
    );
    expect(screen.getAllByText("2026-P12").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("2027-01-15").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Pending")).toBeTruthy();
    expect(screen.getByText("Completed")).toBeTruthy();
    // The definition title renders in BOTH tables (the obligations table's
    // own title fold + the definitions register's title column).
    expect(screen.getAllByText("Saudi CIT annual return").length).toBeGreaterThanOrEqual(2);
  });

  it("(b) the complete act posts the exact body (absent optionals when empty)", async () => {
    bffFetchMock
      .mockResolvedValueOnce(resultOk(COMPLETED))
      .mockResolvedValue(resultOk([COMPLETED]) as never);
    render(
      <ToastProvider>
        <TaxCalendarBoard
          locale="en"
          initialDefinitions={[DEFINITION]}
          definitionsError={null}
          initialObligations={[PENDING]}
          obligationsError={null}
          canManage
        />
      </ToastProvider>,
    );
    // The row's inline Complete opens the dialog; the dialog's own
    // Complete (the last of the two) submits the exact body.
    fireEvent.click(screen.getByRole("button", { name: "Complete" }));
    const completeButtons = screen.getAllByRole("button", { name: "Complete" });
    fireEvent.click(completeButtons[completeButtons.length - 1]!);
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("tax/calendar/obligations/obl-1/complete", {
        method: "POST",
        body: { declarationId: null, completionNote: null },
      });
    });
  });

  it("(c) AR renders Arabic-first (the bilingual view read)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxCalendarBoard
          locale="ar"
          initialDefinitions={[DEFINITION]}
          definitionsError={null}
          initialObligations={[PENDING]}
          obligationsError={null}
          canManage={false}
        />
      </ToastProvider>,
    );
    // The definition title renders in BOTH tables (obligations fold + register).
    expect(screen.getAllByText("إقرار الضريبة السعودي السنوي").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("معلّق")).toBeTruthy();
    // The board's own AR surfaces (the obligations + definitions cards).
    expect(screen.getByText("الالتزامات")).toBeTruthy();
    expect(screen.getByText("تعريفات الالتزامات")).toBeTruthy();
  });

  it("(d) the definitions table renders the due rule VERBATIM", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TaxCalendarBoard
          locale="en"
          initialDefinitions={[DEFINITION]}
          definitionsError={null}
          initialObligations={[]}
          obligationsError={null}
          canManage={false}
        />
      </ToastProvider>,
    );
    expect(screen.getByText("SA-CIT-RET")).toBeTruthy();
    expect(screen.getAllByText("15").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("30").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Return")).toBeTruthy();
    expect(screen.getByText("Corporate income tax")).toBeTruthy();
  });
});
