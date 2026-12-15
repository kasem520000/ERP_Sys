import { describe, expect, it } from "vitest";

import {
  TAFQEET_CURRENCIES,
  TAFQEET_MAX_INTEGER_DIGITS,
  TAFQEET_METHOD_VERSION,
  TAFQEET_REVIEW_STATUS,
  TAFQEET_SIGNOFF_RECORD_PATH,
  TafqeetCurrencyUnknownError,
  TafqeetInputInvalidError,
  tafqeetMoney,
  tafqeetNumber,
  tafqeetOnScreenWords,
  type TafqeetCurrencyCode,
} from "../../lib/tafqeet";

/**
 * PHASE-063 (W-235 — T-05, D-04): THE CLIENT-SIDE MIRROR'S OWN SUITE —
 * the copy-honesty pins. The authoritative implementation lives in
 * the API (W-234's tafqeet service + its golden suite machine-matched
 * against the INDEPENDENT Python derivation on all 309 rows); apps/web
 * CANNOT import it (the DEPENDENCY_RULES §3 boundary), so this mirror
 * reproduces it verbatim and these tests pin the mirror against the
 * PUBLISHED ANCHORS the API suite itself asserts (D-04's five pinned
 * forms · the wave's flagship row · the تمييز bands · the absorption ·
 * the construct states · the feminine agreement · the multi-currency
 * band · the zero classes · the typed refusals · the discipline
 * constants): if either side drifts, these pins break loudly (the
 * mirror law — the hijri-calendar precedent's own shape).
 */

const words = (amount: string | number, currency: TafqeetCurrencyCode): string => tafqeetMoney(amount, currency).words;

describe("PHASE-063 W-235 the Tafqeet client mirror — the published anchor pins", () => {
  it("D-04's five pinned grammar forms render verbatim (مائتان · ثلاثمائة · ألفان · ريالان · هللتان)", () => {
    expect(tafqeetNumber(200)).toBe("مائتان");
    expect(tafqeetNumber(300)).toBe("ثلاثمائة");
    expect(tafqeetNumber(2000)).toBe("ألفان");
    expect(words(2, "SAR")).toBe("ريالان");
    expect(words(0.02, "SAR")).toBe("هللتان");
  });

  it("the wave's own flagship row narrates exactly (1234.56 SAR) + the cheque framing", () => {
    const result = tafqeetMoney("1234.56", "SAR");
    expect(result.words).toBe("ألف ومائتان وأربعة وثلاثون ريالاً وست وخمسون هللةً");
    expect(result.chequeWords).toBe("فقط ألف ومائتان وأربعة وثلاثون ريالاً وست وخمسون هللةً لا غير");
  });

  it("the تمييز bands + the final-1/2 absorption + the construct states (the grammar arms the API suite pins)", () => {
    expect(words(1, "SAR")).toBe("ريال واحد");
    expect(words(5, "SAR")).toBe("خمسة ريالات");
    expect(words(11, "SAR")).toBe("أحد عشر ريالاً");
    expect(words(134, "SAR")).toBe("مائة وأربعة وثلاثون ريالاً");
    expect(words(200, "SAR")).toBe("مائتا ريال");
    expect(words(101, "SAR")).toBe("مائة وريال واحد");
    expect(words(1002, "SAR")).toBe("ألف وريالان");
    expect(words(2000, "SAR")).toBe("ألفا ريال");
    expect(words(15000, "SAR")).toBe("خمسة عشر ألف ريال");
    expect(words(200000, "SAR")).toBe("مائتا ألف ريال");
    expect(words(2000000, "SAR")).toBe("مليونا ريال");
    expect(words(102000, "SAR")).toBe("مائة وألفا ريال");
  });

  it("the feminine agreement on the minor units (هللة) — the disclosed gender law", () => {
    expect(words(0.01, "SAR")).toBe("هللة واحدة");
    expect(words(0.05, "SAR")).toBe("خمس هللات");
    expect(words(0.11, "SAR")).toBe("إحدى عشرة هللةً");
    expect(words(0.56, "SAR")).toBe("ست وخمسون هللةً");
    // The masculine minors keep the masculine (the AED/JOD band).
    expect(words(0.56, "AED")).toBe("ستة وخمسون فلساً");
  });

  it("the multi-currency band + the minor grids (100 vs 1000) + the zero classes", () => {
    expect(words(1234.567, "KWD")).toBe("ألف ومائتان وأربعة وثلاثون ديناراً وخمسمائة وسبعة وستون فلساً");
    expect(words(1.002, "BHD")).toBe("دينار واحد وفلسان");
    expect(words(2.002, "OMR")).toBe("ريالان وبيستان");
    expect(TAFQEET_CURRENCIES.KWD.minorPerMajor).toBe(1000);
    expect(tafqeetMoney("1234.5", "KWD").amount).toBe("1234.500");
    expect(words(0, "SAR")).toBe("صفر ريال");
    expect(words(0.5, "SAR")).toBe("خمسون هللةً");
  });

  it("deterministic — the same input renders the identical result (the mirror never disagrees run-to-run)", () => {
    expect(tafqeetMoney("1234.56", "SAR")).toEqual(tafqeetMoney("1234.56", "SAR"));
    expect(tafqeetMoney("00001234.5600", "SAR").amount).toBe("1234.56");
  });

  it("the typed refusals — the same codes the API throws (the fail-closed floor)", () => {
    expect(() => tafqeetMoney("-0.01", "SAR")).toThrowError(TafqeetInputInvalidError);
    expect(() => tafqeetMoney("1,234.56", "SAR")).toThrowError(/MALFORMED_AMOUNT_STRING/);
    expect(() => tafqeetMoney("1000000000000", "SAR")).toThrowError(/BEYOND_SHIPPED_GRAMMAR_RANGE/);
    expect(() => tafqeetMoney("1.005", "SAR")).toThrowError(/PRECISION_BEYOND_CURRENCY_MINOR_UNIT/);
    expect(() => tafqeetMoney("1234.56", "USD" as TafqeetCurrencyCode)).toThrowError(TafqeetCurrencyUnknownError);
    expect(TAFQEET_MAX_INTEGER_DIGITS).toBe(12);
  });

  it("the discipline constants mirror the sign-off record's own status", () => {
    expect(TAFQEET_METHOD_VERSION).toBe(1);
    expect(TAFQEET_REVIEW_STATUS).toBe("PENDING_NATIVE_ARABIC_REVIEW");
    expect(TAFQEET_SIGNOFF_RECORD_PATH).toBe("audit-evidence/phase063-plan/w234-tafqeet-signoff.md");
    // The rider rides every result while the record is PENDING.
    expect(tafqeetMoney("1234.56", "SAR").reviewStatus).toBe(TAFQEET_REVIEW_STATUS);
  });
});

describe("PHASE-063 W-235 the on-screen narration helper (the client surfaces' fail-closed floor)", () => {
  it("narrates the live cart total with the pending rider (the POS totals surface's shape)", () => {
    expect(tafqeetOnScreenWords("6.0400", "SAR")).toEqual({
      words: "ستة ريالات وأربع هللات",
      pendingReview: true,
    });
  });

  it("degrades to undefined on every typed refusal — never a guessed wording, never a broken surface", () => {
    expect(tafqeetOnScreenWords("1234.56", "USD")).toBeUndefined();
    expect(tafqeetOnScreenWords("-5.00", "SAR")).toBeUndefined();
    expect(tafqeetOnScreenWords("1.005", "SAR")).toBeUndefined();
    expect(tafqeetOnScreenWords("abc", "SAR")).toBeUndefined();
  });
});
