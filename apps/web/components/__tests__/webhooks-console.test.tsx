/**
 * PHASE-055 (W-91 — T-11, D-15, IN-21/UX-09) THE WEBHOOKS CONSOLE's
 * component tests (the tax-stamp-board pattern):
 *
 * - THE ENDPOINTS BOARD renders the register VERBATIM (the DATA-SLOT law —
 *   the url, the event-type badges, the status ladder, the auto-disable
 *   reason's own display state).
 * - THE CREATE ACT posts the exact body (https + the declared types only)
 *   and the SHOW-ONCE secret reveal appears (INV-040's own class).
 * - THE DELIVERY CONSOLE renders the ledger rows VERBATIM (the seq, the
 *   attempts ladder, the HTTP status) and the PAYLOAD VIEWER opens with
 *   the payload JSON (the per-delivery row's own face).
 * - THE MANUAL RESEND posts and the register row flips to PENDING (the
 *   attempts ladder resets; the seq NEVER moves).
 * - THE TYPED REFUSAL renders (the disabled endpoint's own wording).
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { WebhookDeliveryRow, WebhookEndpointView } from "../../lib/api-types";
import { WebhooksConsole } from "../webhooks-console";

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

const ACTIVE_ENDPOINT: WebhookEndpointView = {
  id: "wh-1",
  endpointNo: "WH-00001",
  url: "https://hooks.zapier.com/hooks/erp",
  eventTypes: ["invoice.created", "workflow.instance.started"],
  status: "ACTIVE",
  disabledAt: null,
  disabledReason: null,
  secretRotatedAt: "2026-12-05T09:00:00.000Z",
  lastSuccessAt: "2026-12-05T10:05:00.000Z",
  lastFailureAt: null,
  description: "Zapier flow",
  descriptionAr: "تدفق Zapier",
  createdAt: "2026-12-05T08:00:00.000Z",
};

const DISABLED_ENDPOINT: WebhookEndpointView = {
  ...ACTIVE_ENDPOINT,
  id: "wh-2",
  endpointNo: "WH-00002",
  url: "https://hooks.example.com/erp",
  eventTypes: ["partner.updated"],
  status: "DISABLED",
  disabledAt: "2026-12-05T10:00:00.000Z",
  disabledReason: "auto-disabled after 8 attempts (W-88's cap law)",
};

const DELIVERED: WebhookDeliveryRow = {
  id: "dlv-1",
  endpointId: "wh-1",
  seq: 7,
  eventType: "invoice.created",
  entityType: "sales_invoice",
  entityId: "inv-1001",
  payload: { invoiceNo: "INV-1001", total: "1150.0000" },
  attempts: 1,
  nextRetryAt: null,
  lastAttemptAt: "2026-12-05T10:05:00.000Z",
  status: "DELIVERED",
  deliveredAt: "2026-12-05T10:05:00.000Z",
  httpStatus: 200,
  responseDigest: "sha256:ab12",
  createdAt: "2026-12-05T10:04:58.000Z",
};

const RETRYING: WebhookDeliveryRow = {
  ...DELIVERED,
  id: "dlv-2",
  seq: 8,
  attempts: 3,
  status: "PENDING",
  deliveredAt: null,
  httpStatus: 503,
  responseDigest: null,
  nextRetryAt: "2026-12-05T10:11:00.000Z",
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

function renderConsole(
  locale: "ar" | "en",
  endpoints: readonly WebhookEndpointView[],
): void {
  render(
    <ToastProvider>
      <WebhooksConsole
        locale={locale}
        initialEndpoints={endpoints}
        endpointsError={null}
        canManage
        canViewDeliveries
      />
    </ToastProvider>,
  );
}

describe("PHASE-055 W-91 — the webhooks console", () => {
  it("(a) the endpoints board renders the register VERBATIM (the DATA-SLOT law)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderConsole("en", [ACTIVE_ENDPOINT, DISABLED_ENDPOINT]);
    expect(screen.getByText("WH-00001")).toBeTruthy();
    expect(screen.getByText("WH-00002")).toBeTruthy();
    expect(screen.getByText("https://hooks.zapier.com/hooks/erp")).toBeTruthy();
    // The event-type identifiers render as the contract surface they are.
    expect(screen.getByText("invoice.created")).toBeTruthy();
    expect(screen.getByText("workflow.instance.started")).toBeTruthy();
    expect(screen.getByText("partner.updated")).toBeTruthy();
    // The status ladder's two faces.
    expect(screen.getByText("Active")).toBeTruthy();
    expect(screen.getByText("Disabled")).toBeTruthy();
  });

  it("(b) the create act posts the exact body and the SHOW-ONCE secret reveal appears", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderConsole("en", []);
    fireEvent.click(screen.getByRole("button", { name: "Add an endpoint" }));
    const textboxes = screen.getAllByRole("textbox");
    // Dialog textboxes: [url, description, descriptionAr].
    fireEvent.change(textboxes[0]!, { target: { value: "https://hooks.make.com/erp" } });
    // The event picker: the CDC group's first checkbox (invoice.created)
    // + the workflow group's first (workflow.instance.started).
    const checkboxes = screen.getAllByRole("checkbox");
    fireEvent.click(checkboxes[0]!);
    fireEvent.click(checkboxes[8]!);

    bffFetchMock.mockResolvedValueOnce(
      resultOk({
        rawSecret: "whsec_SHOWONCE0000000001",
        endpoint: ACTIVE_ENDPOINT,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("platform/webhooks", {
        method: "POST",
        body: {
          url: "https://hooks.make.com/erp",
          eventTypes: ["workflow.instance.started", "invoice.created"],
        },
      });
    });
    // THE SHOW-ONCE REVEAL — the raw secret's only surface.
    await waitFor(() => {
      expect(screen.getByText("whsec_SHOWONCE0000000001")).toBeTruthy();
    });
    expect(
      screen.getByText("Store the signing secret now — it will never be shown again"),
    ).toBeTruthy();
  });

  it("(c) the delivery console renders the ledger rows VERBATIM + the payload viewer opens", async () => {
    bffFetchMock.mockResolvedValue(resultOk([DELIVERED, RETRYING]) as never);
    renderConsole("en", [ACTIVE_ENDPOINT]);
    // Open the row-actions kebab (the keyboard path — the trade-shipments
    // precedent) and pick the delivery log.
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const logItem = await waitFor(() => screen.getByRole("menuitem", { name: "Delivery log" }));
    fireEvent.click(logItem);

    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("platform/webhooks/wh-1/deliveries");
    });
    // The ledger rows render VERBATIM — the seq, the attempts ladder, the
    // HTTP status (never a client-side re-derivation).
    await waitFor(() => {
      expect(screen.getByText("7")).toBeTruthy();
      expect(screen.getByText("8")).toBeTruthy();
      expect(screen.getByText("1")).toBeTruthy();
      expect(screen.getByText("3")).toBeTruthy();
      expect(screen.getByText("200")).toBeTruthy();
      expect(screen.getByText("503")).toBeTruthy();
      expect(screen.getByText("Delivered")).toBeTruthy();
      expect(screen.getByText("Pending")).toBeTruthy();
    });

    // THE PAYLOAD VIEWER — one delivery's own row (the payload JSON).
    fireEvent.click(screen.getAllByRole("button", { name: "Payload" })[0]!);
    await waitFor(() => {
      expect(screen.getByText(/INV-1001/)).toBeTruthy();
      expect(screen.getByText(/1150\.0000/)).toBeTruthy();
    });
    expect(screen.getByText("sha256:ab12")).toBeTruthy();
  });

  it("(d) the manual resend posts and the row flips to PENDING (the seq never moves)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([DELIVERED, RETRYING]) as never);
    renderConsole("en", [ACTIVE_ENDPOINT]);
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const logItem = await waitFor(() => screen.getByRole("menuitem", { name: "Delivery log" }));
    fireEvent.click(logItem);
    await waitFor(() => {
      expect(screen.getByText("7")).toBeTruthy();
    });

    // The manual resend — the SAME row re-fired.
    fireEvent.click(screen.getAllByRole("button", { name: "Resend" })[0]!);
    bffFetchMock.mockResolvedValueOnce(resultOk({ resent: "dlv-1", seq: 7 }) as never);
    // The confirm dialog mounts after the log dialog — its Resend button
    // is the LAST one in document order (both dialogs are open).
    fireEvent.click(screen.getAllByRole("button", { name: "Resend" }).at(-1)!);

    // The row flips to PENDING (the attempts ladder resets to 0) while
    // the seq NEVER moves (the row still renders 7 — the stream replay
    // never duplicates the event).
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "platform/webhooks/wh-1/deliveries/dlv-1/resend",
        { method: "POST", body: {} },
      );
    });
    await waitFor(() => {
      expect(screen.getByText("0")).toBeTruthy();
      expect(screen.getByText("7")).toBeTruthy();
      // Both rows now ride the PENDING state (dlv-2 was already PENDING —
      // the flip never touches its neighbor).
      expect(screen.getAllByText("Pending").length).toBe(2);
    });
  });

  it("(e) the typed refusal renders (the disabled endpoint's own wording)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([DELIVERED]) as never);
    renderConsole("en", [ACTIVE_ENDPOINT]);
    const kebab = within(screen.getByRole("grid")).getAllByRole("button", { name: "row actions" })[0]!;
    kebab.focus();
    fireEvent.keyDown(kebab, { key: "Enter" });
    const logItem = await waitFor(() => screen.getByRole("menuitem", { name: "Delivery log" }));
    fireEvent.click(logItem);
    await waitFor(() => {
      expect(screen.getByText("7")).toBeTruthy();
    });

    fireEvent.click(screen.getAllByRole("button", { name: "Resend" })[0]!);
    bffFetchMock.mockResolvedValueOnce(
      resultError(
        "WEBHOOK_ENDPOINT_DISABLED",
        "webhook endpoint wh-1 is DISABLED — re-enable it before this act",
      ) as never,
    );
    // The confirm dialog mounts after the log dialog — its Resend button
    // is the LAST one in document order.
    fireEvent.click(screen.getAllByRole("button", { name: "Resend" }).at(-1)!);
    await waitFor(() => {
      expect(
        screen.getByText("The endpoint is disabled — enable it first."),
      ).toBeTruthy();
    });
  });

  it("(f) the AR parity renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderConsole("ar", [ACTIVE_ENDPOINT, DISABLED_ENDPOINT]);
    expect(screen.getByText("الويب هوكس")).toBeTruthy();
    expect(screen.getByText("نشط")).toBeTruthy();
    expect(screen.getByText("معطّل")).toBeTruthy();
    // The AR subtitle renders Arabic-first (the board's own plane).
    expect(
      screen.getByText(/نقاط استلام الأحداث الصادرة/),
    ).toBeTruthy();
  });
});
