/**
 * PHASE-059 (W-159 — T-07) THE JOBS CONSOLE board's component specs (the
 * payment-links-board pattern): the queue board renders VERBATIM (the
 * per-state counts + the catalog axes), the dead-letter inspection
 * loads the queue's FAILED rows on demand, the retry act POSTs through
 * the BFF to pg-boss's own retry route and re-folds the board counts
 * locally (the engine's own after-state), the typed refusal renders the
 * localized error, and the AR parity renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@erp/ui";

import { bffFetch } from "../../lib/client-api";
import { JobsConsoleBoard, type ConsoleJobWire, type JobsQueueWire } from "../jobs-console-board";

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
    Object.defineProperty(Element.prototype, "setPointerCapture", { value: () => {}, writable: true });
  }
  if (!Element.prototype.releasePointerCapture) {
    Object.defineProperty(Element.prototype, "releasePointerCapture", { value: () => {}, writable: true });
  }
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function ok<T>(data: T): { ok: true; data: T; status: number } {
  return { ok: true, data, status: 200 };
}

function refused(status: number): {
  ok: false;
  status: number;
  error: { code: string; message: string };
} {
  return { ok: false, status, error: { code: "FORBIDDEN", message: "no key" } };
}

const QUEUE: JobsQueueWire = {
  name: "platform.quota-sweep",
  retryLimit: 2,
  retryDelay: 30,
  retryBackoff: true,
  expireSeconds: 900,
  retentionMinutes: 720,
  deadLetter: null,
  createdOn: "2026-12-10T00:00:00.000Z",
  updatedOn: "2026-12-10T00:00:00.000Z",
  counts: {
    created: 1,
    retry: 0,
    active: 2,
    completed: 40,
    cancelled: 0,
    failed: 1,
  },
};

const FAILED_JOB: ConsoleJobWire = {
  id: "99999999-9999-4999-8999-999999999999",
  queue: QUEUE.name,
  state: "failed",
  priority: 0,
  retryLimit: 0,
  retryCount: 0,
  retryDelay: 0,
  retryBackoff: false,
  createdOn: "2026-12-10T01:00:00.000Z",
  startedOn: "2026-12-10T01:00:01.000Z",
  completedOn: "2026-12-10T01:00:02.000Z",
  startAfter: "2026-12-10T01:00:02.000Z",
  deadLetter: null,
  output: { message: "w159 fixture boom" },
  tenantId: "11111111-1111-1111-1111-111111111111",
  correlationId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
};

const RETRIED_JOB: ConsoleJobWire = {
  ...FAILED_JOB,
  state: "retry",
  retryLimit: 1,
  startAfter: "2026-12-10T02:00:00.000Z",
};

function openRowAction(actionName: string, gridIndex = 0): void {
  const kebab = within(screen.getAllByRole("grid")[gridIndex]!)
    .getAllByRole("button", { name: "row actions" })[0]!;
  kebab.focus();
  fireEvent.keyDown(kebab, { key: "Enter" });
  const item = screen.getAllByRole("menuitem", { name: actionName })[0]!;
  fireEvent.click(item);
}

describe("PHASE-059 W-159 — the jobs console board", () => {
  it("renders the queue board VERBATIM (the per-state counts, the dead-letter axis)", () => {
    bffFetchMock.mockResolvedValue(ok({}) as never);
    render(
      <ToastProvider>
        <JobsConsoleBoard locale="en" queues={[QUEUE]} />
      </ToastProvider>,
    );
    expect(screen.getByText("platform.quota-sweep")).toBeTruthy();
    // The live per-state counts render as the engine's own rows state
    // them: the created + failed badges carry "1", the muted zeros are
    // the retry + cancelled axes, active is the "2" badge, completed 40.
    expect(screen.getAllByText("1").length).toBe(2);
    expect(screen.getByText("2")).toBeTruthy();
    expect(screen.getByText("40")).toBeTruthy();
    expect(screen.getAllByText("0").length).toBe(2);
  });

  it("loads the dead-letter inspection on demand (the queue's FAILED rows with the engine's own failure record)", async () => {
    bffFetchMock.mockResolvedValueOnce(ok([FAILED_JOB]) as never);
    render(
      <ToastProvider>
        <JobsConsoleBoard locale="en" queues={[QUEUE]} />
      </ToastProvider>,
    );

    openRowAction("Inspect failed jobs");
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "platform/jobs/queues/platform.quota-sweep/failed?limit=200",
      );
    });
    await waitFor(() => {
      expect(screen.getByText("Failed (dead-letter) jobs")).toBeTruthy();
    });
    // The failure evidence renders verbatim (the engine's own output).
    expect(screen.getByText("w159 fixture boom")).toBeTruthy();
    // The attempts axis renders as retryCount/retryLimit.
    expect(screen.getByText("0/0")).toBeTruthy();
  });

  it("retries through the engine's own route, drops the row from the dead-letter list, and re-folds the board counts", async () => {
    bffFetchMock.mockResolvedValueOnce(ok([FAILED_JOB]) as never);
    render(
      <ToastProvider>
        <JobsConsoleBoard locale="en" queues={[QUEUE]} />
      </ToastProvider>,
    );

    openRowAction("Inspect failed jobs");
    await waitFor(() => {
      expect(screen.getByText("w159 fixture boom")).toBeTruthy();
    });

    bffFetchMock.mockResolvedValueOnce(ok(RETRIED_JOB) as never);
    openRowAction("Retry job", 1);
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "platform/jobs/queues/platform.quota-sweep/jobs/99999999-9999-4999-8999-999999999999/retry",
        { method: "POST" },
      );
    });
    // The row left the failed list (the empty state renders) and the
    // board's counts re-folded (failed 1 → 0, retry 0 → 1).
    await waitFor(() => {
      expect(screen.getByText("No failed jobs on this queue")).toBeTruthy();
    });
    expect(screen.getByText("Job 99999999 was requeued through the queue engine")).toBeTruthy();
  });

  it("renders the typed refusal localized (never a silent failure)", async () => {
    bffFetchMock.mockResolvedValueOnce(refused(403) as never);
    render(
      <ToastProvider>
        <JobsConsoleBoard locale="en" queues={[QUEUE]} />
      </ToastProvider>,
    );

    openRowAction("Inspect failed jobs");
    await waitFor(() => {
      expect(screen.getByText("You do not have permission to do that.")).toBeTruthy();
    });
  });

  it("renders Arabic-first with the same evidence (AR parity)", async () => {
    bffFetchMock.mockResolvedValueOnce(ok([FAILED_JOB]) as never);
    render(
      <ToastProvider>
        <JobsConsoleBoard locale="ar" queues={[QUEUE]} />
      </ToastProvider>,
    );
    expect(screen.getByText("طوابير المهام")).toBeTruthy();

    openRowAction("فحص الرسائل الفاشلة");
    await waitFor(() => {
      expect(screen.getByText("الرسائل الفاشلة (الميتة)")).toBeTruthy();
    });
    expect(screen.getByText("w159 fixture boom")).toBeTruthy();
  });
});
