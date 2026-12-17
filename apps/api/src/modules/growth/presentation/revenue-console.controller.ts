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
 * PHASE-065 (W-274 — T-07, D-14/D-15, dated 2026-12-18): THE GROWTH
 * REVENUE CONSOLE — the platform-OPERATOR pair that drives the TWO
 * FIRST PLATFORM-PLANE report contracts through the reporting engine
 * (the run path executes in the operator's session — the
 * platform.quota-usage precedent's class verbatim: the OPERATOR's own
 * session permission set + the platformDriven exemption, never the
 * tenant's budget, never consuming it; the run's row lands in the
 * PLATFORM tenant's register — the D-18 platform-operations-tenant
 * class; the folds themselves read the fleet through the
 * platform-scope definer projections, D-04).
 *
 * - GET /api/v1/platform/growth/revenue/overview?month=YYYY-MM — the
 *   MRR/ARR/active-tenants fold row + THE D-15 RECONCILIATION TIE (the
 *   block-on-fail growth.mrr-tie rides the run envelope's assertions;
 *   the board renders the GREEN badge on PASS or the honest refusal
 *   state on FAIL — never a silent crossed-currency sum);
 * - GET /api/v1/platform/growth/revenue/churn?from=YYYY-MM&to=YYYY-MM
 *   — the churn-month ladder + the signup cohorts (the two row shapes
 *   the board splits by group).
 *
 * Every route on the 0239-seeded `growth.analytics.view` key (matrix
 * §3.41: platform_admin template ONLY — a tenant user is 403 on every
 * route here, by design) + @PlatformScope (the console plane's GUC).
 * ROUTE_PERMISSIONS 1,804 → 1,806 (+2 — this wave's pair; zero new
 * keys — the 0239 seed already owns the key; NO feature flag — the
 * console plane is never feature-gated, the 059 law).
 *
 * THE READS ARE RUNS (the engine's own semantic, disclosed): every
 * board render IS a report run — the run row (upserted idempotently
 * on the params hash, never duplicated) is the operator's own audit
 * evidence, and the stored envelope is exactly what the board renders
 * ("you print what you saw", REPORTING_ARCHITECTURE §6).
 */

const monthParam = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "the ISO month (YYYY-MM)");

const overviewQuerySchema = z.object({ month: monthParam, locale: z.enum(["ar", "en"]).default("ar") });
const churnQuerySchema = z
  .object({
    from: monthParam,
    to: monthParam,
    locale: z.enum(["ar", "en"]).default("ar"),
  })
  .refine((params) => params.to >= params.from, {
    message: "to must be on or after from (the inclusive window law)",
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
export class RevenueConsoleController {
  constructor(@Inject(RunService) private readonly runs: RunService) {}

  /**
   * THE REVENUE OVERVIEW BOARD READ — `growth.revenue-overview` driven
   * through the reporting engine for the picked month (the operator's
   * own session permission set; platformDriven — never blocked by the
   * tenant's budget, never consuming it). Returns the stored run
   * envelope (the fold row + the totals' reconciliation figures + the
   * tie assertion — the board's badge source).
   */
  @Get("revenue/overview")
  @RequirePermissions("growth.analytics.view")
  async overview(
    @Req() request: Request,
    @Query() query: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const input = overviewQuerySchema.parse(query);
    const outcome = await withTenant(PLATFORM_TENANT_ID, async () =>
      this.runs.run({
        reportKey: "growth.revenue-overview",
        params: { month: input.month, locale: input.locale },
        ctx: await platformRunContext(identity),
      }),
    );
    return envelope({ runId: outcome.runId, result: outcome.result });
  }

  /**
   * THE CHURN + COHORTS BOARD READ — `growth.churn-cohorts` driven
   * through the reporting engine over the picked month window (the
   * same operator plane; the churn-month rows + the cohort rows render
   * from the envelope's groups).
   */
  @Get("revenue/churn")
  @RequirePermissions("growth.analytics.view")
  async churn(
    @Req() request: Request,
    @Query() query: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const input = churnQuerySchema.parse(query);
    const outcome = await withTenant(PLATFORM_TENANT_ID, async () =>
      this.runs.run({
        reportKey: "growth.churn-cohorts",
        params: { fromMonth: input.from, toMonth: input.to, locale: input.locale },
        ctx: await platformRunContext(identity),
      }),
    );
    return envelope({ runId: outcome.runId, result: outcome.result });
  }
}

/**
 * The growth console's own RunContext (the operator plane — the quota
 * controller's platformRunContext precedent verbatim): the PLATFORM
 * tenant (the run row's own register, the D-18 class) + the operator's
 * own session permission set (the route's guard already proved
 * growth.analytics.view) + the platformDriven exemption marker (the
 * run-service's quota + telemetry seams read it — the operator's acts
 * are not tenant usage, and platform-driven runs never emit usage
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
