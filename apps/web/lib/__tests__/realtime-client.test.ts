/**
 * PHASE-062 (W-220 — T-12, D-11) THE REALTIME CLIENT's own tests (the
 * component-suite's pure-client pattern): the degrade ladder's laws —
 *
 * - THE TICKET LAW: url: null (no browser-reachable WS origin) → the
 *   HONEST POLLING mode (never a fabricated socket); the unread poll
 *   + the digest poll run.
 * - THE FRAME LAWS: a notification frame dedupes by id (the
 *   dedupe_key law) and marks seen through the BFF; the bulk-progress
 *   frame reaches its listener with the counters verbatim (PP-31 —
 *   never a recomputation); a malformed frame never crashes the
 *   client; the presence snapshots land from hello/presence frames.
 * - THE RECONNECT LAW: three failed handshakes degrade to polling
 *   (never a spinning broken socket).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RealtimeClient } from "../../lib/realtime";
import { bffFetch } from "../../lib/client-api";

vi.mock("../../lib/client-api", () => ({
  bffFetch: vi.fn(),
}));

const bffFetchMock = vi.mocked(bffFetch);

/** A controllable fake WebSocket. */
class FakeWebSocket {
  public static instances: FakeWebSocket[] = [];
  public readyState = 0;
  public sent: string[] = [];
  public onopen: (() => void) | null = null;
  public onmessage: ((event: { data: string }) => void) | null = null;
  public onclose: (() => void) | null = null;
  public onerror: (() => void) | null = null;

  constructor(public readonly url: string) {
    FakeWebSocket.instances.push(this);
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.readyState = 3;
    this.onclose?.();
  }

  open(): void {
    this.readyState = 1;
    this.onopen?.();
  }

  receive(frame: unknown): void {
    this.onmessage?.({ data: JSON.stringify(frame) });
  }

  arriveMalformed(): void {
    this.onmessage?.({ data: "not json" });
  }
}

const OK = <T,>(data: T) => ({ ok: true, data, status: 200 }) as Awaited<ReturnType<typeof bffFetch>>;

const DIGEST = {
  unread: 2,
  overdueInvoices: 1,
  pendingApprovals: 3,
  lowStockItems: 4,
  expiringWarranties: 5,
};

beforeEach(() => {
  vi.useFakeTimers();
  FakeWebSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeWebSocket);
  window.localStorage.clear();
  bffFetchMock.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The path-routing mock (order-independent — the frame laws' own shape). */
function routeBff(options: { ticket: { ticket: string | null; url: string | null } }): void {
  bffFetchMock.mockImplementation(async (path: string) => {
    const value = path as string;
    if (value.includes("ux/realtime/ticket")) {
      return OK(options.ticket);
    }
    if (value.includes("ux/realtime/digest")) {
      return OK(DIGEST);
    }
    if (value.includes("notifications/unread-count")) {
      return OK({ count: 7 });
    }
    return OK({});
  });
}

describe("PHASE-062 W-220 the realtime client's degrade ladder", () => {
  it("url: null (no browser-reachable origin) → THE HONEST POLLING MODE", async () => {
    routeBff({ ticket: { ticket: null, url: null } });
    const client = new RealtimeClient();
    const modes: string[] = [];
    client.onMode((mode) => {
      modes.push(mode);
    });
    client.start();
    await vi.advanceTimersByTimeAsync(1_000);

    expect(FakeWebSocket.instances).toHaveLength(0); // NEVER a socket.
    expect(modes).toContain("polling");
    expect(client.currentMode).toBe("polling");
    expect(client.unreadCount).toBe(7);
    expect(client.currentDigest).toEqual(DIGEST);
    client.stop();
  });

  it("the ticket handshake failure degrades to polling (never a throw)", async () => {
    bffFetchMock.mockImplementation(async (path: string) => {
      if (path.includes("ux/realtime/digest")) {
        return OK(DIGEST);
      }
      return {
        ok: false,
        status: 502,
        error: { code: "INTERNAL", message: "unreachable" },
      } as Awaited<ReturnType<typeof bffFetch>>;
    });
    const client = new RealtimeClient();
    client.start();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(client.currentMode).toBe("polling");
    expect(client.currentDigest).toEqual(DIGEST);
    client.stop();
  });

  it("the socket ladder: three failed handshakes → polling (never a spinning socket)", async () => {
    // Ordered Once-mocks: digest (1) + three tickets (2/3/4); the
    // sockets never open — close drives the whole ladder.
    bffFetchMock
      .mockResolvedValueOnce(OK(DIGEST))
      .mockResolvedValueOnce(OK({ ticket: "t1", url: "ws://api.test/realtime" }))
      .mockResolvedValueOnce(OK({ ticket: "t2", url: "ws://api.test/realtime" }))
      .mockResolvedValueOnce(OK({ ticket: "t3", url: "ws://api.test/realtime" }))
      .mockResolvedValue(OK({ count: 0 }));
    const client = new RealtimeClient();
    client.start();
    await vi.advanceTimersByTimeAsync(1_000);
    // Handshake 1.
    FakeWebSocket.instances[0]?.close();
    await vi.advanceTimersByTimeAsync(2_500); // The 2 s backoff.
    expect(FakeWebSocket.instances).toHaveLength(2);
    // Handshake 2.
    FakeWebSocket.instances[1]?.close();
    await vi.advanceTimersByTimeAsync(4_500); // The 4 s backoff.
    expect(FakeWebSocket.instances).toHaveLength(3);
    // Handshake 3 → the ladder's end: polling, no 4th socket.
    FakeWebSocket.instances[2]?.close();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(client.currentMode).toBe("polling");
    expect(FakeWebSocket.instances).toHaveLength(3);
    client.stop();
  });
});

describe("PHASE-062 W-220 the frame laws", () => {
  async function liveClient(): Promise<{ client: RealtimeClient; socket: FakeWebSocket }> {
    routeBff({ ticket: { ticket: "t", url: "ws://api.test/realtime" } });
    const client = new RealtimeClient();
    client.start();
    await vi.advanceTimersByTimeAsync(1_000);
    const socket = FakeWebSocket.instances[0];
    socket?.open();
    return { client, socket: socket as FakeWebSocket };
  }

  it("the open socket sends THE RESUME frame with the persisted cursor (PP-30)", async () => {
    window.localStorage.setItem("erp.realtime.cursor", "2026-12-13T00:00:00.000Z");
    const { client, socket } = await liveClient();
    const resume = socket.sent.map((frame) => JSON.parse(frame)).find((f) => f.event === "resume");
    expect(resume).toMatchObject({ event: "resume", data: { cursor: "2026-12-13T00:00:00.000Z" } });
    client.stop();
  });

  it("a notification frame dedupes by id, folds the cursor, and marks seen through the BFF", async () => {
    const { client, socket } = await liveClient();
    const seen: string[] = [];
    client.onNotification((row) => {
      seen.push(row.id);
    });
    socket.receive({
      type: "notification",
      data: {
        row: {
          id: "n1",
          category: "ux",
          severity: "info",
          title: { ar: "عنوان", en: "Title" },
          body: { ar: "", en: "" },
          actionUrl: null,
          dedupeKey: "k",
          createdAt: "2026-12-13T01:00:00.000Z",
        },
      },
    });
    socket.receive({
      type: "notification",
      data: { row: { id: "n1" } }, // The replay/duplicate — folded once.
    });
    expect(seen).toEqual(["n1"]);
    expect(window.localStorage.getItem("erp.realtime.cursor")).toBe("2026-12-13T01:00:00.000Z");
    const seenCall = bffFetchMock.mock.calls.find(
      (call) => typeof call[0] === "string" && call[0].includes("n1") && call[0].includes("seen"),
    );
    expect(seenCall).toBeDefined();
    client.stop();
  });

  it("the bulk-progress frame reaches the listener with the counters VERBATIM (PP-31)", async () => {
    const { client, socket } = await liveClient();
    const frames: unknown[] = [];
    client.onBulkProgress((progress) => {
      frames.push(progress);
    });
    socket.receive({
      type: "bulk-progress",
      data: {
        jobId: "j1",
        op: "partners.activate",
        status: "completed",
        progressDone: 5,
        progressTotal: 5,
      },
    });
    expect(frames).toEqual([
      { jobId: "j1", op: "partners.activate", status: "completed", progressDone: 5, progressTotal: 5 },
    ]);
    client.stop();
  });

  it("a malformed frame never crashes the client (the parse floor)", async () => {
    const { client, socket } = await liveClient();
    expect(() => {
      socket.arriveMalformed();
    }).not.toThrow();
    client.stop();
  });

  it("the presence snapshot lands through the hello + presence frames", async () => {
    const { client, socket } = await liveClient();
    socket.receive({
      type: "hello",
      data: {
        userId: "u1",
        tenantId: "t1",
        presence: [{ userId: "u1", fullName: "One", connections: 1 }],
        cursor: "2026-12-13T00:00:00.000Z",
      },
    });
    expect(client.presenceSnapshot).toEqual([
      { userId: "u1", fullName: "One", connections: 1 },
    ]);
    socket.receive({
      type: "presence",
      data: { members: [{ userId: "u1", fullName: "One", connections: 2 }] },
    });
    expect(client.presenceSnapshot[0]?.connections).toBe(2);
    client.stop();
  });
});
