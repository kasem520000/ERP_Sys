/**
 * PHASE-057 (W-118 — T-03, CR-27): the analytics module — the BI & Analytics
 * plane's own Nest module (the governed-dataset builder surface; the KPI
 * engine, the scheduled delivery, the alerts, the shares, and the web
 * boards join in their own waves W-119…W-127).
 *
 * The module follows the integrations/communication conventions: the
 * AccountingModule import provides the NumberingService (the RD-/SC-/RA-/
 * KPI-/RS- numbering rides the platform's own atomic sequences — CC-03),
 * the controllers ride the session-plane guards, and the pg-boss queues
 * join with the jobs waves.
 *
 * PHASE-057 (W-119 — T-04): the KPI engine joins — the definitions CRUD +
 * the snapshot materialization sweep (the nightly pg-boss queue, the
 * degraded-boot discipline).
 *
 * PHASE-057 (W-120 — T-05): the scheduled delivery joins (THE F-7 CLOSURE)
 * — the schedules register through the communication module's 041 ports
 * (OutboxService + TemplateService — render-then-enqueue) and the files
 * module's artifact store (writeObject + the signed download URL); the
 * every-minute delivery sweep (the outbox-sweep shape) joins the queue
 * substrate with the degraded-boot discipline.
 *
 * PHASE-057 (W-121 — T-06): the report alerts join — the threshold-breach
 * conditions (the notifications module's InboxService — the 'analytics'
 * category + the communication module's preference-aware dispatcher) + the
 * every-five-minutes evaluation sweep (the scorecard-sweep shape).
 *
 * PHASE-057 (W-124 — T-09): the self-service dashboards join — the
 * widget-grid layouts (the resolution order user → role → empty on the
 * 0176 §4 axes) + the KPI tiles' honest snapshot reads + the report
 * widgets' runs riding the SAME BuilderService executor.
 *
 * PHASE-057 (W-125 — T-10): the comparison surface joins — the
 * side-by-side re-runs (the SAME runDefinition the builder board rides,
 * twice — the baseline + the alternate parameter sets) + the
 * decimal-safe variance table + the snapshot-annotations pinned on the
 * definitions' own 0176 annotations register.
 *
 * PHASE-057 (W-126 — T-11): the export + the shares join — the report
 * artifact export (the W-120 scheduled-artifact pipeline verbatim: the
 * pure projection + the reporting module's own renderers, CSV/XLSX/PDF)
 * and the scoped, expiring, read-only share tokens (the sealed-token law
 * — the plaintext shown ONCE; the 0181 pre-GUC projection carries the
 * PUBLIC resolve; the revoke is the honest terminal).
 *
 * PHASE-057 (W-127 — T-12): the saved views join — the per-user named
 * URL-filter sets (private by default, explicitly shareable; D-10) on
 * the SAME builder executor's closed catalog (a builder:<definition id>
 * surface must resolve — a view never pins a dead report); the routes
 * ride the SESSION self plane (the notifications precedent) with the
 * controller-level feature gate (the workflow/tasks precedent).
 */
import { Module, type OnModuleInit } from "@nestjs/common";

import { AccountingModule } from "../accounting/accounting.module";
import { NumberingService } from "../accounting/application/numbering-service";
import { CommunicationModule } from "../communication/communication.module";
import { TemplateService } from "../communication/application/template-service";
import { OutboxService } from "../communication/application/outbox/outbox-service";
import { PreferencesService } from "../communication/application/preferences-service";
import { FilesModule } from "../files/files.module";
import { FilesService } from "../files/api/files";
import { NotificationsModule } from "../notifications/notifications.module";
import { InboxService } from "../notifications/application/inbox-service";
import { BuilderService } from "./application/builder-service";
import { KpiService } from "./application/kpi-service";
import { ScheduleService } from "./application/schedule-service";
import { AlertService } from "./application/alert-service";
import { DashboardService } from "./application/dashboard-service";
import { ComparisonService } from "./application/comparison-service";
import { ReportExportService } from "./application/report-export-service";
import { ShareService } from "./application/share-service";
import { ViewService } from "./application/view-service";
import { AnalyticsController } from "./presentation/analytics.controller";
import { KpiController } from "./presentation/kpi.controller";
import { ScheduleController } from "./presentation/schedule.controller";
import { AlertController } from "./presentation/alert.controller";
import { DashboardController } from "./presentation/dashboard.controller";
import { ComparisonController } from "./presentation/comparison.controller";
import { ExportController } from "./presentation/export.controller";
import { ShareController } from "./presentation/share.controller";
import { PublicShareController } from "./presentation/public-share.controller";
import { ViewController } from "./presentation/view.controller";
import { getBoss } from "../../infra/jobs/boss";
import { registerKpiSnapshotSweepJob } from "./infrastructure/kpi-snapshot-sweep.job";
import { registerScheduleDeliverySweepJob } from "./infrastructure/schedule-delivery-sweep.job";
import { registerAlertEvalSweepJob } from "./infrastructure/report-alert-eval-sweep.job";

@Module({
  imports: [
    AccountingModule,
    CommunicationModule,
    FilesModule,
    NotificationsModule,
  ],
  controllers: [
    AnalyticsController,
    KpiController,
    ScheduleController,
    AlertController,
    DashboardController,
    ComparisonController,
    ExportController,
    ShareController,
    PublicShareController,
    ViewController,
  ],
  providers: [
    {
      provide: BuilderService,
      useFactory: (numbering: NumberingService) => new BuilderService(numbering),
      inject: [NumberingService],
    },
    {
      provide: KpiService,
      useFactory: (numbering: NumberingService) => new KpiService(numbering),
      inject: [NumberingService],
    },
    {
      // W-120: the schedules register rides the 041 ports (the render-
      // then-enqueue delivery) + the files store (the artifact + the
      // signed URL) + the builder executor (the scheduled run).
      provide: ScheduleService,
      useFactory: (
        numbering: NumberingService,
        builder: BuilderService,
        templates: TemplateService,
        outbox: OutboxService,
        files: FilesService,
      ) => new ScheduleService(numbering, builder, templates, outbox, files),
      inject: [NumberingService, BuilderService, TemplateService, OutboxService, FilesService],
    },
    {
      // W-121: the report alerts ride the notifications module's inbox
      // (the 'analytics' category) + the communication module's
      // preference-aware dispatcher (the 041 hub's own matrix).
      provide: AlertService,
      useFactory: (
        numbering: NumberingService,
        inbox: InboxService,
        preferences: PreferencesService,
      ) => new AlertService(numbering, inbox, preferences),
      inject: [NumberingService, InboxService, PreferencesService],
    },
    {
      // W-124: the dashboards ride the SAME builder executor (the widget
      // runs) + the SAME KPI service (the tiles' snapshot reads) — the
      // DATA-SLOT law, never a parallel execution path.
      provide: DashboardService,
      useFactory: (builder: BuilderService, kpis: KpiService) =>
        new DashboardService(builder, kpis),
      inject: [BuilderService, KpiService],
    },
    {
      // W-125: the comparison surface rides the SAME builder executor
      // (both sides' re-runs) — the DATA-SLOT law, never a parallel path;
      // the annotations pin on the definitions' own register.
      provide: ComparisonService,
      useFactory: (builder: BuilderService) => new ComparisonService(builder),
      inject: [BuilderService],
    },
    {
      // W-126: the export rides the SAME builder executor (the run ledger
      // row) + the files store (the artifact + the signed URL) — the
      // W-120 scheduled-artifact pipeline verbatim, never a parallel
      // render path.
      provide: ReportExportService,
      useFactory: (builder: BuilderService, files: FilesService) =>
        new ReportExportService(builder, files),
      inject: [BuilderService, FilesService],
    },
    {
      // W-126: the shares ride the numbering engine (the RS- officials) +
      // the SAME builder executor (the public resolve's read-only render
      // under the share's own tenant).
      provide: ShareService,
      useFactory: (numbering: NumberingService, builder: BuilderService) =>
        new ShareService(numbering, builder),
      inject: [NumberingService, BuilderService],
    },
    {
      // W-127: the saved views ride the SAME builder executor (the
      // closed-catalog law at the builder:<definition id> seam — a view
      // never pins a dead report); NO numbering (the register's own key is
      // the (tenant, user, surface, name) unique — D-10's named-set law).
      provide: ViewService,
      useFactory: (builder: BuilderService) => new ViewService(builder),
      inject: [BuilderService],
    },
  ],
  exports: [BuilderService, KpiService, ScheduleService, AlertService, DashboardService, ComparisonService, ReportExportService, ShareService, ViewService],
})
export class AnalyticsModule implements OnModuleInit {
  constructor(
    private readonly kpis: KpiService,
    private readonly schedules: ScheduleService,
    private readonly alerts: AlertService,
  ) {}

  async onModuleInit(): Promise<void> {
    // PHASE-057 (W-119 — T-04): the KPI snapshot nightly sweep (02:20 UTC)
    // — the degraded-boot discipline (a registration failure never takes
    // the module down; the schedule is an idempotent replace).
    await registerKpiSnapshotSweepJob(getBoss(), this.kpis).catch((error) => {
      void error;
    });
    // PHASE-057 (W-120 — T-05): the scheduled-delivery minute sweep (the
    // F-7 closure's own engine) — the same degraded-boot discipline.
    await registerScheduleDeliverySweepJob(getBoss(), this.schedules).catch((error) => {
      void error;
    });
    // PHASE-057 (W-121 — T-06): the report-alert evaluation sweep (*/5)
    // — the same degraded-boot discipline.
    await registerAlertEvalSweepJob(getBoss(), this.alerts).catch((error) => {
      void error;
    });
  }
}
