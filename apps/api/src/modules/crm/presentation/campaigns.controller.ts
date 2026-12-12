import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, Param, Post, Put, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { CampaignService } from "../application/campaign-service";

/**
 * Campaign routes (PHASE-060 T-04; matrix §3.36): the campaign register +
 * the LEAD|PARTNER attribution + the memo cost register + the ROI read.
 * Every route is permission-guarded (the 0206-seeded `crm.campaigns` key),
 * feature-gated on `crm.depth`, and returns the success envelope. Foreign
 * or unknown ids are 404-shaped (A7). The costs are a documented memo
 * register — never auto-posted (the honest boundary); the ROI reads the
 * attributed posted-invoice revenue through the documented 30-day window.
 *
 * Shares the `api/v1/crm` prefix with the leads/opportunity families so
 * the registered route-permissions rows match byte-for-byte.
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
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const STATUS = z.enum(["DRAFT", "ACTIVE", "COMPLETED", "CANCELLED"]);

const createSchema = z.object({
  name: z.string().min(1).max(200),
  nameAr: z.string().min(1).max(200).nullable().optional(),
  startsOn: DATE.nullable().optional(),
  endsOn: DATE.nullable().optional(),
  channelId: UUID.nullable().optional(),
  note: NOTE,
  noteAr: NOTE,
});

const updateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  nameAr: z.string().min(1).max(200).nullable().optional(),
  status: STATUS.optional(),
  startsOn: DATE.nullable().optional(),
  endsOn: DATE.nullable().optional(),
  channelId: UUID.nullable().optional(),
  note: NOTE,
  noteAr: NOTE,
});

const memberSchema = z.discriminatedUnion("memberType", [
  z.object({ memberType: z.literal("LEAD"), leadId: UUID, note: NOTE }),
  z.object({ memberType: z.literal("PARTNER"), partnerId: UUID, note: NOTE }),
]);

const costSchema = z.object({
  incurredOn: DATE,
  amount: z.string().regex(/^\d+(\.\d{1,4})?$/),
  currencyCode: z.string().length(3),
  category: z.string().min(1).max(200).nullable().optional(),
  note: NOTE,
  noteAr: NOTE,
});

@Controller("api/v1/crm")
export class CampaignsController {
  constructor(@Inject(CampaignService) private readonly campaigns: CampaignService) {}

  @Get("campaigns")
  @RequirePermissions("crm.campaigns")
  @RequireFeature("crm.depth")
  async list(@Query("status") status?: string, @Query("limit") limit?: string) {
    return envelope(
      await this.campaigns.list({
        status: status !== undefined && STATUS.safeParse(status).success ? status : undefined,
        limit: LIMIT.parse(limit ?? 100),
      }),
    );
  }

  @Post("campaigns")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("crm.campaigns")
  @RequireFeature("crm.depth")
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createSchema.parse(body);
    return envelope(
      await this.campaigns.create({
        name: input.name,
        nameAr: input.nameAr ?? null,
        startsOn: input.startsOn ?? null,
        endsOn: input.endsOn ?? null,
        channelId: input.channelId ?? null,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Get("campaigns/:id")
  @RequirePermissions("crm.campaigns")
  @RequireFeature("crm.depth")
  async get(@Param("id") id: string) {
    return envelope(await this.campaigns.find(id));
  }

  @Put("campaigns/:id")
  @RequirePermissions("crm.campaigns")
  @RequireFeature("crm.depth")
  async update(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = updateSchema.parse(body ?? {});
    return envelope(
      await this.campaigns.update(
        id,
        {
          name: input.name,
          nameAr: input.nameAr,
          status: input.status,
          startsOn: input.startsOn,
          endsOn: input.endsOn,
          channelId: input.channelId,
          note: input.note,
          noteAr: input.noteAr,
        },
        identity.userId,
      ),
    );
  }

  @Get("campaigns/:id/members")
  @RequirePermissions("crm.campaigns")
  @RequireFeature("crm.depth")
  async members(@Param("id") id: string) {
    return envelope(await this.campaigns.listMembers(id));
  }

  @Post("campaigns/:id/members")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("crm.campaigns")
  @RequireFeature("crm.depth")
  async addMember(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = memberSchema.parse(body);
    return envelope(
      await this.campaigns.addMember(
        id,
        {
          memberType: input.memberType,
          leadId: input.memberType === "LEAD" ? input.leadId : null,
          partnerId: input.memberType === "PARTNER" ? input.partnerId : null,
          note: input.note ?? null,
        },
        identity.userId,
      ),
    );
  }

  @Delete("campaigns/:id/members/:memberId")
  @RequirePermissions("crm.campaigns")
  @RequireFeature("crm.depth")
  async removeMember(
    @Req() request: Request,
    @Param("id") id: string,
    @Param("memberId") memberId: string,
  ) {
    const identity = requireIdentity(request);
    await this.campaigns.removeMember(id, memberId, identity.userId);
    return envelope({ deleted: true });
  }

  @Get("campaigns/:id/costs")
  @RequirePermissions("crm.campaigns")
  @RequireFeature("crm.depth")
  async costs(@Param("id") id: string) {
    return envelope(await this.campaigns.listCosts(id));
  }

  @Post("campaigns/:id/costs")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("crm.campaigns")
  @RequireFeature("crm.depth")
  async addCost(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = costSchema.parse(body);
    return envelope(
      await this.campaigns.addCost(
        id,
        {
          incurredOn: input.incurredOn,
          amount: input.amount,
          currencyCode: input.currencyCode,
          category: input.category ?? null,
          note: input.note ?? null,
          noteAr: input.noteAr ?? null,
        },
        identity.userId,
      ),
    );
  }

  @Delete("campaigns/:id/costs/:costId")
  @RequirePermissions("crm.campaigns")
  @RequireFeature("crm.depth")
  async removeCost(
    @Req() request: Request,
    @Param("id") id: string,
    @Param("costId") costId: string,
  ) {
    const identity = requireIdentity(request);
    await this.campaigns.removeCost(id, costId, identity.userId);
    return envelope({ deleted: true });
  }

  /** D-04's ROI read — the attributed revenue (the documented 30-day
   * window over the member partners ∪ the lead-converted partners)
   * versus Σ costs; NULL roiPercent when the costs are 0 (the honest
   * division guard). */
  @Get("campaigns/:id/roi")
  @RequirePermissions("crm.campaigns")
  @RequireFeature("crm.depth")
  async roi(@Param("id") id: string) {
    return envelope(await this.campaigns.roi(id));
  }
}
