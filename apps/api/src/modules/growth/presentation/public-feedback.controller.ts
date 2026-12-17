import { createHash } from "node:crypto";
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { RateLimiter, systemClock } from "../../identity/api/identity";
import { FeedbackService } from "../application/feedback-service";

/**
 * PHASE-065 (W-279 — T-12, D-17/D-19 — dated 2026-12-18): THE PUBLIC
 * FEATURE-REQUEST BOARD — the anonymous feedback lane over the 0238
 * registers (the pricing/status/kb/support public-page patterns):
 *
 * - `GET  /api/v1/public/feature-requests?limit=50` — the board (the
 *   0247 definer projection: the visible statuses only, the vote-rank
 *   order — a HIDDEN or DECLINED row NEVER renders);
 * - `POST /api/v1/public/feature-requests` — THE SUBMIT (one OPEN row;
 *   the HONEYPOT arm — a human never sees or fills the seam; the
 *   bilingual-capped title/body; the edge-hashed submitter
 *   fingerprint);
 * - `POST /api/v1/public/feature-requests/:id/votes` — THE VOTE (the
 *   edge-hashed fingerprint — the SHA-256 of IP + UA + day, no raw PII
 *   stored; ONE vote per request per fingerprint inside the function's
 *   own transaction; the unknown/hidden/declined id the IDENTICAL
 *   no-op — A7 parity, no existence oracle).
 *
 * PUBLIC_ROUTES 36 → 39 (this controller's three rows — THE D-17 FIVE
 * COMPLETE: the changelog feed + this trio + the partner login, every
 * row disclosed in the registry with the dated note). Every input-
 * accepting route rate-limited + honeypotted (the 059 support-portal
 * precedent's own law).
 */
const BOARD_LIMITER = new RateLimiter(systemClock, 60, 60 * 1000);
const SUBMIT_LIMITER = new RateLimiter(systemClock, 5, 60 * 60 * 1000);
const VOTE_LIMITER = new RateLimiter(systemClock, 30, 60 * 60 * 1000);

function clientIp(request: Request): string {
  const forwarded = request.header("x-forwarded-for");
  if (forwarded !== undefined && forwarded !== "") {
    return forwarded.split(",")[0]!.trim();
  }
  return request.ip ?? "unknown";
}

/** THE EDGE FINGERPRINT (D-19): the SHA-256 of IP + UA + day — hashed
 * here, at the edge; no raw PII is ever stored (the vote ledger's own
 * law). A missing UA hashes the empty string (never a refusal — the
 * anonymous voter stays anonymous). */
function edgeFingerprint(request: Request): string {
  const day = new Date().toISOString().slice(0, 10);
  return createHash("sha256")
    .update(`${clientIp(request)}|${request.header("user-agent") ?? ""}|${day}`)
    .digest("hex");
}

const submitSchema = z.object({
  title: z.string().min(1).max(140),
  body: z.string().min(1).max(2000),
  category: z.string().min(1).max(30).optional(),
  /** The honeypot seam — a HUMAN never sees or fills it. */
  companyWebsite: z.string().max(0).optional().default(""),
});

const voteParamSchema = z.object({ id: z.string().uuid() });

@Controller("api/v1/public/feature-requests")
export class PublicFeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  /** The public board: the visible statuses, the vote-rank order. */
  @Get()
  @HttpCode(HttpStatus.OK)
  async board(
    @Req() request: Request,
    @Query("limit") limit: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    BOARD_LIMITER.consume(`feedback-board:${clientIp(request)}`);
    return envelope(await this.feedback.board(limit));
  }

  /** THE PUBLIC SUBMIT (one OPEN row; the honeypot + the fingerprint). */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async submit(
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    SUBMIT_LIMITER.consume(`feedback-submit:${clientIp(request)}`);
    const input = submitSchema.parse(body);
    const id = await this.feedback.submit({
      title: input.title,
      body: input.body,
      category: input.category,
      fingerprint: edgeFingerprint(request),
    });
    return envelope({ id });
  }

  /** THE PUBLIC VOTE (the fingerprint dedupe; the A7 no-oracle). */
  @Post(":id/votes")
  @HttpCode(HttpStatus.OK)
  async vote(
    @Req() request: Request,
    @Param() params: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    VOTE_LIMITER.consume(`feedback-vote:${clientIp(request)}`);
    const { id } = voteParamSchema.parse(params);
    return envelope({ voteCount: await this.feedback.vote(id, edgeFingerprint(request)) });
  }
}
