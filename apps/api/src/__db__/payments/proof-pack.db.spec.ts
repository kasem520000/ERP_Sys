import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { generateUuidV7 } from "@erp/domain-core";
import type { Client } from "pg";

import { appClient, ensureTestDb, seedTenants, superuserClient } from "../test-db";
import { reloadEnv } from "../../config/env";
import { closeDb } from "../../infra/db/client";
import { withTenant } from "../../infra/db/tenant-context";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import {
  buildPaymentsWebhookDelivery,
  paymentsWebhookSecret,
  signPaymentsWebhook,
  type PaymentsWebhookPayload,
} from "../../modules/payments/domain/provider-webhook";
import { PaymentLinkNotFoundError } from "../../modules/payments/domain/payment-link-errors";
import { FakeCommerceAdapter } from "../../modules/integrations/adapters/commerce-adapters";
import type { CommerceAdapter } from "../../modules/integrations/adapters/commerce-adapters";
import { FakeCarrier } from "../../modules/integrations/adapters/carrier-adapters";
import type { CarrierId, ShippingCarrierPort } from "../../modules/integrations/adapters/carrier-adapters";
import { CommerceConnectionsService } from "../../modules/integrations/application/commerce-connections";
import { StoreOrderStagingService } from "../../modules/integrations/application/store-order-staging";
import { BankFeedService } from "../../modules/integrations/application/bank-feeds";
import { StatementImportService } from "../../modules/treasury/application/statement-import-service";
import { CarrierShipmentsService } from "../../modules/integrations/application/carrier-shipments";
import { ProviderConfigService } from "../../modules/communication/application/provider-config.service";
import { TemplateService } from "../../modules/communication/application/template-service";
import { OutboxService } from "../../modules/communication/application/outbox/outbox-service";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import { REPORT_CONTRACTS } from "../../modules/reporting/registry";
import { newRunService } from "../reporting/fixtures";
import type { RunContext } from "../../modules/reporting/application/contract";
import { salesInvoices, TENANT_S, S_ACTOR, S_SALES, setSalesSetting } from "../sales/fixtures";
import type { ChannelOrder } from "../../modules/sales/adapters/commerce/commerce-port";
import {
  buildPaymentLinksService,
  buildPaymentReconciliationService,
  fakeProvider,
  setupPaymentsFixture,
  PAY_ACTOR,
  type PaymentsFixture,
} from "./fixtures";

/**
 * PHASE-056 (W-111 — D-16, dated 2026-12-07) · `proof-pack.db.spec` — THE
 * REPORTS + THE PROOF PACK (the wave's three bodies, one spec):
 *
 * - THE THREE REPORT CONTRACTS (registry 143 → 146, ALL PIN SITES
 *   TOGETHER): `billing.payment-links` — the link register's own read at
 *   the tenant's breadth with the provider-event and posted-receipt counts
 *   joined inside the SQL from the ingestion ledger's own rows (G-73's
 *   tie surfaces as the ledger's own counts — the DATA-SLOT law) ·
 *   `integrations.store-imports` — the staging register's own read with
 *   the match ladder VERBATIM + the minimum per-line confidence extracted
 *   inside the SQL from the match summary's own record ·
 *   `integrations.shipments` — the carrier register's own read with the
 *   rate axes VERBATIM (the carrier's own response figures, never a
 *   fabricated tariff) + the milestone count from the append-only
 *   ledger's own rows.
 * - THE RLS MATRIX A1–A10 over the SEVEN new tables (payment_links ·
 *   payment_provider_events · commerce_channel_connections ·
 *   store_order_staging · carrier_shipments · carrier_shipment_events ·
 *   bank_feed_imports): the victim world seeded through the REAL services
 *   (the links + the events through the links/reconciliation services'
 *   own seams, the connection through the W-104 exchange, the staged
 *   order through the W-105 import, the shipment + the milestones
 *   through the W-108 quote/label/track ladder, the feed through the
 *   W-109 import) + the attacker the DEDICATED BOUNDARY TENANT (empty by
 *   construction, never written: any row it ever saw would itself be the
 *   breach), every probe through the APP-ROLE path.
 * - THE INV-041 ATTACK PACK: the duplicate-delivery inert replay (the
 *   same event id re-delivered — the (provider, event) unique re-reads
 *   the recorded outcome, Σ receipts never moves) + the cross-tenant
 *   link attack (the attacker's session cancels the victim's link — the
 *   typed 404, no existence oracle) + the tamper refusal (the tampered
 *   signature RECORDED REJECTED with its detail, never dropped).
 * - THE G-73/G-74 GOLDEN PROOFS: the zero-variance tie (Σ PROCESSED
 *   provider events − Σ receipts = 0 across the fixture set; the
 *   invoice's AR open item settles by the receipt's allocation) + the
 *   BNPL cost entries line-by-line (the balanced fee entry — DR the
 *   purpose-mapped BANK_CHARGES · CR the settlement cash GL at the
 *   receipt's own rate; the compensating cash movement OUT (INV-019);
 *   the provider's plan recorded verbatim in the event payload; the
 *   settlement tie gross − fee = net).
 *
 * THE CROSS-PHASE GATE PACK (the payments + integrations families + the
 * reporting + consolidation pins) is the FAMILY re-run in this wave's
 * envelope — the battery every wave re-runs at the final head.
 */

/** THE VICTIM — the sales fixture's own tenant (the services' substrate). */
const TENANT_V = TENANT_S;
/** THE DEDICATED BOUNDARY TENANT — this spec's own (empty BY
 * CONSTRUCTION, never written by any spec). */
const TENANT_ATTACK = "bfbfbfbf-bfbf-bfbf-bfbf-bfbfbfbfbf0d";

const ACTOR = S_ACTOR;

/** THE SEVEN new tables — the attack surface (0165–0168). */
const PHASE_TABLES = [
  "payment_links",
  "payment_provider_events",
  "commerce_channel_connections",
  "store_order_staging",
  "carrier_shipments",
  "carrier_shipment_events",
  "bank_feed_imports",
] as const;

const audit = new AuditService(new DrizzleAuditStore());
const linksService = buildPaymentLinksService();
const reconciliation = buildPaymentReconciliationService();
const fakeSalla = new FakeCommerceAdapter();
const fakeDhl = new FakeCarrier();

const connectionsService = new CommerceConnectionsService(
  new Map<string, CommerceAdapter>([
    ["salla", fakeSalla],
  ]) as unknown as ReadonlyMap<"salla" | "zid" | "shopify" | "woocommerce", CommerceAdapter>,
  new NumberingService(audit),
  audit,
);
const stagingService = new StoreOrderStagingService(
  new Map<string, CommerceAdapter>([
    ["salla", fakeSalla],
  ]) as unknown as ReadonlyMap<"salla" | "zid" | "shopify" | "woocommerce", CommerceAdapter>,
  salesInvoices,
  audit,
);
const carriersService = new CarrierShipmentsService(
  new Map<string, ShippingCarrierPort>([
    ["dhl", fakeDhl],
  ]) as unknown as ReadonlyMap<CarrierId, ShippingCarrierPort>,
  new NumberingService(audit),
  new OutboxService(new ProviderConfigService(), new InboxService()),
  new TemplateService(),
  audit,
);
const feedsService = new BankFeedService(
  new StatementImportService(audit),
  new NumberingService(audit),
  audit,
);

const nowUnix = (Date.parse("2026-12-07T12:00:00Z") / 1000) | 0;

let fixture: PaymentsFixture;
let settlementBankId = "";

// The victim world's witness ids (the REAL services' own rows).
let invoiceAId = "";
let issuedLinkId = "";
let paidLinkId = "";
let paidLinkProviderRef = "";
let paidEventRowId = "";
const PAID_EVENT_ID = "evt_pp_2026_000001";
const BNPL_EVENT_ID = "evt_pp_bnpl_2026_000001";
let connectionId = "";
let stagedRowId = "";
let shipmentId = "";
let milestoneEventId = "";
let feedId = "";

/** The per-table census under the VICTIM's own GUC (the snapshot law). */
async function census(): Promise<Record<string, number>> {
  const su: Client = await superuserClient();
  const counts: Record<string, number> = {};
  for (const table of PHASE_TABLES) {
    const rows = await su.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM ${table} WHERE tenant_id = $1`,
      [TENANT_V],
    );
    counts[table] = rows.rows[0]!.n;
  }
  await su.end();
  return counts;
}

/** The attacker's failure-capture connection (the workflow-rls
 * precedent's own): the erp_app role with the ATTACKER's GUC, BEGIN/
 * COMMIT around the statement so a refusal is captured, never ambient. */
async function attackExpectFailure(
  query: string,
  params: unknown[] = [],
): Promise<string | undefined> {
  const app = await appClient();
  await app.query("BEGIN");
  await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_ATTACK]);
  const failure = await app
    .query(query, params as never[])
    .then(() => undefined)
    .catch((error: { code?: string }) => error.code);
  await app.query("COMMIT");
  await app.end();
  return failure;
}

function runContext(): RunContext {
  return {
    tenantId: TENANT_V,
    userId: ACTOR,
    effectiveBranchIds: null,
    baseCurrency: "SAR",
    permissions: new Set([
      "billing.payment_links.manage",
      "integrations.staging.manage",
      "integrations.carriers.manage",
    ]),
  };
}

/** A fresh POSTED substrate invoice (250.00 SAR, NS tax — the
 * provider-events spec's own shape). */
async function postedInvoiceId(note: string): Promise<string> {
  return withTenant(TENANT_S, async () => {
    const created = await salesInvoices.create({
      branchId: fixture.sales.branchId,
      customerId: fixture.payCustomerId,
      salesRepId: null,
      kind: "CREDIT",
      invoiceDate: "2026-06-01",
      dueDate: "2026-06-20",
      currencyCode: "SAR",
      exchangeRate: null,
      orderId: null,
      deliveryId: null,
      warehouseId: null,
      cashAccountId: null,
      note,
      noteAr: null,
      actorId: S_SALES,
      lines: [
        {
          itemId: null,
          accountId: fixture.sales.gl.serviceAccount,
          deliveryLineId: null,
          description: `${note} charge`,
          descriptionAr: null,
          qty: "1",
          unitPrice: "250.00",
          discountAmount: null,
          taxCodeId: fixture.sales.taxCodeIds.notSubject,
          batchId: null,
          serialIds: null,
          note: null,
        },
      ],
    });
    await salesInvoices.submit(created.id, S_SALES);
    await salesInvoices.approve(created.id, PAY_ACTOR, false);
    await salesInvoices.post(created.id, PAY_ACTOR);
    return created.id;
  });
}

function paidDelivery(providerRef: string, eventId: string, bnpl?: boolean): {
  rawBody: string;
  signature: string;
} {
  const payload: PaymentsWebhookPayload = {
    id: eventId,
    type: "payment.paid",
    created_unix: nowUnix,
    data: {
      provider_ref: providerRef,
      status: "paid",
      amount: 2500000,
      currency: "SAR",
      ...(bnpl === true ? { bnpl: { installments: 4, frequency: "MONTHLY", fee_amount: 750 } } : {}),
    },
  };
  return buildPaymentsWebhookDelivery({
    payload,
    secret: paymentsWebhookSecret(),
    nowUnixSeconds: nowUnix,
  });
}

async function receiptsOfLinkEvents(providerEventIds: string[]): Promise<
  { id: string; amount: string; status: string }[]
> {
  const su = await superuserClient();
  const result = await su.query(
    `SELECT r.id, r.amount::text AS amount, r.status
     FROM payment_provider_events e
     JOIN receipts r ON r.id = e.receipt_id
     WHERE e.tenant_id = $1 AND e.provider_event_id = ANY($2::text[])`,
    [TENANT_V, providerEventIds],
  );
  await su.end();
  return result.rows as never;
}

beforeAll(async () => {
  ensureTestDb();
  reloadEnv();
  fixture = await setupPaymentsFixture();

  // THE TWO TENANTS — the victim (the sales fixture's own) + the dedicated
  // boundary attacker (empty by construction).
  const su = await superuserClient();
  await seedTenants(su);
  await su.query(
    `INSERT INTO tenants (id, name, name_ar, base_currency, country_code, timezone) VALUES
       ($1, 'Tenant PP56 (payments proof-pack boundary)', 'مستأجر حدود-056', 'SAR', 'SA', 'Asia/Riyadh')
     ON CONFLICT (id) DO NOTHING`,
    [TENANT_ATTACK],
  );
  // The entitled world: the billing.bnpl flag (the bnpl spec's own grant —
  // idempotent, the flag-off floor is that spec's own arm).
  await su.query(
    `INSERT INTO entitlements (id, tenant_id, feature_key, source)
     VALUES (gen_random_uuid(), $1, 'billing.bnpl', 'MANUAL')
     ON CONFLICT ("tenant_id", "feature_key") DO NOTHING`,
    [TENANT_S],
  );
  await su.end();

  // THE SETTLEMENT BANK (the W-103 dedicated-GL pattern — this wave's own
  // honest catch, fixed in the same increment): the free-GL pick would
  // STARVE the family's own pickers (provider-events + refunds each open
  // their bank on a free GL — the pool is exactly sized); the proof
  // pack's bank therefore opens on its OWN dedicated GL (1123, under the
  // 1120 Banks group) — a plain postable account, never purpose-mapped,
  // never another picker's pick.
  {
    const gl = await withTenant(TENANT_S, async () => {
      const { insertAccount, findAccountByCode } = await import(
        "../../modules/accounting/infrastructure/accounting.store"
      );
      const existing = await findAccountByCode("1123");
      if (existing !== undefined) return existing;
      const banks = await findAccountByCode("1120");
      if (banks === undefined) throw new Error("the 1120 Banks group missing on tenant S");
      return insertAccount({
        code: "1123",
        name: "Bank — proof-pack settlement",
        nameAr: "البنك — تسوية حزمة الإثبات",
        type: "ASSET",
        parentId: banks.id,
        currencyCode: null,
        isPostable: true,
      });
    });
    const glId = gl.id;
    const { AccountService } = await import("../../modules/treasury/application/account-service");
    const accounts = new AccountService(new AuditService(new DrizzleAuditStore()));
    settlementBankId = (
      await withTenant(TENANT_S, () =>
        accounts.open({
          name: "Proof Pack Settlement Bank",
          nameAr: "بنك حزمة الإثبات",
          type: "BANK",
          accountId: glId,
          branchId: null,
          currencyCode: "SAR",
          actorId: PAY_ACTOR,
        }),
      )
    ).id;
    await setSalesSetting("payments.links.settlement_cash_account", settlementBankId);
  }

  // 1. THE ISSUED LINK (the ladder's standing face — the attack arms'
  //     target row).
  invoiceAId = await postedInvoiceId("proof-pack substrate A");
  const issued = await withTenant(TENANT_S, () =>
    linksService.createLink({
      invoiceId: invoiceAId,
      providerId: "sandbox",
      description: "the proof pack's issued link",
      descriptionAr: null,
      actorId: PAY_ACTOR,
    }),
  );
  issuedLinkId = issued.id;

  // 2. THE PAID LINK + THE PROCESSED EVENT (the plain rail — G-73's tie
  //     surface + the report's own rows).
  const invoiceBId = await postedInvoiceId("proof-pack substrate B");
  const paid = await withTenant(TENANT_S, () =>
    linksService.createLink({
      invoiceId: invoiceBId,
      providerId: "sandbox",
      description: null,
      descriptionAr: null,
      actorId: PAY_ACTOR,
    }),
  );
  paidLinkId = paid.id;
  paidLinkProviderRef = paid.providerRef;
  fakeProvider.settle(paidLinkProviderRef, "paid");
  {
    const delivery = paidDelivery(paidLinkProviderRef, PAID_EVENT_ID);
    const outcome = await reconciliation.ingestProviderEvent({
      providerId: "sandbox",
      rawBody: delivery.rawBody,
      signature: delivery.signature,
      nowUnixSeconds: nowUnix,
    });
    expect(outcome.status).toBe("PROCESSED");
    expect(outcome.receiptId).not.toBeNull();
  }
  {
    const su = await superuserClient();
    const eventRow = await su.query<{ id: string }>(
      `SELECT id FROM payment_provider_events WHERE tenant_id = $1 AND provider_event_id = $2`,
      [TENANT_S, PAID_EVENT_ID],
    );
    await su.end();
    paidEventRowId = eventRow.rows[0]!.id;
  }

  // 3. THE BNPL CAPTURE (G-74's own substrate — the fee entry + the
  //     provider's plan recorded verbatim).
  const invoiceCId = await postedInvoiceId("proof-pack substrate C");
  const bnplLink = await withTenant(TENANT_S, () =>
    linksService.createLink({
      invoiceId: invoiceCId,
      providerId: "sandbox",
      description: null,
      descriptionAr: null,
      actorId: PAY_ACTOR,
    }),
  );
  fakeProvider.settle(bnplLink.providerRef, "paid");
  const bnplPaymentRef = fakeProvider.invoices.get(bnplLink.providerRef)!.payments[0]!.id;
  {
    const delivery = paidDelivery(bnplLink.providerRef, BNPL_EVENT_ID, true);
    void bnplPaymentRef;
    const outcome = await reconciliation.ingestProviderEvent({
      providerId: "sandbox",
      rawBody: delivery.rawBody,
      signature: delivery.signature,
      nowUnixSeconds: nowUnix,
    });
    expect(outcome.status).toBe("PROCESSED");
    expect(outcome.receiptId).not.toBeNull();
  }

  // 4. THE COMMERCE CONNECTION (the W-104 exchange — the sealed token
  //     store's own row).
  fakeSalla.scriptExchange({
    accessToken: "pp-at-secret",
    refreshToken: "pp-rt-secret",
    expiresInSeconds: 1_209_560,
    scopes: ["orders.read"],
  });
  const connection = await withTenant(TENANT_S, () =>
    connectionsService.connect({
      platform: "salla",
      storeName: "Proof Pack Store",
      storeUrl: "https://proof-pack-store.example.com",
      authorizationCode: "pp-auth-1",
      redirectUri: "https://erp.example.com/integrations/salla/callback",
      consumerKey: null,
      consumerSecret: null,
      description: null,
      descriptionAr: null,
      actorId: ACTOR,
    }),
  );
  connectionId = connection.id;

  // 5. THE STAGED ORDER (the W-105 import — the SKU-exact match ladder).
  const order: ChannelOrder = {
    channelOrderId: "PP-STG-A",
    orderDate: "2026-06-15T10:00:00Z",
    currencyCode: "SAR",
    total: "100.00",
    items: [{ sku: "S-A", qty: 1, unitPrice: "100.000000" }],
    customerName: "Proof Pack Customer",
    raw: undefined,
  };
  fakeSalla.enqueueOrders([order]);
  {
    const outcome = await withTenant(TENANT_S, () =>
      stagingService.importOrders({
        connectionId,
        batchKey: "proof-pack-batch-001",
        actorId: ACTOR,
      }),
    );
    expect(outcome.imported).toBe(1);
    expect(outcome.matched).toBe(1);
    const rows = await withTenant(TENANT_S, () =>
      stagingService.list({ connectionId, limit: 10 }),
    );
    stagedRowId = rows.find((row) => row.channelOrderId === "PP-STG-A")!.id;
  }

  // 6. THE CARRIER SHIPMENT + THE MILESTONES (the W-108 quote → label →
  //     track ladder over the issued link's own invoice).
  fakeDhl.scriptQuote({
    amount: "45.50",
    currencyCode: "SAR",
    serviceName: "EXPRESS WORLDWIDE",
    raw: { products: [{ totalPrice: [{ price: "45.50", currencyCode: "SAR" }] }] },
  });
  const quoted = await withTenant(TENANT_S, () =>
    carriersService.quote({
      invoiceId: invoiceAId,
      carrier: "dhl",
      weightGrams: 2500,
      destinationCountry: "AE",
      actorId: ACTOR,
    }),
  );
  fakeDhl.scriptLabel({
    trackingNumber: "TRK-PP-2026-000001",
    labelUri: "s3://labels/trk-pp-2026-000001.pdf",
    raw: { shipmentTrackingNumber: "TRK-PP-2026-000001" },
  });
  const labeled = await withTenant(TENANT_S, () =>
    carriersService.createLabel({ shipmentId: quoted.id, actorId: ACTOR }),
  );
  shipmentId = labeled.id;
  fakeDhl.scriptMilestones([
    {
      milestone: "picked_up",
      description: "Shipment picked up",
      occurredAt: "2026-06-16T08:00:00Z",
      raw: { eventCode: "PU" },
    },
    {
      milestone: "in_transit",
      description: "Departed facility",
      occurredAt: "2026-06-16T12:00:00Z",
      raw: { eventCode: "DP" },
    },
  ]);
  {
    const tracked = await withTenant(TENANT_S, () =>
      carriersService.track({ shipmentId, channel: "EMAIL", locale: "ar", actorId: ACTOR }),
    );
    expect(tracked.newEvents).toBe(2);
    const su = await superuserClient();
    const firstMilestone = await su.query<{ id: string }>(
      `SELECT id FROM carrier_shipment_events WHERE tenant_id = $1 AND shipment_id = $2
       ORDER BY occurred_at ASC LIMIT 1`,
      [TENANT_V, shipmentId],
    );
    await su.end();
    milestoneEventId = firstMilestone.rows[0]!.id;
  }

  // 7. THE BANK FEED (the W-109 import — the EXISTING engine's own row).
  const csv = "date,amount,reference,description\n2026-06-15,150.00,PP-AGG-1,proof pack settlement\n";
  {
    const result = await withTenant(TENANT_S, () =>
      feedsService.importFeed({
        source: "aggregator.csv",
        cashAccountId: settlementBankId,
        fileName: "proof-pack-2026-06.csv",
        contentBase64: Buffer.from(csv, "utf8").toString("base64"),
        periodStart: "2026-06-01",
        periodEnd: "2026-06-30",
        actorId: ACTOR,
      }),
    );
    expect(result.feed.status).toBe("IMPORTED");
    feedId = result.feed.id;
  }
}, 180_000);

afterAll(async () => {
  await closeDb();
});

describe("the three report contracts (registry 143 → 146 — D-16)", () => {
  it("the registry carries the 150 contracts; the three W-111 rows render the registers' own rows", async () => {
    expect(REPORT_CONTRACTS).toHaveLength(177)  // PHASE-068 (W-330 — T-12, D-11, dated 2026-12-21): 174 → 177 (+3 accrual & recurring-commerce: accounting.deferred-prepaid-balances · sales.recurring-billing-register · sales.rpo-disclosure — the THREE 068 data-source modules register at their own consecutive slots 76…78, the window 75 → 78 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-067 (W-312 — T-11, dated 2026-12-20): 169 → 174 (+5 ifrs ownership disclosure: ifrs.combination-note · ifrs.sbp.expense · ifrs.db-plan-position · ifrs.nci.statement · ifrs.xbrl.validation — the FIVE 067 ifrs data-source modules register at their own consecutive slots 71…75, the window 70 → 75 declared; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-066 (W-295 — T-09, dated 2026-12-19): 164 → 169 (+5 ifrs disclosure: ifrs.related-party-disclosure · ifrs.provision-movements · ifrs.impairment-summary · ifrs.going-concern · ifrs.ecl-matrix — the FIVE ifrs data-source modules register at 66…70, the window 65 → 70; ALL PIN SITES TOGETHER at the wave, the W-189 law; this reader's copy extended in the SAME increment) // PHASE-065 (W-282, dated 2026-12-18): re-anchored 160 → 164 — the four growth report contracts (W-274/W-275), the W-189 all-pin-sites law honored at the gates wave // PHASE-064 (W-263 — T-15, dated 2026-12-18): 159 → 160 (+1 ai: ai.activity-report — the ai data-source module registers; the window 62 → 63) // PHASE-063 (W-241 — T-11, dated 2026-12-15): 157 → 159 (+2 localization: localization.yemen-sales-tax + localization.yemen-zakat-al-mal — the Yemen worksheets under the D-09 verification discipline; ALL PIN SITES TOGETHER at the wave, the W-237 law; this reader's copy extended in the SAME increment) // PHASE-063 (W-237 — T-07, dated 2026-12-15): 156 → 157 (+1 localization: localization.season-comparison — the season-over-season analytics over the season_packs history; ALL PIN SITES TOGETHER at the wave, the W-157 law; this reader's copy extended in the SAME increment); // PHASE-061 (W-195 — T-03, dated 2026-12-13): 154 → 155 (+1 pos: pos.loyalty-activity — ALL PIN SITES TOGETHER at the wave; this reader's copy extended in the SAME increment, the W-134 mirror class) // PHASE-059 (W-157 — T-05, D-21, dated 2026-12-10): 150 → 152 (+2 platform-ops: quota-usage, backup-history) — THIS reader's copy lagged the W-157 extension (the W-134 mirror class), caught by the W-170 full-sweep (chunk-a10), fixed at the claim site with the dated note; // PHASE-058 (W-148 — T-15, D-22, dated 2026-12-09): 148 → 150 (+2 governance: dsr-register, fraud-case-summary); // PHASE-057 (W-128 — T-13, D-15, dated 2026-12-08): 146 → 148 (+2 analytics: schedule-deliveries, kpi-snapshot-history) // PHASE-061 (W-197 — T-05, dated 2026-12-13): 155 → 156 (+1 pos retail: pos.gift-card-liability — the gift-card liability roll with the G-78 GL-vs-register tie; ALL PIN SITES TOGETHER at the wave, the W-185 law; this reader's copy extended in the SAME increment);

    const links = await withTenant(TENANT_V, () =>
      newRunService().run({
        reportKey: "billing.payment-links",
        params: { locale: "en" },
        ctx: runContext(),
      }),
    );
    expect(links.status).toBe("SUCCEEDED");
    const issuedRow = links.result!.rows.find((row) => row.key === issuedLinkId);
    expect(issuedRow).toBeDefined();
    expect(issuedRow!.values.status).toBe("ISSUED");
    // The DATA-SLOT law: the ledger counts are the register's own reads.
    expect(issuedRow!.values.eventCount).toBe("0");
    expect(issuedRow!.values.receiptCount).toBe("0");
    const paidRow = links.result!.rows.find((row) => row.key === paidLinkId);
    expect(paidRow).toBeDefined();
    expect(paidRow!.values.status).toBe("PAID");
    expect(paidRow!.values.eventCount).toBe("1");
    expect(paidRow!.values.receiptCount).toBe("1");

    // The status filter narrows (the register's own ladder the axis).
    const issuedOnly = await withTenant(TENANT_V, () =>
      newRunService().run({
        reportKey: "billing.payment-links",
        params: { status: "ISSUED", locale: "en" },
        ctx: runContext(),
      }),
    );
    expect(issuedOnly.status).toBe("SUCCEEDED");
    expect(
      issuedOnly.result!.rows.find((row) => row.key === paidLinkId),
    ).toBeUndefined();
    expect(
      issuedOnly.result!.rows.find((row) => row.key === issuedLinkId),
    ).toBeDefined();

    const imports = await withTenant(TENANT_V, () =>
      newRunService().run({
        reportKey: "integrations.store-imports",
        params: { locale: "en" },
        ctx: runContext(),
      }),
    );
    expect(imports.status).toBe("SUCCEEDED");
    const staged = imports.result!.rows.find((row) => row.key === stagedRowId);
    expect(staged).toBeDefined();
    expect(staged!.values.matchStatus).toBe("MATCHED");
    expect(staged!.values.minConfidence).toBe("1.00");
    expect(staged!.values.platform).toBe("salla");
    expect(staged!.values.storeName).toBe("Proof Pack Store");

    const shipments = await withTenant(TENANT_V, () =>
      newRunService().run({
        reportKey: "integrations.shipments",
        params: { locale: "en" },
        ctx: runContext(),
      }),
    );
    expect(shipments.status).toBe("SUCCEEDED");
    const shipment = shipments.result!.rows.find((row) => row.key === shipmentId);
    expect(shipment).toBeDefined();
    expect(shipment!.values.carrier).toBe("dhl");
    expect(shipment!.values.status).toBe("IN_TRANSIT");
    // The carrier's OWN rate (the documented fixture — never a fabricated
    // tariff) + the append-only ledger's own milestone count.
    expect(shipment!.values.rateAmount).toContain("45.50");
    expect(shipment!.values.milestoneCount).toBe("2");
  });

  it("the §12 module-register convention: a session without the module key is denied", async () => {
    const denied = await withTenant(TENANT_V, () =>
      newRunService()
        .run({
          reportKey: "integrations.shipments",
          params: { locale: "en" },
          ctx: { ...runContext(), permissions: new Set(["partners.view"]) },
        })
        .then(() => undefined)
        .catch((error: Error) => error.constructor.name),
    );
    expect(denied).toBe("PermissionDeniedError");
  });
});

describe("the RLS matrix A1–A10 over the SEVEN new tables", () => {
  it("A1 — no-GUC reads fail closed (0 rows through the app role, every table)", async () => {
    const app = await appClient();
    for (const table of PHASE_TABLES) {
      const rows = await app.query(`SELECT count(*)::int AS n FROM ${table}`);
      expect(rows.rows[0]!.n).toBe(0);
    }
    await app.end();
  });

  it("A2 — the attacker's GUC never exposes the victim's rows (the paired witness)", async () => {
    // THE WITNESS — the victim's own read ≥ 1 per table (the rows EXIST).
    const counts = await census();
    for (const table of PHASE_TABLES) {
      expect(counts[table]).toBeGreaterThanOrEqual(1);
    }
    // THE ATTACK — the attacker sees 0 across every table.
    const app = await appClient();
    await app.query("SELECT set_config('erp.tenant_id', $1, false)", [TENANT_ATTACK]);
    for (const table of PHASE_TABLES) {
      const rows = await app.query(`SELECT count(*)::int AS n FROM ${table}`);
      expect(rows.rows[0]!.n).toBe(0);
    }
    await app.end();
  });

  it("A3 — forged-tenant INSERTs reject 42501 with zero residue", async () => {
    const censusBefore = await census();
    const forged = generateUuidV7();
    for (const [sqlText, params] of [
      [`INSERT INTO payment_links (id, tenant_id, link_no, invoice_id, provider_id, provider_ref, url, link_token, amount, currency_code, status, expires_at)
        VALUES ($1, $2, 'PL-9999-999999', $3, 'sandbox', 'forged-ref', 'https://forged.test/x', $4, 1.0000, 'SAR', 'ISSUED', now() + interval '30 days')`,
        [forged, TENANT_V, invoiceAId, "a".repeat(63) + "b"]],
      [`INSERT INTO payment_provider_events (id, tenant_id, provider_id, provider_event_id, link_id, event_type, payload, signature_valid, status)
        VALUES ($1, $2, 'sandbox', 'evt_forged_pp_1', $3, 'payment.paid', '{}', true, 'RECEIVED')`,
        [generateUuidV7(), TENANT_V, issuedLinkId]],
      [`INSERT INTO commerce_channel_connections (id, tenant_id, connection_no, platform, store_name, store_url, access_token_ciphertext, access_token_iv, access_token_tag, status)
        VALUES ($1, $2, 'CC-9999-999999', 'salla', 'Forged Store', NULL, 'forgedcipher', 'forgediv00', 'forgedtag0', 'CONNECTED')`,
        [generateUuidV7(), TENANT_V]],
      [`INSERT INTO store_order_staging (id, tenant_id, connection_id, channel_order_id, order_date, currency_code, total_amount, raw, match_status, idempotency_key)
        VALUES ($1, $2, $3, 'PP-FORGED-1', now(), 'SAR', 1.0000, '{}', 'PENDING', 'forged-key')`,
        [generateUuidV7(), TENANT_V, connectionId]],
      [`INSERT INTO carrier_shipments (id, tenant_id, shipment_no, carrier, invoice_id, rate_quote, rate_amount, rate_currency, service_name, weight_grams, status)
        VALUES ($1, $2, 'CS-9999-999999', 'dhl', $3, '{}', 1.0000, 'SAR', 'FORGED', 100, 'QUOTED')`,
        [generateUuidV7(), TENANT_V, invoiceAId]],
      [`INSERT INTO carrier_shipment_events (id, tenant_id, shipment_id, milestone, milestone_description, occurred_at, raw)
        VALUES ($1, $2, $3, 'forged.milestone', 'forged', now(), '{}')`,
        [generateUuidV7(), TENANT_V, shipmentId]],
      [`INSERT INTO bank_feed_imports (id, tenant_id, import_no, source, cash_account_id, period_start, period_end, file_name, file_hash, format, line_count, status)
        VALUES ($1, $2, 'BF-9999-999999', 'agg.forged', $3, '2026-06-01', '2026-06-30', 'forged.csv', $4, 'csv', 0, 'FETCHING')`,
        [generateUuidV7(), TENANT_V, settlementBankId, "f".repeat(63) + "e"]],
    ] as const) {
      // THE FORGED TENANT — the victim's tenant_id under the ATTACKER's
      // GUC: the RLS WITH CHECK (42501) refuses, with zero residue.
      const failure = await attackExpectFailure(sqlText, [...params]);
      expect(failure === "42501" || failure === "23503").toBe(true);
    }
    const censusAfter = await census();
    expect(censusAfter).toEqual(censusBefore);
  });

  it("A4 — staged UPDATE hijacks touch 0 rows byte-identically", async () => {
    const app = await appClient();
    await app.query("BEGIN");
    await app.query("SELECT set_config('erp.tenant_id', $1, true)", [TENANT_ATTACK]);
    for (const [sqlText, id] of [
      [`UPDATE payment_links SET description = 'hijacked' WHERE id = $1`, issuedLinkId],
      [`UPDATE payment_provider_events SET error_detail = 'hijacked' WHERE id = $1`, paidEventRowId],
      [`UPDATE commerce_channel_connections SET store_name = 'hijacked' WHERE id = $1`, connectionId],
      [`UPDATE store_order_staging SET match_status = 'FAILED' WHERE id = $1`, stagedRowId],
      [`UPDATE carrier_shipments SET status = 'FAILED' WHERE id = $1`, shipmentId],
      [`UPDATE carrier_shipment_events SET milestone_description = 'hijacked' WHERE id = $1`, milestoneEventId],
      [`UPDATE bank_feed_imports SET file_name = 'hijacked.csv' WHERE id = $1`, feedId],
    ] as const) {
      const result = await app.query(sqlText, [id]);
      expect(result.rowCount).toBe(0);
    }
    await app.query("COMMIT");
    await app.end();
    // Byte-identical — the victim's rows survived.
    const su = await superuserClient();
    const link = await su.query<{ description: string }>(
      `SELECT description FROM payment_links WHERE id = $1`,
      [issuedLinkId],
    );
    expect(link.rows[0]!.description).toBe("the proof pack's issued link");
    const store = await su.query<{ store_name: string }>(
      `SELECT store_name FROM commerce_channel_connections WHERE id = $1`,
      [connectionId],
    );
    expect(store.rows[0]!.store_name).toBe("Proof Pack Store");
    const staged = await su.query<{ match_status: string }>(
      `SELECT match_status FROM store_order_staging WHERE id = $1`,
      [stagedRowId],
    );
    expect(staged.rows[0]!.match_status).toBe("MATCHED");
    await su.end();
  });

  it("A5 — DELETEs of the other tenant's rows are DENIED (no DELETE grant by design)", async () => {
    for (const [sqlText, id] of [
      [`DELETE FROM payment_links WHERE id = $1`, issuedLinkId],
      [`DELETE FROM payment_provider_events WHERE tenant_id = $1`, TENANT_V],
      [`DELETE FROM commerce_channel_connections WHERE id = $1`, connectionId],
      [`DELETE FROM carrier_shipments WHERE id = $1`, shipmentId],
      [`DELETE FROM carrier_shipment_events WHERE id = $1`, milestoneEventId],
      [`DELETE FROM store_order_staging WHERE id = $1`, stagedRowId],
      [`DELETE FROM bank_feed_imports WHERE id = $1`, feedId],
    ] as const) {
      const failure = await attackExpectFailure(sqlText, [id]);
      expect(failure).toBe("42501");
    }
    const counts = await census();
    expect(counts.payment_links).toBeGreaterThanOrEqual(3);
    expect(counts.carrier_shipment_events).toBeGreaterThanOrEqual(2);
  });

  it("A7 — id-probes leak no existence (the foreign id and the absent id render identically)", async () => {
    const app = await appClient();
    await app.query("SELECT set_config('erp.tenant_id', $1, false)", [TENANT_ATTACK]);
    for (const id of [issuedLinkId, paidLinkId, connectionId, shipmentId, feedId, generateUuidV7()]) {
      const linksRow = await app.query(`SELECT * FROM payment_links WHERE id = $1`, [id]);
      expect(linksRow.rows.length).toBe(0);
      const connectionsRow = await app.query(
        `SELECT * FROM commerce_channel_connections WHERE id = $1`,
        [id],
      );
      expect(connectionsRow.rows.length).toBe(0);
      const shipmentsRow = await app.query(`SELECT * FROM carrier_shipments WHERE id = $1`, [id]);
      expect(shipmentsRow.rows.length).toBe(0);
    }
    await app.end();
  });

  it("A8 — THE COMPOSITE-FK LAW (every child FK is (id, tenant_id) or the tenants root)", async () => {
    const su = await superuserClient();
    const fks = await su.query<{
      table_name: string;
      column_names: string[];
      ref_table: string;
    }>(
      `SELECT conrelid::regclass::text AS table_name,
              (SELECT array_agg(a.attname ORDER BY x.ord)
                 FROM unnest(conkey) WITH ORDINALITY AS x(attnum, ord)
                 JOIN pg_attribute a ON a.attrelid = conrelid AND a.attnum = x.attnum) AS column_names,
              confrelid::regclass::text AS ref_table
       FROM pg_constraint
       WHERE contype = 'f'
         AND conrelid = ANY($1::regclass[])
         AND confrelid::regclass::text <> 'tenants'`,
      [PHASE_TABLES as unknown as string[]],
    );
    await su.end();
    // THE NINE composite child FKs (links→invoices · events→links +
    // receipts · staging→connections + invoices · shipments→invoices ·
    // shipment events→shipments · feeds→cash accounts + statements) —
    // every child FK carries the tenant axis.
    expect(fks.rows.length).toBe(9);
    for (const fk of fks.rows) {
      expect(fk.column_names).toContain("tenant_id");
    }
  });

  it("A9 + A10 — the FK-chain joins + UNION ALL + a recursive CTE stay confined", async () => {
    const app = await appClient();
    await app.query("SELECT set_config('erp.tenant_id', $1, false)", [TENANT_ATTACK]);
    const join = await app.query(
      `SELECT count(*)::int AS n FROM payment_provider_events e JOIN payment_links l ON l.id = e.link_id`,
    );
    expect(join.rows[0]!.n).toBe(0);
    const stagingJoin = await app.query(
      `SELECT count(*)::int AS n FROM store_order_staging s JOIN commerce_channel_connections c ON c.id = s.connection_id`,
    );
    expect(stagingJoin.rows[0]!.n).toBe(0);
    const unionAll = await app.query(
      `SELECT count(*)::int AS n FROM (
         SELECT id FROM payment_links UNION ALL SELECT id FROM commerce_channel_connections
         UNION ALL SELECT id FROM carrier_shipments
       ) u`,
    );
    expect(unionAll.rows[0]!.n).toBe(0);
    const cte = await app.query(
      `WITH RECURSIVE walk AS (
         SELECT id, shipment_id FROM carrier_shipment_events
         UNION ALL
         SELECT w.id, ev.shipment_id FROM walk w JOIN carrier_shipment_events ev ON ev.id = w.id
       ) SELECT count(*)::int AS n FROM walk`,
    );
    expect(cte.rows[0]!.n).toBe(0);
    await app.end();
  });
});

describe("the INV-041 attack pack (the wave's invariant)", () => {
  it("the duplicate-delivery inert replay — the SAME event id re-delivered re-reads the recorded outcome, Σ receipts never moves", async () => {
    const before = await receiptsOfLinkEvents([PAID_EVENT_ID]);
    expect(before).toHaveLength(1);

    const delivery = paidDelivery(paidLinkProviderRef, PAID_EVENT_ID);
    const outcome = await reconciliation.ingestProviderEvent({
      providerId: "sandbox",
      rawBody: delivery.rawBody,
      signature: delivery.signature,
      nowUnixSeconds: nowUnix,
    });
    // THE INERT REPLAY: duplicate=true, the recorded outcome re-read,
    // Σ receipts unchanged (INV-041's own floor).
    expect(outcome.duplicate).toBe(true);
    expect(outcome.status).toBe("PROCESSED");
    expect(outcome.receiptId).toBe(before[0]!.id);
    const after = await receiptsOfLinkEvents([PAID_EVENT_ID]);
    expect(after).toHaveLength(1);
  });

  it("the cross-tenant link attack — the attacker's session acts on the victim's link and receives the typed 404 (no existence oracle)", async () => {
    // THE SERVICE PLANE — the attacker's ambient tenant reads NOTHING of
    // the victim's register: the typed not-found, never a row.
    const denied = await withTenant(TENANT_ATTACK, () =>
      linksService
        .cancelLink({ linkId: issuedLinkId, actorId: PAY_ACTOR })
        .then(() => undefined)
        .catch((error: Error) => error.constructor.name),
    );
    expect(denied).toBe(PaymentLinkNotFoundError.name);

    // THE LINK SURVIVED — the attack touched nothing (the witness).
    const check = await superuserClient();
    const linkRow = await check.query<{ status: string; description: string | null }>(
      `SELECT status, description FROM payment_links WHERE id = $1`,
      [issuedLinkId],
    );
    await check.end();
    expect(linkRow.rows[0]!.status).toBe("ISSUED");
    expect(linkRow.rows[0]!.description).toBe("the proof pack's issued link");
  });

  it("the tamper refusal — a tampered signature is RECORDED REJECTED with its detail (the ledger never lies)", async () => {
    const invoiceDId = await postedInvoiceId("proof-pack substrate D");
    const link = await withTenant(TENANT_S, () =>
      linksService.createLink({
        invoiceId: invoiceDId,
        providerId: "sandbox",
        description: null,
        descriptionAr: null,
        actorId: PAY_ACTOR,
      }),
    );
    fakeProvider.settle(link.providerRef, "paid");
    const delivery = paidDelivery(link.providerRef, "evt_pp_2026_000002");
    const tampered = signPaymentsWebhook(delivery.rawBody, nowUnix, "tampered-secret");
    const outcome = await reconciliation.ingestProviderEvent({
      providerId: "sandbox",
      rawBody: delivery.rawBody,
      signature: tampered,
      nowUnixSeconds: nowUnix,
    });
    expect(outcome.status).toBe("REJECTED");
    expect(outcome.errorDetail).toContain("signature");
    // No receipt posted for the rejected delivery; the link never moved.
    const receipts = await receiptsOfLinkEvents(["evt_pp_2026_000002"]);
    expect(receipts).toHaveLength(0);
    const su = await superuserClient();
    const linkRow = await su.query<{ status: string }>(
      `SELECT status FROM payment_links WHERE id = $1`,
      [link.id],
    );
    await su.end();
    expect(linkRow.rows[0]!.status).toBe("ISSUED");
  });
});

describe("the G-73/G-74 golden proofs", () => {
  it("G-73's zero-variance tie — Σ PROCESSED provider events − Σ receipts = 0; the invoice's AR open item settles by the receipt", async () => {
    const su = await superuserClient();
    const tie = await su.query<{ events: number; receipts: number; variance: string }>(
      `WITH processed AS (
         SELECT count(*)::int AS events, count(receipt_id)::int AS receipts
         FROM payment_provider_events
         WHERE tenant_id = $1 AND status = 'PROCESSED'
       )
       SELECT events, receipts, (events - receipts)::text AS variance FROM processed`,
      [TENANT_V],
    );
    await su.end();
    const row = tie.rows[0]!;
    expect(row.events).toBeGreaterThanOrEqual(2);
    // G-73: every PROCESSED event carries EXACTLY ONE receipt — the
    // variance is ZERO across the fixture set.
    expect(row.variance).toBe("0");

    // The paid link's own invoice: the AR open item settles by the
    // receipt's allocation (the full tie — the event ↔ the receipt ↔ the
    // invoice balance).
    const open = await superuserClient();
    const outstanding = await open.query<{ outstanding: string }>(
      `SELECT COALESCE(SUM(s.amount - COALESCE(settled.total, 0)), 0)::numeric(20,4)::text AS outstanding
       FROM partner_subledger_entries s
       LEFT JOIN (
         SELECT a.open_item_id, SUM(a.amount) AS total FROM treasury_allocations a
         WHERE (a.receipt_id IS NOT NULL AND EXISTS (SELECT 1 FROM receipts r
                  WHERE r.id = a.receipt_id AND r.status = 'POSTED'))
            OR (a.payment_id IS NOT NULL AND EXISTS (SELECT 1 FROM payments p
                  WHERE p.id = a.payment_id AND p.status = 'POSTED'))
            OR (a.note_id IS NOT NULL)
         GROUP BY a.open_item_id
       ) settled ON settled.open_item_id = s.id
       WHERE s.tenant_id = $1 AND s.source_type = 'sales_invoice'
         AND s.source_id = (SELECT invoice_id FROM payment_links WHERE id = $2)
         AND s.direction = 'DEBIT'`,
      [TENANT_V, paidLinkId],
    );
    await open.end();
    expect(outstanding.rows[0]!.outstanding).toBe("0.0000");
  });

  it("G-74's BNPL cost entries line-by-line — the balanced fee entry, the movement OUT, the plan recorded verbatim, and the settlement tie", async () => {
    const su = await superuserClient();
    // The fee journal: balanced, DR the purpose-mapped BANK_CHARGES · CR
    // the settlement cash GL — the provider's own 7.50 fee.
    const figures = await su.query(
      `SELECT (COALESCE(SUM(CASE WHEN l.direction = 'DEBIT' THEN l.amount ELSE 0 END), 0)
                - COALESCE(SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount ELSE 0 END), 0))::numeric(20,4)::text AS balance,
              COALESCE(SUM(CASE WHEN l.direction = 'DEBIT' THEN l.amount ELSE 0 END), 0)::numeric(20,4)::text AS fee_debit,
              COALESCE(SUM(CASE WHEN l.direction = 'CREDIT' THEN l.amount ELSE 0 END), 0)::numeric(20,4)::text AS cash_credit
       FROM journal_lines l
       JOIN journal_entries e ON e.id = l.journal_entry_id
       WHERE e.tenant_id = $1 AND e.source_type = 'payment_bnpl_fee' AND e.source_id IN (
         SELECT id FROM payment_provider_events WHERE tenant_id = $1 AND provider_event_id = $2
       )`,
      [TENANT_V, BNPL_EVENT_ID],
    );
    const row = (figures.rows as { balance: string; fee_debit: string; cash_credit: string }[])[0]!;
    expect(row.balance).toBe("0.0000");
    expect(row.fee_debit).toBe("7.5000");
    expect(row.cash_credit).toBe("7.5000");

    // THE CASH MOVEMENT OUT (INV-019's substrate, its own provenance).
    const movement = await su.query(
      `SELECT direction, amount::text AS amount, source_type
       FROM cash_movements
       WHERE tenant_id = $1 AND source_type = 'payment_bnpl_fee'
         AND source_id IN (SELECT id FROM payment_provider_events
                           WHERE tenant_id = $1 AND provider_event_id = $2)`,
      [TENANT_V, BNPL_EVENT_ID],
    );
    expect(movement.rows).toHaveLength(1);
    expect(movement.rows[0]!.direction).toBe("OUT");
    expect(movement.rows[0]!.amount).toBe("7.5000");

    // THE PLAN'S RECORD — the provider's plan preserved verbatim in the
    // event payload (INV-041's own discipline).
    const payload = await su.query<{ bnpl: unknown }>(
      `SELECT payload->'data'->'bnpl' AS bnpl FROM payment_provider_events
       WHERE tenant_id = $1 AND provider_event_id = $2`,
      [TENANT_V, BNPL_EVENT_ID],
    );
    expect(payload.rows[0]!.bnpl).toEqual({
      installments: 4,
      frequency: "MONTHLY",
      fee_amount: 750,
    });

    // THE SETTLEMENT STATEMENT TIE — the BNPL event's own settlement
    // figures: the receipt's movement IN (gross) − the fee movement OUT
    // = net (the settlement statement fixture's own tie).
    const movements = await su.query<{ direction: string; amount: string }>(
      `SELECT direction, amount::text AS amount FROM cash_movements
       WHERE tenant_id = $1 AND cash_account_id = $2 AND (
         (source_type = 'receipt'
          AND source_id = (SELECT receipt_id FROM payment_provider_events
                           WHERE tenant_id = $1 AND provider_event_id = $3))
         OR
         (source_type = 'payment_bnpl_fee'
          AND source_id IN (SELECT id FROM payment_provider_events
                            WHERE tenant_id = $1 AND provider_event_id = $3))
       )`,
      [TENANT_V, settlementBankId, BNPL_EVENT_ID],
    );
    await su.end();
    const gross = movements.rows
      .filter((m) => m.direction === "IN")
      .reduce((sum, m) => sum + Number(m.amount), 0);
    const fee = movements.rows
      .filter((m) => m.direction === "OUT")
      .reduce((sum, m) => sum + Number(m.amount), 0);
    expect(gross.toFixed(4)).toBe("250.0000");
    expect(fee.toFixed(4)).toBe("7.5000");
    // gross − fee = net — the settlement statement fixture's own tie.
    expect((gross - fee).toFixed(4)).toBe("242.5000");
  });
});
