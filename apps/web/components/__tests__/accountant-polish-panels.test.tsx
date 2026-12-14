/**
 * PHASE-062 (W-217 — T-09, D-16): THE POLISH PANELS' component tests
 * (the entity-card pattern — the props-based data-slot shape):
 *
 * - THE WHAT-IF PANEL (PP-07): the never-posted notice is the panel's
 *   own first sentence; a scratch set folds the balanced verdict + the
 *   net-income effect VERBATIM (the pure helper's own words, rendered);
 *   the account pool rides the page's CoA prop (the honest empty picker
 *   when the read refused).
 * - THE BOOKS HEALTH PANEL (PP-10): the unposted/unreconciled/unclosed
 *   counts render from the page's folded reads; a refused read
 *   contributes the honest "—", never a fabricated zero.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import type { AccountRow, FiscalPeriodRow } from "../../lib/api-types";
import { BooksHealthPanel, WhatIfPanel } from "../accountant-polish-panels";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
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
  vi.clearAllMocks();
});

const ACCOUNTS: readonly AccountRow[] = [
  { id: "sales", code: "4000", name: "Sales", nameAr: "المبيعات", type: "REVENUE", parentId: null, isPostable: true, currencyCode: null, status: "ACTIVE" },
  { id: "cash", code: "1100", name: "Cash", nameAr: "النقد", type: "ASSET", parentId: null, isPostable: true, currencyCode: null, status: "ACTIVE" },
  { id: "rent", code: "6000", name: "Rent", nameAr: "الإيجار", type: "EXPENSE", parentId: null, isPostable: true, currencyCode: null, status: "ACTIVE" },
];

describe("PHASE-062 W-217 — the what-if scratch panel (PP-07)", () => {
  it("RENDERS the never-posted notice as its own first sentence (no write path exists)", () => {
    render(
      <ToastProvider testMode={true}>
        <WhatIfPanel locale="en" accounts={ACCOUNTS} />
      </ToastProvider>,
    );
    expect(
      screen.getByText(/no entry is created and no line is ever posted/i),
    ).toBeTruthy();
  });

  it("FOLDS the balanced verdict + the net-income effect from the scratch inputs", async () => {
    render(
      <ToastProvider testMode={true}>
        <WhatIfPanel locale="en" accounts={ACCOUNTS} />
      </ToastProvider>,
    );
    fireEvent.change(screen.getByLabelText("Account"), { target: { value: "sales" } });
    // line 1: the sales CREDIT.
    fireEvent.change(screen.getByLabelText("Direction"), { target: { value: "CREDIT" } });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "1000.10" } });
    fireEvent.click(screen.getByRole("button", { name: "Add a line" }));
    // line 2: the cash DEBIT (the default direction).
    const secondAccount = screen.getAllByLabelText("Account")[1];
    const secondAmount = screen.getAllByLabelText("Amount")[1];
    if (secondAccount === undefined || secondAmount === undefined) {
      throw new Error("the second scratch line never rendered");
    }
    fireEvent.change(secondAccount, { target: { value: "cash" } });
    fireEvent.change(secondAmount, { target: { value: "1000.10" } });
    fireEvent.click(screen.getByRole("button", { name: "Show the outcome" }));
    // Σ debit = Σ credit = the net-income effect = 1000.1000 (the exact fold).
    await waitFor(() => expect(screen.getAllByText("1000.1000").length).toBe(3));
    expect(screen.getByText("Balanced")).toBeTruthy();
    expect(screen.getByText(/Net income effect/)).toBeTruthy();
  });

  it("AN UNBALANCED scratch set surfaces the honest unbalanced verdict", () => {
    render(
      <ToastProvider testMode={true}>
        <WhatIfPanel locale="en" accounts={ACCOUNTS} />
      </ToastProvider>,
    );
    fireEvent.change(screen.getByLabelText("Account"), { target: { value: "cash" } });
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "10.00" } });
    fireEvent.click(screen.getByRole("button", { name: "Show the outcome" }));
    expect(screen.getByText("Entry unbalanced")).toBeTruthy();
  });
});

describe("PHASE-062 W-217 — the books health panel (PP-10)", () => {
  const PERIODS: readonly FiscalPeriodRow[] = [
    { id: "p1", fiscalYearId: "y1", name: "2026-01", kind: "REGULAR", startDate: "2026-01-01", endDate: "2026-01-31", status: "OPEN", closedAt: null, reopenedAt: null, reopenReason: null },
    { id: "p2", fiscalYearId: "y1", name: "2026-02", kind: "REGULAR", startDate: "2026-02-01", endDate: "2026-02-28", status: "LOCKED", closedAt: "2026-03-02T00:00:00Z", reopenedAt: null, reopenReason: null },
  ];

  it("FOLDS the unposted/unreconciled/unclosed counts from the page's reads", () => {
    render(
      <BooksHealthPanel
        locale="en"
        periods={PERIODS}
        counts={{ unpostedDraft: 3, unpostedApproval: 1, unpostedApproved: 2, brokenRuns: 2 }}
      />,
    );
    expect(screen.getByText("Unposted entries")).toBeTruthy();
    expect(screen.getByText("6")).toBeTruthy();
    expect(screen.getByText("Incomplete reconciliations")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
    expect(screen.getByText("Unclosed periods")).toBeTruthy();
    expect(screen.getByText("1")).toBeTruthy();
  });

  it("A refused read contributes the honest dash, never a fabricated zero", () => {
    render(
      <BooksHealthPanel
        locale="en"
        periods={[]}
        counts={{ unpostedDraft: null, unpostedApproval: null, unpostedApproved: null, brokenRuns: null }}
      />,
    );
    const dashes = screen.getAllByText("—");
    expect(dashes.length).toBe(2);
  });
});
