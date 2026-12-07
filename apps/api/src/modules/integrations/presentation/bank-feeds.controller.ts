/**
 * PHASE-056 (W-109 — T-14, D-13): the bank feeds' routes — the
 * session-plane feed-management surface:
 *
 * - POST /api/v1/integrations/bank-feeds/imports — the aggregator
 *   statement import (the lines land in the EXISTING reconciliation; the
 *   file-hash dedup: the same file re-fetched is INERT);
 * - GET  /api/v1/integrations/bank-feeds — the feed register (account/
 *   status filters);
 * - GET  /api/v1/integrations/bank-feeds/:id — the feed detail (the created
 *   statement's own link).
 *
 * Every route is permission-guarded (integrations.bank_feeds.manage — the
 * 0169 seeded key; owner + accountant per the 0142 finance-plane class)
 * and feature-gated (integrations.bank_feeds — the 0169 seeded flag);
 * POSTs ride the global Idempotency-Key guard.
 */
import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { BankFeedService } from "../application/bank-feeds";

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const UUID = z.string().uuid();

const importSchema = z.object({
  source: z.string().min(3).max(40),
  cashAccountId: UUID,
  fileName: z.string().min(1).max(200),
  contentBase64: z.string().min(8).max(15_000_000),
  periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  adapterId: z.string().min(1).max(40).optional(),
  description: z.string().min(1).max(2000).nullable().optional(),
  descriptionAr: z.string().min(1).max(2000).nullable().optional(),
});

const listQuerySchema = z.object({
  cashAccountId: UUID.optional(),
  status: z.enum(["FETCHING", "IMPORTED", "FAILED"]).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

@Controller("/api/v1/integrations")
export class BankFeedsController {
  constructor(@Inject(BankFeedService) private readonly feeds: BankFeedService) {}

  @Post("bank-feeds/imports")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("integrations.bank_feeds")
  @RequirePermissions("integrations.bank_feeds.manage")
  async import(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = importSchema.parse(body);
    return envelope(
      await this.feeds.importFeed({
        source: input.source,
        cashAccountId: input.cashAccountId,
        fileName: input.fileName,
        contentBase64: input.contentBase64,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        adapterId: input.adapterId,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Get("bank-feeds")
  @RequireFeature("integrations.bank_feeds")
  @RequirePermissions("integrations.bank_feeds.manage")
  list(
    @Req() request: Request,
    @Query("cashAccountId") cashAccountId?: string,
    @Query("status") status?: string,
    @Query("limit") limit?: string,
  ) {
    requireIdentity(request);
    const input = listQuerySchema.parse({
      ...(cashAccountId === undefined || cashAccountId === "" ? {} : { cashAccountId }),
      ...(status === undefined || status === "" ? {} : { status }),
      ...(limit === undefined || limit === "" ? {} : { limit }),
    });
    return envelope(
      this.feeds.list({
        cashAccountId: input.cashAccountId,
        status: input.status,
        limit: input.limit ?? 200,
      }),
    );
  }

  @Get("bank-feeds/:id")
  @RequireFeature("integrations.bank_feeds")
  @RequirePermissions("integrations.bank_feeds.manage")
  async get(@Req() request: Request, @Param("id") id: string) {
    requireIdentity(request);
    return envelope(await this.feeds.getFeed(UUID.parse(id)));
  }
}
