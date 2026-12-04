import { createHash } from "node:crypto";

import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import { FilesService } from "../../files/application/files.service";
import { SaftExportError } from "../domain/tax-errors";
import * as taxStore from "../infrastructure/tax.store";

/**
 * PHASE-054 (W-73 — T-09, dated 2026-12-03; X-12, D-11) — THE SAF-T-STYLE
 * AUDIT FILE EXPORT WIZARD's own engine: the structured XML generation per
 * THE DOCUMENTED SCHEMA MAP (`docs/localization/SAF-T-SCHEMA.md` — the
 * master-files/transaction-lines/tax-details sections, schema version 1)
 * over the reporting engine's document-generation pattern (the XML export
 * is the FILE face: stored through the files module under the tenant
 * prefix, delivered by a short-lived signed URL, the sha256 + bytes
 * recorded, the issuance audited — the export-service pattern verbatim).
 *
 * THE COMPOSITION LAW (red line §6.3 — the engines' own reads, zero
 * client-side recomputation): every figure is a RECORDED figure of the
 * platform's own tables — the master registers as they stand at generation
 * time (the accounts · the partners · the items · the tax codes), the
 * posted journal entries + their lines over the window (BOTH books — an
 * audit file carries the full records, the Book element naming each), and
 * the per-tax-code fold of the window's stamped lines (the counts + the
 * debit/credit sums computed INSIDE the SQL; the effective rate the
 * resolver's own read at the window's end — absent when the pack carries
 * no covering row, the absence honest per D-05's law, never a guessed
 * rate).
 *
 * THE HONEST SCOPE: a SAF-T-STYLE audit file per this map — NOT a claim of
 * conformance to any national SAF-T implementation (the jurisdiction-
 * specific bindings land as verified decision records under the GATE
 * discipline; the map documents this verbatim).
 *
 * THE VALIDATION LAW (binding): the schema validation executes IN the test
 * suite (`__db__/tax/saft-export.db.spec.ts`) — the generated document is
 * asserted element-by-element against the map, the figures tie to the
 * DB's own rows, never by eye (acceptance #6).
 */

/** The schema map's own version (SAF-T-SCHEMA.md §7 — bumped only with a
 * dated note in the map + the validator's assertions in the same increment). */
export const SAFT_SCHEMA_VERSION = 1;

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** A REAL calendar date in ISO shape (the round-trip law — the W-72
 * statements' precedent verbatim: 2025-13-01 is shape-plausible but NOT a
 * real day, and refuses typed). */
function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** XML-escape the five special characters (the injection-safe law: no raw
 * text ever rides the document — the validator's escaping arm proves it). */
function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** One element with its escaped text (omitted entirely when the source is
 * NULL — the map's own omission law). */
function el(name: string, value: string | null | undefined): string {
  if (value === null || value === undefined) {
    return "";
  }
  return `<${name}>${esc(value)}</${name}>`;
}

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("SAF-T export access requires an ambient tenant scope");
  }
  return context.tx;
}

export interface SaftExportResult {
  /** The export act's own identity (the audit event's entity id — every
   * wizard act is its own record; the re-export is a new act, not a
   * replacement). */
  readonly exportId: string;
  /** The generated document (the wizard's own output — the validator's
   * input; the file face stores exactly these bytes). */
  readonly xml: string;
  readonly url: string;
  readonly expiresInSeconds: number;
  readonly sha256: string;
  readonly bytes: number;
  readonly schemaVersion: number;
}

@Injectable()
export class SaftExportService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  async exportAuditFile(
    actorId: string | null,
    input: { fromDate: string; toDate: string },
  ): Promise<SaftExportResult> {
    if (!isValidIsoDate(input.fromDate) || !isValidIsoDate(input.toDate)) {
      throw new SaftExportError(
        "the audit-file window requires real ISO calendar dates (YYYY-MM-DD) on both ends",
      );
    }
    if (input.fromDate > input.toDate) {
      throw new SaftExportError(
        `the audit-file window is inverted (fromDate ${input.fromDate} > toDate ${input.toDate})`,
      );
    }
    const tenantId = requireTenantContext().tenantId;

    // ------------------------------------------------------------------
    // THE HEADER READ (the tenant's own facts + the DB's own clock).
    // ------------------------------------------------------------------
    const tenantRows = await tenantTx().execute<{
      name: string;
      baseCurrency: string;
      countryCode: string;
      generatedAt: string;
    }>(sql`
      SELECT name, base_currency AS "baseCurrency", country_code AS "countryCode",
             to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "generatedAt"
      FROM tenants WHERE id = ${tenantId}::uuid LIMIT 1
    `);
    const tenant = tenantRows.rows[0];
    if (tenant === undefined) {
      throw new SaftExportError(`the tenant ${tenantId} does not resolve for the export`);
    }

    // ------------------------------------------------------------------
    // THE MASTER FILES (the registers as they stand at generation time).
    // ------------------------------------------------------------------
    const accountRows = await tenantTx().execute<{
      code: string;
      name: string;
      nameAr: string | null;
      type: string;
      parentCode: string | null;
      isPostable: boolean;
    }>(sql`
      SELECT a.code, a.name, a.name_ar AS "nameAr", a.type,
             parent.code AS "parentCode", a.is_postable AS "isPostable"
      FROM accounts a LEFT JOIN accounts parent ON parent.id = a.parent_id
      ORDER BY a.code
    `);
    const partnerRows = await tenantTx().execute<{
      code: string;
      name: string;
      kind: string;
      taxNumber: string | null;
      status: string;
    }>(sql`
      SELECT code, name, kind, tax_number AS "taxNumber", status
      FROM partners WHERE deleted_at IS NULL ORDER BY code
    `);
    const itemRows = await tenantTx().execute<{ sku: string; name: string; kind: string }>(sql`
      SELECT sku, name, kind FROM items ORDER BY sku
    `);
    const taxCodeRows = await tenantTx().execute<{
      code: string;
      name: string;
      countryCode: string;
      defaultTreatment: string;
      status: string;
    }>(sql`
      SELECT code, name, country_code AS "countryCode",
             default_treatment AS "defaultTreatment", status
      FROM tax_codes ORDER BY code
    `);

    // ------------------------------------------------------------------
    // THE TRANSACTION LINES (every posted entry over the window — BOTH
    // books: an audit file carries the full records, the Book element
    // naming each; the ruling (د)'s NULL tag rendered as IFRS).
    // ------------------------------------------------------------------
    const entryRows = await tenantTx().execute<{
      id: string;
      entryNo: string | null;
      entryDate: string;
      book: string | null;
      sourceType: string;
      description: string | null;
      currencyCode: string;
    }>(sql`
      SELECT id, entry_no AS "entryNo", entry_date::text AS "entryDate", book,
             source_type AS "sourceType", description, currency_code AS "currencyCode"
      FROM journal_entries
      WHERE entry_date >= ${input.fromDate}::date AND entry_date <= ${input.toDate}::date
      ORDER BY entry_date, entry_no NULLS LAST, id
    `);
    const lineRows = await tenantTx().execute<{
      journalEntryId: string;
      lineNo: number;
      accountCode: string;
      direction: string;
      amount: string;
      baseAmount: string;
      partnerCode: string | null;
      taxCode: string | null;
      itemSku: string | null;
    }>(sql`
      SELECT l.journal_entry_id AS "journalEntryId", l.line_no AS "lineNo",
             a.code AS "accountCode", l.direction,
             l.amount::numeric(19,4)::text AS "amount",
             l.base_amount::numeric(19,4)::text AS "baseAmount",
             p.code AS "partnerCode", tc.code AS "taxCode", i.sku AS "itemSku"
      FROM journal_lines l
      JOIN journal_entries e ON e.id = l.journal_entry_id
      LEFT JOIN accounts a ON a.id = l.account_id
      LEFT JOIN partners p ON p.id = l.partner_id
      LEFT JOIN tax_codes tc ON tc.id = l.tax_code_id
      LEFT JOIN items i ON i.id = l.item_id
      WHERE e.entry_date >= ${input.fromDate}::date AND e.entry_date <= ${input.toDate}::date
      ORDER BY l.journal_entry_id, l.line_no
    `);
    const linesByEntry = new Map<string, typeof lineRows.rows>();
    for (const line of lineRows.rows) {
      const bucket = linesByEntry.get(line.journalEntryId);
      if (bucket === undefined) {
        linesByEntry.set(line.journalEntryId, [line]);
      } else {
        bucket.push(line);
      }
    }

    // ------------------------------------------------------------------
    // THE TAX DETAILS (per tax code: the window's stamped-line folds —
    // the counts + the sums computed INSIDE the SQL; the effective rate
    // the resolver's own read at the window's end, absent when the pack
    // carries no covering row — the absence honest, never a guessed rate).
    // ------------------------------------------------------------------
    const taxFoldRows = await tenantTx().execute<{
      code: string;
      countryCode: string;
      treatment: string;
      lineCount: number;
      debitTotal: string;
      creditTotal: string;
    }>(sql`
      SELECT tc.code, tc.country_code AS "countryCode", tc.default_treatment AS "treatment",
             COUNT(*)::int AS "lineCount",
             SUM(CASE WHEN l.direction = 'DEBIT' THEN l.base_amount ELSE 0 END)::numeric(19,4)::text AS "debitTotal",
             SUM(CASE WHEN l.direction = 'CREDIT' THEN l.base_amount ELSE 0 END)::numeric(19,4)::text AS "creditTotal"
      FROM journal_lines l
      JOIN journal_entries e ON e.id = l.journal_entry_id
      JOIN tax_codes tc ON tc.id = l.tax_code_id
      WHERE e.entry_date >= ${input.fromDate}::date AND e.entry_date <= ${input.toDate}::date
      GROUP BY tc.code, tc.country_code, tc.default_treatment
      ORDER BY tc.code
    `);
    const taxEntries: {
      code: string;
      countryCode: string;
      treatment: string;
      effectiveRate: string | null;
      lineCount: number;
      debitTotal: string;
      creditTotal: string;
    }[] = [];
    for (const row of taxFoldRows.rows) {
      const rate = await taxStore.findRateAt(row.countryCode, row.treatment, input.toDate);
      taxEntries.push({
        code: row.code,
        countryCode: row.countryCode,
        treatment: row.treatment,
        effectiveRate: rate === undefined ? null : rate.rate,
        lineCount: row.lineCount,
        debitTotal: row.debitTotal,
        creditTotal: row.creditTotal,
      });
    }

    // ------------------------------------------------------------------
    // THE DOCUMENT (the map's FIXED element order — the validator asserts
    // it verbatim).
    // ------------------------------------------------------------------
    const xml = [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<AuditFile>`,
      `  <Header>`,
      `    ${el("SchemaVersion", String(SAFT_SCHEMA_VERSION))}`,
      `    ${el("TenantId", tenantId)}`,
      `    ${el("TenantName", tenant.name)}`,
      `    ${el("BaseCurrency", tenant.baseCurrency)}`,
      `    ${el("CountryCode", tenant.countryCode)}`,
      `    ${el("WindowFrom", input.fromDate)}`,
      `    ${el("WindowTo", input.toDate)}`,
      `    ${el("GeneratedAt", tenant.generatedAt)}`,
      `  </Header>`,
      `  <MasterFiles>`,
      `    <GLAccounts>`,
      ...accountRows.rows.map(
        (row) =>
          `      <Account>${el("Code", row.code)}${el("Name", row.name)}${el("NameAr", row.nameAr)}${el("Type", row.type)}${el("ParentCode", row.parentCode)}${el("IsPostable", row.isPostable ? "true" : "false")}</Account>`,
      ),
      `    </GLAccounts>`,
      `    <Partners>`,
      ...partnerRows.rows.map(
        (row) =>
          `      <Partner>${el("Code", row.code)}${el("Name", row.name)}${el("Kind", row.kind)}${el("TaxNumber", row.taxNumber)}${el("Status", row.status)}</Partner>`,
      ),
      `    </Partners>`,
      `    <Items>`,
      ...itemRows.rows.map(
        (row) => `      <Item>${el("Sku", row.sku)}${el("Name", row.name)}${el("Kind", row.kind)}</Item>`,
      ),
      `    </Items>`,
      `    <TaxCodes>`,
      ...taxCodeRows.rows.map(
        (row) =>
          `      <TaxCode>${el("Code", row.code)}${el("Name", row.name)}${el("CountryCode", row.countryCode)}${el("DefaultTreatment", row.defaultTreatment)}${el("Status", row.status)}</TaxCode>`,
      ),
      `    </TaxCodes>`,
      `  </MasterFiles>`,
      `  <TransactionLines>`,
      ...entryRows.rows.flatMap((entry) => [
        `    <JournalEntry>`,
        `      ${el("EntryNo", entry.entryNo)}`,
        `      ${el("EntryDate", entry.entryDate)}`,
        `      ${el("Book", entry.book ?? "IFRS")}`,
        `      ${el("Source", entry.sourceType)}`,
        `      ${el("Description", entry.description)}`,
        `      ${el("Currency", entry.currencyCode)}`,
        `      <Lines>`,
        ...(linesByEntry.get(entry.id) ?? []).map(
          (line) =>
            `        <Line>${el("LineNo", String(line.lineNo))}${el("AccountCode", line.accountCode)}${el("Direction", line.direction)}${el("Amount", line.amount)}${el("BaseAmount", line.baseAmount)}${el("PartnerCode", line.partnerCode)}${el("TaxCode", line.taxCode)}${el("ItemSku", line.itemSku)}</Line>`,
        ),
        `      </Lines>`,
        `    </JournalEntry>`,
      ]),
      `  </TransactionLines>`,
      `  <TaxDetails>`,
      ...taxEntries.map(
        (row) =>
          `    <TaxEntry>${el("Code", row.code)}${el("CountryCode", row.countryCode)}${el("Treatment", row.treatment)}${el("EffectiveRate", row.effectiveRate)}${el("LineCount", String(row.lineCount))}${el("DebitTotal", row.debitTotal)}${el("CreditTotal", row.creditTotal)}</TaxEntry>`,
      ),
      `  </TaxDetails>`,
      `</AuditFile>`,
      ``,
    ].join("\n");

    // ------------------------------------------------------------------
    // THE FILE FACE (the export-service pattern verbatim: the bytes stored
    // under the tenant prefix, the signed URL issued, the sha256 + bytes
    // recorded, the issuance audited).
    // ------------------------------------------------------------------
    const buffer = Buffer.from(xml, "utf8");
    const sha256 = createHash("sha256").update(buffer).digest("hex");
    const filename = `saft-audit-file-${input.fromDate}-${input.toDate}.xml`;
    const { key } = await this.files.writeObject(
      tenantId,
      filename,
      buffer,
      "application/xml",
    );
    const url = await this.files.issueDownloadUrl(tenantId, key);
    const exportId = generateUuidV7();
    await this.audit.record({
      action: "tax.audit_file_exported",
      entityType: "saft_audit_file",
      entityId: exportId,
      actorId: actorId ?? undefined,
      after: {
        schemaVersion: SAFT_SCHEMA_VERSION,
        window: { from: input.fromDate, to: input.toDate },
        storageKey: key,
        sha256,
        bytes: buffer.byteLength,
      },
    });
    return {
      exportId,
      xml,
      url,
      expiresInSeconds: 900,
      sha256,
      bytes: buffer.byteLength,
      schemaVersion: SAFT_SCHEMA_VERSION,
    };
  }
}
