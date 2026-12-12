import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, ParseUUIDPipe, Patch, Post, Delete, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { TerritoryService } from "../application/territory-service";

/**
 * Territory routes (PHASE-060 T-05; matrix §3.36 — the 0206-seeded
 * `sales.territories` key): the geographic/rule tree CRUD (the
 * soft-disable-first delete) + the partner/rep assignment windows with
 * THE OVERLAP LAW (the service layer's clear typed error) + the
 * partner's territory resolution read. Every route is permission-guarded,
 * feature-gated on `crm.depth` (the targets/territories family), and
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
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const NOTE = z.string().min(1).max(2000).nullable().optional();

const createSchema = z.object({
  code: z.string().min(1).max(64),
  name: z.string().min(1).max(200),
  nameAr: z.string().min(1).max(200).nullable().optional(),
  parentId: UUID.nullable().optional(),
  ruleNote: NOTE,
  ruleNoteAr: NOTE,
  note: NOTE,
  noteAr: NOTE,
});

const patchSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  nameAr: z.string().min(1).max(200).nullable().optional(),
  parentId: UUID.nullable().optional(),
  ruleNote: NOTE,
  ruleNoteAr: NOTE,
  isActive: z.boolean().optional(),
  note: NOTE,
  noteAr: NOTE,
});

const assignmentSchema = z
  .object({
    partnerId: UUID.nullable().optional(),
    userId: UUID.nullable().optional(),
    validFrom: DATE,
    validTo: DATE.nullable().optional(),
    note: NOTE,
    noteAr: NOTE,
  })
  .refine(
    (value) => (value.partnerId ?? null) !== (value.userId ?? null) && (value.partnerId !== undefined || value.userId !== undefined),
    "an assignment carries exactly one target — a partner id XOR a rep user id",
  );

@Controller("api/v1/sales")
export class TerritoriesController {
  constructor(@Inject(TerritoryService) private readonly territories: TerritoryService) {}

  @Get("territories")
  @RequirePermissions("sales.territories")
  @RequireFeature("crm.depth")
  async list(@Query("activeOnly") activeOnly?: string, @Query("limit") limit?: string) {
    return envelope(
      await this.territories.list(activeOnly === "true", LIMIT.parse(limit ?? 200)),
    );
  }

  @Post("territories")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("sales.territories")
  @RequireFeature("crm.depth")
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createSchema.parse(body);
    return envelope(
      await this.territories.create({
        code: input.code,
        name: input.name,
        nameAr: input.nameAr ?? null,
        parentId: input.parentId ?? null,
        ruleNote: input.ruleNote ?? null,
        ruleNoteAr: input.ruleNoteAr ?? null,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  /** D-06's resolution read: the partner's territory at a date (the
   * newest active window). Declared BEFORE the :id routes — the static
   * path wins Nest's registration order (the :id pipe would otherwise
   * swallow it). */
  @Get("territories/resolve-partner")
  @RequirePermissions("sales.territories")
  @RequireFeature("crm.depth")
  async resolvePartner(@Query("partnerId") partnerId?: string, @Query("on") on?: string) {
    const partner = UUID.parse(partnerId ?? "");
    const onDate = DATE.parse(on ?? "");
    return envelope(await this.territories.partnerTerritory(partner, onDate));
  }

  @Get("territories/:id")
  @RequirePermissions("sales.territories")
  @RequireFeature("crm.depth")
  async get(@Param("id", ParseUUIDPipe) id: string) {
    return envelope(await this.territories.find(id));
  }

  @Patch("territories/:id")
  @RequirePermissions("sales.territories")
  @RequireFeature("crm.depth")
  async patch(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = patchSchema.parse(body ?? {});
    return envelope(
      await this.territories.update(
        id,
        {
          name: input.name,
          nameAr: input.nameAr,
          parentId: input.parentId,
          ruleNote: input.ruleNote,
          ruleNoteAr: input.ruleNoteAr,
          isActive: input.isActive,
          note: input.note,
          noteAr: input.noteAr,
        },
        identity.userId,
      ),
    );
  }

  @Delete("territories/:id")
  @RequirePermissions("sales.territories")
  @RequireFeature("crm.depth")
  async remove(@Req() request: Request, @Param("id", ParseUUIDPipe) id: string) {
    const identity = requireIdentity(request);
    return envelope(await this.territories.remove(id, identity.userId));
  }

  @Get("territories/:id/assignments")
  @RequirePermissions("sales.territories")
  @RequireFeature("crm.depth")
  async assignments(@Param("id", ParseUUIDPipe) id: string) {
    return envelope(await this.territories.listAssignments(id));
  }

  @Post("territories/:id/assignments")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("sales.territories")
  @RequireFeature("crm.depth")
  async addAssignment(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
  ) {
    const identity = requireIdentity(request);
    const input = assignmentSchema.parse(body);
    return envelope(
      await this.territories.addAssignment(
        id,
        {
          partnerId: input.partnerId ?? null,
          userId: input.userId ?? null,
          validFrom: input.validFrom,
          validTo: input.validTo ?? null,
          note: input.note ?? null,
          noteAr: input.noteAr ?? null,
        },
        identity.userId,
      ),
    );
  }

  @Delete("territories/:id/assignments/:assignmentId")
  @RequirePermissions("sales.territories")
  @RequireFeature("crm.depth")
  async removeAssignment(
    @Req() request: Request,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("assignmentId", ParseUUIDPipe) assignmentId: string,
  ) {
    const identity = requireIdentity(request);
    await this.territories.removeAssignment(id, assignmentId, identity.userId);
    return envelope({ deleted: true });
  }
}
