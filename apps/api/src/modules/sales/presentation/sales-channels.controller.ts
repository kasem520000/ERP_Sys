import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, ParseUUIDPipe, Patch, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { SalesChannelsService } from "../application/sales-channels-service";

/**
 * Sales-channel routes (PHASE-060 W-182 — T-09; matrix §3.34 — the
 * 0206-seeded `sales.channels` key): the governed channel registry
 * (D-10 — NEW documents bind the registry by id; existing documents
 * keep their historical text verbatim) + the per-channel price-list
 * link the resolution engine's channel-price layer reads. Every
 * route is permission-guarded, feature-gated on `crm.depth`, and
 * returns the success envelope; the static `channels` segment
 * precedes `:id` (the Nest route-order law, the W-178 lesson).
 *
 * The update schema carries NO code field — the registry key is
 * IMMUTABLE after create (D-10: the bound documents' id axis never
 * moves under them).
 */

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const UUID = z.string().uuid();
const LIMIT = z.coerce.number().int().min(1).max(500);
const NOTE = z.string().min(1).max(2000).nullable().optional();
const CODE = z.string().regex(/^[\w-]{1,64}$/, "1..64 URL-safe word characters (the registry key)");
const NAME = z.string().min(1).max(200);

const createSchema = z.object({
  code: CODE,
  name: NAME,
  nameAr: z.string().min(1).max(200).nullable().optional(),
  priceListId: UUID.nullable().optional(),
  note: NOTE,
  noteAr: NOTE,
});

const updateSchema = z.object({
  name: NAME,
  nameAr: z.string().min(1).max(200).nullable().optional(),
  priceListId: UUID.nullable().optional(),
  note: NOTE,
  noteAr: NOTE,
});

@Controller("api/v1/sales")
export class SalesChannelsController {
  constructor(@Inject(SalesChannelsService) private readonly channels: SalesChannelsService) {}

  @Get("channels")
  @RequirePermissions("sales.channels")
  @RequireFeature("crm.depth")
  async list(@Query("activeOnly") activeOnly?: string, @Query("limit") limit?: string) {
    return envelope(
      await this.channels.list({
        activeOnly: activeOnly === "true" || activeOnly === "1",
        limit: LIMIT.parse(limit ?? 200),
      }),
    );
  }

  @Post("channels")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("sales.channels")
  @RequireFeature("crm.depth")
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createSchema.parse(body);
    return envelope(
      await this.channels.create({
        code: input.code,
        name: input.name,
        nameAr: input.nameAr ?? null,
        priceListId: input.priceListId ?? null,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Get("channels/:id")
  @RequirePermissions("sales.channels")
  @RequireFeature("crm.depth")
  async get(@Param("id", ParseUUIDPipe) id: string) {
    return envelope(await this.channels.find(id));
  }

  /** The configuration rewrite (the full shape — NO code: the registry
   * key is immutable; the version + 1 stamp). */
  @Patch("channels/:id")
  @RequirePermissions("sales.channels")
  @RequireFeature("crm.depth")
  async update(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = updateSchema.parse(body);
    return envelope(
      await this.channels.update(id, {
        name: input.name,
        nameAr: input.nameAr ?? null,
        priceListId: input.priceListId ?? null,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Post("channels/:id/activate")
  @RequirePermissions("sales.channels")
  @RequireFeature("crm.depth")
  async activate(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string) {
    const identity = requireIdentity(request);
    return envelope(await this.channels.activate(id, identity.userId));
  }

  @Post("channels/:id/deactivate")
  @RequirePermissions("sales.channels")
  @RequireFeature("crm.depth")
  async deactivate(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string) {
    const identity = requireIdentity(request);
    return envelope(await this.channels.deactivate(id, identity.userId));
  }
}
