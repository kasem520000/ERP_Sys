import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { PlatformScope } from "../../../infra/auth/platform-scope.decorator";
import { UnauthenticatedError } from "../../identity/api/identity";
import { KbService } from "../application/kb-service";
import { SupportService } from "../application/support-service";

/**
 * PHASE-059 (W-163 — T-11, CR-29/PL-20, D-11/D-12, dated 2026-12-10):
 * THE SUPPORT + KB CONSOLES — the platform-OPERATOR surfaces over the
 * 0193 trust registers: the agent workspace (the tickets board + the
 * thread inspection + the assignment + the status ladder + the agent
 * reply — the acceptance #5's threading arm) and the KB authoring/
 * moderation console (the board + the DRAFT create + the review ladder).
 *
 * Every route on the 0195-seeded `platform.support` / `platform.kb` keys
 * (matrix §3.35; the 0060 law: platform_admin ONLY). ROUTE_PERMISSIONS
 * 1,589 → 1,597 (the eight session-plane rows; zero new keys this
 * wave). Reads carry no audit row (the SLO precedent); every act does
 * (the platform ledger — `platform.support.*` / `platform.kb.*`, the
 * jobs-console law verbatim).
 *
 * THE FEATURE GATE (the W-159 precedent's documented divergence): the
 * API plane is permission-gated; the ENTITLEMENT key bites at the WEB
 * plane — the NAV_ITEMS rows carry BOTH gates (featureKey
 * platform.ops_console + the platform.* permission).
 */

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const ticketParamSchema = z.object({ id: z.string().uuid() });
const articleParamSchema = z.object({ id: z.string().uuid() });

const transitionSchema = z.object({
  status: z.enum(["NEW", "OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED", "SPAM"]),
});

const assignSchema = z.object({ assigneeId: z.string().uuid().nullable() });

const replySchema = z.object({ body: z.string().min(1).max(10000) });

const createArticleSchema = z.object({
  slug: z.string().min(2).max(120),
  title: z.string().min(3).max(200),
  titleAr: z.string().min(3).max(200),
  body: z.string().min(10).max(100000),
  bodyAr: z.string().min(10).max(100000),
  category: z.string().min(1).max(40).default("GENERAL"),
  tags: z.array(z.string().min(1).max(40)).max(20).default([]),
});

const articleTransitionSchema = z.object({
  status: z.enum(["PUBLISHED", "ARCHIVED"]),
});

@Controller("api/v1/platform")
@PlatformScope()
export class PlatformSupportConsoleController {
  constructor(
    @Inject(SupportService) private readonly support: SupportService,
    @Inject(KbService) private readonly kb: KbService,
  ) {}

  // -- The agent workspace (platform.support) -----------------------------

  /** The tickets board: every ticket, the urgent-first honest order. */
  @Get("support/tickets")
  @RequirePermissions("platform.support")
  async tickets(): Promise<{ data: unknown; meta: { requestId: string } }> {
    return envelope(await this.support.listTickets());
  }

  /** The thread inspection: the header + the full append-only message ledger. */
  @Get("support/tickets/:id")
  @RequirePermissions("platform.support")
  async ticketThread(@Param() params: unknown): Promise<{ data: unknown; meta: { requestId: string } }> {
    const { id } = ticketParamSchema.parse(params);
    return envelope(await this.support.ticketThread(id));
  }

  /** THE TRANSITION ACT — the status ladder (the shape floors the service stamps). */
  @Patch("support/tickets/:id")
  @RequirePermissions("platform.support")
  async transition(
    @Req() request: Request,
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const { id } = ticketParamSchema.parse(params);
    const { status } = transitionSchema.parse(body);
    return envelope(await this.support.transitionTicket(identity.userId, id, status));
  }

  /** THE ASSIGNMENT ACT — the operator's own stamp. */
  @Post("support/tickets/:id/assign")
  @RequirePermissions("platform.support")
  async assign(
    @Req() request: Request,
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const { id } = ticketParamSchema.parse(params);
    const { assigneeId } = assignSchema.parse(body);
    return envelope(await this.support.assign(identity.userId, id, assigneeId));
  }

  /** THE AGENT REPLY — the threading arm (the first-response SLA stamp). */
  @Post("support/tickets/:id/messages")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("platform.support")
  async reply(
    @Req() request: Request,
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const { id } = ticketParamSchema.parse(params);
    const { body: message } = replySchema.parse(body);
    return envelope(await this.support.agentReply(identity.userId, id, message));
  }

  // -- The KB authoring console (platform.kb) -------------------------------

  /** The authoring board: every article, every state. */
  @Get("kb/articles")
  @RequirePermissions("platform.kb")
  async kbArticles(): Promise<{ data: unknown; meta: { requestId: string } }> {
    return envelope(await this.kb.listArticles());
  }

  /** THE CREATE ACT — one DRAFT (the bilingual pair by construction). */
  @Post("kb/articles")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("platform.kb")
  async createArticle(
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const input = createArticleSchema.parse(body);
    return envelope(
      await this.kb.createArticle(identity.userId, {
        slug: input.slug,
        title: input.title,
        titleAr: input.titleAr,
        body: input.body,
        bodyAr: input.bodyAr,
        category: input.category,
        tags: input.tags,
      }),
    );
  }

  /** THE REVIEW-LADDER ACT — DRAFT → PUBLISHED | ARCHIVED (the stamps). */
  @Patch("kb/articles/:id")
  @RequirePermissions("platform.kb")
  async transitionArticle(
    @Req() request: Request,
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const { id } = articleParamSchema.parse(params);
    const { status } = articleTransitionSchema.parse(body);
    return envelope(await this.kb.transitionArticle(identity.userId, id, status));
  }
}
