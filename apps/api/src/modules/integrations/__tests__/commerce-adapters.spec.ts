import { describe, expect, it } from "vitest";

import {
  CommerceAdapterCallError,
  mapSallaOrder,
  mapShopifyOrder,
  mapWooCommerceOrder,
  mapZidOrder,
} from "../adapters/commerce-adapters";
import {
  openCommerceToken,
  parseShopifyGrant,
  parseStandardOAuthGrant,
  sealCommerceToken,
} from "../domain/commerce-oauth";

/**
 * PHASE-056 (W-104 — T-09, D-10): the commerce adapters' unit battery —
 * the sealed-token envelope (the round-trip + the tamper refusal), the
 * OAuth grant parsers (the documented response shapes, fail-closed), and
 * the four platforms' documented order-object mappers (the pull arm's
 * pure folds). The DB-side arms (the sealed store + the refresh + the
 * health floor) live in __db__/integrations/connections.db.spec.
 */

describe("PHASE-056 W-104: the sealed-token envelope (the 055 sealed-credential pattern)", () => {
  it("seals and opens a platform token round-trip (the base64url triple)", () => {
    const sealed = sealCommerceToken("salla-at-Ω-token-material");
    expect(sealed.ciphertext).toMatch(/^[A-Za-z0-9_-]{8,}$/);
    expect(sealed.iv).toMatch(/^[A-Za-z0-9_-]{8,}$/);
    expect(sealed.tag).toMatch(/^[A-Za-z0-9_-]{8,}$/);
    expect(openCommerceToken(sealed)).toBe("salla-at-Ω-token-material");
  });

  it("never stores the raw token in any envelope part (the at-rest law)", () => {
    const raw = "ck_live_0123456789abcdef";
    const sealed = sealCommerceToken(raw);
    expect(sealed.ciphertext).not.toContain(raw);
    expect(sealed.iv).not.toContain(raw);
    expect(sealed.tag).not.toContain(raw);
  });

  it("refuses a tampered envelope (the GCM auth floor)", () => {
    const sealed = sealCommerceToken("zid-refresh-token");
    const tampered = { ...sealed, ciphertext: `${sealed.ciphertext.slice(0, -2)}AA` };
    expect(() => openCommerceToken(tampered)).toThrow();
  });

  it("produces a fresh iv per seal (the randomized-envelope law)", () => {
    expect(sealCommerceToken("same-plaintext").iv).not.toBe(sealCommerceToken("same-plaintext").iv);
  });
});

describe("PHASE-056 W-104: the OAuth grant parsers (the documented response shapes)", () => {
  it("parses the RFC 6749 token response (Salla/Zid — access + refresh + expires_in)", () => {
    const grant = parseStandardOAuthGrant({
      access_token: "salla-at-1",
      refresh_token: "salla-rt-1",
      expires_in: 1209560,
      token_type: "Bearer",
    });
    expect(grant.accessToken).toBe("salla-at-1");
    expect(grant.refreshToken).toBe("salla-rt-1");
    expect(grant.expiresInSeconds).toBe(1_209_560);
    expect(grant.scopes).toEqual([]);
  });

  it("parses the scope list (the platform's own grant record)", () => {
    const grant = parseStandardOAuthGrant({
      access_token: "zid-at-2",
      refresh_token: "zid-rt-2",
      expires_in: 604800,
      scope: "orders.read products.write",
    });
    expect(grant.scopes).toEqual(["orders.read", "products.write"]);
  });

  it("refuses fail-closed when access_token is missing (never a guessed grant)", () => {
    expect(() => parseStandardOAuthGrant({ refresh_token: "rt-only" })).toThrow(/access_token/);
  });

  it("refuses fail-closed on a malformed expires_in", () => {
    expect(() =>
      parseStandardOAuthGrant({ access_token: "at", expires_in: "soon" }),
    ).toThrow(/expires_in/);
  });

  it("parses Shopify's documented {access_token, scope} (offline tokens — no refresh, no expiry)", () => {
    const grant = parseShopifyGrant({
      access_token: "shpat_0123456789",
      scope: "read_orders,write_products",
    });
    expect(grant.accessToken).toBe("shpat_0123456789");
    expect(grant.refreshToken).toBeNull();
    expect(grant.expiresInSeconds).toBeNull();
    expect(grant.scopes).toEqual(["read_orders", "write_products"]);
  });

  it("refuses a Shopify response without access_token", () => {
    expect(() => parseShopifyGrant({ scope: "read_orders" })).toThrow(/access_token/);
  });
});

describe("PHASE-056 W-104: the documented order-object mappers (the pull arm's pure folds)", () => {
  it("maps the documented Salla order object onto the port's ChannelOrder", () => {
    const order = mapSallaOrder({
      id: 8_801,
      date: "2026-12-06T09:00:00Z",
      amount: { total: 250.5, currency: "SAR" },
      items: [
        { sku: "SKU-A", quantity: 2, amounts: { price_without_tax: 100 } },
        { sku: "SKU-B", quantity: 1, amounts: { price: 50.5 } },
      ],
      customer: { first_name: "سعود", last_name: "السالم" },
    });
    expect(order.channelOrderId).toBe("8801");
    expect(order.currencyCode).toBe("SAR");
    expect(order.total).toBe("250.5");
    expect(order.items).toEqual([
      { sku: "SKU-A", qty: 2, unitPrice: "100" },
      { sku: "SKU-B", qty: 1, unitPrice: "50.5" },
    ]);
    expect(order.customerName).toBe("سعود السالم");
  });

  it("refuses a Salla order without a readable total (fail-closed)", () => {
    expect(() => mapSallaOrder({ id: 1 })).toThrow(CommerceAdapterCallError);
  });

  it("maps the documented Zid order object (the env-configured wire's shape)", () => {
    const order = mapZidOrder({
      id: "ZID-77",
      created_at: "2026-12-06T08:30:00Z",
      total: { amount: 199.99, currency: "SAR" },
      order_lines: [{ sku: "SKU-Z", quantity: 3, unit_price: 66.663 }],
      customer_name: "متجر تجريبي",
    });
    expect(order.channelOrderId).toBe("ZID-77");
    expect(order.total).toBe("199.99");
    expect(order.items).toEqual([{ sku: "SKU-Z", qty: 3, unitPrice: "66.663" }]);
    expect(order.customerName).toBe("متجر تجريبي");
  });

  it("maps the documented Shopify order resource (total_price/currency/line_items)", () => {
    const order = mapShopifyOrder({
      id: 4_512_345_678,
      order_number: 1001,
      created_at: "2026-12-06T10:15:00Z",
      total_price: "150.00",
      currency: "SAR",
      line_items: [{ sku: "SKU-SH", quantity: 1, price: "150.00" }],
      customer: { first_name: "Sara", last_name: "Ahmed" },
    });
    expect(order.channelOrderId).toBe("1001");
    expect(order.total).toBe("150.00");
    expect(order.currencyCode).toBe("SAR");
    expect(order.items).toEqual([{ sku: "SKU-SH", qty: 1, unitPrice: "150.00" }]);
    expect(order.customerName).toBe("Sara Ahmed");
  });

  it("maps a Shopify line item without an SKU onto the empty-Sku arm (the D-11 review queue's own input)", () => {
    const order = mapShopifyOrder({
      id: 1,
      order_number: 1002,
      created_at: "2026-12-06T10:15:00Z",
      total_price: "10.00",
      currency: "SAR",
      line_items: [{ title: "Custom item", quantity: 1, price: "10.00" }],
    });
    expect(order.items[0]!.sku).toBe("");
    expect(order.customerName).toBeNull();
  });

  it("maps the documented WooCommerce order resource (number/total/line_items/billing)", () => {
    const order = mapWooCommerceOrder({
      id: 5_678,
      number: "WC-5678",
      date_created: "2026-12-06T07:45:00Z",
      currency: "SAR",
      total: "300.00",
      line_items: [{ sku: "SKU-WC", quantity: 2, price: "150.00" }],
      billing: { first_name: "Mohammed", last_name: "Ali" },
    });
    expect(order.channelOrderId).toBe("WC-5678");
    expect(order.total).toBe("300.00");
    expect(order.currencyCode).toBe("SAR");
    expect(order.items).toEqual([{ sku: "SKU-WC", qty: 2, unitPrice: "150.00" }]);
    expect(order.customerName).toBe("Mohammed Ali");
  });

  it("refuses a WooCommerce order without a currency (fail-closed)", () => {
    expect(() => mapWooCommerceOrder({ id: 1, number: "1", total: "10" })).toThrow(
      CommerceAdapterCallError,
    );
  });
});
