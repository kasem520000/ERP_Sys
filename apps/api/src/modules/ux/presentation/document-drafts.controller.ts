import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Put, Query, Req } from "@nestjs/common";
import type { Request } from "express";

import { identityOf } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { envelope } from "../../../infra/http/envelope";
import { DocumentDraftsService } from "../application/document-drafts-service";

/**
 * PHASE-062 (W-214 — T-06, D-06): the autosave drafts' SELF-PLANE —
 * the SESSION_ROUTES family (the notifications self-plane pattern:
 * every authenticated user manages their OWN drafts; the permission
 * catalog gains NO key — the least-privilege floor, the same reading
 * the preferences self-plane carries). The userId comes from the
 * session, NEVER the body.
 *
 * - GET    /api/v1/ux/drafts?surfaceKey=…[&entityId=…] — the caller's
 *   own draft for the surface (null when none — the local-first
 *   fallback's own letter);
 * - PUT    /api/v1/ux/drafts — the debounced autosave upsert;
 * - DELETE /api/v1/ux/drafts?surfaceKey=…[&entityId=…] — the discard.
 */
@Controller("api/v1/ux/drafts")
export class DocumentDraftsController {
  constructor(private readonly drafts: DocumentDraftsService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  async read(@Req() request: Request, @Query("surfaceKey") surfaceKey: unknown, @Query("entityId") entityId: unknown) {
    const identity = requireIdentity(request);
    return envelope(await this.drafts.read(identity.userId, surfaceKey, entityId));
  }

  @Put()
  @HttpCode(HttpStatus.OK)
  async write(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input =
      typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    return envelope(
      await this.drafts.write(
        identity.userId,
        input.surfaceKey,
        input.entityId,
        input.payload,
      ),
    );
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async discard(@Req() request: Request, @Query("surfaceKey") surfaceKey: unknown, @Query("entityId") entityId: unknown) {
    const identity = requireIdentity(request);
    await this.drafts.discard(identity.userId, surfaceKey, entityId);
  }
}

function requireIdentity(request: Request) {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}
