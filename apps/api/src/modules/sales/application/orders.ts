import { Inject, Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { NumberingService } from "../../accounting/application/numbering-service";
import { SelfApprovalBlockedError } from "../../accounting/domain/accounting-errors";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import * as store from "../infrastructure/sales.store";
import {
  EmptyDocumentError,
  OrderLineInvalidError,
  QuotationExpiredError,
  QuotationNotFoundError,
  SalesDocumentStateError,
  SalesOrderNotFoundError,
} from "../domain/sales-errors";
import { requireCustomer, requireSellableItem } from "./quotations";
import { AtpService } from "../../manufacturing/application/atp-service";
import { resolveSalesPriceTraced, salesLineNetAmount, PRICE_RE } from "./pricing";
// PHASE-051 (W-35 — T-08, 2026-11-25): BR-106's shared order gate — the
// trade module's documented-contract surface (the plain-function import
// shape, the treasury-store/ownTenantBaseCurrency precedent; never a
// module coupling). The create act consumes the SELECTION floor (a
// provided code must exist and be ACTIVE in the tenant's registry); the
// issue act consumes the MANDATE gate (the typed refusal at the order's
// own posting — D-10's own wording, the owner's ruling (ج) VERBATIM; the
// export leg rides the sales side).
import {
  assertIncotermSelection,
  assertTradeIncotermMandate,
} from "../../trade/infrastructure/trade-order-gate";

/**
 * Sales-order service (PHASE-012 T3; §2.2): DRAFT → PENDING_APPROVAL →
 * APPROVED → ISSUED (official SOR- number reserves at issue, BR-029) →
 * CLOSED / CANCELLED, mirroring the purchasing order discipline. Lines
 * carry the OPTIONAL soft stock reservation (PHASE-010 seam — holder_type
 * 'SALES_ORDER', expiry-honored, non-blocking: availability nets ACTIVE
 * rows, issue paths still enforce on-hand themselves). Quotation
 * acceptance converts into an order (same transaction, lines carried) —
 * BR-006: an expired quote never converts.
 */

const SOR_FORMAT = { prefix: "SOR", format: "SOR-{YYYY}-{SEQ:6}", docType: "sales_order" };

const QTY_RE = /^\d+(\.\d{1,6})?$/;

export interface OrderLineInput {
  itemId: string;
  qty: string;
  unitPrice: string | null;
  discountAmount: string | null;
  taxCodeId: string | null;
  description: string | null;
  descriptionAr: string | null;
  note: string | null;
  /** PHASE-060 (W-184 — 0210, D-12): the fulfillment axis — absent =
   * STANDARD (the default; the historical lines' own standing) | DROP_SHIP
   * (the flag the drop-ship chain binds — a supplier direct-ship PO +
   * the G-76 ship-confirm COGS timing). */
  fulfillmentMode?: "STANDARD" | "DROP_SHIP";
}

@Injectable()
export class SalesOrderService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    // The explicit token: the vitest transform emits no design:paramtypes,
    // so an undecorated param before a later @Inject punches an undefined
    // hole into Nest's token array (the 044 T-08 gate repair precedent).
    @Inject(NumberingService) private readonly numbering: NumberingService,
    @Inject(AtpService) private readonly atp: AtpService,
  ) {}

  async list(filter: { status?: string; customerId?: string; limit: number }) {
    return store.listSalesOrders(filter);
  }

  async find(id: string) {
    const order = await store.findSalesOrderById(id);
    if (order === undefined) throw new SalesOrderNotFoundError(id);
    return order;
  }

  async findWithLines(id: string) {
    const order = await this.find(id);
    return { ...order, lines: await store.listSalesOrderLines(id) };
  }

  /**
   * PHASE-043 (T-08, M-06/S-10): ATP-check one sales order line against
   * live supply at the order's warehouse and stamp the verdict — the
   * promise-date suggestion + the over-promise warning (atp_status SHORT
   * + the CTP atp_suggested_date). The hard exclusions (BR-080) live in
   * the ATP service (quarantined, reserved, consignment-owned never
   * promise); this method owns the sales-side stamp.
   *
   * THE PROTECTION STANDING (the PHASE-043 completion round, made
   * THREE-VALUED + QUANTIFIED by the 043 hard-review round — the
   * owner's directive): the verdict alone must NEVER be read as a
   * guaranteed promise. The answer carries the line's standing RELATIVE
   * TO THE REMAINING QTY (line qty − posted delivered):
   *   UNPROTECTED          — no allocation feeds the line: the verdict
   *                          is ADVISORY ONLY (unreserved sibling demand
   *                          does not reduce the basis, a later delivery
   *                          can take the stock first, a backorder
   *                          remains possible — never describe an
   *                          unallocated OK as a guarantee);
   *   PARTIALLY_PROTECTED  — an ACTIVE allocation covers PART of the
   *                          remaining qty: the covered part is held at
   *                          the issue choke point, the uncovered part
   *                          is exposed exactly as UNPROTECTED above;
   *   FULLY_PROTECTED      — the ACTIVE allocation(s) cover the FULL
   *                          remaining qty (its own reservation or its
   *                          MTO chain — stock the issue choke point
   *                          physically holds for the beneficiary).
   * The quantities ride the answer (remainingQty / protectedQty /
   * unprotectedQty) and the BILINGUAL advisory note states the standing
   * with its numbers verbatim — the promise-point surface renders them
   * as-is. A shortage NEVER blocks issuing a sales order (issue()
   * consults no ATP gate — the backorder stays a legal outcome).
   */
  async checkLineAtp(
    orderId: string,
    lineId: string,
    input: { promisedDate?: string | null; actorId: string | null },
  ): Promise<{
    line: store.SalesOrderLineRow;
    verdict: "OK" | "SHORT";
    availableNow: string;
    suggestedDate: string | null;
    protection: "UNPROTECTED" | "PARTIALLY_PROTECTED" | "FULLY_PROTECTED";
    remainingQty: string;
    reservedForLineQty: string;
    protectedQty: string;
    unprotectedQty: string;
    advisoryNote: { en: string; ar: string };
  }> {
    const order = await this.find(orderId);
    const lines = await store.listSalesOrderLines(orderId);
    const line = lines.find((candidate) => candidate.id === lineId);
    if (line === undefined) {
      throw new SalesOrderNotFoundError(`sales order line ${lineId} does not belong to order ${orderId}`);
    }
    // The line's protection standing: the qty of LIVE allocations feeding
    // THIS line — its own reservation (NEVER the id alone: the LIVE row
    // must match the line's item, the ORDER's warehouse, and the
    // beneficiary holder — the hard-review identity law) + its MTO chain
    // (the manufacturing application surface, identity-complete by
    // construction). This is the same entitlement the delivery post's
    // beneficiary allowance draws on — one definition everywhere.
    let reservedForLineQty = new Decimal(0);
    // The line's own reservation counts ONLY through the identity read
    // (live row + item + the ORDER's warehouse + the beneficiary holder
    // — one definition everywhere, reservation-identity.ts).
    const { liveOwnReservationForOrder } = await import("./reservation-identity");
    const ownRow = await liveOwnReservationForOrder({
      reservationId: line.reservationId,
      orderId,
      itemId: line.itemId,
      warehouseId: order.warehouseId,
    });
    if (ownRow !== null) {
      reservedForLineQty = reservedForLineQty.plus(new Decimal(ownRow.qty));
    }
    const { listActiveMtoReservationsForSalesLine } = await import(
      "../../manufacturing/application/production-order-service"
    );
    for (const mto of await listActiveMtoReservationsForSalesLine({
      salesOrderLineId: line.id,
      itemId: line.itemId,
      warehouseId: order.warehouseId,
    })) {
      reservedForLineQty = reservedForLineQty.plus(new Decimal(mto.qty));
    }
    // The standing is judged RELATIVE TO THE REMAINING qty — the part of
    // the line still to ship (line qty − the already-POSTED delivered
    // qty, floored at 0). A part-shipped line's standing answers for its
    // REMAINDER, not its original qty.
    const alreadyDelivered = new Decimal(
      await store.postedDeliveredQtyForOrderLine(line.id),
    );
    const remainingQty = Decimal.max(new Decimal(line.qty).minus(alreadyDelivered), new Decimal(0));
    const protectedQty = Decimal.min(reservedForLineQty, remainingQty);
    const unprotectedQty = remainingQty.minus(protectedQty);
    const protection:
      | "UNPROTECTED"
      | "PARTIALLY_PROTECTED"
      | "FULLY_PROTECTED" =
      reservedForLineQty.lessThanOrEqualTo(0)
        ? "UNPROTECTED"
        : reservedForLineQty.greaterThanOrEqualTo(remainingQty)
          ? "FULLY_PROTECTED"
          : "PARTIALLY_PROTECTED";
    const advisoryNote =
      protection === "FULLY_PROTECTED"
        ? {
            en: `Fully protected: an ACTIVE allocation of ${reservedForLineQty.toFixed(6)} covers the full remaining qty ${remainingQty.toFixed(6)} and the issue choke point holds it for the beneficiary — no other order or issue path may consume it without the permission-gated, audited release.`,
            ar: `محمي بالكامل: يوجد تخصيص نشط بمقدار ${reservedForLineQty.toFixed(6)} يغطي كامل الكمية المتبقية ${remainingQty.toFixed(6)} ونقطة الصرف تحجزه لمستفیده — لا يمكن لأي طلب آخر أو مسار صرف آخر استهلاكه دون فك حجز مصرّح به وموثّق تدقيقياً.`,
          }
        : protection === "PARTIALLY_PROTECTED"
          ? {
              en: `Partially protected: ${protectedQty.toFixed(6)} of the remaining ${remainingQty.toFixed(6)} is backed by an ACTIVE allocation the issue choke point holds for the beneficiary; the remaining ${unprotectedQty.toFixed(6)} is UNPROTECTED — advisory only, another delivery can take that stock first and a backorder remains possible for it. Reserve more (or link production) before treating the uncovered part as protected.`,
              ar: `محمي جزئيًا: ${protectedQty.toFixed(6)} من الكمية المتبقية ${remainingQty.toFixed(6)} مسنودة بتخصيص نشط تحجزه نقطة الصرف لمستفیده، بينما ${unprotectedQty.toFixed(6)} المتبقية غير محمية — نتيجة استرشادية فقط، يمكن لسند تسليم آخر أخذ هذا المخزون أولاً ويبقى تأجيل الطلب (backorder) ممكناً لها. احجز المزيد (أو اربط إنتاجاً) قبل اعتبار الجزء غير المغطى محمياً.`,
            }
          : {
              en: `Advisory only — unprotected: no allocation protects this line yet, so the verdict is guidance, not a guarantee; the full remaining qty ${remainingQty.toFixed(6)} is exposed — another delivery can take the stock first and a backorder remains possible. Reserve the line (or link production to it) before treating the promise as protected.`,
              ar: `استرشادي فقط — غير محمي: لا يوجد تخصيص يحمي هذا البند بعد، فالنتيجة إرشادية وليست ضماناً؛ الكمية المتبقية بالكامل ${remainingQty.toFixed(6)} معرّضة — يمكن لسند تسليم آخر أخذ المخزون أولاً ويبقى تأجيل الطلب (backorder) ممكناً. احجز البند (أو اربط إنتاجاً به) قبل اعتبار الوعد محمياً.`,
            };

    const result = await this.atp.check({
      itemId: line.itemId,
      warehouseId: order.warehouseId,
      qty: line.qty,
      date: input.promisedDate ?? order.expectedDate ?? null,
    });
    await store.updateOrderLineAtp({
      lineId,
      promisedDate: input.promisedDate ?? order.expectedDate ?? null,
      atpStatus: result.verdict,
      atpSuggestedDate: result.suggestedDate,
    });
    await this.audit.record({
      action: "sales.sales_order_line.atp_checked",
      entityType: "sales_order",
      entityId: orderId,
      actorId: input.actorId ?? undefined,
      after: {
        lineId,
        verdict: result.verdict,
        availableNow: result.availableNow,
        suggestedDate: result.suggestedDate,
        protection,
        remainingQty: remainingQty.toFixed(6),
        reservedForLineQty: reservedForLineQty.toFixed(6),
        protectedQty: protectedQty.toFixed(6),
        unprotectedQty: unprotectedQty.toFixed(6),
      },
    });
    return {
      line: (await store.listSalesOrderLines(orderId)).find((candidate) => candidate.id === lineId)!,
      verdict: result.verdict,
      availableNow: result.availableNow,
      suggestedDate: result.suggestedDate,
      protection,
      remainingQty: remainingQty.toFixed(6),
      reservedForLineQty: reservedForLineQty.toFixed(6),
      protectedQty: protectedQty.toFixed(6),
      unprotectedQty: unprotectedQty.toFixed(6),
      advisoryNote,
    };
  }

  async create(input: {
    branchId: string;
    customerId: string;
    salesRepId: string | null;
    warehouseId: string;
    quotationId: string | null;
    orderDate: string;
    expectedDate: string | null;
    currencyCode: string;
    exchangeRate: string | null;
    /** PHASE-051 (W-35 — T-08, BR-106): the order's Incoterms selection
     * (validated against the tenant's registry at create — the selector's
     * own floor) + the explicit import/export marker (the mandate's second
     * trigger arm). */
    incotermCode?: string | null;
    tradeDirection?: "IMPORT" | "EXPORT" | null;
    /** PHASE-060 (W-182 — T-09, 0209, D-10): the TRANSIENT resolution
     * axis — the channel-price layer feeds from it (the traced ladder
     * probes the governed registry); the evidence lands in the frozen
     * line trace, NO column on orders (the order binds nothing — the
     * invoice is the one place the axis binds a row). */
    salesChannelId?: string | null;
    note: string | null;
    noteAr: string | null;
    actorId: string | null;
    reserve: boolean;
    lines: readonly OrderLineInput[];
  }) {
    if (input.lines.length === 0) throw new EmptyDocumentError("sales order");
    await requireCustomer(input.customerId);
    const base = await ownTenantBaseCurrency();
    if (input.currencyCode !== base && (input.exchangeRate === null || Number(input.exchangeRate) <= 0)) {
      throw new OrderLineInvalidError(
        `order in ${input.currencyCode} requires a positive exchange rate (base ${base})`,
      );
    }
    // PHASE-051 (W-35 — T-08): THE SELECTION FLOOR (the selector's own
    // engine arm): a provided code must exist and be ACTIVE in the
    // tenant's registry — the typed refusals name the code (unknown /
    // retired); a null selection passes (the mandate fires at the order's
    // own posting, never at create — D-10's own boundary). The code rides
    // the row as SNAPSHOT data (the create froze the choice; a later
    // registry retirement never rewrites a posted order).
    const incotermCode =
      input.incotermCode === undefined || input.incotermCode === null
        ? null
        : input.incotermCode.trim().toUpperCase();
    await assertIncotermSelection(incotermCode);
    const { InventoryModule } = await import("../../inventory/inventory.module");
    void InventoryModule;
    const inventoryStore = await import("../../inventory/infrastructure/inventory.store");
    const warehouse = await inventoryStore.findWarehouseById(input.warehouseId);
    if (warehouse === undefined) {
      throw new OrderLineInvalidError(`warehouse ${input.warehouseId} does not exist in this tenant`);
    }

    let totalNet = new Decimal(0);
    type SoStoreLine = Parameters<typeof store.insertSalesOrder>[0]["lines"][number];
    const storeLines: SoStoreLine[] = [];
    for (const line of input.lines) {
      await requireSellableItem(line.itemId);
      let unitPrice = line.unitPrice;
      // PHASE-060 (W-180 — T-07, D-08): the traced ladder — the breadcrumb
      // frozen into the order line (0208); explicitly-priced lines carry no
      // trace (the caller's own price is the provenance).
      let priceTrace: unknown = null;
      if (unitPrice === null) {
        const resolved = await resolveSalesPriceTraced({
          customerId: input.customerId,
          itemId: line.itemId,
          qty: line.qty,
          // PHASE-060 (W-182 — T-09): the channel-price layer's axis (the
          // transient feed; null = the un-scoped ladder).
          salesChannelId: input.salesChannelId ?? null,
        });
        unitPrice = resolved.unitPrice;
        priceTrace = resolved.trace;
        if (resolved.source === "MANUAL" && Number(unitPrice) === 0) {
          throw new OrderLineInvalidError(
            `item ${line.itemId} has no resolvable price — provide unitPrice explicitly (BR-003)`,
          );
        }
      }
      if (!PRICE_RE.test(unitPrice) || Number(unitPrice) < 0) {
        throw new OrderLineInvalidError(`line unit price must be a non-negative decimal (≤ 6dp): ${unitPrice}`);
      }
      if (!QTY_RE.test(line.qty) || Number(line.qty) <= 0) {
        throw new OrderLineInvalidError(`line qty must be positive (≤ 6dp): ${line.qty}`);
      }
      const discount = line.discountAmount ?? "0";
      const net = salesLineNetAmount(line.qty, unitPrice, discount);
      totalNet = totalNet.plus(new Decimal(net));
      storeLines.push({
        itemId: line.itemId,
        description: line.description,
        descriptionAr: line.descriptionAr,
        qty: new Decimal(line.qty).toFixed(6),
        unitPrice: new Decimal(unitPrice).toFixed(6),
        discountAmount: new Decimal(discount).toFixed(4),
        taxCodeId: line.taxCodeId,
        netAmount: net,
        taxAmount: "0.0000",
        note: line.note,
        priceTrace,
        // PHASE-060 (W-184 — 0210, D-12): the fulfillment axis rides the
        // create (the one place the flag is set — the drop-ship chain
        // binds ONLY a line flagged DROP_SHIP; absent = STANDARD).
        fulfillmentMode: line.fulfillmentMode ?? "STANDARD",
      });
    }
    const totalNetS = totalNet.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);

    const created = await store.insertSalesOrder({
      branchId: input.branchId,
      customerId: input.customerId,
      salesRepId: input.salesRepId,
      warehouseId: input.warehouseId,
      quotationId: input.quotationId,
      orderDate: input.orderDate,
      expectedDate: input.expectedDate,
      currencyCode: input.currencyCode,
      exchangeRate: input.exchangeRate,
      incotermCode,
      tradeDirection: input.tradeDirection ?? null,
      note: input.note,
      noteAr: input.noteAr,
      actorId: input.actorId,
      totalNet: totalNetS,
      totalTax: "0.0000",
      totalGross: totalNetS,
      lines: storeLines,
    });

    // Optional soft reservations (T3): one row per line, expiry-honored.
    if (input.reserve) {
      const reservationService = await import("../../inventory/application/reservation-service");
      const svc = new reservationService.ReservationService(this.audit);
      let lineNo = 0;
      for (const line of storeLines) {
        lineNo += 1;
        const orderLineId = (
          await store.listSalesOrderLines(created.id)
        ).find((row) => row.lineNo === lineNo)!.id;
        const reservation = await svc.create({
          itemId: line.itemId,
          warehouseId: input.warehouseId,
          qty: line.qty,
          holderType: "SALES_ORDER",
          holderId: created.id,
          expiresAt: input.expectedDate !== null ? `${input.expectedDate}T23:59:59Z` : null,
          note: `SOR line ${lineNo}`,
          actorId: input.actorId,
        });
        await store.setOrderLineReservation(orderLineId, reservation.id);
      }
    }

    await this.audit.record({
      action: "sales.order_created",
      entityType: "sales_order",
      entityId: created.id,
      actorId: input.actorId ?? undefined,
      after: { customerId: input.customerId, totalNet: totalNetS, reserved: input.reserve },
    });
    return created;
  }

  /** Quotation accept/convert (BR-006): order created + quote ACCEPTED, one transaction. */
  async acceptQuotation(input: {
    quotationId: string;
    warehouseId: string;
    expectedDate: string | null;
    note: string | null;
    actorId: string | null;
    reserve: boolean;
  }) {
    const quotation = await store.findQuotationById(input.quotationId);
    if (quotation === undefined) throw new QuotationNotFoundError(input.quotationId);
    if (quotation.status !== "SENT") {
      throw new SalesDocumentStateError(
        `quotation ${input.quotationId} is ${quotation.status} — only SENT quotations convert`,
      );
    }
    // BR-006: expiry re-verified at the accept boundary (the sweep may lag).
    if (quotation.validUntil < new Date().toISOString().slice(0, 10)) {
      throw new QuotationExpiredError({ id: input.quotationId, validUntil: quotation.validUntil });
    }
    const lines = await store.listQuotationLines(input.quotationId);
    const order = await this.create({
      branchId: quotation.branchId,
      customerId: quotation.customerId,
      salesRepId: quotation.salesRepId,
      warehouseId: input.warehouseId,
      quotationId: quotation.id,
      orderDate: new Date().toISOString().slice(0, 10),
      expectedDate: input.expectedDate,
      currencyCode: quotation.currencyCode,
      exchangeRate: quotation.exchangeRate,
      note: input.note,
      noteAr: null,
      actorId: input.actorId,
      reserve: input.reserve,
      lines: lines.map((line) => ({
        itemId: line.itemId,
        qty: line.qty,
        unitPrice: line.unitPrice,
        discountAmount: line.discountAmount,
        taxCodeId: line.taxCodeId,
        description: line.description,
        descriptionAr: line.descriptionAr,
        note: null,
      })),
    });
    await store.updateQuotationStatus({
      id: quotation.id,
      status: "ACCEPTED",
      actorId: input.actorId,
      convertedOrderId: order.id,
    });
    await this.audit.record({
      action: "sales.quotation_accepted",
      entityType: "quotation",
      entityId: quotation.id,
      actorId: input.actorId ?? undefined,
      after: { convertedOrderId: order.id },
    });
    return { quotation: await store.findQuotationById(quotation.id), order };
  }

  async submit(id: string, actorId: string | null) {
    const order = await this.find(id);
    if (order.status !== "DRAFT") {
      throw new SalesDocumentStateError(
        `sales order ${id} is ${order.status} — only DRAFT orders submit`,
      );
    }
    await store.updateSalesOrderStatus({ id, status: "PENDING_APPROVAL", actorId });
    return this.find(id);
  }

  async approve(id: string, actorId: string | null) {
    const order = await this.find(id);
    if (order.status !== "PENDING_APPROVAL" && order.status !== "DRAFT") {
      throw new SalesDocumentStateError(
        `sales order ${id} is ${order.status} — only DRAFT/PENDING_APPROVAL orders approve`,
      );
    }
    if (order.createdBy !== null && order.createdBy === actorId) {
      throw new SelfApprovalBlockedError();
    }
    await store.updateSalesOrderStatus({ id, status: "APPROVED", actorId });
    await this.audit.record({
      action: "sales.order_approved",
      entityType: "sales_order",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { totalGross: order.totalGross },
    });
    return this.find(id);
  }

  /** Issue (the official SOR- number reserves here — BR-029). */
  async issue(id: string, actorId: string | null) {
    const order = await this.find(id);
    // PHASE-051 (W-35 — T-08): BR-106'S MANDATE GATE at the order's OWN
    // POSTING (the issue act is the SO's posting — the official number
    // and the issuance land together; D-10's own wording: the typed
    // refusal naming the order + the missing field, ZERO residue — the
    // number never reserves on a refused act). The gate is the shared
    // order-gate surface (the trade module's documented contract — the
    // flag probe + the trigger fold + the typed refusal, zero parallel
    // computation); with the trade flag OFF the gate is silent (the
    // declared neutral zero's own reading).
    await assertTradeIncotermMandate({
      docType: "sales_order",
      orderId: order.id,
      orderNo: order.orderNo,
      currencyCode: order.currencyCode,
      tradeDirection:
        order.tradeDirection === "IMPORT" || order.tradeDirection === "EXPORT"
          ? order.tradeDirection
          : null,
      incotermCode: order.incotermCode,
    });
    if (order.status !== "APPROVED") {
      throw new SalesDocumentStateError(
        `sales order ${id} is ${order.status} — approval precedes issue`,
      );
    }
    const year = order.orderDate.slice(0, 4);
    const acquired = await this.numbering.reserve({
      docType: SOR_FORMAT.docType,
      branchId: order.branchId,
      periodKey: year,
      format: SOR_FORMAT.format,
      prefix: SOR_FORMAT.prefix,
      year,
    });
    await store.updateSalesOrderStatus({ id, status: "ISSUED", actorId, orderNo: acquired.number });
    await this.numbering.bind(SOR_FORMAT.docType, acquired.number, id);
    await this.audit.record({
      action: "sales.order_issued",
      entityType: "sales_order",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { orderNo: acquired.number, totalGross: order.totalGross },
    });
    return this.find(id);
  }

  async close(id: string, actorId: string | null) {
    // THE ROUND-4 SERIALIZATION PROTOCOL: the locked header read FIRST —
    // the sales_orders header row is the serialization point between the
    // order's terminations (cancel/close — mutually, through this lock)
    // and the MTO completion's dead-line guard read (the planning store's
    // findSalesOrderStatusByLine locks the same row from the completion
    // side). Holding it from BEFORE the status check to the UoW's commit
    // means: a completion that already passed its guard read has its
    // holder COMMITTED before this close's release loop runs (the loop
    // sees it and releases it — created-then-settled, never an orphan);
    // a close that gets here first forces the completion's guard read to
    // wait and read the post-close status (LINKED_ORDER_CLOSED — the
    // holder is never created); and a racing cancel fails with the typed
    // state error here instead of overwriting the winner's status.
    const order = await store.lockSalesOrderHeader(id);
    if (order === undefined) throw new SalesOrderNotFoundError(id);
    if (order.status !== "ISSUED") {
      throw new SalesDocumentStateError(
        `sales order ${id} is ${order.status} — only ISSUED orders close`,
      );
    }
    await store.updateSalesOrderStatus({ id, status: "CLOSED", actorId });
    await this.releaseOrderReservations(id, actorId);
    await this.audit.record({
      action: "sales.order_closed",
      entityType: "sales_order",
      entityId: id,
      actorId: actorId ?? undefined,
    });
    return this.find(id);
  }

  async cancel(id: string, reason: string, actorId: string | null) {
    // THE ROUND-4 SERIALIZATION PROTOCOL (the close comment's contract,
    // verbatim): the locked header read FIRST — the row is shared with
    // the completion's dead-line guard and with every other termination.
    // Pre-fix this was a plain read: a cancel could commit inside the
    // completion's guard-read→holder-creation window (the owner's round-4
    // proof — the order ended CANCELLED with an ACTIVE MTO holder nobody
    // could ever settle), and a racing close could overwrite the cancel's
    // status (both effects landed). The lock closes both doors.
    const order = await store.lockSalesOrderHeader(id);
    if (order === undefined) throw new SalesOrderNotFoundError(id);
    if (order.status === "CLOSED" || order.status === "CANCELLED") {
      throw new SalesDocumentStateError(
        `sales order ${id} is ${order.status} — only open orders cancel`,
      );
    }
    await store.updateSalesOrderStatus({ id, status: "CANCELLED", actorId, cancelReason: reason });
    await this.releaseOrderReservations(id, actorId);
    await this.audit.record({
      action: "sales.order_cancelled",
      entityType: "sales_order",
      entityId: id,
      actorId: actorId ?? undefined,
      after: { reason },
    });
    return this.find(id);
  }

  /**
   * Release EVERY reservation an order's termination touches (cancel /
   * close — the 043-audit round-2 item-1 fix): the LINES' OWN
   * reservations AND the MTO reservations FEEDING those lines (G-49's
   * PRODUCTION_ORDER holders — the made-for-order stock of the linked,
   * completed MOs). A cancelled/closed order ships nothing more, so its
   * coverage retires entirely: the made-for-order stock returns to the
   * FREE pool (the physical stock stays on-hand for disposition — a
   * business decision on re-ordering/scrapping, never a leaked ACTIVE
   * holder reducing availability forever). Pre-fix only the lines' own
   * rows released; the MTO holders leaked.
   */
  async releaseOrderReservations(orderId: string, actorId: string | null): Promise<void> {
    const order = await store.findSalesOrderById(orderId);
    const lines = await store.listSalesOrderLines(orderId);
    if (order === undefined) return;
    const reservationService = await import("../../inventory/application/reservation-service");
    const svc = new reservationService.ReservationService(this.audit);
    // The MTO chain's application surface (the deliveries.ts settlement
    // precedent — never another module's store).
    const { listActiveMtoReservationsForSalesLine } = await import(
      "../../manufacturing/application/production-order-service"
    );
    // The order-line identity read (the joint review round's law — one
    // definition everywhere, reservation-identity.ts).
    const { liveOwnReservationForOrder } = await import("./reservation-identity");
    for (const line of lines) {
      // (a) The line's OWN reservation — identity-verified, NEVER the id
      // alone (the joint review round, 2026-11-15): a rogue or stale
      // link (a third party's beneficiary row, a dead row) is SKIPPED —
      // another order's cancellation must never release someone else's
      // coverage — and the stale link still clears.
      if (line.reservationId !== null) {
        const own = await liveOwnReservationForOrder({
          reservationId: line.reservationId,
          orderId,
          itemId: line.itemId,
          warehouseId: order.warehouseId,
        });
        if (own !== null) {
          await svc.release(own.id, actorId);
        }
        await store.setOrderLineReservation(line.id, null);
      }
      // (b) The MTO reservations feeding this line (the completion-only
      // holders — nothing exists for an in-progress/cancelled MO).
      const feeding = await listActiveMtoReservationsForSalesLine({
        salesOrderLineId: line.id,
        itemId: line.itemId,
        warehouseId: order.warehouseId,
      });
      for (const mto of feeding) {
        const current = await svc.find(mto.id);
        if (current.status !== "ACTIVE") continue; // a concurrent settle won
        await svc.release(mto.id, actorId);
        if (line.reservationId === mto.id) {
          await store.setOrderLineReservation(line.id, null);
        }
      }
    }
  }
}
