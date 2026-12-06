/**
 * PHASE-056 (W-100 — T-05, D-09): the payment-links routes — the
 * session-plane link-management surface (the console's own plane; the web
 * board lands at W-110):
 *
 * - POST /api/v1/billing/payment-links — issue an invoice's hosted link
 *   (the invoice floors + the PL- numbering + the provider's hosted page
 *   through the DR-002 adapter registry);
 * - GET  /api/v1/billing/payment-links — the register read (filters by
 *   invoice/status);
 * - GET  /api/v1/billing/payment-links/:id — the link detail (the payer
 *   URL + the provider's hosted URL + the lifecycle state);
 * - POST /api/v1/billing/payment-links/:id/cancel — the CANCELLED
 *   transition (cancelled_at + cancelled_by — the 0165 shape pair);
 * - POST /api/v1/billing/payment-links/:id/deliver — the secure delivery
 *   through the 041 channels (EMAIL/WHATSAPP/SMS on the `payments.link`
 *   builtin template — the outbox row IS the delivery evidence).
 *
 * Every route is permission-guarded (billing.payment_links.manage — the
 * 0169 seeded key, owner + accountant per the 0142 finance-plane precedent)
 * and feature-gated (billing.payment_links — the 0169 seeded flag,
 * business+enterprise); POSTs ride the global Idempotency-Key guard.
 *
 * The public payer-facing redirect (the hosted-checkout redirect — the
 * token IS the credential) lives in payment-redirect.controller.ts.
 */
import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { PaymentLinksService } from "../application/payment-links";

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const UUID = z.string().uuid();

const createLinkSchema = z.object({
  invoiceId: UUID,
  providerId: z.enum(["moyasar", "hyperpay", "tap", "paytabs"]),
  description: z.string().min(1).max(2000).nullable().optional(),
  descriptionAr: z.string().min(1).max(2000).nullable().optional(),
});

const listQuerySchema = z.object({
  invoiceId: UUID.optional(),
  status: z.enum(["ISSUED", "PAID", "EXPIRED", "CANCELLED", "REFUNDED"]).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

const cancelSchema = z.object({});

const deliverSchema = z.object({
  channel: z.enum(["EMAIL", "WHATSAPP", "SMS"]),
  locale: z.enum(["ar", "en"]).optional(),
  recipient: z.string().min(3).max(254).optional(),
});

@Controller("/api/v1/billing")
export class PaymentLinksController {
  constructor(
    @Inject(PaymentLinksService) private readonly links: PaymentLinksService,
  ) {}

  @Post("payment-links")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("billing.payment_links")
  @RequirePermissions("billing.payment_links.manage")
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createLinkSchema.parse(body);
    return envelope(
      await this.links.createLink({
        invoiceId: input.invoiceId,
        providerId: input.providerId,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Get("payment-links")
  @RequireFeature("billing.payment_links")
  @RequirePermissions("billing.payment_links.manage")
  list(
    @Req() request: Request,
    @Query("invoiceId") invoiceId?: string,
    @Query("status") status?: string,
    @Query("limit") limit?: string,
  ) {
    requireIdentity(request);
    const input = listQuerySchema.parse({
      ...(invoiceId === undefined || invoiceId === "" ? {} : { invoiceId }),
      ...(status === undefined || status === "" ? {} : { status }),
      ...(limit === undefined || limit === "" ? {} : { limit }),
    });
    return envelope(
      this.links.listLinks({
        ...input,
        limit: input.limit ?? 200,
      }),
    );
  }

  @Get("payment-links/:id")
  @RequireFeature("billing.payment_links")
  @RequirePermissions("billing.payment_links.manage")
  async get(@Req() request: Request, @Param("id") id: string) {
    requireIdentity(request);
    return envelope(await this.links.getLink(UUID.parse(id)));
  }

  @Post("payment-links/:id/cancel")
  @RequireFeature("billing.payment_links")
  @RequirePermissions("billing.payment_links.manage")
  async cancel(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    cancelSchema.parse(body ?? {});
    return envelope(await this.links.cancelLink({ linkId: UUID.parse(id), actorId: identity.userId }));
  }

  @Post("payment-links/:id/deliver")
  @RequireFeature("billing.payment_links")
  @RequirePermissions("billing.payment_links.manage")
  async deliver(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = deliverSchema.parse(body);
    return envelope(
      await this.links.deliverLink({
        linkId: UUID.parse(id),
        channel: input.channel,
        locale: input.locale,
        recipient: input.recipient,
        actorId: identity.userId,
      }),
    );
  }
}
