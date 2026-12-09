import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../api/identity";
import { LOGIN_LIMITER } from "../infrastructure/rate-limiter";
import { PasskeyService } from "../application/passkey-service";
import type { PasskeyRow } from "../infrastructure/passkey.store";

/**
 * PHASE-058 (W-138 — T-06, CR-28/IN-31/IN-32/G-20, dated 2026-12-08): the
 * PASSKEY SELF PLANE — the user's security profile's own family (D-07:
 * passkey enrollment and management live in the user's security profile —
 * the notifications self-plane pattern, SESSION_ROUTES 35 → 39):
 *
 * - POST   /api/v1/identity/passkeys/enrollment-options — the
 *   registration options (the user's existing credentials excluded);
 * - POST   /api/v1/identity/passkeys — the enrollment completion (the
 *   attestation verifies + the credential lands with the nickname);
 * - GET    /api/v1/identity/passkeys — the user's own register read;
 * - DELETE /api/v1/identity/passkeys/:id — the revoke (the honest
 *   terminal; the recovery path is the EXISTING stack — password + TOTP +
 *   admin reset).
 *
 * THE PUBLIC TWIN (the login flow's own arm): POST
 * /api/v1/identity/passkeys/assertion-options — the pre-session class
 * (discoverable credentials: the options disclose NO user identity; the
 * challenge is the only server state; rate-limited per-IP through the
 * LOGIN_LIMITER's own class — PUBLIC_ROUTES 21 → 22). The login request
 * carries the assertion itself (the LoginService's MFA gate — a passkey
 * satisfies MFA exactly as TOTP does).
 */

const enrollSchema = z.object({
  nickname: z.string().min(1).max(80),
  response: z.unknown(),
});

const UUID = z.string().uuid();

/** The active-tenant-narrowed session (the module's own pattern). */
function sessionOf(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

function clientIp(request: Request): string {
  const forwarded = request.header("x-forwarded-for");
  if (forwarded !== undefined && forwarded !== "") {
    return forwarded.split(",")[0]!.trim();
  }
  return request.ip ?? "unknown";
}

function renderPasskey(row: PasskeyRow): Record<string, unknown> {
  return {
    id: row.id,
    nickname: row.nickname,
    transports: row.transports,
    signCount: row.signCount,
    lastUsedAt: row.lastUsedAt,
    createdAt: row.createdAt,
  };
}

@Controller("api/v1/identity/passkeys")
export class PasskeysController {
  constructor(@Inject(PasskeyService) private readonly passkeys: PasskeyService) {}

  /** POST /api/v1/identity/passkeys/enrollment-options — the self plane's
   * enrollment start (the single-use challenge rides the options). */
  @Post("enrollment-options")
  @HttpCode(HttpStatus.OK)
  async enrollmentOptions(@Req() request: Request) {
    const identity = sessionOf(request);
    const user = identity.user;
    const options = await this.passkeys.startEnrollment(
      identity.activeTenantId,
      identity.userId,
      user.email,
    );
    return envelope(options);
  }

  /** POST /api/v1/identity/passkeys — the enrollment completion (the
   * attestation verifies; the credential lands with the nickname). */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async enroll(@Req() request: Request, @Body() body: unknown) {
    const identity = sessionOf(request);
    const input = enrollSchema.parse(body);
    const row = await this.passkeys.completeEnrollment(
      identity.userId,
      identity.activeTenantId,
      identity.userId,
      input.nickname,
      // The response rides the verifier's own shape (the zod pass is a
      // presence floor; the typed verification floor lives at the
      // service).
      input.response as never,
    );
    return envelope(renderPasskey(row));
  }

  /** GET /api/v1/identity/passkeys — the user's own register read (the
   * display fragment only — never the public key material). */
  @Get()
  @HttpCode(HttpStatus.OK)
  async list(@Req() request: Request) {
    const identity = sessionOf(request);
    const rows = await this.passkeys.listPasskeys(identity.activeTenantId, identity.userId);
    return envelope({ passkeys: rows.map(renderPasskey) });
  }

  /** DELETE /api/v1/identity/passkeys/:id — the revoke (the honest
   * terminal; the row survives — this register has NO delete). */
  @Delete(":id")
  @HttpCode(HttpStatus.OK)
  async revoke(@Req() request: Request, @Param("id") id: string) {
    const identity = sessionOf(request);
    await this.passkeys.revokePasskey(identity.userId, identity.activeTenantId, identity.userId, UUID.parse(id));
    return envelope({ revoked: true });
  }

  /** POST /api/v1/identity/passkeys/assertion-options — THE PUBLIC TWIN
   * (the login flow's arm: discoverable credentials, no user identity
   * disclosed; the challenge is the only server state; rate-limited
   * per-IP — the sso-login class). */
  @Post("assertion-options")
  @HttpCode(HttpStatus.OK)
  async assertionOptions(@Req() request: Request) {
    LOGIN_LIMITER.consume(`passkey-options:${clientIp(request)}`);
    const options = await this.passkeys.startAssertion();
    return envelope(options);
  }
}
