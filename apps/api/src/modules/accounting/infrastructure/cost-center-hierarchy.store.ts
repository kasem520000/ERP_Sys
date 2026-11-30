import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import type { TenantDb } from "../../../infra/db/client";
import type { ClosurePair } from "../domain/cost-center-closure";

/**
 * PHASE-053 (W-53 — T-04, A-02/D-06): the cost-center hierarchy's own
 * store — the closure maintenance reads/writes over
 * `cost_center_hierarchies` (the 0133 derived cache) bound to the
 * ambient tenant transaction. THE MAINTENANCE LAW: the closure is
 * maintained ON WRITE by the cost-center writes — insert/re-parent
 * rebuild the affected subtree's pairs in the same transaction; the
 * SNAPSHOT refresh rebuilds the whole tenant closure (the closure IS
 * the materialized snapshot — no second table, D-06's own law).
 */

/** The ambient tenant transaction (the stores' own helper). */
function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("hierarchy access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The parentId forest (the closure's substrate — the existing table's
 * own shape, read by the service for the fold). */
export async function listCostCenterNodes(): Promise<
  { id: string; parentId: string | null; code: string; name: string; isActive: boolean }[]
> {
  const rows = await tenantTx().execute(sql`
    SELECT id, parent_id AS "parentId", code, name, is_active AS "isActive"
    FROM cost_centers ORDER BY code
  `);
  return rows.rows as unknown as {
    id: string;
    parentId: string | null;
    code: string;
    name: string;
    isActive: boolean;
  }[];
}

/** The current closure snapshot (the 0133 table's own rows). */
export async function listClosurePairs(): Promise<ClosurePair[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ancestor_id AS "ancestorId", descendant_id AS "descendantId", depth
    FROM cost_center_hierarchies
    ORDER BY ancestor_id, descendant_id, depth
  `);
  return rows.rows as unknown as ClosurePair[];
}

/** The derived cache's additive side (the insert/rebuild's own writer). */
export async function insertClosurePairs(pairs: readonly ClosurePair[]): Promise<void> {
  for (const pair of pairs) {
    await tenantTx().execute(sql`
      INSERT INTO cost_center_hierarchies (id, tenant_id, ancestor_id, descendant_id, depth)
      VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${pair.ancestorId},
              ${pair.descendantId}, ${pair.depth})
      ON CONFLICT ON CONSTRAINT uq_cost_center_hierarchies_pair DO NOTHING
    `);
  }
}

/** The derived cache's stale-pair removal (the rebuild's DELETE set —
 * the deleteGranted class, the 0133 §3 grants). */
export async function deleteClosurePairs(pairs: readonly ClosurePair[]): Promise<void> {
  for (const pair of pairs) {
    await tenantTx().execute(sql`
      DELETE FROM cost_center_hierarchies
      WHERE ancestor_id = ${pair.ancestorId} AND descendant_id = ${pair.descendantId}
    `);
  }
}

/**
 * The rollup's own-balance side: per cost center, Σ(debit − credit) in
 * BASE currency over the posted journal lines (the existing engine's own
 * reads — never a parallel computation, the red line §6.3 law).
 */
export async function ownBalancesByCostCenter(): Promise<Record<string, string>> {
  const rows = await tenantTx().execute<{ costCenterId: string; balance: string }>(sql`
    SELECT cost_center_id AS "costCenterId",
           COALESCE(SUM(CASE WHEN direction = 'DEBIT' THEN base_amount ELSE -base_amount END), 0)::text AS balance
    FROM journal_lines
    WHERE cost_center_id IS NOT NULL
    GROUP BY cost_center_id
  `);
  const balances: Record<string, string> = {};
  for (const row of rows.rows) {
    balances[row.costCenterId] = row.balance;
  }
  return balances;
}
