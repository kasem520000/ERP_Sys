import type PgBoss from "pg-boss";

import { sql } from "drizzle-orm";

import type { TenantDb } from "../../../infra/db/client";
import { listActiveTenantIds } from "../../../infra/jobs/system-tenants";
import { withTenant } from "../../../infra/db/tenant-context";
import type { GuaranteesService } from "../application/guarantees-service";

/**
 * PHASE-053 (W-60 — T-10, D-12) · the guarantees expiry sweep (pg-boss,
 * ADR-0008 — the asset-expiry-sweep shape, the 049 precedent): per ACTIVE
 * tenant, walk the 30/14/7/1 ladder over the ACTIVE guarantees and emit
 * the structurally-deduped inbox notifications (category 'treasury' —
 * the 0143 widening's own member, severity info at the ≥ 14-day bands /
 * warning below / critical at the terminus). The run's seal (the audit
 * record `treasury.guarantees_sweep_run`) lands after the pass succeeded,
 * in the same ambient transaction — the audit plane IS the job log.
 *
 * THE CLOCK LAW: every date derives from the database's own CURRENT_DATE
 * inside the probes' SQL — NO Date.now()+delta anywhere in the sweep's
 * path.
 *
 * NO ARMING, NO DOUBLE LAUNCH: the sweep never pre-creates state; the
 * dedupe is STRUCTURAL (uq_notifications_dedupe — the key
 * `treasury:{guaranteeId}:{threshold}`), so re-runs, the nightly cron,
 * and a raced concurrent pass all converge.
 *
 * Eligibility: tenants entitled to the `treasury.guarantees` feature
 * flag (the W-52 0142 §2 plan grants — a tenant without the flag has no
 * guarantees register to sweep; the plan-grant read runs inside the
 * ambient tenant UoW, the warranty entitlement-gate precedent).
 *
 * Schedule: daily 05:30 UTC — the nightly ladder's window after the
 * cmms/quality/trade sweeps (the 03:30–04:30 cluster), before the
 * workflow escalation sweep (05:45) — the EIGHTH standing isolate's
 * own free slot.
 */

export const GUARANTEES_SWEEP_QUEUE = "guarantees-expiry-sweep";
export const GUARANTEES_SWEEP_CRON = "30 5 * * *";

export async function runGuaranteesSweep(sweep: GuaranteesService): Promise<void> {
  for (const tenantId of await listActiveTenantIds()) {
    await withTenant(tenantId, async (tx) => {
      const entitled = await tenantHasGuaranteesPlane(tx);
      if (!entitled) return;
      await sweep.runSweep().catch(() => undefined);
    }).catch(() => undefined);
  }
}

async function tenantHasGuaranteesPlane(tx: TenantDb): Promise<boolean> {
  const rows = await tx.execute(sql`
    SELECT 1 FROM entitlements
    WHERE tenant_id = erp.current_tenant_id()
      AND feature_key = 'treasury.guarantees'
      AND (expires_at IS NULL OR expires_at > now())
    LIMIT 1
  `);
  return (rows.rows as unknown as unknown[]).length > 0;
}

export async function registerGuaranteesJob(
  boss: PgBoss,
  sweep: GuaranteesService,
): Promise<void> {
  try {
    await boss.createQueue(GUARANTEES_SWEEP_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(GUARANTEES_SWEEP_QUEUE, async () => {
    await runGuaranteesSweep(sweep);
  });
  await boss.schedule(GUARANTEES_SWEEP_QUEUE, GUARANTEES_SWEEP_CRON, undefined, {
    tz: "UTC",
  });
}
