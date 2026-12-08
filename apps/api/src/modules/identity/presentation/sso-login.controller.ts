import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { SsoLoginService } from "../application/sso-login-service";
import { LOGIN_LIMITER } from "../infrastructure/rate-limiter";

/**
 * PHASE-058 (W-135 — T-03, CR-28/H-20/IN-28, dated 2026-12-08): the SSO
 * LOGIN INTEGRATION's two PUBLIC routes (the pre-session class — matrix
 * §3.34's own route-plane reading; PUBLIC_ROUTES 19 → 21):
 *
 * - GET  /api/v1/identity/sso/login?email=… — the tenant-resolved IdP
 *   redirect (the email-first login surface: the domain resolves the
 *   tenant + its ACTIVE configuration through the 0188 definer
 *   projection; the redirect is minted with a single-use 128-bit state).
 *   Rate-limited per-IP (the LOGIN_LIMITER's own class — a state-flood
 *   cannot enumerate domains unboundedly).
 * - POST /api/v1/identity/sso/callback — the single callback (the SPA
 *   relay contract: `{ samlResponse, relayState }` — the browser-side ACS
 *   relays the IdP's POST — or `{ code, state }` — the SPA's OIDC redirect
 *   handler relays the code). The state pops (single-use), the assertion
 *   verifies STRICTLY, the D-04 account-linking/JIT policy applies, and
 *   the session issues through the SAME SessionService the password
 *   login rides. The response is the login response's own shape.
 *
 * The shipped password/TOTP login stack is NOT touched (the phase doc
 * §2's out-of-scope fence — these are ADDITIVE public surfaces beside it).
 */

const loginQuerySchema = z.object({
  email: z.string().email().max(320),
});

const callbackSchema = z.union([
  z.object({
    samlResponse: z.string().min(1).max(500_000),
    relayState: z.string().min(16).max(200),
  }),
  z.object({
    code: z.string().min(1).max(2048),
    state: z.string().min(16).max(200),
  }),
]);

function clientIp(request: Request): string {
  const forwarded = request.header("x-forwarded-for");
  if (forwarded !== undefined && forwarded !== "") {
    return forwarded.split(",")[0]!.trim();
  }
  return request.ip ?? "unknown";
}

@Controller("api/v1/identity/sso")
export class SsoLoginController {
  constructor(@Inject(SsoLoginService) private readonly sso: SsoLoginService) {}

  /** GET /api/v1/identity/sso/login — the tenant-resolved IdP redirect
   * (public, rate-limited; Idempotency-exempt per the login class). */
  @Get("login")
  @HttpCode(HttpStatus.OK)
  async login(@Req() request: Request, @Query() query: unknown) {
    LOGIN_LIMITER.consume(`sso-login:${clientIp(request)}`);
    const input = loginQuerySchema.parse(query);
    const redirect = await this.sso.resolveRedirect(input.email);
    return envelope(redirect);
  }

  /** POST /api/v1/identity/sso/callback — the strict verification + the
   * account-linking/JIT policy + the session issuance (public; the state
   * IS the anti-replay credential — single-use by the register). */
  @Post("callback")
  @HttpCode(HttpStatus.OK)
  async callback(@Req() request: Request, @Body() body: unknown) {
    LOGIN_LIMITER.consume(`sso-callback:${clientIp(request)}`);
    const input = callbackSchema.parse(body);
    const result = await this.sso.completeLogin(input);
    return envelope(result);
  }
}
