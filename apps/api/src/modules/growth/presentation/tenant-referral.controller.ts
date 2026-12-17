import { Controller, Get, Inject } from "@nestjs/common";

import { envelope } from "../../../infra/http/envelope";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { ReferralService } from "../application/referral-service";

/**
 * PHASE-065 (W-269 — T-02, CR-35) — the tenant referral read: the
 * referrer's own code board + the credit balance fold + the recent
 * ledger history (grants + applications) on ONE surface (the billing
 * page's referral card feeds from it). Read-only by design — the code
 * register's write acts live on the platform console plane
 * (growth.referrals.manage, its own waves per the keys-seed-first law).
 */
@Controller("api/v1/tenancy/referral")
export class TenantReferralController {
  constructor(
    @Inject(ReferralService) private readonly referrals: ReferralService,
  ) {}

  /**
   * GET /api/v1/tenancy/referral — the tenant's own referral summary.
   * Permission tenancy.subscription.manage (the billing home's own key —
   * the referral card is the billing plane's member surface) + the
   * growth.referrals entitlement flag (the all-plans reading, 0239).
   */
  @Get()
  @RequirePermissions("tenancy.subscription.manage")
  @RequireFeature("growth.referrals")
  async summary(): Promise<unknown> {
    return envelope(await this.referrals.tenantSummary());
  }
}
