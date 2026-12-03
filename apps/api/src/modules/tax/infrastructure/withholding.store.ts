import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

/**
 * PHASE-054 (W-70 — T-05, X-03/G-72, D-08): THE WITHHOLDING STORE — the
 * ONLY writer of `withholding_tax_rules` + `withholding_certificates`
 * (0148). Every statement runs in the caller's ambient tenant UoW.
 *
 * G-72's two faces live here: the certificate's issuance validation
 * read (the linked entry's OWN credit line on the rule's account — the
 * one-sided tamper floor) and the idempotence read (one certificate per
 * source+rule — the over-application floor's own twin ahead of the
 * 0148 unique).
 */

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("withholding access requires an ambient tenant scope");
  }
  return context.tx;
}

// -- the WHT rules (X-03 — tenant-configured, the most-specific wins) -----------------

export interface WithholdingRuleRow {
  readonly id: string;
  readonly ruleNo: string;
  readonly jurisdiction: string;
  readonly nature: string;
  readonly partnerId: string | null;
  readonly rate: string;
  readonly accountId: string;
  readonly effectiveFrom: string;
  readonly effectiveTo: string | null;
  readonly status: "ACTIVE" | "INACTIVE";
  readonly description: string | null;
  readonly descriptionAr: string | null;
}

const RULE_COLUMNS = sql`id, rule_no AS "ruleNo", jurisdiction, nature, partner_id AS "partnerId",
  rate::text AS "rate", account_id AS "accountId",
  effective_from::text AS "effectiveFrom", effective_to::text AS "effectiveTo",
  status, description, description_ar AS "descriptionAr"`;

export async function listRules(): Promise<WithholdingRuleRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RULE_COLUMNS} FROM withholding_tax_rules ORDER BY created_at, rule_no
  `);
  return rows.rows as unknown as WithholdingRuleRow[];
}

export async function findRuleById(id: string): Promise<WithholdingRuleRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${RULE_COLUMNS} FROM withholding_tax_rules WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as WithholdingRuleRow[])[0];
}

export async function insertRule(input: {
  ruleNo: string;
  jurisdiction: string;
  nature: string;
  partnerId: string | null;
  rate: string;
  accountId: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  description: string | null;
  descriptionAr: string | null;
  createdBy: string | null;
}): Promise<WithholdingRuleRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO withholding_tax_rules (id, tenant_id, rule_no, jurisdiction, nature, partner_id,
                                       rate, effective_from, effective_to, account_id, status,
                                       description, description_ar, created_by, updated_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.ruleNo}, ${input.jurisdiction},
            ${input.nature}, ${input.partnerId}, ${input.rate}::numeric(7,4), ${input.effectiveFrom},
            ${input.effectiveTo}, ${input.accountId}, 'ACTIVE', ${input.description},
            ${input.descriptionAr}, ${input.createdBy}, ${input.createdBy})
    RETURNING ${RULE_COLUMNS}
  `);
  return (rows.rows as unknown as WithholdingRuleRow[])[0]!;
}

/** The deactivation's own floor: only an ACTIVE row matches (idempotent by state). */
export async function deactivateRule(id: string): Promise<WithholdingRuleRow | undefined> {
  const rows = await tenantTx().execute(sql`
    UPDATE withholding_tax_rules SET status = 'INACTIVE', effective_to = CURRENT_DATE,
      version = version + 1, updated_at = now()
    WHERE id = ${id} AND status = 'ACTIVE'
    RETURNING ${RULE_COLUMNS}
  `);
  return (rows.rows as unknown as WithholdingRuleRow[])[0];
}

// -- the WHT certificates (X-03 — one per deduction, G-72's evidence face) -------------

export interface WithholdingCertificateRow {
  readonly id: string;
  readonly certificateNo: string;
  readonly ruleId: string;
  readonly partnerId: string;
  readonly sourceType: string;
  readonly sourceId: string;
  readonly certificateDate: string;
  readonly currencyCode: string;
  readonly amountDeducted: string;
  readonly journalEntryId: string | null;
  readonly status: "ISSUED" | "VOID";
  readonly description: string | null;
  readonly descriptionAr: string | null;
}

const CERTIFICATE_COLUMNS = sql`id, certificate_no AS "certificateNo", rule_id AS "ruleId",
  partner_id AS "partnerId", source_type AS "sourceType", source_id AS "sourceId",
  certificate_date::text AS "certificateDate", currency_code AS "currencyCode",
  amount_deducted::text AS "amountDeducted", journal_entry_id AS "journalEntryId",
  status, description, description_ar AS "descriptionAr"`;

export async function listCertificates(filter?: {
  readonly partnerId?: string;
  readonly sourceType?: string;
  readonly sourceId?: string;
}): Promise<WithholdingCertificateRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CERTIFICATE_COLUMNS} FROM withholding_certificates
    WHERE (${filter?.partnerId ?? null}::uuid IS NULL OR partner_id = ${filter?.partnerId ?? null})
      AND (${filter?.sourceType ?? null}::text IS NULL OR source_type = ${filter?.sourceType ?? null})
      AND (${filter?.sourceId ?? null}::uuid IS NULL OR source_id = ${filter?.sourceId ?? null})
    ORDER BY created_at, certificate_no
  `);
  return rows.rows as unknown as WithholdingCertificateRow[];
}

export async function findCertificateBySourceRule(input: {
  sourceType: string;
  sourceId: string;
  ruleId: string;
}): Promise<WithholdingCertificateRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CERTIFICATE_COLUMNS} FROM withholding_certificates
    WHERE source_type = ${input.sourceType} AND source_id = ${input.sourceId}
      AND rule_id = ${input.ruleId}
    LIMIT 1
  `);
  return (rows.rows as unknown as WithholdingCertificateRow[])[0];
}

export async function findCertificateById(id: string): Promise<WithholdingCertificateRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${CERTIFICATE_COLUMNS} FROM withholding_certificates WHERE id = ${id} LIMIT 1
  `);
  return (rows.rows as unknown as WithholdingCertificateRow[])[0];
}

export async function insertCertificate(input: {
  certificateNo: string;
  ruleId: string;
  partnerId: string;
  sourceType: string;
  sourceId: string;
  certificateDate: string;
  currencyCode: string;
  amountDeducted: string;
  journalEntryId: string | null;
  description: string | null;
  descriptionAr: string | null;
  createdBy: string | null;
}): Promise<WithholdingCertificateRow> {
  const rows = await tenantTx().execute(sql`
    INSERT INTO withholding_certificates (id, tenant_id, certificate_no, rule_id, partner_id,
                                           source_type, source_id, certificate_date, currency_code,
                                           amount_deducted, journal_entry_id, status,
                                           description, description_ar, created_by, updated_by)
    VALUES (${generateUuidV7()}, erp.current_tenant_id(), ${input.certificateNo}, ${input.ruleId},
            ${input.partnerId}, ${input.sourceType}, ${input.sourceId}, ${input.certificateDate},
            ${input.currencyCode}, ${input.amountDeducted}::numeric(19,4), ${input.journalEntryId},
            'ISSUED', ${input.description}, ${input.descriptionAr}, ${input.createdBy}, ${input.createdBy})
    RETURNING ${CERTIFICATE_COLUMNS}
  `);
  return (rows.rows as unknown as WithholdingCertificateRow[])[0]!;
}

/**
 * THE ONE-SIDED TAMPER FLOOR'S OWN READ (G-72): the linked journal
 * entry's OWN credit lines on the account — the certificate's issuance
 * validates its figure against the entry's liability face (the
 * engine's own posted base_amount figures).
 */
export async function journalCreditLinesOnAccount(input: {
  journalEntryId: string;
  accountId: string;
}): Promise<readonly { baseAmount: string }[]> {
  const rows = await tenantTx().execute<{ baseAmount: string }>(sql`
    SELECT base_amount::text AS "baseAmount" FROM journal_lines
    WHERE journal_entry_id = ${input.journalEntryId}
      AND account_id = ${input.accountId}
      AND direction = 'CREDIT'
    ORDER BY line_no
  `);
  return rows.rows as unknown as { baseAmount: string }[];
}
