import {
  Body,
  Controller,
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

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { RiskService } from "../application/risk-service";

/**
 * PHASE-058 (W-143 — T-11, CR-28/G-06, dated 2026-12-09): the
 * corporate-risk register's session-plane routes — the governance
 * board's own family (`/governance/risk`, the W-147 web plane's
 * backend — the L1-18 catalog surface since v3.1/CR-46):
 *
 * - GET   /api/v1/governance/risk — the register read (the status filter
 *   + THE DUE-FOR-REVIEW filter — the L1-18 binding's own surface: the
 *   review cycles feeding the audit program);
 * - GET   /api/v1/governance/risk/:id — the entry read;
 * - POST  /api/v1/governance/risk — the entry create (the 1..5 axes, the
 *   treatment ladder, the review cycle);
 * - PATCH /api/v1/governance/risk/:id — the axes/mitigation/treatment
 *   PATCH (the merged-pair floor);
 * - POST  /api/v1/governance/risk/:id/status — the status ladder (OPEN →
 *   MITIGATED | CLOSED; MITIGATED → CLOSED);
 * - POST  /api/v1/governance/risk/:id/review — THE REVIEW ACT (the
 *   recorded review bumps the due axis by the cycle — the catalog's own
 *   heartbeat).
 *
 * Every route is permission-guarded (`governance.risk` — the
 * 0187-seeded key, matrix §3.34) and feature-gated (`governance.suite`).
 */

const createSchema = z.object({
  category: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/),
  title: z.string().min(1).max(300),
  titleAr: z.string().max(300).nullable().optional(),
  description: z.string().max(4_000).nullable().optional(),
  likelihood: z.number().int().min(1).max(5),
  impact: z.number().int().min(1).max(5),
  mitigation: z.string().max(4_000).nullable().optional(),
  treatment: z.enum(["MITIGATE", "ACCEPT", "TRANSFER", "AVOID"]),
  ownerId: z.string().uuid().nullable().optional(),
  reviewCycleDays: z.number().int().min(7).max(3650).default(90),
});

const patchSchema = z.object({
  likelihood: z.number().int().min(1).max(5).optional(),
  impact: z.number().int().min(1).max(5).optional(),
  mitigation: z.string().max(4_000).nullable().optional(),
  treatment: z.enum(["MITIGATE", "ACCEPT", "TRANSFER", "AVOID"]).optional(),
  ownerId: z.string().uuid().nullable().optional(),
  reviewCycleDays: z.number().int().min(7).max(3650).optional(),
});

const statusSchema = z.object({
  status: z.enum(["OPEN", "MITIGATED", "CLOSED"]),
});

const reviewSchema = z.object({
  note: z.string().max(4_000).nullable().optional(),
});

const UUID = z.string().uuid();

/** The active-tenant-narrowed session (the module's own pattern). */
function sessionOf(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

@Controller("api/v1/governance/risk")
export class RiskController {
  constructor(@Inject(RiskService) private readonly risk: RiskService) {}

  @Get()
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.risk")
  async list(
    @Req() request: Request,
    @Query("status") status?: string,
    @Query("dueForReview") dueForReview?: string,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await this.risk.list(identity.activeTenantId, {
        status:
          status === undefined
            ? undefined
            : z.enum(["OPEN", "MITIGATED", "CLOSED"]).parse(status),
        dueForReview: dueForReview === "true",
      }),
    );
  }

  @Get(":id")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.risk")
  async get(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(await this.risk.get(identity.activeTenantId, UUID.parse(id)));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.risk")
  async create(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = createSchema.parse(body);
    const row = await this.risk.create(identity.userId, identity.activeTenantId, {
      category: input.category,
      title: input.title,
      titleAr: input.titleAr ?? null,
      description: input.description ?? null,
      likelihood: input.likelihood,
      impact: input.impact,
      mitigation: input.mitigation ?? null,
      treatment: input.treatment,
      ownerId: input.ownerId ?? null,
      reviewCycleDays: input.reviewCycleDays,
    });
    return envelope(row);
  }

  @Patch(":id")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.risk")
  async update(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = patchSchema.parse(body);
    return envelope(
      await this.risk.update(identity.userId, identity.activeTenantId, UUID.parse(id), {
        likelihood: input.likelihood,
        impact: input.impact,
        mitigation: input.mitigation,
        treatment: input.treatment,
        ownerId: input.ownerId,
        reviewCycleDays: input.reviewCycleDays,
      }),
    );
  }

  @Post(":id/status")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.risk")
  async transition(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = statusSchema.parse(body);
    return envelope(
      await this.risk.transition(
        identity.userId,
        identity.activeTenantId,
        UUID.parse(id),
        input.status,
      ),
    );
  }

  @Post(":id/review")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.risk")
  async review(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = reviewSchema.parse(body);
    return envelope(
      await this.risk.review(
        identity.userId,
        identity.activeTenantId,
        UUID.parse(id),
        input.note ?? null,
      ),
    );
  }
}
