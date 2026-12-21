import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-068 (W-327 — T-09, CR-44): the subscription metered-usage
 * register's own read/write plane — raw SQL through Drizzle's `sql`
 * templates over the ambient tenant transaction (the recurring-invoice
 * store / crm.store precedent), over the W-319 0269 §1 register
 * `subscription_usage_events` (the honest naming deviation disclosed
 * there: the plan's "usage_events" is already the 065 growth telemetry
 * register).
 *
 * **THE METERED RATING FLOOR (D-07/BR-120) at the store plane**: the
 * events land UNRATED (ingestion); the RATED stamp is a GUARDED,
 * append-only terminal UPDATE — `rated_status = 'UNRATED'` in the
 * WHERE makes a raced or replayed stamp match NOTHING (once rated,
 * never re-rated — corrections are credit movements, never edits,
 * D-03); the schema's `ck_subscription_usage_events_rated_shape` CHECK
 * (a RATED row ⇔ its rated invoice line + rated_at) is the floor of
 * last resort. NO DELETE anywhere (the 0269 grants class).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("subscription usage access requires an ambient tenant scope");
  }
  return context.tx;
}

/** One metered-usage event row (the 0269 §1 columns). */
export interface UsageEventRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  contractId: string;
  feeItemId: string;
  occurredAt: string;
  quantity: string;
  unit: string;
  ratedStatus: string;
  ratedInvoiceLineId: string | null;
  ratedAt: string | null;
}

const EVENT_COLUMNS = sql`id, created_at::text AS "createdAt", updated_at::text AS "updatedAt",
  created_by AS "createdBy", contract_id AS "contractId", fee_item_id AS "feeItemId",
  occurred_at::text AS "occurredAt", quantity::text AS quantity, unit,
  rated_status AS "ratedStatus", rated_invoice_line_id AS "ratedInvoiceLineId",
  rated_at::text AS "ratedAt"`;

/** **THE INGESTION INSERT** — an UNRATED event lands (the metered
 * service's own quantity/unit pair; the rating happens ONLY against a
 * priced plan line, at the scheduled invoice's billing run). */
export async function insertUsageEvent(input: {
  actorId: string | null;
  contractId: string;
  feeItemId: string;
  occurredAt: string;
  quantity: string;
  unit: string;
}): Promise<UsageEventRow> {
  const id = generateUuidV7();
  const rows = await tenantTx().execute(sql`
    INSERT INTO subscription_usage_events (id, tenant_id, created_by, contract_id, fee_item_id,
                                           occurred_at, quantity, unit, rated_status)
    VALUES (${id}, erp.current_tenant_id(), ${input.actorId}, ${input.contractId}, ${input.feeItemId},
            ${input.occurredAt}, ${input.quantity}, ${input.unit}, 'UNRATED')
    RETURNING ${EVENT_COLUMNS}
  `);
  return (rows.rows as unknown as UsageEventRow[])[0]!;
}

/** The fee item's existence probe (the A7 read — unknown and foreign
 * ids render identically under RLS). */
export async function findUsageFeeItem(id: string): Promise<{ id: string } | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT id FROM items WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as { id: string }[])[0];
}

export async function findUsageEventById(id: string): Promise<UsageEventRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${EVENT_COLUMNS} FROM subscription_usage_events WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as UsageEventRow[])[0];
}

/** The register board (the console walk — the contract + rated-status
 * filters riding the register's own vocabulary; the unrated queue is
 * the `ratedStatus=UNRATED` arm). */
export async function listUsageEvents(filter: {
  contractId?: string;
  ratedStatus?: string;
  limit: number;
}): Promise<UsageEventRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${EVENT_COLUMNS} FROM subscription_usage_events
    WHERE (${filter.contractId ?? null}::uuid IS NULL OR contract_id = ${filter.contractId ?? null})
      AND (${filter.ratedStatus ?? null}::text IS NULL OR rated_status = ${filter.ratedStatus ?? null})
    ORDER BY occurred_at, id
    LIMIT ${filter.limit}
  `);
  return rows.rows as unknown as UsageEventRow[];
}

/**
 * **THE RATING SCAN** — the contract's UNRATED events for one fee item
 * whose occurrence date falls inside a period window (the due schedule
 * entry's own [period_start, period_end]): the events the billing run
 * MAY rate against that entry's priced plan line. The window is closed
 * on both ends (the period's own grid semantics).
 */
export async function listUnratedEventsForPlanLine(input: {
  contractId: string;
  feeItemId: string;
  fromDate: string;
  toDate: string;
}): Promise<UsageEventRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${EVENT_COLUMNS} FROM subscription_usage_events
    WHERE contract_id = ${input.contractId}
      AND fee_item_id = ${input.feeItemId}
      AND rated_status = 'UNRATED'
      AND (occurred_at AT TIME ZONE 'UTC')::date BETWEEN ${input.fromDate} AND ${input.toDate}
    ORDER BY occurred_at, id
  `);
  return rows.rows as unknown as UsageEventRow[];
}

/**
 * **THE RATED STAMP (the guarded append-only terminal)** — one
 * conditional UPDATE moving ONLY still-UNRATED rows to RATED with the
 * rated-line link + rated_at (the rated-shape CHECK at the schema
 * floor); a raced or replayed stamp matches NOTHING — once rated,
 * never re-rated (D-03). Returns the actually-stamped ids.
 */
export async function markUsageEventsRated(input: {
  eventIds: readonly string[];
  ratedInvoiceLineId: string;
}): Promise<string[]> {
  if (input.eventIds.length === 0) return [];
  const ids = [...input.eventIds];
  const rows = await tenantTx().execute(sql`
    UPDATE subscription_usage_events
    SET rated_status = 'RATED', rated_invoice_line_id = ${input.ratedInvoiceLineId},
        rated_at = now(), version = version + 1, updated_at = now()
    WHERE id = ANY(${ids}) AND rated_status = 'UNRATED'
    RETURNING id
  `);
  return (rows.rows as unknown as { id: string }[]).map((row) => row.id);
}
