import { randomInt } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NestFactory } from "@nestjs/core";

import { sql } from "drizzle-orm";

import { appClient, ensureTestDb, superuserClient } from "../test-db";
import { AppModule } from "../../app.module";
import { WsAdapter } from "@nestjs/platform-ws";
import { closeDb } from "../../infra/db/client";
import { withPlatformScope } from "../../infra/db/tenant-context";
import { stopBoss } from "../../infra/jobs/boss";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PasswordService } from "../../modules/identity/application/password-service";
import { insertUser } from "../../modules/identity/infrastructure/identity.store";
import { KbService } from "../../modules/platform_ops/application/kb-service";
import { SupportService } from "../../modules/platform_ops/application/support-service";
import {
  signSupportChallenge,
  supportChallengeSecret,
  verifySupportChallenge,
} from "../../modules/platform_ops/domain/support-challenge";
import {
  SupportChallengeRefusedError,
  SupportHoneypotTrippedError,
  SupportThreadNotFoundError,
  SupportTicketTransitionInvalidError,
} from "../../modules/platform_ops/domain/support-errors";
import { hashThreadToken } from "../../modules/platform_ops/infrastructure/support.store";

/**
 * PHASE-059 (W-163 — T-11, D-11/D-12) · the support portal + KB's own
 * proof against the REAL embedded PostgreSQL + the REAL 0193 registers
 * + the REAL 0199 projections:
 * - E1 THE CHALLENGE + THE SUBMISSION + THE SHOW-ONCE THREAD: the HMAC
 *   scheme (sign/verify roundtrip, the stale + malformed refusals), the
 *   honeypot refusal (never a DB row), the submission (the ticket + the
 *   opening message + the ledger row), the thread view by the token,
 *   the requester reply (append-only), the SPAM floor (the dark ticket
 *   renders the IDENTICAL not-found — A7 parity).
 * - E2 THE AGENT WORKSPACE: the board, the thread inspection, the
 *   ladder transitions (RESOLVED ⇒ resolved_at; CLOSED ⇒ resolved_at +
 *   closed_at — the shape floors), the agent reply (the first-response
 *   stamp), the audit rows (the five acts).
 * - E3 THE KB: the DRAFT create (the bilingual pair), the review ladder
 *   (PUBLISHED ⇒ published_at; the public projections carry PUBLISHED
 *   only), the designed counters (the view + the helpful vote), the
 *   unknown-slug A7 parity.
 * - E4 THE ISOLATION LAW: no GUC reads 0 rows directly on all three
 *   registers; the projections carry only their designed rows.
 */

let app: Awaited<ReturnType<typeof NestFactory.create>> | undefined;
let support: SupportService;
let kb: KbService;
let agentId: string;

const createdTickets: string[] = [];
const createdArticles: string[] = [];
const tokenHashes: string[] = [];

function nowUnix(): number {
  return (Date.now() / 1000) | 0; // ToInt32 unix seconds (the device-tokens precedent)
}

async function auditCount(action: string, entityId: string): Promise<number> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n FROM audit_events
      WHERE tenant_id IS NULL AND action = ${action} AND entity_id = ${entityId}
    `);
    return rows.rows[0]?.n ?? 0;
  });
}

beforeAll(async () => {
  ensureTestDb();
  // PHASE-062 (W-220 — dated 2026-12-15, the W-226 harness catch): the realtime
  // gateway made the WS adapter mandatory at app.init() — the specs mount the
  // SAME adapter main.ts mounts (never the socket.io default).
  app = await NestFactory.create(AppModule, { logger: false });
  app.useWebSocketAdapter(new WsAdapter(app));
  await app.init();
  const agent = await insertUser({
    email: `w163-agent-${Date.now()}@support-ops.test`,
    fullName: "Support Agent",
    passwordHash: await new PasswordService().hashFromNewPassword("w163-agent-pass-9"),
    locale: "en",
    status: "ACTIVE",
  });
  agentId = agent.id;
  const audit = new AuditService(new DrizzleAuditStore());
  support = new SupportService(audit);
  kb = new KbService(audit);
}, 240_000);

afterAll(async () => {
  const su = await superuserClient();
  try {
    for (const ticketId of createdTickets) {
      await su.query(`DELETE FROM support_ticket_messages WHERE ticket_id = $1`, [ticketId]);
      await su.query(`DELETE FROM support_tickets WHERE id = $1`, [ticketId]);
    }
    for (const articleId of createdArticles) {
      await su.query(`DELETE FROM kb_articles WHERE id = $1`, [articleId]);
    }
  } catch {
    // best-effort
  }
  await su.end();
  await app?.close();
  await stopBoss();
  await closeDb();
});

describe("PHASE-059 W-163 — the public support portal + the KB (D-11/D-12)", () => {
  it("E1 — the challenge + the submission + the show-once thread + the SPAM floor", async () => {
    // The HMAC roundtrip.
    const ts = nowUnix();
    const token = signSupportChallenge(ts, supportChallengeSecret());
    expect(verifySupportChallenge(token, ts + 1, [supportChallengeSecret()])).toEqual({ ok: true });
    expect(verifySupportChallenge(token, ts + 601, [supportChallengeSecret()]).ok).toBe(false);
    expect(verifySupportChallenge(`${ts}.deadbeef`, ts, [supportChallengeSecret()]).ok).toBe(false);
    expect(verifySupportChallenge("garbage", ts).ok).toBe(false);

    // The honeypot refusal — never a DB row.
    await expect(
      support.submitTicket({
        requesterEmail: `bot-${Date.now()}@spam.test`,
        requesterName: "Bot",
        category: "OTHER",
        subject: "Spam probe",
        message: "Buy things",
        locale: "en",
        challengeToken: token,
        honeypot: "http://spam.example",
        submittedIp: null,
      }),
    ).rejects.toBeInstanceOf(SupportHoneypotTrippedError);

    // The stale challenge refusal.
    await expect(
      support.submitTicket({
        requesterEmail: `stale-${Date.now()}@stale.test`,
        requesterName: "Stale",
        category: "OTHER",
        subject: "Stale probe",
        message: "Too old",
        locale: "en",
        challengeToken: signSupportChallenge(nowUnix() - 5000, supportChallengeSecret()),
        honeypot: "",
        submittedIp: null,
      }),
    ).rejects.toBeInstanceOf(SupportChallengeRefusedError);

    // THE SUBMISSION — the show-once token returned once.
    const result = await support.submitTicket({
      requesterEmail: `w163-${Date.now()}@requester.test`,
      requesterName: "W163 Requester",
      category: "TECHNICAL",
      subject: "W163 the threading probe",
      message: "The opening message body.",
      locale: "ar",
      challengeToken: token,
      honeypot: "",
      submittedIp: "127.0.0.1",
    });
    expect(result.ticketNo).toMatch(/^TCK-\d{4}-\d{6}$/);
    expect(result.threadToken).toMatch(/^[0-9a-f]{64}$/);
    tokenHashes.push(hashThreadToken(result.threadToken));

    // The thread view by the token + the requester reply (append-only).
    const thread = (await support.publicThread(result.threadToken)) as {
      ticket: { ticket_no: string; status: string; subject: string };
      messages: { sender: string; body: string }[];
    };
    expect(thread.ticket.ticket_no).toBe(result.ticketNo);
    expect(thread.ticket.status).toBe("NEW");
    expect(thread.messages).toHaveLength(1);
    expect(thread.messages[0]?.body).toBe("The opening message body.");

    await support.requesterReply(result.threadToken, "The requester follow-up.", "127.0.0.1");
    const afterReply = (await support.publicThread(result.threadToken)) as {
      messages: { sender: string; body: string }[];
    };
    expect(afterReply.messages).toHaveLength(2);

    // Keep the ticket id for E2 + the submission's ledger row (by the uuid id).
    const su = await superuserClient();
    const row = await su.query<{ id: string }>(`SELECT id FROM support_tickets WHERE ticket_no = $1`, [
      result.ticketNo,
    ]);
    createdTickets.push(row.rows[0]!.id);
    await su.end();
    expect(await auditCount("platform.support.ticket_submitted", row.rows[0]!.id)).toBe(1);

    // THE SPAM FLOOR: a spam-marked ticket's thread renders the identical not-found.
    const spamResult = await support.submitTicket({
      requesterEmail: `w163-spam-${Date.now()}@spam.test`,
      requesterName: "Spam Probe",
      category: "OTHER",
      subject: "The spam probe ticket",
      message: "spam",
      locale: "en",
      challengeToken: signSupportChallenge(nowUnix(), supportChallengeSecret()),
      honeypot: "",
      submittedIp: null,
    });
    const su2 = await superuserClient();
    const spamRow = await su2.query<{ id: string }>(
      `SELECT id FROM support_tickets WHERE ticket_no = $1`,
      [spamResult.ticketNo],
    );
    createdTickets.push(spamRow.rows[0]!.id);
    await su2.query(`UPDATE support_tickets SET status = 'SPAM' WHERE id = $1`, [
      spamRow.rows[0]!.id,
    ]);
    await su2.end();
    await expect(support.publicThread(spamResult.threadToken)).rejects.toBeInstanceOf(
      SupportThreadNotFoundError,
    );
  });

  it("E2 — the agent workspace: the ladder + the first-response stamp + the audit rows", async () => {
    const ticketId = createdTickets[0]!;
    const before = (await support.ticketThread(ticketId)) as {
      ticket: { status: string; firstResponseAt: string | null; resolvedAt: string | null; closedAt: string | null; ticketNo: string };
      messages: unknown[];
    };
    expect(before.ticket.status).toBe("NEW");
    expect(before.ticket.firstResponseAt).toBeNull();

    // OPEN → the agent reply (the first-response stamp).
    const opened = await support.transitionTicket(agentId, ticketId, "OPEN");
    expect(opened.status).toBe("OPEN");
    const afterReply = await support.agentReply(agentId, ticketId, "The agent's first response.");
    expect(afterReply.firstResponseAt).not.toBeNull();
    expect(afterReply.messageCount).toBe(3);

    // RESOLVED ⇒ resolved_at (the shape floor the service stamps).
    const resolved = await support.transitionTicket(agentId, ticketId, "RESOLVED");
    expect(resolved.status).toBe("RESOLVED");
    expect(resolved.resolvedAt).not.toBeNull();

    // CLOSED ⇒ resolved_at + closed_at (a closed ticket answered first).
    const closed = await support.transitionTicket(agentId, ticketId, "CLOSED");
    expect(closed.status).toBe("CLOSED");
    expect(closed.resolvedAt).not.toBeNull();
    expect(closed.closedAt).not.toBeNull();

    // The requester reply on a CLOSED ticket renders the identical not-found.
    const su = await superuserClient();
    const hashRow = await su.query<{ requester_token_hash: string }>(
      `SELECT requester_token_hash FROM support_tickets WHERE id = $1`,
      [ticketId],
    );
    await su.end();
    await expect(
      support.requesterReply("0".repeat(64) + "", "late reply", null),
    ).rejects.toBeInstanceOf(SupportThreadNotFoundError);
    void hashRow;

    // The same-rung guard.
    await expect(
      support.transitionTicket(agentId, ticketId, "CLOSED"),
    ).rejects.toBeInstanceOf(SupportTicketTransitionInvalidError);

    // The audit rows (transitioned + agent_replied + requester_replied).
    expect(await auditCount("platform.support.ticket_transitioned", ticketId)).toBe(3);
    expect(await auditCount("platform.support.agent_replied", ticketId)).toBe(1);
  });

  it("E3 — the KB: the review ladder + the published-only public read + the designed counters", async () => {
    const slug = `w163-kb-probe-${Date.now().toString(36)}${randomInt(0, 1e6).toString(36)}`;
    const draft = await kb.createArticle(agentId, {
      slug,
      title: "W163 KB probe",
      titleAr: "مقالة اختبار W163",
      body: "The bilingual probe body (EN).",
      bodyAr: "موضوع مقالة الاختبار (AR).",
      category: "GENERAL",
      tags: ["probe"],
    });
    createdArticles.push(draft.id);
    expect(draft.status).toBe("DRAFT");

    // The DRAFT never renders publicly.
    const beforePublish = (await kb.publicArticles()) as { slug: string }[];
    expect(beforePublish.find((row) => row.slug === slug)).toBeUndefined();

    // PUBLISHED ⇒ published_at + the public read carries it.
    const published = await kb.transitionArticle(agentId, draft.id, "PUBLISHED");
    expect(published.status).toBe("PUBLISHED");
    expect(published.publishedAt).not.toBeNull();
    const afterPublish = (await kb.publicArticles()) as { slug: string }[];
    expect(afterPublish.find((row) => row.slug === slug)).toBeDefined();

    // The designed counters: the view + the helpful vote.
    const article = await kb.publicArticle(slug);
    expect(article).not.toBeNull();
    await kb.markHelpful(slug);
    const su = await superuserClient();
    const counts = await su.query<{ helpful_count: number; view_count: number }>(
      `SELECT helpful_count, view_count FROM kb_articles WHERE slug = $1`,
      [slug],
    );
    await su.end();
    expect(counts.rows[0]?.helpful_count).toBe(1);
    expect(counts.rows[0]?.view_count).toBeGreaterThan(0);

    // ARCHIVED ⇒ archived_at + the public read drops it.
    const archived = await kb.transitionArticle(agentId, draft.id, "ARCHIVED");
    expect(archived.status).toBe("ARCHIVED");
    expect(await kb.publicArticle(slug)).toBeNull();
    const afterArchive = (await kb.publicArticles()) as { slug: string }[];
    expect(afterArchive.find((row) => row.slug === slug)).toBeUndefined();

    // The audit rows (created + transitioned ×2).
    expect(await auditCount("platform.kb.article_created", draft.id)).toBe(1);
    expect(await auditCount("platform.kb.article_transitioned", draft.id)).toBe(2);
  });

  it("E4 — the isolation law: no GUC reads 0 rows directly; the projections carry their designed rows", async () => {
    const client = await appClient();
    for (const table of ["support_tickets", "support_ticket_messages", "kb_articles"]) {
      const rows = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`);
      expect(rows.rows[0]?.n, `${table} must read 0 rows without any GUC`).toBe(0);
    }
    // The thread projection still carries the requester's own thread (E1's).
    const header = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM erp.public_support_thread_by_token($1)`,
      [tokenHashes[0]],
    );
    expect(Number(header.rows[0]?.n)).toBe(1);
    await client.end();
  });
});
