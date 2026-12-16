/**
 * PHASE-064 (W-252 — T-04): THE COPILOT CHAT ROUTE — the family's FIRST
 * FEATURE surface (the settings pair was the owner's control plane at
 * W-250; this is the working plane the accountants ask their questions
 * at):
 *
 * - POST /api/v1/ai/copilot/ask — one question in, one tool-backed
 *   answer out (the answer + the source links + the disposition), the
 *   typed AI refusals surfaced through the error filter's AI family
 *   (AI_NOT_OPTED_IN · AI_COST_CAP_EXCEEDED · AI_PROVIDER_UNAVAILABLE).
 *
 * THE TRIPLE GATE (INV-045's three floors standing together): the
 * feature flag `ai.copilot` (the entitlement — an unflagged tenant gets
 * the typed feature refusal at the guard) + the permission
 * `ai.copilot.use` (the surface key) + the opt-in/cap pre-call gate
 * inside the service (the typed refusals). The DUAL-SCOPING LAW rides
 * the service's tool loop: every tool call re-checks the acting user's
 * OWN data permissions — the surface key alone never unlocks a customer
 * statement.
 */
import { Body, Controller, HttpCode, HttpStatus, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { CopilotService } from "../application/copilot-service";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const askSchema = z.object({
  question: z.string().min(2).max(2000),
  locale: z.enum(["ar", "en"]).optional(),
});

@Controller("api/v1/ai")
export class CopilotController {
  constructor(private readonly copilot: CopilotService) {}

  @Post("copilot/ask")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("ai.copilot")
  @RequirePermissions("ai.copilot.use")
  async ask(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = askSchema.parse(body);
    return envelope(
      await this.copilot.ask({
        actorId: identity.userId,
        // The acting user's OWN permission set — the dual-scoping law's
        // answer-path input (an absent guard resolution degrades to the
        // EMPTY set: every tool call then refuses honestly).
        identity: {
          permissions: identity.permissions ?? new Set<string>(),
          locale: input.locale ?? "ar",
        },
        question: input.question,
      }),
    );
  }
}
