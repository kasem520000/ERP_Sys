/**
 * PHASE-061 (W-200 — T-08) — the WEB-LOCAL ESC/POS byte builders.
 *
 * THE DUPLICATION LAW (bridge-contract duplication, MASTER-PLAN §1 D-08):
 * `apps/desktop/src/print/escpos.ts` already carries pure ESC-POS builders
 * for the shell's `print.printRaw` seam (PHASE-021) — but apps/web NEVER
 * imports apps/desktop (`.dependency-cruiser.cjs`
 * `clients-never-import-other-clients`), so the web plane re-declares its
 * OWN builder set here. The WRAPPING LAW is carried verbatim (the Arabic
 * token is never split mid-word; the driver owns shaping + RTL layout —
 * the 021 documented assumptions); the receipts render from the SAME
 * `ReceiptPayload` contract the server HTML templates consume
 * (`@erp/ui/print` — the ui package is inside the web import allowlist,
 * and the import is TYPE-ONLY here: zero ui runtime code enters the
 * client bundle through this module).
 *
 * HONEST CORRECTIONS over the plan's own spellings (recorded in the wave's
 * evidence README — the honest-catch culture, repaired in-increment):
 * - The drawer kick is `ESC p m t1 t2` (0x1B 0x70), NOT `GS p`: the
 *   ESC/POS reference's generate-pulse command is ESC p (m: 0/48 → drawer
 *   kick connector pin 2 · 1/49 → pin 5; t1 = on-time in 2 ms units ·
 *   t2 = off-time in 2 ms units). `GS p` does not exist in the reference.
 * - The pole-display plane is the CLEAR (0x0C) + text frame — NOT `ESC !`
 *   (ESC ! is the printer print-mode selector, not a display command).
 *
 * Money discipline (ADR-0009): every amount passes through as the DECIMAL
 * STRING the server emitted — never parsed to a float, never recomputed.
 */
import type { ReceiptPayload } from "@erp/ui/print";

export const ESC = 0x1b;
export const GS = 0x1d;

/** Paper widths (mm) and their assumed column counts (the 021 law). */
export type ReceiptWidth = 80 | 58;

export const RECEIPT_COLUMNS: Readonly<Record<ReceiptWidth, number>> = { 80: 48, 58: 32 };

/** Pole-display default width (the 2×20 ASCII hardware norm — profile
 * overrides ride `displayColumns`; over-long lines are TRIMMED, never
 * wrapped: a pole display is two physical lines, wrapping would scroll). */
export const DEFAULT_DISPLAY_COLUMNS = 20;

const ARABIC = /[\u0600-\u06ff\u0750-\u077f]/;

const encoder = new TextEncoder();

function bytes(...parts: number[]): Uint8Array {
  return Uint8Array.from(parts);
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const length = parts.reduce((total, part) => total + part.length, 0);
  const output = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function utf8(text: string): Uint8Array {
  return encoder.encode(text);
}

// -- primitive ESC-POS commands -----------------------------------------------

/** Initialize the printer (clears print buffer + modes). */
export function init(): Uint8Array {
  return bytes(ESC, 0x40);
}

/** Horizontal justification: 0 = left, 1 = center, 2 = right. */
export function justify(align: "left" | "center" | "right"): Uint8Array {
  const code = align === "left" ? 0 : align === "center" ? 1 : 2;
  return bytes(ESC, 0x61, code);
}

/** Print and feed n lines (invalid n degrades to 1 — the 021 clamp law). */
export function feedLines(n: number): Uint8Array {
  const lines = Number.isSafeInteger(n) && n >= 0 && n <= 255 ? n : 1;
  return bytes(ESC, 0x64, lines);
}

/** Full/partial paper cut (GS V; partial for printers with a paper edge). */
export function cut(partial?: boolean): Uint8Array {
  return bytes(GS, 0x56, partial === true ? 1 : 0);
}

/**
 * THE DRAWER KICK — `ESC p m t1 t2` (the corrected spelling, see the module
 * header). `pin` selects the kick connector (2 or 5 — the profile's pin
 * map, MASTER-PLAN §1 D-09); on/off are the pulse times in 2 ms units with
 * the common driver defaults (25 → 50 ms on, 250 → 500 ms off) — profiles
 * override through their pin-map jsonb (W-202).
 */
export function drawerKick(pin: 2 | 5, options: { on?: number; off?: number } = {}): Uint8Array {
  const m = pin === 5 ? 1 : 0;
  const pulse = (value: number | undefined, fallback: number): number =>
    value !== undefined && Number.isSafeInteger(value) && value >= 0 && value <= 255 ? value : fallback;
  return bytes(ESC, 0x70, m, pulse(options.on, 25), pulse(options.off, 250));
}

// -- Arabic-aware line wrapping (the 021 law, verbatim) ------------------------

function isArabicToken(token: string): boolean {
  return ARABIC.test(token);
}

function hardBreakLatin(token: string, columns: number): string[] {
  const chunks: string[] = [];
  // Walk by code points (never split a surrogate pair).
  const characters = Array.from(token);
  for (let offset = 0; offset < characters.length; offset += columns) {
    chunks.push(characters.slice(offset, offset + columns).join(""));
  }
  return chunks;
}

/**
 * Wrap `content` to `columns`, Arabic-aware: wrap on whitespace; an Arabic
 * token is NEVER split mid-word (tokens wider than the roll go out whole —
 * the driver owns shaping/overflow); Latin tokens wider than the roll are
 * hard-broken at the column width. Existing newlines are honored.
 */
export function wrapText(content: string, columns: number): string[] {
  const lines: string[] = [];
  for (const paragraph of content.split("\n")) {
    const tokens = paragraph.split(/\s+/).filter((token) => token.length > 0);
    if (tokens.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const token of tokens) {
      if (token.length > columns) {
        if (current !== "") {
          lines.push(current);
          current = "";
        }
        if (isArabicToken(token)) {
          lines.push(token); // never split an Arabic token
        } else {
          lines.push(...hardBreakLatin(token, columns));
        }
        continue;
      }
      if (current === "") {
        current = token;
      } else if (current.length + 1 + token.length <= columns) {
        current = `${current} ${token}`;
      } else {
        lines.push(current);
        current = token;
      }
    }
    if (current !== "") lines.push(current);
  }
  return lines;
}

/**
 * Render a text line (wrapped to the paper width, each wrapped row
 * terminated with LF 0x0a). `content` may itself contain newlines.
 */
export function textLine(content: string, options: { readonly width: ReceiptWidth }): Uint8Array {
  const columns = RECEIPT_COLUMNS[options.width];
  const wrapped = wrapText(content, columns);
  return utf8(`${wrapped.join("\n")}\n`);
}

// -- the pole-display frame (T-09) ----------------------------------------------

/**
 * The pole-display clear: 0x0C (CLR — clear screen + home on the common
 * 2×20 serial displays). Paired with the frame builder below, both display
 * rows are rewritten every update — the display never shows a stale
 * half-frame.
 */
export function displayClear(): Uint8Array {
  return bytes(0x0c);
}

/**
 * The two-line display frame: clear + line1 padded/trimmed to exactly
 * `columns` + line2 padded/trimmed to exactly `columns`. Padding is
 * SPACES (0x20) — exact-width writes overwrite the whole row (the
 * previous frame can never bleed through). Over-long content is TRIMMED
 * (never wrapped — wrapping would scroll the display).
 */
export function renderDisplayFrame(
  content: { readonly line1: string; readonly line2: string },
  options: { readonly columns?: number } = {},
): Uint8Array {
  const columns = options.columns ?? DEFAULT_DISPLAY_COLUMNS;
  const row = (text: string): string => {
    const sliced = Array.from(text).slice(0, columns);
    return sliced.join("").padEnd(columns, " ");
  };
  return concat([
    displayClear(),
    utf8(row(content.line1)),
    utf8(row(content.line2)),
  ]);
}

// -- the bilingual receipt renderer (the SAME ReceiptPayload contract) ----------

/**
 * Render the posted-sale receipt payload (the contract the server HTML
 * templates consume — one data path; screen and raw bytes cannot diverge on
 * CONTENT, the FORM is the raw plane's own) to ESC-POS bytes: init +
 * centered merchant/legal line/doc header (+ OFF- number and terminal when
 * present) · left item rows (name, then `qty x price = total` — decimal
 * strings verbatim) · right totals · centered payment method · the QR
 * payload as TEXT when present (see the honest note) · feed + full cut.
 * Deterministic: same payload + width ⇒ identical bytes.
 *
 * PHASE-063 (W-235 — T-05): the TAFQEET narration line (the payload's
 * own `tafqeet` member — the server seam's flag-gated computation; the
 * pending-review notice rides it while the sign-off record is open).
 * One data path: the same member the HTML receipt template renders —
 * absent member ⇒ no line (the prior bytes byte-identical).
 *
 * THE HONEST QR NOTE (the raw-path class, disclosed in the envelope): the
 * thermal plane cannot raster the pre-rendered QR image (no GS v 0 image
 * rastering this wave); when the payload carries `qrPayload` the raw path
 * prints it as text — the scannable QR rides the HTML/window.print path
 * (and the BR-060 legality floor is settled server-side BEFORE the payload
 * reaches this builder — the render endpoint's fail-closed guard).
 */
export function renderReceiptBytes(payload: ReceiptPayload, options: { readonly width: ReceiptWidth }): Uint8Array {
  const parts: Uint8Array[] = [init(), justify("center")];
  parts.push(textLine(payload.merchantName, options));
  if (payload.legalLine !== undefined && payload.legalLine !== "") {
    parts.push(textLine(payload.legalLine, options));
  }
  parts.push(textLine(`No: ${payload.docNo}`, options));
  if (payload.offlineNo !== undefined && payload.offlineNo !== "") {
    parts.push(textLine(`OFF: ${payload.offlineNo}`, options));
  }
  if (payload.terminal !== undefined && payload.terminal !== "") {
    parts.push(textLine(`Terminal: ${payload.terminal}`, options));
  }
  parts.push(textLine("", options));
  parts.push(justify("left"));
  for (const item of payload.items) {
    parts.push(textLine(item.name, options));
    parts.push(textLine(`${item.qty} x ${item.price} = ${item.total}`, options));
  }
  parts.push(textLine("", options));
  parts.push(justify("right"));
  for (const total of payload.totals) {
    parts.push(textLine(`${total.label}: ${total.amount}`, options));
  }
  if (payload.tafqeet !== undefined) {
    // The narration line — centered under the totals (المبلغ كتابةً),
    // the pending-review notice under it while the record is open.
    parts.push(justify("center"));
    parts.push(textLine(`المبلغ كتابةً: ${payload.tafqeet.words}`, options));
    if (payload.tafqeet.pendingReview) {
      parts.push(textLine("التفقيط بانتظار المراجعة اللغوية", options));
    }
    parts.push(justify("right"));
  }
  parts.push(justify("center"));
  parts.push(textLine(payload.paymentMethod, options));
  if (payload.qrPayload !== undefined && payload.qrPayload !== "") {
    parts.push(justify("left"));
    parts.push(textLine(payload.qrPayload, options));
  }
  parts.push(feedLines(3));
  parts.push(cut(false));
  return concat(parts);
}

/**
 * The standing bilingual TEST receipt (the panel's test-print act, W-202):
 * a fixed bilingual header + a Latin specimen row + an Arabic specimen row
 * + the width marker + feed + cut. Deterministic bytes — the golden spec
 * pins them; the panel reports the device's ack alongside the built bytes.
 */
export function renderTestReceiptBytes(options: {
  readonly width: ReceiptWidth;
  readonly locale?: "ar" | "en";
}): Uint8Array {
  const parts: Uint8Array[] = [init(), justify("center")];
  parts.push(textLine("TEST PRINT", options));
  parts.push(textLine(options.locale === "en" ? "Printer test" : "طباعة اختبارية", options));
  parts.push(textLine(`Paper: ${options.width}mm`, options));
  parts.push(justify("left"));
  parts.push(textLine("ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789", options));
  parts.push(textLine(options.locale === "en" ? "The quick brown fox" : "صورة نظام نقاط البيع", options));
  parts.push(textLine("", options));
  parts.push(justify("center"));
  parts.push(textLine(options.locale === "en" ? "Test complete" : "اكتمل الاختبار", options));
  parts.push(feedLines(3));
  parts.push(cut(false));
  return concat(parts);
}

/**
 * The standing LABEL test specimen (PHASE-061 W-202 — T-11, D-10): the
 * LABEL device kind's raw-bytes path — a fixed bilingual test label +
 * the feed + the cut. THE HONEST SPLIT (the phase doc §2.7's own
 * letter): the HARDWARE path lands here; the TEMPLATE design stays
 * 062 — the designer consumes this raw-bytes device kind then. No
 * paper-width assumption (labels are their own media; the specimen is
 * width-agnostic short lines).
 */
export function renderTestLabelBytes(options: { readonly locale?: "ar" | "en" }): Uint8Array {
  const parts: Uint8Array[] = [init(), justify("center")];
  parts.push(textLine("LABEL TEST", { width: 58 }));
  parts.push(textLine(options.locale === "en" ? "Label printer test" : "اختبار طابعة الملصقات", { width: 58 }));
  parts.push(justify("left"));
  parts.push(textLine("ABCDEFGHIJKLMNOPQRSTUVWXYZ", { width: 58 }));
  parts.push(textLine("0123456789 .,;-", { width: 58 }));
  parts.push(justify("center"));
  parts.push(textLine(options.locale === "en" ? "062 designs the templates" : "قوالب الملصقات في المرحلة 062", { width: 58 }));
  parts.push(feedLines(2));
  parts.push(cut(false));
  return concat(parts);
}

// -- PHASE-062 (W-218 — T-10, FD-29): the label designer's barcode plane --------

/** The EAN-13 floor: exactly 13 ASCII digits (the device computes the
 * check digit's own rendering — the payload carries the stored 13). */
const EAN13_RE = /^[0-9]{13}$/;

/** The CODE128 floor: 1..40 printable ASCII chars (a label's own code
 * payload; the {B start code is the caller's data prefix — the device
 * owns the full code-set encoding). */
const CODE128_RE = /^[\x20-\x7e]{1,40}$/;

/**
 * PHASE-062 (W-218 — FD-29): THE REAL EAN-13 BARCODE — `GS k m d1…dk
 * NUL`, m=2 (the ESC/POS reference's legacy barcode set: 2 = EAN-13).
 * A physical scannable barcode on the label paper (never the fake-text
 * placeholder the audit found — FD-28's own letter). REFUSES typed on
 * a malformed payload (never a silently blank label).
 */
export function barcodeEan13(payload: string): Uint8Array {
  if (!EAN13_RE.test(payload)) {
    throw new Error("barcodeEan13 requires exactly 13 digits (the device renders the check digit)");
  }
  return bytes(GS, 0x6b, 0x02, ...Array.from(payload, (character) => character.charCodeAt(0)), 0x00);
}

/**
 * PHASE-062 (W-218 — FD-29): THE REAL CODE128 BARCODE — `GS k m n d1…dn`,
 * m=73 (0x49 — the modern barcode set: length-prefixed, CODE-B). The
 * caller prefixes the payload with its own start code when needed (the
 * common driver convention "{B…" — the device owns the symbology).
 */
export function barcodeCode128(payload: string): Uint8Array {
  if (!CODE128_RE.test(payload)) {
    throw new Error("barcodeCode128 requires 1..40 printable ASCII characters");
  }
  const data = Array.from(payload, (character) => character.charCodeAt(0));
  return bytes(GS, 0x6b, 0x49, data.length, ...data);
}

/** The label print path's data row (the fields the template's mapping
 * feeds the paper — the item's own strings, never client-computed
 * figures). */
export interface LabelDataRow {
  /** The barcode payload — the item's own EAN-13 (13 digits) or code
   * (CODE128); the QR kind prints the payload as TEXT (the W-200 honest
   * boundary carried verbatim: the scannable QR rides the HTML path). */
  readonly barcode: string;
  /** The field lines in the template's stored order (the caller maps
   * the row's own fields — name/code/price — per the template config). */
  readonly lines: readonly string[];
}

/** The label designer's stored template shape (the console's view of
 * the barcode_label_templates row — the fields mapping + the kind). */
export interface LabelTemplateSpec {
  readonly barcodeKind: "CODE128" | "EAN13" | "QR";
  /** The paper width in mm (the text wrap's own column budget derives
   * from the width band — a 50mm label wraps at the 58mm roll's own
   * 32-column class). */
  readonly widthMm: number;
}

/**
 * The label's text-column budget from its paper width — the integer
 * BAND TABLE (ADR-0009's blanket float ban honored: never Math.round;
 * the bands mirror the RECEIPT_COLUMNS classes — the 50–60mm labels
 * wrap at the 58mm roll's own 32 columns, the 100mm class at 48).
 */
function labelColumns(widthMm: number): number {
  if (widthMm <= 70) return 32;
  return 48;
}

/**
 * PHASE-062 (W-218 — FD-29): THE LABEL DESIGNER'S RENDER — the template
 * + the data rows → the raw ESC/POS label bytes (the W-202 raw-bytes
 * device path consumed verbatim — init · the per-row field lines
 * (Arabic-aware wrap) · the REAL barcode block by the template's kind
 * (EAN-13/CODE128 via GS k; QR prints the payload as text — the W-200
 * honest boundary: the scannable QR rides the HTML path) · the per-label
 * feed · the final cut). Deterministic: two builds of the same inputs
 * produce byte-identical output.
 */
export function renderLabelBytes(
  template: LabelTemplateSpec,
  rows: readonly LabelDataRow[],
  options: { readonly locale?: "ar" | "en" } = {},
): Uint8Array {
  if (rows.length === 0) {
    throw new Error("renderLabelBytes requires at least one data row");
  }
  const columns = labelColumns(template.widthMm);
  const parts: Uint8Array[] = [init()];
  for (const row of rows) {
    parts.push(justify("left"));
    for (const line of row.lines) {
      const wrapped = wrapText(line, columns);
      for (const piece of wrapped) {
        parts.push(utf8(`${piece}\n`));
      }
    }
    if (template.barcodeKind === "EAN13") {
      parts.push(feedLines(1));
      parts.push(barcodeEan13(row.barcode));
      parts.push(utf8("\n"));
    } else if (template.barcodeKind === "CODE128") {
      parts.push(feedLines(1));
      parts.push(barcodeCode128(row.barcode));
      parts.push(utf8("\n"));
    } else {
      // QR: the payload as text (the W-200 boundary — a real raster QR
      // needs GS v 0, still the HTML path's own letter, carried here).
      parts.push(justify("center"));
      parts.push(utf8(`${row.barcode}\n`));
      if (options.locale === "en") {
        parts.push(utf8("(scan via the document print path)\n"));
      } else {
        parts.push(utf8("(المسح عبر مسار طباعة المستندات)\n"));
      }
    }
    parts.push(feedLines(2));
  }
  parts.push(cut(false));
  return concat(parts);
}
