/**
 * PHASE-057 (W-127 — T-12) THE SCHEDULES BOARD's component specs (the
 * payment-links-board pattern): the SC- register renders VERBATIM (the
 * DATA-SLOT law), the pause act PATCHes the honest active axis, the fire
 * act POSTs through the SAME fireSchedule the sweep rides and renders
 * the per-recipient delivery evidence, and the AR parity renders
 * Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import type { ReportScheduleView } from "../../lib/api-types";
import { AnalyticsSchedulesBoard } from "../analytics-schedules-board";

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

const SCHEDULE: ReportScheduleView = {
  id: "11111111-1111-4111-8111-111111111111",
  scheduleNo: "SC-2026-000001",
  name: "Monthly net sales",
  nameAr: null,
  definitionId: "22222222-2222-4222-8222-222222222222",
  cronExpr: "0 7 1 * *",
  timezone: "Asia/Riyadh",
  channels: ["EMAIL", "WHATSAPP"],
  emailBodyUrl: true,
  whatsappBodyUrl: true,
  recipients: ["5f5f5f5f-0000-4000-8000-00000000006f"],
  paramSnapshot: {},
  format: "csv",
  locale: "ar",
  active: true,
  nextRunAt: "2026-12-09T04:00:00.000Z",
  lastRunAt: "2026-12-01T04:00:05.250Z",
  lastStatus: "OK",
  lastError: null,
  createdAt: "2026-12-01T00:00:00.000Z",
};

const FIRE_RESULT = {
  scheduleId: SCHEDULE.id,
  runId: "33333333-3333-4333-8333-333333333333",
  status: "SUCCEEDED",
  delivery: {
    artifact: { format: "csv", key: "reports/x.csv", sha256: "ab".repeat(32), bytes: 128 },
    recipients: [
      {
        userId: "5f5f5f5f-0000-4000-8000-00000000006f",
        channel: "EMAIL",
        outboundId: "44444444-4444-4444-8444-444444444444",
        status: "QUEUED",
        bodyUrl: "https://files.example/x.html",
        sentAt: null,
        error: null,
      },
      {
        userId: "5f5f5f5f-0000-4000-8000-00000000006f",
        channel: "WHATSAPP",
        outboundId: null,
        status: "SKIPPED_NO_ADDRESS",
        bodyUrl: null,
        sentAt: null,
        error: null,
      },
    ],
  },
};

function openRowAction(actionName: string): void {
  const kebab = within(screen.getByRole("grid"))
    .getAllByRole("button", { name: "row actions" })[0]!;
  kebab.focus();
  fireEvent.keyDown(kebab, { key: "Enter" });
  const item = screen.getAllByRole("menuitem", { name: actionName })[0]!;
  fireEvent.click(item);
}

describe("PHASE-057 W-127 — the schedules board", () => {
  it("renders the register VERBATIM (the SC- rows, the mono cron axis, the honest last-run evidence)", () => {
    bffFetchMock.mockResolvedValue(ok({}) as never);
    render(
      <ToastProvider>
        <AnalyticsSchedulesBoard
          locale="en"
          schedules={[SCHEDULE]}
          definitionNames={{ [SCHEDULE.definitionId]: "Net by month" }}
          canManage
        />
      </ToastProvider>,
    );
    expect(screen.getByText("SC-2026-000001")).toBeTruthy();
    expect(screen.getByText("Monthly net sales")).toBeTruthy();
    expect(screen.getByText("Net by month")).toBeTruthy();
    expect(screen.getByText(/0 7 1 \* \*/)).toBeTruthy();
    expect(screen.getByText(/EMAIL \+ WHATSAPP/)).toBeTruthy();
    expect(screen.getByText("OK")).toBeTruthy();
  });

  it("THE PAUSE ACT PATCHes the honest active axis (the register's own boolean — never a parallel route)", async () => {
    bffFetchMock.mockResolvedValueOnce(
      ok({ ...SCHEDULE, active: false }) as never,
    );
    render(
      <ToastProvider>
        <AnalyticsSchedulesBoard
          locale="en"
          schedules={[SCHEDULE]}
          definitionNames={{}}
          canManage
        />
      </ToastProvider>,
    );
    openRowAction("Pause/resume");
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        `analytics/schedules/${SCHEDULE.id}`,
        { method: "PATCH", body: JSON.stringify({ active: false }) },
      );
    });
    expect(await screen.findByText("Paused")).toBeTruthy();
  });

  it("THE FIRE ACT rides the SAME fireSchedule path and renders the per-recipient delivery evidence (the F-7 ledger)", async () => {
    bffFetchMock.mockResolvedValueOnce(ok(FIRE_RESULT) as never);
    render(
      <ToastProvider>
        <AnalyticsSchedulesBoard
          locale="en"
          schedules={[SCHEDULE]}
          definitionNames={{}}
          canManage
        />
      </ToastProvider>,
    );
    openRowAction("Fire now");
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        `analytics/schedules/${SCHEDULE.id}/fire`,
        { method: "POST" },
      );
    });
    expect(await screen.findByText(/The run succeeded/)).toBeTruthy();
    expect(screen.getByText("EMAIL")).toBeTruthy();
    expect(screen.getByText("SKIPPED_NO_ADDRESS")).toBeTruthy();
    expect(screen.getByText("Message body")).toBeTruthy();
  });

  it("THE DELETE ACT DELETEs the register row (the honest 204 — the W-127 BFF repair's own class)", async () => {
    bffFetchMock.mockResolvedValueOnce({ ok: true, data: undefined, status: 204 } as never);
    render(
      <ToastProvider>
        <AnalyticsSchedulesBoard
          locale="en"
          schedules={[SCHEDULE]}
          definitionNames={{}}
          canManage
        />
      </ToastProvider>,
    );
    openRowAction("Delete");
    fireEvent.click(await screen.findByRole("button", { name: "Delete the schedule" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        `analytics/schedules/${SCHEDULE.id}`,
        { method: "DELETE" },
      );
    });
    expect(screen.queryByText("SC-2026-000001")).toBeNull();
  });

  it("THE AR PARITY renders Arabic-first", () => {
    bffFetchMock.mockResolvedValue(ok({}) as never);
    render(
      <ToastProvider>
        <AnalyticsSchedulesBoard
          locale="ar"
          schedules={[SCHEDULE]}
          definitionNames={{}}
          canManage={false}
        />
      </ToastProvider>,
    );
    expect(screen.getAllByText("الجدولة والتسليم").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("رقم الجدولة")).toBeTruthy();
  });
});
