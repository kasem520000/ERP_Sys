/**
 * PHASE-056 (W-108 — T-13, D-12): the carrier shipments' routes — the
 * session-plane carrier-management surface (the invoice shipment panel's own
 * plane; the web board lands at W-110):
 *
 * - POST /api/v1/integrations/carriers/quotes — the invoice's rate quote
 *   (the tariff floor: the carrier API's response or a documented fixture
 *   — never a fabricated tariff) → the CS- shipment register row (QUOTED);
 * - POST /api/v1/integrations/carriers/shipments/:id/create-label — the
 *   label creation (the tracking number + the label artifact) →
 *   LABEL_CREATED;
 * - POST /api/v1/integrations/carriers/shipments/:id/track — the milestone
 *   poll (the append-only ledger + the status transitions + the milestone
 *   notifications through the 041 channels — S-13);
 * - GET  /api/v1/integrations/carriers/shipments?invoiceId= — the invoice's
 *   shipment panel (the shipments + the milestone history — the "where is my
 *   order" answer's data).
 *
 * Every route is permission-guarded (integrations.carriers.manage — the 0169
 * seeded key, owner-only) and feature-gated (integrations.carriers — the
 * 0169 seeded flag, business+enterprise); POSTs ride the global
 * Idempotency-Key guard.
 */
import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { CarrierShipmentsService } from "../application/carrier-shipments";

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const UUID = z.string().uuid();

const quoteSchema = z.object({
  invoiceId: UUID,
  carrier: z.enum(["aramex", "smsa", "dhl"]),
  weightGrams: z.coerce.number().int().min(1).max(2_000_000),
  destinationCountry: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .nullable()
    .optional(),
  description: z.string().min(1).max(2000).nullable().optional(),
  descriptionAr: z.string().min(1).max(2000).nullable().optional(),
});

const trackSchema = z.object({
  channel: z.enum(["EMAIL", "WHATSAPP", "SMS"]).optional(),
  locale: z.enum(["ar", "en"]).optional(),
});

const listQuerySchema = z.object({
  invoiceId: UUID,
});

const emptySchema = z.object({});

@Controller("/api/v1/integrations")
export class CarrierShipmentsController {
  constructor(
    @Inject(CarrierShipmentsService) private readonly shipments: CarrierShipmentsService,
  ) {}

  @Post("carriers/quotes")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("integrations.carriers")
  @RequirePermissions("integrations.carriers.manage")
  async quote(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = quoteSchema.parse(body);
    return envelope(
      await this.shipments.quote({
        invoiceId: input.invoiceId,
        carrier: input.carrier,
        weightGrams: input.weightGrams,
        destinationCountry: input.destinationCountry ?? null,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Post("carriers/shipments/:id/create-label")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("integrations.carriers")
  @RequirePermissions("integrations.carriers.manage")
  async createLabel(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    emptySchema.parse(body ?? {});
    return envelope(
      await this.shipments.createLabel({ shipmentId: UUID.parse(id), actorId: identity.userId }),
    );
  }

  @Post("carriers/shipments/:id/track")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("integrations.carriers")
  @RequirePermissions("integrations.carriers.manage")
  async track(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = trackSchema.parse(body ?? {});
    return envelope(
      await this.shipments.track({
        shipmentId: UUID.parse(id),
        channel: input.channel,
        locale: input.locale,
        actorId: identity.userId,
      }),
    );
  }

  @Get("carriers/shipments")
  @RequireFeature("integrations.carriers")
  @RequirePermissions("integrations.carriers.manage")
  async list(@Req() request: Request, @Query("invoiceId") invoiceId?: string) {
    requireIdentity(request);
    const input = listQuerySchema.parse({ invoiceId });
    return envelope(await this.shipments.listInvoiceShipments(input.invoiceId));
  }
}
