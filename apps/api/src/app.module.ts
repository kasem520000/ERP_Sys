import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";

import { HealthController } from "./health/health.controller";
import { ReadinessService } from "./health/readiness.service";
import { InfrastructureModule } from "./infra/infra.module";
import { RequestIdMiddleware } from "./infra/observability/request-id.middleware";
import { SessionMiddleware } from "./infra/auth/session.middleware";
import { SecurityHeadersMiddleware } from "./infra/http/security-headers.middleware";
import { TenantRateLimitMiddleware } from "./infra/http/tenant-rate-limit.middleware";
// PHASE-059 (W-168 — T-16, D-19): the tenant session-plane IP allowlist
// gate (the 055 exact-match precedent extended to the session plane).
import { TenantIpAllowlistMiddleware } from "./infra/http/tenant-ip-allowlist.middleware";
import { MetricsMiddleware } from "./infra/http/metrics.middleware";
import { PermissionsGuard } from "./infra/auth/permissions.guard";
import { TenantContextInterceptor } from "./infra/context/tenant-context.interceptor";
import { ErrorModelFilter } from "./infra/http/error.filter";
import { IdempotencyKeyGuard } from "./infra/http/idempotency.guard";
import { AuditModule } from "./modules/audit/audit.module";
import { FilesModule } from "./modules/files/files.module";
import { IdentityModule } from "./modules/identity/identity.module";
import { NotificationsModule } from "./modules/notifications/notifications.module";
import { ConfigurationModule } from "./modules/configuration/configuration.module";
import { TenancyModule } from "./modules/tenancy/tenancy.module";
import { PartnersModule } from "./modules/partners/partners.module";
import { ItemsModule } from "./modules/items/items.module";
import { AccountingModule } from "./modules/accounting/accounting.module";
import { TreasuryModule } from "./modules/treasury/treasury.module";
import { TaxModule } from "./modules/tax/tax.module";
import { InventoryModule } from "./modules/inventory/inventory.module";
import { PurchasingModule } from "./modules/purchasing/purchasing.module";
import { FixedAssetsModule } from "./modules/fixed_assets/fixed_assets.module";
// PHASE-050 (W-25, dated 2026-11-23): the quality module (QMS, CR-20 — the
// specifications plane + the NCR engine with G-62's write-off).
import { QualityModule } from "./modules/quality/quality.module";
// PHASE-051 (W-34, dated 2026-11-25): the trade module (FTL, CR-21 — the LC
// engine with G-64's postings + BR-105's trade-expiry-sweep, the SIXTH
// standing isolate).
import { TradeModule } from "./modules/trade/trade.module";
// PHASE-052 (W-44, dated 2026-11-27): the workflow module (CR-22 — the
// engine core: the gateway binding + the assignee-notification email
// leg; no controllers yet — the routes land at W-47+).
import { WorkflowModule } from "./modules/workflow/workflow.module";
// PHASE-055 (W-83 — T-03): the Public API & Webhooks Platform module — the
// tenant API keys (INV-040), the scopes, the rate limits, the OUTBOUND
// webhook engine, the CDC change streams, and the BI feeds.
import { ApiPlatformModule } from "./modules/api_platform/api_platform.module";
// PHASE-056 (W-99 — T-04, DR-002 RESOLVED): the payments module — the
// payment-links rail's adapter set behind the payments port (Moyasar the
// production candidate + the sandboxed candidates).
import { PaymentsModule } from "./modules/payments/payments.module";
// PHASE-056 (W-104 — T-09, D-10): the integrations module — the commerce
// connections rail (the sealed-token OAuth store + the Salla/Zid/Shopify/
// WooCommerce adapters behind the PHASE-023 commerce-port + the connection
// health floor + the session-plane connection-management routes).
import { IntegrationsModule } from "./modules/integrations/integrations.module";
import { NotesModule } from "./modules/notes/notes.module";
import { InstallmentsModule } from "./modules/installments/installments.module";
// PHASE-028/029 (restored lineage): the budgeting + payroll modules.
import { BudgetingModule } from "./modules/budgeting/budgeting.module";
import { PayrollModule } from "./modules/payroll/payroll.module";
import { HrModule } from "./modules/hr/hr.module";
// PHASE-040: the data onboarding & migration toolkit (CR-10) — the seven-
// kind import engine + mapping wizard + saved mappings + adapters + demo
// data + sandbox provisioning.
import { OnboardingModule } from "./modules/onboarding/onboarding.module";
// PHASE-041: the communications hub (CR-11) — the channel-port adapters
// (BR-067) + provider config + the template substrate + the outbound
// ledger/pipeline + the preference matrix + the unified inbox + calendar.
import { CommunicationModule } from "./modules/communication/communication.module";
// PHASE-034: the consolidation module (ADR-0018 / DR-006 option A — the
// final roadmap phase, stage 11 / the Enterprise Depth gate).
import { ConsolidationModule } from "./modules/consolidation/consolidation.module";
import { SalesModule } from "./modules/sales/sales.module";
import { DistributionModule } from "./modules/distribution/distribution.module";
import { ManufacturingModule } from "./modules/manufacturing/manufacturing.module";
import { CrmModule } from "./modules/crm/crm.module";
import { CommissionsModule } from "./modules/sales/commissions.module";
import { ReportingModule } from "./modules/reporting/reporting.module";
import { AnalyticsModule } from "./modules/analytics/analytics.module";
import { PosModule } from "./modules/pos/pos.module";
// PHASE-062 (W-210 — T-02): the UX Excellence module opens with the UI
// preferences self-plane (the theme/numerals/density persistence).
import { UxModule } from "./modules/ux/ux.module";
import { SyncModule } from "./modules/sync/sync.module";
import { GovernanceModule } from "./modules/governance/governance.module";
import { PlatformOpsModule } from "./modules/platform_ops/platform_ops.module";
import { AiModule } from "./modules/ai/ai.module";
import { LocalizationModule } from "./modules/localization/localization.module";
// PHASE-065 (W-269 — T-02, CR-35): the growth module — the referral
// engine (the code→signup→credit→invoice loop). TenancyModule imports
// it too for the checkout hook's service injection (the same module
// instance — the NotificationsModule double-listing precedent).
import { GrowthModule } from "./modules/growth/growth.module";
// PHASE-066 (W-287 — T-02, CR-42): the IFRS module — the IAS 24
// related-party relation register (the typed taxonomy + the D-05
// evidence law + the SoD approval floor) + the RP transaction/balance
// derivation over the 054 TP extract feed (never a second extraction).
// ROUTE_PERMISSIONS 1,822 → 1,828 (this wave's six-route family).
import { IfrsModule } from "./modules/ifrs/ifrs.module";
import { AuditEventsController } from "./modules/audit/presentation/audit-events.controller";
import { FeatureEntitlementsGuard } from "./infra/auth/feature-entitlements.guard";
import { UsageLimitGuard } from "./infra/auth/usage-limit.guard";

/**
 * PHASE-007 module graph: the previous substrates + the accounting core —
 * the posting engine (ADR-0007), fiscal calendar, GL queries, manual +
 * recurring journals with approvals, numbering, opening-balances posting,
 * year-end close, and the AR/AP reconciliation framework. The
 * partner-subledger port binding lives in AccountingModule (Nest module
 * scoping) — see there for the seam rationale.
 */
@Module({
  imports: [
    InfrastructureModule,
    AuditModule,
    FilesModule,
    IdentityModule,
    NotificationsModule,
    ConfigurationModule,
    TenancyModule,
    PartnersModule,
    ItemsModule,
    AccountingModule,
    TreasuryModule,
    TaxModule,
    InventoryModule,
    PurchasingModule,
    FixedAssetsModule,
    QualityModule,
    // PHASE-051 (W-34): the trade module (the LC engine + the expiry
    // sweep) — after the quality module, the phase's own order.
    TradeModule,
    // PHASE-052 (W-44): the workflow module (the engine core + the
    // gateway binding) — after the trade module, the phase's own order.
    WorkflowModule,
    ApiPlatformModule,
    // PHASE-056 (W-99): the payments adapters registry (the DR-002 set).
    PaymentsModule,
    // PHASE-056 (W-104): the commerce connections rail (the sealed-token
    // OAuth store + the four platform adapters + the health floor).
    IntegrationsModule,
    NotesModule,
    InstallmentsModule,
    BudgetingModule,
    PayrollModule,
    HrModule,
    OnboardingModule,
    CommunicationModule,
    ConsolidationModule,
    SalesModule,
    DistributionModule,
    ManufacturingModule,
    CrmModule,
    CommissionsModule,
    ReportingModule,
    AnalyticsModule,
    PosModule,
    UxModule,
    SyncModule,
    // PHASE-058 (W-140 — T-08): the governance module — the DSR register
    // first (the GDPR/CCPA privacy plane); the later 058 waves join it.
    GovernanceModule,
    // PHASE-059 (W-154 — T-02): the platform operations module — the
    // per-tenant backup/restore plane over the W-153 foundation (the
    // documented snapshot catalog + the recorded drill with the
    // end-to-end timings — H-19's honest closure); the later 059
    // service waves join it.
    PlatformOpsModule,
    // PHASE-063 (W-236 — T-06): the localization module's first controller
    // plane — the season packs register (the family's pure services — the
    // Umm al-Qura calendar, the prayer hints, the Tafqeet platform — ride
    // other modules' seams; this wave's seasonal register owns the
    // family's routes under localization.seasons.manage).
    AiModule,
    LocalizationModule,
    // PHASE-065 (W-269 — T-02): the growth family opens with the referral
    // engine — the tenant referral read (ROUTE_PERMISSIONS 1,792 → 1,793)
    // + the service the register seam and the checkout hook ride.
    GrowthModule,
    // PHASE-066 (W-287 — T-02): the IFRS family opens with the IAS 24
    // related-party register + the disclosure derivation (the family's
    // first route family — ROUTE_PERMISSIONS 1,822 → 1,828).
    IfrsModule,
  ],
  controllers: [HealthController, AuditEventsController],
  providers: [
    ReadinessService,
    { provide: APP_FILTER, useClass: ErrorModelFilter },
    { provide: APP_GUARD, useClass: IdempotencyKeyGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_GUARD, useClass: FeatureEntitlementsGuard },
    { provide: APP_GUARD, useClass: UsageLimitGuard },
    { provide: APP_INTERCEPTOR, useClass: TenantContextInterceptor },
  ],
})
export class AppModule implements NestModule {
  /**
   * PHASE-024 (SECURITY_TEST_PLAN §3): the RLS denial canary — every 5
   * minutes, known-bad no-GUC counts over the crown-jewel tables; the
   * erp_rls_denials_total counter must stay 0 (any breach is auto-SEV-1).
   */
  async onModuleInit(): Promise<void> {
    try {
      const { getBoss } = await import("./infra/jobs/boss");
      const {
        SECURITY_RLS_CANARY_CRON,
        SECURITY_RLS_CANARY_QUEUE,
        runRlsCanary,
      } = await import("./infra/security/rls-canary");
      const boss = getBoss();
      await boss.createQueue(SECURITY_RLS_CANARY_QUEUE).catch(() => undefined);
      await boss.work(SECURITY_RLS_CANARY_QUEUE, async (jobs) => {
        for (let index = 0; index < jobs.length; index += 1) {
          await runRlsCanary();
        }
      });
      await boss
        .schedule(SECURITY_RLS_CANARY_QUEUE, SECURITY_RLS_CANARY_CRON, { system: true })
        .catch(() => undefined);
    } catch {
      // Worker-mode / no-queue environments: the canary also runs inside
      // the DB suite (the spec asserts 0 breaches on a seeded stack).
    }
  }

  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(RequestIdMiddleware)
      .forRoutes("*")
      // PHASE-025 T9b: the API golden-signals source (MONITORING §1) —
      // request/error counters + latency samples per route group into the
      // in-process registry (SF-024-021 substrate; the OTel exporter swap
      // picks the names up). Mounted right after the request-id scope so
      // both span the same requests; it never short-circuits.
      .apply(MetricsMiddleware)
      .forRoutes("*")
      // PHASE-024 T9: security headers run BEFORE anything that can
      // short-circuit a response (the session 423 gate, the tenant 429
      // below) — headers set before next() ride along on those too.
      .apply(SecurityHeadersMiddleware)
      .forRoutes("*")
      .apply(SessionMiddleware)
      .forRoutes("*")
      // PHASE-059 (W-168 — T-16, D-19): the per-tenant session-plane IP
      // allowlist — D-19's "enforced at the API boundary": an optional
      // tenant-level allowlist (empty = allow-all, never CIDR, clear
      // 403s). Registered in the SAME slot class as the tenant limiter
      // below (its OWN token-hash indexed lookup — order-independent of
      // SessionMiddleware) but BEFORE it: a refused source is not a
      // caller (the 055 law) — the 403 lands before any tenant budget
      // draws.
      .apply(TenantIpAllowlistMiddleware)
      .forRoutes("*")
      // PHASE-024 T5 (R-04): the per-tenant burst limiter. Registered
      // AFTER the session middleware block on purpose: it resolves the
      // tenant with its OWN indexed lookup (token-hash → active tenant),
      // so it is functionally order-independent of SessionMiddleware —
      // this slot just keeps the throttle as the last gate before the
      // guards, wrapping every tenant-scoped request with quota headers.
      .apply(TenantRateLimitMiddleware)
      .forRoutes("*");
  }
}
