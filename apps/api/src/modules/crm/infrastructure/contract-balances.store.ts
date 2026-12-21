import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import { ContractBalanceCodeConflictError } from "../domain/contract-balances/contract-balance-errors";

/**
 * PHASE-068 (W-328 — T-10, CR-44): the IFRS-15 contract-balance derived
 * register's own read/write plane — raw SQL through Drizzle's `sql`
 * templates over the ambient tenant transaction (the
 * subscription-usage.store / deferred-balances.store precedents: the
 * cross-module tables — the accounting-owned allocation schedules, the
 * sales-owned invoices — read through RLS's own tenant wall, CONSUMED
 * READ-ONLY; the billing folds are never re-derived here, only read).
 *
 * THE APPEND-ONLY FLOOR (D-03, the 0269 §2 grants law): the register
 * carries INSERT + SELECT only — a computation row is a fact; the run
 * stamps NEW rows (a re-computation for the same (contract, as-of)
 * appends a fresh stamp, never an edit — the register IS the history,
 * the audit walks it as_of-ordered). NO UPDATE, NO DELETE anywhere (the
 * 0269 grants class; corrections are re-computations, never edits).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("contract-balances access requires an ambient tenant scope");
  }
  return context.tx;
}

/** One flat obligation-slice row — the recognition + deferred scans'
 * own shape (one row per grid slice of every contract-bound
 * recognition/release schedule; the service folds both directions: the
 * POSTED slices through as-of are the recognized side, the PENDING grid
 * the RPO's remaining ladder). */
export interface ContractObligationSliceRow {
  contractId: string;
  contractNo: string | null;
  contractTitle: string;
  contractCurrency: string;
  scheduleId: string;
  scheduleCode: string;
  scheduleKind: string;
  rule: string;
  scheduleStatus: string;
  currencyCode: string;
  periodKey: string | null;
  periodEnd: string | null;
  sliceAmount: string | null;
  label: string | null;
  labelAr: string | null;
  sliceStatus: string | null;
}

const OBLIGATION_SLICE_COLUMNS = sql`c.id AS "contractId", c.contract_no AS "contractNo",
  c.title AS "contractTitle", c.currency_code AS "contractCurrency",
  s.id AS "scheduleId", s.code AS "scheduleCode", s.schedule_kind AS "scheduleKind",
  s.rule, s.status AS "scheduleStatus", s.currency_code AS "currencyCode",
  l.period_key AS "periodKey", l.period_end AS "periodEnd", l.amount::text AS "sliceAmount",
  l.label, l.label_ar AS "labelAr", l.status AS "sliceStatus"`;

/**
 * **THE RECOGNIZED-SIDE SCAN (the W-322 surfaces, consumed read-only)** —
 * every non-DRAFT REVENUE_RECOGNITION schedule's grid slices, joined to
 * its service contract (the source-document link): the posted slices
 * through as-of are the contract's obligation-model recognitions. A
 * DRAFT schedule is not yet the registered model (may be abandoned) —
 * excluded; RETIRED/COMPLETED schedules' posted slices remain facts
 * (included — the register's history is facts).
 */
export async function listRecognitionSlices(): Promise<ContractObligationSliceRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${OBLIGATION_SLICE_COLUMNS}
    FROM allocation_schedules s
    JOIN service_contracts c ON c.id = s.source_doc_id
    LEFT JOIN allocation_schedule_lines l ON l.schedule_id = s.id
    WHERE s.source_doc_type = 'SERVICE_CONTRACT'
      AND s.schedule_kind = 'REVENUE_RECOGNITION'
      AND s.status <> 'DRAFT'
    ORDER BY c.id, s.code, l.sequence NULLS LAST, l.period_key
  `);
  return rows.rows as unknown as ContractObligationSliceRow[];
}

/**
 * **THE DEFERRED-SUBSTRATE SCAN (the L2-17 liability class's direct
 * substrate)** — every DEFERRED_REVENUE schedule linked to a contract's
 * POSTED invoice lines (the 0267 §4 deferral link): the released slices
 * are the contract's recognitions, the pending tail the outstanding
 * liability (billed-but-unsatisfied). A DRAFT invoice owes nothing (its
 * schedule stays DRAFT and never releases early — the W-321 law), so the
 * join rides `si.status = 'POSTED'` only.
 */
export async function listDeferredSlices(): Promise<ContractObligationSliceRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${OBLIGATION_SLICE_COLUMNS}
    FROM sales_invoice_lines sil
    JOIN sales_invoices si ON si.id = sil.invoice_id
    JOIN service_contracts c ON c.id = si.contract_id
    JOIN allocation_schedules s ON s.id = sil.deferral_schedule_id
    LEFT JOIN allocation_schedule_lines l ON l.schedule_id = s.id
    WHERE si.status = 'POSTED'
      AND si.contract_id IS NOT NULL
      AND sil.deferral_schedule_id IS NOT NULL
    ORDER BY c.id, s.code, l.sequence NULLS LAST, l.period_key
  `);
  return rows.rows as unknown as ContractObligationSliceRow[];
}

/** One contract's billed fold (the crm cluster's own billed reality,
 * consumed read-only — the derivation NEVER re-derives billing). */
export interface ContractBilledRow {
  contractId: string;
  invoiceCount: number;
  billedTotal: string;
  currencyCode: string | null;
  /** The distinct currencies across the contract's posted invoices — a
   * mixed fold is a typed skip at the service plane, never a guessed
   * conversion (the no-fabricated-rates law). */
  currencyCount: number;
}

/**
 * **THE BILLED-SIDE SCAN** — Σ the contract's POSTED invoices' net
 * through the as-of date (invoice_date ≤ as-of), with the honest
 * currency disclosure (a foreign-currency invoice never silently rides
 * the fold — the mixed contract is skipped typed at the service plane).
 */
export async function listBilledByContract(asOf: string): Promise<ContractBilledRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT si.contract_id AS "contractId", COUNT(*)::int AS "invoiceCount",
      SUM(si.total_net)::text AS "billedTotal", MIN(si.currency_code) AS "currencyCode",
      COUNT(DISTINCT si.currency_code)::int AS "currencyCount"
    FROM sales_invoices si
    WHERE si.status = 'POSTED' AND si.contract_id IS NOT NULL AND si.invoice_date <= ${asOf}
    GROUP BY si.contract_id
    ORDER BY si.contract_id
  `);
  return rows.rows as unknown as ContractBilledRow[];
}

// -- the register (append-only — INSERT + SELECT only, D-03) ------------------

/** One stamp row (the 0269 §2 columns). */
export interface ContractBalanceRow {
  id: string;
  createdAt: string;
  code: string;
  contractId: string;
  obligationScheduleId: string | null;
  balanceKind: string;
  asOf: string;
  periodKey: string | null;
  recognizedAmount: string;
  billedAmount: string;
  balanceAmount: string;
  currencyCode: string;
  computedAt: string;
  computation: Record<string, unknown>;
}

const BALANCE_COLUMNS = sql`id, created_at::text AS "createdAt", code, contract_id AS "contractId",
  obligation_schedule_id AS "obligationScheduleId", balance_kind AS "balanceKind",
  as_of::text AS "asOf", period_key AS "periodKey", recognized_amount::text AS "recognizedAmount",
  billed_amount::text AS "billedAmount", balance_amount::text AS "balanceAmount",
  currency_code AS "currencyCode", computed_at::text AS "computedAt", computation`;

/** The tenant's stamp count — the append-only code ordinal's base (the
 * run mints `CB-{asOf compact}-{base + i}`; a concurrent run's collision
 * is the typed code conflict, never a silent drop). */
export async function countBalanceStamps(): Promise<number> {
  const rows = await tenantTx().execute(sql`
    SELECT COUNT(*)::int AS count FROM contract_balances
  `);
  return (rows.rows as unknown as { count: number }[])[0]!.count;
}

/** 23505 = unique_violation; unwraps driver causes (the eta-bridge
 * precedent) — the append-only stamp's code-ordinal race arm. */
function isUniqueViolation(error: unknown): boolean {
  let candidate: unknown = error;
  for (let depth = 0; depth < 4 && candidate !== null && candidate !== undefined; depth += 1) {
    if (typeof candidate === "object" && (candidate as { code?: string }).code === "23505") {
      return true;
    }
    candidate = (candidate as { cause?: unknown }).cause;
  }
  return false;
}

/**
 * **THE APPEND-ONLY COMPUTATION STAMP (D-03)** — one INSERT, the row in
 * its final state at birth (never an UPDATE, never a DELETE — the 0269
 * grants floor); a re-computation for the same (contract, as-of) is a
 * FRESH row (the register is the history; the reads take the latest
 * stamp per (contract, as-of) deterministically — idempotent on the
 * read side, append-only on the write side). A concurrent run's code
 * collision is the TYPED code conflict (never a raw 23505, never a
 * silently dropped stamp — the retry re-anchors the ordinal base).
 */
export async function insertBalanceStamp(input: {
  code: string;
  contractId: string;
  obligationScheduleId: string | null;
  balanceKind: string;
  asOf: string;
  periodKey: string;
  recognizedAmount: string;
  billedAmount: string;
  balanceAmount: string;
  currencyCode: string;
  computation: Record<string, unknown>;
  actorId: string | null;
}): Promise<ContractBalanceRow> {
  const id = generateUuidV7();
  try {
    const rows = await tenantTx().execute(sql`
    INSERT INTO contract_balances (id, tenant_id, created_by, code, contract_id,
      obligation_schedule_id, balance_kind, as_of, period_key, recognized_amount,
      billed_amount, balance_amount, currency_code, computation)
    VALUES (${id}, erp.current_tenant_id(), ${input.actorId}, ${input.code}, ${input.contractId},
      ${input.obligationScheduleId}, ${input.balanceKind}, ${input.asOf}, ${input.periodKey},
      ${input.recognizedAmount}, ${input.billedAmount}, ${input.balanceAmount},
      ${input.currencyCode}, ${JSON.stringify(input.computation)}::jsonb)
    RETURNING ${BALANCE_COLUMNS}
  `);
    return (rows.rows as unknown as ContractBalanceRow[])[0]!;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ContractBalanceCodeConflictError(input.code);
    }
    throw error;
  }
}

/** One register board row — the stamp + the contract's own display
 * brief (the join is a read, never a second register). */
export interface ContractBalanceBoardRow extends ContractBalanceRow {
  contractNo: string | null;
  contractTitle: string;
}

const BOARD_COLUMNS = sql`cb.id, cb.created_at::text AS "createdAt", cb.code,
  cb.contract_id AS "contractId", cb.obligation_schedule_id AS "obligationScheduleId",
  cb.balance_kind AS "balanceKind", cb.as_of::text AS "asOf", cb.period_key AS "periodKey",
  cb.recognized_amount::text AS "recognizedAmount", cb.billed_amount::text AS "billedAmount",
  cb.balance_amount::text AS "balanceAmount", cb.currency_code AS "currencyCode",
  cb.computed_at::text AS "computedAt", cb.computation,
  c.contract_no AS "contractNo", c.title AS "contractTitle"`;

/**
 * **THE BALANCE REGISTER BOARD** — the LATEST stamp per contract: at the
 * requested as-of (the historical position — the register's own
 * history), else the latest as-of computed (the current position). The
 * DISTINCT ON walks (contract, as_of DESC, computed_at DESC, id DESC) —
 * the read is idempotent per (contract, as-of): the latest stamp
 * deterministically wins, the re-computation history stays auditable
 * behind it (the history read below).
 */
export async function listBalanceBoard(filter: {
  asOf?: string;
  contractId?: string;
  balanceKind?: string;
  limit: number;
}): Promise<ContractBalanceBoardRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT DISTINCT ON (cb.contract_id) ${BOARD_COLUMNS}
    FROM contract_balances cb
    JOIN service_contracts c ON c.id = cb.contract_id
    WHERE (${filter.asOf ?? null}::date IS NULL OR cb.as_of = ${filter.asOf ?? null})
      AND (${filter.contractId ?? null}::uuid IS NULL OR cb.contract_id = ${filter.contractId ?? null})
      AND (${filter.balanceKind ?? null}::varchar IS NULL OR cb.balance_kind = ${filter.balanceKind ?? null})
    ORDER BY cb.contract_id, cb.as_of DESC, cb.computed_at DESC, cb.id DESC
    LIMIT ${filter.limit}
  `);
  return rows.rows as unknown as ContractBalanceBoardRow[];
}

/** **THE DERIVATION HISTORY WALK** — one contract's stamps, as_of and
 * computed_at ordered (the register's own audit probe — the balance
 * walk the register IS; the migration's own 0269 fold-probe comment). */
export async function listContractBalanceHistory(
  contractId: string,
): Promise<ContractBalanceRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT id, created_at::text AS "createdAt", code, contract_id AS "contractId",
      obligation_schedule_id AS "obligationScheduleId", balance_kind AS "balanceKind",
      as_of::text AS "asOf", period_key AS "periodKey", recognized_amount::text AS "recognizedAmount",
      billed_amount::text AS "billedAmount", balance_amount::text AS "balanceAmount",
      currency_code AS "currencyCode", computed_at::text AS "computedAt", computation
    FROM contract_balances
    WHERE contract_id = ${contractId}
    ORDER BY as_of, computed_at, id
  `);
  return rows.rows as unknown as ContractBalanceRow[];
}
