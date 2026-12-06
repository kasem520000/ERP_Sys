/**
 * PHASE-056 (W-105 — T-10, D-11): the store-order staging routes — the
 * session-plane staging surface (the review queue's own board; the web board
 * lands at W-110):
 *
 * - POST /api/v1/integrations/staging/imports — one pull batch through the
 *   connection's channel port (the Idempotency-Key batch discipline);
 * - GET  /api/v1/integrations/staging — the review queue (connection/status
 *   filters; the match summary is the row's own data — the DATA-SLOT law);
 * - GET  /api/v1/integrations/staging/:id — the staged detail (the raw
 *   payload + the per-line match results);
 * - POST /api/v1/integrations/staging/:id/resolve — the HUMAN match
 *   resolution (every below-floor line mapped to exactly one item);
 * - POST /api/v1/integrations/staging/:id/map-draft — the sales-invoice
 *   DRAFT mapping through the existing service (the never-auto-post floor:
 *   a REVIEW row refuses typed).
 *
 * Every route is permission-guarded (integrations.staging.manage — the 0169
 * seeded key, owner-only) and feature-gated (integrations.commerce — the
 * 0169 seeded flag, business+enterprise); POSTs ride the global
 * Idempotency-Key guard.
 */
import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { StoreOrderStagingService } from "../application/store-order-staging";
import { FulfillmentWriteBackService } from "../application/fulfillment-writeback";

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const UUID = z.string().uuid();

const importSchema = z.object({
  connectionId: UUID,
  batchKey: z.string().min(8).max(128),
});

const listQuerySchema = z.object({
  connectionId: UUID.optional(),
  matchStatus: z
    .enum(["PENDING", "MATCHED", "REVIEW", "CONFLICT", "DRAFTED", "FAILED"])
    .optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

const resolveSchema = z.object({
  lineMatches: z
    .array(
      z.object({
        lineIndex: z.number().int().min(1).max(1000),
        itemId: UUID,
      }),
    )
    .min(1)
    .max(1000),
});

const mapDraftSchema = z.object({
  customerId: UUID,
  branchId: UUID.optional(),
  exchangeRate: z.string().min(1).max(40).nullable().optional(),
});

const writeBackSchema = z.object({
  trackingNumber: z.string().min(1).max(120).nullable().optional(),
});

@Controller("/api/v1/integrations")
export class StoreOrderStagingController {
  constructor(
    @Inject(StoreOrderStagingService) private readonly staging: StoreOrderStagingService,
    @Inject(FulfillmentWriteBackService)
    private readonly writeBack: FulfillmentWriteBackService,
  ) {}

  @Post("staging/imports")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("integrations.commerce")
  @RequirePermissions("integrations.staging.manage")
  async import(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = importSchema.parse(body);
    return envelope(
      await this.staging.importOrders({
        connectionId: input.connectionId,
        batchKey: input.batchKey,
        actorId: identity.userId,
      }),
    );
  }

  @Get("staging")
  @RequireFeature("integrations.commerce")
  @RequirePermissions("integrations.staging.manage")
  list(
    @Req() request: Request,
    @Query("connectionId") connectionId?: string,
    @Query("matchStatus") matchStatus?: string,
    @Query("limit") limit?: string,
  ) {
    requireIdentity(request);
    const input = listQuerySchema.parse({
      ...(connectionId === undefined || connectionId === "" ? {} : { connectionId }),
      ...(matchStatus === undefined || matchStatus === "" ? {} : { matchStatus }),
      ...(limit === undefined || limit === "" ? {} : { limit }),
    });
    return envelope(
      this.staging.list({
        connectionId: input.connectionId,
        matchStatus: input.matchStatus,
        limit: input.limit ?? 200,
      }),
    );
  }

  @Get("staging/:id")
  @RequireFeature("integrations.commerce")
  @RequirePermissions("integrations.staging.manage")
  async get(@Req() request: Request, @Param("id") id: string) {
    requireIdentity(request);
    return envelope(await this.staging.getStagedOrder(UUID.parse(id)));
  }

  @Post("staging/:id/resolve")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("integrations.commerce")
  @RequirePermissions("integrations.staging.manage")
  async resolve(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = resolveSchema.parse(body);
    return envelope(
      await this.staging.resolveMatch({
        stagingId: UUID.parse(id),
        lineMatches: input.lineMatches,
        actorId: identity.userId,
      }),
    );
  }

  @Post("staging/:id/map-draft")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("integrations.commerce")
  @RequirePermissions("integrations.staging.manage")
  async mapDraft(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = mapDraftSchema.parse(body);
    return envelope(
      await this.staging.mapToDraft({
        stagingId: UUID.parse(id),
        customerId: input.customerId,
        branchId: input.branchId,
        exchangeRate: input.exchangeRate ?? null,
        actorId: identity.userId,
      }),
    );
  }

  /**
   * PHASE-056 (W-106 — T-11): the fulfillment write-back — the outbound
   * half of the commerce round-trip. The floors: the staged row must be
   * DRAFTED + the linked invoice POSTED (the human already posted it — the
   * fulfillment is real, never a fabricated shipment); the write-back rides
   * the platform's own documented fulfillment surface; the REAL outcome
   * lands on the connection's health floor.
   */
  @Post("staging/:id/fulfillment-writeback")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("integrations.commerce")
  @RequirePermissions("integrations.staging.manage")
  async fulfillmentWriteback(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const identity = requireIdentity(request);
    const input = writeBackSchema.parse(body ?? {});
    return envelope(
      await this.writeBack.writeBack({
        stagingId: UUID.parse(id),
        trackingNumber: input.trackingNumber ?? null,
        actorId: identity.userId,
      }),
    );
  }
}
