import { Inject, Module, type OnModuleInit } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { FilesModule } from "../files/files.module";
import { BackupService } from "./application/backup-service";
import { registerBackupRunJob } from "./infrastructure/backup.job";
import { PlatformBackupController } from "./presentation/backup.controller";

/**
 * PHASE-059 (W-154 — T-02, CR-29/H-19, dated 2026-12-09): THE PLATFORM
 * OPERATIONS MODULE — the first service wave over the W-153 foundation:
 * the per-tenant backup/restore plane (the documented snapshot catalog —
 * the T-03 export substrate shared; the recorded drill with the
 * end-to-end timings; H-19's honest closure). The later 059 waves join
 * this module as they ship (the exports W-155 · the quotas W-157 · the
 * jobs console W-159 · the sandboxes W-161 · the finops/archival W-167).
 *
 * The layer rules carried: the stores-before pattern (the register's
 * ONLY writers live in infrastructure); the queue of record is pg-boss
 * (the engine itself NEVER modified — the phase doc §2's fence); the
 * audit trail rides the AuditModule's platform ledger; the artifacts
 * ride the FilesModule's sealed write path (never a widened upload
 * allow-list). This module NEVER posts (ledger-free by design — the
 * snapshot path only READS business rows; the restore path only
 * INSERTS into a FRESH drill target; the red line §6.3).
 */
@Module({
  imports: [AuditModule, FilesModule],
  controllers: [
    // PHASE-059 (W-154 — T-02): the backup console's session-plane
    // family on the 0195-seeded platform.backups key (matrix §3.35;
    // platform_admin only — the 0060 law; ROUTE_PERMISSIONS 1,562 →
    // 1,567 in the same increment).
    PlatformBackupController,
  ],
  providers: [
    // PHASE-059 (W-154 — T-02, D-02): the backup/restore service — the
    // snapshot export, the restore path, and the recorded drill with
    // the end-to-end timings (ledger-free by design, the red line
    // §6.3).
    BackupService,
  ],
  exports: [BackupService],
})
export class PlatformOpsModule implements OnModuleInit {
  constructor(@Inject(BackupService) private readonly backups: BackupService) {}

  async onModuleInit(): Promise<void> {
    // PHASE-059 (W-154 — T-02): the backup worker transport — the
    // retention-sweep's own degraded-boot discipline verbatim (a
    // registration failure never takes the module down; the job row is
    // the record, the queue the transport).
    await registerBackupRunJob(this.backups).catch(() => undefined);
  }
}
