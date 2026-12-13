import { Body, Controller, HttpCode, HttpStatus, Inject, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { PosApiTokenService } from "../application/pos-api-token-service";
import { PosExternalOrderService } from "../application/pos-external-order-service";
import { PosTokenRequiredError } from "../domain/pos-external-errors";
import { POS_TOKEN_LIMITER } from "../infrastructure/pos-token-rate-limiter";

/**
 * PHASE-061 (W-199 — T-07, D-07 — the acceptance #5's own route): THE
 * EXTERNAL ORDER-PUSH ENDPOINT — POST /api/v1/pos/external/orders.
 *
 * THE PUBLIC-ROUTE LAW (the 055 api-keys floor verbatim): the presented
 * token IS the credential — NEVER a staff session. The route rides
 * PUBLIC_ROUTES (31 → 32 — the SessionMiddleware finds no session and
 * leaves it standing; the PermissionsGuard passes: no permission
 * declared; the tenant burst limiter + the IP allowlist skip the
 * pre-auth class) + the token plane: the Bearer `pos_live_…` resolves
 * through the 0217 exact-hash definer projection; the typed refusals
 * (POS_TOKEN_REQUIRED 401 · POS_TOKEN_INVALID 401 generic — the A7
 * no-existence oracle · POS_TOKEN_REVOKED 403 · POS_TOKEN_EXPIRED 403 ·
 * POS_TOKEN_SCOPE_REQUIRED 403 · POS_TOKEN_RATE_LIMITED 429 +
 * Retry-After) ride the standing ERROR_MODEL filter (registered in the
 * SAME increment — the W-186 drift-class lesson).
 *
 * THE IDEMPOTENCY CARVE-OUT (disclosed at the amendment): the global
 * POST guard's Idempotency-Key requirement rides THIS public route too —
 * PUBLIC_ROUTES' blanket §1.5 exemption covers the session-creating and
 * provider-delivery classes, NEVER an ORDER WRITE; the route is carved
 * out of the exemption (the guard enforces the key's presence typed
 * 422) and the (terminal, external receipt number) pair is the INV-013
 * structural replay floor.
 *
 * THE RATE LIMIT (D-07 — the per-token numeric window): the POS_TOKEN_LIMITER's
 * in-memory fixed window, the limit read from the resolved register row
 * (the honest single-instance substrate disclosed at the limiter; the
 * refused calls COUNT) + the throttled `last_used` touch.
 */

const lineSchema = z
  .object({
    itemId: z.string().uuid().nullable().optional(),
    barcode: z.string().min(1).max(60).nullable().optional(),
    qty: z.string().regex(/^\d+(\.\d{1,6})?$/),
    unitPrice: z.string().regex(/^\d+(\.\d{1,6})?$/),
    discountAmount: z.string().regex(/^\d+(\.\d{1,4})?$/).nullable().optional(),
  })
  .refine(
    (line) =>
      (line.itemId !== undefined && line.itemId !== null && line.itemId !== "") !==
      (line.barcode !== undefined && line.barcode !== null && line.barcode !== ""),
    "every line carries an itemId OR a barcode — exactly one",
  );

const paymentSchema = z.object({
  method: z.enum(["CASH", "CARD", "GIFT_CARD", "LOYALTY"]),
  amount: z.string().regex(/^\d+(\.\d{1,4})?$/),
  reference: z.string().min(1).max(200).nullable().optional(),
  giftCardId: z.string().uuid().nullable().optional(),
  loyaltyAccountId: z.string().uuid().nullable().optional(),
  points: z.coerce.number().int().positive().nullable().optional(),
});

const pushSchema = z.object({
  terminalRef: z.string().min(1).max(60),
  lines: z.array(lineSchema).min(1).max(200),
  payments: z.array(paymentSchema).min(1).max(10),
  customerRef: z.string().min(1).max(60).nullable().optional(),
  /** D-07: "the offline receipt number for replay" — REQUIRED (the
   * INV-013 (terminal, number) pair is the dedupe key). */
  externalReceiptNo: z.string().min(1).max(60),
  /** The per-sale e-receipt toggle (W-198's additive field — the
   * external register honors the same checkout contract). */
  eReceipt: z.enum(["NONE", "EMAIL", "WHATSAPP", "BOTH"]).nullable().optional(),
});

@Controller("api/v1/pos/external")
export class PosExternalController {
  constructor(
    @Inject(PosApiTokenService) private readonly tokens: PosApiTokenService,
    @Inject(PosExternalOrderService) private readonly orders: PosExternalOrderService,
  ) {}

  @Post("orders")
  @HttpCode(HttpStatus.CREATED)
  async pushOrders(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    // 1. THE TOKEN PRESENTATION — Bearer pos_live_… (the 055 forms).
    const rawToken = extractToken(request);
    if (rawToken === undefined) {
      throw new PosTokenRequiredError();
    }
    // 2. THE RESOLUTION — the 0217 exact-hash projection + the
    //    status/expiry floors (typed refusals).
    const resolved = await this.tokens.resolveActive(rawToken);
    // 3. THE SCOPE FLOOR — orders:push named in the typed refusal.
    this.tokens.requireScope(resolved, "orders:push");
    // 4. THE RATE LIMIT — the per-token numeric window (the refused
    //    calls COUNT; then the throttled last_used touch).
    POS_TOKEN_LIMITER.consume(resolved.id, resolved.rateLimitPerMinute);
    await this.tokens.touchLastUsedThrottled(resolved);
    // 5. THE IDEMPOTENCY-KEY — the global guard's carved-in requirement
    //    (422 typed at the guard; recorded on the audit row).
    const idempotencyKey = request.header("idempotency-key") ?? "";
    const input = pushSchema.parse(body);
    const result = await this.orders.push(resolved, {
      terminalRef: input.terminalRef,
      lines: input.lines.map((line) => ({
        itemId: line.itemId ?? null,
        barcode: line.barcode ?? null,
        qty: line.qty,
        unitPrice: line.unitPrice,
        discountAmount: line.discountAmount ?? null,
      })),
      payments: input.payments.map((payment) => ({
        method: payment.method,
        amount: payment.amount,
        reference: payment.reference ?? null,
        giftCardId: payment.giftCardId ?? null,
        loyaltyAccountId: payment.loyaltyAccountId ?? null,
        points: payment.points ?? null,
      })),
      customerRef: input.customerRef ?? null,
      externalReceiptNo: input.externalReceiptNo,
      idempotencyKey,
      eReceipt: input.eReceipt ?? null,
    });
    return envelope(result);
  }
}

/** The presentation forms — the Bearer header first (the 055 forms
 * adapted: the pos_live_ prefix discriminates the POS token plane). */
function extractToken(request: Request): string | undefined {
  const authorization = request.header("authorization");
  if (authorization !== undefined && authorization.startsWith("Bearer pos_live_")) {
    return authorization.slice("Bearer ".length);
  }
  const header = request.header("x-pos-token");
  if (header !== undefined && header !== "") {
    return header;
  }
  return undefined;
}
