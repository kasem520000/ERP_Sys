import { createHash, randomBytes } from "node:crypto";

import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { getDb } from "../../../infra/db/client";
import { withPlatformScope } from "../../../infra/db/tenant-context";

/**
 * PHASE-059 (W-163 — T-11, D-11, dated 2026-12-10) · `support.store` —
 * THE SUPPORT PORTAL'S reads + writes over the 0193 trust registers
 * (`support_tickets` + `support_ticket_messages` — the platform-scoped
 * plane, the platform GUC the only RLS axis).
 *
 * THE READ LAW, two lanes:
 * - THE PUBLIC LANE (the pre-session class): the requester's thread
 *   reads ride the 0199 SECURITY DEFINER projections ONLY (the base
 *   connection, NO GUC — the SPAM moderation floor AT the function;
 *   the token hash is the only key, unguessable by construction).
 * - THE OPERATOR LANE: every console query runs in the PLATFORM scope
 *   (the reads carry no audit row — the SLO precedent).
 *
 * THE WRITE LAW: the submission (the public lane's ONE write) and the
 * requester reply ride the PLATFORM scope (the service's own
 * transaction — the register is platform-owned, never tenant-owned);
 * the ticket number rides the status wave's own discipline (the
 * platform advisory lock, TCK-YYYY-NNNNNN); the message ledger is
 * APPEND-ONLY (INSERT only, never an UPDATE — the 055 delivery-ledger
 * class); the AGENT law is the table's own CHECK (an AGENT row
 * carries the platform-user stamp — never NULL).
 */

/** The public thread header (the 0199 projection's own shape). */
export interface PublicThreadRow {
  readonly id: string;
  readonly ticket_no: string;
  readonly requester_email: string;
  readonly requester_name: string;
  readonly category: string;
  readonly priority: string;
  readonly status: string;
  readonly subject: string;
  readonly locale: string;
  readonly created_at: string;
  readonly resolved_at: string | null;
  readonly closed_at: string | null;
}

/** The public thread message (the 0199 projection's own shape). */
export interface PublicThreadMessageRow {
  readonly id: string;
  readonly sender: string;
  readonly sender_display: string;
  readonly body: string;
  readonly created_at: string;
}

/** The console's ticket board row. */
export interface SupportTicketBoardRow {
  readonly id: string;
  readonly ticketNo: string;
  readonly requesterEmail: string;
  readonly requesterName: string;
  readonly tenantId: string | null;
  readonly category: string;
  readonly priority: string;
  readonly status: string;
  readonly subject: string;
  readonly assignedTo: string | null;
  readonly assigneeName: string | null;
  readonly locale: string;
  readonly firstResponseAt: string | null;
  readonly lastReplyAt: string | null;
  readonly resolvedAt: string | null;
  readonly closedAt: string | null;
  readonly createdAt: string;
  readonly messageCount: number;
}

/** The console's thread message row (the agent's own axes). */
export interface ConsoleThreadMessageRow {
  readonly id: string;
  readonly sender: string;
  readonly platformUserId: string | null;
  readonly senderName: string | null;
  readonly body: string;
  readonly attachments: unknown;
  readonly viaEmail: boolean;
  readonly senderIp: string | null;
  readonly userAgent: string | null;
  readonly createdAt: string;
}

/** The platform audit actions the console's acts write (the evidence family). */
export const TICKET_SUBMITTED_AUDIT_ACTION = "platform.support.ticket_submitted";
export const TICKET_TRANSITIONED_AUDIT_ACTION = "platform.support.ticket_transitioned";
export const TICKET_ASSIGNED_AUDIT_ACTION = "platform.support.ticket_assigned";
export const AGENT_REPLIED_AUDIT_ACTION = "platform.support.agent_replied";
export const REQUESTER_REPLIED_AUDIT_ACTION = "platform.support.requester_replied";

/** The thread token: 64-hex random (unguessable by construction — the show-once credential). */
export function generateThreadToken(): string {
  return randomBytes(32).toString("hex");
}

/** The token's at-rest form: sha256 hex (the 0170/0181 discipline — hash-only at rest). */
export function hashThreadToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// ---------------------------------------------------------------------------
// The public lane (the 0199 projections — the base connection, NO GUC).
// ---------------------------------------------------------------------------

/** The requester's thread header by the presented token's hash (A7: one row or none). */
export async function publicThreadHeader(
  tokenHash: string,
): Promise<PublicThreadRow | undefined> {
  const rows = await getDb().execute(sql`SELECT * FROM erp.public_support_thread_by_token(${tokenHash})`);
  return (rows.rows as unknown as readonly PublicThreadRow[])[0];
}

/** The requester's thread messages (chronological, the append-only ledger's read). */
export async function publicThreadMessages(
  tokenHash: string,
): Promise<readonly PublicThreadMessageRow[]> {
  const rows = await getDb().execute(
    sql`SELECT * FROM erp.public_support_thread_messages(${tokenHash})`,
  );
  return rows.rows as unknown as readonly PublicThreadMessageRow[];
}

// ---------------------------------------------------------------------------
// The operator lane (the console's reads — the platform scope).
// ---------------------------------------------------------------------------

/** The console's tickets board (every ticket, the message-count fold). */
export async function listTicketsBoard(limit = 200): Promise<readonly SupportTicketBoardRow[]> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<{
      id: string;
      ticket_no: string;
      requester_email: string;
      requester_name: string;
      tenant_id: string | null;
      category: string;
      priority: string;
      status: string;
      subject: string;
      assigned_to: string | null;
      assignee_name: string | null;
      locale: string;
      first_response_at: string | null;
      last_reply_at: string | null;
      resolved_at: string | null;
      closed_at: string | null;
      created_at: string;
      message_count: number;
    }>(sql`
      SELECT t.id, t.ticket_no, t.requester_email, t.requester_name,
             t.tenant_id, t.category, t.priority, t.status, t.subject,
             t.assigned_to, u.full_name AS assignee_name, t.locale,
             t.first_response_at::text AS first_response_at,
             t.last_reply_at::text AS last_reply_at,
             t.resolved_at::text AS resolved_at,
             t.closed_at::text AS closed_at,
             t.created_at::text AS created_at,
             (SELECT count(*)::int FROM support_ticket_messages m WHERE m.ticket_id = t.id) AS message_count
      FROM support_tickets t
      LEFT JOIN users u ON u.id = t.assigned_to
      ORDER BY (t.status IN ('NEW', 'OPEN', 'IN_PROGRESS')) DESC,
               CASE t.priority WHEN 'URGENT' THEN 0 WHEN 'HIGH' THEN 1 WHEN 'NORMAL' THEN 2 ELSE 3 END,
               t.created_at DESC
      LIMIT ${limit}
    `);
    return rows.rows.map((row) => ({
      id: row.id,
      ticketNo: row.ticket_no,
      requesterEmail: row.requester_email,
      requesterName: row.requester_name,
      tenantId: row.tenant_id,
      category: row.category,
      priority: row.priority,
      status: row.status,
      subject: row.subject,
      assignedTo: row.assigned_to,
      assigneeName: row.assignee_name,
      locale: row.locale,
      firstResponseAt: row.first_response_at,
      lastReplyAt: row.last_reply_at,
      resolvedAt: row.resolved_at,
      closedAt: row.closed_at,
      createdAt: row.created_at,
      messageCount: row.message_count,
    }));
  });
}

/** One ticket's console row (the act guards' own read). */
export async function findTicket(ticketId: string): Promise<SupportTicketBoardRow | undefined> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<{
      id: string;
      ticket_no: string;
      requester_email: string;
      requester_name: string;
      tenant_id: string | null;
      category: string;
      priority: string;
      status: string;
      subject: string;
      assigned_to: string | null;
      assignee_name: string | null;
      locale: string;
      first_response_at: string | null;
      last_reply_at: string | null;
      resolved_at: string | null;
      closed_at: string | null;
      created_at: string;
      message_count: number;
    }>(sql`
      SELECT t.id, t.ticket_no, t.requester_email, t.requester_name,
             t.tenant_id, t.category, t.priority, t.status, t.subject,
             t.assigned_to, u.full_name AS assignee_name, t.locale,
             t.first_response_at::text AS first_response_at,
             t.last_reply_at::text AS last_reply_at,
             t.resolved_at::text AS resolved_at,
             t.closed_at::text AS closed_at,
             t.created_at::text AS created_at,
             (SELECT count(*)::int FROM support_ticket_messages m WHERE m.ticket_id = t.id) AS message_count
      FROM support_tickets t
      LEFT JOIN users u ON u.id = t.assigned_to
      WHERE t.id = ${ticketId}::uuid
    `);
    const row = rows.rows[0];
    if (row === undefined) {
      return undefined;
    }
    return {
      id: row.id,
      ticketNo: row.ticket_no,
      requesterEmail: row.requester_email,
      requesterName: row.requester_name,
      tenantId: row.tenant_id,
      category: row.category,
      priority: row.priority,
      status: row.status,
      subject: row.subject,
      assignedTo: row.assigned_to,
      assigneeName: row.assignee_name,
      locale: row.locale,
      firstResponseAt: row.first_response_at,
      lastReplyAt: row.last_reply_at,
      resolvedAt: row.resolved_at,
      closedAt: row.closed_at,
      createdAt: row.created_at,
      messageCount: row.message_count,
    };
  });
}

/** One ticket's thread (the console's inspection read). */
export async function findTicketMessages(
  ticketId: string,
): Promise<readonly ConsoleThreadMessageRow[]> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<{
      id: string;
      sender: string;
      platform_user_id: string | null;
      sender_name: string | null;
      body: string;
      attachments: unknown;
      via_email: boolean;
      sender_ip: string | null;
      user_agent: string | null;
      created_at: string;
    }>(sql`
      SELECT m.id, m.sender, m.platform_user_id, u.full_name AS sender_name,
             m.body, m.attachments, m.via_email, m.sender_ip, m.user_agent,
             m.created_at::text AS created_at
      FROM support_ticket_messages m
      LEFT JOIN users u ON u.id = m.platform_user_id
      WHERE m.ticket_id = ${ticketId}::uuid
      ORDER BY m.created_at, m.id
    `);
    return rows.rows.map((row) => ({
      id: row.id,
      sender: row.sender,
      platformUserId: row.platform_user_id,
      senderName: row.sender_name,
      body: row.body,
      attachments: row.attachments,
      viaEmail: row.via_email,
      senderIp: row.sender_ip,
      userAgent: row.user_agent,
      createdAt: row.created_at,
    }));
  });
}

/** One ticket by its thread token hash (the requester reply's own guard). */
export async function findTicketByTokenHash(
  tokenHash: string,
): Promise<SupportTicketBoardRow | undefined> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<{ id: string }>(sql`
      SELECT id FROM support_tickets WHERE requester_token_hash = ${tokenHash} AND status <> 'SPAM'
    `);
    const id = rows.rows[0]?.id;
    return id === undefined ? undefined : findTicket(id);
  });
}

// ---------------------------------------------------------------------------
// The write lane (the submission + the replies — the platform scope).
// ---------------------------------------------------------------------------

/** The ticket number (the status wave's own discipline, this register's lock). */
export async function nextTicketNo(now: Date): Promise<string> {
  return withPlatformScope(async (tx) => {
    const lock = await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext('support-ticket-no:' || to_char(now(), 'YYYY')))`,
    );
    void lock;
    const year = String(now.getUTCFullYear());
    const rows = await tx.execute<{ next: number | string }>(sql`
      SELECT coalesce(max((regexp_replace(ticket_no, '^TCK-[0-9]{4}-', ''))::int), 0) + 1 AS next
      FROM support_tickets
      WHERE ticket_no ~ ('^TCK-' || ${year} || '-[0-9]{1,6}$')
    `);
    const next = Number(rows.rows[0]?.next ?? 1);
    return `TCK-${year}-${String(next).padStart(6, "0")}`;
  });
}

/** The public submission: ONE ticket + the opening REQUESTER message, one UoW. */
export async function insertTicketWithOpeningMessage(input: {
  ticketNo: string;
  requesterEmail: string;
  requesterName: string;
  category: string;
  subject: string;
  locale: string;
  submittedIp: string | null;
  requesterTokenHash: string;
  openingBody: string;
  /** PHASE-060 (W-186 — T-13): the customer-portal dispute's tenant stamp
   * (the staff console's filter axis) — absent on the 059 anonymous path
   * (the standing rows keep their platform-level tenant_id NULL verbatim). */
  tenantId?: string | null;
}): Promise<string> {
  const ticketId = generateUuidV7();
  const messageId = generateUuidV7();
  await withPlatformScope(async (tx) => {
    await tx.execute(sql`
      INSERT INTO support_tickets
        (id, ticket_no, requester_email, requester_name, category, priority,
         status, subject, submitted_ip, challenge_verdict, locale,
         requester_token_hash, tenant_id, last_reply_at)
      VALUES (${ticketId}::uuid, ${input.ticketNo}, ${input.requesterEmail},
              ${input.requesterName}, ${input.category}, 'NORMAL', 'NEW',
              ${input.subject}, ${input.submittedIp}, 'PASSED', ${input.locale},
              ${input.requesterTokenHash},
              ${input.tenantId === undefined || input.tenantId === null ? null : sql`${input.tenantId}::uuid`},
              now())
    `);
    await tx.execute(sql`
      INSERT INTO support_ticket_messages
        (id, ticket_id, sender, body, sender_ip)
      VALUES (${messageId}::uuid, ${ticketId}::uuid, 'REQUESTER',
              ${input.openingBody}, ${input.submittedIp})
    `);
  });
  return ticketId;
}

/** The append-only message insert (REQUESTER or AGENT — the sender law at the caller). */
export async function insertTicketMessage(input: {
  ticketId: string;
  sender: "REQUESTER" | "AGENT";
  platformUserId: string | null;
  body: string;
  senderIp: string | null;
  userAgent: string | null;
}): Promise<void> {
  const messageId = generateUuidV7();
  await withPlatformScope(async (tx) => {
    await tx.execute(sql`
      INSERT INTO support_ticket_messages
        (id, ticket_id, sender, platform_user_id, body, sender_ip, user_agent)
      VALUES (${messageId}::uuid, ${input.ticketId}::uuid, ${input.sender},
              ${input.platformUserId === null ? null : sql`${input.platformUserId}::uuid`},
              ${input.body}, ${input.senderIp}, ${input.userAgent})
    `);
  });
}

/** The first-response stamp (the agent's first reply sets the SLA axis). */
export async function stampFirstResponseIfNeeded(ticketId: string): Promise<void> {
  await withPlatformScope(async (tx) => {
    await tx.execute(sql`
      UPDATE support_tickets SET first_response_at = now(), updated_at = now()
      WHERE id = ${ticketId}::uuid AND first_response_at IS NULL
    `);
  });
}

/** The last-reply stamp (every appended message refreshes the axis). */
export async function stampLastReply(ticketId: string): Promise<void> {
  await withPlatformScope(async (tx) => {
    await tx.execute(sql`
      UPDATE support_tickets SET last_reply_at = now(), updated_at = now()
      WHERE id = ${ticketId}::uuid
    `);
  });
}

/** The console's ticket transition (the ladder's own axes, the service's stamps). */
export async function transitionTicket(
  ticketId: string,
  target: string,
  resolvedAt: string | null,
  closedAt: string | null,
): Promise<void> {
  await withPlatformScope(async (tx) => {
    await tx.execute(sql`
      UPDATE support_tickets SET
        status = ${target},
        resolved_at = coalesce(${resolvedAt}::timestamptz, resolved_at),
        closed_at = coalesce(${closedAt}::timestamptz, closed_at),
        version = version + 1,
        updated_at = now()
      WHERE id = ${ticketId}::uuid
    `);
  });
}

/** The assignment act (the platform operator's own stamp). */
export async function assignTicket(ticketId: string, assigneeId: string | null): Promise<void> {
  await withPlatformScope(async (tx) => {
    await tx.execute(sql`
      UPDATE support_tickets SET
        assigned_to = ${assigneeId === null ? null : sql`${assigneeId}::uuid`},
        version = version + 1,
        updated_at = now()
      WHERE id = ${ticketId}::uuid
    `);
  });
}
