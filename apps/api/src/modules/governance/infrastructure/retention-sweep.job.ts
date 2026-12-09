import type PgBoss from "pg-boss";

import { sql } from "drizzle-orm";

import type { TenantDb } from "../../../infra/db/client";
import { listActiveTenantIds } from "../../../infra/jobs/system-tenants";
import { withTenant } from "../../../infra/db/tenant-context";
import { RetentionService } from "../application/retention-service";

/**
 * PHASE-058 (W-142 — T-10, CR-28/G-03, dated 2026-12-09): THE RETENTION
 * SWEEP (D-13 — the LDAP-sync-sweep shape verbatim: per ACTIVE tenant,
 * entitlement-gated, degraded-boot, isolated failures never kill the
 * batch): the scheduled retention automation.
 *
 * - THE CADENCE: daily at 03:15 UTC (the communication digest's own
 *   early-morning class — after the day's postings, before the business
 *   day); each ACTIVE policy runs through the SAME implementation the
 *   run-now button rides (the F-7/acceptance #3 law).
 * - THE ENTITLEMENT GATE: only tenants with the governance.suite
 *   entitlement (the 0187 §2 plan grants) get the sweep.
 * - THE ISOLATION LAW: each policy runs in its own catch — a failure in
 *   one policy never kills the batch's other policies (the LDAP
 *   sweep's own discipline).
 * - THE DEGRADED BOOT: the registration failure never takes the module
 *   down (the schedule is an idempotent replace).
 *
 * The sweep NEVER runs a suspended policy (the active flag is the
 * tenant's own act) and NEVER touches a legally-held subject (the
 * service's own held-subject skip — INV-042's supremacy).
 */

export const RETENTION_SWEEP_QUEUE = "governance.retention-sweep";
export const RETENTION_SWEEP_CRON = "15 3 * * *";

export async function runRetentionSweep(
  retention: RetentionService,
): Promise<void> {
  for (const tenantId of await listActiveTenantIds()) {
    await withTenant(tenantId, async (tx) => {
      const entitled = await tenantHasGovernanceSuite(tx);
      if (!entitled) return;
      const policies = await listActivePolicies(tx);
      for (const policyId of policies) {
        // THE ISOLATION LAW: one failure never kills the batch. The
        // system path carries NO actor (the audit's actor_id FK demands
        // a real user uuid — the sweep is the platform's own act).
        await retention.run(null, tenantId, policyId).catch(() => undefined);
      }
    }).catch(() => undefined);
  }
}

/** The entitlement gate: the tenant's materialized entitlements carry
 * the feature key (the 0187 §2 plan grants — business + enterprise). */
async function tenantHasGovernanceSuite(tx: TenantDb): Promise<boolean> {
  const rows = await tx.execute(sql`
    SELECT 1 FROM entitlements
    WHERE tenant_id = erp.current_tenant_id()
      AND feature_key = 'governance.suite'
      AND (expires_at IS NULL OR expires_at > now())
    LIMIT 1
  `);
  return (rows.rows as unknown as unknown[]).length > 0;
}

/** The tenant's ACTIVE policies (the suspended never run). */
async function listActivePolicies(tx: TenantDb): Promise<readonly string[]> {
  const rows = await tx.execute<{ id: string }>(sql`
    SELECT id FROM retention_policies
    WHERE tenant_id = erp.current_tenant_id() AND active
    ORDER BY created_at
  `);
  return rows.rows.map((row) => row.id);
}

export async function registerRetentionSweepJob(
  boss: PgBoss,
  retention: RetentionService,
): Promise<void> {
  try {
    await boss.createQueue(RETENTION_SWEEP_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(RETENTION_SWEEP_QUEUE, async () => {
    await runRetentionSweep(retention);
  });
  await boss.schedule(RETENTION_SWEEP_QUEUE, RETENTION_SWEEP_CRON, { system: true }).catch(
    () => undefined,
  );
}
