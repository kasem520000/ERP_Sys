import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Patch, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { envelope } from "../../../infra/http/envelope";
import { PlatformScope } from "../../../infra/auth/platform-scope.decorator";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { UnauthenticatedError } from "../../identity/api/identity";
import { FeedbackService } from "../application/feedback-service";

/**
 * PHASE-065 (W-279 — T-12, D-19 — dated 2026-12-18): THE FEEDBACK
 * MODERATION CONSOLE — the platform-OPERATOR plane over the 0238
 * feature_requests register (the campaigns-console pattern verbatim):
 *
 * - `GET   /api/v1/platform/feedback` — the moderation queue (every
 *   status — the HIDDEN and DECLINED rows are the operators' own view;
 *   the vote-rank order);
 * - `PATCH /api/v1/platform/feedback/:id` — THE TRANSITION ACT (the
 *   status ladder: OPEN → PLANNED/DECLINED · PLANNED → IN_PROGRESS/
 *   OPEN · IN_PROGRESS → SHIPPED · the spam hide HIDDEN from any
 *   visible row — the terminal). Every act audited on the platform
 *   ledger (platform.feedback.transitioned).
 *
 * Both routes on the 0239-seeded growth.feedback.moderate key (matrix
 * §3.41: platform_admin template ONLY, never tenant-assignable) +
 * @PlatformScope. ROUTE_PERMISSIONS 1,815 → 1,818 (+3: this console's
 * family). The web face rides the platform feedback console at
 * /platform/feedback (the platform.feedback nav row — the D-12 budget's
 * fifth landing).
 */
const transitionSchema = z.object({
  status: z.enum(["OPEN", "PLANNED", "IN_PROGRESS", "SHIPPED", "DECLINED", "HIDDEN"]),
});

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

@Controller("api/v1/platform/feedback")
@PlatformScope()
export class FeedbackConsoleController {
  constructor(@Inject(FeedbackService) private readonly feedback: FeedbackService) {}

  /** The moderation queue: every status, the vote-rank order. */
  @Get()
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("growth.feedback.moderate")
  async queue(): Promise<{ data: unknown; meta: { requestId: string } }> {
    return envelope(await this.feedback.queue());
  }

  /** THE TRANSITION ACT — the ladder + the spam hide. */
  @Patch(":id")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("growth.feedback.moderate")
  async transition(
    @Req() request: Request,
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const { id } = z.object({ id: z.string().uuid() }).parse(params);
    const { status } = transitionSchema.parse(body);
    return envelope(await this.feedback.transition(identity.userId, id, status));
  }
}
