/**
 * PHASE-062 (W-223 — T-15, D-14): THE SYNC CONFLICT RESOLUTION
 * SURFACES (TB-34/OA-02) — the user-facing plane over the EXISTING
 * conflict machinery:
 *
 * - GET  /api/v1/ux/sync-conflicts — the conflict list (the
 *   inbox_commands REJECTED rows with the resolution state — the
 *   same register the health service's conflictsByType reads);
 * - GET  /api/v1/ux/sync-conflicts/resolutions — the resolutions
 *   register (newest-first; the 0227 register's own history scan);
 * - POST /api/v1/ux/sync-conflicts/resolutions — the resolution act
 *   (KEEP_SERVER | KEEP_CLIENT | MANUAL_MERGE) — the row + the
 *   audit event (the 0227 header's own law).
 *
 * THE GATE: the sync-admin family's own key (sync.settings.manage —
 * the health console's key; the conflict console is the health
 * plane's deeper drill) — NO new permission key (the 0228
 * least-privilege floor's own letter; the drift stays 467 = 467).
 */
import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req } from "@nestjs/common";
import type { Request } from "express";

import { identityOf } from "../../../infra/context/session-context";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { envelope } from "../../../infra/http/envelope";
import { UnauthenticatedError } from "../../identity/api/identity";
import { SyncConflictsService } from "../application/sync-conflicts-service";

@Controller("api/v1/ux/sync-conflicts")
export class SyncConflictsController {
  constructor(private readonly syncConflicts: SyncConflictsService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("sync.settings.manage")
  async list(@Req() request: Request) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.syncConflicts.list(identity.activeTenantId));
  }

  /** The resolutions register (newest-first). */
  @Get("resolutions")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("sync.settings.manage")
  async listResolutions(@Req() request: Request) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.syncConflicts.listResolutions(identity.activeTenantId));
  }

  /** The resolution act — the row + the audit event. */
  @Post("resolutions")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("sync.settings.manage")
  async resolve(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input =
      typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    return envelope(
      await this.syncConflicts.resolve(identity.activeTenantId, identity.userId, {
        deviceId: input.deviceId,
        inboxCommandId: input.inboxCommandId,
        entityType: input.entityType,
        entityRef: input.entityRef,
        conflictKind: input.conflictKind,
        resolution: input.resolution,
        resolutionNote: input.resolutionNote,
      }),
    );
  }
}

/** The tenant-scoped floor (the branding precedent): no identity or
 * no active tenant → no conflict console. */
function requireTenantIdentity(request: Request) {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return { ...identity, activeTenantId: identity.activeTenantId };
}
