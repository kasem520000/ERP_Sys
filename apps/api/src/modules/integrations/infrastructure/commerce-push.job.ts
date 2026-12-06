/**
 * PHASE-056 (W-106 — T-11, dated 2026-12-06): THE PRODUCT/STOCK PUSH JOB —
 * the catalog + stock push to the connected stores on the pg-boss schedule
 * (ADR-0008, the dunning-sweep shape verbatim):
 *
 * - Per ACTIVE tenant with the integrations.commerce feature ENTITLED, per
 *   CONNECTED connection: a BOUNDED batch (the SWEEP_BOUND law) of the
 *   tenant's sellable STOCK items (sku + basePrice + the on-hand qty)
 *   pushed through the connection's channel port (pushPrice + pushStock —
 *   the W-104 port arms).
 * - THE RATE-LIMIT RESPECT (the backoff law): a refused push call is
 *   CAUGHT, never retried in-run — the platform's own 429/refusal surfaces
 *   on the connection's health floor (the REAL last-call outcome) and the
 *   next cron pass retries (the schedule IS the backoff ladder).
 * - The accepted counts + the audit row per pass (the honest counts — the
 *   Salla/Zid honest limits surface accepted=0 with their reasons, never
 *   a fabricated acceptance).
 */
import type PgBoss from "pg-boss";

import { sql } from "drizzle-orm";

import type { TenantDb } from "../../../infra/db/client";
import { listActiveTenantIds } from "../../../infra/jobs/system-tenants";
import { withTenant } from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import type { CommerceAdapter } from "../adapters/commerce-adapters";
import type { CommercePlatform } from "../domain/commerce-oauth";
import * as connectionsStore from "../infrastructure/commerce-connections.store";
import { channelPortForConnection } from "../application/commerce-connections";

export const COMMERCE_PUSH_QUEUE = "integrations.commerce-push";
/** 03:15 daily — after the dunning (02:45) and warranty (02:50) sweeps. */
export const COMMERCE_PUSH_CRON = "15 3 * * *";
/** The per-tenant-per-connection bound (bounded jobs). */
const PUSH_BOUND = 200;

export interface CommercePushPass {
  readonly tenantId: string;
  readonly connectionNo: string;
  readonly platform: string;
  readonly itemsConsidered: number;
  readonly pricesAccepted: number;
  readonly stockAccepted: number;
  readonly error: string | null;
}

/**
 * One push pass over every entitled tenant's CONNECTED connections.
 * Exported for the DB spec (the dunning-sweep shape — the job function is
 * the testable unit, the cron wrapper registers it).
 */
export async function runCommercePush(
  adapters: ReadonlyMap<CommercePlatform, CommerceAdapter>,
  audit: AuditService,
): Promise<readonly CommercePushPass[]> {
  const passes: CommercePushPass[] = [];
  for (const tenantId of await listActiveTenantIds()) {
    await withTenant(tenantId, async (tx) => {
      const entitled = await tenantHasCommerce(tx);
      if (!entitled) return;
      const connections = await connectionsStore.listConnections({
        status: "CONNECTED",
        limit: 100,
      });
      for (const connection of connections) {
        if (connection.platform === "woocommerce" && connection.storeUrl === null) {
          continue;
        }
        const pass = await pushOneConnection(connection, adapters, audit).catch(
          (error: unknown): CommercePushPass => ({
            tenantId,
            connectionNo: connection.connectionNo,
            platform: connection.platform,
            itemsConsidered: 0,
            pricesAccepted: 0,
            stockAccepted: 0,
            error: error instanceof Error ? error.message : String(error),
          }),
        );
        passes.push({ ...pass, tenantId });
      }
    }).catch(() => undefined);
  }
  return passes;
}

/** One connection's bounded push (the catalog + the on-hand stock). The
 * health floor records EVERY outcome — the adapter gap, the port error,
 * and the push results alike (the REAL last-call outcome, never a skip). */
async function pushOneConnection(
  connection: connectionsStore.CommerceConnectionRow,
  adapters: ReadonlyMap<CommercePlatform, CommerceAdapter>,
  audit: AuditService,
): Promise<CommercePushPass> {
  const fail = async (error: string): Promise<CommercePushPass> => {
    await connectionsStore.recordCallOutcome({
      connectionId: connection.id,
      ok: false,
      error,
      authFailure: false,
    });
    await audit.record({
      action: "integrations.commerce_push",
      entityType: "commerce_channel_connections",
      entityId: connection.id,
      after: {
        connectionNo: connection.connectionNo,
        platform: connection.platform,
        itemsConsidered: 0,
        pricesAccepted: 0,
        stockAccepted: 0,
        error,
      },
    });
    return {
      tenantId: "",
      connectionNo: connection.connectionNo,
      platform: connection.platform,
      itemsConsidered: 0,
      pricesAccepted: 0,
      stockAccepted: 0,
      error,
    };
  };
  const adapter = adapters.get(connection.platform);
  if (adapter === undefined) {
    return fail("no adapter registered (set the platform's env credentials)");
  }
  let port: ReturnType<CommerceAdapter["channelPortFor"]>;
  try {
    port = channelPortForConnection(connection, adapters);
  } catch (portError: unknown) {
    return fail(portError instanceof Error ? portError.message : String(portError));
  }
  const { requireTenantContext } = await import("../../../infra/db/tenant-context");
  const tx = requireTenantContext().tx!;
  // The bounded catalog read: sellable STOCK items with a price or stock.
  const rows = await tx.execute(sql`
    SELECT i.sku, i.base_price AS "basePrice",
           COALESCE((SELECT sum(st.qty) FROM item_stock st
                     WHERE st.item_id = i.id), 0)::text AS "qtyOnHand"
    FROM items i
    WHERE i.deleted_at IS NULL AND i.kind = 'STOCK' AND i.status = 'ACTIVE'
    ORDER BY i.sku
    LIMIT ${PUSH_BOUND}
  `);
  const items = rows.rows as unknown as { sku: string; basePrice: string | null; qtyOnHand: string }[];
  // The rate-limit respect: a refused push call is CAUGHT — the schedule
  // IS the backoff ladder (never an in-run retry storm).
  let pricesAccepted = 0;
  let stockAccepted = 0;
  let error: string | null = null;
  try {
    const priceList = items
      .filter((item) => item.basePrice !== null)
      .map((item) => ({ sku: item.sku, price: item.basePrice!, currencyCode: "SAR" }));
    if (priceList.length > 0) {
      pricesAccepted = (await port.pushPrice(priceList)).accepted;
    }
    const stockLevels = items.map((item) => ({
      sku: item.sku,
      qty: Number.parseInt(item.qtyOnHand, 10) || 0,
    }));
    if (stockLevels.length > 0) {
      stockAccepted = (await port.pushStock(stockLevels)).accepted;
    }
  } catch (pushError: unknown) {
    error = pushError instanceof Error ? pushError.message : String(pushError);
  }
  await connectionsStore.recordCallOutcome({
    connectionId: connection.id,
    ok: error === null,
    error,
    authFailure: false,
  });
  await audit.record({
    action: "integrations.commerce_push",
    entityType: "commerce_channel_connections",
    entityId: connection.id,
    after: {
      connectionNo: connection.connectionNo,
      platform: connection.platform,
      itemsConsidered: items.length,
      pricesAccepted,
      stockAccepted,
      error,
    },
  });
  return {
    tenantId: "",
    connectionNo: connection.connectionNo,
    platform: connection.platform,
    itemsConsidered: items.length,
    pricesAccepted,
    stockAccepted,
    error,
  };
}

/** The entitlement gate (the dunning-sweep precedent): only tenants with
 * the integrations.commerce feature ENTITLED get the push. */
async function tenantHasCommerce(tx: TenantDb): Promise<boolean> {
  const rows = await tx.execute(sql`
    SELECT 1 FROM entitlements
    WHERE tenant_id = erp.current_tenant_id()
      AND feature_key = 'integrations.commerce'
      AND (expires_at IS NULL OR expires_at > now())
    LIMIT 1
  `);
  return (rows.rows as unknown as unknown[]).length > 0;
}

export async function registerCommercePushJob(
  boss: PgBoss,
  adapters: ReadonlyMap<CommercePlatform, CommerceAdapter>,
  audit: AuditService,
): Promise<void> {
  try {
    await boss.createQueue(COMMERCE_PUSH_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(COMMERCE_PUSH_QUEUE, async () => {
    await runCommercePush(adapters, audit);
  });
  await boss
    .schedule(COMMERCE_PUSH_QUEUE, COMMERCE_PUSH_CRON, { system: true })
    .catch(() => undefined);
}
