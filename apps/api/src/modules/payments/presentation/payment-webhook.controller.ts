/**
 * PHASE-056 (W-101 — T-06, D-07): the inbound provider webhook —
 * `POST /api/v1/payments/webhooks/:provider` — PUBLIC by necessity (a
 * payment provider cannot hold a session; the platform's own documented
 * HMAC signature + the timestamp window ARE the authentication — the
 * PHASE-014 billing-webhook precedent verbatim). Registered in
 * PUBLIC_ROUTES (17 → 18); Idempotency-exempt per IDEMPOTENCY §1.5's
 * provider-delivery class (duplicate deliveries are deduplicated by the
 * (provider_id, provider_event_id) unique BEFORE processing — INV-041's
 * own floor).
 *
 * Raw body: express.json parses the payload; the platform's envelope is
 * canonical JSON.stringify output and JSON.parse/stringify round-trips
 * preserve key order, so `JSON.stringify(request.body)` reproduces the
 * signed bytes exactly (the PHASE-014 raw-body note verbatim — a
 * production provider with non-canonical bytes needs raw-body capture,
 * documented as the DR-002 pre-production checklist's integration note).
 *
 * The response is ALWAYS the honest outcome envelope: a duplicate delivery
 * re-reads the recorded outcome (200 — the provider stops retrying), a
 * rejected signature is recorded (200 with the REJECTED outcome — the
 * ledger's own record), and the typed refusals (the unresolvable ref, the
 * unregistered provider, the unmapped settlement account) ride the
 * standing ERROR_MODEL filter with their typed codes.
 */
import { Body, Controller, HttpCode, HttpStatus, Inject, Param, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { PaymentReconciliationService } from "../application/payment-reconciliation";

const PROVIDER = z.enum(["moyasar", "hyperpay", "tap", "paytabs", "sandbox"]);

@Controller("/api/v1/payments/webhooks")
export class PaymentWebhookController {
  constructor(
    @Inject(PaymentReconciliationService)
    private readonly reconciliation: PaymentReconciliationService,
  ) {}

  @Post(":provider")
  @HttpCode(HttpStatus.OK)
  async webhook(
    @Req() request: Request,
    @Param("provider") provider: string,
    @Body() _body: unknown,
  ): Promise<unknown> {
    const providerId = PROVIDER.parse(provider);
    const signature = request.header("payments-signature") ?? "";
    const rawBody = JSON.stringify(request.body ?? {});
    const outcome = await this.reconciliation.ingestProviderEvent({
      providerId,
      rawBody,
      signature,
    });
    return envelope(outcome);
  }
}
