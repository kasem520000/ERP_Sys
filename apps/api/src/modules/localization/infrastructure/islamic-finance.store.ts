/**
 * PHASE-063 (W-238 — T-08, D-06): THE ISLAMIC FINANCE STORE — the ONLY
 * reader/writer of the 0230 registers (islamic_finance_products +
 * islamic_finance_contracts + islamic_finance_installments), plus the
 * sanctioned read-only probes the validation floor needs (the accounts
 * + partners registers — the inventory store's findItemForInventory
 * precedent, §6 cross-module read pattern). Every statement runs in the
 * caller's ambient tenant UoW; the RLS tenant policy is the isolation
 * floor. THE FINANCIAL-RECORD LAW: a contract is CANCELLED, never
 * deleted (the 0230 grants carry NO app-role DELETE on the pair —
 * the reversals-only spirit); the products register is the live-config
 * management plane (full CRUD).
 */
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import type {
  IslamicFinanceContractStatus,
  IslamicFinanceInstallmentStatus,
  IslamicFinanceProductStatus,
  IslamicFinanceStructure,
} from "../domain/islamic-finance";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("localization islamic finance access requires an ambient tenant scope");
  }
  return context.tx;
}

/** One product-template row (the register's own projection). */
export interface IslamicFinanceProductRow {
  id: string;
  code: string;
  name: string;
  nameAr: string | null;
  structure: IslamicFinanceStructure;
  costAccountId: string;
  markupReceivableAccountId: string;
  profitAccountId: string;
  status: IslamicFinanceProductStatus;
  note: string | null;
  noteAr: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** One contract row (the customer financing register's projection). */
export interface IslamicFinanceContractRow {
  id: string;
  contractNo: string;
  customerId: string;
  customerName: string;
  customerNameAr: string | null;
  productId: string;
  productCode: string;
  productStructure: IslamicFinanceStructure;
  costAmount: string;
  markupAmount: string;
  installmentCount: number;
  startDate: string;
  status: IslamicFinanceContractStatus;
  createdBy: string | null;
  postedBy: string | null;
  postedAt: string | null;
  note: string | null;
  noteAr: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** One installment row (the deferred schedule's projection). */
export interface IslamicFinanceInstallmentRow {
  id: string;
  contractId: string;
  seqNo: number;
  dueDate: string;
  totalAmount: string;
  costAmount: string;
  markupAmount: string;
  status: IslamicFinanceInstallmentStatus;
  paidOn: string | null;
  note: string | null;
  noteAr: string | null;
  version: number;
}

interface ProductRecord {
  id: string;
  code: string;
  name: string;
  name_ar: string | null;
  structure: string;
  cost_account_id: string;
  markup_receivable_account_id: string;
  profit_account_id: string;
  status: string;
  note: string | null;
  note_ar: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

interface ContractRecord {
  id: string;
  contract_no: string;
  customer_id: string;
  customer_name: string;
  customer_name_ar: string | null;
  product_id: string;
  product_code: string;
  product_structure: string;
  cost_amount: string;
  markup_amount: string;
  installment_count: string;
  start_date: string;
  status: string;
  created_by: string | null;
  posted_by: string | null;
  posted_at: string | null;
  note: string | null;
  note_ar: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

const PRODUCT_COLUMNS = sql`p.id, p.code, p.name, p.name_ar AS name_ar, p.structure,
  p.cost_account_id AS cost_account_id, p.markup_receivable_account_id AS markup_receivable_account_id,
  p.profit_account_id AS profit_account_id, p.status, p.note, p.note_ar, p.version,
  p.created_at::text AS created_at, p.updated_at::text AS updated_at`;

function toProductRow(record: ProductRecord): IslamicFinanceProductRow {
  return {
    id: record.id,
    code: record.code,
    name: record.name,
    nameAr: record.name_ar,
    structure: record.structure as IslamicFinanceStructure,
    costAccountId: record.cost_account_id,
    markupReceivableAccountId: record.markup_receivable_account_id,
    profitAccountId: record.profit_account_id,
    status: record.status as IslamicFinanceProductStatus,
    note: record.note,
    noteAr: record.note_ar,
    version: record.version,
    createdAt: record.created_at,
    updatedAt: record.updated_at,
  };
}

const CONTRACT_COLUMNS = sql`c.id, c.contract_no, c.customer_id, pt.name AS customer_name,
  pt.name_ar AS customer_name_ar, c.product_id, pr.code AS product_code,
  pr.structure AS product_structure, c.cost_amount::text AS cost_amount,
  c.markup_amount::text AS markup_amount, c.installment_count::text AS installment_count,
  c.start_date::text AS start_date, c.status, c.created_by, c.posted_by,
  c.posted_at::text AS posted_at, c.note, c.note_ar, c.version,
  c.created_at::text AS created_at, c.updated_at::text AS updated_at`;

function toContractRow(record: ContractRecord): IslamicFinanceContractRow {
  return {
    id: record.id,
    contractNo: record.contract_no,
    customerId: record.customer_id,
    customerName: record.customer_name,
    customerNameAr: record.customer_name_ar,
    productId: record.product_id,
    productCode: record.product_code,
    productStructure: record.product_structure as IslamicFinanceStructure,
    costAmount: record.cost_amount,
    markupAmount: record.markup_amount,
    installmentCount: Number.parseInt(record.installment_count, 10),
    startDate: record.start_date,
    status: record.status as IslamicFinanceContractStatus,
    createdBy: record.created_by,
    postedBy: record.posted_by,
    postedAt: record.posted_at,
    note: record.note,
    noteAr: record.note_ar,
    version: record.version,
    createdAt: record.created_at,
    updatedAt: record.updated_at,
  };
}

// -- the products register (the live-config management plane) ----------------

export async function insertProduct(input: {
  code: string;
  name: string;
  nameAr: string | null;
  structure: string;
  costAccountId: string;
  markupReceivableAccountId: string;
  profitAccountId: string;
  note: string | null;
  noteAr: string | null;
}): Promise<IslamicFinanceProductRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO islamic_finance_products (id, tenant_id, code, name, name_ar, structure,
      cost_account_id, markup_receivable_account_id, profit_account_id, status, note, note_ar)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.code}, ${input.name},
            ${input.nameAr}, ${input.structure}, ${input.costAccountId},
            ${input.markupReceivableAccountId}, ${input.profitAccountId}, 'active',
            ${input.note}, ${input.noteAr})
    RETURNING id, code, name, name_ar AS name_ar, structure,
      cost_account_id AS cost_account_id,
      markup_receivable_account_id AS markup_receivable_account_id,
      profit_account_id AS profit_account_id, status, note, note_ar, version,
      created_at::text AS created_at, updated_at::text AS updated_at
  `);
  return toProductRow((rows.rows as unknown as ProductRecord[])[0]!);
}

export async function findProductById(id: string): Promise<IslamicFinanceProductRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PRODUCT_COLUMNS} FROM islamic_finance_products p WHERE p.id = ${id} LIMIT 1
  `);
  const record = (rows.rows as unknown as ProductRecord[])[0];
  return record === undefined ? undefined : toProductRow(record);
}

export async function findProductByCode(code: string): Promise<IslamicFinanceProductRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PRODUCT_COLUMNS} FROM islamic_finance_products p WHERE p.code = ${code} LIMIT 1
  `);
  const record = (rows.rows as unknown as ProductRecord[])[0];
  return record === undefined ? undefined : toProductRow(record);
}

export async function listProducts(filter: {
  structure?: string;
  status?: string;
}): Promise<IslamicFinanceProductRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${PRODUCT_COLUMNS} FROM islamic_finance_products p
    WHERE (${filter.structure ?? null}::text IS NULL OR p.structure = ${filter.structure ?? null})
      AND (${filter.status ?? null}::text IS NULL OR p.status = ${filter.status ?? null})
    ORDER BY p.code
  `);
  return (rows.rows as unknown as ProductRecord[]).map(toProductRow);
}

export async function updateProduct(
  id: string,
  patch: {
    name?: string;
    nameAr?: string | null;
    note?: string | null;
    noteAr?: string | null;
  },
): Promise<IslamicFinanceProductRow | undefined> {
  const updated = await tenantTx().execute(sql`
    UPDATE islamic_finance_products SET
      name = COALESCE(${patch.name ?? null}, name),
      name_ar = CASE WHEN ${patch.nameAr === undefined} THEN name_ar ELSE ${patch.nameAr ?? null} END,
      note = CASE WHEN ${patch.note === undefined} THEN note ELSE ${patch.note ?? null} END,
      note_ar = CASE WHEN ${patch.noteAr === undefined} THEN note_ar ELSE ${patch.noteAr ?? null} END,
      updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'active'
    RETURNING id
  `);
  if (updated.rows.length === 0) {
    return findProductById(id);
  }
  return findProductById(id);
}

/** active → retired (the CAS move — a retired template never authors
 * new contracts; its history stays readable). */
export async function retireProduct(id: string): Promise<IslamicFinanceProductRow | undefined> {
  const updated = await tenantTx().execute(sql`
    UPDATE islamic_finance_products SET status = 'retired', updated_at = now(),
      version = version + 1
    WHERE id = ${id} AND status = 'active'
    RETURNING id
  `);
  if (updated.rows.length === 0) {
    return findProductById(id);
  }
  return findProductById(id);
}

// -- the contracts register (the FINANCIAL pair — cancelled, never deleted) --

export async function insertContract(input: {
  contractNo: string;
  customerId: string;
  productId: string;
  costAmount: string;
  markupAmount: string;
  installmentCount: number;
  startDate: string;
  createdBy: string | null;
  note: string | null;
  noteAr: string | null;
  installments: readonly {
    seqNo: number;
    dueDate: string;
    totalAmount: string;
    costAmount: string;
    markupAmount: string;
  }[];
}): Promise<IslamicFinanceContractRow> {
  const id = generateUuidV7();
  await tenantTx().execute(sql`
    INSERT INTO islamic_finance_contracts (id, tenant_id, contract_no, customer_id,
      product_id, cost_amount, markup_amount, installment_count, start_date, status,
      created_by, note, note_ar)
    VALUES (${id}, erp.current_tenant_id(), ${input.contractNo}, ${input.customerId},
            ${input.productId}, ${input.costAmount}, ${input.markupAmount},
            ${input.installmentCount}, ${input.startDate}, 'draft', ${input.createdBy},
            ${input.note}, ${input.noteAr})
  `);
  for (const installment of input.installments) {
    await tenantTx().execute(sql`
      INSERT INTO islamic_finance_installments (id, tenant_id, contract_id, seq_no,
        due_date, total_amount, cost_amount, markup_amount, status)
      VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${id}, ${installment.seqNo},
              ${installment.dueDate}, ${installment.totalAmount}, ${installment.costAmount},
              ${installment.markupAmount}, 'scheduled')
    `);
  }
  const contract = await findContractById(id);
  if (contract === undefined) {
    throw new Error("islamic finance contract insert lost its own row");
  }
  return contract;
}

export async function findContractById(id: string): Promise<IslamicFinanceContractRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CONTRACT_COLUMNS}
    FROM islamic_finance_contracts c
    JOIN partners pt ON pt.id = c.customer_id AND pt.tenant_id = c.tenant_id
    JOIN islamic_finance_products pr ON pr.id = c.product_id AND pr.tenant_id = c.tenant_id
    WHERE c.id = ${id} LIMIT 1
  `);
  const record = (rows.rows as unknown as ContractRecord[])[0];
  return record === undefined ? undefined : toContractRow(record);
}

export async function findContractByNo(
  contractNo: string,
): Promise<IslamicFinanceContractRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CONTRACT_COLUMNS}
    FROM islamic_finance_contracts c
    JOIN partners pt ON pt.id = c.customer_id AND pt.tenant_id = c.tenant_id
    JOIN islamic_finance_products pr ON pr.id = c.product_id AND pr.tenant_id = c.tenant_id
    WHERE c.contract_no = ${contractNo} LIMIT 1
  `);
  const record = (rows.rows as unknown as ContractRecord[])[0];
  return record === undefined ? undefined : toContractRow(record);
}

export async function listContracts(filter: {
  status?: string;
  customerId?: string;
}): Promise<IslamicFinanceContractRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CONTRACT_COLUMNS}
    FROM islamic_finance_contracts c
    JOIN partners pt ON pt.id = c.customer_id AND pt.tenant_id = c.tenant_id
    JOIN islamic_finance_products pr ON pr.id = c.product_id AND pr.tenant_id = c.tenant_id
    WHERE (${filter.status ?? null}::text IS NULL OR c.status = ${filter.status ?? null})
      AND (${filter.customerId ?? null}::uuid IS NULL OR c.customer_id = ${filter.customerId ?? null})
    ORDER BY c.start_date DESC, c.contract_no
  `);
  return (rows.rows as unknown as ContractRecord[]).map(toContractRow);
}

/**
 * THE POSTING ACT'S CAS FLIP: draft → active with the SoD stamps
 * (posted_by + posted_at — the 0230 posted-pair CHECK's own shape).
 * Returns the row when the flip landed; undefined when the CAS found
 * nothing to flip (the caller re-reads: an already-active contract is
 * the converged replay — the engine's INV-013 idempotence returns the
 * same journal — while a cancelled/completed one is the typed state
 * refusal).
 */
export async function markContractPosted(
  id: string,
  postedBy: string,
): Promise<IslamicFinanceContractRow | undefined> {
  const updated = await tenantTx().execute(sql`
    UPDATE islamic_finance_contracts SET status = 'active', posted_by = ${postedBy},
      posted_at = now(), updated_at = now(), version = version + 1
    WHERE id = ${id} AND status = 'draft'
    RETURNING id
  `);
  if (updated.rows.length === 0) {
    return undefined;
  }
  return findContractById(id);
}

/** The draft abort (cancelled — a contract is NEVER deleted; the
 * installments cancel with it). */
export async function markContractCancelled(
  id: string,
): Promise<IslamicFinanceContractRow | undefined> {
  const updated = await tenantTx().execute(sql`
    UPDATE islamic_finance_contracts SET status = 'cancelled', updated_at = now(),
      version = version + 1
    WHERE id = ${id} AND status = 'draft'
    RETURNING id
  `);
  if (updated.rows.length === 0) {
    return undefined;
  }
  await tenantTx().execute(sql`
    UPDATE islamic_finance_installments SET status = 'cancelled', updated_at = now(),
      version = version + 1
    WHERE contract_id = ${id} AND status = 'scheduled'
  `);
  return findContractById(id);
}

/** active → completed (the CAS flip when the LAST installment settles). */
export async function markContractCompleted(
  id: string,
): Promise<IslamicFinanceContractRow | undefined> {
  const updated = await tenantTx().execute(sql`
    UPDATE islamic_finance_contracts SET status = 'completed', updated_at = now(),
      version = version + 1
    WHERE id = ${id} AND status = 'active'
    RETURNING id
  `);
  if (updated.rows.length === 0) {
    return undefined;
  }
  return findContractById(id);
}

// -- the installments register (the deferred schedule) -----------------------

export async function listInstallments(
  contractId: string,
): Promise<IslamicFinanceInstallmentRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT i.id, i.contract_id AS "contractId", i.seq_no AS "seqNo",
      i.due_date::text AS "dueDate", i.total_amount::text AS "totalAmount",
      i.cost_amount::text AS "costAmount", i.markup_amount::text AS "markupAmount",
      i.status, i.paid_on::text AS "paidOn", i.note, i.note_ar AS "noteAr", i.version
    FROM islamic_finance_installments i
    WHERE i.contract_id = ${contractId}
    ORDER BY i.seq_no
  `);
  return rows.rows as unknown as IslamicFinanceInstallmentRow[];
}

export async function findInstallment(
  contractId: string,
  seqNo: number,
): Promise<IslamicFinanceInstallmentRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT i.id, i.contract_id AS "contractId", i.seq_no AS "seqNo",
      i.due_date::text AS "dueDate", i.total_amount::text AS "totalAmount",
      i.cost_amount::text AS "costAmount", i.markup_amount::text AS "markupAmount",
      i.status, i.paid_on::text AS "paidOn", i.note, i.note_ar AS "noteAr", i.version
    FROM islamic_finance_installments i
    WHERE i.contract_id = ${contractId} AND i.seq_no = ${seqNo}
    LIMIT 1
  `);
  return (rows.rows as unknown as IslamicFinanceInstallmentRow[])[0];
}

/**
 * THE SETTLE ACT's CAS flip: scheduled/due → paid with paid_on (the
 * 0230 paid-pair CHECK's own shape). Returns the flipped row; the
 * caller converges on an already-paid re-run (the register flip is
 * the idempotence stamp — the W-197 shape) and refuses typed on a
 * cancelled/waived installment.
 */
export async function markInstallmentPaid(
  contractId: string,
  seqNo: number,
  paidOn: string,
): Promise<IslamicFinanceInstallmentRow | undefined> {
  const updated = await tenantTx().execute(sql`
    UPDATE islamic_finance_installments SET status = 'paid', paid_on = ${paidOn}::date,
      updated_at = now(), version = version + 1
    WHERE contract_id = ${contractId} AND seq_no = ${seqNo}
      AND status IN ('scheduled', 'due')
    RETURNING id
  `);
  if (updated.rows.length === 0) {
    return undefined;
  }
  return findInstallment(contractId, seqNo);
}

/** The count of unsettled installments (the completion flip's own
 * probe: the LAST settle flips the contract active → completed). */
export async function countUnsettledInstallments(contractId: string): Promise<number> {
  const rows = await tenantTx().execute<{ n: string }>(sql`
    SELECT count(*)::text AS n FROM islamic_finance_installments
    WHERE contract_id = ${contractId} AND status IN ('scheduled', 'due')
  `);
  return Number.parseInt((rows.rows as unknown as { n: string }[])[0]!.n, 10);
}

// -- the sanctioned read-only probes (the validation floor's own reads) ------

/** The accounts probe (the product's three designated refs — the
 * pairwise-distinct floor rides the service; the existence + ACTIVE
 * + postable checks ride this read; the engine re-validates at the
 * post — the belt-and-braces of every explicit-account line). */
export async function findAccountsForIslamicFinance(
  ids: readonly string[],
): Promise<
  { id: string; code: string; name: string; status: string; isPostable: boolean }[]
> {
  if (ids.length === 0) {
    return [];
  }
  const rows = await tenantTx().execute(sql`
    SELECT id, code, name, status, is_postable AS "isPostable" FROM accounts
    WHERE id IN (${sql.join(
      ids.map((id) => sql`${id}`),
      sql`, `,
    )})
  `);
  return rows.rows as unknown as {
    id: string;
    code: string;
    name: string;
    status: string;
    isPostable: boolean;
  }[];
}

/** The customer probe (the contract's partner floor — the partners
 * module owns writes; this reads id/name only). */
export async function findPartnerForIslamicFinance(
  id: string,
): Promise<{ id: string; name: string; nameAr: string | null; status: string } | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT id, name, name_ar AS "nameAr", status FROM partners WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as {
    id: string;
    name: string;
    nameAr: string | null;
    status: string;
  }[])[0];
}
