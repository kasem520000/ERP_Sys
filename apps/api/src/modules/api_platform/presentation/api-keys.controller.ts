import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Put, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { ApiKeyService } from "../application/api-key-service";

/**
 * PHASE-055 (W-83 — T-03, IN-20/H-21): the API-key management surface
 * (session plane — the tenant's own settings screens). The `platform.`
 * path segment is the API-platform MODULE namespace (the matrix §3.31
 * naming disclosure) — these are TENANT-plane routes behind the ordinary
 * session + permission guards, never the platform-staff plane.
 *
 * The show-once law (INV-040): the ONLY response carrying raw key
 * material is the creation/rotation response — issued once, never
 * re-displayed, never stored, never logged (the grep proof at the
 * closure). Every other surface renders the register rows verbatim.
 */

const createSchema = z.object({
  name: z.string().min(1).max(200),
  nameAr: z.string().min(1).max(200).nullable().optional(),
  scopes: z.array(z.string().min(1).max(100)).min(1).max(394),
  rateLimitTier: z.enum(["STARTER", "BUSINESS", "ENTERPRISE"]).default("BUSINESS"),
  expiresAt: z.string().datetime().nullable().optional(),
  description: z.string().min(1).max(2000).nullable().optional(),
  descriptionAr: z.string().min(1).max(2000).nullable().optional(),
});

const rotateSchema = z.object({
  name: z.string().min(1).max(200).nullable().optional(),
  scopes: z.array(z.string().min(1).max(100)).min(1).max(394).nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});

/**
 * PHASE-055 (W-85 — T-05, the exact-match law): the allowlist PUT's input
 * floor — exact IP literals ONLY (IPv4 or IPv6; zod's own ip validation —
 * CIDR deliberately NOT shipped, never a silent parse). The 100-entry cap
 * is the editor's input-shape floor (an editor list, never a product
 * quota — the DB itself carries no cap).
 */
const allowlistSchema = z.object({
  // The exact IP literals — IPv4 or IPv6 (zod's own format pair; CIDR
  // deliberately not shipped — the exact-match law, never a silent parse).
  ips: z.array(z.union([z.ipv4(), z.ipv6()])).max(100),
});

/** The active-tenant-narrowed session (the UnauthenticatedError floor for
 * the anonymous + the tenant-less shapes — same as the module twins). */
function sessionOf(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

@Controller("api/v1/platform/api-keys")
export class ApiKeysController {
  constructor(@Inject(ApiKeyService) private readonly keys: ApiKeyService) {}

  @Get()
  @RequirePermissions("api.keys.manage")
  async list(@Req() request: Request): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      (await this.keys.list(identity.activeTenantId)).map((row) => ({
        ...row,
        // INV-040: the hash never leaves the server (the console renders
        // the display prefix + the register shape only).
        keyHash: undefined,
      })),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("api.keys.manage")
  async issue(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = createSchema.parse(body);
    const result = await this.keys.issue(
      identity.userId,
      identity.activeTenantId,
      new Set(identity.permissions ?? []),
      {
        name: input.name,
        nameAr: input.nameAr ?? null,
        scopes: input.scopes,
        rateLimitTier: input.rateLimitTier,
        expiresAt: input.expiresAt ?? null,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
      },
    );
    return envelope({
      // THE SHOW-ONCE RAW — the only surface it ever appears on.
      rawKey: result.rawKey,
      key: { ...result.row, keyHash: undefined },
    });
  }

  @Post(":id/rotate")
  @RequirePermissions("api.keys.rotate")
  async rotate(@Req() request: Request, @Param("id") id: string, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = rotateSchema.parse(body ?? {});
    const result = await this.keys.rotate(
      identity.userId,
      identity.activeTenantId,
      new Set(identity.permissions ?? []),
      id,
      {
        name: input.name ?? null,
        scopes: input.scopes ?? null,
        expiresAt: input.expiresAt ?? null,
      },
    );
    return envelope({
      rawKey: result.rawKey,
      key: { ...result.row, keyHash: undefined },
    });
  }

  @Put(":id/scopes")
  @RequirePermissions("api.scopes.manage")
  async updateScopes(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = z.object({ scopes: z.array(z.string().min(1).max(100)).min(1).max(394) }).parse(body);
    const row = await this.keys.updateScopes(
      identity.userId,
      identity.activeTenantId,
      new Set(identity.permissions ?? []),
      id,
      input.scopes,
    );
    return envelope({ ...row, keyHash: undefined });
  }

  @Post(":id/revoke")
  @RequirePermissions("api.keys.manage")
  async revoke(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    await this.keys.revoke(identity.userId, identity.activeTenantId, id);
    return envelope({ revoked: id });
  }

  // PHASE-055 (W-85 — T-05, D-10): the allowlist editor + the usage panel —
  // the per-key management family (the exact-match law + the counters'
  // DATA-SLOT read).

  @Get(":id/allowlist")
  @RequirePermissions("api.allowlists.manage")
  async getAllowlist(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope({ keyId: id, ips: await this.keys.getAllowlist(identity.activeTenantId, id) });
  }

  @Put(":id/allowlist")
  @RequirePermissions("api.allowlists.manage")
  async replaceAllowlist(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = allowlistSchema.parse(body);
    const ips = await this.keys.replaceAllowlist(
      identity.userId,
      identity.activeTenantId,
      id,
      input.ips,
    );
    return envelope({ keyId: id, ips });
  }

  @Get(":id/usage")
  @RequirePermissions("api.usage.view")
  async getUsage(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(await this.keys.getUsage(identity.activeTenantId, id));
  }
}
