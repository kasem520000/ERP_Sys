import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { PosApiTokenService } from "../application/pos-api-token-service";

/**
 * PHASE-061 (W-199 — T-07, D-07; matrix §3.37): THE EXTERNAL-POS TOKEN
 * MANAGEMENT SURFACE — the session plane's own console (the 055
 * api-keys controller's shape verbatim adapted). Every route is
 * permission-guarded (the 0215-seeded `pos.api_tokens` key — "the
 * risky surface: a token pushes orders, hence its own key never folded
 * into a broader one"), feature-gated on `pos.retail_suite`,
 * Idempotency-Key'd by the global POST guard, and returns the success
 * envelope. Foreign or unknown ids are 404-shaped (A7 — no existence
 * disclosure).
 *
 * THE SHOW-ONCE LAW (the 055 INV-040 first floor, carried): the ONLY
 * response carrying raw token material is the creation/rotation
 * response — issued once, never re-displayed, never stored, never
 * logged. Every other surface renders the register rows verbatim (the
 * hash NEVER leaves the server).
 */

const UUID = z.string().uuid();
const LIMIT = z.coerce.number().int().min(1).max(500);

const createSchema = z.object({
  name: z.string().min(1).max(200),
  nameAr: z.string().min(1).max(300).nullable().optional(),
  scopes: z.array(z.string().min(1).max(100)).min(1).max(2),
  rateLimitPerMinute: z.coerce.number().int().min(1).max(10000).default(60),
  expiresAt: z.string().datetime().nullable().optional(),
  description: z.string().min(1).max(2000).nullable().optional(),
  descriptionAr: z.string().min(1).max(3000).nullable().optional(),
});

const rotateSchema = z.object({
  name: z.string().min(1).max(200).nullable().optional(),
  scopes: z.array(z.string().min(1).max(100)).min(1).max(2).nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});

/** The active-tenant-narrowed session (the UnauthenticatedError floor for
 * the anonymous + the tenant-less shapes — the module twins' own shape). */
function sessionOf(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

@Controller("api/v1/pos/tokens")
export class PosApiTokensController {
  constructor(@Inject(PosApiTokenService) private readonly tokens: PosApiTokenService) {}

  @Get()
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.api_tokens")
  async list(@Req() request: Request, @Query("limit") limit?: string): Promise<unknown> {
    const identity = sessionOf(request);
    const parsedLimit = LIMIT.parse(limit ?? 100);
    return envelope(
      (await this.tokens.list(identity.activeTenantId, parsedLimit)).map((row) => ({
        ...row,
        // The hash-only law: the hash never leaves the server (the
        // console renders the display prefix + the register shape only).
        keyHash: undefined,
      })),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.api_tokens")
  async issue(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = createSchema.parse(body);
    const result = await this.tokens.issue(identity.userId, identity.activeTenantId, {
      name: input.name,
      nameAr: input.nameAr ?? null,
      scopes: input.scopes,
      rateLimitPerMinute: input.rateLimitPerMinute,
      expiresAt: input.expiresAt ?? null,
      description: input.description ?? null,
      descriptionAr: input.descriptionAr ?? null,
    });
    return envelope({
      // THE SHOW-ONCE RAW — the only surface it ever appears on.
      rawToken: result.rawToken,
      token: { ...result.row, keyHash: undefined },
    });
  }

  @Post(":id/rotate")
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.api_tokens")
  async rotate(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = rotateSchema.parse(body ?? {});
    const result = await this.tokens.rotate(identity.userId, identity.activeTenantId, UUID.parse(id), {
      name: input.name ?? null,
      scopes: input.scopes ?? null,
      expiresAt: input.expiresAt ?? null,
    });
    return envelope({
      rawToken: result.rawToken,
      token: { ...result.row, keyHash: undefined },
    });
  }

  @Post(":id/revoke")
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.api_tokens")
  async revoke(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    await this.tokens.revoke(identity.userId, identity.activeTenantId, UUID.parse(id));
    return envelope({ revoked: id });
  }
}
