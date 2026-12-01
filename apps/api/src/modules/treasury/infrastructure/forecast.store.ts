import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import type { TenantDb } from "../../../infra/db/client";

/**
 * PHASE-053 (W-59 — T-09, A-08/D-11): the cash-flow forecast register's
 * own store — the 0138 documents/lines CRUD + the daily cash-position
 * reads (the per-account · per-currency posted/pending planes), bound to
 * the ambient tenant transaction. The DRAFT|FINAL ladder, the horizon
 * law, and the magnitude law (positive magnitudes + the direction) are
 * the migration's own floors — the service layer surfaces them typed
 * BEFORE the SQL. Ledger-free by design (red line §6.3): a forecast
 * never posts — zero journals, zero account purposes.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("forecast access requires an ambient tenant scope");
  }
  return context.tx;
}

// -- the forecast documents ------------------------------------------------------

export interface ForecastRow {
  id: string;
  name: string;
  nameAr: string | null;
  asOf: string;
  horizonEnd: string;
  baseCurrency: string;
  status: string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

const FORECAST_COLUMNS = sql`id, name, name_ar AS "nameAr", as_of AS "asOf",
  horizon_end AS "horizonEnd", base_currency AS "baseCurrency", status, note,
  created_at AS "createdAt", updated_at AS "updatedAt"`;

export async function listForecasts(filter: {
  status?: string;
}): Promise<ForecastRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${FORECAST_COLUMNS} FROM cash_flow_forecasts
    WHERE (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null})
    ORDER BY as_of DESC, name
  `);
  return rows.rows as unknown as ForecastRow[];
}

export async function findForecastById(id: string): Promise<ForecastRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${FORECAST_COLUMNS} FROM cash_flow_forecasts WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as ForecastRow[])[0];
}

export async function insertForecast(input: {
  name: string;
  nameAr: string | null;
  asOf: string;
  horizonEnd: string;
  baseCurrency: string;
  note: string | null;
  createdBy: string | null;
}): Promise<ForecastRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO cash_flow_forecasts (id, tenant_id, name, name_ar, as_of, horizon_end,
                                     base_currency, status, note, created_by, updated_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.name}, ${input.nameAr},
            ${input.asOf}, ${input.horizonEnd}, ${input.baseCurrency}, 'DRAFT', ${input.note},
            ${input.createdBy}, ${input.createdBy})
    RETURNING ${FORECAST_COLUMNS}
  `);
  return (rows.rows as unknown as ForecastRow[])[0]!;
}

export async function updateForecastStatus(
  id: string,
  status: "DRAFT" | "FINAL",
  actorId: string | null,
): Promise<ForecastRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE cash_flow_forecasts SET status = ${status}, version = version + 1,
           updated_at = now(), updated_by = ${actorId}
    WHERE id = ${id}
    RETURNING ${FORECAST_COLUMNS}
  `);
  return (rows.rows as unknown as ForecastRow[])[0];
}

/** The DRAFT-only removal (a FINAL forecast is a frozen snapshot — the
 * service refuses typed first; the WHERE clause is the backstop). The
 * lines ride their forecast (the 0138 FK is RESTRICT — the working
 * document's assembly goes with the document). */
export async function deleteForecast(id: string): Promise<boolean> {
  const tx = tenantTx();
  await tx.execute(sql`DELETE FROM cash_flow_forecast_lines WHERE forecast_id = ${id}`);
  const rows = await tx.execute(sql`
    DELETE FROM cash_flow_forecasts WHERE id = ${id} AND status = 'DRAFT'
  `);
  return rows.rowCount === 1;
}

// -- the forecast lines ------------------------------------------------------------

export interface ForecastLineRow {
  id: string;
  forecastId: string;
  bucketDate: string;
  sourceKind: string;
  sourceRef: string | null;
  direction: string;
  amount: string;
  currencyCode: string;
  exchangeRate: string;
  baseAmount: string;
  note: string | null;
}

const LINE_COLUMNS = sql`id, forecast_id AS "forecastId", bucket_date AS "bucketDate",
  source_kind AS "sourceKind", source_ref AS "sourceRef", direction, amount::text AS amount,
  currency_code AS "currencyCode", exchange_rate::text AS "exchangeRate",
  base_amount::text AS "baseAmount", note`;

export async function insertForecastLine(input: {
  forecastId: string;
  bucketDate: string;
  sourceKind: "AR_AGING" | "AP_AGING" | "RECURRING" | "BUDGET" | "MANUAL";
  sourceRef: string | null;
  direction: "INFLOW" | "OUTFLOW";
  amount: string;
  currencyCode: string;
  exchangeRate: string;
  baseAmount: string;
  note: string | null;
}): Promise<ForecastLineRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO cash_flow_forecast_lines (id, tenant_id, forecast_id, bucket_date,
                                          source_kind, source_ref, direction, amount,
                                          currency_code, exchange_rate, base_amount, note)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.forecastId}, ${input.bucketDate},
            ${input.sourceKind}, ${input.sourceRef}, ${input.direction}, ${input.amount},
            ${input.currencyCode}, ${input.exchangeRate}, ${input.baseAmount}, ${input.note})
    RETURNING ${LINE_COLUMNS}
  `);
  return (rows.rows as unknown as ForecastLineRow[])[0]!;
}

export async function listForecastLines(forecastId: string): Promise<ForecastLineRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${LINE_COLUMNS} FROM cash_flow_forecast_lines
    WHERE forecast_id = ${forecastId}
    ORDER BY bucket_date, source_kind, id
  `);
  return rows.rows as unknown as ForecastLineRow[];
}

// -- the feed-support reads ---------------------------------------------------------

/** The tenant's ACTIVE cash-account GL ids — the recurring/budget feeds'
 * cash-leg detector (a template/period figure on a cash account IS a
 * cash flow; the accrual figures never enter the cash forecast). */
export async function activeCashAccountIds(): Promise<string[]> {
  const rows = await tenantTx().execute(sql`
    SELECT account_id AS "accountId" FROM cash_accounts WHERE status = 'ACTIVE'
  `);
  return (rows.rows as unknown as { accountId: string }[]).map((row) => row.accountId);
}

// -- the daily cash-position reads (T-02 — the per-account · per-currency
//    drill-down over the posted + pending planes) -----------------------------------

export interface PostedCurrencyRow {
  cashAccountId: string;
  currencyCode: string;
  balance: string;
  baseBalance: string;
}

/** The posted plane: per (cash account, currency) the Σ(IN) − Σ(OUT) of
 * the append-only movements (INV-019) at the as-of date. */
export async function postedBalancesByCurrency(asOf: string): Promise<PostedCurrencyRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT m.cash_account_id AS "cashAccountId", m.currency_code AS "currencyCode",
           SUM(CASE WHEN m.direction = 'IN' THEN m.amount ELSE -m.amount END)::numeric(19,4)::text AS balance,
           SUM(CASE WHEN m.direction = 'IN' THEN m.base_amount ELSE -m.base_amount END)::numeric(19,4)::text AS "baseBalance"
    FROM cash_movements m
    WHERE m.value_date <= ${asOf}
    GROUP BY m.cash_account_id, m.currency_code
    ORDER BY m.cash_account_id, m.currency_code
  `);
  return rows.rows as unknown as PostedCurrencyRow[];
}

export interface PendingCurrencyRow {
  cashAccountId: string;
  currencyCode: string;
  /** 'IN' = receipts (money expected in) · 'OUT' = payments + expenses. */
  plane: "IN" | "OUT";
  dueByAsOf: string;
  upcoming: string;
  baseDueByAsOf: string;
  baseUpcoming: string;
  countDueByAsOf: number;
  countUpcoming: number;
}

/** The pending plane: the in-flight money documents (DRAFT / SUBMITTED /
 * APPROVED — never POSTED, never CANCELLED) per (account, currency, plane),
 * split by their value date against the as-of date. */
export async function pendingMoneyByCurrency(asOf: string): Promise<PendingCurrencyRow[]> {
  const rows = await tenantTx().execute(sql`
    WITH pending AS (
      SELECT cash_account_id, currency_code, value_date, 'IN'::text AS plane,
             amount, (amount * COALESCE(exchange_rate, 1)) AS base_amount
      FROM receipts WHERE status IN ('DRAFT', 'SUBMITTED', 'APPROVED')
      UNION ALL
      SELECT cash_account_id, currency_code, value_date, 'OUT'::text AS plane,
             amount, (amount * COALESCE(exchange_rate, 1)) AS base_amount
      FROM payments WHERE status IN ('DRAFT', 'SUBMITTED', 'APPROVED')
      UNION ALL
      SELECT cash_account_id, currency_code, value_date, 'OUT'::text AS plane,
             amount, (amount * COALESCE(exchange_rate, 1)) AS base_amount
      FROM expenses WHERE status IN ('DRAFT', 'SUBMITTED', 'APPROVED')
    )
    SELECT cash_account_id AS "cashAccountId", currency_code AS "currencyCode", plane,
           SUM(CASE WHEN value_date <= ${asOf} THEN amount ELSE 0 END)::numeric(19,4)::text AS "dueByAsOf",
           SUM(CASE WHEN value_date > ${asOf} THEN amount ELSE 0 END)::numeric(19,4)::text AS upcoming,
           SUM(CASE WHEN value_date <= ${asOf} THEN base_amount ELSE 0 END)::numeric(19,4)::text AS "baseDueByAsOf",
           SUM(CASE WHEN value_date > ${asOf} THEN base_amount ELSE 0 END)::numeric(19,4)::text AS "baseUpcoming",
           COUNT(*) FILTER (WHERE value_date <= ${asOf})::int AS "countDueByAsOf",
           COUNT(*) FILTER (WHERE value_date > ${asOf})::int AS "countUpcoming"
    FROM pending
    GROUP BY cash_account_id, currency_code, plane
    ORDER BY cash_account_id, currency_code, plane
  `);
  return rows.rows as unknown as PendingCurrencyRow[];
}

export interface CashAccountFaceRow {
  id: string;
  name: string;
  nameAr: string | null;
  type: string;
  currencyCode: string;
  status: string;
}

export async function listCashAccountFaces(): Promise<CashAccountFaceRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT id, name, name_ar AS "nameAr", type, currency_code AS "currencyCode", status
    FROM cash_accounts ORDER BY name
  `);
  return rows.rows as unknown as CashAccountFaceRow[];
}

// -- the variance read's actuals ------------------------------------------------------

export interface ActualDayRow {
  valueDate: string;
  actualIn: string;
  actualOut: string;
  actualNet: string;
}

/** The actual daily cash net over the append-only movements (the variance
 * read's own actuals — the POSTED plane, per value date, base currency). */
export async function actualDailyNet(fromDate: string, toDate: string): Promise<ActualDayRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT value_date::text AS "valueDate",
           SUM(CASE WHEN direction = 'IN' THEN base_amount ELSE 0 END)::numeric(19,4)::text AS "actualIn",
           SUM(CASE WHEN direction = 'OUT' THEN base_amount ELSE 0 END)::numeric(19,4)::text AS "actualOut",
           SUM(CASE WHEN direction = 'IN' THEN base_amount ELSE -base_amount END)::numeric(19,4)::text AS "actualNet"
    FROM cash_movements
    WHERE value_date BETWEEN ${fromDate} AND ${toDate}
    GROUP BY value_date
    ORDER BY value_date
  `);
  return rows.rows as unknown as ActualDayRow[];
}
