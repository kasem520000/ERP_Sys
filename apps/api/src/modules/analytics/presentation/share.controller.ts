/**
 * PHASE-057 (W-126 — T-11, CR-27; D-11/PP-27): the report shares'
 * session-plane routes:
 *
 * - POST  /api/v1/analytics/shares — the issuance (the plaintext token
 *   rides EXACTLY ONCE on this response — the 055/056 sealed-token law;
 *   the register stores ONLY the SHA-256 hash);
 * - GET   /api/v1/analytics/shares — the register read (the metadata
 *   ONLY — never the token hash, never the plaintext);
 * - POST  /api/v1/analytics/shares/:id/revoke — the honest terminal
 *   (idempotent; the register carries NO delete — an access artifact is
 *   frozen evidence).
 *
 * Every route is permission-guarded (analytics.shares — the 0179-seeded
 * key, the owner-template class: the shares create access tokens, the
 * riskiest act on the plane) and feature-gated (analytics.self_service).
 */
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { ShareService, createShareSchema, type ShareMetadata } from "../application/share-service";

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const UUID = z.string().uuid();

const listSharesQuerySchema = z.object({
  definitionId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

/** The register read (the metadata ONLY — never the token hash, never
 * the plaintext; the hash is not exposable material). */
function renderShare(row: ShareMetadata): Record<string, unknown> {
  return {
    id: row.id,
    shareNo: row.shareNo,
    definitionId: row.definitionId,
    locale: row.locale,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    version: row.version,
  };
}

@Controller("/api/v1/analytics/shares")
export class ShareController {
  constructor(@Inject(ShareService) private readonly shares: ShareService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.shares")
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createShareSchema.parse(body);
    const issued = await this.shares.createShare({
      definitionId: input.definitionId,
      params: input.params ?? {},
      locale: input.locale,
      expiresInDays: input.expiresInDays,
      actorId: identity.userId,
    });
    return envelope({
      // The plaintext token rides EXACTLY ONCE (this response and nowhere
      // else — the sealed-token law).
      token: issued.token,
      share: renderShare(issued.share),
    });
  }

  @Get()
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.shares")
  async list(@Query() query: unknown) {
    const input = listSharesQuerySchema.parse(query);
    const rows = await this.shares.listShares({
      definitionId: input.definitionId,
      limit: input.limit ?? 50,
    });
    return envelope({ shares: rows.map(renderShare) });
  }

  @Post(":id/revoke")
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.shares")
  async revoke(@Param("id") id: string) {
    await this.shares.revokeShare(UUID.parse(id));
  }
}
