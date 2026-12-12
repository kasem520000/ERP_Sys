import { Module } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { FilesModule } from "../files/files.module";
import { JobsService } from "../../infra/jobs/boss";
import { RunService } from "./application/run-service";
import {
  REPORT_JOB_ENQUEUER_TOKEN,
  type ReportJobEnqueuer,
} from "./application/run-service";
import { ExportService } from "./application/export/export-service";

/**
 * PHASE-060 (W-189 — T-16, dated 2026-12-12 — THE GATES WAVE'S OWN
 * STRUCTURAL FIX, the depcruise no-circular law's own letter: «cyclic
 * needs move responsibility down»): THE REPORTING ENGINE, EXTRACTED.
 *
 * THE CYCLE THIS BREAKS (disclosed in full at
 * audit-evidence/phase060-w189/ and at the three module fix sites): the
 * W-186 portal edge (SalesModule → PlatformOpsModule, the dispute arm
 * routing onto the 059 support pipeline) closed an INDIRECT three-module
 * cycle — Sales → PlatformOps → Reporting → Sales — that the full-AppModule
 * boots crashed on (UndefinedModuleException: ReportingModule's
 * imports[7] read the SalesModule binding mid-evaluation) and depcruise
 * flags (no-circular, DEPENDENCY_RULES §2.1). The platform_ops quota
 * console needs ONLY the run/export ENGINE (RunService + ExportService —
 * the quota-usage evidence export drives the report engine), NEVER the
 * full registry plane (whose queries import every module's services —
 * the loop's own closing edge). So the engine moves DOWN into this core
 * module: dependency-lean (audit + files + the infra job queue only —
 * run-service's registry imports ride the contract FILES, never
 * services.ts), shared by both consumers:
 *
 *   PlatformOpsModule → ReportingCoreModule (the engine alone — the
 *   cycle's platform_ops→reporting edge re-pointed DOWN, the loop opened)
 *
 *   ReportingModule → ReportingCoreModule (the engine re-exported; the
 *   registry/queries/boot-validation stay in the upper module — every
 *   existing RunService/ExportService consumer keeps resolving through
 *   the ReportingModule re-export, zero consumer change)
 *
 * THE SEAM PRECEDENT (W-157's quota-seams, verbatim class): the seam
 * file "never imports the files module or the reporting module, so the
 * wrapped seams never cycle" — this module is the same law one level up.
 */
@Module({
  imports: [AuditModule, FilesModule],
  providers: [
    RunService,
    ExportService,
    {
      provide: REPORT_JOB_ENQUEUER_TOKEN,
      useFactory: (jobs: JobsService): ReportJobEnqueuer => {
        return async (input) => {
          await jobs.publish(input.queue, input.payload as never, { jobId: input.jobId });
        };
      },
      inject: [JobsService],
    },
    {
      provide: "REPORTING_RUN_SERVICE",
      useExisting: RunService,
    },
    {
      provide: "REPORTING_EXPORT_SERVICE",
      useExisting: ExportService,
    },
  ],
  exports: [RunService, ExportService, "REPORTING_RUN_SERVICE", "REPORTING_EXPORT_SERVICE"],
})
export class ReportingCoreModule {}
