/**
 * PHASE-062 (W-218 — T-10, D-09): THE PRINT-STUDIO REGISTRY — the pure
 * doc-type/section/floor tables the designer's validation and the render
 * composition read (CR-32 — FD-21…FD-29). ZERO I/O: the service and the
 * web console import the same registry, so the designer's section list
 * can never diverge from the renderer's own keys.
 *
 * THE DOC TYPES (the 0223 CHECK's own five — print_templates.doc_type):
 * invoice · receipt · cheque · statement · payslip (FD-23's missing
 * template). Every doc type names its TEMPLATE (the @erp/ui/print
 * generator the render composes — the phase doc's own law: templates
 * render through the EXISTING print pipeline, never beside it) and its
 * MOVABLE SECTION KEYS (the layout jsonb's legal keys — an unknown key
 * refuses at the service floor, never a silently-dead section).
 */

/** The five designer doc types (the 0223 CHECK, verbatim). */
export const PRINT_DOC_TYPES = ["invoice", "receipt", "cheque", "statement", "payslip"] as const;

export type PrintDocType = (typeof PRINT_DOC_TYPES)[number];

/** The per-doc-type shape: the render's template key + the movable
 * sections (the layout jsonb's legal keys, in the template's own
 * default order). */
export interface PrintDocTypeShape {
  /** The @erp/ui/print generator the render composes. */
  readonly template: "a4-document" | "a4-payslip" | "receipt-80";
  /** The layout jsonb's legal section keys (the template's own order). */
  readonly sections: readonly string[];
}

const RECEIPT_SECTIONS: readonly string[] = [];

/** PHASE-063 (W-235 — T-05, DF-03): THE TAFQEET BLOCK — the movable
 * `tafqeet` section key every MONEY doc type's block palette carries
 * (the master plan's own words: "the Tafqeet block in the 062
 * designer's block palette"). The narration block renders between the
 * totals and the qr on the A4 family's own default order; the tenant
 * re-orders/hides it like any movable section. THE RECEIPT EXCEPTION
 * (disclosed): the thermal roll keeps the W-200 fixed-layout law — no
 * movable sections at all, the narration is a FIXED line on the roll
 * (the render's own line), so RECEIPT_SECTIONS stays empty here.
 *
 * THE CHEQUE SIGN-OFF BINDING (D-04 + the phase doc §7's own risk law
 * + the W-234 sign-off record audit-evidence/phase063-plan/
 * w234-tafqeet-signoff.md §6): the cheque is the LEGAL-ADJACENT
 * plane — its narration is the legal «فقط … لا غير» form. While the
 * record is PENDING the cheque print plane renders NO narration at
 * all (the record's own words: "the legal-adjacent cheque print plane
 * renders the narration while the record is PENDING only per the
 * owner's explicit call" — no such call exists): the block is
 * REGISTERED here (the tenant designs it) but the render seam gates
 * it on TAFQEET_REVIEW_STATUS, so it only renders once the record
 * flips to REVIEWED (the sign-off protocol's own same-commit flip).
 * The non-cheque money surfaces render the BARE words form with the
 * pending notice (the honest disclosure), never the legal framing. */
const TAFQEET_SECTION = "tafqeet";

export const PRINT_DOC_TYPE_SHAPES: Readonly<Record<PrintDocType, PrintDocTypeShape>> = Object.freeze({
  invoice: {
    template: "a4-document",
    sections: ["parties", "lines", "totals", TAFQEET_SECTION, "qr", "legal"],
  },
  // The receipt roll: a fixed thermal layout (the W-200 builder's own
  // letter — the roll has no movable A4 sections; the designer's
  // receipt config is the overlay plane: the draft stamp + the QR
  // payload — the watermark never rides a thermal roll). W-235: the
  // Tafqeet narration is a FIXED line on the roll (the payload member),
  // never a movable block — the same fixed-layout law.
  receipt: {
    template: "receipt-80",
    sections: RECEIPT_SECTIONS,
  },
  cheque: {
    template: "a4-document",
    // W-235: the tafqeet block is REGISTERED (the tenant designs its
    // placement) — but the CHEQUE RENDER SEAM gates it on the sign-off
    // record (the comment block above): while PENDING the legal form
    // never renders.
    sections: ["parties", "lines", "totals", TAFQEET_SECTION, "legal"],
  },
  statement: {
    template: "a4-document",
    sections: ["parties", "lines", "totals", TAFQEET_SECTION, "qr", "legal"],
  },
  // FD-23 — THE PAYSLIP: the audit's missing template. W-235: the
  // tafqeet block rides the payslip's own palette (after the totals).
  payslip: {
    template: "a4-payslip",
    sections: ["employee", "components", "totals", TAFQEET_SECTION, "contributions", "qr", "legal"],
  },
});

/** THE WATERMARK FLOOR (FD-24 — the print-css layer's own band): the
 * text 1..60 chars, the opacity 0.05..0.40 (the legibility band — a
 * fainter band vanishes on paper, a denser one drowns the figures). */
export const WATERMARK_TEXT_MIN = 1;
export const WATERMARK_TEXT_MAX = 60;
export const WATERMARK_OPACITY_MIN = 0.05;
export const WATERMARK_OPACITY_MAX = 0.4;

/** THE BARCODE/QR BLOCK (FD-28 — building on PHASE-037's scannable QR):
 * the A4 templates' QR block toggle — { enabled: boolean }; the payload
 * member (qrImageUri) is the render-time truth, pre-rendered by the
 * caller (the templates never compute). */
export interface BarcodeQrConfig {
  readonly enabled: boolean;
}

/** THE PRINT EVENT KINDS (the 0223 CHECK, verbatim): the append-only
 * register's own five — a REPRINT REQUIRES a reason (the audit log's own
 * letter, FD-26). */
export const PRINT_EVENT_KINDS = ["PRINT", "REPRINT", "BATCH", "PDF_EXPORT", "LABEL"] as const;

export type PrintEventKind = (typeof PRINT_EVENT_KINDS)[number];

/** The reason floor on every kind that carries one (2..500 — the 0223
 * CHECK's own band, mirrored at the service before the write). */
export const PRINT_REASON_MIN = 2;
export const PRINT_REASON_MAX = 500;

/** The register's scan bound (the console's page — the OA-06 index
 * ix_print_events_tenant_document is the probe's own path). */
export const PRINT_EVENTS_PAGE_MAX = 100;

/** THE LABEL TEMPLATES (FD-29): the paper kinds + the barcode kinds
 * (the 0223 CHECKs, verbatim) — the web console's pickers read the same
 * registry so a form can never offer the DB's own refusal. */
export const LABEL_PAPERS = ["LABEL_50x30", "LABEL_60x40", "LABEL_100x50", "CUSTOM"] as const;
export const LABEL_BARCODE_KINDS = ["CODE128", "EAN13", "QR"] as const;

export type LabelPaper = (typeof LABEL_PAPERS)[number];
export type LabelBarcodeKind = (typeof LABEL_BARCODE_KINDS)[number];

/** The label field mapping's legal keys (the fields jsonb): the line a
 * row's own value feeds — an unknown key refuses typed (the overrides'
 * supported-key whitelist law, the W-202 precedent). */
export const LABEL_FIELD_KEYS = ["code", "name", "nameAr", "price", "sku", "barcode"] as const;

export type LabelFieldKey = (typeof LABEL_FIELD_KEYS)[number];

export function isPrintDocType(value: string): value is PrintDocType {
  return (PRINT_DOC_TYPES as readonly string[]).includes(value);
}
