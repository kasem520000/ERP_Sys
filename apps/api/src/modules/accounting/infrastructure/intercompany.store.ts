import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import type { TenantDb } from "../../../infra/db/client";

/**
 * PHASE-053 (W-57 — T-08, A-10/D-09, G-70) — THE INTERCOMPANY STORE:
 * the voucher register's own reads/writes over `intercompany_vouchers`
 * + `intercompany_voucher_legs` (the 0136 tables).
 *
 * THE TENANT-LOCAL LAW (D-09): every statement runs in the caller's
 * AMBIENT tenant scope — the issuer's rows in the issuer's plane, the
 * counterparty's rows in the counterparty's plane (the service's
 * per-operation tenant scoping). There is NO cross-tenant statement in
 * this store: the pair coordination is the service's own platform-plane
 * act (audited per leg), never a store-level read that would need a
 * relaxed RLS.
 *
 * THE PAIR CAS: `stampVoucherPosted` is the pair's gate — the guarded
 * UPDATE (APPROVED → POSTED) that coordinates both legs; a concurrent
 * post finds zero rows and refuses typed (one leg never orphans: the
 * whole pair lands in ONE platform-scope UoW around this CAS).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("intercompany register access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface IcVoucherRow {
  id: string;
  voucherNo: string;
  counterpartyTenantId: string;
  correlationKey: string;
  entryDate: string;
  fiscalPeriodId: string;
  currencyCode: string;
  exchangeRate: string;
  amount: string;
  amountBase: string;
  status: string;
  description: string | null;
  descriptionAr: string | null;
}

export interface IcLegRow {
  id: string;
  correlationKey: string;
  voucherId: string;
  role: "ISSUER" | "COUNTERPARTY";
  side: "IC_AP" | "IC_AR";
  amount: string;
  amountBase: string;
  direction: "DEBIT" | "CREDIT";
  status: string;
  journalEntryId: string | null;
}

const VOUCHER_COLUMNS = sql`id, voucher_no AS "voucherNo",
  counterparty_tenant_id AS "counterpartyTenantId",
  correlation_key AS "correlationKey", entry_date AS "entryDate",
  fiscal_period_id AS "fiscalPeriodId", currency_code AS "currencyCode",
  exchange_rate AS "exchangeRate", amount, amount_base AS "amountBase", status,
  description, description_ar AS "descriptionAr"`;

const LEG_COLUMNS = sql`id, correlation_key AS "correlationKey", voucher_id AS "voucherId",
  role, side, amount, amount_base AS "amountBase", direction, status,
  journal_entry_id AS "journalEntryId"`;

export async function insertVoucher(input: {
  voucherNo: string;
  counterpartyTenantId: string;
  correlationKey: string;
  entryDate: string;
  fiscalPeriodId: string;
  currencyCode: string;
  exchangeRate: string;
  amount: string;
  amountBase: string;
  description: string | null;
  descriptionAr: string | null;
  createdBy: string | null;
}): Promise<IcVoucherRow> {
  const id = generateUuidV7();
  const rows = await tenantTx().execute(sql`
    INSERT INTO intercompany_vouchers
      (id, tenant_id, voucher_no, counterparty_tenant_id, correlation_key,
       entry_date, fiscal_period_id, currency_code, exchange_rate,
       amount, amount_base, status, description, description_ar, created_by)
    VALUES (${id}, erp.current_tenant_id(), ${input.voucherNo},
            ${input.counterpartyTenantId}, ${input.correlationKey},
            ${input.entryDate}, ${input.fiscalPeriodId}, ${input.currencyCode},
            ${input.exchangeRate}, ${input.amount}, ${input.amountBase},
            'DRAFT', ${input.description}, ${input.descriptionAr}, ${input.createdBy})
    RETURNING ${VOUCHER_COLUMNS}
  `);
  return (rows.rows as unknown as IcVoucherRow[])[0]!;
}

export async function findVoucherById(id: string): Promise<IcVoucherRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${VOUCHER_COLUMNS} FROM intercompany_vouchers WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as IcVoucherRow[])[0];
}

export async function listVouchers(
  filter: { counterpartyTenantId?: string; status?: string } = {},
): Promise<IcVoucherRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${VOUCHER_COLUMNS} FROM intercompany_vouchers
    WHERE (${filter.counterpartyTenantId ?? null}::uuid IS NULL
             OR counterparty_tenant_id = ${filter.counterpartyTenantId ?? null})
      AND (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null})
    ORDER BY entry_date DESC, voucher_no DESC
  `);
  return rows.rows as unknown as IcVoucherRow[];
}

export async function updateVoucherStatus(
  id: string,
  status: string,
): Promise<IcVoucherRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE intercompany_vouchers SET status = ${status},
      version = version + 1, updated_at = now()
    WHERE id = ${id} AND status <> ${status}
    RETURNING ${VOUCHER_COLUMNS}
  `);
  return (rows.rows as unknown as IcVoucherRow[])[0];
}

/**
 * THE PAIR CAS (the pair-level gate — one leg never orphans): the
 * guarded APPROVED → POSTED transition. Runs INSIDE the platform-scope
 * UoW under the ISSUER's per-operation tenant scope; zero rows = a
 * concurrent post already landed (the typed refusal is the service's).
 */
export async function stampVoucherPosted(id: string): Promise<IcVoucherRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE intercompany_vouchers SET status = 'POSTED',
      version = version + 1, updated_at = now()
    WHERE id = ${id} AND status = 'APPROVED'
    RETURNING ${VOUCHER_COLUMNS}
  `);
  return (rows.rows as unknown as IcVoucherRow[])[0];
}

export async function insertLeg(input: {
  correlationKey: string;
  voucherId: string;
  role: "ISSUER" | "COUNTERPARTY";
  side: "IC_AP" | "IC_AR";
  amount: string;
  amountBase: string;
  direction: "DEBIT" | "CREDIT";
  status: "PENDING" | "POSTED";
  journalEntryId: string | null;
}): Promise<IcLegRow> {
  const id = generateUuidV7();
  const rows = await tenantTx().execute(sql`
    INSERT INTO intercompany_voucher_legs
      (id, tenant_id, correlation_key, voucher_id, role, side,
       amount, amount_base, direction, status, journal_entry_id)
    VALUES (${id}, erp.current_tenant_id(), ${input.correlationKey}, ${input.voucherId},
            ${input.role}, ${input.side}, ${input.amount}, ${input.amountBase},
            ${input.direction}, ${input.status}, ${input.journalEntryId})
    RETURNING ${LEG_COLUMNS}
  `);
  return (rows.rows as unknown as IcLegRow[])[0]!;
}

/** The pair's legs IN THE AMBIENT TENANT (the issuer's plane sees the
 * issuer's leg; the counterparty's plane sees its own — the RLS law). */
export async function listLegsByVoucher(voucherId: string): Promise<IcLegRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${LEG_COLUMNS} FROM intercompany_voucher_legs
    WHERE voucher_id = ${voucherId}
    ORDER BY role
  `);
  return rows.rows as unknown as IcLegRow[];
}

/** The legs sharing the correlation key in the AMBIENT tenant (the
 * counterparty plane's own lookup — its inbox face). */
export async function listLegsByCorrelation(correlationKey: string): Promise<IcLegRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${LEG_COLUMNS} FROM intercompany_voucher_legs
    WHERE correlation_key = ${correlationKey}
    ORDER BY role
  `);
  return rows.rows as unknown as IcLegRow[];
}

/** THE LEG'S POSTED FLOOR: the journal reference stamped with the
 * terminal transition (the 0136 CHECK demands it — POSTED ⇔ the
 * journal reference). */
export async function stampLegPosted(input: {
  correlationKey: string;
  role: "ISSUER" | "COUNTERPARTY";
  journalEntryId: string;
}): Promise<IcLegRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE intercompany_voucher_legs SET status = 'POSTED',
      journal_entry_id = ${input.journalEntryId},
      version = version + 1, updated_at = now()
    WHERE correlation_key = ${input.correlationKey} AND role = ${input.role}
    RETURNING ${LEG_COLUMNS}
  `);
  return (rows.rows as unknown as IcLegRow[])[0];
}

// ---------------------------------------------------------------------------
// THE IC TRADE LINKS (PHASE-053 W-57 — item 18/R-07/D-15: the PO↔SO
// matched pairs — ONE ROW PER SIDE, tenant-local rows sharing the
// correlation key; the clearance statement + the elimination evidence
// feed walk them). The group-membership read itself rides the
// consolidation module's owner-plane store (D-09 — never duplicated
// here, never the reader seam).
// ---------------------------------------------------------------------------

export interface IcTradeLinkRow {
  id: string;
  correlationKey: string;
  side: "SELLING" | "BUYING";
  counterpartyTenantId: string;
  soId: string | null;
  poId: string | null;
  quantity: string;
  price: string;
  currencyCode: string;
  status: string;
  note: string | null;
}

const LINK_COLUMNS = sql`id, correlation_key AS "correlationKey", side,
  counterparty_tenant_id AS "counterpartyTenantId", so_id AS "soId", po_id AS "poId",
  quantity, price, currency_code AS "currencyCode", status, note`;

export async function insertTradeLink(input: {
  correlationKey: string;
  side: "SELLING" | "BUYING";
  counterpartyTenantId: string;
  soId: string | null;
  poId: string | null;
  quantity: string;
  price: string;
  currencyCode: string;
  note: string | null;
}): Promise<IcTradeLinkRow> {
  const id = generateUuidV7();
  const rows = await tenantTx().execute(sql`
    INSERT INTO ic_trade_links
      (id, tenant_id, correlation_key, side, counterparty_tenant_id,
       so_id, po_id, quantity, price, currency_code, status, note)
    VALUES (${id}, erp.current_tenant_id(), ${input.correlationKey}, ${input.side},
            ${input.counterpartyTenantId}, ${input.soId}, ${input.poId},
            ${input.quantity}, ${input.price}, ${input.currencyCode}, 'PROPOSED',
            ${input.note})
    RETURNING ${LINK_COLUMNS}
  `);
  return (rows.rows as unknown as IcTradeLinkRow[])[0]!;
}

/** The pair's link rows IN THE AMBIENT TENANT (each side sees its own —
 * the RLS law; the pair coordination is the service's platform-plane
 * act). */
export async function listTradeLinks(filter: { status?: string } = {}): Promise<IcTradeLinkRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${LINK_COLUMNS} FROM ic_trade_links
    WHERE (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null})
    ORDER BY created_at DESC, id DESC
  `);
  return rows.rows as unknown as IcTradeLinkRow[];
}

export async function findTradeLinkByOrder(input: {
  soId?: string;
  poId?: string;
}): Promise<IcTradeLinkRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${LINK_COLUMNS} FROM ic_trade_links
    WHERE (${input.soId ?? null}::uuid IS NOT NULL AND so_id = ${input.soId ?? null})
       OR (${input.poId ?? null}::uuid IS NOT NULL AND po_id = ${input.poId ?? null})
    LIMIT 1
  `);
  return (rows.rows as unknown as IcTradeLinkRow[])[0];
}

export async function updateTradeLinkStatus(
  correlationKey: string,
  status: string,
): Promise<IcTradeLinkRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE ic_trade_links SET status = ${status},
      version = version + 1, updated_at = now()
    WHERE correlation_key = ${correlationKey} AND status <> ${status}
    RETURNING ${LINK_COLUMNS}
  `);
  return (rows.rows as unknown as IcTradeLinkRow[])[0];
}

/** THE AMBIENT TENANT'S POSTED VOUCHER LEGS (the clearance statement's
 * own read face — the statement walks every member's legs through the
 * per-member coordination scope). */
export async function listPostedLegs(): Promise<IcLegRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${LEG_COLUMNS} FROM intercompany_voucher_legs
    WHERE status = 'POSTED'
    ORDER BY correlation_key, role
  `);
  return rows.rows as unknown as IcLegRow[];
}

/** THE AMBIENT TENANT'S MATCHED TRADE LINKS (the elimination evidence
 * feed's own read face — the document-level pairs: the SO↔PO
 * references the charged-elimination machinery consumes). */
export async function listMatchedTradeLinks(): Promise<IcTradeLinkRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${LINK_COLUMNS} FROM ic_trade_links
    WHERE status IN ('MATCHED', 'IN_TRANSIT', 'RECEIVED')
    ORDER BY correlation_key
  `);
  return rows.rows as unknown as IcTradeLinkRow[];
}
