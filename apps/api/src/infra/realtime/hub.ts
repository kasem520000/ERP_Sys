import { randomUUID } from "node:crypto";

/**
 * PHASE-062 (W-220 — T-12, D-11; TB-05/UX-07): THE REALTIME HUB — the
 * API process's in-memory connection registry: who is connected, per
 * tenant, per user; the presence plane (the online-users per-tenant
 * registry — EPHEMERAL, never persisted, the plan's own law); and the
 * fan-out of realtime frames to the connected sockets.
 *
 * THE HOUSE PATTERN (the getBoss/getPool precedent): a process-local
 * singleton, never DI — the gateway, the LISTEN bridge, and the tests
 * all hold the SAME instance; the hub owns NO database access (the
 * delivered_at stamping rides the bridge's own withTenant act, never
 * the hub's fan-out path), and the fan-out NEVER throws into a caller
 * (a dying socket degrades silently — the polling fallback stays the
 * authoritative floor; the server remains the enforcer).
 *
 * THE ROOM LAW: every connection joins exactly ONE tenant room (the
 * session's active tenant — the same scoping the HTTP plane's GUC
 * enforces); user-targeted frames (a notification row aimed at one
 * user) ride the user's own connection set; tenant broadcasts
 * (user_id IS NULL rows, bulk progress, presence) reach every
 * connected member of the tenant room.
 *
 * WORKER_MODE honesty (ADR-0008): the hub lives ONLY on the API
 * process (WORKER_MODE=0 — where the WS gateway listens). Worker-side
 * origins (the bulk runner, the digest cron) reach the same sockets
 * through the pg LISTEN/NOTIFY bridge (notify.ts) — the cross-process
 * fan-out's own substrate; an event published on the worker NEVER
 * depends on the worker holding a hub.
 */

/** One connected realtime socket (the ws gateway's client). */
export interface RealtimeConnection {
  /** The ws socket — the hub only calls .send + .readyState. */
  readonly socket: {
    readonly readyState: number;
    send(data: string): void;
  };
  readonly connectionId: string;
  readonly tenantId: string;
  readonly userId: string;
  readonly fullName: string;
  readonly joinedAt: number;
}

/** A presence member (one user — possibly many devices/tabs). */
export interface PresenceMember {
  readonly userId: string;
  readonly fullName: string;
  readonly connections: number;
}

/** The frame shape on the wire (both directions — JSON, one per send). */
export interface RealtimeFrame {
  readonly type: string;
  readonly data?: unknown;
}

type PresenceListener = (tenantId: string, members: readonly PresenceMember[]) => void;

const OPEN = 1; // WebSocket.READYSTATE_OPEN

class RealtimeHub {
  private readonly connections = new Map<string, RealtimeConnection>();
  /** tenantId → connection ids (the tenant room). */
  private readonly tenantRooms = new Map<string, Set<string>>();
  /** tenantId → userId → connection ids (the user's targeted set). */
  private readonly userRooms = new Map<string, Map<string, Set<string>>>();
  private readonly presenceListeners = new Set<PresenceListener>();

  /** Registers a live socket (the gateway's handleConnection). */
  public register(
    socket: RealtimeConnection["socket"],
    context: { tenantId: string; userId: string; fullName: string },
  ): RealtimeConnection {
    const connection: RealtimeConnection = {
      socket,
      connectionId: randomUUID(),
      tenantId: context.tenantId,
      userId: context.userId,
      fullName: context.fullName,
      joinedAt: Date.now(),
    };
    this.connections.set(connection.connectionId, connection);
    let room = this.tenantRooms.get(context.tenantId);
    if (room === undefined) {
      room = new Set<string>();
      this.tenantRooms.set(context.tenantId, room);
    }
    room.add(connection.connectionId);
    let users = this.userRooms.get(context.tenantId);
    if (users === undefined) {
      users = new Map<string, Set<string>>();
      this.userRooms.set(context.tenantId, users);
    }
    let userSet = users.get(context.userId);
    if (userSet === undefined) {
      userSet = new Set<string>();
      users.set(context.userId, userSet);
    }
    userSet.add(connection.connectionId);
    return connection;
  }

  /** Removes a socket — returns the connection when it was live (the
   * presence-leave broadcast's own input). */
  public deregister(connectionId: string): RealtimeConnection | undefined {
    const connection = this.connections.get(connectionId);
    if (connection === undefined) {
      return undefined;
    }
    this.connections.delete(connectionId);
    const room = this.tenantRooms.get(connection.tenantId);
    room?.delete(connectionId);
    if (room !== undefined && room.size === 0) {
      this.tenantRooms.delete(connection.tenantId);
    }
    const users = this.userRooms.get(connection.tenantId);
    const userSet = users?.get(connection.userId);
    userSet?.delete(connectionId);
    if (userSet !== undefined && userSet.size === 0) {
      users?.delete(connection.userId);
    }
    if (users !== undefined && users.size === 0) {
      this.userRooms.delete(connection.tenantId);
    }
    return connection;
  }

  /** The tenant room's presence snapshot (the hello frame's payload). */
  public presenceSnapshot(tenantId: string): readonly PresenceMember[] {
    const users = this.userRooms.get(tenantId);
    if (users === undefined) {
      return [];
    }
    const names = new Map<string, string>();
    for (const connection of this.connections.values()) {
      if (connection.tenantId === tenantId) {
        names.set(connection.userId, connection.fullName);
      }
    }
    const members: PresenceMember[] = [];
    for (const [userId, ids] of users) {
      members.push({ userId, fullName: names.get(userId) ?? "", connections: ids.size });
    }
    return members;
  }

  /** Broadcast a frame to EVERY connected member of a tenant room. */
  public broadcast(tenantId: string, frame: RealtimeFrame): number {
    let delivered = 0;
    const room = this.tenantRooms.get(tenantId);
    if (room === undefined) {
      return 0;
    }
    const payload = JSON.stringify(frame);
    for (const connectionId of room) {
      const connection = this.connections.get(connectionId);
      if (connection !== undefined && connection.socket.readyState === OPEN) {
        try {
          connection.socket.send(payload);
          delivered += 1;
        } catch {
          // A dying socket never poisons the fan-out (the disconnect
          // handler will deregister it; the client's own reconnect
          // carries the resume).
        }
      }
    }
    return delivered;
  }

  /** Send a frame to ONE user's connections within a tenant (the
   * user-targeted notification rows). Broadcast rows (userId null)
   * ride broadcast(). Returns the delivered count. */
  public sendToUser(tenantId: string, userId: string, frame: RealtimeFrame): number {
    const userSet = this.userRooms.get(tenantId)?.get(userId);
    if (userSet === undefined || userSet.size === 0) {
      return 0;
    }
    let delivered = 0;
    const payload = JSON.stringify(frame);
    for (const connectionId of userSet) {
      const connection = this.connections.get(connectionId);
      if (connection !== undefined && connection.socket.readyState === OPEN) {
        try {
          connection.socket.send(payload);
          delivered += 1;
        } catch {
          // Same silent-degrade law as broadcast().
        }
      }
    }
    return delivered;
  }

  /** Whether any socket of a user is live in a tenant (the tests' own
   * probe + the delivered-stamping precondition). */
  public isOnline(tenantId: string, userId: string): boolean {
    const set = this.userRooms.get(tenantId)?.get(userId);
    return set !== undefined && set.size > 0;
  }

  /** The online-user ids of a tenant room (presence diffs' input). */
  public onlineUsers(tenantId: string): readonly string[] {
    const users = this.userRooms.get(tenantId);
    return users === undefined ? [] : [...users.keys()];
  }

  /** The presence-diff listeners (the gateway's join/leave broadcasts). */
  public onPresence(listener: PresenceListener): () => void {
    this.presenceListeners.add(listener);
    return () => {
      this.presenceListeners.delete(listener);
    };
  }

  /** Emits the presence snapshot to the gateway's listeners (called by
   * the gateway after every register/deregister — the presence frames
   * ride the hub's own broadcast). */
  public emitPresence(tenantId: string): void {
    const members = this.presenceSnapshot(tenantId);
    for (const listener of this.presenceListeners) {
      try {
        listener(tenantId, members);
      } catch {
        // A listener failure never poisons presence.
      }
    }
  }

  /** Test/support surface: the live connection count. */
  public get size(): number {
    return this.connections.size;
  }
}

let hub: RealtimeHub | undefined;

/** The process singleton (the getBoss precedent). */
export function getRealtimeHub(): RealtimeHub {
  if (hub === undefined) {
    hub = new RealtimeHub();
  }
  return hub;
}

/** Test-only: a fresh isolated hub (the specs' own instance law). */
export function newRealtimeHubForTests(): RealtimeHub {
  return new RealtimeHub();
}
