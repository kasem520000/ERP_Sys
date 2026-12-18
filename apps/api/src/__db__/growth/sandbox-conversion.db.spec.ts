import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { generateUuidV7 } from "@erp/domain-core";

import { ensureTestDb, seedTenants, superuserClient } from "../test-db";
import { closeDb } from "../../infra/db/client";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { EntitlementsService } from "../../modules/tenancy/application/entitlements-service";
import { SandboxConversionService } from "../../modules/platform_ops/application/sandbox-conversion-service";
import { SandboxConversionBlockedError } from "../../modules/platform_ops/domain/sandbox-conversion-errors";

/**
 * PHASE-065 (W-280 — T-13, D-20 THE CONVERSION LAW) ·
 * `sandbox-conversion.db.spec` — THE SANDBOX→PAID WIZARD over real
 * PostgreSQL 16 (the campaigns.db.spec harness class): the dry-run
 * verification + the cutover through the EXISTING provisioning seam at
 * the REAL migrated head —
 *
 * - L1 THE DRY-RUN (eligible): a SANDBOX tenant (the full 0060 column
 *   shape: kind + expiry + the user cap + the owner contact) with a
 *   starter subscription + 2 users (within the target business plan's
 *   limits) → the dry-run resolves eligible true, every quota check ok,
 *   the entitlement diff (the business plan's grants over the starter
 *   set) + the demo-data state honest (no purge evidence → pending) +
 *   the PLACEHOLDER price preview;
 * - L2 THE CUTOVER: the act converts the kind (SANDBOX → STANDARD) +
 *   clears ALL THREE 0060 sandbox columns (the CHECK constraint's own
 *   law) + assigns the plan through the EXISTING seam (the
 *   entitlements materialized — the PLAN-sourced rows asserted) + the
 *   platform audit row "platform.sandbox.converted" with the
 *   before/after pair;
 * - L3 THE POST-CUTOVER DRY-RUN: the converted tenant is NOT eligible
 *   anymore (kind no longer SANDBOX — the guarded transition's own
 *   seal) + the second cutover refuses typed;
 * - L4 THE BLOCKED CASE: a sandbox with MORE USERS than the target
 *   plan's cap → the dry-run resolves the quota blocker with the exact
 *   numbers + the cutover refuses typed (never a partial write).
 */

/** The W-280 probe id block (the 66390000 series — disjoint from the
 * trial-nudges 66380000, the campaigns 66340000, the feedback 66350000,
 * the health 66310000, the adoption 66330000, the telemetry 66300000,
 * the partner-program 66270000, and the foundation 66010000 probes). */
const P = (slot: string, serial: string): string =>
  `66390000-${slot}-4000-8000-${serial.padStart(12, "0")}`;

/** The eligible sandbox (2 users → the business plan's cap of 10). */
const SANDBOX_A = P("0100", "1");
/** The blocked sandbox (5 users → the starter plan's cap of 3). */
const SANDBOX_B = P("0100", "2");

/** The sandbox A owner (also the cutover act's real-user actor — the
 * audit actor FK law, the W-279 catch class). */
const OWNER_A = P("0110", "1");
/** Sandbox A's second member. */
const MEMBER_A2 = P("0110", "2");
/** The blocked sandbox B's five members. */
const B_MEMBERS = [P("0110", "3"), P("0110", "4"), P("0110", "5"), P("0110", "6"), P("0110", "7")];

const STARTER_PLAN_ID = "30000000-0000-4000-8000-000000000001";

const audit = new AuditService(new DrizzleAuditStore());
const entitlements = new EntitlementsService(audit);
const conversion = new SandboxConversionService(audit, entitlements);

/** Seeds one SANDBOX tenant (the full 0060 column shape the CHECK
 * constraint demands: expiry + the 1..10 user cap + the contact) + a
 * starter subscription + the members. ONE shared 'owner' role per
 * tenant carries every membership — uq_roles_tenant_key allows exactly
 * one (tenant_id, key) pair, so a per-member role insert is the
 * duplicate-key violation (the first DB run's catch, disclosed; the
 * trial-nudges probe shape: one role row, N memberships on it). */
async function seedSandbox(input: {
  tenantId: string;
  memberIds: readonly string[];
  memberEmails: readonly string[];
}): Promise<void> {
  const su = await superuserClient();
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone, kind,
                          sandbox_expires_at, sandbox_max_users, sandbox_owner_email)
     VALUES ($1, $2, null, 'SAR', 'SA', 'Asia/Riyadh', 'SANDBOX', now() + interval '60 days', 10, $3)
     ON CONFLICT (id) DO NOTHING`,
    [input.tenantId, `Sandbox probe ${input.tenantId.slice(-1)} (W-280)`, `w280-${input.tenantId.slice(-1)}@growth.test`],
  );
  await su.query(
    `INSERT INTO subscriptions (id, tenant_id, plan_id, status, period_start, period_end)
     SELECT $1, $2, $3, 'ACTIVE', current_date, current_date + 30
     ON CONFLICT (id) DO NOTHING`,
    [P("0130", input.tenantId.slice(-1)), input.tenantId, STARTER_PLAN_ID],
  );
  // ONE role per tenant (the uq_roles_tenant_key law), shared by every
  // membership below — the quota fold counts ACTIVE memberships, never
  // role rows, so the shared shape is honest for the usage arms.
  const roleId = P("0120", input.tenantId.slice(-1));
  await su.query(
    `INSERT INTO roles (id, tenant_id, key, name, name_ar, is_system)
     VALUES ($1, $2, 'owner', 'Owner', 'المالك', false)
     ON CONFLICT (id) DO NOTHING`,
    [roleId, input.tenantId],
  );
  for (const [index, memberId] of input.memberIds.entries()) {
    await su.query(
      `INSERT INTO users (id, email, full_name, password_hash, status, locale)
       VALUES ($1, $2, $3, 'x', 'ACTIVE', 'ar')
       ON CONFLICT (id) DO NOTHING`,
      [memberId, input.memberEmails[index], `W-280 Member ${memberId.slice(-1)}`],
    );
    await su.query(
      `INSERT INTO memberships (id, tenant_id, user_id, role_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [generateUuidV7(), input.tenantId, memberId, roleId],
    );
  }
  await su.end();
}

beforeAll(async () => {
  ensureTestDb();
  const su = await superuserClient();
  await seedTenants(su);
  await su.end();

  await seedSandbox({
    tenantId: SANDBOX_A,
    memberIds: [OWNER_A, MEMBER_A2],
    memberEmails: ["w280-a-owner@growth.test", "w280-a-member@growth.test"],
  });
  await seedSandbox({
    tenantId: SANDBOX_B,
    memberIds: B_MEMBERS,
    memberEmails: B_MEMBERS.map((_, index) => `w280-b-member-${index}@growth.test`),
  });
}, 120_000);

afterAll(async () => {
  await closeDb();
});

async function storedTenant(tenantId: string): Promise<{
  kind: string;
  status: string;
  sandbox_expires_at: string | null;
  sandbox_max_users: number | null;
  sandbox_owner_email: string | null;
}> {
  const su = await superuserClient();
  const rows = await su.query<{
    kind: string;
    status: string;
    sandbox_expires_at: string | null;
    sandbox_max_users: number | null;
    sandbox_owner_email: string | null;
  }>(
    `SELECT kind, status, sandbox_expires_at::text, sandbox_max_users, sandbox_owner_email
     FROM tenants WHERE id = $1`,
    [tenantId],
  );
  await su.end();
  return rows.rows[0]!;
}

describe("PHASE-065 W-280 L1 — THE DRY-RUN (eligible, the diff, the honest state)", () => {
  it("the within-quota sandbox resolves eligible with every check ok + the entitlement diff + the PLACEHOLDER price", async () => {
    const verdict = await conversion.dryRun(SANDBOX_A, "business");
    expect(verdict.eligible).toBe(true);
    expect(verdict.blockers).toEqual([]);
    expect(verdict.currentPlanKey).toBe("starter");
    expect(verdict.planKey).toBe("business");
    expect(verdict.quotaChecks).toEqual([
      { limit: "users", usage: 2, limitValue: 10, ok: true },
      { limit: "branches", usage: 0, limitValue: 3, ok: true },
      { limit: "warehouses", usage: 0, limitValue: 6, ok: true },
    ]);
    // The diff: business grants over the starter set — the seeded plans'
    // own keys (the business plan is a strict superset of starter by
    // the 0008 seed's design).
    expect(verdict.entitlementDiff.granted.length).toBeGreaterThan(0);
    expect(verdict.entitlementDiff.dropped).toEqual([]);
    // The demo-data state honest: no purge evidence on the audit
    // ledger → still pending (the advisory axis, disclosed).
    expect(verdict.demoDataPending).toBe(true);
    expect(verdict.pricePreview.placeholder).toBe(true);
    expect(verdict.pricePreview.currencyCode).toBe("SAR");
  });
});

describe("PHASE-065 W-280 L2 — THE CUTOVER (the kind + the seam + the audit row)", () => {
  it("converts SANDBOX → STANDARD, clears ALL THREE 0060 columns, materializes the plan's entitlements, writes the platform audit row", async () => {
    const outcome = await conversion.cutover(OWNER_A, SANDBOX_A, "business");
    expect(outcome).toMatchObject({
      tenantId: SANDBOX_A,
      planKey: "business",
      kind: "STANDARD",
    });
    expect(outcome.grantedKeys).toBeGreaterThan(0);

    // THE KIND + THE THREE COLUMNS (the 0060 CHECK's own law).
    const tenant = await storedTenant(SANDBOX_A);
    expect(tenant.kind).toBe("STANDARD");
    expect(tenant.status).toBe("ACTIVE");
    expect(tenant.sandbox_expires_at).toBeNull();
    expect(tenant.sandbox_max_users).toBeNull();
    expect(tenant.sandbox_owner_email).toBeNull();

    // THE ENTITLEMENTS MATERIALIALIZED (the EXISTING provisioning seam's
    // own rows: the PLAN-sourced set, no expiry).
    const su = await superuserClient();
    const entitlementRows = await su.query<{ feature_key: string; source: string }>(
      `SELECT feature_key, source FROM entitlements
       WHERE tenant_id = $1 AND source = 'PLAN' AND expires_at IS NULL`,
      [SANDBOX_A],
    );
    await su.end();
    expect(entitlementRows.rows.length).toBe(outcome.grantedKeys);
    // A sample grant from the business plan's own set (the seed's
    // superset arm: pos.terminals is business-and-up).
    expect(entitlementRows.rows.map((row) => row.feature_key)).toContain("pos.terminals");

    // THE PLATFORM AUDIT ROW (the 0060 plane's evidence family) — the
    // audit_events table's own `before`/`after` jsonb columns (0001's
    // DDL — there is no payload column; the first DB run's probe typo,
    // disclosed + repaired in the same increment).
    const su2 = await superuserClient();
    const auditRows = await su2.query<{ before: unknown; after: unknown }>(
      `SELECT "before", "after" FROM audit_events
       WHERE tenant_id IS NULL AND action = 'platform.sandbox.converted'
         AND entity_type = 'tenant' AND entity_id = $1`,
      [SANDBOX_A],
    );
    await su2.end();
    expect(auditRows.rows).toHaveLength(1);
    expect(auditRows.rows[0]!.before).toEqual({ kind: "SANDBOX" });
    expect(auditRows.rows[0]!.after).toEqual({ kind: "STANDARD", planKey: "business" });
  });
});

describe("PHASE-065 W-280 L3 — THE POST-CUTOVER SEALS", () => {
  it("the converted tenant's dry-run is NOT eligible anymore (kind no longer SANDBOX) + the second cutover refuses typed", async () => {
    const verdict = await conversion.dryRun(SANDBOX_A, "enterprise");
    expect(verdict.eligible).toBe(false);
    expect(verdict.blockers.map((blocker) => blocker.code)).toContain("not_sandbox");
    await expect(conversion.cutover(OWNER_A, SANDBOX_A, "enterprise")).rejects.toBeInstanceOf(
      SandboxConversionBlockedError,
    );
  });
});

describe("PHASE-065 W-280 L4 — THE BLOCKED CASE (the quota gate)", () => {
  it("5 users over the starter plan's cap of 3: the dry-run resolves the exact quota blocker + the cutover refuses typed (no partial write)", async () => {
    const before = await storedTenant(SANDBOX_B);
    expect(before.kind).toBe("SANDBOX");

    const verdict = await conversion.dryRun(SANDBOX_B, "starter");
    expect(verdict.eligible).toBe(false);
    expect(verdict.blockers).toContainEqual({
      code: "quota_users",
      usage: 5,
      limitValue: 3,
    });
    expect(verdict.quotaChecks.find((check) => check.limit === "users")).toMatchObject({
      usage: 5,
      limitValue: 3,
      ok: false,
    });

    await expect(conversion.cutover(OWNER_A, SANDBOX_B, "starter")).rejects.toBeInstanceOf(
      SandboxConversionBlockedError,
    );
    // NO PARTIAL WRITE: the blocked sandbox keeps its SANDBOX shape.
    const after = await storedTenant(SANDBOX_B);
    expect(after.kind).toBe("SANDBOX");
    expect(after.sandbox_max_users).toBe(10);
  });
});
