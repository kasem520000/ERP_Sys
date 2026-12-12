import type PgBoss from "pg-boss";

import { sql } from "drizzle-orm";

import { type TenantDb } from "../../../infra/db/client";
import { listActiveTenantIds } from "../../../infra/jobs/system-tenants";
import { withTenant } from "../../../infra/db/tenant-context";
import type { CreditScoringService } from "../application/credit-scoring-service";

/**
 * PHASE-060 W-187 · T-14 — the nightly credit-scoring sweep (pg-boss,
 * ADR-0008 — the dunning-sweep shape): per ACTIVE tenant, ONE bounded
 * pass over the CUSTOMERs with posted-credit invoice activity — each
 * partner's factors recomputed at the sweep date, the append-only score
 * rows minted, the trigger laws applied (the review task through the
 * crm_tasks substrate, deduped; the class flip through the 039 review
 * path, only on a change).
 *
 * Cron 55 2 * * * — deliberately AFTER the dunning sweep at 2:45 and the
 * warranty expiry sweep at 2:50 (the collections ladder and the expiry
 * notifications surface first in the morning inbox; the score then reads
 * the settled state the same night's collections pass left standing), and
 * BEFORE the task-reminder sweep at 5:30 (a review task minted here gets
 * its reminder the same morning).
 *
 * Eligibility: only tenants with the crm.depth feature ENTITLED get the
 * sweep (the plan-grant read inside the ambient tenant UoW — the
 * dunning entitlement-gate precedent).
 *
 * Idempotency: the score register is append-only BY DESIGN (history is
 * the product); the re-run nets are the task dedupe probe (one OPEN
 * credit-review task per partner) + the flip-only-on-a-change law + the
 * per-partner catch (one partner's refusal never aborts the pass).
 */

export const CREDIT_SCORING_SWEEP_QUEUE = "crm.credit-scoring-sweep";
export const CREDIT_SCORING_SWEEP_CRON = "55 2 * * *";
/** The per-tenant-per-run bound (bounded jobs — the standing law). */
const SWEEP_BOUND = 200;

export async function runCreditScoringSweep(
  scoring: CreditScoringService,
  limit = SWEEP_BOUND,
): Promise<void> {
  for (const tenantId of await listActiveTenantIds()) {
    await withTenant(tenantId, async (tx) => {
      const entitled = await tenantHasCrmDepth(tx);
      if (!entitled) return;
      await scoring.sweep({ limit }).catch(() => undefined);
    }).catch(() => undefined);
  }
}

/** The entitlement gate: the tenant's materialized entitlements carry the
 * feature key (PLAN/MANUAL — the tenancy store's table); read inside the
 * ambient tenant UoW (RLS-scoped like every tenant-plane read). */
async function tenantHasCrmDepth(tx: TenantDb): Promise<boolean> {
  const rows = await tx.execute(sql`
    SELECT 1 FROM entitlements
    WHERE tenant_id = erp.current_tenant_id()
      AND feature_key = 'crm.depth'
      AND (expires_at IS NULL OR expires_at > now())
    LIMIT 1
  `);
  return (rows.rows as unknown as unknown[]).length > 0;
}

export async function registerCreditScoringSweepJob(
  boss: PgBoss,
  scoring: CreditScoringService,
): Promise<void> {
  try {
    await boss.createQueue(CREDIT_SCORING_SWEEP_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(CREDIT_SCORING_SWEEP_QUEUE, async () => {
    await runCreditScoringSweep(scoring);
  });
  await boss
    .schedule(CREDIT_SCORING_SWEEP_QUEUE, CREDIT_SCORING_SWEEP_CRON, { system: true })
    .catch(() => undefined);
}
