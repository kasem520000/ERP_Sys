/**
 * PHASE-061 (W-201 — T-10, D-12/D-15) — the SCALE PARSE SERVICE: the
 * scanned 13-digit barcode parsed into a PRICED POS line through the
 * tenant's `pos.scale_prefix_rules` settings rows (the D-15 honest
 * re-bind — a tenant_settings row, never a table; the documented default
 * [] parses NOTHING: the plane is opt-in by configuration).
 *
 * THE PRECEDENCE LAW (MASTER-PLAN §1 D-12's own letter): "the scanned
 * 13-digit barcode that matches a configured prefix parses to a line,
 * NEVER a raw item" — the counter consults the parse BEFORE its own
 * lookup for 13-digit numeric codes; a NOT_SCALE result falls back to
 * the counter's standing SKU path (a normal product EAN-13 is never an
 * error).
 *
 * THE ITEM RESOLUTION (D-12's own letter): the barcodes table probe
 * first, the item code (sku) fallback — an unresolvable item code is
 * the typed 404 refusal (A7 parity — no existence disclosure beyond
 * the configured prefix's own surface; the operator must configure the
 * item's barcode or sku to match).
 *
 * THE PRICED LINE (the divisor law, D-12 verbatim):
 * - WEIGHT-embedded: the embedded digits ÷ the divisor (grams → qty at
 *   1000) land as the QTY; the UNIT PRICE is the item's own base price
 *   (the system's truth — the weighed amount priced by the item).
 * - PRICE-embedded: the embedded digits ÷ the divisor (price-cents →
 *   currency at 100) land as the line's own price with QTY 1 — the
 *   weighed portion sold AS A UNIT at the scale's embedded price (the
 *   honest convention: the 13 digits carry no weight, so no division is
 *   invented; qty 1 × the embedded price = the scale's total EXACTLY —
 *   zero money drift, disclosed; the store that wants inventory
 *   fidelity configures WEIGHT rules and keeps its scale prices in
 *   sync with the item prices).
 *
 * The line total rides the SAME exact math the web preview rides
 * (6dp qty × 6dp price → half-up 4dp — the counter recomputes its own
 * preview; the sale's own math stays the posting engine's).
 *
 * A QUERY, never a mutation: no audit row, no ledger effect, no writer
 * surface — the parse is a lookup the checkout consumes.
 */
import { Decimal, DomainError } from "@erp/domain-core";
import { Injectable } from "@nestjs/common";

import { readEffectiveSetting } from "../../../infra/settings/setting-reader";
import * as itemsStore from "../../items/infrastructure/items.store";
import { parseScaleBarcode, isValidEan13CheckDigit, type ScalePrefixRule } from "./scale-barcode";

// -- the typed result family -------------------------------------------------------

/** The parse result — a discriminated union the counter consumes. */
export type ScaleParseLine =
  | { readonly kind: "NOT_SCALE" }
  | {
      readonly kind: "PRICED_LINE";
      readonly itemId: string;
      readonly name: string;
      readonly nameAr: string | null;
      readonly sku: string;
      /** The sliced item code (the barcodes probe first, the sku fallback). */
      readonly itemCode: string;
      readonly prefix: string;
      readonly embedded: "WEIGHT" | "PRICE";
      /** Decimal strings (ADR-0009) — qty ≤ 6dp · money ≤ 4dp. */
      readonly qty: string;
      readonly unitPrice: string;
      readonly lineTotal: string;
    };

/** The corrupt-read floor: the code matched a configured prefix but the
 * GTIN-13 checksum fails — the scale label is corrupt or the scanner
 * misread (the operator re-scans; never a silent line). */
export class PosScaleCheckDigitError extends DomainError {
  constructor(barcode: string) {
    super(
      "POS_SCALE_CHECK_DIGIT",
      `the EAN-13 check digit of ${barcode} fails the checksum — the scale label is corrupt or misread`,
    );
  }
}

/** The unresolvable item code: the prefix matched but no item's barcode
 * or sku equals the sliced code (A7 parity — the typed refusal names
 * only the configured prefix's own surface). */
export class PosScaleItemUnknownError extends DomainError {
  constructor(itemCode: string) {
    super(
      "POS_SCALE_ITEM_UNKNOWN",
      `no item resolves through scale item code ${itemCode} — configure the item's barcode or sku to match`,
    );
  }
}

@Injectable()
export class ScaleParseService {
  constructor() {}

  /**
   * THE PARSE: rules from the settings plane (the stored row ∪ the
   * registry's documented default []), the pure slice, the checksum
   * floor, the item resolution, the priced line.
   */
  async parse(input: { barcode: string }): Promise<ScaleParseLine> {
    const rules = await readEffectiveSetting<ScalePrefixRule[]>("pos.scale_prefix_rules");
    const safeRules = Array.isArray(rules) ? rules : [];
    const parsed = parseScaleBarcode(input.barcode, safeRules);
    if (parsed.kind === "NOT_SCALE") {
      return { kind: "NOT_SCALE" };
    }
    if (!isValidEan13CheckDigit(input.barcode)) {
      throw new PosScaleCheckDigitError(input.barcode);
    }
    // THE ITEM RESOLUTION: the barcodes probe first, the item code
    // (sku) fallback — D-12's own letter.
    const item =
      (await itemsStore.findItemByBarcode(parsed.itemCode)) ??
      (await itemsStore.findItemBySku(parsed.itemCode));
    if (item === undefined || item.deletedAt !== null || item.basePrice === null || item.basePrice === "") {
      throw new PosScaleItemUnknownError(parsed.itemCode);
    }
    const qty = parsed.rule.embedded === "WEIGHT" ? parsed.value : "1";
    const unitPrice = parsed.rule.embedded === "WEIGHT" ? item.basePrice : parsed.value;
    // The exact line math: 6dp × 6dp → half-up 4dp (the preview law).
    const lineTotal = new Decimal(qty).times(new Decimal(unitPrice)).toFixed(4);
    return {
      kind: "PRICED_LINE",
      itemId: item.id,
      name: item.name,
      nameAr: item.nameAr,
      sku: item.sku,
      itemCode: parsed.itemCode,
      prefix: parsed.rule.prefix,
      embedded: parsed.rule.embedded,
      qty,
      unitPrice,
      lineTotal,
    };
  }
}
