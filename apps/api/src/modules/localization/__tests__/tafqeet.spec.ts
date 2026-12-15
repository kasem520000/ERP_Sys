import { describe, expect, it } from "vitest";

import { TafqeetCurrencyUnknownError, TafqeetInputInvalidError } from "../domain/localization-errors";
import {
  TAFQEET_CURRENCIES,
  TAFQEET_GOLDEN_PROVENANCE_PATH,
  TAFQEET_MAX_INTEGER_DIGITS,
  TAFQEET_METHOD_VERSION,
  TAFQEET_REVIEW_STATUS,
  TAFQEET_SIGNOFF_RECORD_PATH,
  tafqeetUnitAccusative,
  type TafqeetCurrencyCode,
} from "../domain/tafqeet-data";
import { tafqeetMoney, tafqeetMethodInfo, tafqeetNumber } from "../domain/tafqeet";

/**
 * PHASE-063 (W-234 — T-04, D-04): THE TAFQEET PLATFORM SERVICE'S OWN
 * SUITE — the versioned pure money-to-Arabic-words service (the wave
 * ledger's own letter: "the versioned pure service (the currency-unit
 * map as data, fractions, dual/plural grammar)").
 *
 * THE FIXTURE PROVENANCE (the honest disclosure, pinned here): the
 * grammar-anchor fixtures below are the PLAN'S OWN LETTER — D-04's
 * pinned forms (مائتان · ثلاثمائة · ألفان · ريالان · هللتان) and the
 * wave's own example (1234.56 → the exact narration the platform
 * mandate opens with) — plus the structural derivations of the
 * disclosed Saudi business-standard grammar. The BAND-by-BAND golden
 * set (the machine-generated fixtures derived by the INDEPENDENT
 * Python implementation of the same disclosed grammar) rides its own
 * suite (tafqeet-golden.spec.ts) with its machine-match proof.
 *
 * THE DISCLOSED ORTHOGRAPHY CHOICE (pinned here for the reviewer):
 * the dispatch's example spelled the dual hundred مئتان; D-04's own
 * anchor list spells مائتان · ثلاثمائة — the MASTER PLAN WINS (the
 * مائة orthography, the classical cheque-writing convention), and
 * the native-review record carries this choice among its flagged
 * cases (audit-evidence/phase063-plan/w234-tafqeet-signoff.md).
 *
 * THE FOUR ARMS:
 *   (1) THE PLAN ANCHORS — D-04's five pinned grammar forms + the
 *       wave example's exact narration.
 *   (2) THE GRAMMAR ARMS — the تمييز bands (1/2/3–10/11–99/X00) ·
 *       the final-1/2 absorption · the scales + their construct
 *       states · the gender agreement (the feminine minor units) ·
 *       the currency map as data (the multi-currency band) · the
 *       cheque framing · the canonical amount string · determinism.
 *   (3) THE EDGES — the typed refusals: the negative policy · the
 *       malformed class · the magnitude ceiling · the sub-minor
 *       precision floor · the pure-number integer floor · the
 *       unknown currency.
 *   (4) THE DISCIPLINE — the version constant · the review status
 *       riding every result · the metadata surface's disclosures ·
 *       the provenance pointers (the golden set + the sign-off
 *       record).
 */

const words = (amount: string | number, currency: TafqeetCurrencyCode): string => tafqeetMoney(amount, currency).words;

describe("PHASE-063 W-234 — the Tafqeet platform service (T-04, D-04)", () => {
  // -- (1) THE PLAN ANCHORS — D-04's pinned forms + the wave example ----------------

  it("D-04's five pinned grammar forms render verbatim (مائتان · ثلاثمائة · ألفان · ريالان · هللتان)", () => {
    expect(tafqeetNumber(200)).toBe("مائتان");
    expect(tafqeetNumber(300)).toBe("ثلاثمائة");
    expect(tafqeetNumber(2000)).toBe("ألفان");
    expect(words(2, "SAR")).toBe("ريالان");
    expect(words(0.02, "SAR")).toBe("هللتان");
  });

  it("the wave's own example narrates exactly (1234.56 SAR — the مائة orthography per D-04)", () => {
    const result = tafqeetMoney("1234.56", "SAR");
    expect(result.words).toBe("ألف ومائتان وأربعة وثلاثون ريالاً وست وخمسون هللةً");
    expect(result.chequeWords).toBe("فقط ألف ومائتان وأربعة وثلاثون ريالاً وست وخمسون هللةً لا غير");
  });

  // -- (2) THE GRAMMAR ARMS — the Saudi business-standard narration ------------------

  it("the تمييز bands: the noun's form follows the final significant group", () => {
    expect(words(1, "SAR")).toBe("ريال واحد");
    expect(words(2, "SAR")).toBe("ريالان");
    expect(words(5, "SAR")).toBe("خمسة ريالات");
    expect(words(10, "SAR")).toBe("عشرة ريالات");
    expect(words(11, "SAR")).toBe("أحد عشر ريالاً");
    expect(words(12, "SAR")).toBe("اثنا عشر ريالاً");
    expect(words(21, "SAR")).toBe("واحد وعشرون ريالاً");
    expect(words(25, "SAR")).toBe("خمسة وعشرون ريالاً");
    expect(words(100, "SAR")).toBe("مائة ريال");
    expect(words(105, "SAR")).toBe("مائة وخمسة ريالات");
    expect(words(134, "SAR")).toBe("مائة وأربعة وثلاثون ريالاً");
    expect(words(200, "SAR")).toBe("مائتا ريال");
    expect(words(300, "SAR")).toBe("ثلاثمائة ريال");
    expect(words(900, "SAR")).toBe("تسعمائة ريال");
  });

  it("the final-1/2 absorption — never a stranded عدد before the noun (101 · 102 · 1001 · 1002)", () => {
    expect(words(101, "SAR")).toBe("مائة وريال واحد");
    expect(words(102, "SAR")).toBe("مائة وريالان");
    expect(words(1001, "SAR")).toBe("ألف وريال واحد");
    expect(words(1002, "SAR")).toBe("ألف وريالان");
    expect(words(201, "SAR")).toBe("مائتان وريال واحد");
    expect(words(1.01, "SAR")).toBe("ريال واحد وهللة واحدة");
  });

  it("the scales + their construct states before the currency noun", () => {
    expect(words(1000, "SAR")).toBe("ألف ريال");
    expect(words(2000, "SAR")).toBe("ألفا ريال");
    expect(words(3000, "SAR")).toBe("ثلاثة آلاف ريال");
    expect(words(10000, "SAR")).toBe("عشرة آلاف ريال");
    expect(words(15000, "SAR")).toBe("خمسة عشر ألف ريال");
    expect(words(20000, "SAR")).toBe("عشرون ألف ريال");
    expect(words(100000, "SAR")).toBe("مائة ألف ريال");
    expect(words(200000, "SAR")).toBe("مائتا ألف ريال");
    expect(words(250000, "SAR")).toBe("مائتان وخمسون ألف ريال");
    expect(words(1000000, "SAR")).toBe("مليون ريال");
    expect(words(2000000, "SAR")).toBe("مليونا ريال");
    expect(words(3000000, "SAR")).toBe("ثلاثة ملايين ريال");
    expect(words(1000000000, "SAR")).toBe("مليار ريال");
    expect(words(2000000000, "SAR")).toBe("مليارا ريال");
    expect(words(2500, "SAR")).toBe("ألفان وخمسمائة ريال");
    expect(words(102000, "SAR")).toBe("مائة وألفا ريال");
    expect(words(15000.5, "SAR")).toBe("خمسة عشر ألف ريال وخمسون هللةً");
  });

  it("the gender agreement — the feminine minor units (هللة) take the feminine numerals", () => {
    expect(words(0.01, "SAR")).toBe("هللة واحدة");
    expect(words(0.02, "SAR")).toBe("هللتان");
    expect(words(0.05, "SAR")).toBe("خمس هللات");
    expect(words(0.1, "SAR")).toBe("عشر هللات");
    expect(words(0.11, "SAR")).toBe("إحدى عشرة هللةً");
    expect(words(0.12, "SAR")).toBe("اثنتا عشرة هللةً");
    expect(words(0.19, "SAR")).toBe("تسع عشرة هللةً");
    expect(words(0.21, "SAR")).toBe("واحدة وعشرون هللةً");
    expect(words(0.22, "SAR")).toBe("اثنتان وعشرون هللةً");
    expect(words(0.56, "SAR")).toBe("ست وخمسون هللةً");
    expect(words(0.99, "SAR")).toBe("تسع وتسعون هللةً");
  });

  it("the masculine minor units keep the masculine numerals (فلس · قرش · درهم)", () => {
    expect(words(0.56, "AED")).toBe("ستة وخمسون فلساً");
    expect(words(0.011, "KWD")).toBe("أحد عشر فلساً");
    expect(words(100.25, "EGP")).toBe("مائة جنيه وخمسة وعشرون قرشاً");
    expect(words(0.03, "QAR")).toBe("ثلاثة دراهم");
  });

  it("the currency-unit map is extensible data — the multi-currency band", () => {
    expect(words(1234.56, "AED")).toBe("ألف ومائتان وأربعة وثلاثون درهماً وستة وخمسون فلساً");
    expect(words(1234.567, "KWD")).toBe("ألف ومائتان وأربعة وثلاثون ديناراً وخمسمائة وسبعة وستون فلساً");
    expect(words(2.002, "OMR")).toBe("ريالان وبيستان");
    expect(words(1000.02, "QAR")).toBe("ألف ريال ودرهمان");
    expect(words(2.5, "JOD")).toBe("ديناران وخمسون فلساً");
    expect(words(1.002, "BHD")).toBe("دينار واحد وفلسان");
    expect(words(0.5, "YER")).toBe("خمسون فلساً");
    // The minor grids: 100 vs 1000 (the fils-grid currencies carry three fraction digits).
    expect(TAFQEET_CURRENCIES.KWD.minorPerMajor).toBe(1000);
    expect(TAFQEET_CURRENCIES.OMR.minorPerMajor).toBe(1000);
    expect(TAFQEET_CURRENCIES.BHD.minorPerMajor).toBe(1000);
    expect(tafqeetMoney("1234.5", "SAR").amount).toBe("1234.50");
    expect(tafqeetMoney("1234.5", "KWD").amount).toBe("1234.500");
  });

  it("the zero classes — صفر with the singular noun; a zero major part is omitted, never narrated", () => {
    expect(words(0, "SAR")).toBe("صفر ريال");
    expect(words(0.0, "SAR")).toBe("صفر ريال");
    expect(words(0.5, "SAR")).toBe("خمسون هللةً");
    expect(words(0.05, "SAR")).toBe("خمس هللات");
  });

  it("the pure-number form — integers only, the duals/tanween kept (nothing follows the scales)", () => {
    expect(tafqeetNumber(0)).toBe("صفر");
    expect(tafqeetNumber(1)).toBe("واحد");
    expect(tafqeetNumber(2)).toBe("اثنان");
    expect(tafqeetNumber(21)).toBe("واحد وعشرون");
    expect(tafqeetNumber(101)).toBe("مائة وواحد");
    expect(tafqeetNumber(200)).toBe("مائتان");
    expect(tafqeetNumber(1001)).toBe("ألف وواحد");
    expect(tafqeetNumber(2000)).toBe("ألفان");
    expect(tafqeetNumber(15000)).toBe("خمسة عشر ألفاً");
    expect(tafqeetNumber(200000)).toBe("مائتا ألف");
    expect(tafqeetNumber(1234)).toBe("ألف ومائتان وأربعة وثلاثون");
    expect(tafqeetNumber(2000000)).toBe("مليونان");
    expect(tafqeetNumber(999999999999)).toBe(
      "تسعمائة وتسعة وتسعون ملياراً وتسعمائة وتسعة وتسعون مليوناً وتسعمائة وتسعة وتسعون ألفاً وتسعمائة وتسعة وتسعون",
    );
  });

  it("deterministic and canonical — the same input renders identically; the amount rides its canonical string", () => {
    const first = tafqeetMoney("1234.56", "SAR");
    const second = tafqeetMoney("1234.56", "SAR");
    expect(first).toEqual(second);
    expect(first.amount).toBe("1234.56");
    expect(tafqeetMoney(5, "SAR").amount).toBe("5.00");
    expect(tafqeetMoney("1.5", "SAR").amount).toBe("1.50");
    expect(tafqeetMoney("0.2", "SAR").amount).toBe("0.20");
    expect(tafqeetMoney("00001234.5600", "SAR").amount).toBe("1234.56");
    expect(tafqeetNumber(12345678)).toBe(tafqeetNumber("12345678"));
  });

  // -- (3) THE EDGES — the typed refusals (fail-closed, never a guessed line) ---------

  it("a negative amount is the typed NEGATIVE refusal (a legal narration never renders a minus)", () => {
    expect(() => tafqeetMoney(-1, "SAR")).toThrowError(expect.objectContaining({ code: "TAFQEET_INPUT_INVALID" }) as Error);
    expect(() => tafqeetMoney("-0.01", "SAR")).toThrowError(
      expect.objectContaining({ details: { reason: "NEGATIVE_AMOUNT_REFUSED", amount: "-0.01", currency: "SAR" } }) as Error,
    );
    expect(() => tafqeetNumber("-5")).toThrowError(TafqeetInputInvalidError);
  });

  it("the malformed class — NaN/Infinity, exponent forms, localized or malformed strings, empty input", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(() => tafqeetMoney(bad, "SAR")).toThrowError(/MALFORMED_AMOUNT_STRING/);
    }
    for (const bad of ["", "  ", "abc", "1.2.3", "1,234.56", "1e5", "12.", ".5", "+5"]) {
      expect(() => tafqeetMoney(bad, "SAR")).toThrowError(/MALFORMED_AMOUNT_STRING/);
    }
    expect(() => tafqeetNumber("1e3")).toThrowError(/MALFORMED_AMOUNT_STRING/);
  });

  it("the magnitude ceiling — twelve integer digits narrate; a trillion is the typed refusal", () => {
    expect(() => tafqeetMoney("999999999999.99", "SAR")).not.toThrow();
    expect(() => tafqeetMoney("1000000000000", "SAR")).toThrowError(/BEYOND_SHIPPED_GRAMMAR_RANGE/);
    expect(() => tafqeetMoney(1e21, "SAR")).toThrowError(/BEYOND_SHIPPED_GRAMMAR_RANGE/);
    expect(() => tafqeetNumber("1000000000000")).toThrowError(/BEYOND_SHIPPED_GRAMMAR_RANGE/);
    expect(TAFQEET_MAX_INTEGER_DIGITS).toBe(12);
  });

  it("the sub-minor precision floor — never a silently rounded legal line", () => {
    expect(() => tafqeetMoney("1.005", "SAR")).toThrowError(/PRECISION_BEYOND_CURRENCY_MINOR_UNIT/);
    expect(() => tafqeetMoney("1.0005", "KWD")).toThrowError(/PRECISION_BEYOND_CURRENCY_MINOR_UNIT/);
    expect(() => tafqeetMoney("1.005", "KWD")).not.toThrow(); // the fils grid carries three digits.
    expect(() => tafqeetMoney("0.001", "OMR")).not.toThrow();
  });

  it("the pure-number integer floor — a real fraction is the typed refusal (the money form is the fraction path)", () => {
    expect(() => tafqeetNumber(1.5)).toThrowError(/FRACTION_NOT_SUPPORTED/);
    expect(() => tafqeetNumber("2.25")).toThrowError(/FRACTION_NOT_SUPPORTED/);
    expect(tafqeetNumber("1.0")).toBe("واحد"); // trailing zeros only — still the integer.
  });

  it("an unknown currency is the typed refusal carrying the supported map (never a guessed unit)", () => {
    expect(() => tafqeetMoney(1, "USD" as TafqeetCurrencyCode)).toThrowError(TafqeetCurrencyUnknownError);
    try {
      tafqeetMoney(1, "XXX" as TafqeetCurrencyCode);
      expect.unreachable("the unknown currency must refuse");
    } catch (error) {
      expect(error).toBeInstanceOf(TafqeetCurrencyUnknownError);
      const details = (error as TafqeetCurrencyUnknownError).details as { supported: string[] };
      expect(details.supported).toEqual(Object.keys(TAFQEET_CURRENCIES));
      expect(details.supported).toHaveLength(9);
    }
  });

  // -- (4) THE DISCIPLINE — the version · the review status · the metadata ------------

  it("the method is versioned (D-04) and every result carries the version + the review status", () => {
    expect(TAFQEET_METHOD_VERSION).toBe(1);
    const result = tafqeetMoney("1234.56", "SAR");
    expect(result.methodVersion).toBe(TAFQEET_METHOD_VERSION);
    expect(result.reviewStatus).toBe(TAFQEET_REVIEW_STATUS);
    expect(result.reviewStatus).toBe("PENDING_NATIVE_ARABIC_REVIEW");
  });

  it("the metadata surface discloses the grammar, the currencies, the policies, and the provenance", () => {
    const info = tafqeetMethodInfo();
    expect(info.methodId).toBe(`saudi-cheque-tafqeet-v${TAFQEET_METHOD_VERSION}`);
    expect(info.methodVersion).toBe(1);
    expect(info.currencies).toHaveLength(9);
    expect(info.maxAmount).toBe("999999999999.99");
    expect(info.policies.negativeRefused).toBe(true);
    expect(info.policies.subMinorPrecisionRefused).toBe(true);
    expect(info.policies.pureNumberIntegersOnly).toBe(true);
    expect(info.policies.silentRounding).toBe(false);
    expect(info.reviewStatus).toBe("PENDING_NATIVE_ARABIC_REVIEW");
    expect(info.signoffRecordPath).toBe(TAFQEET_SIGNOFF_RECORD_PATH);
    expect(info.provenance.independentDerivation).toBe(TAFQEET_GOLDEN_PROVENANCE_PATH);
    // The disclosed grammar names the settled choices in both languages (AR/EN parity
    // at the metadata surface — the domain-data law, never i18n keys).
    expect(info.grammarStandardAr).toContain("فقط");
    expect(info.grammarStandardEn).toContain("مائة");
  });

  it("the currency map is data: the gender flags + the derived accusative forms", () => {
    expect(TAFQEET_CURRENCIES.SAR.minor.feminine).toBe(true);
    expect(TAFQEET_CURRENCIES.OMR.minor.feminine).toBe(true);
    expect(TAFQEET_CURRENCIES.SAR.major.feminine).toBe(false);
    expect(tafqeetUnitAccusative(TAFQEET_CURRENCIES.SAR.major)).toBe("ريالاً");
    expect(tafqeetUnitAccusative(TAFQEET_CURRENCIES.SAR.minor)).toBe("هللةً");
    expect(tafqeetUnitAccusative(TAFQEET_CURRENCIES.AED.minor)).toBe("فلساً");
    expect(tafqeetUnitAccusative(TAFQEET_CURRENCIES.EGP.minor)).toBe("قرشاً");
    expect(tafqeetUnitAccusative(TAFQEET_CURRENCIES.OMR.minor)).toBe("بيسةً");
  });
});
