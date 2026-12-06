/**
 * PHASE-056 (W-105 — T-10, D-11): the store-order staging store — the 0166
 * staging register's ONLY read/write face (Drizzle-parameterized SQL, the
 * ambient tenant UoW — the stores-before pattern).
 *
 * THE UPSERT-BY-NATURAL-KEY LAW (the PHASE-023 T8 discipline carried
 * verbatim): the natural key (connection, channel order id) is UNIQUE —
 * a NEW order inserts; a re-import with UNCHANGED financials is skipped
 * (idempotent); a re-import with CHANGED financials flags CONFLICT with
 * the previous payload preserved in conflict_detail (the SERVER-DECISION
 * policy, ADR-0012 — never last-write-wins).
 */
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("store order staging access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The store_order_staging row (migration 0166 — D-11's register). */
export interface StagedOrderRow {
  readonly id: string;
  readonly connectionId: string;
  readonly channelOrderId: string;
  readonly orderDate: string;
  readonly currencyCode: string;
  readonly totalAmount: string;
  readonly customerName: string | null;
  readonly raw: Record<string, unknown>;
  readonly matchStatus: "PENDING" | "MATCHED" | "REVIEW" | "CONFLICT" | "DRAFTED" | "FAILED";
  readonly matchSummary: Record<string, unknown> | null;
  readonly conflictDetail: Record<string, unknown> | null;
  readonly draftInvoiceId: string | null;
  readonly idempotencyKey: string;
  readonly reviewedBy: string | null;
  readonly reviewedAt: string | null;
  readonly createdAt: string;
}

const STAGED_COLUMNS = sql`id, connection_id AS "connectionId", channel_order_id AS "channelOrderId",
  order_date AS "orderDate", currency_code AS "currencyCode", total_amount AS "totalAmount",
  customer_name AS "customerName", raw, match_status AS "matchStatus", match_summary AS "matchSummary",
  conflict_detail AS "conflictDetail", draft_invoice_id AS "draftInvoiceId",
  idempotency_key AS "idempotencyKey", reviewed_by AS "reviewedBy", reviewed_at AS "reviewedAt",
  created_at AS "createdAt"`;

export interface InsertStagedOrderInput {
  readonly connectionId: string;
  readonly channelOrderId: string;
  readonly orderDate: string;
  readonly currencyCode: string;
  readonly totalAmount: string;
  readonly customerName: string | null;
  readonly raw: Record<string, unknown>;
  readonly matchStatus: "MATCHED" | "REVIEW" | "PENDING" | "CONFLICT" | "DRAFTED" | "FAILED";
  readonly matchSummary: Record<string, unknown> | null;
  readonly idempotencyKey: string;
}

export async function insertStagedOrder(
  input: InsertStagedOrderInput,
): Promise<StagedOrderRow> {
  const id = generateUuidV7();
  const rows = await tenantTx().execute(sql`
    INSERT INTO store_order_staging
      (id, tenant_id, connection_id, channel_order_id, order_date, currency_code,
       total_amount, customer_name, raw, match_status, match_summary, idempotency_key)
    VALUES (${id}, erp.current_tenant_id(), ${input.connectionId}, ${input.channelOrderId},
            ${input.orderDate}, ${input.currencyCode}, ${input.totalAmount}, ${input.customerName},
            ${JSON.stringify(input.raw)}::jsonb, ${input.matchStatus},
            ${JSON.stringify(input.matchSummary ?? {})}::jsonb, ${input.idempotencyKey})
    RETURNING ${STAGED_COLUMNS}`);
  return (rows.rows as unknown as StagedOrderRow[])[0]!;
}

export async function findStagedByNaturalKey(
  connectionId: string,
  channelOrderId: string,
): Promise<StagedOrderRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${STAGED_COLUMNS} FROM store_order_staging
    WHERE connection_id = ${connectionId} AND channel_order_id = ${channelOrderId}
    LIMIT 1`);
  return (rows.rows as unknown as StagedOrderRow[])[0];
}

export async function findStagedById(id: string): Promise<StagedOrderRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${STAGED_COLUMNS} FROM store_order_staging WHERE id = ${id} LIMIT 1`);
  return (rows.rows as unknown as StagedOrderRow[])[0];
}

export async function listStagedOrders(filter: {
  connectionId?: string;
  matchStatus?: string;
  limit: number;
}): Promise<readonly StagedOrderRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${STAGED_COLUMNS} FROM store_order_staging
    WHERE (${filter.connectionId ?? null}::uuid IS NULL OR connection_id = ${filter.connectionId ?? null}::uuid)
      AND (${filter.matchStatus ?? null}::text IS NULL OR match_status = ${filter.matchStatus ?? null}::text)
    ORDER BY order_date DESC, created_at DESC LIMIT ${filter.limit}`);
  return rows.rows as unknown as StagedOrderRow[];
}

/** The SERVER-DECISION conflict flag — the previous payload preserved. */
export async function markStagedConflict(
  stagingId: string,
  conflictDetail: Record<string, unknown>,
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE store_order_staging SET
      match_status = 'CONFLICT', conflict_detail = ${JSON.stringify(conflictDetail)}::jsonb,
      updated_at = now(), version = version + 1
    WHERE id = ${stagingId}`);
}

/**
 * The REVIEW transition — the below-floor queue (any line below the
 * confidence floor, or a system-context import that never stamps a
 * human review). The row's summary carries the per-line results (the
 * review queue's own data, the DATA-SLOT law).
 */
export async function markStagedReview(stagingId: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE store_order_staging SET
      match_status = 'REVIEW',
      updated_at = now(), version = version + 1
    WHERE id = ${stagingId}`);
}

/** The human resolution — the reviewed stamps + the resolved summary. */
export async function resolveStagedMatch(input: {
  readonly stagingId: string;
  readonly matchSummary: Record<string, unknown>;
  readonly reviewedBy: string | null;
}): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE store_order_staging SET
      match_status = 'MATCHED', match_summary = ${JSON.stringify(input.matchSummary)}::jsonb,
      conflict_detail = NULL,
      reviewed_by = ${input.reviewedBy}, reviewed_at = now(),
      updated_at = now(), version = version + 1
    WHERE id = ${input.stagingId}`);
}

/** The DRAFTED transition — the mapped sales-invoice DRAFT's own link. */
export async function markStagedDrafted(
  stagingId: string,
  draftInvoiceId: string,
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE store_order_staging SET
      match_status = 'DRAFTED', draft_invoice_id = ${draftInvoiceId},
      updated_at = now(), version = version + 1
    WHERE id = ${stagingId}`);
}
