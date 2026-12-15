import { describe, expect, it } from "vitest";

import {
  pageFooterTemplate,
  PRINT_TEMPLATE_VERSIONS,
  renderA4Document,
  renderA4Report,
  renderReceipt58,
  renderReceipt80,
  EMBEDDED_FONTS,
  type A4DocumentPayload,
  type A4ReportPayload,
  type ReceiptPayload,
} from "@erp/ui/print";

/**
 * PHASE-013 print-template unit suite (PRINTING_AND_EXPORT §1–§2): the four
 * versioned base templates are pure HTML generators — RTL by locale, real
 * <thead> for Chromium's per-page header repetition, tafqit + legal footer
 * on a4-document, the offline marker on receipts, embedded woff2 fonts, and
 * the frozen version registry. The same payloads render identically in the
 * web preview and the server PDF (ADR-0011) — proven end-to-end by
 * src/__db__/reporting/render.spec.ts against real Chromium.
 */

function reportPayload(locale: "ar" | "en"): A4ReportPayload {
  return {
    template: "a4-report",
    locale,
    title: { ar: "ميزان المراجعة", en: "Trial Balance" },
    parameterSummary: ["dateFrom=2026-01-01", "dateTo=2026-01-31"],
    branding: { tenantName: "شركة الاختبار" },
    columns: [
      { label: { ar: "رمز الحساب", en: "Account code" } },
      { label: { ar: "مدين الفترة", en: "Period debit" }, numeric: true },
    ],
    groups: [{ key: "ASSET", label: { ar: "الأصول", en: "Assets" } }],
    rows: [
      { values: ["1111", "10500.0000"], groupKey: "ASSET" },
      { values: ["1130", "1380.0000"], groupKey: "ASSET" },
    ],
    totals: [
      { label: { ar: "إجمالي مدين الفترة", en: "Total period debit" }, amount: "11880.0000" },
      {
        label: { ar: "الأصول = الالتزامات + حقوق الملكية", en: "Assets = Liabilities + Equity" },
        amount: "0.0000",
        isCheck: true,
      },
    ],
    assertions: [
      { id: "tb-debits-equal-credits", status: "PASS" },
      { id: "tb-closing-net-zero", status: "PASS" },
    ],
    asOf: "2026-02-01T09:00:00.000Z",
    computedAt: "2026-02-01T10:00:00.000Z",
  };
}

const documentPayload: A4DocumentPayload = {
  template: "a4-document",
  locale: "ar",
  title: { ar: "فاتورة ضريبية", en: "Tax Invoice" },
  docNo: "INV-2026-000123",
  docDate: "2026-01-15",
  branding: { tenantName: "شركة الاختبار للتجارة" },
  parties: [
    { label: { ar: "العميل", en: "Customer" }, lines: ["شركة النور", "الرياض"] },
    { label: { ar: "البائع", en: "Seller" }, lines: ["شركة الاختبار للتجارة"] },
  ],
  columns: [
    { label: { ar: "الوصف", en: "Description" } },
    { label: { ar: "المبلغ", en: "Amount" }, numeric: true },
  ],
  rows: [
    ["خدمة استشارية", "1150.0000"],
    [null, null],
  ],
  totals: [
    { label: { ar: "الإجمالي", en: "Total" }, amount: "1150.0000" },
    { label: { ar: "ض.ق.م 15%", en: "VAT 15%" }, amount: "172.5000" },
    { label: { ar: "الإجمالي مع الضريبة", en: "Total incl. VAT" }, amount: "1322.5000", isCheck: true },
  ],
  amountInWords: "ألف وثلاثمائة واثنان وعشرون ريالاً سعودياً وخمسون هللة",
  legalFooter: {
    legalName: "شركة الاختبار للتجارة (ش.م.م)",
    vatRegNo: "310000000000003",
    notices: ["هذه الفاتورة صادرة إلكترونياً", "Electronic invoice — no signature required"],
  },
};

function receiptPayload(overrides: Partial<ReceiptPayload> = {}): ReceiptPayload {
  return {
    template: "receipt-58",
    locale: "ar",
    merchantName: "متجر الاختبار",
    merchantVat: "310000000000003",
    docNo: "POS-2026-000045",
    cashier: "أمين الصندوق",
    items: [{ name: "منتج أ", qty: "2", price: "25.00", total: "50.00" }],
    totals: [
      { label: "الإجمالي", amount: "50.00" },
      { label: "ض.ق.م", amount: "6.50" },
    ],
    paymentMethod: "نقداً / Cash",
    ...overrides,
  };
}

describe("a4-report (statement prints, §1)", () => {
  it("locale ar renders RTL with a real thead, the AR title and group headers", () => {
    const html = renderA4Report(reportPayload("ar"));
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("<thead>");
    expect(html).toContain("ميزان المراجعة");
    expect(html).toContain("الأصول");
    expect(html).toContain("رمز الحساب");
    // Assertion chips + the freshness line (§8.3 self-describing print).
    expect(html).toContain("tb-debits-equal-credits");
    expect(html).toContain("كما في");
    expect(html).toContain("وقت الاحتساب");
  });

  it("locale en renders LTR with the EN labels", () => {
    const html = renderA4Report(reportPayload("en"));
    expect(html).toContain('dir="ltr"');
    expect(html).toContain("Trial Balance");
    expect(html).toContain("Account code");
    expect(html).toContain("as of");
    expect(html).toContain("computed at");
  });
});

describe("a4-document (invoice/voucher prints, §1)", () => {
  it("renders the tafqit amount-in-words and the legal footer lines", () => {
    const html = renderA4Document(documentPayload);
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("ألف وثلاثمائة واثنان وعشرون ريالاً سعودياً وخمسون هللة");
    expect(html).toContain("شركة الاختبار للتجارة (ش.م.م)");
    expect(html).toContain("310000000000003");
    expect(html).toContain("هذه الفاتورة صادرة إلكترونياً");
    expect(html).toContain("Electronic invoice — no signature required");
    expect(html).toContain("INV-2026-000123");
    expect(html).toContain("<thead>");
  });
});

/**
 * PHASE-063 (W-235 — T-05, DF-03): THE TAFQEET NARRATION BLOCK — the
 * money templates' own contracts. The block renders ONLY when the
 * payload carries the pre-computed member (the templates never
 * compute — the api print seams narrate through the platform's
 * versioned service); the honest pending-review notice renders
 * under the narration while the W-234 sign-off record is open and
 * dies at the flip; an ABSENT member keeps the prior render
 * byte-identical (the additive law).
 */
describe("PHASE-063 W-235 — the Tafqeet narration block (the money templates)", () => {
  it("a4-document renders the caption + the words + the pending notice between totals and qr", () => {
    const html = renderA4Document({
      ...documentPayload,
      tafqeet: { words: "ألف وثلاثمائة واثنان وعشرون ريالاً وخمسون هللةً", pendingReview: true },
    });
    expect(html).toContain("المبلغ كتابةً");
    expect(html).toContain("ألف وثلاثمائة واثنان وعشرون ريالاً وخمسون هللةً");
    expect(html).toContain("بانتظار المراجعة اللغوية");
    // The block sits between the totals and the legal footer (the
    // registry's own default order: parties · lines · totals · tafqeet
    // · qr · legal).
    const totals = html.indexOf('class="totals');
    const tafqeet = html.indexOf('class="tafqeet');
    const legal = html.indexOf('class="legal-footer"');
    expect(totals).toBeGreaterThan(-1);
    expect(tafqeet).toBeGreaterThan(totals);
    expect(legal).toBeGreaterThan(tafqeet);
    // The legacy amountInWords line still renders (additive — both
    // members are the caller's own choice).
    expect(html).toContain("ألف وثلاثمائة واثنان وعشرون ريالاً سعودياً وخمسون هللة");
  });

  it("a4-document with NO tafqeet member renders byte-identically (the additive law)", () => {
    const withBlock = renderA4Document({
      ...documentPayload,
      tafqeet: { words: "كلمات", pendingReview: false },
    });
    expect(withBlock).toContain('class="tafqeet');
    const without = renderA4Document(documentPayload);
    expect(without).not.toContain('class="tafqeet');
    // A reviewed narration carries NO pending notice.
    const reviewed = renderA4Document({
      ...documentPayload,
      tafqeet: { words: "كلمات", pendingReview: false },
    });
    expect(reviewed).not.toContain("بانتظار المراجعة اللغوية");
  });

  it("the designer's layout hides/re-orders the tafqeet section like any movable block", () => {
    const hidden = renderA4Document({
      ...documentPayload,
      tafqeet: { words: "كلمات", pendingReview: false },
      layout: { sections: { tafqeet: { visible: false, order: 4 } } },
    });
    expect(hidden).not.toContain('class="tafqeet');
    // An ABSENT layout entry for a member-less payload renders no
    // dead section (the undefined-layout join stays byte-identical).
    expect(renderA4Document(documentPayload)).not.toContain('class="tafqeet');
  });

  it("the EN locale renders the EN caption + the EN pending notice", () => {
    const html = renderA4Document({
      ...documentPayload,
      locale: "en",
      tafqeet: { words: "one thousand riyal", pendingReview: true },
    });
    expect(html).toContain("Amount in words");
    expect(html).toContain("pending the native Arabic review");
    expect(html).not.toContain("المبلغ كتابةً");
  });

  it("a4-report renders the narration line under the totals (the report's bottom line)", () => {
    const html = renderA4Report({
      ...reportPayload("ar"),
      tafqeet: { words: "صفر ريال", pendingReview: true },
    });
    expect(html).toContain("المبلغ كتابةً");
    expect(html).toContain("صفر ريال");
    expect(html).toContain("بانتظار المراجعة اللغوية");
    const totals = html.indexOf('class="totals');
    const tafqeet = html.indexOf('class="tafqeet');
    const assertions = html.indexOf('class="assertions"');
    expect(tafqeet).toBeGreaterThan(totals);
    expect(assertions).toBeGreaterThan(tafqeet);
    // The member-less report render carries no line.
    expect(renderA4Report(reportPayload("ar"))).not.toContain('class="tafqeet');
  });

  it("the thermal receipts render the FIXED narration line (no movable sections — the W-200 law)", () => {
    const html = renderReceipt80(
      receiptPayload({
        template: "receipt-80",
        tafqeet: { words: "ستة وخمسون ريالاً وخمسون هللةً", pendingReview: true },
      }),
    );
    expect(html).toContain("المبلغ كتابةً");
    expect(html).toContain("ستة وخمسون ريالاً وخمسون هللةً");
    expect(html).toContain("بانتظار المراجعة اللغوية");
    // The member-less receipt render carries no line.
    expect(renderReceipt80(receiptPayload({ template: "receipt-80" }))).not.toContain("المبلغ كتابةً");
    expect(renderReceipt58(receiptPayload())).not.toContain("المبلغ كتابةً");
  });
});

describe("receipt-58 / receipt-80 (POS roll prints, §1)", () => {
  it("receipt-58 marks offline documents with OFF- and the pending-sync line", () => {
    const html = renderReceipt58(receiptPayload({ offlineNo: "20260115-0007" }));
    expect(html).toContain("OFF-");
    expect(html).toContain("20260115-0007");
    expect(html).toContain("pending sync");
    expect(html).toContain("بانتظار المزامنة");
  });

  it("a synced receipt carries no offline marker", () => {
    const html = renderReceipt80(receiptPayload({ template: "receipt-80" }));
    expect(html).not.toContain("OFF-");
    expect(html).not.toContain("pending sync");
  });
});

describe("template registry + fonts (§1–§2)", () => {
  it("PRINT_TEMPLATE_VERSIONS freezes the four base templates (v2 for the QR-image templates) + the three W-13 contracting additions (v1) + the W-218 payslip (v1)", () => {
    expect(Object.keys(PRINT_TEMPLATE_VERSIONS).sort()).toEqual([
      "a4-document",
      "a4-payslip",
      "a4-progress-certificate",
      "a4-report",
      "a4-retention-statement",
      "a4-sub-certificate",
      "receipt-58",
      "receipt-80",
    ]);
    // PHASE-037 (H-02): the three invoice-bearing templates gained the
    // pre-rendered QR image block → v2; a4-report is untouched → v1.
    // PHASE-062 (W-218 — T-10, FD-21/FD-24): a4-document v2 → v3 gains
    // the OPTIONAL overlay (watermark + DRAFT stamp) + layout (section
    // order/visibility) members — additive, undefined = the v2 render
    // byte-identical (proven in the ux print-studio render spec); the
    // payslip template enters at v1.
    // PHASE-063 (W-235 — T-05, DF-03): every money template gains the
    // OPTIONAL tafqeet narration member (additive, undefined = the
    // prior render byte-identical — proven above).
    expect(PRINT_TEMPLATE_VERSIONS["a4-document"]).toBe(4);
    expect(PRINT_TEMPLATE_VERSIONS["receipt-80"]).toBe(3);
    expect(PRINT_TEMPLATE_VERSIONS["receipt-58"]).toBe(3);
    expect(PRINT_TEMPLATE_VERSIONS["a4-report"]).toBe(2);
    expect(PRINT_TEMPLATE_VERSIONS["a4-payslip"]).toBe(2);
    // PHASE-048 (W-13 — T-16): the three bilingual contracting templates
    // (contracting-templates.ts) — v1 at introduction (additive registry
    // keys; the base four unchanged above).
    expect(PRINT_TEMPLATE_VERSIONS["a4-progress-certificate"]).toBe(1);
    expect(PRINT_TEMPLATE_VERSIONS["a4-sub-certificate"]).toBe(1);
    expect(PRINT_TEMPLATE_VERSIONS["a4-retention-statement"]).toBe(1);
  });

  it("the print stylesheet embeds the woff2 fonts as data URIs (no network fetch)", () => {
    const html = renderA4Report(reportPayload("ar"));
    expect(html).toContain("data:font/woff2;base64,");
    expect(Object.keys(EMBEDDED_FONTS).length).toBeGreaterThan(0);
  });

  it("pageFooterTemplate('ar') carries the localized page label", () => {
    expect(pageFooterTemplate("ar")).toContain("صفحة");
    expect(pageFooterTemplate("en")).toContain("Page");
  });
});
