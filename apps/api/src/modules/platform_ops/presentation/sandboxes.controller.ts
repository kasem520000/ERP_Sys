import { Controller, Get, Inject } from "@nestjs/common";

import { envelope } from "../../../infra/http/envelope";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { PlatformScope } from "../../../infra/auth/platform-scope.decorator";
import { SandboxExpiryService } from "../application/sandbox-expiry-service";

/**
 * PHASE-059 (W-161 — T-09, D-09, dated 2026-12-10): THE SANDBOX
 * LIFECYCLE CONSOLE — the platform-OPERATOR read surface over the 0060
 * SANDBOX plane: every sandbox tenant with its live state (status ·
 * expiry · the quota cap · the owner contact · the template), the
 * expired flag, and the demo-data-purge evidence folded from the
 * platform audit ledger (the sweep's own record — `demoDataPurged`).
 *
 * THE 040 FENCE (D-09's letter: «the 040 provisioning surface stands
 * untouched»): the EXISTING `GET /api/v1/platform/sandbox-tenants`
 * route (the provisioning console on platform.subscriptions.manage)
 * is UNCHANGED — this board is a NEW route on the 0195-seeded
 * `platform.sandboxes` key (matrix §3.35; the 0060 law:
 * platform_admin ONLY). READS CARRY NO AUDIT ROW (the SLO precedent —
 * only state changes do; the sweep's own acts write the ledger).
 *
 * THE FEATURE GATE (the W-159 precedent verbatim): the API plane is
 * permission-gated (FeatureEntitlementsGuard returns true early on
 * @PlatformScope routes); the ENTITLEMENT key bites at the WEB plane
 * — the NAV_ITEMS row carries BOTH gates (featureKey
 * platform.ops_console + permission platform.sandboxes — matrix
 * §3.35's documented divergence).
 *
 * THE EXPIRY SEAM IS NOT HERE: the sweep is the pg-boss lane
 * (infrastructure/sandbox-expiry.job.ts — the 0112 isolate class);
 * the console never triggers it (the scheduled lane + the spec's own
 * `sweep()` lever are the acts; an operator-triggered expiry is NOT
 * a bound surface — the 040 extend path doesn't exist and the plan's
 * fence stays).
 */
@Controller("api/v1/platform")
export class PlatformSandboxesController {
  constructor(
    @Inject(SandboxExpiryService) private readonly sandboxes: SandboxExpiryService,
  ) {}

  @Get("sandboxes")
  @PlatformScope()
  @RequirePermissions("platform.sandboxes")
  async list(): Promise<unknown> {
    return envelope(await this.sandboxes.listBoard());
  }
}
