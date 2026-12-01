import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import type { TenantDb } from "../../../infra/db/client";

/**
 * PHASE-053 (W-61 — T-11, D-13): the employee custody documents' own
 * store — the 0137 register's CRUD + the 0145 settlements ledger, bound
 * to the ambient tenant transaction. The ceiling law (settled ≤ issued),
 * the settlement floor (SETTLED = settled in full + the journal
 * present), and the kind vocabulary are the migration's own floors —
 * the service layer surfaces them typed BEFORE the SQL.
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("custody access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface CustodyRow {
  id: string;
  docNo: string;
  employeeId: string;
  custodyKind: string;
  issuedDate: string;
  currencyCode: string;
  exchangeRate: string;
  amount: string;
  settledAmount: string;
  status: string;
  journalEntryId: string | null;
  description: string | null;
  descriptionAr: string | null;
  createdAt: string;
  updatedAt: string;
}

const CUSTODY_COLUMNS = sql`id, doc_no AS "docNo", employee_id AS "employeeId",
  custody_kind AS "custodyKind", issued_date AS "issuedDate",
  currency_code AS "currencyCode", exchange_rate::text AS "exchangeRate",
  amount::text AS amount, settled_amount::text AS "settledAmount", status,
  journal_entry_id AS "journalEntryId", description, description_ar AS "descriptionAr",
  created_at AS "createdAt", updated_at AS "updatedAt"`;

export async function listCustodyDocuments(filter: {
  employeeId?: string;
  custodyKind?: string;
  status?: string;
}): Promise<CustodyRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CUSTODY_COLUMNS} FROM custody_documents
    WHERE (${filter.employeeId ?? null}::uuid IS NULL OR employee_id = ${filter.employeeId ?? null})
      AND (${filter.custodyKind ?? null}::text IS NULL OR custody_kind = ${filter.custodyKind ?? null})
      AND (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null})
    ORDER BY issued_date DESC, doc_no
    LIMIT 500
  `);
  return rows.rows as unknown as CustodyRow[];
}

export async function findCustodyById(id: string): Promise<CustodyRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CUSTODY_COLUMNS} FROM custody_documents WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as CustodyRow[])[0];
}

export async function insertCustodyDocument(input: {
  /** The pre-generated id — the issue journal's source docId (the uuid
   * column law on journal_entries.source_id — the id exists before the
   * row, the journal and the row share it in the one transaction). */
  id: string;
  docNo: string;
  employeeId: string;
  custodyKind: "CUSTODY" | "TRAVEL_ADVANCE";
  issuedDate: string;
  currencyCode: string;
  exchangeRate: string;
  amount: string;
  journalEntryId: string;
  description: string | null;
  descriptionAr: string | null;
  createdBy: string | null;
}): Promise<CustodyRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO custody_documents (id, tenant_id, doc_no, employee_id, custody_kind,
                                   issued_date, currency_code, exchange_rate, amount,
                                   settled_amount, status, journal_entry_id, description,
                                   description_ar, created_by, updated_by)
    VALUES (${input.id}, erp.current_tenant_id(), ${input.docNo}, ${input.employeeId},
            ${input.custodyKind}, ${input.issuedDate}, ${input.currencyCode}, ${input.exchangeRate},
            ${input.amount}, '0.0000', 'OPEN', ${input.journalEntryId}, ${input.description},
            ${input.descriptionAr}, ${input.createdBy}, ${input.createdBy})
    RETURNING ${CUSTODY_COLUMNS}
  `);
  return (rows.rows as unknown as CustodyRow[])[0]!;
}

export async function settleCustody(
  input: {
    id: string;
    settledAmount: string;
    status: "OPEN" | "SETTLED";
    actorId: string | null;
  },
): Promise<CustodyRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE custody_documents SET
      settled_amount = ${input.settledAmount},
      status = ${input.status},
      version = version + 1, updated_at = now(), updated_by = ${input.actorId}
    WHERE id = ${input.id}
    RETURNING ${CUSTODY_COLUMNS}
  `);
  return (rows.rows as unknown as CustodyRow[])[0];
}

export async function cancelCustody(
  input: { id: string; actorId: string | null },
): Promise<CustodyRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE custody_documents SET
      status = 'CANCELLED',
      version = version + 1, updated_at = now(), updated_by = ${input.actorId}
    WHERE id = ${input.id}
    RETURNING ${CUSTODY_COLUMNS}
  `);
  return (rows.rows as unknown as CustodyRow[])[0];
}

// -- the settlements ledger (the 0145 applications register) ----------------

export interface CustodySettlementRow {
  id: string;
  custodyId: string;
  sourceType: string;
  sourceId: string;
  appliedAmount: string;
  journalEntryId: string | null;
  appliedAt: string;
  appliedBy: string | null;
  note: string | null;
}

const SETTLEMENT_COLUMNS = sql`id, custody_id AS "custodyId", source_type AS "sourceType",
  source_id AS "sourceId", applied_amount::text AS "appliedAmount",
  journal_entry_id AS "journalEntryId", applied_at AS "appliedAt",
  applied_by AS "appliedBy", note`;

export async function listCustodySettlements(custodyId: string): Promise<CustodySettlementRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SETTLEMENT_COLUMNS} FROM custody_settlements
    WHERE custody_id = ${custodyId}
    ORDER BY applied_at, id
  `);
  return rows.rows as unknown as CustodySettlementRow[];
}

export async function findCustodySettlementBySource(input: {
  custodyId: string;
  sourceType: string;
  sourceId: string;
}): Promise<CustodySettlementRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SETTLEMENT_COLUMNS} FROM custody_settlements
    WHERE custody_id = ${input.custodyId}
      AND source_type = ${input.sourceType}
      AND source_id = ${input.sourceId}
    LIMIT 1
  `);
  return (rows.rows as unknown as CustodySettlementRow[])[0];
}

export async function insertCustodySettlement(input: {
  custodyId: string;
  sourceType: "expense" | "refund";
  sourceId: string;
  appliedAmount: string;
  journalEntryId: string;
  appliedBy: string | null;
  note: string | null;
}): Promise<CustodySettlementRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO custody_settlements (id, tenant_id, custody_id, source_type, source_id,
                                     applied_amount, journal_entry_id, applied_at, applied_by,
                                     note, created_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.custodyId}, ${input.sourceType},
            ${input.sourceId}, ${input.appliedAmount}, ${input.journalEntryId}, now(),
            ${input.appliedBy}, ${input.note}, ${input.appliedBy})
    RETURNING ${SETTLEMENT_COLUMNS}
  `);
  return (rows.rows as unknown as CustodySettlementRow[])[0]!;
}
