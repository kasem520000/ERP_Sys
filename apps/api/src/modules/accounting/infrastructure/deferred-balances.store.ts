import { sql } from "drizzle-orm";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import type { TenantDb } from "../../../infra/db/client";

/**
 * PHASE-068 (W-321 — T-03, CR-44): the deferred-revenue liability
 * balances' own read plane — the flat scan the balance service folds
 * (raw SQL through Drizzle's sql`` templates over the ambient tenant
 * transaction, the fx-revaluation.store / netting.store precedent: the
 * cross-module tables read through RLS's own tenant wall — the
 * sales-owned registers joined from the allocation engine's read side,
 * the standing §2.2 liability balance report's own feed).
 *
 * THE SCAN LAW: only POSTED invoices' deferred lines carry a live
 * liability (a DRAFT invoice owes nothing — its linked schedule stays
 * DRAFT and never releases early), so the join rides
 * `sales_invoice_lines.deferral_schedule_id` (migration 0267 §4's own
 * partial index, ix_sales_invoice_lines_tenant_deferral — the probe the
 * W-323 prepaid mirror reuses) over `si.status = 'POSTED'`.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("deferred-balances access requires an ambient tenant scope");
  }
  return context.tx;
}

/** One flat row per (deferred invoice line × its schedule's grid line). */
export interface DeferredBalanceFlatRow {
  customerId: string;
  customerName: string | null;
  customerNameAr: string | null;
  contractId: string | null;
  invoiceId: string;
  invoiceNo: string | null;
  lineId: string;
  lineNo: number;
  netAmount: string;
  scheduleId: string;
  scheduleCode: string;
  scheduleName: string;
  scheduleKind: string;
  scheduleRule: string;
  scheduleAmount: string;
  startDate: string;
  endDate: string;
  currencyCode: string;
  scheduleStatus: string;
  postedThrough: string | null;
  gridLineId: string | null;
  periodKey: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  sequence: number | null;
  sliceAmount: string | null;
  sliceStatus: string | null;
}

/**
 * The deferred-liability scan — one flat row per grid slice of every
 * posted deferred invoice line's linked schedule (the LEFT JOIN keeps a
 * schedule whose grid is empty — a DRAFT-authored-but-never-activated
 * row surfaces honestly rather than vanishing).
 */
export async function listDeferredBalanceRows(filter: {
  customerId?: string;
  contractId?: string;
}): Promise<DeferredBalanceFlatRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT si.customer_id AS "customerId", p.name AS "customerName", p.name_ar AS "customerNameAr",
      si.contract_id AS "contractId", si.id AS "invoiceId", si.invoice_no AS "invoiceNo",
      sil.id AS "lineId", sil.line_no AS "lineNo", sil.net_amount::text AS "netAmount",
      s.id AS "scheduleId", s.code AS "scheduleCode", s.name AS "scheduleName",
      s.schedule_kind AS "scheduleKind", s.rule AS "scheduleRule", s.amount::text AS "scheduleAmount",
      s.start_date AS "startDate", s.end_date AS "endDate", s.currency_code AS "currencyCode",
      s.status AS "scheduleStatus", s.posted_through AS "postedThrough",
      l.id AS "gridLineId", l.period_key AS "periodKey", l.period_start AS "periodStart",
      l.period_end AS "periodEnd", l.sequence, l.amount::text AS "sliceAmount",
      l.status AS "sliceStatus"
    FROM sales_invoice_lines sil
    JOIN sales_invoices si ON si.id = sil.invoice_id
    LEFT JOIN partners p ON p.id = si.customer_id
    JOIN allocation_schedules s ON s.id = sil.deferral_schedule_id
    LEFT JOIN allocation_schedule_lines l ON l.schedule_id = s.id
    WHERE si.status = 'POSTED'
      AND (${filter.customerId ?? null}::uuid IS NULL OR si.customer_id = ${filter.customerId ?? null})
      AND (${filter.contractId ?? null}::uuid IS NULL OR si.contract_id = ${filter.contractId ?? null})
    ORDER BY si.customer_id, si.contract_id NULLS FIRST, s.code, l.sequence NULLS LAST, l.period_key
  `);
  return rows.rows as unknown as DeferredBalanceFlatRow[];
}
