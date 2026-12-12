import { sql } from "drizzle-orm";
import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * The credit-score store (PHASE-060 W-187 — T-14, D-15): the ONLY writer
 * of the 0205 `partner_credit_scores` register (the append-only score
 * history) + the factor reads the engine derives from:
 *
 * - the payment behavior — the on-time fold over the partner's POSTED
 *   CREDIT invoices inside the lookback window: Σ settled-on-or-before-due
 *   ÷ Σ invoiced (the allocation fold verbatim — POSTED receipts/payments
 *   + the note-owned presence class; an undated settlement counts in the
 *   settled denominator but NEVER witnesses on-time — the honest floor);
 * - the exposure — the open-AR fold (the arOpenItemsAsOf allocation idiom,
 *   the AR_CONTROL purpose row set) vs the partner's credit limit, in the
 *   base currency (the journal's own stored rate — INV-008 — carrying the
 *   allocation to base_amount's scale, the limit's own);
 * - the aging — the same open items bucketed by whole-UTC days past due
 *   (the aging() idiom's exact integer days).
 *
 * Every read runs on the ambient tenant UoW (INV-018 — requireTenantContext
 * on the writer); the register is LEDGER-FREE (a score never posts — the
 * complements-never-duplicates law: the dunning engine COLLECTS, the
 * credit engine SCORES + schedules reviews).
 */

export interface CreditScoreRow {
  id: string;
  tenantId: string;
  partnerId: string;
  score: number;
  scoreClass: string;
  factors: Record<string, unknown>;
  computedAt: string;
  computedBy: string | null;
  reviewTaskId: string | null;
  note: string | null;
  noteAr: string | null;
}

export interface CreditRegisterRow extends CreditScoreRow {
  partnerCode: string;
  partnerName: string;
  partnerNameAr: string | null;
  creditScoreClass: string | null;
  creditLimit: string | null;
  nextCreditReviewAt: string | null;
}

export interface PartnerCreditProfileRow {
  partnerId: string;
  code: string;
  name: string;
  nameAr: string | null;
  kind: string;
  creditLimit: string | null;
  creditScoreClass: string | null;
  creditReviewFrequencyDays: number | null;
  nextCreditReviewAt: string | null;
}

const SCORE_COLUMNS = sql`
  s.id, s.tenant_id AS "tenantId", s.partner_id AS "partnerId", s.score,
  s.score_class AS "scoreClass", s.factors, s.computed_at::text AS "computedAt",
  s.computed_by AS "computedBy", s.review_task_id AS "reviewTaskId",
  s.note, s.note_ar AS "noteAr"
`;

/** The ambient tenant UoW accessor (the campaign store's own idiom). */
function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("crm access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The append-only register's insert — the ONE writer. The factors ride
 * the jsonb column verbatim (the engine's own bundle — the derivation
 * record, never re-derived at read time). */
export async function insertScore(input: {
  partnerId: string;
  score: number;
  scoreClass: string;
  factors: unknown;
  computedBy: string | null;
  note: string | null;
  noteAr: string | null;
}): Promise<CreditScoreRow> {
  const tx = tenantTx();
  const id = generateUuidV7();
  await tx.execute(sql`
    INSERT INTO partner_credit_scores
      (id, tenant_id, created_by, partner_id, score, score_class, factors,
       computed_at, computed_by, note, note_ar)
    VALUES (${id}, erp.current_tenant_id(), ${input.computedBy}, ${input.partnerId},
            ${input.score}, ${input.scoreClass}, ${JSON.stringify(input.factors)}::jsonb,
            now(), ${input.computedBy}, ${input.note}, ${input.noteAr})
  `);
  return (await findScoreById(id))!;
}

export async function findScoreById(id: string): Promise<CreditScoreRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SCORE_COLUMNS} FROM partner_credit_scores s WHERE s.id = ${id}
  `);
  return (rows.rows as unknown as CreditScoreRow[])[0];
}

/** The partner's append-only history — newest computed first. */
export async function scoreHistory(partnerId: string, limit: number): Promise<CreditScoreRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SCORE_COLUMNS} FROM partner_credit_scores s
    WHERE s.partner_id = ${partnerId}
    ORDER BY s.computed_at DESC, s.id DESC
    LIMIT ${limit}
  `);
  return rows.rows as unknown as CreditScoreRow[];
}

/** The console register: the LATEST score per partner (the LATERAL
 * newest-row ladder) joined with the partner's own credit-risk profile —
 * every partner the tenant has ever scored. */
export async function latestScores(limit: number): Promise<CreditRegisterRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SCORE_COLUMNS},
           p.code AS "partnerCode", p.name AS "partnerName",
           p.name_ar AS "partnerNameAr", p.credit_score_class AS "creditScoreClass",
           p.credit_limit::text AS "creditLimit",
           p.next_credit_review_at::text AS "nextCreditReviewAt"
    FROM partners p
    JOIN LATERAL (
      SELECT * FROM partner_credit_scores s
      WHERE s.partner_id = p.id
      ORDER BY s.computed_at DESC, s.id DESC
      LIMIT 1
    ) s ON true
    ORDER BY s.computed_at DESC, p.code
    LIMIT ${limit}
  `);
  return rows.rows as unknown as CreditRegisterRow[];
}

/** The partner's credit-risk profile (the 039 columns' own read — the
 * service's A7 floor + the sweep's probe). */
export async function partnerCreditProfile(partnerId: string): Promise<PartnerCreditProfileRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT id AS "partnerId", code, name, name_ar AS "nameAr", kind,
           credit_limit::text AS "creditLimit",
           credit_score_class AS "creditScoreClass",
           credit_review_frequency_days AS "creditReviewFrequencyDays",
           next_credit_review_at::text AS "nextCreditReviewAt"
    FROM partners WHERE id = ${partnerId}
  `);
  return (rows.rows as unknown as PartnerCreditProfileRow[])[0];
}

/** The payment-behavior fold: the partner's POSTED CREDIT invoices inside
 * the lookback window with their settled totals (the standing POSTED
 * receipt/payment + note-owned allocation idiom, document-currency
 * amounts — the fold's own scale) and the on-time share (the receipt/
 * payment value_date ≤ the invoice's due date; an undated — note-owned —
 * settlement NEVER witnesses on-time). */
export async function paymentBehavior(input: {
  partnerId: string;
  asOf: string;
  lookbackDays: number;
}): Promise<{ invoiced: string; settled: string; settledOnTime: string }> {
  const rows = await tenantTx().execute(sql`
    SELECT COALESCE(SUM(s.amount), 0)::numeric(19,4)::text AS invoiced,
           COALESCE(SUM(settled.total), 0)::numeric(19,4)::text AS settled,
           COALESCE(SUM(settled.ontime), 0)::numeric(19,4)::text AS "settledOnTime"
    FROM sales_invoices i
    JOIN partner_subledger_entries s
      ON s.source_type = 'sales_invoice' AND s.source_id = i.id AND s.direction = 'DEBIT'
    JOIN LATERAL (
      SELECT COALESCE(SUM(a.amount), 0)::numeric(19,4) AS total,
             COALESCE(SUM(CASE WHEN eff.eff_date IS NOT NULL
                               AND eff.eff_date <= i.due_date
                          THEN a.amount ELSE 0 END), 0)::numeric(19,4) AS ontime
      FROM treasury_allocations a
      LEFT JOIN LATERAL (
        SELECT r.value_date AS eff_date FROM receipts r
        WHERE r.id = a.receipt_id AND r.status = 'POSTED'
        UNION ALL
        SELECT p.value_date AS eff_date FROM payments p
        WHERE p.id = a.payment_id AND p.status = 'POSTED'
      ) eff ON true
      WHERE a.open_item_id = s.id
        AND ((a.receipt_id IS NOT NULL AND EXISTS (SELECT 1 FROM receipts r
                 WHERE r.id = a.receipt_id AND r.status = 'POSTED'))
          OR (a.payment_id IS NOT NULL AND EXISTS (SELECT 1 FROM payments p
                 WHERE p.id = a.payment_id AND p.status = 'POSTED'))
          OR (a.note_id IS NOT NULL))
    ) settled ON true
    WHERE i.status = 'POSTED' AND i.kind = 'CREDIT'
      AND i.customer_id = ${input.partnerId}
      AND i.invoice_date >= (${input.asOf}::date - (${input.lookbackDays}::int))
      AND i.invoice_date <= ${input.asOf}::date
  `);
  return (rows.rows as unknown as { invoiced: string; settled: string; settledOnTime: string }[])[0]!;
}

/** The open-AR fold with the days-past-due buckets (the arOpenItemsAsOf
 * allocation idiom — the allocation carried to base at the journal's own
 * stored rate, INV-008; the AR_CONTROL purpose row set; base-currency
 * sums — the limit's own scale). */
export async function arAgingAsOf(input: {
  partnerId: string;
  asOf: string;
}): Promise<{
  openArBase: string;
  current: string;
  d1_30: string;
  d31_60: string;
  d61_90: string;
  over90: string;
}> {
  const rows = await tenantTx().execute(sql`
    SELECT COALESCE(SUM(o.outstanding), 0)::numeric(19,4)::text AS "openArBase",
           COALESCE(SUM(CASE WHEN (${input.asOf}::date - i.due_date) <= 0
                          THEN o.outstanding ELSE 0 END), 0)::numeric(19,4)::text AS "current",
           COALESCE(SUM(CASE WHEN (${input.asOf}::date - i.due_date) BETWEEN 1 AND 30
                          THEN o.outstanding ELSE 0 END), 0)::numeric(19,4)::text AS "d1_30",
           COALESCE(SUM(CASE WHEN (${input.asOf}::date - i.due_date) BETWEEN 31 AND 60
                          THEN o.outstanding ELSE 0 END), 0)::numeric(19,4)::text AS "d31_60",
           COALESCE(SUM(CASE WHEN (${input.asOf}::date - i.due_date) BETWEEN 61 AND 90
                          THEN o.outstanding ELSE 0 END), 0)::numeric(19,4)::text AS "d61_90",
           COALESCE(SUM(CASE WHEN (${input.asOf}::date - i.due_date) > 90
                          THEN o.outstanding ELSE 0 END), 0)::numeric(19,4)::text AS "over90"
    FROM sales_invoices i
    JOIN LATERAL (
      SELECT (s.base_amount - COALESCE((
        SELECT SUM(a.amount * COALESCE(j.exchange_rate, 1)) FROM treasury_allocations a
        JOIN journal_entries j ON j.id = s.journal_entry_id
        WHERE a.open_item_id = s.id
          AND ((a.receipt_id IS NOT NULL AND EXISTS (SELECT 1 FROM receipts r
                   WHERE r.id = a.receipt_id AND r.status = 'POSTED'))
            OR (a.payment_id IS NOT NULL AND EXISTS (SELECT 1 FROM payments p
                   WHERE p.id = a.payment_id AND p.status = 'POSTED'))
            OR (a.note_id IS NOT NULL))), 0))::numeric(19,4) AS outstanding
      FROM partner_subledger_entries s
      WHERE s.source_type = 'sales_invoice' AND s.source_id = i.id AND s.direction = 'DEBIT'
    ) o ON o.outstanding > 0
    WHERE i.status = 'POSTED' AND i.kind = 'CREDIT'
      AND i.customer_id = ${input.partnerId}
      AND i.due_date IS NOT NULL
  `);
  return (rows.rows as unknown as {
    openArBase: string;
    current: string;
    d1_30: string;
    d31_60: string;
    d61_90: string;
    over90: string;
  }[])[0]!;
}

/** The OPEN credit-review task probe (the dedupe law): an OPEN crm_tasks
 * row on (PARTNER, the credit-review title prefix) — the substrate's own
 * read, never a second task table. */
export async function openCreditReviewTaskId(partnerId: string): Promise<string | null> {
  const rows = await tenantTx().execute(sql`
    SELECT id FROM crm_tasks
    WHERE related_type = 'PARTNER' AND related_id = ${partnerId}
      AND status = 'OPEN' AND title LIKE 'Credit review — %'
    ORDER BY created_at DESC
    LIMIT 1
  `);
  return (rows.rows as unknown as { id: string }[])[0]?.id ?? null;
}

/** The score row's own review-task link (the register's column). */
export async function stampReviewTask(scoreId: string, taskId: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE partner_credit_scores
    SET review_task_id = ${taskId}
    WHERE id = ${scoreId}
  `);
}

/** The sweep workset: every CUSTOMER-kind partner with posted-credit
 * invoice activity (the honest bound — a partner with no invoices has
 * no scoreable behavior), newest activity first. */
export async function customersWithCreditActivity(limit: number): Promise<string[]> {
  const rows = await tenantTx().execute(sql`
    SELECT i.customer_id AS id
    FROM sales_invoices i
    JOIN partners p ON p.id = i.customer_id AND p.kind = 'CUSTOMER'
    WHERE i.status = 'POSTED' AND i.kind = 'CREDIT'
    GROUP BY i.customer_id
    ORDER BY MAX(i.invoice_date) DESC
    LIMIT ${limit}
  `);
  return (rows.rows as unknown as { id: string }[]).map((row) => row.id);
}
