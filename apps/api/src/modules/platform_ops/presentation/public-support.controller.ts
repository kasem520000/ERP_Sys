import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { RateLimiter, systemClock } from "../../identity/api/identity";
import { SupportService } from "../application/support-service";
import { signSupportChallenge, supportChallengeSecret } from "../domain/support-challenge";

/**
 * PHASE-059 (W-163 — T-11, CR-29/PL-20, D-11/D-01 — the acceptance #5's
 * support arm; dated 2026-12-10): THE PUBLIC SUPPORT PORTAL — the
 * anonymous requester's surface (the pricing-page pattern: public,
 * bilingual, NO session; NO third-party JS on the public plane — the
 * in-house challenge IS the anti-bot floor, disclosed):
 *
 * - `GET /api/v1/public/support/challenge` — the fresh signed-timestamp
 *   token (HMAC-SHA256, the 10-minute window — the submission must
 *   present it; the honeypot + the per-IP limiter are the other arms).
 * - `POST /api/v1/public/support/tickets` — THE SUBMISSION: one ticket
 *   + the opening message + the SHOW-ONCE thread token (returned here
 *   and never again — the requester saves the link or loses the thread).
 * - `GET /api/v1/public/support/tickets/:token` — the thread view (the
 *   0199 definer projections; unknown/malformed/SPAM render the
 *   IDENTICAL 404 — A7 parity, the moderation floor never disclosed).
 * - `POST /api/v1/public/support/tickets/:token/messages` — the
 *   requester's append-only reply (the token IS the credential).
 *
 * PUBLIC_ROUTES 23 → 26 (this controller's three rows; the KB's four
 * join in the same increment — 23 → 30, the registry-declared surface).
 */
const CHALLENGE_LIMITER = new RateLimiter(systemClock, 30, 60 * 1000);
const SUBMIT_LIMITER = new RateLimiter(systemClock, 5, 60 * 60 * 1000);
const THREAD_LIMITER = new RateLimiter(systemClock, 60, 60 * 1000);
const REPLY_LIMITER = new RateLimiter(systemClock, 10, 60 * 60 * 1000);

function clientIp(request: Request): string {
  const forwarded = request.header("x-forwarded-for");
  if (forwarded !== undefined && forwarded !== "") {
    return forwarded.split(",")[0]!.trim();
  }
  return request.ip ?? "unknown";
}

const submissionSchema = z.object({
  requesterEmail: z.string().email().max(200),
  requesterName: z.string().min(1).max(120),
  category: z.enum(["BILLING", "TECHNICAL", "ACCOUNT", "FEATURE_REQUEST", "DATA", "OTHER"]),
  subject: z.string().min(3).max(200),
  message: z.string().min(1).max(10000),
  locale: z.enum(["ar", "en"]).default("ar"),
  challengeToken: z.string().min(1).max(100),
  /** The honeypot seam — a HUMAN never sees or fills it. */
  companyWebsite: z.string().max(0).optional().default(""),
});

const replySchema = z.object({ body: z.string().min(1).max(10000) });

const tokenParamSchema = z.object({ token: z.string().regex(/^[0-9a-f]{64}$/) });

@Controller("api/v1/public/support")
export class PublicSupportController {
  constructor(private readonly support: SupportService) {}

  /** The fresh signed-timestamp challenge (arm 1 of the in-house anti-bot). */
  @Get("challenge")
  @HttpCode(HttpStatus.OK)
  async challenge(@Req() request: Request): Promise<{ data: unknown; meta: { requestId: string } }> {
    CHALLENGE_LIMITER.consume(`support-challenge:${clientIp(request)}`);
    return envelope({ token: signSupportChallenge((Date.now() / 1000) | 0, supportChallengeSecret()) });
  }

  /** THE SUBMISSION — the challenge + the honeypot + the limiter + the show-once token. */
  @Post("tickets")
  @HttpCode(HttpStatus.CREATED)
  async submit(@Req() request: Request, @Body() body: unknown): Promise<{ data: unknown; meta: { requestId: string } }> {
    SUBMIT_LIMITER.consume(`support-submit:${clientIp(request)}`);
    const input = submissionSchema.parse(body);
    const result = await this.support.submitTicket({
      requesterEmail: input.requesterEmail,
      requesterName: input.requesterName,
      category: input.category,
      subject: input.subject,
      message: input.message,
      locale: input.locale,
      challengeToken: input.challengeToken,
      honeypot: input.companyWebsite,
      submittedIp: clientIp(request),
    });
    return envelope(result);
  }

  /** The thread view (the 0199 projections — the A7 floor at the definer). */
  @Get("tickets/:token")
  @HttpCode(HttpStatus.OK)
  async thread(@Req() request: Request, @Param() params: unknown): Promise<{ data: unknown; meta: { requestId: string } }> {
    THREAD_LIMITER.consume(`support-thread:${clientIp(request)}`);
    const { token } = tokenParamSchema.parse(params);
    return envelope(await this.support.publicThread(token));
  }

  /** The requester's append-only reply (the token IS the credential). */
  @Post("tickets/:token/messages")
  @HttpCode(HttpStatus.OK)
  async reply(
    @Req() request: Request,
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    REPLY_LIMITER.consume(`support-reply:${clientIp(request)}`);
    const { token } = tokenParamSchema.parse(params);
    const input = replySchema.parse(body);
    await this.support.requesterReply(token, input.body, clientIp(request));
    return envelope({ ok: true });
  }
}
