/**
 * PHASE-062 (W-224 — T-18, D-15): THE MAPS PLANE'S HTTP SURFACE —
 * two routes (R-13 — the route & customer maps):
 *
 * - GET /api/v1/ux/maps/config — THE PROVIDER PORT'S DISCLOSURE
 *   (SESSION plane: env-derived deployment data only, never a
 *   tenant row — the same self-plane law as the realtime ticket's
 *   url shape: unset → tileUrl: null → the web map surface degrades
 *   to the list view honestly, the offline-safe fallback).
 * - GET /api/v1/ux/maps/route-points — the route-visit planning +
 *   customer-location composition (the tenant's geocoded customer
 *   points with their route composition + the without-location
 *   count) — gated on the DISTRIBUTION family's own key
 *   (distribution.routes.manage — the surface rides the routes
 *   board, the board's own permission; NO new key: the 0228
 *   least-privilege floor's own letter, the drift stays 467 = 467).
 */
import { Controller, Get, HttpCode, HttpStatus, Req } from "@nestjs/common";
import type { Request } from "express";

import { identityOf } from "../../../infra/context/session-context";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { envelope } from "../../../infra/http/envelope";
import { UnauthenticatedError } from "../../identity/api/identity";
import { MapsService, mapsConfig } from "../application/maps-service";

@Controller("api/v1/ux/maps")
export class MapsController {
  constructor(private readonly maps: MapsService) {}

  /** The provider port's disclosure (the session plane — env data). */
  @Get("config")
  @HttpCode(HttpStatus.OK)
  async config() {
    return envelope(mapsConfig());
  }

  /** The route-points composition (the distribution family's own key). */
  @Get("route-points")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("distribution.routes.manage")
  async routePoints(@Req() request: Request) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.maps.routePoints(identity.activeTenantId));
  }
}

/** The tenant-scoped floor (the branding precedent): no identity or
 * no active tenant → no map surface. */
function requireTenantIdentity(request: Request) {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return { ...identity, activeTenantId: identity.activeTenantId };
}
