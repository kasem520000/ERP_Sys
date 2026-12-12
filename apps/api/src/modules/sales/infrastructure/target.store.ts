import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * Sales-target store (PHASE-060 T-05; migration 0202 §1 — the master
 * plan's D-05 shape): the ONLY writer of the `sales_targets` register —
 * the axis discriminator (REP | TEAM | TERRITORY) × the period (year +
 * the optional month; NULL month = the annual target) × the amount. The
 * TEAM axis carries the honest free-label bridge (the HR plane's team
 * register does not exist in the base — D-05's own letter). THE
 * VS-ACTUAL AGGREGATION rides the 057 dataset law (the target service
 * reads the governed `sales` dataset through the executor — never raw
 * SQL at the surface); this store keeps the register's own reads.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("sales access requires an ambient tenant scope");
  }
  return context.tx;
}

export type TargetKind = "REP" | "TEAM" | "TERRITORY";

export interface SalesTargetRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  targetKind: TargetKind;
  targetUserId: string | null;
  targetTerritoryId: string | null;
  teamLabel: string | null;
  periodYear: number;
  periodMonth: number | null;
  amount: string;
  currencyCode: string;
  note: string | null;
  noteAr: string | null;
}

const TARGET_COLUMNS = sql`id, created_at::text AS "createdAt", updated_at::text AS "updatedAt",
  created_by AS "createdBy", target_kind AS "targetKind", target_user_id AS "targetUserId",
  target_territory_id AS "targetTerritoryId", team_label AS "teamLabel",
  period_year AS "periodYear", period_month AS "periodMonth", amount::text AS "amount",
  currency_code AS "currencyCode", note, note_ar AS "noteAr"`;

export async function insertTarget(input: {
  targetKind: TargetKind;
  targetUserId: string | null;
  targetTerritoryId: string | null;
  teamLabel: string | null;
  periodYear: number;
  periodMonth: number | null;
  amount: string;
  currencyCode: string;
  note: string | null;
  noteAr: string | null;
  actorId: string | null;
}): Promise<SalesTargetRow> {
  const tx = tenantTx();
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO sales_targets (id, tenant_id, created_by, target_kind, target_user_id,
                               target_territory_id, team_label, period_year, period_month,
                               amount, currency_code, note, note_ar)
    VALUES (${id}, erp.current_tenant_id(), ${input.actorId}, ${input.targetKind},
            ${input.targetUserId}, ${input.targetTerritoryId}, ${input.teamLabel},
            ${input.periodYear}, ${input.periodMonth}, ${input.amount}, ${input.currencyCode},
            ${input.note}, ${input.noteAr})
  `);
  return (await findTargetById(id))!;
}

export async function findTargetById(id: string): Promise<SalesTargetRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${TARGET_COLUMNS} FROM sales_targets WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as SalesTargetRow[])[0];
}

export async function listTargets(filter: {
  year?: number;
  month?: number;
  limit: number;
}): Promise<SalesTargetRow[]> {
  const yearWhere = filter.year === undefined ? sql`` : sql`AND period_year = ${filter.year}`;
  // NULL month (the annual row) matches the unfiltered month read; an
  // explicit month matches BOTH the month row AND the annual row (the
  // annual target governs the year; the month row refines it).
  const monthWhere =
    filter.month === undefined
      ? sql``
      : sql`AND (period_month = ${filter.month} OR period_month IS NULL)`;
  const rows = await tenantTx().execute(sql`
    SELECT ${TARGET_COLUMNS} FROM sales_targets
    WHERE true ${yearWhere} ${monthWhere}
    ORDER BY period_year DESC, period_month ASC NULLS FIRST, target_kind LIMIT ${filter.limit}
  `);
  return rows.rows as unknown as SalesTargetRow[];
}

export async function patchTarget(
  id: string,
  patch: { amount?: string; note?: string | null; noteAr?: string | null },
): Promise<void> {
  const sets: ReturnType<typeof sql>[] = [sql`updated_at = now(), version = version + 1`];
  if (patch.amount !== undefined) sets.push(sql`amount = ${patch.amount}`);
  if (patch.note !== undefined) sets.push(sql`note = ${patch.note}`);
  if (patch.noteAr !== undefined) sets.push(sql`note_ar = ${patch.noteAr}`);
  await tenantTx().execute(sql`
    UPDATE sales_targets SET ${sql.join(sets, sql`, `)} WHERE id = ${id}
  `);
}

export async function deleteTarget(id: string): Promise<void> {
  await tenantTx().execute(sql`DELETE FROM sales_targets WHERE id = ${id}`);
}

// -- THE REP-LANE BRIDGE (D-05's own reconciliation, W-178) ---------------------
// The shipped registers carry NO user→rep FK (sales_reps is the
// PHASE-017 standalone register — code/name/email/phone, no user_id;
// sales_targets.target_user_id FKs users). The registers' ONE shared
// identity field is the EMAIL (users.email ↔ sales_reps.email) — the
// documented bridge this wave discloses + tests; an unresolved user
// renders the honest N/A row (REP_LANE_UNRESOLVED), never a fabricated
// attribution.

export async function findUserEmailById(userId: string): Promise<string | null> {
  const rows = await tenantTx().execute<{ email: string }>(sql`
    SELECT email FROM users WHERE id = ${userId} LIMIT 1
  `);
  return (rows.rows as unknown as { email: string }[])[0]?.email ?? null;
}

export async function findActiveRepIdByEmail(email: string): Promise<string | null> {
  const rows = await tenantTx().execute<{ id: string }>(sql`
    SELECT id FROM sales_reps WHERE lower(email) = lower(${email}) AND status = 'ACTIVE'
    ORDER BY created_at LIMIT 1
  `);
  return (rows.rows as unknown as { id: string }[])[0]?.id ?? null;
}
