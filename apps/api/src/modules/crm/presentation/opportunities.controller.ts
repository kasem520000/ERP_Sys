import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Put,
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
import { PipelineService } from "../application/pipeline-service";

/**
 * Opportunity pipeline routes (PHASE-060 T-02; matrix §3.36): the
 * configurable stage ladder + the opportunity register + the audited stage
 * moves + the weighted board read. Every route is permission-guarded (the
 * 0206-seeded `crm.opportunities` key), feature-gated on `crm.depth`
 * (the 0206-seeded flag — the ENTITLEMENT plane), Idempotency-Key'd by the
 * global POST guard, and returns the success envelope. Foreign or unknown
 * ids are 404-shaped (A7 — no existence disclosure). Opportunities are pure
 * CRM: no numbering, no ledger effects ever (MASTER-PLAN §0c) — the
 * weighted value is INV-043's shared derivation (the board read), never a
 * second implementation.
 *
 * Shares the `api/v1/crm` prefix with the leads family so the registered
 * route-permissions rows match byte-for-byte.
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
const KIND = z.enum(["OPEN", "WON", "LOST"]);
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const createOpportunitySchema = z.object({
  title: z.string().min(1).max(200),
  titleAr: z.string().min(1).max(200).nullable().optional(),
  stageId: UUID,
  partnerId: UUID.nullable().optional(),
  ownerUserId: UUID.nullable().optional(),
  sourceLeadId: UUID.nullable().optional(),
  value: z.string().regex(/^\d+(\.\d{1,4})?$/),
  currencyCode: z.string().length(3),
  probabilityOverride: z.coerce.number().int().min(0).max(100).nullable().optional(),
  expectedCloseDate: DATE.nullable().optional(),
  note: NOTE,
  noteAr: NOTE,
});

const updateOpportunitySchema = z.object({
  title: z.string().min(1).max(200).optional(),
  titleAr: z.string().min(1).max(200).nullable().optional(),
  partnerId: UUID.nullable().optional(),
  ownerUserId: UUID.nullable().optional(),
  value: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
  probabilityOverride: z.coerce.number().int().min(0).max(100).nullable().optional(),
  expectedCloseDate: DATE.nullable().optional(),
  note: NOTE,
  noteAr: NOTE,
});

const moveSchema = z.object({
  stageId: UUID,
  reason: z.string().min(1).max(200).optional(),
});

const createStageSchema = z.object({
  name: z.string().min(1).max(200),
  nameAr: z.string().min(1).max(200).nullable().optional(),
  position: z.coerce.number().int().min(0),
  kind: KIND,
  probabilityDefault: z.coerce.number().int().min(0).max(100),
  note: NOTE,
  noteAr: NOTE,
});

const patchStageSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  nameAr: z.string().min(1).max(200).nullable().optional(),
  position: z.coerce.number().int().min(0).optional(),
  kind: KIND.optional(),
  probabilityDefault: z.coerce.number().int().min(0).max(100).optional(),
  isActive: z.boolean().optional(),
  note: NOTE,
  noteAr: NOTE,
});

@Controller("api/v1/crm")
export class OpportunitiesController {
  constructor(@Inject(PipelineService) private readonly pipeline: PipelineService) {}

  // -- the opportunity register (D-03) --------------------------------------

  @Get("opportunities")
  @RequirePermissions("crm.opportunities")
  @RequireFeature("crm.depth")
  async list(
    @Query("stageId") stageId?: string,
    @Query("partnerId") partnerId?: string,
    @Query("ownerUserId") ownerUserId?: string,
    @Query("openOnly") openOnly?: string,
    @Query("limit") limit?: string,
  ) {
    return envelope(
      await this.pipeline.listOpportunities({
        stageId: stageId && UUID.safeParse(stageId).success ? stageId : undefined,
        partnerId: partnerId && UUID.safeParse(partnerId).success ? partnerId : undefined,
        ownerUserId: ownerUserId && UUID.safeParse(ownerUserId).success ? ownerUserId : undefined,
        openOnly: openOnly === "true",
        limit: LIMIT.parse(limit ?? 100),
      }),
    );
  }

  @Post("opportunities")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("crm.opportunities")
  @RequireFeature("crm.depth")
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createOpportunitySchema.parse(body);
    return envelope(
      await this.pipeline.createOpportunity({
        title: input.title,
        titleAr: input.titleAr ?? null,
        stageId: input.stageId,
        partnerId: input.partnerId ?? null,
        ownerUserId: input.ownerUserId ?? null,
        sourceLeadId: input.sourceLeadId ?? null,
        value: input.value,
        currencyCode: input.currencyCode,
        probabilityOverride: input.probabilityOverride ?? null,
        expectedCloseDate: input.expectedCloseDate ?? null,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Get("opportunities/weighted")
  @RequirePermissions("crm.opportunities")
  @RequireFeature("crm.depth")
  async weighted() {
    return envelope(await this.pipeline.weightedPipelineByStage());
  }

  @Get("opportunities/:id")
  @RequirePermissions("crm.opportunities")
  @RequireFeature("crm.depth")
  async get(@Param("id") id: string) {
    return envelope(await this.pipeline.findOpportunity(id));
  }

  @Put("opportunities/:id")
  @RequirePermissions("crm.opportunities")
  @RequireFeature("crm.depth")
  async update(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = updateOpportunitySchema.parse(body ?? {});
    return envelope(
      await this.pipeline.updateOpportunity(
        id,
        {
          title: input.title,
          titleAr: input.titleAr,
          partnerId: input.partnerId,
          ownerUserId: input.ownerUserId,
          value: input.value,
          probabilityOverride: input.probabilityOverride,
          expectedCloseDate: input.expectedCloseDate,
          note: input.note,
          noteAr: input.noteAr,
        },
        identity.userId,
      ),
    );
  }

  /** The audited stage move — the board's drag action lands here. */
  @Post("opportunities/:id/move")
  @RequirePermissions("crm.opportunities")
  @RequireFeature("crm.depth")
  async move(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = moveSchema.parse(body);
    return envelope(
      await this.pipeline.moveOpportunityStage(id, input.stageId, {
        reason: input.reason,
        actorId: identity.userId,
      }),
    );
  }

  // -- the stage ladder (D-02) ----------------------------------------------

  @Get("pipeline-stages")
  @RequirePermissions("crm.opportunities")
  @RequireFeature("crm.depth")
  async stages(@Query("includeInactive") includeInactive?: string) {
    return envelope(await this.pipeline.listStages(includeInactive === "true"));
  }

  @Post("pipeline-stages")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("crm.opportunities")
  @RequireFeature("crm.depth")
  async createStage(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createStageSchema.parse(body);
    return envelope(
      await this.pipeline.createStage({
        name: input.name,
        nameAr: input.nameAr ?? null,
        position: input.position,
        kind: input.kind,
        probabilityDefault: input.probabilityDefault,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Put("pipeline-stages/:id")
  @RequirePermissions("crm.opportunities")
  @RequireFeature("crm.depth")
  async patchStage(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = patchStageSchema.parse(body ?? {});
    return envelope(
      await this.pipeline.patchStage(
        id,
        {
          name: input.name,
          nameAr: input.nameAr,
          position: input.position,
          kind: input.kind,
          probabilityDefault: input.probabilityDefault,
          isActive: input.isActive,
          note: input.note,
          noteAr: input.noteAr,
        },
        identity.userId,
      ),
    );
  }

  /** The soft-disable-first delete: a referenced stage deactivates; an
   * unreferenced stage hard-deletes; a referenced INACTIVE stage refuses
   * with the honest count (D-02). */
  @Delete("pipeline-stages/:id")
  @RequirePermissions("crm.opportunities")
  @RequireFeature("crm.depth")
  async deleteStage(@Req() request: Request, @Param("id") id: string) {
    const identity = requireIdentity(request);
    await this.pipeline.deleteStage(id, identity.userId);
    return envelope({ deleted: true });
  }
}
