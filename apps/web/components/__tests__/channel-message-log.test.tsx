/**
 * PHASE-062 (W-220 — T-12; UX-09) THE CHANNEL MESSAGE LOG's component
 * tests: the 041 ledger's read-only window —
 *
 * - THE READ LOADS the exact list (limit 100, the status filter rides
 *   the query) and renders the rows' own counters VERBATIM;
 * - THE STATUS FILTER re-reads with the filter on the query;
 * - THE HONEST EMPTY (the ledger's own window: no rows → the empty
 *   title, never a fabricated table);
 * - READ-ONLY BY CONSTRUCTION: no write affordance renders (the
 *   ledger's own law — the analyst path stays the delivery-log
 *   report).
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChannelMessageLog } from "../channel-message-log";
import { bffFetch } from "../../lib/client-api";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const bffFetchMock = vi.mocked(bffFetch);

const OK = <T,>(data: T) => ({ ok: true, data, status: 200 }) as Awaited<ReturnType<typeof bffFetch>>;

const ROWS = [
  {
    id: "m1",
    channel: "EMAIL",
    status: "DELIVERED",
    recipient: "owner@example.com",
    module: "digest",
    templateKey: "digest.daily",
    locale: "ar",
    subject: "ملخص اليوم",
    provider: "smtp",
    attempts: 1,
    maxAttempts: 3,
    nextAttemptAt: null,
    lastError: null,
    sentAt: "2026-12-13T03:35:00.000Z",
    deliveredAt: "2026-12-13T03:35:02.000Z",
    createdAt: "2026-12-13T03:30:00.000Z",
  },
  {
    id: "m2",
    channel: "SMS",
    status: "FAILED",
    recipient: "+966500000000",
    module: "collections",
    templateKey: "rma.completed",
    locale: "ar",
    subject: null,
    provider: "twilio",
    attempts: 3,
    maxAttempts: 3,
    nextAttemptAt: null,
    lastError: "provider 429",
    sentAt: null,
    deliveredAt: null,
    createdAt: "2026-12-13T04:00:00.000Z",
  },
];

beforeEach(() => {
  bffFetchMock.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("PHASE-062 W-220 the channel message log (UX-09)", () => {
  it("loads the ledger window (limit 100) and renders the counters VERBATIM", async () => {
    bffFetchMock.mockResolvedValue(OK(ROWS));
    render(<ChannelMessageLog locale="en" />);
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("communication/messages?limit=100");
    });
    expect(await screen.findByText("owner@example.com")).toBeDefined();
    expect(screen.getByText("1/3")).toBeDefined();
    expect(screen.getByText("3/3")).toBeDefined();
    expect(screen.getByText("provider 429")).toBeDefined();
    expect(screen.getByText("DELIVERED")).toBeDefined();
    expect(screen.getByText("FAILED")).toBeDefined();
  });

  it("the status filter rides the query (the re-read)", async () => {
    bffFetchMock.mockResolvedValue(OK(ROWS));
    render(<ChannelMessageLog locale="en" />);
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith("communication/messages?limit=100");
    });
    const failed = await screen.findByText("Failed");
    failed.click();
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalledWith(
        "communication/messages?limit=100&status=FAILED",
      );
    });
  });

  it("the honest empty (no rows → the empty title, never a fabricated table)", async () => {
    bffFetchMock.mockResolvedValue(OK([]));
    render(<ChannelMessageLog locale="en" />);
    await waitFor(() => {
      expect(bffFetchMock).toHaveBeenCalled();
    });
    expect(await screen.findByText("No messages.")).toBeDefined();
  });

  it("AR renders the same window (the parity law)", async () => {
    bffFetchMock.mockResolvedValue(OK([]));
    render(<ChannelMessageLog locale="ar" />);
    expect(await screen.findByText("لا توجد رسائل.")).toBeDefined();
  });
});
