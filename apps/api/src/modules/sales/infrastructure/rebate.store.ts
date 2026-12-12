import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * Rebate store (PHASE-060 T-06; migration 0203 §4/§5 — the master plan's
 * D-07 shape): the ONLY writer of the `rebate_agreements` +
 * `rebate_accruals` registers — the APPEND-ONLY version register (a
 * version row per amendment; agreement_no + row_version UNIQUE per
 * tenant; the previous version flips SUPERSEDED, never rewritten) and the
 * per-(agreement, period) accrual rows (the qualifying amount from the
 * POSTED invoice lines, the tier rate in force at the close, the posted
 * journal id, the settlement link). The G-75 golden (the accrued
 * liability balance = Σ the open accrual rows exactly) is proven over
 * these rows' fingerprints + the GL.
 *
 * The qualifying-volume reads (§qualifying) read the POSTED invoice
 * lines of the agreement's partner inside a date window, the line's
 * item in the agreement's scope (the item XOR its category — D-07's
 * item-or-category axis), through the ix_sales_invoices_tenant_status
 * + ix_sales_invoice_lines_tenant_invoice probes. NEVER raw at the
 * surface: the close + the previews ride these store reads; the report
 * contract reads its own register (the reporting query-service
 * convention).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("sales access requires an ambient tenant scope");
  }
  return context.tx;
}

export type RebateAgreementStatus = "DRAFT" | "ACTIVE" | "SUPERSEDED" | "CANCELLED";
export type RebateAccrualStatus = "ACCRUED" | "SETTLED" | "REVERSED";

/** The scale tier as stored (jsonb — validated + normalized in the service). */
export interface RebateScaleTierStored {
  min_qty: number | string;
  rate_percent: number | string;
}

export interface RebateAgreementRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  agreementNo: string;
  rowVersion: number;
  partnerId: string;
  itemId: string | null;
  itemCategoryId: string | null;
  status: RebateAgreementStatus;
  startsOn: string;
  endsOn: string;
  scale: RebateScaleTierStored[];
  settlementTerms: string | null;
  settlementTermsAr: string | null;
  note: string | null;
  noteAr: string | null;
}

export interface RebateAccrualRow {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  agreementId: string;
  agreementNo: string;
  partnerId: string;
  periodYear: number;
  periodMonth: number;
  qualifyingAmount: string;
  tierRate: string;
  accrualAmount: string;
  currencyCode: string;
  postedJournalId: string | null;
  status: RebateAccrualStatus;
  settledCreditNoteId: string | null;
  settledAt: string | null;
  note: string | null;
  noteAr: string | null;
}

const AGREEMENT_COLUMNS = sql`id, created_at::text AS "createdAt", updated_at::text AS "updatedAt",
  created_by AS "createdBy", agreement_no AS "agreementNo", row_version AS "rowVersion",
  partner_id AS "partnerId", item_id AS "itemId", item_category_id AS "itemCategoryId",
  status, starts_on::text AS "startsOn", ends_on::text AS "endsOn", scale,
  settlement_terms AS "settlementTerms", settlement_terms_ar AS "settlementTermsAr", note, note_ar AS "noteAr"`;

const ACCRUAL_COLUMNS = sql`a.id, a.created_at::text AS "createdAt", a.updated_at::text AS "updatedAt",
  a.created_by AS "createdBy", a.agreement_id AS "agreementId", g.agreement_no AS "agreementNo",
  g.partner_id AS "partnerId", a.period_year AS "periodYear", a.period_month AS "periodMonth",
  a.qualifying_amount::text AS "qualifyingAmount", a.tier_rate::text AS "tierRate",
  a.accrual_amount::text AS "accrualAmount", a.currency_code AS "currencyCode",
  a.posted_journal_id AS "postedJournalId", a.status, a.settled_credit_note_id AS "settledCreditNoteId",
  a.settled_at::text AS "settledAt", a.note, a.note_ar AS "noteAr"`;

// -- the agreement version register (append-only — D-07) ------------------------

export async function insertAgreementVersion(input: {
  agreementNo: string;
  rowVersion: number;
  partnerId: string;
  itemId: string | null;
  itemCategoryId: string | null;
  status: RebateAgreementStatus;
  startsOn: string;
  endsOn: string;
  scale: RebateScaleTierStored[];
  settlementTerms: string | null;
  settlementTermsAr: string | null;
  note: string | null;
  noteAr: string | null;
  actorId: string | null;
}): Promise<RebateAgreementRow> {
  const tx = tenantTx();
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO rebate_agreements (id, tenant_id, created_by, agreement_no, row_version,
                                   partner_id, item_id, item_category_id, status,
                                   starts_on, ends_on, scale, settlement_terms,
                                   settlement_terms_ar, note, note_ar)
    VALUES (${id}, erp.current_tenant_id(), ${input.actorId}, ${input.agreementNo},
            ${input.rowVersion}, ${input.partnerId}, ${input.itemId}, ${input.itemCategoryId},
            ${input.status}, ${input.startsOn}, ${input.endsOn},
            ${JSON.stringify(input.scale)}::jsonb, ${input.settlementTerms},
            ${input.settlementTermsAr}, ${input.note}, ${input.noteAr})
  `);
  return (await findAgreementById(id))!;
}

export async function findAgreementById(id: string): Promise<RebateAgreementRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${AGREEMENT_COLUMNS} FROM rebate_agreements WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as RebateAgreementRow[])[0];
}

export async function findAgreementVersionsByNo(
  agreementNo: string,
  limit = 50,
): Promise<RebateAgreementRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${AGREEMENT_COLUMNS} FROM rebate_agreements
    WHERE agreement_no = ${agreementNo}
    ORDER BY row_version DESC LIMIT ${limit}
  `);
  return rows.rows as unknown as RebateAgreementRow[];
}

export async function listAgreements(filter: {
  partnerId?: string;
  status?: RebateAgreementStatus;
  limit: number;
}): Promise<RebateAgreementRow[]> {
  const partnerWhere =
    filter.partnerId === undefined ? sql`` : sql`AND partner_id = ${filter.partnerId}`;
  const statusWhere =
    filter.status === undefined ? sql`` : sql`AND status = ${filter.status}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${AGREEMENT_COLUMNS} FROM rebate_agreements
    WHERE true ${partnerWhere} ${statusWhere}
    ORDER BY agreement_no, row_version DESC LIMIT ${filter.limit}
  `);
  return rows.rows as unknown as RebateAgreementRow[];
}

/** The close's in-force probe: the ACTIVE versions whose window overlaps
 * the period being closed (starts_on ≤ period end AND ends_on ≥ period
 * start — D-07's "the version in force at the period close"). */
export async function listActiveAgreementsOverlapping(
  periodStart: string,
  periodEnd: string,
): Promise<RebateAgreementRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${AGREEMENT_COLUMNS} FROM rebate_agreements
    WHERE status = 'ACTIVE' AND starts_on <= ${periodEnd}::date AND ends_on >= ${periodStart}::date
    ORDER BY agreement_no
  `);
  return rows.rows as unknown as RebateAgreementRow[];
}

/** The lifecycle flip (the append-only register's ONE designed mutation —
 * the status transition; every other column stays frozen history). */
export async function flipAgreementStatus(
  id: string,
  status: RebateAgreementStatus,
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE rebate_agreements
    SET updated_at = now(), version = version + 1, status = ${status}
    WHERE id = ${id}
  `);
}

// -- the accrual register (one row per agreement × period — G-75's substrate) ----

export async function insertAccrual(input: {
  agreementId: string;
  periodYear: number;
  periodMonth: number;
  qualifyingAmount: string;
  tierRate: string;
  accrualAmount: string;
  currencyCode: string;
  note: string | null;
  noteAr: string | null;
  actorId: string | null;
}): Promise<RebateAccrualRow> {
  const tx = tenantTx();
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO rebate_accruals (id, tenant_id, created_by, agreement_id, period_year,
                                 period_month, qualifying_amount, tier_rate, accrual_amount,
                                 currency_code, status, note, note_ar)
    VALUES (${id}, erp.current_tenant_id(), ${input.actorId}, ${input.agreementId},
            ${input.periodYear}, ${input.periodMonth}, ${input.qualifyingAmount},
            ${input.tierRate}, ${input.accrualAmount}, ${input.currencyCode},
            'ACCRUED', ${input.note}, ${input.noteAr})
  `);
  return (await findAccrualById(id))!;
}

export async function findAccrualById(id: string): Promise<RebateAccrualRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ACCRUAL_COLUMNS} FROM rebate_accruals a
    JOIN rebate_agreements g ON g.id = a.agreement_id
    WHERE a.id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as RebateAccrualRow[])[0];
}

/** THE ONE-ROW-PER-(AGREEMENT, PERIOD) LAW: the probe spans every version
 * of the agreement_no (the UNIQUE (tenant, agreement_id, period) is per
 * version row; the agreement's identity is the no — D-07's own letter),
 * so an amendment landing between two closes of the same period can never
 * mint a second accrual for the same (agreement, period). */
export async function findAccrualByAgreementNoAndPeriod(
  agreementNo: string,
  periodYear: number,
  periodMonth: number,
): Promise<RebateAccrualRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${ACCRUAL_COLUMNS} FROM rebate_accruals a
    JOIN rebate_agreements g ON g.id = a.agreement_id
    WHERE g.agreement_no = ${agreementNo}
      AND a.period_year = ${periodYear} AND a.period_month = ${periodMonth}
    LIMIT 1
  `);
  return (rows.rows as unknown as RebateAccrualRow[])[0];
}

export async function listAccruals(filter: {
  agreementNo?: string;
  year?: number;
  month?: number;
  status?: RebateAccrualStatus;
  limit: number;
}): Promise<RebateAccrualRow[]> {
  const agreementWhere =
    filter.agreementNo === undefined ? sql`` : sql`AND g.agreement_no = ${filter.agreementNo}`;
  const yearWhere = filter.year === undefined ? sql`` : sql`AND a.period_year = ${filter.year}`;
  const monthWhere = filter.month === undefined ? sql`` : sql`AND a.period_month = ${filter.month}`;
  const statusWhere = filter.status === undefined ? sql`` : sql`AND a.status = ${filter.status}`;
  const rows = await tenantTx().execute(sql`
    SELECT ${ACCRUAL_COLUMNS} FROM rebate_accruals a
    JOIN rebate_agreements g ON g.id = a.agreement_id
    WHERE true ${agreementWhere} ${yearWhere} ${monthWhere} ${statusWhere}
    ORDER BY a.period_year, a.period_month, g.agreement_no, a.created_at
    LIMIT ${filter.limit}
  `);
  return rows.rows as unknown as RebateAccrualRow[];
}

/** The G-75 posting stamp: the journal the accrual rode (the insert +
 * the stamp share the caller's ONE UoW — a failed posting leaves no
 * row, fail-closed). */
export async function markAccrualPosted(id: string, journalId: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE rebate_accruals
    SET updated_at = now(), version = version + 1, posted_journal_id = ${journalId}
    WHERE id = ${id}
  `);
}

/** The settlement marks: the credit note that cleared the rows + the
 * settled_at stamp (the ck_rebate_accruals_settled_shape floor: SETTLED
 * requires both). */
export async function markAccrualsSettled(
  ids: readonly string[],
  creditNoteId: string,
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE rebate_accruals
    SET updated_at = now(), version = version + 1,
        status = 'SETTLED', settled_credit_note_id = ${creditNoteId}, settled_at = now()
    WHERE id IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})
  `);
}

// -- the qualifying-volume reads (D-07: from the POSTED invoice lines) ----------

export interface QualifyingVolume {
  qty: string;
  amount: string;
}

/** Σ the POSTED invoice lines' qty + net of the partner's invoices dated
 * inside [from, to], the line's item in the agreement's scope (the item
 * itself OR its category). Service lines (item_id NULL) never qualify;
 * the scope XOR lives on the agreement row (the 0203 CHECK floor). */
export async function qualifyingVolume(
  agreement: Pick<RebateAgreementRow, "partnerId" | "itemId" | "itemCategoryId">,
  from: string,
  to: string,
): Promise<QualifyingVolume> {
  const scopeWhere =
    agreement.itemId !== null
      ? sql`AND l.item_id = ${agreement.itemId}`
      : sql`AND i.category_id = ${agreement.itemCategoryId}`;
  const rows = await tenantTx().execute<{ qty: string; amount: string }>(sql`
    SELECT COALESCE(ROUND(SUM(l.qty), 6), 0)::text AS qty,
           COALESCE(ROUND(SUM(l.net_amount), 4), 0)::text AS amount
    FROM sales_invoice_lines l
    JOIN sales_invoices s ON s.id = l.invoice_id
    JOIN items i ON i.id = l.item_id
    WHERE s.customer_id = ${agreement.partnerId}
      AND s.status = 'POSTED'
      AND s.invoice_date BETWEEN ${from}::date AND ${to}::date
      AND l.item_id IS NOT NULL
      ${scopeWhere}
  `);
  const row = (rows.rows as unknown as QualifyingVolume[])[0];
  return row ?? { qty: "0", amount: "0" };
}
