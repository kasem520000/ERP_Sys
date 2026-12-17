import { Body, Controller, Get, HttpCode, HttpStatus, Put, Query, Req } from "@nestjs/common";
import type { Request } from "express";

import { identityOf } from "../../../infra/context/session-context";
import { getDb } from "../../../infra/db/client";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { envelope } from "../../../infra/http/envelope";
import {
  resolvePublicSummary,
  TenantBrandingService,
} from "../application/tenant-branding-service";
import { readPublicBrandingMaterialsByName } from "../infrastructure/tenant-branding.store";

/**
 * PHASE-062 (W-211 — T-03, D-04): the white-label branding plane —
 * TB-03, the audit's «biggest wasted revenue opportunity».
 *
 * - GET /api/v1/ux/branding — the session-authenticated read (the
 *   studio's empty state + the chrome accent's read); every tenant
 *   member may READ (the chrome application needs it), the WRITE is
 *   the owner's own key.
 * - PUT /api/v1/ux/branding — platform.branding.manage + the
 *   plan-gated flag platform.theming.branding (CR-36 f: a non-entitled
 *   tenant cannot enable it — the flag check is fail-closed at the
 *   decorator).
 * - GET /api/v1/ux/branding/public?tenant=<name> — PUBLIC (the login
 *   screen's pre-auth read; public-safe fields ONLY: the logo
 *   reference, the two accents, the tagline — never secrets; the
 *   branded login link carries the tenant's own name).
 *
 * PHASE-065 (W-271 — T-04, D-10): the public read rides the 0242
 * definer projection erp.public_branding_by_name (the pre-auth
 * resolution — the D-17 public-surfaces law) + the service's
 * THREE-WAY composition (the tenant's OWN enabled branding always
 * wins; the attributed ACTIVE partner's brand when the tenant has
 * none and the plan carries platform.theming.branding — the additive
 * `source: "partner"` marker; the default brand otherwise). NEVER a
 * second theming engine — the SAME 062 rendering path consumes the
 * summary whichever source it carries.
 */
@Controller("api/v1/ux/branding")
export class TenantBrandingController {
  constructor(private readonly branding: TenantBrandingService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  async read(@Req() request: Request) {
    const identity = identityOf(request);
    if (identity === undefined) {
      throw new UnauthenticatedError();
    }
    if (identity.activeTenantId === null) {
      throw new UnauthenticatedError();
    }
    return envelope(await this.branding.read(identity.activeTenantId));
  }

  @Put()
  @HttpCode(HttpStatus.OK)
  @RequireFeature("platform.theming.branding")
  @RequirePermissions("platform.branding.manage")
  async update(@Req() request: Request, @Body() body: unknown) {
    const identity = identityOf(request);
    if (identity === undefined) {
      throw new UnauthenticatedError();
    }
    if (identity.activeTenantId === null) {
      throw new UnauthenticatedError();
    }
    const input =
      typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    return envelope(await this.branding.update(identity.activeTenantId, input));
  }

  /** The login screen's pre-auth read — public-safe fields only; the
   * 0242 projection + the three-way composition (D-10). */
  @Get("public")
  @HttpCode(HttpStatus.OK)
  async publicSummary(@Query("tenant") tenant: unknown) {
    if (typeof tenant !== "string" || tenant.length === 0 || tenant.length > 200) {
      return envelope(null);
    }
    const materials = await readPublicBrandingMaterialsByName(getDb(), tenant);
    return envelope(resolvePublicSummary(materials));
  }
}
