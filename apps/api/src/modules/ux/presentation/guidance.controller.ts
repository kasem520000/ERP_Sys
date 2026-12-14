/**
 * PHASE-062 (W-221 — T-13, D-12): THE GUIDANCE PLANE'S SELF-ROUTES —
 * the SESSION_ROUTES family (the document-drafts precedent): every
 * authenticated user reads/stamps their OWN checklist and files their
 * own problem reports (the userId from the session, NEVER the body);
 * every tenant member reads the tenant's published changelog. The
 * permission catalog gains NO key (the 0228 least-privilege floor's
 * own letter: the guidance layer rides the session plane — core UX,
 * never new permission walls).
 *
 * - GET  /api/v1/ux/onboarding/checklist — the caller's own trio state
 *   (the all-false zero state on first open, never a 404);
 * - POST /api/v1/ux/onboarding/checklist/:act — the idempotent stamp
 *   (the surface's own success moment — the wizard's journey_state
 *   precedent; the act keeps its FIRST completed_at);
 * - GET  /api/v1/ux/changelog?limit=50 — the published entries
 *   newest-first (the authoring plane rides 065's public-feed binding);
 * - POST /api/v1/ux/problem-reports — the FD-34 register's insert
 *   (screen + context snapshot; the status ladder starts OPEN).
 */
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";

import { identityOf } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { envelope } from "../../../infra/http/envelope";
import { GuidanceService } from "../application/guidance-service";

@Controller("api/v1/ux")
export class GuidanceController {
  constructor(private readonly guidance: GuidanceService) {}

  @Get("onboarding/checklist")
  @HttpCode(HttpStatus.OK)
  async readChecklist(@Req() request: Request) {
    const identity = requireIdentity(request);
    return envelope(await this.guidance.readChecklist(identity.userId));
  }

  @Post("onboarding/checklist/:act")
  @HttpCode(HttpStatus.OK)
  async stampChecklistAct(@Req() request: Request, @Param("act") act: unknown) {
    const identity = requireIdentity(request);
    return envelope(await this.guidance.stampAct(identity.userId, act));
  }

  @Get("changelog")
  @HttpCode(HttpStatus.OK)
  async readChangelog(@Query("limit") limit: unknown) {
    return envelope(await this.guidance.readChangelog(limit));
  }

  @Post("problem-reports")
  @HttpCode(HttpStatus.CREATED)
  async submitProblemReport(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input =
      typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    return envelope(
      await this.guidance.submitProblemReport({
        userId: identity.userId,
        screenRoute: input.screenRoute,
        userAgent: input.userAgent,
        context: input.context,
        description: input.description,
      }),
    );
  }
}

function requireIdentity(request: Request) {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}
