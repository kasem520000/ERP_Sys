import { Inject, Module, type OnModuleInit } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { FilesModule } from "../files/files.module";
import { ReportingModule } from "../reporting/reporting.module";
import { BackupService } from "./application/backup-service";
import { ExportService } from "./application/export-service";
import { QuotaService } from "./application/quota-service";
import { registerAutoDrillSweepJob } from "./infrastructure/auto-drill.job";
import { registerBackupRunJob } from "./infrastructure/backup.job";
import { registerExportRunJob } from "./infrastructure/export.job";
import { registerQuotaSweepJob } from "./infrastructure/quota-sweep.job";
import { JobsConsoleService } from "./application/jobs-console-service";
import { PlatformBackupController } from "./presentation/backup.controller";
import { PlatformExportController } from "./presentation/export.controller";
import { PlatformJobsController } from "./presentation/jobs.controller";
import { PlatformQuotaController } from "./presentation/quota.controller";

/**
 * PHASE-059 (W-154 — T-02, CR-29/H-19, dated 2026-12-09): THE PLATFORM
 * OPERATIONS MODULE — the first service wave over the W-153 foundation:
 * the per-tenant backup/restore plane (the documented snapshot catalog —
 * the T-03 export substrate shared; the recorded drill with the
 * end-to-end timings; H-19's honest closure). The later 059 waves join
 * this module as they ship (the exports W-155 · the quotas W-157 · the
 * jobs console W-159 · the sandboxes W-161 · the finops/archival W-167).
 *
 * PHASE-059 (W-155 — T-03, CR-29/TB-32): the export bundle plane joins —
 * the portability register (`tenant_export_jobs`: JSON + CSV per class
 * over the SAME documented catalog, the manifest version, the
 * entity-counts evidence) + the download presign + the reconstruction
 * path over the SAME restore machinery (the substrate-shared law: one
 * catalog, one restore path, two registers).
 *
 * PHASE-059 (W-156 — T-04, CR-29/PL-16/G-14): the auto-DR verification
 * drills join — the scheduled sweep (`platform.auto-drill-sweep`,
 * Sundays 03:10 UTC) re-runs the SAME recorded-drill machinery per
 * ACTIVE tenant against its latest COMPLETED snapshot, and the drift
 * verdict / failed run ALERT through the notification center under the
 * 'platform' category (migration 0196's first writer, the same-increment
 * law). No new console routes: the drill rows are the SAME register the
 * existing platform.backups family reads.
 *
 * PHASE-059 (W-157 — T-05): the quota engine joins (the enforcement
 * seams + the usage sweep + the console acts + the warning ladder);
 * the jobs console W-159 · the sandboxes W-161 · the finops/archival
 * W-167 join this module as they ship.
 *
 * PHASE-059 (W-159 — T-07, CR-29/PL-05): THE JOBS CONSOLE joins — the
 * platform-OPERATOR surface over pg-boss (the queue of record): the
 * queue board (the catalog + the live per-state counts), the
 * dead-letter inspection (the FAILED rows — the engine's own failure
 * record), and THE RETRY ACT (pg-boss's own API surface, never a raw
 * UPDATE on boss tables; every act audited on the platform ledger).
 * The engine itself is NEVER modified (the phase doc §2's fence);
 * the console is feature-gated at the web plane on platform.ops_console
 * + permission-gated on the 0195-seeded platform.jobs key (matrix §3.35).
 *
 * The layer rules carried: the stores-before pattern (the registers'
 * ONLY writers live in infrastructure); the queue of record is pg-boss
 * (the engine itself NEVER modified — the phase doc §2's fence); the
 * audit trail rides the AuditModule's platform ledger; the artifacts
 * ride the FilesModule's sealed write path (never a widened upload
 * allow-list). This module NEVER posts (ledger-free by design — the
 * snapshot/export paths only READ business rows; the restore/rebuild
 * paths only INSERT into FRESH targets; the red line §6.3).
 */
@Module({
  imports: [AuditModule, FilesModule, ReportingModule],
  controllers: [
    // PHASE-059 (W-154 — T-02): the backup console's session-plane
    // family on the 0195-seeded platform.backups key (matrix §3.35;
    // platform_admin only — the 0060 law; ROUTE_PERMISSIONS 1,562 →
    // 1,567 in the same increment).
    PlatformBackupController,
    // PHASE-059 (W-155 — T-03): the export console's session-plane
    // family on the 0195-seeded platform.exports key (matrix §3.35;
    // platform_admin only; ROUTE_PERMISSIONS 1,567 → 1,572 in the same
    // increment — the portability register + the presigned download).
    PlatformExportController,
    // PHASE-059 (W-157 — T-05): the quota console's session-plane family
    // on the 0195-seeded platform.quotas key (+ the backup-history
    // export on platform.backups) — matrix §3.35; platform_admin only;
    // ROUTE_PERMISSIONS 1,572 → 1,577 in the same increment.
    PlatformQuotaController,
    // PHASE-059 (W-159 — T-07): the jobs console's session-plane family
    // on the 0195-seeded platform.jobs key (matrix §3.35; platform_admin
    // only — the 0060 law; ROUTE_PERMISSIONS 1,577 → 1,581 in the same
    // increment — the queue board + the dead-letter inspection + the
    // audited retry act).
    PlatformJobsController,
  ],
  providers: [
    // PHASE-059 (W-154 — T-02, D-02): the backup/restore service — the
    // snapshot export, the restore path, and the recorded drill with
    // the end-to-end timings (ledger-free by design, the red line
    // §6.3).
    BackupService,
    // PHASE-059 (W-155 — T-03, D-03): the export bundle service — the
    // portability register's job (JSON + CSV per class, the manifest
    // version, the entity-counts evidence) + the download presign +
    // the reconstruction path (ledger-free by design, the red line
    // §6.3).
    ExportService,
    // PHASE-059 (W-157 — T-05, D-05): the quota engine — the enforcement
    // seams (the 055 limiter + the report-run + the upload-issuance
    // paths) + the usage sweep (the storage/documents reconciliation
    // from the files substrate's own truth) + the console acts + the
    // warning ladder (the `platform` category's quota bands).
    QuotaService,
    // PHASE-059 (W-159 — T-07, D-07): the jobs console service — the
    // boss schema's own reads (the queue board + the dead-letter
    // inspection) + the retry act through pg-boss's own API surface,
    // every act audited on the platform ledger.
    JobsConsoleService,
  ],
  exports: [BackupService, ExportService, QuotaService, JobsConsoleService],
})
export class PlatformOpsModule implements OnModuleInit {
  constructor(
    @Inject(BackupService) private readonly backups: BackupService,
    @Inject(ExportService) private readonly exports: ExportService,
    @Inject(QuotaService) private readonly quotas: QuotaService,
  ) {}

  async onModuleInit(): Promise<void> {
    // PHASE-059 (W-154 — T-02): the backup worker transport — the
    // retention-sweep's own degraded-boot discipline verbatim (a
    // registration failure never takes the module down; the job row is
    // the record, the queue the transport).
    await registerBackupRunJob(this.backups).catch(() => undefined);
    // PHASE-059 (W-155 — T-03): the export worker transport — the backup
    // queue's own twin (the same degraded-boot discipline verbatim).
    await registerExportRunJob(this.exports).catch(() => undefined);
    // PHASE-059 (W-156 — T-04): the auto-DR verification sweep — the
    // scheduled lane (Sundays 03:10 UTC) launching the SAME recorded
    // drills through the SAME worker queue (the sweep's own
    // degraded-boot discipline verbatim; the alerting rides the drill's
    // own outcome under the 'platform' category — migration 0196).
    await registerAutoDrillSweepJob(this.backups).catch(() => undefined);
    // PHASE-059 (W-157 — T-05, D-05): the quota usage sweep — the daily
    // scheduled reconciliation (the storage/documents axes recomputed
    // from the files substrate + the monthly window reset + the warning
    // ladder; the same degraded-boot discipline verbatim).
    await registerQuotaSweepJob(this.quotas).catch(() => undefined);
  }
}
