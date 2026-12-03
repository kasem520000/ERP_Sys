import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-054 (W-69 — T-04/T-06, X-06/X-07/INV-039, D-07): THE TAX
 * DECLARATION STORE — the ONLY writer of `tax_declarations` (0147) +
 * `excise_positions` + `stamp_duty_registers` (0148). Every statement
 * runs in the caller's ambient tenant UoW. INV-039's two floors: the
 * store-guard WHERE law (an update on a FILED/ARCHIVED row matches
 * nothing) + the service's typed DECLARATION_IMMUTABLE refusal (the
 * invariant test proves BOTH).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("tax declaration access requires an ambient tenant scope");
  }
  return context.tx;
}

export type DeclarationStatus = "DRAFT" | "PREPARED" | "VERIFIED" | "FILED" | "ARCHIVED";

export interface TaxDeclarationRow {
  readonly id: string;
  readonly declarationNo: string;
  readonly taxKind: "CIT" | "ZAKAT" | "WHT" | "EXCISE" | "STAMP";
  readonly jurisdiction: string;
  readonly fiscalPeriodId: string;
  readonly baseAmount: string;
  readonly adjustmentsAmount: string;
  readonly finalBaseAmount: string;
  readonly provisionRunId: string | null;
  readonly status: DeclarationStatus;
  readonly filedAt: string | null;
  readonly filedBy: string | null;
  readonly filingReference: string | null;
  readonly archivedAt: string | null;
  readonly archivedBy: string | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
}

const DECLARATION_COLUMNS = sql`id, declaration_no AS "declarationNo", tax_kind AS "taxKind",
  jurisdiction, fiscal_period_id AS "fiscalPeriodId",
  base_amount::text AS "baseAmount", adjustments_amount::text AS "adjustmentsAmount",
  final_base_amount::text AS "finalBaseAmount", provision_run_id AS "provisionRunId",
  status, filed_at AS "filedAt", filed_by AS "filedBy", filing_reference AS "filingReference",
  archived_at AS "archivedAt", archived_by AS "archivedBy", description, description_ar AS "descriptionAr"`;

export async function listDeclarations(filter?: {
  readonly taxKind?: string;
  readonly status?: string;
}): Promise<TaxDeclarationRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${DECLARATION_COLUMNS} FROM tax_declarations
    WHERE (${filter?.taxKind ?? null}::text IS NULL OR tax_kind = ${filter?.taxKind ?? null})
      AND (${filter?.status ?? null}::text IS NULL OR status = ${filter?.status ?? null})
    ORDER BY created_at, declaration_no
  `);
  return rows.rows as unknown as TaxDeclarationRow[];
}

export async function findDeclarationById(id: string): Promise<TaxDeclarationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${DECLARATION_COLUMNS} FROM tax_declarations WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as TaxDeclarationRow[])[0];
}

export async function insertDeclaration(input: {
  declarationNo: string;
  taxKind: "CIT" | "ZAKAT" | "WHT" | "EXCISE" | "STAMP";
  jurisdiction: string;
  fiscalPeriodId: string;
  baseAmount: string;
  adjustmentsAmount: string;
  finalBaseAmount: string;
  provisionRunId: string | null;
  description: string | null;
  descriptionAr: string | null;
  createdBy: string | null;
}): Promise<TaxDeclarationRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO tax_declarations (id, tenant_id, declaration_no, tax_kind, jurisdiction,
                                  fiscal_period_id, base_amount, adjustments_amount,
                                  final_base_amount, provision_run_id, status,
                                  description, description_ar, created_by, updated_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.declarationNo}, ${input.taxKind},
            ${input.jurisdiction}, ${input.fiscalPeriodId}, ${input.baseAmount}::numeric(19,4),
            ${input.adjustmentsAmount}::numeric(19,4), ${input.finalBaseAmount}::numeric(19,4),
            ${input.provisionRunId}, 'DRAFT', ${input.description}, ${input.descriptionAr},
            ${input.createdBy}, ${input.createdBy})
    RETURNING ${DECLARATION_COLUMNS}
  `);
  return (rows.rows as unknown as TaxDeclarationRow[])[0]!;
}

/** THE LADDER'S OWN WRITE (the store-guard WHERE law — INV-039's first
 * floor): an update on a FILED/ARCHIVED row matches NOTHING (the caller's
 * typed refusal is the second floor). */
export async function updateDeclarationStatus(
  id: string,
  status: DeclarationStatus,
): Promise<TaxDeclarationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE tax_declarations SET status = ${status}, version = version + 1, updated_at = now()
    WHERE id = ${id} AND status IN ('DRAFT', 'PREPARED', 'VERIFIED')
    RETURNING ${DECLARATION_COLUMNS}
  `);
  return (rows.rows as unknown as TaxDeclarationRow[])[0];
}

/** THE FILED STAMP (the filing act's own write): the filing reference +
 * the stamps land TOGETHER (the filed-shape floor's writer; the
 * store-guard WHERE law — a re-file matches nothing). */
export async function stampDeclarationFiled(input: {
  id: string;
  filedBy: string | null;
  filingReference: string;
}): Promise<TaxDeclarationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE tax_declarations SET
      status = 'FILED', filed_at = now(), filed_by = ${input.filedBy},
      filing_reference = ${input.filingReference},
      version = version + 1, updated_at = now()
    WHERE id = ${input.id} AND status = 'VERIFIED'
    RETURNING ${DECLARATION_COLUMNS}
  `);
  return (rows.rows as unknown as TaxDeclarationRow[])[0];
}

/** THE ARCHIVED STAMP (the archive act's own write — the terminal hop). */
export async function stampDeclarationArchived(input: {
  id: string;
  archivedBy: string | null;
}): Promise<TaxDeclarationRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE tax_declarations SET
      status = 'ARCHIVED', archived_at = now(), archived_by = ${input.archivedBy},
      version = version + 1, updated_at = now()
    WHERE id = ${input.id} AND status = 'FILED'
    RETURNING ${DECLARATION_COLUMNS}
  `);
  return (rows.rows as unknown as TaxDeclarationRow[])[0];
}

// -- the excise positions (X-04 — one live position per item+jurisdiction) ---------

export interface ExcisePositionRow {
  readonly id: string;
  readonly positionNo: string;
  readonly itemId: string;
  readonly jurisdiction: string;
  readonly rate: string;
  readonly effectiveFrom: string;
  readonly effectiveTo: string | null;
  readonly status: "ACTIVE" | "INACTIVE";
  readonly description: string | null;
  readonly descriptionAr: string | null;
}

const EXCISE_COLUMNS = sql`id, position_no AS "positionNo", item_id AS "itemId", jurisdiction,
  rate::text AS "rate", effective_from::text AS "effectiveFrom",
  effective_to::text AS "effectiveTo", status, description, description_ar AS "descriptionAr"`;

export async function listExcisePositions(): Promise<ExcisePositionRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${EXCISE_COLUMNS} FROM excise_positions ORDER BY created_at, position_no
  `);
  return rows.rows as unknown as ExcisePositionRow[];
}

export async function insertExcisePosition(input: {
  positionNo: string;
  itemId: string;
  jurisdiction: string;
  rate: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  description: string | null;
  descriptionAr: string | null;
  createdBy: string | null;
}): Promise<ExcisePositionRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO excise_positions (id, tenant_id, position_no, item_id, jurisdiction,
                                  rate, effective_from, effective_to, status,
                                  description, description_ar, created_by, updated_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.positionNo}, ${input.itemId},
            ${input.jurisdiction}, ${input.rate}::numeric(7,4), ${input.effectiveFrom},
            ${input.effectiveTo}, 'ACTIVE', ${input.description}, ${input.descriptionAr},
            ${input.createdBy}, ${input.createdBy})
    RETURNING ${EXCISE_COLUMNS}
  `);
  return (rows.rows as unknown as ExcisePositionRow[])[0]!;
}

export async function deactivateExcisePosition(
  id: string,
): Promise<ExcisePositionRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE excise_positions SET status = 'INACTIVE', effective_to = CURRENT_DATE,
      version = version + 1, updated_at = now()
    WHERE id = ${id} AND status = 'ACTIVE'
    RETURNING ${EXCISE_COLUMNS}
  `);
  return (rows.rows as unknown as ExcisePositionRow[])[0];
}

// -- the stamp duty registers (X-05 — the ad-valorem/fixed XOR law) ----------------

export interface StampRegisterRow {
  readonly id: string;
  readonly registerNo: string;
  readonly documentKind: string;
  readonly jurisdiction: string;
  readonly rate: string | null;
  readonly fixedAmount: string | null;
  readonly effectiveFrom: string;
  readonly effectiveTo: string | null;
  readonly status: "ACTIVE" | "INACTIVE";
  readonly description: string | null;
  readonly descriptionAr: string | null;
}

const STAMP_COLUMNS = sql`id, register_no AS "registerNo", document_kind AS "documentKind",
  jurisdiction, rate::text AS "rate", fixed_amount::text AS "fixedAmount",
  effective_from::text AS "effectiveFrom", effective_to::text AS "effectiveTo",
  status, description, description_ar AS "descriptionAr"`;

export async function listStampRegisters(): Promise<StampRegisterRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${STAMP_COLUMNS} FROM stamp_duty_registers ORDER BY created_at, register_no
  `);
  return rows.rows as unknown as StampRegisterRow[];
}

export async function insertStampRegister(input: {
  registerNo: string;
  documentKind: string;
  jurisdiction: string;
  rate: string | null;
  fixedAmount: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  description: string | null;
  descriptionAr: string | null;
  createdBy: string | null;
}): Promise<StampRegisterRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO stamp_duty_registers (id, tenant_id, register_no, document_kind, jurisdiction,
                                      rate, fixed_amount, effective_from, effective_to, status,
                                      description, description_ar, created_by, updated_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.registerNo}, ${input.documentKind},
            ${input.jurisdiction}, ${input.rate}::numeric(7,4),
            ${input.fixedAmount}::numeric(19,4),
            ${input.effectiveFrom}, ${input.effectiveTo}, 'ACTIVE',
            ${input.description}, ${input.descriptionAr}, ${input.createdBy}, ${input.createdBy})
    RETURNING ${STAMP_COLUMNS}
  `);
  return (rows.rows as unknown as StampRegisterRow[])[0]!;
}

export async function deactivateStampRegister(id: string): Promise<StampRegisterRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE stamp_duty_registers SET status = 'INACTIVE', effective_to = CURRENT_DATE,
      version = version + 1, updated_at = now()
    WHERE id = ${id} AND status = 'ACTIVE'
    RETURNING ${STAMP_COLUMNS}
  `);
  return (rows.rows as unknown as StampRegisterRow[])[0];
}
