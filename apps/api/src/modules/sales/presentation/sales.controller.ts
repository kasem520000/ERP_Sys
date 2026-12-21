import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { QuotationService } from "../application/quotations";
import { SalesOrderService } from "../application/orders";
import { DeliveryNoteService } from "../application/deliveries";
import { SalesInvoiceService } from "../application/invoices";
import { CreditNoteService } from "../application/credit-notes";
import { SalesReallocationService } from "../application/reallocations";
import { ArQueriesService } from "../application/ar-queries";
import { SalesRepService, InvoiceOverdueService } from "../application/reps";
import { creditCheckPreview } from "../application/credit-limits";
import { tafqeetOnScreenLine } from "../../localization/application/tafqeet-on-screen";
import {
  attachValues,
  customFieldsPayloadSchema,
  mergeValuesInto,
  persistValues,
  validateValues,
} from "../../configuration/api";

/**
 * Sales routes (PHASE-012 §4; matrix §3.2): every route is
 * permission-guarded (the exact seeded matrix keys), Idempotency-Key'd by
 * the global POST guard, and returns the success envelope. Foreign or
 * unknown ids are 404-shaped (A7 — no existence disclosure). Risky keys
 * (invoice approve/post with override, credit-note post, re-allocations)
 * are approval-separated + audited server-side.
 *
 * Receipts themselves (the money leg) ride the PHASE-008 treasury routes
 * (`/api/v1/treasury/receipts` — already keyed sales.receipts.*); this
 * controller adds the AR-specific surfaces: re-allocations, AR
 * aging/statements/open items, the credit-check preview, and the
 * invoice.overdue scan.
 */

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "ISO date");
const QTY = z.string().regex(/^\d+(\.\d{1,6})?$/, "positive decimal (≤ 6dp)");
const PRICE = z.string().regex(/^\d+(\.\d{1,6})?$/, "non-negative decimal (≤ 6dp)");
const MONEY = z.string().regex(/^\d+(\.\d{1,4})?$/, "positive decimal");
const RATE = z.string().regex(/^\d+(\.\d{1,8})?$/, "positive rate").nullable().optional();
const UUID = z.string().uuid();

const quoteLineSchema = z.object({
  itemId: UUID,
  qty: QTY,
  unitPrice: PRICE.nullable().optional(),
  discountAmount: MONEY.nullable().optional(),
  taxCodeId: UUID.nullable().optional(),
  description: z.string().min(1).max(300).nullable().optional(),
  descriptionAr: z.string().min(1).max(300).nullable().optional(),
  note: z.string().min(1).max(300).nullable().optional(),
});

const createQuoteSchema = z.object({
  branchId: UUID,
  customerId: UUID,
  salesRepId: UUID.nullable().optional(),
  quoteDate: DATE,
  validUntil: DATE.nullable().optional(),
  currencyCode: z.string().length(3),
  exchangeRate: RATE,
  /** PHASE-060 (W-182 — T-09, 0209, D-10): the transient resolution
   * axis — feeds the traced ladder's channel-price layer; the evidence
   * lands in the frozen line trace, no column on the quote. */
  salesChannelId: UUID.nullable().optional(),
  note: z.string().min(1).max(500).nullable().optional(),
  noteAr: z.string().min(1).max(500).nullable().optional(),
  lines: z.array(quoteLineSchema).min(1).max(200),
});

const orderLineSchema = z.object({
  itemId: UUID,
  qty: QTY,
  unitPrice: PRICE.nullable().optional(),
  discountAmount: MONEY.nullable().optional(),
  taxCodeId: UUID.nullable().optional(),
  description: z.string().min(1).max(300).nullable().optional(),
  descriptionAr: z.string().min(1).max(300).nullable().optional(),
  note: z.string().min(1).max(300).nullable().optional(),
  // PHASE-060 (W-184 — T-11, 0210, D-12): the fulfillment axis — absent =
  // STANDARD (the default every historical line rides) | DROP_SHIP (the
  // flag the drop-ship chain binds at W-184's own five routes).
  fulfillmentMode: z.enum(["STANDARD", "DROP_SHIP"]).optional(),
});

const createOrderSchema = z.object({
  branchId: UUID,
  customerId: UUID,
  salesRepId: UUID.nullable().optional(),
  warehouseId: UUID,
  quotationId: UUID.nullable().optional(),
  orderDate: DATE,
  expectedDate: DATE.nullable().optional(),
  currencyCode: z.string().length(3),
  exchangeRate: RATE,
  note: z.string().min(1).max(500).nullable().optional(),
  noteAr: z.string().min(1).max(500).nullable().optional(),
  reserve: z.boolean().optional(),
  // PHASE-051 (W-35 — T-08, BR-106): the order's Incoterms selection (the
  // registry code — validated against the tenant's registry at create, the
  // selector's own floor) + the explicit import/export marker (the
  // mandate's second trigger arm — the export leg rides the sales side).
  // No PATCH surface: the selection rides create (the 0124 additive
  // columns; the mandate fires at the order's own posting — the issue act).
  incotermCode: z
    .string()
    .regex(/^[A-Z0-9]{2,8}$/, "2…8 uppercase letters/digits (the 0120 registry floor)")
    .nullable()
    .optional(),
  tradeDirection: z.enum(["IMPORT", "EXPORT"]).nullable().optional(),
  /** PHASE-060 (W-182 — T-09, 0209, D-10): the transient resolution
   * axis — feeds the traced ladder's channel-price layer; the evidence
   * lands in the frozen line trace, no column on the order. */
  salesChannelId: UUID.nullable().optional(),
  lines: z.array(orderLineSchema).min(1).max(200),
});

const deliveryLineSchema = z.object({
  orderLineId: UUID.nullable().optional(),
  itemId: UUID,
  qty: QTY,
  unitPrice: PRICE.nullable().optional(),
  discountAmount: MONEY.nullable().optional(),
  batchId: UUID.nullable().optional(),
  serialIds: z.array(UUID).nullable().optional(),
  description: z.string().min(1).max(300).nullable().optional(),
  descriptionAr: z.string().min(1).max(300).nullable().optional(),
  note: z.string().min(1).max(300).nullable().optional(),
});

const createDeliverySchema = z
  .object({
    branchId: UUID,
    customerId: UUID,
    salesRepId: UUID.nullable().optional(),
    orderId: UUID.nullable().optional(),
    warehouseId: UUID,
    deliveryDate: DATE,
    currencyCode: z.string().length(3),
    // PHASE-060 (W-183 — T-10, 0204, D-11): the delivery scheduling
    // metadata — the promised day + the HH:MM[:SS] delivery window;
    // logistics metadata only, never journal axes (no posting-behavior
    // change; absent/null keeps the note unscheduled — older clients
    // unaffected).
    scheduledDate: DATE.nullable().optional(),
    windowFrom: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/).nullable().optional(),
    windowTo: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/).nullable().optional(),
    note: z.string().min(1).max(500).nullable().optional(),
    noteAr: z.string().min(1).max(500).nullable().optional(),
    lines: z.array(deliveryLineSchema).min(1).max(200),
  })
  .superRefine((value, ctx) => {
    // PHASE-060 (W-183 — T-10, 0204, D-11): the window-shape mirror of the
    // 0204 CHECK `ck_delivery_notes_window_shape` (window_to >= window_from)
    // at the request's own floor — the API refuses a malformed window with
    // a 422 BEFORE any tenant write; the DB CHECK stays the last-line law.
    // Both components are zero-padded fixed-width strings, so the
    // lexicographic compare IS the temporal compare.
    if (
      value.windowFrom !== null &&
      value.windowFrom !== undefined &&
      value.windowTo !== null &&
      value.windowTo !== undefined &&
      value.windowTo < value.windowFrom
    ) {
      ctx.addIssue({
        code: "custom",
        message: "window_to must not precede window_from (the delivery window's shape)",
      });
    }
  });

const invoiceLineSchema = z.object({
  itemId: UUID.nullable().optional(),
  accountId: UUID.nullable().optional(),
  deliveryLineId: UUID.nullable().optional(),
  description: z.string().min(1).max(300).nullable().optional(),
  descriptionAr: z.string().min(1).max(300).nullable().optional(),
  qty: QTY,
  unitPrice: PRICE,
  discountAmount: MONEY.nullable().optional(),
  taxCodeId: UUID.nullable().optional(),
  batchId: UUID.nullable().optional(),
  serialIds: z.array(UUID).nullable().optional(),
  note: z.string().min(1).max(300).nullable().optional(),
  /** PHASE-068 (W-321 — T-03, migration 0267 §4): THE DEFERRAL AUTHORING —
   * a flagged line's billed amount routes to the DEFERRED_REVENUE
   * liability at posting (never the revenue account) and links its own
   * release schedule authored in the same create act. The terms ride
   * the line (the schedule is their persistence — the schema carries
   * no terms columns); the service floors the flag-without-terms shape
   * and the accrual-family entitlement. Older clients ignore both —
   * absent = an ordinary revenue line, exactly as before. */
  isDeferred: z.boolean().optional(),
  deferral: z
    .object({
      rule: z.enum([
        "RATABLY_OVER_PERIODS",
        "BY_MILESTONES",
        "BY_DELIVERABLES",
        "STRAIGHT_LINE_UNITS",
      ]),
      startDate: DATE,
      endDate: DATE,
      lines: z
        .array(
          z.object({
            label: z.string().min(1).max(200),
            labelAr: z.string().min(1).max(200).nullable().optional(),
            weight: z.string().min(1).max(24).optional(),
            units: z.string().min(1).max(24).optional(),
            dueDate: DATE,
          }),
        )
        .optional(),
    })
    .optional(),
});

const createInvoiceSchema = z.object({
  branchId: UUID,
  customerId: UUID,
  salesRepId: UUID.nullable().optional(),
  kind: z.enum(["CASH", "CREDIT"]),
  invoiceDate: DATE,
  dueDate: DATE.nullable().optional(),
  currencyCode: z.string().length(3),
  exchangeRate: RATE,
  orderId: UUID.nullable().optional(),
  deliveryId: UUID.nullable().optional(),
  warehouseId: UUID.nullable().optional(),
  cashAccountId: UUID.nullable().optional(),
  /** PHASE-031 (0042 — healthcare claim-ref light extension, read-compat
   * per CONFIGURATION_ENGINE §4 governance): `insured` is the payer
   * selection (insurance billing selected); `claimRef` the external
   * insurer claim reference (varchar(64), never a document number,
   * ADR-0006). Older clients ignore both — absent = self-pay. */
  insured: z.boolean().optional(),
  claimRef: z.string().min(1).max(64).nullable().optional(),
  /** PHASE-060 (W-182 — T-09, 0209, D-10): the governed registry binding
   * for NEW documents (the 0203 §3 sales_channels row the invoice binds
   * by id — existence + active validated at the service; absent/null
   * keeps the legacy `channel` text axis, older clients unaffected). */
  salesChannelId: UUID.nullable().optional(),
  note: z.string().min(1).max(500).nullable().optional(),
  noteAr: z.string().min(1).max(500).nullable().optional(),
  lines: z.array(invoiceLineSchema).min(1).max(200),
  // PHASE-036 (ADR-0019): typed custom-field values validate BEFORE the
  // DRAFT insert (zero partial writes) and persist in the same ambient
  // UoW; documents are post-only — no PATCH surface, values ride create.
  customFields: customFieldsPayloadSchema.optional(),
});

const creditLineSchema = z.object({
  invoiceLineId: UUID,
  qty: QTY,
  unitPrice: PRICE.nullable().optional(),
  discountAmount: MONEY.nullable().optional(),
  taxCodeId: UUID.nullable().optional(),
  returnToStock: z.boolean().optional(),
  batchId: UUID.nullable().optional(),
  serialIds: z.array(UUID).nullable().optional(),
  description: z.string().min(1).max(300).nullable().optional(),
  descriptionAr: z.string().min(1).max(300).nullable().optional(),
  note: z.string().min(1).max(300).nullable().optional(),
});

const createCreditSchema = z.object({
  branchId: UUID,
  salesRepId: UUID.nullable().optional(),
  invoiceId: UUID,
  noteDate: DATE,
  note: z.string().min(1).max(500).nullable().optional(),
  noteAr: z.string().min(1).max(500).nullable().optional(),
  lines: z.array(creditLineSchema).min(1).max(200),
});

const reallocationSchema = z.object({
  receiptId: UUID,
  reason: z.string().min(1).max(300),
  lines: z
    .array(
      z.object({
        fromOpenItemId: UUID.nullable().optional(),
        toOpenItemId: UUID.nullable().optional(),
        amount: MONEY,
      }),
    )
    .min(1)
    .max(50),
});

const reasonSchema = z.object({ reason: z.string().min(1).max(300) });
const creditCheckSchema = z.object({ documentAmount: MONEY.optional() });

@Controller("/api/v1/sales")
export class SalesController {
  constructor(
    @Inject(QuotationService) private readonly quotations: QuotationService,
    @Inject(SalesOrderService) private readonly orders: SalesOrderService,
    @Inject(DeliveryNoteService) private readonly deliveries: DeliveryNoteService,
    @Inject(SalesInvoiceService) private readonly invoices: SalesInvoiceService,
    @Inject(CreditNoteService) private readonly notes: CreditNoteService,
    @Inject(SalesReallocationService) private readonly reallocations: SalesReallocationService,
    @Inject(ArQueriesService) private readonly arQueries: ArQueriesService,
    @Inject(SalesRepService) private readonly reps: SalesRepService,
    @Inject(InvoiceOverdueService) private readonly overdue: InvoiceOverdueService,
  ) {}

  // -- quotations (BR-006) ------------------------------------------------------

  @Get("quotations")
  @RequirePermissions("sales.quotations.view")
  listQuotations(
    @Query("status") status?: string,
    @Query("customerId") customerId?: string,
    @Query("limit") limit?: string,
  ) {
    return envelope(
      this.quotations.list({
        status,
        customerId,
        limit: z.coerce.number().int().min(1).max(500).parse(limit ?? 100),
      }),
    );
  }

  @Get("quotations/:id")
  @RequirePermissions("sales.quotations.view")
  getQuotation(@Param("id") id: string) {
    return envelope(this.quotations.findWithLines(id));
  }

  @Post("quotations")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("sales.quotations.create")
  async createQuotation(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createQuoteSchema.parse(body);
    return envelope(
      this.quotations.create({
        ...input,
        salesRepId: input.salesRepId ?? null,
        validUntil: input.validUntil ?? null,
        exchangeRate: input.exchangeRate ?? null,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
        lines: input.lines.map((line) => ({
          itemId: line.itemId,
          qty: line.qty,
          unitPrice: line.unitPrice ?? null,
          discountAmount: line.discountAmount ?? null,
          taxCodeId: line.taxCodeId ?? null,
          description: line.description ?? null,
          descriptionAr: line.descriptionAr ?? null,
          note: line.note ?? null,
        })),
      }),
    );
  }

  @Post("quotations/:id/send")
  @RequirePermissions("sales.quotations.approve")
  sendQuotation(@Req() request: Request, @Param("id") id: string) {
    const identity = requireIdentity(request);
    return envelope(this.quotations.send(id, identity.userId));
  }

  @Post("quotations/:id/reject")
  @RequirePermissions("sales.quotations.approve")
  rejectQuotation(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const identity = requireIdentity(request);
    const { reason } = z.object({ reason: z.string().min(1).max(300).nullable().optional() }).parse(body ?? {});
    return envelope(this.quotations.reject(id, reason ?? null, identity.userId));
  }

  @Post("quotations/:id/cancel")
  @RequirePermissions("sales.quotations.create")
  cancelQuotation(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const { reason } = reasonSchema.parse(body);
    return envelope(this.quotations.cancel(id, reason, identity.userId));
  }

  @Post("quotations/:id/accept")
  @RequirePermissions("sales.quotations.convert")
  acceptQuotation(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = z
      .object({
        warehouseId: UUID,
        expectedDate: DATE.nullable().optional(),
        note: z.string().min(1).max(500).nullable().optional(),
        reserve: z.boolean().optional(),
      })
      .parse(body);
    return envelope(
      this.orders.acceptQuotation({
        quotationId: id,
        warehouseId: input.warehouseId,
        expectedDate: input.expectedDate ?? null,
        note: input.note ?? null,
        actorId: identity.userId,
        reserve: input.reserve ?? false,
      }),
    );
  }

  @Post("quotations/:id/convert")
  @RequirePermissions("sales.quotations.convert")
  convertQuotation(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    return this.acceptQuotation(request, id, body);
  }

  @Post("quotations/sweep-expired")
  @RequirePermissions("sales.quotations.approve")
  sweepExpired(@Req() request: Request) {
    const identity = requireIdentity(request);
    return envelope(this.quotations.sweepExpired(identity.userId));
  }

  // -- sales orders --------------------------------------------------------------

  @Get("sales-orders")
  @RequirePermissions("sales.orders.view")
  listOrders(
    @Query("status") status?: string,
    @Query("customerId") customerId?: string,
    @Query("limit") limit?: string,
  ) {
    return envelope(
      this.orders.list({
        status,
        customerId,
        limit: z.coerce.number().int().min(1).max(500).parse(limit ?? 100),
      }),
    );
  }

  @Get("sales-orders/:id")
  @RequirePermissions("sales.orders.view")
  getOrder(@Param("id") id: string) {
    return envelope(this.orders.findWithLines(id));
  }

  @Post("sales-orders")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("sales.orders.create")
  createOrder(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createOrderSchema.parse(body);
    return envelope(
      this.orders.create({
        ...input,
        salesRepId: input.salesRepId ?? null,
        quotationId: input.quotationId ?? null,
        expectedDate: input.expectedDate ?? null,
        exchangeRate: input.exchangeRate ?? null,
        incotermCode: input.incotermCode ?? null,
        tradeDirection: input.tradeDirection ?? null,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
        reserve: input.reserve ?? false,
        lines: input.lines.map((line) => ({
          itemId: line.itemId,
          qty: line.qty,
          unitPrice: line.unitPrice ?? null,
          discountAmount: line.discountAmount ?? null,
          taxCodeId: line.taxCodeId ?? null,
          description: line.description ?? null,
          descriptionAr: line.descriptionAr ?? null,
          note: line.note ?? null,
          // PHASE-060 (W-184 — 0210, D-12): the fulfillment axis rides
          // the create (absent = the STANDARD default).
          fulfillmentMode: line.fulfillmentMode,
        })),
      }),
    );
  }

  @Post("sales-orders/:id/submit")
  @RequirePermissions("sales.orders.create")
  submitOrder(@Req() request: Request, @Param("id") id: string) {
    const identity = requireIdentity(request);
    return envelope(this.orders.submit(id, identity.userId));
  }

  /** PHASE-043 (T-08, M-06/S-10): ATP-check one line — the promise-date
   * suggestion + the over-promise warning stamped on the line (the ATP
   * engine's hard exclusions — BR-080 — apply). */
  @Post("sales-orders/:id/lines/:lineId/atp")
  @RequirePermissions("sales.orders.view")
  checkLineAtp(
    @Req() request: Request,
    @Param("id") id: string,
    @Param("lineId") lineId: string,
    @Body() body: unknown,
  ) {
    const identity = requireIdentity(request);
    const input = z
      .object({ promisedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "ISO date").nullable().optional() })
      .parse(body ?? {});
    return envelope(
      this.orders.checkLineAtp(id, lineId, {
        promisedDate: input.promisedDate ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Post("sales-orders/:id/approve")
  @RequirePermissions("sales.orders.approve")
  approveOrder(@Req() request: Request, @Param("id") id: string) {
    const identity = requireIdentity(request);
    return envelope(this.orders.approve(id, identity.userId));
  }

  @Post("sales-orders/:id/issue")
  @RequirePermissions("sales.orders.approve")
  issueOrder(@Req() request: Request, @Param("id") id: string) {
    const identity = requireIdentity(request);
    return envelope(this.orders.issue(id, identity.userId));
  }

  @Post("sales-orders/:id/close")
  @RequirePermissions("sales.orders.approve")
  closeOrder(@Req() request: Request, @Param("id") id: string) {
    const identity = requireIdentity(request);
    return envelope(this.orders.close(id, identity.userId));
  }

  @Post("sales-orders/:id/cancel")
  @RequirePermissions("sales.orders.create")
  cancelOrder(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const { reason } = reasonSchema.parse(body);
    return envelope(this.orders.cancel(id, reason, identity.userId));
  }

  // -- delivery notes (BR-007 flow A; G-03) ----------------------------------------

  @Get("delivery-notes")
  @RequirePermissions("sales.deliveries.view")
  listDeliveries(
    @Query("status") status?: string,
    @Query("customerId") customerId?: string,
    @Query("orderId") orderId?: string,
    @Query("limit") limit?: string,
  ) {
    return envelope(
      this.deliveries.list({
        status,
        customerId,
        orderId,
        limit: z.coerce.number().int().min(1).max(500).parse(limit ?? 100),
      }),
    );
  }

  @Get("delivery-notes/:id")
  @RequirePermissions("sales.deliveries.view")
  getDelivery(@Param("id") id: string) {
    return envelope(this.deliveries.findWithLines(id));
  }

  @Post("delivery-notes")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("sales.deliveries.create")
  createDelivery(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createDeliverySchema.parse(body);
    return envelope(
      this.deliveries.create({
        ...input,
        salesRepId: input.salesRepId ?? null,
        orderId: input.orderId ?? null,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
        lines: input.lines.map((line) => ({
          orderLineId: line.orderLineId ?? null,
          itemId: line.itemId,
          qty: line.qty,
          unitPrice: line.unitPrice ?? null,
          discountAmount: line.discountAmount ?? null,
          batchId: line.batchId ?? null,
          serialIds: line.serialIds ?? null,
          description: line.description ?? null,
          descriptionAr: line.descriptionAr ?? null,
          note: line.note ?? null,
        })),
      }),
    );
  }

  @Post("delivery-notes/:id/post")
  @RequirePermissions("sales.deliveries.create")
  postDelivery(@Req() request: Request, @Param("id") id: string) {
    const identity = requireIdentity(request);
    return envelope(this.deliveries.post(id, identity.userId));
  }

  /**
   * PHASE-044 (T-15/PP-11): create the directed-pick wave for a DRAFT
   * delivery — the pickers' scan-confirmed tasks then drive the post's
   * bin allocation (directedTakes). Rides the picking WMS key.
   */
  @Post("delivery-notes/:id/pick-wave")
  @RequirePermissions("inventory.wms.picking")
  @RequireFeature("inventory.picking")
  createDeliveryPickWave(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = z
      .object({
        method: z.enum(["FIFO", "FEFO", "NEAREST"]).nullable().optional(),
        routeNote: z.string().min(1).max(500).nullable().optional(),
      })
      .parse(body ?? {});
    return envelope(
      this.deliveries.createPickWave(
        id,
        { method: input.method ?? null, routeNote: input.routeNote ?? null },
        identity.userId,
      ),
    );
  }

  @Post("delivery-notes/:id/convert-to-invoice")
  @RequirePermissions("sales.invoices.create")
  convertDelivery(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = z
      .object({
        dueDate: DATE.nullable().optional(),
        taxCodeId: UUID.nullable().optional(),
        note: z.string().min(1).max(500).nullable().optional(),
      })
      .parse(body ?? {});
    return envelope(
      this.invoices.createFromDelivery({
        deliveryId: id,
        dueDate: input.dueDate ?? null,
        taxCodeId: input.taxCodeId ?? null,
        note: input.note ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Post("delivery-notes/:id/cancel")
  @RequirePermissions("sales.deliveries.create")
  cancelDelivery(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const { reason } = reasonSchema.parse(body);
    return envelope(this.deliveries.cancel(id, reason, identity.userId));
  }

  // -- sales invoices (G-01/G-02/G-03; BR-001) --------------------------------------

  /**
   * PHASE-062 (W-219 — T-11, D-10): the ⌘K palette's INVOICE arm (the
   * existing search-endpoint law — the family's own view key at the
   * route; TB-12/UX-08: ⌘K finds invoices, not only partners and items).
   */
  @Get("sales-invoices/search")
  @RequirePermissions("sales.invoices.view")
  async searchInvoices(@Query("q") q?: string) {
    return envelope(await this.invoices.search(q ?? ""));
  }

  @Get("sales-invoices")
  @RequirePermissions("sales.invoices.view")
  async listInvoices(
    @Query("status") status?: string,
    @Query("customerId") customerId?: string,
    @Query("orderId") orderId?: string,
    @Query("kind") kind?: string,
    @Query("limit") limit?: string,
  ) {
    // PHASE-036: the batched custom-fields read merge.
    const rows = await this.invoices.list({
      status,
      customerId,
      orderId,
      kind,
      limit: z.coerce.number().int().min(1).max(500).parse(limit ?? 100),
    });
    return envelope(await mergeValuesInto("sales_invoices", rows));
  }

  @Get("sales-invoices/:id")
  @RequirePermissions("sales.invoices.view")
  async getInvoice(@Req() request: Request, @Param("id") id: string) {
    const identity = requireIdentity(request);
    const invoice = await attachValues("sales_invoices", await this.invoices.findWithLines(id));
    // PHASE-063 (W-235 — T-05, DF-03): the on-screen invoice card's
    // amount-in-words row — the GROSS total narrated in the invoice's
    // OWN currency through the W-234 platform, flag-gated on
    // localization.tafqeet (the tenant off-switch) and fail-closed at
    // the document boundary (an unflagged tenant, a failed read, or a
    // typed narrator refusal each render NO member — the detail view
    // never breaks; the absent line is the honest floor). The paper
    // face's payload carries the SAME words through the SAME seam, so
    // the screen and the print never diverge (ADR-0011's law).
    const tafqeet = await tafqeetOnScreenLine(
      identity.activeTenantId,
      invoice.totalGross,
      invoice.currencyCode,
    );
    return envelope(tafqeet === undefined ? invoice : { ...invoice, tafqeet });
  }

  @Post("sales-invoices")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("sales.invoices.create")
  async createInvoice(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createInvoiceSchema.parse(body);
    // PHASE-036 (ADR-0019): validate custom-field values BEFORE the insert
    // (zero partial writes); persistence + read merge ride the ambient UoW.
    const validated =
      input.customFields === undefined
        ? undefined
        : await validateValues("sales_invoices", input.customFields);
    const row = await this.invoices.create({
      ...input,
      salesRepId: input.salesRepId ?? null,
      dueDate: input.dueDate ?? null,
      exchangeRate: input.exchangeRate ?? null,
      orderId: input.orderId ?? null,
      deliveryId: input.deliveryId ?? null,
      warehouseId: input.warehouseId ?? null,
      cashAccountId: input.cashAccountId ?? null,
      insured: input.insured ?? false,
      claimRef: input.claimRef ?? null,
      note: input.note ?? null,
      noteAr: input.noteAr ?? null,
      actorId: identity.userId,
      lines: input.lines.map((line) => ({
        itemId: line.itemId ?? null,
        accountId: line.accountId ?? null,
        deliveryLineId: line.deliveryLineId ?? null,
        description: line.description ?? null,
        descriptionAr: line.descriptionAr ?? null,
        qty: line.qty,
        unitPrice: line.unitPrice,
        discountAmount: line.discountAmount ?? null,
        taxCodeId: line.taxCodeId ?? null,
        batchId: line.batchId ?? null,
        serialIds: line.serialIds ?? null,
        note: line.note ?? null,
        // PHASE-068 (W-321 — T-03): the deferral flag + terms ride the
        // line authoring (absent = an ordinary revenue line).
        isDeferred: line.isDeferred ?? false,
        deferral: line.deferral,
      })),
    });
    if (validated !== undefined) {
      await persistValues("sales_invoices", row.id, identity.userId, validated);
    }
    return envelope(await attachValues("sales_invoices", row));
  }

  @Post("sales-invoices/:id/submit")
  @RequirePermissions("sales.invoices.create")
  submitInvoice(@Req() request: Request, @Param("id") id: string) {
    const identity = requireIdentity(request);
    return envelope(this.invoices.submit(id, identity.userId));
  }

  // PHASE-062 (W-214 — T-06, FD-08/PP-19): THE COPY-AS-TEMPLATE ACT —
  // the source document's line draft copied server-side into a NEW
  // DRAFT (the duplicate-with-edits entry point; the one-shot links
  // drop — deliveryId/deliveryLineId/serialIds — the copy is a fresh
  // document through the same create seam, never a posted-row
  // mutation). The act rides the create key (a duplicate IS a create).
  @Post("sales-invoices/:id/duplicate")
  @RequirePermissions("sales.invoices.create")
  @HttpCode(HttpStatus.CREATED)
  duplicateInvoice(@Req() request: Request, @Param("id") id: string) {
    const identity = requireIdentity(request);
    return envelope(this.invoices.duplicate(id, identity.userId));
  }

  @Post("sales-invoices/:id/approve")
  @RequirePermissions("sales.invoices.approve")
  approveInvoice(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const identity = requireIdentity(request);
    const { override } = z.object({ override: z.boolean().optional() }).parse(body ?? {});
    // The risky override key is verified HERE (the route permission alone
    // is not enough — sales.credit_check.override is the audited gate).
    const allowed = override === true && identity.permissions?.has("sales.credit_check.override") === true;
    return envelope(this.invoices.approve(id, identity.userId, allowed));
  }

  @Post("sales-invoices/:id/post")
  @RequirePermissions("sales.invoices.post")
  postInvoice(@Req() request: Request, @Param("id") id: string) {
    const identity = requireIdentity(request);
    return envelope(this.invoices.post(id, identity.userId));
  }

  @Post("sales-invoices/:id/cancel")
  @RequirePermissions("sales.invoices.create")
  cancelInvoice(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const { reason } = reasonSchema.parse(body);
    return envelope(this.invoices.cancel(id, reason, identity.userId));
  }

  // -- credit notes (BR-004; G-04/W-3) ------------------------------------------------

  @Get("credit-notes")
  @RequirePermissions("sales.credit_notes.view")
  listNotes(
    @Query("status") status?: string,
    @Query("customerId") customerId?: string,
    @Query("invoiceId") invoiceId?: string,
    @Query("limit") limit?: string,
  ) {
    return envelope(
      this.notes.list({
        status,
        customerId,
        invoiceId,
        limit: z.coerce.number().int().min(1).max(500).parse(limit ?? 100),
      }),
    );
  }

  @Get("credit-notes/:id")
  @RequirePermissions("sales.credit_notes.view")
  getNote(@Param("id") id: string) {
    return envelope(this.notes.findWithLines(id));
  }

  @Post("credit-notes")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("sales.credit_notes.create")
  createNote(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createCreditSchema.parse(body);
    return envelope(
      this.notes.create({
        ...input,
        salesRepId: input.salesRepId ?? null,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
        lines: input.lines.map((line) => ({
          invoiceLineId: line.invoiceLineId,
          qty: line.qty,
          unitPrice: line.unitPrice ?? null,
          discountAmount: line.discountAmount ?? null,
          taxCodeId: line.taxCodeId ?? null,
          returnToStock: line.returnToStock ?? false,
          batchId: line.batchId ?? null,
          serialIds: line.serialIds ?? null,
          description: line.description ?? null,
          descriptionAr: line.descriptionAr ?? null,
          note: line.note ?? null,
        })),
      }),
    );
  }

  @Post("credit-notes/:id/submit")
  @RequirePermissions("sales.credit_notes.create")
  submitNote(@Req() request: Request, @Param("id") id: string) {
    const identity = requireIdentity(request);
    return envelope(this.notes.submit(id, identity.userId));
  }

  @Post("credit-notes/:id/approve")
  @RequirePermissions("sales.credit_notes.approve")
  approveNote(@Req() request: Request, @Param("id") id: string) {
    const identity = requireIdentity(request);
    return envelope(this.notes.approve(id, identity.userId));
  }

  @Post("credit-notes/:id/post")
  @RequirePermissions("sales.credit_notes.post")
  postNote(@Req() request: Request, @Param("id") id: string) {
    const identity = requireIdentity(request);
    return envelope(this.notes.post(id, identity.userId));
  }

  @Post("credit-notes/:id/cancel")
  @RequirePermissions("sales.credit_notes.create")
  cancelNote(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const { reason } = reasonSchema.parse(body);
    return envelope(this.notes.cancel(id, reason, identity.userId));
  }

  // -- AR views (aging/statements/open items; RC-10/INV-009) --------------------------

  @Get("ar/aging")
  @RequirePermissions("sales.invoices.view")
  arAging(@Query("asOf") asOf?: string, @Query("customerId") customerId?: string) {
    const date = asOf ?? new Date().toISOString().slice(0, 10);
    return envelope(this.arQueries.aging({ asOf: date, customerId }));
  }

  @Get("ar/statements/:customerId")
  @RequirePermissions("partners.statements.view")
  arStatement(@Param("customerId") customerId: string, @Query("asOf") asOf?: string) {
    const date = asOf ?? new Date().toISOString().slice(0, 10);
    return envelope(this.arQueries.statement({ customerId, asOf: date }));
  }

  @Get("ar/open-items")
  @RequirePermissions("sales.receipts.view")
  arOpenItems(@Query("customerId") customerId?: string, @Query("limit") limit?: string) {
    return envelope(
      this.arQueries.openItems({
        customerId,
        limit: z.coerce.number().int().min(1).max(500).parse(limit ?? 200),
      }),
    );
  }

  @Get("ar/opening-verification")
  @RequirePermissions("sales.invoices.view")
  arOpeningVerification(@Query("asOf") asOf?: string) {
    const date = asOf ?? new Date().toISOString().slice(0, 10);
    return envelope(this.arQueries.verifyInv009({ asOf: date }));
  }

  @Get("ar/allocations")
  @RequirePermissions("sales.receipts.view")
  arAllocations(
    @Query("receiptId") receiptId?: string,
    @Query("customerId") customerId?: string,
    @Query("limit") limit?: string,
  ) {
    return envelope(
      this.reallocations.list({
        receiptId,
        customerId,
        limit: z.coerce.number().int().min(1).max(500).parse(limit ?? 100),
      }),
    );
  }

  @Post("receipts/:id/reallocate")
  @RequirePermissions("sales.receipts.approve")
  reallocateReceipt(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = reallocationSchema.parse({ ...(body as object), receiptId: id });
    return envelope(
      this.reallocations.execute({
        receiptId: input.receiptId,
        reason: input.reason,
        actorId: identity.userId,
        lines: input.lines.map((line) => ({
          fromOpenItemId: line.fromOpenItemId ?? null,
          toOpenItemId: line.toOpenItemId ?? null,
          amount: line.amount,
        })),
      }),
    );
  }

  @Get("receipts/:id/reallocations")
  @RequirePermissions("sales.receipts.view")
  receiptReallocations(@Param("id") id: string, @Query("limit") limit?: string) {
    return envelope(
      this.reallocations.list({
        receiptId: id,
        limit: z.coerce.number().int().min(1).max(500).parse(limit ?? 100),
      }),
    );
  }

  // -- credit check (BR-001 published preview) -----------------------------------------

  @Post("partners/:id/credit-check")
  @RequirePermissions("sales.invoices.view")
  creditCheck(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    requireIdentity(request);
    const input = creditCheckSchema.parse(body ?? {});
    return envelope(
      creditCheckPreview({ customerId: id, documentAmountBase: input.documentAmount ?? "0.0000" }),
    );
  }

  // -- sales reps (T12) ------------------------------------------------------------------

  @Get("reps")
  @RequirePermissions("sales.reps.manage")
  listReps(@Query("status") status?: string, @Query("limit") limit?: string) {
    return envelope(
      this.reps.list({
        status,
        limit: z.coerce.number().int().min(1).max(500).parse(limit ?? 100),
      }),
    );
  }

  @Post("reps")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("sales.reps.manage")
  createRep(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = z
      .object({
        code: z.string().min(1).max(40),
        name: z.string().min(1).max(200),
        nameAr: z.string().min(1).max(200).nullable().optional(),
        email: z.string().min(3).max(254).nullable().optional(),
        phone: z.string().min(3).max(40).nullable().optional(),
        note: z.string().min(1).max(500).nullable().optional(),
        noteAr: z.string().min(1).max(500).nullable().optional(),
      })
      .parse(body);
    return envelope(
      this.reps.create({
        ...input,
        nameAr: input.nameAr ?? null,
        email: input.email ?? null,
        phone: input.phone ?? null,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Post("reps/:id/activate")
  @RequirePermissions("sales.reps.manage")
  activateRep(@Req() request: Request, @Param("id") id: string) {
    const identity = requireIdentity(request);
    return envelope(this.reps.activate(id, identity.userId));
  }

  @Post("reps/:id/deactivate")
  @RequirePermissions("sales.reps.manage")
  deactivateRep(@Req() request: Request, @Param("id") id: string) {
    const identity = requireIdentity(request);
    return envelope(this.reps.deactivate(id, identity.userId));
  }

  // -- jobs (§2.9) ------------------------------------------------------------------------

  @Post("jobs/invoice-overdue/run-scan")
  @RequirePermissions("sales.invoices.view")
  runOverdueScan(@Req() request: Request) {
    const identity = requireIdentity(request);
    return envelope(
      this.overdue.runOverdueScan({ runMode: "ON_DEMAND", checkedBy: identity.userId }),
    );
  }
}

/**
 * The partners-route credit-check surface (PHASE-012 §4): the published
 * service consumed at invoice approval — mounted at the exact spec path
 * `POST /api/v1/partners/partners/{id}/credit-check` (the sales controller
 * keeps its own preview mirror under /api/v1/sales/partners/:id).
 */
@Controller("/api/v1/partners/partners")
export class PartnerCreditCheckController {
  @Post(":id/credit-check")
  @RequirePermissions("sales.invoices.view")
  creditCheck(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    requireIdentity(request);
    const input = z.object({ documentAmount: z.string().regex(/^\d+(\.\d{1,4})?$/).optional() }).parse(body ?? {});
    return envelope(
      creditCheckPreview({ customerId: id, documentAmountBase: input.documentAmount ?? "0.0000" }),
    );
  }
}
