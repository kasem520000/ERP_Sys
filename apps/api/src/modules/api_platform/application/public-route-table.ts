import {
  ROUTE_PERMISSIONS,
  routeMatches,
  pathMatches,
  type RoutePermissionRule,
} from "../../../infra/auth/route-permissions";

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
 * keys (the privilege-escalation floor, the acceptance #2 class).
 *
 * PHASE-055 (W-89 — T-09, D-13): THE STREAMS CARVE-OUT — the api.*
 * namespace's exclusion is the MANAGEMENT floor, never the data-read
 * floor: the CDC streams twin — the delivery ledger's own DATA read,
 * 0157's designed replay source («the cursor reads ride THIS ledger»)
 * — rides the mirror by EXPLICIT route exception. The carve-out is
 * path-pinned (never a blanket namespace pass) + disclosed at the
 * derivation + structurally pinned by the parity test (the spec's
 * paths derive from THIS table — any drift fails the build). */
const EXCLUDED_NAMESPACES = new Set(["platform", "identity", "tenancy", "api"]);
const PUBLIC_ELIGIBLE_API_ROUTES = new Set(["/api/v1/streams/:entity"]);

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
  return ROUTE_PERMISSIONS.filter(
    (rule) =>
      !EXCLUDED_NAMESPACES.has(namespaceOf(rule.permission)) ||
      // W-89's carve-out: the api.* namespace's ONE public-eligible
      // data-read route (the management floor, never the data floor).
      (namespaceOf(rule.permission) === "api" && PUBLIC_ELIGIBLE_API_ROUTES.has(rule.path)),
  ).map((rule) => ({
    method: rule.method,
    publicPath: toPublicPath(rule.path),
    sessionPath: rule.path,
    permission: rule.permission,
  }));
}

/** The derivation count — pinned honestly for the parity test + the docs
 * (the phase doc §3's "594 routes" letter is the v3.0-era count; the
 * honest current count derives from the registry at load). */
export const PUBLIC_ROUTE_TABLE: readonly PublicRouteRule[] = buildPublicRouteTable();

/** Resolve the public-eligible twin for an incoming public request.
 *
 * PHASE-055 (W-89 — T-09, THE HONEST CATCH, disclosed): the resolver's
 * own path matching now carries the registry's `:param` segments — the
 * W-84 exact-match twin NEVER matched a parameterized path (the
 * latent defect surfaced by the streams route `:entity`, the first
 * param twin exercised on the public plane; the W-84/W-86 same-handler
 * proofs rode static listing paths only). The fix: the SAME segment
 * matcher the registry's own guard rides (`pathMatches` — never a
 * second matcher, never a divergent law). */
export function findPublicRoute(
  method: string,
  publicPath: string,
): PublicRouteRule | undefined {
  return PUBLIC_ROUTE_TABLE.find(
    (rule) => rule.method === method && pathMatches(rule.publicPath, publicPath),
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
