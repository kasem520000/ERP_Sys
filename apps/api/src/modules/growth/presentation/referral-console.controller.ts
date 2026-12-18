import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { envelope } from "../../../infra/http/envelope";
import { PlatformScope } from "../../../infra/auth/platform-scope.decorator";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { UnauthenticatedError } from "../../identity/api/identity";
import { ReferralConsoleService } from "../application/referral-console-service";

/**
 * PHASE-065 (W-281 — T-14, dated 2026-12-18): THE REFERRALS CONSOLE —
 * the W-269 referral engine's own deferred console wave (the
 * referral-service header's own letter «the console routes ride their
 * own console waves»), the platform-OPERATOR plane over the tenant-
 * scoped 0236 referral registers (the feedback-console pattern
 * verbatim):
 *
 * - `GET  /api/v1/platform/growth/referrals?limit=` — THE REGISTER READ
 *   (D-04: every code row across the fleet with the referrer tenant's
 *   own credit SUM — the D-07 fold — through the 0248 SECURITY DEFINER
 *   projection erp.platform_referral_register; the created_at DESC
 *   order with the id tiebreak; the limit law 1..100 whole with the
 *   50 default — typed at the service, clamped in-function as the
 *   second belt);
 * - `POST /api/v1/platform/growth/referrals` — THE GENERATE ACT (the
 *   pass-through to the W-269 service's own generateCode — its
 *   platform UoW + the target tenant's withTenantOnTx lane, RLS admits
 *   the insert by construction, NO definer write [the D-04
 *   per-tenant-act reading, disclosed at the 0248 slot]; the console's
 *   typed floors — the label cap + the tenant shape + the honest
 *   tenant not-found; every act audited on the platform ledger
 *   platform.referrals.generated).
 *
 * Both routes on the 0239-seeded growth.referrals.manage key (matrix
 * §3.41: platform_admin template ONLY, never tenant-assignable) +
 * @PlatformScope (the console plane's GUC) + ZERO new permission keys
 * (the drift 483 unchanged — the key was seeded at W-268, verified at
 * this wave's gate). The register read carries no audit row (the SLO
 * precedent — reads never audit); the generate act's audit row is the
 * act's evidence. ROUTE_PERMISSIONS 1,820 → 1,822 (+2 — this
 * console's family).
 */
const generateSchema = z.object({
  /** The referrer tenant the console act targets (the platform plane's
   * own input — never derivable from the anonymous surface). */
  tenantId: z.string().uuid(),
  label: z.string().max(120).nullable().optional(),
  /** NULL = unlimited redemptions; a whole number >= 1 (the W-269
   * act's own typed floor holds the real validation — this is the
   * loose wire shape). */
  maxRedemptions: z.number().int().min(1).nullable().optional(),
});

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

@Controller("api/v1/platform/growth")
@PlatformScope()
export class ReferralConsoleController {
  constructor(
    @Inject(ReferralConsoleService)
    private readonly referralConsole: ReferralConsoleService,
  ) {}

  /**
   * THE REGISTER READ — the cross-tenant board (the 0248 definer
   * projection: the code rows + the referrers' credit sums).
   */
  @Get("referrals")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("growth.referrals.manage")
  async register(
    @Query("limit") limit: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    return envelope(await this.referralConsole.register(limit));
  }

  /**
   * THE GENERATE ACT — one cryptographically random code (the
   * unambiguous alphabet inside the ^[A-Z0-9]{6,24}$ floor) for the
   * target referrer tenant; audited on the platform ledger.
   */
  @Post("referrals")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("growth.referrals.manage")
  async generate(
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const input = generateSchema.parse(body);
    return envelope(
      await this.referralConsole.generate(identity.userId, {
        tenantId: input.tenantId,
        label: input.label,
        maxRedemptions: input.maxRedemptions,
      }),
    );
  }
}
