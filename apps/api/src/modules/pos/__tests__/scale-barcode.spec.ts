/**
 * PHASE-061 (W-201 — T-10, D-12) — the PURE scale-barcode parse's unit
 * matrix (the plan's own letter, every case typed): the weight-embedded ·
 * the price-embedded · the 6-digit item-code window · the check-digit
 * validation · the unknown-prefix refusal (the typed NOT_SCALE fallback,
 * never an error — a normal product EAN-13) · the empty-rules floor (the
 * documented default [] parses NOTHING) · the first-match-wins order ·
 * the malformed-row defensive skip (a corrupt settings row never crashes
 * the scan path).
 *
 * The EAN-13 test codes are CONSTRUCTED to carry valid GTIN-13 check
 * digits (the checksum helper is proven independently: a flipped check
 * digit must fail).
 */
import { describe, expect, it } from "vitest";

import {
  isValidEan13CheckDigit,
  parseScaleBarcode,
  type ScalePrefixRule,
} from "../application/scale-barcode";

const WEIGHT_RULE: ScalePrefixRule = {
  prefix: "20",
  embedded: "WEIGHT",
  divisor: 1000,
  itemCodeDigits: 5,
};

const PRICE_RULE: ScalePrefixRule = {
  prefix: "21",
  embedded: "PRICE",
  divisor: 100,
  itemCodeDigits: 5,
};

const WIDE_RULE: ScalePrefixRule = {
  prefix: "22",
  embedded: "WEIGHT",
  divisor: 1000,
  itemCodeDigits: 6,
};

describe("isValidEan13CheckDigit (the GTIN-13 checksum)", () => {
  it("accepts the constructed valid codes", () => {
    // "20" + item 12345 + grams 02345 (2.345 kg) + check 1
    expect(isValidEan13CheckDigit("2012345023451")).toBe(true);
    // "21" + item 98765 + cents 01045 (10.45) + check 2
    expect(isValidEan13CheckDigit("2198765010452")).toBe(true);
    // "22" + item 123456 + grams 0750 (0.75 kg) + check 1
    expect(isValidEan13CheckDigit("2212345607501")).toBe(true);
  });

  it("rejects a flipped check digit (the corrupt-read class)", () => {
    expect(isValidEan13CheckDigit("2012345023452")).toBe(false);
    expect(isValidEan13CheckDigit("2012345023450")).toBe(false);
  });

  it("refuses malformed inputs (never a throw)", () => {
    expect(isValidEan13CheckDigit("20123450234")).toBe(false);
    expect(isValidEan13CheckDigit("20123450234511")).toBe(false);
    expect(isValidEan13CheckDigit("abcdefghijklo")).toBe(false);
    expect(isValidEan13CheckDigit("")).toBe(false);
  });
});

describe("parseScaleBarcode — THE WEIGHT-EMBEDDED MATRIX (grams ÷ divisor → qty)", () => {
  it("a 5-digit item code + a 5-digit embedded weight slices and divides exactly", () => {
    const parsed = parseScaleBarcode("2012345023451", [WEIGHT_RULE]);
    expect(parsed).toEqual({
      kind: "PARSED",
      rule: WEIGHT_RULE,
      itemCode: "12345",
      value: "2.345", // 02345 grams ÷ 1000 — the shortest exact form, ADR-0009
    });
  });

  it("a 6-digit item-code window slices a 4-digit embedded weight", () => {
    const parsed = parseScaleBarcode("2212345607501", [WIDE_RULE]);
    expect(parsed).toMatchObject({ kind: "PARSED", itemCode: "123456", value: "0.75" });
  });

  it("the divisor is the rule's own (never a hard-coded 1000)", () => {
    const kilograms = { ...WEIGHT_RULE, divisor: 1 };
    // "20" + item 12345 + value 02345 with divisor 1 → 2345 whole units.
    const parsed = parseScaleBarcode("2012345023451", [kilograms]);
    expect(parsed).toMatchObject({ kind: "PARSED", value: "2345" });
  });
});

describe("parseScaleBarcode — THE PRICE-EMBEDDED MATRIX (cents ÷ divisor → currency)", () => {
  it("the embedded cents land as the currency total", () => {
    const parsed = parseScaleBarcode("2198765010452", [PRICE_RULE]);
    expect(parsed).toEqual({
      kind: "PARSED",
      rule: PRICE_RULE,
      itemCode: "98765",
      value: "10.45", // 01045 cents ÷ 100
    });
  });

  it("the exact decimal string, never a float artifact", () => {
    // "21" + item 98765 + cents 00330 → 3.30; the decimal core emits the
    // shortest exact form "3.3"; the value never carries binary noise.
    // Check digit of "219876500330": sum(1,3-weights) = 80 → check 0.
    const parsed = parseScaleBarcode("2198765003300", [PRICE_RULE]);
    expect(parsed).toMatchObject({ kind: "PARSED", value: "3.3" });
  });
});

describe("parseScaleBarcode — THE TYPED REFUSALS (never silent)", () => {
  it("THE UNKNOWN-PREFIX REFUSAL: a code matching no configured prefix is the typed NOT_SCALE (the fallback, never an error)", () => {
    // A VALID EAN-13 under the unconfigured prefix 45.
    const parsed = parseScaleBarcode("4512345023454", [WEIGHT_RULE, PRICE_RULE]);
    expect(parsed).toEqual({ kind: "NOT_SCALE" });
  });

  it("THE EMPTY-RULES FLOOR: the documented default [] parses NOTHING (opt-in by configuration)", () => {
    expect(parseScaleBarcode("2012345023451", [])).toEqual({ kind: "NOT_SCALE" });
  });

  it("malformed code shapes refuse NOT_SCALE (never a throw)", () => {
    expect(parseScaleBarcode("20123450234", [WEIGHT_RULE])).toEqual({ kind: "NOT_SCALE" });
    expect(parseScaleBarcode("20123450234511", [WEIGHT_RULE])).toEqual({ kind: "NOT_SCALE" });
    expect(parseScaleBarcode("abcdefghijklo", [WEIGHT_RULE])).toEqual({ kind: "NOT_SCALE" });
    expect(parseScaleBarcode("", [WEIGHT_RULE])).toEqual({ kind: "NOT_SCALE" });
  });

  it("malformed settings rows are SKIPPED defensively (a corrupt row never crashes the scan path)", () => {
    const corrupt = [null, 42, {}, { prefix: 2 }, { prefix: "20", embedded: "NOPE", divisor: 1000, itemCodeDigits: 5 }];
    expect(parseScaleBarcode("2012345023451", corrupt)).toEqual({ kind: "NOT_SCALE" });
    // The valid row still parses when it follows corrupt ones.
    const mixed = [...corrupt, WEIGHT_RULE];
    expect(parseScaleBarcode("2012345023451", mixed)).toMatchObject({ kind: "PARSED", itemCode: "12345" });
  });

  it("THE FIRST MATCHING PREFIX WINS (the configured order is the law — two rules on the SAME prefix with different windows)", () => {
    const narrow = { prefix: "22", embedded: "WEIGHT" as const, divisor: 1000, itemCodeDigits: 5 as const };
    // Code "2212345607501": prefix 22 · narrow slices item "12345" +
    // value "60750" (60.75 kg — the narrow window's own honest reading);
    // wide (WIDE_RULE) slices item "123456" + value "0.75".
    const narrowFirst = parseScaleBarcode("2212345607501", [narrow, WIDE_RULE]);
    expect(narrowFirst).toMatchObject({ kind: "PARSED", itemCode: "12345", value: "60.75" });
    const wideFirst = parseScaleBarcode("2212345607501", [WIDE_RULE, narrow]);
    expect(wideFirst).toMatchObject({ kind: "PARSED", itemCode: "123456", value: "0.75" });
  });
});
