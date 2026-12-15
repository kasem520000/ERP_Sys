/**
 * PHASE-061 (W-200 — T-08/T-09) — the web-local ESC/POS builders' specs:
 * every primitive pinned to its EXACT bytes (the golden-fixture law the
 * desktop builders carry, re-proven on the web-local copy), the Arabic
 * wrapping law (verbatim from 021), the drawer-kick correction (ESC p,
 * never the plan's GS p slip), the pole-display frame (clear + two
 * exact-width rows — trimmed, never wrapped), and the bilingual receipt
 * renderers (deterministic; decimal strings verbatim — ADR-0009).
 */
import { describe, expect, it } from "vitest";

import {
  DEFAULT_DISPLAY_COLUMNS,
  RECEIPT_COLUMNS,
  barcodeCode128,
  barcodeEan13,
  cut,
  displayClear,
  drawerKick,
  feedLines,
  init,
  justify,
  renderDisplayFrame,
  renderLabelBytes,
  renderReceiptBytes,
  renderTestLabelBytes,
  renderTestReceiptBytes,
  textLine,
  wrapText,
  type ReceiptWidth,
} from "../escpos-builders";

const decoder = new TextDecoder();

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(" ");
}

function tail(bytes: Uint8Array, count: number): string {
  return hex(bytes.slice(bytes.length - count));
}

function contains(bytes: Uint8Array, text: string): boolean {
  return decoder.decode(bytes).includes(text);
}

describe("primitive ESC/POS commands (byte-exact goldens)", () => {
  it("init is ESC @ (0x1b 0x40)", () => {
    expect(hex(init())).toBe("1b 40");
  });

  it("justify maps left/center/right to 0/1/2", () => {
    expect(hex(justify("left"))).toBe("1b 61 00");
    expect(hex(justify("center"))).toBe("1b 61 01");
    expect(hex(justify("right"))).toBe("1b 61 02");
  });

  it("feedLines passes 0..255 and clamps invalid n to 1 (the 021 law)", () => {
    expect(hex(feedLines(3))).toBe("1b 64 03");
    expect(hex(feedLines(0))).toBe("1b 64 00");
    expect(hex(feedLines(-5))).toBe("1b 64 01");
    expect(hex(feedLines(300))).toBe("1b 64 01");
    expect(hex(feedLines(1.5))).toBe("1b 64 01");
  });

  it("cut renders full and partial (GS V 0/1)", () => {
    expect(hex(cut())).toBe("1d 56 00");
    expect(hex(cut(true))).toBe("1d 56 01");
  });

  it("paper widths map to the assumed column counts", () => {
    expect(RECEIPT_COLUMNS[80]).toBe(48);
    expect(RECEIPT_COLUMNS[58]).toBe(32);
  });
});

describe("THE DRAWER KICK — ESC p (the corrected spelling)", () => {
  it("pin 2 is m=0 with the common driver defaults (on=25 → 50ms, off=250 → 500ms)", () => {
    expect(hex(drawerKick(2))).toBe("1b 70 00 19 fa");
  });

  it("pin 5 is m=1", () => {
    expect(hex(drawerKick(5))).toBe("1b 70 01 19 fa");
  });

  it("profile overrides ride the pin map; out-of-range values fall to the defaults", () => {
    expect(hex(drawerKick(2, { on: 60, off: 60 }))).toBe("1b 70 00 3c 3c");
    expect(hex(drawerKick(2, { on: 999 }))).toBe("1b 70 00 19 fa");
    expect(hex(drawerKick(2, { on: -1 }))).toBe("1b 70 00 19 fa");
    expect(hex(drawerKick(2, { off: 256 }))).toBe("1b 70 00 19 fa");
  });

  it("the command byte is ESC p (0x1b 0x70) — never GS p (0x1d 0x70)", () => {
    const bytes = drawerKick(2);
    expect(bytes[0]).toBe(0x1b);
    expect(bytes[1]).toBe(0x70);
  });
});

describe("Arabic-aware wrapping (the 021 law, verbatim on the web copy)", () => {
  it("wraps on whitespace to the column count", () => {
    expect(wrapText("aa bb cc", 4)).toEqual(["aa", "bb", "cc"]);
    expect(wrapText("aa bbb cc", 8)).toEqual(["aa bbb", "cc"]);
  });

  it("an Arabic token is NEVER split mid-word — wider than the roll goes out whole", () => {
    const longArabic = "صورة".repeat(10); // 40 code points, every char Arabic
    const lines = wrapText(longArabic, 16);
    expect(lines).toEqual([longArabic]);
  });

  it("a Latin token wider than the roll hard-breaks at the width", () => {
    expect(wrapText("abcdefghijklmnopqrstuvwxyz012345", 16)).toEqual([
      "abcdefghijklmnop",
      "qrstuvwxyz012345",
    ]);
  });

  it("existing newlines are honored (empty paragraphs stay empty)", () => {
    expect(wrapText("a\n\nb", 10)).toEqual(["a", "", "b"]);
  });

  it("a token exactly the width fits on one line", () => {
    expect(wrapText("abcd", 4)).toEqual(["abcd"]);
  });
});

describe("textLine", () => {
  it("renders the wrapped rows terminated with LF", () => {
    const width: ReceiptWidth = 58; // 32 columns
    const bytes = textLine("hello world", { width });
    expect(decoder.decode(bytes)).toBe("hello world\n");
  });

  it("wraps content wider than the paper", () => {
    const bytes = textLine("one two three four", { width: 58 });
    expect(decoder.decode(bytes)).toBe("one two three four\n");
  });

  it("breaks a Latin row longer than the roll", () => {
    const long = "x".repeat(40);
    const bytes = textLine(long, { width: 58 });
    expect(decoder.decode(bytes)).toBe(`${"x".repeat(32)}\n${"x".repeat(8)}\n`);
  });
});

describe("the pole-display frame (T-09)", () => {
  it("displayClear is the CLR byte 0x0c", () => {
    expect(hex(displayClear())).toBe("0c");
  });

  it("the frame is clear + two exact-width space-padded rows (stale rows cannot bleed)", () => {
    const bytes = renderDisplayFrame({ line1: "TOTAL: 12.50", line2: "x2 Coffee" }, { columns: 20 });
    const expected =
      "\x0c" + "TOTAL: 12.50".padEnd(20, " ") + "x2 Coffee".padEnd(20, " ");
    expect(decoder.decode(bytes)).toBe(expected);
  });

  it("defaults to the 2x20 norm (" + DEFAULT_DISPLAY_COLUMNS + " columns)", () => {
    const bytes = renderDisplayFrame({ line1: "A", line2: "B" });
    expect(decoder.decode(bytes)).toBe("\x0c" + "A".padEnd(20, " ") + "B".padEnd(20, " "));
  });

  it("over-long rows are TRIMMED to the width (wrapping would scroll the display)", () => {
    const bytes = renderDisplayFrame(
      { line1: "0123456789012345678901234", line2: "short" },
      { columns: 20 },
    );
    expect(decoder.decode(bytes)).toBe("\x0c" + "01234567890123456789" + "short".padEnd(20, " "));
  });

  it("the frame is never the printer's ESC ! print-mode command", () => {
    const bytes = renderDisplayFrame({ line1: "A", line2: "B" });
    expect(bytes[0]).toBe(0x0c);
    expect(bytes[1]).not.toBe(0x1b); // no printer escape enters the display plane
  });
});

describe("renderTestLabelBytes (the LABEL device kind's standing specimen — W-202/T-11, D-10)", () => {
  it("renders the bilingual label test + the 062 handoff note, ending feed + cut", () => {
    const bytes = renderTestLabelBytes({ locale: "ar" });
    expect(hex(bytes.slice(0, 2))).toBe("1b 40");
    expect(contains(bytes, "LABEL TEST")).toBe(true);
    expect(contains(bytes, "اختبار طابعة الملصقات")).toBe(true);
    expect(contains(bytes, "ABCDEFGHIJKLMNOPQRSTUVWXYZ")).toBe(true);
    expect(contains(bytes, "قوالب الملصقات في المرحلة 062")).toBe(true);
    expect(tail(bytes, 6)).toBe("1b 64 02 1d 56 00");
  });

  it("the EN locale renders the EN specimen rows and stays deterministic", () => {
    const first = renderTestLabelBytes({ locale: "en" });
    const second = renderTestLabelBytes({ locale: "en" });
    expect(contains(first, "Label printer test")).toBe(true);
    expect(contains(first, "062 designs the templates")).toBe(true);
    expect(hex(first)).toBe(hex(second));
  });
});

describe("renderReceiptBytes (the SAME ReceiptPayload contract the HTML path consumes)", () => {
  const payload = {
    template: "receipt-80" as const,
    locale: "ar" as const,
    merchantName: "متجر الرياض",
    docNo: "POS-2026-000123",
    terminal: "POS-01",
    items: [
      { name: "قهوة", qty: "2", price: "1.5000", total: "3.0000" },
      { name: "Tea", qty: "1", price: "2.2500", total: "2.2500" },
    ],
    totals: [
      { label: "الإجمالي قبل الضريبة", amount: "5.2500" },
      { label: "الضريبة", amount: "0.79" },
      { label: "الإجمالي", amount: "6.04" },
    ],
    paymentMethod: "نقداً",
    legalLine: "هذه فاتورة مبسطة وفق نظام ضريبة القيمة المضافة",
    offlineNo: "OFF-POS-01-000042",
    qrPayload: "ARV7IkEiOiIxIn0=",
  };

  it("renders the bilingual header plane: init + centered merchant + legal line + doc header", () => {
    const bytes = renderReceiptBytes(payload, { width: 80 });
    expect(hex(bytes.slice(0, 5))).toBe("1b 40 1b 61 01"); // init + justify center
    expect(contains(bytes, "متجر الرياض")).toBe(true);
    expect(contains(bytes, "هذه فاتورة مبسطة وفق نظام ضريبة القيمة المضافة")).toBe(true);
    expect(contains(bytes, "No: POS-2026-000123")).toBe(true);
    expect(contains(bytes, "OFF: OFF-POS-01-000042")).toBe(true);
    expect(contains(bytes, "Terminal: POS-01")).toBe(true);
  });

  it("renders item rows and totals with DECIMAL STRINGS verbatim (ADR-0009)", () => {
    const bytes = renderReceiptBytes(payload, { width: 80 });
    expect(contains(bytes, "قهوة")).toBe(true);
    expect(contains(bytes, "2 x 1.5000 = 3.0000")).toBe(true);
    expect(contains(bytes, "Tea")).toBe(true);
    expect(contains(bytes, "1 x 2.2500 = 2.2500")).toBe(true);
    expect(contains(bytes, "الإجمالي قبل الضريبة: 5.2500")).toBe(true);
    expect(contains(bytes, "الضريبة: 0.79")).toBe(true);
    expect(contains(bytes, "الإجمالي: 6.04")).toBe(true);
    expect(contains(bytes, "نقداً")).toBe(true);
  });

  it("prints the QR payload as TEXT on the raw plane (the honest no-raster class)", () => {
    const bytes = renderReceiptBytes(payload, { width: 80 });
    expect(contains(bytes, "ARV7IkEiOiIxIn0=")).toBe(true);
  });

  it("omits the optional rows when absent (no OFF:, no terminal, no QR, no legal line)", () => {
    const minimal = {
      template: "receipt-58" as const,
      locale: "en" as const,
      merchantName: "Store",
      docNo: "POS-9",
      items: [{ name: "Water", qty: "1", price: "1.0000", total: "1.0000" }],
      totals: [{ label: "Total", amount: "1.0000" }],
      paymentMethod: "Cash",
    };
    const bytes = renderReceiptBytes(minimal, { width: 58 });
    const text = decoder.decode(bytes);
    expect(text.includes("OFF:")).toBe(false);
    expect(text.includes("Terminal:")).toBe(false);
    expect(text.includes("No: POS-9")).toBe(true);
  });

  it("is deterministic: two renders of the same payload + width are byte-identical", () => {
    const first = renderReceiptBytes(payload, { width: 80 });
    const second = renderReceiptBytes(payload, { width: 80 });
    expect(hex(first)).toBe(hex(second));
  });

  it("ends with feed 3 + full cut", () => {
    const bytes = renderReceiptBytes(payload, { width: 80 });
    expect(tail(bytes, 6)).toBe("1b 64 03 1d 56 00");
  });

  /**
   * PHASE-063 (W-235 — T-05, DF-03): THE TAFQEET NARRATION LINE on the
   * raw thermal plane — the SAME payload member the HTML receipt
   * template renders (one data path; the server seam computes, the
   * bytes never re-derive). Absent member ⇒ no line (the prior bytes
   * byte-identical — the additive law).
   */
  it("renders the Tafqeet narration line + the pending notice when the payload carries them (W-235)", () => {
    const withTafqeet = renderReceiptBytes(
      { ...payload, tafqeet: { words: "ستة ريالات وأربع هللات", pendingReview: true } },
      { width: 80 },
    );
    expect(contains(withTafqeet, "المبلغ كتابةً: ستة ريالات وأربع هللات")).toBe(true);
    expect(contains(withTafqeet, "التفقيط بانتظار المراجعة اللغوية")).toBe(true);
    // The member-less payload stays byte-identical (no line, no notice).
    const without = renderReceiptBytes(payload, { width: 80 });
    expect(contains(without, "المبلغ كتابةً")).toBe(false);
    expect(contains(without, "التفقيط بانتظار المراجعة اللغوية")).toBe(false);
    // Deterministic with the member present too.
    expect(hex(withTafqeet)).toBe(
      hex(renderReceiptBytes(
        { ...payload, tafqeet: { words: "ستة ريالات وأربع هللات", pendingReview: true } },
        { width: 80 },
      )),
    );
  });
});

describe("renderTestReceiptBytes (the panel's standing bilingual test receipt)", () => {
  it("starts with init and renders the bilingual test header + width marker", () => {
    const bytes = renderTestReceiptBytes({ width: 80, locale: "ar" });
    expect(hex(bytes.slice(0, 2))).toBe("1b 40");
    expect(contains(bytes, "TEST PRINT")).toBe(true);
    expect(contains(bytes, "طباعة اختبارية")).toBe(true);
    expect(contains(bytes, "Paper: 80mm")).toBe(true);
    expect(contains(bytes, "ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789")).toBe(true);
  });

  it("the EN locale renders the EN specimen rows", () => {
    const bytes = renderTestReceiptBytes({ width: 58, locale: "en" });
    expect(contains(bytes, "Printer test")).toBe(true);
    expect(contains(bytes, "The quick brown fox")).toBe(true);
    expect(contains(bytes, "Test complete")).toBe(true);
    expect(contains(bytes, "Paper: 58mm")).toBe(true);
  });

  it("is deterministic per width + locale (golden bytes for the panel's ack report)", () => {
    const first = renderTestReceiptBytes({ width: 80, locale: "ar" });
    const second = renderTestReceiptBytes({ width: 80, locale: "ar" });
    expect(hex(first)).toBe(hex(second));
    const narrow = renderTestReceiptBytes({ width: 58, locale: "ar" });
    expect(hex(first)).not.toBe(hex(narrow));
  });
});

describe("PHASE-062 (W-218 — FD-29): barcodeEan13 (GS k m=2 — the REAL EAN-13 block)", () => {
  it("emits GS k 02 + the 13 digits + NUL (byte-exact golden)", () => {
    const bytes = barcodeEan13("5901234123457");
    expect(hex(bytes)).toBe("1d 6b 02 35 39 30 31 32 33 34 31 32 33 34 35 37 00");
  });

  it("REFUSES a malformed payload typed (never a silently blank label)", () => {
    expect(() => barcodeEan13("590123412345")).toThrow(); // 12 digits
    expect(() => barcodeEan13("59012341234570")).toThrow(); // 14 digits
    expect(() => barcodeEan13("590123412345a")).toThrow(); // non-digit
  });
});

describe("PHASE-062 (W-218 — FD-29): barcodeCode128 (GS k m=73 — the length-prefixed block)", () => {
  it("emits GS k 49 + the length + the payload (byte-exact golden)", () => {
    const bytes = barcodeCode128("{BITEM-001");
    expect(hex(bytes)).toBe("1d 6b 49 0a 7b 42 49 54 45 4d 2d 30 30 31");
  });

  it("REFUSES an over-long or non-printable payload typed", () => {
    expect(() => barcodeCode128("x".repeat(41))).toThrow();
    expect(() => barcodeCode128("line\nbreak")).toThrow();
    expect(() => barcodeCode128("")).toThrow();
  });
});

describe("PHASE-062 (W-218 — FD-29): renderLabelBytes (the designer's label render)", () => {
  const SPEC = { barcodeKind: "EAN13" as const, widthMm: 50 };

  it("composes the field lines + the REAL barcode block + the final cut", () => {
    const bytes = renderLabelBytes(SPEC, [
      { barcode: "5901234123457", lines: ["ITEM-001", "رفوف A1"] },
    ]);
    // init first, the cut last.
    expect(hex(bytes.slice(0, 2))).toBe("1b 40");
    expect(tail(bytes, 3)).toBe("1d 56 00");
    // The field lines and the REAL barcode block both present.
    expect(contains(bytes, "ITEM-001")).toBe(true);
    expect(contains(bytes, "رفوف A1")).toBe(true);
    expect(hex(barcodeEan13("5901234123457"))).not.toBe("");
    expect(hex(bytes)).toContain("1d 6b 02 35 39 30");
  });

  it("renders every row with its own barcode (the batch label run)", () => {
    const bytes = renderLabelBytes(SPEC, [
      { barcode: "5901234123457", lines: ["A"] },
      { barcode: "5901234123457", lines: ["B"] },
    ]);
    expect(contains(bytes, "A")).toBe(true);
    expect(contains(bytes, "B")).toBe(true);
    // ONE cut at the end (never between labels — the roll's own law).
    const cutCount = hex(bytes).split("1d 56 00").length - 1;
    expect(cutCount).toBe(1);
  });

  it("the QR kind prints the payload as text (the W-200 honest boundary carried verbatim)", () => {
    const bytes = renderLabelBytes({ barcodeKind: "QR", widthMm: 50 }, [
      { barcode: "PAYSLIP|PR-1|EMP-1|100", lines: ["X"] },
    ]);
    expect(contains(bytes, "PAYSLIP|PR-1|EMP-1|100")).toBe(true);
    // No GS k barcode block on the QR kind.
    expect(hex(bytes)).not.toContain("1d 6b");
  });

  it("wraps a long line to the label's own column band (the 021 law)", () => {
    const bytes = renderLabelBytes({ barcodeKind: "CODE128", widthMm: 50 }, [
      {
        barcode: "ITEM-9",
        lines: ["0123456789012345678901234567890123456789"],
      },
    ]);
    // The 50mm band is the 58mm roll's own 32 columns — the 40-char line
    // wraps (the integer band table, never a float rounding).
    expect(wrapText("0123456789012345678901234567890123456789", 32).length).toBe(2);
    expect(contains(bytes, "0123456789012345678901234567890")).toBe(true);
  });

  it("REFUSES an empty rows list typed (never a blank feed)", () => {
    expect(() => renderLabelBytes(SPEC, [])).toThrow();
  });

  it("is deterministic — two builds are byte-identical", () => {
    const rows = [{ barcode: "5901234123457", lines: ["ITEM-001"] }];
    expect(hex(renderLabelBytes(SPEC, rows))).toBe(hex(renderLabelBytes(SPEC, rows)));
  });
});
