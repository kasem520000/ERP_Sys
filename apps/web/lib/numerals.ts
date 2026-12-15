/**
 * PHASE-063 (W-243 — T-13, OA-01; D-10): THE NUMERALS DISPLAY
 * FORMATTER — the one pure module every numeric surface renders
 * through. The 062-stored per-user flag (user_ui_preferences.
 * numerals — the W-209 column, the W-222 picker's own storage
 * surface) now RENDERS: `arabic-indic` maps the ASCII digits of a
 * DISPLAY string to the Arabic-Indic shape ٠١٢٣٤٥٦٧٨٩ (U+0660–0669);
 * `western` (the 0220 column's own DEFAULT) is the identity.
 *
 * THE LAWS (the plan's own letter, D-10):
 *
 * 1. THE DIGIT-SHAPE LAW — the shipped shape is ARABIC-INDIC
 *    ٠١٢٣٤٥٦٧٨٩ (U+0660–U+0669), NEVER the Eastern Arabic-Indic
 *    ۰۱۲۳۴۵۶۷۸۹ (U+06F0–U+06F9). The two blocks are codepoint-
 *    disjoint and glyph-distinct in the shipped font set (the
 *    per-font verification record below); the formatter maps to
 *    the Arabic-Indic block ONLY and contains no Eastern codepoint
 *    anywhere (the suite pins this at the codepoint level).
 * 2. THE EXPORT LAW (the plan's own law) — this formatter is
 *    DISPLAY-ONLY: it is NEVER applied to machine-readable export
 *    fields (CSV/Excel cells, API payloads, identifiers, codes).
 *    Exports keep ASCII digits — parsability preserved. The suite
 *    asserts the export paths stay ASCII for an arabic-indic user.
 * 3. THE DISPLAY-ONLY FLOOR — identifiers (document numbers, SKUs,
 *    IBANs, tax numbers, phone numbers) never pass through here
 *    (RTL_AND_LTR §5's always-latn class); only the standalone
 *    numeric VALUES (amounts, quantities, counts, KPI figures)
 *    render through the preference.
 *
 * PURE: no clock, no locale store, no server seam — the same string
 * + preference always produce the same output (the W-231/W-234 pure
 * service precedent), so the server pages and the client components
 * can never disagree on the same digits.
 */

/** The per-user numerals preference (the 0220 column's own
 * vocabulary — `western | arabic-indic`; the api's
 * ui-preferences floor refuses any other value typed, and the
 * W-222 picker persists exactly this shape through the
 * ux/preferences self-plane). */
export type NumeralsPreference = "western" | "arabic-indic";

/** The ARABIC-INDIC digit shape — the shipped form ٠١٢٣٤٥٦٧٨٩
 * (U+0660–U+0669): index i is the Arabic-Indic form of the ASCII
 * digit i. This block — NOT the Eastern one — is the only shape the
 * formatter ever emits (the digit-shape law). */
export const ARABIC_INDIC_DIGITS = "٠١٢٣٤٥٦٧٨٩" as const;

/** The EASTERN ARABIC-INDIC digit shape ۰۱۲۳۴۵۶۷۸۹ (U+06F0–U+06F9)
 * — documented and DELIBERATELY NEVER EMITTED: the Persian/Urdu
 * shape is a different digit vocabulary; a Gulf buyer's Arabic
 * display never mixes it in. Carried here so the suite can pin the
 * distinction (the formatter's output contains zero codepoints of
 * this block). */
export const EASTERN_ARABIC_INDIC_DIGITS = "۰۱۲۳۴۵۶۷۸۹" as const;

/**
 * THE PER-FONT DIGIT-SHAPE VERIFICATION RECORD (D-10's own law:
 * "the digit-shape correctness verified per font — the shipped
 * font set verified and documented per font"). Verified against
 * the SHIPPED @fontsource 5.3.0 set (packages/ui/src/fonts.css —
 * IBM Plex Sans Arabic · Inter · IBM Plex Mono) by parsing each
 * face's cmap (fontTools, the W-234 machine-verification
 * precedent); the live run's output is recorded verbatim in
 * `audit-evidence/phase063-plan/w243-numerals-gates.log`:
 *
 * - IBM Plex Sans Arabic (the AR default): ALL TEN Arabic-Indic
 *   digits AND all ten Eastern forms present, as DISTINCT glyphs —
 *   the two shapes never conflate in the shipped Arabic face;
 * - Inter (Latin) and IBM Plex Mono (the amounts face): NEITHER
 *   block — Latin-only faces; Arabic-Indic digits in mono/Latin
 *   cells render through the browser's own fallback chain (the
 *   digits still render — the fallback law — but not from the
 *   Latin faces' glyphs).
 */
/** One shipped font's verified digit-shape coverage. */
export type NumeralsFontVerification = Readonly<{
  arabicIndic: boolean;
  eastern: boolean;
}>;

export const NUMERALS_FONT_VERIFICATION: Readonly<Record<string, NumeralsFontVerification>> = {
  "IBM Plex Sans Arabic": { arabicIndic: true, eastern: true },
  Inter: { arabicIndic: false, eastern: false },
  "IBM Plex Mono": { arabicIndic: false, eastern: false },
};

/** The honest preference read — the column's own DEFAULT 'western'
 * unless the exact stored string is 'arabic-indic' (a malformed or
 * missing member never fabricates Arabic-Indic rendering — the
 * fail-ASCII floor; the api's own enum refusal stays the write
 * floor). */
export function numeralsPreferenceOf(value: unknown): NumeralsPreference {
  return value === "arabic-indic" ? "arabic-indic" : "western";
}

/** The digit map — ASCII 0-9 → the Arabic-Indic forms (index
 * aligned with ARABIC_INDIC_DIGITS; never any Eastern codepoint). */
function mapDigits(text: string): string {
  let out = "";
  for (const char of text) {
    const code = char.charCodeAt(0);
    out += code >= 0x30 && code <= 0x39 ? ARABIC_INDIC_DIGITS[code - 0x30] : char;
  }
  return out;
}

/** THE DISPLAY FORMATTER — the one function the numeric surfaces
 * render through: `arabic-indic` maps every ASCII digit of the
 * display string to its Arabic-Indic form, leaving every other
 * character (separators, currency codes, letters, the minus sign,
 * the already-Arabic-Indic digits) byte-identical; `western` is the
 * identity (an un-wired embed stays byte-identical to today).
 * DISPLAY-ONLY — never the export paths (the export law above). */
export function formatNumerals(text: string, numerals: NumeralsPreference): string {
  if (numerals !== "arabic-indic") {
    return text;
  }
  return mapDigits(text);
}

/** True when the text carries any Arabic-Indic digit (U+0660–0669).
 * THE EXPORT LAW'S OWN CHECKER: a machine-readable export's cells
 * must answer false — the suite asserts the CSV/Excel paths keep
 * ASCII digits for an arabic-indic user (parsability preserved). */
export function hasArabicIndicDigits(text: string): boolean {
  for (const char of text) {
    const code = char.charCodeAt(0);
    if (code >= 0x0660 && code <= 0x0669) {
      return true;
    }
  }
  return false;
}

/** True when the text carries any Eastern Arabic-Indic digit
 * (U+06F0–U+06F9) — the NEVER-EMITTED shape; the suite asserts the
 * formatter's output never answers true here. */
export function hasEasternArabicIndicDigits(text: string): boolean {
  for (const char of text) {
    const code = char.charCodeAt(0);
    if (code >= 0x06f0 && code <= 0x06f9) {
      return true;
    }
  }
  return false;
}
