import { Inject, Injectable, type NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";

import { setIdentity } from "../context/session-context";
import { findPublicRoute } from "../../modules/api_platform/application/public-route-table";
import { clientIpOf, enforceKeyFloors } from "../../modules/api_platform/application/api-rate-limiter";
import { ApiKeyService } from "../../modules/api_platform/application/api-key-service";
import {
  ApiKeyRequiredError,
  ApiKeyRouteNotPublicError,
  ApiKeyScopeRequiredError,
} from "../../modules/api_platform/domain/api-platform-errors";

/**
 * PHASE-055 (W-84 — T-04, D-08/D-09, dated 2026-12-05): THE PUBLIC AUTH
 * GUARD — the `/api/public/*` middleware that turns the presented API key
 * into the request's principal:
 *
 * 1. THE KEY PRESENTATION: `Authorization: Bearer erp_live_...` (the
 *    Bearer form) or `X-API-Key` (the header form) — both accepted,
 *    recorded in AUTHENTICATION.md (W-94).
 * 2. THE RESOLUTION: the raw key resolves through the exact-hash
 *    projection (W-83's resolveActive face) — the typed refusals
 *    (API_KEY_INVALID generic / API_KEY_REVOKED / API_KEY_EXPIRED) ride
 *    the standing ERROR_MODEL filter.
 * 3. PHASE-055 (W-85 — T-05, D-10): THE PER-KEY FLOORS — the IP
 *    allowlist's exact-match law + the plan-tiered sliding-window rate
 *    limits (the 429 typed envelope with the window-reset Retry-After)
 *    + the throttled `last_used` touch, all in ONE short tenant UoW
 *    BEFORE the route/scope checks (the guard's own step, never
 *    controller logic — a flooding key gets its 429s even on unknown
 *    routes; the counters reflect the CALLS, refused ones included).
 * 4. THE SYNTHETIC KEY-PRINCIPAL on the SAME SessionContext shape (D-08):
 *    activeTenantId = the key's tenant (the tenant resolved FROM the key —
 *    never a client claim), permissions = the key's scope set (the
 *    PermissionsGuard's lazy resolution never runs for a key principal —
 *    the scopes ARE the permission set), userId = the key's id (the audit
 *    trails on the public plane carry the KEY, never a user).
 * 5. THE SCOPE PRE-CHECK (the typed floor, acceptance #2's arm): the
 *    rewritten path's registry row must exist in the public mirror table
 *    (the D-09 eligibility filter — else typed API_KEY_ROUTE_NOT_PUBLIC)
 *    AND the row's permission must be in the key's scope set — else typed
 *    API_KEY_SCOPE_REQUIRED with the missing scope named. The standing
 *    PermissionsGuard is the second floor behind this one (defense in
 *    depth — it re-enforces the same permission from the identity's set).
 * 6. THE URL REWRITE: `/api/public/v1/...` → `/api/v1/...` — the SAME
 *    handlers (the ordinary controller stack: the envelope, the
 *    idempotency law, the ERROR_MODEL filter, the RLS-tenant GUC through
 *    the services' own withTenant).
 *
 * RLS IS PRESERVED ON PUBLIC PATHS (acceptance #1's substrate): the
 * services open the tenant scope from the synthetic principal's tenant —
 * one tenant's key can never reach another tenant's data (the A-suite
 * arms prove it at the DB itself).
 */

@Injectable()
export class PublicApiMiddleware implements NestMiddleware {
  constructor(@Inject(ApiKeyService) private readonly keys: ApiKeyService) {}

  async use(request: Request, _response: Response, next: NextFunction): Promise<void> {
    const url = request.originalUrl.split("?")[0] ?? request.originalUrl;
    if (!url.startsWith("/api/public/")) {
      return next();
    }
    // PHASE-055 (W-87 — T-07, D-11): the OpenAPI document's own route is
    // PRE-AUTH by design (the discovery document is public — the routes
    // it DESCRIBES still require a key; the document itself carries no
    // tenant data). The exemption rides BEFORE the key requirement and
    // BEFORE the URL rewrite (the document's controller lives at its own
    // public path — there is no /api/v1/openapi.json session twin).
    if (request.method === "GET" && url === "/api/public/v1/openapi.json") {
      return next();
    }
    const rawKey = this.extractKey(request);
    if (rawKey === undefined) {
      throw new ApiKeyRequiredError();
    }
    const resolved = await this.keys.resolveActive(rawKey);
    // PHASE-055 (W-85 — T-05, D-10): the per-key floors BEFORE the
    // route/scope checks — the allowlist's exact-match law, the
    // plan-tiered sliding windows (the 429 + the Retry-After), the
    // throttled `last_used`. The floors run inside the resolution's own
    // tenant UoW (RLS on every tenant-owned touch) and commit before the
    // controller (the refused calls' counter bumps persist).
    await enforceKeyFloors(resolved, clientIpOf(request));
    const publicPath = url;
    const rule = findPublicRoute(request.method, publicPath);
    if (rule === undefined) {
      throw new ApiKeyRouteNotPublicError(publicPath);
    }
    if (!resolved.scopes.includes(rule.permission)) {
      throw new ApiKeyScopeRequiredError(resolved.id, rule.permission);
    }
    // THE SYNTHETIC KEY-PRINCIPAL (D-08) — the SAME SessionContext shape
    // with the principalKind marker + the resolution's OWN tenant state
    // (migration 0160: the interceptor's key branch consumes it — the
    // suspended/sandbox floors ride the SAME single pre-GUC query).
    setIdentity(request, {
      sessionId: `api-key:${resolved.id}`,
      userId: resolved.id,
      principalKind: "api_key",
      user: {
        email: `${resolved.keyNo.toLowerCase()}@api-key.invalid`,
        fullName: resolved.name,
        locale: "en",
        status: "ACTIVE",
      },
      activeTenantId: resolved.tenantId,
      activeTenant: {
        tenantId: resolved.tenantId,
        tenantName: "",
        tenantNameAr: null,
        tenantStatus: resolved.tenantStatus,
        membershipId: resolved.id,
        roleId: "",
        roleKey: "api_key",
        roleName: "API Key",
        roleNameAr: null,
        branchScope: null,
        membershipStatus: "ACTIVE",
        tenantKind: resolved.tenantKind,
        sandboxExpired: resolved.sandboxExpired,
      },
      permissions: new Set(resolved.scopes),
      memberships: undefined,
      entitlements: undefined,
    });
    // THE URL REWRITE — the same handlers behind the public mirror (the
    // raw pathless layer neither strips nor restores — the rewrite
    // propagates to the router, proven at this wave's probe).
    // PHASE-055 (W-89 — T-09, THE SECOND HONEST CATCH, disclosed): the
    // rewrite maps the ACTUAL request path — never the rule's PATTERN
    // twin (the W-84 shape rewrote `:param` segments literally: the
    // streams route `:entity` — the first parameterized twin exercised
    // on the public plane — surfaced it; the structural prefix replace
    // is the exact reverse of D-09's toPublicPath, every parameterized
    // segment riding through verbatim).
    const query = request.originalUrl.includes("?") ? `?${request.originalUrl.split("?")[1]}` : "";
    request.url = `${url.replace(/^\/api\/public\//, "/api/")}${query}`;
    next();
  }

  /** The presentation forms: the Bearer header first, then the X-API-Key. */
  private extractKey(request: Request): string | undefined {
    const authorization = request.header("authorization");
    if (authorization !== undefined && authorization.startsWith("Bearer erp_")) {
      return authorization.slice("Bearer ".length);
    }
    const header = request.header("x-api-key");
    if (header !== undefined && header !== "") {
      return header;
    }
    return undefined;
  }
}
