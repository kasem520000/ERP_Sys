import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * Drop-ship store (PHASE-060 W-184 — T-11; migration 0204 §1 — the
 * master plan's D-12 shape, golden G-76's own audit substrate): the
 * ONLY writer of the `drop_ship_links` chain register — the sales order
 * line, the generated supplier PO + PO line (through the EXISTING
 * purchasing plane — never a second PO path), the ship-confirm
 * timestamp (THE G-76 event), the COGS journal id, and the customer
 * invoice line that completes the chain.
 *
 * THE STATUS LADDER (the 0204 CHECK floors): PENDING → PO_CREATED →
 * SHIPPED → BILLED | CANCELLED. The SHIPPED/BILLED rungs are the
 * immutable shipped history — a cancel flips ONLY the pre-ship rungs
 * (PENDING/PO_CREATED); a shipped chain is history, never rewritten.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("sales access requires an ambient tenant scope");
  }
  return context.tx;
}

export type DropShipStatus = "PENDING" | "PO_CREATED" | "SHIPPED" | "BILLED" | "CANCELLED";

export interface DropShipLinkRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  orderId: string;
  orderLineId: string;
  purchaseOrderId: string | null;
  poLineId: string | null;
  /** THE G-76 EVENT (the ship-confirm timestamp — never the order, never
   * the billing; the journal's entry date mirrors it exactly). */
  shipConfirmedAt: string | null;
  cogsJournalId: string | null;
  invoiceLineId: string | null;
  status: DropShipStatus;
  quantity: string;
  note: string | null;
  noteAr: string | null;
}

const COLUMNS = sql`id, created_at::text AS "createdAt", updated_at::text AS "updatedAt",
  created_by AS "createdBy", order_id AS "orderId", order_line_id AS "orderLineId",
  purchase_order_id AS "purchaseOrderId", po_line_id AS "poLineId",
  ship_confirmed_at::text AS "shipConfirmedAt", cogs_journal_id AS "cogsJournalId",
  invoice_line_id AS "invoiceLineId", status, quantity::text AS "quantity", note, note_ar AS "noteAr"`;

/**
 * THE LINK (D-12): the chain row is born with its PO pair — the link's
 * creation act IS the PO generation (one UoW through the service: the
 * PO mints DRAFT through the existing purchasing plane, then THIS row
 * lands at PO_CREATED with both ids). A pre-PO PENDING row exists only
 * through direct store use (the 0204 shape's own floor); the service
 * never writes one.
 */
export async function insertLink(input: {
  orderId: string;
  orderLineId: string;
  purchaseOrderId: string;
  poLineId: string;
  quantity: string;
  note: string | null;
  noteAr: string | null;
  actorId: string | null;
}): Promise<DropShipLinkRow> {
  const tx = tenantTx();
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO drop_ship_links (id, tenant_id, created_by, order_id, order_line_id,
                                 purchase_order_id, po_line_id, status, quantity, note, note_ar)
    VALUES (${id}, erp.current_tenant_id(), ${input.actorId}, ${input.orderId}, ${input.orderLineId},
            ${input.purchaseOrderId}, ${input.poLineId}, 'PO_CREATED', ${input.quantity},
            ${input.note}, ${input.noteAr})
  `);
  return (await findLinkById(id))!;
}

export async function findLinkById(id: string): Promise<DropShipLinkRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${COLUMNS} FROM drop_ship_links WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as DropShipLinkRow[])[0];
}

/** The one-link-per-order-line probe (the 0204 UNIQUE per tenant — the
 * service's clear 422 BEFORE the DB's 23505). */
export async function findLinkByOrderLineId(orderLineId: string): Promise<DropShipLinkRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${COLUMNS} FROM drop_ship_links WHERE order_line_id = ${orderLineId} LIMIT 1
  `);
  return (rows.rows as unknown as DropShipLinkRow[])[0];
}

export async function listLinks(filter: {
  status?: DropShipStatus;
  orderId?: string;
  limit: number;
}): Promise<DropShipLinkRow[]> {
  const statusWhere =
    filter.status === undefined ? sql`` : sql`AND status = ${filter.status}`;
  const orderWhere =
    filter.orderId === undefined ? sql`` : sql`AND order_id = ${filter.orderId}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${COLUMNS} FROM drop_ship_links
    WHERE true ${statusWhere} ${orderWhere}
    ORDER BY created_at DESC LIMIT ${filter.limit}
  `);
  return rows.rows as unknown as DropShipLinkRow[];
}

/**
 * THE SHIP-CONFIRM (G-76's own mark): the confirm timestamp + the COGS
 * journal id land TOGETHER (the 0204 SHIPPED shape floor: SHIPPED ⇔ both
 * non-null) — the service posts the journal FIRST and marks here in the
 * SAME ambient UoW (a failure anywhere rolls both back — zero residue).
 */
export async function markShipped(input: {
  id: string;
  shipConfirmedAt: string;
  cogsJournalId: string;
}): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE drop_ship_links
    SET status = 'SHIPPED', ship_confirmed_at = ${input.shipConfirmedAt}::timestamptz,
        cogs_journal_id = ${input.cogsJournalId},
        version = version + 1, updated_at = now()
    WHERE id = ${input.id} AND status = 'PO_CREATED'
  `);
}

/** The billing completion (S-21): the POSTED invoice's line binds the
 * chain's last open slot (BILLED ⇔ invoice_line_id — the 0204 floor). */
export async function markBilled(input: { id: string; invoiceLineId: string }): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE drop_ship_links
    SET status = 'BILLED', invoice_line_id = ${input.invoiceLineId},
        version = version + 1, updated_at = now()
    WHERE id = ${input.id} AND status = 'SHIPPED'
  `);
}

/**
 * THE CANCEL LAW (the immutable shipped history): a cancel flips ONLY a
 * pre-ship link (PENDING/PO_CREATED — a chain whose supplier never
 * shipped); a SHIPPED/BILLED chain is history — the refusal is the
 * caller's typed error, this guard returns the rows-affected truth.
 */
export async function cancelLink(id: string): Promise<boolean> {
  const rows = await tenantTx().execute<{ ok: boolean }>(sql`
    UPDATE drop_ship_links
    SET status = 'CANCELLED', version = version + 1, updated_at = now()
    WHERE id = ${id} AND status IN ('PENDING', 'PO_CREATED')
    RETURNING true AS ok
  `);
  return (rows.rows[0] as { ok: boolean } | undefined)?.ok === true;
}
