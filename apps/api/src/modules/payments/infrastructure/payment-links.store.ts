/**
 * PHASE-056 (W-100 — T-05): the payment-links store — the 0165 register's
 * own read/write face (Drizzle-parameterized SQL, the ambient tenant UoW)
 * + the read-only cross-module probes (the 0027 "infrastructure-level
 * existence reads" precedent verbatim: payments-owned probes into the
 * sales-owned invoice + partners-owned contact tables — the composite FKs
 * in migration 0165 guarantee the referential shape; these probes give the
 * service its typed not-found/refusal errors BEFORE any provider call).
 *
 * The pre-GUC resolution (the 0159 api_key_by_hash pattern) runs through
 * the SECURITY DEFINER projection erp.payment_link_by_token (migration
 * 0170): the base connection (no tenant GUC — the tenant is the
 * resolution's OUTPUT, never its input), the exact-token match on the
 * globally-unique 64-hex column, the status/expiry/cancellation floors at
 * the service (typed refusals, never an existence oracle).
 */
import { sql } from "drizzle-orm";

import { generateUuidV7 } from "@erp/domain-core";

import { getDb, type TenantDb } from "../../../infra/db/client";
import { requireTenantContext } from "../../../infra/db/tenant-context";

function tenantTx(): TenantDb {
  const context = requireTenantContext();
  if (context.tx === undefined) {
    throw new Error("payment-link access requires an ambient tenant scope");
  }
  return context.tx;
}

/** The payment_links row (migration 0165 + 0172 — D-09's lifecycle register + the refund shape). */
export interface PaymentLinkRow {
  readonly id: string;
  readonly linkNo: string;
  readonly invoiceId: string;
  readonly providerId: string;
  readonly providerRef: string;
  readonly url: string;
  readonly linkToken: string;
  readonly amount: string;
  readonly currencyCode: string;
  readonly status: "ISSUED" | "PAID" | "EXPIRED" | "CANCELLED" | "REFUNDED";
  readonly expiresAt: string;
  readonly paidAt: string | null;
  readonly cancelledAt: string | null;
  readonly cancelledBy: string | null;
  readonly providerPaymentRef: string | null;
  readonly refundedAt: string | null;
  readonly refundedAmount: string;
  readonly lastDeliveryChannel: "EMAIL" | "WHATSAPP" | "SMS" | null;
  readonly description: string | null;
  readonly descriptionAr: string | null;
  readonly createdAt: string;
  readonly createdBy: string | null;
}

const LINK_COLUMNS = sql`id, link_no AS "linkNo", invoice_id AS "invoiceId",
  provider_id AS "providerId", provider_ref AS "providerRef", url,
  link_token AS "linkToken", amount, currency_code AS "currencyCode", status,
  expires_at AS "expiresAt", paid_at AS "paidAt", cancelled_at AS "cancelledAt",
  cancelled_by AS "cancelledBy", provider_payment_ref AS "providerPaymentRef",
  refunded_at AS "refundedAt", refunded_amount AS "refundedAmount",
  last_delivery_channel AS "lastDeliveryChannel",
  description, description_ar AS "descriptionAr", created_at AS "createdAt",
  created_by AS "createdBy"`;

export interface InsertPaymentLinkInput {
  readonly linkNo: string;
  readonly invoiceId: string;
  readonly providerId: string;
  readonly providerRef: string;
  readonly url: string;
  readonly linkToken: string;
  readonly amount: string;
  readonly currencyCode: string;
  readonly expiresAt: string;
  readonly description: string | null;
  readonly descriptionAr: string | null;
  readonly createdBy: string | null;
}

export async function insertLink(input: InsertPaymentLinkInput): Promise<PaymentLinkRow> {
  const id = generateUuidV7();
  const rows = await tenantTx().execute(sql`
    INSERT INTO payment_links
      (id, tenant_id, link_no, invoice_id, provider_id, provider_ref, url,
       link_token, amount, currency_code, status, expires_at,
       last_delivery_channel, description, description_ar, created_by)
    VALUES (${id}, erp.current_tenant_id(), ${input.linkNo}, ${input.invoiceId},
            ${input.providerId}, ${input.providerRef}, ${input.url},
            ${input.linkToken}, ${input.amount}, ${input.currencyCode}, 'ISSUED',
            ${input.expiresAt}, NULL, ${input.description}, ${input.descriptionAr},
            ${input.createdBy})
    RETURNING ${LINK_COLUMNS}`);
  return (rows.rows as unknown as PaymentLinkRow[])[0]!;
}

export async function findLinkById(id: string): Promise<PaymentLinkRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${LINK_COLUMNS} FROM payment_links WHERE id = ${id} LIMIT 1`);
  return (rows.rows as unknown as PaymentLinkRow[])[0];
}

/** The standing LIVE (ISSUED + unexpired) link for an invoice+provider. */
export async function findLiveLinkForInvoice(
  invoiceId: string,
  providerId: string,
): Promise<PaymentLinkRow | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT ${LINK_COLUMNS} FROM payment_links
    WHERE invoice_id = ${invoiceId} AND provider_id = ${providerId}
      AND status = 'ISSUED' AND expires_at > now()
    ORDER BY created_at DESC LIMIT 1`);
  return (rows.rows as unknown as PaymentLinkRow[])[0];
}

export async function listLinks(filter: {
  invoiceId?: string;
  status?: string;
  limit: number;
}): Promise<readonly PaymentLinkRow[]> {
  const rows = await tenantTx().execute(sql`
    SELECT ${LINK_COLUMNS} FROM payment_links
    WHERE (${filter.invoiceId ?? null}::uuid IS NULL OR invoice_id = ${filter.invoiceId ?? null})
      AND (${filter.status ?? null}::text IS NULL OR status = ${filter.status ?? null})
    ORDER BY created_at DESC LIMIT ${filter.limit}`);
  return rows.rows as unknown as PaymentLinkRow[];
}

/** CANCELLED ⇔ (cancelled_at + cancelled_by) — the 0165 shape CHECK pair. */
export async function cancelLink(linkId: string, cancelledBy: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE payment_links
    SET status = 'CANCELLED', cancelled_at = now(), cancelled_by = ${cancelledBy},
        updated_at = now(), version = version + 1
    WHERE id = ${linkId}`);
}

/** The link row's own last-channel record (the evidence rides the outbox). */
export async function setLastDeliveryChannel(
  linkId: string,
  channel: "EMAIL" | "WHATSAPP" | "SMS",
): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE payment_links SET last_delivery_channel = ${channel},
        updated_at = now(), version = version + 1
    WHERE id = ${linkId}`);
}

/**
 * PHASE-056 (W-101 — T-06, D-09): the PAID transition — the provider
 * event's own reflection, set EXACTLY at the event's processing seam
 * (PAID ⇔ paid_at, the 0165 shape CHECK; never by a client).
 */
export async function markLinkPaid(linkId: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE payment_links SET status = 'PAID', paid_at = now(),
        updated_at = now(), version = version + 1
    WHERE id = ${linkId} AND status = 'ISSUED'`);
}

/**
 * PHASE-056 (W-102 — T-07): the provider's payment ref — recorded at the
 * paid event's processing seam from the webhook envelope's
 * data.payment_ref (the refund call's own join key; a no-op when the
 * envelope carried none — the refund rail refuses typed fail-closed then).
 */
export async function setProviderPaymentRef(linkId: string, paymentRef: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE payment_links SET provider_payment_ref = ${paymentRef},
        updated_at = now(), version = version + 1
    WHERE id = ${linkId} AND provider_payment_ref IS NULL`);
}

/**
 * PHASE-056 (W-102 — T-07, D-08): the refund reflection — the cumulative
 * refunded_amount grows by the refund; the FULL remainder flips the row
 * REFUNDED with its stamp (a partial refund KEEPS the row PAID — the 0172
 * shape floors at the schema itself).
 */
export async function markLinkRefunded(linkId: string, refundAmount: string): Promise<void> {
  await tenantTx().execute(sql`
    UPDATE payment_links
    SET refunded_amount = refunded_amount + ${refundAmount},
        status = CASE WHEN refunded_amount + ${refundAmount} >= amount
                      THEN 'REFUNDED' ELSE status END,
        refunded_at = CASE WHEN refunded_amount + ${refundAmount} >= amount
                           THEN now() ELSE refunded_at END,
        updated_at = now(), version = version + 1
    WHERE id = ${linkId}`);
}

// -- the read-only cross-module probes (the 0027 precedent) -------------------

/** The invoice fields the link's own floor reads (sales-owned table). */
export interface InvoiceProbe {
  readonly id: string;
  readonly invoiceNo: string | null;
  readonly customerId: string;
  readonly partnerName: string;
  readonly status: string;
  readonly totalGross: string;
  readonly currencyCode: string;
}

export async function findInvoiceForLink(invoiceId: string): Promise<InvoiceProbe | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT i.id, i.invoice_no AS "invoiceNo", i.customer_id AS "customerId",
           COALESCE(p.name, i.customer_id::text) AS "partnerName",
           i.status, i.total_gross AS "totalGross", i.currency_code AS "currencyCode"
    FROM sales_invoices i
    LEFT JOIN partners p ON p.id = i.customer_id
    WHERE i.id = ${invoiceId} LIMIT 1`);
  return (rows.rows as unknown as InvoiceProbe[])[0];
}

/** The partner's primary email (the dunning contact-resolution shape). */
export async function findPartnerContactEmail(partnerId: string): Promise<string | null> {
  const rows = await tenantTx().execute(sql`
    SELECT email FROM partner_contacts
    WHERE partner_id = ${partnerId} AND email IS NOT NULL
    ORDER BY is_primary DESC, created_at
    LIMIT 1`);
  return (rows.rows as unknown as { email: string }[])[0]?.email ?? null;
}

/** The partner's primary phone, E.164 normalized (the dunning shape). */
export async function findPartnerContactPhone(partnerId: string): Promise<string | null> {
  const rows = await tenantTx().execute(sql`
    SELECT phone FROM partner_contacts
    WHERE partner_id = ${partnerId} AND phone IS NOT NULL
    ORDER BY is_primary DESC, created_at
    LIMIT 1`);
  const phone = (rows.rows as unknown as { phone: string }[])[0]?.phone ?? null;
  if (phone === null) {
    return null;
  }
  return phone.startsWith("+") ? phone : `+${phone}`;
}

/**
 * PHASE-056 (W-101 — T-06, D-08): the invoice's AR open items (the
 * partners-owned subledger's own rows — the read-only probe pattern): a
 * POSTED invoice's receivable entries with source = the invoice, their
 * outstanding balances the receipt's allocations settle (G-73's tie —
 * the invoice balance side).
 */
export interface InvoiceOpenItem {
  readonly id: string;
  readonly partnerId: string;
  readonly currencyCode: string;
  readonly amount: string;
  readonly outstanding: string;
}

export async function findInvoiceOpenItems(invoiceId: string): Promise<readonly InvoiceOpenItem[]> {
  const rows = await tenantTx().execute(sql`
    SELECT s.id, s.partner_id AS "partnerId", s.currency_code AS "currencyCode",
           s.amount,
           (s.amount - COALESCE(settled.total, 0))::numeric(20,4)::text AS outstanding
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
    WHERE s.source_type = 'sales_invoice' AND s.source_id = ${invoiceId}
      AND s.direction = 'DEBIT'
    ORDER BY s.entry_date, s.id`);
  return rows.rows as unknown as InvoiceOpenItem[];
}

/**
 * PHASE-056 (W-102 — T-07, D-08): the link's posted receipt — the refund
 * journal's own mirror anchor (the receipt's own rate + the settlement
 * account's GL + the treasury cash account), read through the read-only
 * cross-module probe pattern (the 0027 precedent): the link's PROCESSED
 * provider event carries exactly one receipt (G-73's tie).
 */
export interface LinkReceiptAnchor {
  readonly receiptId: string;
  readonly receiptNo: string;
  readonly exchangeRate: string;
  readonly valueDate: string;
  /** The treasury cash account id (the settlement destination). */
  readonly cashAccountId: string;
  /** The GL account behind the settlement cash account. */
  readonly glAccountId: string;
}

export async function findLinkReceiptAnchor(linkId: string): Promise<LinkReceiptAnchor | undefined> {
  const rows = await tenantTx().execute(sql`
    SELECT r.id AS "receiptId", r.receipt_no AS "receiptNo",
           COALESCE(r.exchange_rate, 1)::numeric(19,6)::text AS "exchangeRate",
           r.value_date::text AS "valueDate",
           c.id AS "cashAccountId", c.account_id AS "glAccountId"
    FROM payment_provider_events e
    JOIN receipts r ON r.id = e.receipt_id
    JOIN cash_accounts c ON c.id = r.cash_account_id
    WHERE e.link_id = ${linkId} AND e.status = 'PROCESSED' AND e.receipt_id IS NOT NULL
    ORDER BY e.processed_at
    LIMIT 1`);
  return (rows.rows as unknown as LinkReceiptAnchor[])[0];
}

// -- the pre-GUC resolution (migration 0170's projection — the 0159 pattern) --

/** The resolver's output — the 0170 RETURNS TABLE names are the contract. */
export interface ResolvedPaymentLink {
  readonly tenant_id: string;
  readonly link_id: string;
  readonly invoice_id: string;
  readonly status: "ISSUED" | "PAID" | "EXPIRED" | "CANCELLED" | "REFUNDED";
  readonly expires_at: string;
  readonly url: string;
  readonly amount: string;
  readonly currency_code: string;
}

/**
 * THE PRE-GUC READ (RLS cannot serve it: the tenant is the resolution's
 * OUTPUT) — the exact-token SECURITY DEFINER projection, base connection,
 * one row by the globally-unique token (unenumerable by construction).
 */
export async function resolveLinkByToken(
  token: string,
): Promise<ResolvedPaymentLink | undefined> {
  const rows = await getDb().execute(sql`SELECT * FROM erp.payment_link_by_token(${token})`);
  return (rows.rows as unknown as ResolvedPaymentLink[])[0];
}
