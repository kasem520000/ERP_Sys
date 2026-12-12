import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * Price-agreement store (PHASE-060 T-07; migration 0203 §1 — the master
 * plan's D-08 shape): the ONLY writer of the `price_agreements` register
 * (the contract price layer) + the resolution hot-path probe (the OA-06
 * (tenant, item, dates) index — W-174's P3 budget row). The precedence
 * algebra (priority → the partner-over-tier specificity → the newest
 * window) is the ENGINE's law, never a SQL trigger — the probe returns
 * the candidate set ordered, the engine picks + traces.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("sales access requires an ambient tenant scope");
  }
  return context.tx;
}

export type PriceAgreementStatus = "DRAFT" | "ACTIVE" | "EXPIRED" | "CANCELLED";

export interface PriceAgreementRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  agreementNo: string;
  partnerId: string | null;
  customerTierId: string | null;
  itemId: string;
  salesChannelId: string | null;
  unitPrice: string;
  currencyCode: string;
  validFrom: string;
  validTo: string | null;
  minQty: string;
  maxQty: string | null;
  priority: number;
  status: PriceAgreementStatus;
  note: string | null;
  noteAr: string | null;
}

const COLUMNS = sql`id, created_at::text AS "createdAt", updated_at::text AS "updatedAt",
  created_by AS "createdBy", agreement_no AS "agreementNo", partner_id AS "partnerId",
  customer_tier_id AS "customerTierId", item_id AS "itemId",
  sales_channel_id AS "salesChannelId", unit_price::text AS "unitPrice",
  currency_code AS "currencyCode", valid_from::text AS "validFrom",
  valid_to::text AS "validTo", min_qty::text AS "minQty", max_qty::text AS "maxQty",
  priority, status, note, note_ar AS "noteAr"`;

export async function insertAgreement(input: {
  agreementNo: string;
  partnerId: string | null;
  customerTierId: string | null;
  itemId: string;
  salesChannelId: string | null;
  unitPrice: string;
  currencyCode: string;
  validFrom: string;
  validTo: string | null;
  minQty: string;
  maxQty: string | null;
  priority: number;
  note: string | null;
  noteAr: string | null;
  actorId: string | null;
}): Promise<PriceAgreementRow> {
  const tx = tenantTx();
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO price_agreements (id, tenant_id, created_by, agreement_no, partner_id,
                                  customer_tier_id, item_id, sales_channel_id, unit_price,
                                  currency_code, valid_from, valid_to, min_qty, max_qty,
                                  priority, status, note, note_ar)
    VALUES (${id}, erp.current_tenant_id(), ${input.actorId}, ${input.agreementNo},
            ${input.partnerId}, ${input.customerTierId}, ${input.itemId},
            ${input.salesChannelId}, ${input.unitPrice}, ${input.currencyCode},
            ${input.validFrom}, ${input.validTo}, ${input.minQty}, ${input.maxQty},
            ${input.priority}, 'DRAFT', ${input.note}, ${input.noteAr})
  `);
  return (await findAgreementById(id))!;
}

export async function findAgreementById(id: string): Promise<PriceAgreementRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${COLUMNS} FROM price_agreements WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as PriceAgreementRow[])[0];
}

export async function findAgreementByNo(agreementNo: string): Promise<PriceAgreementRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${COLUMNS} FROM price_agreements WHERE agreement_no = ${agreementNo} LIMIT 1
  `);
  return (rows.rows as unknown as PriceAgreementRow[])[0];
}

export async function listAgreements(filter: {
  partnerId?: string;
  itemId?: string;
  status?: PriceAgreementStatus;
  limit: number;
}): Promise<PriceAgreementRow[]> {
  const partnerWhere =
    filter.partnerId === undefined ? sql`` : sql`AND partner_id = ${filter.partnerId}`;
  const itemWhere = filter.itemId === undefined ? sql`` : sql`AND item_id = ${filter.itemId}`;
  const statusWhere =
    filter.status === undefined ? sql`` : sql`AND status = ${filter.status}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${COLUMNS} FROM price_agreements
    WHERE true ${partnerWhere} ${itemWhere} ${statusWhere}
    ORDER BY agreement_no LIMIT ${filter.limit}
  `);
  return rows.rows as unknown as PriceAgreementRow[];
}

/** The lifecycle flip (the register's one designed mutation — the status
 * ladder DRAFT → ACTIVE → EXPIRED/CANCELLED; the priced fields frozen). */
export async function flipAgreementStatus(id: string, status: PriceAgreementStatus): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE price_agreements
    SET updated_at = now(), version = version + 1, status = ${status}
    WHERE id = ${id}
  `);
}

/**
 * THE RESOLUTION HOT PATH (D-08's level 1 — the OA-06 P3 budget row):
 * the ACTIVE agreements whose window covers the date, the customer axis
 * matches (the partner itself OR its tier family), the item matches,
 * the qty bounds fit, the channel axis fits (a NULL channel agreement
 * covers every channel) — ordered by the precedence algebra: the
 * HIGHEST priority first, ties broken by the partner-over-tier
 * specificity, then the newest valid_from. The engine picks the first
 * + traces the rest.
 */
export async function probeAgreements(input: {
  partnerId: string;
  customerTierId: string | null;
  itemId: string;
  qty: string;
  date: string;
  salesChannelId: string | null;
  limit?: number;
}): Promise<PriceAgreementRow[]> {
  const tierWhere =
    input.customerTierId === null
      ? sql`AND (a.customer_tier_id IS NULL AND a.partner_id = ${input.partnerId})`
      : sql`AND (a.partner_id = ${input.partnerId} OR a.customer_tier_id = ${input.customerTierId})`;
  const rows = await tenantTx().execute(sql`
    SELECT a.id, a.created_at::text AS "createdAt", a.updated_at::text AS "updatedAt",
      a.created_by AS "createdBy", a.agreement_no AS "agreementNo", a.partner_id AS "partnerId",
      a.customer_tier_id AS "customerTierId", a.item_id AS "itemId",
      a.sales_channel_id AS "salesChannelId", a.unit_price::text AS "unitPrice",
      a.currency_code AS "currencyCode", a.valid_from::text AS "validFrom",
      a.valid_to::text AS "validTo", a.min_qty::text AS "minQty", a.max_qty::text AS "maxQty",
      a.priority, a.status, a.note, a.note_ar AS "noteAr"
    FROM price_agreements a
    WHERE a.status = 'ACTIVE'
      AND a.item_id = ${input.itemId}
      AND a.valid_from <= ${input.date}::date
      AND (a.valid_to IS NULL OR a.valid_to >= ${input.date}::date)
      AND a.min_qty <= ${input.qty}::numeric
      AND (a.max_qty IS NULL OR a.max_qty >= ${input.qty}::numeric)
      AND (a.sales_channel_id IS NULL OR a.sales_channel_id = ${input.salesChannelId}::uuid)
      ${tierWhere}
    ORDER BY a.priority DESC, (a.partner_id IS NOT NULL) DESC, a.valid_from DESC, a.agreement_no
    LIMIT ${input.limit ?? 10}
  `);
  return rows.rows as unknown as PriceAgreementRow[];
}
