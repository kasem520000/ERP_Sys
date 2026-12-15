import { randomInt } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NestFactory } from "@nestjs/core";

import { sql } from "drizzle-orm";

import { ensureTestDb, superuserClient, type TestDbState } from "../test-db";
import { AppModule } from "../../app.module";
import { WsAdapter } from "@nestjs/platform-ws";
import { closeDb } from "../../infra/db/client";
import { withPlatformScope, withTenant } from "../../infra/db/tenant-context";
import { stopBoss } from "../../infra/jobs/boss";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { FilesService } from "../../modules/files/api/files";
import { S3FilesStore } from "../../modules/files/infrastructure/s3-files.store";
import { SandboxService } from "../../modules/onboarding/application/sandbox-service";
import { PasswordService } from "../../modules/identity/application/password-service";
import { insertUser } from "../../modules/identity/infrastructure/identity.store";
import { SupportAccessService } from "../../modules/tenancy/application/support-access-service";
import { LifecycleService, PLATFORM_TENANT_ID } from "../../modules/tenancy/application/lifecycle-service";
import { SandboxExpiryService } from "../../modules/platform_ops/application/sandbox-expiry-service";
import {
  SANDBOX_DEMO_PURGED_AUDIT_ACTION,
  SANDBOX_EXPIRED_AUDIT_ACTION,
} from "../../modules/platform_ops/infrastructure/sandbox.store";

/**
 * PHASE-059 (W-161 — T-09, D-09, dated 2026-12-10) · the
 * sandbox-expiry sweep's own proof against the REAL embedded
 * PostgreSQL + the REAL 040 provisioning plane (the acceptance spine's
 * sandbox arm: «isolated sandbox tenant provisioning seeded by the
 * PHASE-040 demo loader, with expiry and auto-expiry cleanup»):
 *
 * - E1 THE CANDIDATES + THE THREE ACTS: a sandbox provisioned through
 *   the REAL SandboxService (the full demo seed), its expiry BACKDATED
 *   past now, the sweep runs → the tenant is SUSPENDED through the ONE
 *   lifecycle path (rule-6: every session cut), the platform-category
 *   notice lands on the PLATFORM tenant's own center (the audience
 *   that survives the cleanup), and the demo-seed data is DELETED
 *   through the offboarding substrate (0 tenant-owned rows — the
 *   substrate's own zero-rows verification) with the purge evidence on
 *   the platform audit ledger.
 * - E2 THE IDEMPOTENCY SEAL: the second sweep picks NOTHING (the
 *   suspended sandbox left the ACTIVE candidate set — never a second
 *   suspend).
 * - E3 THE HONEST DEGRADATION: MIGRATE_DATABASE_URL unset → the
 *   suspend + the notice still stand, the demo data WAITS (the
 *   destructive path never runs on the app pool), the console shows
 *   the honest state (suspended, NOT demoDataPurged).
 * - E4 THE BOARD: the platform.sandboxes console read carries the live
 *   state (status · expiry · the expired flag · the purge evidence
 *   folded from the platform audit ledger).
 * - E5 THE 040 FENCE: the un-expired sandbox stays ACTIVE + its demo
 *   data INTACT (the sweep touches ONLY the expired candidate).
 */

let app: Awaited<ReturnType<typeof NestFactory.create>> | undefined;
let state: TestDbState;
let service: SandboxExpiryService;
let platformAdminId: string;
const files = new FilesService(new S3FilesStore());

const provisioned: { tenantId: string; ownerUserId: string }[] = [];

async function provisionSandbox(name: string): Promise<{ tenantId: string }> {
  const sandboxes = app!.get(SandboxService);
  const result = (await sandboxes.provision(platformAdminId, {
    name,
    templateKey: "industry.retail",
    ownerEmail: `w161-${Date.now()}-${randomInt(1, 1e9)}@sandbox-expiry.test`,
    days: 1,
    maxUsers: 3,
  })) as { tenantId: string; ownerUserId: string };
  provisioned.push({ tenantId: result.tenantId, ownerUserId: result.ownerUserId });
  return { tenantId: result.tenantId };
}

async function backdateExpiry(tenantId: string): Promise<void> {
  const su = await superuserClient();
  await su.query(`UPDATE tenants SET sandbox_expires_at = now() - interval '2 days' WHERE id = $1`, [
    tenantId,
  ]);
  await su.end();
}

async function tenantOwnedRowCount(tenantId: string): Promise<number> {
  // The substrate's own verification shape: the branches row is the demo
  // seed's own footprint (every demo tenant seeds at least one branch).
  const su = await superuserClient();
  const result = await su.query<{ n: string }>(
    `SELECT count(*)::text AS n FROM branches WHERE tenant_id = $1`,
    [tenantId],
  );
  await su.end();
  return Number(result.rows[0]?.n ?? "0");
}

beforeAll(async () => {
  state = ensureTestDb();
  // PHASE-062 (W-220 — dated 2026-12-15, the W-226 harness catch): the realtime
  // gateway made the WS adapter mandatory at app.init() — the specs mount the
  // SAME adapter main.ts mounts (never the socket.io default).
  app = await NestFactory.create(AppModule, { logger: false });
  app.useWebSocketAdapter(new WsAdapter(app));
  await app.init();

  // A REAL platform operator (audit_events.actor_id is FK-bound to users —
  // the provisioning actor must exist; the platform-lifecycle pattern).
  const platformAdmin = await insertUser({
    email: `w161-platform-${Date.now()}@sandbox-expiry.test`,
    fullName: "Platform Operator",
    passwordHash: await new PasswordService().hashFromNewPassword("w161-operator-pass-9"),
    locale: "en",
    status: "ACTIVE",
  });
  platformAdminId = platformAdmin.id;

  const audit = new AuditService(new DrizzleAuditStore());
  const support = new SupportAccessService(audit);
  const lifecycle = new LifecycleService(audit, support);
  service = new SandboxExpiryService(audit, files, lifecycle);
}, 240_000);

afterAll(async () => {
  // The final sweep cleanup for any leftovers (the teardown discipline).
  try {
    if (state.migrateUrl !== "") {
      await service.sweep({ migrateUrl: state.migrateUrl });
    } else {
      await service.sweep({ migrateUrl: undefined });
    }
  } catch {
    // The teardown is best-effort — the harness drops the data dir.
  }
  await app?.close();
  await stopBoss();
  await closeDb();
});

describe("PHASE-059 W-161 — the sandbox auto-expiry sweep (D-09's three acts)", () => {
  it("E1 — an expired sandbox: the rule-6 suspend + the platform notice + the demo-data cleanup through the substrate", async () => {
    const { tenantId } = await provisionSandbox("W161 Expiry Drill A");
    expect(await tenantOwnedRowCount(tenantId)).toBeGreaterThan(0); // the demo seed landed.

    await backdateExpiry(tenantId);
    const result = await service.sweep({ migrateUrl: state.migrateUrl, now: new Date() });
    expect(result.checked).toBe(1);
    expect(result.suspended).toBe(1);
    expect(result.demoDataPurged).toBe(1);

    // THE SUSPEND (rule-6 through the ONE lifecycle path): the tenants row.
    const su = await superuserClient();
    const tenant = await su.query<{ status: string; expires_at: string }>(
      `SELECT status, sandbox_expires_at::text AS expires_at FROM tenants WHERE id = $1`,
      [tenantId],
    );
    expect(tenant.rows[0]?.status).toBe("SUSPENDED");
    await su.end();

    // THE NOTICE: the platform tenant's own center, category 'platform',
    // the dedupe key carrying the tenant (the audience that survives).
    await withTenant(PLATFORM_TENANT_ID, async (tx) => {
      const rows = await tx.execute<{
        category: string;
        severity: string;
        dedupe_key: string | null;
      }>(sql`
        SELECT category, severity, dedupe_key FROM notifications
        WHERE dedupe_key = ${`sandbox-expired-${tenantId}`}
      `);
      expect(rows.rows).toHaveLength(1);
      expect(rows.rows[0]?.category).toBe("platform");
      expect(rows.rows[0]?.severity).toBe("warning");
    });

    // THE CLEANUP: the demo-seed data gone through the substrate (the
    // zero-rows verification passed inside the sweep — the branches row
    // is the proof the surface reads).
    expect(await tenantOwnedRowCount(tenantId)).toBe(0);

    // THE AUDIT EVIDENCE (the sweep's own record — the offboarding
    // certificate deliberately NOT written: this is not the two-person flow).
    await withPlatformScope(async (tx) => {
      const expired = await tx.execute<{ action: string }>(sql`
        SELECT action FROM audit_events
        WHERE tenant_id IS NULL AND entity_id = ${tenantId} AND action = ${SANDBOX_EXPIRED_AUDIT_ACTION}
      `);
      expect(expired.rows).toHaveLength(1);
      const purged = await tx.execute<{ action: string }>(sql`
        SELECT action FROM audit_events
        WHERE tenant_id IS NULL AND entity_id = ${tenantId} AND action = ${SANDBOX_DEMO_PURGED_AUDIT_ACTION}
      `);
      expect(purged.rows).toHaveLength(1);
      const certificate = await tx.execute(sql`SELECT 1 FROM purged_tenants WHERE tenant_id_at_purge = ${tenantId}`);
      expect(certificate.rows).toHaveLength(0); // the flow's own record, never the sweep's.
    });
  });

  it("E2 — THE IDEMPOTENCY SEAL: the second sweep picks nothing (the suspended sandbox left the candidate set)", async () => {
    const result = await service.sweep({ migrateUrl: state.migrateUrl, now: new Date() });
    expect(result.checked).toBe(0);
    expect(result.suspended).toBe(0);
    expect(result.demoDataPurged).toBe(0);
  });

  it("E3 — THE HONEST DEGRADATION: no MIGRATE_DATABASE_URL → the suspend + the notice stand, the data waits", async () => {
    const { tenantId } = await provisionSandbox("W161 Degraded Drill B");
    await backdateExpiry(tenantId);
    const before = await tenantOwnedRowCount(tenantId);
    expect(before).toBeGreaterThan(0);

    const result = await service.sweep({ migrateUrl: "", now: new Date() });
    expect(result.suspended).toBe(1);
    expect(result.cleanupSkipped).toBe(1);
    expect(result.demoDataPurged).toBe(0);

    // The access is cut (the suspend stood)…
    const su = await superuserClient();
    const tenant = await su.query<{ status: string }>(`SELECT status FROM tenants WHERE id = $1`, [
      tenantId,
    ]);
    expect(tenant.rows[0]?.status).toBe("SUSPENDED");
    await su.end();
    // …and the data WAITS (the destructive path never ran on the app pool).
    expect(await tenantOwnedRowCount(tenantId)).toBe(before);

    // The board shows the honest state: suspended, NOT demoDataPurged.
    const board = (await service.listBoard(500)) as readonly {
      tenantId: string;
      status: string;
      demoDataPurged: boolean;
      expired: boolean;
    }[];
    const row = board.find((candidate) => candidate.tenantId === tenantId);
    expect(row).toBeDefined();
    expect(row?.status).toBe("SUSPENDED");
    expect(row?.expired).toBe(true);
    expect(row?.demoDataPurged).toBe(false);
  });

  it("E4 — THE BOARD: the purge evidence folds from the platform audit ledger", async () => {
    const board = (await service.listBoard(500)) as readonly {
      tenantId: string;
      name: string;
      status: string;
      expiresAt: string;
      maxUsers: number | null;
      ownerEmail: string | null;
      templateKey: string | null;
      expired: boolean;
      demoDataPurged: boolean;
    }[];
    const e1 = provisioned[0];
    expect(e1).toBeDefined();
    const purged = board.find((candidate) => candidate.tenantId === e1?.tenantId);
    expect(purged).toBeDefined();
    expect(purged?.status).toBe("SUSPENDED");
    expect(purged?.expired).toBe(true);
    expect(purged?.demoDataPurged).toBe(true);
    expect(purged?.maxUsers).toBe(3);
    expect(purged?.templateKey).toBe("industry.retail");
    expect(purged?.ownerEmail).toContain("@sandbox-expiry.test");
  });

  it("E5 — THE 040 FENCE: an un-expired sandbox stays ACTIVE with its demo data intact", async () => {
    const { tenantId } = await provisionSandbox("W161 Live Sandbox C");
    // NOT backdated — a live sandbox the sweep must never touch.
    const before = await tenantOwnedRowCount(tenantId);
    const result = await service.sweep({ migrateUrl: state.migrateUrl, now: new Date() });
    expect(result.checked).toBe(0);
    const su = await superuserClient();
    const tenant = await su.query<{ status: string }>(`SELECT status FROM tenants WHERE id = $1`, [
      tenantId,
    ]);
    expect(tenant.rows[0]?.status).toBe("ACTIVE");
    await su.end();
    expect(await tenantOwnedRowCount(tenantId)).toBe(before);
  });
});
