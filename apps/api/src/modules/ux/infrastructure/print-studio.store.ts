/**
 * PHASE-062 (W-218 — T-10, D-09): THE PRINT-STUDIO STORE — the ONLY
 * writer of the 0223 print plane's registers: the print_templates
 * DESIGNER rows (doc_type NOT NULL — one per tenant per doc type, the
 * partial unique index's own law), the print_events append-only
 * register (FD-26 — a print act is a fact; NO update/delete exists in
 * this file, the grants' own S/I floor), and the barcode label
 * templates (FD-29). Every statement runs in the caller's ambient
 * tenant UoW; the 0223 RLS grants enforce the isolation.
 */
import { sql } from "drizzle-orm";

import { requireTenantContext, type TenantDb } from "../../../infra/db/tenant-context";
import type { PrintDocType, PrintEventKind } from "../domain/print-studio-registry";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("print studio access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The ambient tenant's own id (the store's UoW floor, surfaced for the
 * label input's assembly). */
export function currentTenantId(): string {
  return requireTenantContext().tenantId;
}

/** The tenant's own name (the payslip's branding block — the paper's
 * masthead; the logo storage-key resolution rides the W-211 boundary). */
export async function ownTenantName(): Promise<string> {
  const rows = await tenantTx().execute<{ name: string }>(sql`
    SELECT name FROM tenants WHERE id = erp.current_tenant_id() LIMIT 1`);
  const row = rows.rows[0];
  if (row === undefined) {
    throw new Error("the ambient tenant row was not found");
  }
  return row.name;
}

/** PHASE-063 (W-235 — T-05, DF-03): the ambient tenant's base currency
 * — the Tafqeet narration's own unit (the payslip figures are the
 * payroll seam's own base-currency strings, the frozen snapshot's
 * law; the own-tenant read pattern the reporting module's seam
 * already uses). */
export async function ownTenantBaseCurrency(): Promise<string> {
  const rows = await tenantTx().execute<{ baseCurrency: string }>(sql`
    SELECT base_currency AS "baseCurrency" FROM tenants WHERE id = erp.current_tenant_id() LIMIT 1`);
  const row = rows.rows[0];
  if (row === undefined) {
    throw new Error("the ambient tenant row was not found");
  }
  return row.baseCurrency;
}

// ---------------------------------------------------------------------------
// The designer templates (print_templates, doc_type NOT NULL)
// ---------------------------------------------------------------------------

export interface DesignerTemplateRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
  readonly id: string;
  readonly docType: PrintDocType;
  /** The layout jsonb verbatim (the service validated it at the write). */
  readonly layout: Record<string, unknown> | null;
  /** The watermark jsonb verbatim. */
  readonly watermark: Record<string, unknown> | null;
  readonly draftStamp: boolean;
  /** The barcode/QR block config verbatim. */
  readonly barcodeQr: Record<string, unknown> | null;
  readonly version: number;
  readonly updatedAt: string;
}

const DESIGNER_COLUMNS = sql`id, doc_type AS "docType", layout, watermark,
  draft_stamp AS "draftStamp", barcode_qr AS "barcodeQr", version, updated_at AS "updatedAt"`;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function mapDesignerRow(row: DesignerTemplateRow): DesignerTemplateRow {
  return {
    ...row,
    layout: asRecord(row.layout),
    watermark: asRecord(row.watermark),
    barcodeQr: asRecord(row.barcodeQr),
  };
}

/** The tenant's designer rows (the doc-type-keyed map the render and
 * the console read; the reporting format rows — doc_type NULL — stay
 * OUTSIDE this read, the 0020 seam untouched). */
export async function listDesignerTemplates(): Promise<DesignerTemplateRow[]> {
  const rows = await tenantTx().execute<DesignerTemplateRow>(sql`
    SELECT ${DESIGNER_COLUMNS} FROM print_templates
     WHERE doc_type IS NOT NULL
     ORDER BY doc_type`);
  return rows.rows.map(mapDesignerRow);
}

export interface UpsertDesignerTemplateInput {
  readonly tenantId: string;
  readonly docType: PrintDocType;
  readonly layout: Record<string, unknown>;
  readonly watermark: Record<string, unknown>;
  readonly draftStamp: boolean;
  readonly barcodeQr: Record<string, unknown>;
}

/** The upsert: ON CONFLICT (tenant_id, doc_type) WHERE doc_type IS NOT
 * NULL — exactly one designer row per tenant per doc type (the 0223
 * partial unique index). The key rides the base columns the reporting
 * seam requires (key = 'designer:' || doc_type, versioned row). */
export async function upsertDesignerTemplate(
  input: UpsertDesignerTemplateInput,
): Promise<DesignerTemplateRow> {
  const rows = await tenantTx().execute<DesignerTemplateRow>(sql`
    INSERT INTO print_templates (id, tenant_id, key, version, locale_variants, metadata,
      doc_type, layout, watermark, draft_stamp, barcode_qr)
    VALUES (gen_random_uuid(), ${input.tenantId}, ${"designer:" + input.docType}, 1,
      '{}'::jsonb, '{}'::jsonb, ${input.docType},
      ${JSON.stringify(input.layout)}::jsonb, ${JSON.stringify(input.watermark)}::jsonb,
      ${input.draftStamp}, ${JSON.stringify(input.barcodeQr)}::jsonb)
    ON CONFLICT (tenant_id, doc_type) WHERE doc_type IS NOT NULL DO UPDATE SET
      layout = EXCLUDED.layout,
      watermark = EXCLUDED.watermark,
      draft_stamp = EXCLUDED.draft_stamp,
      barcode_qr = EXCLUDED.barcode_qr,
      version = print_templates.version + 1,
      updated_at = now()
    RETURNING ${DESIGNER_COLUMNS}`);
  const row = rows.rows[0];
  if (row === undefined) {
    throw new Error("designer template upsert returned no row");
  }
  return mapDesignerRow(row);
}

// ---------------------------------------------------------------------------
// The print events register (FD-26 — append-only)
// ---------------------------------------------------------------------------

export interface PrintEventRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
  readonly id: string;
  readonly kind: PrintEventKind;
  readonly documentType: string;
  readonly documentId: string | null;
  readonly reason: string | null;
  readonly pages: number | null;
  readonly printedBy: string;
  readonly printedByName: string | null;
  readonly printedByEmail: string | null;
  readonly createdAt: string;
}

/** The register's scan — the tenant's print history newest-first, the
 * document axis filter riding the P3 budget index. */
export async function listPrintEvents(
  documentType: string | undefined,
  documentId: string | undefined,
  limit: number,
): Promise<PrintEventRow[]> {
  const rows = await tenantTx().execute<PrintEventRow>(sql`
    SELECT e.id, e.kind, e.document_type AS "documentType", e.document_id AS "documentId",
      e.reason, e.pages, e.printed_by AS "printedBy",
      u.full_name AS "printedByName", u.email AS "printedByEmail",
      e.created_at AS "createdAt"
      FROM print_events e
      LEFT JOIN users u ON u.id = e.printed_by
     WHERE (${documentType}::text IS NULL OR e.document_type = ${documentType})
       AND (${documentId}::uuid IS NULL OR e.document_id = ${documentId}::uuid)
     ORDER BY e.created_at DESC, e.id
     LIMIT ${limit}`);
  return rows.rows;
}

export interface InsertPrintEventInput {
  readonly tenantId: string;
  readonly printedBy: string;
  readonly kind: PrintEventKind;
  readonly documentType: string;
  readonly documentId: string | null;
  readonly reason: string | null;
  readonly pages: number | null;
  readonly metadata: Record<string, unknown>;
}

/** The register's ONLY write — the INSERT (the S/I grants' own letter:
 * a print act is a fact; no update path exists in this plane). */
export async function insertPrintEvent(input: InsertPrintEventInput): Promise<string> {
  const rows = await tenantTx().execute<{ id: string }>(sql`
    INSERT INTO print_events (id, tenant_id, printed_by, kind, document_type,
      document_id, reason, pages, metadata)
    VALUES (gen_random_uuid(), ${input.tenantId}, ${input.printedBy}, ${input.kind},
      ${input.documentType}, ${input.documentId}, ${input.reason}, ${input.pages},
      ${JSON.stringify(input.metadata)}::jsonb)
    RETURNING id`);
  const row = rows.rows[0];
  if (row === undefined) {
    throw new Error("print event insert returned no row");
  }
  return row.id;
}

// ---------------------------------------------------------------------------
// The barcode label templates (FD-29)
// ---------------------------------------------------------------------------

export interface LabelTemplateRow {
  /** Drizzle's execute<T extends Record<string, unknown>> constraint. */
  [column: string]: unknown;
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly paper: string;
  readonly barcodeKind: string;
  readonly widthMm: string;
  readonly heightMm: string;
  readonly columnsPerRow: number;
  readonly fields: Record<string, unknown>;
  readonly isActive: boolean;
  readonly note: string | null;
}

function mapLabelRow(row: LabelTemplateRow): LabelTemplateRow {
  return { ...row, fields: asRecord(row.fields) ?? {} };
}

export async function listLabelTemplates(): Promise<LabelTemplateRow[]> {
  const rows = await tenantTx().execute<LabelTemplateRow>(sql`
    SELECT id, code, name, name_ar AS "nameAr", paper, barcode_kind AS "barcodeKind",
      width_mm AS "widthMm", height_mm AS "heightMm", columns_per_row AS "columnsPerRow",
      fields, is_active AS "isActive", note
      FROM barcode_label_templates
     ORDER BY code`);
  return rows.rows.map(mapLabelRow);
}

export interface UpsertLabelTemplateInput {
  readonly tenantId: string;
  readonly createdBy: string | null;
  readonly code: string;
  readonly name: string;
  readonly nameAr: string | null;
  readonly paper: string;
  readonly barcodeKind: string;
  readonly widthMm: string;
  readonly heightMm: string;
  readonly columnsPerRow: number;
  readonly fields: Record<string, unknown>;
  readonly note: string | null;
}

/** The upsert: ON CONFLICT (tenant_id, code) — the register's own key. */
export async function upsertLabelTemplate(input: UpsertLabelTemplateInput): Promise<LabelTemplateRow> {
  const rows = await tenantTx().execute<LabelTemplateRow>(sql`
    INSERT INTO barcode_label_templates (id, tenant_id, created_by, code, name, name_ar,
      paper, barcode_kind, width_mm, height_mm, columns_per_row, fields, is_active, note)
    VALUES (gen_random_uuid(), ${input.tenantId}, ${input.createdBy}, ${input.code},
      ${input.name}, ${input.nameAr}, ${input.paper}, ${input.barcodeKind},
      ${input.widthMm}, ${input.heightMm}, ${input.columnsPerRow},
      ${JSON.stringify(input.fields)}::jsonb, true, ${input.note})
    ON CONFLICT (tenant_id, code) DO UPDATE SET
      name = EXCLUDED.name, name_ar = EXCLUDED.name_ar, paper = EXCLUDED.paper,
      barcode_kind = EXCLUDED.barcode_kind, width_mm = EXCLUDED.width_mm,
      height_mm = EXCLUDED.height_mm, columns_per_row = EXCLUDED.columns_per_row,
      fields = EXCLUDED.fields, is_active = true, note = EXCLUDED.note,
      updated_at = now(), version = barcode_label_templates.version + 1
    RETURNING id, code, name, name_ar AS "nameAr", paper,
      barcode_kind AS "barcodeKind", width_mm AS "widthMm", height_mm AS "heightMm",
      columns_per_row AS "columnsPerRow", fields, is_active AS "isActive", note`);
  const row = rows.rows[0];
  if (row === undefined) {
    throw new Error("label template upsert returned no row");
  }
  return mapLabelRow(row);
}

/** The hard delete (the S/I/U/D grants' own letter — a label template is
 * live config, never a fact; the print_events LABEL rows keep the print
 * history). */
export async function deleteLabelTemplate(tenantId: string, id: string): Promise<boolean> {
  const rows = await tenantTx().execute<{ id: string }>(sql`
    DELETE FROM barcode_label_templates
     WHERE tenant_id = ${tenantId} AND id = ${id}
     RETURNING id`);
  return rows.rows.length > 0;
}
