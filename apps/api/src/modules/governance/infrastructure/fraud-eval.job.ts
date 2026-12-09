import type PgBoss from "pg-boss";

import { sql } from "drizzle-orm";
import { parseExpression } from "cron-parser";

import type { TenantDb } from "../../../infra/db/client";
import { listActiveTenantIds } from "../../../infra/jobs/system-tenants";
import { withTenant } from "../../../infra/db/tenant-context";
import { FraudService } from "../application/fraud-service";

/**
 * PHASE-058 (W-143 — T-11, CR-28/G-07, dated 2026-12-09): THE FRAUD
 * EVALUATION SWEEP (D-15 — the LDAP-sync-sweep shape verbatim: per ACTIVE
 * tenant, entitlement-gated, degraded-boot, isolated failures never kill
 * the batch): the scheduled deterministic evaluation.
 *
 * - THE CADENCE: the sweep itself runs every fifteen minutes; each ACTIVE
 *   rule's OWN `schedule_cron` decides whether it is DUE (the cron-parser
 *   next-fire-after-last-evaluation — the rule's schedule is the tenant's
 *   own act, the sweep is only the heartbeat).
 * - THE ENTITLEMENT GATE: only tenants with the governance.suite
 *   entitlement (the 0187 §2 plan grants) get the sweep.
 * - THE ISOLATION LAW: each rule evaluates in its own catch — a failure
 *   in one rule never kills the batch's other rules (the LDAP sweep's own
 *   discipline).
 * - THE DEGRADED BOOT: the registration failure never takes the module
 *   down (the schedule is an idempotent replace).
 * - THE SAME IMPLEMENTATION: the sweep rides the service's own evaluate
 *   (never a second engine — the F-7/acceptance #3 law).
 * - THE SYSTEM PATH CARRIES NO ACTOR (the audit actor_id FK demands a
 *   real user uuid — the W-142 sweep's own catch).
 */

export const FRAUD_EVAL_SWEEP_QUEUE = "governance.fraud-eval-sweep";
export const FRAUD_EVAL_SWEEP_CRON = "*/15 * * * *";

export async function runFraudEvalSweep(fraud: FraudService): Promise<void> {
  for (const tenantId of await listActiveTenantIds()) {
    await withTenant(tenantId, async (tx) => {
      const entitled = await tenantHasGovernanceSuite(tx);
      if (!entitled) return;
      const rules = await listDueRules(tx);
      for (const ruleId of rules) {
        // THE ISOLATION LAW: one failure never kills the batch. The
        // system path carries NO actor (the audit actor_id FK demands a
        // real user uuid — the sweep is the platform's own act).
        await fraud.evaluateRule(null, tenantId, ruleId).catch(() => undefined);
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

/** The tenant's ACTIVE rules whose own schedule is DUE (the cron-parser
 * evaluation — the LDAP isSyncDue discipline verbatim: the next fire
 * after the last evaluation must be in the past). */
export function isRuleDue(scheduleCron: string, lastEvaluatedAt: string | null, now = new Date()): boolean {
  const anchor = lastEvaluatedAt === null ? null : new Date(lastEvaluatedAt);
  if (anchor === null) return true;
  let next: Date;
  try {
    const iterator = parseExpression(scheduleCron, { currentDate: anchor });
    next = iterator.next().toDate();
  } catch {
    // An unparsable stored cron (never creatable through the service
    // seam) reads as not-due: the sweep never crashes on a corrupt row.
    return false;
  }
  return next.getTime() <= now.getTime();
}

async function listDueRules(tx: TenantDb): Promise<string[]> {
  const rows = await tx.execute<{ id: string; scheduleCron: string; lastEvaluatedAt: string | null }>(sql`
    SELECT id, schedule_cron AS "scheduleCron", last_evaluated_at AS "lastEvaluatedAt"
    FROM fraud_rules
    WHERE tenant_id = erp.current_tenant_id() AND active
    ORDER BY created_at
  `);
  return rows.rows
    .filter((row) => isRuleDue(row.scheduleCron, row.lastEvaluatedAt))
    .map((row) => row.id);
}

export async function registerFraudEvalSweepJob(
  boss: PgBoss,
  fraud: FraudService,
): Promise<void> {
  try {
    await boss.createQueue(FRAUD_EVAL_SWEEP_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(FRAUD_EVAL_SWEEP_QUEUE, async () => {
    await runFraudEvalSweep(fraud);
  });
  await boss.schedule(FRAUD_EVAL_SWEEP_QUEUE, FRAUD_EVAL_SWEEP_CRON, { system: true }).catch(
    () => undefined,
  );
}
