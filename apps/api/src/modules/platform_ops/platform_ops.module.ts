import { Inject, Module, type OnModuleInit } from "@nestjs/common";

import { AuditModule } from "../audit/audit.module";
import { FilesModule } from "../files/files.module";
import { TenancyModule } from "../tenancy/tenancy.module";
// PHASE-060 (W-189 — T-16, dated 2026-12-12 — THE GATES WAVE'S OWN
// STRUCTURAL FIX): the quota console's report-engine dependency
// re-pointed DOWN from the full ReportingModule to the extracted
// ReportingCoreModule (RunService + ExportService alone — the engine;
// the W-186 portal edge's indirect Sales → PlatformOps → Reporting →
// Sales cycle broken at its root: the registry/queries plane stays in
// the upper ReportingModule and platform_ops never imports it —
// DEPENDENCY_RULES §2.1's own letter, «cyclic needs move responsibility
// down», disclosed at audit-evidence/phase060-w189/).
import { ReportingCoreModule } from "../reporting/reporting-core.module";
import { BackupService } from "./application/backup-service";
import { ExportService } from "./application/export-service";
import { QuotaService } from "./application/quota-service";
import { SandboxExpiryService } from "./application/sandbox-expiry-service";
// PHASE-065 (W-280 — T-13, D-20): the sandbox→paid conversion wizard's
// service — the dry-run verification + the cutover through the EXISTING
// provisioning seam (EntitlementsService from the imported TenancyModule
// — the lifecycle-service edge the module already carries).
import { SandboxConversionService } from "./application/sandbox-conversion-service";
import { StatusService } from "./application/status-service";
import { SupportService } from "./application/support-service";
import { KbService } from "./application/kb-service";
import { SystemHealthService } from "./application/health-service";
import { FinopsService } from "./application/finops-service";
import { ArchivalService } from "./application/archival-service";
import { registerAutoDrillSweepJob } from "./infrastructure/auto-drill.job";
import { registerBackupRunJob } from "./infrastructure/backup.job";
import { registerExportRunJob } from "./infrastructure/export.job";
import { registerQuotaSweepJob } from "./infrastructure/quota-sweep.job";
import { registerSandboxExpirySweepJob } from "./infrastructure/sandbox-expiry.job";
import { registerArchivalRunJob } from "./infrastructure/archival.job";
import { JobsConsoleService } from "./application/jobs-console-service";
import { PlatformBackupController } from "./presentation/backup.controller";
import { PlatformExportController } from "./presentation/export.controller";
import { PlatformJobsController } from "./presentation/jobs.controller";
import { PlatformQuotaController } from "./presentation/quota.controller";
import { PlatformSandboxesController } from "./presentation/sandboxes.controller";
import { PlatformStatusController } from "./presentation/status.controller";
import { PublicStatusController } from "./presentation/status-public.controller";
import { PublicSupportController } from "./presentation/public-support.controller";
import { PublicKbController } from "./presentation/public-kb.controller";
import { PlatformSupportConsoleController } from "./presentation/support-console.controller";
import { SystemHealthController } from "./presentation/health.controller";
import { PlatformFinopsController } from "./presentation/finops.controller";
import { PlatformArchivalController } from "./presentation/archival.controller";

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
 * PHASE-059 (W-161 — T-09, CR-29/PL-08, D-09): THE SANDBOX LIFECYCLE
 * joins — the auto-expiry sweep (pg-boss, the 0112 isolate class: the
 * three acts per expired sandbox — the lifecycle service's own rule-6
 * suspend with NO actor, the platform-category notice on the platform
 * tenant's center, the demo-data cleanup through the EXTRACTED
 * offboarding substrate) + the `platform.sandboxes` console board (the
 * 0060 plane's live state + the purge evidence; the 040 provisioning
 * surface stands untouched).
 *
 * PHASE-059 (W-162 — T-10, CR-29/PL-19, D-10): THE STATUS/SLA SURFACES
 * join — the public status page's read (the 0198 pre-session SECURITY
 * DEFINER projections — the show_publicly floor AT the function; the
 * public lane has NO write path anywhere) + the incident ops console
 * (the components register + the incidents feed's manual entry + the
 * forward-only lifecycle ladder + the append-with-stamp timeline,
 * every act audited on the platform ledger — `platform.status.*`).
 *
 * PHASE-059 (W-163 — T-11, CR-29/PL-20, D-11/D-12): THE SUPPORT PORTAL
 * + KB join — the public submission (the in-house anti-bot: the
 * signed-timestamp challenge + the honeypot + the per-IP limiters; the
 * show-once thread token, hash-only at rest) + the append-only public
 * threading (the 0199 projections — the SPAM moderation floor AT the
 * function) + the agent workspace (the board, the thread inspection,
 * the assignment, the status ladder, the first-response SLA stamp —
 * every act audited) + the public bilingual KB (the published-only
 * read, the designed counters) + the authoring/moderation console
 * (the DRAFT create + the review ladder — the author audit trail).
 *
 * PHASE-059 (W-167 — T-15, CR-29/PL-12 + PL-17/TB-33): THE FINOPS +
 * ARCHIVAL join — the cloud-billing ingestion (the documented CSV
 * shape, idempotent on the natural key, append-only evidence) with
 * the per-tenant/module allocation views (the four-axis-mean split
 * over the W-157 quota counters) + the cold-storage archival policy
 * plane (the documented export-catalog classes, the cutoff derived
 * at the DB's own clock, the erp.archive/1 cold bundle over the
 * snapshot substrate, the restore-note act against a byte-verified
 * artifact — ZERO delete paths, the INV-042 discipline carried).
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
  imports: [AuditModule, FilesModule, ReportingCoreModule, TenancyModule],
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
    // PHASE-059 (W-161 — T-09): the sandbox lifecycle console's read on
    // the 0195-seeded platform.sandboxes key (matrix §3.35; platform_admin
    // only; ROUTE_PERMISSIONS 1,581 → 1,582 — the board; the 040
    // provisioning routes stand untouched on their own key).
    // PHASE-065 (W-280 — T-13, D-20): the console gains the conversion
    // wizard's pair (the dry-run preview + the cutover act —
    // ROUTE_PERMISSIONS 1,818 → 1,820; the same platform.sandboxes key,
    // zero new permission keys).
    PlatformSandboxesController,
    // PHASE-059 (W-162 — T-10): the status ops console's session-plane
    // family on the 0195-seeded platform.status key (matrix §3.35;
    // platform_admin only — the 0060 law; ROUTE_PERMISSIONS 1,582 →
    // 1,589 in the same increment — the two boards + the five acts).
    PlatformStatusController,
    // PHASE-059 (W-162 — T-10): the PUBLIC status page's ONE read — the
    // pre-session class (PUBLIC_ROUTES 22 → 23; the 0198 definer
    // projections carry the visibility floors; rate-limited per the
    // public-plans precedent — never an implicit exemption).
    PublicStatusController,
    // PHASE-059 (W-163 — T-11): the PUBLIC support portal + the public
    // KB — the pre-session class (PUBLIC_ROUTES 23 → 30: the challenge,
    // the submission, the thread read, the requester reply, the KB
    // list, the KB article, the helpful vote — every row rate-limited,
    // the registry-declared surface; the 0199 definer projections
    // carry the SPAM/review-ladder floors).
    PublicSupportController,
    PublicKbController,
    // PHASE-059 (W-163 — T-11): the support + KB consoles — the
    // session-plane family on the 0195-seeded platform.support +
    // platform.kb keys (matrix §3.35; platform_admin only — the 0060
    // law; ROUTE_PERMISSIONS 1,589 → 1,597 in the same increment —
    // the tickets board + the thread + the three ticket acts + the
    // KB board + the two article acts).
    PlatformSupportConsoleController,
    // PHASE-059 (W-164 — T-12, D-13): the TENANT plane's ONE derived
    // read — the system-health panel (SESSION_ROUTES 41 → 42, the
    // BR-039 derived-only pattern: every tenant member reads their own
    // aggregate; NO permission key, NO platform leak; the anonymous +
    // tenant-less shapes render the UnauthenticatedError floor).
    SystemHealthController,
    // PHASE-059 (W-167 — T-15, PL-12): the FinOps console's session-plane
    // family on the 0195-seeded platform.finops key (matrix §3.35;
    // platform_admin only — the 0060 law; ROUTE_PERMISSIONS 1,597 →
    // 1,600 in the same increment — the ingestion act + the allocation
    // board + the evidence page).
    PlatformFinopsController,
    // PHASE-059 (W-167 — T-15, PL-17/TB-33): the archival console's
    // session-plane family on the 0195-seeded platform.archival key
    // (matrix §3.35; platform_admin only; ROUTE_PERMISSIONS 1,600 →
    // 1,605 in the same increment — the policy create + the register
    // board + the cancel + the download + the restore-note act).
    PlatformArchivalController,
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
    // PHASE-059 (W-161 — T-09, D-09): the sandbox-expiry service — the
    // three acts (the rule-6 suspend through the ONE lifecycle service
    // with NO actor · the platform-category notice · the demo-data
    // cleanup through the extracted offboarding substrate) + the
    // console board read.
    SandboxExpiryService,
    // PHASE-065 (W-280 — T-13, D-20): the sandbox→paid conversion
    // service — the platform console's guided migration act (the dry-run
    // verification + the cutover through the EXISTING provisioning seam
    // — EntitlementsService rides the TenancyModule import the
    // lifecycle service already opened; the module dependency direction
    // stands: platform_ops → tenancy, never the reverse).
    SandboxConversionService,
    // PHASE-059 (W-162 — T-10, D-10): the status/SLA service — the public
    // page's read (the 0198 definer projections) + the console's acts
    // (the component create/update, the incident manual entry, the
    // forward-only ladder transitions, the append-with-stamp timeline —
    // every act audited on the platform ledger).
    StatusService,
    // PHASE-059 (W-163 — T-11, D-11): the support portal service — the
    // public submission + the append-only threading + the agent
    // workspace's acts (the ladder + the assignment + the agent reply
    // with the first-response SLA stamp — every act audited).
    SupportService,
    // PHASE-059 (W-163 — T-11, D-12): the KB service — the public
    // bilingual published read (the designed counters) + the
    // authoring/moderation acts (the DRAFT create + the review ladder —
    // the author audit trail).
    KbService,
    // PHASE-059 (W-164 — T-12, D-13): the system-health service — the
    // derived panel (the queues' honest aggregate + the active published
    // notices + the caller's own quota usage; the reuse law: the quota
    // detail's own read + the 0198 public incidents lane + this wave's
    // own boss-catalog aggregate).
    SystemHealthService,
    // PHASE-059 (W-167 — T-15, PL-12, D-17): the FinOps service — the
    // cloud-billing ingestion over the documented CSV shape
    // (validation-first, idempotent on the natural key) + the
    // allocation board (the four-axis-mean split of the shared pool,
    // exact minor-unit math) + the evidence page (the register read in
    // the caller's chosen scope).
    FinopsService,
    // PHASE-059 (W-167 — T-15, PL-17/TB-33, D-18): the archival service
    // — the cold-storage policy plane (the class-catalog membership,
    // the cutoff derived at the DB's own clock, the cold bundle over
    // the snapshot substrate, the artifact discipline, the restore-note
    // act against a byte-verified artifact; ZERO delete paths — the
    // INV-042 discipline carried).
    ArchivalService,
  ],
  exports: [
    BackupService,
    ExportService,
    QuotaService,
    JobsConsoleService,
    SandboxExpiryService,
    StatusService,
    SupportService,
    KbService,
    ArchivalService,
  ],
})
export class PlatformOpsModule implements OnModuleInit {
  constructor(
    @Inject(BackupService) private readonly backups: BackupService,
    @Inject(ExportService) private readonly exports: ExportService,
    @Inject(QuotaService) private readonly quotas: QuotaService,
    @Inject(SandboxExpiryService) private readonly sandboxExpiry: SandboxExpiryService,
    @Inject(ArchivalService) private readonly archival: ArchivalService,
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
    // PHASE-059 (W-161 — T-09, D-09): the sandbox-expiry sweep — the
    // scheduled lane (daily 02:45 UTC) running the three acts per
    // expired sandbox (the rule-6 suspend + the platform notice + the
    // demo-data cleanup; the same degraded-boot discipline verbatim;
    // the 040 provisioning plane stands untouched).
    await registerSandboxExpirySweepJob(this.sandboxExpiry).catch(() => undefined);
    // PHASE-059 (W-167 — T-15, D-18): the archival worker transport —
    // the on-demand cold-run lane (the policy create enqueues; the
    // worker seals the cold bundle through the SAME implementation the
    // DB spec drives; the export queue's own degraded-boot discipline
    // verbatim; the pg-boss engine itself never modified).
    await registerArchivalRunJob(this.archival).catch(() => undefined);
  }
}
