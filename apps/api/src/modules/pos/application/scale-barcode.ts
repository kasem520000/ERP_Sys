/**
 * PHASE-061 (W-201 — T-10, D-12) — the PURE EAN-13 weight-barcode parse:
 * the per-tenant prefix rules applied to a scanned 13-digit code, sliced
 * to (item code, embedded value) with the rule's divisor — a PURE
 * function (the unit spec's own law, MASTER-PLAN §1 D-12): no DB, no
 * settings read, no item resolution — the caller owns those. The unit
 * matrix: the weight-embedded · the price-embedded · the check-digit
 * rejection · the unknown-prefix refusal — typed, never silent.
 *
 * THE BARCODE LAYOUT (the EAN-13 weight-barcode conventions, the plan's
 * own letter): prefix(2) + item code(5|6) + embedded value(5|4) +
 * check digit(1) = 13 digits. The 5|6-digit item code window is the
 * rule's own (5-digit windows carry a 5-digit embedded value; 6-digit
 * windows a 4-digit one).
 *
 * THE DIVISOR LAW (D-12 verbatim): grams → qty at 1000 · price-cents →
 * currency at 100 — the rule carries its own divisor (the embedded
 * digits divided by it land in the domain unit: a qty for WEIGHT, a
 * currency amount for PRICE). The division rides the domain-core
 * Decimal (exact; toString emits the shortest exact form — "2.345",
 * never a float).
 *
 * THE CHECK DIGIT: the GTIN-13 checksum (digits 1–12 weighted 1/3
 * alternating from the left; the check digit = (10 − sum mod 10) mod 10)
 * — validated by the CALLER after a rule matched (a code matching NO
 * configured prefix is NOT_SCALE and falls back to the caller's own
 * lookup — never an error; a code matching a rule but failing the
 * checksum is the corrupt-read refusal).
 */
import { Decimal } from "@erp/domain-core";

/** A tenant's configured rule (the `pos.scale_prefix_rules` settings row
 * — the D-15 honest re-bind: a tenant_settings row, never a table). */
export interface ScalePrefixRule {
  /** The leading 2-digit system code (e.g. "20", "21", "29"). */
  readonly prefix: string;
  /** The embedded field: WEIGHT (grams → qty) or PRICE (cents → total). */
  readonly embedded: "WEIGHT" | "PRICE";
  /** The divisor: 1000 (grams → qty) · 100 (cents → currency). */
  readonly divisor: number;
  /** The item-code window: 5 or 6 digits (5 → a 5-digit value · 6 → 4). */
  readonly itemCodeDigits: 5 | 6;
}

export type ScaleBarcodeParse =
  | { readonly kind: "NOT_SCALE" }
  | {
      readonly kind: "PARSED";
      readonly rule: ScalePrefixRule;
      readonly itemCode: string;
      /** The embedded value AFTER the divisor (a qty in kg · a currency total). */
      readonly value: string;
    };

const EAN13 = /^\d{13}$/;

/** The GTIN-13 checksum: digits 1–12 weighted 1/3 alternating (1-indexed
 * odd ×1 · even ×3); the 13th digit must equal (10 − sum mod 10) mod 10. */
export function isValidEan13CheckDigit(code: string): boolean {
  if (!EAN13.test(code)) return false;
  let sum = 0;
  for (let index = 0; index < 12; index += 1) {
    const digit = code.charCodeAt(index) - 48;
    sum += index % 2 === 0 ? digit : digit * 3;
  }
  const expected = (10 - (sum % 10)) % 10;
  return code.charCodeAt(12) - 48 === expected;
}

/** A valid rule shape (defensive — the settings row is zod-validated at
 * the write; a malformed row reaching the parse still refuses honestly). */
function isScaleRule(value: unknown): value is ScalePrefixRule {
  if (value === null || typeof value !== "object") return false;
  const rule = value as Record<string, unknown>;
  return (
    typeof rule.prefix === "string" &&
    /^\d{2}$/.test(rule.prefix) &&
    (rule.embedded === "WEIGHT" || rule.embedded === "PRICE") &&
    typeof rule.divisor === "number" &&
    Number.isSafeInteger(rule.divisor) &&
    rule.divisor > 0 &&
    (rule.itemCodeDigits === 5 || rule.itemCodeDigits === 6)
  );
}

/**
 * THE PARSE (pure): a 13-digit numeric code matching a configured prefix
 * slices to (item code, embedded value ÷ divisor); anything else — a
 * malformed code, a code matching no configured prefix — is the typed
 * NOT_SCALE refusal and the caller falls back to its own lookup (a
 * normal product EAN-13 is NOT an error; the configured prefixes are
 * the tenant's own opt-in — the documented default [] parses nothing).
 * Rules apply in the configured order; the FIRST matching prefix wins.
 */
export function parseScaleBarcode(code: string, rules: readonly unknown[]): ScaleBarcodeParse {
  if (!EAN13.test(code)) return { kind: "NOT_SCALE" };
  for (const candidate of rules) {
    if (!isScaleRule(candidate)) continue;
    if (!code.startsWith(candidate.prefix)) continue;
    const itemCode = code.slice(2, 2 + candidate.itemCodeDigits);
    const valueDigits = code.slice(2 + candidate.itemCodeDigits, 12);
    // Exact decimal division; toString emits the shortest exact form
    // (ADR-0009 string transport — never a float).
    const value = new Decimal(valueDigits).div(candidate.divisor).toString();
    return { kind: "PARSED", rule: candidate, itemCode, value };
  }
  return { kind: "NOT_SCALE" };
}
