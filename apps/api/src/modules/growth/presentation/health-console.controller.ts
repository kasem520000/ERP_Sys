import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Query,
} from "@nestjs/common";

import { envelope } from "../../../infra/http/envelope";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { PlatformScope } from "../../../infra/auth/platform-scope.decorator";
import { HealthScoringService } from "../application/health-service";

/**
 * PHASE-065 (W-273 — T-06, CR-35/D-13, dated 2026-12-18): THE CUSTOMER
 * HEALTH CONSOLE — the platform-OPERATOR plane over the 0237 advisory
 * register: the manual all-tenants recompute act (the run-now — the
 * SAME implementation the scheduled sweep rides, the F-7 one-path law)
 * and the board read (the per-tenant scores with bands + flags, newest
 * computed first, the honest LIMIT).
 *
 * Every route on the 0239-seeded `growth.analytics.view` key (matrix
 * §3.41; the phase doc §4 law: platform_admin template ONLY — a tenant
 * user is 403 on every route here, by design) + @PlatformScope (the
 * console plane's GUC — the platform_ops controller pattern).
 * ROUTE_PERMISSIONS 1,802 → 1,804 (+2 — this wave's pair; zero new
 * keys — the 0239 seed already owns the key).
 *
 * ADVISORY ONLY (D-13, stated at the service's own header): the board's
 * scores are a customer-success lens — NEVER an entitlement input, NEVER
 * a billing input, NEVER a suspension trigger; no act here touches any
 * register but customer_health_scores. Reads carry no audit row (the
 * SLO precedent); the recompute act's evidence is the register itself
 * (the rows' computed_by + computed_at stamps — the quota run-now
 * precedent, and the computed_by CHECK-closed vocabulary carries the
 * act's lane, never an operator identity: the operator's platform
 * session is the console plane's own record).
 *
 * THE WAVE BOUNDARY (the work order's own fence): api only — the web
 * board rides W-275's dashboards wave (growth.customer-health on the
 * 057 framework), and the per-tenant MANUAL act stays the service's
 * own floor this wave (the W-270 finalize precedent — its console
 * route rides a later wave if the order wants it).
 */

/** The board's LIMIT query bound (the honest cap clamped at the
 * service — the loose wire shape here, the typed floor there). */
const HEALTH_BOARD_LIMIT_MAX = 200;

@Controller("api/v1/platform/growth")
@PlatformScope()
export class HealthConsoleController {
  constructor(
    @Inject(HealthScoringService) private readonly health: HealthScoringService,
  ) {}

  /**
   * THE MANUAL ALL-TENANTS RECOMPUTE ACT (the run-now): the same
   * per-tenant compute + upsert the scheduled sweep rides (computed_by
   * 'SWEEP' — the act is the sweep; the trigger is the operator's),
   * with the isolation law inside (one tenant's failure never kills
   * the batch). Returns the counts.
   */
  @Post("health/recompute")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("growth.analytics.view")
  async recompute(): Promise<{ data: unknown; meta: { requestId: string } }> {
    return envelope(await this.health.recomputeAll());
  }

  /** THE BOARD READ — the per-tenant scores with bands + flags, newest
   * computed first (LIMIT bounded; ?limit clamped 1..200, default 200). */
  @Get("health")
  @RequirePermissions("growth.analytics.view")
  async board(
    @Query("limit") limit?: string,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const parsed = limit === undefined ? NaN : Number.parseInt(limit, 10);
    const bound = Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, HEALTH_BOARD_LIMIT_MAX) : undefined;
    return envelope(await this.health.board(bound));
  }
}
