/**
 * PHASE-056 (W-100 — T-05, D-09): THE HOSTED-CHECKOUT REDIRECT — the
 * payer-facing public route. ONE GET: the payer opens the delivered URL
 * (the token-bearing platform URL — the 64-hex globally-unique random
 * secret; never a guessable sequence), the platform resolves the token
 * pre-GUC through the 0170 SECURITY DEFINER projection
 * (erp.payment_link_by_token — the 0159 pre-auth discipline), applies the
 * runtime state floors (CANCELLED/PAID/lapsed → typed refusals; the
 * EXPIRED reading is runtime, never a stored transition), and redirects
 * (302) to THE PROVIDER'S HOSTED PAGE — the PCI scope stays out: no card
 * data ever stored, logged, or transited; the platform renders no payment
 * form (the customer-portal surfaces are 060's fence, honored).
 *
 * Auth model: the link token IS the credential (the invitation-token /
 * agency-callback pattern — the payer holds no session and no key). The
 * route is PUBLIC (PUBLIC_ROUTES — the registry-declared surface, never an
 * implicit exemption); the typed refusals render an unknown token, a
 * malformed token, and a foreign tenant's token IDENTICALLY (no existence
 * oracle — A7 parity), riding the standing ERROR_MODEL filter.
 */
import { Controller, Get, HttpStatus, Inject, Param, Res } from "@nestjs/common";
import type { Response } from "express";

import { PaymentLinksService } from "../application/payment-links";
import { PaymentLinkTokenInvalidError } from "../domain/payment-link-errors";

const TOKEN_SHAPE = /^[a-f0-9]{64}$/;

@Controller("/api/v1/pay")
export class PaymentRedirectController {
  constructor(@Inject(PaymentLinksService) private readonly links: PaymentLinksService) {}

  @Get("pl/:token")
  async redirect(@Param("token") token: string, @Res() response: Response) {
    // The shape floor refuses malformed tokens with the SAME typed refusal
    // as an unknown token (never an existence oracle).
    if (!TOKEN_SHAPE.test(token)) {
      throw new PaymentLinkTokenInvalidError();
    }
    const resolved = await this.links.resolveForRedirect(token);
    // 302 to the provider's hosted checkout page (the standard temporary
    // redirect — the provider's page carries the checkout state).
    response.redirect(HttpStatus.FOUND, resolved.link.url);
  }
}
