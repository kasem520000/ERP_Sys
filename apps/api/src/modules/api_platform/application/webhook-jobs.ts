import { Injectable, type OnModuleInit } from "@nestjs/common";

import { getBoss } from "../../../infra/jobs/boss";
import { childLogger } from "../../../infra/observability/logger";
import { withTenant } from "../../../infra/db/tenant-context";
import {
  deliverOne,
  runWebhookDeliveryPass,
  setDeliveryCreatedHook,
} from "./webhook-engine";
import * as store from "../infrastructure/webhook.store";

/**
 * PHASE-055 (W-88 — T-08, D-12, dated 2026-12-05): THE WEBHOOK WORKER
 * TRANSPORT — the pg-boss pair (D-12's letter: «the worker transport =
 * the pg-boss queue + the standby sweep»):
 *
 * - `api_platform.webhook.deliver` — the fast lane: the fan-out's own
 *   best-effort enqueue (a per-delivery job → `deliverOne` through the
 *   real transport as soon as a worker picks it up). A failed enqueue
 *   never blocks the fan-out (the delivery row is the source of truth;
 *   the sweep catches every straggler).
 * - `api_platform.webhook.sweep` — THE STANDBY SWEEP (the candidate
 *   TENTH standing isolate, declared at the master plan §3 W-88): the
 *   every-minute cron pass over every ACTIVE tenant's due PENDING
 *   deliveries (the fresh rows + the retry rows whose next_retry has
 *   arrived) — idempotent, plain-callable (`runWebhookDeliveryPass` —
 *   the specs drive it directly, the einvoicing precedent).
 *
 * The queue registration is the inventory-module shape verbatim:
 * createQueue (idempotent) → work (the handler) → schedule (the cron,
 * an idempotent upsert by name — re-booting replaces, never
 * duplicates; failures never block module init).
 */

const log = childLogger({ module: "webhook-jobs" });

export const WEBHOOK_DELIVER_QUEUE = "api_platform.webhook.deliver";
export const WEBHOOK_SWEEP_QUEUE = "api_platform.webhook.sweep";
export const WEBHOOK_SWEEP_CRON = "* * * * *";

interface DeliverJobPayload {
  tenantId: string;
  deliveryId: string;
}

/** The fan-out's own best-effort enqueue (the fast lane): a failed
 * enqueue is logged, never thrown — the delivery row is the source of
 * truth and the sweep delivers everything the queue missed. */
export async function enqueueDeliveryJob(tenantId: string, deliveryId: string): Promise<void> {
  try {
    const boss = getBoss();
    await boss
      .createQueue(WEBHOOK_DELIVER_QUEUE)
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        if (!/exist/i.test(message)) {
          throw error;
        }
      });
    await boss.send(
      WEBHOOK_DELIVER_QUEUE,
      { tenantId, deliveryId } satisfies DeliverJobPayload,
      { retryLimit: 2 },
    );
  } catch (error) {
    log.warn(
      { action: "webhook-enqueue-degraded", deliveryId, err: error },
      "the webhook delivery enqueue degraded (the standby sweep delivers the row)",
    );
  }
}

@Injectable()
export class WebhookJobs implements OnModuleInit {
  async onModuleInit(): Promise<void> {
    // THE FAST LANE'S WIRING — the fan-out's delivery-created hook is
    // the pg-boss enqueue (best-effort inside the hook; the delivery
    // row is the source of truth, the sweep the backstop).
    setDeliveryCreatedHook((tenantId, deliveryId) => {
      void enqueueDeliveryJob(tenantId, deliveryId);
    });
    const boss = getBoss();
    await boss
      .createQueue(WEBHOOK_DELIVER_QUEUE)
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        if (!/exist/i.test(message)) {
          throw error;
        }
      });
    await boss.work<DeliverJobPayload>(WEBHOOK_DELIVER_QUEUE, async (jobs) => {
      // The fast lane's handler: one idempotent delivery hop per job —
      // a DELIVERED row is never re-picked (the status floor); a
      // straggler the queue re-delivers just re-runs the hop.
      for (const job of jobs) {
        try {
          await withTenant(job.data.tenantId, async () => {
            const row = await store.findDueDeliveryById(job.data.deliveryId);
            if (row !== undefined) {
              await deliverOne(row);
            }
          });
        } catch (error) {
          log.warn(
            { action: "webhook-deliver-job-error", deliveryId: job.data.deliveryId, err: error },
            "a webhook deliver job failed (the sweep is the backstop)",
          );
        }
      }
    });
    await boss
      .createQueue(WEBHOOK_SWEEP_QUEUE)
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        if (!/exist/i.test(message)) {
          throw error;
        }
      });
    await boss.work<{ system: true }>(WEBHOOK_SWEEP_QUEUE, async (jobs) => {
      for (let index = 0; index < jobs.length; index += 1) {
        await runWebhookDeliveryPass();
      }
    });
    await boss
      .schedule(WEBHOOK_SWEEP_QUEUE, WEBHOOK_SWEEP_CRON, { system: true })
      .catch(() => undefined);
  }
}
