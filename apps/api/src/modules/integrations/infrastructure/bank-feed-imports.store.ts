/**
 * PHASE-056 (W-109 — T-14, D-13, dated 2026-12-06): the bank feed imports
 * store — the 0168 register's ONLY read/write face (Drizzle-parameterized
 * SQL, the ambient tenant UoW — the stores-before pattern).
 *
 * THE DEDUP LAW (the 0168's own UNIQUE (tenant, file_hash) — the existing
 * bank_statements law's own class): the SAME file re-fetched is INERT —
 * the stored import row returns as the idempotent replay, never a second
 * statement (no new engine: the lines land through the EXISTING
 * StatementImportService into the EXISTING bank_statements/
 * bank_statement_lines, the 053 surfaces unchanged).
 */
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("bank feed access requires an ambient tenant scope");
  }
  return context.tx;
}

export type BankFeedImportStatus = "FETCHING" | "IMPORTED" | "FAILED";

/** The bank_feed_imports row (migration 0168 — D-13's register). */
export interface BankFeedImportRow {
  readonly id: string;
  readonly importNo: string;
  readonly source: string;
  readonly cashAccountId: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly fileName: string;
  readonly fileHash: string;
  readonly format: string;
  readonly statementId: string | null;
  readonly lineCount: number;
  readonly status: BankFeedImportStatus;
  readonly errorDetail: string | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
  readonly createdAt: string;
}

const FEED_COLUMNS = sql`id, import_no AS "importNo", source,
  cash_account_id AS "cashAccountId", period_start AS "periodStart",
  period_end AS "periodEnd", file_name AS "fileName", file_hash AS "fileHash",
  format, statement_id AS "statementId", line_count AS "lineCount", status,
  error_detail AS "errorDetail", description, description_ar AS "descriptionAr",
  created_at AS "createdAt"`;

export interface InsertBankFeedInput {
  readonly importNo: string;
  readonly source: string;
  readonly cashAccountId: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly fileName: string;
  readonly fileHash: string;
  readonly format: string;
  readonly description: string | null;
  readonly descriptionAr: string | null;
  readonly createdBy: string | null;
}

export async function insertFeed(
  input: InsertBankFeedInput,
): Promise<BankFeedImportRow> {
  const id = generateUuidV7();
  const rows = await tenantTx().execute(sql`
    INSERT INTO bank_feed_imports
      (id, tenant_id, import_no, source, cash_account_id, period_start,
       period_end, file_name, file_hash, format, status, description,
       description_ar, created_by)
    VALUES (${id}, erp.current_tenant_id(), ${input.importNo}, ${input.source},
            ${input.cashAccountId}, ${input.periodStart}, ${input.periodEnd},
            ${input.fileName}, ${input.fileHash}, ${input.format}, 'FETCHING',
            ${input.description}, ${input.descriptionAr}, ${input.createdBy})
    RETURNING ${FEED_COLUMNS}`);
  return (rows.rows as unknown as BankFeedImportRow[])[0]!;
}

/** The dedup probe (the 0168 UNIQUE (tenant, file_hash) — the re-fetch floor). */
export async function findFeedByHash(fileHash: string): Promise<BankFeedImportRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${FEED_COLUMNS} FROM bank_feed_imports
    WHERE file_hash = ${fileHash} LIMIT 1`);
  return (rows.rows as unknown as BankFeedImportRow[])[0];
}

export async function findFeedById(id: string): Promise<BankFeedImportRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${FEED_COLUMNS} FROM bank_feed_imports WHERE id = ${id} LIMIT 1`);
  return (rows.rows as unknown as BankFeedImportRow[])[0];
}

export async function listFeeds(filter: {
  cashAccountId?: string;
  status?: string;
  limit: number;
}): Promise<readonly BankFeedImportRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${FEED_COLUMNS} FROM bank_feed_imports
    WHERE (${filter.cashAccountId ?? null}::uuid IS NULL OR cash_account_id = ${filter.cashAccountId ?? null}::uuid)
      AND (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null}::text)
    ORDER BY created_at DESC LIMIT ${filter.limit}`);
  return rows.rows as unknown as BankFeedImportRow[];
}

/** The IMPORTED transition (the created statement's own link + the line count). */
export async function markFeedImported(input: {
  readonly feedId: string;
  readonly statementId: string;
  readonly lineCount: number;
}): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE bank_feed_imports SET
      statement_id = ${input.statementId}, line_count = ${input.lineCount},
      status = 'IMPORTED', updated_at = now(), version = version + 1
    WHERE id = ${input.feedId}`);
}

/** The FAILED transition (the honest error detail — never a fabricated success). */
export async function markFeedFailed(feedId: string, errorDetail: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE bank_feed_imports SET
      status = 'FAILED', error_detail = ${errorDetail},
      updated_at = now(), version = version + 1
    WHERE id = ${feedId}`);
}
