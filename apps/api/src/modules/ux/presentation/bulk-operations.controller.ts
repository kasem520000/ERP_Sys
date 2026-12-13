import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";

import { identityOf } from "../../../infra/context/session-context";
import { effectivePermissions } from "../../identity/infrastructure/identity.store";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { envelope } from "../../../infra/http/envelope";
import { BulkOperationsService } from "../application/bulk-operations-service";

/**
 * PHASE-062 (W-212 — T-04, D-05): the bulk operations plane (FD-01 —
 * the L1-21 batch-operations home; PP-32 the live progress; FD-10 the
 * reversal-only undo):
 *
 * - The READS are SESSION_ROUTES (every tenant member watches the
 *   tenant's batch jobs — the register is RLS-tenant-scoped, the
 *   poll the panel rides).
 * - The WRITES (create/undo/cancel) gate on ux.bulk-operations.execute
 *   + the ux.excellence_suite flag (CR-36 f — the feature-gated family
 *   the 0228 grants seeded); the op's OWN permission key is checked at
 *   the service floor at SUBMIT and re-checked at EXECUTION (the
 *   intersection law — never the client's menu trusted).
 * - The undo composes the registry's REVERSAL op over the source's
 *   succeeded rows (a NEW job, undo_of set) — never a mutation.
 */
@Controller("api/v1/ux/bulk-operations")
export class BulkOperationsController {
  constructor(private readonly bulk: BulkOperationsService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  async list(@Req() request: Request, @Query("limit") limit: unknown) {
    await requireIdentity(request);
    const parsed =
      typeof limit === "string" && limit !== "" ? Math.min(Number.parseInt(limit, 10) || 20, 50) : 20;
    return envelope(await this.bulk.list(parsed));
  }

  @Get(":id")
  @HttpCode(HttpStatus.OK)
  async read(@Req() request: Request, @Param("id") id: unknown) {
    await requireIdentity(request);
    if (typeof id !== "string" || id === "") {
      return envelope(null);
    }
    return envelope(await this.bulk.read(id));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("ux.excellence_suite")
  @RequirePermissions("ux.bulk-operations.execute")
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = await requireIdentity(request);
    const input =
      typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
    return envelope(
      await this.bulk.create(
        {
          tenantId: identity.activeTenantId ?? "",
          actorId: identity.userId,
          permissions: identity.permissions ?? (await effectivePermissions(identity.userId, identity.activeTenantId ?? "")),
        },
        { op: input.op, targetIds: input.targetIds },
      ),
    );
  }

  @Post(":id/undo")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("ux.excellence_suite")
  @RequirePermissions("ux.bulk-operations.execute")
  async undo(@Req() request: Request, @Param("id") id: unknown) {
    const identity = await requireIdentity(request);
    if (typeof id !== "string" || id === "") {
      return envelope(null);
    }
    return envelope(
      await this.bulk.undo(
        {
          tenantId: identity.activeTenantId ?? "",
          actorId: identity.userId,
          permissions: identity.permissions ?? (await effectivePermissions(identity.userId, identity.activeTenantId ?? "")),
        },
        id,
      ),
    );
  }

  @Post(":id/cancel")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("ux.excellence_suite")
  @RequirePermissions("ux.bulk-operations.execute")
  async cancel(@Req() request: Request, @Param("id") id: unknown) {
    await requireIdentity(request);
    if (typeof id !== "string" || id === "") {
      return envelope(null);
    }
    return envelope(await this.bulk.cancel(id));
  }
}

async function requireIdentity(request: Request) {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity;
}
