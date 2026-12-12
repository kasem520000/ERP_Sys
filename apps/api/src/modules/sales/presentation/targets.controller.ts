import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, Param, ParseUUIDPipe, Post, Put, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { TargetService } from "../application/target-service";

/**
 * Sales-target routes (PHASE-060 T-05; matrix §3.36 — the 0206-seeded
 * `sales.targets` key): the REP|TEAM|TERRITORY × period register + THE
 * VS-ACTUAL READ (the 057 dataset law — the governed `sales` dataset
 * through the executor; the TEAM axis renders the honest N/A record).
 * Every route is permission-guarded, feature-gated on `crm.depth`, and
 * returns the success envelope; foreign or unknown ids are 404-shaped
 * (A7).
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
const YEAR = z.coerce.number().int().min(2000).max(2100);
const MONTH = z.coerce.number().int().min(1).max(12);
const NOTE = z.string().min(1).max(2000).nullable().optional();

const createSchema = z
  .object({
    targetKind: z.enum(["REP", "TEAM", "TERRITORY"]),
    targetUserId: UUID.nullable().optional(),
    targetTerritoryId: UUID.nullable().optional(),
    teamLabel: z.string().min(1).max(200).nullable().optional(),
    periodYear: YEAR,
    periodMonth: MONTH.nullable().optional(),
    amount: z.string().regex(/^\d+(\.\d{1,4})?$/),
    currencyCode: z.string().length(3),
    note: NOTE,
    noteAr: NOTE,
  })
  .superRefine((value, ctx) => {
    if (value.targetKind === "REP" && (value.targetUserId ?? null) === null) {
      ctx.addIssue({ code: "custom", message: "a REP target requires the target user id" });
    }
    if (value.targetKind === "TEAM" && (value.teamLabel ?? null) === null) {
      ctx.addIssue({ code: "custom", message: "a TEAM target requires the team label" });
    }
    if (value.targetKind === "TERRITORY" && (value.targetTerritoryId ?? null) === null) {
      ctx.addIssue({ code: "custom", message: "a TERRITORY target requires the territory id" });
    }
  });

const updateSchema = z.object({
  amount: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
  note: NOTE,
  noteAr: NOTE,
});

@Controller("api/v1/sales")
export class TargetsController {
  constructor(@Inject(TargetService) private readonly targets: TargetService) {}

  @Get("targets")
  @RequirePermissions("sales.targets")
  @RequireFeature("crm.depth")
  async list(
    @Query("year") year?: string,
    @Query("month") month?: string,
    @Query("limit") limit?: string,
  ) {
    return envelope(
      await this.targets.list({
        year: year === undefined ? undefined : YEAR.parse(year),
        month: month === undefined ? undefined : MONTH.parse(month),
        limit: LIMIT.parse(limit ?? 200),
      }),
    );
  }

  @Post("targets")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("sales.targets")
  @RequireFeature("crm.depth")
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createSchema.parse(body);
    return envelope(
      await this.targets.create({
        targetKind: input.targetKind,
        targetUserId: input.targetUserId ?? null,
        targetTerritoryId: input.targetTerritoryId ?? null,
        teamLabel: input.teamLabel ?? null,
        periodYear: input.periodYear,
        periodMonth: input.periodMonth ?? null,
        amount: input.amount,
        currencyCode: input.currencyCode,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  /** D-05's vs-actual read: the period's targets paired with their
   * actuals through the governed dataset (the 057 law — the whitelist +
   * the bound parameters + the OA-06 budget; never raw SQL here). */
  @Get("targets/vs-actual")
  @RequirePermissions("sales.targets")
  @RequireFeature("crm.depth")
  async vsActual(
    @Query("year") year?: string,
    @Query("month") month?: string,
    @Query("limit") limit?: string,
  ) {
    return envelope(
      await this.targets.vsActual({
        year: YEAR.parse(year ?? ""),
        month: month === undefined ? undefined : MONTH.parse(month),
        limit: LIMIT.parse(limit ?? 200),
      }),
    );
  }

  @Get("targets/:id")
  @RequirePermissions("sales.targets")
  @RequireFeature("crm.depth")
  async get(@Param("id", ParseUUIDPipe) id: string) {
    return envelope(await this.targets.find(id));
  }

  @Put("targets/:id")
  @RequirePermissions("sales.targets")
  @RequireFeature("crm.depth")
  async update(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const identity = requireIdentity(request);
    const input = updateSchema.parse(body ?? {});
    return envelope(
      await this.targets.update(
        id,
        { amount: input.amount, note: input.note, noteAr: input.noteAr },
        identity.userId,
      ),
    );
  }

  @Delete("targets/:id")
  @RequirePermissions("sales.targets")
  @RequireFeature("crm.depth")
  async remove(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string) {
    const identity = requireIdentity(request);
    await this.targets.remove(id, identity.userId);
    return envelope({ deleted: true });
  }
}
