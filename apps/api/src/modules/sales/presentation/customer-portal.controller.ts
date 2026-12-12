import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, ParseUUIDPipe, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { RateLimiter, systemClock } from "../../identity/api/identity";
import { PortalService, type PortalSession } from "../application/portal-service";

/**
 * THE CUSTOMER PORTAL (PHASE-060 W-186 — T-13; the master plan's D-14 +
 * D-01 — S-20): the contact-scoped plane at `api/v1/portal` — the ONE
 * public pre-session LOGIN (the 0188/0198 public-resolution precedent;
 * the 0211 definer probe) + the portal-session views (the SCIM class:
 * every route resolves its OWN Bearer plane through the 0211 per-request
 * re-read — NEVER a staff session, NEVER identity-inheritance, NEVER
 * PUBLIC_ROUTES; the staff route table is unreachable from this plane).
 *
 * THE VIEWS (D-14): the statement (the existing AR read — open items +
 * aging), the invoices list + detail (read-only; a foreign invoice is
 * 404-shaped identically to an unknown one — A7 parity), the payment
 * links (the 056 rows — RENDERED, never generated), and the dispute
 * submission (rate-limited 5/hour PER ACCOUNT + the honeypot — the 059
 * precedent — routed to the support ticket pipeline as the typed
 * INVOICE_DISPUTE category, with the SHOW-ONCE thread token threading
 * through the existing public /support surface).
 *
 * The login limiter (per-IP, the anonymous-surface class) and the
 * session re-read (the suspended floor) are the two standing arms; every
 * refusal shape is uniform (no oracle).
 */

/** The login's per-IP limiter (the login limiter's Map class). */
const LOGIN_LIMITER = new RateLimiter(systemClock, 10, 60_000);

const LIMIT = z.coerce.number().int().min(1).max(200);
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "ISO date");

const loginSchema = z.object({ credential: z.string().min(10).max(200) });

const disputeSchema = z.object({
  invoiceId: z.string().uuid().nullable().optional(),
  message: z.string().min(10).max(10000),
  /** The honeypot seam — a HUMAN never sees or fills it (the 059 shape). */
  companyWebsite: z.string().max(0).optional().default(""),
});

function clientIp(request: Request): string {
  const forwarded = request.header("x-forwarded-for");
  if (forwarded !== undefined && forwarded !== "") {
    return forwarded.split(",")[0]!.trim();
  }
  return request.ip ?? "unknown";
}

@Controller("api/v1/portal")
export class CustomerPortalController {
  constructor(@Inject(PortalService) private readonly portal: PortalService) {}

  /**
   * THE LOGIN — the ONE public pre-session route: the presented
   * "{salt}.{secret}" credential resolves through the 0211 definer
   * projection; the stateless 12h session token returns (the BFF holds
   * it in the dedicated httpOnly portal cookie — never a staff session
   * cookie).
   */
  @Post("login")
  @HttpCode(HttpStatus.OK)
  async login(@Req() request: Request, @Body() body: unknown) {
    LOGIN_LIMITER.consume(`portal-login:${clientIp(request)}`);
    const input = loginSchema.parse(body);
    return envelope(await this.portal.login({ credential: input.credential }));
  }

  /** The session introspection (the account's own identity tuple). */
  @Get("me")
  @HttpCode(HttpStatus.OK)
  async me(@Req() request: Request) {
    const session = await this.resolve(request);
    return envelope({
      accountId: session.accountId,
      displayName: session.displayName,
      email: session.email,
      locale: session.locale,
      partnerId: session.partnerId,
      contactId: session.contactId,
    });
  }

  /** THE STATEMENT (the existing AR read — BR-028, as-of recomputed). */
  @Get("statement")
  @HttpCode(HttpStatus.OK)
  async statement(
    @Req() request: Request,
    @Query("asOf") asOf?: string,
  ) {
    const session = await this.resolve(request);
    const date = asOf === undefined ? new Date().toISOString().slice(0, 10) : ISO_DATE.parse(asOf);
    return envelope(await this.portal.statement(session, date));
  }

  /** THE INVOICES LIST (read-only, the customer's own rows). */
  @Get("invoices")
  @HttpCode(HttpStatus.OK)
  async invoices(@Req() request: Request, @Query("limit") limit?: string) {
    const session = await this.resolve(request);
    return envelope(await this.portal.invoices(session, LIMIT.parse(limit ?? 50)));
  }

  /** THE INVOICE DETAIL (read-only; foreign == unknown, A7 parity). */
  @Get("invoices/:id")
  @HttpCode(HttpStatus.OK)
  async invoiceDetail(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    const session = await this.resolve(request);
    return envelope(await this.portal.invoiceDetail(session, id));
  }

  /** THE PAYMENT LINKS (the 056 rows — rendered, never generated). */
  @Get("payment-links")
  @HttpCode(HttpStatus.OK)
  async paymentLinks(@Req() request: Request, @Query("limit") limit?: string) {
    const session = await this.resolve(request);
    return envelope(await this.portal.paymentLinks(session, LIMIT.parse(limit ?? 100)));
  }

  /**
   * THE DISPUTE — the honeypot + the per-account budget (the service's
   * 5/hour arm) + the typed INVOICE_DISPUTE routing onto the 059 support
   * pipeline; the SHOW-ONCE thread token returns for the public /support
   * thread view.
   */
  @Post("disputes")
  @HttpCode(HttpStatus.CREATED)
  async submitDispute(@Req() request: Request, @Body() body: unknown) {
    const session = await this.resolve(request);
    const input = disputeSchema.parse(body);
    return envelope(
      await this.portal.submitDispute({
        session,
        invoiceId: input.invoiceId ?? null,
        message: input.message,
        honeypot: input.companyWebsite,
        submittedIp: clientIp(request),
      }),
    );
  }

  /** The Bearer session resolution — the scoped plane's whole identity. */
  private async resolve(request: Request): Promise<PortalSession> {
    const authorization = request.header("authorization");
    if (authorization === undefined || !authorization.startsWith("Bearer ")) {
      // Shape-uniform with an invalid session (no oracle).
      const { PortalSessionInvalidError } = await import("../domain/portal-errors");
      throw new PortalSessionInvalidError();
    }
    return this.portal.resolveSession(authorization.slice("Bearer ".length));
  }
}
