import { randomBytes } from "node:crypto";

import { sql } from "drizzle-orm";

import type { TenantDb } from "../../../infra/db/tenant-context";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import { withTenant } from "../../../infra/db/tenant-context";

/**
 * PHASE-062 (W-220 — T-12, D-11): THE REALTIME SERVICE — the API's
 * realtime plane's own application floor:
 *
 * 1. THE ONE-TIME HANDSHAKE TICKETS (the browser law): the browser
 *    holds ONE credential — the httpOnly `erp_session` cookie on the
 *    web origin (ADR-0003) — and Next's route handlers cannot proxy a
 *    WebSocket upgrade, so the BFF mints a ONE-TIME, 60-second,
 *    single-use TICKET bound to the caller's own session (POST
 *    /api/v1/ux/realtime/ticket — a session route) and the browser
 *    presents it on the WS handshake (`?ticket=`). THE SAME SESSION
 *    PLANE, NEVER A SECOND AUTH (the plan's own law): the ticket is
 *    derived from the validated session, it authorizes NOTHING but
 *    the handshake, it dies at first use or at 60 seconds, and the
 *    gateway re-resolves the full session (user + active tenant +
 *    status) at the handshake exactly as the HTTP plane does. The
 *    desktop/server clients (which hold the session token directly)
 *    skip the ticket and present `X-Session-Token` on the upgrade —
 *    the same seam, two carriers.
 *
 * 2. THE ATTENTION-TODAY DIGEST (PP-13 — riding the 041 substrate):
 *    the composition of the caller's UNREAD notifications count with
 *    the 041 DigestService's own attention aggregates (the approvals
 *    inbox, the overdue invoices, the low stock, the expiring
 *    warranties) — the same counts the daily digest email renders.
 *
 * 3. THE RESUME-AFTER-RECONNECT REPLAY (PP-30 — the WS cursor): the
 *    caller's notifications created AFTER the cursor they hold, in
 *    created_at order, capped — the client deduplicates by id (the
 *    dedupe_key law: a row replayed AND polled lands once).
 */

/** The ticket's honest lifetime (seconds) — single-use within it. */
export const TICKET_TTL_MS = 60_000;
/** The resume window cap (the OA-06 budget law — never an unbounded replay). */
export const RESUME_LIMIT = 100;

interface IssuedTicket {
  readonly sessionId: string;
  readonly userId: string;
  readonly tenantId: string;
  readonly expiresAt: number;
}

/**
 * The process-local one-time ticket store. Tickets never outlive the
 * process (never persisted — the plan's presence law generalized:
 * handshake material is ephemeral, never a credential at rest).
 */
export class RealtimeTicketStore {
  private readonly tickets = new Map<string, IssuedTicket>();

  /** Mints one single-use ticket for the session's own user + tenant. */
  public issue(session: {
    sessionId: string;
    userId: string;
    tenantId: string;
  }): { ticket: string; expiresAt: number } {
    const ticket = randomBytes(32).toString("base64url");
    const expiresAt = Date.now() + TICKET_TTL_MS;
    this.sweep();
    this.tickets.set(ticket, { ...session, expiresAt });
    return { ticket, expiresAt };
  }

  /** Single-use consume: valid once, within TTL — everything else
   * fails closed (an expired/used/guessed ticket is anonymous). */
  public consume(ticket: string): IssuedTicket | undefined {
    const issued = this.tickets.get(ticket);
    if (issued === undefined) {
      return undefined;
    }
    this.tickets.delete(ticket);
    if (issued.expiresAt < Date.now()) {
      return undefined;
    }
    return issued;
  }

  /** Lazy sweep (no timer thread — the house rule). */
  private sweep(): void {
    const now = Date.now();
    for (const [ticket, issued] of this.tickets) {
      if (issued.expiresAt < now) {
        this.tickets.delete(ticket);
      }
    }
  }

  /** Test surface. */
  public get liveCount(): number {
    return this.tickets.size;
  }
}

let ticketStore: RealtimeTicketStore | undefined;

/** The process singleton (the ticket minter and the gateway live on
 * the same API process — a worker never sees a ticket). */
export function getRealtimeTicketStore(): RealtimeTicketStore {
  if (ticketStore === undefined) {
    ticketStore = new RealtimeTicketStore();
  }
  return ticketStore;
}

/** A fresh store for the specs (the isolated-instance law). */
export function newTicketStoreForTests(): RealtimeTicketStore {
  return new RealtimeTicketStore();
}

/** The 041 attention aggregates' shape (the DigestService's own
 * composition — the daily digest email renders the same counts). */
export interface AttentionCountsInput {
  readonly overdueInvoices: number;
  readonly pendingApprovals: number;
  readonly lowStockItems: number;
  readonly expiringWarranties: number;
}

export interface RealtimeDigest {
  /** The caller's unread in-app notifications (own + broadcast rows). */
  readonly unread: number;
  /** The 041 digest aggregates (the daily email's own composition). */
  readonly overdueInvoices: number;
  readonly pendingApprovals: number;
  readonly lowStockItems: number;
  readonly expiringWarranties: number;
}

/** The attention-today composition (PP-13): the caller's unread count
 * + the 041 attention aggregates, computed in ONE tenant UoW. */
export async function realtimeDigest(
  userId: string,
  attentionCounts: () => Promise<AttentionCountsInput>,
): Promise<RealtimeDigest> {
  const counts = await attentionCounts();
  const tx = tenantTx();
  const rows = await tx.execute(sql`
    SELECT count(*)::int AS n FROM notifications
    WHERE (user_id IS NULL OR user_id = ${userId}) AND read_at IS NULL`);
  const unread = (rows.rows as unknown as { n: number }[])[0]?.n ?? 0;
  return {
    unread,
    overdueInvoices: counts.overdueInvoices,
    pendingApprovals: counts.pendingApprovals,
    lowStockItems: counts.lowStockItems,
    expiringWarranties: counts.expiringWarranties,
  };
}

export interface ResumeRow {
  readonly id: string;
  readonly userId: string | null;
  readonly category: string;
  readonly severity: string;
  readonly title: { ar: string; en: string };
  readonly body: { ar: string; en: string } | null;
  readonly actionLabel: { ar: string; en: string } | null;
  readonly actionUrl: string | null;
  readonly dedupeKey: string | null;
  readonly readAt: string | null;
  readonly createdAt: string;
}

/**
 * THE RESUME REPLAY (PP-30): the caller's notifications rows created
 * strictly after the cursor — one ordered scan (the
 * ix_notifications_tenant_user_delivered shape), capped at RESUME_LIMIT.
 * The gateway calls it inside the connection's own tenant UoW.
 */
export async function resumeAfterCursor(
  tenantId: string,
  userId: string,
  cursor: string | null,
): Promise<readonly ResumeRow[]> {
  return withTenant(tenantId, async (tx) => {
    const rows = await tx.execute(sql`
      SELECT id, user_id AS "userId", category, severity,
             title::text AS title, body::text AS body,
             action_label::text AS "actionLabel", action_url AS "actionUrl",
             dedupe_key AS "dedupeKey", read_at AS "readAt",
             created_at AS "createdAt"
      FROM notifications
      WHERE (user_id IS NULL OR user_id = ${userId})
        AND (${cursor === null} = true OR created_at > ${cursor ?? ""}::timestamptz)
      ORDER BY created_at DESC
      LIMIT ${RESUME_LIMIT}`);
    const raw = rows.rows as unknown as {
      id: string;
      userId: string | null;
      category: string;
      severity: string;
      title: string;
      body: string | null;
      actionLabel: string | null;
      actionUrl: string | null;
      dedupeKey: string | null;
      readAt: string | null;
      createdAt: string;
    }[];
    return raw.map((row) => ({
      id: row.id,
      userId: row.userId,
      category: row.category,
      severity: row.severity,
      title: JSON.parse(row.title) as { ar: string; en: string },
      body: row.body === null ? null : (JSON.parse(row.body) as { ar: string; en: string }),
      actionLabel:
        row.actionLabel === null
          ? null
          : (JSON.parse(row.actionLabel) as { ar: string; en: string }),
      actionUrl: row.actionUrl,
      dedupeKey: row.dedupeKey,
      readAt: row.readAt,
      createdAt: row.createdAt,
    }));
  });
}

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("realtime digest access requires an ambient tenant scope");
  }
  return context.tx;
}
