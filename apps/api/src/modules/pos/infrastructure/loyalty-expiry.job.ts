import type PgBoss from "pg-boss";

import { listActiveTenantIds } from "../../../infra/jobs/system-tenants";
import { withTenant } from "../../../infra/db/tenant-context";
import { LoyaltyExpirySweepService } from "../application/loyalty-expiry-sweep-service";

/**
 * The loyalty expiry daily job (PHASE-061 W-195 — T-03; the
 * notes-calendar registration shape, ADR-0008):
 *
 * - `pos.loyalty-expiry-sweep` (cron `5 3 * * *` — 03:05 UTC, the
 *   standing sweep ladder's own slot): per ACTIVE tenant, run the FIFO
 *   expiry sweep inside the tenant's own UoW (ADR-0005 — the handler
 *   re-establishes the tenant scope; the store floors ride RLS).
 *
 * Idempotent by construction (the walk re-derives settled lots at
 * remaining 0 — a re-run posts nothing); the sweep body is
 * plain-callable so the DB specs drive it WITHOUT pg-boss
 * (the `runCalendarSweep` precedent).
 *
 * Degrade-the-feature-never-the-platform: boot registration failures are
 * swallowed at the module's own catch (the notes precedent); a failing
 * queue never blocks the API's boot.
 */

export const LOYALTY_EXPIRY_SWEEP_QUEUE = "pos.loyalty-expiry-sweep";
export const LOYALTY_EXPIRY_SWEEP_CRON = "5 3 * * *";

/** The sweep body (plain-callable — the spec's own driver). */
export async function runLoyaltyExpirySweep(
  sweep: LoyaltyExpirySweepService,
  asOf?: string,
): Promise<void> {
  for (const tenantId of await listActiveTenantIds()) {
    await withTenant(tenantId, async () => {
      await sweep.runSweep(asOf === undefined ? undefined : { asOf });
    });
  }
}

/** Module boot registration (the notes-jobs shape verbatim). */
export async function registerLoyaltyJobs(boss: PgBoss, sweep: LoyaltyExpirySweepService): Promise<void> {
  await createQueueTolerant(boss, LOYALTY_EXPIRY_SWEEP_QUEUE);
  await boss.work(LOYALTY_EXPIRY_SWEEP_QUEUE, async () => {
    await runLoyaltyExpirySweep(sweep);
  });
  await boss
    .schedule(LOYALTY_EXPIRY_SWEEP_QUEUE, LOYALTY_EXPIRY_SWEEP_CRON, { system: true })
    .catch(() => undefined);
}

async function createQueueTolerant(boss: PgBoss, queue: string): Promise<void> {
  try {
    await boss.createQueue(queue);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
}
