import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, ParseUUIDPipe, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { PriceAgreementService } from "../application/price-agreement-service";

/**
 * Price-agreement routes (PHASE-060 T-07; matrix §3.36 — the 0206-seeded
 * `pricing.agreements` key): the contract price register (the customer
 * axis, the window, the qty bounds, the priority, the channel axis) +
 * THE RESOLVE PROBE (D-08's full ladder with the trace — the preview
 * the console renders before quoting). Every route is permission-
 * guarded, feature-gated on `crm.depth`, and returns the success
 * envelope; the static `resolve` segment precedes `:id` (the Nest
 * route-order law).
 */

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const UUID = z.string().uuid();
const LIMIT = z.coerce.number().int().min(1).max(500);
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const NOTE = z.string().min(1).max(2000).nullable().optional();
const AGREEMENT_NO = z.string().regex(/^[\w/-]{1,64}$/);
const PRICE = z.string().regex(/^\d+(\.\d{1,6})?$/);
const QTY = z.string().regex(/^\d+(\.\d{1,4})?$/);

const createSchema = z
  .object({
    agreementNo: AGREEMENT_NO,
    partnerId: UUID.nullable().optional(),
    customerTierId: UUID.nullable().optional(),
    itemId: UUID,
    salesChannelId: UUID.nullable().optional(),
    unitPrice: PRICE,
    currencyCode: z.string().length(3),
    validFrom: DATE,
    validTo: DATE.nullable().optional(),
    minQty: QTY.default("1"),
    maxQty: QTY.nullable().optional(),
    priority: z.coerce.number().int().min(0).default(100),
    note: NOTE,
    noteAr: NOTE,
  })
  .superRefine((value, ctx) => {
    const hasPartner = (value.partnerId ?? null) !== null;
    const hasTier = (value.customerTierId ?? null) !== null;
    if (hasPartner === hasTier) {
      ctx.addIssue({
        code: "custom",
        message: "the customer axis requires EXACTLY ONE of partnerId or customerTierId",
      });
    }
  });

const resolveSchema = z.object({
  customerId: UUID,
  itemId: UUID,
  qty: z.string().regex(/^\d+(\.\d{1,6})?$/),
  salesChannelId: UUID.nullable().optional(),
  date: DATE.optional(),
});

@Controller("api/v1/pricing")
export class PriceAgreementsController {
  constructor(@Inject(PriceAgreementService) private readonly agreements: PriceAgreementService) {}

  @Get("agreements")
  @RequirePermissions("pricing.agreements")
  @RequireFeature("crm.depth")
  async list(
    @Query("partnerId") partnerId?: string,
    @Query("itemId") itemId?: string,
    @Query("status") status?: string,
    @Query("limit") limit?: string,
  ) {
    return envelope(
      await this.agreements.list({
        partnerId: partnerId === undefined || partnerId === "" ? undefined : UUID.parse(partnerId),
        itemId: itemId === undefined || itemId === "" ? undefined : UUID.parse(itemId),
        status,
        limit: LIMIT.parse(limit ?? 200),
      }),
    );
  }

  @Post("agreements")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("pricing.agreements")
  @RequireFeature("crm.depth")
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createSchema.parse(body);
    return envelope(
      await this.agreements.create({
        agreementNo: input.agreementNo,
        partnerId: input.partnerId ?? null,
        customerTierId: input.customerTierId ?? null,
        itemId: input.itemId,
        salesChannelId: input.salesChannelId ?? null,
        unitPrice: input.unitPrice,
        currencyCode: input.currencyCode,
        validFrom: input.validFrom,
        validTo: input.validTo ?? null,
        minQty: input.minQty,
        maxQty: input.maxQty ?? null,
        priority: input.priority,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  /** THE RESOLVE PROBE (D-08's ladder + the FULL trace — the preview the
   * console renders; the same derivation the quote/order lines freeze). */
  @Get("agreements/resolve")
  @RequirePermissions("pricing.agreements")
  @RequireFeature("crm.depth")
  async resolve(@Query() raw: unknown) {
    const input = resolveSchema.parse(raw);
    return envelope(
      await this.agreements.resolve({
        customerId: input.customerId,
        itemId: input.itemId,
        qty: input.qty,
        salesChannelId: input.salesChannelId ?? null,
        date: input.date,
      }),
    );
  }

  @Get("agreements/:id")
  @RequirePermissions("pricing.agreements")
  @RequireFeature("crm.depth")
  async get(@Param("id", ParseUUIDPipe) id: string) {
    return envelope(await this.agreements.find(id));
  }

  @Post("agreements/:id/activate")
  @RequirePermissions("pricing.agreements")
  @RequireFeature("crm.depth")
  async activate(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string) {
    const identity = requireIdentity(request);
    return envelope(await this.agreements.activate(id, identity.userId));
  }

  @Post("agreements/:id/cancel")
  @RequirePermissions("pricing.agreements")
  @RequireFeature("crm.depth")
  async cancel(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string) {
    const identity = requireIdentity(request);
    return envelope(await this.agreements.cancel(id, identity.userId));
  }
}
