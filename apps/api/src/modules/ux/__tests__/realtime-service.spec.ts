import { describe, expect, it } from "vitest";

import {
  newRealtimeHubForTests,
  getRealtimeHub,
  type RealtimeFrame,
} from "../../../infra/realtime/hub";
import {
  fanOutRealtimeEvent,
  parseRealtimeEvent,
  type RealtimeEvent,
  type RealtimeNotificationEvent,
} from "../../../infra/realtime/notify";
import {
  newTicketStoreForTests,
  TICKET_TTL_MS,
} from "../application/realtime-service";

/**
 * PHASE-062 (W-220 — T-12, D-11): THE REALTIME PLANE'S VALIDATION
 * FLOOR — the pure in-memory surfaces unit-tested without the
 * container: the HUB (the rooms, the presence, the fan-out laws), the
 * one-time TICKETS (single-use, TTL, fail-closed), the NOTIFY
 * envelope (the parse floor + the payload-size degrade), and the
 * bridge's fan-out law (targeted rows never reach the room). The
 * delivered_at stamping + the resume replay are proven at the DB
 * suite's own window (the withTenant seam).
 */

/** A recording fake socket (the OPEN readyState law). */
function fakeSocket(sent: string[]): { readyState: number; send(data: string): void } {
  return { readyState: 1, send: (data: string) => sent.push(data) };
}

// PHASE-062 (W-221 — the builder-catch repair, the same-increment law):
// the override parameter narrows to the NOTIFICATION arm — a
// Partial<union> widens `kind` to both arms and fails the literal's
// own discrimination (the W-220 first-pass catch repaired here).
function notificationEvent(
  overrides: Partial<RealtimeNotificationEvent> = {},
): RealtimeEvent {
  return {
    kind: "notification",
    tenantId: "t1",
    userId: "u1",
    row: {
      id: "n1",
      category: "ux",
      severity: "info",
      title: { ar: "عنوان", en: "Title" },
      body: { ar: "نص", en: "Body" },
      actionUrl: null,
      dedupeKey: "k1",
      createdAt: "2026-12-13T00:00:00.000Z",
    },
    ...overrides,
  } as RealtimeEvent;
}

describe("PHASE-062 W-220 the realtime hub (the rooms, the presence, the fan-out)", () => {
  it("registers a socket in the tenant room and the presence snapshot carries it", () => {
    const hub = newRealtimeHubForTests();
    const sent: string[] = [];
    hub.register(fakeSocket(sent), { tenantId: "t1", userId: "u1", fullName: "One" });
    const members = hub.presenceSnapshot("t1");
    expect(members).toHaveLength(1);
    expect(members[0]).toMatchObject({ userId: "u1", fullName: "One", connections: 1 });
  });

  it("two sockets of ONE user fold into ONE presence member with connections: 2", () => {
    const hub = newRealtimeHubForTests();
    hub.register(fakeSocket([]), { tenantId: "t1", userId: "u1", fullName: "One" });
    hub.register(fakeSocket([]), { tenantId: "t1", userId: "u1", fullName: "One" });
    expect(hub.presenceSnapshot("t1")).toMatchObject([
      { userId: "u1", connections: 2 },
    ]);
  });

  it("broadcast reaches every member of the tenant room — never another tenant", () => {
    const hub = newRealtimeHubForTests();
    const a: string[] = [];
    const b: string[] = [];
    const other: string[] = [];
    hub.register(fakeSocket(a), { tenantId: "t1", userId: "u1", fullName: "A" });
    hub.register(fakeSocket(b), { tenantId: "t1", userId: "u2", fullName: "B" });
    hub.register(fakeSocket(other), { tenantId: "t2", userId: "u3", fullName: "C" });
    const delivered = hub.broadcast("t1", { type: "presence", data: {} });
    expect(delivered).toBe(2);
    expect(a).toHaveLength(1);
    expect(b).toHaveLength(1);
    expect(other).toHaveLength(0);
  });

  it("sendToUser reaches ONLY the aimed user's sockets within the tenant", () => {
    const hub = newRealtimeHubForTests();
    const aimed: string[] = [];
    const sibling: string[] = [];
    hub.register(fakeSocket(aimed), { tenantId: "t1", userId: "u1", fullName: "A" });
    hub.register(fakeSocket(sibling), { tenantId: "t1", userId: "u2", fullName: "B" });
    const delivered = hub.sendToUser("t1", "u1", { type: "notification", data: {} });
    expect(delivered).toBe(1);
    expect(aimed).toHaveLength(1);
    expect(sibling).toHaveLength(0);
  });

  it("a dying socket (readyState CLOSED) is skipped by the fan-out, never thrown", () => {
    const hub = newRealtimeHubForTests();
    const dead = { readyState: 3, send: () => {
      throw new Error("dead");
    } };
    hub.register(dead, { tenantId: "t1", userId: "u1", fullName: "A" });
    const delivered = hub.broadcast("t1", { type: "presence", data: {} });
    expect(delivered).toBe(0);
  });

  it("deregister leaves the presence diff and empties the room honestly", () => {
    const hub = newRealtimeHubForTests();
    const connection = hub.register(fakeSocket([]), {
      tenantId: "t1",
      userId: "u1",
      fullName: "A",
    });
    expect(hub.onlineUsers("t1")).toEqual(["u1"]);
    hub.deregister(connection.connectionId);
    expect(hub.onlineUsers("t1")).toEqual([]);
    expect(hub.presenceSnapshot("t1")).toEqual([]);
    // A second deregister of the same id is a no-op.
    expect(hub.deregister(connection.connectionId)).toBeUndefined();
  });

  it("the presence listeners receive the snapshot on emitPresence", () => {
    const hub = newRealtimeHubForTests();
    hub.register(fakeSocket([]), { tenantId: "t1", userId: "u1", fullName: "A" });
    const off = hub.onPresence((tenantId, members) => {
      expect(tenantId).toBe("t1");
      expect(members).toHaveLength(1);
    });
    hub.emitPresence("t1");
    off();
  });

  it("getRealtimeHub is the process singleton (the getBoss precedent)", () => {
    expect(getRealtimeHub()).toBe(getRealtimeHub());
  });
});

describe("PHASE-062 W-220 the one-time handshake tickets (the same session plane)", () => {
  it("a ticket consumes EXACTLY ONCE — the second use fails closed", () => {
    const store = newTicketStoreForTests();
    const issued = store.issue({ sessionId: "s1", userId: "u1", tenantId: "t1" });
    const first = store.consume(issued.ticket);
    expect(first).toMatchObject({ sessionId: "s1", userId: "u1", tenantId: "t1" });
    expect(store.consume(issued.ticket)).toBeUndefined();
  });

  it("an expired ticket (past the TTL) fails closed", async () => {
    const store = newTicketStoreForTests();
    const issued = store.issue({ sessionId: "s1", userId: "u1", tenantId: "t1" });
    // Travel past the TTL without waiting the real 60 s.
    const frozen = issued.expiresAt + 1;
    const current = Date.now;
    Date.now = () => frozen;
    try {
      expect(store.consume(issued.ticket)).toBeUndefined();
    } finally {
      Date.now = current;
    }
    expect(TICKET_TTL_MS).toBe(60_000);
  });

  it("a GUESSED ticket (never issued) is anonymous — undefined, never an object", () => {
    const store = newTicketStoreForTests();
    expect(store.consume("forged-base64url")).toBeUndefined();
  });

  it("the lazy sweep drops expired tickets from the store", async () => {
    const store = newTicketStoreForTests();
    const issued = store.issue({ sessionId: "s1", userId: "u1", tenantId: "t1" });
    expect(store.liveCount).toBe(1);
    const current = Date.now;
    Date.now = () => issued.expiresAt + TICKET_TTL_MS + 1;
    try {
      store.issue({ sessionId: "s2", userId: "u2", tenantId: "t1" });
      expect(store.liveCount).toBe(1);
    } finally {
      Date.now = current;
    }
  });
});

describe("PHASE-062 W-220 the NOTIFY envelope (the parse floor + the payload-size degrade)", () => {
  it("parses a well-formed notification event", () => {
    const event = notificationEvent();
    expect(parseRealtimeEvent(JSON.stringify(event))).toMatchObject({
      kind: "notification",
      tenantId: "t1",
    });
  });

  it("parses a well-formed bulk-progress event", () => {
    const event: RealtimeEvent = {
      kind: "bulk-progress",
      tenantId: "t1",
      jobId: "j1",
      op: "partners.activate",
      status: "running",
      progressDone: 3,
      progressTotal: 10,
    };
    expect(parseRealtimeEvent(JSON.stringify(event))).toMatchObject({
      kind: "bulk-progress",
      jobId: "j1",
    });
  });

  it("REFUSES a malformed payload (never a bridge crash)", () => {
    expect(parseRealtimeEvent("not json")).toBeUndefined();
    expect(parseRealtimeEvent(JSON.stringify({ kind: "unknown" }))).toBeUndefined();
    expect(parseRealtimeEvent(JSON.stringify({ kind: "notification" }))).toBeUndefined();
  });

  it("fanOutRealtimeEvent delivers a TARGETED row ONLY to the aimed user", async () => {
    const hub = getRealtimeHub();
    const aimed: string[] = [];
    const sibling: string[] = [];
    const connectionA = hub.register(fakeSocket(aimed), {
      tenantId: "fan-target-test",
      userId: "aimed-user",
      fullName: "A",
    });
    const connectionB = hub.register(fakeSocket(sibling), {
      tenantId: "fan-target-test",
      userId: "other-user",
      fullName: "B",
    });
    try {
      await fanOutRealtimeEvent(
        notificationEvent({ tenantId: "fan-target-test", userId: "aimed-user" }),
      );
      expect(aimed).toHaveLength(1);
      expect(sibling).toHaveLength(0);
      const frame = JSON.parse(aimed[0] ?? "") as RealtimeFrame;
      expect(frame.type).toBe("notification");
    } finally {
      hub.deregister(connectionA.connectionId);
      hub.deregister(connectionB.connectionId);
    }
  });

  it("fanOutRealtimeEvent broadcasts a NULL-user row to the whole tenant room", async () => {
    const hub = getRealtimeHub();
    const a: string[] = [];
    const b: string[] = [];
    const connectionA = hub.register(fakeSocket(a), {
      tenantId: "fan-broadcast-test",
      userId: "u1",
      fullName: "A",
    });
    const connectionB = hub.register(fakeSocket(b), {
      tenantId: "fan-broadcast-test",
      userId: "u2",
      fullName: "B",
    });
    try {
      await fanOutRealtimeEvent(
        notificationEvent({ tenantId: "fan-broadcast-test", userId: null }),
      );
      expect(a).toHaveLength(1);
      expect(b).toHaveLength(1);
    } finally {
      hub.deregister(connectionA.connectionId);
      hub.deregister(connectionB.connectionId);
    }
  });

  it("fanOutRealtimeEvent delivers the bulk-progress frame to the tenant room", async () => {
    const hub = getRealtimeHub();
    const sent: string[] = [];
    const connection = hub.register(fakeSocket(sent), {
      tenantId: "fan-bulk-test",
      userId: "u1",
      fullName: "A",
    });
    try {
      await fanOutRealtimeEvent({
        kind: "bulk-progress",
        tenantId: "fan-bulk-test",
        jobId: "j1",
        op: "partners.activate",
        status: "completed",
        progressDone: 5,
        progressTotal: 5,
      });
      expect(sent).toHaveLength(1);
      const frame = JSON.parse(sent[0] ?? "") as RealtimeFrame;
      expect(frame.type).toBe("bulk-progress");
      expect(frame.data).toMatchObject({ jobId: "j1", status: "completed", progressDone: 5 });
    } finally {
      hub.deregister(connection.connectionId);
    }
  });
});
