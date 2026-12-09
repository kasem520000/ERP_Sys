import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient, TENANT_B } from "../test-db";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { SodService } from "../../modules/governance/application/sod-service";
import {
  SodAssignmentNotFoundError,
  SodConflictError,
  SodExceptionInvalidError,
  SodPairInvalidError,
  SodRoleShapeInvalidError,
  SodRuleExistsError,
  SodRuleNotFoundError,
} from "../../modules/governance/domain/sod-errors";

/**
 * PHASE-058 (W-144 — T-12, dated 2026-12-09) · `sod.db.spec` — THE REAL
 * SOD MATRIX (D-16 — the role-pair conflict matrix beyond
 * SELF_APPROVAL_BLOCKED, evaluated at role-grant time through the
 * users-service assignment seam) over real PG16 (the chain 190 applied
 * from zero by the suite's own boot):
 *
 * - THE RULE FLOORS: the pair never pairs a role with itself; the
 *   role-key shape; the severity ladder; the one-rule-per-pair floor
 *   (either ordering — the matrix is symmetric).
 *
 * - THE BLOCKING EVALUATION (the acceptance #7 law): the member holds
 *   the incumbent role; the change to the conflicting partner refuses
 *   TYPED with the readable explanation (the rule's own name + both
 *   roles + the compensating control); THE BLOCK IS RECORDED (the
 *   sod.grant_blocked audit event commits in its own UoW — the typed
 *   refusal renders after, the retention-blocked pattern verbatim); the
 *   membership's role stays UNCHANGED.
 *
 * - THE EXCEPTION APPROVAL PATH: the approver + the reason + the
 *   strictly-future expiry — the floors (a lapsed-on-arrival exception
 *   is a fabricated approval and refuses typed); the carried grant
 *   lands with the exception recorded in the trail.
 *
 * - THE AUTO-LAPSE: an expired exception NEVER counts at evaluation —
 *   the same pair that carried the grant refuses again.
 *
 * - THE WARNING evaluation: the WARNING pair lands with the sod.warning
 *   recorded — never a block.
 *
 * - The matrix's own honesty: absent rules never block (the
 *   configurable matrix — the tenant's own act).
 *
 * - The tenant isolation (RLS + the A7 detail).
 */

const audit = new AuditService(new DrizzleAuditStore());
const sod = new SodService(audit);

let su: Client;
let tenantId: string;
let actorId: string;

let purchasingAgentRoleId: string;
let paymentApproverRoleId: string;
let warehouseRoleId: string;
let membershipId: string;

beforeAll(async () => {
  ensureTestDb();
  su = await superuserClient();
  await seedTenants(su);
  // A DEDICATED tenant (the W-129 shared-tenant lesson).
  tenantId = generateUuidV7();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone)
     VALUES ($1, 'SoD Matrix Tenant', 'مستأجر فصل المهام', 'SAR', 'SA', 'Asia/Riyadh')`,
    [tenantId],
  );
  const run = Date.now().toString(36);
  const member = await su.query<{ id: string }>(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'SoD Matrix Member', 'x-sod-fixture-not-a-real-hash', 'ACTIVE')
     RETURNING id`,
    [generateUuidV7(), `sod-member-${run}@fixture.test`],
  );
  const actor = await su.query<{ id: string }>(
    `INSERT INTO users (id, email, full_name, password_hash, status)
     VALUES ($1, $2, 'SoD Matrix Actor', 'x-sod-fixture-not-a-real-hash', 'ACTIVE')
     RETURNING id`,
    [generateUuidV7(), `sod-actor-${run}@fixture.test`],
  );
  actorId = actor.rows[0]!.id;
  const memberId = member.rows[0]!.id;
  // The tenant's own roles (the seeded-role-key class — the transition
  // pair's own two sides + the unconflicted third).
  const purchasing = await su.query<{ id: string }>(
    `INSERT INTO roles (id, tenant_id, key, name, name_ar, is_system)
     VALUES ($1, $2, 'purchasing_agent', 'Purchasing Agent', 'وكيل المشتريات', false)
     RETURNING id`,
    [generateUuidV7(), tenantId],
  );
  purchasingAgentRoleId = purchasing.rows[0]!.id;
  const payments = await su.query<{ id: string }>(
    `INSERT INTO roles (id, tenant_id, key, name, name_ar, is_system)
     VALUES ($1, $2, 'payment_approver', 'Payment Approver', 'معتمد المدفوعات', false)
     RETURNING id`,
    [generateUuidV7(), tenantId],
  );
  paymentApproverRoleId = payments.rows[0]!.id;
  const warehouse = await su.query<{ id: string }>(
    `INSERT INTO roles (id, tenant_id, key, name, name_ar, is_system)
     VALUES ($1, $2, 'warehouse_keeper', 'Warehouse Keeper', 'أمين المستودع', false)
     RETURNING id`,
    [generateUuidV7(), tenantId],
  );
  warehouseRoleId = warehouse.rows[0]!.id;
  // The member holds the incumbent role (the purchasing agent).
  const membership = await su.query<{ id: string }>(
    `INSERT INTO memberships (id, tenant_id, user_id, role_id, status)
     VALUES ($1, $2, $3, $4, 'ACTIVE')
     RETURNING id`,
    [generateUuidV7(), tenantId, memberId, purchasingAgentRoleId],
  );
  membershipId = membership.rows[0]!.id;
});

afterAll(async () => {
  await su.end();
});

describe("the rule floors (D-16 — the matrix's own shapes)", () => {
  it("the pair never pairs a role with itself; the shape; the severity; the one-rule-per-pair floor", async () => {
    await expect(
      sod.createRule(actorId, tenantId, {
        name: "bad pair",
        nameAr: null,
        roleA: "purchasing_agent",
        roleB: "purchasing_agent",
        severity: "BLOCKING",
        description: null,
        compensatingControl: null,
      }),
    ).rejects.toBeInstanceOf(SodPairInvalidError);
    await expect(
      sod.createRule(actorId, tenantId, {
        name: "bad shape",
        nameAr: null,
        roleA: "Purchasing Agent",
        roleB: "payment_approver",
        severity: "BLOCKING",
        description: null,
        compensatingControl: null,
      }),
    ).rejects.toBeInstanceOf(SodRoleShapeInvalidError);
    // THE CONFLICT PAIR (the classic — the purchasing agent × the
    // payment approver: the same person would control both the purchase
    // and the payment duty sets).
    const rule = await sod.createRule(actorId, tenantId, {
      name: "Purchasing × Payments conflict",
      nameAr: "تعارض المشتريات والمدفوعات",
      roleA: "purchasing_agent",
      roleB: "payment_approver",
      severity: "BLOCKING",
      description: "the same person must not control both the purchase and the payment",
      compensatingControl: "the owner countersigns any payment to a purchase the agent raised",
    });
    expect(rule.ruleNo).toMatch(/^SD-\d{4}-\d{6}$/);
    expect(rule.severity).toBe("BLOCKING");
    // The one-rule-per-pair floor — EITHER ordering (the matrix is
    // symmetric; the incumbent's own number rides the refusal).
    await expect(
      sod.createRule(actorId, tenantId, {
        name: "duplicate pair (reversed)",
        nameAr: null,
        roleA: "payment_approver",
        roleB: "purchasing_agent",
        severity: "WARNING",
        description: null,
        compensatingControl: null,
      }),
    ).rejects.toBeInstanceOf(SodRuleExistsError);
  });
});

describe("THE BLOCKING EVALUATION (the acceptance #7 law)", () => {
  it("the conflicting transition refuses TYPED with the readable explanation; the block RECORDED; the membership unchanged", async () => {
    // The member (a purchasing agent) being granted the payment-approver
    // role — the BLOCKING pair, no exception.
    const refusal = await sod
      .changeMemberRole(actorId, tenantId, membershipId, paymentApproverRoleId)
      .catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(SodConflictError);
    expect((refusal as SodConflictError).message).toContain("Purchasing × Payments conflict");
    expect((refusal as SodConflictError).message).toContain("purchasing_agent → payment_approver");
    expect((refusal as SodConflictError).message).toContain("the owner countersigns");
    // THE RECORDED BLOCK (committed in its own UoW — the typed refusal
    // rendered after; the retention-blocked pattern verbatim).
    const blocked = await su.query(
      `SELECT count(*)::int AS n FROM audit_events
       WHERE tenant_id = $1 AND action = 'sod.grant_blocked'`,
      [tenantId],
    );
    expect(blocked.rows[0]!.n).toBe(1);
    // The membership's role stays UNCHANGED (the refused grant never
    // landed).
    const membership = await su.query<{ role_id: string }>(
      `SELECT role_id FROM memberships WHERE id = $1`,
      [membershipId],
    );
    expect(membership.rows[0]!.role_id).toBe(purchasingAgentRoleId);
  });
});

describe("THE EXCEPTION APPROVAL PATH + THE AUTO-LAPSE (D-16's own carrier)", () => {
  it("the floors (the lapsed-on-arrival exception is a fabricated approval); the carried grant lands; the expired exception never counts", async () => {
    const [rule] = (await sod.listRules(tenantId)).filter(
      (row) => row.name === "Purchasing × Payments conflict",
    );
    expect(rule).toBeDefined();
    // The floors: the reason is required; the expiry is strictly future.
    await expect(
      sod.addException(actorId, tenantId, rule!.id, {
        approverId: actorId,
        reason: "  ",
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      }),
    ).rejects.toBeInstanceOf(SodExceptionInvalidError);
    await expect(
      sod.addException(actorId, tenantId, rule!.id, {
        approverId: actorId,
        reason: "the year-end crunch",
        expiresAt: new Date(Date.now() - 86_400_000).toISOString(),
      }),
    ).rejects.toBeInstanceOf(SodExceptionInvalidError);
    // The carried exception: the approval lands.
    const carried = await sod.addException(actorId, tenantId, rule!.id, {
      approverId: actorId,
      reason: "the year-end crunch — the owner approved the temporary dual duty",
      expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    });
    expect(carried.exceptions.length).toBe(1);
    // THE CARRIED GRANT: the same BLOCKING pair now lands (the
    // exception's approver + reason + expiry ride the trail).
    const grant = await sod.changeMemberRole(actorId, tenantId, membershipId, paymentApproverRoleId);
    expect(grant.roleKey).toBe("payment_approver");
    expect(grant.evaluation.blocked).toBe(false);
    expect(grant.evaluation.exceptionCarried?.approverId).toBe(actorId);
    const granted = await su.query(
      `SELECT count(*)::int AS n FROM audit_events
       WHERE tenant_id = $1 AND action = 'sod.granted'`,
      [tenantId],
    );
    expect(granted.rows[0]!.n).toBe(1);
    // THE AUTO-LAPSE: backdate the exception (the stored row only — the
    // evaluation's own read never counts a lapsed entry) and move the
    // member BACK to the purchasing agent — the same pair (symmetric!)
    // refuses again.
    await su.query(
      `UPDATE sod_rules SET exceptions = jsonb_set(exceptions, '{0,expiresAt}', $2::jsonb)
       WHERE id = $1`,
      [rule!.id, JSON.stringify(new Date(Date.now() - 86_400_000).toISOString())],
    );
    await expect(
      sod.changeMemberRole(actorId, tenantId, membershipId, purchasingAgentRoleId),
    ).rejects.toBeInstanceOf(SodConflictError);
    // The member still holds the payment-approver role (the refused
    // return never landed).
    const membership = await su.query<{ role_id: string }>(
      `SELECT role_id FROM memberships WHERE id = $1`,
      [membershipId],
    );
    expect(membership.rows[0]!.role_id).toBe(paymentApproverRoleId);
  });
});

describe("THE WARNING evaluation + the matrix's own honesty", () => {
  it("a WARNING pair lands with the sod.warning recorded; absent rules never block", async () => {
    // The WARNING pair: the payment approver × the warehouse keeper.
    await sod.createRule(actorId, tenantId, {
      name: "Payments × Warehouse caution",
      nameAr: null,
      roleA: "payment_approver",
      roleB: "warehouse_keeper",
      severity: "WARNING",
      description: null,
      compensatingControl: "the monthly stock count reconciles",
    });
    const grant = await sod.changeMemberRole(actorId, tenantId, membershipId, warehouseRoleId);
    expect(grant.roleKey).toBe("warehouse_keeper");
    expect(grant.evaluation.severity).toBe("WARNING");
    expect(grant.evaluation.exceptionCarried).toBeNull();
    const warnings = await su.query(
      `SELECT count(*)::int AS n FROM audit_events
       WHERE tenant_id = $1 AND action = 'sod.warning'`,
      [tenantId],
    );
    expect(warnings.rows[0]!.n).toBe(1);
    // THE MATRIX'S OWN HONESTY: the unruled pair (warehouse keeper →
    // purchasing agent) lands silently — absent rules NEVER block.
    const free = await sod.changeMemberRole(actorId, tenantId, membershipId, purchasingAgentRoleId);
    expect(free.roleKey).toBe("purchasing_agent");
    expect(free.evaluation.ruleNo).toBeNull();
  });
});

describe("the tenant isolation (RLS)", () => {
  it("tenant B never renders the rules; the foreign detail renders the A7 not-found; the foreign assignment refuses", async () => {
    const own = await sod.listRules(tenantId);
    expect(own.length).toBeGreaterThan(0);
    const inB = await sod.listRules(TENANT_B);
    const ownIds = new Set(own.map((row) => row.id));
    expect(inB.some((row) => ownIds.has(row.id))).toBe(false);
    await expect(sod.getRule(TENANT_B, own[0]!.id)).rejects.toBeInstanceOf(SodRuleNotFoundError);
    // The foreign assignment: tenant B's context never resolves tenant
    // A's membership (the A7 detail — the same typed refusal for unknown
    // and foreign ids).
    await expect(
      sod.changeMemberRole(actorId, TENANT_B, membershipId, warehouseRoleId),
    ).rejects.toBeInstanceOf(SodAssignmentNotFoundError);
  });
});
