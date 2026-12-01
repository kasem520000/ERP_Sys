/**
 * PHASE-053 (W-63 — T-13, G-70) THE INTERCOMPANY BOARD's component
 * tests (the workflow-inbox-board pattern):
 *
 * - THE VOUCHERS TABLE renders the engine's own figures VERBATIM
 *   (amount/amountBase + the correlation key's pair face).
 * - THE CREATE ACT posts the exact body (the counterparty uuid + the
 *   never-fabricated-rate shape: absent rate when empty).
 * - THE MATCH ACT posts the exact correlation-key path (the acting
 *   tenant's own tolerance DATA consumed server-side — never a
 *   client-side tolerance simulation).
 * - THE CLEARANCE STATEMENT renders the engine's own totals VERBATIM
 *   (arBase/apBase/net — zero client-side recomputation).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type {
  IcClearanceView,
  IcTradeLinkRow,
  IcVoucherRow,
} from "../../lib/api-types";
import { AccountingIntercompanyBoard } from "../accounting-intercompany-board";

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

const VOUCHER: IcVoucherRow = {
  id: "voucher-1",
  voucherNo: "ICV-000001",
  counterpartyTenantId: "33333333-3333-3333-3333-333333333333",
  correlationKey: "44444444-4444-4444-4444-444444444444",
  entryDate: "2026-12-03",
  fiscalPeriodId: "period-1",
  currencyCode: "SAR",
  exchangeRate: "1",
  amount: "1000.0000",
  amountBase: "1000.0000",
  status: "DRAFT",
  description: null,
  descriptionAr: null,
};

const LINK: IcTradeLinkRow = {
  id: "link-1",
  correlationKey: "44444444-4444-4444-4444-444444444444",
  side: "BUYING",
  counterpartyTenantId: "33333333-3333-3333-3333-333333333333",
  soId: null,
  poId: "55555555-5555-5555-5555-555555555555",
  quantity: "10.0000",
  price: "100.0000",
  currencyCode: "SAR",
  status: "PROPOSED",
  note: null,
};

const CLEARANCE: IcClearanceView = {
  groupId: "group-1",
  asOf: "2026-12-31",
  members: ["member-a", "member-b"],
  pairs: [
    {
      correlationKey: "44444444-4444-4444-4444-444444444444",
      issuerTenantId: "member-a",
      counterpartyTenantId: "member-b",
      apBase: "1000.0000",
      arBase: "1000.0000",
      net: "0.0000",
    },
  ],
  totals: { arBase: "1000.0000", apBase: "1000.0000", net: "0.0000" },
  eliminationEvidence: [],
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

describe("PHASE-053 W-63 — the intercompany board", () => {
  it("(a) the vouchers table renders the engine's own figures VERBATIM", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    render(
      <ToastProvider>
        <AccountingIntercompanyBoard
          locale="en"
          initialVouchers={[VOUCHER]}
          vouchersError={null}
          initialLinks={[LINK]}
          linksError={null}
          canAct
        />
      </ToastProvider>,
    );
    expect(screen.getByText("ICV-000001")).toBeTruthy();
    // amount + amountBase both render the engine's own figure.
    expect(screen.getAllByText("1000.0000").length).toBeGreaterThanOrEqual(2);
  });

  it("(b) THE CREATE ACT posts the exact body (the absent rate when empty — the never-fabricated-rate shape)", async () => {
    bffFetchMock.mockResolvedValueOnce(resultOk(VOUCHER)).mockResolvedValue(
      resultOk([VOUCHER]) as never,
    );
    render(
      <ToastProvider>
        <AccountingIntercompanyBoard
          locale="en"
          initialVouchers={[]}
          vouchersError={null}
          initialLinks={[]}
          linksError={null}
          canAct
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Create voucher" }));
    const textboxes = screen.getAllByRole("textbox");
    // While the dialog is open the board sits aria-hidden — the dialog's
    // own inputs are the accessible set: [counterparty, currency, rate,
    // amount, description].
    fireEvent.change(textboxes[0]!, { target: { value: "33333333-3333-3333-3333-333333333333" } });
    fireEvent.change(textboxes[3]!, { target: { value: "1000.0000" } });
    const dateInput = screen.getByLabelText("Entry date");
    fireEvent.change(dateInput, { target: { value: "2026-12-03" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("accounting/intercompany/vouchers", {
        method: "POST",
        body: {
          counterpartyTenantId: "33333333-3333-3333-3333-333333333333",
          entryDate: "2026-12-03",
          amount: "1000.0000",
        },
      });
    });
  });

  it("(c) THE MATCH ACT posts the exact correlation-key path (the tolerance consumed server-side)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([LINK]) as never);
    render(
      <ToastProvider>
        <AccountingIntercompanyBoard
          locale="en"
          initialVouchers={[]}
          vouchersError={null}
          initialLinks={[LINK]}
          linksError={null}
          canAct
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Match" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "accounting/intercompany/trade/links/44444444-4444-4444-4444-444444444444/match",
        { method: "POST", body: {} },
      );
    });
  });

  it("(d) THE CLEARANCE STATEMENT renders the engine's own totals VERBATIM", async () => {
    bffFetchMock.mockResolvedValue(resultOk(CLEARANCE) as never);
    render(
      <ToastProvider>
        <AccountingIntercompanyBoard
          locale="en"
          initialVouchers={[]}
          vouchersError={null}
          initialLinks={[]}
          linksError={null}
          canAct
        />
      </ToastProvider>,
    );
    const textboxes = screen.getAllByRole("textbox");
    fireEvent.change(textboxes[0]!, { target: { value: "group-1" } });
    const dateInput = screen.getByLabelText("As of");
    fireEvent.change(dateInput, { target: { value: "2026-12-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Load statement" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "accounting/intercompany/trade/clearance?groupId=group-1&asOf=2026-12-31",
      );
    });
    await waitFor(() => {
      expect(screen.getAllByText("0.0000").length).toBeGreaterThanOrEqual(1);
    });
  });
});
