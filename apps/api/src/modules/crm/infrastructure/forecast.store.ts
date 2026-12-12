import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * Forecast store (PHASE-060 W-185 — T-12; migration 0202 §4 — the master
 * plan's D-13 shape): the ONLY writer + reader of the `sales_forecasts`
 * register. Every statement runs in the caller's ambient tenant UoW so a
 * failure anywhere rolls the whole business operation back (INV-018
 * discipline). The register is APPEND-ONLY, never mutated (the 0202 table's
 * own letter): one row per (tenant, period) — the duplicate-period probe
 * is the service's law; the store carries no UPDATE path at all.
 *
 * The register's own rows never post a journal — the forecast is a pure
 * CRM/analytics register (MASTER-PLAN §0c: the posting engine is never
 * invoked by forecast writes); the weighted values it freezes derive
 * through INV-043's ONE shared function (the pipeline store), and the
 * baseline derives through the governed `sales` dataset (the 057
 * dataset law) — both read in the SERVICE before the insert lands here.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("crm access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface ForecastSnapshotRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  periodYear: number;
  periodMonth: number | null;
  weightedValue: string;
  baselineValue: string;
  opportunityCount: number;
  snapshotAt: string;
  note: string | null;
  noteAr: string | null;
}

const SNAPSHOT_COLUMNS = sql`id, created_at::text AS "createdAt", updated_at::text AS "updatedAt",
  created_by AS "createdBy", period_year AS "periodYear", period_month AS "periodMonth",
  weighted_value::text AS "weightedValue", baseline_value::text AS "baselineValue",
  opportunity_count AS "opportunityCount", snapshot_at::text AS "snapshotAt", note, note_ar AS "noteAr"`;

export interface SnapshotInsert {
  periodYear: number;
  periodMonth: number | null;
  weightedValue: string;
  baselineValue: string;
  opportunityCount: number;
  note: string | null;
  noteAr: string | null;
  actorId: string | null;
}

export async function insertSnapshot(input: SnapshotInsert): Promise<ForecastSnapshotRow> {
  const tx = tenantTx();
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO sales_forecasts
      (id, tenant_id, created_by, period_year, period_month, weighted_value,
       baseline_value, opportunity_count, note, note_ar)
    VALUES (${id}, erp.current_tenant_id(), ${input.actorId}, ${input.periodYear},
            ${input.periodMonth}, ${input.weightedValue}, ${input.baselineValue},
            ${input.opportunityCount}, ${input.note}, ${input.noteAr})
  `);
  return (await findSnapshotById(id))!;
}

export async function findSnapshotById(id: string): Promise<ForecastSnapshotRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SNAPSHOT_COLUMNS} FROM sales_forecasts WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as ForecastSnapshotRow[])[0];
}

/** The one-row-per-period probe (D-13): the duplicate-period refusal's
 * own read — the (tenant, year, month) natural key the 0202 register
 * carries as its ix_sales_forecasts_tenant_period lookup. NULLS match
 * NULLS on the optional month (a yearly snapshot is its own period). */
export async function findSnapshotByPeriod(
  year: number,
  month: number | null,
): Promise<ForecastSnapshotRow | undefined> {
  // The ::int casts — the W-178 probe lesson verbatim: PostgreSQL cannot
  // infer a parameter's type in an IS NOT DISTINCT FROM context, and the
  // null monthly period must stay distinguishable from a typed bind.
  const rows = await tenantTx().execute(sql`
    SELECT ${SNAPSHOT_COLUMNS} FROM sales_forecasts
    WHERE period_year = ${year}::int AND period_month IS NOT DISTINCT FROM ${month}::int
    LIMIT 1
  `);
  return (rows.rows as unknown as ForecastSnapshotRow[])[0];
}

export async function listSnapshots(limit: number): Promise<ForecastSnapshotRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SNAPSHOT_COLUMNS} FROM sales_forecasts
    ORDER BY period_year DESC, period_month DESC NULLS FIRST, snapshot_at DESC
    LIMIT ${limit}
  `);
  return rows.rows as unknown as ForecastSnapshotRow[];
}
