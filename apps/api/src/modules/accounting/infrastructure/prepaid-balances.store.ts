import { sql } from "drizzle-orm";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import type { TenantDb } from "../../../infra/db/client";

/**
 * PHASE-068 (W-323 — T-05, CR-44): the prepaid-expense coverage
 * balances' own read plane — the flat scan the balance service folds
 * (raw SQL through Drizzle's sql`` templates over the ambient tenant
 * transaction, the fx-revaluation.store / deferred-balances.store
 * precedent: the cross-module tables read through RLS's own tenant wall
 * — the purchasing-owned registers joined from the allocation engine's
 * read side, the standing coverage balance report's own feed).
 *
 * THE SCAN LAW: only POSTED invoices' prepaid lines carry a live
 * prepaid asset (a DRAFT invoice carries no asset — its linked
 * schedule stays DRAFT and never amortizes early), so the join rides
 * `supplier_invoice_lines.prepaid_schedule_id` (migration 0267 §4's
 * own partial index, ix_supplier_invoice_lines_tenant_prepaid — the
 * W-321 deferred twin's own probe, mirrored) over
 * `si.status = 'POSTED'`.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("prepaid-balances access requires an ambient tenant scope");
  }
  return context.tx;
}

/** One flat row per (prepaid invoice line × its schedule's grid line). */
export interface PrepaidBalanceFlatRow {
  supplierId: string;
  supplierName: string | null;
  supplierNameAr: string | null;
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
 * The prepaid-coverage scan — one flat row per grid slice of every
 * posted prepaid supplier-invoice line's linked schedule (the LEFT JOIN
 * keeps a schedule whose grid is empty — a DRAFT-authored-but-never-
 * activated row surfaces honestly rather than vanishing).
 */
export async function listPrepaidBalanceRows(filter: {
  supplierId?: string;
}): Promise<PrepaidBalanceFlatRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT si.supplier_id AS "supplierId", p.name AS "supplierName", p.name_ar AS "supplierNameAr",
      si.id AS "invoiceId", si.invoice_no AS "invoiceNo",
      sil.id AS "lineId", sil.line_no AS "lineNo", sil.net_amount::text AS "netAmount",
      s.id AS "scheduleId", s.code AS "scheduleCode", s.name AS "scheduleName",
      s.schedule_kind AS "scheduleKind", s.rule AS "scheduleRule", s.amount::text AS "scheduleAmount",
      s.start_date AS "startDate", s.end_date AS "endDate", s.currency_code AS "currencyCode",
      s.status AS "scheduleStatus", s.posted_through AS "postedThrough",
      l.id AS "gridLineId", l.period_key AS "periodKey", l.period_start AS "periodStart",
      l.period_end AS "periodEnd", l.sequence, l.amount::text AS "sliceAmount",
      l.status AS "sliceStatus"
    FROM supplier_invoice_lines sil
    JOIN supplier_invoices si ON si.id = sil.invoice_id
    LEFT JOIN partners p ON p.id = si.supplier_id
    JOIN allocation_schedules s ON s.id = sil.prepaid_schedule_id
    LEFT JOIN allocation_schedule_lines l ON l.schedule_id = s.id
    WHERE si.status = 'POSTED'
      AND (${filter.supplierId ?? null}::uuid IS NULL OR si.supplier_id = ${filter.supplierId ?? null})
    ORDER BY si.supplier_id, s.code, l.sequence NULLS LAST, l.period_key
  `);
  return rows.rows as unknown as PrepaidBalanceFlatRow[];
}
