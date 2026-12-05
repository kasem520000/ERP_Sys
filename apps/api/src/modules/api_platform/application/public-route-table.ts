import { ROUTE_PERMISSIONS, routeMatches, type RoutePermissionRule } from "../../../infra/auth/route-permissions";

/**
 * PHASE-055 (W-84 — T-04, D-09, dated 2026-12-05): THE GENERATED PUBLIC
 * ROUTE TABLE — the `/api/public/v1/*` mirror, generated from
 * `ROUTE_PERMISSIONS` (the route registry — the single machine-readable
 * source), NEVER hand-listed.
 *
 * THE ELIGIBILITY FILTER (D-09's documented deterministic derivation — the
 * public surface is the TENANT-PLANE permission set):
 *
 *   EXCLUDED namespaces — `platform.*` (the platform-staff plane of matrix
 *   §3.10), `identity.*` (the session plane — sessions are user
 *   credentials, never key credentials), `tenancy.*` (the tenant lifecycle
 *   plane — offboarding and export are owner-session acts by design), and
 *   `api.*` (the API-platform MANAGEMENT plane — the key/webhook console:
 *   a key can never manage keys, the privilege-escalation floor).
 *
 * Every included row mirrors VERBATIM: the same path under the versioned
 * public prefix (`/api/v1/X` ⇔ `/api/public/v1/X`), the same method, the
 * SAME permission key —
 * the scope the key must hold (the "mirrors user permissions via the
 * matrix" law, the doc §2.6's own letter). The OpenAPI generation (W-87)
 * walks THIS table; the parity contract test (W-87) asserts the spec ↔
 * this table ↔ the registry derivation.
 */

/** PHASE-055 (W-84 — the dated amendment riding the rename): `api` joins
 * the exclusions — the API-platform MANAGEMENT plane (the key/webhook
 * console routes) is session-plane by design: a key can never manage
 * keys (the privilege-escalation floor, the acceptance #2 class). */
const EXCLUDED_NAMESPACES = new Set(["platform", "identity", "tenancy", "api"]);

function namespaceOf(permission: string): string {
  return permission.split(".")[0] ?? "";
}

export interface PublicRouteRule {
  readonly method: RoutePermissionRule["method"];
  /** The public path — the registry twin under /api/public/v1/. */
  readonly publicPath: string;
  /** The session-plane twin path (the same handler, dispatched after the
   * middleware rewrite). */
  readonly sessionPath: string;
  /** The permission the key's scope set must carry (the matrix twin). */
  readonly permission: string;
}

/** The derived public mirror table — computed at module load, never stored. */
/** The path pair law: `/api/v1/X` ⇔ `/api/public/v1/X` (the versioned
 * public prefix replaces the api segment — the doc §2.6's own letter:
 * the public surface is `/api/public/v1/*`). */
export function toPublicPath(sessionPath: string): string {
  return sessionPath.replace(/^\/api\//, "/api/public/");
}

export function buildPublicRouteTable(): readonly PublicRouteRule[] {
  return ROUTE_PERMISSIONS.filter((rule) => !EXCLUDED_NAMESPACES.has(namespaceOf(rule.permission))).map(
    (rule) => ({
      method: rule.method,
      publicPath: toPublicPath(rule.path),
      sessionPath: rule.path,
      permission: rule.permission,
    }),
  );
}

/** The derivation count — pinned honestly for the parity test + the docs
 * (the phase doc §3's "594 routes" letter is the v3.0-era count; the
 * honest current count derives from the registry at load). */
export const PUBLIC_ROUTE_TABLE: readonly PublicRouteRule[] = buildPublicRouteTable();

/** Resolve the public-eligible twin for an incoming public request. */
export function findPublicRoute(
  method: string,
  publicPath: string,
): PublicRouteRule | undefined {
  return PUBLIC_ROUTE_TABLE.find(
    (rule) => rule.method === method && rule.publicPath === publicPath,
  );
}

/** Resolve ANY registry row by its session-plane path (the rewrite target
 * check — a public-eligible path always has exactly one). */
export function findSessionRoute(
  method: string,
  sessionPath: string,
): RoutePermissionRule | undefined {
  return ROUTE_PERMISSIONS.find(
    (rule) => routeMatches(rule, method as RoutePermissionRule["method"], sessionPath),
  );
}
