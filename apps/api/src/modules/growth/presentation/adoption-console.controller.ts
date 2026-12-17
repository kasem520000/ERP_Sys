import { Controller, Get, Inject, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { PlatformScope } from "../../../infra/auth/platform-scope.decorator";
import { UnauthenticatedError } from "../../identity/api/identity";
import type { RunContext } from "../../reporting/application/contract";
import { RunService } from "../../reporting/application/run-service";
import { withTenant } from "../../../infra/db/tenant-context";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { PLATFORM_TENANT_ID } from "../../tenancy/application/lifecycle-service";

/**
 * PHASE-065 (W-275 — T-08, D-14/D-13, dated 2026-12-18): THE GROWTH
 * ADOPTION CONSOLE — the platform-OPERATOR pair that drives the TWO
 * platform-plane ADOPTION report contracts through the reporting
 * engine (the W-274 revenue console's own class verbatim: the
 * OPERATOR's own session permission set + the platformDriven
 * exemption, never the tenant's budget, never consuming it; the run
 * rows land in the PLATFORM tenant's register — the D-18
 * platform-operations-tenant class; the adoption fold reads the fleet
 * through the platform-scope definer projection, D-04; the health
 * board reads the advisory register through the W-273 board's own
 * platform-scope read — ONE path).
 *
 * - GET /api/v1/platform/growth/adoption?from=YYYY-MM-DD&to=YYYY-MM-DD
 *   — the per-(module, event key) usage fold: the event count + the
 *   distinct active tenants + the dominant plan dim (the half-open
 *   [from, to+1) UTC window — the reading disclosed at the 0244
 *   fold's own COMMENT);
 * - GET /api/v1/platform/growth/health-board?limit= — the customer
 *   health board (the W-273 advisory register's own rows — the three
 *   axes + the band + the closed risk-flag vocabulary + the computed
 *   stamp; the rows bounded at the honest LIMIT 200 — the bounded
 *   register law disclosed at the contract itself; ADVISORY ONLY,
 *   D-13: never an entitlement, never a billing input, never a
 *   suspension trigger).
 *
 * Every route on the 0239-seeded `growth.analytics.view` key (matrix
 * §3.41: platform_admin template ONLY — a tenant user is 403 on every
 * route here, by design) + @PlatformScope (the console plane's GUC).
 * ROUTE_PERMISSIONS 1,806 → 1,808 (+2 — this wave's pair; zero new
 * keys — the 0239 seed already owns the key; NO feature flag — the
 * console plane is never feature-gated, the 059 law).
 *
 * THE READS ARE RUNS (the engine's own semantic, disclosed at the
 * W-274 revenue console, the same law here): every board render IS a
 * report run — the run row (upserted idempotently on the params hash,
 * never duplicated) is the operator's own audit evidence, and the
 * stored envelope is exactly what the board renders ("you print what
 * you saw", REPORTING_ARCHITECTURE §6).
 */

const isoDateParam = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "the ISO date (YYYY-MM-DD)");

const adoptionQuerySchema = z
  .object({
    from: isoDateParam,
    to: isoDateParam,
    locale: z.enum(["ar", "en"]).default("ar"),
  })
  .refine((params) => params.to >= params.from, {
    message: "to must be on or after from (the inclusive window law)",
  });

const healthBoardQuerySchema = z.object({
  locale: z.enum(["ar", "en"]).default("ar"),
});

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

@Controller("api/v1/platform/growth")
@PlatformScope()
export class AdoptionConsoleController {
  constructor(@Inject(RunService) private readonly runs: RunService) {}

  /**
   * THE FEATURE-ADOPTION BOARD READ — `growth.feature-adoption` driven
   * through the reporting engine over the picked day window (the
   * operator's own session permission set; platformDriven — never
   * blocked by the tenant's budget, never consuming it). Returns the
   * stored run envelope (the per-(module, event key) rows with the
   * event counts + the distinct active tenants + the dominant plan dim
   * — the board's table source).
   */
  @Get("adoption")
  @RequirePermissions("growth.analytics.view")
  async adoption(
    @Req() request: Request,
    @Query() query: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const input = adoptionQuerySchema.parse(query);
    const outcome = await withTenant(PLATFORM_TENANT_ID, async () =>
      this.runs.run({
        reportKey: "growth.feature-adoption",
        params: { from: input.from, to: input.to, locale: input.locale },
        ctx: await platformRunContext(identity),
      }),
    );
    return envelope({ runId: outcome.runId, result: outcome.result });
  }

  /**
   * THE CUSTOMER-HEALTH BOARD READ — `growth.customer-health` driven
   * through the reporting engine (the W-273 advisory register's own
   * board rows: the tenant name + the band + the score + the three
   * documented axes + the closed risk-flag vocabulary + the computed
   * stamp, newest first, bounded at the honest LIMIT 200 — the bounded
   * register law's own disclosure rides the envelope's notes; the
   * `?limit` cap is the contract's own typed 1..200 floor, an
   * out-of-range bound is the typed param refusal, never a silently
   * clamped board). ADVISORY ONLY (D-13).
   */
  @Get("health-board")
  @RequirePermissions("growth.analytics.view")
  async healthBoard(
    @Req() request: Request,
    @Query() query: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const input = healthBoardQuerySchema.parse(query);
    // The loose wire shape here (the W-273 health console's own
    // class): an absent or malformed limit rides undefined — the
    // contract's zod materializes the honest default 200; a present
    // integer passes through for the contract's own 1..200 typed
    // floor to judge.
    const rawLimit = (query as { limit?: unknown }).limit;
    const parsedLimit =
      typeof rawLimit === "string" && /^\d+$/.test(rawLimit)
        ? Number.parseInt(rawLimit, 10)
        : undefined;
    const outcome = await withTenant(PLATFORM_TENANT_ID, async () =>
      this.runs.run({
        reportKey: "growth.customer-health",
        params: { limit: parsedLimit, locale: input.locale },
        ctx: await platformRunContext(identity),
      }),
    );
    return envelope({ runId: outcome.runId, result: outcome.result });
  }
}

/**
 * The growth console's own RunContext (the operator plane — the W-274
 * revenue console's platformRunContext precedent verbatim): the
 * PLATFORM tenant (the run row's own register, the D-18 class) + the
 * operator's own session permission set (the route's guard already
 * proved growth.analytics.view) + the platformDriven exemption marker
 * (the run-service's quota + telemetry seams read it — the operator's
 * acts are not tenant usage, and platform-driven runs never emit usage
 * events). The base currency reads the platform tenant's OWN row
 * inside the tenant UoW (never a fabricated literal — the run's caller
 * is inside the tenant scope when this resolves).
 */
async function platformRunContext(identity: SessionContext): Promise<RunContext> {
  return {
    tenantId: PLATFORM_TENANT_ID,
    userId: identity.userId,
    effectiveBranchIds: null,
    baseCurrency: await ownTenantBaseCurrency(),
    permissions: identity.permissions ?? new Set<string>(),
    platformDriven: true,
  };
}
