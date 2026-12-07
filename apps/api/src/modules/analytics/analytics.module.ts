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
 */
import { Module, type OnModuleInit } from "@nestjs/common";

import { AccountingModule } from "../accounting/accounting.module";
import { NumberingService } from "../accounting/application/numbering-service";
import { BuilderService } from "./application/builder-service";
import { KpiService } from "./application/kpi-service";
import { AnalyticsController } from "./presentation/analytics.controller";
import { KpiController } from "./presentation/kpi.controller";
import { getBoss } from "../../infra/jobs/boss";
import { registerKpiSnapshotSweepJob } from "./infrastructure/kpi-snapshot-sweep.job";

@Module({
  imports: [AccountingModule],
  controllers: [AnalyticsController, KpiController],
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
  ],
  exports: [BuilderService, KpiService],
})
export class AnalyticsModule implements OnModuleInit {
  constructor(private readonly kpis: KpiService) {}

  async onModuleInit(): Promise<void> {
    // PHASE-057 (W-119 — T-04): the KPI snapshot nightly sweep (02:20 UTC)
    // — the degraded-boot discipline (a registration failure never takes
    // the module down; the schedule is an idempotent replace).
    await registerKpiSnapshotSweepJob(getBoss(), this.kpis).catch((error) => {
      void error;
    });
  }
}
