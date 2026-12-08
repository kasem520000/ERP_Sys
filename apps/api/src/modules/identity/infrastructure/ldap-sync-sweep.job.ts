import type PgBoss from "pg-boss";

import { sql } from "drizzle-orm";

import type { TenantDb } from "../../../infra/db/client";
import { listActiveTenantIds } from "../../../infra/jobs/system-tenants";
import { withTenant } from "../../../infra/db/tenant-context";
import { LdapConfigService, type LdapHarnessOptions } from "../application/ldap-config-service";
import { isSyncDue } from "../application/ldap-config-service";

/**
 * PHASE-058 (W-137 — T-05, CR-29/IN-29, dated 2026-12-08): THE LDAP SYNC
 * SWEEP (D-06 — the scorecard-sweep shape verbatim: per ACTIVE tenant,
 * entitlement-gated, degraded-boot, isolated failures never kill the
 * batch): the scheduled server-side connector run.
 *
 * - THE CADENCE: the sweep itself runs every fifteen minutes; each
 *   ACTIVE connector's OWN `sync_cron` decides whether it is DUE (the
 *   cron-parser next-fire-after-last-sync evaluation — the config's
 *   schedule is the tenant's own act, the sweep is only the heartbeat).
 * - THE ENTITLEMENT GATE: only tenants with the identity.enterprise_sso
 *   entitlement (the 0187 §2 plan grants) get the sweep.
 * - THE ISOLATION LAW (the acceptance #3 substrate): each connector
 *   syncs in its own try — a refused bind, a wedged directory, or a
 *   malformed entry marks THAT config's register (last_sync FAILED +
 *   the actionable error) and never touches the batch's other configs.
 * - THE DEGRADED BOOT: the registration failure never takes the module
 *   down (the schedule is an idempotent replace — the scorecard
 *   precedent's own discipline).
 */

export const LDAP_SYNC_SWEEP_QUEUE = "identity.ldap-sync-sweep";
export const LDAP_SYNC_SWEEP_CRON = "*/15 * * * *";

export async function runLdapSyncSweep(
  ldap: LdapConfigService,
  harnessOptions?: LdapHarnessOptions,
): Promise<void> {
  for (const tenantId of await listActiveTenantIds()) {
    await withTenant(tenantId, async (tx) => {
      const entitled = await tenantHasEnterpriseSso(tx);
      if (!entitled) return;
      const configs = await listDueConfigs(tx);
      for (const configId of configs) {
        // THE ISOLATION LAW: one failure never kills the batch — the
        // config's own register (last_sync FAILED + the actionable
        // error) is the honest surface.
        await ldap.sync(tenantId, configId, harnessOptions).catch(() => undefined);
      }
    }).catch(() => undefined);
  }
}

/** The entitlement gate: the tenant's materialized entitlements carry
 * the feature key (the 0187 §2 plan grants — business + enterprise). */
async function tenantHasEnterpriseSso(tx: TenantDb): Promise<boolean> {
  const rows = await tx.execute(sql`
    SELECT 1 FROM entitlements
    WHERE tenant_id = erp.current_tenant_id()
      AND feature_key = 'identity.enterprise_sso'
      AND (expires_at IS NULL OR expires_at > now())
    LIMIT 1
  `);
  return (rows.rows as unknown as unknown[]).length > 0;
}

/** The tenant's ACTIVE connectors whose own schedule is DUE (the
 * cron-parser evaluation — the config's schedule is the tenant's own
 * act; the sweep is only the heartbeat). */
async function listDueConfigs(tx: TenantDb): Promise<string[]> {
  const rows = await tx.execute<{
    id: string;
    syncCron: string;
    lastSyncAt: string | null;
  }>(sql`
    SELECT id, sync_cron AS "syncCron", last_sync_at AS "lastSyncAt"
    FROM ldap_configurations
    WHERE tenant_id = erp.current_tenant_id() AND status = 'ACTIVE'
    ORDER BY created_at
  `);
  return rows.rows
    .filter((row) => isSyncDue(row.syncCron, row.lastSyncAt))
    .map((row) => row.id);
}

export async function registerLdapSyncSweepJob(
  boss: PgBoss,
  ldap: LdapConfigService,
): Promise<void> {
  try {
    await boss.createQueue(LDAP_SYNC_SWEEP_QUEUE);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/exist/i.test(message)) throw error;
  }
  await boss.work(LDAP_SYNC_SWEEP_QUEUE, async () => {
    await runLdapSyncSweep(ldap);
  });
  await boss.schedule(LDAP_SYNC_SWEEP_QUEUE, LDAP_SYNC_SWEEP_CRON, { system: true }).catch(
    () => undefined,
  );
}
