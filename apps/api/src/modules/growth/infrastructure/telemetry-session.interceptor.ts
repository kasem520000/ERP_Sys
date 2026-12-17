import { Inject, Injectable } from "@nestjs/common";
import type { CallHandler, ExecutionContext, NestInterceptor } from "@nestjs/common";
import type { Request } from "express";

import { identityOf, PLATFORM_TENANT_ID } from "../../../infra/context/session-context";
import { TelemetryService } from "../application/telemetry-service";

/**
 * PHASE-065 (W-272 — T-05, D-11) — THE SESSION INTERCEPTOR: the
 * module.activity emit arm. Derives the product module from the request's
 * route family through a FROZEN map (/api/v1/<family>/* → the module dim;
 * UNMAPPED families — the session/settings substrate: identity, audit,
 * tenancy, platform, ux, notifications, … — emit NOTHING, by design: the
 * adoption folds measure PRODUCT usage, not the session plane's own
 * plumbing), and calls telemetry.record — THROTTLED by the service (never
 * a per-request write storm: a burst writes ONE row per 15-minute window
 * per tenant per dims).
 *
 * MOUNTING (disclosed): registered globally as an APP_INTERCEPTOR through
 * GrowthModule's own providers — the smallest diff (the repo's single
 * existing interceptor, TenantContextInterceptor, is mounted the same
 * APP_INTERCEPTOR way, only from app.module; keeping this one in the
 * family module leaves app.module untouched and keeps the interceptor's
 * TelemetryService dependency local to the family's injector).
 * ORDER-INDEPENDENT by construction: record() opens its OWN withTenant
 * unit of work, so this interceptor neither depends on nor extends
 * TenantContextInterceptor's transaction — it runs correctly wherever
 * Nest places it in the global chain.
 *
 * THE EMIT'S OWN LAWS:
 * - Best-effort, fire-and-forget with a caught promise: a telemetry
 *   failure NEVER breaks a request (the catch swallows everything; the
 *   vocabulary validation error is a caller bug and surfaces in dev
 *   specs, never at this seam — the key here is the frozen literal).
 * - The emit is ENTRY-PLANE (post-guard, pre-handler): it records the
 *   module's USE — the request that passed the permission guard — never
 *   the handler's outcome (a failed report render is still report usage;
 *   the D-13 health axis reads ACTIVITY, not success).
 * - The platform-operations tenant NEVER emits (its console activity is
 *   operator noise, not tenant usage — the quota seam's own
 *   operator-exemption reading).
 * - locale: the session's own user locale (the request plane's honest
 *   locale, normalized by the service); planKey: OMITTED (disclosed at
 *   the service header — not cheaply available on the session plane).
 */
const ROUTE_FAMILY_MODULES: Readonly<Record<string, string>> = Object.freeze({
  accounting: "accounting",
  sales: "sales",
  // The pricing plane's controllers live in modules/sales (the price
  // rules + agreements surfaces) — the map is honest about the FAMILY.
  pricing: "sales",
  purchasing: "purchasing",
  inventory: "inventory",
  items: "items",
  partners: "partners",
  treasury: "treasury",
  tax: "tax",
  pos: "pos",
  distribution: "distribution",
  manufacturing: "manufacturing",
  crm: "crm",
  // The projects plane (WBS/EVM/contracting/field service) is its own
  // product module by vocabulary even where its controllers live under
  // the crm family's presentation.
  projects: "projects",
  hr: "hr",
  payroll: "payroll",
  assets: "assets",
  quality: "quality",
  trade: "trade",
  workflow: "workflow",
  communication: "communication",
  analytics: "analytics",
  // The public BI feeds (modules/api_platform's bi-feeds) — BI IS
  // analytics usage.
  bi: "analytics",
  reporting: "reporting",
  billing: "billing",
  payments: "payments",
  ai: "ai",
});

/** Derives the module dim from the request path — /api/v1/<family>/*;
 * an unmapped family (or a non-API path) returns undefined and the
 * interceptor emits NOTHING. FROZEN: the map's growth is a dated,
 * disclosed edit — never a dynamic lookup. */
export function moduleOfRoute(path: string): string | undefined {
  if (!path.startsWith("/api/v1/")) return undefined;
  const rest = path.slice("/api/v1/".length);
  const family = rest.split("/", 1)[0];
  if (family === undefined || family === "") return undefined;
  return ROUTE_FAMILY_MODULES[family];
}

/**
 * PHASE-065 (W-273 — T-06, D-13): THE FROZEN MODULE UNIVERSE — the
 * DISTINCT module dim values of the family map above, derived AT LOAD
 * from the SAME map the interceptor reads (never a second list, never a
 * copy: the map's growth is a dated disclosed edit, and this constant
 * moves with it by construction). The D-13 health engine's
 * module-breadth axis divides the tenant's distinct active modules by
 * THIS universe's cardinality — importing this constant (never
 * re-listing the modules) keeps the denominator exactly the emit
 * surface: a tenant active in every product module the session
 * interceptor can name scores 100, structurally.
 *
 * The DISTINCT VALUES, not the family-key count (25, not 27): the
 * module dim records the map's VALUES — pricing folds into sales and
 * bi folds into analytics — so a tenant's distinct-module ceiling is
 * the distinct value set. Counting families would cap the honest
 * breadth axis below 100; counting values cannot.
 */
export const TELEMETRY_MODULE_UNIVERSE: readonly string[] = Object.freeze([
  ...new Set(Object.values(ROUTE_FAMILY_MODULES)),
]);

/** The universe's cardinality — the breadth axis's denominator (derived,
 * never a literal). */
export const TELEMETRY_MODULE_UNIVERSE_SIZE = TELEMETRY_MODULE_UNIVERSE.length;

@Injectable()
export class TelemetrySessionInterceptor implements NestInterceptor {
  constructor(@Inject(TelemetryService) private readonly telemetry: TelemetryService) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const request = context.switchToHttp().getRequest<Request>();
    const identity = identityOf(request);
    if (identity === undefined || identity.activeTenantId === null) {
      // Public + session-self routes carry no tenant plane — nothing to
      // measure (the adoption folds are tenant usage by law).
      return next.handle();
    }
    if (identity.activeTenantId === PLATFORM_TENANT_ID) {
      // The platform-operations tenant's console activity is never
      // tenant usage (the operator-exemption reading).
      return next.handle();
    }
    const module = moduleOfRoute(request.path);
    if (module === undefined) {
      // The unmapped family: the session/settings substrate — NOTHING.
      return next.handle();
    }
    // Best-effort, fire-and-forget: the caught promise means a
    // telemetry failure can NEVER break the request.
    void this.telemetry
      .record({
        tenantId: identity.activeTenantId,
        eventKey: "module.activity",
        module,
        entityType: null,
        featureKey: null,
        locale: identity.user?.locale ?? null,
        planKey: null,
      })
      .catch(() => undefined);
    return next.handle();
  }
}
