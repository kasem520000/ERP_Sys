/**
 * PHASE-053 (W-63 — T-14) THE BANK-GUARANTEES BOARD's component tests
 * (the workflow-inbox-board pattern):
 *
 * - THE REGISTER renders the engine's own figures VERBATIM (amount +
 *   margin + the expiry dates).
 * - THE ISSUE ACT posts the exact body (the never-fabricated-rate
 *   shape: absent optionals when empty).
 * - THE SWEEP ACT posts the standing path.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { GuaranteeRow } from "../../lib/api-types";
import { TreasuryGuaranteesBoard } from "../treasury-guarantees-board";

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

const ACTIVE: GuaranteeRow = {
  id: "g-1",
  guaranteeNo: "BG-000001",
  kind: "PERFORMANCE",
  beneficiary: "Ministry of Housing",
  issuerBank: "Riyad Bank",
  issueDate: "2026-11-01",
  expiryDate: "2099-12-31",
  currencyCode: "SAR",
  exchangeRate: "1",
  amount: "500000.0000",
  marginAmount: "50000.0000",
  status: "ACTIVE",
  releasedAt: null,
  note: null,
  noteAr: null,
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-053 W-63 — the bank-guarantees board", () => {
  it("(a) the register renders the engine's own figures VERBATIM", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <TreasuryGuaranteesBoard
          locale="en"
          initialGuarantees={[ACTIVE]}
          guaranteesError={null}
          canAct
        />
      </ToastProvider>,
    );
    expect(screen.getByText("BG-000001")).toBeTruthy();
    expect(screen.getByText("500000.0000")).toBeTruthy();
    expect(screen.getByText("50000.0000")).toBeTruthy();
    expect(screen.getByText("Ministry of Housing")).toBeTruthy();
  });

  it("(b) THE ISSUE ACT posts the exact body (the absent optionals when empty)", async () => {
    bffFetchMock.mockResolvedValueOnce(resultOk(ACTIVE)).mockResolvedValue(
      resultOk([ACTIVE]) as never,
    );
    render(
      <ToastProvider>
        <TreasuryGuaranteesBoard
          locale="en"
          initialGuarantees={[]}
          guaranteesError={null}
          canAct
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Issue guarantee" }));
    const textboxes = screen.getAllByRole("textbox");
    // Dialog's accessible textboxes: [guaranteeNo, beneficiary, bank,
    // currency, rate, amount, margin, note].
    fireEvent.change(textboxes[0]!, { target: { value: "BG-000001" } });
    fireEvent.change(textboxes[1]!, { target: { value: "Ministry of Housing" } });
    fireEvent.change(textboxes[2]!, { target: { value: "Riyad Bank" } });
    fireEvent.change(textboxes[5]!, { target: { value: "500000.0000" } });
    const dateInputs = screen.getAllByLabelText(/issue date|expiry date/i);
    fireEvent.change(dateInputs[0]!, { target: { value: "2026-11-01" } });
    fireEvent.change(dateInputs[1]!, { target: { value: "2099-12-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("treasury/guarantees", {
        method: "POST",
        body: {
          guaranteeNo: "BG-000001",
          kind: "BID",
          beneficiary: "Ministry of Housing",
          issuerBank: "Riyad Bank",
          issueDate: "2026-11-01",
          expiryDate: "2099-12-31",
          amount: "500000.0000",
        },
      });
    });
  });

  it("(c) THE SWEEP ACT posts the standing path", async () => {
    bffFetchMock.mockResolvedValue(resultOk({ swept: 0 }) as never);
    render(
      <ToastProvider>
        <TreasuryGuaranteesBoard
          locale="en"
          initialGuarantees={[]}
          guaranteesError={null}
          canAct
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Run expiry sweep" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("treasury/guarantees/sweep", {
        method: "POST",
        body: {},
      });
    });
  });
});
