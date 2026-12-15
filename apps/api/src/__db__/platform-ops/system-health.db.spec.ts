import { randomInt } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NestFactory } from "@nestjs/core";

import { sql } from "drizzle-orm";

import { appClient, ensureTestDb, seedTenants, superuserClient, TENANT_A, TENANT_B } from "../test-db";
import { AppModule } from "../../app.module";
import { WsAdapter } from "@nestjs/platform-ws";
import { closeDb } from "../../infra/db/client";
import { withTenant } from "../../infra/db/tenant-context";
import { getBoss, startBoss, stopBoss } from "../../infra/jobs/boss";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PasswordService } from "../../modules/identity/application/password-service";
import { insertUser } from "../../modules/identity/infrastructure/identity.store";
import { FilesService } from "../../modules/files/api/files";
import { S3FilesStore } from "../../modules/files/infrastructure/s3-files.store";
import { QuotaService } from "../../modules/platform_ops/application/quota-service";
import { StatusService } from "../../modules/platform_ops/application/status-service";
import { SystemHealthService } from "../../modules/platform_ops/application/health-service";
import * as quotaStore from "../../modules/platform_ops/infrastructure/quota.store";

/**
 * PHASE-059 (W-164 — T-12, D-13, dated 2026-12-10) · the system-health
 * panel's own proof against the REAL embedded PostgreSQL + the REAL boss
 * catalog + the REAL 0193 registers + the REAL 0198 public lane (the
 * acceptance #6's arm: «System health panel for tenant admins (job lag,
 * queue depth, incident notices) — no cross-tenant internals»):
 *
 * - E1 THE QUEUES' HONEST AGGREGATE: real jobs enqueued on a dedicated
 *   queue (no worker — they stay pending) render the depth + the
 *   OLDEST-PENDING lag; the payload carries ONLY the aggregate axes
 *   (name/depth/failed/lag) — NEVER the payload body, NEVER the tenant
 *   id the boss rows themselves carry (the jobs-console payload
 *   discipline narrowed one step further).
 * - E2 THE OWN-QUOTA DERIVED READ: two tenants provisioned with
 *   DISTINCT rows + one tenant with NO row → the panel as A carries A's
 *   bands (never B's limits), the panel as B carries B's own, and the
 *   row-less tenant renders the honest null (never a fabricated
 *   zero-bands shape).
 * - E3 THE INCIDENT NOTICES: through the REAL status service acts — a
 *   published component's ACTIVE incident renders; the DARK component's
 *   incident NEVER; the RESOLVED incident drops from the notices (the
 *   0198 floor re-proven at this wave's read).
 * - E4 THE LEAK ATTACK (the RLS/derived-only law): erp_app with NO GUC
 *   reads 0 rows directly on the tenant-scoped register + the platform
 *   registers (the standing law re-proven at this wave's own rows);
 *   the withTenant(B) plane reads B's quota row only — A's row NEVER
 *   renders on B's side (the BR-039 derived-only law's own attack arm).
 */

let app: Awaited<ReturnType<typeof NestFactory.create>> | undefined;
let health: SystemHealthService;
let status: StatusService;
let operatorId: string;
let tenantNoRow: string;

const createdComponents: string[] = [];
const createdIncidents: string[] = [];
const QUEUE = `test.health-w164-${Date.now().toString(36)}`;

function uniqueKey(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${randomInt(0, 1_000_000).toString(36)}`;
}

beforeAll(async () => {
  ensureTestDb();
  // PHASE-062 (W-220 — dated 2026-12-15, the W-226 harness catch): the realtime
  // gateway made the WS adapter mandatory at app.init() — the specs mount the
  // SAME adapter main.ts mounts (never the socket.io default).
  app = await NestFactory.create(AppModule, { logger: false });
  app.useWebSocketAdapter(new WsAdapter(app));
  await app.init();

  // The REAL boss catalog (the queue of record's own tables).
  await startBoss();

  const su = await superuserClient();
  await seedTenants(su);
  // The row-less tenant (the honest-null arm).
  const rowless = await su.query<{ id: string }>(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES (gen_random_uuid(), 'W164 Rowless Tenant', 'مستأجر بلا سجل', 'SAR', 'SA', 'Asia/Riyadh')
     RETURNING id`,
  );
  tenantNoRow = rowless.rows[0]!.id;
  await su.end();

  // A REAL platform operator (the status acts' actor — audit_events.actor_id
  // is FK-bound to users).
  const operator = await insertUser({
    email: `w164-platform-${Date.now()}@health-ops.test`,
    fullName: "Health Platform Operator",
    passwordHash: await new PasswordService().hashFromNewPassword("w164-operator-pass-9"),
    locale: "en",
    status: "ACTIVE",
  });
  operatorId = operator.id;

  const audit = new AuditService(new DrizzleAuditStore());
  const files = new FilesService(new S3FilesStore());
  const quotas = new QuotaService(audit, files);
  health = new SystemHealthService(quotas);
  status = new StatusService(audit);

  // The two DISTINCT quota rows (A: report-runs 77; B: report-runs 42 —
  // the leak attack's own markers).
  for (const [tenantId, marker] of [
    [TENANT_A, 77],
    [TENANT_B, 42],
  ] as const) {
    await withTenant(tenantId, async (tx) => {
      await quotaStore.ensureRow(tx);
    });
    const su2 = await superuserClient();
    await su2.query(`UPDATE tenant_quotas SET report_runs_monthly_limit = $2 WHERE tenant_id = $1`, [
      tenantId,
      marker,
    ]);
    await su2.end();
  }
}, 240_000);

afterAll(async () => {
  const su = await superuserClient();
  try {
    // The wave's own rows (incidents first — the FK RESTRICT).
    for (const incidentId of createdIncidents) {
      await su.query(`DELETE FROM status_incidents WHERE id = $1`, [incidentId]);
    }
    for (const componentId of createdComponents) {
      await su.query(`DELETE FROM status_components WHERE id = $1`, [componentId]);
    }
    await su.query(`DELETE FROM tenants WHERE id = $1`, [tenantNoRow]);
    await su.query(`DELETE FROM users WHERE id = $1`, [operatorId]);
  } catch {
    // Best-effort — the harness drops the data dir.
  }
  await su.end();
  await app?.close();
  await stopBoss();
  await closeDb();
});

describe("PHASE-059 W-164 — the system-health panel (D-13's derived-only law)", () => {
  it("E1 — THE QUEUES' HONEST AGGREGATE: the depth + the oldest-pending lag render; the payload carries ONLY the aggregate axes", async () => {
    // Two real pending jobs on the dedicated queue (no worker — they
    // stay created): one 130s old (the lag), one fresh.
    const boss = getBoss();
    await boss.createQueue(QUEUE);
    const payloadA = { tenantId: TENANT_A, correlationId: "w164-marker-a", marker: "w164-lag" };
    await boss.send(QUEUE, payloadA, { startAfter: new Date(Date.now() - 130_000) });
    await boss.send(QUEUE, { tenantId: TENANT_A, correlationId: "w164-marker-b", marker: "w164-fresh" });

    const panel = await health.systemHealth(TENANT_A);
    const row = panel.queues.find((q) => q.name === QUEUE);
    expect(row).toBeDefined();
    expect(row!.pending).toBeGreaterThanOrEqual(2);
    expect(row!.failed).toBe(0);
    // THE LAG: the oldest pending job's age lands in the honest window.
    expect(row!.oldestPendingSeconds).not.toBeNull();
    expect(row!.oldestPendingSeconds!).toBeGreaterThanOrEqual(125);

    // THE PAYLOAD DISCIPLINE (the honest-aggregate law): every queue row
    // carries EXACTLY the five aggregate axes — the boss rows themselves
    // carry the tenant id + the correlation id + the payload body, and
    // NONE of them ever rides the panel (the JSON.stringify probe walks
    // the whole payload for the markers).
    const serialized = JSON.stringify(panel.queues);
    expect(serialized).not.toContain("w164-marker-a");
    expect(serialized).not.toContain("w164-lag");
    expect(serialized).not.toContain(TENANT_A);
    for (const q of panel.queues) {
      expect(Object.keys(q).sort()).toEqual([
        "active",
        "failed",
        "name",
        "oldestPendingSeconds",
        "pending",
      ]);
    }
  });

  it("E2 — THE OWN-QUOTA DERIVED READ: A's bands never carry B's limits; the row-less tenant renders the honest null", async () => {
    const asA = await health.systemHealth(TENANT_A);
    expect(asA.quotas).not.toBeNull();
    const reportsA = asA.quotas!.bands.find((band) => band.axis === "report_runs_monthly");
    expect(reportsA?.limit).toBe(77);

    // The leak attack: B's own marker NEVER renders on A's panel.
    const serializedA = JSON.stringify(asA.quotas);
    expect(serializedA).not.toContain("42");

    const asB = await health.systemHealth(TENANT_B);
    expect(asB.quotas).not.toBeNull();
    const reportsB = asB.quotas!.bands.find((band) => band.axis === "report_runs_monthly");
    expect(reportsB?.limit).toBe(42);

    // The row-less tenant: the honest null — never a fabricated shape.
    const asRowless = await health.systemHealth(tenantNoRow);
    expect(asRowless.quotas).toBeNull();
  });

  it("E3 — THE INCIDENT NOTICES: the active published incident renders; the dark never; the resolved drops", async () => {
    // THE PUBLISHED component (the incidents' own showPublicly is the
    // 0198 projection's floor — the honest arms below).
    const published = await status.createComponent(operatorId, {
      key: uniqueKey("w164-api"),
      name: "W164 REST API",
      nameAr: "واجهة W164",
      description: "The public API plane",
      descriptionAr: "مستوى الواجهة العامة",
      status: "OPERATIONAL",
      slaTargetPct: "99.90",
      showPublicly: true,
      sortOrder: 10,
    });
    createdComponents.push(published.id);
    const active = await status.createIncident(operatorId, {
      componentId: published.id,
      severity: "MAJOR",
      title: "W164 the active probe",
      titleAr: "مسبار النشط",
      impact: null,
      impactAr: null,
      showPublicly: true,
    });
    createdIncidents.push(active.id);

    // THE DARK incident (the 0198 floor — its own showPublicly false).
    const darkIncident = await status.createIncident(operatorId, {
      componentId: published.id,
      severity: "MAJOR",
      title: "W164 the dark probe",
      titleAr: null,
      impact: null,
      impactAr: null,
      showPublicly: false,
    });
    createdIncidents.push(darkIncident.id);

    // THE RESOLVED incident (history, not a notice — through the REAL ladder).
    const resolved = await status.createIncident(operatorId, {
      componentId: published.id,
      severity: "MINOR",
      title: "W164 the resolved probe",
      titleAr: null,
      impact: null,
      impactAr: null,
      showPublicly: true,
    });
    createdIncidents.push(resolved.id);
    await status.transitionIncident(operatorId, resolved.id, "RESOLVED", "W164 fixed");

    const panel = await health.systemHealth(TENANT_A);
    const titles = panel.incidents.map((row) => row.title);
    expect(titles).toContain("W164 the active probe");
    expect(titles).not.toContain("W164 the dark probe");
    expect(titles).not.toContain("W164 the resolved probe");
    // The notice's own axes: the severity + the component key render.
    const notice = panel.incidents.find((row) => row.title === "W164 the active probe");
    expect(notice?.severity).toBe("MAJOR");
    expect(notice?.componentKey).toBe(published.key);
  });

  it("E4 — THE LEAK ATTACK: no GUC reads 0 rows on every register; B's tenant plane never renders A's row", async () => {
    // The standing isolation law, re-proven at this wave's own rows: the
    // app role with NO GUC reads 0 rows on the tenant-scoped register AND
    // the platform registers.
    const client = await appClient();
    for (const table of ["tenant_quotas", "status_components", "status_incidents"]) {
      const rows = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`);
      expect(rows.rows[0]?.n, `${table} must read 0 rows without any GUC`).toBe(0);
    }
    await client.end();

    // The BR-039 derived-only law's own attack arm: the withTenant(B)
    // plane reads B's row ONLY — A's distinctive marker never renders.
    const asB = await withTenant(TENANT_B, async (tx) => {
      const found = await tx.execute<{ report_runs_monthly_limit: string }>(sql`
        SELECT report_runs_monthly_limit::text FROM tenant_quotas WHERE tenant_id = ${TENANT_B}
      `);
      return found.rows[0]?.report_runs_monthly_limit ?? null;
    });
    expect(asB).toBe("42");
    const panelAsB = await health.systemHealth(TENANT_B);
    expect(JSON.stringify(panelAsB.quotas)).not.toContain("77");
  });
});
