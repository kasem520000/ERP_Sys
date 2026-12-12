import { sql } from "drizzle-orm";

import type { TenantDb } from "../../../../infra/db/client";
import { requireTenantContext } from "../../../../infra/db/tenant-context";

/**
 * PHASE-060 (W-179 — T-06) · the rebate-accrual query surface for the
 * `sales.rebate-accruals` report contract (REPORT_CATALOG §3 addition —
 * the master plan's D-17: ALL PIN SITES TOGETHER at the wave): the
 * accrual register per agreement × period — every posted accrual row with
 * its agreement fingerprints (the append-only version the close read, the
 * partner, the scale tier rate in force) + the settlement links + the
 * **G-75 tie**: Σ the OPEN rows (ACCRUED) versus the REBATE_ACCRUAL
 * GL balance — equal EXACTLY, or the assertion blocks the export (the
 * REPORT_RECONCILIATION block-on-fail law).
 *
 * Read-only over the ambient tenant transaction (the registry
 * query-service convention); the accrual rows join the version register
 * through the (tenant, agreement_id, period) probe index (the OA-06
 * P9 budget row — W-174's spec).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("reporting access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface RebateAccrualReportRow {
  accrualId: string;
  agreementNo: string;
  rowVersion: number;
  partner: string;
  periodYear: number;
  periodMonth: number;
  qualifyingAmount: string;
  tierRate: string;
  accrualAmount: string;
  currencyCode: string;
  status: string;
  settledCreditNoteId: string | null;
  settledAt: string | null;
}

export interface RebateAccrualRegisterSummary {
  rows: RebateAccrualReportRow[];
  openTotal: string;
  settledTotal: string;
  /** The REBATE_ACCRUAL GL balance (the G-75 tie's other side). */
  liabilityBalance: string;
}

export class RebatesQueriesService {
  /** The accrual register per agreement × period, windowed by the close
   * period (the period_year/period_month fold — never a raw date scan:
   * the register's own period columns are the axis). */
  async accrualRegister(params: {
    yearFrom: number;
    yearTo: number;
    agreementNo?: string;
  }): Promise<RebateAccrualReportRow[]> {
    const agreementWhere =
      params.agreementNo === undefined ? sql`` : sql`AND g.agreement_no = ${params.agreementNo}`;
    const rows = await tenantTx().execute(sql`
      SELECT a.id AS "accrualId", g.agreement_no AS "agreementNo", g.row_version AS "rowVersion",
             p.code || ' — ' || p.name AS partner,
             a.period_year AS "periodYear", a.period_month AS "periodMonth",
             a.qualifying_amount::text AS "qualifyingAmount", a.tier_rate::text AS "tierRate",
             a.accrual_amount::text AS "accrualAmount", a.currency_code AS "currencyCode",
             a.status, a.settled_credit_note_id AS "settledCreditNoteId",
             a.settled_at::text AS "settledAt"
      FROM rebate_accruals a
      JOIN rebate_agreements g ON g.id = a.agreement_id
      JOIN partners p ON p.id = g.partner_id
      WHERE a.period_year BETWEEN ${params.yearFrom} AND ${params.yearTo}
        ${agreementWhere}
      ORDER BY a.period_year, a.period_month, g.agreement_no, a.created_at
    `);
    return rows.rows as unknown as RebateAccrualReportRow[];
  }

  /** The G-75 tie's two sides: Σ the OPEN rows' accrual amounts vs the
   * REBATE_ACCRUAL purpose-mapped GL balance (the liability account's
   * net movement across the whole register window — every accrual posts
   * CR, every settlement releases DR, so the net balance IS the open
   * liability). */
  async g75Tie(params: { yearFrom: number; yearTo: number }): Promise<{
    openTotal: string;
    settledTotal: string;
    liabilityBalance: string;
  }> {
    const rows = await tenantTx().execute<{ openTotal: string; settledTotal: string }>(sql`
      SELECT COALESCE(SUM(a.accrual_amount) FILTER (WHERE a.status = 'ACCRUED'), 0.0000)::text AS "openTotal",
             COALESCE(SUM(a.accrual_amount) FILTER (WHERE a.status = 'SETTLED'), 0.0000)::text AS "settledTotal"
      FROM rebate_accruals a
      WHERE a.period_year BETWEEN ${params.yearFrom} AND ${params.yearTo}
    `);
    const totals = (rows.rows as unknown as { openTotal: string; settledTotal: string }[])[0] ?? {
      openTotal: "0.0000",
      settledTotal: "0.0000",
    };
    const balance = await tenantTx().execute<{ balance: string }>(sql`
      SELECT COALESCE(SUM(CASE WHEN l.direction = 'CREDIT' THEN l.base_amount ELSE -l.base_amount END), 0.0000)::text AS balance
      FROM journal_lines l
      JOIN accounts acc ON acc.id = l.account_id
      JOIN account_purposes ap ON ap.account_id = acc.id AND ap.active_to IS NULL
      WHERE ap.purpose_key = 'REBATE_ACCRUAL'
        AND l.tenant_id = erp.current_tenant_id()
    `);
    const liability = (balance.rows as unknown as { balance: string }[])[0]?.balance ?? "0.0000";
    return {
      openTotal: totals.openTotal,
      settledTotal: totals.settledTotal,
      liabilityBalance: liability,
    };
  }
}
