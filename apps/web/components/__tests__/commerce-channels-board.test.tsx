/**
 * PHASE-056 (W-110 — T-15, D-15, N-04/IN-07) THE STORE CHANNELS BOARD's
 * component tests (the webhooks-console pattern):
 *
 * - THE REGISTER renders VERBATIM (the DATA-SLOT law — the CC- numbers,
 *   the platforms, the lifecycle ladder; the honest health state renders
 *   exactly as recorded — lastCallOk/lastCallAt/lastError, never a
 *   fabricated healthy face; the SEALED TOKEN TRIPLE never in the
 *   shapes).
 * - THE CONNECT ACT posts the exact body (the woocommerce consumer pair
 *   — the server's per-platform zod union re-asserted on every write).
 * - THE DISCONNECT CONFIRM posts and the row flips DISCONNECTED.
 * - THE REFRESH ACT posts (the honest per-platform refusal surfaces on
 *   confirm — never a hidden client-side rule).
 * - THE TYPED REFUSAL renders (the lifecycle conflict's own wording).
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { CommerceChannelView } from "../../lib/api-types";
import { CommerceChannelsBoard } from "../commerce-channels-board";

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

const CONNECTED: CommerceChannelView = {
  id: "cc-1",
  connectionNo: "CC-2026-000001",
  platform: "salla",
  storeName: "متجر الرياض",
  storeUrl: "https://riyadh-store.example.com",
  grantedScopes: ["orders.read", "products.write"],
  tokenExpiresAt: "2027-01-05T09:00:00.000Z",
  tokenRotatedAt: null,
  status: "CONNECTED",
  disconnectedAt: null,
  disconnectedBy: null,
  lastCallOk: true,
  lastCallAt: "2026-12-06T09:00:00.000Z",
  lastError: null,
  lastSyncAt: "2026-12-06T08:55:00.000Z",
  description: "The Riyadh flagship",
  descriptionAr: "متجر الرياض الرئيسي",
  createdAt: "2026-12-01T08:00:00.000Z",
  createdBy: null,
};

const TOKEN_EXPIRED: CommerceChannelView = {
  ...CONNECTED,
  id: "cc-2",
  connectionNo: "CC-2026-000002",
  platform: "woocommerce",
  storeName: "shop.example.com",
  storeUrl: "https://shop.example.com",
  grantedScopes: null,
  tokenExpiresAt: null,
  status: "TOKEN_EXPIRED",
  lastCallOk: false,
  lastError: "401 Unauthorized — the admin keys were rotated at the store",
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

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
  channels: readonly CommerceChannelView[],
  canManage = true,
): void {
  render(
    <ToastProvider>
      <CommerceChannelsBoard
        locale={locale}
        initialChannels={channels}
        channelsError={null}
        canManage={canManage}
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

describe("PHASE-056 W-110 — the store channels board", () => {
  it("(a) the register renders VERBATIM (the honest health state)", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en", [CONNECTED, TOKEN_EXPIRED]);
    expect(screen.getByText("CC-2026-000001")).toBeTruthy();
    expect(screen.getByText("CC-2026-000002")).toBeTruthy();
    expect(screen.getByText("متجر الرياض")).toBeTruthy();
    // The status ladder's faces.
    expect(screen.getByText("Connected")).toBeTruthy();
    expect(screen.getByText("Token expired")).toBeTruthy();
    // The honest health state renders exactly as recorded.
    expect(screen.getByText(/OK · /)).toBeTruthy();
    expect(screen.getByText(/Failed · /)).toBeTruthy();
    expect(screen.getByText(/401 Unauthorized/)).toBeTruthy();
    // The token state alone is the display face (the sealed triple never
    // in the shapes) — the never-expires reading renders for WooCommerce.
    expect(screen.getByText("Never expires")).toBeTruthy();
  });

  it("(b) the connect act posts the exact body (the woocommerce consumer pair)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en", []);
    fireEvent.click(screen.getByRole("button", { name: "Connect store" }));
    // The platform select (Radix — the pointer-capture shims above): pick
    // woocommerce (the consumer-key pair's own credential shape).
    const trigger = screen.getByRole("combobox");
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "Enter" });
    fireEvent.click(screen.getByRole("option", { name: "WooCommerce" }));

    const textboxes = screen.getAllByRole("textbox");
    // [storeName, storeUrl, consumerKey, consumerSecret, description, descriptionAr]
    fireEvent.change(textboxes[0]!, { target: { value: "shop.example.com" } });
    fireEvent.change(textboxes[1]!, { target: { value: "https://shop.example.com" } });
    fireEvent.change(textboxes[2]!, { target: { value: "ck_abcdef0123456789" } });
    fireEvent.change(textboxes[3]!, { target: { value: "cs_fedcba9876543210" } });

    bffFetchMock.mockResolvedValueOnce(resultOk(TOKEN_EXPIRED) as never);
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));

    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("integrations/channels", {
        method: "POST",
        body: {
          platform: "woocommerce",
          storeName: "shop.example.com",
          storeUrl: "https://shop.example.com",
          consumerKey: "ck_abcdef0123456789",
          consumerSecret: "cs_fedcba9876543210",
        },
      });
    });
    await waitFor(() => {
      expect(screen.getByText("CC-2026-000002")).toBeTruthy();
    });
  });

  it("(c) the disconnect confirm posts and the row flips DISCONNECTED", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en", [CONNECTED]);
    const disconnectItem = await openRowAction(0, "Disconnect");
    fireEvent.click(disconnectItem);

    const dialog = await screen.findByRole("dialog");
    bffFetchMock.mockResolvedValueOnce(
      resultOk({ ...CONNECTED, status: "DISCONNECTED", disconnectedAt: "2026-12-06T10:00:00.000Z" }) as never,
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm the disconnection" }));

    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("integrations/channels/cc-1/disconnect", {
        method: "POST",
        body: {},
      });
    });
    await waitFor(() => {
      expect(screen.getByText("Disconnected")).toBeTruthy();
    });
  });

  it("(d) the refresh act posts (the honest per-platform refusal surfaces on confirm)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en", [CONNECTED]);
    const refreshItem = await openRowAction(0, "Rotate tokens");
    fireEvent.click(refreshItem);

    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("integrations/channels/cc-1/refresh", {
        method: "POST",
        body: {},
      });
    });
  });

  it("(e) the typed refusal renders (the lifecycle conflict's own wording)", async () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("en", [TOKEN_EXPIRED]);
    const healthItem = await openRowAction(0, "Health check");
    bffFetchMock.mockResolvedValueOnce(
      resultError(
        "COMMERCE_CONNECTION_LIFECYCLE_CONFLICT",
        "the connection cc-2 is DISCONNECTED — this act refuses",
      ) as never,
    );
    fireEvent.click(healthItem);

    await waitFor(() => {
      expect(
        screen.getByText("The current connection state does not allow this action"),
      ).toBeTruthy();
    });
  });

  it("(f) the AR parity renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(resultOk([]) as never);
    renderBoard("ar", [CONNECTED, TOKEN_EXPIRED]);
    expect(screen.getByText("متصل")).toBeTruthy();
    expect(screen.getByText("الرمز منتهٍ")).toBeTruthy();
    // The AR subtitle renders Arabic-first (the board's own plane).
    expect(screen.getByText(/حالة الاتصال الحقيقية/)).toBeTruthy();
  });
});
