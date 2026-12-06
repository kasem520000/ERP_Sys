import { beforeAll, describe, expect, it } from "vitest";

import { withTenant } from "../../infra/db/tenant-context";
import { superuserClient, ensureTestDb } from "../test-db";
import { TENANT_S, S_ACTOR, S_SALES, setupSalesFixture, salesInvoices, type SalesFixture } from "../sales/fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { FakeCommerceAdapter } from "../../modules/integrations/adapters/commerce-adapters";
import type { CommerceAdapter } from "../../modules/integrations/adapters/commerce-adapters";
import { CommerceConnectionsService } from "../../modules/integrations/application/commerce-connections";
import { StoreOrderStagingService } from "../../modules/integrations/application/store-order-staging";
import { FulfillmentWriteBackService } from "../../modules/integrations/application/fulfillment-writeback";
import { runCommercePush } from "../../modules/integrations/infrastructure/commerce-push.job";
import type { CommerceConnectionRow } from "../../modules/integrations/infrastructure/commerce-connections.store";

/**
 * PHASE-056 (W-106 — T-11) · the push jobs + the fulfillment write-back DB
 * suite — the commerce round-trip's outbound half over real PostgreSQL:
 *
 * - THE FULFILLMENT WRITE-BACK (acceptance #7's round-trip arm): connect →
 *   import → map-draft → SUBMIT → APPROVE → POST (the human's own posting
 *   path, the SoD actors split — BR-034: the draft's creator never approves
 *   it) → the write-back fires through the documented-shape harness (the
 *   fake adapter) → the REAL outcome lands on the connection's health
 *   floor. A DRAFT invoice REFUSES the write-back typed (the fulfillment
 *   is real only when the invoice is POSTED — never a fabricated
 *   shipment);
 * - THE PUSH JOB (the product/stock push): the entitled tenant's
 *   CONNECTED connections receive a BOUNDED batch of the sellable STOCK
 *   items' prices + on-hand stock through the channel port (the W-104
 *   port arms); a REFUSED push surfaces on the connection's health floor
 *   verbatim (the rate-limit respect — the schedule IS the backoff ladder);
 *   the job runs in the boss-worker shape (it iterates the active tenants
 *   itself through the platform scope — never a wrapped ambient call).
 */

const fakeSalla = new FakeCommerceAdapter();

let connectionsService: CommerceConnectionsService;
let staging: StoreOrderStagingService;
let writeBack: FulfillmentWriteBackService;
let sales: SalesFixture;
let connection: CommerceConnectionRow;

const adapters = new Map<string, CommerceAdapter>([
  ["salla", fakeSalla],
]) as unknown as ReadonlyMap<"salla" | "zid" | "shopify" | "woocommerce", CommerceAdapter>;

const audit = new AuditService(new DrizzleAuditStore());

beforeAll(async () => {
  ensureTestDb();
  sales = await setupSalesFixture();
  const numbering = new NumberingService(audit);
  connectionsService = new CommerceConnectionsService(adapters, numbering, audit);
  staging = new StoreOrderStagingService(adapters, salesInvoices, audit);
  writeBack = new FulfillmentWriteBackService(adapters, audit);
  fakeSalla.scriptExchange({
    accessToken: "roundtrip-at-secret",
    refreshToken: "roundtrip-rt-secret",
    expiresInSeconds: 1_209_560,
    scopes: ["orders.read", "products.write"],
  });
  connection = await withTenant(TENANT_S, () =>
    connectionsService.connect({
      platform: "salla",
      storeName: "Round-trip Store",
      storeUrl: "https://roundtrip.example.com",
      authorizationCode: "code-1",
      redirectUri: "https://erp.example.com/integrations/salla/callback",
      consumerKey: null,
      consumerSecret: null,
      description: null,
      descriptionAr: null,
      actorId: S_ACTOR,
    }),
  );
});

describe("PHASE-056 W-106: the fulfillment write-back round-trip (acceptance #7's arm)", () => {
  it("REFUSES the write-back on a DRAFT invoice (the fulfillment is real only when POSTED)", async () => {
    fakeSalla.enqueueOrders([
      {
        channelOrderId: "RT-1",
        orderDate: "2026-06-15T10:00:00Z",
        currencyCode: "SAR",
        total: "100.00",
        items: [{ sku: "S-A", qty: 1, unitPrice: "100.000000" }],
        customerName: "Round-trip Customer",
      },
    ]);
    await withTenant(TENANT_S, () =>
      staging.importOrders({ connectionId: connection.id, batchKey: "roundtrip-001", actorId: S_ACTOR }),
    );
    const staged = (await withTenant(TENANT_S, () => staging.list({ connectionId: connection.id, limit: 10 }))).find(
      (row) => row.channelOrderId === "RT-1",
    )!;
    expect(staged.matchStatus).toBe("MATCHED");
    // The draft's creator is S_SALES (BR-034 SoD: the creator never approves).
    const drafted = await withTenant(TENANT_S, () =>
      staging.mapToDraft({
        stagingId: staged.id,
        customerId: sales.customerId,
        branchId: sales.branchId,
        actorId: S_SALES,
      }),
    );
    expect(drafted.draftInvoiceId).not.toBeNull();
    // The linked invoice is a DRAFT — the write-back REFUSES typed.
    await expect(
      withTenant(TENANT_S, () =>
        writeBack.writeBack({ stagingId: staged.id, trackingNumber: null, actorId: S_ACTOR }),
      ),
    ).rejects.toThrow(/POSTED invoice/);
    expect(fakeSalla.fulfillmentCalls).toBe(0);
  });

  it("the write-back fires after the human's OWN posting path (submit → approve → post) and lands the REAL outcome on the health floor", async () => {
    const rows = await withTenant(TENANT_S, () => staging.list({ connectionId: connection.id, limit: 10 }));
    const staged = rows.find((row) => row.channelOrderId === "RT-1")!;
    // The human's own posting path (the existing service — never a parallel
    // writer; the creator S_SALES never approves — BR-034).
    await withTenant(TENANT_S, async () => {
      await salesInvoices.submit(staged.draftInvoiceId!, S_ACTOR);
      await salesInvoices.approve(staged.draftInvoiceId!, S_ACTOR, false);
      await salesInvoices.post(staged.draftInvoiceId!, S_ACTOR);
    });
    // The write-back: the documented-shape harness carries the call.
    fakeSalla.scriptFulfillment({ accepted: true });
    const outcome = await withTenant(TENANT_S, () =>
      writeBack.writeBack({
        stagingId: staged.id,
        trackingNumber: "TRK-2026-000001",
        actorId: S_ACTOR,
      }),
    );
    expect(outcome.accepted).toBe(true);
    expect(outcome.channelOrderId).toBe("RT-1");
    expect(outcome.invoiceNo).not.toBeNull();
    // The fake's own record (the round-trip's evidence).
    expect(fakeSalla.fulfillmentCalls).toBe(1);
    expect(fakeSalla.lastFulfillment).toEqual({
      channelOrderId: "RT-1",
      trackingNumber: "TRK-2026-000001",
    });
    // The REAL outcome on the connection's health floor (D-10's law).
    const refreshed = await withTenant(TENANT_S, () => connectionsService.getConnection(connection.id));
    expect(refreshed.lastCallOk).toBe(true);
    expect(refreshed.lastError).toBeNull();
  });

  it("a refused write-back surfaces on the health floor verbatim (never a fabricated success)", async () => {
    fakeSalla.enqueueOrders([
      {
        channelOrderId: "RT-2",
        orderDate: "2026-06-16T10:00:00Z",
        currencyCode: "SAR",
        total: "40.00",
        items: [{ sku: "S-B", qty: 1, unitPrice: "40.000000" }],
        customerName: null,
      },
    ]);
    await withTenant(TENANT_S, () =>
      staging.importOrders({ connectionId: connection.id, batchKey: "roundtrip-002", actorId: S_ACTOR }),
    );
    const staged = (await withTenant(TENANT_S, () => staging.list({ connectionId: connection.id, limit: 10 }))).find(
      (row) => row.channelOrderId === "RT-2",
    )!;
    await withTenant(TENANT_S, () =>
      staging.mapToDraft({
        stagingId: staged.id,
        customerId: sales.customerId,
        branchId: sales.branchId,
        actorId: S_SALES,
      }),
    );
    const draftedRow = await withTenant(TENANT_S, () => staging.getStagedOrder(staged.id));
    await withTenant(TENANT_S, async () => {
      await salesInvoices.submit(draftedRow.draftInvoiceId!, S_ACTOR);
      await salesInvoices.approve(draftedRow.draftInvoiceId!, S_ACTOR, false);
      await salesInvoices.post(draftedRow.draftInvoiceId!, S_ACTOR);
    });
    fakeSalla.scriptFulfillment({
      accepted: false,
      reason: "the store refused the fulfillment (the platform's own refusal)",
    });
    const outcome = await withTenant(TENANT_S, () =>
      writeBack.writeBack({ stagingId: staged.id, trackingNumber: null, actorId: S_ACTOR }),
    );
    expect(outcome.accepted).toBe(false);
    expect(outcome.reason).toContain("refused");
    // The refusal IS the health floor's own data (never a fabricated healthy face).
    const refreshed = await withTenant(TENANT_S, () => connectionsService.getConnection(connection.id));
    expect(refreshed.lastCallOk).toBe(false);
    expect(refreshed.lastError).toContain("refused");
  });
});

describe("PHASE-056 W-106: the product/stock push job (the pg-boss schedule's own function)", () => {
  it("pushes the entitled tenant's catalog + stock through the channel port (the honest counts)", async () => {
    // The entitlement gate's own substrate: tenant S gets the commerce
    // entitlement (the 0169 plan-grant shape — the spec seeds it directly).
    const su = await superuserClient();
    await su.query(
      `INSERT INTO entitlements (id, tenant_id, feature_key, source)
       VALUES (gen_random_uuid(), $1, 'integrations.commerce', 'PLAN')
       ON CONFLICT (tenant_id, feature_key) DO NOTHING`,
      [TENANT_S],
    );
    // The boss-worker shape: the job iterates the active tenants itself
    // (the platform scope) — never a wrapped ambient call.
    const passes = await runCommercePush(adapters, audit);
    const pass = passes.find((p) => p.connectionNo === connection.connectionNo);
    expect(pass).toBeDefined();
    // The fake's own counters (the round-trip's evidence — the port arms).
    expect(fakeSalla.pricePushCount).toBeGreaterThan(0);
    expect(fakeSalla.stockPushCount).toBeGreaterThan(0);
    expect(pass!.itemsConsidered).toBeGreaterThan(0);
    expect(pass!.error).toBeNull();
    // The health floor records the REAL push outcome.
    const refreshed = await withTenant(TENANT_S, () => connectionsService.getConnection(connection.id));
    expect(refreshed.lastCallOk).toBe(true);
  });

  it("a REFUSED push surfaces on the health floor verbatim (the rate-limit respect — the schedule IS the backoff ladder)", async () => {
    // A broken adapter (the platform's refusal shape): every port throws.
    const broken = new FakeCommerceAdapter();
    broken.channelPortFor = () => {
      throw new Error("the platform throttled the push (429)");
    };
    const brokenAdapters = new Map<string, CommerceAdapter>([["salla", broken]]) as unknown as ReadonlyMap<
      "salla" | "zid" | "shopify" | "woocommerce",
      CommerceAdapter
    >;
    const passes = await runCommercePush(brokenAdapters, new AuditService(new DrizzleAuditStore()));
    const pass = passes.find((p) => p.connectionNo === connection.connectionNo);
    expect(pass).toBeDefined();
    expect(pass!.error).toContain("throttled");
    expect(pass!.pricesAccepted).toBe(0);
    expect(pass!.stockAccepted).toBe(0);
    // The refusal IS the health floor's own data (the REAL last-call outcome).
    const refreshed = await withTenant(TENANT_S, () => connectionsService.getConnection(connection.id));
    expect(refreshed.lastCallOk).toBe(false);
    expect(refreshed.lastError).toContain("throttled");
  });
});
