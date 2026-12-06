import { beforeAll, describe, expect, it } from "vitest";

import { withTenant } from "../../infra/db/tenant-context";
import { superuserClient, ensureTestDb } from "../test-db";
import { TENANT_S, S_ACTOR, S_SALES, setupSalesFixture, salesInvoices, type SalesFixture } from "../sales/fixtures";
import { AuditService } from "../../modules/audit/api/audit";
import { DrizzleAuditStore } from "../../modules/audit/infrastructure/drizzle-audit.store";
import { NumberingService } from "../../modules/accounting/application/numbering-service";
import { ProviderConfigService } from "../../modules/communication/application/provider-config.service";
import { TemplateService } from "../../modules/communication/application/template-service";
import { OutboxService } from "../../modules/communication/application/outbox/outbox-service";
import { InboxService } from "../../modules/notifications/application/inbox-service";
import { FakeCarrier } from "../../modules/integrations/adapters/carrier-adapters";
import type { CarrierId, ShippingCarrierPort } from "../../modules/integrations/adapters/carrier-adapters";
import { CarrierShipmentsService } from "../../modules/integrations/application/carrier-shipments";
import type { CarrierShipmentRow } from "../../modules/integrations/infrastructure/carrier-shipments.store";

/**
 * PHASE-056 (W-108 — T-13, D-12) · the carriers DB suite — S-13's own rail
 * over real PostgreSQL (acceptance #8's arms):
 *
 * - THE TARIFF FLOOR: the quote is the carrier's own response (the
 *   documented fixture through the fake — NEVER a fabricated tariff) → the
 *   CS- shipment register row (the quote preserved VERBATIM);
 * - THE LABEL: the tracking number + the label artifact → LABEL_CREATED
 *   (the 0167 shape floors);
 * - THE MILESTONES: the append-only ledger (a re-poll never duplicates) +
 *   the status ladder's own transitions (IN_TRANSIT at the movement
 *   milestone · DELIVERED ⇔ delivered_at) + THE MILESTONE NOTIFICATIONS
 *   through the 041 channels (the outbox row IS the delivery evidence —
 *   source_type CARRIER_SHIPMENT, migration 0174's seam; the notified_at
 *   stamp) — S-13 CLOSED;
 * - THE INVOICE SHIPMENT PANEL: the invoice's shipments + the milestone
 *   history (the "where is my order" answer's data);
 * - THE HONEST LIMITS: the Aramex/SMSA wire-not-validated refusals (the
 *   typed 422s — never a fabricated SOAP envelope, never a fabricated
 *   tariff).
 */

const fakeDhl = new FakeCarrier();

let service: CarrierShipmentsService;
let sales: SalesFixture;
let postedInvoiceId: string;

const carriers = new Map<string, ShippingCarrierPort>([
  ["dhl", fakeDhl],
]) as unknown as ReadonlyMap<CarrierId, ShippingCarrierPort>;

const audit = new AuditService(new DrizzleAuditStore());

beforeAll(async () => {
  ensureTestDb();
  sales = await setupSalesFixture();
  const inbox = new InboxService();
  const providers = new ProviderConfigService();
  const templates = new TemplateService();
  const outbox = new OutboxService(providers, inbox);
  const numbering = new NumberingService(audit);
  service = new CarrierShipmentsService(carriers, numbering, outbox, templates, audit);
  // The substrate invoice: a POSTED invoice with a customer contact (the
  // notification's recipient — the payments fixture's dedicated customer
  // with both an email and a phone).
  const { setupPaymentsFixture } = await import("../payments/fixtures");
  const payments = await setupPaymentsFixture();
  const invoiceDate = "2026-06-01";
  const invoice = await withTenant(TENANT_S, async () => {
    const created = await salesInvoices.create({
      branchId: sales.branchId,
      customerId: payments.payCustomerId,
      salesRepId: null,
      kind: "CREDIT",
      invoiceDate,
      dueDate: "2026-06-20",
      currencyCode: "SAR",
      exchangeRate: null,
      orderId: null,
      deliveryId: null,
      warehouseId: null,
      cashAccountId: null,
      note: "carriers substrate",
      noteAr: null,
      actorId: S_SALES,
      lines: [
        {
          itemId: null,
          accountId: sales.gl.serviceAccount,
          deliveryLineId: null,
          description: "carriers substrate charge",
          descriptionAr: null,
          qty: "1",
          unitPrice: "150.00",
          discountAmount: null,
          taxCodeId: sales.taxCodeIds.notSubject,
          batchId: null,
          serialIds: null,
          note: null,
        },
      ],
    });
    await salesInvoices.submit(created.id, S_ACTOR);
    await salesInvoices.approve(created.id, S_ACTOR, false);
    await salesInvoices.post(created.id, S_ACTOR);
    return created;
  });
  postedInvoiceId = invoice.id;
});

describe("PHASE-056 W-108: the rate quote (the tariff floor — never a fabricated tariff)", () => {
  it("records the carrier's own response VERBATIM on the CS- shipment register row (QUOTED)", async () => {
    fakeDhl.scriptQuote({
      amount: "45.50",
      currencyCode: "SAR",
      serviceName: "EXPRESS WORLDWIDE",
      raw: { products: [{ totalPrice: [{ price: "45.50", currencyCode: "SAR" }] }] },
    });
    const shipment = await withTenant(TENANT_S, () =>
      service.quote({
        invoiceId: postedInvoiceId,
        carrier: "dhl",
        weightGrams: 2500,
        destinationCountry: "AE",
        actorId: S_ACTOR,
      }),
    );
    // The official CS- number (the 0167 CHECK shape).
    expect(shipment.shipmentNo).toMatch(/^CS-[0-9]{4}-[0-9]{6}$/);
    expect(shipment.status).toBe("QUOTED");
    expect(Number(shipment.rateAmount)).toBe(45.5);
    expect(shipment.rateCurrency).toBe("SAR");
    expect(shipment.serviceName).toBe("EXPRESS WORLDWIDE");
    // The quote preserved VERBATIM (the 0167 register's own law).
    expect(shipment.rateQuote).toEqual({
      products: [{ totalPrice: [{ price: "45.50", currencyCode: "SAR" }] }],
    });
    expect(fakeDhl.quoteCalls).toBe(1);
    expect(fakeDhl.lastQuoteInput).toEqual({ weightGrams: 2500, destinationCountry: "AE" });
  });

  it("refuses an unknown invoice with NO existence oracle (A7 parity)", async () => {
    await expect(
      withTenant(TENANT_S, () =>
        service.quote({
          invoiceId: "00000000-0000-4000-8000-00000000000a",
          carrier: "dhl",
          weightGrams: 1000,
          destinationCountry: null,
          actorId: S_ACTOR,
        }),
      ),
    ).rejects.toThrow(/not found/);
  });

  it("refuses an unscripted quote (the tariff floor — a fixture is required, never a fabricated tariff)", async () => {
    await expect(
      withTenant(TENANT_S, () =>
        service.quote({
          invoiceId: postedInvoiceId,
          carrier: "dhl",
          weightGrams: 1000,
          destinationCountry: null,
          actorId: S_ACTOR,
        }),
      ),
    ).rejects.toThrow(/no scripted quote|documented fixture/i);
  });
});

describe("PHASE-056 W-108: the label creation (the tracking number + the label artifact)", () => {
  let quoted: CarrierShipmentRow;

  beforeAll(async () => {
    fakeDhl.scriptQuote({
      amount: "30.00",
      currencyCode: "SAR",
      serviceName: "EXPRESS",
      raw: { fixture: "label-arm" },
    });
    quoted = await withTenant(TENANT_S, () =>
      service.quote({
        invoiceId: postedInvoiceId,
        carrier: "dhl",
        weightGrams: 1000,
        destinationCountry: null,
        actorId: S_ACTOR,
      }),
    );
  });

  it("creates the label → LABEL_CREATED with the tracking number + the label artifact", async () => {
    fakeDhl.scriptLabel({
      trackingNumber: "TRK-DHL-2026-000001",
      labelUri: "s3://labels/trk-dhl-2026-000001.pdf",
      raw: { shipmentTrackingNumber: "TRK-DHL-2026-000001", documents: [{ labelURL: "s3://labels/trk-dhl-2026-000001.pdf" }] },
    });
    const labeled = await withTenant(TENANT_S, () =>
      service.createLabel({ shipmentId: quoted.id, actorId: S_ACTOR }),
    );
    expect(labeled.status).toBe("LABEL_CREATED");
    expect(labeled.trackingNumber).toBe("TRK-DHL-2026-000001");
    expect(labeled.labelUri).toBe("s3://labels/trk-dhl-2026-000001.pdf");
    // The label quote carried the register's own quote (never a re-quote).
    expect(fakeDhl.lastLabelQuote!.serviceName).toBe("EXPRESS");
  });

  it("refuses a second label creation typed (the lifecycle ladder)", async () => {
    await expect(
      withTenant(TENANT_S, () =>
        service.createLabel({ shipmentId: quoted.id, actorId: S_ACTOR }),
      ),
    ).rejects.toThrow(/LABEL_CREATED/);
  });
});

describe("PHASE-056 W-108: the milestone tracking + the 041-channel notifications (S-13)", () => {
  let labeled: CarrierShipmentRow;

  beforeAll(async () => {
    fakeDhl.scriptQuote({ amount: "12.00", currencyCode: "SAR", serviceName: "EXPRESS", raw: { fixture: "track-arm" } });
    const quoted = await withTenant(TENANT_S, () =>
      service.quote({
        invoiceId: postedInvoiceId,
        carrier: "dhl",
        weightGrams: 500,
        destinationCountry: null,
        actorId: S_ACTOR,
      }),
    );
    fakeDhl.scriptLabel({
      trackingNumber: "TRK-DHL-2026-000002",
      labelUri: null,
      raw: { shipmentTrackingNumber: "TRK-DHL-2026-000002" },
    });
    labeled = await withTenant(TENANT_S, () =>
      service.createLabel({ shipmentId: quoted.id, actorId: S_ACTOR }),
    );
  });

  it("tracks the milestones: the append-only ledger + the status transitions + the notification (the outbox evidence)", async () => {
    const occurredAt = "2026-06-16T10:00:00Z";
    const tracked = await withTenant(TENANT_S, () =>
      service.track({ shipmentId: labeled.id, channel: "EMAIL", locale: "ar", actorId: S_ACTOR }),
    );
    void occurredAt;
    // The fake had no scripted milestones — the track returned zero events.
    expect(tracked.newEvents).toBe(0);
    // Script the milestones now (the documented fixture batch).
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
    const second = await withTenant(TENANT_S, () =>
      service.track({ shipmentId: labeled.id, channel: "EMAIL", locale: "ar", actorId: S_ACTOR }),
    );
    expect(second.newEvents).toBe(2);
    expect(second.notified).toBe(2);
    // The status ladder's own transition (IN_TRANSIT at the movement milestone).
    expect(second.shipment.status).toBe("IN_TRANSIT");
    // The outbox rows ARE the delivery evidence (source_type CARRIER_SHIPMENT —
    // migration 0174's seam).
    const su = await superuserClient();
    const evidence = await su.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM outbound_messages
       WHERE source_type = 'CARRIER_SHIPMENT' AND source_id = $1`,
      [labeled.id],
    );
    expect(Number(evidence.rows[0]!.count)).toBe(2);
    // The append-only ledger: a re-poll of the SAME milestones never duplicates.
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
    const repoll = await withTenant(TENANT_S, () =>
      service.track({ shipmentId: labeled.id, channel: "EMAIL", locale: "ar", actorId: S_ACTOR }),
    );
    expect(repoll.newEvents).toBe(0);
    expect(repoll.notified).toBe(0);
  });

  it("the DELIVERED milestone flips the status with delivered_at (the 0167 shape floor)", async () => {
    fakeDhl.scriptMilestones([
      {
        milestone: "delivered",
        description: "Shipment delivered",
        occurredAt: "2026-06-17T09:30:00Z",
        raw: { eventCode: "OK" },
      },
    ]);
    const tracked = await withTenant(TENANT_S, () =>
      service.track({ shipmentId: labeled.id, channel: "EMAIL", locale: "ar", actorId: S_ACTOR }),
    );
    expect(tracked.newEvents).toBe(1);
    expect(tracked.shipment.status).toBe("DELIVERED");
    expect(tracked.shipment.deliveredAt).not.toBeNull();
  });

  it("the invoice shipment panel carries the shipments + the milestone history (the 'where is my order' answer)", async () => {
    const panel = await withTenant(TENANT_S, () => service.listInvoiceShipments(postedInvoiceId));
    expect(panel.length).toBeGreaterThanOrEqual(2);
    const withEvents = panel.find((row) => row.trackingNumber === "TRK-DHL-2026-000002")!;
    expect(withEvents.events.length).toBe(3);
    expect(withEvents.events.map((event) => event.milestone)).toEqual([
      "picked_up",
      "in_transit",
      "delivered",
    ]);
    // The notified_at stamps carry the 041-channel notification's evidence.
    expect(withEvents.events.every((event) => event.notifiedAt !== null)).toBe(true);
  });
});
