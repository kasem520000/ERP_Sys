import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-053 (W-60 — T-07/T-08, D-12): the vault registers' own store —
 * the 0137 registers' CRUD + the multi-currency box balances read,
 * bound to the ambient tenant transaction. THE LEDGER-FACE LAW (never
 * a parallel ledger): a vault transaction's ledger face rides
 * cash_movements — the insert below lands the account's movement row
 * with source_type 'vault_transaction' (the 0144 widening's own
 * member) in the SAME ambient transaction, so the register and the
 * account's INV-019 balance never diverge. The status/direction/
 * magnitude/source-side floors are the migration's own — the service
 * layer surfaces them typed BEFORE the SQL.
 */

function tenantTx() {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("vaults access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface VaultRow {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  location: string | null;
  custodianEmployeeId: string | null;
  status: string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

const VAULT_COLUMNS = sql`id, code, name, name_ar AS "nameAr", location,
  custodian_employee_id AS "custodianEmployeeId", status, note,
  created_at AS "createdAt", updated_at AS "updatedAt"`;

export async function listVaults(filter: { status?: string }): Promise<VaultRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${VAULT_COLUMNS} FROM vault_registers
    WHERE (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null})
    ORDER BY code
  `);
  return rows.rows as unknown as VaultRow[];
}

export async function findVaultById(id: string): Promise<VaultRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${VAULT_COLUMNS} FROM vault_registers WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as VaultRow[])[0];
}

export async function insertVault(input: {
  code: string;
  name: string;
  nameAr: string;
  location: string | null;
  custodianEmployeeId: string | null;
  note: string | null;
  createdBy: string | null;
}): Promise<VaultRow> {
  const id = generateUuidV7();
  const rows = await tenantTx().execute(sql`
    INSERT INTO vault_registers (id, tenant_id, code, name, name_ar, location,
                                custodian_employee_id, status, note, created_by, updated_by)
    VALUES (${id}, erp.current_tenant_id(), ${input.code}, ${input.name}, ${input.nameAr},
            ${input.location}, ${input.custodianEmployeeId}, 'ACTIVE', ${input.note},
            ${input.createdBy}, ${input.createdBy})
    RETURNING ${VAULT_COLUMNS}
  `);
  return (rows.rows as unknown as VaultRow[])[0]!;
}

export async function closeVault(input: {
  id: string;
  note: string | null;
  actorId: string | null;
}): Promise<VaultRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE vault_registers SET
      status = 'CLOSED', note = COALESCE(${input.note}, note),
      version = version + 1, updated_at = now(), updated_by = ${input.actorId}
    WHERE id = ${input.id} AND status = 'ACTIVE'
    RETURNING ${VAULT_COLUMNS}
  `);
  return (rows.rows as unknown as VaultRow[])[0];
}

// -- the vault transactions (the multi-currency boxes' movements) ------

export interface VaultTransactionRow {
  id: string;
  vaultId: string;
  direction: "IN" | "OUT";
  amount: string;
  currencyCode: string;
  exchangeRate: string;
  baseAmount: string;
  valueDate: string;
  sourceType: string;
  sourceId: string;
  cashAccountId: string | null;
  memo: string | null;
  memoAr: string | null;
  createdAt: string;
}

const VAULT_TX_COLUMNS = sql`id, vault_id AS "vaultId", direction, amount::text AS amount,
  currency_code AS "currencyCode", exchange_rate::text AS "exchangeRate",
  base_amount::text AS "baseAmount", value_date AS "valueDate",
  source_type AS "sourceType", source_id AS "sourceId",
  memo, memo_ar AS "memoAr", created_at AS "createdAt"`;

export async function insertVaultTransaction(input: {
  /** The caller-supplied id — the SELF-SOURCED law: the vault
   * transaction's own id IS its source pair's source_id (the direct
   * class), so the ledger face (the cash_movements row) joins on it. */
  id: string;
  vaultId: string;
  direction: "IN" | "OUT";
  amount: string;
  currencyCode: string;
  exchangeRate: string;
  baseAmount: string;
  valueDate: string;
  sourceType: string;
  sourceId: string;
  memo: string | null;
  memoAr: string | null;
  createdBy: string | null;
}): Promise<VaultTransactionRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO vault_transactions (id, tenant_id, vault_id, direction, amount, currency_code,
                                    exchange_rate, base_amount, value_date, source_type,
                                    source_id, memo, memo_ar, created_by)
    VALUES (${input.id}, erp.current_tenant_id(), ${input.vaultId}, ${input.direction}, ${input.amount},
            ${input.currencyCode}, ${input.exchangeRate}, ${input.baseAmount}, ${input.valueDate},
            ${input.sourceType}, ${input.sourceId}, ${input.memo}, ${input.memoAr}, ${input.createdBy})
    RETURNING ${VAULT_TX_COLUMNS}
  `);
  return (rows.rows as unknown as VaultTransactionRow[])[0]!;
}

export async function listVaultTransactions(filter: {
  vaultId: string;
  fromDate?: string;
  toDate?: string;
  direction?: string;
  limit: number;
}): Promise<VaultTransactionRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${VAULT_TX_COLUMNS} FROM vault_transactions
    WHERE vault_id = ${filter.vaultId}
      AND (${filter.fromDate ?? null}::date IS NULL OR value_date >= ${filter.fromDate ?? null})
      AND (${filter.toDate ?? null}::date IS NULL OR value_date <= ${filter.toDate ?? null})
      AND (${filter.direction ?? null}::text IS NULL OR direction = ${filter.direction ?? null})
    ORDER BY value_date DESC, created_at DESC
    LIMIT ${filter.limit}
  `);
  return rows.rows as unknown as VaultTransactionRow[];
}

/**
 * THE MULTI-CURRENCY BOX BALANCES (T-08's own read — the register's
 * face, never a stored counter): per vault per currency, Σ IN − Σ OUT
 * at the 4-dp decimal discipline (the numeric(19,4) column's own
 * exactness; ADR-0009), with the carried base total per currency.
 */
export interface VaultBalanceRow {
  currencyCode: string;
  amount: string;
  baseAmount: string;
  movementCount: number;
}

export async function vaultBalances(vaultId: string): Promise<VaultBalanceRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT currency_code AS "currencyCode",
           SUM(CASE WHEN direction = 'IN' THEN amount ELSE -amount END)::text AS amount,
           SUM(CASE WHEN direction = 'IN' THEN base_amount ELSE -base_amount END)::text AS "baseAmount",
           COUNT(*)::int AS "movementCount"
    FROM vault_transactions
    WHERE vault_id = ${vaultId}
    GROUP BY currency_code
    ORDER BY currency_code
  `);
  return rows.rows as unknown as VaultBalanceRow[];
}

/**
 * The vault's ledger-face join: the cash_movements rows whose source is
 * this vault transaction (source_type 'vault_transaction' — the 0144
 * widening's member). The read proves the movement landed (the spec's
 * tie arm) — the balance itself is INV-019's own Σ, never recomputed
 * here.
 */
export async function vaultLedgerFaceMovements(vaultTransactionId: string): Promise<
  { id: string; cashAccountId: string; direction: string; baseAmount: string }[]
> {
  const rows = await tenantTx().execute(sql`
    SELECT id, cash_account_id AS "cashAccountId", direction, base_amount::text AS "baseAmount"
    FROM cash_movements
    WHERE source_type = 'vault_transaction' AND source_id = ${vaultTransactionId}
  `);
  return rows.rows as unknown as { id: string; cashAccountId: string; direction: string; baseAmount: string }[];
}
