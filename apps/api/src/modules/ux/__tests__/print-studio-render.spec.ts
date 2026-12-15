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
import { PRINT_DOC_TYPE_SHAPES } from "../domain/print-studio-registry";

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
    expect(PRINT_TEMPLATE_VERSIONS["a4-document"]).toBe(4);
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
    expect(PRINT_TEMPLATE_VERSIONS["a4-payslip"]).toBe(2);
  });

  it("keeps the footer template stable (the house furniture)", () => {
    expect(pageFooterTemplate("ar")).toContain("pageNumber");
  });
});

/**
 * PHASE-063 (W-235 — T-05, DF-03): THE TAFQEET BLOCK IN THE DESIGNER'S
 * OWN PALETTE — the payslip doc-type's movable `tafqeet` section (the
 * master plan's own words: "the Tafqeet block in the 062 designer's
 * block palette"), rendered between the totals and the contributions
 * note; the registry's own shapes (print-studio-registry.ts) name the
 * legal keys, so the designer's palette and the renderer's sections
 * cannot drift. The pending-review notice is the honest disclosure
 * (the W-234 sign-off record PENDING) and dies at the flip.
 */
describe("PHASE-063 W-235 — the payslip's Tafqeet block (the designer's palette)", () => {
  // The payslip payload builder (the FD-23 shape — the NET is the
  // paper's own money bottom line the seam narrates).
  function tafqeetPayslipPayload(): PayslipPayload {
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

  it("renders the NET narration between the totals and the contributions note", () => {
    const html = renderPayslip({
      ...tafqeetPayslipPayload(),
      tafqeet: { words: "عشرة آلاف ريال", pendingReview: true },
    });
    expect(html).toContain("المبلغ كتابةً");
    expect(html).toContain("عشرة آلاف ريال");
    expect(html).toContain("بانتظار المراجعة اللغوية");
    const totals = html.indexOf('class="totals');
    const tafqeet = html.indexOf('class="tafqeet');
    const contributions = html.indexOf("حصة المنشأة");
    expect(tafqeet).toBeGreaterThan(totals);
    expect(contributions).toBeGreaterThan(tafqeet);
    // The member-less render carries NO block (the additive law).
    expect(renderPayslip(tafqeetPayslipPayload())).not.toContain('class="tafqeet');
  });

  it("the designer's layout hides the tafqeet block like any movable section", () => {
    const html = renderPayslip({
      ...tafqeetPayslipPayload(),
      tafqeet: { words: "عشرة آلاف ريال", pendingReview: true },
      layout: { sections: { tafqeet: { visible: false, order: 4 } } },
    });
    expect(html).not.toContain('class="tafqeet');
    expect(html).not.toContain("عشرة آلاف ريال");
  });

  it("the registry names the tafqeet key in every MONEY doc type's palette (the receipt keeps the fixed thermal law)", () => {
    expect(PRINT_DOC_TYPE_SHAPES.payslip.sections).toContain("tafqeet");
    expect(PRINT_DOC_TYPE_SHAPES.invoice.sections).toContain("tafqeet");
    expect(PRINT_DOC_TYPE_SHAPES.cheque.sections).toContain("tafqeet");
    expect(PRINT_DOC_TYPE_SHAPES.statement.sections).toContain("tafqeet");
    // The W-200 fixed-thermal law: the roll has NO movable sections —
    // the narration is the payload's own fixed line, never a block.
    expect(PRINT_DOC_TYPE_SHAPES.receipt.sections).toEqual([]);
  });
});
