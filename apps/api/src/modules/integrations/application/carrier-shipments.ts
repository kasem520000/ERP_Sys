/**
 * PHASE-056 (W-108 — T-13, D-12, dated 2026-12-06): THE CARRIER SHIPMENTS
 * SERVICE — S-13's own rail:
 *
 * - QUOTE — the invoice's rate quote through the carrier adapter (the
 *   tariff floor: the quote is the carrier API's response or a documented
 *   fixture — NEVER a fabricated tariff) → the CS- shipment register row
 *   (the quote preserved VERBATIM + the extracted amount/currency/service);
 * - CREATE LABEL — the label through the adapter (the tracking number +
 *   the label artifact) → the LABEL_CREATED transition;
 * - TRACK — the carrier's milestone events polled → the APPEND-ONLY
 *   milestone ledger + the status ladder's own transitions (IN_TRANSIT at
 *   the first movement milestone · DELIVERED ⇔ delivered_at · FAILED) +
 *   THE MILESTONE NOTIFICATIONS through the 041 channels (the outbox —
 *   the notified_at stamp IS the delivery evidence; the recipient-missing
 *   typed refusal — never a fabricated send);
 * - THE INVOICE SHIPMENT PANEL — the invoice's shipments + the milestone
 *   history (the "where is my order" answer attached to the invoice).
 */
import { NumberingService } from "../../accounting/application/numbering-service";
import { AuditService } from "../../audit/api/audit";
import {
  OutboxService,
} from "../../communication/application/outbox/outbox-service";
import { TemplateService } from "../../communication/application/template-service";
import type { RenderedTemplate } from "../../communication/application/template-service";
import { sql } from "drizzle-orm";
import { requireTenantContext } from "../../../infra/db/tenant-context";
import * as store from "../infrastructure/carrier-shipments.store";
import type { CarrierShipmentRow } from "../infrastructure/carrier-shipments.store";
import type {
  CarrierId,
  ShippingCarrierPort,
} from "../adapters/carrier-adapters";
import { isCarrierId } from "../adapters/carrier-adapters";
import {
  CarrierInvalidError,
  CarrierInvoiceNotFoundError,
  CarrierNotificationRecipientMissingError,
  CarrierShipmentLifecycleConflictError,
  CarrierShipmentNotFoundError,
} from "../domain/carrier-errors";

/** The shipment number's own format (the CS- shape's 0167 CHECK). */
export const CARRIER_SHIPMENT_NUMBER_FORMAT = "CS-{YYYY}-{SEQ:6}";

const SHIPMENT_MILESTONE_TEMPLATE_KEY = "shipments.milestone";

/** The milestone dedup key (the milestone code + the epoch-ms occurred-at). */
function milestoneKey(milestone: string, occurredAt: string): string {
  const epoch = Date.parse(occurredAt);
  return `${milestone}@${Number.isNaN(epoch) ? occurredAt : epoch}`;
}

function tenantTx() {
  return requireTenantContext().tx!;
}

export class CarrierShipmentsService {
  constructor(
    private readonly carriers: ReadonlyMap<CarrierId, ShippingCarrierPort>,
    private readonly numbering: NumberingService,
    private readonly outbox: OutboxService,
    private readonly templates: TemplateService,
    private readonly audit: AuditService,
  ) {}

  /**
   * QUOTE — the invoice's rate quote through the carrier adapter → the
   * CS- shipment register row (QUOTED). The tariff floor: the quote is the
   * carrier's own response — never a fabricated tariff.
   */
  async quote(input: {
    readonly invoiceId: string;
    readonly carrier: string;
    readonly weightGrams: number;
    readonly destinationCountry: string | null;
    readonly description?: string | null;
    readonly descriptionAr?: string | null;
    readonly actorId: string | null;
  }): Promise<CarrierShipmentRow> {
    if (!isCarrierId(input.carrier)) {
      throw new CarrierInvalidError(input.carrier);
    }
    const adapter = this.requireAdapter(input.carrier);
    const invoice = await this.requireInvoice(input.invoiceId);
    const quote = await adapter.quote({
      weightGrams: input.weightGrams,
      destinationCountry: input.destinationCountry,
      currencyCode: invoice.currencyCode,
    });
    const year = new Date().getUTCFullYear().toString();
    const acquired = await this.numbering.reserve({
      docType: "carrier_shipment",
      branchId: null,
      periodKey: null,
      format: CARRIER_SHIPMENT_NUMBER_FORMAT,
      prefix: "CS",
      year,
    });
    const shipment = await store.insertShipment({
      shipmentNo: acquired.number,
      carrier: input.carrier,
      invoiceId: input.invoiceId,
      rateQuote: quote.raw,
      rateAmount: quote.amount,
      rateCurrency: quote.currencyCode,
      serviceName: quote.serviceName,
      weightGrams: input.weightGrams,
      destinationCountry: input.destinationCountry,
      description: input.description ?? null,
      descriptionAr: input.descriptionAr ?? null,
      createdBy: input.actorId,
    });
    await this.audit.record({
      action: "integrations.carrier_quote_recorded",
      entityType: "carrier_shipments",
      entityId: shipment.id,
      actorId: input.actorId ?? undefined,
      after: {
        shipmentNo: shipment.shipmentNo,
        carrier: shipment.carrier,
        invoiceId: shipment.invoiceId,
        rateAmount: shipment.rateAmount,
        rateCurrency: shipment.rateCurrency,
        serviceName: shipment.serviceName,
      },
    });
    return shipment;
  }

  /**
   * CREATE LABEL — the label through the adapter (the tracking number +
   * the label artifact) → the LABEL_CREATED transition.
   */
  async createLabel(input: {
    readonly shipmentId: string;
    readonly actorId: string | null;
  }): Promise<CarrierShipmentRow> {
    const shipment = await this.requireShipment(input.shipmentId);
    if (shipment.status !== "QUOTED") {
      throw new CarrierShipmentLifecycleConflictError(
        shipment.shipmentNo,
        shipment.status,
        "the label creation",
      );
    }
    const adapter = this.requireAdapter(shipment.carrier);
    const invoice = await this.requireInvoice(shipment.invoiceId);
    const label = await adapter.createLabel({
      quote: {
        amount: shipment.rateAmount,
        currencyCode: shipment.rateCurrency,
        serviceName: shipment.serviceName,
        raw: shipment.rateQuote,
      },
      weightGrams: shipment.weightGrams,
      destinationCountry: shipment.destinationCountry,
      reference: shipment.shipmentNo,
    });
    await store.markLabelCreated({
      shipmentId: shipment.id,
      trackingNumber: label.trackingNumber,
      labelUri: label.labelUri,
    });
    await this.audit.record({
      action: "integrations.carrier_label_created",
      entityType: "carrier_shipments",
      entityId: shipment.id,
      actorId: input.actorId ?? undefined,
      after: {
        shipmentNo: shipment.shipmentNo,
        trackingNumber: label.trackingNumber,
        labelUri: label.labelUri,
        invoiceNo: invoice.invoiceNo,
      },
    });
    return this.requireShipment(shipment.id);
  }

  /**
   * TRACK — the carrier's milestone events polled → the append-only
   * ledger + the status transitions + THE MILESTONE NOTIFICATIONS through
   * the 041 channels (the notified_at stamp IS the delivery evidence).
   */
  async track(input: {
    readonly shipmentId: string;
    readonly channel?: "EMAIL" | "WHATSAPP" | "SMS";
    readonly locale?: "ar" | "en";
    readonly actorId: string | null;
  }): Promise<{
    readonly shipment: CarrierShipmentRow;
    readonly newEvents: number;
    readonly notified: number;
  }> {
    const shipment = await this.requireShipment(input.shipmentId);
    if (
      shipment.status !== "LABEL_CREATED" &&
      shipment.status !== "IN_TRANSIT" &&
      shipment.status !== "DELIVERED" &&
      shipment.status !== "FAILED"
    ) {
      throw new CarrierShipmentLifecycleConflictError(
        shipment.shipmentNo,
        shipment.status,
        "the milestone tracking",
      );
    }
    const adapter = this.requireAdapter(shipment.carrier);
    if (shipment.trackingNumber === null) {
      throw new CarrierShipmentLifecycleConflictError(
        shipment.shipmentNo,
        shipment.status,
        "the milestone tracking (no tracking number)",
      );
    }
    const milestones = await adapter.trackShipment({
      trackingNumber: shipment.trackingNumber,
    });
    // The append-only ledger: only NEW milestone codes append (the
    // milestone + the occurred-at as the dedup axis — a re-poll never
    // duplicates the ledger; the timestamps normalize to epoch ms — the PG
    // rendering never equals the carrier's wire format).
    const existing = await store.listShipmentEvents(shipment.id);
    const existingKeys = new Set(existing.map((event) => milestoneKey(event.milestone, event.occurredAt)));
    let newEvents = 0;
    let notified = 0;
    const channel = input.channel ?? "EMAIL";
    const locale = input.locale ?? "ar";
    for (const milestone of milestones) {
      if (existingKeys.has(milestoneKey(milestone.milestone, milestone.occurredAt))) {
        continue;
      }
      const eventId = await store.insertShipmentEvent({
        shipmentId: shipment.id,
        milestone: milestone.milestone,
        description: milestone.description,
        occurredAt: milestone.occurredAt,
        raw: milestone.raw,
      });
      newEvents += 1;
      // The status ladder's own transitions at the milestone's seam.
      if (shipment.status === "LABEL_CREATED" && milestone.milestone !== "label_created") {
        await store.updateShipmentStatus({
          shipmentId: shipment.id,
          status: "IN_TRANSIT",
          deliveredAt: null,
        });
      }
      if (milestone.milestone === "delivered") {
        await store.updateShipmentStatus({
          shipmentId: shipment.id,
          status: "DELIVERED",
          deliveredAt: milestone.occurredAt,
        });
      } else if (milestone.milestone === "failed" || milestone.milestone === "returned") {
        await store.updateShipmentStatus({
          shipmentId: shipment.id,
          status: "FAILED",
          deliveredAt: null,
        });
      }
      // THE MILESTONE NOTIFICATION through the 041 channels (S-13's own
      // law): the outbox row IS the delivery evidence (source_type
      // CARRIER_SHIPMENT + source_id = the shipment — migration 0174's seam).
      const notifiedOutcome = await this.notifyMilestone({
        shipmentId: shipment.id,
        eventId,
        milestone: milestone.milestone,
        description: milestone.description,
        channel,
        locale,
      }).catch(() => false);
      if (notifiedOutcome) {
        notified += 1;
      }
    }
    const updated = await this.requireShipment(shipment.id);
    await this.audit.record({
      action: "integrations.carrier_milestones_tracked",
      entityType: "carrier_shipments",
      entityId: shipment.id,
      actorId: input.actorId ?? undefined,
      after: {
        shipmentNo: updated.shipmentNo,
        newEvents,
        notified,
        status: updated.status,
      },
    });
    return { shipment: updated, newEvents, notified };
  }

  /** The invoice's shipment panel (the "where is my order" answer's data). */
  async listInvoiceShipments(invoiceId: string): Promise<
    readonly (CarrierShipmentRow & {
      readonly events: readonly store.CarrierShipmentEventRow[];
    })[]
  > {
    const shipments = await store.listShipmentsByInvoice(invoiceId);
    const withEvents = [];
    for (const shipment of shipments) {
      withEvents.push({ ...shipment, events: await store.listShipmentEvents(shipment.id) });
    }
    return withEvents;
  }

  async getShipment(id: string): Promise<
    CarrierShipmentRow & { readonly events: readonly store.CarrierShipmentEventRow[] }
  > {
    const shipment = await this.requireShipment(id);
    return { ...shipment, events: await store.listShipmentEvents(id) };
  }

  // -- the notification (the 041 channels — W-100's delivery shape) --------------

  private async notifyMilestone(input: {
    readonly shipmentId: string;
    readonly eventId: string;
    readonly milestone: string;
    readonly description: string;
    readonly channel: "EMAIL" | "WHATSAPP" | "SMS";
    readonly locale: "ar" | "en";
  }): Promise<boolean> {
    const shipment = await this.requireShipment(input.shipmentId);
    const invoice = await this.requireInvoice(shipment.invoiceId);
    const recipient =
      input.channel === "EMAIL"
        ? await this.findPartnerEmail(invoice.customerId)
        : await this.findPartnerPhone(invoice.customerId);
    if (recipient === null) {
      // The recipient-missing typed refusal (never a fabricated send) —
      // the event stays recorded (the ledger is the evidence), unnotified.
      throw new CarrierNotificationRecipientMissingError(shipment.shipmentNo, input.channel);
    }
    // FAIL-CLOSED (§3.5): a render failure surfaces typed (the payments
    // delivery's own law) — the caller's catch records the unnotified event.
    const rendered: RenderedTemplate = await this.templates.render(
      SHIPMENT_MILESTONE_TEMPLATE_KEY,
      input.channel,
      input.locale,
      {
        customer_name: invoice.partnerName,
        invoice_number: invoice.invoiceNo ?? invoice.id,
        tracking_number: shipment.trackingNumber ?? shipment.shipmentNo,
        milestone_description: input.description,
      },
    );
    await this.outbox.enqueue({
      channel: input.channel,
      recipient,
      locale: input.locale,
      templateKey: SHIPMENT_MILESTONE_TEMPLATE_KEY,
      module: "integrations",
      subject: rendered.subject ?? null,
      body: rendered.body,
      partnerId: invoice.customerId,
      sourceType: "CARRIER_SHIPMENT",
      sourceId: shipment.id,
      whatsappTemplateName:
        input.channel === "WHATSAPP" ? SHIPMENT_MILESTONE_TEMPLATE_KEY : null,
      whatsappTemplateParams: rendered.whatsappParams ?? null,
    });
    await store.markEventNotified(input.eventId);
    return true;
  }

  // -- the probes ------------------------------------------------------------------

  private requireAdapter(carrier: CarrierId): ShippingCarrierPort {
    const adapter = this.carriers.get(carrier);
    if (adapter === undefined) {
      throw new CarrierInvalidError(carrier);
    }
    return adapter;
  }

  private async requireShipment(id: string): Promise<CarrierShipmentRow> {
    const shipment = await store.findShipmentById(id);
    if (shipment === undefined) {
      throw new CarrierShipmentNotFoundError(id);
    }
    return shipment;
  }

  /** The invoice probe (the 0027 cross-module existence-read precedent). */
  private async requireInvoice(invoiceId: string): Promise<{
    readonly id: string;
    readonly invoiceNo: string | null;
    readonly customerId: string;
    readonly currencyCode: string;
    readonly partnerName: string;
  }> {
    // The payments probe's own shape (the LEFT JOIN + the COALESCE — the
    // sales_invoices register carries no deleted_at).
    const rows = await tenantTx().execute(sql`
      SELECT i.id, i.invoice_no AS "invoiceNo", i.customer_id AS "customerId",
             i.currency_code AS "currencyCode",
             COALESCE(p.name, i.customer_id::text) AS "partnerName"
      FROM sales_invoices i
      LEFT JOIN partners p ON p.id = i.customer_id
      WHERE i.id = ${invoiceId} LIMIT 1`);
    const invoice = (
      rows.rows as unknown as {
        id: string;
        invoiceNo: string | null;
        customerId: string;
        currencyCode: string;
        partnerName: string;
      }[]
    )[0];
    if (invoice === undefined) {
      throw new CarrierInvoiceNotFoundError(invoiceId);
    }
    return invoice;
  }

  private async findPartnerEmail(partnerId: string): Promise<string | null> {
    const rows = await tenantTx().execute(sql`
      SELECT email FROM partner_contacts
      WHERE partner_id = ${partnerId} AND is_primary = true AND email IS NOT NULL
      LIMIT 1`);
    return (rows.rows as unknown as { email: string }[])[0]?.email ?? null;
  }

  private async findPartnerPhone(partnerId: string): Promise<string | null> {
    const rows = await tenantTx().execute(sql`
      SELECT phone FROM partner_contacts
      WHERE partner_id = ${partnerId} AND is_primary = true AND phone IS NOT NULL
      LIMIT 1`);
    return (rows.rows as unknown as { phone: string }[])[0]?.phone ?? null;
  }
}

export { CarrierInvalidError };
