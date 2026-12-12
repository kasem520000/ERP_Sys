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
import { ForecastService } from "../application/forecast-service";

/**
 * Sales forecast routes (PHASE-060 W-185 — T-12; matrix §3.36): the
 * current forecast read (the weighted pipeline + the history baseline,
 * INV-043's shared derivation) + the per-period snapshot register (the
 * 0202 append-only table) + the snapshot act. Every route is
 * permission-guarded (the 0206-seeded `sales.forecasts` key),
 * feature-gated on `crm.depth` (the 0206-seeded flag), Idempotency-Key'd
 * by the global POST guard, and returns the success envelope. Foreign or
 * unknown ids are 404-shaped (A7 — no existence disclosure).
 *
 * THE PATH SETTLEMENT (D-01's honest extension, the price-agreements
 * precedent): the forecast plane lives in the CRM module (the pipeline's
 * own module — the shared derivation is an in-module read; crm already
 * imports sales so the module graph stays acyclic) while its routes ride
 * the SALES family prefix on the sales-family key — the surface belongs
 * to the sales office, the derivation to the pipeline.
 */

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const LIMIT = z.coerce.number().int().min(1).max(500);
const NOTE = z.string().min(1).max(2000).nullable().optional();
const YEAR = z.coerce.number().int().min(2000).max(2100);
const MONTH = z.coerce.number().int().min(1).max(12).nullable().optional();

const snapshotSchema = z
  .object({
    periodYear: YEAR,
    periodMonth: MONTH,
    note: NOTE,
    noteAr: NOTE,
  })
  .refine((value) => value.periodMonth === undefined || value.periodMonth === null || Number.isInteger(value.periodMonth), {
    message: "period month must be 1..12 or null",
  });

@Controller("api/v1/sales")
export class ForecastsController {
  constructor(@Inject(ForecastService) private readonly forecasts: ForecastService) {}

  /** The current forecast read: the weighted total (INV-043's shared
   * derivation) + the trailing-closed-periods baseline, side by side. */
  @Get("forecasts/current")
  @RequirePermissions("sales.forecasts")
  @RequireFeature("crm.depth")
  async current() {
    return envelope(await this.forecasts.currentForecast());
  }

  /** The snapshot register — newest periods first. */
  @Get("forecasts")
  @RequirePermissions("sales.forecasts")
  @RequireFeature("crm.depth")
  async list(@Query("limit") limit?: string) {
    return envelope(await this.forecasts.listSnapshots(LIMIT.parse(limit ?? 100)));
  }

  /** The snapshot act — freezes the weighted + baseline + open count for
   * the period (the append-only register's one row per period). */
  @Post("forecasts/snapshot")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("sales.forecasts")
  @RequireFeature("crm.depth")
  async snapshot(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = snapshotSchema.parse(body);
    return envelope(
      await this.forecasts.snapshot({
        periodYear: input.periodYear,
        periodMonth: input.periodMonth ?? null,
        note: input.note ?? null,
        noteAr: input.noteAr ?? null,
        actorId: identity.userId,
      }),
    );
  }

  @Get("forecasts/:id")
  @RequirePermissions("sales.forecasts")
  @RequireFeature("crm.depth")
  async get(@Param("id") id: string) {
    return envelope(await this.forecasts.findSnapshot(id));
  }
}
