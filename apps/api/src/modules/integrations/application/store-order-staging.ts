/**
 * PHASE-056 (W-105 — T-10, D-11, dated 2026-12-06): THE STORE ORDER STAGING
 * — the money's honest landing rail:
 *
 * - THE IMPORT (the Idempotency-Key batch discipline carried verbatim —
 *   the PHASE-023 T8 law): the pull through the connection's channel port
 *   (the W-104 seam — the unsealed credential never leaves this module);
 *   each order UPSERTS BY THE NATURAL KEY (connection, channel order id):
 *   a NEW order inserts PENDING then runs the match; a re-import with
 *   UNCHANGED financials is skipped (idempotent); a re-import with CHANGED
 *   financials flags CONFLICT with the previous payload preserved in
 *   conflict_detail (the SERVER-DECISION policy, ADR-0012 — never
 *   last-write-wins).
 * - THE ITEM MATCH RULES (D-11's ladder): SKU-exact (confidence 1.0) →
 *   barcode-exact (0.9) → name+price fallback (0.6 — the item's own name
 *   exact + the base price exact; a name match with a drifting price is
 *   0.4 — BELOW the floor, the queue); the CONFIDENCE FLOOR is the
 *   documented constant 0.6. THE NEVER-AUTO-POST FLOOR: any line below the
 *   floor lands the row REVIEW — the mapping to a draft REFUSES until a
 *   human decides; an all-matched row lands MATCHED stamped by the import
 *   actor (the session-plane import IS the operator's batch act — the
 *   audit + the import response disclose the summary; POSTING remains a
 *   separate human act on the draft itself). A SYSTEM-CONTEXT import
 *   (actor null) never stamps MATCHED — the row queues REVIEW (the
 *   conservative floor, never a fabricated human review).
 * - THE REVIEW QUEUE + THE RESOLUTION: the operator resolves every
 *   unmatched line to an item (the human decision) → MATCHED with the
 *   resolving human's stamps.
 * - THE DRAFT MAPPING through the EXISTING sales-invoice service (never
 *   a parallel writer): MATCHED → a CREDIT DRAFT (the order's own lines +
 *   prices; the operator's customer + branch decisions) → DRAFTED with
 *   the draft-invoice link. A DRAFTED row is still a DRAFT: posting is a
 *   human act through the invoice's own submit path.
 */
import { Decimal } from "decimal.js";
import { sql } from "drizzle-orm";

import { requireTenantContext } from "../../../infra/db/tenant-context";
import { AuditService } from "../../audit/api/audit";
import { SalesInvoiceService, type InvoiceLineInput } from "../../sales/application/invoices";
import { type ChannelOrder } from "../../sales/adapters/commerce/commerce-port";
import { channelPortForConnection } from "./commerce-connections";
import * as connectionsStore from "../infrastructure/commerce-connections.store";
import type { CommerceAdapter } from "../adapters/commerce-adapters";
import * as store from "../infrastructure/store-order-staging.store";
import {
  StagedOrderNotFoundError,
  StagingConflictRefusalError,
  StagingCurrencyRateRequiredError,
  StagingResolutionInvalidError,
  StagingReviewRefusalError,
} from "../domain/store-order-staging-errors";
import { CommerceConnectionNotFoundError } from "../domain/commerce-connection-errors";
import type { CommercePlatform } from "../domain/commerce-oauth";

/**
 * The confidence floor (the documented constant — 0.6: the name+price
 * fallback's own confidence; anything below queues for review).
 */
export const STAGING_CONFIDENCE_FLOOR = 0.6;
/** The ladder's own scores (SKU exact the strongest, name+price the floor). */
export const CONFIDENCE_SKU_EXACT = 1.0;
export const CONFIDENCE_BARCODE_EXACT = 0.9;
export const CONFIDENCE_NAME_PRICE = 0.6;
export const CONFIDENCE_NAME_PRICE_DRIFT = 0.4;

export type StagingMatchRule =
  | "SKU_EXACT"
  | "BARCODE_EXACT"
  | "NAME_PRICE"
  | "MANUAL"
  | "UNMATCHED";

export interface LineMatchResult {
  readonly lineIndex: number;
  readonly sku: string;
  readonly qty: number;
  readonly unitPrice: string;
  readonly name: string | null;
  readonly rule: StagingMatchRule;
  readonly confidence: number;
  readonly itemId: string | null;
  readonly itemSku: string | null;
}

/** The match summary's own shape (the review queue's data, the DATA-SLOT law). */
export interface MatchSummary {
  readonly floor: number;
  readonly lines: readonly LineMatchResult[];
}

/** The line's platform name from the raw payload (the name+price arm's input). */
export function rawLineName(raw: Readonly<Record<string, unknown>>, lineIndex: number): string | null {
  const items = raw["items"] ?? raw["line_items"] ?? raw["order_lines"];
  if (!Array.isArray(items)) {
    return null;
  }
  const line = items[lineIndex];
  if (typeof line !== "object" || line === null) {
    return null;
  }
  const record = line as Record<string, unknown>;
  const name = record["name"] ?? record["title"] ?? record["product_name"];
  return typeof name === "string" && name.length > 0 ? name : null;
}

/** The financial fingerprint (the PHASE-023 canonical form, key-order safe). */
export function financialFingerprint(order: ChannelOrder): string {
  const items = [...order.items]
    .map((item) => `${item.sku}:${item.qty}:${item.unitPrice}`)
    .sort()
    .join("|");
  return `${order.total}::${order.currencyCode}::${items}`;
}

export interface ImportOutcome {
  readonly pulled: number;
  readonly imported: number;
  readonly skipped: number;
  readonly conflicts: number;
  readonly matched: number;
  readonly reviewQueued: number;
}

export class StoreOrderStagingService {
  constructor(
    private readonly adapters: ReadonlyMap<CommercePlatform, CommerceAdapter>,
    private readonly salesInvoices: SalesInvoiceService,
    private readonly audit: AuditService,
  ) {}

  /**
   * THE IMPORT — one pull batch through the connection's channel port.
   * The Idempotency-Key batch discipline: the batch key rides every staged
   * row (the batch's own audit trail); the pull resumes from the
   * connection's cursor (the sync state's own resume point).
   */
  async importOrders(input: {
    readonly connectionId: string;
    /** The batch's own Idempotency-Key (the PHASE-023 discipline). */
    readonly batchKey: string;
    readonly actorId: string | null;
  }): Promise<ImportOutcome> {
    const connection = await connectionsStore.findConnectionById(input.connectionId);
    if (connection === undefined) {
      throw new CommerceConnectionNotFoundError(input.connectionId);
    }
    if (connection.status === "DISCONNECTED") {
      throw new StagingReviewRefusalError(connection.id, [
        `connection ${connection.connectionNo} is DISCONNECTED — re-connect before importing`,
      ]);
    }
    const port = channelPortForConnection(connection, this.adapters);
    const { orders, nextCursor } = await port.pullOrders(connection.lastSyncCursor);
    let imported = 0;
    let skipped = 0;
    let conflicts = 0;
    let matched = 0;
    let reviewQueued = 0;
    for (const order of orders) {
      const existing = await store.findStagedByNaturalKey(connection.id, order.channelOrderId);
      if (existing !== undefined) {
        const prior = existing.raw as unknown as ChannelOrder;
        if (existing.matchStatus === "CONFLICT") {
          // An unresolved conflict swallows the re-import as another
          // conflict signal (counts, no data change — the human decides).
          conflicts += 1;
          continue;
        }
        if (financialFingerprint(prior) === financialFingerprint(order)) {
          skipped += 1;
          continue;
        }
        // Financial drift on re-import → SERVER-DECISION conflict.
        await store.markStagedConflict(existing.id, {
          previous: existing.raw,
          incoming: { ...(order.raw ?? {}), ...(order as unknown as Record<string, unknown>) },
          financialFingerprintBefore: financialFingerprint(prior),
          financialFingerprintIncoming: financialFingerprint(order),
        });
        conflicts += 1;
        continue;
      }
      const summary = await this.matchOrderLines(order);
      const allMatched =
        input.actorId !== null &&
        summary.lines.every(
          (line) => line.itemId !== null && line.confidence >= STAGING_CONFIDENCE_FLOOR,
        );
      const staged = await store.insertStagedOrder({
        connectionId: connection.id,
        channelOrderId: order.channelOrderId,
        orderDate: order.orderDate,
        currencyCode: order.currencyCode,
        totalAmount: order.total,
        customerName: order.customerName,
        raw: { ...(order.raw ?? {}), ...(order as unknown as Record<string, unknown>) },
        matchStatus: "PENDING",
        matchSummary: summary as unknown as Record<string, unknown>,
        idempotencyKey: input.batchKey,
      });
      // The 0166 CHECK's own law: MATCHED requires the reviewed stamps. A
      // session-plane import (actor present) stamps them — the operator's
      // batch act; a system-context import (actor null) NEVER stamps —
      // the row queues REVIEW (the conservative floor).
      if (allMatched) {
        await store.resolveStagedMatch({
          stagingId: staged.id,
          matchSummary: summary as unknown as Record<string, unknown>,
          reviewedBy: input.actorId,
        });
        matched += 1;
      } else {
        await store.markStagedReview(staged.id);
        reviewQueued += 1;
      }
      imported += 1;
    }
    // The connection's own resume point (the cursor + the last successful pull).
    await connectionsStore.updateLastSync(connection.id, nextCursor);
    await this.audit.record({
      action: "integrations.store_orders_imported",
      entityType: "store_order_staging",
      entityId: connection.id,
      actorId: input.actorId ?? undefined,
      after: {
        connectionNo: connection.connectionNo,
        batchKey: input.batchKey,
        pulled: orders.length,
        imported,
        skipped,
        conflicts,
        matched,
        reviewQueued,
      },
    });
    return { pulled: orders.length, imported, skipped, conflicts, matched, reviewQueued };
  }

  /** The review queue surface (the DATA-SLOT law — the operator's board). */
  async list(filter: {
    readonly connectionId?: string;
    readonly matchStatus?: string;
    readonly limit?: number;
  }): Promise<readonly store.StagedOrderRow[]> {
    return store.listStagedOrders({
      connectionId: filter.connectionId,
      matchStatus: filter.matchStatus,
      limit: filter.limit ?? 200,
    });
  }

  async getStagedOrder(id: string): Promise<store.StagedOrderRow> {
    const row = await store.findStagedById(id);
    if (row === undefined) {
      throw new StagedOrderNotFoundError(id);
    }
    return row;
  }

  /**
   * THE RESOLUTION — the human decision: every line below the floor (or
   * unmatched) maps to exactly one item; the row transitions REVIEW →
   * MATCHED with the resolving human's stamps.
   */
  async resolveMatch(input: {
    readonly stagingId: string;
    readonly lineMatches: readonly { readonly lineIndex: number; readonly itemId: string }[];
    readonly actorId: string | null;
  }): Promise<store.StagedOrderRow> {
    const staged = await this.getStagedOrder(input.stagingId);
    if (staged.matchStatus === "CONFLICT") {
      throw new StagingConflictRefusalError(staged.id);
    }
    if (staged.matchStatus === "MATCHED" || staged.matchStatus === "DRAFTED") {
      throw new StagingResolutionInvalidError(
        `staged order ${staged.id} is already matched (${staged.matchStatus}) — only REVIEW/PENDING rows resolve`,
      );
    }
    if (staged.matchStatus !== "REVIEW" && staged.matchStatus !== "PENDING") {
      throw new StagingReviewRefusalError(staged.id, []);
    }
    if (input.actorId === null) {
      throw new StagingResolutionInvalidError("the match resolution requires a human actor (never a system stamp)");
    }
    const summary = (staged.matchSummary ?? { floor: STAGING_CONFIDENCE_FLOOR, lines: [] }) as unknown as MatchSummary;
    const lines = [...summary.lines];
    for (const resolution of input.lineMatches) {
      const line = lines.find((candidate) => candidate.lineIndex === resolution.lineIndex);
      if (line === undefined) {
        throw new StagingResolutionInvalidError(`line ${resolution.lineIndex} is not in the staged order`);
      }
      if (line.itemId !== null && line.confidence >= STAGING_CONFIDENCE_FLOOR) {
        throw new StagingResolutionInvalidError(
          `line ${resolution.lineIndex} is already matched (rule ${line.rule}) — only the below-floor lines resolve`,
        );
      }
    }
    for (const resolution of input.lineMatches) {
      const item = await this.requireItem(resolution.itemId);
      const index = lines.findIndex((candidate) => candidate.lineIndex === resolution.lineIndex);
      const prior = lines[index]!;
      lines[index] = {
        ...prior,
        rule: "MANUAL",
        confidence: 1.0,
        itemId: item.id,
        itemSku: item.sku,
      };
    }
    const resolvedSummary: MatchSummary = { floor: STAGING_CONFIDENCE_FLOOR, lines };
    if (resolvedSummary.lines.some((line) => line.itemId === null)) {
      throw new StagingResolutionInvalidError(
        "the resolution left lines unmatched — every below-floor line needs exactly one item id",
      );
    }
    await store.resolveStagedMatch({
      stagingId: staged.id,
      matchSummary: resolvedSummary as unknown as Record<string, unknown>,
      reviewedBy: input.actorId,
    });
    await this.audit.record({
      action: "integrations.store_order_match_resolved",
      entityType: "store_order_staging",
      entityId: staged.id,
      actorId: input.actorId,
      after: { channelOrderId: staged.channelOrderId, resolvedLines: input.lineMatches.length },
    });
    return this.getStagedOrder(staged.id);
  }

  /**
   * THE DRAFT MAPPING through the EXISTING sales-invoice service (never a
   * parallel writer): MATCHED → a CREDIT DRAFT with the order's own lines
   * and prices → DRAFTED with the draft link. REVIEW/PENDING refuse typed
   * (the never-auto-post floor); CONFLICT refuses typed (ADR-0012). A
   * DRAFTED row is still a DRAFT: posting is a human act.
   */
  async mapToDraft(input: {
    readonly stagingId: string;
    readonly customerId: string;
    readonly branchId?: string;
    readonly exchangeRate?: string | null;
    readonly actorId: string | null;
  }): Promise<store.StagedOrderRow> {
    const staged = await this.getStagedOrder(input.stagingId);
    if (staged.matchStatus === "CONFLICT") {
      throw new StagingConflictRefusalError(staged.id);
    }
    if (staged.matchStatus === "DRAFTED") {
      // Idempotent: the mapped draft already exists (the recorded link).
      return staged;
    }
    if (staged.matchStatus !== "MATCHED") {
      // The never-auto-post floor: an unmatched SKU's row REFUSES.
      const summary = (staged.matchSummary ?? { floor: STAGING_CONFIDENCE_FLOOR, lines: [] }) as unknown as MatchSummary;
      const unmatched = summary.lines.filter((line) => line.itemId === null).map((line) => line.sku);
      throw new StagingReviewRefusalError(staged.id, unmatched);
    }
    const base = await this.tenantBaseCurrency();
    if (staged.currencyCode !== base && (input.exchangeRate === null || input.exchangeRate === undefined)) {
      throw new StagingCurrencyRateRequiredError(staged.currencyCode, base);
    }
    const summary = (staged.matchSummary ?? { floor: STAGING_CONFIDENCE_FLOOR, lines: [] }) as unknown as MatchSummary;
    const lines: InvoiceLineInput[] = summary.lines
      .filter((line) => line.itemId !== null)
      .map((line) => ({
        itemId: line.itemId,
        accountId: null,
        deliveryLineId: null,
        description: `Store order line ${line.sku}`,
        descriptionAr: null,
        qty: String(line.qty),
        unitPrice: line.unitPrice,
        discountAmount: null,
        taxCodeId: null,
        batchId: null,
        serialIds: null,
        note: null,
      }));
    const branchId = input.branchId ?? (await this.primaryBranchId());
    const invoice = await this.salesInvoices.create({
      branchId,
      customerId: input.customerId,
      salesRepId: null,
      kind: "CREDIT",
      invoiceDate: staged.orderDate.slice(0, 10),
      dueDate: null,
      currencyCode: staged.currencyCode,
      exchangeRate: staged.currencyCode !== base ? (input.exchangeRate ?? null) : null,
      orderId: null,
      deliveryId: null,
      warehouseId: null,
      cashAccountId: null,
      note: `Store order ${staged.channelOrderId} — staged import`,
      noteAr: null,
      actorId: input.actorId,
      lines,
    });
    await store.markStagedDrafted(staged.id, invoice.id);
    await this.audit.record({
      action: "integrations.store_order_mapped_draft",
      entityType: "store_order_staging",
      entityId: staged.id,
      actorId: input.actorId ?? undefined,
      after: {
        channelOrderId: staged.channelOrderId,
        draftInvoiceId: invoice.id,
        draftInvoiceNo: invoice.invoiceNo,
      },
    });
    return this.getStagedOrder(staged.id);
  }

  // -- the match ladder (D-11) ---------------------------------------------------

  /** Run the ladder for every line (the pure scoring + the item probes). */
  async matchOrderLines(order: ChannelOrder): Promise<MatchSummary> {
    const lines: LineMatchResult[] = [];
    for (let index = 0; index < order.items.length; index += 1) {
      const item = order.items[index]!;
      lines.push(await this.matchLine(order, index, item));
    }
    return { floor: STAGING_CONFIDENCE_FLOOR, lines };
  }

  private async matchLine(
    order: ChannelOrder,
    index: number,
    item: { sku: string; qty: number; unitPrice: string },
  ): Promise<LineMatchResult> {
    const name = rawLineName(order.raw ?? {}, index);
    const base: Omit<LineMatchResult, "rule" | "confidence" | "itemId" | "itemSku"> = {
      lineIndex: index + 1,
      sku: item.sku,
      qty: item.qty,
      unitPrice: item.unitPrice,
      name,
    };
    // 1. SKU exact — the strongest arm.
    if (item.sku.length > 0) {
      const bySku = await this.findItemBySku(item.sku);
      if (bySku !== undefined) {
        return {
          ...base,
          rule: "SKU_EXACT",
          confidence: CONFIDENCE_SKU_EXACT,
          itemId: bySku.id,
          itemSku: bySku.sku,
        };
      }
    }
    // 2. Barcode exact.
    if (item.sku.length > 0) {
      const byBarcode = await this.findItemByBarcode(item.sku);
      if (byBarcode !== undefined) {
        return {
          ...base,
          rule: "BARCODE_EXACT",
          confidence: CONFIDENCE_BARCODE_EXACT,
          itemId: byBarcode.id,
          itemSku: byBarcode.sku,
        };
      }
    }
    // 3. The name+price fallback: the item's own name exact + the base
    // price exact → the floor; a name match with a drifting price is
    // BELOW the floor (the queue — a human decides).
    if (name !== null) {
      const byName = await this.findItemByName(name);
      if (byName !== undefined) {
        const priceExact =
          byName.basePrice !== null &&
          new Decimal(byName.basePrice).eq(new Decimal(item.unitPrice));
        return {
          ...base,
          rule: "NAME_PRICE",
          confidence: priceExact ? CONFIDENCE_NAME_PRICE : CONFIDENCE_NAME_PRICE_DRIFT,
          itemId: priceExact ? byName.id : null,
          itemSku: byName.sku,
        };
      }
    }
    return { ...base, rule: "UNMATCHED", confidence: 0, itemId: null, itemSku: null };
  }

  // -- the item probes (the 0027 cross-module existence-read precedent) --------

  private async requireItem(itemId: string): Promise<{ id: string; sku: string }> {
    const item = await this.findItemById(itemId);
    if (item === undefined) {
      throw new StagingResolutionInvalidError(`item ${itemId} does not exist in this tenant`);
    }
    return item;
  }

  private async findItemById(itemId: string): Promise<{ id: string; sku: string } | undefined> {
    const rows = await tenantTx().execute(
      sql`SELECT id, sku FROM items WHERE id = ${itemId} AND deleted_at IS NULL LIMIT 1`,
    );
    return (rows.rows as unknown as { id: string; sku: string }[])[0];
  }

  private async findItemBySku(sku: string): Promise<{ id: string; sku: string } | undefined> {
    const rows = await tenantTx().execute(
      sql`SELECT id, sku FROM items WHERE sku = ${sku} AND deleted_at IS NULL LIMIT 1`,
    );
    return (rows.rows as unknown as { id: string; sku: string }[])[0];
  }

  private async findItemByBarcode(code: string): Promise<{ id: string; sku: string } | undefined> {
    const rows = await tenantTx().execute(
      sql`SELECT i.id, i.sku FROM items i
          JOIN barcodes b ON b.item_id = i.id
          WHERE b.code = ${code} AND i.deleted_at IS NULL
          LIMIT 1`,
    );
    return (rows.rows as unknown as { id: string; sku: string }[])[0];
  }

  private async findItemByName(
    name: string,
  ): Promise<{ id: string; sku: string; basePrice: string | null } | undefined> {
    const rows = await tenantTx().execute(
      sql`SELECT id, sku, base_price AS "basePrice" FROM items
          WHERE lower(name) = lower(${name}) AND deleted_at IS NULL
          LIMIT 1`,
    );
    return (rows.rows as unknown as { id: string; sku: string; basePrice: string | null }[])[0];
  }

  private async tenantBaseCurrency(): Promise<string> {
    const rows = await tenantTx().execute(
      sql`SELECT base_currency AS "baseCurrency" FROM tenants WHERE id = erp.current_tenant_id()`,
    );
    return (rows.rows as unknown as { baseCurrency: string }[])[0]!.baseCurrency;
  }

  private async primaryBranchId(): Promise<string> {
    const rows = await tenantTx().execute(
      sql`SELECT id FROM branches WHERE deleted_at IS NULL ORDER BY (code = 'MAIN') DESC, code ASC LIMIT 1`,
    );
    const row = (rows.rows as unknown as { id: string }[])[0];
    if (row === undefined) {
      throw new StagingResolutionInvalidError("the tenant has no branch — the draft needs one");
    }
    return row.id;
  }
}

function tenantTx() {
  return requireTenantContext().tx!;
}
