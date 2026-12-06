/**
 * PHASE-056 (W-101 — T-06): the payment_provider_events store — the
 * idempotent ingestion ledger's own face (migration 0165 §2): EVERY
 * provider callback recorded by (provider_id, provider_event_id) UNIQUE
 * BEFORE processing (INV-041's dedup axis — the insert races the unique;
 * a re-delivery hits the unique and the ingest re-reads the recorded
 * outcome, never re-posting). The processing ladder
 * RECEIVED → PROCESSED | IGNORED | REJECTED carries the 0165 shape floors
 * (PROCESSED ⇔ processed_at; receipt_id ⇒ PROCESSED; REJECTED ⇔
 * error_detail).
 *
 * The pre-GUC provider-ref resolution (migration 0171) resolves the tenant
 * + the link from the provider's own objects BEFORE any tenant GUC can
 * exist (the 0170/0159 discipline).
 */
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { getDb, type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("provider-event access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The provider-events row (migration 0165 §2 — the ingestion ledger). */
export interface ProviderEventRow {
  readonly id: string;
  readonly providerId: string;
  readonly providerEventId: string;
  readonly linkId: string | null;
  readonly eventType: string;
  readonly payload: Record<string, unknown>;
  readonly signatureValid: boolean;
  readonly status: "RECEIVED" | "PROCESSED" | "IGNORED" | "REJECTED";
  readonly processedAt: string | null;
  readonly receiptId: string | null;
  readonly errorDetail: string | null;
  readonly createdAt: string;
}

const EVENT_COLUMNS = sql`id, provider_id AS "providerId",
  provider_event_id AS "providerEventId", link_id AS "linkId", event_type AS "eventType",
  payload, signature_valid AS "signatureValid", status, processed_at AS "processedAt",
  receipt_id AS "receiptId", error_detail AS "errorDetail", created_at AS "createdAt"`;

/**
 * The RECORD-BEFORE-PROCESSING insert: races the (provider, event) unique —
 * a re-delivery returns undefined (the caller re-reads the recorded
 * outcome), a first delivery returns the RECEIVED row.
 */
export async function insertEvent(input: {
  providerId: string;
  providerEventId: string;
  linkId: string | null;
  eventType: string;
  payload: Record<string, unknown>;
  signatureValid: boolean;
}): Promise<ProviderEventRow | undefined> {
  const id = generateUuidV7();
  const rows = await tenantTx().execute(sql`
    INSERT INTO payment_provider_events
      (id, tenant_id, provider_id, provider_event_id, link_id, event_type,
       payload, signature_valid, status)
    VALUES (${id}, erp.current_tenant_id(), ${input.providerId}, ${input.providerEventId},
            ${input.linkId}, ${input.eventType}, ${JSON.stringify(input.payload)}::jsonb,
            ${input.signatureValid}, 'RECEIVED')
    ON CONFLICT ("provider_id", "provider_event_id") DO NOTHING
    RETURNING ${EVENT_COLUMNS}`);
  return (rows.rows as unknown as ProviderEventRow[])[0];
}

/** The recorded outcome of an already-seen (provider, event) delivery. */
export async function findEventByProviderEvent(
  providerId: string,
  providerEventId: string,
): Promise<ProviderEventRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${EVENT_COLUMNS} FROM payment_provider_events
    WHERE provider_id = ${providerId} AND provider_event_id = ${providerEventId}
    LIMIT 1`);
  return (rows.rows as unknown as ProviderEventRow[])[0];
}

/** PROCESSED ⇔ processed_at; receipt_id set exactly at the processing seam. */
export async function markEventProcessed(
  eventId: string,
  receiptId: string,
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE payment_provider_events
    SET status = 'PROCESSED', processed_at = now(), receipt_id = ${receiptId},
        updated_at = now(), version = version + 1
    WHERE id = ${eventId}`);
}

/** IGNORED — the no-op by the ledger's own record (no receipt, no processed_at). */
export async function markEventIgnored(eventId: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE payment_provider_events
    SET status = 'IGNORED', updated_at = now(), version = version + 1
    WHERE id = ${eventId}`);
}

/** REJECTED ⇔ error_detail (the signature/shape floors' own record). */
export async function markEventRejected(eventId: string, errorDetail: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE payment_provider_events
    SET status = 'REJECTED', error_detail = ${errorDetail},
        updated_at = now(), version = version + 1
    WHERE id = ${eventId}`);
}

/** The provider-events register read (the W-110 console's own plane). */
export async function listEvents(filter: {
  linkId?: string;
  status?: string;
  limit: number;
}): Promise<readonly ProviderEventRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${EVENT_COLUMNS} FROM payment_provider_events
    WHERE (${filter.linkId ?? null}::uuid IS NULL OR link_id = ${filter.linkId ?? null})
      AND (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null})
    ORDER BY created_at DESC LIMIT ${filter.limit}`);
  return rows.rows as unknown as ProviderEventRow[];
}

// -- the pre-GUC provider-ref resolution (migration 0171's projection) ------

/** The resolver's output — the 0171 RETURNS TABLE names are the contract. */
export interface ResolvedByProviderRef {
  readonly tenant_id: string;
  readonly link_id: string;
  readonly invoice_id: string;
  readonly link_no: string;
  readonly status: "ISSUED" | "PAID" | "EXPIRED" | "CANCELLED" | "REFUNDED";
  readonly paid_at: string | null;
  readonly amount: string;
  readonly currency_code: string;
}

/**
 * THE PRE-GUC READ (the inbound webhook's own resolver): the provider's
 * callback carries only the provider's own objects — (provider_id,
 * provider_ref) resolves the tenant + the link (RLS cannot serve it: the
 * tenant is the resolution's OUTPUT).
 */
export async function resolveLinkByProviderRef(
  providerId: string,
  providerRef: string,
): Promise<ResolvedByProviderRef | undefined> {
  const rows = await getDb().execute(
    sql`SELECT * FROM erp.payment_link_by_provider_ref(${providerId}, ${providerRef})`,
  );
  return (rows.rows as unknown as ResolvedByProviderRef[])[0];
}
