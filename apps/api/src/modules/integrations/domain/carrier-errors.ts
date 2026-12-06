import { DomainError } from "@erp/domain-core";

/**
 * PHASE-056 (W-108 — T-13, D-12, dated 2026-12-06): the carrier-shipment
 * lifecycle's typed refusal family. The statuses ride the ERROR_MODEL
 * filter (404 not-founds with A7 parity; 409 lifecycle conflicts; the 422
 * validation default).
 */

/** The shipment does not resolve — 404, no oracle (A7 parity). */
export class CarrierShipmentNotFoundError extends DomainError {
  constructor(id: string) {
    super(
      "CARRIER_SHIPMENT_NOT_FOUND",
      `carrier shipment ${id} not found (A7 parity — unknown and foreign ids render identically)`,
      {
        id,
        bilingual: {
          ar: `شحنة الناقل ${id} غير موجودة`,
          en: `carrier shipment ${id} not found`,
        },
      },
    );
  }
}

/** The carrier is not in the 0167 ladder — 422 (the three the canon names). */
export class CarrierInvalidError extends DomainError {
  constructor(carrier: string) {
    super(
      "CARRIER_INVALID",
      `carrier "${carrier}" is not one of aramex/smsa/dhl (the 0167 carrier ladder)`,
      {
        carrier,
        bilingual: {
          ar: `الناقل «${carrier}» ليس واحداً من aramex/smsa/dhl`,
          en: `carrier "${carrier}" is not one of aramex/smsa/dhl`,
        },
      },
    );
  }
}

/** The invoice the shipment attaches to does not resolve — 404. */
export class CarrierInvoiceNotFoundError extends DomainError {
  constructor(invoiceId: string) {
    super(
      "CARRIER_INVOICE_NOT_FOUND",
      `invoice ${invoiceId} not found (carrier shipments attach to sales invoices)`,
      {
        invoiceId,
        bilingual: {
          ar: `الفاتورة ${invoiceId} غير موجودة`,
          en: `invoice ${invoiceId} not found`,
        },
      },
    );
  }
}

/** The lifecycle refuses the transition — 409 (the 0167 ladder's floors). */
export class CarrierShipmentLifecycleConflictError extends DomainError {
  constructor(shipmentNo: string, status: string, act: string) {
    super(
      "CARRIER_SHIPMENT_LIFECYCLE_CONFLICT",
      `shipment ${shipmentNo} is ${status} — ${act} refused (the 0167 status ladder)`,
      {
        shipmentNo,
        status,
        act,
        bilingual: {
          ar: `الشحنة ${shipmentNo} في حالة ${status} — رُفض ${act}`,
          en: `shipment ${shipmentNo} is ${status} — ${act} refused`,
        },
      },
    );
  }
}

/**
 * The carrier's wire is not validated — 422 (the honest limit: a carrier
 * whose developer portal is not statically fetchable ships its adapter
 * behind the env-configured endpoint with the typed refusal until the
 * DR-002-class pre-production checklist validates the wire — NEVER a
 * fabricated tariff, NEVER a fabricated wire).
 */
export class CarrierWireNotValidatedError extends DomainError {
  constructor(carrier: string, detail: string) {
    super(
      "CARRIER_WIRE_NOT_VALIDATED",
      `the ${carrier} wire is not validated (${detail}) — the exact wire validation rides the pre-production checklist (never a fabricated tariff, never a fabricated wire)`,
      {
        carrier,
        detail,
        bilingual: {
          ar: `واجهة ${carrier} غير مُتحقّق منها (${detail}) — يتحقق مسار ما قبل الإنتاج من الواجهة (لا تعرفة مفبركة ولا واجهة مفبركة)`,
          en: `the ${carrier} wire is not validated (${detail}) — the pre-production checklist validates the wire (never a fabricated tariff, never a fabricated wire)`,
        },
      },
    );
  }
}

/** The notification's recipient is missing — 422 (never a fabricated send). */
export class CarrierNotificationRecipientMissingError extends DomainError {
  constructor(shipmentNo: string, channel: string) {
    super(
      "CARRIER_NOTIFICATION_RECIPIENT_MISSING",
      `the invoice's customer has no ${channel} contact — the milestone notification refuses (never a fabricated send; shipment ${shipmentNo})`,
      {
        shipmentNo,
        channel,
        bilingual: {
          ar: `لا يوجد تواصل ${channel} لعميل الفاتورة — رُفض إشعار المرحلة (لا إرسال مفبرك)`,
          en: `the invoice's customer has no ${channel} contact — the milestone notification refuses (never a fabricated send)`,
        },
      },
    );
  }
}
