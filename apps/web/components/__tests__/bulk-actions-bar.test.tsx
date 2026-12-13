/**
 * PHASE-062 (W-212 — T-04, D-05) THE BULK ACTIONS BAR's component tests
 * (the api-keys-board pattern):
 *
 * - THE INTERSECTION MENU renders only the operations permitted on
 *   EVERY selected row (the client half of FD-01's law) — two ACTIVE
 *   rows surface deactivate + archive, never activate.
 * - THE MIXED SELECTION renders the honest "no operation applies"
 *   notice — never a button that would refuse rows.
 * - THE RUN ACT posts the exact body (op + targetIds) and the
 *   live-progress panel renders the runner's own counters VERBATIM
 *   (the DATA-SLOT law — never a client-side recomputation).
 * - THE HONEST UNDO: only the registry's undoable ops render the
 *   affordance (the archive terminal carries none); the completed
 *   status-flip surfaces it (FD-10 — reversal-only).
 * - THE AR PARITY renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { bffFetch } from "../../lib/client-api";
import type { BulkOperationJobView } from "../../lib/api-types";
import { BulkActionsBar } from "../bulk-actions-bar";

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

const P1 = "018f8000-0000-7000-8000-000000000001";
const P2 = "018f8000-0000-7000-8000-000000000002";

const PERMISSIONS = ["ux.bulk-operations.execute", "partners.update", "partners.archive"];

function historyReply(): { ok: true; data: BulkOperationJobView[]; meta: undefined } {
  return { ok: true, data: [], meta: undefined };
}

function renderBar(
  selected: ReadonlySet<string>,
  rows: ReadonlyArray<{ id: string; status: string; deletedAt: string | null }>,
  locale: "en" | "ar" = "en",
): void {
  bffFetchMock.mockImplementation(async (path: string) => {
    if (typeof path === "string" && path.startsWith("ux/bulk-operations?")) {
      return historyReply();
    }
    return historyReply();
  });
  render(
    <BulkActionsBar
      locale={locale}
      surfaceKey="partners.list"
      rows={rows}
      selected={selected}
      permissions={PERMISSIONS}
      onChanged={() => undefined}
    />,
  );
}

describe("PHASE-062 W-212 — the bulk actions bar", () => {
  it("THE INTERSECTION MENU: two ACTIVE rows surface deactivate + archive, never activate (the client half of FD-01)", () => {
    renderBar(new Set([P1, P2]), [
      { id: P1, status: "ACTIVE", deletedAt: null },
      { id: P2, status: "ACTIVE", deletedAt: null },
    ]);
    expect(screen.getByRole("button", { name: "Deactivate the selected partners" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Archive the selected partners" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Activate the selected partners" })).toBeNull();
  });

  it("AN INACTIVE selection surfaces activate, never deactivate", () => {
    renderBar(new Set([P1]), [{ id: P1, status: "INACTIVE", deletedAt: null }]);
    expect(screen.getByRole("button", { name: "Activate the selected partners" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Deactivate the selected partners" })).toBeNull();
  });

  it("THE MIXED SELECTION renders the honest notice when no op fits every row (the caller without the archive key)", () => {
    render(
      <BulkActionsBar
        locale="en"
        surfaceKey="partners.list"
        rows={[
          { id: P1, status: "ACTIVE", deletedAt: null },
          { id: P2, status: "INACTIVE", deletedAt: null },
        ]}
        selected={new Set([P1, P2])}
        permissions={["ux.bulk-operations.execute", "partners.update"]}
        onChanged={() => undefined}
      />,
    );
    expect(screen.getByText(/No operation applies to the whole selection/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /partners/ })).toBeNull();
  });

  it("THE RUN ACT posts the exact body and the live-progress panel renders the runner's counters VERBATIM", async () => {
    const job: BulkOperationJobView = {
      id: "018f9000-0000-7000-8000-00000000000a",
      createdBy: "u1",
      op: "partners.deactivate",
      surfaceKey: "partners.list",
      targetIds: [P1, P2],
      params: {},
      status: "running",
      progressDone: 1,
      progressTotal: 2,
      results: [{ id: P1, ok: true }],
      undoOf: null,
      error: null,
      startedAt: "2026-12-14T00:00:00Z",
      finishedAt: null,
      createdAt: "2026-12-14T00:00:00Z",
    };
    bffFetchMock.mockImplementation(async (path: string, init?: { method?: string; body?: unknown }) => {
      if (typeof path === "string" && path.startsWith("ux/bulk-operations?")) {
        return historyReply();
      }
      if (typeof path === "string" && init?.method === "POST") {
        expect(path).toBe("ux/bulk-operations");
        expect(init.body).toEqual({ op: "partners.deactivate", targetIds: [P1, P2] });
        return { ok: true, data: job, meta: undefined };
      }
      return { ok: true, data: job, meta: undefined };
    });
    render(
      <BulkActionsBar
        locale="en"
        surfaceKey="partners.list"
        rows={[
          { id: P1, status: "ACTIVE", deletedAt: null },
          { id: P2, status: "ACTIVE", deletedAt: null },
        ]}
        selected={new Set([P1, P2])}
        permissions={PERMISSIONS}
        onChanged={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Deactivate the selected partners" }));
    const panel = await waitFor(() => screen.getByTestId("bulk-active-job"));
    expect(within(panel).getByText("partners.deactivate")).toBeTruthy();
    expect(within(panel).getByText("1 of 2 done")).toBeTruthy();
    expect(within(panel).getByText("Running…")).toBeTruthy();
  });

  it("THE HONEST UNDO: the archive terminal never renders the affordance (FD-10 — never a fake one)", async () => {
    const archiveJob: BulkOperationJobView = {
      id: "018f9000-0000-7000-8000-00000000000b",
      createdBy: "u1",
      op: "partners.archive",
      surfaceKey: "partners.list",
      targetIds: [P1],
      params: {},
      status: "completed",
      progressDone: 1,
      progressTotal: 1,
      results: [{ id: P1, ok: true }],
      undoOf: null,
      error: null,
      startedAt: "2026-12-14T00:00:00Z",
      finishedAt: "2026-12-14T00:00:01Z",
      createdAt: "2026-12-14T00:00:00Z",
    };
    bffFetchMock.mockImplementation(async () => ({
      ok: true,
      data: [archiveJob],
      meta: undefined,
    }));
    render(
      <BulkActionsBar
        locale="en"
        surfaceKey="partners.list"
        rows={[{ id: P1, status: "ACTIVE", deletedAt: null }]}
        selected={new Set()}
        permissions={PERMISSIONS}
        onChanged={() => undefined}
      />,
    );
    const historyPanel = await waitFor(() => screen.getByTestId("bulk-history"));
    expect(within(historyPanel).getByText("partners.archive")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("THE COMPLETED FLIP renders the undo affordance through the active-job watch (FD-10 — reversal-only)", async () => {
    const flipJob: BulkOperationJobView = {
      id: "018f9000-0000-7000-8000-00000000000d",
      createdBy: "u1",
      op: "partners.deactivate",
      surfaceKey: "partners.list",
      targetIds: [P1],
      params: {},
      status: "completed",
      progressDone: 1,
      progressTotal: 1,
      results: [{ id: P1, ok: true }],
      undoOf: null,
      error: null,
      startedAt: "2026-12-14T00:00:00Z",
      finishedAt: "2026-12-14T00:00:01Z",
      createdAt: "2026-12-14T00:00:00Z",
    };
    bffFetchMock.mockImplementation(async (path: string, init?: { method?: string; body?: unknown }) => {
      if (typeof path === "string" && path.startsWith("ux/bulk-operations?")) {
        return { ok: true, data: [flipJob], meta: undefined };
      }
      if (typeof path === "string" && path.endsWith("/undo")) {
        return {
          ok: true,
          data: {
            ...flipJob,
            id: "018f9000-0000-7000-8000-00000000000e",
            op: "partners.activate",
            undoOf: flipJob.id,
            status: "pending",
            progressDone: 0,
            results: [],
          } as BulkOperationJobView,
          meta: undefined,
        };
      }
      if (typeof path === "string" && init?.method === "POST") {
        return { ok: true, data: flipJob, meta: undefined };
      }
      return { ok: true, data: flipJob, meta: undefined };
    });
    render(
      <BulkActionsBar
        locale="en"
        surfaceKey="partners.list"
        rows={[{ id: P1, status: "ACTIVE", deletedAt: null }]}
        selected={new Set([P1])}
        permissions={PERMISSIONS}
        onChanged={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Deactivate the selected partners" }));
    const panel = await waitFor(() => screen.getByTestId("bulk-active-job"));
    const undoButton = within(panel).getByRole("button", { name: "Undo" });
    fireEvent.click(undoButton);
    await waitFor(() => within(screen.getByTestId("bulk-active-job")).getByText("partners.activate"));
  });

  it("THE AR PARITY renders Arabic-first", async () => {
    bffFetchMock.mockImplementation(async () => historyReply());
    render(
      <BulkActionsBar
        locale="ar"
        surfaceKey="partners.list"
        rows={[{ id: P1, status: "ACTIVE", deletedAt: null }]}
        selected={new Set([P1])}
        permissions={PERMISSIONS}
        onChanged={() => undefined}
      />,
    );
    expect(screen.getByRole("heading", { name: "العمليات الجماعية" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "تعطيل الشركاء المحددين" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "أرشفة الشركاء المحددين" })).toBeTruthy();
  });
});
