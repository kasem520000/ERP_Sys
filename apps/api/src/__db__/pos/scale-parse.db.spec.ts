/**
 * PHASE-061 (W-201 — T-10, dated 2026-12-13) ·
 * `scale-parse.db.spec` — THE SCALE PARSE SUITE (the acceptance #7's own
 * letter: "a seeded EAN-13 weight barcode with configured prefix rules
 * parses into the correct item and priced weight line at checkout — the
 * grocery weigh flow closes end-to-end"), against the REAL embedded
 * PostgreSQL + the REAL ScaleParseService (the settings row ∪ registry
 * default read, the barcodes probe, the sku fallback — never a mocked
 * seam):
 *
 * - W1 THE WEIGHT-EMBEDDED PRICED LINE: a valid EAN-13 under the
 *   configured "20" prefix resolves through the ITEM'S BARCODE row and
 *   prices as (qty = grams ÷ 1000, unitPrice = the item's base price)
 *   with the exact 4dp line total — the priced weight line.
 * - P1 THE PRICE-EMBEDDED PRICED LINE: a valid EAN-13 under the
 *   configured "21" prefix resolves through the SKU FALLBACK (no barcode
 *   row — D-12's own resolution order) and prices as (qty 1, unitPrice =
 *   the embedded cents ÷ 100) — the weighed portion sold AS A UNIT at
 *   the scale's price, zero money drift.
 * - C1 THE CHECK-DIGIT REJECTION: a code matching the configured prefix
 *   but carrying a flipped check digit refuses the typed
 *   POS_SCALE_CHECK_DIGIT (the corrupt-read class — the operator
 *   re-scans; never a silent line).
 * - U1 THE ITEM-UNKNOWN REFUSAL: a code matching the prefix but slicing
 *   an item code no barcode/sku resolves refuses the typed
 *   POS_SCALE_ITEM_UNKNOWN (the A7 parity class).
 * - N1 THE UNKNOWN-PREFIX FALLBACK: a valid EAN-13 under an unconfigured
 *   prefix returns the typed NOT_SCALE result (the counter's standing
 *   lookup — never an error).
 * - D1 THE DOCUMENTED DEFAULT: with the settings row absent the registry
 *   default [] parses NOTHING (the opt-in floor — an unconfigured tenant
 *   never intercepts a scan); the row's removal restores it (the honest
 *   cleanup — the shared tenant never leaks the setting).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";

import { withTenant } from "../../infra/db/tenant-context";
import {
  ScaleParseService,
  PosScaleCheckDigitError,
  PosScaleItemUnknownError,
} from "../../modules/pos/application/scale-parse-service";
import { TENANT_S, setupSalesFixture, su, type SalesFixture } from "../sales/fixtures";
let fixture: SalesFixture;
let suClient: Client;
let scale: ScaleParseService;

// The seeded rules (the tenant's pos.scale_prefix_rules settings row):
// "20" weight-embedded (grams ÷ 1000, a 5-digit item code) + "21"
// price-embedded (cents ÷ 100, a 5-digit item code).
const RULES_JSON =
  '[{"prefix":"20","embedded":"WEIGHT","divisor":1000,"itemCodeDigits":5},' +
  '{"prefix":"21","embedded":"PRICE","divisor":100,"itemCodeDigits":5}]';

// The seeded barcodes (all constructed with VALID GTIN-13 check digits —
// the pure matrix proves the checksum independently):
// - "2012345023451" → prefix 20 · item code 12345 · 02345 grams = 2.345 kg
//   (resolves through the item's BARCODE row — the probe-first order)
// - "2198765010452" → prefix 21 · item code 98765 · 1045 cents = 10.45
//   (resolves through the SKU fallback — no barcode row)
// - "2012345023452" → the corrupt-read class (a flipped check digit)
// - "2055555012341" → prefix 20 · item code 55555 (resolves to nothing)
// - "4512345023454" → a valid EAN under the UNCONFIGURED prefix 45
const WEIGHT_CODE = "2012345023451";
const PRICE_CODE = "2198765010452";
const CORRUPT_CODE = "2012345023452";
const UNKNOWN_ITEM_CODE = "2055555012341";
const FOREIGN_PREFIX_CODE = "4512345023454";

/** The priced-scale item (sku 98765 — the PRICE path's sku fallback). */
let scaleItemId = "";

beforeAll(async () => {
  fixture = await setupSalesFixture();
  scale = new ScaleParseService();
  suClient = await su();

  await withTenant(TENANT_S, async () => {
    const itemsStore = await import("../../modules/items/infrastructure/items.store");
    const uoms = await itemsStore.listUoms();
    const pcs = uoms.find((u) => u.code === "PCS") ?? uoms[0];
    if (pcs === undefined) {
      throw new Error("the fixture uoms are missing — the sales fixture seeds them");
    }
    // The priced-scale item: sku 98765 (the PRICE code's own item code —
    // the sku-fallback resolution), NO barcode row (the fallback is the
    // point of P1).
    const existing = await itemsStore.findItemBySku("98765");
    scaleItemId =
      existing?.id ??
      (
        await itemsStore.insertItem({
          sku: "98765",
          name: "Priced scale item",
          nameAr: "صنف ميزان بسعر",
          kind: "STOCK",
          uomId: pcs.id,
          categoryId: null,
          taxCodeId: null,
          costingMethod: "WAC",
          trackBatch: false,
          trackSerial: false,
          trackImei: false,
          hasExpiry: false,
          reorderLevel: null,
          reorderQty: null,
          basePrice: "40.000000",
        })
      ).id;
    // The WEIGHT code's own probe-first resolution: the barcode row
    // "12345" → the fixture's item S-A (base price 100.000000).
    const existingBarcode = await itemsStore.findItemByBarcode("12345");
    if (existingBarcode === undefined) {
      await itemsStore.insertBarcode({ itemId: fixture.items.a, uomId: pcs.id, code: "12345" });
    }
  });

  // THE TENANT'S RULES ROW (the D-15 honest re-bind: a tenant_settings
  // row, never a table).
  await suClient.query(
    `INSERT INTO tenant_settings (id, tenant_id, key, value)
     VALUES (gen_random_uuid(), $1, 'pos.scale_prefix_rules', $2::jsonb)
     ON CONFLICT (tenant_id, key) DO UPDATE SET value = EXCLUDED.value`,
    [TENANT_S, RULES_JSON],
  );
}, 180_000);

afterAll(async () => {
  // THE HONEST CLEANUP — the shared tenant never leaks the row into the
  // other suites (the W-198 E5 precedent); the seeded item + barcode stay
  // (idempotent re-seeding, the fixtures' own law).
  await suClient.query(
    `DELETE FROM tenant_settings WHERE tenant_id = $1 AND key = 'pos.scale_prefix_rules'`,
    [TENANT_S],
  );
  await suClient.query(`DELETE FROM barcodes WHERE code = '12345'`);
});

describe("PHASE-061 W-201 the scale parse (T-10, D-12/D-15)", () => {
  it("W1: THE WEIGHT-EMBEDDED PRICED LINE — the barcode probe resolves the item and prices the weighed amount at the item's own price", async () => {
    const parsed = await withTenant(TENANT_S, () => scale.parse({ barcode: WEIGHT_CODE }));
    expect(parsed).toMatchObject({
      kind: "PRICED_LINE",
      itemId: fixture.items.a,
      itemCode: "12345",
      prefix: "20",
      embedded: "WEIGHT",
      qty: "2.345",
      unitPrice: "100.000000",
      lineTotal: "234.5000",
    });
    if (parsed.kind !== "PRICED_LINE") return;
    expect(parsed.name).toBe("Sales S-A");
  });

  it("P1: THE PRICE-EMBEDDED PRICED LINE — the sku fallback resolves the item and the embedded cents price the portion at qty 1 (zero drift)", async () => {
    const parsed = await withTenant(TENANT_S, () => scale.parse({ barcode: PRICE_CODE }));
    expect(parsed).toMatchObject({
      kind: "PRICED_LINE",
      itemId: scaleItemId,
      itemCode: "98765",
      prefix: "21",
      embedded: "PRICE",
      qty: "1",
      unitPrice: "10.45",
      lineTotal: "10.4500",
    });
  });

  it("C1: THE CHECK-DIGIT REJECTION — a matched-prefix code with a flipped checksum refuses typed (the corrupt-read class)", async () => {
    await expect(withTenant(TENANT_S, () => scale.parse({ barcode: CORRUPT_CODE }))).rejects.toBeInstanceOf(
      PosScaleCheckDigitError,
    );
  });

  it("U1: THE ITEM-UNKNOWN REFUSAL — a matched-prefix code slicing an unresolvable item code refuses typed", async () => {
    await expect(withTenant(TENANT_S, () => scale.parse({ barcode: UNKNOWN_ITEM_CODE }))).rejects.toBeInstanceOf(
      PosScaleItemUnknownError,
    );
  });

  it("N1: THE UNKNOWN-PREFIX FALLBACK — a valid EAN under an unconfigured prefix is the typed NOT_SCALE result (never an error)", async () => {
    const parsed = await withTenant(TENANT_S, () => scale.parse({ barcode: FOREIGN_PREFIX_CODE }));
    expect(parsed).toEqual({ kind: "NOT_SCALE" });
  });

  it("D1: THE DOCUMENTED DEFAULT — the row's removal restores the registry default [] and NOTHING parses (the opt-in floor)", async () => {
    await suClient.query(
      `DELETE FROM tenant_settings WHERE tenant_id = $1 AND key = 'pos.scale_prefix_rules'`,
      [TENANT_S],
    );
    try {
      const parsed = await withTenant(TENANT_S, () => scale.parse({ barcode: WEIGHT_CODE }));
      expect(parsed).toEqual({ kind: "NOT_SCALE" });
    } finally {
      // Restore the seeded rules for the suite's own idempotence.
      await suClient.query(
        `INSERT INTO tenant_settings (id, tenant_id, key, value)
         VALUES (gen_random_uuid(), $1, 'pos.scale_prefix_rules', $2::jsonb)
         ON CONFLICT (tenant_id, key) DO UPDATE SET value = EXCLUDED.value`,
        [TENANT_S, RULES_JSON],
      );
    }
  });
});
