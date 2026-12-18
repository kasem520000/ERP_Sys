import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { PlatformScope } from "../../../infra/auth/platform-scope.decorator";
import { UnauthenticatedError } from "../../identity/api/identity";
import { SandboxExpiryService } from "../application/sandbox-expiry-service";
// PHASE-065 (W-280 — T-13, D-20): the sandbox→paid conversion wizard's
// service (the platform console act over the 0060 SANDBOX plane).
import { SandboxConversionService } from "../application/sandbox-conversion-service";

/**
 * PHASE-059 (W-161 — T-09, D-09, dated 2026-12-10): THE SANDBOX
 * LIFECYCLE CONSOLE — the platform-OPERATOR read surface over the 0060
 * SANDBOX plane: every sandbox tenant with its live state (status ·
 * expiry · the quota cap · the owner contact · the template), the
 * expired flag, and the demo-data-purge evidence folded from the
 * platform audit ledger (the sweep's own record — `demoDataPurged`).
 *
 * THE 040 FENCE (D-09's letter: «the 040 provisioning surface stands
 * untouched»): the EXISTING `GET /api/v1/platform/sandbox-tenants`
 * route (the provisioning console on platform.subscriptions.manage)
 * is UNCHANGED — this board is a NEW route on the 0195-seeded
 * `platform.sandboxes` key (matrix §3.35; the 0060 law:
 * platform_admin ONLY). READS CARRY NO AUDIT ROW (the SLO precedent —
 * only state changes do; the sweep's own acts write the ledger).
 *
 * THE FEATURE GATE (the W-159 precedent verbatim): the API plane is
 * permission-gated (FeatureEntitlementsGuard returns true early on
 * @PlatformScope routes); the ENTITLEMENT key bites at the WEB plane
 * — the NAV_ITEMS row carries BOTH gates (featureKey
 * platform.ops_console + permission platform.sandboxes — matrix
 * §3.35's documented divergence).
 *
 * THE EXPIRY SEAM IS NOT HERE: the sweep is the pg-boss lane
 * (infrastructure/sandbox-expiry.job.ts — the 0112 isolate class);
 * the console never triggers it (the scheduled lane + the spec's own
 * `sweep()` lever are the acts; an operator-triggered expiry is NOT
 * a bound surface — the 040 extend path doesn't exist and the plan's
 * fence stays).
 *
 * PHASE-065 (W-280 — T-13, D-20 THE CONVERSION LAW, dated 2026-12-18):
 * THE CONVERSION WIZARD joins — the platform console's guided
 * sandbox→paid migration act (D-20's own letter: the dry-run
 * verification + the cutover through the EXISTING provisioning seam,
 * never a second provisioning path):
 * - POST /api/v1/platform/sandboxes/:id/convert/preview — THE DRY-RUN
 *   (a pure read: the eligibility verdict + the honest blocker list +
 *   the three quota checks + the entitlement diff preview + the
 *   demo-data state + the PLACEHOLDER ⚠ OQ-002 price preview);
 * - POST /api/v1/platform/sandboxes/:id/convert — THE CUTOVER (the
 *   guarded kind transition SANDBOX → STANDARD + the plan assignment
 *   through EntitlementsService.assignPlan + the platform audit row
 *   "platform.sandbox.converted").
 * Both on the SAME 0195-seeded platform.sandboxes key (the board's
 * own key — zero new permission keys; the 040 provisioning routes
 * still stand untouched on platform.subscriptions.manage).
 * ROUTE_PERMISSIONS 1,818 → 1,820 (+2 — the wizard's pair).
 */
function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const sandboxParamSchema = z.object({ id: z.string().uuid() });

const convertSchema = z.object({ planKey: z.string().min(1).max(40) });

@Controller("api/v1/platform")
export class PlatformSandboxesController {
  constructor(
    @Inject(SandboxExpiryService) private readonly sandboxes: SandboxExpiryService,
    @Inject(SandboxConversionService) private readonly conversion: SandboxConversionService,
  ) {}

  @Get("sandboxes")
  @PlatformScope()
  @RequirePermissions("platform.sandboxes")
  async list(): Promise<unknown> {
    return envelope(await this.sandboxes.listBoard());
  }

  /**
   * PHASE-065 (W-280 — T-13, D-20): THE CONVERSION DRY-RUN — the
   * wizard's verification panel (a PURE read: the eligibility verdict
   * + the blockers + the quota checks + the entitlement diff + the
   * demo-data state + the PLACEHOLDER price preview). The session
   * resolves the operator's identity for the act's own audit trail
   * (the read itself carries no audit row — the SLO precedent).
   */
  @Post("sandboxes/:id/convert/preview")
  @PlatformScope()
  @RequirePermissions("platform.sandboxes")
  @HttpCode(HttpStatus.OK)
  async convertPreview(
    @Req() request: Request,
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<unknown> {
    requireIdentity(request);
    const { id } = sandboxParamSchema.parse(params);
    const input = convertSchema.parse(body);
    return envelope(await this.conversion.dryRun(id, input.planKey));
  }

  /**
   * PHASE-065 (W-280 — T-13, D-20): THE CONVERSION CUTOVER — the act
   * (the guarded kind transition + the plan assignment through the
   * EXISTING provisioning seam + the platform audit row; refused typed
   * when the dry-run carries blockers).
   */
  @Post("sandboxes/:id/convert")
  @PlatformScope()
  @RequirePermissions("platform.sandboxes")
  @HttpCode(HttpStatus.OK)
  async convert(
    @Req() request: Request,
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = requireIdentity(request);
    const { id } = sandboxParamSchema.parse(params);
    const input = convertSchema.parse(body);
    return envelope(await this.conversion.cutover(identity.userId, id, input.planKey));
  }
}
