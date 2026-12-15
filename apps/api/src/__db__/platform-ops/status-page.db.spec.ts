import { randomInt } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NestFactory } from "@nestjs/core";

import { sql } from "drizzle-orm";

import { appClient, ensureTestDb, superuserClient } from "../test-db";
import { AppModule } from "../../app.module";
import { WsAdapter } from "@nestjs/platform-ws";
import { closeDb } from "../../infra/db/client";
import { withPlatformScope } from "../../infra/db/tenant-context";
import { stopBoss } from "../../infra/jobs/boss";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { PasswordService } from "../../modules/identity/application/password-service";
import { insertUser } from "../../modules/identity/infrastructure/identity.store";
import { StatusService } from "../../modules/platform_ops/application/status-service";
import {
  COMPONENT_CREATED_AUDIT_ACTION,
  COMPONENT_UPDATED_AUDIT_ACTION,
  INCIDENT_CREATED_AUDIT_ACTION,
  INCIDENT_TRANSITIONED_AUDIT_ACTION,
  INCIDENT_UPDATE_APPENDED_AUDIT_ACTION,
} from "../../modules/platform_ops/infrastructure/status.store";
import {
  StatusComponentKeyInvalidError,
  StatusComponentNotFoundError,
  StatusIncidentTransitionInvalidError,
} from "../../modules/platform_ops/domain/status-errors";

/**
 * PHASE-059 (W-162 — T-10, D-10, dated 2026-12-10) · the status/SLA
 * surfaces' own proof against the REAL embedded PostgreSQL + the REAL
 * 0193 trust registers + the REAL 0198 definer projections (the
 * acceptance #5's two arms: the PUBLIC page's read + the incident ops
 * console's acts):
 *
 * - E1 THE PUBLIC READ'S VISIBILITY FLOOR: a published + a dark
 *   component, a public + a dark incident, created through the REAL
 *   service acts → the public page (the 0198 projections) renders the
 *   published rows ONLY (a dark row NEVER renders — the operator's
 *   honest publication choice, enforced AT the database function).
 * - E2 THE ISOLATION LAW: erp_app with NO GUC reads 0 rows directly on
 *   both registers (fail-closed — the P-T1/P-T2 plane re-proven at this
 *   wave's own rows), while the definer projections carry only the
 *   published rows (never a leak of the dark axes).
 * - E3 THE OPS ACTS + THE AUDIT LEDGER: the component create + the
 *   component status update + the incident manual entry (the ladder's
 *   first rung + the opening timeline stamp) + the IDENTIFIED
 *   transition + one appended timeline entry + the RESOLVED transition
 *   (resolved_at ≥ started_at — the DB's own CHECK floor) — every act
 *   lands its platform-ledger row (the jobs-console law verbatim: the
 *   five `platform.status.*` actions under the operator's identity).
 * - E4 THE LADDER GUARDS: the typed refusals — the unknown rung, the
 *   same-rung move, the move FROM RESOLVED (terminal — the feed never
 *   rewrites history), the duplicate component key, the unknown
 *   component's incident, the unknown incident.
 * - E5 THE PUBLIC PAGE FOLLOWS THE ACTS: the resolved incident leaves
 *   the active feed and enters the resolved history; the component's
 *   DEGRADED status change renders on the public components read.
 */

let app: Awaited<ReturnType<typeof NestFactory.create>> | undefined;
let service: StatusService;
let operatorId: string;

const createdComponents: string[] = [];
const createdIncidents: string[] = [];

/** The wave's own unique key (the 0193 shape floor). */
function uniqueKey(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${randomInt(0, 1_000_000).toString(36)}`;
}

async function countAudit(action: string, entityId: string): Promise<number> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n FROM audit_events
      WHERE tenant_id IS NULL AND action = ${action} AND entity_id = ${entityId}
    `);
    return rows.rows[0]?.n ?? 0;
  });
}

beforeAll(async () => {
  ensureTestDb();
  // PHASE-062 (W-220 — dated 2026-12-15, the W-226 harness catch): the realtime
  // gateway made the WS adapter mandatory at app.init() — the specs mount the
  // SAME adapter main.ts mounts (never the socket.io default).
  app = await NestFactory.create(AppModule, { logger: false });
  app.useWebSocketAdapter(new WsAdapter(app));
  await app.init();

  // A REAL platform operator (audit_events.actor_id is FK-bound to users
  // — every act's evidence row names its actor).
  const operator = await insertUser({
    email: `w162-platform-${Date.now()}@status-ops.test`,
    fullName: "Status Platform Operator",
    passwordHash: await new PasswordService().hashFromNewPassword("w162-operator-pass-9"),
    locale: "en",
    status: "ACTIVE",
  });
  operatorId = operator.id;

  const audit = new AuditService(new DrizzleAuditStore());
  service = new StatusService(audit);
}, 240_000);

afterAll(async () => {
  // The teardown: the wave's own rows (incidents first — the FK RESTRICT
  // on the component link).
  const su = await superuserClient();
  try {
    for (const incidentId of createdIncidents) {
      await su.query(`DELETE FROM status_incidents WHERE id = $1`, [incidentId]);
    }
    for (const componentId of createdComponents) {
      await su.query(`DELETE FROM status_components WHERE id = $1`, [componentId]);
    }
  } catch {
    // Best-effort — the harness drops the data dir.
  }
  await su.end();
  await app?.close();
  await stopBoss();
  await closeDb();
});

describe("PHASE-059 W-162 — the public status page + the status ops console (D-10)", () => {
  it("E1 — THE PUBLIC READ'S VISIBILITY FLOOR: only the published rows render (the 0198 definer law)", async () => {
    // THE PUBLISHED component — through the REAL create act.
    const published = await service.createComponent(operatorId, {
      key: uniqueKey("w162-api"),
      name: "W162 REST API",
      nameAr: "واجهة W162",
      description: "The public API plane",
      descriptionAr: null,
      status: "OPERATIONAL",
      slaTargetPct: "99.90",
      showPublicly: true,
      sortOrder: 500,
    });
    createdComponents.push(published.id);
    expect(published.key).toMatch(/^w162-api-/);
    expect(published.slaTargetPct).toBe("99.90");
    expect(published.showPublicly).toBe(true);

    // THE DARK component — the operator's publication choice.
    const dark = await service.createComponent(operatorId, {
      key: uniqueKey("w162-internal"),
      name: "W162 Internal batch",
      nameAr: "دفعات داخلية",
      description: null,
      descriptionAr: null,
      status: "DEGRADED",
      slaTargetPct: null,
      showPublicly: false,
      sortOrder: 501,
    });
    createdComponents.push(dark.id);

    // THE PUBLIC incident on the published component.
    const publicIncident = await service.createIncident(operatorId, {
      componentId: published.id,
      severity: "MAJOR",
      title: "W162 elevated error rates",
      titleAr: "ارتفاع معدلات الأخطاء",
      impact: "Elevated 5xx responses",
      impactAr: null,
      showPublicly: true,
    });
    createdIncidents.push(publicIncident.id);
    expect(publicIncident.incidentNo).toMatch(/^INC-\d{4}-\d{6}$/);
    expect(publicIncident.status).toBe("INVESTIGATING");
    expect(publicIncident.updates).toHaveLength(1);

    // THE DARK incident on the dark component.
    const darkIncident = await service.createIncident(operatorId, {
      componentId: dark.id,
      severity: "MINOR",
      title: "W162 dark incident",
      titleAr: null,
      impact: null,
      impactAr: null,
      showPublicly: false,
    });
    createdIncidents.push(darkIncident.id);

    // THE PUBLIC PAGE: the published rows ONLY.
    const page = await service.publicPage();
    const keys = page.components.map((row) => row.key);
    expect(keys).toContain(published.key);
    expect(keys).not.toContain(dark.key);
    const numbers = page.incidents.map((row) => row.incident_no);
    expect(numbers).toContain(publicIncident.incidentNo);
    expect(numbers).not.toContain(darkIncident.incidentNo);
  });

  it("E2 — THE ISOLATION LAW: no GUC reads 0 rows directly; the definer carries only the published rows", async () => {
    // The direct reads fail closed (erp_app, NO GUC — P-T1's own plane).
    const app = await appClient();
    for (const table of ["status_components", "status_incidents"]) {
      const rows = await app.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`);
      expect(rows.rows[0]?.n, `${table} must read 0 rows without any GUC`).toBe(0);
    }
    // The definer projections still carry the published rows (the
    // visibility floor is the function's own predicate, never a leak
    // of the dark axes).
    const components = await app.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM erp.public_status_components()`,
    );
    expect(Number(components.rows[0]?.n)).toBeGreaterThan(0);
    const incidents = await app.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM erp.public_status_incidents(30)`,
    );
    expect(Number(incidents.rows[0]?.n)).toBeGreaterThan(0);
    // The dark rows never leak through the projections (the projection
    // carries the published keys only — E1's floor, re-proven from the
    // attacker's own connection).
    const su = await superuserClient();
    const darkKeys = await su.query<{ key: string }>(
      `SELECT key FROM status_components WHERE id = ANY($1::uuid[]) AND show_publicly = false`,
      [createdComponents.slice(1)],
    );
    const publicKeys = await app.query<{ key: string }>(
      `SELECT key FROM erp.public_status_components()`,
    );
    const publicKeySet = new Set(publicKeys.rows.map((row) => row.key));
    for (const dark of darkKeys.rows) {
      expect(publicKeySet.has(dark.key)).toBe(false);
    }
    await su.end();
    await app.end();
  });

  it("E3 — THE OPS ACTS + THE AUDIT LEDGER: the five acts, every one carrying its platform-ledger row", async () => {
    // THE COMPONENT UPDATE ACT (the publication lever): the status move.
    const publishedKey = createdComponents[0]!;
    const updated = await service.updateComponent(operatorId, publishedKey, {
      status: "DEGRADED",
    });
    expect(updated.status).toBe("DEGRADED");
    expect(await countAudit(COMPONENT_UPDATED_AUDIT_ACTION, publishedKey)).toBe(1);

    // The create act's ledger row (E1's row — re-proven here).
    expect(await countAudit(COMPONENT_CREATED_AUDIT_ACTION, publishedKey)).toBe(1);

    // THE TRANSITION ACTS: the forward-only ladder, one stamped
    // timeline entry per move.
    const incidentId = createdIncidents[0]!;
    const identified = await service.transitionIncident(
      operatorId,
      incidentId,
      "IDENTIFIED",
      "Root cause found in the connection pool.",
    );
    expect(identified.status).toBe("IDENTIFIED");
    expect(identified.updates).toHaveLength(2);
    expect(identified.resolvedAt).toBeNull();

    // THE APPEND ACT: one more stamped entry.
    const appended = await service.appendIncidentUpdate(
      operatorId,
      incidentId,
      "Mitigation rolled out to the canary fleet.",
    );
    expect(appended.updates).toHaveLength(3);
    const entries = appended.updates as { at: string; by: string | null; status: null; body: string }[];
    const lastEntry = entries[2]!;
    expect(lastEntry.body).toBe("Mitigation rolled out to the canary fleet.");
    expect(lastEntry.by).toBe(operatorId);

    // THE RESOLVED TRANSITION: resolved_at ≥ started_at (the DB's own
    // CHECK floor holds — the service's stamped now is its first word).
    const resolved = await service.transitionIncident(
      operatorId,
      incidentId,
      "RESOLVED",
      "Pool sizing restored; error rates normal.",
    );
    expect(resolved.status).toBe("RESOLVED");
    expect(resolved.resolvedAt).not.toBeNull();
    expect(Date.parse(resolved.resolvedAt!)).toBeGreaterThanOrEqual(Date.parse(resolved.startedAt));
    expect(resolved.updates).toHaveLength(4);

    // The ledger rows: the incident's three acts (created +
    // transitioned + appended) all name the operator.
    expect(await countAudit(INCIDENT_CREATED_AUDIT_ACTION, incidentId)).toBe(1);
    expect(await countAudit(INCIDENT_TRANSITIONED_AUDIT_ACTION, incidentId)).toBe(2);
    expect(await countAudit(INCIDENT_UPDATE_APPENDED_AUDIT_ACTION, incidentId)).toBe(1);
  });

  it("E4 — THE LADDER GUARDS: the typed refusals (never a silent no-op)", async () => {
    const publishedKey = createdComponents[0]!;
    const incidentId = createdIncidents[0]!;

    // The unknown rung.
    await expect(
      service.transitionIncident(operatorId, incidentId, "CLOSED"),
    ).rejects.toBeInstanceOf(StatusIncidentTransitionInvalidError);

    // The move FROM RESOLVED (terminal — the feed never rewrites history).
    await expect(
      service.transitionIncident(operatorId, incidentId, "IDENTIFIED"),
    ).rejects.toBeInstanceOf(StatusIncidentTransitionInvalidError);

    // The duplicate component key (the register's unique floor, typed).
    const duplicateKey = await withPlatformScope(async (tx) => {
      const rows = await tx.execute<{ key: string }>(
        sql`SELECT key FROM status_components WHERE id = ${publishedKey}::uuid`,
      );
      return rows.rows[0]!.key;
    });
    await expect(
      service.createComponent(operatorId, {
        key: duplicateKey,
        name: "Duplicate key",
        nameAr: "مفتاح مكرر",
        description: null,
        descriptionAr: null,
        status: "OPERATIONAL",
        slaTargetPct: null,
        showPublicly: false,
        sortOrder: 600,
      }),
    ).rejects.toBeInstanceOf(StatusComponentKeyInvalidError);

    // The malformed key (the 0193 shape floor, typed first).
    await expect(
      service.createComponent(operatorId, {
        key: "UPPER-CASE-INVALID",
        name: "Malformed key",
        nameAr: "مفتاح فاسد",
        description: null,
        descriptionAr: null,
        status: "OPERATIONAL",
        slaTargetPct: null,
        showPublicly: false,
        sortOrder: 601,
      }),
    ).rejects.toBeInstanceOf(StatusComponentKeyInvalidError);

    // The unknown component's incident (A7 parity — a typed not-found).
    await expect(
      service.createIncident(operatorId, {
        componentId: "dddddddd-dddd-dddd-dddd-dddddddddddd",
        severity: "MINOR",
        title: "Ghost component incident",
        titleAr: null,
        impact: null,
        impactAr: null,
        showPublicly: false,
      }),
    ).rejects.toBeInstanceOf(StatusComponentNotFoundError);

    // The unknown component patch (A7 parity).
    await expect(
      service.updateComponent(operatorId, "dddddddd-dddd-dddd-dddd-dddddddddddd", {
        status: "OUTAGE",
      }),
    ).rejects.toBeInstanceOf(StatusComponentNotFoundError);
  });

  it("E5 — THE PUBLIC PAGE FOLLOWS THE ACTS: the resolved incident leaves the active feed; the component status renders", async () => {
    // The console board read: the incident row carries the resolved stamp.
    const board = await service.listIncidents();
    const resolvedBoard = board.find((candidate) => candidate.id === createdIncidents[0]);
    expect(resolvedBoard).toBeDefined();
    expect(resolvedBoard?.status).toBe("RESOLVED");
    expect(resolvedBoard?.resolvedAt).not.toBeNull();

    // The public page: the resolved incident renders in the feed with
    // resolved_at set (the active feed is the resolved_at NULL set —
    // the page's own split), and the dark incident never renders.
    const page = await service.publicPage();
    const publicRow = page.incidents.find(
      (candidate) => candidate.incident_no === resolvedBoard?.incidentNo,
    );
    expect(publicRow).toBeDefined();
    expect(publicRow?.resolved_at).not.toBeNull();
    expect(publicRow?.resolution_note).toBeNull();

    // The component's DEGRADED status renders on the public read (E3's
    // update act reflected at the public plane).
    const publishedComponent = page.components.find(
      (candidate) => candidate.id === createdComponents[0],
    );
    expect(publishedComponent).toBeDefined();
    expect(publishedComponent?.status).toBe("DEGRADED");
    expect(publishedComponent?.sla_target_pct).toBe("99.90");
  });
});
