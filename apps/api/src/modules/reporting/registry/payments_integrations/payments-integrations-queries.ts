import { Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";

import {
  requireTenantContext,
  type TenantContext,
} from "../../../../infra/db/tenant-context";

/**
 * PHASE-056 (W-111 — D-16, dated 2026-12-07) · the payments + integrations
 * query surface for the three W-111 report contracts
 * (registry/payments_integrations/): `billing.payment-links` ·
 * `integrations.store-imports` · `integrations.shipments` — the registry
 * query-service convention (the 052 workflow / 055 api-platform pattern
 * verbatim): read-only over the ambient tenant transaction, composing the
 * registers' own rows VERBATIM (the DATA-SLOT law — zero parallel
 * computation; every figure is the register's own read), stateless, zero
 * injected dependencies.
 *
 * THE CREDENTIAL-COLUMN LAW (the 056 sealed-credential law's own read face):
 * the sealed token triple of commerce_channel_connections is NEVER
 * selected — no ciphertext, no iv, no tag, never in any read here; the
 * link token of payment_links is NEVER selected either (the payer
 * credential — the W-110 renderLink precedent's own report cousin).
 */

/** One payment-links row: the link register's own read at the tenant's
 * breadth — the lifecycle axes + the provider-events count joined from
 * the ingestion ledger's own rows (the dedup axis's own evidence). */
export interface PaymentLinksReportRow {
  readonly linkId: string;
  readonly linkNo: string;
  readonly providerId: string;
  readonly amount: string;
  readonly currencyCode: string;
  readonly status: string;
  readonly paidAt: string | null;
  readonly refundedAmount: string;
  readonly eventCount: number;
  readonly receiptCount: number;
  readonly createdAt: string;
}

/** One store-import row: the staging register's own read — the match
 * ladder VERBATIM + the confidence floor's own face (the minimum per-line
 * confidence inside the match summary's own record) + the connection
 * join. */
export interface StoreImportsReportRow {
  readonly stagingId: string;
  readonly connectionNo: string;
  readonly platform: string;
  readonly storeName: string;
  readonly channelOrderId: string;
  readonly orderDate: string;
  readonly totalAmount: string;
  readonly currencyCode: string;
  readonly customerName: string | null;
  readonly matchStatus: string;
  readonly minConfidence: number | null;
  readonly draftInvoiceId: string | null;
  readonly createdAt: string;
}

/** One shipment row: the carrier register's own read — the rate axes
 * VERBATIM (the carrier's own response figures) + the milestone count
 * from the append-only ledger's own rows. */
export interface ShipmentsReportRow {
  readonly shipmentId: string;
  readonly shipmentNo: string;
  readonly carrier: string;
  readonly rateAmount: string;
  readonly rateCurrency: string;
  readonly serviceName: string;
  readonly weightGrams: number;
  readonly trackingNumber: string | null;
  readonly status: string;
  readonly deliveredAt: string | null;
  readonly milestoneCount: number;
  readonly createdAt: string;
}

@Injectable()
export class PaymentsIntegrationsReportQueriesService {
  private requireTx(): NonNullable<TenantContext["tx"]> {
    const context = requireTenantContext();
    if (context.tx === undefined) {
      throw new Error("payments/integrations report access requires an ambient tenant scope");
    }
    return context.tx;
  }

  /** `billing.payment-links` — the link register's own read at the
   * tenant's breadth + the provider-events count + the posted-receipt
   * count joined from the ingestion ledger's own rows (G-73's tie
   * surfaces as the ledger's own counts, never a recomputed figure). */
  async paymentLinks(): Promise<readonly PaymentLinksReportRow[]> {
    const rows = await this.requireTx().execute(sql`
      SELECT l.id AS "linkId", l.link_no AS "linkNo", l.provider_id AS "providerId",
             l.amount::text AS "amount", l.currency_code AS "currencyCode",
             l.status AS "status", l.paid_at::text AS "paidAt",
             l.refunded_amount::text AS "refundedAmount",
             COALESCE(e.event_count, 0)::int AS "eventCount",
             COALESCE(r.receipt_count, 0)::int AS "receiptCount",
             l.created_at::text AS "createdAt"
      FROM payment_links l
      LEFT JOIN LATERAL (
        SELECT count(*)::int AS event_count
        FROM payment_provider_events e
        WHERE e.link_id = l.id
      ) e ON true
      LEFT JOIN LATERAL (
        SELECT count(*)::int AS receipt_count
        FROM payment_provider_events e2
        WHERE e2.link_id = l.id AND e2.receipt_id IS NOT NULL
      ) r ON true
      ORDER BY l.created_at DESC`);
    return rows.rows as unknown as PaymentLinksReportRow[];
  }

  /** `integrations.store-imports` — the staging register's own read with
   * the match ladder VERBATIM + the minimum per-line confidence extracted
   * from the match summary's own record (the review queue's own data —
   * computed inside the SQL from the summary's own lines, never a
   * client-side derivation). */
  async storeImports(): Promise<readonly StoreImportsReportRow[]> {
    const rows = await this.requireTx().execute(sql`
      SELECT s.id AS "stagingId", c.connection_no AS "connectionNo",
             c.platform AS "platform", c.store_name AS "storeName",
             s.channel_order_id AS "channelOrderId", s.order_date::text AS "orderDate",
             s.total_amount::text AS "totalAmount", s.currency_code AS "currencyCode",
             s.customer_name AS "customerName", s.match_status AS "matchStatus",
             (SELECT min((line->>'confidence')::numeric)
                FROM jsonb_array_elements(s.match_summary->'lines') AS line
               WHERE jsonb_typeof(s.match_summary->'lines') = 'array')
               ::float8 AS "minConfidence",
             s.draft_invoice_id::text AS "draftInvoiceId",
             s.created_at::text AS "createdAt"
      FROM store_order_staging s
      JOIN commerce_channel_connections c ON c.id = s.connection_id
      ORDER BY s.created_at DESC`);
    return rows.rows as unknown as StoreImportsReportRow[];
  }

  /** `integrations.shipments` — the carrier register's own read with the
   * milestone count from the append-only ledger's own rows. */
  async shipments(): Promise<readonly ShipmentsReportRow[]> {
    const rows = await this.requireTx().execute(sql`
      SELECT sh.id AS "shipmentId", sh.shipment_no AS "shipmentNo",
             sh.carrier AS "carrier", sh.rate_amount::text AS "rateAmount",
             sh.rate_currency AS "rateCurrency", sh.service_name AS "serviceName",
             sh.weight_grams AS "weightGrams", sh.tracking_number AS "trackingNumber",
             sh.status AS "status", sh.delivered_at::text AS "deliveredAt",
             COALESCE(m.milestones, 0)::int AS "milestoneCount",
             sh.created_at::text AS "createdAt"
      FROM carrier_shipments sh
      LEFT JOIN LATERAL (
        SELECT count(*)::int AS milestones
        FROM carrier_shipment_events ev
        WHERE ev.shipment_id = sh.id
      ) m ON true
      ORDER BY sh.created_at DESC`);
    return rows.rows as unknown as ShipmentsReportRow[];
  }
}
