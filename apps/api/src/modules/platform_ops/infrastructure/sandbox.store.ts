import { sql } from "drizzle-orm";

import type { TenantDb } from "../../../infra/db/client";
import { withPlatformScope } from "../../../infra/db/tenant-context";

/**
 * PHASE-059 (W-161 — T-09, D-09, dated 2026-12-10) · `sandbox.store` —
 * THE SANDBOX LIFECYCLE CONSOLE'S READS over the 0060 SANDBOX plane
 * (the tenants table's own kind/expires/max-users/owner columns; the
 * 040 provisioning plane's registers are NEVER written here — the
 * store is read-only, the stores-before pattern).
 *
 * THE READ LAW: every query runs in the PLATFORM scope (the operator
 * plane; the 0060 kind rows are platform-owned state, never
 * tenant-owned data — the tenants table is platform-scoped by
 * design). The sweep's CANDIDATES read is the same plane's own
 * predicate (ACTIVE + SANDBOX + expired): the suspend's transition
 * guard IS the idempotency seal — a suspended sandbox leaves the
 * candidate set, never re-processed, never a second suspend.
 */

/** The sandbox board row (the console's axes — the 0060 plane's own columns). */
export interface SandboxBoardRow {
  readonly tenantId: string;
  readonly name: string;
  readonly status: string;
  readonly expiresAt: string;
  readonly maxUsers: number | null;
  readonly ownerEmail: string | null;
  readonly templateKey: string | null;
  readonly createdAt: string;
  readonly expired: boolean;
  readonly demoDataPurged: boolean;
}

/** The sweep's candidate: an ACTIVE SANDBOX tenant past its expiry. */
export interface ExpiryCandidate {
  readonly tenantId: string;
  readonly name: string;
  readonly expiresAt: string;
}

/** The platform audit actions the sweep writes (the evidence family). */
export const SANDBOX_EXPIRED_AUDIT_ACTION = "platform.sandbox.expired";
export const SANDBOX_DEMO_PURGED_AUDIT_ACTION = "platform.sandbox.demo_data_purged";

/**
 * The sweep's candidates: ACTIVE SANDBOX tenants with
 * `sandbox_expires_at <= now` — the platform scope's own predicate.
 */
export async function listExpiryCandidates(nowIso: string): Promise<readonly ExpiryCandidate[]> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<{ id: string; name: string; expires_at: string }>(sql`
      SELECT id, name, sandbox_expires_at::text AS expires_at FROM tenants
      WHERE kind = 'SANDBOX' AND status = 'ACTIVE' AND sandbox_expires_at <= ${nowIso}::timestamptz
      ORDER BY sandbox_expires_at ASC
    `);
    return rows.rows.map((row) => ({ tenantId: row.id, name: row.name, expiresAt: row.expires_at }));
  });
}

/**
 * The board listing (the console's read): every SANDBOX tenant with the
 * live state + the demo-data-purge evidence from the platform audit
 * ledger (the sweep's own evidence actions — the audit trail is the
 * sandbox cleanup's record: the offboarding certificate belongs to the
 * two-person offboarding flow, never the sweep).
 */
export async function listSandboxBoard(limit: number): Promise<readonly SandboxBoardRow[]> {
  return withPlatformScope(async (tx) => {
    const rows = await tx.execute<{
      id: string;
      name: string;
      status: string;
      expires_at: string;
      max_users: number | null;
      owner_email: string | null;
      template_key: string | null;
      created_at: string;
    }>(sql`
      SELECT id, name, status, sandbox_expires_at::text AS expires_at,
             sandbox_max_users AS max_users, sandbox_owner_email AS owner_email,
             industry_template_key AS template_key, created_at::text AS created_at
      FROM tenants
      WHERE kind = 'SANDBOX'
      ORDER BY sandbox_expires_at DESC, id
      LIMIT ${limit}
    `);
    const tenants = rows.rows;
    if (tenants.length === 0) {
      return [];
    }
    // The purge-evidence fold: the sweep's platform audit rows, one pass
    // (the ARRAY[live params] shape — drizzle's verified ANY binding; a bare
    // JS array expands to a row constructor, not a uuid[]).
    const ids = tenants.map((row) => row.id);
    const idList = sql.join(
      ids.map((id) => sql`${id}::uuid`),
      sql`, `,
    );
    const evidence = await tx.execute<{ entity_id: string }>(sql`
      SELECT DISTINCT entity_id FROM audit_events
      WHERE tenant_id IS NULL AND action = ${SANDBOX_DEMO_PURGED_AUDIT_ACTION}
        AND entity_type = 'tenant' AND entity_id = ANY(ARRAY[${idList}])
    `);
    const purged = new Set(evidence.rows.map((row) => row.entity_id));
    const now = Date.now();
    return tenants.map((row) => ({
      tenantId: row.id,
      name: row.name,
      status: row.status,
      expiresAt: row.expires_at,
      maxUsers: row.max_users,
      ownerEmail: row.owner_email,
      templateKey: row.template_key,
      createdAt: row.created_at,
      expired: Date.parse(row.expires_at) < now,
      demoDataPurged: purged.has(row.id),
    }));
  });
}

// ---------------------------------------------------------------------------
// PHASE-065 (W-280 — T-13, D-20 THE CONVERSION LAW): THE SANDBOX→PAID
// CONVERSION READS + THE CUTOVER WRITER — the wizard's platform-console
// acts over the 0060 SANDBOX plane (the dry-run verification + the kind
// cutover; the plan assignment itself rides the EXISTING provisioning
// seam — tenancy's EntitlementsService.assignPlan through the
// platform-console assignPlan shape, never a second provisioning path).
// ---------------------------------------------------------------------------

/** The conversion's tenant read (the 0060 plane's own columns + the
 * demo-data-purge evidence fold — the board's own axes). */
export interface SandboxTenantStateRow {
  readonly tenantId: string;
  readonly name: string;
  readonly kind: string;
  readonly status: string;
  readonly expiresAt: string;
  readonly demoDataPurged: boolean;
}

/**
 * THE CONVERSION'S TENANT READ (the platform lane): the sandbox's own
 * row + the demo-data-purge evidence from the platform audit ledger
 * (the board's own fold — SANDBOX_DEMO_PURGED_AUDIT_ACTION rows; no
 * evidence + no expiry-sweep purge means the demo-seeded data is still
 * live, reported honestly by the dry-run's demoDataPending).
 */
export async function readSandboxTenantState(
  tx: TenantDb,
  tenantId: string,
): Promise<SandboxTenantStateRow | undefined> {
  const tenants = await tx.execute<{
    id: string;
    name: string;
    kind: string;
    status: string;
    expires_at: string;
  }>(sql`
    SELECT id, name, kind, status, sandbox_expires_at::text AS expires_at
    FROM tenants WHERE id = ${tenantId}::uuid LIMIT 1
  `);
  const tenant = tenants.rows[0];
  if (tenant === undefined) {
    return undefined;
  }
  const evidence = await tx.execute<{ exists: boolean }>(sql`
    SELECT EXISTS (
      SELECT 1 FROM audit_events
      WHERE tenant_id IS NULL AND action = ${SANDBOX_DEMO_PURGED_AUDIT_ACTION}
        AND entity_type = 'tenant' AND entity_id = ${tenantId}::uuid
    ) AS exists
  `);
  return {
    tenantId: tenant.id,
    name: tenant.name,
    kind: tenant.kind,
    status: tenant.status,
    expiresAt: tenant.expires_at,
    demoDataPurged: evidence.rows[0]?.exists === true,
  };
}

/**
 * THE CURRENT-PLAN READ (the TENANT lane — subscriptions carries the
 * strict tenant_isolation policy, so the read rides withTenantOnTx on
 * the caller's platform tx): the newest non-CANCELLED subscription's
 * plan key + feature_keys — the entitlement diff's own BEFORE side.
 */
export async function readSandboxCurrentPlan(
  tx: TenantDb,
): Promise<{ key: string; featureKeys: string[] } | null> {
  const rows = await tx.execute<{ key: string; featureKeys: string[] }>(sql`
    SELECT p.key, p.feature_keys AS "featureKeys"
    FROM subscriptions s
    JOIN plans p ON p.id = s.plan_id
    WHERE s.status <> 'CANCELLED'
    ORDER BY s.created_at DESC LIMIT 1
  `);
  return rows.rows[0] ?? null;
}

/**
 * THE CUTOVER WRITER (the platform lane): the GUARDED kind transition —
 * UPDATE … WHERE kind = 'SANDBOX' (the transition guard IS the
 * idempotency seal: a converted tenant left the candidate shape, a
 * re-run refuses typed at the service). The 0060 CHECK constraint
 * (ck_tenants_sandbox_shape) demands ALL THREE sandbox columns NULL on
 * a STANDARD row, so the cutover clears sandbox_expires_at +
 * sandbox_max_users + sandbox_owner_email together (the owner-email
 * contact was the sales-demo contact — the sales-demo plane it named is
 * itself gone; the column semantics live at migration 0060 §"tenants
 * markers").
 */
export async function convertSandboxTenant(
  tx: TenantDb,
  tenantId: string,
): Promise<boolean> {
  const rows = await tx.execute<{ id: string }>(sql`
    UPDATE tenants SET
      kind = 'STANDARD',
      sandbox_expires_at = NULL,
      sandbox_max_users = NULL,
      sandbox_owner_email = NULL,
      updated_at = now(), version = version + 1
    WHERE id = ${tenantId}::uuid AND kind = 'SANDBOX'
    RETURNING id
  `);
  return rows.rows.length === 1;
}
