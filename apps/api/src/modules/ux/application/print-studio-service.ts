/**
 * PHASE-062 (W-218 — T-10, D-09): THE PRINT-STUDIO SERVICE — the
 * document-design plane's validation floor + the render composition
 * (CR-32 — FD-21…FD-29):
 *
 * 1. THE DESIGNER FLOOR (FD-21/FD-22): the five doc types' upsert — the
 *    layout's section keys checked against the registry (an unknown key
 *    refuses typed, never a silently-dead section), the watermark band
 *    (text 1..60 · opacity 0.05..0.40 · the diagonal toggle), the DRAFT
 *    stamp, the barcode/QR block config.
 * 2. THE PAYSLIP RENDER (FD-23 — the audit's missing template): the
 *    payroll seam's frozen per-run batch composed through the designer's
 *    payslip doc-type → renderPayslip (the SAME HTML the web preview and
 *    the Chromium PDF consume — ADR-0011). THE RECORD-READ LAW (the
 *    W-216 precedent): the generic surface never gets a blanket key —
 *    payroll.employees.view (the payslips read's own key) is enforced
 *    HERE at the service seam.
 * 3. THE BATCH (FD-25): the run's every-employee bundle — one page-break-
 *    joined HTML (the assets multi-tag sheet's own join law), ONE print
 *    dialog, the BATCH event on the register. The honest shape: the
 *    render is a pure-string fold (a synchronous act — the queue
 *    machinery is the bulk-operations family's DB-write runner, never a
 *    string builder; disclosed).
 * 4. THE REGISTER (FD-26): every print/reprint/batch/PDF/label act lands
 *    on print_events — a REPRINT REQUIRES a reason (2..500 — the 0223
 *    CHECK's own band mirrored here BEFORE the write); printed_by is the
 *    session's own user, never the body.
 * 5. THE PDF (FD-27): the render engine over the SAME template render —
 *    the print-to-PDF path; the page count is the ENGINE's own verdict
 *    (a PRINT act records pages NULL honestly — the browser's dialog
 *    decides the paper, never a fabricated count).
 * 6. THE LABELS (FD-29): the barcode label templates' CRUD floor — the
 *    paper/kind/field whitelists (the W-202 overrides law), the dims'
 *    floors, the code's own shape.
 */
import { Inject, Injectable } from "@nestjs/common";

import { DomainError } from "@erp/domain-core";

import { PayoutService } from "../../payroll/application/payout-service";
import { qrDataUri } from "../../tax/application/zatca/qr-renderer";
import { renderPayslip, type PayslipPayload, type PrintTafqeet } from "@erp/ui/print";
import { getRenderEngine } from "../../reporting/application/render/engine-holder";
import {
  tafqeetPrintLine,
  TAFQEET_FEATURE_FLAG,
} from "../../localization/application/tafqeet-print";
import { tenantActiveEntitlements } from "../../tenancy/infrastructure/tenancy.store";
import * as store from "../infrastructure/print-studio.store";
import {
  isPrintDocType,
  LABEL_BARCODE_KINDS,
  LABEL_FIELD_KEYS,
  LABEL_PAPERS,
  PRINT_EVENTS_PAGE_MAX,
  PRINT_EVENT_KINDS,
  PRINT_REASON_MAX,
  PRINT_REASON_MIN,
  PRINT_DOC_TYPE_SHAPES,
  WATERMARK_OPACITY_MAX,
  WATERMARK_OPACITY_MIN,
  WATERMARK_TEXT_MAX,
  WATERMARK_TEXT_MIN,
  type BarcodeQrConfig,
  type PrintDocType,
  type PrintEventKind,
} from "../domain/print-studio-registry";

export class PrintStudioInvalidError extends DomainError {
  constructor(message: string) {
    super("ux/print-invalid", message);
  }
}

export class PrintStudioForbiddenError extends DomainError {
  constructor(message: string) {
    super("ux/print-forbidden", message);
  }
}

export class PrintStudioNotFoundError extends DomainError {
  constructor(message: string) {
    super("ux/print-not-found", message);
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** The payslip render's record gate: payroll.employees.view — the
 * payslips read's OWN key (the W-216 record-read law: the record's own
 * view permission is the gate, never a blanket key). */
const PAYSLIP_VIEW_KEY = "payroll.employees.view";

/** PHASE-063 (W-235 — T-05, DF-03): THE TAFQEET SEAM — the payslip's
 * money-total narration (the NET pay, the paper's own bottom line),
 * flag-gated (localization.tafqeet — default-ON with the tenant
 * off-switch, D-04) and fail-closed at the document boundary: an
 * unflagged tenant, a failed entitlement read, an unmapped base
 * currency, or a typed narrator refusal each render NO narration
 * line — the payslip itself NEVER breaks (the absent line is the
 * honest floor, the W-234 handoff's own letter). */
async function tafqeetLineFor(amount: string): Promise<PrintTafqeet | undefined> {
  try {
    const tenantId = store.currentTenantId();
    const entitled = (await tenantActiveEntitlements(tenantId)).some(
      (row) => row.featureKey === TAFQEET_FEATURE_FLAG,
    );
    if (!entitled) {
      return undefined;
    }
    const currency = await store.ownTenantBaseCurrency();
    const line = tafqeetPrintLine(amount, currency);
    return line === null ? undefined : line;
  } catch {
    // The fail-closed degrade: the narration never breaks the print.
    return undefined;
  }
}

function requireUuid(field: string, value: unknown): string {
  if (typeof value !== "string" || !UUID_RE.test(value)) {
    throw new PrintStudioInvalidError(`${field} must be a UUID`);
  }
  return value;
}

function parseLocale(value: unknown): "ar" | "en" {
  if (value === "ar" || value === "en") {
    return value;
  }
  throw new PrintStudioInvalidError("locale must be \"ar\" or \"en\"");
}

// ---------------------------------------------------------------------------
// The designer floor (FD-21/FD-22/FD-24/FD-28)
// ---------------------------------------------------------------------------

function validateSections(docType: PrintDocType, layout: unknown): Record<string, unknown> {
  const shape = PRINT_DOC_TYPE_SHAPES[docType];
  if (layout === undefined || layout === null) {
    return {};
  }
  if (typeof layout !== "object" || Array.isArray(layout)) {
    throw new PrintStudioInvalidError("layout must be a JSON object");
  }
  const record = layout as Record<string, unknown>;
  const sections = record.sections;
  if (sections === undefined) {
    return { sections: {} };
  }
  if (typeof sections !== "object" || sections === null || Array.isArray(sections)) {
    throw new PrintStudioInvalidError("layout.sections must be a JSON object");
  }
  for (const [key, entry] of Object.entries(sections as Record<string, unknown>)) {
    if (!shape.sections.includes(key)) {
      throw new PrintStudioInvalidError(
        `unknown layout section "${key}" for the ${docType} doc type — the legal keys: ${shape.sections.join(", ") || "(none — a fixed layout)"}`,
      );
    }
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      throw new PrintStudioInvalidError(`layout.sections.${key} must be an object`);
    }
    const state = entry as Record<string, unknown>;
    if (typeof state.visible !== "boolean") {
      throw new PrintStudioInvalidError(`layout.sections.${key}.visible must be a boolean`);
    }
    if (typeof state.order !== "number" || !Number.isInteger(state.order) || state.order < 1 || state.order > 99) {
      throw new PrintStudioInvalidError(`layout.sections.${key}.order must be an integer 1..99`);
    }
  }
  return { sections: sections as Record<string, unknown> };
}

function validateWatermark(watermark: unknown): Record<string, unknown> {
  if (watermark === undefined || watermark === null) {
    return {};
  }
  if (typeof watermark !== "object" || Array.isArray(watermark)) {
    throw new PrintStudioInvalidError("watermark must be a JSON object");
  }
  const record = watermark as Record<string, unknown>;
  const text = record.text;
  if (text !== undefined && text !== null) {
    if (typeof text !== "string" || text.length < WATERMARK_TEXT_MIN || text.length > WATERMARK_TEXT_MAX) {
      throw new PrintStudioInvalidError(
        `watermark.text must be ${WATERMARK_TEXT_MIN}..${WATERMARK_TEXT_MAX} characters`,
      );
    }
  }
  const opacity = record.opacity;
  if (opacity !== undefined && opacity !== null) {
    if (
      typeof opacity !== "number" ||
      opacity < WATERMARK_OPACITY_MIN ||
      opacity > WATERMARK_OPACITY_MAX
    ) {
      throw new PrintStudioInvalidError(
        `watermark.opacity must be within ${WATERMARK_OPACITY_MIN}..${WATERMARK_OPACITY_MAX} (the legibility band)`,
      );
    }
  }
  const diagonal = record.diagonal;
  if (diagonal !== undefined && diagonal !== null && typeof diagonal !== "boolean") {
    throw new PrintStudioInvalidError("watermark.diagonal must be a boolean");
  }
  return record;
}

function validateBarcodeQr(barcodeQr: unknown): Record<string, unknown> {
  if (barcodeQr === undefined || barcodeQr === null) {
    return { enabled: false };
  }
  if (typeof barcodeQr !== "object" || Array.isArray(barcodeQr)) {
    throw new PrintStudioInvalidError("barcodeQr must be a JSON object");
  }
  const record = barcodeQr as Record<string, unknown>;
  const config: BarcodeQrConfig = {
    enabled: record.enabled === true,
  };
  return { ...config };
}

export interface UpsertTemplateInput {
  readonly layout?: unknown;
  readonly watermark?: unknown;
  readonly draftStamp?: unknown;
  readonly barcodeQr?: unknown;
}

export async function upsertTemplate(
  tenantId: string,
  docType: string,
  input: UpsertTemplateInput,
): Promise<store.DesignerTemplateRow> {
  if (!isPrintDocType(docType)) {
    throw new PrintStudioInvalidError(
      `docType must be one of: invoice, receipt, cheque, statement, payslip`,
    );
  }
  if (input.draftStamp !== undefined && typeof input.draftStamp !== "boolean") {
    throw new PrintStudioInvalidError("draftStamp must be a boolean");
  }
  const layout = validateSections(docType, input.layout);
  const watermark = validateWatermark(input.watermark);
  const draftStamp = input.draftStamp === true;
  const barcodeQr = validateBarcodeQr(input.barcodeQr);
  return store.upsertDesignerTemplate({
    tenantId,
    docType,
    layout,
    watermark,
    draftStamp,
    barcodeQr,
  });
}

export async function listTemplates(): Promise<store.DesignerTemplateRow[]> {
  return store.listDesignerTemplates();
}

// ---------------------------------------------------------------------------
// The payslip render (FD-23) — the record's own view gate at the seam
// ---------------------------------------------------------------------------

interface DesignerConfig {
  readonly layout: Record<string, unknown> | null;
  readonly watermark: Record<string, unknown> | null;
  readonly draftStamp: boolean;
  readonly barcodeQr: Record<string, unknown> | null;
}

const DEFAULT_CONFIG: DesignerConfig = {
  layout: null,
  watermark: null,
  draftStamp: false,
  barcodeQr: null,
};

function overlayOf(config: DesignerConfig): PayslipPayload["overlay"] {
  const watermark = config.watermark ?? {};
  const text = typeof watermark.text === "string" ? watermark.text : undefined;
  const opacity = typeof watermark.opacity === "number" ? watermark.opacity : undefined;
  const diagonal = typeof watermark.diagonal === "boolean" ? watermark.diagonal : undefined;
  if (text === undefined && config.draftStamp !== true) {
    return undefined;
  }
  return {
    ...(text === undefined ? {} : { watermarkText: text }),
    ...(opacity === undefined ? {} : { watermarkOpacity: opacity }),
    ...(diagonal === undefined ? {} : { watermarkDiagonal: diagonal }),
    ...(config.draftStamp ? { draftStamp: true } : {}),
  };
}

function layoutOf(config: DesignerConfig): PayslipPayload["layout"] {
  if (config.layout === null) {
    return undefined;
  }
  return { sections: config.layout.sections as never };
}

async function designerConfigFor(
  docType: PrintDocType,
): Promise<DesignerConfig> {
  const rows = await store.listDesignerTemplates();
  const row = rows.find((candidate) => candidate.docType === docType);
  if (row === undefined) {
    return DEFAULT_CONFIG;
  }
  return {
    layout: row.layout,
    watermark: row.watermark,
    draftStamp: row.draftStamp,
    barcodeQr: row.barcodeQr,
  };
}

/** The payroll seam's slip → the payslip payload (the frozen snapshot
 * strings verbatim — zero parallel computation). */
function payslipPayload(
  locale: "ar" | "en",
  tenantName: string,
  config: DesignerConfig,
  run: {
    readonly runNo: string | null;
    readonly periodName: string;
  },
  slip: {
    readonly employee: { readonly code: string; readonly name: string; readonly nameAr: string | null };
    readonly gross: string;
    readonly deductions: string;
    readonly net: string;
    readonly employerContributions: string;
    readonly components: readonly { readonly key: string; readonly kind: string; readonly computed: string }[];
    readonly loanDeductions: readonly { readonly amount: string }[];
  },
  qrImageUri: string | undefined,
  tafqeet: PrintTafqeet | undefined,
): PayslipPayload {
  const earnings = slip.components
    .filter((component) => component.kind !== "DEDUCTION")
    .map((component) => ({ label: component.key, amount: component.computed }));
  const deductions = [
    ...slip.components
      .filter((component) => component.kind === "DEDUCTION")
      .map((component) => ({ label: component.key, amount: component.computed })),
    ...slip.loanDeductions.map((loan) => ({
      label: locale === "ar" ? "قسط قرض" : "Loan installment",
      amount: loan.amount,
    })),
  ];
  const barcodeEnabled = config.barcodeQr?.enabled === true;
  return {
    template: "a4-payslip",
    locale,
    title: { ar: "كشف راتب", en: "Payslip" },
    runNo: run.runNo,
    periodName: run.periodName,
    branding: { tenantName },
    employee: {
      code: slip.employee.code,
      fullName: locale === "ar" && slip.employee.nameAr !== null ? slip.employee.nameAr : slip.employee.name,
    },
    earnings,
    deductions,
    totals: {
      gross: slip.gross,
      deductions: slip.deductions,
      net: slip.net,
    },
    employerContributions: slip.employerContributions,
    ...(barcodeEnabled && qrImageUri !== undefined ? { qrImageUri } : {}),
    ...(tafqeet === undefined ? {} : { tafqeet }),
    ...(overlayOf(config) === undefined ? {} : { overlay: overlayOf(config) }),
    ...(layoutOf(config) === undefined ? {} : { layout: layoutOf(config) }),
  };
}

async function renderPayslipHtml(
  payouts: PayoutService,
  runId: string,
  employeeId: string | undefined,
  locale: "ar" | "en",
): Promise<{ html: string; slipCount: number; employeeCode: string }> {
  const batch = await payouts.payslips(runId, locale);
  const slips = batch.slips.filter(
    (slip) => employeeId === undefined || slip.employee.id === employeeId,
  );
  if (slips.length === 0) {
    throw new PrintStudioNotFoundError(
      employeeId === undefined
        ? "the payroll run has no payslip lines"
        : "the payroll run has no payslip for this employee",
    );
  }
  const config = await designerConfigFor("payslip");
  const tenantName = await store.ownTenantName();
  const first = slips[0];
  if (first === undefined) {
    throw new PrintStudioNotFoundError(
      employeeId === undefined
        ? "the payroll run has no payslip lines"
        : "the payroll run has no payslip for this employee",
    );
  }
  const barcodeEnabled = config.barcodeQr?.enabled === true;
  let qrImageUri: string | undefined;
  if (barcodeEnabled) {
    // The verification payload — the paper's own scannable identity (the
    // PHASE-037 renderer, render-at-print ONLY — never persisted).
    qrImageUri = await qrDataUri(
      `PAYSLIP|${batch.run.runNo ?? batch.run.id}|${first.employee.code}|${first.net}`,
    );
  }
  const payload = payslipPayload(
    locale,
    tenantName,
    config,
    { runNo: batch.run.runNo, periodName: batch.run.periodName },
    first,
    qrImageUri,
    await tafqeetLineFor(first.net),
  );
  return {
    html: renderPayslip(payload),
    slipCount: slips.length,
    employeeCode: first.employee.code,
  };
}

// ---------------------------------------------------------------------------
// The register (FD-25/FD-26) + the PDF (FD-27)
// ---------------------------------------------------------------------------

function parseEventKind(kind: unknown): PrintEventKind {
  if (typeof kind !== "string" || !(PRINT_EVENT_KINDS as readonly string[]).includes(kind)) {
    throw new PrintStudioInvalidError(
      `kind must be one of: ${PRINT_EVENT_KINDS.join(", ")}`,
    );
  }
  return kind as PrintEventKind;
}

export async function recordEvent(
  tenantId: string,
  actorId: string,
  input: {
    readonly kind?: unknown;
    readonly documentType?: unknown;
    readonly documentId?: unknown;
    readonly reason?: unknown;
    readonly pages?: unknown;
    readonly metadata?: unknown;
  },
): Promise<string> {
  const kind = parseEventKind(input.kind);
  if (typeof input.documentType !== "string" || input.documentType.length < 2 || input.documentType.length > 60) {
    throw new PrintStudioInvalidError("documentType must be 2..60 characters");
  }
  const documentId =
    input.documentId === undefined || input.documentId === null
      ? null
      : requireUuid("documentId", input.documentId);
  // THE REPRINT FLOOR (FD-26 — the 0223 CHECK's own band, mirrored at
  // the service BEFORE the write): a reprint REQUIRES a reason.
  if (kind === "REPRINT") {
    if (typeof input.reason !== "string" || input.reason.trim().length < PRINT_REASON_MIN || input.reason.length > PRINT_REASON_MAX) {
      throw new PrintStudioInvalidError(
        `a reprint requires a reason of ${PRINT_REASON_MIN}..${PRINT_REASON_MAX} characters (the audit log's own letter)`,
      );
    }
  }
  const pages =
    input.pages === undefined || input.pages === null
      ? null
      : typeof input.pages === "number" && Number.isInteger(input.pages) && input.pages > 0
        ? input.pages
        : null;
  const metadata =
    typeof input.metadata === "object" && input.metadata !== null && !Array.isArray(input.metadata)
      ? (input.metadata as Record<string, unknown>)
      : {};
  return store.insertPrintEvent({
    tenantId,
    printedBy: actorId,
    kind,
    documentType: input.documentType,
    documentId,
    reason: typeof input.reason === "string" && input.reason.trim().length > 0 ? input.reason.trim() : null,
    pages,
    metadata,
  });
}

export async function listEvents(
  documentType: string | undefined,
  documentId: string | undefined,
): Promise<store.PrintEventRow[]> {
  if (documentId !== undefined) {
    requireUuid("documentId", documentId);
  }
  return store.listPrintEvents(documentType, documentId, PRINT_EVENTS_PAGE_MAX);
}

// ---------------------------------------------------------------------------
// The label templates floor (FD-29)
// ---------------------------------------------------------------------------

export interface UpsertLabelInput {
  readonly code?: unknown;
  readonly name?: unknown;
  readonly nameAr?: unknown;
  readonly paper?: unknown;
  readonly barcodeKind?: unknown;
  readonly widthMm?: unknown;
  readonly heightMm?: unknown;
  readonly columnsPerRow?: unknown;
  readonly fields?: unknown;
  readonly note?: unknown;
}

function validateLabelInput(input: UpsertLabelInput): store.UpsertLabelTemplateInput {
  if (typeof input.code !== "string" || input.code.length < 1 || input.code.length > 60) {
    throw new PrintStudioInvalidError("code must be 1..60 characters");
  }
  if (typeof input.name !== "string" || input.name.length < 1 || input.name.length > 200) {
    throw new PrintStudioInvalidError("name must be 1..200 characters");
  }
  if (input.nameAr !== undefined && input.nameAr !== null && typeof input.nameAr !== "string") {
    throw new PrintStudioInvalidError("nameAr must be a string or null");
  }
  if (typeof input.paper !== "string" || !(LABEL_PAPERS as readonly string[]).includes(input.paper)) {
    throw new PrintStudioInvalidError(`paper must be one of: ${LABEL_PAPERS.join(", ")}`);
  }
  if (
    typeof input.barcodeKind !== "string" ||
    !(LABEL_BARCODE_KINDS as readonly string[]).includes(input.barcodeKind)
  ) {
    throw new PrintStudioInvalidError(`barcodeKind must be one of: ${LABEL_BARCODE_KINDS.join(", ")}`);
  }
  const DIM_RE = /^\d+(\.\d{1,2})?$/;
  const width = input.widthMm === undefined || input.widthMm === null ? "50" : String(input.widthMm);
  const height = input.heightMm === undefined || input.heightMm === null ? "30" : String(input.heightMm);
  if (!DIM_RE.test(width) || Number(width) <= 0 || Number(width) > 500) {
    throw new PrintStudioInvalidError("widthMm must be a positive number ≤ 500");
  }
  if (!DIM_RE.test(height) || Number(height) <= 0 || Number(height) > 500) {
    throw new PrintStudioInvalidError("heightMm must be a positive number ≤ 500");
  }
  if (input.paper === "CUSTOM" && (input.widthMm === undefined || input.heightMm === undefined)) {
    throw new PrintStudioInvalidError("a CUSTOM paper requires widthMm and heightMm (the CHECK's own letter)");
  }
  const columnsPerRow =
    input.columnsPerRow === undefined || input.columnsPerRow === null ? 1 : input.columnsPerRow;
  if (typeof columnsPerRow !== "number" || !Number.isInteger(columnsPerRow) || columnsPerRow < 1 || columnsPerRow > 8) {
    throw new PrintStudioInvalidError("columnsPerRow must be an integer 1..8");
  }
  if (typeof input.fields !== "object" || input.fields === null || Array.isArray(input.fields)) {
    throw new PrintStudioInvalidError("fields must be a JSON object");
  }
  for (const [key, value] of Object.entries(input.fields as Record<string, unknown>)) {
    if (!(LABEL_FIELD_KEYS as readonly string[]).includes(key)) {
      throw new PrintStudioInvalidError(
        `unknown fields key "${key}" — the legal keys: ${LABEL_FIELD_KEYS.join(", ")}`,
      );
    }
    if (typeof value !== "boolean") {
      throw new PrintStudioInvalidError(`fields.${key} must be a boolean (the field prints or not)`);
    }
  }
  if (input.note !== undefined && input.note !== null && (typeof input.note !== "string" || input.note.length > 500)) {
    throw new PrintStudioInvalidError("note must be a string ≤ 500 characters or null");
  }
  return {
    tenantId: store.currentTenantId(),
    createdBy: null,
    code: input.code,
    name: input.name,
    nameAr: typeof input.nameAr === "string" ? input.nameAr : null,
    paper: input.paper,
    barcodeKind: input.barcodeKind,
    widthMm: width,
    heightMm: height,
    columnsPerRow,
    fields: input.fields as Record<string, unknown>,
    note: typeof input.note === "string" ? input.note : null,
  };
}

export interface PayslipRenderInput {
  readonly runId?: unknown;
  readonly employeeId?: unknown;
  readonly locale?: unknown;
  readonly kind?: unknown;
  readonly reason?: unknown;
}

export interface PayslipBatchInput {
  readonly runId?: unknown;
  readonly locale?: unknown;
}

export interface PayslipPdfInput {
  readonly runId?: unknown;
  readonly employeeId?: unknown;
  readonly locale?: unknown;
}

/** The DI wrapper (the pure functions stay unit-testable) */
@Injectable()
export class PrintStudioService {
  constructor(@Inject(PayoutService) private readonly payouts: PayoutService) {}

  async listTemplates(): Promise<store.DesignerTemplateRow[]> {
    return listTemplates();
  }

  async upsertTemplate(
    tenantId: string,
    docType: string,
    input: UpsertTemplateInput,
  ): Promise<store.DesignerTemplateRow> {
    return upsertTemplate(tenantId, docType, input);
  }

  /** The payslip preview/print render (FD-23) — the record's own view
   * key at the seam (the W-216 record-read law). Records the PRINT act
   * on the register when `record` is a kind. */
  async payslipRender(
    gate: {
      readonly tenantId: string;
      readonly actorId: string;
      readonly permissions: ReadonlySet<string>;
    },
    input: PayslipRenderInput,
  ): Promise<{ html: string; employeeCode: string }> {
    if (!gate.permissions.has(PAYSLIP_VIEW_KEY)) {
      throw new PrintStudioForbiddenError(
        "the payslip render requires payroll.employees.view (the payslips read's own key)",
      );
    }
    const runId = requireUuid("runId", input.runId);
    const employeeId =
      input.employeeId === undefined || input.employeeId === null
        ? undefined
        : requireUuid("employeeId", input.employeeId);
    const locale = parseLocale(input.locale ?? "ar");
    const rendered = await renderPayslipHtml(this.payouts, runId, employeeId, locale);
    if (input.kind !== undefined && input.kind !== null) {
      await recordEvent(gate.tenantId, gate.actorId, {
        kind: input.kind,
        documentType: "payslip",
        documentId: runId,
        reason: input.reason,
        pages: null,
        metadata: { employeeId: employeeId ?? null, employeeCode: rendered.employeeCode },
      });
    }
    return { html: rendered.html, employeeCode: rendered.employeeCode };
  }

  /** The batch bundle (FD-25): the run's every-employee payslips — one
   * page-break-joined HTML, ONE print dialog, the BATCH event. */
  async payslipBatch(
    gate: {
      readonly tenantId: string;
      readonly actorId: string;
      readonly permissions: ReadonlySet<string>;
    },
    input: PayslipBatchInput,
  ): Promise<{ html: string; count: number }> {
    if (!gate.permissions.has(PAYSLIP_VIEW_KEY)) {
      throw new PrintStudioForbiddenError(
        "the payslip batch requires payroll.employees.view (the payslips read's own key)",
      );
    }
    const runId = requireUuid("runId", input.runId);
    const locale = parseLocale(input.locale ?? "ar");
    const batch = await this.payouts.payslips(runId, locale);
    if (batch.slips.length === 0) {
      throw new PrintStudioNotFoundError("the payroll run has no payslip lines");
    }
    const config = await designerConfigFor("payslip");
    const tenantName = await store.ownTenantName();
    const run = { runNo: batch.run.runNo, periodName: batch.run.periodName };
    const pages: string[] = [];
    for (const slip of batch.slips) {
      const qrImageUri =
        config.barcodeQr?.enabled === true
          ? await qrDataUri(`PAYSLIP|${run.runNo ?? runId}|${slip.employee.code}|${slip.net}`)
          : undefined;
      pages.push(
        renderPayslip(
          payslipPayload(locale, tenantName, config, run, slip, qrImageUri, await tafqeetLineFor(slip.net)),
        ),
      );
    }
    await recordEvent(gate.tenantId, gate.actorId, {
      kind: "BATCH",
      documentType: "payslip",
      documentId: runId,
      reason: null,
      pages: null,
      metadata: { count: pages.length, employeeCodes: batch.slips.map((slip) => slip.employee.code) },
    });
    return {
      html: pages.join('<div style="page-break-after: always; break-after: page;"></div>'),
      count: pages.length,
    };
  }

  /** The PDF export (FD-27): the render engine over the SAME template
   * render — the print-to-PDF path; the page count is the ENGINE's own. */
  async payslipPdf(
    gate: {
      readonly tenantId: string;
      readonly actorId: string;
      readonly permissions: ReadonlySet<string>;
    },
    input: PayslipPdfInput,
  ): Promise<{ pdf: Buffer; pages: number; employeeCode: string }> {
    if (!gate.permissions.has(PAYSLIP_VIEW_KEY)) {
      throw new PrintStudioForbiddenError(
        "the payslip PDF requires payroll.employees.view (the payslips read's own key)",
      );
    }
    const runId = requireUuid("runId", input.runId);
    const employeeId =
      input.employeeId === undefined || input.employeeId === null
        ? undefined
        : requireUuid("employeeId", input.employeeId);
    const locale = parseLocale(input.locale ?? "ar");
    const rendered = await renderPayslipHtml(this.payouts, runId, employeeId, locale);
    const { pageFooterTemplate } = await import("@erp/ui/print");
    const output = await getRenderEngine().render({
      html: rendered.html,
      options: {
        format: "A4",
        locale,
        footerTemplate: pageFooterTemplate(locale),
        timeoutMs: 60_000,
      },
    });
    await recordEvent(gate.tenantId, gate.actorId, {
      kind: "PDF_EXPORT",
      documentType: "payslip",
      documentId: runId,
      reason: null,
      pages: output.pages,
      metadata: { employeeId: employeeId ?? null, employeeCode: rendered.employeeCode },
    });
    return { pdf: output.pdf, pages: output.pages, employeeCode: rendered.employeeCode };
  }

  async listEvents(
    documentType: string | undefined,
    documentId: string | undefined,
  ): Promise<store.PrintEventRow[]> {
    return listEvents(documentType, documentId);
  }

  async recordEvent(
    tenantId: string,
    actorId: string,
    input: Parameters<typeof recordEvent>[2],
  ): Promise<string> {
    return recordEvent(tenantId, actorId, input);
  }

  async listLabels(): Promise<store.LabelTemplateRow[]> {
    return store.listLabelTemplates();
  }

  async upsertLabel(input: UpsertLabelInput): Promise<store.LabelTemplateRow> {
    return store.upsertLabelTemplate(validateLabelInput(input));
  }

  async deleteLabel(tenantId: string, id: string): Promise<boolean> {
    return store.deleteLabelTemplate(tenantId, requireUuid("id", id));
  }
}
