/**
 * PHASE-056 (W-102 — T-07): the payment-link refund route — the
 * session-plane refund-request surface (the web board lands at W-110):
 *
 * - POST /api/v1/billing/payment-links/:id/refund — the refund request
 *   against a PAID link ({ amount?: major-unit decimal string — omitted =
 *   the full unrefunded remainder, reason?: string }); the provider refund
 *   call + the reversal journal through the ONE posting engine + the
 *   link's refund reflection (the full remainder flips REFUNDED).
 *
 * Permission-guarded (billing.refunds.manage — the 0169 seeded key, the
 * refunds' own key per D-03's one-key-per-area letter) and feature-gated
 * (billing.payment_links — the 0169 seeded flag); the POST rides the
 * global Idempotency-Key guard (the platform's standing law).
 */
import { Body, Controller, HttpCode, HttpStatus, Inject, Param, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { PaymentRefundsService } from "../application/payment-refunds";

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const UUID = z.string().uuid();

const refundSchema = z.object({
  amount: z
    .string()
    .regex(/^\d{1,16}(\.\d{1,4})?$/, "major-unit decimal string")
    .nullable()
    .optional(),
  reason: z.string().min(1).max(500).nullable().optional(),
});

@Controller("/api/v1/billing")
export class PaymentRefundsController {
  constructor(
    @Inject(PaymentRefundsService) private readonly refunds: PaymentRefundsService,
  ) {}

  @Post("payment-links/:id/refund")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("billing.payment_links")
  @RequirePermissions("billing.refunds.manage")
  async refund(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = refundSchema.parse(body ?? {});
    return envelope(
      await this.refunds.requestRefund({
        linkId: UUID.parse(id),
        amount: input.amount ?? null,
        reason: input.reason ?? null,
        actorId: identity.userId,
      }),
    );
  }
}
