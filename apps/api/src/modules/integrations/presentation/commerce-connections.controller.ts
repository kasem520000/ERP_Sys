/**
 * PHASE-056 (W-104 — T-09, D-10): the commerce channel connections' routes —
 * the session-plane connection-management surface (the integrations screen's
 * own plane; the web board lands at W-110):
 *
 * - POST /api/v1/integrations/channels — connect (the OAuth code exchange,
 *   sealed at rest; the woocommerce keys' direct arrival);
 * - GET  /api/v1/integrations/channels — the register read (platform/status);
 * - GET  /api/v1/integrations/channels/:id — the detail (the health state
 *   verbatim — last_call_ok/last_call_at/last_error, the DATA-SLOT law);
 * - POST /api/v1/integrations/channels/:id/refresh — the sealed token
 *   rotation (the documented refresh grant);
 * - POST /api/v1/integrations/channels/:id/health-check — the REAL last-call
 *   probe (never a fabricated healthy face);
 * - POST /api/v1/integrations/channels/:id/disconnect — the deliberate
 *   act with its stamps.
 *
 * Every route is permission-guarded (integrations.channels.manage — the 0169
 * seeded key, owner-only per the 0158 integration-admin class) and
 * feature-gated (integrations.commerce — the 0169 seeded flag,
 * business+enterprise); POSTs ride the global Idempotency-Key guard.
 *
 * PHASE-056 (W-110 — T-15, D-15): the register rows render through
 * renderConnection — the SEALED TOKEN TRIPLE never leaves the server (the
 * 055 renderEndpoint precedent, the state-only display law: tokenExpiresAt /
 * tokenRotatedAt alone are the display state; the ciphertext/iv/tag columns
 * stay server-side at every response, W-104's sealed-at-rest law's own
 * read face).
 */
import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { CommerceConnectionsService } from "../application/commerce-connections";
import { type CommerceConnectionRow } from "../infrastructure/commerce-connections.store";

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const UUID = z.string().uuid();

const connectSchema = z
  .object({
    platform: z.enum(["salla", "zid", "shopify", "woocommerce"]),
    storeName: z.string().min(1).max(200),
    storeUrl: z.string().min(8).max(500).nullable().optional(),
    authorizationCode: z.string().min(1).max(2000).nullable().optional(),
    redirectUri: z.string().min(8).max(2000).nullable().optional(),
    consumerKey: z.string().min(8).max(200).nullable().optional(),
    consumerSecret: z.string().min(8).max(200).nullable().optional(),
    description: z.string().min(1).max(2000).nullable().optional(),
    descriptionAr: z.string().min(1).max(2000).nullable().optional(),
  })
  .refine(
    (value) =>
      value.platform === "woocommerce"
        ? (value.consumerKey ?? "").length > 0 && (value.consumerSecret ?? "").length > 0
        : (value.authorizationCode ?? "").length > 0,
    {
      message:
        "salla/zid/shopify connect through the authorization code; woocommerce connects through the admin-created consumer key + secret",
    },
  );

const listQuerySchema = z.object({
  platform: z.enum(["salla", "zid", "shopify", "woocommerce"]).optional(),
  status: z.enum(["CONNECTED", "TOKEN_EXPIRED", "DISCONNECTED", "ERROR"]).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

const emptySchema = z.object({});

/** The register row the board renders — the sealed token triple NEVER
 * leaves the server (the state-only display law, the 055 renderEndpoint
 * precedent). */
function renderConnection(row: CommerceConnectionRow): Record<string, unknown> {
  return {
    id: row.id,
    connectionNo: row.connectionNo,
    platform: row.platform,
    storeName: row.storeName,
    storeUrl: row.storeUrl,
    grantedScopes: row.grantedScopes,
    tokenExpiresAt: row.tokenExpiresAt,
    tokenRotatedAt: row.tokenRotatedAt,
    status: row.status,
    disconnectedAt: row.disconnectedAt,
    disconnectedBy: row.disconnectedBy,
    lastCallOk: row.lastCallOk,
    lastCallAt: row.lastCallAt,
    lastError: row.lastError,
    lastSyncAt: row.lastSyncAt,
    description: row.description,
    descriptionAr: row.descriptionAr,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
  };
}

@Controller("/api/v1/integrations")
export class CommerceConnectionsController {
  constructor(
    @Inject(CommerceConnectionsService) private readonly connections: CommerceConnectionsService,
  ) {}

  @Post("channels")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("integrations.commerce")
  @RequirePermissions("integrations.channels.manage")
  async connect(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = connectSchema.parse(body);
    return envelope(
      await this.connections.connect({
        platform: input.platform,
        storeName: input.storeName,
        storeUrl: input.storeUrl ?? null,
        authorizationCode: input.authorizationCode ?? null,
        redirectUri: input.redirectUri ?? null,
        consumerKey: input.consumerKey ?? null,
        consumerSecret: input.consumerSecret ?? null,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
        actorId: identity.userId,
      }).then(renderConnection),
    );
  }

  @Get("channels")
  @RequireFeature("integrations.commerce")
  @RequirePermissions("integrations.channels.manage")
  async list(
    @Req() request: Request,
    @Query("platform") platform?: string,
    @Query("status") status?: string,
    @Query("limit") limit?: string,
  ) {
    requireIdentity(request);
    const input = listQuerySchema.parse({
      ...(platform === undefined || platform === "" ? {} : { platform }),
      ...(status === undefined || status === "" ? {} : { status }),
      ...(limit === undefined || limit === "" ? {} : { limit }),
    });
    return envelope(
      (
        await this.connections.list({
          platform: input.platform,
          status: input.status,
          limit: input.limit ?? 200,
        })
      ).map(renderConnection),
    );
  }

  @Get("channels/:id")
  @RequireFeature("integrations.commerce")
  @RequirePermissions("integrations.channels.manage")
  async get(@Req() request: Request, @Param("id") id: string) {
    requireIdentity(request);
    return envelope(renderConnection(await this.connections.getConnection(UUID.parse(id))));
  }

  @Post("channels/:id/refresh")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("integrations.commerce")
  @RequirePermissions("integrations.channels.manage")
  async refresh(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    emptySchema.parse(body ?? {});
    return envelope(
      renderConnection(
        await this.connections.refreshTokens({
          connectionId: UUID.parse(id),
          actorId: identity.userId,
        }),
      ),
    );
  }

  @Post("channels/:id/health-check")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("integrations.commerce")
  @RequirePermissions("integrations.channels.manage")
  async healthCheck(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    emptySchema.parse(body ?? {});
    return envelope(
      renderConnection(
        await this.connections.healthCheck({
          connectionId: UUID.parse(id),
          actorId: identity.userId,
        }),
      ),
    );
  }

  @Post("channels/:id/disconnect")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("integrations.commerce")
  @RequirePermissions("integrations.channels.manage")
  async disconnect(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    emptySchema.parse(body ?? {});
    return envelope(
      renderConnection(
        await this.connections.disconnect({
          connectionId: UUID.parse(id),
          actorId: identity.userId,
        }),
      ),
    );
  }
}
