import { Injectable, type NestMiddleware } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";

import { hashToken } from "../../modules/identity/domain/tokens";
import * as store from "../../modules/identity/infrastructure/identity.store";
import { readTenantAllowlistIps } from "../../modules/tenancy/application/tenant-ip-service";
import { TenantIpNotAllowedError } from "../../modules/tenancy/domain/tenancy-errors";
import { isPublicRoute } from "../auth/route-permissions";
import { getCorrelationId } from "../observability/request-context";

/**
 * PHASE-059 (W-168 — T-16, D-19, dated 2026-12-11) — THE TENANT
 * SESSION-PLANE IP ALLOWLIST MIDDLEWARE: D-19's own letter — "the
 * optional tenant-level allowlist enforced at the API boundary, empty =
 * allow-all, never CIDR, clear 403 errors." The 055 api_ip_allowlists
 * exact-match precedent EXTENDED from the per-KEY plane (a key's
 * allowlist refuses a credential) to the whole tenant SESSION plane (a
 * non-empty register refuses every session-authenticated request whose
 * source IP is not on it).
 *
 * THE DESIGN (the tenant-rate-limit middleware's own shape, carried
 * deliberately):
 *
 * 1. SCOPE — session-authenticated `/api/v1/` traffic ONLY: public
 *    routes skip via the route-permissions registry (anonymous traffic
 *    never carries a tenant gate), and requests without an
 *    `x-session-token` skip (the guard chain owns the 401; the device
 *    Bearer plane carries its own throttle — the limiter's own scope
 *    decisions, carried verbatim). The 055 public-API key plane rides
 *    its OWN allowlist floor at the public guard (enforceKeyFloors) —
 *    never this middleware.
 * 2. RESOLUTION — the session's active tenant by this middleware's OWN
 *    indexed lookup (token-hash → active_tenant_id, revoked filtered),
 *    decoupled from where SessionMiddleware happens to run
 *    (order-independent, the limiter's own law); a revoked or
 *    tenant-less session draws no gate.
 * 3. THE EXACT-MATCH LAW — the tenant's register read under the TENANT
 *    GUC in its OWN short UoW (readTenantAllowlistIps — RLS honored,
 *    never a bypass; ONE indexed lookup per session-authenticated
 *    request, the accepted server-side cost of keying the decision —
 *    the R-06 spirit carried): the EMPTY register = allow-all (the
 *    optional plane — a tenant with NO rows never sees a refusal); a
 *    NON-EMPTY register requires the source IP to match one entry
 *    EXACTLY — CIDR never parsed (recorded, never a silent parse).
 * 4. THE CLEAR 403 — a disallowed source refuses the typed
 *    TENANT_IP_NOT_ALLOWED envelope (the middleware short-circuit
 *    never reaches the exception filter — the same-envelope-shape law
 *    the tenant limiter's 429 rides) BEFORE the tenant's burst budget
 *    draws (a refused source is not a caller — the 055 law carried
 *    verbatim) and BEFORE any tenant-scoped work happens.
 *
 * The source-address extraction rides the sessions-controller
 * `clientIp` convention verbatim (the FIRST x-forwarded-for value
 * behind the trusted proxy, else the socket's own remote address —
 * AUTHENTICATION records the convention; the 055 clientIpOf is the
 * same law at the key plane).
 */

/** Test seam: the two things this middleware touches beyond req/res. */
export interface TenantIpAllowlistDeps {
  readonly findSessionTenant: typeof store.findSessionTenantByTokenHash;
  readonly readAllowlist: typeof readTenantAllowlistIps;
}

export function tenantIpAllowlistDeps(): TenantIpAllowlistDeps {
  return {
    findSessionTenant: store.findSessionTenantByTokenHash,
    readAllowlist: readTenantAllowlistIps,
  };
}

/** The source-address extraction — the sessions-controller `clientIp`
 * convention verbatim (the proxy is the trust boundary). */
export function sourceIpOf(request: Request): string {
  const forwarded = request.header("x-forwarded-for");
  if (forwarded !== undefined && forwarded !== "") {
    return forwarded.split(",")[0]!.trim();
  }
  return request.ip ?? "unknown";
}

/**
 * The enforcement step, split from the Nest class so the plain unit
 * suite can drive it with a fake store/service and manual request
 * shapes (the tenant-rate-limit spec's own pattern).
 */
export async function enforceTenantIpAllowlist(
  request: Request,
  response: Response,
  next: NextFunction,
  deps: TenantIpAllowlistDeps,
): Promise<void> {
  // Nest's per-route middleware mounting resets request.path to "/" —
  // the original full path survives only on originalUrl (query stripped).
  const path = (request.originalUrl ?? request.path).split("?")[0] ?? request.path;
  if (!path.startsWith("/api/v1/") || isPublicRoute(request.method, path)) {
    next();
    return;
  }
  const token = request.header("x-session-token");
  if (token === undefined || token === "") {
    // Anonymous on a protected route: no tenant gate, nothing to read.
    // The guard chain 401s it; the login/reset limiters own the flood face.
    next();
    return;
  }
  // Always exactly ONE indexed lookup — the tenant key is required for
  // every gated request (no cheap-path skip is possible by construction,
  // the limiter's own law).
  const session = await deps.findSessionTenant(hashToken(token)).catch(() => undefined);
  if (session === undefined || session.activeTenantId === null) {
    // Revoked or tenant-less session: the guard chain owns the refusal.
    next();
    return;
  }
  // THE REGISTER READ — ONE indexed tenant-UoW lookup (RLS honored).
  // THE DEGRADED-READ DISCLOSURE (the tenant limiter's own fail-open
  // law, carried deliberately): a read failure degrades the gate to
  // allow-all (the register is the tenant's OWN opted-in restriction
  // layered over the standing platform defenses — the limiter, the
  // login limiters, the WAF edge; a transient read error must not 403
  // the tenant's whole session plane). The `undefined` verdict carries
  // NO list, so the exact-match arm below never runs on unread bytes —
  // a NON-EMPTY list that WAS read still gates exactly; the empty list
  // = allow-all (the optional plane's own law).
  const allowlist = await deps
    .readAllowlist(session.activeTenantId)
    .catch(() => undefined);
  if (allowlist !== undefined && allowlist.length > 0) {
    const sourceIp = sourceIpOf(request);
    if (!allowlist.includes(sourceIp)) {
      const refusal = new TenantIpNotAllowedError(session.activeTenantId);
      // Same envelope shape ErrorModelFilter emits (ERROR_MODEL §2),
      // written directly: middleware short-circuits never reach the
      // exception filter. The 403 is the clear verdict D-19 names —
      // the recovery path is the documented runbook act.
      response.status(403).json({
        error: {
          code: refusal.code,
          message: refusal.message,
          retryable: false,
          traceId: getCorrelationId() ?? "",
        },
      });
      return;
    }
  }
  next();
}

@Injectable()
export class TenantIpAllowlistMiddleware implements NestMiddleware {
  async use(request: Request, response: Response, next: NextFunction): Promise<void> {
    await enforceTenantIpAllowlist(request, response, next, tenantIpAllowlistDeps());
  }
}
