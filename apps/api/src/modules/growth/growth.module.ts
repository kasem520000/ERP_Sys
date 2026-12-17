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
 * PHASE-065 (W-272 — T-05): THE TELEMETRY — the emit service + the
 * tenant settings pair + THE SESSION INTERCEPTOR (mounted globally as
 * an APP_INTERCEPTOR through THIS module's providers — the smallest
 * diff: the repo's single existing interceptor mount is the
 * APP_INTERCEPTOR row; keeping this one in the family module leaves
 * app.module untouched, keeps the interceptor's TelemetryService
 * dependency local, and is order-independent by construction — record()
 * opens its OWN tenant UoW, never the request's transaction).
 *
 * The module's import law, amended ONCE and disclosed (W-272): the
 * family carries exactly ONE import — AuditModule (the ai.module's own
 * precedent for its settings writes; AuditModule imports NOTHING
 * itself, so the graph stays acyclic: TenancyModule imports GrowthModule
 * for the checkout hook's ReferralService injection; growth imports
 * neither tenancy nor reporting; the report-run seam binds the
 * TELEMETRY_EMITTER singleton by a ONE-WAY module import from the
 * reporting side, never a DI edge here).
 */
import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";

import { AuditModule } from "../audit/audit.module";
import { AuditService } from "../audit/application/audit.service";
import { TenantReferralController } from "./presentation/tenant-referral.controller";
import { PartnerConsoleController } from "./presentation/partner-console.controller";
import { PartnerPortalController } from "./presentation/partner-portal.controller";
import { TelemetrySettingsController } from "./presentation/telemetry-settings.controller";
import { ReferralService } from "./application/referral-service";
import { PartnerService } from "./application/partner-service";
import { PartnerPortalService } from "./application/partner-portal-service";
import { TelemetryService } from "./application/telemetry-service";
import { TelemetrySessionInterceptor } from "./infrastructure/telemetry-session.interceptor";

@Module({
  imports: [AuditModule],
  controllers: [
    TenantReferralController,
    PartnerConsoleController,
    PartnerPortalController,
    TelemetrySettingsController,
  ],
  providers: [
    ReferralService,
    PartnerService,
    PartnerPortalService,
    // The audited settings instance (the factory injects the existing
    // trail's service; the emit-only TELEMETRY_EMITTER singleton lives
    // at the application module's own scope for the non-Nest seams).
    {
      provide: TelemetryService,
      useFactory: (audit: AuditService) => new TelemetryService(audit),
      inject: [AuditService],
    },
    // THE GLOBAL SESSION INTERCEPTOR (the module.activity arm) — the
    // APP_INTERCEPTOR mount, order-independent by construction.
    { provide: APP_INTERCEPTOR, useClass: TelemetrySessionInterceptor },
  ],
  exports: [ReferralService, PartnerService, PartnerPortalService, TelemetryService],
})
export class GrowthModule {}
