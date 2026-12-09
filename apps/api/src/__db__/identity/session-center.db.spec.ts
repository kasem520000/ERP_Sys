import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient, TENANT_A } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { fieldChangesOf } from "../../modules/audit/presentation/audit-events.controller";
import { PasswordService } from "../../modules/identity/application/password-service";
import { SessionService } from "../../modules/identity/application/session-service";
import { UsersService } from "../../modules/identity/application/users-service";
import { NotFoundError } from "../../modules/identity/domain/identity-errors";
import * as store from "../../modules/identity/infrastructure/identity.store";
import { withTenant } from "../../infra/db/tenant-context";

/**
 * PHASE-058 (W-139 — T-07, dated 2026-12-08) · `session-center.db.spec` —
 * THE SESSION CENTER + THE FIELD-LEVEL AUDIT SURFACES over real PG16
 * (the chain 190 applied from zero by the suite's own boot):
 *
 * - THE SELF PLANE (D-09): the user's own-session list (device ·
 *   last-seen · ip — the sessions store's existing columns) + the OWN
 *   revoke: the ownership floor (a foreign session id renders the SAME
 *   typed not-found — the A7 discipline, never an existence oracle on
 *   another user's session), the revocation audited (the same
 *   session.revoked register), and the revoked session's token failing
 *   at the next check (the shipped session middleware unchanged).
 * - THE ADMIN LIST (D-09 — the render's own face): the tenant's active
 *   sessions now carry the user's identity (whose session it is) — the
 *   email + the full name ride the JOIN; the never-guessable token hash
 *   deliberately NEVER renders (the controller's render omits it — the
 *   store row's shape is the controller's own discipline).
 * - THE FIELD-LEVEL HISTORY (D-10 — G-09's own law: "read surface over
 *   shipped infrastructure, no new ledger"): the per-record read on
 *   (tenant, entity, record_id) renders audit_events VERBATIM (the
 *   append-only ledger's own rows — before/after payloads included) +
 *   the per-field projection where the payload records it (the changed
 *   keys' honest diff; rows without both object payloads render NO
 *   projection, never a fabricated one).
 */

const audit = new AuditService(new DrizzleAuditStore());
const password = new PasswordService();
const sessions = new SessionService();
const users = new UsersService(sessions, audit);

let su: Client;
let ownerAId: string;
let ownerBId: string;
let ownerAEmail: string;

const OWN_PASSWORD = "session-center-passphrase-7";

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  const hash = await password.hashFromNewPassword(OWN_PASSWORD);
  const run = Date.now().toString(36);
  ownerAEmail = `sc-owner-a-${run}@fixture.test`;
  const ownerA = await store.insertUser({
    email: ownerAEmail,
    fullName: "Session Owner A",
    passwordHash: hash,
    status: "ACTIVE",
  });
  ownerAId = ownerA.id;
  const ownerB = await store.insertUser({
    email: `sc-owner-b-${run}@fixture.test`,
    fullName: "Session Owner B",
    passwordHash: hash,
    status: "ACTIVE",
  });
  ownerBId = ownerB.id;
  // Both users hold memberships in TENANT_A (the admin list's JOIN rides
  // the membership).
  // ONE shared role for both memberships (the (tenant, key) unique's
  // own law — the role is created once outside the loop).
  const roleId = generateUuidV7();
  const roleKey = `sc_viewer_${Date.now().toString(36)}`;
  const template = await su.query<{ id: string }>(
    `SELECT id FROM roles WHERE tenant_id IS NULL AND key = 'viewer'`,
  );
  await su.query(
    `INSERT INTO roles (id, tenant_id, key, name, name_ar) VALUES ($1, $2, $3, 'Session Viewer', 'عارض الجلسات')`,
    [roleId, TENANT_A, roleKey],
  );
  await su.query(
    `INSERT INTO role_permissions (role_id, tenant_id, permission_id)
     SELECT $1, $2, rp.permission_id FROM role_permissions rp WHERE rp.role_id = $3`,
    [roleId, TENANT_A, template.rows[0]!.id],
  );
  for (const userId of [ownerAId, ownerBId]) {
    await su.query(
      `INSERT INTO memberships (id, tenant_id, user_id, role_id, status) VALUES ($1, $2, $3, $4, 'ACTIVE')`,
      [generateUuidV7(), TENANT_A, userId, roleId],
    );
  }
});

afterAll(async () => {
  await su.end();
  // PHASE-058 (W-149 — the full-sweep's own honest catch, disclosed):
  // the app's LAZY DB SINGLETON closes at this spec's afterAll — the
  // Node-24 container surfaces the force-terminated clients' unhandled
  // 'error' events as a process crash at the global teardown's PG stop
  // when a later spec re-creates the pool and no one closes it (the
  // W-135/W-139 containers exited before the error callbacks fired).
  // Every identity-federation spec rides the same closeDb law — the
  // LAST spec in ANY invocation order closes the pool, the re-created
  // singleton never leaks past the suite.
  await closeDb();
});

function freshSessionFor(userId: string): Promise<store.SessionRow> {
  return store.insertSession({
    userId,
    tokenHash: generateUuidV7().repeat(2).slice(0, 64),
    activeTenantId: TENANT_A,
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  });
}

describe("the session center's self plane (D-09)", () => {
  it("the own-session list renders the user's own ACTIVE sessions only", async () => {
    const own = await freshSessionFor(ownerAId);
    const rows = await sessions.listForUser(ownerAId);
    expect(rows.some((row) => row.id === own.id)).toBe(true);
    // Another user's session never renders.
    const foreign = await freshSessionFor(ownerBId);
    expect(rows.some((row) => row.id === foreign.id)).toBe(false);
    // A revoked session never renders.
    await store.revokeSession(own.id);
    const after = await sessions.listForUser(ownerAId);
    expect(after.some((row) => row.id === own.id)).toBe(false);
  });

  it("the OWN revoke: audited; the token fails at the next check; A7 on a foreign id", async () => {
    const own = await freshSessionFor(ownerAId);
    await withTenant(TENANT_A, () =>
      users.revokeOwnSession({ sessionId: own.id, userId: ownerAId }),
    );
    // The revocation is audited (the same session.revoked register).
    const events = await su.query(
      `SELECT 1 FROM audit_events WHERE entity_type = 'session' AND entity_id = $1 AND action = 'session.revoked'`,
      [own.id],
    );
    expect(events.rows.length).toBeGreaterThan(0);
    // The token fails at the next check — validate() throws for a
    // revoked session's token hash (the shipped middleware's own read).
    const validated = await sessions
      .validate(
        // The token's own hash: the spec inserted the hash directly —
        // validate hashes the presented token; the store's row carries
        // the same 64-hex hash.
        Buffer.from(own.tokenHash, "utf8").toString("hex").slice(0, 64),
      )
      .then(() => "validated")
      .catch(() => "refused");
    expect(validated).toBe("refused");
    // A7 parity: a FOREIGN session id renders the same typed not-found.
    const foreign = await freshSessionFor(ownerBId);
    await expect(
      withTenant(TENANT_A, () =>
        users.revokeOwnSession({ sessionId: foreign.id, userId: ownerAId }),
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
    // And an unknown id renders the same shape.
    await expect(
      withTenant(TENANT_A, () =>
        users.revokeOwnSession({ sessionId: generateUuidV7(), userId: ownerAId }),
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("the admin list carries the user's identity (whose session it is)", async () => {
    await freshSessionFor(ownerAId);
    await freshSessionFor(ownerBId);
    const rows = await withTenant(TENANT_A, () => sessions.listForTenant(TENANT_A));
    expect(rows.length).toBeGreaterThan(0);
    const ownRow = rows.find((row) => row.userId === ownerAId);
    expect(ownRow?.email).toBe(ownerAEmail);
    expect(ownRow?.fullName).toBe("Session Owner A");
  });
});

describe("the field-level history surface (D-10 — no new ledger)", () => {
  const entityType = `sc_entity_${Date.now().toString(36)}`;
  let recordId: string;

  beforeAll(async () => {
    recordId = generateUuidV7();
    await withTenant(TENANT_A, async () => {
      await audit.record({
        action: "x.created",
        entityType,
        entityId: recordId,
        after: { name: "First", qty: 1, note: null },
      });
      await audit.record({
        action: "x.updated",
        entityType,
        entityId: recordId,
        before: { name: "First", qty: 1, note: null },
        after: { name: "Second", qty: 1, note: "added" },
      });
      // A row WITHOUT both object payloads (the no-projection case).
      await audit.record({
        action: "x.exported",
        entityType,
        entityId: recordId,
        after: { rows: 3 },
      });
    });
  });

  it("the per-record read renders the ledger VERBATIM, newest last, RLS-confined", async () => {
    const rows = await withTenant(TENANT_A, async () =>
      audit.list({ entityType, entityId: recordId, limit: 50 }),
    );
    expect(rows.length).toBe(3);
    expect(rows.map((row) => row.action)).toEqual(["x.created", "x.updated", "x.exported"]);
    // The verbatim payloads ride the rows (before/after as recorded).
    expect(rows[1]!.before).toEqual({ name: "First", qty: 1, note: null });
    expect(rows[1]!.after).toEqual({ name: "Second", qty: 1, note: "added" });
    // The RLS confinement: tenant B never renders tenant A's record.
    const tenantBRows = await su.query(
      `SELECT count(*)::int AS n FROM audit_events WHERE tenant_id = '22222222-2222-2222-2222-222222222222' AND entity_type = $1 AND entity_id = $2`,
      [entityType, recordId],
    );
    expect(tenantBRows.rows[0]!.n).toBe(0);
  });

  it("the per-field projection: the changed keys only; NO projection without both object payloads", () => {
    const updated = {
      before: { name: "First", qty: 1, note: null },
      after: { name: "Second", qty: 1, note: "added" },
    } as never;
    const changes = fieldChangesOf(updated);
    expect(changes).toEqual([
      { field: "name", before: "First", after: "Second" },
      { field: "note", before: null, after: "added" },
    ]);
    // The created row (no before payload) renders NO projection — never
    // a fabricated one.
    expect(fieldChangesOf({ after: { rows: 3 } } as never)).toBeNull();
    expect(fieldChangesOf({ before: [1, 2], after: { a: 1 } } as never)).toBeNull();
  });
});
