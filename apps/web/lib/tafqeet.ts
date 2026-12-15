/**
 * PHASE-063 (W-235 — T-05, D-04, dated 2026-12-15): THE CLIENT-SIDE
 * MIRROR of the Tafqeet narration service — the hijri-calendar
 * precedent's own law (the sign-off record §6's "if a web mirror is
 * needed (client-side narration), the MIRROR LAW applies"): the
 * authoritative implementation lives in the API
 * (apps/api/src/modules/localization/domain/tafqeet.ts +
 * tafqeet-data.ts — W-234's pure versioned service machine-proven
 * against the INDEPENDENT Python derivation on every golden row), and
 * this helper reproduces it VERBATIM (the currency-unit map as data,
 * the same grammar tables, the same string-exact parsing, the same
 * typed refusals) so a client-side money surface (the POS counter's
 * live cart total — computed in the browser BEFORE any server call
 * exists) can NEVER disagree with what the API narrates on the same
 * document. Any change there MUST be mirrored here (the
 * shared-kernel rule the hijri mirror uses); the API's golden suite
 * (TS ≡ the Python derivation, all 309 rows) is the provenance
 * guarantee on the API side and the anchor pins in
 * lib/__tests__/tafqeet.test.ts keep this mirror honest.
 *
 * THE HONESTY MECHANISMS (carried verbatim from the service):
 *
 * 1. THE CURRENCY-UNIT MAP IS EXTENSIBLE DATA, NEVER CODE — every unit
 *    carries its own grammatical forms + gender; the feminine minors
 *    (هللة · بيسة) drive the feminine agreement.
 *
 * 2. THE METHOD IS VERSIONED — TAFQEET_METHOD_VERSION mirrors the
 *    grammar's version; corrections are DELIBERATE through the bump,
 *    on BOTH sides in the same change.
 *
 * 3. THE TYPED REFUSALS ARE THE FAIL-CLOSED FLOOR — an unmapped
 *    currency, a malformed amount, a negative, a magnitude beyond the
 *    shipped grammar, or a real sub-minor digit each throw the same
 *    typed errors the API throws (same codes, same messages); the
 *    client render surfaces CATCH them and render NO line — never a
 *    guessed wording, never a silently rounded total.
 *
 * 4. THE REVIEW RIDER RIDES EVERY RESULT — TAFQEET_REVIEW_STATUS
 *    mirrors the W-234 sign-off record's own status (the single
 *    source: audit-evidence/phase063-plan/w234-tafqeet-signoff.md);
 *    the render surfaces carry the honest pending notice while the
 *    record is PENDING. The CHEQUE legal framing (فقط … لا غير) is
 *    never rendered on-screen by a client surface — the on-screen
 *    planes render the BARE words form only.
 */
import { DomainError } from "@erp/domain-core";

// -- the shipped data (verbatim from tafqeet-data.ts) ------------------------------

/** The Tafqeet grammar's version — bumped DELIBERATELY on any wording
 * correction (mirrors the API's own constant; both sides bump together). */
export const TAFQEET_METHOD_VERSION = 1;

/**
 * The native-Arabic-reviewer sign-off status — the phase doc's own
 * risk mitigation. PENDING until the owner's native-Arabic review of
 * the golden set is recorded in the sign-off record; flipped to
 * REVIEWED only in the same commit that records the sign-off.
 */
export type TafqeetReviewStatus = "PENDING_NATIVE_ARABIC_REVIEW" | "REVIEWED";

/** The review status mirrored from the sign-off record (see above). */
export const TAFQEET_REVIEW_STATUS: TafqeetReviewStatus = "PENDING_NATIVE_ARABIC_REVIEW";

/** The sign-off record's in-repo path (the single source of truth
 * the status mirrors — the metadata surface links it). */
export const TAFQEET_SIGNOFF_RECORD_PATH = "audit-evidence/phase063-plan/w234-tafqeet-signoff.md";

/** The golden set's provenance artifact — the INDEPENDENT Python
 * implementation of the same disclosed grammar that derived the
 * golden fixtures (machine-generated, never hand-typed). */
export const TAFQEET_GOLDEN_PROVENANCE_PATH = "audit-evidence/phase063-plan/w234-tafqeet-golden.py";

/** The grammatical forms of one currency unit (the noun the counted
 * amount takes) + its gender (drives the numeral agreement: هللة is
 * feminine → ست هللات, never ستة هللات). */
export interface TafqeetUnitForms {
  /** The singular nominative/base form — ريال · هللة · درهم · فلس … */
  readonly singular: string;
  /** The dual form — ريالان · هللتان · درهمان · فلسان … */
  readonly dual: string;
  /** The plural form (the 3–10 تمييز) — ريالات · هللات · دراهم ·
   * فلوس … */
  readonly plural: string;
  /** The unit's grammatical gender — drives the numeral agreement. */
  readonly feminine: boolean;
}

/** A shipped currency — the extensible data row (D-04). */
export interface TafqeetCurrencySpec {
  readonly code: TafqeetCurrencyCode;
  readonly nameEn: string;
  readonly nameAr: string;
  /** The major (integer) unit's forms. */
  readonly major: TafqeetUnitForms;
  /** The minor (fraction) unit's forms. */
  readonly minor: TafqeetUnitForms;
  /** How many minor units make one major unit — 100 (halala grid)
   * or 1000 (the fils grid: KWD/BHD/OMR). */
  readonly minorPerMajor: 100 | 1000;
}

/** The shipped currency codes (the map's keys — the extensible data
 * per D-04: "ريال/هللة · درهم/فلس · دينار/فلس …"). The regional set
 * the phase's own scope names: the GCC matrix currencies + the Yemen
 * and Jordan pack currencies. */
export type TafqeetCurrencyCode =
  | "SAR"
  | "AED"
  | "QAR"
  | "KWD"
  | "BHD"
  | "OMR"
  | "EGP"
  | "JOD"
  | "YER";

/** The currency-unit map — extensible data, never code (D-04). A
 * new currency adds a row here and the whole grammar applies; the
 * feminine units (هللة SAR · بيسة OMR) carry the feminine agreement. */
export const TAFQEET_CURRENCIES: Readonly<Record<TafqeetCurrencyCode, TafqeetCurrencySpec>> = {
  SAR: {
    code: "SAR",
    nameEn: "Saudi riyal",
    nameAr: "ريال سعودي",
    major: { singular: "ريال", dual: "ريالان", plural: "ريالات", feminine: false },
    minor: { singular: "هللة", dual: "هللتان", plural: "هللات", feminine: true },
    minorPerMajor: 100,
  },
  AED: {
    code: "AED",
    nameEn: "UAE dirham",
    nameAr: "درهم إماراتي",
    major: { singular: "درهم", dual: "درهمان", plural: "دراهم", feminine: false },
    minor: { singular: "فلس", dual: "فلسان", plural: "فلوس", feminine: false },
    minorPerMajor: 100,
  },
  QAR: {
    code: "QAR",
    nameEn: "Qatari riyal",
    nameAr: "ريال قطري",
    major: { singular: "ريال", dual: "ريالان", plural: "ريالات", feminine: false },
    minor: { singular: "درهم", dual: "درهمان", plural: "دراهم", feminine: false },
    minorPerMajor: 100,
  },
  KWD: {
    code: "KWD",
    nameEn: "Kuwaiti dinar",
    nameAr: "دينار كويتي",
    major: { singular: "دينار", dual: "ديناران", plural: "دنانير", feminine: false },
    minor: { singular: "فلس", dual: "فلسان", plural: "فلوس", feminine: false },
    minorPerMajor: 1000,
  },
  BHD: {
    code: "BHD",
    nameEn: "Bahraini dinar",
    nameAr: "دينار بحريني",
    major: { singular: "دينار", dual: "ديناران", plural: "دنانير", feminine: false },
    minor: { singular: "فلس", dual: "فلسان", plural: "فلوس", feminine: false },
    minorPerMajor: 1000,
  },
  OMR: {
    code: "OMR",
    nameEn: "Omani riyal",
    nameAr: "ريال عماني",
    major: { singular: "ريال", dual: "ريالان", plural: "ريالات", feminine: false },
    minor: { singular: "بيسة", dual: "بيستان", plural: "بيسات", feminine: true },
    minorPerMajor: 1000,
  },
  EGP: {
    code: "EGP",
    nameEn: "Egyptian pound",
    nameAr: "جنيه مصري",
    major: { singular: "جنيه", dual: "جنيهان", plural: "جنيهات", feminine: false },
    minor: { singular: "قرش", dual: "قرشان", plural: "قروش", feminine: false },
    minorPerMajor: 100,
  },
  JOD: {
    code: "JOD",
    nameEn: "Jordanian dinar",
    nameAr: "دينار أردني",
    major: { singular: "دينار", dual: "ديناران", plural: "دنانير", feminine: false },
    minor: { singular: "فلس", dual: "فلسان", plural: "فلوس", feminine: false },
    minorPerMajor: 100,
  },
  YER: {
    code: "YER",
    nameEn: "Yemeni riyal",
    nameAr: "ريال يمني",
    major: { singular: "ريال", dual: "ريالان", plural: "ريالات", feminine: false },
    minor: { singular: "فلس", dual: "فلسان", plural: "فلوس", feminine: false },
    minorPerMajor: 100,
  },
};

/** The accusative (11–99 تمييز) form of a unit — DERIVED from the
 * singular, never stored twice: the masculine units take the alef +
 * tanween (ريال → ريالاً · درهم → درهماً · فلس → فلساً · قرش → قرشاً ·
 * جنيه → جنيهاً · دينار → ديناراً), the feminine taa-marbouta units
 * take the bare tanween (هللة → هللةً · بيسة → بيسةً). */
export function tafqeetUnitAccusative(unit: TafqeetUnitForms): string {
  return unit.feminine ? `${unit.singular}\u064B` : `${unit.singular}\u0627\u064B`;
}

/** The shipped grammar's magnitude ceiling — the integer part may
 * carry at most twelve digits (billions); a trillion or more is a
 * typed refusal, never an invented تريليون (the fail-closed choice,
 * disclosed in the method metadata). */
export const TAFQEET_MAX_INTEGER_DIGITS = 12;

// -- the typed refusals (verbatim from localization-errors.ts) ----------------------

/** The money narration's input floor — the same code + message the
 * API throws: a malformed amount string, a negative (a legal narration
 * never renders a minus), a magnitude beyond the shipped grammar, a
 * precision finer than the currency's minor grid (never a silently
 * rounded line), or a real fraction on the pure-number form. */
export class TafqeetInputInvalidError extends DomainError {
  constructor(details: {
    reason:
      | "MALFORMED_AMOUNT_STRING"
      | "NEGATIVE_AMOUNT_REFUSED"
      | "BEYOND_SHIPPED_GRAMMAR_RANGE"
      | "PRECISION_BEYOND_CURRENCY_MINOR_UNIT"
      | "FRACTION_NOT_SUPPORTED";
    amount: string;
    currency?: TafqeetCurrencyCode;
  }) {
    const guidance: Record<typeof details.reason, string> = {
      MALFORMED_AMOUNT_STRING: "pass a plain decimal string like 1234.56 (digits and at most one point; a canonical string, never exponent or localized forms)",
      NEGATIVE_AMOUNT_REFUSED: "a legal money narration never renders a negative — pass the absolute amount or refuse at the document boundary",
      BEYOND_SHIPPED_GRAMMAR_RANGE: "the shipped grammar narrates at most twelve integer digits (999,999,999,999) — larger magnitudes are a typed refusal, never an invented scale word",
      PRECISION_BEYOND_CURRENCY_MINOR_UNIT: "the amount carries more fraction digits than the currency's minor grid — round at the money boundary; the narrator never silently rounds a legal line",
      FRACTION_NOT_SUPPORTED: "the pure-number form narrates integers only — the money form (tafqeetMoney) is the fraction path",
    };
    super(
      "TAFQEET_INPUT_INVALID",
      `Tafqeet narration refused (${details.amount}${details.currency ? ` ${details.currency}` : ""}): ${details.reason} — ${guidance[details.reason]}`,
      details,
    );
  }
}

/** The currency is outside the shipped map — the same code + message
 * the API throws: the map is extensible data, never a guessed unit. */
export class TafqeetCurrencyUnknownError extends DomainError {
  constructor(details: { currency: string; supported: readonly TafqeetCurrencyCode[] }) {
    super(
      "TAFQEET_CURRENCY_UNKNOWN",
      `Tafqeet narration refused: ${details.currency} is not in the shipped currency-unit map — supported: ${details.supported.join(", ")}; ` +
        `add the currency's data row (D-04: the map is extensible data, never a guessed unit)`,
      details,
    );
  }
}

// -- the grammar tables (the disclosed Saudi business standard) ----------------------

/** The grammatical gender a numeral agrees with. */
export type TafqeetGender = "masculine" | "feminine";

const UNITS: Readonly<Record<TafqeetGender, readonly string[]>> = {
  // index 0 is unused; 1–9.
  masculine: ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة"],
  feminine: ["", "واحدة", "اثنتان", "ثلاث", "أربع", "خمس", "ست", "سبع", "ثمان", "تسع"],
};

/** The teens 11–19 (index 0 unused; 11→index 1 … 19→index 9). */
const TEENS: Readonly<Record<TafqeetGender, readonly string[]>> = {
  masculine: [
    "",
    "أحد عشر",
    "اثنا عشر",
    "ثلاثة عشر",
    "أربعة عشر",
    "خمسة عشر",
    "ستة عشر",
    "سبعة عشر",
    "ثمانية عشر",
    "تسعة عشر",
  ],
  feminine: [
    "",
    "إحدى عشرة",
    "اثنتا عشرة",
    "ثلاث عشرة",
    "أربع عشرة",
    "خمس عشرة",
    "ست عشرة",
    "سبع عشرة",
    "ثمان عشرة",
    "تسع عشرة",
  ],
};

/** The tens 20–90 (index 2→عشرون … 9→تسعون) — gender-invariant. */
const TENS: readonly string[] = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];

/** The hundreds 100–900 — the مائة orthography per D-04's own
 * anchors (مائتان · ثلاثمائة). */
const HUNDREDS: readonly string[] = [
  "",
  "مائة",
  "مائتان",
  "ثلاثمائة",
  "أربعمائة",
  "خمسمائة",
  "ستمائة",
  "سبعمائة",
  "ثمانمائة",
  "تسعمائة",
];

/** The dual مائتان in the construct state — before the scale word or
 * the currency noun it directly governs (مائتا ألف · مائتا ريال). */
const HUNDREDS_DUAL_CONSTRUCT = "مائتا";

/** One scale's word family (ألف · مليون · مليار): the bare form, the
 * dual, the dual's construct state, the plural, the 11–99 accusative,
 * and the accusative's construct state (before the currency noun). */
interface TafqeetScaleWord {
  readonly one: string;
  readonly dual: string;
  readonly dualConstruct: string;
  readonly plural: string;
  readonly accusative: string;
  readonly accusativeConstruct: string;
}

const SCALES: readonly TafqeetScaleWord[] = [
  { one: "ألف", dual: "ألفان", dualConstruct: "ألفا", plural: "آلاف", accusative: "ألفاً", accusativeConstruct: "ألف" },
  { one: "مليون", dual: "مليونان", dualConstruct: "مليونا", plural: "ملايين", accusative: "مليوناً", accusativeConstruct: "مليون" },
  { one: "مليار", dual: "ملياران", dualConstruct: "مليارا", plural: "مليارات", accusative: "ملياراً", accusativeConstruct: "مليار" },
];

// -- the amount parsing (string-exact; never a float path) --------------------------

/** A parsed decimal amount — the canonical integer digits (no leading
 * zeros; "0" for zero) and the raw fraction digits (no padding). */
interface ParsedAmount {
  readonly intDigits: string;
  readonly fracDigits: string;
}

/** Parses a plain decimal string — digits with at most one point —
 * rejecting everything else (a dangling point, exponent forms,
 * localized separators, empty strings). The ADR-0009 Math.* ban is
 * honored trivially: the whole narration is string and integer
 * arithmetic. */
function parseDecimalAmount(input: string): ParsedAmount | null {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(input);
  if (match === null) {
    return null;
  }
  const intDigits = (match[1] ?? "").replace(/^0+(?=\d)/, "");
  const fracDigits = match[2] ?? "";
  return { intDigits, fracDigits };
}

/** The magnitude ceiling as a literal (twelve integer digits — see
 * TAFQEET_MAX_INTEGER_DIGITS). */
const TAFQEET_MAGNITUDE_CEILING = 1000000000000;

/** Normalizes any input to its plain decimal string, throwing the
 * INPUT-class refusals shared by both forms: the non-finite class, the
 * negative policy (a legal narration never renders a minus), the
 * magnitude ceiling (never an invented تريليون), and the e-notation
 * class (a JS number ≥ 1e21 renders exponentially — and is beyond the
 * ceiling anyway; the sub-ceiling exponent forms are the tiny
 * magnitudes: pass a canonical string). */
function prepareAmountString(amount: string | number, currency?: TafqeetCurrencyCode): string {
  let amountString: string;
  if (typeof amount === "number") {
    if (!Number.isFinite(amount)) {
      throw new TafqeetInputInvalidError({ reason: "MALFORMED_AMOUNT_STRING", amount: String(amount), currency });
    }
    if (amount < 0) {
      throw new TafqeetInputInvalidError({ reason: "NEGATIVE_AMOUNT_REFUSED", amount: String(amount), currency });
    }
    if (amount >= TAFQEET_MAGNITUDE_CEILING) {
      throw new TafqeetInputInvalidError({ reason: "BEYOND_SHIPPED_GRAMMAR_RANGE", amount: String(amount), currency });
    }
    amountString = String(amount);
    if (/[eE]/.test(amountString)) {
      // The only e-notation left below the ceiling is a sub-minor
      // magnitude — never a guessed narration: pass a canonical string.
      throw new TafqeetInputInvalidError({ reason: "MALFORMED_AMOUNT_STRING", amount: amountString, currency });
    }
  } else {
    amountString = amount.trim();
  }
  if (amountString.startsWith("-")) {
    throw new TafqeetInputInvalidError({ reason: "NEGATIVE_AMOUNT_REFUSED", amount: amountString, currency });
  }
  return amountString;
}

/** Validates and splits a money amount for a currency — the typed
 * refusals live here: the malformed string floor, the magnitude
 * ceiling, and the minor-grid precision floor. TRAILING ZEROS DO NOT
 * ADD PRECISION: "1234.5600" is exactly 1234.56 (the canonical minor
 * grid), while "1.005" carries a real sub-halala digit — the
 * significant fraction is the honest grid check, and a real sub-minor
 * digit is the typed refusal (never a silently rounded line). */
function parseMoneyAmount(
  amount: string | number,
  currency: TafqeetCurrencySpec,
): { intDigits: string; minorValue: number; canonical: string } {
  const amountString = prepareAmountString(amount, currency.code);
  const parsed = parseDecimalAmount(amountString);
  if (parsed === null) {
    throw new TafqeetInputInvalidError({ reason: "MALFORMED_AMOUNT_STRING", amount: amountString, currency: currency.code });
  }
  if (parsed.intDigits.length > TAFQEET_MAX_INTEGER_DIGITS) {
    throw new TafqeetInputInvalidError({ reason: "BEYOND_SHIPPED_GRAMMAR_RANGE", amount: amountString, currency: currency.code });
  }
  const minorDigits = currency.minorPerMajor === 1000 ? 3 : 2;
  const significantFrac = parsed.fracDigits.replace(/0+$/, "");
  if (significantFrac.length > minorDigits) {
    throw new TafqeetInputInvalidError({ reason: "PRECISION_BEYOND_CURRENCY_MINOR_UNIT", amount: amountString, currency: currency.code });
  }
  const minorDigitsString = significantFrac.padEnd(minorDigits, "0");
  const minorValue = Number(minorDigitsString);
  const canonical = `${parsed.intDigits}.${minorDigitsString}`;
  return { intDigits: parsed.intDigits, minorValue, canonical };
}

// -- the group narration (1–999) ---------------------------------------------------

/** Narrates one 3-digit group (1–999) WITHOUT its counted noun —
 * "مائة وأربعة وثلاثون"; the units 1/2 keep their عددي forms here
 * (the pure-number and scale contexts; the final-position absorption
 * is narrateWithNoun's own law). `hundredDualConstruct` renders the
 * exact 200 as مائتا when its governing noun directly follows. */
function narrateGroup(value: number, gender: TafqeetGender, hundredDualConstruct: boolean): string {
  const hundreds = (value - (value % 100)) / 100;
  const rest = value % 100;
  const parts: string[] = [];
  if (hundreds >= 1) {
    parts.push(hundreds === 2 && rest === 0 && hundredDualConstruct ? HUNDREDS_DUAL_CONSTRUCT : HUNDREDS[hundreds]!);
  }
  if (rest >= 1) {
    if (rest <= 10) {
      parts.push(rest === 10 ? (gender === "feminine" ? "عشر" : "عشرة") : UNITS[gender][rest]!);
    } else if (rest <= 19) {
      parts.push(TEENS[gender][rest - 10]!);
    } else {
      const tens = (rest - (rest % 10)) / 10;
      const units = rest % 10;
      parts.push(units === 0 ? TENS[tens]! : `${UNITS[gender][units]!} و${TENS[tens]!}`);
    }
  }
  return parts.join(" و");
}

/** Narrates a 1–999 value TOGETHER WITH its counted noun — the
 * currency noun's own تمييز rules: 1 → the noun + واحد/واحدة (the
 * absorption: 101 → مائة وريال واحد, never مائة وواحد ريال), 2 → the
 * noun's dual (هللتان · مائة وريالان), 3–10 → the plural, 11–99 → the
 * accusative, the exact hundreds → the singular with the construct
 * مائتا when the noun directly follows (مائتا ريال). */
function narrateWithNoun(value: number, gender: TafqeetGender, noun: TafqeetUnitForms): string {
  const rest = value % 100;
  if (rest === 0) {
    // The exact hundreds: مائتا ريال · ثلاثمائة ريال.
    return `${narrateGroup(value, gender, true)} ${noun.singular}`;
  }
  if (rest === 1) {
    if (value === 1) {
      return `${noun.singular} ${noun.feminine ? "واحدة" : "واحد"}`;
    }
    // X01: the hundreds narrated, the final 1 absorbed into the noun phrase.
    const hundreds = (value - (value % 100)) / 100;
    return `${HUNDREDS[hundreds]!} و${noun.singular} ${noun.feminine ? "واحدة" : "واحد"}`;
  }
  if (rest === 2) {
    if (value === 2) {
      return noun.dual;
    }
    // X02: the final 2 absorbed into the noun's dual.
    const hundreds = (value - (value % 100)) / 100;
    return `${HUNDREDS[hundreds]!} و${noun.dual}`;
  }
  if (rest <= 10) {
    return `${narrateGroup(value, gender, false)} ${noun.plural}`;
  }
  return `${narrateGroup(value, gender, false)} ${tafqeetUnitAccusative(noun)}`;
}

// -- the integer assembly (billions → millions → thousands → units) ------------------

/** Splits the canonical integer digits into the 3-digit groups
 * (index 0 = units, 1 = thousands, 2 = millions, 3 = billions). */
function groupsOf(intDigits: string): [number, number, number, number] {
  const padded = intDigits.padStart(12, "0");
  const groups: [number, number, number, number] = [0, 0, 0, 0];
  for (let index = 0; index < 4; index += 1) {
    const chunk = padded.slice((3 - index) * 3, (3 - index) * 3 + 3);
    groups[index] = Number(chunk);
  }
  return groups;
}

/** Narrates one SCALE group (1–999 counts of ألف · مليون · مليار) —
 * the scale word is itself a counted noun, so its form follows the
 * group's own تمييز class (the FINAL-1/2 absorption included — the
 * mirror of narrateWithNoun's law for scale words): 1 → the bare
 * scale (ألف · X01 → مائة وألف), 2 → the dual (ألفان · مائة وألفان,
 * the construct ألفا when the currency noun directly follows),
 * 3–10 → the numeral + plural (ثلاثة آلاف · مائة وثلاثة آلاف),
 * 11–99 → the narration + singular accusative (خمسة عشر ألفاً ·
 * مائة وأربعة وثلاثون ألفاً, the tanween dropping in the construct),
 * the exact hundreds → the narration + bare scale (مائتا ألف ·
 * ثلاثمائة ألف). */
function narrateScaleGroup(group: number, scale: TafqeetScaleWord, nounFollows: boolean): string {
  const rest = group % 100;
  if (rest === 0) {
    // The exact hundreds: the scale word always follows — مائتا ألف.
    return `${narrateGroup(group, "masculine", true)} ${scale.one}`;
  }
  if (rest === 1) {
    if (group === 1) {
      return scale.one;
    }
    // X01: the hundreds narrated, the final 1 absorbed into the scale word.
    return `${narrateGroup(group - 1, "masculine", false)} و${scale.one}`;
  }
  if (rest === 2) {
    const dual = nounFollows ? scale.dualConstruct : scale.dual;
    if (group === 2) {
      return dual;
    }
    // X02: the final 2 absorbed into the scale word's dual.
    return `${narrateGroup(group - 2, "masculine", false)} و${dual}`;
  }
  if (rest <= 10) {
    return `${narrateGroup(group, "masculine", false)} ${scale.plural}`;
  }
  return `${narrateGroup(group, "masculine", false)} ${nounFollows ? scale.accusativeConstruct : scale.accusative}`;
}

/** Narrates the FULL integer part with the counted noun attached at
 * its grammatical position — the scales cascade (billions → millions
 * → thousands), each group classified by its own تمييز rule, the
 * currency noun following the last significant part. When the units
 * group is empty the noun follows the scale word and stays singular
 * (ألف ريال · ثلاثة آلاف ريال · خمسة عشر ألف ريال — the dual and
 * 11–99 scales taking their construct states before it). */
function narrateIntegerWithNoun(intDigits: string, noun: TafqeetUnitForms): string {
  const groups = groupsOf(intDigits);
  const units = groups[0];
  const anyScale = groups[1] > 0 || groups[2] > 0 || groups[3] > 0;
  const gender: TafqeetGender = noun.feminine ? "feminine" : "masculine";

  if (!anyScale && units === 0) {
    // Zero — the disclosed form: صفر with the singular noun.
    return `صفر ${noun.singular}`;
  }

  const parts: string[] = [];
  for (let scaleIndex = 3; scaleIndex >= 1; scaleIndex -= 1) {
    const group = groups[scaleIndex]!;
    if (group === 0) {
      continue;
    }
    const scale = SCALES[scaleIndex - 1]!;
    // The currency noun follows this scale word directly when no
    // lower group is narrated — the construct states' own condition.
    const nounFollows =
      units === 0 && groups.slice(1, scaleIndex).every((lower) => lower === 0);
    parts.push(narrateScaleGroup(group, scale, nounFollows));
  }

  if (units > 0) {
    parts.push(narrateWithNoun(units, gender, noun));
  } else {
    // The noun follows the last scale word — always the singular
    // (the scale word is itself the counted word: ألف ريال ·
    // ثلاثة آلاف ريال); the construct states were prepared above.
    const last = parts.pop();
    if (last !== undefined) {
      parts.push(`${last} ${noun.singular}`);
    }
  }
  return parts.join(" و");
}

// -- the pure-number form ------------------------------------------------------------

/** Narrates a bare integer 0…999,999,999,999 — the pure-number form
 * (no currency noun; the scales keep their duals and tanween —
 * nothing follows them: ألفان · خمسة عشر ألفاً · مائتا ألف). The
 * integer-only floor is the disclosed policy: the money form is the
 * fraction path. */
function narratePureInteger(intDigits: string, gender: TafqeetGender): string {
  const groups = groupsOf(intDigits);
  const units = groups[0];
  const anyScale = groups[1] > 0 || groups[2] > 0 || groups[3] > 0;
  if (!anyScale && units === 0) {
    return "صفر";
  }
  const parts: string[] = [];
  for (let scaleIndex = 3; scaleIndex >= 1; scaleIndex -= 1) {
    const group = groups[scaleIndex]!;
    if (group === 0) {
      continue;
    }
    // Nothing follows a scale word in the pure form — the duals keep
    // their ن and the 11–99 accusatives their tanween.
    parts.push(narrateScaleGroup(group, SCALES[scaleIndex - 1]!, false));
  }
  if (units > 0) {
    parts.push(narrateGroup(units, gender, false));
  }
  return parts.join(" و");
}

// -- the public surface ---------------------------------------------------------------

/** One narrated money amount — the bare words, the legal cheque form,
 * the canonical amount, and the discipline riders (the method
 * version + the native-review status — the phase doc's own risk law
 * traveling with every result). */
export interface TafqeetMoneyResult {
  /** The canonical decimal string (the currency's full minor grid:
   * "1234.56" SAR · "1234.567" KWD). */
  readonly amount: string;
  readonly currency: TafqeetCurrencyCode;
  /** The narration: "ألف ومائتان وأربعة وثلاثون ريالاً وست وخمسون هللةً". */
  readonly words: string;
  /** The legal cheque form — the Saudi business standard's framing:
   * "فقط … لا غير". */
  readonly chequeWords: string;
  readonly methodVersion: number;
  // The API's own member is `typeof TAFQEET_REVIEW_STATUS` — which
  // resolves (cross-file, as the api declares it) to exactly the
  // const's annotated union type; the same-file reference here spells
  // that type directly (same meaning, byte-for-byte the same member).
  readonly reviewStatus: TafqeetReviewStatus;
}

/** Narrates a money amount in Arabic words (التفقيط) for one of the
 * shipped currencies — PURE and DETERMINISTIC (the same input always
 * renders the identical string; no clock, no locale, no store).
 * Throws the typed refusals (TafqeetInputInvalidError ·
 * TafqeetCurrencyUnknownError) on the fail-closed floor: a malformed
 * amount, a negative (a legal narration never renders a minus), a
 * magnitude beyond the twelve-digit ceiling, or a precision finer
 * than the currency's minor grid (never a silently rounded legal
 * line). */
export function tafqeetMoney(amount: string | number, currency: TafqeetCurrencyCode): TafqeetMoneyResult {
  const spec = TAFQEET_CURRENCIES[currency];
  if (spec === undefined) {
    throw new TafqeetCurrencyUnknownError({ currency, supported: Object.keys(TAFQEET_CURRENCIES) as TafqeetCurrencyCode[] });
  }
  const { intDigits, minorValue, canonical } = parseMoneyAmount(amount, spec);
  const minorGender: TafqeetGender = spec.minor.feminine ? "feminine" : "masculine";
  const parts: string[] = [];
  const majorIsZero = intDigits === "0";
  if (!majorIsZero) {
    parts.push(narrateIntegerWithNoun(intDigits, spec.major));
  }
  if (minorValue > 0) {
    parts.push(narrateWithNoun(minorValue, minorGender, spec.minor));
  }
  if (parts.length === 0) {
    // Zero riyals and zero halalas — the disclosed form.
    parts.push(`صفر ${spec.major.singular}`);
  }
  const words = parts.join(" و");
  return {
    amount: canonical,
    currency,
    words,
    chequeWords: `فقط ${words} لا غير`,
    methodVersion: TAFQEET_METHOD_VERSION,
    reviewStatus: TAFQEET_REVIEW_STATUS,
  };
}

/** Narrates a bare integer 0…999,999,999,999 in Arabic words — the
 * pure-number form (no currency noun; ألفان · خمسة عشر ألفاً ·
 * مائتا ألف). The integer-only floor is the disclosed policy: a
 * fractional input is the typed FRACTION_NOT_SUPPORTED refusal (the
 * money form is the fraction path). */
export function tafqeetNumber(value: string | number, gender: TafqeetGender = "masculine"): string {
  const valueString = prepareAmountString(value);
  const parsed = parseDecimalAmount(valueString);
  if (parsed === null) {
    throw new TafqeetInputInvalidError({ reason: "MALFORMED_AMOUNT_STRING", amount: valueString });
  }
  const fractionTail = parsed.fracDigits.replace(/0+$/, "");
  if (fractionTail !== "") {
    // An integer-only form: "1.0"/"1.00" are the integer 1; any real
    // fraction is the typed refusal (the money form is the fraction path).
    throw new TafqeetInputInvalidError({ reason: "FRACTION_NOT_SUPPORTED", amount: valueString });
  }
  if (parsed.intDigits.length > TAFQEET_MAX_INTEGER_DIGITS) {
    throw new TafqeetInputInvalidError({ reason: "BEYOND_SHIPPED_GRAMMAR_RANGE", amount: valueString });
  }
  return narratePureInteger(parsed.intDigits, gender);
}

/** The on-screen narration line a client surface renders — the BARE
 * words + the honest review rider (the same pair the api's on-screen
 * payloads carry): undefined whenever the fail-closed floor applies
 * (a typed refusal — an unmapped currency, a malformed amount, a
 * negative, beyond the shipped grammar, a real sub-minor digit — or
 * the surface's own flag gate is OFF). The renderers pass the
 * verdict through; NO guessed wording is ever rendered, and the
 * surface never breaks. */
export interface TafqeetOnScreenWords {
  readonly words: string;
  readonly pendingReview: boolean;
}

/** The client surface's narration helper — narrates through the
 * mirror and degrades to undefined on every typed refusal (the
 * fail-closed floor; the POS cart's live total never renders a
 * guessed or rounded wording). */
export function tafqeetOnScreenWords(
  amount: string,
  currency: string,
): TafqeetOnScreenWords | undefined {
  try {
    const result = tafqeetMoney(amount, currency as TafqeetCurrencyCode);
    return {
      words: result.words,
      pendingReview: TAFQEET_REVIEW_STATUS !== "REVIEWED",
    };
  } catch (error) {
    if (error instanceof TafqeetCurrencyUnknownError || error instanceof TafqeetInputInvalidError) {
      return undefined;
    }
    throw error;
  }
}
