import { Controller, Get, HttpCode, HttpStatus, Req } from "@nestjs/common";
import type { Request } from "express";

import { envelope } from "../../../infra/http/envelope";
import { identityOf } from "../../../infra/context/session-context";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { UnauthenticatedError } from "../../identity/api/identity";
import { TipsService } from "../application/tips-service";

/**
 * PHASE-065 (W-276 — T-09, D-16, dated 2026-12-18): THE TIPS SURFACE —
 * the tenant's own contextual one-liner read for the dashboard's tips
 * strip:
 *
 * - GET /api/v1/growth/tips — the FROZEN TIPS REGISTRY's evaluation
 *   over the CALLER'S OWN tenant signals (the active tenant of the
 *   session, never a body member — the notifications self-plane
 *   pattern). SESSION route (SESSION_ROUTES' own self-surface: every
 *   authenticated tenant member reads their own tenant's one-liners;
 *   NO permission key — the growth.tips FEATURE FLAG gates the family
 *   instead, the all-plans flag the 0239 seed carries).
 *
 * The response carries the triggered tips only (the registry's fixed
 * order, the bilingual one-liner rendered per the caller's locale at
 * the WEB side — the API returns both sides verbatim, the frozen
 * registry's own shape); an untriggered registry renders NOTHING (a
 * healthy quiet tenant sees an empty array, never a fabricated tip).
 * ADVISORY ONLY: a tip is guidance, never a gate.
 */
@Controller("api/v1/growth")
export class TipsController {
  constructor(private readonly tips: TipsService) {}

  @Get("tips")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("growth.tips")
  async read(@Req() request: Request) {
    const identity = identityOf(request);
    if (identity === undefined || identity.activeTenantId === null) {
      throw new UnauthenticatedError();
    }
    return envelope(
      await this.tips.tipsForTenant(identity.activeTenantId),
    );
  }
}
