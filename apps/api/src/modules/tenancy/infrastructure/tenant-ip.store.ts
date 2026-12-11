import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import type { TenantDb } from "../../../infra/db/tenant-context";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-059 (W-168 — T-16, D-19, dated 2026-12-11): THE TENANT
 * SESSION-PLANE IP ALLOWLIST STORE — the ONLY writer of
 * `tenant_ip_allowlists` (0200's own register). Every statement runs in
 * the caller's ambient tenant UoW (the stores-before pattern; the 055
 * api-key store's own class).
 *
 * THE EXACT-MATCH LAW (0200 §1's own comment carried verbatim): the
 * empty register = allow-all (the optional plane — a tenant with NO
 * rows never sees a refusal); a non-empty register requires the session
 * request's source IP to match one entry EXACTLY. CIDR parsing is
 * deliberately NOT shipped — recorded in EDGE_SECURITY.md §2, never a
 * silent parse.
 *
 * THE PUT REPLACEMENT LAW (the 055 allowlist discipline verbatim): the
 * whole list replaces in ONE transaction — delete-then-insert inside
 * the caller's UoW; the register is the ONLY edge-security table with
 * the DELETE grant (an allowlist entry is removable data; the
 * offboarding purge rides the erp_migrate path).
 */

/**
 * The tenant's own entries, in the register's own order (created_at,
 * then the IP — the deterministic wire order; the service never
 * recomputes, the console renders verbatim).
 */
export async function listIps(tx: TenantDb): Promise<readonly string[]> {
  const rows = await tx.execute<{ ip_address: string }>(
    sql`SELECT "ip_address" FROM "tenant_ip_allowlists"
      WHERE "tenant_id" = ${requireTenantContext().tenantId}
      ORDER BY "created_at", "ip_address"`,
  );
  return rows.rows.map((row) => row.ip_address);
}

/** The PUT replacement — the whole list in the caller's ONE UoW (the
 * 055 replaceAllowlist precedent verbatim: delete-then-insert, the
 * before/after pair audited by the service). */
export async function replaceAllowlist(
  tx: TenantDb,
  ips: readonly string[],
  actorId: string | null,
): Promise<void> {
  const tenantId = requireTenantContext().tenantId;
  await tx.execute(sql`DELETE FROM "tenant_ip_allowlists" WHERE "tenant_id" = ${tenantId}`);
  if (ips.length === 0) {
    return;
  }
  const rows = sql.join(
    ips.map(
      (ip) =>
        sql`(${generateUuidV7()}, ${tenantId}, ${actorId}, ${actorId}, ${ip})`,
    ),
    sql`, `,
  );
  await tx.execute(sql`
    INSERT INTO "tenant_ip_allowlists" ("id", "tenant_id", "created_by", "updated_by", "ip_address")
    VALUES ${rows}
  `);
}
