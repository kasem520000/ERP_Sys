import { Controller, Get, HttpCode, HttpStatus, Inject, Req } from "@nestjs/common";
import type { Request } from "express";

import { identityOf } from "../../../infra/context/session-context";
import { envelope } from "../../../infra/http/envelope";
import { UnauthenticatedError } from "../../identity/domain/identity-errors";
import { SystemHealthService } from "../application/health-service";

/**
 * PHASE-059 (W-164 — T-12, D-13, dated 2026-12-10): THE SYSTEM-HEALTH
 * PANEL — the tenant plane's ONE derived read.
 *
 * SESSION_ROUTES (the BR-039 derived-only pattern — the matrix §3.35's
 * own letter: «the tenant-facing health panel + the own-quota reads ride
 * SESSION_ROUTES — every tenant member reads their own aggregate; NO
 * permission key, NO platform leak»): the route carries NO permission
 * key; the payload derives ENTIRELY from the caller's own session — the
 * queues' honest aggregate (the platform's own vitals — never another
 * tenant's evidence), the active published incident notices, and the
 * CALLING tenant's own quota usage (never another tenant's row). The
 * anonymous + the tenant-less shapes render the UnauthenticatedError
 * floor (the api-keys module twin's own belt).
 *
 * Reads carry no audit row (the SLO precedent — the derived plane's own
 * law); the panel has NO write path anywhere.
 */
@Controller("api/v1/tenancy")
export class SystemHealthController {
  constructor(
    @Inject(SystemHealthService) private readonly health: SystemHealthService,
  ) {}

  @Get("system-health")
  @HttpCode(HttpStatus.OK)
  async systemHealth(
    @Req() request: Request,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = identityOf(request);
    if (identity === undefined || identity.activeTenantId === null) {
      throw new UnauthenticatedError();
    }
    return envelope(await this.health.systemHealth(identity.activeTenantId));
  }
}
