import { describe, expect, it } from "vitest";

/**
 * PHASE-063 (W-243 — T-13, OA-01; D-10): THE NUMERALS DISPLAY FORMATTER
 * — the pure module every numeric surface renders through. The asserted
 * laws (the plan's own letter):
 *
 * - THE DIGIT-SHAPE LAW — the shipped shape is the ARABIC-INDIC block
 *   ٠١٢٣٤٥٦٧٨٩ (U+0660–U+0669), NEVER the Eastern ۰۱۲۳۴۵۶۷۸۹
 *   (U+06F0–U+06F9): the two blocks are codepoint-disjoint, the
 *   formatter emits ZERO Eastern codepoints on every output, and each
 *   ASCII digit maps to its exact Arabic-Indic form.
 * - THE HONEST PREFERENCE READ — anything but the exact stored
 *   'arabic-indic' is 'western' (the 0220 column's own DEFAULT; a
 *   malformed member never fabricates Arabic-Indic rendering).
 * - THE DISPLAY-ONLY FLOOR — 'western' is the identity (an un-wired
 *   embed byte-identical); separators, currency codes, letters, the
 *   minus sign, and already-Arabic-Indic digits pass through
 *   untouched; the mapping is idempotent.
 * - THE EXPORT LAW — the formatter is DISPLAY-ONLY: the CSV builder
 *   (lib/list-export — the machine-readable path) carries the raw
 *   canonical ASCII strings even for a value the formatter maps —
 *   exports never localize digits (parsability preserved; asserted
 *   here at the seam the export paths consume).
 * - THE PER-FONT VERIFICATION RECORD — the documented per-font
 *   digit-shape verification (fontTools over the shipped @fontsource
 *   set: IBM Plex Sans Arabic carries BOTH blocks as distinct glyphs;
 *   Inter + IBM Plex Mono carry neither — Latin-only faces, the
 *   fallback chain renders the digits) is pinned as data.
 */
import {
  ARABIC_INDIC_DIGITS,
  EASTERN_ARABIC_INDIC_DIGITS,
  NUMERALS_FONT_VERIFICATION,
  formatNumerals,
  hasArabicIndicDigits,
  hasEasternArabicIndicDigits,
  numeralsPreferenceOf,
} from "../numerals";
import { listToCsv } from "../list-export";

describe("PHASE-063 W-243 the numerals display formatter (the pure module)", () => {
  it("THE DIGIT-SHAPE LAW — the Arabic-Indic block is exactly U+0660–U+0669 in digit order, the Eastern block U+06F0–U+06F9, and the two blocks are disjoint", () => {
    expect(ARABIC_INDIC_DIGITS).toHaveLength(10);
    for (let index = 0; index < 10; index += 1) {
      expect(ARABIC_INDIC_DIGITS.codePointAt(index)).toBe(0x0660 + index);
    }
    expect(EASTERN_ARABIC_INDIC_DIGITS).toHaveLength(10);
    for (let index = 0; index < 10; index += 1) {
      expect(EASTERN_ARABIC_INDIC_DIGITS.codePointAt(index)).toBe(0x06f0 + index);
    }
    // The two shapes never share a codepoint (a Gulf Arabic display
    // never conflates the Arabic-Indic and Eastern forms).
    const arabicIndic = new Set<string>([...ARABIC_INDIC_DIGITS]);
    for (const eastern of EASTERN_ARABIC_INDIC_DIGITS) {
      expect(arabicIndic.has(eastern)).toBe(false);
    }
  });

  it("maps every ASCII digit to its exact Arabic-Indic form (٠=0 … ٩=9)", () => {
    for (let index = 0; index < 10; index += 1) {
      expect(formatNumerals(String(index), "arabic-indic")).toBe(ARABIC_INDIC_DIGITS[index]);
    }
    expect(formatNumerals("0123456789", "arabic-indic")).toBe("٠١٢٣٤٥٦٧٨٩");
  });

  it("never emits an Eastern Arabic-Indic codepoint on any output (the never-shipped shape)", () => {
    for (const sample of [
      "0",
      "1234.5600",
      "-9876.5432",
      "1,234,567.89",
      "1000000000000",
      "٠١٢٣٤٥٦٧٨٩ already mapped",
    ]) {
      const output = formatNumerals(sample, "arabic-indic");
      expect(hasEasternArabicIndicDigits(output)).toBe(false);
    }
  });

  it("THE DISPLAY-ONLY FLOOR — 'western' is the identity, and everything but the digits passes through untouched", () => {
    expect(formatNumerals("1,234.56 SAR", "western")).toBe("1,234.56 SAR");
    // The Arabic-Indic mapping touches ONLY the ASCII digits: the
    // grouping separator, the decimal point, the minus sign, the
    // currency code, Arabic letters, and already-Arabic-Indic digits
    // are byte-identical.
    expect(formatNumerals("1,234.56 SAR", "arabic-indic")).toBe("١,٢٣٤.٥٦ SAR");
    expect(formatNumerals("-1,234.56", "arabic-indic")).toBe("-١,٢٣٤.٥٦");
    expect(formatNumerals("قيمة", "arabic-indic")).toBe("قيمة");
    expect(formatNumerals("٠١٢٣", "arabic-indic")).toBe("٠١٢٣");
    expect(formatNumerals("—", "arabic-indic")).toBe("—");
    // Idempotent: a second pass never changes the output.
    const once = formatNumerals("99.9500", "arabic-indic");
    expect(formatNumerals(once, "arabic-indic")).toBe(once);
  });

  it("THE HONEST PREFERENCE READ — only the exact stored 'arabic-indic' renders; everything else falls to the column's own DEFAULT 'western'", () => {
    expect(numeralsPreferenceOf("arabic-indic")).toBe("arabic-indic");
    expect(numeralsPreferenceOf("western")).toBe("western");
    expect(numeralsPreferenceOf(undefined)).toBe("western");
    expect(numeralsPreferenceOf(null)).toBe("western");
    expect(numeralsPreferenceOf("ARABIC-INDIC")).toBe("western");
    expect(numeralsPreferenceOf("arabic")).toBe("western");
    expect(numeralsPreferenceOf("eastern")).toBe("western");
    expect(numeralsPreferenceOf(123)).toBe("western");
  });

  it("the digit-block checkers distinguish the two shapes (the export law's own testers)", () => {
    expect(hasArabicIndicDigits("١٢٣")).toBe(true);
    expect(hasArabicIndicDigits("123")).toBe(false);
    expect(hasArabicIndicDigits("۰۱۲")).toBe(false);
    expect(hasEasternArabicIndicDigits("۰۱۲")).toBe(true);
    expect(hasEasternArabicIndicDigits("١٢٣")).toBe(false);
    expect(hasEasternArabicIndicDigits("123")).toBe(false);
  });

  it("THE EXPORT LAW — the CSV builder (the machine-readable path) keeps ASCII digits for values the formatter maps: exports never localize digits", () => {
    const canonicalCells = ["INV-000123", "1234.5600", "42", "SAR"];
    // The display formatter WOULD map the digits (the preference-driven
    // rendering proof at the seam level)…
    expect(formatNumerals(canonicalCells[1] ?? "", "arabic-indic")).toBe("١٢٣٤.٥٦٠٠");
    expect(hasArabicIndicDigits(formatNumerals(canonicalCells[1] ?? "", "arabic-indic"))).toBe(true);
    // …but the CSV body carries the raw canonical ASCII strings — the
    // export path NEVER applies the formatter (parsability preserved).
    const csv = listToCsv(["invoiceNo", "amount", "qty", "currency"], [canonicalCells]);
    expect(hasArabicIndicDigits(csv)).toBe(false);
    expect(hasEasternArabicIndicDigits(csv)).toBe(false);
    expect(csv).toContain("1234.5600");
    // The RFC-4180/BOM shape itself is untouched by the preference.
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("\r\n");
  });

  it("THE PER-FONT VERIFICATION RECORD — the shipped font set's digit-shape verification is pinned as data (fontTools, the W-234 machine-verification precedent)", () => {
    // IBM Plex Sans Arabic (the AR default) carries ALL TEN Arabic-Indic
    // digits AND the Eastern forms, as DISTINCT glyphs — the two shapes
    // never conflate in the shipped Arabic face.
    expect(NUMERALS_FONT_VERIFICATION["IBM Plex Sans Arabic"]).toEqual({
      arabicIndic: true,
      eastern: true,
    });
    // The Latin-only faces (Inter — the Latin default; IBM Plex Mono —
    // the amounts face) carry NEITHER block: Arabic-Indic digits in
    // mono/Latin cells render through the browser's fallback chain.
    expect(NUMERALS_FONT_VERIFICATION.Inter).toEqual({ arabicIndic: false, eastern: false });
    expect(NUMERALS_FONT_VERIFICATION["IBM Plex Mono"]).toEqual({
      arabicIndic: false,
      eastern: false,
    });
    // The record covers exactly the shipped set (packages/ui/src/fonts.css).
    expect(Object.keys(NUMERALS_FONT_VERIFICATION).sort()).toEqual([
      "IBM Plex Mono",
      "IBM Plex Sans Arabic",
      "Inter",
    ]);
  });
});
