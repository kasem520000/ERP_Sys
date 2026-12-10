/**
 * PHASE-059 (W-163 — T-11, D-11) THE SUPPORT AGENT WORKSPACE board's
 * component specs (the status-console-board pattern): the tickets
 * board renders VERBATIM (the ticket axes + the urgent-first order +
 * the one-legal-move ladder buttons per status rung), the LADDER ACT
 * PATCHes the transition and re-folds the row (the server's row is
 * the truth) with the transition toast, the OPEN-THREAD act fetches
 * the append-only ledger and the agent reply POSTs + re-reads with
 * the first-response stamp re-folded, the typed refusal renders the
 * localized error, and the AR parity renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { bffFetch } from "../../lib/client-api";
import { SupportConsoleBoard } from "../support-console-board";
import type {
  SupportConsoleMessageRow,
  SupportTicketConsoleRow,
} from "../../lib/api-types";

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

const NEW_TICKET: SupportTicketConsoleRow = {
  id: "tttttttt-0000-4000-8000-000000000001",
  ticketNo: "TCK-2026-000001",
  requesterEmail: "requester@example.com",
  requesterName: "Sample Requester",
  tenantId: null,
  category: "TECHNICAL",
  priority: "NORMAL",
  status: "NEW",
  subject: "Cannot export the trial balance",
  assignedTo: null,
  assigneeName: null,
  locale: "en",
  firstResponseAt: null,
  lastReplyAt: null,
  resolvedAt: null,
  closedAt: null,
  createdAt: "2026-12-10T10:00:00.000Z",
  messageCount: 1,
};

const RESOLVED_TICKET: SupportTicketConsoleRow = {
  ...NEW_TICKET,
  id: "tttttttt-0000-4000-8000-000000000002",
  ticketNo: "TCK-2026-000002",
  requesterEmail: "other@example.com",
  requesterName: "Other Requester",
  status: "RESOLVED",
  subject: "Sandbox expired unexpectedly",
  resolvedAt: "2026-12-10T12:00:00.000Z",
  assigneeName: "Agent One",
  messageCount: 2,
};

const THREAD: readonly SupportConsoleMessageRow[] = [
  {
    id: "mmmmmmmm-0000-4000-8000-000000000001",
    sender: "REQUESTER",
    platformUserId: null,
    senderName: null,
    body: "The export button returns an empty file.",
    attachments: null,
    viaEmail: false,
    senderIp: "203.0.113.10",
    userAgent: "test-agent",
    createdAt: "2026-12-10T10:00:00.000Z",
  },
];

describe("PHASE-059 W-163 — the support agent workspace board", () => {
  it("renders the board verbatim: the ticket axes, the ladder's one-legal-move buttons per rung", () => {
    render(<SupportConsoleBoard locale="en" tickets={[NEW_TICKET, RESOLVED_TICKET]} />);

    // The ticket axes: the number + the subject + the requester email
    // (one render per row — the virtualized grid).
    expect(screen.getByText("TCK-2026-000001")).toBeTruthy();
    expect(screen.getByText("TCK-2026-000002")).toBeTruthy();
    expect(screen.getByText("Cannot export the trial balance")).toBeTruthy();
    expect(screen.getByText("Sandbox expired unexpectedly")).toBeTruthy();
    expect(screen.getByText("requester@example.com")).toBeTruthy();
    // The status split: NEW vs RESOLVED — the ladder offers ONLY the
    // legal moves (NEW → OPEN | SPAM; RESOLVED → CLOSED), never a
    // same-rung or backwards move.
    expect(screen.getByText("New")).toBeTruthy();
    expect(screen.getByText("Resolved")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Move to Open" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Move to Spam" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Move to Closed" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Move to New" })).toBeNull();
    // The assignee axis: the named agent on the RESOLVED row.
    expect(screen.getByText("Agent One")).toBeTruthy();
    // The message-count axis: 1 on the NEW row, 2 on the RESOLVED row.
    expect(screen.getByText("1")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
  });

  it("the ladder act: the next-rung button PATCHes and re-folds the row (the server's row is the truth)", async () => {
    const moved: SupportTicketConsoleRow = { ...NEW_TICKET, status: "OPEN" };
    bffFetchMock.mockResolvedValue(
      ok(moved) as unknown as Awaited<ReturnType<typeof bffFetch>>,
    );
    render(<SupportConsoleBoard locale="en" tickets={[NEW_TICKET]} />);

    fireEvent.click(screen.getByRole("button", { name: "Move to Open" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        `platform/support/tickets/${encodeURIComponent(NEW_TICKET.id)}`,
        { method: "PATCH", body: { status: "OPEN" } },
      );
    });
    await waitFor(() => {
      expect(screen.getAllByText("Open").length).toBeGreaterThan(0);
    });
    // The act's notice: the transition toast names the ticket + rung.
    expect(screen.getByText("Ticket TCK-2026-000001 moved to Open")).toBeTruthy();
  });

  it("the open-thread + reply acts: the append-only ledger fetches, the reply POSTs and re-reads with the toast", async () => {
    bffFetchMock.mockImplementation(async (path: string, init?: { method?: string; body?: unknown }) => {
      if (path === `platform/support/tickets/${encodeURIComponent(NEW_TICKET.id)}`) {
        return ok({ ticket: NEW_TICKET, messages: THREAD }) as unknown as Awaited<
          ReturnType<typeof bffFetch>
        >;
      }
      if (
        path === `platform/support/tickets/${encodeURIComponent(NEW_TICKET.id)}/messages` &&
        init?.method === "POST"
      ) {
        return ok<SupportTicketConsoleRow>({ ...NEW_TICKET, firstResponseAt: "2026-12-10T10:30:00.000Z" }) as unknown as Awaited<
          ReturnType<typeof bffFetch>
        >;
      }
      return refused(403) as unknown as Awaited<ReturnType<typeof bffFetch>>;
    });
    render(<SupportConsoleBoard locale="en" tickets={[NEW_TICKET]} />);

    fireEvent.click(screen.getByRole("button", { name: "Open thread" }));
    await waitFor(() => {
      expect(screen.getByText("The export button returns an empty file.")).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText("Agent reply"), { target: { value: "We reproduced it — a fix is on the way." } });
    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        `platform/support/tickets/${encodeURIComponent(NEW_TICKET.id)}/messages`,
        { method: "POST", body: { body: "We reproduced it — a fix is on the way." } },
      );
    });
    await waitFor(() => {
      expect(screen.getByText("Reply sent on TCK-2026-000001")).toBeTruthy();
    });
    // The re-read: the thread GET fires a second time (the server's
    // row is the truth).
    expect(
      bffFetchMock.mock.calls.filter(
        ([path]) => path === `platform/support/tickets/${encodeURIComponent(NEW_TICKET.id)}`,
      ),
    ).toHaveLength(2);
  });

  it("the typed refusal renders the localized error (the FORBIDDEN shape)", async () => {
    render(<SupportConsoleBoard locale="en" tickets={[NEW_TICKET]} />);
    bffFetchMock.mockResolvedValue(
      refused(403) as unknown as Awaited<ReturnType<typeof bffFetch>>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => {
      expect(screen.getByText("You do not have permission to do that.")).toBeTruthy();
    });
  });

  it("AR parity: the Arabic dictionary drives the board Arabic-first", () => {
    render(<SupportConsoleBoard locale="ar" tickets={[NEW_TICKET, RESOLVED_TICKET]} />);
    expect(screen.getByText("جديدة")).toBeTruthy();
    expect(screen.getByText("محسومة")).toBeTruthy();
    expect(screen.getByRole("button", { name: "نقل إلى مفتوحة" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "نقل إلى مغلقة" })).toBeTruthy();
    // The thread-open act rides EVERY row.
    expect(screen.getAllByRole("button", { name: "فتح المحادثة" })).toHaveLength(2);
  });
});
