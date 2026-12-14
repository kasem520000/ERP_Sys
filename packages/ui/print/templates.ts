/**
 * PHASE-013 T11 · the four versioned base print templates
 * (PRINTING_AND_EXPORT §1): pure HTML-string generators — the SAME payload
 * renders in the web PrintPreview (iframe srcDoc) and in the server
 * Chromium PDF (ADR-0011: screen preview = paper; no template ever
 * fetches data — data arrives as a typed payload).
 *
 * RTL rules (binding): receipts default RTL; Western digits LTR-isolated
 * (`.num` + tabular-nums — digit order never mirrors); QR/barcode blocks
 * physical; page numbers physical bottom-start (Chromium footer template,
 * set per run locale); logical CSS properties only.
 */

import { printCss as buildPrintCss, PRINT_CSS_VERSION as CSS_VERSION } from "./print-css";

export interface BilingualText {
  readonly ar: string;
  readonly en: string;
}

export interface PrintBranding {
  readonly tenantName: string;
  readonly tenantNameAr?: string;
  readonly logoDataUri?: string;
  readonly addressLine?: string;
  readonly phone?: string;
}

export interface LegalFooter {
  readonly legalName: string;
  readonly vatRegNo?: string;
  readonly notices: readonly string[];
}

/** PHASE-062 (W-218 — T-10, FD-24): the print overlay config — the
 * watermark band (text/opacity/diagonal — the DESIGNER's stored config
 * rides the print_templates.watermark jsonb) + the DRAFT stamp toggle
 * (print_templates.draft_stamp). Pure presentation data: templates never
 * compute, the caller (the studio service) validates the band. */
export interface PrintOverlay {
  /** 1..60 chars — the watermark band's own text. */
  readonly watermarkText?: string;
  /** The 0.05..0.40 band (the service floor) — undefined falls to 0.12. */
  readonly watermarkOpacity?: number;
  /** Diagonal (rotated -45deg) vs straight — the FD-24 config axis. */
  readonly watermarkDiagonal?: boolean;
  /** The bordered DRAFT stamp (the draft document's own law). */
  readonly draftStamp?: boolean;
}

/** PHASE-062 (W-218 — T-10, FD-21/FD-22): the designer's LAYOUT — the
 * section order/visibility over a template's own fixed section keys
 * (print_templates.layout jsonb). The doc header (title + docNo) stays
 * pinned FIRST always — the paper's identity block — and every listed
 * section renders in the caller's `order` ascending; an absent section
 * key keeps the template's own default position/visibility. */
export interface PrintLayout {
  readonly sections: Readonly<Record<string, { readonly visible: boolean; readonly order: number }>>;
}

/** The overlay's HTML — the fixed watermark band + the DRAFT stamp
 * (PHASE-062 W-218, FD-24). Rendered as the document's LAST body blocks:
 * fixed placement paints above the static flow in every engine (the
 * browser preview and the Chromium PDF — ADR-0011's same-document law). */
function overlayBlocks(overlay: PrintOverlay | undefined): string {
  if (overlay === undefined) return "";
  const parts: string[] = [];
  if (overlay.watermarkText !== undefined && overlay.watermarkText !== "") {
    const opacity = overlay.watermarkOpacity ?? 0.12;
    const rotate = overlay.watermarkDiagonal === false ? "none" : "rotate(-45deg)";
    parts.push(
      `<div class="print-watermark"><span style="font-size: 90pt; font-weight: 700; opacity: ${opacity}; transform: ${rotate}; letter-spacing: 8pt;">${esc(overlay.watermarkText)}</span></div>`,
    );
  }
  if (overlay.draftStamp === true) {
    parts.push(`<div class="print-draft-stamp">DRAFT</div>`);
  }
  return parts.join("");
}

/** The designer's layout fold (PHASE-062 W-218, FD-21/FD-22): the
 * template's own section builders re-ordered/filtered per the layout
 * jsonb — undefined keys keep their default, the ordered keys render by
 * ascending `order`, an invisible section renders NOTHING. The doc
 * header stays pinned first (the identity block never moves). */
function layoutSections(
  layout: PrintLayout | undefined,
  defaults: readonly { key: string; html: string }[],
): string {
  // The undefined-layout join is "\n" — the v2 body's own separators
  // reproduced byte-identically (an empty section keeps its newline).
  if (layout === undefined) return defaults.map((section) => section.html).join("\n");
  const state = layout.sections;
  const kept = defaults.filter((section) => {
    const entry = state[section.key];
    return entry === undefined ? true : entry.visible;
  });
  const ordered = [...kept].sort((a, b) => {
    const orderA = state[a.key]?.order ?? Number.MAX_SAFE_INTEGER;
    const orderB = state[b.key]?.order ?? Number.MAX_SAFE_INTEGER;
    return orderA - orderB;
  });
  return ordered.map((section) => section.html).join("\n");
}

export interface A4DocumentPayload {
  readonly template: "a4-document";
  readonly locale: "ar" | "en";
  readonly title: BilingualText;
  readonly docNo: string;
  readonly docDate: string;
  readonly branding: PrintBranding;
  readonly parties: readonly { readonly label: BilingualText; readonly lines: readonly string[] }[];
  readonly columns: readonly { readonly label: BilingualText; readonly numeric?: boolean }[];
  readonly rows: readonly (readonly (string | null)[])[];
  readonly totals: readonly { readonly label: BilingualText; readonly amount: string; readonly isCheck?: boolean }[];
  /** Pre-computed tafqit (amountToWords) — templates never compute. */
  readonly amountInWords?: string;
  readonly legalFooter?: LegalFooter;
  /** PHASE-037 (H-02): the PRE-RENDERED QR image (a data URI over the
   * stored TLV payload) — templates never compute a QR; the caller
   * renders at print time (OA-06). Printed invoices become scannable. */
  readonly qrImageUri?: string;
  /** PHASE-062 (W-218 — T-10): the designer's watermark/DRAFT-stamp
   * overlay (FD-24) — undefined renders no overlay (every existing
   * caller's byte-identical default). */
  readonly overlay?: PrintOverlay;
  /** PHASE-062 (W-218 — T-10): the designer's section order/visibility
   * (FD-21/FD-22) — undefined keeps the template's own fixed order. */
  readonly layout?: PrintLayout;
}

export interface A4ReportPayload {
  readonly template: "a4-report";
  readonly locale: "ar" | "en";
  readonly title: BilingualText;
  readonly parameterSummary: readonly string[];
  readonly branding: PrintBranding;
  readonly columns: readonly { readonly label: BilingualText; readonly numeric?: boolean }[];
  readonly groups: readonly { readonly key: string; readonly label: BilingualText }[];
  readonly rows: readonly {
    readonly values: readonly (string | null)[];
    readonly groupKey?: string;
    readonly numeric?: boolean;
  }[];
  readonly totals: readonly { readonly label: BilingualText; readonly amount: string; readonly isCheck?: boolean }[];
  readonly assertions: readonly { readonly id: string; readonly status: "PASS" | "FAIL" }[];
  readonly asOf?: string;
  readonly computedAt: string;
}

export interface ReceiptPayload {
  readonly template: "receipt-80" | "receipt-58";
  readonly locale: "ar" | "en";
  readonly merchantName: string;
  readonly merchantVat?: string;
  readonly docNo: string;
  readonly cashier?: string;
  readonly shift?: string;
  readonly terminal?: string;
  readonly items: readonly { readonly name: string; readonly qty: string; readonly price: string; readonly total: string }[];
  readonly totals: readonly { readonly label: string; readonly amount: string }[];
  readonly paymentMethod: string;
  /** PHASE-037 (H-02): the PRE-RENDERED QR image (data URI) replacing the
   * old `[QR]` text placeholder — the printed receipt is scannable by the
   * ZATCA reader. `qrPayload` (raw text) remains for offline receipts
   * that carry no image yet (PENDING_SYNC — the payload exists only
   * server-side after the post stamps it). */
  readonly qrImageUri?: string;
  readonly qrPayload?: string;
  readonly offlineNo?: string;
  readonly legalLine?: string;
  readonly condensed?: boolean;
}

export const PRINT_TEMPLATE_VERSIONS: Readonly<Record<string, number>> = Object.freeze({
  // PHASE-037 (H-02): a4-document + the two receipts gain the QR image
  // block (the pre-rendered data-URI <img>) — v1 → v2 for the three
  // invoice-bearing templates; a4-report is untouched (v1).
  // PHASE-062 (W-218 — T-10, FD-21/FD-22/FD-23/FD-24): a4-document v2 → v3
  // gains the OPTIONAL overlay (watermark + DRAFT stamp) + layout (section
  // order/visibility) members — additive, undefined = the v2 render
  // byte-identical; the payslip template enters at v1.
  "a4-document": 3,
  "a4-report": 1,
  "receipt-80": 2,
  "receipt-58": 2,
  // PHASE-048 (W-13 — T-16, D-14): the three bilingual contracting
  // templates (the pure generators in contracting-templates.ts) — v1
  // at introduction; additive registry keys, the base four unchanged.
  "a4-progress-certificate": 1,
  "a4-sub-certificate": 1,
  "a4-retention-statement": 1,
  // PHASE-062 (W-218 — T-10, FD-23): THE PAYSLIP TEMPLATE — the audit's
  // missing template; the payroll run's payslip through the designer's
  // payslip doc-type.
  "a4-payslip": 1,
});

/**
 * PHASE-037 (H-02): the QR image block — a real scannable <img> over the
 * pre-rendered data URI. Physical block (the RTL rules: QR never
 * mirrors); the sizing budget keeps it ≈25mm on A4 / 80mm rolls.
 */
function qrImageBlock(qrImageUri: string | undefined, locale: "ar" | "en"): string {
  if (qrImageUri === undefined) return "";
  const caption = locale === "ar"
    ? "امسح رمز الاستجابة السريعة وفق نظام الفوترة الإلكترونية"
    : "Scan the ZATCA e-invoicing QR";
  return `<div style="text-align: center; margin-block: 2mm;" dir="ltr">` +
    `<img src="${qrImageUri}" alt="${esc(caption)}" width="96" height="96" ` +
    `style="inline-size: 25mm; max-inline-size: 30mm; block-size: auto; image-rendering: pixelated;">` +
    `</div>`;
}

/** Escape a raw string for safe HTML interpolation (PHASE-048 W-13:
 * exported for the contracting templates — the same escaper, one law). */
export function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Pick the locale's side of a bilingual label (PHASE-048 W-13:
 * exported for the contracting templates). */
export function pick(text: BilingualText, locale: "ar" | "en"): string {
  return esc(locale === "ar" ? text.ar : text.en);
}

/** The html document wrapper (PHASE-048 W-13: exported for the
 * contracting templates — the same wrapper, one law). */
export function htmlDocument(locale: "ar" | "en", title: string, body: string, css: string): string {
  return `<!DOCTYPE html>
<html lang="${locale}" dir="${locale === "ar" ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<style>${css}</style>
</head>
<body>
${body}
</body>
</html>`;
}

/** The Chromium footer template: physical bottom-start page numbers. */
export function pageFooterTemplate(locale: "ar" | "en"): string {
  const label = locale === "ar" ? "صفحة" : "Page";
  return `<div style="font-family: 'IBM Plex Mono', monospace; font-size: 8pt; width: 100%; padding-inline: 14mm; display: flex; justify-content: space-between;">
<span>${label} <span class="pageNumber"></span>/<span class="totalPages"></span></span>
<span style="font-variant-numeric: tabular-nums;"></span>
</div>`;
}

// ---------------------------------------------------------------------------
// a4-document — invoices, notes, statements, vouchers
// ---------------------------------------------------------------------------

export function renderA4Document(payload: A4DocumentPayload): string {
  const locale = payload.locale;
  const parties = payload.parties
    .map(
      (party) => `<div class="party"><h2>${pick(party.label, locale)}</h2>${party.lines
        .map((line) => `<div>${esc(line)}</div>`)
        .join("")}</div>`,
    )
    .join("");
  const head = payload.columns
    .map((column) => `<th${column.numeric ? ' class="numeric"' : ""}>${pick(column.label, locale)}</th>`)
    .join("");
  const body = payload.rows
    .map(
      (row) =>
        `<tr>${row
          .map((cell, index) => `<td${payload.columns[index]?.numeric ? ' class="numeric num"' : ""}>${cell === null ? "" : esc(cell)}</td>`)
          .join("")}</tr>`,
    )
    .join("");
  const totals = payload.totals
    .map(
      (total) =>
        `<tr${total.isCheck ? ' class="check"' : ""}><td>${pick(total.label, locale)}</td><td class="numeric num">${esc(total.amount)}</td></tr>`,
    )
    .join("");
  const legal = payload.legalFooter
    ? `<div class="legal-footer">
<div>${esc(payload.legalFooter.legalName)}</div>
${payload.legalFooter.vatRegNo ? `<div>الرقم الضريبي / VAT No.: <span class="num">${esc(payload.legalFooter.vatRegNo)}</span></div>` : ""}
${payload.legalFooter.notices.map((notice) => `<div>${esc(notice)}</div>`).join("")}
</div>`
    : "";
  const qr = qrImageBlock(payload.qrImageUri, locale);
  // PHASE-062 (W-218 — T-10, FD-21/FD-22): the movable sections — the
  // template's own fixed order (parties → lines → totals → qr → legal)
  // is the DEFAULT the designer's layout jsonb re-orders/hides. THE
  // HEADER-PINNED PARTIES LAW: with no layout entry for "parties" the
  // block renders INSIDE the doc-header exactly as v2 did (byte-
  // identical default — the break-inside: avoid family unchanged); an
  // explicit parties entry unpins it into the movable flow.
  const partiesEntry = payload.layout?.sections.parties;
  const partiesSection = `<div class="parties">${parties}</div>`;
  const sections: { key: string; html: string }[] = [];
  if (partiesEntry !== undefined) {
    sections.push({ key: "parties", html: partiesSection });
  }
  sections.push(
    {
      key: "lines",
      html: `<table>
  <thead><tr>${head}</tr></thead>
  <tbody>${body}</tbody>
</table>`,
    },
    {
      key: "totals",
      html: `<div class="totals avoid-break">
  <table>${totals}</table>
  ${payload.amountInWords ? `<div style="margin-block-start: 6pt;">${esc(payload.amountInWords)}</div>` : ""}
</div>`,
    },
    { key: "qr", html: qr },
    { key: "legal", html: legal },
  );
  const bodyHtml = `
<div class="doc-header">
  ${payload.branding.logoDataUri ? `<img src="${payload.branding.logoDataUri}" alt="" style="max-inline-size: 40mm;">` : ""}
  <div class="title">${pick(payload.title, locale)}</div>
  <div><span class="num">${esc(payload.docNo)}</span> — <span class="num">${esc(payload.docDate)}</span></div>
  ${partiesEntry === undefined ? partiesSection : ""}
</div>
${layoutSections(payload.layout, sections)}
${overlayBlocks(payload.overlay)}`;
  return htmlDocument(
    locale,
    `${payload.title.en} ${payload.docNo}`,
    bodyHtml,
    buildPrintCss({ size: "A4", margin: "16mm 14mm 18mm 14mm" }),
  );
}

// ---------------------------------------------------------------------------
// a4-report — statement/operational report prints
// ---------------------------------------------------------------------------

export function renderA4Report(payload: A4ReportPayload): string {
  const locale = payload.locale;
  const groupLabels = new Map(payload.groups.map((group) => [group.key, group.label]));
  const head = payload.columns
    .map((column) => `<th${column.numeric ? ' class="numeric"' : ""}>${pick(column.label, locale)}</th>`)
    .join("");
  const bodyRows: string[] = [];
  let lastGroup: string | undefined;
  for (const row of payload.rows) {
    if (row.groupKey !== undefined && row.groupKey !== lastGroup) {
      const label = groupLabels.get(row.groupKey);
      if (label !== undefined) {
        bodyRows.push(`<tr class="group-header"><td colspan="${payload.columns.length}">${pick(label, locale)}</td></tr>`);
      }
      lastGroup = row.groupKey;
    }
    bodyRows.push(
      `<tr>${row.values
        .map(
          (cell, index) =>
            `<td${payload.columns[index]?.numeric ? ' class="numeric num"' : ""}>${cell === null ? "" : esc(cell)}</td>`,
        )
        .join("")}</tr>`,
    );
  }
  const totals = payload.totals
    .map(
      (total) =>
        `<tr${total.isCheck ? ' class="check"' : ""}><td>${pick(total.label, locale)}</td><td class="numeric num">${esc(total.amount)}</td></tr>`,
    )
    .join("");
  const assertions = payload.assertions
    .map(
      (assertion) =>
        `<span class="${assertion.status === "PASS" ? "pass" : "fail"}">${esc(assertion.id)}: ${assertion.status === "PASS" ? "✔" : "✘"}</span>`,
    )
    .join(" &nbsp; ");
  const bodyHtml = `
<div class="doc-header">
  ${payload.branding.logoDataUri ? `<img src="${payload.branding.logoDataUri}" alt="" style="max-inline-size: 40mm;">` : ""}
  <div class="title">${pick(payload.title, locale)}</div>
  <div>${payload.parameterSummary.map((entry) => esc(entry)).join(" · ")}</div>
</div>
<table>
  <thead><tr>${head}</tr></thead>
  <tbody>${bodyRows.join("")}</tbody>
</table>
<div class="totals avoid-break"><table>${totals}</table></div>
<div class="assertions">${assertions}</div>
<div class="freshness">
  ${payload.asOf ? `${locale === "ar" ? "كما في" : "as of"} <span class="num">${esc(payload.asOf)}</span> · ` : ""}${locale === "ar" ? "وقت الاحتساب" : "computed at"} <span class="num">${esc(payload.computedAt)}</span>
</div>`;
  return htmlDocument(
    locale,
    `${payload.title.en}`,
    bodyHtml,
    buildPrintCss({ size: "A4", margin: "16mm 14mm 18mm 14mm" }),
  );
}

// ---------------------------------------------------------------------------
// receipt-80 / receipt-58 — POS roll prints (consumed by PHASE-016)
// ---------------------------------------------------------------------------

export function renderReceipt(payload: ReceiptPayload): string {
  const locale = payload.locale;
  const width = payload.template === "receipt-58" ? "58mm" : "80mm";
  const items = payload.items
    .map(
      (item) =>
        `<div class="row"><span>${esc(item.name)}</span><span class="num">${esc(item.qty)} × ${esc(item.price)} = ${esc(item.total)}</span></div>`,
    )
    .join("");
  const totals = payload.totals
    .map((total) => `<div class="row"><span>${esc(total.label)}</span><span class="num">${esc(total.amount)}</span></div>`)
    .join("");
  const qr = payload.qrImageUri !== undefined
    ? qrImageBlock(payload.qrImageUri, locale)
    : payload.qrPayload
      ? // Offline receipts (PENDING_SYNC): the payload exists only after
        // the server post stamps it — until then the raw text renders so
        // the operator sees the pending state (never a fake image).
        `<div style="text-align: center; margin-block: 2mm; font-size: 8pt; word-break: break-all;">${esc(payload.qrPayload)}</div>`
      : "";
  const offline =
    payload.offlineNo !== undefined
      ? `<div style="text-align: center;">OFF-<span class="num">${esc(payload.offlineNo)}</span> — بانتظار المزامنة / pending sync</div>`
      : "";
  const bodyHtml = `
<div style="text-align: center;">
  <div style="font-weight: 700; font-size: 11pt;">${esc(payload.merchantName)}</div>
  ${payload.merchantVat ? `<div>الرقم الضريبي / VAT: <span class="num">${esc(payload.merchantVat)}</span></div>` : ""}
  <div style="margin-block: 1mm;"><span class="num">${esc(payload.docNo)}</span></div>
  ${payload.cashier ? `<div>${esc(payload.cashier)}${payload.shift ? " · " + esc(payload.shift) : ""}${payload.terminal ? " · " + esc(payload.terminal) : ""}</div>` : ""}
</div>
<div class="items" style="margin-block: 2mm;">${items}</div>
<div style="border-block: 0.5pt dashed #666; margin-block: 1.5mm;"></div>
<div>${totals}</div>
<div style="margin-block-start: 1.5mm;">${esc(payload.paymentMethod)}</div>
${qr}${offline}
${payload.legalLine ? `<div style="text-align: center; margin-block-start: 2mm; font-size: 8pt;">${esc(payload.legalLine)}</div>` : ""}
<div style="text-align: center; margin-block-start: 1mm; font-size: 8pt;">${locale === "ar" ? "شكراً لزيارتكم" : "Thank you"}</div>`;
  return htmlDocument(
    locale,
    payload.docNo,
    `<div class="receipt${payload.condensed ? " receipt-condensed" : ""}">${bodyHtml}</div>`,
    buildPrintCss({ size: `${width} auto`, margin: "3mm 2.5mm" }),
  );
}

export function renderReceipt80(payload: ReceiptPayload): string {
  return renderReceipt({ ...payload, template: "receipt-80" });
}

export function renderReceipt58(payload: ReceiptPayload): string {
  return renderReceipt({ ...payload, template: "receipt-58", condensed: true });
}

// ---------------------------------------------------------------------------
// a4-payslip — PHASE-062 (W-218 — T-10, FD-23): THE PAYSLIP TEMPLATE the
// audit found missing. The payroll run's per-employee slip: the employee
// identification header, the earnings/deductions component table, the
// gross/deductions/net totals, the employer-contribution note, the QR
// verification block — every figure the PAYROLL SEAM's own frozen
// snapshot strings, passed verbatim (zero parallel computation; the
// exact-decimal canonical strings — ADR-0009's letter, never floats).
// ---------------------------------------------------------------------------

/** The per-employee payslip over the payroll seam's frozen snapshot.
 * The designer's layout keys: employee · components · totals ·
 * contributions · qr · legal. */
export interface PayslipPayload {
  readonly template: "a4-payslip";
  readonly locale: "ar" | "en";
  readonly title: BilingualText;
  /** The run's own number — the slip's paper identity (nullable: a run
   * may predate its numbering stamp; the header omits the block then). */
  readonly runNo: string | null;
  /** The fiscal period's own name (the seam's periodName). */
  readonly periodName: string;
  readonly branding: PrintBranding;
  readonly employee: {
    /** The employee's own code (mono — never the masked national id). */
    readonly code: string;
    /** The employee's full name (the active locale's side). */
    readonly fullName: string;
  };
  /** The snapshot's EARNING components (kind ALLOWANCE) — key + computed. */
  readonly earnings: readonly { readonly label: string; readonly amount: string }[];
  /** The snapshot's DEDUCTION components + the loan deductions' fold. */
  readonly deductions: readonly { readonly label: string; readonly amount: string }[];
  readonly totals: {
    readonly gross: string;
    readonly deductions: string;
    readonly net: string;
  };
  /** The line's own employer-contribution string (frozen snapshot). */
  readonly employerContributions: string;
  readonly legalFooter?: LegalFooter;
  /** PHASE-037's QR renderer output — the verification payload the
   * caller pre-rendered (templates never compute). */
  readonly qrImageUri?: string;
  readonly overlay?: PrintOverlay;
  readonly layout?: PrintLayout;
}

export function renderPayslip(payload: PayslipPayload): string {
  const locale = payload.locale;
  const earnings = payload.earnings
    .map(
      (row) =>
        `<tr><td>${esc(row.label)}</td><td class="numeric num">${esc(row.amount)}</td><td></td></tr>`,
    )
    .join("");
  const deductionRows = payload.deductions
    .map(
      (row) =>
        `<tr><td></td><td class="numeric num">${esc(row.amount)}</td><td>${esc(row.label)}</td></tr>`,
    )
    .join("");
  const totalsRow = (label: BilingualText, amount: string, check?: boolean) =>
    `<tr${check === true ? ' class="check"' : ""}><td>${pick(label, locale)}</td><td class="numeric num">${esc(amount)}</td><td></td></tr>`;
  const sections: { key: string; html: string }[] = [
    {
      key: "employee",
      html: `<div class="parties">
  <div class="party"><h2>${locale === "ar" ? "الموظف" : "Employee"}</h2><div>${esc(payload.employee.fullName)}</div><div><span class="num">${esc(payload.employee.code)}</span></div></div>
  <div class="party"><h2>${locale === "ar" ? "الفترة" : "Period"}</h2><div>${esc(payload.periodName)}</div>${payload.runNo === null ? "" : `<div><span class="num">${esc(payload.runNo)}</span></div>`}</div>
</div>`,
    },
    {
      key: "components",
      html: `<table>
  <thead><tr><th>${locale === "ar" ? "المكوّن" : "Component"}</th><th class="numeric">${locale === "ar" ? "استحقاق" : "Earning"}</th><th class="numeric">${locale === "ar" ? "استقطاع" : "Deduction"}</th></tr></thead>
  <tbody>${earnings}${deductionRows}</tbody>
</table>`,
    },
    {
      key: "totals",
      html: `<div class="totals avoid-break"><table>
  ${totalsRow({ ar: "إجمالي الاستحقاق", en: "Gross" }, payload.totals.gross)}
  ${totalsRow({ ar: "إجمالي الاستقطاع", en: "Deductions" }, payload.totals.deductions)}
  ${totalsRow({ ar: "الصافي المستحق", en: "Net pay" }, payload.totals.net, true)}
</table></div>`,
    },
    {
      key: "contributions",
      html: `<div class="freshness">${locale === "ar" ? "حصة المنشأة (التأمينات وما في حكمها)" : "Employer contributions"}: <span class="num">${esc(payload.employerContributions)}</span></div>`,
    },
    { key: "qr", html: qrImageBlock(payload.qrImageUri, locale) },
    {
      key: "legal",
      html: payload.legalFooter === undefined
        ? ""
        : `<div class="legal-footer">
<div>${esc(payload.legalFooter.legalName)}</div>
${payload.legalFooter.notices.map((notice) => `<div>${esc(notice)}</div>`).join("")}
</div>`,
    },
  ];
  const bodyHtml = `
<div class="doc-header">
  ${payload.branding.logoDataUri ? `<img src="${payload.branding.logoDataUri}" alt="" style="max-inline-size: 40mm;">` : ""}
  <div class="title">${pick(payload.title, locale)}</div>
  <div>${payload.runNo === null ? esc(payload.periodName) : `<span class="num">${esc(payload.runNo)}</span> — ${esc(payload.periodName)}`}</div>
</div>
${layoutSections(payload.layout, sections)}
${overlayBlocks(payload.overlay)}`;
  return htmlDocument(
    locale,
    `${payload.title.en} ${payload.employee.code}`,
    bodyHtml,
    buildPrintCss({ size: "A4", margin: "16mm 14mm 18mm 14mm" }),
  );
}

export { buildPrintCss as printCss, CSS_VERSION as PRINT_CSS_VERSION };
