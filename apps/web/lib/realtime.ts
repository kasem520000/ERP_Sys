"use client";

/**
 * PHASE-062 (W-220 — T-12, D-11; TB-05/UX-07/PP-29/PP-30/PP-31): THE
 * BROWSER REALTIME CLIENT — one class, one job: keep the session's
 * realtime surface as live as the environment allows, honestly.
 *
 * THE LADDER (the phase doc's own law — the app stays functional
 * behind restrictive proxies):
 * 1. THE TICKET: POST ux/realtime/ticket through the BFF (the same
 *    session cookie as every call). `url: null` (no browser-reachable
 *    WS origin configured) or a failed/failing handshake → POLLING.
 * 2. THE SOCKET: ws(s)://…/realtime?ticket=… — the one-time 60 s
 *    handshake credential; on open, the RESUME frame replays the
 *    missed window from the client's persisted cursor (PP-30); the
 *    client deduplicates by id (the dedupe_key law).
 * 3. THE FALLBACK: the polling mode — the widened notification-bell
 *    poll (unread-count + the attention digest on a 30 s interval),
 *    exactly the floor the bell always rode.
 *
 * The client NEVER throws into the UI: every failure degrades to the
 * ladder's next rung; the server stays the enforcer; the pages' own
 * fetches stay authoritative (realtime is the enhancement).
 */

import { bffFetch } from "./client-api";
import type { UnreadCountData } from "./api-types";

/** The realtime wire notification row (the gateway's frame contract). */
export interface RealtimeNotificationRow {
  readonly id: string;
  readonly category: string;
  readonly severity: string;
  readonly title: { ar: string; en: string };
  readonly body?: { ar: string; en: string };
  readonly actionUrl: string | null;
  readonly dedupeKey: string | null;
  readonly createdAt: string;
}

/** One presence member (the tenant room's online registry — ephemeral). */
export interface RealtimePresenceMember {
  readonly userId: string;
  readonly fullName: string;
  readonly connections: number;
}

/** The attention-today digest (PP-13 — the 041 substrate's counts). */
export interface RealtimeDigest {
  readonly unread: number;
  readonly overdueInvoices: number;
  readonly pendingApprovals: number;
  readonly lowStockItems: number;
  readonly expiringWarranties: number;
}

/** The bulk progress frame (PP-31 — the long-operation notices). */
export interface RealtimeBulkProgress {
  readonly jobId: string;
  readonly op: string;
  readonly status: "running" | "completed" | "completed_with_errors" | "cancelled";
  readonly progressDone: number;
  readonly progressTotal: number;
}

export type RealtimeMode = "boot" | "live" | "polling";

type NotificationListener = (row: RealtimeNotificationRow) => void;
type BulkProgressListener = (progress: RealtimeBulkProgress) => void;
type ModeListener = (mode: RealtimeMode) => void;
type UnreadListener = (count: number) => void;
type DigestListener = (digest: RealtimeDigest) => void;
type PresenceListener = (members: readonly RealtimePresenceMember[]) => void;

interface TicketData {
  readonly ticket: string | null;
  readonly url: string | null;
}

const CURSOR_STORAGE_KEY = "erp.realtime.cursor";
const POLL_INTERVAL_MS = 30_000;
const DIGEST_INTERVAL_MS = 5 * 60_000;
const MAX_HANDSHAKE_ATTEMPTS = 3;

export class RealtimeClient {
  private socket: WebSocket | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private digestTimer: ReturnType<typeof setInterval> | null = null;
  private mode: RealtimeMode = "boot";
  private unread: number | null = null;
  private digest: RealtimeDigest | null = null;
  private presence: readonly RealtimePresenceMember[] = [];
  private handshakeAttempts = 0;
  private readonly seenIds = new Set<string>();
  private readonly notificationListeners = new Set<NotificationListener>();
  private readonly bulkListeners = new Set<BulkProgressListener>();
  private readonly modeListeners = new Set<ModeListener>();
  private readonly unreadListeners = new Set<UnreadListener>();
  private readonly digestListeners = new Set<DigestListener>();
  private readonly presenceListeners = new Set<PresenceListener>();
  private stopped = false;

  public start(): void {
    if (this.stopped || typeof window === "undefined") {
      return;
    }
    void this.begin();
  }

  public stop(): void {
    this.stopped = true;
    this.socket?.close(1000, "client-stop");
    this.socket = null;
    this.clearTimers();
  }

  // ---------------------------------------------------------------- reads

  public get currentMode(): RealtimeMode {
    return this.mode;
  }

  public get unreadCount(): number | null {
    return this.unread;
  }

  public get currentDigest(): RealtimeDigest | null {
    return this.digest;
  }

  public get presenceSnapshot(): readonly RealtimePresenceMember[] {
    return this.presence;
  }

  // ------------------------------------------------------------ listeners

  public onNotification(listener: NotificationListener): () => void {
    this.notificationListeners.add(listener);
    return () => {
      this.notificationListeners.delete(listener);
    };
  }

  public onBulkProgress(listener: BulkProgressListener): () => void {
    this.bulkListeners.add(listener);
    return () => {
      this.bulkListeners.delete(listener);
    };
  }

  public onMode(listener: ModeListener): () => void {
    this.modeListeners.add(listener);
    return () => {
      this.modeListeners.delete(listener);
    };
  }

  public onUnread(listener: UnreadListener): () => void {
    this.unreadListeners.add(listener);
    return () => {
      this.unreadListeners.delete(listener);
    };
  }

  public onDigest(listener: DigestListener): () => void {
    this.digestListeners.add(listener);
    return () => {
      this.digestListeners.delete(listener);
    };
  }

  public onPresence(listener: PresenceListener): () => void {
    this.presenceListeners.add(listener);
    return () => {
      this.presenceListeners.delete(listener);
    };
  }

  /** The unread count's external write (the bell's own poll fold-in). */
  public setUnread(count: number): void {
    this.emitUnread(count);
  }

  // ------------------------------------------------------------- internals

  private async begin(): Promise<void> {
    // The digest poll runs in EVERY mode (the attention panel's floor) —
    // ONCE per client lifetime (the reconnect ladder re-enters begin();
    // the timer never stacks).
    if (this.digestTimer === null) {
      await this.refreshDigest();
      this.digestTimer = setInterval(() => {
        void this.refreshDigest();
      }, DIGEST_INTERVAL_MS);
    }

    const result = await bffFetch<TicketData>("ux/realtime/ticket", { method: "POST" });
    if (!result.ok || result.data.ticket === null || result.data.url === null) {
      // The honest degrade: no browser-reachable WS origin configured.
      this.enterPolling();
      return;
    }
    this.connect(result.data.url, result.data.ticket);
  }

  private connect(url: string, ticket: string): void {
    if (this.stopped) {
      return;
    }
    let socket: WebSocket;
    try {
      socket = new WebSocket(`${url}?ticket=${encodeURIComponent(ticket)}`);
    } catch {
      this.degradeToPolling();
      return;
    }
    this.socket = socket;
    socket.onopen = () => {
      this.handshakeAttempts = 0;
      this.setMode("live");
      // THE RESUME (PP-30): the persisted cursor replays the missed
      // window; the server's resumed frame closes it.
      const cursor = window.localStorage.getItem(CURSOR_STORAGE_KEY);
      socket.send(JSON.stringify({ event: "resume", data: { cursor } }));
      // The live floor: the unread count lands immediately (the poll
      // interval continues as the belt-and-braces floor at the slower
      // cadence — the SWR-ish reval law, PP-29).
      void this.refreshUnread();
      this.startPolling(POLL_INTERVAL_MS);
    };
    socket.onmessage = (event) => {
      this.handleFrame(String(event.data));
    };
    socket.onclose = () => {
      if (this.stopped) {
        return;
      }
      // The reconnect ladder: fresh tickets until MAX, then the honest
      // polling floor (never a spinning broken socket).
      this.handshakeAttempts += 1;
      if (this.handshakeAttempts >= MAX_HANDSHAKE_ATTEMPTS) {
        this.degradeToPolling();
        return;
      }
      window.setTimeout(() => {
        void this.begin();
      }, this.handshakeAttempts * 2_000);
    };
    socket.onerror = () => {
      // onclose follows; the ladder decides there.
    };
  }

  private handleFrame(raw: string): void {
    let frame: { type?: string; data?: Record<string, unknown> };
    try {
      frame = JSON.parse(raw) as { type?: string; data?: Record<string, unknown> };
    } catch {
      return; // Never a crash on a malformed frame.
    }
    if (frame.type === "hello") {
      const presence = frame.data?.presence;
      if (Array.isArray(presence)) {
        this.emitPresence(presence as RealtimePresenceMember[]);
      }
      return;
    }
    if (frame.type === "presence") {
      const members = (frame.data as { members?: unknown } | undefined)?.members;
      if (Array.isArray(members)) {
        this.emitPresence(members as RealtimePresenceMember[]);
      }
      return;
    }
    if (frame.type === "notification") {
      const row = (frame.data as { row?: unknown } | undefined)?.row as
        | RealtimeNotificationRow
        | undefined;
      if (row !== undefined && row.id !== undefined && !this.seenIds.has(row.id)) {
        this.seenIds.add(row.id);
        this.foldCursor(row.createdAt);
        if (this.unread !== null) {
          this.unread += 1;
          for (const listener of this.unreadListeners) {
            try {
              listener(this.unread);
            } catch {
              // Same listener law.
            }
          }
        }
        for (const listener of this.notificationListeners) {
          try {
            listener(row);
          } catch {
            // A listener failure never poisons the client.
          }
        }
        // The surfaced stamp (the 0226 seen_at seam — the toast's own
        // acknowledgment; reading stays the inbox's explicit act).
        void bffFetch(`notifications/${row.id}/seen`, { method: "PATCH" });
        void this.refreshUnread();
      }
      return;
    }
    if (frame.type === "bulk-progress") {
      const progress = frame.data as unknown as RealtimeBulkProgress | undefined;
      if (progress !== undefined && typeof progress.jobId === "string") {
        for (const listener of this.bulkListeners) {
          try {
            listener(progress);
          } catch {
            // Same listener law.
          }
        }
      }
    }
  }

  private foldCursor(createdAt: string): void {
    try {
      const current = window.localStorage.getItem(CURSOR_STORAGE_KEY);
      if (current === null || Date.parse(createdAt) > Date.parse(current)) {
        window.localStorage.setItem(CURSOR_STORAGE_KEY, createdAt);
      }
    } catch {
      // Private-mode storage law: the cursor is an optimization.
    }
  }

  private emitUnread(count: number): void {
    this.unread = count;
    for (const listener of this.unreadListeners) {
      try {
        listener(count);
      } catch {
        // Same listener law.
      }
    }
  }

  private emitDigest(digest: RealtimeDigest): void {
    this.digest = digest;
    for (const listener of this.digestListeners) {
      try {
        listener(digest);
      } catch {
        // Same listener law.
      }
    }
  }

  private emitPresence(members: readonly RealtimePresenceMember[]): void {
    this.presence = members;
    for (const listener of this.presenceListeners) {
      try {
        listener(members);
      } catch {
        // Same listener law.
      }
    }
  }

  private async refreshUnread(): Promise<void> {
    const result = await bffFetch<UnreadCountData>("notifications/unread-count");
    if (result.ok) {
      this.emitUnread(result.data.count);
    }
  }

  private async refreshDigest(): Promise<void> {
    const result = await bffFetch<RealtimeDigest>("ux/realtime/digest");
    if (result.ok) {
      this.emitDigest(result.data);
    }
  }

  private startPolling(intervalMs: number): void {
    this.clearPollTimer();
    this.pollTimer = setInterval(() => {
      void this.refreshUnread();
    }, intervalMs);
  }

  private degradeToPolling(): void {
    this.socket = null;
    this.enterPolling();
  }

  private enterPolling(): void {
    this.setMode("polling");
    void this.refreshUnread();
    this.startPolling(POLL_INTERVAL_MS);
  }

  private setMode(mode: RealtimeMode): void {
    if (this.mode !== mode) {
      this.mode = mode;
      for (const listener of this.modeListeners) {
        try {
          listener(mode);
        } catch {
          // Same listener law.
        }
      }
    }
  }

  private clearPollTimer(): void {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearPollTimer();
    if (this.digestTimer !== null) {
      clearInterval(this.digestTimer);
      this.digestTimer = null;
    }
  }
}
