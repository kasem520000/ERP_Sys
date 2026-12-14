/**
 * PHASE-062 (W-224 — T-18, D-15): THE MAP POINTS STORE — the
 * route-visit planning + customer-location composition read (R-13 —
 * the v3.2 trio's second arm): the tenant's routes with their
 * composed customers (the route_customers order) joined with the
 * GEOCODED partner points (the partner_addresses.geo jsonb — the
 * 0009 register's own column, read here for the first time: the
 * {lat, lng} object the map canvas plots; a malformed or absent
 * point is NOT a point — the customer counts in the honest
 * without-location disclosure, never a fabricated coordinate).
 *
 * A READ-ONLY composition over the EXISTING distribution substrate
 * (routes + route_customers + partner_addresses — the PHASE-017
 * registers): never a writer, never a second distribution plane
 * (the 0223 zero-migration law's own letter — the W-219 four-arm
 * precedent).
 */
import { sql } from "drizzle-orm";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("map points access requires an ambient tenant scope");
  }
  return context.tx;
}

/** A geocoded customer point on the map: the partner's identity +
 * coordinates + the route composition (null when the customer rides
 * no route — the location overlay stands alone). */
export interface MapPointRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
  readonly partnerId: string;
  readonly code: string | null;
  readonly name: string;
  readonly nameAr: string | null;
  readonly lat: number;
  readonly lng: number;
  readonly routeId: string | null;
  readonly routeCode: string | null;
  readonly routeName: string | null;
  readonly routeOrder: number | null;
}

/** The map-points composition (the tenant's geocoded CUSTOMER-kind
 * partners with their route composition). The geo column is a jsonb
 * the 0009 register carried from its first day — the {lat, lng}
 * shape parses defensively (a number pair within the Web-Mercator
 * bounds; anything else is not a point — the row never surfaces
 * here, the customer counts in the caller's without-location
 * disclosure instead). */
export async function listRoutePoints(tenantId: string): Promise<readonly MapPointRow[]> {
  const rows = await tenantTx().execute<MapPointRow>(sql`
    SELECT p.id AS "partnerId", p.code, p.name, p.name_ar AS "nameAr",
      (a.geo->>'lat')::float8 AS lat, (a.geo->>'lng')::float8 AS lng,
      r.id AS "routeId", r.code AS "routeCode", r.name AS "routeName",
      rc.visit_order AS "routeOrder"
    FROM partners p
    JOIN LATERAL (
      SELECT geo FROM partner_addresses
      WHERE tenant_id = ${tenantId} AND partner_id = p.id
        AND geo IS NOT NULL AND jsonb_typeof(geo) = 'object'
        AND (geo->>'lat') IS NOT NULL AND (geo->>'lng') IS NOT NULL
      ORDER BY (type = 'BILLING') DESC, created_at, id
      LIMIT 1
    ) a ON true
    LEFT JOIN route_customers rc ON rc.tenant_id = ${tenantId} AND rc.customer_id = p.id
    LEFT JOIN routes r ON r.tenant_id = ${tenantId} AND r.id = rc.route_id
    WHERE p.tenant_id = ${tenantId}
      AND p.deleted_at IS NULL
      AND p.kind IN ('CUSTOMER', 'BOTH')
    ORDER BY r.code NULLS LAST, rc.visit_order NULLS LAST, p.code
    LIMIT 1000`);
  return rows.rows.filter(
    (row) =>
      Number.isFinite(row.lat) &&
      Number.isFinite(row.lng) &&
      Math.abs(row.lat) <= 90 &&
      Math.abs(row.lng) <= 180,
  );
}

/** The without-location disclosure: the tenant's CUSTOMER-kind
 * partners that carry NO parseable geo point (the honest count —
 * the map surface renders it beside the canvas; a customer without
 * coordinates is NEVER plotted, never a guessed position). */
export async function countCustomersWithoutLocation(tenantId: string): Promise<number> {
  const rows = await tenantTx().execute<{ total: number }>(sql`
    SELECT count(*)::int AS total
    FROM partners p
    WHERE p.tenant_id = ${tenantId}
      AND p.deleted_at IS NULL
      AND p.kind IN ('CUSTOMER', 'BOTH')
      AND NOT EXISTS (
        SELECT 1 FROM partner_addresses a
        WHERE a.tenant_id = ${tenantId} AND a.partner_id = p.id
          AND a.geo IS NOT NULL AND jsonb_typeof(a.geo) = 'object'
          AND (a.geo->>'lat') IS NOT NULL AND (a.geo->>'lng') IS NOT NULL
          AND (a.geo->>'lat')::float8 BETWEEN -90 AND 90
          AND (a.geo->>'lng')::float8 BETWEEN -180 AND 180
      )`);
  return rows.rows[0]?.total ?? 0;
}
