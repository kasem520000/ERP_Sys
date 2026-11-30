import { sql } from "drizzle-orm";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import type { TenantDb } from "../../../infra/db/client";

/**
 * PHASE-053 (W-58 — item 17/R-02/D-14, the ruling (د)) — THE DUAL-BOOK
 * STORE: the `accounting_books` register's own reads (the statement
 * surfaces' book picker) + THE BOOK-RECONCILIATION REPORT's read face
 * (the ZAKAT-tagged reconciling entries' per-account deltas — every
 * difference line between the two bases).
 *
 * THE REGISTER LAW: exactly TWO books per tenant (IFRS the default +
 * ZAKAT the alternate — the 0141 §1 rows; the future tenants' rows land
 * with the provisioning hook's own materialization); the ZAKAT rows are
 * tenant-authored reconciling adjusting journals ONLY — this store has
 * NO write path into journal_entries (the engine exclusively owns the
 * journals — ADR-0007).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("dual-book register access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface AccountingBookRow {
  id: string;
  code: "IFRS" | "ZAKAT";
  name: string;
  nameAr: string;
  isDefault: boolean;
  status: string;
  note: string | null;
}

export async function listBooks(): Promise<AccountingBookRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT id, code, name, name_ar AS "nameAr", is_default AS "isDefault",
           status, note
    FROM accounting_books
    ORDER BY (code = 'IFRS') DESC, code
  `);
  return rows.rows as unknown as AccountingBookRow[];
}

/** The reconciliation report's read face: the ZAKAT-tagged entries'
 * lines (the reconciling adjustments — the difference lines between
 * the two bases), windowed by the entry date + the asOf cutoff. */
export interface BookDifferenceRow {
  entryId: string;
  entryNo: string;
  entryDate: string;
  description: string | null;
  descriptionAr: string | null;
  sourceType: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  accountNameAr: string;
  direction: "DEBIT" | "CREDIT";
  baseAmount: string;
  /** The account's running signed delta across the window (the
   * difference line's aggregate face). */
  accountDelta: string;
}

export async function listZakatDifferences(input: {
  fromDate: string;
  toDate: string;
  asOf: string | null;
}): Promise<BookDifferenceRow[]> {
  const rows = await tenantTx().execute(sql`
    WITH deltas AS (
      SELECT l.account_id,
             SUM(CASE WHEN l.direction = 'DEBIT' THEN l.base_amount ELSE -l.base_amount END)
               AS account_delta
      FROM journal_lines l
      JOIN journal_entries e ON e.id = l.journal_entry_id
      WHERE e.book = 'ZAKAT'
        AND e.entry_date >= ${input.fromDate} AND e.entry_date <= ${input.toDate}
        AND (${input.asOf}::timestamptz IS NULL OR e.posted_at <= ${input.asOf}::timestamptz)
      GROUP BY l.account_id
      HAVING SUM(CASE WHEN l.direction = 'DEBIT' THEN l.base_amount ELSE -l.base_amount END) <> 0
    )
    SELECT e.id AS "entryId", e.entry_no AS "entryNo", e.entry_date::text AS "entryDate",
           e.description, e.description_ar AS "descriptionAr", e.source_type AS "sourceType",
           a.id AS "accountId", a.code AS "accountCode", a.name AS "accountName",
           a.name_ar AS "accountNameAr", l.direction, l.base_amount::text AS "baseAmount",
           d.account_delta::text AS "accountDelta"
    FROM journal_lines l
    JOIN journal_entries e ON e.id = l.journal_entry_id
    JOIN accounts a ON a.id = l.account_id
    JOIN deltas d ON d.account_id = l.account_id
    WHERE e.book = 'ZAKAT'
      AND e.entry_date >= ${input.fromDate} AND e.entry_date <= ${input.toDate}
      AND (${input.asOf}::timestamptz IS NULL OR e.posted_at <= ${input.asOf}::timestamptz)
    ORDER BY e.entry_date, e.entry_no, a.code, l.line_no
  `);
  return rows.rows as unknown as BookDifferenceRow[];
}
