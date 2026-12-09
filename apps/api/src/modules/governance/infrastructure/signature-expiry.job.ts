import type PgBoss from "pg-boss";

import { sql } from "drizzle-orm";

import type { TenantDb } from "../../../infra/db/client";
import { listActiveTenantIds } from "../../../infra/jobs/system-tenants";
import { withTenant } from "../../../infra/db/tenant-context";
import { SignatureService } from "../application/signature-service";

/**
 * PHASE-058 (W-145 — T-13, CR-28/UX-19+PP-28, dated 2026-12-09): THE
 * SIGNATURE EXPIRY SWEEP (the retention-sweep shape verbatim: per ACTIVE
 * tenant, entitlement-gated, degraded-boot, isolated failures never
 * kill the batch): the daily honest terminal for the overdue rows.
 *
 * - THE CADENCE: daily at 04:15 UTC (after the retention sweep's own
 *   early-morning slot — the same business-day discipline).
 * - THE ENTITLEMENT GATE: only tenants with the governance.suite
 *   entitlement (the 0187 §2 plan grants) get the sweep.
 * - THE ISOLATION LAW: each tenant sweeps in its own catch.
 * - THE DEGRADED BOOT: the registration failure never takes the module
 *   down (the schedule is an idempotent replace).
 *
 * THE HONEST TERMINAL: an overdue SENT/VIEWED request moves to EXPIRED
 * with the INVALIDATED-family evidence event (the ledger's own CHECK
 * vocabulary — no EXPIRED event kind exists; the expired note rides the
 * INVALIDATED evidence row) — never a silent pass.
 */

export const SIGNATURE_EXPIRY_SWEEP_QUEUE = "governance.signature-expiry-sweep";
export const SIGNATURE_EXPIRY_SWEEP_CRON = "15 4 * * *";

export async function runSignatureExpirySweep(
  signatures: SignatureService,
): Promise<void> {
  for (const tenantId of await listActiveTenantIds()) {
    await withTenant(tenantId, async (tx) => {
      const entitled = await tenantHasGovernanceSuite(tx);
      if (!entitled) return;
      // THE ISOLATION LAW: one failure never kills the batch.
      await signatures.expireOverdue(tenantId).catch(() => undefined);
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

export async function registerSignatureExpirySweepJob(
  boss: PgBoss,
  signatures: SignatureService,
): Promise<void> {
  try {
    await boss.createQueue(SIGNATURE_EXPIRY_SWEEP_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(SIGNATURE_EXPIRY_SWEEP_QUEUE, async () => {
    await runSignatureExpirySweep(signatures);
  });
  await boss
    .schedule(SIGNATURE_EXPIRY_SWEEP_QUEUE, SIGNATURE_EXPIRY_SWEEP_CRON, { system: true })
    .catch(() => undefined);
}
