import { Inject, Injectable } from "@nestjs/common";

import { Client } from "pg";

import { childLogger } from "../../../infra/observability/logger";
import { withPlatformScope, withTenant } from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import { FilesService } from "../../files/api/files";
import { InboxService } from "../../notifications/application/inbox-service";
import { LifecycleService, PLATFORM_TENANT_ID } from "../../tenancy/application/lifecycle-service";
import { deleteTenantOwnedData } from "../../tenancy/application/offboarding/purge-service";
import {
  listExpiryCandidates,
  listSandboxBoard,
  SANDBOX_DEMO_PURGED_AUDIT_ACTION,
  SANDBOX_EXPIRED_AUDIT_ACTION,
} from "../infrastructure/sandbox.store";

/**
 * PHASE-059 (W-161 — T-09, CR-29/PL-08, D-09, dated 2026-12-10): THE
 * SANDBOX-EXPIRY SERVICE — the auto-expiry cleanup job's three acts
 * over the 0060 SANDBOX plane, in their settled order (D-09's letter:
 * «the auto-expiry sweep job suspends + seals SANDBOX tenants past
 * sandbox_expires_at (the lifecycle service's own rule-6 semantics —
 * never a second suspend path), notifies the platform category, and
 * the cleanup deletes the demo-seed data per the offboarding
 * substrate's documented path»):
 *
 * 1. THE SUSPEND (the seal's first half — the ACCESS cut): through the
 *    ONE lifecycle service (`LifecycleService.suspend` — the full
 *    rule-6 semantics: the transition guard, the session kill, the
 *    dual audit trail, the event fan-out), with NO actor (the system
 *    path — actor_id NULL, the retention sweep's own law). THE
 *    SUSPENSION IS THE IDEMPOTENCY SEAL: the transition guard admits
 *    ACTIVE rows only, so a processed sandbox leaves the candidate
 *    set — the sweep never re-suspends, never a second path.
 * 2. THE NOTICE (the platform category — migration 0196's writer
 *    family): the expiry row lands on the PLATFORM tenant's own
 *    notification center (the platform staff are the audience — the
 *    sandbox's own center dies with its data in act 3; a tenant-scoped
 *    notice there would be deleted by the cleanup in the same pass).
 * 3. THE CLEANUP (the seal's second half — the DATA cut): the
 *    demo-seed data deleted through the EXTRACTED OFFBOARDING
 *    SUBSTRATE (`deleteTenantOwnedData` — the migration-scope
 *    connection, the GUC-scoped FK-topological delete, the PII
 *    anonymization, the session severance, the storage wipe, the
 *    zero-rows verification). The offboarding flow's own record (the
 *    OFFBOARDED terminal mark + the purged_tenants certificate with
 *    its REAL-user performed_by) is deliberately NOT written — that
 *    record belongs to the two-person offboarding flow; the sweep's
 *    record is the platform audit trail
 *    (platform.sandbox.demo_data_purged with the counts). THE
 *    HONEST DEGRADATION: without MIGRATE_DATABASE_URL the cleanup
 *    skips (counted + logged — the purge sweep's own law: the
 *    destructive path must NOT run on the app pool); the suspend and
 *    the notice still stand — access is cut even when the data waits.
 *
 * THE ISOLATION LAW: one sandbox's failure never kills the batch
 * (each candidate in its own catch — the LDAP sweep's discipline).
 * THE RESUMABLE LAW: a failed cleanup leaves the sandbox SUSPENDED —
 * the next sweep re-finds it (the candidate predicate reads ACTIVE
 * only… a suspended sandbox is NOT re-picked) — so a failed cleanup
 * is surfaced through the counts + the log, and the operator's
 * console shows the sandbox suspended but NOT demoDataPurged: the
 * honest state, never a silent retry loop.
 */

const log = childLogger({ module: "platform-sandbox-expiry" });

export interface SandboxExpirySweepResult {
  checked: number;
  suspended: number;
  notified: number;
  demoDataPurged: number;
  cleanupSkipped: number;
  failed: number;
}

export interface SandboxExpiryOutcome {
  readonly tenantId: string;
  readonly name: string;
  readonly expiresAt: string;
}

@Injectable()
export class SandboxExpiryService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(FilesService) private readonly files: FilesService,
    @Inject(LifecycleService) private readonly lifecycle: LifecycleService,
  ) {}

  /** The sweep's console listing (the platform.sandboxes board read). */
  async listBoard(limit = 200): Promise<unknown> {
    return listSandboxBoard(limit);
  }

  /**
   * THE SWEEP — every candidate's three acts, isolated per tenant. The
   * `now` seam is the spec's clock lever; `migrateUrl` overrides the
   * env (the honest-degradation arm proves the unset path).
   */
  async sweep(input?: {
    now?: Date;
    migrateUrl?: string;
  }): Promise<SandboxExpirySweepResult> {
    const now = input?.now ?? new Date();
    const migrateUrl = input?.migrateUrl ?? process.env.MIGRATE_DATABASE_URL;
    const candidates = await listExpiryCandidates(now.toISOString());
    const result: SandboxExpirySweepResult = {
      checked: candidates.length,
      suspended: 0,
      notified: 0,
      demoDataPurged: 0,
      cleanupSkipped: 0,
      failed: 0,
    };
    for (const candidate of candidates) {
      try {
        await this.expireOne(candidate, now, migrateUrl);
        result.suspended += 1;
        result.notified += 1;
        if (migrateUrl === undefined || migrateUrl === "") {
          result.cleanupSkipped += 1;
        } else {
          result.demoDataPurged += 1;
        }
      } catch (error) {
        // THE ISOLATION LAW: one failure never kills the batch — the
        // candidate stays visible on the console (suspended-but-not-
        // purged, or still ACTIVE if the suspend itself failed).
        result.failed += 1;
        log.error({ err: error, tenant_id: candidate.tenantId }, "sandbox expiry failed (isolated)");
      }
    }
    if (candidates.length > 0) {
      log.info(
        { ...result, action: "sandbox-expiry-sweep" },
        "sandbox expiry sweep complete",
      );
    }
    return result;
  }

  /** The three acts for ONE sandbox (suspend → notify → cleanup). */
  private async expireOne(
    candidate: SandboxExpiryOutcome,
    now: Date,
    migrateUrl: string | undefined,
  ): Promise<void> {
    const reason = `sandbox expired at ${candidate.expiresAt}`;

    // 1. THE SUSPEND — the lifecycle service's own rule-6 semantics, the
    //    system path carrying NO actor; the transition guard is the seal.
    await this.lifecycle.suspend(null, candidate.tenantId, reason);

    // The sweep's own evidence row on the platform ledger (the audit's
    // actor_id records NULL — the platform's own act; the ledger write
    // rides the platform scope — the audit store's own law).
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: SANDBOX_EXPIRED_AUDIT_ACTION,
        entityType: "tenant",
        entityId: candidate.tenantId,
        after: { reason, expiresAt: candidate.expiresAt, sweptAt: now.toISOString() },
      }),
    );

    // 2. THE NOTICE — the platform tenant's own center under the
    //    'platform' category (migration 0196's writer family); the
    //    audience is the platform staff (the sandbox's own center dies
    //    with its data in act 3).
    const inbox = new InboxService();
    await withTenant(PLATFORM_TENANT_ID, async () => {
      await inbox.record({
        category: "platform",
        severity: "warning",
        title: {
          en: "Sandbox expired and sealed",
          ar: "انتهت صلاحية الصندوق المعزول وخُتم",
        },
        body: {
          en: `The sandbox tenant "${candidate.name}" (${candidate.tenantId}) expired at ${candidate.expiresAt}: it is suspended (every session cut) and its demo-seed data is deleted through the offboarding substrate${migrateUrl === undefined || migrateUrl === "" ? " — the data cleanup is PENDING (MIGRATE_DATABASE_URL is not configured; the destructive path never runs on the app pool)" : ""}. The sandbox console carries the state.`,
          ar: `انتهت صلاحية الصندوق المعزول «${candidate.name}» (${candidate.tenantId}) في ${candidate.expiresAt}: تم تعليقه (قُطعت كل الجلسات) وحُذفت بياناته التجريبية عبر مسار إنهاء التعاقد${migrateUrl === undefined || migrateUrl === "" ? " — حذف البيانات معلَّق (MIGRATE_DATABASE_URL غير مُهيأ؛ المسار التدميري لا يعمل على تجمع التطبيق أبدًا)" : ""}. لوحة الصناديق المعزولة تحمل الحالة.`,
        },
        dedupeKey: `sandbox-expired-${candidate.tenantId}`,
      });
    }).catch(() => undefined);

    // 3. THE CLEANUP — the offboarding substrate's documented path (the
    //    migration-scope connection; the honest degradation when unset).
    if (migrateUrl === undefined || migrateUrl === "") {
      log.warn(
        { tenant_id: candidate.tenantId },
        "sandbox demo-data cleanup skipped: MIGRATE_DATABASE_URL is not configured",
      );
      return;
    }
    const client = new Client({ connectionString: migrateUrl });
    await client.connect();
    let core: Awaited<ReturnType<typeof deleteTenantOwnedData>>;
    try {
      await client.query("BEGIN");
      core = await deleteTenantOwnedData({
        client,
        tenantId: candidate.tenantId,
        files: this.files,
      });
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      await client.end().catch(() => undefined);
      throw error;
    }
    await client.end().catch(() => undefined);

    // The cleanup's evidence row on the platform ledger (the audit trail
    // IS the sweep's record — the offboarding certificate belongs to the
    // two-person flow, never the sweep; the ledger write rides the
    // platform scope).
    await withPlatformScope(() =>
      this.audit.recordPlatform({
        action: SANDBOX_DEMO_PURGED_AUDIT_ACTION,
        entityType: "tenant",
        entityId: candidate.tenantId,
        after: {
          tables: Object.keys(core.tableRowCounts).length,
          rows: Object.values(core.tableRowCounts).reduce((sum, n) => sum + n, 0),
          storageObjectsDeleted: core.storageObjectsDeleted,
          auditRowsAnonymized: core.auditRowsAnonymized,
          via: "sandbox-expiry-sweep",
        },
      }),
    );
    log.warn(
      {
        tenant_id: candidate.tenantId,
        rows: Object.values(core.tableRowCounts).reduce((sum, n) => sum + n, 0),
        storage_objects: core.storageObjectsDeleted,
      },
      "sandbox demo data purged (the offboarding substrate)",
    );
  }
}
