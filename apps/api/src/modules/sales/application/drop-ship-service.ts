import { Inject, Injectable } from "@nestjs/common";
import { Decimal } from "@erp/domain-core";

import { AuditService } from "../../audit/api/audit";
import { PostingService } from "../../accounting/application/posting-service";
import type { JournalLineSpec, JournalSpec } from "../../accounting/domain/posting-engine/journal-spec";
// PHASE-060 (W-184 — T-11, D-12): the purchasing module's PUBLISHED api
// surface (the W-178 analytics-barrel precedent — the barrel formalized
// with this wave as its FIRST cross-module consumer): the drop-ship PO
// rides the EXISTING PurchaseOrderService plane — the same DRAFT →
// (BR-010 threshold ladder) → ISSUED lifecycle, the approved-vendor
// gate, the price floors, the numbering, and the audit every hand-written
// PO runs. NEVER a second PO path (D-12's own letter).
import { PurchaseOrderService } from "../../purchasing/api/purchasing";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import * as store from "../infrastructure/drop-ship.store";
import * as sStore from "../infrastructure/sales.store";
import type { DropShipLinkRow } from "../infrastructure/drop-ship.store";
import {
  DropShipInvalidError,
  DropShipNotFoundError,
  DropShipStateError,
} from "../domain/sales-errors";

/**
 * Drop-ship service (PHASE-060 W-184 — T-11; migration 0204 §1 + 0210 —
 * the master plan's D-12 shape, **golden G-76's own writer**): the
 * chain — an order line flagged DROP_SHIP generates its supplier PO
 * through the EXISTING purchasing plane, the supplier ship-confirm
 * posts THE G-76 COGS JOURNAL at exactly that moment, and the customer
 * billing binds the chain's last slot.
 *
 * **THE G-76 JOURNAL (the ship-confirm COGS timing — never at order,
 * never at billing):**
 *
 *   drop-ship ship-confirm (per link, source
 *   `drop_ship:{linkId}:ship_confirm`, INV-013 idempotent on the
 *   engine's (source, docId, operation) key):
 *     DR COGS (the purpose-mapped 5100 family — fail-closed
 *        PURPOSE_NOT_MAPPED through the engine's own resolution)
 *     CR DROP_SHIP_TRANSIT (the purpose-mapped 2196 marker — the 0210
 *        template row; existing tenants map once, fail-closed until
 *        then; the tenant-maps-once recovery)
 *   at round₄(link qty × the PO line's unit cost), entryDate = THE
 *   CONFIRM EVENT (the journal's date is the ship-confirm — the golden:
 *   the order date and the billing date stay DISTINCT on the audit
 *   chain, never conflated into the COGS timestamp).
 *
 * The transit leg is the honest drop-ship shape: no inventory row ever
 * lands in the tenant's own warehouse for a drop-ship line (D-12's
 * letter), so the credit rides the goods-in-transit liability until the
 * supplier invoice settles it through the standing AP plane.
 *
 * THE LADDER (the 0204 status floors' service mirrors): the link is born
 * PO_CREATED (its PO pair — the creation act IS the PO generation); the
 * ship-confirm requires PO_CREATED + an ISSUED PO (the tenant runs their
 * own purchasing workflow — submit → approve → issue — the drop-ship
 * chain never shortcuts the ladder); the billing bind requires SHIPPED +
 * a POSTED invoice whose line carries the link's own item; the cancel
 * refuses on the immutable shipped history. Every act is ONE ambient
 * UoW — a failure anywhere rolls the whole act back (zero residue, the
 * W-179 S2 lesson).
 */

const QTY_RE = /^\d+(\.\d{1,4})?$/;
const COST_RE = /^\d+(\.\d{1,6})?$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** round₄ half-up (the commission law — ONE rounding at the end). */
function money(value: Decimal): string {
  return value.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

@Injectable()
export class DropShipService {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(PostingService) private readonly posting: PostingService,
    @Inject(PurchaseOrderService) private readonly purchaseOrders: PurchaseOrderService,
  ) {}

  async list(filter: { status?: store.DropShipStatus; orderId?: string; limit: number }) {
    return store.listLinks(filter);
  }

  async find(id: string): Promise<DropShipLinkRow> {
    const link = await store.findLinkById(id);
    if (link === undefined) throw new DropShipNotFoundError(id);
    return link;
  }

  // -- the chain's first act: the link + its supplier PO (D-12) -----------------

  /**
   * The link's creation act IS the PO generation (ONE UoW): validate the
   * order line's own DROP_SHIP flag, mint the supplier PO DRAFT through
   * the EXISTING purchasing plane (the required supplier cost rides the
   * PO line — the drop-ship PO carries the supplier's price, never a
   * fabricated resolution), then land the link at PO_CREATED with both
   * ids. The supplier's existence + kind + status surface through the
   * purchasing plane's own typed errors (requireSupplier — never
   * re-implemented here).
   */
  async create(input: {
    orderLineId: string;
    supplierId: string;
    qty: string;
    /** REQUIRED (D-12): the drop-ship PO line carries the supplier's cost. */
    supplierUnitCost: string;
    expectedDate?: string | null;
    note?: string | null;
    noteAr?: string | null;
    actorId: string | null;
  }): Promise<DropShipLinkRow> {
    if (!QTY_RE.test(input.qty) || new Decimal(input.qty).lte(0)) {
      throw new DropShipInvalidError(
        `qty must be a positive decimal (≤ 4dp): ${input.qty} (the 0204 quantity floor)`,
      );
    }
    if (!COST_RE.test(input.supplierUnitCost) || new Decimal(input.supplierUnitCost).lt(0)) {
      throw new DropShipInvalidError(
        `supplierUnitCost must be a non-negative decimal (≤ 6dp): ${input.supplierUnitCost} — the drop-ship PO carries the supplier's price`,
      );
    }
    if (input.expectedDate !== undefined && input.expectedDate !== null && !DATE_RE.test(input.expectedDate)) {
      throw new DropShipInvalidError(`expectedDate must be an ISO date: ${String(input.expectedDate)}`);
    }
    const line = await sStore.findSalesOrderLineById(input.orderLineId);
    if (line === undefined) {
      // A7: no existence disclosure — unknown and foreign render identically.
      throw new DropShipInvalidError(
        `order line ${input.orderLineId} does not exist in this tenant`,
      );
    }
    if (line.fulfillmentMode !== "DROP_SHIP") {
      throw new DropShipInvalidError(
        `order line ${input.orderLineId} is not flagged DROP_SHIP — the drop-ship chain binds only a DROP_SHIP line (its fulfillment_mode reads ${line.fulfillmentMode})`,
      );
    }
    const order = await sStore.findSalesOrderById(line.orderId);
    if (order === undefined) {
      throw new DropShipInvalidError(`order line ${input.orderLineId} has no order in this tenant`);
    }
    if (new Decimal(input.qty).gt(new Decimal(line.qty))) {
      throw new DropShipInvalidError(
        `qty ${input.qty} exceeds the order line's qty ${line.qty} (line ${line.lineNo} of ${order.orderNo ?? order.id})`,
      );
    }
    // THE CURRENCY LAW (the honest arm): the drop-ship PO inherits the
    // ORDER's currency — a foreign-currency order requires the caller to
    // convert through the standing sales-order plane first (this chain
    // never fabricates a rate); the refusal names the currencies.
    const base = await ownTenantBaseCurrency();
    if (order.currencyCode !== base) {
      throw new DropShipInvalidError(
        `the drop-ship PO inherits the order's currency ${order.currencyCode} (base ${base}) — a foreign-currency order cannot ride the drop-ship chain (invoice the order in ${base} or settle the FX through the standing sales plane)`,
      );
    }
    const existing = await store.findLinkByOrderLineId(input.orderLineId);
    if (existing !== undefined) {
      throw new DropShipInvalidError(
        `order line ${input.orderLineId} already carries drop-ship link ${existing.id} (${existing.status}) — one link per order line (the 0204 UNIQUE per tenant)`,
      );
    }

    // THE SUPPLIER PO — the EXISTING plane (D-12: never a second PO path):
    // the order's branch + the order's currency (validated = the base),
    // today's order date, ONE line — the order line's item at the input
    // qty × the REQUIRED supplier cost.
    const po = await this.purchaseOrders.create({
      branchId: order.branchId,
      supplierId: input.supplierId,
      orderDate: new Date().toISOString().slice(0, 10),
      expectedDate: input.expectedDate ?? null,
      currencyCode: order.currencyCode,
      exchangeRate: null,
      note: `Drop-ship direct to customer — sales order ${order.orderNo ?? order.id} line ${line.lineNo}`,
      noteAr: `شحن مباشر إلى العميل — سطر أمر البيع ${line.lineNo}`,
      actorId: input.actorId,
      lines: [
        {
          itemId: line.itemId,
          qty: input.qty,
          unitPrice: input.supplierUnitCost,
          taxCodeId: null,
          note: `Drop-ship for sales order line ${line.lineNo}`,
        },
      ],
    });
    const poWithLines = await this.purchaseOrders.findWithLines(po.id);
    const poLine = poWithLines.lines.find((candidate) => candidate.lineNo === 1);
    if (poLine === undefined) {
      throw new DropShipStateError(
        `purchase order ${po.id} carries no first line — the drop-ship link cannot bind a PO pair`,
      );
    }

    const link = await store.insertLink({
      orderId: order.id,
      orderLineId: line.id,
      purchaseOrderId: po.id,
      poLineId: poLine.id,
      quantity: new Decimal(input.qty).toFixed(4),
      note: input.note ?? null,
      noteAr: input.noteAr ?? null,
      actorId: input.actorId,
    });
    await this.audit.record({
      action: "sales.drop_ship_created",
      entityType: "drop_ship_link",
      entityId: link.id,
      actorId: input.actorId ?? undefined,
      after: {
        orderId: order.id,
        orderLineId: line.id,
        purchaseOrderId: po.id,
        poLineId: poLine.id,
        qty: input.qty,
        supplierUnitCost: input.supplierUnitCost,
        status: link.status,
      },
    });
    return link;
  }

  // -- G-76: the ship-confirm COGS timing -------------------------------------

  /**
   * THE SHIP-CONFIRM (golden G-76's own act): the supplier shipped —
   * COGS is recognized AT THIS MOMENT. The PO must have reached ISSUED
   * through the tenant's own purchasing workflow (the chain never
   * shortcuts the ladder); the journal posts DR COGS · CR
   * DROP_SHIP_TRANSIT at round₄(link qty × the PO line's unit cost)
   * with **entryDate = the confirm event** (THE LAW — never the order
   * date, never the billing date), then the marks land (the confirm
   * timestamp + the journal id) — ONE UoW, zero residue on a failure
   * (the W-179 S2 lesson).
   */
  async shipConfirm(input: {
    id: string;
    /** THE G-76 TIMESTAMP (an ISO date — the journal's entry date). */
    confirmDate: string;
    actorId: string | null;
  }): Promise<DropShipLinkRow> {
    if (!DATE_RE.test(input.confirmDate)) {
      throw new DropShipInvalidError(`confirmDate must be an ISO date: ${input.confirmDate}`);
    }
    const link = await this.find(input.id);
    if (link.status !== "PO_CREATED") {
      throw new DropShipStateError(
        `drop-ship link ${input.id} is ${link.status} — only a PO_CREATED link can ship-confirm (a second confirm on a shipped link refuses; the ladder is PO_CREATED → SHIPPED → BILLED)`,
      );
    }
    const po = await this.purchaseOrders.find(link.purchaseOrderId!);
    if (po.status !== "ISSUED") {
      throw new DropShipStateError(
        `purchase order ${po.id} is ${po.status} — the drop-ship ship-confirm requires an ISSUED PO (run the purchasing workflow: submit → approve → issue)`,
      );
    }
    const poWithLines = await this.purchaseOrders.findWithLines(po.id);
    const poLine = poWithLines.lines.find((candidate) => candidate.id === link.poLineId);
    if (poLine === undefined) {
      throw new DropShipStateError(
        `PO line ${link.poLineId} not found on purchase order ${po.id} — the link's PO pair is broken`,
      );
    }
    const order = await sStore.findSalesOrderById(link.orderId);
    if (order === undefined) {
      throw new DropShipStateError(`the link's sales order ${link.orderId} no longer exists`);
    }
    const amount = money(new Decimal(link.quantity).times(new Decimal(poLine.unitPrice)));

    // THE G-76 JOURNAL — both legs purpose-mapped (fail-closed
    // PURPOSE_NOT_MAPPED through the engine's own resolution — the 0210
    // 2196 marker maps at provisioning; an existing tenant maps once).
    const journalLines: JournalLineSpec[] = [
      {
        purpose: "COGS",
        direction: "DEBIT",
        amount,
        itemId: poLine.itemId,
        memo: {
          en: `Drop-ship ship-confirm — order ${order.orderNo ?? order.id} line, PO ${po.orderNo ?? po.id}`,
          ar: `تأكيد شحن البيع من الباطن — أمر شراء ${po.orderNo ?? po.id}`,
        },
      },
      {
        purpose: "DROP_SHIP_TRANSIT",
        direction: "CREDIT",
        amount,
        itemId: poLine.itemId,
        memo: {
          en: `Drop-ship goods in transit — PO ${po.orderNo ?? po.id}`,
          ar: `بضاعة الشحن المباشر قيد التوصيل — أمر شراء ${po.orderNo ?? po.id}`,
        },
      },
    ];
    const spec: JournalSpec = {
      source: { docType: "drop_ship", docId: link.id, operation: "ship_confirm" },
      // THE LAW (G-76): the journal's date = the ship-confirm event —
      // never the order date, never the billing date.
      entryDate: input.confirmDate,
      description: {
        en: `Drop-ship COGS at supplier ship-confirm — order ${order.orderNo ?? order.id}`,
        ar: `تكلفة المبيعات عند تأكيد شحن المورد — أمر البيع ${order.orderNo ?? order.id}`,
      },
      currency: order.currencyCode,
      lines: journalLines,
    };
    const result = await this.posting.post(spec, { postedBy: input.actorId });

    await store.markShipped({
      id: link.id,
      shipConfirmedAt: input.confirmDate,
      cogsJournalId: result.journalEntryId,
    });
    await this.audit.record({
      action: "sales.drop_ship_ship_confirmed",
      entityType: "drop_ship_link",
      entityId: link.id,
      actorId: input.actorId ?? undefined,
      after: {
        shipConfirmedAt: input.confirmDate,
        cogsJournalId: result.journalEntryId,
        entryNo: result.entryNo,
        qty: link.quantity,
        unitCost: poLine.unitPrice,
        amount,
        purchaseOrderId: po.id,
        orderNo: order.orderNo ?? order.id,
      },
    });
    return this.find(link.id);
  }

  // -- the chain's last act: the customer billing bind (S-21) ------------------

  /**
   * The billing completion: the customer invoice's POSTED line binds the
   * chain's last slot. The invoice must be POSTED (billing DRAFTS never
   * touch the chain) and the line must carry the LINK's OWN item (the
   * order line's item — a wrong-item bind is a typed refusal, never a
   * silent link). The G-76 journal stays where the confirm put it — the
   * billing never rewrites the COGS timestamp.
   */
  async bindBilling(input: { id: string; invoiceLineId: string; actorId: string | null }): Promise<DropShipLinkRow> {
    const link = await this.find(input.id);
    if (link.status !== "SHIPPED") {
      throw new DropShipStateError(
        `drop-ship link ${input.id} is ${link.status} — only a SHIPPED link can bind its billing (the ladder is PO_CREATED → SHIPPED → BILLED)`,
      );
    }
    const invoiceLine = await sStore.findSalesInvoiceLineById(input.invoiceLineId);
    if (invoiceLine === undefined) {
      throw new DropShipInvalidError(
        `invoice line ${input.invoiceLineId} does not exist in this tenant`,
      );
    }
    const invoice = await sStore.findSalesInvoiceById(invoiceLine.invoiceId);
    if (invoice === undefined || invoice.status !== "POSTED") {
      throw new DropShipInvalidError(
        `invoice ${invoiceLine.invoiceId} is ${invoice?.status ?? "missing"} — the drop-ship billing bind requires a POSTED invoice`,
      );
    }
    const orderLine = await sStore.findSalesOrderLineById(link.orderLineId);
    if (orderLine === undefined) {
      throw new DropShipStateError(`the link's order line ${link.orderLineId} no longer exists`);
    }
    if (invoiceLine.itemId !== orderLine.itemId) {
      throw new DropShipInvalidError(
        `invoice line ${input.invoiceLineId} carries item ${invoiceLine.itemId} — the link's order line carries ${orderLine.itemId} (the billing bind requires the link's OWN item)`,
      );
    }
    await store.markBilled({ id: link.id, invoiceLineId: input.invoiceLineId });
    await this.audit.record({
      action: "sales.drop_ship_billing_bound",
      entityType: "drop_ship_link",
      entityId: link.id,
      actorId: input.actorId ?? undefined,
      after: {
        invoiceLineId: input.invoiceLineId,
        invoiceId: invoice.id,
        invoiceNo: invoice.invoiceNo,
        status: "BILLED",
      },
    });
    return this.find(link.id);
  }

  // -- the cancel law ----------------------------------------------------------

  /**
   * THE CANCEL LAW (the immutable shipped history): a cancel flips only
   * a pre-ship link (PENDING/PO_CREATED — the supplier never shipped);
   * a SHIPPED/BILLED chain is history — the explicit refusal, never an
   * idempotent silence.
   */
  async cancel(input: { id: string; reason: string; actorId: string | null }): Promise<DropShipLinkRow> {
    const link = await this.find(input.id);
    const cancelled = await store.cancelLink(link.id);
    if (!cancelled) {
      throw new DropShipStateError(
        `drop-ship link ${input.id} is ${link.status} — the shipped history is immutable (cancellable only before the ship-confirm)`,
      );
    }
    await this.audit.record({
      action: "sales.drop_ship_cancelled",
      entityType: "drop_ship_link",
      entityId: link.id,
      actorId: input.actorId ?? undefined,
      after: { reason: input.reason },
    });
    return this.find(link.id);
  }
}
