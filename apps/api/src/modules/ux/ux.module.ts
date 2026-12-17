import { Module, type OnModuleInit } from "@nestjs/common";

import { JobsService } from "../../infra/jobs/boss";
import { getBoss } from "../../infra/jobs/boss";
import { PartnersModule } from "../partners/partners.module";
import { PartnerService } from "../partners/application/partner-service";
import { PayrollModule } from "../payroll/payroll.module";
import { UiPreferencesController } from "./presentation/ui-preferences.controller";
import { UiPreferencesService } from "./application/ui-preferences-service";
import { TenantBrandingController } from "./presentation/tenant-branding.controller";
import { TenantBrandingService } from "./application/tenant-branding-service";
import { BulkOperationsController } from "./presentation/bulk-operations.controller";
import {
  BULK_JOB_ENQUEUER_TOKEN,
  BulkOperationsService,
  type BulkJobEnqueuer,
} from "./application/bulk-operations-service";
import { registerBulkOperationsJob } from "./infrastructure/bulk-operations.job";
import { DocumentDraftsController } from "./presentation/document-drafts.controller";
import { DocumentDraftsService } from "./application/document-drafts-service";
import { RecordPlaneController } from "./presentation/record-plane.controller";
import { RecordPlaneService } from "./application/record-plane-service";
import { PrintStudioController } from "./presentation/print-studio.controller";
import { PrintStudioService } from "./application/print-studio-service";
import { RealtimeController } from "./presentation/realtime.controller";
import { RealtimeGateway } from "./presentation/realtime.gateway";
import { GuidanceController } from "./presentation/guidance.controller";
import { GuidanceService } from "./application/guidance-service";
// PHASE-065 (W-278 — T-11, D-18): the public changelog feed + the trust
// authoring console over the 062 changelog_entries register (the 0246
// definer projection + the withTenant(PLATFORM_TENANT_ID) authoring lane).
import { PublicChangelogController } from "./presentation/public-changelog.controller";
import { TrustChangelogConsoleController } from "./presentation/trust-changelog-console.controller";
import { TrustChangelogService } from "./application/trust-changelog-service";
import { LocalePacksController } from "./presentation/locale-packs.controller";
import { LocalePacksService } from "./application/locale-packs-service";
import { SyncConflictsController } from "./presentation/sync-conflicts.controller";
import { SyncConflictsService } from "./application/sync-conflicts-service";
import { MapsController } from "./presentation/maps.controller";
import { MapsService } from "./application/maps-service";
import { CommunicationModule } from "../communication/communication.module";
import { AuditModule } from "../audit/audit.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { FilesModule } from "../files/files.module";

/**
 * UX module (PHASE-062; CR-32): the UX Excellence & Document Design
 * family's API plane. W-210 opens it with the UI PREFERENCES self-plane
 * (the theme/numerals/density persistence — TB-01/OA-01); W-211 adds
 * the white-label branding plane (TB-03); W-212 adds THE BULK
 * OPERATIONS plane (FD-01 — the L1-21 batch-operations home: the
 * intersection law, the pg-boss runner with live progress, the
 * reversal-only undo). The later waves (the master plan's ledger)
 * extend this module: the list framework (W-213), the record plane
 * (W-216), the print studio (W-218), the realtime channel (W-220),
 * the guidance plane (W-221), the locales (W-222).
 *
 * The self-planes (preferences) hold NO permission key of their own
 * (SESSION_ROUTES — the least-privilege floor); the bulk plane's
 * runner family gates on ux.bulk-operations.execute (the 0228-seeded
 * key) + the ux.excellence_suite flag, and every op's OWN key is
 * checked at the service floor at submit AND re-checked at execution.
 *
 * W-220 (T-12 — D-11) adds THE REALTIME CHANNEL: the WS gateway
 * (the session-authenticated handshake — the same session plane as
 * HTTP, never a second auth) + the ticket/digest session routes. The
 * gateway is registered as a PROVIDER (the @nestjs/websockets law:
 * gateways are not controllers); the DigestService arrives through
 * the CommunicationModule import (the 041 substrate — PP-13's own
 * composition seam).
 *
 * The bulk executor composes the PARTNERS module's own service seam
 * (PartnerService.update/archive — the same act the single-row surface
 * performs, audit + CDC intact); the module import is the hr module's
 * cross-module-service precedent shape. The print studio (W-218)
 * composes the PAYROLL module's PayoutService.payslips READ seam the
 * same way (FD-23 — the audit's missing payslip template).
 *
 * W-222 (T-14 — D-13) adds THE LOCALE PACKS PLANE (H-23): the
 * pluggable additional-locale data register — the reads ride the
 * SESSION plane (the register + the render probe + the substrate
 * examples), the install/update/uninstall family gates on the
 * 0228-seeded platform.locales.manage key + the plan-gated
 * platform.theming.locales flag (CR-36 f, fail-closed at the
 * decorator). The packs are DATA, never dictionary keys (the
 * AR/EN parity boundary — the phase doc §4's own law).
 *
 * W-223 (T-15 — D-14) adds THE SYNC CONFLICT RESOLUTION SURFACES
 * (TB-34/OA-02): the conflict list over the EXISTING records (the
 * inbox_commands REJECTED rows) + the 0227 resolutions register +
 * the resolution act (KEEP_SERVER | KEEP_CLIENT | MANUAL_MERGE)
 * with its audit event — the sync-admin family's own key
 * (sync.settings.manage), NO new permission (the zero-drift law).
 *
 * W-224 (T-18 — D-15) adds THE MAPS PLANE (R-13 — the v3.2 trio's
 * second arm): the tile provider's PROVIDER-PORT disclosure (the
 * {z}/{x}/{y} template from the deployment env ONLY — never a
 * hard-coded third-party dependency; unset → tileUrl: null → the
 * web map degrades to the list view honestly) + the route-points
 * composition (the tenant's geocoded customer points over the
 * EXISTING distribution substrate + the without-location
 * disclosure) — the composition read rides the DISTRIBUTION
 * family's own key (distribution.routes.manage), NO new permission.
 */
@Module({
  imports: [PartnersModule, PayrollModule, AuditModule, NotificationsModule, FilesModule, CommunicationModule],
  controllers: [
    UiPreferencesController,
    TenantBrandingController,
    BulkOperationsController,
    DocumentDraftsController,
    RecordPlaneController,
    PrintStudioController,
    RealtimeController,
    GuidanceController,
    PublicChangelogController,
    TrustChangelogConsoleController,
    LocalePacksController,
    SyncConflictsController,
    MapsController,
  ],
  providers: [
    UiPreferencesService,
    TenantBrandingService,
    BulkOperationsService,
    DocumentDraftsService,
    RecordPlaneService,
    PrintStudioService,
    RealtimeGateway,
    GuidanceService,
    TrustChangelogService,
    LocalePacksService,
    SyncConflictsService,
    MapsService,
    {
      provide: BULK_JOB_ENQUEUER_TOKEN,
      useFactory: (jobs: JobsService): BulkJobEnqueuer => {
        return async (input) => {
          await jobs.publish(input.queue, input.payload as never, { jobId: input.jobId });
        };
      },
      inject: [JobsService],
    },
  ],
})
export class UxModule implements OnModuleInit {
  constructor(private readonly partnerService: PartnerService) {}

  /** The bulk runner's registration (D-05 — the pg-boss queue
   * `ux.bulk-operations`; degraded-boot: the .catch keeps a boss-less
   * boot (the DB specs) green — the hr-expiry precedent). */
  async onModuleInit(): Promise<void> {
    await registerBulkOperationsJob(getBoss(), this.partnerService).catch(() => undefined);
  }
}
