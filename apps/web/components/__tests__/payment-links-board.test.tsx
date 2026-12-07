/**
 * PHASE-056 (W-110 — T-15, D-15, IN-03) THE PAYMENT-LINKS BOARD's
 * component tests (the webhooks-console pattern):
 *
 * - THE REGISTER renders VERBATIM (the DATA-SLOT law — the PL- numbers,
 *   the providers, the amounts + currencies, the lifecycle ladder; the
 *   payer URL is the server-built shareable face — the 64-hex token NEVER
 *   in the shapes).
 * - THE ISSUE ACT posts the exact body (the invoice UUID + the provider)
 *   and the created row joins the register.
 * - THE DELIVER ACT posts the exact body (the 041 channel + the optional
 *   recipient).
 * - THE REFUND ACT posts the exact body (the omitted amount = the full
 *   remainder — the server's own law) and re-reads the register.
 * - THE CANCEL CONFIRM posts and the row flips CANCELLED.
 * - THE TYPED REFUSAL renders (the standing-live-link floor's own
 *   wording).
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { PaymentLinkView } from "../../lib/api-types";
import { PaymentLinksBoard } from "../payment-links-board";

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

const ISSUED: PaymentLinkView = {
  id: "plink-1",
  linkNo: "PL-2026-000001",
  invoiceId: "018f6b2e-1111-4000-8000-000000000001",
  providerId: "moyasar",
  providerRef: "pay_moyasar_001",
  url: "https://checkout.moyasar.com/pay_moyasar_001",
  payerUrl: "https://pay.erp.example.com/api/v1/pay/pl/abcd1234efgh5678",
  amount: "1150.00",
  currencyCode: "SAR",
  status: "ISSUED",
  expiresAt: "2027-01-05T09:00:00.000Z",
  paidAt: null,
  cancelledAt: null,
  cancelledBy: null,
  providerPaymentRef: null,
  refundedAt: null,
  refundedAmount: "0.00",
  lastDeliveryChannel: null,
  description: "Invoice INV-1001",
  descriptionAr: "فاتورة INV-1001",
  createdAt: "2026-12-06T08:00:00.000Z",
  createdBy: null,
};

const PAID: PaymentLinkView = {
  ...ISSUED,
  id: "plink-2",
  linkNo: "PL-2026-000002",
  providerId: "tap",
  providerRef: "pay_tap_002",
  url: "https://checkout.tap.company/pay_tap_002",
  payerUrl: "https://pay.erp.example.com/api/v1/pay/pl/9999ddddeeee8888",
  amount: "575.00",
  currencyCode: "SAR",
  status: "PAID",
  paidAt: "2026-12-06T09:15:00.000Z",
  providerPaymentRef: "ch_tap_002",
  refundedAmount: "115.00",
  lastDeliveryChannel: "WHATSAPP",
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

function resultError(
  code: string,
  message: string,
): { ok: false; status: number; error: { code: string; message: string } } {
  return { ok: false, status: 409, error: { code, message } };
}

function renderBoard(
  locale: "ar" | "en",
  links: readonly PaymentLinkView[],
  canManage = true,
  canRefund = true,
): void {
  render(
    <ToastProvider>
      <PaymentLinksBoard
        locale={locale}
        initialLinks={links}
        linksError={null}
        canManage={canManage}
        canRefund={canRefund}
      />
    </ToastProvider>,
  );
}

function openRowAction(rowIndex: number, actionName: string) {
  const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[rowIndex]!;
  kebab.focus();
  fireEvent.keyDown(kebab, { key: "Enter" });
  return waitFor(() => screen.getAllByRole("menuitem", { name: actionName })[0]!);
}

describe("PHASE-056 W-110 — the payment-links board", () => {
  it("(a) the register renders VERBATIM (the DATA-SLOT law)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en", [ISSUED, PAID]);
    expect(screen.getByText("PL-2026-000001")).toBeTruthy();
    expect(screen.getByText("PL-2026-000002")).toBeTruthy();
    // The amounts render as the wire's major-unit strings + the currency.
    expect(screen.getByText(/1150\.00 SAR/)).toBeTruthy();
    expect(screen.getByText(/575\.00 SAR/)).toBeTruthy();
    // The refunded reflection renders VERBATIM (never recomputed).
    expect(screen.getByText(/115\.00 of 575\.00 refunded/)).toBeTruthy();
    // The lifecycle ladder's faces.
    expect(screen.getByText("Issued")).toBeTruthy();
    expect(screen.getByText("Paid")).toBeTruthy();
    // The last delivery channel renders as the contract surface it is.
    expect(screen.getByText("WHATSAPP")).toBeTruthy();
  });

  it("(b) the issue act posts the exact body and the created row joins the register", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en", []);
    fireEvent.click(screen.getByRole("button", { name: "Issue link" }));
    const textboxes = screen.getAllByRole("textbox");
    // Dialog textboxes: [invoiceId, description, descriptionAr].
    fireEvent.change(textboxes[0]!, {
      target: { value: "018f6b2e-1111-4000-8000-000000000001" },
    });
    fireEvent.change(textboxes[1]!, { target: { value: "Invoice INV-1001" } });

    bffFetchMock.mockResolvedValueOnce(resultOk(ISSUED) as never);
    fireEvent.click(screen.getByRole("button", { name: "Issue the link" }));

    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("billing/payment-links", {
        method: "POST",
        body: {
          invoiceId: "018f6b2e-1111-4000-8000-000000000001",
          providerId: "moyasar",
          description: "Invoice INV-1001",
        },
      });
    });
    await waitFor(() => {
      expect(screen.getByText("PL-2026-000001")).toBeTruthy();
    });
  });

  it("(c) the deliver act posts the exact body (the 041 channel + the optional recipient)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en", [ISSUED]);
    const deliverItem = await openRowAction(0, "Deliver link");
    fireEvent.click(deliverItem);

    const dialog = await screen.findByRole("dialog");
    const recipientInput = within(dialog).getAllByRole("textbox")[0]!;
    fireEvent.change(recipientInput, { target: { value: "+966501234567" } });

    bffFetchMock.mockResolvedValueOnce(
      resultOk({
        link: { ...ISSUED, lastDeliveryChannel: "WHATSAPP" },
        recipient: "+966501234567",
        outboundId: "out-1",
      }) as never,
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Deliver" }));

    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("billing/payment-links/plink-1/deliver", {
        method: "POST",
        body: { channel: "EMAIL", locale: "ar", recipient: "+966501234567" },
      });
    });
  });

  it("(d) the refund act posts the exact body (the omitted amount = the full remainder)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([PAID]) as never);
    renderBoard("en", [PAID]);
    const refundItem = await openRowAction(0, "Refund");
    fireEvent.click(refundItem);

    const dialog = await screen.findByRole("dialog");
    bffFetchMock.mockResolvedValueOnce(
      resultOk({
        refundId: "rf-1",
        refundRef: "re_tap_002",
        journalEntryId: "je-1",
        refundedAmount: "575.00",
        cumulativeRefunded: "575.00",
        linkStatus: "REFUNDED",
      }) as never,
    );
    // The register re-read after the refund (the server's own reflection).
    bffFetchMock.mockResolvedValueOnce(
      resultOk([{ ...PAID, status: "REFUNDED" as const, refundedAmount: "575.00" }]) as never,
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Execute the refund" }));

    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("billing/payment-links/plink-2/refund", {
        method: "POST",
        body: {},
      });
    });
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("billing/payment-links");
    });
  });

  it("(e) the cancel confirm posts and the row flips CANCELLED", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en", [ISSUED]);
    const cancelItem = await openRowAction(0, "Cancel link");
    fireEvent.click(cancelItem);

    const dialog = await screen.findByRole("dialog");
    bffFetchMock.mockResolvedValueOnce(resultOk({ ...ISSUED, status: "CANCELLED" }) as never);
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm the cancellation" }));

    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("billing/payment-links/plink-1/cancel", {
        method: "POST",
        body: {},
      });
    });
    await waitFor(() => {
      expect(screen.getByText("Cancelled")).toBeTruthy();
    });
  });

  it("(f) the typed refusal renders (the standing-live-link floor's own wording)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en", []);
    fireEvent.click(screen.getByRole("button", { name: "Issue link" }));
    const textboxes = screen.getAllByRole("textbox");
    fireEvent.change(textboxes[0]!, {
      target: { value: "018f6b2e-1111-4000-8000-000000000001" },
    });

    bffFetchMock.mockResolvedValueOnce(
      resultError(
        "PAYMENT_LINK_ALREADY_ISSUED",
        "a live PL- link already stands for this invoice + provider",
      ) as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "Issue the link" }));
    await waitFor(() => {
      expect(
        screen.getByText("A live link already stands for this invoice and provider"),
      ).toBeTruthy();
    });
  });

  it("(g) the AR parity renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("ar", [ISSUED, PAID]);
    expect(screen.getByText("مُصدَر")).toBeTruthy();
    expect(screen.getByText("مدفوع")).toBeTruthy();
    // The AR subtitle renders Arabic-first (the board's own plane).
    expect(screen.getByText(/رابط دفع مستضاف/)).toBeTruthy();
  });
});
