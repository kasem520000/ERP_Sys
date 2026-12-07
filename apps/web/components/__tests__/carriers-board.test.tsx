/**
 * PHASE-056 (W-110 — T-15, D-15, S-13/IN-09/IN-10) THE CARRIERS BOARD's
 * component tests (the webhooks-console pattern):
 *
 * - THE INVOICE-SHIPMENT PANEL loads the per-invoice register (D-12's own
 *   shape — the honest empty state before an invoice is entered).
 * - THE REGISTER renders VERBATIM (the DATA-SLOT law — the CS- numbers,
 *   the carriers, the carrier's OWN rate as recorded, never a fabricated
 *   tariff; the tracking numbers, the status ladder).
 * - THE QUOTE ACT posts the exact body (the invoice + the carrier + the
 *   weight) and the register loads through the invoice's own panel.
 * - THE LABEL CONFIRM posts (the LABEL_CREATED transition — the server's
 *   own ladder the authority).
 * - THE TRACK ACT posts (the milestone sweep + the 041 notifications)
 *   and the milestones view renders the append-only ledger.
 * - THE TYPED REFUSAL renders (the lifecycle conflict's own wording).
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { CarrierShipmentView } from "../../lib/api-types";
import { CarriersBoard } from "../carriers-board";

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

const QUOTED: CarrierShipmentView = {
  id: "cs-1",
  shipmentNo: "CS-2026-000001",
  carrier: "aramex",
  invoiceId: "018f6b2e-3333-4000-8000-000000000001",
  rateQuote: { service: "DOM", amount: 2500, currency: "SAR" },
  rateAmount: "25.00",
  rateCurrency: "SAR",
  serviceName: "DOM Express",
  weightGrams: 1500,
  destinationCountry: "SA",
  trackingNumber: null,
  labelUri: null,
  status: "QUOTED",
  deliveredAt: null,
  description: null,
  descriptionAr: null,
  createdAt: "2026-12-06T08:00:00.000Z",
  events: [],
};

const IN_TRANSIT: CarrierShipmentView = {
  ...QUOTED,
  id: "cs-2",
  shipmentNo: "CS-2026-000002",
  carrier: "dhl",
  trackingNumber: "DHL-REF-000002",
  labelUri: "s3://labels/cs-2.pdf",
  status: "IN_TRANSIT",
  rateAmount: "48.50",
  rateCurrency: "SAR",
  serviceName: "EXPRESS WORLDWIDE",
  events: [
    {
      id: "cse-1",
      shipmentId: "cs-2",
      milestone: "label_created",
      description: "The label is created at DHL",
      occurredAt: "2026-12-06T09:00:00.000Z",
      raw: { code: "LABEL" },
      notifiedAt: null,
      createdAt: "2026-12-06T09:00:01.000Z",
    },
    {
      id: "cse-2",
      shipmentId: "cs-2",
      milestone: "in_transit",
      description: "The package is in transit",
      occurredAt: "2026-12-06T10:30:00.000Z",
      raw: { code: "IT" },
      notifiedAt: "2026-12-06T10:30:05.000Z",
      createdAt: "2026-12-06T10:30:01.000Z",
    },
  ],
};

const INVOICE_ID = "018f6b2e-3333-4000-8000-000000000001";

function resultOk<T>(data: T): { ok: true; data: T } {
  return { ok: true, data };
}

function resultError(
  code: string,
  message: string,
): { ok: false; status: number; error: { code: string; message: string } } {
  return { ok: false, status: 409, error: { code, message } };
}

function renderBoard(locale: "ar" | "en", canManage = true): void {
  render(
    <ToastProvider>
      <CarriersBoard locale={locale} canManage={canManage} />
    </ToastProvider>,
  );
}

function loadInvoice(labelRegex: RegExp, loadButtonName: string): void {
  fireEvent.change(screen.getByLabelText(labelRegex), { target: { value: INVOICE_ID } });
  fireEvent.click(screen.getByRole("button", { name: loadButtonName }));
}

/** The register's own readiness await — the async state flush before the
 * row actions open (the load is async; the kebab queries need the grid). */
async function loadInvoiceAndWait(
  labelRegex: RegExp,
  loadButtonName: string,
  firstShipmentNo: string,
): Promise<void> {
  loadInvoice(labelRegex, loadButtonName);
  await waitFor(() => {
    expect(screen.getByText(firstShipmentNo)).toBeTruthy();
  });
}

function openRowAction(rowIndex: number, actionName: string) {
  const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[rowIndex]!;
  kebab.focus();
  fireEvent.keyDown(kebab, { key: "Enter" });
  return waitFor(() => screen.getAllByRole("menuitem", { name: actionName })[0]!);
}

describe("PHASE-056 W-110 — the carriers board", () => {
  it("(a) the honest empty state precedes the invoice (D-12's own shape)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    expect(
      screen.getByText("Enter an invoice id to view and quote its shipments."),
    ).toBeTruthy();
    // The load act reads the per-invoice register.
    loadInvoice(/Invoice id/, "Load shipments");
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        `integrations/carriers/shipments?invoiceId=${INVOICE_ID}`,
      );
    });
  });

  it("(b) the register renders VERBATIM (the carrier's OWN rate, never a fabricated tariff)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([QUOTED, IN_TRANSIT]) as never);
    renderBoard("en");
    loadInvoice(/Invoice id/, "Load shipments");
    await waitFor(() => {
      expect(screen.getByText("CS-2026-000001")).toBeTruthy();
      expect(screen.getByText("CS-2026-000002")).toBeTruthy();
    });
    expect(screen.getByText(/25\.00 SAR/)).toBeTruthy();
    expect(screen.getByText(/48\.50 SAR/)).toBeTruthy();
    expect(screen.getByText("DOM Express")).toBeTruthy();
    expect(screen.getByText("EXPRESS WORLDWIDE")).toBeTruthy();
    // Both fixture rows carry the same 1500 g weight — the register renders
    // each row's own cell (never a deduplicated column).
    expect(screen.getAllByText("1500")).toHaveLength(2);
    // The tracking number renders as recorded; the quoted row shows the
    // honest no-number-yet reading.
    expect(screen.getByText("DHL-REF-000002")).toBeTruthy();
    expect(screen.getByText("No number yet")).toBeTruthy();
    // The status ladder's faces.
    expect(screen.getByText("Quoted")).toBeTruthy();
    expect(screen.getByText("In transit")).toBeTruthy();
  });

  it("(c) the quote act posts the exact body and the register loads through the invoice's panel", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en");
    fireEvent.click(screen.getByRole("button", { name: "Request a quote" }));
    const dialog = await screen.findByRole("dialog");
    const textboxes = within(dialog).getAllByRole("textbox");
    // [invoiceId, weightGrams, destinationCountry]
    fireEvent.change(textboxes[0]!, { target: { value: INVOICE_ID } });
    fireEvent.change(textboxes[1]!, { target: { value: "1500" } });
    fireEvent.change(textboxes[2]!, { target: { value: "SA" } });

    bffFetchMock.mockResolvedValueOnce(resultOk(QUOTED) as never);
    bffFetchMock.mockResolvedValueOnce(resultOk([QUOTED]) as never);
    fireEvent.click(within(dialog).getByRole("button", { name: "Quote" }));

    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("integrations/carriers/quotes", {
        method: "POST",
        body: { invoiceId: INVOICE_ID, carrier: "aramex", weightGrams: 1500, destinationCountry: "SA" },
      });
    });
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        `integrations/carriers/shipments?invoiceId=${INVOICE_ID}`,
      );
    });
  });

  it("(d) the label confirm posts (the LABEL_CREATED transition)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([QUOTED]) as never);
    renderBoard("en");
    await loadInvoiceAndWait(/Invoice id/, "Load shipments", "CS-2026-000001");
    const labelItem = await openRowAction(0, "Create label");
    fireEvent.click(labelItem);

    const dialog = await screen.findByRole("dialog");
    bffFetchMock.mockResolvedValueOnce(resultOk({ ...QUOTED, status: "LABEL_CREATED" }) as never);
    bffFetchMock.mockResolvedValueOnce(resultOk([{ ...QUOTED, status: "LABEL_CREATED" }]) as never);
    fireEvent.click(within(dialog).getByRole("button", { name: "Create the label" }));

    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "integrations/carriers/shipments/cs-1/create-label",
        { method: "POST", body: {} },
      );
    });
  });

  it("(e) the track act posts and the milestones view renders the append-only ledger", async () => {
    bffFetchMock.mockResolvedValue(resultOk([IN_TRANSIT]) as never);
    renderBoard("en");
    await loadInvoiceAndWait(/Invoice id/, "Load shipments", "CS-2026-000002");
    const trackItem = await openRowAction(0, "Refresh tracking");
    bffFetchMock.mockResolvedValueOnce(
      resultOk({ shipment: { ...IN_TRANSIT }, newEvents: 1, notified: 1 }) as never,
    );
    bffFetchMock.mockResolvedValueOnce(resultOk([IN_TRANSIT]) as never);
    fireEvent.click(trackItem);

    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("integrations/carriers/shipments/cs-2/track", {
        method: "POST",
        body: {},
      });
    });

    // The milestones view — the append-only ledger with the notified-at
    // stamps (the 041-channel notification's own evidence).
    const eventsItem = await openRowAction(0, "Tracking milestones");
    fireEvent.click(eventsItem);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("label_created")).toBeTruthy();
    expect(within(dialog).getByText("in_transit")).toBeTruthy();
    expect(within(dialog).getByText("The package is in transit")).toBeTruthy();
    expect(within(dialog).getAllByText("Not notified")).toHaveLength(1);
    expect(within(dialog).getAllByText("Notified")).toHaveLength(1);
  });

  it("(f) the typed refusal renders (the lifecycle conflict's own wording)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([QUOTED]) as never);
    renderBoard("en");
    await loadInvoiceAndWait(/Invoice id/, "Load shipments", "CS-2026-000001");
    const trackItem = await openRowAction(0, "Refresh tracking");
    bffFetchMock.mockResolvedValueOnce(
      resultError(
        "CARRIER_SHIPMENT_LIFECYCLE_CONFLICT",
        "the shipment cs-1 is CANCELLED — this act refuses",
      ) as never,
    );
    fireEvent.click(trackItem);

    await waitFor(() => {
      expect(
        screen.getByText("The current shipment state does not allow this action"),
      ).toBeTruthy();
    });
  });

  it("(g) the AR parity renders Arabic-first", async () => {
    bffFetchMock.mockResolvedValue(resultOk([QUOTED, IN_TRANSIT]) as never);
    renderBoard("ar");
    await loadInvoiceAndWait(/معرّف الفاتورة/, "تحميل الشحنات", "CS-2026-000001");
    await waitFor(() => {
      expect(screen.getByText("مُسعَّر")).toBeTruthy();
      expect(screen.getByText("قيد النقل")).toBeTruthy();
    });
    // The AR subtitle renders Arabic-first (the board's own plane).
    expect(screen.getByText(/مراحل التتبع على الفاتورة/)).toBeTruthy();
  });
});
