import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { RateLimiter, systemClock } from "../../identity/api/identity";
import { PartnerSessionInvalidError } from "../domain/growth-errors";
import {
  PartnerPortalService,
  type PartnerSession,
} from "../application/partner-portal-service";

/**
 * PHASE-065 (W-271 — T-04, CR-35/D-09, dated 2026-12-17): THE PARTNER
 * PORTAL — the reseller's own scoped plane at `api/v1/partner`, the
 * 060 customer-portal precedent EXACTLY (customer-portal.controller's
 * own shape, mirrored onto the partner registers):
 *
 * - `POST login` — THE ONE public pre-session route (PUBLIC_ROUTES 34
 *   → 35, the dated row in route-permissions.ts): the presented
 *   "{salt}.{secret}" credential resolves through W-270's
 *   verifyCredential (the platform UoW probe — partner_accounts is a
 *   platform-scoped register, so the platform UoW IS the pre-session
 *   read path, disclosed at the service); a SUSPENDED/RETIRED partner
 *   NEVER logs in (the shape-uniform typed refusal, no oracle); the
 *   per-IP RateLimiter (the portal's LOGIN_LIMITER Map class) owns
 *   the flood face. Idempotency-exempt per §1.5's session-creating
 *   class (the PUBLIC_ROUTES blanket — the portal login's own lane).
 * - `GET me` / `GET tenants` / `GET statements` — the session views:
 *   EVERY route resolves its OWN Bearer plane through the service's
 *   per-request re-read (the 0211 re-read class — a suspended
 *   partner's live session dies at its next request); NEVER a staff
 *   session, NEVER identity-inheritance, NEVER PUBLIC_ROUTES (the
 *   staff route table is unreachable from this plane — the token's
 *   own HMAC domain never verifies as a staff session or a device
 *   JWT; the permissions guard's "route declares no permission —
 *   session-only or public" path admits the controller's OWN token
 *   resolution, exactly the portal's standing).
 *
 * NO write routes on the partner plane (read-only by law — the writes
 * live on the console plane, growth.partners.manage). Reads carry no
 * audit row (the SLO precedent — the login's own log line + the
 * register's own stamps are the evidence this wave).
 */

/** The login's per-IP limiter (the portal login limiter's Map class). */
const LOGIN_LIMITER = new RateLimiter(systemClock, 10, 60_000);

const loginSchema = z.object({ credential: z.string().min(10).max(200) });

function clientIp(request: Request): string {
  const forwarded = request.header("x-forwarded-for");
  if (forwarded !== undefined && forwarded !== "") {
    return forwarded.split(",")[0]!.trim();
  }
  return request.ip ?? "unknown";
}

@Controller("api/v1/partner")
export class PartnerPortalController {
  constructor(
    @Inject(PartnerPortalService) private readonly portal: PartnerPortalService,
  ) {}

  /**
   * THE LOGIN — the ONE public pre-session route: the presented
   * "{salt}.{secret}" credential resolves through the platform-UoW
   * probe; the stateless 12h session token returns (the BFF holds it
   * in the dedicated httpOnly partner cookie — never a staff session
   * cookie, never the customer portal's).
   */
  @Post("login")
  @HttpCode(HttpStatus.OK)
  async login(@Req() request: Request, @Body() body: unknown) {
    LOGIN_LIMITER.consume(`partner-login:${clientIp(request)}`);
    const input = loginSchema.parse(body);
    return envelope(await this.portal.login({ credential: input.credential }));
  }

  /** The session introspection (the partner's own identity tuple). */
  @Get("me")
  @HttpCode(HttpStatus.OK)
  async me(@Req() request: Request) {
    const session = await this.resolve(request);
    return envelope(await this.portal.me(session));
  }

  /**
   * THE CONSENT-GATED BOARD: the attributed tenants' status ONLY
   * (name/plan/lifecycle stage/health band — the 0241 definer
   * projection's consent join is the floor, structural) + the
   * unconsented COUNT (a number — no names, no stages, no data about
   * the unconsented tenants, the honest reseller UX).
   */
  @Get("tenants")
  @HttpCode(HttpStatus.OK)
  async tenants(@Req() request: Request) {
    const session = await this.resolve(request);
    return envelope(await this.portal.tenantsBoard(session));
  }

  /** The partner's own commission statements (read-only list). */
  @Get("statements")
  @HttpCode(HttpStatus.OK)
  async statements(@Req() request: Request) {
    const session = await this.resolve(request);
    return envelope(await this.portal.statements(session));
  }

  /** The Bearer session resolution — the scoped plane's whole identity. */
  private async resolve(request: Request): Promise<PartnerSession> {
    const authorization = request.header("authorization");
    if (authorization === undefined || !authorization.startsWith("Bearer ")) {
      // Shape-uniform with an invalid session (no oracle).
      throw new PartnerSessionInvalidError();
    }
    return this.portal.resolveSession(authorization.slice("Bearer ".length));
  }
}
