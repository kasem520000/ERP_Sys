import type PgBoss from "pg-boss";

import { listActiveTenantIds } from "../../../infra/jobs/system-tenants";
import { withTenant } from "../../../infra/db/tenant-context";
import { GiftCardExpirySweepService } from "../application/gift-card-expiry-sweep-service";

/**
 * The gift-card expiry daily job (PHASE-061 W-197 — T-05; the
 * loyalty-expiry registration shape verbatim, ADR-0008):
 *
 * - `pos.gift-card-expiry-sweep` (cron `20 3 * * *` — 03:20 UTC, the
 *   retail sweep ladder's own slot: 15 minutes after the loyalty expiry
 *   sweep's 03:05 pass): per ACTIVE tenant, run the gift-card expiry
 *   sweep inside the tenant's own UoW (ADR-0005 — the handler
 *   re-establishes the tenant scope; the store floors ride RLS).
 *
 * Idempotent by construction (the register flip IS the idempotence
 * stamp — a swept card is EXPIRED and never re-enters the workset); the
 * sweep body is plain-callable so the DB specs drive it WITHOUT pg-boss
 * (the `runCalendarSweep` precedent).
 *
 * Degrade-the-feature-never-the-platform: boot registration failures are
 * swallowed at the module's own catch (the notes precedent); a failing
 * queue never blocks the API's boot.
 */

export const GIFT_CARD_EXPIRY_SWEEP_QUEUE = "pos.gift-card-expiry-sweep";
export const GIFT_CARD_EXPIRY_SWEEP_CRON = "20 3 * * *";

/** The sweep body (plain-callable — the spec's own driver). */
export async function runGiftCardExpirySweep(
  sweep: GiftCardExpirySweepService,
  asOf?: string,
): Promise<void> {
  for (const tenantId of await listActiveTenantIds()) {
    await withTenant(tenantId, async () => {
      await sweep.runSweep(asOf === undefined ? undefined : { asOf });
    });
  }
}

/** Module boot registration (the notes-jobs shape verbatim). */
export async function registerGiftCardJobs(
  boss: PgBoss,
  sweep: GiftCardExpirySweepService,
): Promise<void> {
  await createQueueTolerant(boss, GIFT_CARD_EXPIRY_SWEEP_QUEUE);
  await boss.work(GIFT_CARD_EXPIRY_SWEEP_QUEUE, async () => {
    await runGiftCardExpirySweep(sweep);
  });
  await boss
    .schedule(GIFT_CARD_EXPIRY_SWEEP_QUEUE, GIFT_CARD_EXPIRY_SWEEP_CRON, { system: true })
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
