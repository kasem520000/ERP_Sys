import type PgBoss from "pg-boss";

import { sql } from "drizzle-orm";

import type { TenantDb } from "../../../infra/db/client";
import { listActiveTenantIds } from "../../../infra/jobs/system-tenants";
import { withTenant } from "../../../infra/db/tenant-context";
import type { RebateService } from "../application/rebate-service";

/**
 * PHASE-060 T-06 · the monthly rebate-accrual close (pg-boss, ADR-0008 —
 * the dunning-sweep shape): on the 1st of each month at 03:05 UTC
 * (deliberately AFTER the nightly dunning 02:45 + warranty 02:50
 * sweeps), close the month that just ENDED — per ACTIVE tenant with the
 * crm.depth entitlement, the RebateService.runClose over every in-force
 * agreement (the qualifying volume from the POSTED invoice lines, the
 * cumulative yearly ladder, the G-75 posting through the standing
 * PostingService seam).
 *
 * Idempotency: the one-row-per-(agreement, period) law (the store's
 * cross-version probe) + the posting engine's (source, docId, operation)
 * unique key are the double backstop — a re-fired month (the at-least-once
 * delivery class) skips every already-closed agreement and posts nothing
 * twice; zero-accrual agreements disclose in the outcome, never as rows.
 *
 * The tenant's whole close rides ONE ambient UoW (withTenant): a locked
 * period or an unmapped purpose rolls back every agreement's posting —
 * the close is all-or-nothing per tenant per period, the typed error is
 * logged (the per-tenant catch — the degraded-boot discipline), and the
 * operator re-closes after fixing the cause (the explicit close route
 * runs the same service).
 */

export const REBATE_CLOSE_QUEUE = "sales.rebate-accrual-close";
export const REBATE_CLOSE_CRON = "5 3 1 * *";

/** The previous UTC month at job time (the month that just ended). */
function previousMonth(now = new Date()): { year: number; month: number } {
  if (now.getUTCMonth() === 0) {
    return { year: now.getUTCFullYear() - 1, month: 12 };
  }
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() };
}

export async function runRebateAccrualClose(rebate: RebateService): Promise<void> {
  const period = previousMonth();
  for (const tenantId of await listActiveTenantIds()) {
    await withTenant(tenantId, async (tx) => {
      const entitled = await tenantHasRebates(tx);
      if (!entitled) return;
      await rebate.runClose(period, null).catch(() => undefined);
    }).catch(() => undefined);
  }
}

/** The entitlement gate: the depth family's own flag (the 0206
 * crm.depth plan grant — the same gate the pipeline/campaign/targets/
 * territories surfaces ride); read inside the ambient tenant UoW
 * (RLS-scoped like every tenant-plane read). */
async function tenantHasRebates(tx: TenantDb): Promise<boolean> {
  const rows = await tx.execute(sql`
    SELECT 1 FROM entitlements
    WHERE tenant_id = erp.current_tenant_id()
      AND feature_key = 'crm.depth'
      AND (expires_at IS NULL OR expires_at > now())
    LIMIT 1
  `);
  return (rows.rows as unknown as unknown[]).length > 0;
}

export async function registerRebateAccrualCloseJob(
  boss: PgBoss,
  rebate: RebateService,
): Promise<void> {
  try {
    await boss.createQueue(REBATE_CLOSE_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(REBATE_CLOSE_QUEUE, async () => {
    await runRebateAccrualClose(rebate);
  });
  await boss
    .schedule(REBATE_CLOSE_QUEUE, REBATE_CLOSE_CRON, { system: true })
    .catch(() => undefined);
}
