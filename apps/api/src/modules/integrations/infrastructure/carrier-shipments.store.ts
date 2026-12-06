/**
 * PHASE-056 (W-108 — T-13, D-12): the carrier shipments store — the 0167
 * registers' ONLY read/write face (Drizzle-parameterized SQL, the ambient
 * tenant UoW — the stores-before pattern):
 *
 * - `carrier_shipments` — the shipment register (the CS- numbers, the quote
 *   preserved VERBATIM, the tracking number + the label artifact at label
 *   creation, the status ladder's own transitions);
 * - `carrier_shipment_events` — the APPEND-ONLY milestone ledger (the
 *   055 delivery-ledger class: NO DELETE, NO UPDATE — the tracking history
 *   is append-once evidence; the notified_at stamp carries the 041-channel
 *   notification's own evidence).
 */
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("carrier shipment access requires an ambient tenant scope");
  }
  return context.tx;
}

export type CarrierShipmentStatus =
  | "QUOTED"
  | "LABEL_CREATED"
  | "IN_TRANSIT"
  | "DELIVERED"
  | "FAILED"
  | "CANCELLED";

/** The carrier_shipments row (migration 0167 — D-12's register). */
export interface CarrierShipmentRow {
  readonly id: string;
  readonly shipmentNo: string;
  readonly carrier: "aramex" | "smsa" | "dhl";
  readonly invoiceId: string;
  readonly rateQuote: Record<string, unknown>;
  readonly rateAmount: string;
  readonly rateCurrency: string;
  readonly serviceName: string;
  readonly weightGrams: number;
  readonly destinationCountry: string | null;
  readonly trackingNumber: string | null;
  readonly labelUri: string | null;
  readonly status: CarrierShipmentStatus;
  readonly deliveredAt: string | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
  readonly createdAt: string;
}

const SHIPMENT_COLUMNS = sql`id, shipment_no AS "shipmentNo", carrier,
  invoice_id AS "invoiceId", rate_quote AS "rateQuote", rate_amount AS "rateAmount",
  rate_currency AS "rateCurrency", service_name AS "serviceName",
  weight_grams AS "weightGrams", destination_country AS "destinationCountry",
  tracking_number AS "trackingNumber", label_uri AS "labelUri", status,
  delivered_at AS "deliveredAt", description, description_ar AS "descriptionAr",
  created_at AS "createdAt"`;

export interface InsertCarrierShipmentInput {
  readonly shipmentNo: string;
  readonly carrier: "aramex" | "smsa" | "dhl";
  readonly invoiceId: string;
  readonly rateQuote: Record<string, unknown>;
  readonly rateAmount: string;
  readonly rateCurrency: string;
  readonly serviceName: string;
  readonly weightGrams: number;
  readonly destinationCountry: string | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
  readonly createdBy: string | null;
}

export async function insertShipment(
  input: InsertCarrierShipmentInput,
): Promise<CarrierShipmentRow> {
  const id = generateUuidV7();
  const rows = await tenantTx().execute(sql`
    INSERT INTO carrier_shipments
      (id, tenant_id, shipment_no, carrier, invoice_id, rate_quote, rate_amount,
       rate_currency, service_name, weight_grams, destination_country, status,
       description, description_ar, created_by)
    VALUES (${id}, erp.current_tenant_id(), ${input.shipmentNo}, ${input.carrier},
            ${input.invoiceId}, ${JSON.stringify(input.rateQuote)}::jsonb,
            ${input.rateAmount}, ${input.rateCurrency}, ${input.serviceName},
            ${input.weightGrams}, ${input.destinationCountry}, 'QUOTED',
            ${input.description}, ${input.descriptionAr}, ${input.createdBy})
    RETURNING ${SHIPMENT_COLUMNS}`);
  return (rows.rows as unknown as CarrierShipmentRow[])[0]!;
}

export async function findShipmentById(id: string): Promise<CarrierShipmentRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SHIPMENT_COLUMNS} FROM carrier_shipments WHERE id = ${id} LIMIT 1`);
  return (rows.rows as unknown as CarrierShipmentRow[])[0];
}

/** The invoice's shipment panel (the shipment register's own read). */
export async function listShipmentsByInvoice(
  invoiceId: string,
): Promise<readonly CarrierShipmentRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SHIPMENT_COLUMNS} FROM carrier_shipments
    WHERE invoice_id = ${invoiceId}
    ORDER BY created_at DESC`);
  return rows.rows as unknown as CarrierShipmentRow[];
}

export async function listShipments(filter: {
  status?: string;
  limit: number;
}): Promise<readonly CarrierShipmentRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${SHIPMENT_COLUMNS} FROM carrier_shipments
    WHERE (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null}::text)
    ORDER BY created_at DESC LIMIT ${filter.limit}`);
  return rows.rows as unknown as CarrierShipmentRow[];
}

/** The LABEL_CREATED transition (the tracking number + the label artifact). */
export async function markLabelCreated(input: {
  readonly shipmentId: string;
  readonly trackingNumber: string;
  readonly labelUri: string | null;
}): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE carrier_shipments SET
      tracking_number = ${input.trackingNumber}, label_uri = ${input.labelUri},
      status = 'LABEL_CREATED', updated_at = now(), version = version + 1
    WHERE id = ${input.shipmentId}`);
}

/** The status transition at the milestone's own seam (IN_TRANSIT / DELIVERED / FAILED). */
export async function updateShipmentStatus(input: {
  readonly shipmentId: string;
  readonly status: CarrierShipmentStatus;
  readonly deliveredAt: string | null;
}): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE carrier_shipments SET
      status = ${input.status},
      delivered_at = COALESCE(${input.deliveredAt}::timestamptz, delivered_at),
      updated_at = now(), version = version + 1
    WHERE id = ${input.shipmentId}`);
}

// -- the append-only milestone ledger ------------------------------------------

/** The carrier_shipment_events row (the append-only milestone ledger). */
export interface CarrierShipmentEventRow {
  readonly id: string;
  readonly shipmentId: string;
  readonly milestone: string;
  readonly description: string;
  readonly occurredAt: string;
  readonly raw: Record<string, unknown>;
  readonly notifiedAt: string | null;
  readonly createdAt: string;
}

export async function insertShipmentEvent(input: {
  readonly shipmentId: string;
  readonly milestone: string;
  readonly description: string;
  readonly occurredAt: string;
  readonly raw: Record<string, unknown>;
}): Promise<string> {
  const id = generateUuidV7();
  await tenantTx().execute(sql`
    INSERT INTO carrier_shipment_events
      (id, tenant_id, shipment_id, milestone, milestone_description, occurred_at, raw)
    VALUES (${id}, erp.current_tenant_id(), ${input.shipmentId}, ${input.milestone},
            ${input.description}, ${input.occurredAt}::timestamptz,
            ${JSON.stringify(input.raw)}::jsonb)`);
  return id;
}

/** The shipment's milestone history (the panel's own read, append-only). */
export async function listShipmentEvents(
  shipmentId: string,
): Promise<readonly CarrierShipmentEventRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT id, shipment_id AS "shipmentId", milestone,
      milestone_description AS "description",
      occurred_at AS "occurredAt", raw, notified_at AS "notifiedAt",
      created_at AS "createdAt"
    FROM carrier_shipment_events
    WHERE shipment_id = ${shipmentId}
    ORDER BY occurred_at ASC, created_at ASC`);
  return rows.rows as unknown as CarrierShipmentEventRow[];
}

/** The 041-channel notification's own stamp (the notified_at evidence). */
export async function markEventNotified(eventId: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE carrier_shipment_events SET notified_at = now()
    WHERE id = ${eventId}`);
}
