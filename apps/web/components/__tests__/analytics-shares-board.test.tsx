/**
 * PHASE-057 (W-127 — T-12) THE SHARES REGISTER BOARD's component specs
 * (the W-126 boards wave's own deferred register): the RS- rows render
 * VERBATIM (never the token hash — not exposable material), the runtime
 * EXPIRED reading is honest (never a stored transition), and the revoke
 * act POSTs the honest idempotent terminal.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { ReportShareRowView } from "../../lib/api-types";
import { AnalyticsSharesBoard } from "../analytics-shares-board";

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

function ok<T>(data: T): { ok: true; data: T; status: number } {
  return { ok: true, data, status: 200 };
}

const SHARE: ReportShareRowView = {
  id: "11111111-1111-4111-8111-111111111113",
  shareNo: "RS-2026-000001",
  definitionId: "22222222-2222-4222-8222-222222222223",
  locale: "ar",
  expiresAt: "2099-01-01T00:00:00.000Z",
  revokedAt: null,
  createdBy: "5f5f5f5f-0000-4000-8000-00000000005f",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
  version: 1,
};

const EXPIRED: ReportShareRowView = {
  ...SHARE,
  id: "11111111-1111-4111-8111-111111111114",
  shareNo: "RS-2026-000002",
  expiresAt: "2020-01-01T00:00:00.000Z",
};

function openRowAction(actionName: string): void {
  const kebab = within(screen.getByRole("grid"))
    .getAllByRole("button", { name: "row actions" })[0]!;
  kebab.focus();
  fireEvent.keyDown(kebab, { key: "Enter" });
  const item = screen.getAllByRole("menuitem", { name: actionName })[0]!;
  fireEvent.click(item);
}

describe("PHASE-057 W-127 — the shares register board", () => {
  it("renders the register VERBATIM (the RS- rows; the active badge; never the token hash)", () => {
    bffFetchMock.mockResolvedValue(ok({}) as never);
    render(
      <ToastProvider>
        <AnalyticsSharesBoard
          locale="en"
          shares={[SHARE, EXPIRED]}
          definitionNames={{ [SHARE.definitionId]: "Net by month" }}
          canRevoke
        />
      </ToastProvider>,
    );
    expect(screen.getByText("RS-2026-000001")).toBeTruthy();
    expect(screen.getAllByText("Net by month").length).toBe(2);
    expect(screen.getByText("Active")).toBeTruthy();
    // The runtime EXPIRED reading (never a stored transition — the 0170 law).
    expect(screen.getByText("Expired")).toBeTruthy();
  });

  it("THE REVOKE ACT POSTs the honest idempotent terminal (the register carries NO delete)", async () => {
    bffFetchMock.mockResolvedValueOnce(ok({ ...SHARE, revokedAt: "2026-12-08T01:00:00.000Z" }) as never);
    render(
      <ToastProvider>
        <AnalyticsSharesBoard locale="en" shares={[SHARE]} definitionNames={{}} canRevoke />
      </ToastProvider>,
    );
    openRowAction("Revoke");
    fireEvent.click(await screen.findByRole("button", { name: "Revoke the share" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        `analytics/shares/${SHARE.id}/revoke`,
        { method: "POST" },
      );
    });
    expect(await screen.findByText("Revoked")).toBeTruthy();
  });

  it("THE AR PARITY renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(ok({}) as never);
    render(
      <ToastProvider>
        <AnalyticsSharesBoard locale="ar" shares={[SHARE]} definitionNames={{}} canRevoke={false} />
      </ToastProvider>,
    );
    expect(screen.getAllByText("سجل المشاركات").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("رقم المشاركة")).toBeTruthy();
  });
});
