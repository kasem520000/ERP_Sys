/**
 * PHASE-065 (W-269 — T-02, CR-35) — the growth family's module (the
 * ai.module registration shape): the referral engine's service +
 * tenant-plane read surface. The waves that follow register their own
 * surfaces here as they ship (W-270 the partner program, W-272 the
 * telemetry emit, …).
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
import { ReferralService } from "./application/referral-service";

@Module({
  imports: [],
  controllers: [TenantReferralController],
  providers: [ReferralService],
  exports: [ReferralService],
})
export class GrowthModule {}
