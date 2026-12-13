import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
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
import { LoyaltyService } from "../application/loyalty-service";

/**
 * Loyalty admin routes (PHASE-061 W-194 — T-02; matrix §3.37): the
 * program register, the per-partner accounts, the account ledger drill,
 * the manual adjust, and the enrollment act. Every route is
 * permission-guarded (the 0215-seeded `pos.loyalty` key), feature-gated
 * on `pos.retail_suite` (the 0215-seeded flag), Idempotency-Key'd by the
 * global POST guard, and returns the success envelope. Foreign or
 * unknown ids are 404-shaped (A7 — no existence disclosure).
 *
 * THE CHECKOUT ACTS (the earn at the POS sale + the redeem at the
 * tender) are NOT here — they ride the sale path's own key
 * (`pos.sales.sell`) inside the sale UoW (the least-privilege floor the
 * matrix §3.37 discloses); this console is the back-office plane.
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
const NAME = z.string().min(1).max(200);
const CODE = z.string().regex(/^[A-Za-z0-9._-]{1,60}$/);

const tierSchema = z.object({
  name: NAME,
  thresholdPoints: z.coerce.number().int().min(0),
  discountPercent: z.coerce.number().min(0).max(100).optional(),
});

const createProgramSchema = z.object({
  name: NAME,
  nameAr: z.string().min(1).max(300).nullable().optional(),
  code: CODE,
  earnKind: z.enum(["PER_AMOUNT", "PER_ITEM"]),
  earnPointsPerUnit: z.coerce.number().positive(),
  earnUnitAmount: z.coerce.number().positive().default(1),
  expiryDays: z.coerce.number().int().positive().nullable().optional(),
  valuationRate: z.coerce.number().min(0).default(0.01),
  tiers: z.array(tierSchema).max(10).default([]),
  note: z.string().max(2000).nullable().optional(),
  noteAr: z.string().max(3000).nullable().optional(),
});

const enrollSchema = z.object({
  programId: UUID,
  partnerId: UUID,
  note: z.string().max(2000).nullable().optional(),
});

const adjustSchema = z.object({
  points: z.coerce.number().int().refine((v) => v !== 0, "must be non-zero"),
  reason: z.string().min(1).max(500),
});

const statusSchema = z.object({
  status: z.enum(["ACTIVE", "SUSPENDED"]),
});

@Controller("api/v1/pos/loyalty")
export class LoyaltyController {
  constructor(
    // PHASE-061 (W-199 — the honest DI repair): the EXPLICIT @Inject (a
    // fully-bare constructor resolves as ZERO dependencies under the
    // esbuild/tsx plane — every route would have crashed on the undefined
    // service; annotation-only, zero behavior change).
    @Inject(LoyaltyService) private readonly loyalty: LoyaltyService,
  ) {}

  @Post("programs")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.loyalty")
  async createProgram(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createProgramSchema.parse(body);
    const row = await this.loyalty.createProgram({
      name: input.name,
      nameAr: input.nameAr ?? null,
      code: input.code,
      earnKind: input.earnKind,
      earnPointsPerUnit: String(input.earnPointsPerUnit),
      earnUnitAmount: String(input.earnUnitAmount),
      expiryDays: input.expiryDays ?? null,
      valuationRate: String(input.valuationRate),
      tiers: input.tiers,
      note: input.note ?? null,
      noteAr: input.noteAr ?? null,
      actorId: identity.userId,
    });
    return envelope({ program: row });
  }

  @Get("programs")
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.loyalty")
  async listPrograms(
    @Query("limit") limit?: string,
    @Query("activeOnly") activeOnly?: string,
  ) {
    const parsedLimit = LIMIT.parse(limit ?? 100);
    const rows = await this.loyalty.listPrograms({
      activeOnly: activeOnly === "true",
      limit: parsedLimit,
    });
    return envelope({ programs: rows });
  }

  @Get("programs/:id")
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.loyalty")
  async getProgram(@Param("id") id: string) {
    const row = await this.loyalty.findProgram(UUID.parse(id));
    return envelope({ program: row });
  }

  @Post("accounts")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.loyalty")
  async enroll(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = enrollSchema.parse(body);
    const row = await this.loyalty.enroll({
      programId: input.programId,
      partnerId: input.partnerId,
      actorId: identity.userId,
      note: input.note ?? null,
    });
    return envelope({ account: row });
  }

  @Get("accounts")
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.loyalty")
  async listAccounts(
    @Query("partnerId") partnerId?: string,
    @Query("limit") limit?: string,
  ) {
    const parsedLimit = LIMIT.parse(limit ?? 100);
    const partnerFilter = partnerId === undefined ? undefined : UUID.parse(partnerId);
    const rows = await this.loyalty.listAccounts({
      partnerId: partnerFilter,
      limit: parsedLimit,
    });
    return envelope({ accounts: rows });
  }

  @Get("accounts/:id")
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.loyalty")
  async getAccount(@Param("id") id: string) {
    const read = await this.loyalty.findAccount(UUID.parse(id));
    return envelope(read);
  }

  @Get("accounts/:id/ledger")
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.loyalty")
  async accountLedger(@Param("id") id: string, @Query("limit") limit?: string) {
    const parsedLimit = LIMIT.parse(limit ?? 100);
    const rows = await this.loyalty.accountLedger(UUID.parse(id), parsedLimit);
    return envelope({ ledger: rows });
  }

  // PHASE-061 (W-195 — T-03): THE CUSTOMER TIER DISPLAY (the partners
  // console's own read — the master plan's "the customer tier display"):
  // the partner's every enrollment with the DERIVED tier (the ladder
  // re-read over the lifetime fold — never a stored copy), the next rung,
  // and the outstanding points. THE MODULE-BOUNDARY LAW: the route lives
  // HERE, on the pos plane (the loyalty registers are pos-owned; a
  // partners-module controller would need pos's stores — and partners →
  // pos is a cycle the DEPENDENCY_RULES §2.1 graph bans: pos → sales →
  // partners already stands). The pos.loyalty key guards it; the partners
  // CONSOLE (the web plane, W-203) reads this route with the
  // least-privilege grant it already holds for the loyalty drill.
  @Get("partners/:partnerId/summary")
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.loyalty")
  async partnerSummary(@Param("partnerId") partnerId: string) {
    const summary = await this.loyalty.partnerSummary(UUID.parse(partnerId));
    return envelope({ summary });
  }

  @Post("accounts/:id/adjust")
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.loyalty")
  async adjust(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = adjustSchema.parse(body);
    const row = await this.loyalty.adjust({
      accountId: UUID.parse(id),
      points: input.points,
      reason: input.reason,
      actorId: identity.userId,
    });
    return envelope({ ledger: row });
  }

  @Post("accounts/:id/status")
  @RequireFeature("pos.retail_suite")
  @RequirePermissions("pos.loyalty")
  async setStatus(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = statusSchema.parse(body);
    await this.loyalty.setAccountStatus(UUID.parse(id), input.status, identity.userId);
    return envelope({ status: input.status });
  }
}
