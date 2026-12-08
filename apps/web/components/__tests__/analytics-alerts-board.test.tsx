/**
 * PHASE-057 (W-127 — T-12) THE ALERTS BOARD's component specs (the
 * payment-links-board pattern): the RA- register renders VERBATIM (the
 * threshold's wire numeric string — ADR-0009), the pause act PATCHes the
 * honest active axis, the evaluate act POSTs through the SAME evaluateAlert
 * the sweep rides and renders the honest outcome, and the AR parity
 * renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { ReportAlertView } from "../../lib/api-types";
import { AnalyticsAlertsBoard } from "../analytics-alerts-board";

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

const ALERT: ReportAlertView = {
  id: "11111111-1111-4111-8111-111111111112",
  alertNo: "RA-2026-000001",
  name: "Net watch",
  nameAr: null,
  datasetId: "sales",
  measureId: "net_total",
  filters: {},
  operator: "gt",
  threshold: "1000.0000",
  channels: ["IN_APP", "EMAIL"],
  recipients: ["5f5f5f5f-0000-4000-8000-00000000006f"],
  dedupeWindowMinutes: 240,
  active: true,
  lastFiredAt: null,
  lastValue: null,
  createdAt: "2026-12-01T00:00:00.000Z",
};

function openRowAction(actionName: string): void {
  const kebab = within(screen.getByRole("grid"))
    .getAllByRole("button", { name: "row actions" })[0]!;
  kebab.focus();
  fireEvent.keyDown(kebab, { key: "Enter" });
  const item = screen.getAllByRole("menuitem", { name: actionName })[0]!;
  fireEvent.click(item);
}

describe("PHASE-057 W-127 — the alerts board", () => {
  it("renders the register VERBATIM (the RA- rows, the closed-catalog condition, the wire numeric threshold)", () => {
    bffFetchMock.mockResolvedValue(ok({}) as never);
    render(
      <ToastProvider>
        <AnalyticsAlertsBoard locale="en" alerts={[ALERT]} canManage />
      </ToastProvider>,
    );
    expect(screen.getByText("RA-2026-000001")).toBeTruthy();
    expect(screen.getByText("Net watch")).toBeTruthy();
    expect(screen.getByText(/sales\.net_total/)).toBeTruthy();
    expect(screen.getByText("1000.0000")).toBeTruthy();
    expect(screen.getByText(/IN_APP \+ EMAIL/)).toBeTruthy();
  });

  it("THE PAUSE ACT PATCHes the honest active axis", async () => {
    bffFetchMock.mockResolvedValueOnce(ok({ ...ALERT, active: false }) as never);
    render(
      <ToastProvider>
        <AnalyticsAlertsBoard locale="en" alerts={[ALERT]} canManage />
      </ToastProvider>,
    );
    openRowAction("Pause/resume");
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        `analytics/alerts/${ALERT.id}`,
        { method: "PATCH", body: JSON.stringify({ active: false }) },
      );
    });
    expect(await screen.findByText("Paused")).toBeTruthy();
  });

  it("THE EVALUATE ACT rides the SAME evaluateAlert path and renders the honest FIRED outcome", async () => {
    bffFetchMock.mockResolvedValueOnce(
      ok({ alertId: ALERT.id, alertNo: ALERT.alertNo, status: "FIRED" }) as never,
    );
    bffFetchMock.mockResolvedValueOnce(
      ok({
        alerts: [
          { ...ALERT, lastFiredAt: "2026-12-08T01:00:00.000Z", lastValue: "2050.0000" },
        ],
      }) as never,
    );
    render(
      <ToastProvider>
        <AnalyticsAlertsBoard locale="en" alerts={[ALERT]} canManage />
      </ToastProvider>,
    );
    openRowAction("Evaluate now");
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        `analytics/alerts/${ALERT.id}/evaluate`,
        { method: "POST" },
      );
    });
    expect(await screen.findByText(/The alert fired/)).toBeTruthy();
    // The honest fire record re-reads the register (lastValue VERBATIM).
    expect(await screen.findByText("2050.0000")).toBeTruthy();
  });

  it("THE DELETE ACT DELETEs the register row (the honest 204)", async () => {
    bffFetchMock.mockResolvedValueOnce({ ok: true, data: undefined, status: 204 } as never);
    render(
      <ToastProvider>
        <AnalyticsAlertsBoard locale="en" alerts={[ALERT]} canManage />
      </ToastProvider>,
    );
    openRowAction("Delete");
    fireEvent.click(await screen.findByRole("button", { name: "Delete the alert" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(`analytics/alerts/${ALERT.id}`, {
        method: "DELETE",
      });
    });
    expect(screen.queryByText("RA-2026-000001")).toBeNull();
  });

  it("THE AR PARITY renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(ok({}) as never);
    render(
      <ToastProvider>
        <AnalyticsAlertsBoard locale="ar" alerts={[ALERT]} canManage={false} />
      </ToastProvider>,
    );
    expect(screen.getAllByText("تنبيهات التقارير").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("رقم التنبيه")).toBeTruthy();
  });
});
