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
 */
import { Module, type OnModuleInit } from "@nestjs/common";

import { AccountingModule } from "../accounting/accounting.module";
import { NumberingService } from "../accounting/application/numbering-service";
import { CommunicationModule } from "../communication/communication.module";
import { TemplateService } from "../communication/application/template-service";
import { OutboxService } from "../communication/application/outbox/outbox-service";
import { FilesModule } from "../files/files.module";
import { FilesService } from "../files/api/files";
import { BuilderService } from "./application/builder-service";
import { KpiService } from "./application/kpi-service";
import { ScheduleService } from "./application/schedule-service";
import { AnalyticsController } from "./presentation/analytics.controller";
import { KpiController } from "./presentation/kpi.controller";
import { ScheduleController } from "./presentation/schedule.controller";
import { getBoss } from "../../infra/jobs/boss";
import { registerKpiSnapshotSweepJob } from "./infrastructure/kpi-snapshot-sweep.job";
import { registerScheduleDeliverySweepJob } from "./infrastructure/schedule-delivery-sweep.job";

@Module({
  imports: [AccountingModule, CommunicationModule, FilesModule],
  controllers: [AnalyticsController, KpiController, ScheduleController],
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
  ],
  exports: [BuilderService, KpiService, ScheduleService],
})
export class AnalyticsModule implements OnModuleInit {
  constructor(
    private readonly kpis: KpiService,
    private readonly schedules: ScheduleService,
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
  }
}
