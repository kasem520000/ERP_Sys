import type { Pool, PoolClient } from "pg";

import { sql, type SQL } from "drizzle-orm";

import { getRealtimeHub, type RealtimeFrame } from "./hub";
import { withTenant } from "../db/tenant-context";
import { childLogger } from "../observability/logger";

/**
 * PHASE-062 (W-220 — T-12, D-11): THE CROSS-PROCESS BRIDGE — Postgres
 * LISTEN/NOTIFY on the `erp_realtime` channel. The API process holds a
 * DEDICATED listener connection (LISTEN is per-connection); every
 * publish from ANY process (the API's own UoWs, the worker's bulk
 * runner, the digest cron) fires the channel exactly at the
 * transaction's COMMIT — the event and its row land atomically (a
 * rolled-back UoW never emits; the phantom-push class is impossible by
 * construction).
 *
 * THE PUBLISH LAW: `publishRealtimeEvent` runs INSIDE the writer's own
 * tenant UoW (the same tx as the row — the atomicity above); the
 * payload is a JSON object ≤ the pg_notify 8000-BYTE limit — the
 * envelope carries the full notification row when it fits, otherwise
 * the compact marker (the client refetches; never a truncated row on
 * the wire — the honest degrade).
 *
 * THE BRIDGE (API process only): startRealtimeBridge acquires one
 * dedicated pool client, LISTENs, and fans every notification out to
 * the hub's rooms. The delivered_at stamp (the realtime push stamp —
 * D-02) rides the fan-out: a notification event fanned to ≥1 live
 * socket stamps the row's delivered_at (observability — the
 * resume-after-reconnect cursor rides created_at + the client's own
 * dedupe, the dedupe_key law, never this stamp).
 *
 * Degraded boot (the hr-expiry precedent): a failed LISTEN is logged
 * and swallowed — the polling fallback stays the floor; the next boot
 * re-attaches.
 */

const CHANNEL = "erp_realtime";
/** pg_notify's payload limit is 8000 BYTES; the guard headroom. */
const MAX_PAYLOAD_BYTES = 7000;

const log = childLogger({ module: "realtime" });

/** The realtime wire events (the bridge's own envelope — every field
 * rides the payload; the hub adds nothing). */
export interface RealtimeNotificationEvent {
  readonly kind: "notification";
  readonly tenantId: string;
  /** The targeted user; null = the tenant broadcast row. */
  readonly userId: string | null;
  /** The notification row's wire shape (id/category/severity/title/
   * body/actionUrl/dedupeKey/createdAt — body dropped when the
   * payload would exceed the limit; truncated: true marks it). */
  readonly row: {
    readonly id: string;
    readonly category: string;
    readonly severity: string;
    readonly title: { ar: string; en: string };
    readonly body?: { ar: string; en: string };
    readonly actionUrl: string | null;
    readonly dedupeKey: string | null;
    readonly createdAt: string;
  };
  readonly truncated?: boolean;
}

export interface RealtimeBulkProgressEvent {
  readonly kind: "bulk-progress";
  readonly tenantId: string;
  readonly jobId: string;
  readonly op: string;
  readonly status: "running" | "completed" | "completed_with_errors" | "cancelled";
  readonly progressDone: number;
  readonly progressTotal: number;
}

export type RealtimeEvent = RealtimeNotificationEvent | RealtimeBulkProgressEvent;

function byteLength(value: string): number {
  return Buffer.byteLength(value, "utf8");
}

/** The publisher's tx shape (any drizzle handle — tenant UoW or platform
 * UoW: the publish law only needs the execute seam). */
export type RealtimeTx = { execute(query: SQL): Promise<unknown> };

/**
 * Publishes one realtime event INSIDE the caller's tenant UoW (pass the
 * ambient tx — the same transaction the row rode). The NOTIFY fires at
 * COMMIT — atomic with the row (the publish law above). Oversized
 * notification rows degrade to the truncated marker (never a
 * mid-transaction failure: the notification row itself ALWAYS lands;
 * realtime delivery is the enhancement, never the critical path).
 */
export async function publishRealtimeEvent(tx: RealtimeTx, event: RealtimeEvent): Promise<void> {
  let payload = JSON.stringify(event);
  if (event.kind === "notification" && byteLength(payload) > MAX_PAYLOAD_BYTES) {
    const compact: RealtimeNotificationEvent = {
      ...event,
      row: { ...event.row, body: undefined },
      truncated: true,
    };
    payload = JSON.stringify(compact);
  }
  if (event.kind === "notification" && byteLength(payload) > MAX_PAYLOAD_BYTES) {
    // Even the compact envelope cannot ride (a hostile-length title) —
    // drop the body fields entirely and keep the identifiers only.
    const minimal: RealtimeNotificationEvent = {
      kind: "notification",
      tenantId: event.tenantId,
      userId: event.userId,
      truncated: true,
      row: {
        id: event.row.id,
        category: event.row.category,
        severity: event.row.severity,
        title: { ar: "", en: "" },
        actionUrl: event.row.actionUrl,
        dedupeKey: event.row.dedupeKey,
        createdAt: event.row.createdAt,
      },
    };
    payload = JSON.stringify(minimal);
  }
  await tx.execute(sql`SELECT pg_notify(${CHANNEL}, ${payload})`);
}

/** Parses a channel payload — returns undefined on a malformed frame
 * (the bridge never crashes on a bad publisher; the poll stays the
 * floor). */
export function parseRealtimeEvent(payload: string): RealtimeEvent | undefined {
  try {
    const parsed = JSON.parse(payload) as RealtimeEvent;
    if (parsed.kind === "notification" && typeof parsed.tenantId === "string") {
      return parsed;
    }
    if (parsed.kind === "bulk-progress" && typeof parsed.tenantId === "string") {
      return parsed;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

let bridgeClient: PoolClient | undefined;
let bridgeStarted = false;

/**
 * Fans one parsed event out through the hub + stamps delivered_at for
 * fanned notification rows (exported for the bridge tests — the stamp
 * rides a fresh tenant UoW: the fan-out path must never inherit the
 * publisher's dead transaction).
 */
export async function fanOutRealtimeEvent(event: RealtimeEvent): Promise<void> {
  const hub = getRealtimeHub();
  if (event.kind === "notification") {
    const frame: RealtimeFrame = {
      type: "notification",
      data: { row: event.row, truncated: event.truncated === true },
    };
    // A TARGETED row reaches only the aimed user's sockets — never the
    // whole room (the others' unread counts did not change); the
    // broadcast rows (userId null) reach every member.
    const delivered =
      event.userId === null
        ? hub.broadcast(event.tenantId, frame)
        : hub.sendToUser(event.tenantId, event.userId, frame);
    if (delivered > 0) {
      // The push stamp (observability only — never re-thrown into the
      // bridge: a stamp failure degrades silently).
      await withTenant(event.tenantId, async (tx) => {
        await tx.execute(
          sql`UPDATE notifications SET delivered_at = now()
              WHERE id = ${event.row.id} AND delivered_at IS NULL`,
        );
      }).catch(() => undefined);
    }
    return;
  }
  if (event.kind === "bulk-progress") {
    hub.broadcast(event.tenantId, {
      type: "bulk-progress",
      data: {
        jobId: event.jobId,
        op: event.op,
        status: event.status,
        progressDone: event.progressDone,
        progressTotal: event.progressTotal,
      },
    });
  }
}

/**
 * Starts the LISTEN bridge on the API process (idempotent — the
 * once-guard survives re-invocations; a failed start is logged and
 * swallowed: the polling fallback stays the floor).
 */
export async function startRealtimeBridge(pool: Pool): Promise<void> {
  if (bridgeStarted) {
    return;
  }
  bridgeStarted = true;
  try {
    const client = await pool.connect();
    client.on("notification", (message) => {
      if (message.channel === CHANNEL && message.payload !== undefined) {
        const event = parseRealtimeEvent(message.payload);
        if (event !== undefined) {
          void fanOutRealtimeEvent(event);
        }
      }
    });
    await client.query(`LISTEN ${CHANNEL}`);
    bridgeClient = client;
    log.info({ channel: CHANNEL }, "realtime bridge listening");
  } catch (error) {
    log.warn(
      { err: error },
      "realtime bridge failed to start (polling fallback stays the floor)",
    );
  }
}

/** Test/shutdown surface: releases the dedicated listener client. */
export async function stopRealtimeBridge(): Promise<void> {
  const client = bridgeClient;
  bridgeClient = undefined;
  bridgeStarted = false;
  if (client !== undefined) {
    try {
      await client.query(`UNLISTEN ${CHANNEL}`);
    } catch {
      // Already-dead connection.
    }
    client.release();
  }
}
