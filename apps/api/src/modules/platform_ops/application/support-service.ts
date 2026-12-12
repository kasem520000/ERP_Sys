import { Inject, Injectable } from "@nestjs/common";

import { childLogger } from "../../../infra/observability/logger";
import { withPlatformScope } from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import {
  SupportChallengeRefusedError,
  SupportHoneypotTrippedError,
  SupportThreadNotFoundError,
  SupportTicketNotFoundError,
  SupportTicketTransitionInvalidError,
} from "../domain/support-errors";
import {
  verifySupportChallenge,
} from "../domain/support-challenge";
import {
  AGENT_REPLIED_AUDIT_ACTION,
  assignTicket,
  findTicket,
  findTicketByTokenHash,
  findTicketMessages,
  generateThreadToken,
  hashThreadToken,
  insertTicketMessage,
  insertTicketWithOpeningMessage,
  listTicketsBoard,
  nextTicketNo,
  publicThreadHeader,
  publicThreadMessages,
  REQUESTER_REPLIED_AUDIT_ACTION,
  stampFirstResponseIfNeeded,
  stampLastReply,
  TICKET_ASSIGNED_AUDIT_ACTION,
  TICKET_SUBMITTED_AUDIT_ACTION,
  TICKET_TRANSITIONED_AUDIT_ACTION,
  transitionTicket,
  type SupportTicketBoardRow,
} from "../infrastructure/support.store";

/**
 * PHASE-059 (W-163 — T-11, CR-29/PL-20, D-11, dated 2026-12-10): THE
 * SUPPORT PORTAL SERVICE — the public submission + threading + the
 * agent workspace over the 0193 registers (D-11's letter: «the
 * requester is a person/contact, the tenant link optional through the
 * reference axis; public submission rides rate limiting + the
 * in-house challenge (signed-timestamp + honeypot + the limiter — NO
 * third-party JS on the public plane); threading is append-only; the
 * agent workspace is the platform.support console»).
 *
 * THE CHALLENGE (the in-house anti-bot, three arms): the
 * signed-timestamp (the HMAC scheme, the payments-webhook convention's
 * own class — 10-minute window, the S-11 dual-secret rotation), the
 * HONEYPOT (the hidden field — a filled field is a typed refusal,
 * NEVER a DB row), and the per-IP limiter (the controller's own arm).
 * THE THREAD TOKEN (the show-once credential): returned ONCE at
 * submission, stored ONLY as its sha256 (the 0170/0181 discipline);
 * the public thread reads + the requester replies key on it — the
 * unknown/malformed/SPAM shapes render the IDENTICAL not-found (A7
 * parity — the moderation floor never disclosed to the requester).
 *
 * THE AGENT WORKSPACE: the board (every ticket, the message-count
 * fold), the thread inspection, the assignment, the status ladder
 * (NEW → OPEN → IN_PROGRESS → RESOLVED | CLOSED | SPAM — the shape
 * floors the service stamps: RESOLVED ⇒ resolved_at, CLOSED ⇒
 * resolved_at + closed_at; a HUMAN marks SPAM, never an auto-drop —
 * the moderation floor), and the AGENT reply (the first-response
 * stamp — the SLA evidence). Every act lands its platform-ledger row.
 */

const log = childLogger({ module: "platform-support" });

/** The 0193 ticket categories (the register's own CHECK floor — the
 * 0211 additive extension carries INVOICE_DISPUTE for the customer
 * portal's dispute arm; the six standing categories ride verbatim). */
const TICKET_CATEGORIES = new Set([
  "BILLING",
  "TECHNICAL",
  "ACCOUNT",
  "FEATURE_REQUEST",
  "DATA",
  "OTHER",
  "INVOICE_DISPUTE",
]);

/** The 0193 ticket status ladder (the register's own CHECK floor). */
const TICKET_STATUSES = new Set([
  "NEW",
  "OPEN",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
  "SPAM",
]);

/** The categories are checked BEFORE any DB row (the typed refusal first). */
export function assertTicketCategory(category: string): void {
  if (!TICKET_CATEGORIES.has(category)) {
    throw new SupportTicketTransitionInvalidError("category", category);
  }
}

@Injectable()
export class SupportService {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  // -------------------------------------------------------------------------
  // The public lane (the 0199 projections + the ONE public write).
  // -------------------------------------------------------------------------

  /** The thread view: the header + the messages by the presented token's hash (A7). */
  async publicThread(token: string): Promise<{
    ticket: unknown;
    messages: unknown;
  }> {
    const header = await publicThreadHeader(hashThreadToken(token));
    if (header === undefined) {
      throw new SupportThreadNotFoundError();
    }
    const messages = await publicThreadMessages(hashThreadToken(token));
    return { ticket: header, messages };
  }

  /** THE SUBMISSION: the challenge verdict + the honeypot + the opening message + the show-once token. */
  async submitTicket(input: {
    requesterEmail: string;
    requesterName: string;
    category: string;
    subject: string;
    message: string;
    locale: string;
    challengeToken: string;
    honeypot: string | null;
    submittedIp: string | null;
    now?: Date;
  }): Promise<{ ticketNo: string; threadToken: string }> {
    // ARM 1 — the signed-timestamp challenge (the HMAC window).
    const now = input.now ?? new Date();
    const verdict = verifySupportChallenge(input.challengeToken, (now.getTime() / 1000) | 0);
    if (!verdict.ok) {
      throw new SupportChallengeRefusedError(verdict.reason);
    }
    // ARM 2 — the honeypot (a filled field is a bot — the typed refusal, never a DB row).
    if (input.honeypot !== null && input.honeypot !== "") {
      throw new SupportHoneypotTrippedError();
    }
    assertTicketCategory(input.category);

    const threadToken = generateThreadToken();
    const ticketNo = await nextTicketNo(now);
    const ticketId = await insertTicketWithOpeningMessage({
      ticketNo,
      requesterEmail: input.requesterEmail,
      requesterName: input.requesterName,
      category: input.category,
      subject: input.subject,
      locale: input.locale,
      submittedIp: input.submittedIp,
      requesterTokenHash: hashThreadToken(threadToken),
      openingBody: input.message,
    });
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: TICKET_SUBMITTED_AUDIT_ACTION,
        entityType: "support_ticket",
        entityId: ticketId,
        after: {
          ticketNo,
          category: input.category,
          locale: input.locale,
          challenge: "signed-timestamp+honeypot",
          via: "public-portal",
        },
      }),
    );
    log.info({ ticket_no: ticketNo }, "support ticket submitted (public portal)");
    // THE SHOW-ONCE LAW: the thread token returns here and NEVER again —
    // the requester saves the link or loses the thread.
    return { ticketNo, threadToken };
  }

  /**
   * PHASE-060 (W-186 — T-13, D-14): THE CUSTOMER-PORTAL DISPUTE ARM — the
   * authenticated contact's typed submission onto THE SAME 059 PIPELINE
   * (never a second ticket plane): the category is the 0211-extended
   * INVOICE_DISPUTE, the requester identity comes from the PORTAL ACCOUNT
   * (the authenticated contact — NOT a free-text email claim; the
   * anti-bot floor is the account itself + the portal's own honeypot +
   * the per-account limiter, disclosed here: the anonymous challenge arm
   * does not apply to an authenticated plane), the tenant + partner +
   * invoice context stamp the ticket for the staff console's filters,
   * and the SHOW-ONCE thread token returns for the 059 public thread
   * view (the dispute thread is fully functional through /support).
   */
  async submitPortalDispute(input: {
    requesterEmail: string;
    requesterName: string;
    subject: string;
    message: string;
    locale: string;
    tenantId: string | null;
    partnerCode: string | null;
    invoiceNo: string | null;
    submittedIp: string | null;
    now?: Date;
  }): Promise<{ ticketNo: string; threadToken: string }> {
    // The category is checked BEFORE any DB row (the typed refusal first).
    assertTicketCategory("INVOICE_DISPUTE");
    const now = input.now ?? new Date();
    const threadToken = generateThreadToken();
    const ticketNo = await nextTicketNo(now);
    const ticketId = await insertTicketWithOpeningMessage({
      ticketNo,
      requesterEmail: input.requesterEmail,
      requesterName: input.requesterName,
      category: "INVOICE_DISPUTE",
      subject: input.subject,
      locale: input.locale,
      submittedIp: input.submittedIp,
      requesterTokenHash: hashThreadToken(threadToken),
      openingBody: input.message,
      tenantId: input.tenantId,
    });
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: TICKET_SUBMITTED_AUDIT_ACTION,
        entityType: "support_ticket",
        entityId: ticketId,
        after: {
          ticketNo,
          category: "INVOICE_DISPUTE",
          locale: input.locale,
          via: "customer-portal",
          partnerCode: input.partnerCode,
          invoiceNo: input.invoiceNo,
        },
      }),
    );
    log.info({ ticket_no: ticketNo }, "invoice dispute submitted (customer portal)");
    // THE SHOW-ONCE LAW (the 059 class verbatim): the thread token returns
    // here and NEVER again — the requester saves the link or loses the
    // thread.
    return { ticketNo, threadToken };
  }

  /** THE REQUESTER REPLY (the append-only threading, token-keyed, the SPAM floor held). */
  async requesterReply(
    token: string,
    body: string,
    senderIp: string | null,
  ): Promise<void> {
    const ticket = await findTicketByTokenHash(hashThreadToken(token));
    if (ticket === undefined) {
      throw new SupportThreadNotFoundError();
    }
    if (ticket.status === "CLOSED") {
      // A closed ticket's thread is readable but not appendable — the
      // requester opens a NEW ticket (the ladder's own law).
      throw new SupportThreadNotFoundError();
    }
    await insertTicketMessage({
      ticketId: ticket.id,
      sender: "REQUESTER",
      platformUserId: null,
      body,
      senderIp,
      userAgent: null,
    });
    await stampLastReply(ticket.id);
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: REQUESTER_REPLIED_AUDIT_ACTION,
        entityType: "support_ticket",
        entityId: ticket.id,
        after: { ticketNo: ticket.ticketNo, via: "public-portal" },
      }),
    );
    log.info({ ticket_no: ticket.ticketNo }, "requester reply appended (public portal)");
  }

  // -------------------------------------------------------------------------
  // The operator lane (the agent workspace — reads carry no audit row).
  // -------------------------------------------------------------------------

  /** The agent board: every ticket, the urgent-first honest order. */
  async listTickets(): Promise<readonly SupportTicketBoardRow[]> {
    return listTicketsBoard();
  }

  /** One ticket's thread inspection (the header + the full message ledger). */
  async ticketThread(ticketId: string): Promise<{ ticket: SupportTicketBoardRow; messages: unknown }> {
    const ticket = await findTicket(ticketId);
    if (ticket === undefined) {
      throw new SupportTicketNotFoundError(ticketId);
    }
    const messages = await findTicketMessages(ticketId);
    return { ticket, messages };
  }

  /** THE TRANSITION ACT (the status ladder + the shape floors the service stamps). */
  async transitionTicket(
    actorId: string,
    ticketId: string,
    target: string,
  ): Promise<SupportTicketBoardRow> {
    if (!TICKET_STATUSES.has(target)) {
      throw new SupportTicketTransitionInvalidError(ticketId, target);
    }
    const before = await findTicket(ticketId);
    if (before === undefined) {
      throw new SupportTicketNotFoundError(ticketId);
    }
    if (before.status === target) {
      throw new SupportTicketTransitionInvalidError(ticketId, target);
    }
    if (target === "RESOLVED" && before.resolvedAt === null) {
      // The shape floor: RESOLVED ⇒ resolved_at (the service's stamp).
      const nowIso = new Date().toISOString();
      await transitionTicket(ticketId, target, nowIso, null);
    } else if (target === "CLOSED") {
      // The shape floor: CLOSED ⇒ resolved_at + closed_at (a closed
      // ticket answered first — the 0193 law).
      const nowIso = new Date().toISOString();
      const resolvedIso = before.resolvedAt ?? nowIso;
      await transitionTicket(ticketId, target, resolvedIso, nowIso);
    } else {
      await transitionTicket(ticketId, target, null, null);
    }
    const after = await findTicket(ticketId);
    if (after === undefined) {
      throw new SupportTicketNotFoundError(ticketId);
    }
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: TICKET_TRANSITIONED_AUDIT_ACTION,
        entityType: "support_ticket",
        entityId: ticketId,
        actorId,
        before: { status: before.status },
        after: { status: after.status },
      }),
    );
    log.info(
      { ticket_no: before.ticketNo, from: before.status, to: after.status },
      "support ticket transitioned",
    );
    return after;
  }

  /** THE ASSIGNMENT ACT (the operator's own stamp — audited). */
  async assign(actorId: string, ticketId: string, assigneeId: string | null): Promise<SupportTicketBoardRow> {
    const ticket = await findTicket(ticketId);
    if (ticket === undefined) {
      throw new SupportTicketNotFoundError(ticketId);
    }
    await assignTicket(ticketId, assigneeId);
    const after = await findTicket(ticketId);
    if (after === undefined) {
      throw new SupportTicketNotFoundError(ticketId);
    }
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: TICKET_ASSIGNED_AUDIT_ACTION,
        entityType: "support_ticket",
        entityId: ticketId,
        actorId,
        after: { assigneeId: after.assignedTo },
      }),
    );
    return after;
  }

  /** THE AGENT REPLY (the AGENT law: the platform-user stamp; the first-response SLA stamp). */
  async agentReply(
    actorId: string,
    ticketId: string,
    body: string,
  ): Promise<SupportTicketBoardRow> {
    const ticket = await findTicket(ticketId);
    if (ticket === undefined) {
      throw new SupportTicketNotFoundError(ticketId);
    }
    await insertTicketMessage({
      ticketId,
      sender: "AGENT",
      platformUserId: actorId,
      body,
      senderIp: null,
      userAgent: null,
    });
    await stampFirstResponseIfNeeded(ticketId);
    await stampLastReply(ticketId);
    const after = await findTicket(ticketId);
    if (after === undefined) {
      throw new SupportTicketNotFoundError(ticketId);
    }
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: AGENT_REPLIED_AUDIT_ACTION,
        entityType: "support_ticket",
        entityId: ticketId,
        actorId,
        after: { ticketNo: ticket.ticketNo },
      }),
    );
    log.info({ ticket_no: ticket.ticketNo }, "agent reply appended");
    return after;
  }
}
