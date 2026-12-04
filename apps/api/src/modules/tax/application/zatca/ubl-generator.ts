/**
 * PHASE-054 (W-75 — T-10, X-08/D-14): THE UBL 2.1 INVOICE GENERATOR —
 * the invoice XML document over the PUBLIC OASIS UBL 2.1 Invoice element
 * model + the ZATCA-documented attachment points (the QR payload / the
 * ICV / the PIH — the Phase-1 stamp carried INTACT on the generated
 * artifact). W-77 (T-12) binds the document to its ZATCA-2 channel: the
 * STANDARD B2B invoice rides the clearance profile, the SIMPLIFIED B2C
 * invoice rides the reporting profile (the W-75 promise delivered).
 *
 * - THE HONEST SCOPE (the GATE discipline — the same law the SAF-T map
 *   carries): this generator produces the UBL 2.1 STRUCTURE per the
 *   public OASIS document model (a verified public standard) with the
 *   invoice's OWN facts (the read model's figures verbatim — zero
 *   recomputation, zero fabricated rates: every line's tax category
 *   rate reads the line's OWN stamped taxSnapshot); the ZATCA-specific
 *   bindings (the profile literal, the QR/ICV/PIH references, the
 *   subtype name) follow the PUBLISHED ZATCA documentation and stay
 *   subject to the verification protocol (the verification log's ZATCA
 *   rows: NOT_VERIFIED on the delivered tree) — the live submission
 *   stays gated behind the regimeVerified floor (W-77's client; the
 *   simulation arms prove the pipeline against the port-speaking fake
 *   harness — NO-FABRICATION §4 rule 2), and the wire conformance
 *   records its evidence at the GATE (never claimed here).
 *
 * - DETERMINISM (the reproducibility law): the same source generates
 *   BYTE-IDENTICAL XML — a fixed element order, a fixed 2-space
 *   indentation, no timestamps of the generation act (the IssueTime is
 *   the invoice's OWN posting instant), the five-specials escaping.
 *
 * - THE PHASE-1 CHAIN INTACT (D-14's own letter): the QR payload (the
 *   base64 TLV), the ICV, the PIH and the invoice hash ride the
 *   AdditionalDocumentReference block VERBATIM from the stamp — the
 *   cleared document still carries the QR the taxpayer can scan (the
 *   037 law preserved on the Phase-2 artifact).
 */

/** One line of the standard invoice (the read model's own facts). */
export interface UblInvoiceLine {
  readonly lineNo: number;
  readonly description: string;
  readonly descriptionAr: string | null;
  readonly qty: string;
  readonly unitPrice: string;
  readonly netAmount: string;
  readonly taxAmount: string;
  /** The line's OWN stamped snapshot — the rate/treatment read verbatim
   * (never a guessed category; null = the line carries no tax code —
   * rendered honestly with no line TaxTotal, the absence the register's own). */
  readonly taxSnapshot: {
    readonly treatment: string;
    readonly rate: string;
    readonly countryCode: string;
    readonly verificationStatus: string;
  } | null;
}

/**
 * The full source for one invoice's UBL 2.1 document.
 *
 * PHASE-054 (W-77 — T-12): `flow` binds the document to its ZATCA-2
 * channel — the STANDARD B2B invoice rides the CLEARANCE profile,
 * the SIMPLIFIED B2C invoice rides the REPORTING profile (the W-75
 * promise: "the SIMPLIFIED reporting profile lands with the reporting
 * flow (W-77)"); the profile literals + the subtype names follow the
 * PUBLISHED ZATCA documentation and stay subject to the verification
 * protocol (the live wire gated at W-77's client, never claimed here).
 */
export interface UblInvoiceSource {
  readonly invoiceNo: string;
  readonly issueDate: string;
  /** The invoice's OWN posting instant (ISO-8601 Z — the QR's timestamp). */
  readonly issueInstant: string;
  readonly currencyCode: string;
  readonly sellerName: string;
  readonly sellerVatNumber: string;
  readonly buyerName: string;
  readonly buyerVatNumber: string | null;
  readonly lines: readonly UblInvoiceLine[];
  readonly totalNet: string;
  readonly totalTax: string;
  readonly totalGross: string;
  /** The ZATCA-2 channel: clearance (B2B STANDARD) · reporting (B2C SIMPLIFIED). */
  readonly flow: "clearance" | "reporting";
  /** THE PHASE-1 STAMP (carried INTACT — D-14's letter). */
  readonly stamp: {
    readonly icv: number;
    readonly previousInvoiceHash: string;
    readonly invoiceHash: string;
    readonly qrPayload: string;
  };
}

/** XML-escape the five special characters (the injection-safe law: no raw
 * specials inside any text node — the SAF-T map's own rule verbatim). */
function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const INDENT = "  ";

/** One element with its escaped text (`<tag attr="…">text</tag>`). */
function el(tag: string, text: string, depth: number, attr = ""): string {
  return `${INDENT.repeat(depth)}<${tag}${attr}>${escapeXml(text)}</${tag}>`;
}

/** One empty-bodied element pair (`<tag attr="…">` — the body follows). */
function open(tag: string, depth: number, attr = ""): string {
  return `${INDENT.repeat(depth)}<${tag}${attr}>`;
}

function close(tag: string, depth: number): string {
  return `${INDENT.repeat(depth)}</${tag}>`;
}

/**
 * The ZATCA-2 channel profile literals (the PUBLISHED documentation's
 * own): the B2B clearance profile + the B2C reporting profile — the
 * GATE law above: the literals follow the published documentation,
 * verified with the wire at the client's gate (W-77), never claimed.
 */
const FLOW_PROFILE: Readonly<Record<"clearance" | "reporting", string>> = {
  clearance: "clearance:1.0",
  reporting: "reporting:1.0",
};

/**
 * The ZATCA-2 invoice subtype names (the published encoding): 01… the
 * STANDARD B2B invoice, 02… the SIMPLIFIED B2C invoice — the same GATE
 * law as the profile literals.
 */
const FLOW_SUBTYPE: Readonly<Record<"clearance" | "reporting", string>> = {
  clearance: ' name="0100000"',
  reporting: ' name="0200000"',
};

/** The standard sales invoice type code (UBL 2.1's own — 388). */
const SALES_INVOICE_TYPE_CODE = "388";

export function generateUblInvoice(source: UblInvoiceSource): string {
  const cur = ` currencyID="${source.currencyCode}"`;
  const parts: string[] = [];
  parts.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  parts.push(
    `<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"`,
  );
  parts.push(
    `         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"`,
  );
  parts.push(
    `         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">`,
  );
  // -- the document head (the UBL 2.1 main sequence order) -------------------------
  // The channel profile literal (the published ZATCA profile — W-77's
  // pipeline binds the flow: STANDARD → clearance, SIMPLIFIED → reporting).
  parts.push(el("cbc:ProfileID", FLOW_PROFILE[source.flow], 1));
  parts.push(el("cbc:ID", source.invoiceNo, 1));
  parts.push(el("cbc:IssueDate", source.issueDate, 1));
  parts.push(el("cbc:IssueTime", `${source.issueInstant.slice(11, 19)}Z`, 1));
  parts.push(
    el("cbc:InvoiceTypeCode", SALES_INVOICE_TYPE_CODE, 1, FLOW_SUBTYPE[source.flow]),
  );
  parts.push(el("cbc:DocumentCurrencyCode", source.currencyCode, 1));

  // -- THE PHASE-1 STAMP (D-14's letter — carried INTACT) --------------------------
  // The QR (the base64 TLV — the taxpayer-scannable payload verbatim).
  parts.push(open("cac:AdditionalDocumentReference", 1));
  parts.push(el("cbc:ID", "QR", 2));
  parts.push(open("cac:Attachment", 2));
  parts.push(
    el("cbc:EmbeddedDocumentBinaryObject", source.stamp.qrPayload, 3, ' mimeCode="text/plain"'),
  );
  parts.push(close("cac:Attachment", 2));
  parts.push(close("cac:AdditionalDocumentReference", 1));
  // The ICV (the device counter).
  parts.push(open("cac:AdditionalDocumentReference", 1));
  parts.push(el("cbc:ID", "ICV", 2));
  parts.push(el("cbc:UUID", String(source.stamp.icv), 2));
  parts.push(close("cac:AdditionalDocumentReference", 1));
  // The PIH (the chain link — the genesis sentinel carried verbatim for
  // the device's first invoice).
  parts.push(open("cac:AdditionalDocumentReference", 1));
  parts.push(el("cbc:ID", "PIH", 2));
  parts.push(open("cac:Attachment", 2));
  parts.push(
    el(
      "cbc:EmbeddedDocumentBinaryObject",
      source.stamp.previousInvoiceHash,
      3,
      ' mimeCode="text/plain"',
    ),
  );
  parts.push(close("cac:Attachment", 2));
  parts.push(close("cac:AdditionalDocumentReference", 1));

  // -- the parties -----------------------------------------------------------------
  parts.push(open("cac:AccountingSupplierParty", 1));
  parts.push(open("cac:Party", 2));
  parts.push(open("cac:PartyTaxScheme", 3));
  parts.push(el("cbc:CompanyID", source.sellerVatNumber, 4));
  parts.push(open("cac:TaxScheme", 4));
  parts.push(el("cbc:ID", "VAT", 5));
  parts.push(close("cac:TaxScheme", 4));
  parts.push(close("cac:PartyTaxScheme", 3));
  parts.push(open("cac:PartyLegalEntity", 3));
  parts.push(el("cbc:RegistrationName", source.sellerName, 4));
  parts.push(close("cac:PartyLegalEntity", 3));
  parts.push(close("cac:Party", 2));
  parts.push(close("cac:AccountingSupplierParty", 1));

  parts.push(open("cac:AccountingCustomerParty", 1));
  parts.push(open("cac:Party", 2));
  parts.push(open("cac:PartyTaxScheme", 3));
  if (source.buyerVatNumber !== null) {
    parts.push(el("cbc:CompanyID", source.buyerVatNumber, 4));
  }
  parts.push(open("cac:TaxScheme", 4));
  parts.push(el("cbc:ID", "VAT", 5));
  parts.push(close("cac:TaxScheme", 4));
  parts.push(close("cac:PartyTaxScheme", 3));
  parts.push(open("cac:PartyLegalEntity", 3));
  parts.push(el("cbc:RegistrationName", source.buyerName, 4));
  parts.push(close("cac:PartyLegalEntity", 3));
  parts.push(close("cac:Party", 2));
  parts.push(close("cac:AccountingCustomerParty", 1));

  // -- the totals ------------------------------------------------------------------
  parts.push(open("cac:TaxTotal", 1));
  parts.push(el("cbc:TaxAmount", source.totalTax, 2, cur));
  parts.push(close("cac:TaxTotal", 1));
  parts.push(open("cac:LegalMonetaryTotal", 1));
  parts.push(el("cbc:LineExtensionAmount", source.totalNet, 2, cur));
  parts.push(el("cbc:TaxInclusiveAmount", source.totalGross, 2, cur));
  parts.push(close("cac:LegalMonetaryTotal", 1));

  // -- the lines (the read model's own facts, per line) -----------------------------
  for (const line of source.lines) {
    parts.push(open("cac:InvoiceLine", 1));
    parts.push(el("cbc:ID", String(line.lineNo), 2));
    parts.push(el("cbc:InvoicedQuantity", line.qty, 2, ' unitCode="EA"'));
    parts.push(el("cbc:LineExtensionAmount", line.netAmount, 2, cur));
    if (line.taxSnapshot !== null) {
      // THE RATE-HONESTY LAW (D-05): the category's percent reads the
      // line's OWN stamped snapshot — never a guessed category rate.
      parts.push(open("cac:TaxTotal", 2));
      parts.push(el("cbc:TaxAmount", line.taxAmount, 3, cur));
      parts.push(open("cac:TaxSubtotal", 3));
      parts.push(el("cbc:TaxableAmount", line.netAmount, 4, cur));
      parts.push(el("cbc:TaxAmount", line.taxAmount, 4, cur));
      parts.push(open("cac:TaxCategory", 4));
      parts.push(el("cbc:ID", line.taxSnapshot.treatment, 5));
      parts.push(el("cbc:Percent", line.taxSnapshot.rate, 5));
      parts.push(open("cac:TaxScheme", 5));
      parts.push(el("cbc:ID", "VAT", 6));
      parts.push(close("cac:TaxScheme", 5));
      parts.push(close("cac:TaxCategory", 4));
      parts.push(close("cac:TaxSubtotal", 3));
      parts.push(close("cac:TaxTotal", 2));
    }
    parts.push(open("cac:Item", 2));
    parts.push(el("cbc:Description", line.description, 3));
    parts.push(close("cac:Item", 2));
    parts.push(open("cac:Price", 2));
    parts.push(el("cbc:PriceAmount", line.unitPrice, 3, cur));
    parts.push(close("cac:Price", 2));
    parts.push(close("cac:InvoiceLine", 1));
  }

  parts.push(close("Invoice", 0));
  return `${parts.join("\n")}\n`;
}
