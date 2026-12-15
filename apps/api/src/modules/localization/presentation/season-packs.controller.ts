/**
 * PHASE-063 (W-236 — T-06, D-05 + DF-02): THE SEASON PACKS ROUTES —
 * the seasonal register's own plane (the localization family's FIRST
 * routes — the 063 service waves' own; the family's earlier waves were
 * pure services consumed at other modules' seams):
 *
 * - POST   /api/v1/localization/season-packs — the pack create (draft)
 * - GET    /api/v1/localization/season-packs — the register (kind/status filters)
 * - GET    /api/v1/localization/season-packs/:id — the pack detail
 * - PATCH  /api/v1/localization/season-packs/:id — the metadata update (draft only)
 * - POST   /api/v1/localization/season-packs/:id/activate — draft → active
 * - POST   /api/v1/localization/season-packs/:id/archive — active → archived
 * - GET    /api/v1/localization/season-packs/:id/demand-profiles — the 043 feed's authoring register
 * - PUT    /api/v1/localization/season-packs/:id/demand-profiles — the per-item upsert
 * - DELETE /api/v1/localization/season-packs/:id/demand-profiles/:itemId — the profile remove
 * - POST   /api/v1/localization/season-packs/:id/budget — the seasonal budget MATERIALIZATION
 *   (the existing budgeting planes — a real DRAFT budget + grid)
 * - POST   /api/v1/localization/season-packs/:id/shift-pattern — the seasonal shift APPLY
 *   (the existing 045 roster engine over the pack window)
 * - GET    /api/v1/localization/season-windows — the Hijri window DERIVATION read
 *   (the Umm al-Qura single source; the create form's picker)
 *
 * THE GATES: every route rides the family's single key
 * localization.seasons.manage (the 0231-seeded key — the plan's own
 * family-key reading, the sales.rebates precedent) + the family flag
 * localization.seasons (W-230's closed catalog, CONSUMED never
 * re-registered — an unflagged tenant gets the typed feature refusal,
 * never a half-family). Foreign/unknown ids are 404-shaped (A7 — RLS
 * makes them indistinguishable). The engine-consumption seams
 * (budget/shift) surface the EXISTING engines' own typed refusals —
 * the single-authority law.
 */
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { envelope } from "../../../infra/http/envelope";
import { SEASONS_FEATURE_FLAG, SEASON_KINDS } from "../domain/season-packs";
import { SeasonPacksService } from "../application/season-packs-service";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
const KIND = z.enum(SEASON_KINDS);
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");
const NAME = z.string().min(1).max(200);
const TEXT = z.string().min(1).max(2_000).nullable().optional();
const MONEY = z.string().regex(/^\d+(\.\d{1,4})?$/, "a non-negative decimal (≤ 4dp)");
const PCT = z.string().regex(/^\d+(\.\d{1,4})?$/, "a non-negative decimal (≤ 4dp)");

const budgetTemplateSchema = z
  .object({
    lines: z
      .array(z.object({ accountId: UUID, amount: MONEY }))
      .max(2_000),
  })
  .default({ lines: [] });

const shiftPatternSchema = z.array(z.union([UUID, z.null()])).length(7);

const createPackSchema = z.object({
  name: NAME,
  nameAr: TEXT,
  kind: KIND,
  windowStart: ISO_DATE,
  windowEnd: ISO_DATE,
  budgetTemplate: budgetTemplateSchema.optional(),
  shiftPattern: shiftPatternSchema.optional(),
  note: TEXT,
  noteAr: TEXT,
});

const updatePackSchema = z.object({
  name: NAME.optional(),
  nameAr: TEXT,
  windowStart: ISO_DATE.optional(),
  windowEnd: ISO_DATE.optional(),
  budgetTemplate: budgetTemplateSchema.optional(),
  shiftPattern: shiftPatternSchema.optional(),
  note: TEXT,
  noteAr: TEXT,
});

const upsertProfileSchema = z.object({
  itemId: UUID,
  upliftPct: PCT,
  demandFactor: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, "a positive decimal (≤ 4dp)")
    .nullable()
    .optional(),
  note: TEXT,
  noteAr: TEXT,
});

const materializeSchema = z.object({
  fiscalYearId: UUID,
  name: NAME.optional(),
  note: TEXT,
});

const applyShiftSchema = z.object({
  employeeIds: z.array(UUID).min(1).max(200),
});

const windowQuerySchema = z.object({
  kind: KIND,
  ah: z.coerce.number().int().min(1340).max(1500),
});

@Controller("api/v1/localization")
export class SeasonPacksController {
  constructor(private readonly seasons: SeasonPacksService) {}

  @Post("season-packs")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(SEASONS_FEATURE_FLAG)
  @RequirePermissions("localization.seasons.manage")
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = createPackSchema.parse(body);
    return envelope(
      await this.seasons.create(
        {
          ...input,
          budgetTemplate: input.budgetTemplate ?? undefined,
          nameAr: input.nameAr ?? null,
          note: input.note ?? null,
          noteAr: input.noteAr ?? null,
        },
        identity.userId,
      ),
    );
  }

  @Get("season-packs")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SEASONS_FEATURE_FLAG)
  @RequirePermissions("localization.seasons.manage")
  async list(
    @Query("kind") kind?: string,
    @Query("status") status?: string,
  ) {
    return envelope(
      await this.seasons.list({
        kind: kind === undefined || kind === "" ? undefined : KIND.parse(kind),
        status: status === undefined || status === "" ? undefined : status,
      }),
    );
  }

  @Get("season-windows")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SEASONS_FEATURE_FLAG)
  @RequirePermissions("localization.seasons.manage")
  async windowSuggestion(@Req() request: Request, @Query("kind") kind?: string, @Query("ah") ah?: string) {
    requireTenantIdentity(request);
    const query = windowQuerySchema.parse({
      kind: kind ?? "",
      ah: ah === undefined || ah === "" ? "" : ah,
    });
    return envelope(await this.seasons.windowSuggestion(query.kind, query.ah));
  }

  @Get("season-packs/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SEASONS_FEATURE_FLAG)
  @RequirePermissions("localization.seasons.manage")
  async get(@Param("id") id: unknown) {
    return envelope(await this.seasons.get(UUID.parse(id)));
  }

  @Patch("season-packs/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SEASONS_FEATURE_FLAG)
  @RequirePermissions("localization.seasons.manage")
  async patch(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = updatePackSchema.parse(body);
    return envelope(await this.seasons.update(UUID.parse(id), input, identity.userId));
  }

  @Post("season-packs/:id/activate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SEASONS_FEATURE_FLAG)
  @RequirePermissions("localization.seasons.manage")
  async activate(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.seasons.activate(UUID.parse(id), identity.userId));
  }

  @Post("season-packs/:id/archive")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SEASONS_FEATURE_FLAG)
  @RequirePermissions("localization.seasons.manage")
  async archive(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.seasons.archive(UUID.parse(id), identity.userId));
  }

  @Get("season-packs/:id/demand-profiles")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SEASONS_FEATURE_FLAG)
  @RequirePermissions("localization.seasons.manage")
  async listProfiles(@Param("id") id: unknown) {
    return envelope(await this.seasons.listProfiles(UUID.parse(id)));
  }

  @Put("season-packs/:id/demand-profiles")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SEASONS_FEATURE_FLAG)
  @RequirePermissions("localization.seasons.manage")
  async upsertProfile(
    @Req() request: Request,
    @Param("id") id: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    const input = upsertProfileSchema.parse(body);
    return envelope(
      await this.seasons.upsertProfile(
        UUID.parse(id),
        {
          itemId: input.itemId,
          upliftPct: input.upliftPct,
          demandFactor: input.demandFactor ?? null,
          note: input.note ?? null,
          noteAr: input.noteAr ?? null,
        },
        identity.userId,
      ),
    );
  }

  @Delete("season-packs/:id/demand-profiles/:itemId")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SEASONS_FEATURE_FLAG)
  @RequirePermissions("localization.seasons.manage")
  async removeProfile(
    @Req() request: Request,
    @Param("id") id: unknown,
    @Param("itemId") itemId: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    await this.seasons.removeProfile(UUID.parse(id), UUID.parse(itemId), identity.userId);
    return envelope({ removed: true });
  }

  @Post("season-packs/:id/budget")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(SEASONS_FEATURE_FLAG)
  @RequirePermissions("localization.seasons.manage")
  async materializeBudget(
    @Req() request: Request,
    @Param("id") id: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    const input = materializeSchema.parse(body);
    return envelope(
      await this.seasons.materializeBudget(
        UUID.parse(id),
        { fiscalYearId: input.fiscalYearId, name: input.name ?? null, note: input.note ?? null },
        identity.userId,
      ),
    );
  }

  @Post("season-packs/:id/shift-pattern")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SEASONS_FEATURE_FLAG)
  @RequirePermissions("localization.seasons.manage")
  async applyShiftPattern(
    @Req() request: Request,
    @Param("id") id: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    const input = applyShiftSchema.parse(body);
    return envelope(
      await this.seasons.applyShiftPattern(UUID.parse(id), {
        employeeIds: input.employeeIds,
        actorId: identity.userId,
      }),
    );
  }
}
