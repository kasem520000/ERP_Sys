/**
 * PHASE-057 (W-127 — T-12, CR-27): the saved views' SESSION-plane routes —
 * the per-user self surface (the notifications self-plane pattern; the
 * matrix carries no permission key for self resources):
 *
 * - POST   /api/v1/analytics/views — save the current filter set as a
 *   named view (private by default; the explicit share flag rides the
 *   body — D-10);
 * - GET    /api/v1/analytics/views?surfaceKey=… — the surface's register
 *   read (the caller's OWN rows + the explicitly shared rows);
 * - PATCH  /api/v1/analytics/views/:id — the owner's rename/share/params
 *   act (the ownership gate: unknown and private-of-another render the
 *   IDENTICAL 404; a shared view of another user is the typed 403);
 * - DELETE /api/v1/analytics/views/:id — the owner's delete.
 *
 * Every route is feature-gated (analytics.self_service — the 0179 seeded
 * flag; the SESSION_ROUTES + controller-level feature gate is the
 * workflow/tasks self-plane precedent) and session-authenticated
 * (SESSION_ROUTES 31 → 35 — never a permission key: the views are the
 * user's own navigation convenience on surfaces that enforce their own
 * gates; the view only writes URLs, never the board).
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import {
  createViewSchema,
  listViewsQuerySchema,
  updateViewSchema,
  ViewService,
} from "../application/view-service";
import type { SavedView } from "../application/view-service";

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const UUID = z.string().uuid();

function renderView(row: SavedView): Record<string, unknown> {
  return {
    id: row.id,
    userId: row.userId,
    surfaceKey: row.surfaceKey,
    name: row.name,
    filters: row.filters,
    shared: row.shared,
    columns: row.columns,
    sort: row.sort,
    isDefault: row.isDefault,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    version: row.version,
  };
}

@Controller("/api/v1/analytics/views")
export class ViewController {
  constructor(@Inject(ViewService) private readonly views: ViewService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("analytics.self_service")
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createViewSchema.parse(body);
    return envelope(
      renderView(
        await this.views.createView({
          surfaceKey: input.surfaceKey,
          name: input.name,
          filters: input.filters,
          shared: input.shared ?? false,
          columns: input.columns as Record<string, unknown> | undefined,
          sort: input.sort,
          isDefault: input.isDefault,
          actorId: identity.userId,
        }),
      ),
    );
  }

  @Get()
  @RequireFeature("analytics.self_service")
  async list(@Req() request: Request, @Query() query: unknown) {
    const identity = requireIdentity(request);
    const input = listViewsQuerySchema.parse(query);
    return envelope({
      views: (
        await this.views.listViews({
          surfaceKey: input.surfaceKey,
          actorId: identity.userId,
          limit: input.limit ?? 100,
        })
      ).map(renderView),
    });
  }

  @Patch(":id")
  @RequireFeature("analytics.self_service")
  async update(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = updateViewSchema.parse(body);
    return envelope(
      renderView(
        await this.views.updateView(UUID.parse(id), {
          name: input.name,
          filters: input.filters as Record<string, unknown> | undefined,
          shared: input.shared,
          columns: input.columns as Record<string, unknown> | undefined,
          sort: input.sort,
          isDefault: input.isDefault,
        }, identity.userId),
      ),
    );
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireFeature("analytics.self_service")
  async remove(@Req() request: Request, @Param("id") id: string) {
    const identity = requireIdentity(request);
    await this.views.deleteView(UUID.parse(id), identity.userId);
  }
}
