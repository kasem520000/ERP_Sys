/**
 * PHASE-056 (W-110 — T-15, D-15, IN-05) THE PAYMENT WEBHOOK CONSOLE's
 * component tests (the webhooks-console pattern, the INBOUND reading):
 *
 * - THE LEDGER renders VERBATIM (the DATA-SLOT law — the provider ids,
 *   the event ids, the event types, the signature ladder, the outcome
 *   ladder; the receipt join renders the posted receipt's own link).
 * - THE PAYLOAD VIEWER opens with the recorded bytes (the provider's own
 *   payload JSON — never a re-derivation).
 * - THE APPEND-EVIDENCE LAW: the console offers NO resend/edit/delete —
 *   the row actions carry the payload viewer ALONE.
 * - THE FILTERED REFRESH posts the status + link filters on the register
 *   read (the console's own query).
 * - THE TYPED REFUSAL renders on the refresh (the malformed link floor).
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { PaymentProviderEventRow } from "../../lib/api-types";
import { PaymentWebhookConsole } from "../payment-webhook-console";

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

const PROCESSED: PaymentProviderEventRow = {
  id: "pev-1",
  providerId: "moyasar",
  providerEventId: "evt_moyasar_0001",
  linkId: "plink-1",
  eventType: "payment.paid",
  payload: { id: "evt_moyasar_0001", amount: "115000", currency: "SAR", status: "paid" },
  signatureValid: true,
  status: "PROCESSED",
  processedAt: "2026-12-06T09:15:30.000Z",
  receiptId: "018f6b2e-2222-4000-8000-00000000000r",
  errorDetail: null,
  createdAt: "2026-12-06T09:15:29.000Z",
};

const REJECTED: PaymentProviderEventRow = {
  ...PROCESSED,
  id: "pev-2",
  providerId: "tap",
  providerEventId: "evt_tap_0002",
  linkId: null,
  eventType: "payment.refunded",
  payload: { id: "evt_tap_0002", reference: "ref-unknown" },
  signatureValid: false,
  status: "REJECTED",
  processedAt: null,
  receiptId: null,
  errorDetail: "the signature verification failed: the digest does not tie",
  createdAt: "2026-12-06T10:00:00.000Z",
};

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

function resultError(
  code: string,
  message: string,
): { ok: false; status: number; error: { code: string; message: string } } {
  return { ok: false, status: 422, error: { code, message } };
}

function renderConsole(
  locale: "ar" | "en",
  events: readonly PaymentProviderEventRow[],
): void {
  render(
    <ToastProvider>
      <PaymentWebhookConsole
        locale={locale}
        initialEvents={events}
        eventsError={null}
        canView
      />
    </ToastProvider>,
  );
}

describe("PHASE-056 W-110 — the payment webhook console", () => {
  it("(a) the ledger renders VERBATIM (the DATA-SLOT law)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderConsole("en", [PROCESSED, REJECTED]);
    // The provider ids + event ids render as the contract surface they are.
    expect(screen.getByText("moyasar")).toBeTruthy();
    expect(screen.getByText("tap")).toBeTruthy();
    expect(screen.getByText("evt_moyasar_0001")).toBeTruthy();
    expect(screen.getByText("evt_tap_0002")).toBeTruthy();
    expect(screen.getByText("payment.paid")).toBeTruthy();
    expect(screen.getByText("payment.refunded")).toBeTruthy();
    // The signature ladder + the outcome ladder.
    expect(screen.getByText("Valid")).toBeTruthy();
    expect(screen.getAllByText("Invalid").length).toBeGreaterThan(0);
    expect(screen.getByText("Processed")).toBeTruthy();
    expect(screen.getByText("Rejected")).toBeTruthy();
  });

  it("(b) the payload viewer opens with the recorded bytes (the REJECTED row's own error detail — the signature floor's own record)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderConsole("en", [REJECTED]);
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const payloadItem = await waitFor(() => screen.getByRole("menuitem", { name: "View payload" }));
    fireEvent.click(payloadItem);

    const dialog = await screen.findByRole("dialog");
    // The payload JSON — the provider's own recorded bytes (the event id
    // renders both in the dialog's own description join and in the
    // payload's id field — VERBATIM on both surfaces).
    expect(within(dialog).getAllByText(/evt_tap_0002/).length).toBeGreaterThanOrEqual(2);
    expect(within(dialog).getByText(/ref-unknown/)).toBeTruthy();
    // The REJECTED row's own error detail renders (the signature floor's
    // own record).
    expect(within(dialog).getByText(/digest does not tie/)).toBeTruthy();
  });

  it("(c) the append-evidence law: the row actions carry the payload viewer ALONE (no resend, no edit, no delete)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderConsole("en", [PROCESSED]);
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    await waitFor(() => screen.getByRole("menuitem", { name: "View payload" }));
    const menu = screen.getByRole("menu");
    const items = within(menu).getAllByRole("menuitem");
    expect(items).toHaveLength(1);
  });

  it("(d) the filtered refresh reads the register with the status + link filters", async () => {
    bffFetchMock.mockResolvedValue(resultOk([PROCESSED]) as never);
    renderConsole("en", [PROCESSED]);
    // The link filter input.
    const filterInput = screen.getByLabelText(/Filter by link id/);
    fireEvent.change(filterInput, { target: { value: "plink-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));

    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("billing/payment-webhook-events?linkId=plink-1");
    });
  });

  it("(e) the typed refusal renders on the refresh (the malformed link floor)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderConsole("en", [PROCESSED]);
    const filterInput = screen.getByLabelText(/Filter by link id/);
    fireEvent.change(filterInput, { target: { value: "not-a-uuid" } });
    bffFetchMock.mockResolvedValueOnce(
      resultError("VALIDATION_ERROR", "the linkId filter must be a UUID") as never,
    );
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => {
      expect(screen.getByText("Invalid input — please check the fields.")).toBeTruthy();
    });
  });

  it("(f) the AR parity renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderConsole("ar", [PROCESSED, REJECTED]);
    expect(screen.getByText("معالَج")).toBeTruthy();
    expect(screen.getByText("مرفوض")).toBeTruthy();
    expect(screen.getByText("صالح")).toBeTruthy();
    // The AR subtitle renders Arabic-first (the console's own plane).
    expect(screen.getByText(/سجل استيعاب أحداث المزوّدين/)).toBeTruthy();
  });
});
