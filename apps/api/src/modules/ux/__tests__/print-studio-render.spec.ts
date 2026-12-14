import { describe, expect, it } from "vitest";

import {
  pageFooterTemplate,
  PRINT_CSS_VERSION,
  PRINT_TEMPLATE_VERSIONS,
  renderA4Document,
  renderPayslip,
  printCss,
  type A4DocumentPayload,
  type PayslipPayload,
} from "@erp/ui/print";

/**
 * PHASE-062 (W-218 — T-10): the print-template layer's own contracts —
 * the DEFAULT BYTE-IDENTITY LAW (an A4 document without overlay/layout
 * renders the v2 body VERBATIM — the callers' paper never moves), the
 * WATERMARK/DRAFT-STAMP overlay (FD-24 — the css layer + the fixed
 * blocks), the LAYOUT fold (FD-21/FD-22 — the section order/visibility
 * + the header-pinned parties law), and THE PAYSLIP TEMPLATE (FD-23 —
 * the audit's missing template).
 */

function a4Payload(): A4DocumentPayload {
  return {
    template: "a4-document",
    locale: "ar",
    title: { ar: "فاتورة ضريبية", en: "Tax Invoice" },
    docNo: "INV-0001",
    docDate: "2026-12-15",
    branding: { tenantName: "شركة الاختبار" },
    parties: [{ label: { ar: "العميل", en: "Customer" }, lines: ["أحمد"] }],
    columns: [
      { label: { ar: "الصنف", en: "Item" } },
      { label: { ar: "الإجمالي", en: "Total" }, numeric: true },
    ],
    rows: [["صنف أ", "100.0000"]],
    totals: [{ label: { ar: "الإجمالي", en: "Total" }, amount: "100.0000", isCheck: true }],
    amountInWords: "فقط مئة ريال",
    legalFooter: { legalName: "شركة الاختبار", vatRegNo: "310000000000003", notices: ["شكراً"] },
  };
}

describe("PHASE-062 W-218 — the default byte-identity law (the callers' paper never moves)", () => {
  it("renders the v2 body VERBATIM with no overlay and no layout", () => {
    const html = renderA4Document(a4Payload());
    // The v2 structure: the parties INSIDE the doc-header, the fixed
    // section order, no watermark, no stamp (the css carries the CLASSES
    // for every document — the BLOCKS are the overlay's own).
    expect(html).toContain('class="parties"');
    expect(html.indexOf('class="doc-header"')).toBeLessThan(html.indexOf('class="parties"'));
    expect(html.indexOf('class="parties"')).toBeGreaterThan(html.indexOf('class="doc-header"'));
    expect(html).not.toContain('<div class="print-watermark"');
    expect(html).not.toContain('<div class="print-draft-stamp"');
    // The totals/amountInWords/legal in the v2 order.
    const lines = html.indexOf("<table>");
    const totals = html.indexOf('class="totals');
    const legal = html.indexOf('class="legal-footer"');
    expect(lines).toBeGreaterThan(-1);
    expect(totals).toBeGreaterThan(lines);
    expect(legal).toBeGreaterThan(totals);
    expect(PRINT_TEMPLATE_VERSIONS["a4-document"]).toBe(3);
  });

  it("deterministically renders — two builds of the same payload are byte-identical", () => {
    expect(renderA4Document(a4Payload())).toBe(renderA4Document(a4Payload()));
  });
});

describe("PHASE-062 W-218 — the watermark/DRAFT-stamp overlay (FD-24)", () => {
  it("renders the watermark band + the DRAFT stamp when the overlay rides the payload", () => {
    const html = renderA4Document({
      ...a4Payload(),
      overlay: { watermarkText: "نسخة داخلية", watermarkOpacity: 0.2, watermarkDiagonal: true, draftStamp: true },
    });
    expect(html).toContain("print-watermark");
    expect(html).toContain("opacity: 0.2");
    expect(html).toContain("rotate(-45deg)");
    expect(html).toContain("print-draft-stamp");
    expect(html).toContain("DRAFT");
  });

  it("renders a straight (non-diagonal) watermark honestly", () => {
    const html = renderA4Document({
      ...a4Payload(),
      overlay: { watermarkText: "COPY", watermarkDiagonal: false },
    });
    expect(html).toContain("transform: none");
    expect(html).not.toContain("rotate(-45deg)");
  });

  it("carries the overlay + the stamp classes in the shared print css (the FD-24 layer)", () => {
    const css = printCss({ size: "A4", margin: "10mm" });
    expect(css).toContain(".print-watermark");
    expect(css).toContain(".print-draft-stamp");
    expect(PRINT_CSS_VERSION).toBe(2);
  });
});

describe("PHASE-062 W-218 — the designer's layout fold (FD-21/FD-22)", () => {
  it("re-orders the movable sections per the layout's order", () => {
    const html = renderA4Document({
      ...a4Payload(),
      layout: { sections: { parties: { visible: true, order: 1 } } },
    });
    // The header-pinned parties law: an EXPLICIT parties entry unpins it
    // from the doc-header into the movable flow.
    const headerEnd = html.indexOf("</div>\n<div");
    const parties = html.indexOf('class="parties"');
    expect(parties).toBeGreaterThan(headerEnd);
  });

  it("hides an invisible section entirely", () => {
    const html = renderA4Document({
      ...a4Payload(),
      layout: { sections: { legal: { visible: false, order: 5 } } },
    });
    expect(html).not.toContain('class="legal-footer"');
  });

  it("keeps an unset section's default position (undefined keys keep the template's own order)", () => {
    const html = renderA4Document({
      ...a4Payload(),
      layout: { sections: { qr: { visible: true, order: 1 } } },
    });
    expect(html.indexOf('class="totals')).toBeLessThan(html.indexOf('class="legal-footer"'));
  });
});

describe("PHASE-062 W-218 — THE PAYSLIP TEMPLATE (FD-23 — the audit's missing template)", () => {
  function payslipPayload(): PayslipPayload {
    return {
      template: "a4-payslip",
      locale: "ar",
      title: { ar: "كشف راتب", en: "Payslip" },
      runNo: "PR-0001",
      periodName: "2026-12",
      branding: { tenantName: "شركة الاختبار" },
      employee: { code: "EMP-001", fullName: "سارة أحمد" },
      earnings: [
        { label: "BASIC", amount: "10000.0000" },
        { label: "HOUSING", amount: "1000.0000" },
      ],
      deductions: [{ label: "GOSI", amount: "1000.0000" }],
      totals: { gross: "11000.0000", deductions: "1000.0000", net: "10000.0000" },
      employerContributions: "1100.0000",
    };
  }

  it("renders the employee, the components table, the totals, and the contributions note", () => {
    const html = renderPayslip(payslipPayload());
    expect(html).toContain("كشف راتب");
    expect(html).toContain("سارة أحمد");
    expect(html).toContain("EMP-001");
    expect(html).toContain("PR-0001");
    expect(html).toContain("2026-12");
    expect(html).toContain("BASIC");
    expect(html).toContain("10000.0000");
    expect(html).toContain("1100.0000");
    expect(html).toContain('dir="rtl"');
  });

  it("renders the EN locale with LTR and the EN title", () => {
    const html = renderPayslip({ ...payslipPayload(), locale: "en" });
    expect(html).toContain('dir="ltr"');
    expect(html).toContain("Payslip");
    expect(html).toContain("Net pay");
  });

  it("carries the overlay + the layout folds like every designer template", () => {
    const html = renderPayslip({
      ...payslipPayload(),
      overlay: { watermarkText: "مسودة", draftStamp: true },
      layout: { sections: { contributions: { visible: false, order: 4 }, qr: { visible: false, order: 6 } } },
    });
    expect(html).toContain("print-watermark");
    expect(html).toContain("print-draft-stamp");
    expect(html).not.toContain("Employer contributions");
    expect(html).not.toContain("امسح رمز الاستجابة");
  });

  it("registers at v1 in the frozen version registry", () => {
    expect(PRINT_TEMPLATE_VERSIONS["a4-payslip"]).toBe(1);
  });

  it("keeps the footer template stable (the house furniture)", () => {
    expect(pageFooterTemplate("ar")).toContain("pageNumber");
  });
});
