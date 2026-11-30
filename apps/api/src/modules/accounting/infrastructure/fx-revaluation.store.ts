import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import type { TenantDb } from "../../../infra/db/client";

/**
 * PHASE-053 (W-54 — T-05, A-03/D-07, G-68): the FX revaluation run
 * register's own store — the runs/lines/hedges CRUD + the position
 * reads over the 0134 tables, bound to the ambient tenant transaction.
 * The POSTED floor (the journal + the reversal pair TOGETHER) and the
 * one-run-per-period partial unique are the migration's own floors —
 * the service layer surfaces them typed BEFORE the SQL.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("fx-revaluation access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface RevaluationRunRow {
  id: string;
  runNo: string;
  runDate: string;
  fiscalPeriodId: string;
  reversalPeriodId: string | null;
  status: string;
  journalEntryId: string | null;
  reversalEntryId: string | null;
  description: string | null;
  descriptionAr: string | null;
}

const RUN_COLUMNS = sql`id, run_no AS "runNo", run_date AS "runDate",
  fiscal_period_id AS "fiscalPeriodId", reversal_period_id AS "reversalPeriodId",
  status, journal_entry_id AS "journalEntryId", reversal_entry_id AS "reversalEntryId",
  description, description_ar AS "descriptionAr"`;

export async function listRuns(): Promise<RevaluationRunRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM fx_revaluation_runs
    ORDER BY run_date DESC, run_no
  `);
  return rows.rows as unknown as RevaluationRunRow[];
}

export async function findRunById(id: string): Promise<RevaluationRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RUN_COLUMNS} FROM fx_revaluation_runs WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as RevaluationRunRow[])[0];
}

export async function insertRun(input: {
  runNo: string;
  runDate: string;
  fiscalPeriodId: string;
  description: string | null;
  descriptionAr: string | null;
  createdBy: string | null;
}): Promise<RevaluationRunRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO fx_revaluation_runs (id, tenant_id, run_no, run_date, fiscal_period_id,
                                     status, description, description_ar, created_by, updated_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.runNo}, ${input.runDate},
            ${input.fiscalPeriodId}, 'DRAFT', ${input.description}, ${input.descriptionAr},
            ${input.createdBy}, ${input.createdBy})
    RETURNING ${RUN_COLUMNS}
  `);
  return (rows.rows as unknown as RevaluationRunRow[])[0]!;
}

export async function updateRunStatus(
  id: string,
  status: "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "POSTED" | "CANCELLED",
): Promise<RevaluationRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE fx_revaluation_runs SET status = ${status}, version = version + 1, updated_at = now()
    WHERE id = ${id}
    RETURNING ${RUN_COLUMNS}
  `);
  return (rows.rows as unknown as RevaluationRunRow[])[0];
}

/** THE POSTED FLOOR'S OWN WRITE: the journal + the reversal + the
 * reversal period land TOGETHER (the service's single transaction —
 * G-68's own record; the 0134 floor is the backstop). */
export async function stampRunPosted(input: {
  id: string;
  journalEntryId: string;
  reversalEntryId: string;
  reversalPeriodId: string;
}): Promise<RevaluationRunRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE fx_revaluation_runs SET
      status = 'POSTED',
      journal_entry_id = ${input.journalEntryId},
      reversal_entry_id = ${input.reversalEntryId},
      reversal_period_id = ${input.reversalPeriodId},
      version = version + 1, updated_at = now()
    WHERE id = ${input.id} AND status = 'APPROVED'
    RETURNING ${RUN_COLUMNS}
  `);
  return (rows.rows as unknown as RevaluationRunRow[])[0];
}

export interface RevaluationLineRow {
  id: string;
  runId: string;
  accountId: string;
  currencyCode: string;
  balanceBase: string;
  rate: string;
  revaluedBase: string;
  unrealizedBase: string;
  unrealizedDirection: string;
  hedgeOffsetBase: string;
}

export async function insertRunLine(input: {
  runId: string;
  accountId: string;
  currencyCode: string;
  balanceBase: string;
  rate: string;
  revaluedBase: string;
  unrealizedBase: string;
  unrealizedDirection: "DEBIT" | "CREDIT";
  hedgeOffsetBase: string;
}): Promise<void> {
  await tenantTx().execute(sql`
    INSERT INTO fx_revaluation_lines (id, tenant_id, run_id, account_id, currency_code,
                                      balance_base, rate, revalued_base, unrealized_base,
                                      unrealized_direction, hedge_offset_base)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.runId}, ${input.accountId},
            ${input.currencyCode}, ${input.balanceBase}, ${input.rate}, ${input.revaluedBase},
            ${input.unrealizedBase}, ${input.unrealizedDirection}, ${input.hedgeOffsetBase})
  `);
}

export async function listRunLines(runId: string): Promise<RevaluationLineRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT id, run_id AS "runId", account_id AS "accountId", currency_code AS "currencyCode",
           balance_base::text AS "balanceBase", rate::text AS "rate",
           revalued_base::text AS "revaluedBase", unrealized_base::text AS "unrealizedBase",
           unrealized_direction AS "unrealizedDirection", hedge_offset_base::text AS "hedgeOffsetBase"
    FROM fx_revaluation_lines WHERE run_id = ${runId}
    ORDER BY currency_code, account_id
  `);
  return rows.rows as unknown as RevaluationLineRow[];
}

export async function deleteRunLines(runId: string): Promise<void> {
  await tenantTx().execute(sql`
    DELETE FROM fx_revaluation_lines WHERE run_id = ${runId}
  `);
}

/** The per-account foreign positions (the run's computation input —
 * THE G-19 PRECEDENT'S OWN READING: the exposure carried by
 * FOREIGN-CURRENCY ENTRIES per (account, currency) — the base-currency
 * accounts carrying foreign-transaction balances; the currency-RESTRICTED
 * accounts never accept a base-currency entry (INV-005) and are not the
 * revaluation's seat): the foreign magnitude (Σ document-currency
 * amounts) + the base magnitude (Σ base amounts), read from the posted
 * journal lines (the existing engine's own reads). */
export async function foreignPositions(baseCurrency: string): Promise<
  { accountId: string; accountCode: string; currencyCode: string; balanceForeign: string; balanceBase: string }[]
> {
  const rows = await tenantTx().execute<{
    accountId: string;
    accountCode: string;
    currencyCode: string;
    balanceForeign: string;
    balanceBase: string;
  }>(sql`
    SELECT l.account_id AS "accountId", a.code AS "accountCode", e.currency_code AS "currencyCode",
           COALESCE(SUM(CASE WHEN l.direction = 'DEBIT' THEN l.amount ELSE -l.amount END), 0)::text AS "balanceForeign",
           COALESCE(SUM(CASE WHEN l.direction = 'DEBIT' THEN l.base_amount ELSE -l.base_amount END), 0)::text AS "balanceBase"
    FROM journal_lines l
    JOIN journal_entries e ON e.id = l.journal_entry_id
    JOIN accounts a ON a.id = l.account_id
    WHERE e.currency_code <> ${baseCurrency}
    GROUP BY l.account_id, a.code, e.currency_code
    HAVING COALESCE(SUM(CASE WHEN l.direction = 'DEBIT' THEN l.amount ELSE -l.amount END), 0) <> 0
    ORDER BY a.code, e.currency_code
  `);
  return rows.rows;
}

// -- the hedge contracts (S-19/DF-55) -----------------------------------------

export interface HedgeRow {
  id: string;
  contractNo: string;
  currencyCode: string;
  notionalAmount: string;
  notionalBase: string;
  rate: string;
  direction: string;
  startDate: string;
  maturityDate: string;
  counterparty: string | null;
  status: string;
  settledRunId: string | null;
}

const HEDGE_COLUMNS = sql`id, contract_no AS "contractNo", currency_code AS "currencyCode",
  notional_amount::text AS "notionalAmount", notional_base::text AS "notionalBase",
  rate::text AS "rate", direction, start_date AS "startDate", maturity_date AS "maturityDate",
  counterparty, status, settled_run_id AS "settledRunId"`;

export async function listHedges(): Promise<HedgeRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${HEDGE_COLUMNS} FROM fx_hedge_contracts ORDER BY contract_no
  `);
  return rows.rows as unknown as HedgeRow[];
}

export async function insertHedge(input: {
  contractNo: string;
  currencyCode: string;
  notionalAmount: string;
  notionalBase: string;
  rate: string;
  direction: "LONG" | "SHORT";
  startDate: string;
  maturityDate: string;
  counterparty: string | null;
  createdBy: string | null;
}): Promise<HedgeRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO fx_hedge_contracts (id, tenant_id, contract_no, currency_code, notional_amount,
                                    notional_base, rate, direction, start_date, maturity_date,
                                    counterparty, status, created_by, updated_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.contractNo}, ${input.currencyCode},
            ${input.notionalAmount}, ${input.notionalBase}, ${input.rate}, ${input.direction},
            ${input.startDate}, ${input.maturityDate}, ${input.counterparty}, 'ACTIVE',
            ${input.createdBy}, ${input.createdBy})
    RETURNING ${HEDGE_COLUMNS}
  `);
  return (rows.rows as unknown as HedgeRow[])[0]!;
}

export async function updateHedgeStatus(
  id: string,
  status: "ACTIVE" | "SETTLED" | "CANCELLED",
  settledRunId: string | null,
): Promise<HedgeRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE fx_hedge_contracts SET status = ${status}, settled_run_id = ${settledRunId},
      version = version + 1, updated_at = now()
    WHERE id = ${id}
    RETURNING ${HEDGE_COLUMNS}
  `);
  return (rows.rows as unknown as HedgeRow[])[0];
}
