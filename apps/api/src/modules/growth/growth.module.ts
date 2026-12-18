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
 * PHASE-065 (W-273 — T-06): THE HEALTH SCORING joins — the D-13
 * advisory engine (the three axes + the risk flags + the SWEEP/
 * MANUAL recomputes) + the platform console pair (the run-now act +
 * the board, on growth.analytics.view — ROUTE_PERMISSIONS 1,802 →
 * 1,804) + THE SWEEP JOB'S REGISTRATION (the pg-boss daily lane at
 * 05:45 UTC — this module now implements OnModuleInit, the CrmModule
 * precedent: the family registers its OWN queue through the infra
 * boss singleton, an infra import that is NOT a Nest module edge —
 * the ONE-IMPORT law below still holds: imports: [AuditModule]).
 *
 * PHASE-065 (W-274 — T-07): THE REVENUE CONSOLE joins — the pair that
 * drives the TWO FIRST PLATFORM-PLANE report contracts through the
 * reporting engine (D-14: the @PlatformScope console route + the
 * operator's own session + the platformDriven exemption — the
 * platform.quota-usage precedent's class; growth.revenue-overview +
 * growth.churn-cohorts, the run rows landing in the PLATFORM
 * tenant's register). THE ONE-IMPORT LAW AMENDED ONCE MORE, disclosed
 * (the W-189 precedent class verbatim: «cyclic needs move
 * responsibility down»): the module gains its SECOND import —
 * ReportingCoreModule, the dependency-lean ENGINE-ONLY extraction
 * (audit + files + the infra job queue — it imports neither growth
 * nor anything that imports growth, so the graph stays acyclic; the
 * 060 gates wave's own fix for the platform_ops→reporting edge,
 * re-pointed DOWN). The full registry plane (whose queries import
 * every module's services) is NEVER imported here — the growth
 * contracts' files are read through the registry's own static
 * modules, never a services.ts edge.
 *
 * PHASE-065 (W-275 — T-08): THE ADOPTION CONSOLE joins — the pair
 * that drives the platform-plane pair's second wave through the
 * reporting engine (growth.feature-adoption — the 0244 usage_events
 * definer fold; growth.customer-health — the W-273 advisory board
 * read, bounded 200, ADVISORY ONLY per D-13; the same @PlatformScope
 * + growth.analytics.view + platformDriven run-context pattern —
 * ROUTE_PERMISSIONS 1,806 → 1,808). No new imports: the engine edge
 * is the W-274 ReportingCoreModule one, the one-import law stands.
 *
 * PHASE-065 (W-276 — T-09, D-16): THE CAMPAIGNS + TIPS join — the
 * announcement campaign service (the authoring + the activate/retire
 * ladder + THE DELIVERY ACT through the 062 InboxService in-app leg
 * and the 041 outbox EMAIL leg — never a second notification engine)
 * + the tips engine (the FROZEN registry's evaluation at the session
 * surface) + the campaigns console API (@PlatformScope + the 0239-
 * seeded growth.campaigns.manage key, ROUTE_PERMISSIONS 1,808 → 1,812)
 * + the delivery sweep's registration (the daily 06:00 UTC lane —
 * this module's OnModuleInit now registers the family's SECOND
 * queue; the campaign substrate is instantiated INSIDE the service
 * (new InboxService + new OutboxService — the pos-sale-service
 * precedent), so NO new Nest module edge: the one-import law stands).
 *
 * PHASE-065 (W-281 — T-14): THE REFERRALS CONSOLE joins — the W-269
 * referral engine's own deferred console wave closes (the
 * referral-service header's own letter): the cross-tenant register
 * read through the 0248 SECURITY DEFINER projection (D-04) + the
 * generate act's pass-through to the W-269 service act (its own
 * withTenantOnTx lane — NO definer write) + the audited trail
 * (platform.referrals.generated), both routes on the 0239-seeded
 * growth.referrals.manage key under @PlatformScope —
 * ROUTE_PERMISSIONS 1,820 → 1,822. No new imports: the audit edge is
 * the standing AuditModule one (the ReferralConsoleService binds the
 * W-269 ReferralService locally — never a second generation engine,
 * the F-7 one-path law).
 *
 * The module's import law, amended ONCE and disclosed (W-272), then
 * amended a second time under the W-189 engine-down precedent
 * (W-274, above): the family carries exactly TWO imports —
 * AuditModule (the ai.module's own precedent for its settings writes;
 * AuditModule imports NOTHING itself, so the graph stays acyclic:
 * TenancyModule imports GrowthModule for the checkout hook's
 * ReferralService injection; growth imports neither tenancy nor the
 * upper reporting plane; the report-run seam binds the
 * TELEMETRY_EMITTER singleton by a ONE-WAY module import from the
 * reporting side, never a DI edge here) and ReportingCoreModule (the
 * engine alone, W-274).
 */
import { Inject, Module, type OnModuleInit } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";

import { AuditModule } from "../audit/audit.module";
import { AuditService } from "../audit/application/audit.service";
import { ReportingCoreModule } from "../reporting/reporting-core.module";
import { TenantReferralController } from "./presentation/tenant-referral.controller";
import { PartnerConsoleController } from "./presentation/partner-console.controller";
import { PartnerPortalController } from "./presentation/partner-portal.controller";
import { TelemetrySettingsController } from "./presentation/telemetry-settings.controller";
import { HealthConsoleController } from "./presentation/health-console.controller";
import { RevenueConsoleController } from "./presentation/revenue-console.controller";
import { AdoptionConsoleController } from "./presentation/adoption-console.controller";
import { CampaignConsoleController } from "./presentation/campaign-console.controller";
// PHASE-065 (W-279 — T-12, D-19): the feature-request voting board — the
// public lane (the 0247 definer functions) + the moderation console
// (growth.feedback.moderate).
import { PublicFeedbackController } from "./presentation/public-feedback.controller";
import { FeedbackConsoleController } from "./presentation/feedback-console.controller";
import { FeedbackService } from "./application/feedback-service";
import { TipsController } from "./presentation/tips.controller";
import { ReferralService } from "./application/referral-service";
import { PartnerService } from "./application/partner-service";
import { PartnerPortalService } from "./application/partner-portal-service";
import { TelemetryService } from "./application/telemetry-service";
import { HealthScoringService } from "./application/health-service";
import { CampaignService } from "./application/campaign-service";
import { TipsService } from "./application/tips-service";
import { TelemetrySessionInterceptor } from "./infrastructure/telemetry-session.interceptor";
import { registerGrowthHealthSweepJob } from "./infrastructure/health-sweep.job";
import { registerGrowthCampaignsSweepJob } from "./infrastructure/campaign-sweep.job";
// PHASE-065 (W-280 — T-13, D-20): the trial-expiry nudge lane — the frozen
// four-mark registry's daily pass (the campaign delivery pattern, the
// growth family's second scheduled outbound lane).
import { TrialNudgeService } from "./application/trial-nudge-service";
import { registerGrowthTrialNudgesSweepJob } from "./infrastructure/trial-nudge-sweep.job";
// PHASE-065 (W-281 — T-14): the referrals console — the W-269 engine's
// own deferred console wave (the 0248 register read + the audited
// generate pass-through, on growth.referrals.manage).
import { ReferralConsoleController } from "./presentation/referral-console.controller";
import { ReferralConsoleService } from "./application/referral-console-service";

@Module({
  imports: [AuditModule, ReportingCoreModule],
  controllers: [
    TenantReferralController,
    PartnerConsoleController,
    PartnerPortalController,
    TelemetrySettingsController,
    HealthConsoleController,
    RevenueConsoleController,
    AdoptionConsoleController,
    CampaignConsoleController,
    TipsController,
    PublicFeedbackController,
    FeedbackConsoleController,
    ReferralConsoleController,
  ],
  providers: [
    ReferralService,
    PartnerService,
    PartnerPortalService,
    // PHASE-065 (W-273 — T-06, D-13): the advisory health engine — the
    // three axes + the risk flags + the SWEEP/MANUAL recomputes + the
    // board read (dependency-free: the store + the tenant-context lanes
    // + the frozen module universe constant).
    HealthScoringService,
    // PHASE-065 (W-276 — T-09, D-16): the announcement campaign engine —
    // the authoring + the status ladder + THE DELIVERY ACT (the 062
    // in-app leg + the 041 EMAIL leg instantiated INSIDE the service —
    // never a Nest module edge) + the sweep lane + the tips engine (the
    // frozen registry's evaluation — both plain providers).
    CampaignService,
    TipsService,
    // PHASE-065 (W-280 — T-13, D-20): the trial-expiry nudge engine — the
    // frozen four-mark registry (T-7/T-3/T-1/T+0) + the daily delivery
    // pass through the 062 inbox + the 041 NUDGE outbox legs (the
    // campaign substrate instantiated INSIDE the service — never a Nest
    // module edge) + the sweep lane's registration below.
    TrialNudgeService,
    // PHASE-065 (W-279 — T-12, D-19): the feature-request voting board's
    // service — the public lane (the 0247 definer functions: the board
    // read + the submit + the vote) + the moderation ladder (the
    // status transitions + the spam hide, every act audited).
    FeedbackService,
    // PHASE-065 (W-281 — T-14): the referrals console's service — the
    // 0248 cross-tenant register read (D-04) + the audited generate
    // pass-through to the W-269 referral service act (never a second
    // generation engine — ONE path, the F-7 law).
    ReferralConsoleService,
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
  exports: [ReferralService, PartnerService, PartnerPortalService, TelemetryService, HealthScoringService, CampaignService],
})
export class GrowthModule implements OnModuleInit {
  constructor(
    @Inject(HealthScoringService) private readonly health: HealthScoringService,
    @Inject(CampaignService) private readonly campaigns: CampaignService,
    @Inject(TrialNudgeService) private readonly trialNudges: TrialNudgeService,
  ) {}

  /**
   * PHASE-065 (W-273 — T-06, D-13): THE HEALTH RECOMPUTE SWEEP'S
   * REGISTRATION — the daily 05:45 UTC advisory lane (the family's own
   * queue through the infra boss singleton; the same degraded-boot
   * discipline as every family sweep: a registration failure never
   * takes the module down, the next boot re-registers; the worker
   * entry runs the SAME implementation the console's run-now + the
   * specs drive — the F-7 one-path law).
   *
   * PHASE-065 (W-276 — T-09, D-16): THE CAMPAIGN DELIVERY SWEEP joins —
   * the daily 06:00 UTC lane (the scheduled campaigns activate at
   * their scheduled_at + the ACTIVE campaigns deliver, the same
   * degraded-boot discipline; the worker entry runs the SAME
   * implementation the console's manual acts drive — the F-7
   * one-path law).
   */
  async onModuleInit(): Promise<void> {
    await registerGrowthHealthSweepJob(this.health).catch(() => undefined);
    await registerGrowthCampaignsSweepJob(this.campaigns).catch(() => undefined);
    // PHASE-065 (W-280 — T-13, D-20): THE TRIAL-EXPIRY NUDGE SWEEP joins —
    // the daily 06:15 UTC lane (the frozen registry's four marks resolve
    // per trial through the day-granular window function; the same
    // degraded-boot discipline; the worker entry runs the SAME
    // implementation the specs drive — the F-7 one-path law).
    await registerGrowthTrialNudgesSweepJob(this.trialNudges).catch(() => undefined);
  }
}
