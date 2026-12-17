/**
 * PHASE-065 (W-269 — T-02, CR-35) — the growth family's module (the
 * ai.module registration shape): the referral engine's service +
 * tenant-plane read surface. The waves that follow register their own
 * surfaces here as they ship (W-272 the telemetry emit, …).
 *
 * PHASE-065 (W-270 — T-03): the partner program's service + the
 * platform console API (the reseller channel — the partner accounts,
 * the attribution/consent links, the commission statements).
 *
 * PHASE-065 (W-271 — T-04): THE PARTNER PORTAL — the public token login
 * + the consent-gated views (the 060 portal precedent's own scoped
 * plane; read-only by law — the console plane owns the writes).
 *
 * The module carries NO imports by design (the store pattern — the
 * growth store + the tenancy billing store are plain module imports,
 * never Nest dependencies), which keeps the module graph acyclic:
 * TenancyModule imports GrowthModule for the checkout hook's
 * ReferralService injection; growth NEVER imports tenancy (the settle
 * port binds the EXISTING payment path at the caller's seam — the
 * second-engine prohibition held structurally).
 */
import { Module } from "@nestjs/common";

import { TenantReferralController } from "./presentation/tenant-referral.controller";
import { PartnerConsoleController } from "./presentation/partner-console.controller";
import { PartnerPortalController } from "./presentation/partner-portal.controller";
import { ReferralService } from "./application/referral-service";
import { PartnerService } from "./application/partner-service";
import { PartnerPortalService } from "./application/partner-portal-service";

@Module({
  imports: [],
  controllers: [TenantReferralController, PartnerConsoleController, PartnerPortalController],
  providers: [ReferralService, PartnerService, PartnerPortalService],
  exports: [ReferralService, PartnerService, PartnerPortalService],
})
export class GrowthModule {}
