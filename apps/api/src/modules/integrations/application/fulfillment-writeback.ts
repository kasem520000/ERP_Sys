/**
 * PHASE-056 (W-106 — T-11, dated 2026-12-06): THE FULFILLMENT WRITE-BACK —
 * the outbound half of the commerce round-trip (acceptance #7's own arm):
 * when the staged order's linked invoice is POSTED (the human already
 * posted it — the fulfillment is REAL), the write-back notifies the store
 * through the platform's own documented fulfillment surface (the W-104
 * adapter arm), recording the REAL outcome on the connection's health
 * floor (never a fabricated success — the Salla/Zid honest limits surface
 * their reasons; the Shopify/WooCommerce documented wires carry the call).
 */
import { AuditService } from "../../audit/api/audit";
import * as connectionsStore from "../infrastructure/commerce-connections.store";
import * as stagingStore from "../infrastructure/store-order-staging.store";
import { CommerceConnectionNotFoundError } from "../domain/commerce-connection-errors";
import {
  StagedOrderNotFoundError,
  StagingReviewRefusalError,
} from "../domain/store-order-staging-errors";
import type { CommerceAdapter } from "../adapters/commerce-adapters";
import type { CommercePlatform } from "../domain/commerce-oauth";
import { openCommerceToken } from "../domain/commerce-oauth";
import { channelPortForConnection } from "./commerce-connections";

export interface FulfillmentWriteBackOutcome {
  readonly stagingId: string;
  readonly channelOrderId: string;
  readonly accepted: boolean;
  readonly reason: string | null;
  readonly invoiceId: string | null;
  readonly invoiceNo: string | null;
}

export class FulfillmentWriteBackService {
  constructor(
    private readonly adapters: ReadonlyMap<CommercePlatform, CommerceAdapter>,
    private readonly audit: AuditService,
  ) {}

  /**
   * Write the fulfillment back to the store. The floors:
   * - the staged row must be DRAFTED (a draft exists — the mapping is done);
   * - the linked invoice must be POSTED (the human already posted it — the
   *   fulfillment is real, never a fabricated shipment);
   * - the connection must be live (CONNECTED/TOKEN_EXPIRED — the health
   *   floor records the write-back's own outcome verbatim).
   */
  async writeBack(input: {
    readonly stagingId: string;
    /** The carrier's tracking number (optional — the carriers wave W-108 wires it). */
    readonly trackingNumber: string | null;
    readonly actorId: string | null;
  }): Promise<FulfillmentWriteBackOutcome> {
    const staged = await stagingStore.findStagedById(input.stagingId);
    if (staged === undefined) {
      throw new StagedOrderNotFoundError(input.stagingId);
    }
    if (staged.matchStatus !== "DRAFTED" || staged.draftInvoiceId === null) {
      throw new StagingReviewRefusalError(staged.id, [
        `the staged order is ${staged.matchStatus} — the write-back rides a mapped draft`,
      ]);
    }
    const connection = await connectionsStore.findConnectionById(staged.connectionId);
    if (connection === undefined) {
      throw new CommerceConnectionNotFoundError(staged.connectionId);
    }
    if (connection.status === "DISCONNECTED") {
      throw new StagingReviewRefusalError(staged.id, [
        `connection ${connection.connectionNo} is DISCONNECTED — re-connect before the write-back`,
      ]);
    }
    // The invoice must be POSTED (the human already posted it — the
    // fulfillment is real). A DRAFT/PENDING invoice refuses typed.
    const { requireTenantContext } = await import("../../../infra/db/tenant-context");
    const { sql } = await import("drizzle-orm");
    const tx = requireTenantContext().tx!;
    const invoiceRows = await tx.execute(
      sql`SELECT id, invoice_no AS "invoiceNo", status FROM sales_invoices WHERE id = ${staged.draftInvoiceId} LIMIT 1`,
    );
    const invoice = (invoiceRows.rows as unknown as { id: string; invoiceNo: string | null; status: string }[])[0];
    if (invoice === undefined || invoice.status !== "POSTED") {
      throw new StagingReviewRefusalError(staged.id, [
        `the linked invoice is ${invoice?.status ?? "missing"} — the write-back rides a POSTED invoice (the fulfillment is real)`,
      ]);
    }
    const adapter = this.adapters.get(connection.platform);
    if (adapter === undefined) {
      throw new CommerceConnectionNotFoundError(connection.id);
    }
    const accessToken = openCommerceToken({
      ciphertext: connection.accessTokenCiphertext,
      iv: connection.accessTokenIv,
      tag: connection.accessTokenTag,
    });
    const result = await adapter.writeFulfillment({
      accessToken,
      storeUrl: connection.storeUrl,
      channelOrderId: staged.channelOrderId,
      trackingNumber: input.trackingNumber,
    });
    // The REAL outcome on the connection's health floor (D-10's law) — a
    // refused write-back is a failed call, recorded verbatim.
    await connectionsStore.recordCallOutcome({
      connectionId: connection.id,
      ok: result.accepted,
      error: result.accepted ? null : result.reason ?? "the write-back was refused",
      authFailure: false,
    });
    await this.audit.record({
      action: "integrations.fulfillment_writeback",
      entityType: "store_order_staging",
      entityId: staged.id,
      actorId: input.actorId ?? undefined,
      after: {
        channelOrderId: staged.channelOrderId,
        invoiceId: invoice.id,
        invoiceNo: invoice.invoiceNo,
        accepted: result.accepted,
        reason: result.reason ?? null,
        trackingNumber: input.trackingNumber,
      },
    });
    return {
      stagingId: staged.id,
      channelOrderId: staged.channelOrderId,
      accepted: result.accepted,
      reason: result.reason ?? null,
      invoiceId: invoice.id,
      invoiceNo: invoice.invoiceNo,
    };
  }
}

/** The connection's channel port (the push job's own seam — the W-104 law). */
export function channelPortOf(
  connection: connectionsStore.CommerceConnectionRow,
  adapters: ReadonlyMap<CommercePlatform, CommerceAdapter>,
): ReturnType<CommerceAdapter["channelPortFor"]> {
  void channelPortForConnection;
  return channelPortForConnection(connection, adapters);
}
