import { Body, Controller, Get, HttpCode, HttpStatus, Put, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { UnauthenticatedError } from "../../identity/api/identity";
import { TelemetryService } from "../application/telemetry-service";

/**
 * PHASE-065 (W-272 — T-05, D-11) — THE TENANT TELEMETRY SETTINGS: the
 * tenant's OWN opt-out floor, the owner-surface pair over growth_settings:
 *
 * - GET /api/v1/tenancy/telemetry — the opt-out state + the bilingual
 *   description of EXACTLY what is collected (the closed event-key
 *   vocabulary + the five dimension columns + the "no payload column
 *   ever" structural statement + the 15-minute throttle window — the
 *   trust-center mirror; W-277's public page renders the same content).
 * - PUT /api/v1/tenancy/telemetry/opt-out — {optOut: boolean}: the
 *   tenant's own floor act (ONE upserted row per tenant; an opted-out
 *   tenant produces ZERO usage_events rows — the emit path drops before
 *   the write, and this process's flip is immediate through the
 *   process-wide cache invalidation; every write AUDITED through the
 *   existing trail — the ai-settings standing law).
 *
 * THE BINDINGS (disclosed): the EXISTING owner key
 * `tenancy.settings.manage` — the tenancy settings controller's own key
 * (the tenant's telemetry floor is the settings plane's member surface;
 * ZERO new permission keys, the 0239 drift 483 unchanged) + NO feature
 * flag (the ai.settings precedent: the settings are the owner's control
 * plane, never a feature surface — the entitlement flags gate the
 * FEATURE consumers at their waves).
 */
function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const setOptOutSchema = z.object({ optOut: z.boolean() }).strict();

@Controller("api/v1/tenancy/telemetry")
export class TelemetrySettingsController {
  constructor(private readonly telemetry: TelemetryService) {}

  /** The opt-out state + EXACTLY what is collected (nothing else). */
  @Get()
  @RequirePermissions("tenancy.settings.manage")
  async settings(): Promise<unknown> {
    return envelope(await this.telemetry.settings());
  }

  /** The tenant's own floor act. */
  @Put("opt-out")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("tenancy.settings.manage")
  async setOptOut(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = requireTenantIdentity(request);
    const input = setOptOutSchema.parse(body);
    return envelope(
      await this.telemetry.setOptOut({
        tenantId: identity.activeTenantId,
        optOut: input.optOut,
        actor: identity.userId,
      }),
    );
  }
}
