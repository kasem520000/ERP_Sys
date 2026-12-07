/**
 * PHASE-057 (W-118 — T-03, CR-27): the analytics module — the BI & Analytics
 * plane's own Nest module (the governed-dataset builder surface; the KPI
 * engine, the scheduled delivery, the alerts, the shares, and the web
 * boards join in their own waves W-119…W-127).
 *
 * The module follows the integrations/communication conventions: the
 * AccountingModule import provides the NumberingService (the RD-/SC-/RA-/
 * KPI-/RS- numbering rides the platform's own atomic sequences — CC-03),
 * the controller rides the session-plane guards, and the pg-boss queues
 * join with the jobs waves.
 */
import { Module } from "@nestjs/common";

import { AccountingModule } from "../accounting/accounting.module";
import { NumberingService } from "../accounting/application/numbering-service";
import { BuilderService } from "./application/builder-service";
import { AnalyticsController } from "./presentation/analytics.controller";

@Module({
  imports: [AccountingModule],
  controllers: [AnalyticsController],
  providers: [
    {
      provide: BuilderService,
      useFactory: (numbering: NumberingService) => new BuilderService(numbering),
      inject: [NumberingService],
    },
  ],
  exports: [BuilderService],
})
export class AnalyticsModule {}
