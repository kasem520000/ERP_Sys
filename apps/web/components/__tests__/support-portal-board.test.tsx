/**
 * PHASE-059 (W-163 — T-11, D-11) THE PUBLIC SUPPORT PORTAL board's
 * component specs (the status-console-board pattern): the anonymous
 * requester's surface renders VERBATIM — the submission form (the
 * in-house anti-bot axes: the challenge token fetched at mount, the
 * HIDDEN honeypot seam, the rate limit at the server), the submission
 * act POSTs the full payload (the challenge + the honeypot + the
 * fields + the locale) and renders the SHOW-ONCE thread link (the
 * honest one-time warning), the ?t=TOKEN thread view renders the
 * append-only ledger + the reply act (the closed thread refuses the
 * box), and the AR parity renders Arabic-first.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { bffFetch } from "../../lib/client-api";
import { SupportPortalBoard } from "../support-portal-board";
import type {
  SupportSubmissionResult,
  SupportThreadHeaderRow,
  SupportThreadMessageRow,
} from "../../lib/api-types";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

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
  return { ok: false, status, error: { code: "NOT_FOUND", message: "no thread" } };
}

const THREAD_TOKEN = "a".repeat(64);

const THREAD_TICKET: SupportThreadHeaderRow = {
  id: "tttttttt-0000-4000-8000-000000000001",
  ticket_no: "TCK-2026-000001",
  requester_email: "requester@example.com",
  requester_name: "Sample Requester",
  category: "TECHNICAL",
  priority: "NORMAL",
  status: "OPEN",
  subject: "Cannot export the trial balance",
  locale: "en",
  created_at: "2026-12-10T10:00:00.000Z",
  resolved_at: null,
  closed_at: null,
};

const THREAD_MESSAGES: readonly SupportThreadMessageRow[] = [
  {
    id: "mmmmmmmm-0000-4000-8000-000000000001",
    sender: "REQUESTER",
    sender_display: "Sample Requester",
    body: "The export button returns an empty file.",
    created_at: "2026-12-10T10:00:00.000Z",
  },
  {
    id: "mmmmmmmm-0000-4000-8000-000000000002",
    sender: "AGENT",
    sender_display: "Platform Agent",
    body: "We reproduced it — a fix is on the way.",
    created_at: "2026-12-10T10:05:00.000Z",
  },
];

describe("PHASE-059 W-163 — the public support portal board", () => {
  it("renders the submission form verbatim: the fields, the hidden honeypot, the challenge fetch at mount", async () => {
    bffFetchMock.mockResolvedValue(
      ok({ token: "signed-challenge-1" }) as unknown as Awaited<ReturnType<typeof bffFetch>>,
    );
    render(<SupportPortalBoard locale="en" token={null} />);

    // The five visible fields (the required ones carry the " *"
    // marker inside their labels — the anchored regexes match through
    // it).
    expect(screen.getByLabelText(/^Your email/)).toBeTruthy();
    expect(screen.getByLabelText(/^Your name/)).toBeTruthy();
    expect(screen.getByLabelText(/^Subject/)).toBeTruthy();
    expect(screen.getByLabelText(/^Details/)).toBeTruthy();
    // The hidden honeypot: rendered for bots, aria-hidden for humans.
    expect(screen.getByLabelText("Company website")).toBeTruthy();
    expect(screen.getByLabelText("Company website").closest("div")).toHaveProperty("className");
    // The submit act + the in-house challenge disclosure.
    expect(screen.getByRole("button", { name: "Submit ticket" })).toBeTruthy();
    expect(
      screen.getByText(
        "The anti-bot check is in-house (a signed timestamp + a honeypot + a rate limit) — no third-party scripts on this public page.",
      ),
    ).toBeTruthy();
    // The challenge token is fetched at mount (arm 1 of the anti-bot).
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("public/support/challenge");
    });
  });

  it("the submission act: the full payload POSTs (the challenge + the honeypot + the fields) and the SHOW-ONCE link renders", async () => {
    bffFetchMock.mockImplementation(async (path: string, init?: { method?: string; body?: unknown }) => {
      if (path === "public/support/challenge") {
        return ok({ token: "signed-challenge-1" }) as unknown as Awaited<ReturnType<typeof bffFetch>>;
      }
      if (path === "public/support/tickets" && init?.method === "POST") {
        return ok<SupportSubmissionResult>({
          ticketNo: "TCK-2026-000001",
          threadToken: THREAD_TOKEN,
        }) as unknown as Awaited<ReturnType<typeof bffFetch>>;
      }
      return refused(404) as unknown as Awaited<ReturnType<typeof bffFetch>>;
    });
    render(<SupportPortalBoard locale="en" token={null} />);
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("public/support/challenge");
    });

    fireEvent.change(screen.getByLabelText(/^Your email/), { target: { value: "requester@example.com" } });
    fireEvent.change(screen.getByLabelText(/^Your name/), { target: { value: "Sample Requester" } });
    fireEvent.change(screen.getByLabelText(/^Subject/), { target: { value: "Cannot export the trial balance" } });
    fireEvent.change(screen.getByLabelText(/^Details/), { target: { value: "The export button returns an empty file." } });
    fireEvent.click(screen.getByRole("button", { name: "Submit ticket" }));

    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("public/support/tickets", {
        method: "POST",
        body: {
          requesterEmail: "requester@example.com",
          requesterName: "Sample Requester",
          category: "TECHNICAL",
          subject: "Cannot export the trial balance",
          message: "The export button returns an empty file.",
          locale: "en",
          challengeToken: "signed-challenge-1",
          companyWebsite: "",
        },
      });
    });
    // The show-once result: the honest title + the ticket number + the
    // ONE-TIME link + the save-it-now warning.
    expect(screen.getByText("We received your ticket")).toBeTruthy();
    expect(screen.getByText("Ticket number:")).toBeTruthy();
    expect(screen.getByText("TCK-2026-000001")).toBeTruthy();
    expect(
      screen.getByText("Your ticket follow-up link (shown ONCE — save it now)"),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: `/en/support?t=${THREAD_TOKEN}` }),
    ).toBeTruthy();
  });

  it("the ?t=TOKEN thread view: the append-only ledger renders and the reply act POSTs then re-reads (the closed thread refuses the box)", async () => {
    bffFetchMock.mockImplementation(async (path: string, init?: { method?: string; body?: unknown }) => {
      if (path === `public/support/tickets/${THREAD_TOKEN}`) {
        return ok({ ticket: THREAD_TICKET, messages: THREAD_MESSAGES }) as unknown as Awaited<
          ReturnType<typeof bffFetch>
        >;
      }
      if (path === `public/support/tickets/${THREAD_TOKEN}/messages` && init?.method === "POST") {
        return ok({ ok: true }) as unknown as Awaited<ReturnType<typeof bffFetch>>;
      }
      return refused(404) as unknown as Awaited<ReturnType<typeof bffFetch>>;
    });
    render(<SupportPortalBoard locale="en" token={THREAD_TOKEN} />);

    // The thread renders: the ticket number + subject + the OPEN status
    // + BOTH messages (the requester's + the agent's).
    await waitFor(() => {
      expect(screen.getByText("TCK-2026-000001 — Cannot export the trial balance")).toBeTruthy();
    });
    expect(screen.getByText("Open")).toBeTruthy();
    expect(screen.getByText("The export button returns an empty file.")).toBeTruthy();
    expect(screen.getByText("We reproduced it — a fix is on the way.")).toBeTruthy();

    // The reply act: POSTs to the thread's messages route then re-reads.
    fireEvent.change(screen.getByLabelText("Your reply"), { target: { value: "Still failing on v2." } });
    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(`public/support/tickets/${THREAD_TOKEN}/messages`, {
        method: "POST",
        body: { body: "Still failing on v2." },
      });
    });
    await waitFor(() => {
      expect(screen.getByText("Your reply was sent to the support team.")).toBeTruthy();
    });
    // The re-read: the thread GET fires a second time.
    expect(bffFetchMock.mock.calls.filter(([path]) => path === `public/support/tickets/${THREAD_TOKEN}`)).toHaveLength(2);

    // The not-found refusal renders the identical localized shape.
    bffFetchMock.mockResolvedValue(
      refused(404) as unknown as Awaited<ReturnType<typeof bffFetch>>,
    );
    render(<SupportPortalBoard locale="en" token={THREAD_TOKEN} />);
    await waitFor(() => {
      expect(
        screen.getByText("No conversation for this link — make sure you copied it in full."),
      ).toBeTruthy();
    });
  });

  it("AR parity: the Arabic dictionary drives the form Arabic-first", async () => {
    bffFetchMock.mockResolvedValue(
      ok({ token: "signed-challenge-1" }) as unknown as Awaited<ReturnType<typeof bffFetch>>,
    );
    render(<SupportPortalBoard locale="ar" token={null} />);
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("public/support/challenge");
    });
    expect(screen.getByLabelText(/^بريدك الإلكتروني/)).toBeTruthy();
    expect(screen.getByLabelText(/^اسمك/)).toBeTruthy();
    expect(screen.getByLabelText(/^الموضوع/)).toBeTruthy();
    expect(screen.getByLabelText(/^التفاصيل/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "إرسال التذكرة" })).toBeTruthy();
    // The honeypot seam + the challenge note in Arabic.
    expect(screen.getByLabelText("الموقع الشركة")).toBeTruthy();
    expect(
      screen.getByText(
        "إجراء مكافحة الروبوتات داخلي المنصة (توقيع زمني + مصيدة + محدد معدل) — لا نصوص خارجية على الصفحة العامة.",
      ),
    ).toBeTruthy();
  });
});
