import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import type { TenantDb } from "../../../infra/db/client";

/**
 * PHASE-053 (W-56 — T-07, A-09/D-08, G-69) — THE PARTNER NETTING STORE:
 * the netting register's own reads/writes over `partner_netting_documents`
 * + `partner_netting_applications` (the 0135 tables) + THE OPEN-ITEMS
 * READ over the partners module's `partner_subledger_entries` (the
 * established accounting-read precedent — journal.store's own
 * subledgerBalancesOnAccount class; the WRITE matrix untouched: the
 * subledger rows are written only through the posting transaction's
 * port, INV-009).
 *
 * THE REGISTER'S FIGURE LAW (the W-56 declared semantics): the
 * applications' `applied_amount` is the DOCUMENT-currency figure N;
 * `applied_base` is the portion's CARRIED base — the figure the control
 * line moves at POST (the X-axis: the subledger-tie-correct figure);
 * `exchange_rate` is the application's EFFECTIVE rate (applied_base ÷
 * N). The document-rate conversion + the realized FX difference are the
 * fold's own at-post computation (netting-math.ts —
 * convertAtDocumentRate: appliedBase = N × the document rate vs the
 * stored carried base, the difference the FX line absorbs).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("netting register access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface NettingDocumentRow {
  id: string;
  docNo: string;
  partnerId: string;
  entryDate: string;
  fiscalPeriodId: string;
  currencyCode: string;
  exchangeRate: string;
  status: string;
  arApplied: string;
  apApplied: string;
  journalEntryId: string | null;
  description: string | null;
  descriptionAr: string | null;
}

export interface NettingApplicationRow {
  id: string;
  nettingDocId: string;
  side: "AR" | "AP";
  sourceType: string;
  sourceId: string;
  appliedAmount: string;
  appliedBase: string;
  exchangeRate: string;
  pairKey: string;
}

const DOC_COLUMNS = sql`id, doc_no AS "docNo", partner_id AS "partnerId",
  entry_date AS "entryDate", fiscal_period_id AS "fiscalPeriodId",
  currency_code AS "currencyCode", exchange_rate AS "exchangeRate", status,
  ar_applied AS "arApplied", ap_applied AS "apApplied",
  journal_entry_id AS "journalEntryId", description, description_ar AS "descriptionAr"`;

const APP_COLUMNS = sql`id, netting_doc_id AS "nettingDocId", side,
  source_type AS "sourceType", source_id AS "sourceId",
  applied_amount AS "appliedAmount", applied_base AS "appliedBase",
  exchange_rate AS "exchangeRate", pair_key AS "pairKey"`;

export async function insertNettingDocument(input: {
  docNo: string;
  partnerId: string;
  entryDate: string;
  fiscalPeriodId: string;
  currencyCode: string;
  exchangeRate: string;
  arApplied: string;
  apApplied: string;
  description: string | null;
  descriptionAr: string | null;
  createdBy: string | null;
}): Promise<NettingDocumentRow> {
  const id = generateUuidV7();
  const rows = await tenantTx().execute(sql`
    INSERT INTO partner_netting_documents
      (id, tenant_id, doc_no, partner_id, entry_date, fiscal_period_id,
       currency_code, exchange_rate, status, ar_applied, ap_applied,
       description, description_ar, created_by)
    VALUES (${id}, erp.current_tenant_id(), ${input.docNo}, ${input.partnerId},
            ${input.entryDate}, ${input.fiscalPeriodId}, ${input.currencyCode},
            ${input.exchangeRate}, 'DRAFT', ${input.arApplied}, ${input.apApplied},
            ${input.description}, ${input.descriptionAr}, ${input.createdBy})
    RETURNING ${DOC_COLUMNS}
  `);
  return (rows.rows as unknown as NettingDocumentRow[])[0]!;
}

export async function findNettingById(id: string): Promise<NettingDocumentRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${DOC_COLUMNS} FROM partner_netting_documents WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as NettingDocumentRow[])[0];
}

export async function listNettingDocuments(
  filter: { partnerId?: string; status?: string } = {},
): Promise<NettingDocumentRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${DOC_COLUMNS} FROM partner_netting_documents
    WHERE (${filter.partnerId ?? null}::uuid IS NULL OR partner_id = ${filter.partnerId ?? null})
      AND (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null})
    ORDER BY entry_date DESC, doc_no DESC
  `);
  return rows.rows as unknown as NettingDocumentRow[];
}

export async function updateNettingStatus(
  id: string,
  status: string,
): Promise<NettingDocumentRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE partner_netting_documents SET status = ${status},
      version = version + 1, updated_at = now()
    WHERE id = ${id} AND status <> ${status}
    RETURNING ${DOC_COLUMNS}
  `);
  return (rows.rows as unknown as NettingDocumentRow[])[0];
}

/** THE POSTED FLOOR: the journal reference stamped with the terminal
 * transition (the 0135 CHECK demands it — journal_entry_id NOT NULL at
 * POSTED). */
export async function stampNettingPosted(input: {
  id: string;
  journalEntryId: string;
}): Promise<NettingDocumentRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE partner_netting_documents SET status = 'POSTED',
      journal_entry_id = ${input.journalEntryId},
      version = version + 1, updated_at = now()
    WHERE id = ${input.id} AND status = 'APPROVED'
    RETURNING ${DOC_COLUMNS}
  `);
  return (rows.rows as unknown as NettingDocumentRow[])[0];
}

export async function insertApplications(
  docId: string,
  applications: readonly {
    side: "AR" | "AP";
    sourceType: string;
    sourceId: string;
    appliedAmount: string;
    appliedBase: string;
    exchangeRate: string;
    pairKey: string;
  }[],
): Promise<void> {
  for (const application of applications) {
    await tenantTx().execute(sql`
      INSERT INTO partner_netting_applications
        (id, tenant_id, netting_doc_id, side, source_type, source_id,
         applied_amount, applied_base, exchange_rate, pair_key)
      VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${docId},
              ${application.side}, ${application.sourceType}, ${application.sourceId},
              ${application.appliedAmount}, ${application.appliedBase},
              ${application.exchangeRate}, ${application.pairKey})
    `);
  }
}

export async function listApplications(docId: string): Promise<NettingApplicationRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${APP_COLUMNS} FROM partner_netting_applications
    WHERE netting_doc_id = ${docId}
    ORDER BY side, source_type, source_id
  `);
  return rows.rows as unknown as NettingApplicationRow[];
}

// ---------------------------------------------------------------------------
// THE OPEN-ITEMS READ (the subledger's own grouping — never a parallel
// register; the journal_lines join identifies the control side, the
// journal.store subledgerBalancesOnAccount precedent's own class)
// ---------------------------------------------------------------------------

export interface OpenItemRow {
  sourceType: string;
  sourceId: string;
  currencyCode: string;
  /** AR or AP — the control account the item's lines hit. */
  side: "AR" | "AP";
  /** |Σ debit − Σ credit| in base — the item's carried open base. */
  carriedBase: string;
  /** |Σ amount| in the item currency — the item's open face. */
  openAmount: string;
  lastEntryDate: string;
  /** The prior netting applications' Σ applied_base against this item. */
  appliedBase: string;
}

export async function listOpenItems(input: {
  partnerId: string;
  arControlAccountId: string;
  apControlAccountId: string;
}): Promise<OpenItemRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT grouped.source_type AS "sourceType", grouped.source_id AS "sourceId",
           grouped.currency_code AS "currencyCode", grouped.side AS "side",
           grouped.carried_base::text AS "carriedBase", grouped.open_amount::text AS "openAmount",
           grouped.last_entry_date::text AS "lastEntryDate",
           COALESCE(applied.applied, 0)::text AS "appliedBase"
    FROM (
      SELECT s.source_type, s.source_id, s.currency_code,
             CASE WHEN l.account_id = ${input.arControlAccountId} THEN 'AR' ELSE 'AP' END AS side,
             ABS(SUM(CASE WHEN s.direction = 'DEBIT' THEN s.base_amount ELSE -s.base_amount END)) AS carried_base,
             ABS(SUM(CASE WHEN s.direction = 'DEBIT' THEN s.amount ELSE -s.amount END)) AS open_amount,
             MAX(s.entry_date) AS last_entry_date
      FROM partner_subledger_entries s
      JOIN journal_lines l ON l.id = s.journal_line_id
      WHERE s.partner_id = ${input.partnerId}
        AND s.source_id IS NOT NULL
        AND s.source_type <> 'partner_netting'
        AND (l.account_id = ${input.arControlAccountId} OR l.account_id = ${input.apControlAccountId})
      GROUP BY s.source_type, s.source_id, s.currency_code, side
      HAVING ABS(SUM(CASE WHEN s.direction = 'DEBIT' THEN s.base_amount ELSE -s.base_amount END)) > 0
    ) grouped
    LEFT JOIN (
      SELECT a.source_type, a.source_id, SUM(a.applied_base) AS applied
      FROM partner_netting_applications a
      JOIN partner_netting_documents d ON d.id = a.netting_doc_id
      WHERE d.status <> 'CANCELLED'
      GROUP BY a.source_type, a.source_id
    ) applied ON applied.source_type = grouped.source_type
             AND applied.source_id = grouped.source_id
    ORDER BY grouped.source_type, grouped.source_id
  `);
  return rows.rows as unknown as OpenItemRow[];
}

/** The partner's kind (the dual-role law's own read). */
export async function findPartnerKindById(
  partnerId: string,
): Promise<{ id: string; kind: string; status: string } | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT id, kind, status FROM partners WHERE id = ${partnerId} LIMIT 1
  `);
  return (rows.rows as unknown as { id: string; kind: string; status: string }[])[0];
}
