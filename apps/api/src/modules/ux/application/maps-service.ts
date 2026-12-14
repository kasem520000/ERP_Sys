/**
 * PHASE-062 (W-224 — T-18, D-15): THE MAPS SERVICE — the v3.2 trio's
 * second arm (R-13 — the route & customer maps):
 *
 * - THE PROVIDER-PORT LAW (the 041 provider plane's own discipline):
 *   the tile provider's configuration (the {z}/{x}/{y} URL template +
 *   the attribution + the zoom ceiling) arrives from the deployment's
 *   environment ONLY — never a hard-coded third-party dependency in
 *   the code. Unset → { tileUrl: null } → the web map surface
 *   DEGRADES TO THE LIST VIEW HONESTLY (the offline-safe fallback —
 *   never a fabricated external call, the phase doc's own letter).
 * - THE COMPOSITION READ: the tenant's geocoded customer points with
 *   their route composition (route-visit planning + the
 *   customer-location overlay in ONE read) + the without-location
 *   count (the honest disclosure — a customer without coordinates is
 *   NEVER plotted, never a guessed position).
 */
import { Injectable } from "@nestjs/common";

import { env } from "../../../config/env";
import * as store from "../infrastructure/map-points.store";

/** The maps provider configuration (the config read's own shape —
 * SESSION plane: env-derived deployment data only, never a tenant
 * row). */
export interface MapsConfigView {
  readonly tileUrl: string | null;
  readonly attribution: string;
  readonly maxZoom: number;
}

/** THE PROVIDER PORT'S DISCLOSURE — the deployment's tile provider
 * or the honest null (never a fabricated default provider). */
export function mapsConfig(): MapsConfigView {
  return {
    tileUrl: env.MAP_TILE_URL === "" ? null : env.MAP_TILE_URL,
    attribution: env.MAP_TILE_ATTRIBUTION,
    maxZoom: env.MAP_TILE_MAX_ZOOM,
  };
}

/** The route-points composition + the without-location disclosure. */
export interface MapPointsView {
  readonly points: readonly store.MapPointRow[];
  readonly withoutLocation: number;
}

@Injectable()
export class MapsService {
  /** The geocoded customer points with their route composition. */
  async routePoints(tenantId: string): Promise<MapPointsView> {
    const [points, withoutLocation] = await Promise.all([
      store.listRoutePoints(tenantId),
      store.countCustomersWithoutLocation(tenantId),
    ]);
    return { points, withoutLocation };
  }
}
