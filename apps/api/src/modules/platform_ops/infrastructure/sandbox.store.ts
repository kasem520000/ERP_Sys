import { sql } from "drizzle-orm";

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
