import { describe, expect, it } from "vitest";

import {
  CONFIDENCE_BARCODE_EXACT,
  CONFIDENCE_NAME_PRICE,
  CONFIDENCE_NAME_PRICE_DRIFT,
  CONFIDENCE_SKU_EXACT,
  STAGING_CONFIDENCE_FLOOR,
  financialFingerprint,
  rawLineName,
} from "../application/store-order-staging";
import type { ChannelOrder } from "../../sales/adapters/commerce/commerce-port";

/**
 * PHASE-056 (W-105 — T-10, D-11): the staging rail's pure folds — the
 * confidence constants' own law (the ladder + the floor), the raw-line
 * name extraction (the name+price arm's input), and the financial
 * fingerprint (the SERVER-DECISION conflict policy's canonical form,
 * key-order safe). The DB-side arms (the import ladder + the review queue
 * + the draft mapping) live in __db__/integrations/staging.db.spec.
 */

describe("PHASE-056 W-105: the confidence ladder's own law (D-11)", () => {
  it("the floor is 0.6 — the name+price fallback's own confidence", () => {
    expect(STAGING_CONFIDENCE_FLOOR).toBe(0.6);
    expect(CONFIDENCE_NAME_PRICE).toBe(STAGING_CONFIDENCE_FLOOR);
  });

  it("the ladder is strictly ordered: SKU > barcode > name+price > name-drift", () => {
    expect(CONFIDENCE_SKU_EXACT).toBe(1.0);
    expect(CONFIDENCE_BARCODE_EXACT).toBe(0.9);
    expect(CONFIDENCE_NAME_PRICE).toBe(0.6);
    expect(CONFIDENCE_NAME_PRICE_DRIFT).toBeLessThan(STAGING_CONFIDENCE_FLOOR);
    expect(CONFIDENCE_SKU_EXACT).toBeGreaterThan(CONFIDENCE_BARCODE_EXACT);
    expect(CONFIDENCE_BARCODE_EXACT).toBeGreaterThan(CONFIDENCE_NAME_PRICE);
  });
});

describe("PHASE-056 W-105: the raw-line name extraction (the name+price arm's input)", () => {
  it("reads the Salla-style items[] name", () => {
    expect(rawLineName({ items: [{ name: "T-shirt أزرق" }, { name: "Item 2" }] }, 0)).toBe("T-shirt أزرق");
  });

  it("reads the Shopify-style line_items[] title", () => {
    expect(rawLineName({ line_items: [{ title: "Coffee mug" }] }, 0)).toBe("Coffee mug");
  });

  it("reads the Zid-style order_lines[] product_name", () => {
    expect(rawLineName({ order_lines: [{ product_name: "حقيبة جلدية" }] }, 0)).toBe("حقيبة جلدية");
  });

  it("returns null outside the array's bounds (never a guessed name)", () => {
    expect(rawLineName({ items: [{ name: "one" }] }, 1)).toBeNull();
  });

  it("returns null when the raw payload carries no line array", () => {
    expect(rawLineName({}, 0)).toBeNull();
  });
});

describe("PHASE-056 W-105: the financial fingerprint (the conflict policy's canonical form)", () => {
  const order: ChannelOrder = {
    channelOrderId: "ORD-1",
    orderDate: "2026-12-06T10:00:00Z",
    currencyCode: "SAR",
    total: "250.00",
    items: [
      { sku: "S-A", qty: 2, unitPrice: "100.000000" },
      { sku: "S-B", qty: 1, unitPrice: "50.000000" },
    ],
    customerName: "a customer",
  };

  it("is key-order safe (an unchanged re-import never flags a conflict)", () => {
    const reordered: ChannelOrder = {
      ...order,
      items: [
        { sku: "S-B", qty: 1, unitPrice: "50.000000" },
        { sku: "S-A", qty: 2, unitPrice: "100.000000" },
      ],
    };
    expect(financialFingerprint(reordered)).toBe(financialFingerprint(order));
  });

  it("flags a changed total (the SERVER-DECISION conflict's trigger)", () => {
    const drifted: ChannelOrder = { ...order, total: "260.00" };
    expect(financialFingerprint(drifted)).not.toBe(financialFingerprint(order));
  });

  it("flags a changed line (qty/price drift)", () => {
    const drifted: ChannelOrder = {
      ...order,
      items: [
        { sku: "S-A", qty: 3, unitPrice: "100.000000" },
        { sku: "S-B", qty: 1, unitPrice: "50.000000" },
      ],
    };
    expect(financialFingerprint(drifted)).not.toBe(financialFingerprint(order));
  });

  it("flags a changed currency (never a silent re-denomination)", () => {
    const drifted: ChannelOrder = { ...order, currencyCode: "USD" };
    expect(financialFingerprint(drifted)).not.toBe(financialFingerprint(order));
  });
});
