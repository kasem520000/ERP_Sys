"use client";

/**
 * PHASE-062 (W-220 — T-12, D-11): THE REALTIME PROVIDER — the shell's
 * single realtime context: one RealtimeClient per session, started on
 * mount, stopped on unmount (the strict-mode double-mount law: the
 * stopped client's teardown wins, the second mount's client lives).
 *
 * THE CONTEXT CONTRACT: every surface under the shell reads
 * `useRealtime()` — the connection mode (live/polling — the honest
 * status chip), the presence snapshot, the unread count, the
 * attention-today digest (PP-13), and the two subscribe seams (the
 * notification stream for the bell/inbox, the bulk-progress stream for
 * the batch panel — PP-31). Consumers never touch the socket; the
 * client's own degrade ladder (WS → reconnects → polling) is the
 * whole story (the restrictive-proxy law).
 */
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type ReactNode,
} from "react";

import {
  RealtimeClient,
  type RealtimeDigest,
  type RealtimeMode,
  type RealtimeNotificationRow,
  type RealtimePresenceMember,
  type RealtimeBulkProgress,
} from "../lib/realtime";

export interface RealtimeContextValue {
  /** The connection mode — "live" (WS) | "polling" (the honest floor). */
  readonly mode: RealtimeMode;
  /** The unread count (null before the first resolution — the bell's
   * own fetch stays the fallback). */
  readonly unreadCount: number | null;
  /** The attention-today digest (PP-13) — null before first resolve. */
  readonly digest: RealtimeDigest | null;
  /** The tenant room's presence (ephemeral, never persisted). */
  readonly presence: readonly RealtimePresenceMember[];
  /** The notification stream subscription (deduped client-side). */
  onNotification(listener: (row: RealtimeNotificationRow) => void): () => void;
  /** The bulk-progress stream subscription (PP-31). */
  onBulkProgress(listener: (progress: RealtimeBulkProgress) => void): () => void;
}

const FALLBACK: RealtimeContextValue = {
  mode: "boot",
  unreadCount: null,
  digest: null,
  presence: [],
  onNotification: () => () => undefined,
  onBulkProgress: () => () => undefined,
};

const RealtimeContext = createContext<RealtimeContextValue>(FALLBACK);

export function RealtimeProvider({ children }: { children: ReactNode }): JSX.Element {
  const clientRef = useRef<RealtimeClient | null>(null);
  if (clientRef.current === null) {
    clientRef.current = new RealtimeClient();
  }
  const client = clientRef.current;

  const [mode, setMode] = useState<RealtimeMode>("boot");
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const [digest, setDigest] = useState<RealtimeDigest | null>(null);
  const [presence, setPresence] = useState<readonly RealtimePresenceMember[]>([]);

  useEffect(() => {
    client.start();
    const offMode = client.onMode(setMode);
    const offUnread = client.onUnread(setUnreadCount);
    const offDigest = client.onDigest(setDigest);
    const offPresence = client.onPresence(setPresence);
    return () => {
      offMode();
      offUnread();
      offDigest();
      offPresence();
      client.stop();
    };
  }, [client]);

  const value = useMemo<RealtimeContextValue>(
    () => ({
      mode,
      unreadCount,
      digest,
      presence,
      onNotification: (listener) => client.onNotification(listener),
      onBulkProgress: (listener) => client.onBulkProgress(listener),
    }),
    [mode, unreadCount, digest, presence, client],
  );

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

/** The ambient realtime surface (never null — the FALLBACK carries the
 * pre-boot state; SSR renders the same shape). */
export function useRealtime(): RealtimeContextValue {
  return useContext(RealtimeContext);
}

/** The subscribe seam as a hook (the notifications center + the batch
 * panel's own consumption shape). */
export function useRealtimeNotifications(
  listener: (row: RealtimeNotificationRow) => void,
): void {
  const { onNotification } = useRealtime();
  const listenerRef = useRef(listener);
  listenerRef.current = listener;
  useEffect(() => {
    return onNotification((row) => {
      listenerRef.current(row);
    });
  }, [onNotification]);
}

export function useRealtimeBulkProgress(
  listener: (progress: RealtimeBulkProgress) => void,
): void {
  const { onBulkProgress } = useRealtime();
  const listenerRef = useRef(listener);
  listenerRef.current = listener;
  useEffect(() => {
    return onBulkProgress((progress) => {
      listenerRef.current(progress);
    });
  }, [onBulkProgress]);
}

/** The presence-derived online count (the status chip's own read). */
export function usePresenceCount(): number {
  const { presence } = useRealtime();
  return presence.length;
}
