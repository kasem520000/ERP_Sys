/**
 * PHASE-057 (W-119 — T-04, CR-27): the KPI engine's session-plane routes:
 *
 * - POST   /api/v1/analytics/kpis — create a definition (the dataset
 *   measure ref + the window-filter pair + the target/direction/grain);
 * - GET    /api/v1/analytics/kpis — the register read;
 * - GET    /api/v1/analytics/kpis/:id — the definition detail;
 * - PATCH  /api/v1/analytics/kpis/:id — the update (the window-pair law);
 * - DELETE /api/v1/analytics/kpis/:id — the delete (the snapshots CASCADE);
 * - POST   /api/v1/analytics/kpis/:id/materialize — the manual snapshot
 *   materialization trigger (the sweep's own unit of work, on demand);
 * - GET    /api/v1/analytics/kpis/:id/series — the trend series (the
 *   snapshots ascending — the tiles' spark source).
 *
 * Every route is permission-guarded (analytics.kpi_engine — the 0179 seeded
 * key) and feature-gated (analytics.self_service).
 */
import {
  Body,
  Controller,
  Delete,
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

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import {
  createKpiSchema,
  KpiService,
  updateKpiSchema,
} from "../application/kpi-service";
import type { KpiDefinitionRow } from "../infrastructure/analytics.store";

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const UUID = z.string().uuid();

const listKpisQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

const seriesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(400).optional(),
});

function renderKpi(row: KpiDefinitionRow): Record<string, unknown> {
  return {
    id: row.id,
    kpiNo: row.kpiNo,
    key: row.key,
    name: row.name,
    nameAr: row.nameAr,
    datasetId: row.datasetId,
    measureId: row.measureId,
    filters: row.filters,
    windowFromFilter: row.windowFromFilter,
    windowToFilter: row.windowToFilter,
    targetValue: row.targetValue,
    direction: row.direction,
    periodGrain: row.periodGrain,
    active: row.active,
    createdAt: row.createdAt,
  };
}

@Controller("/api/v1/analytics")
export class KpiController {
  constructor(@Inject(KpiService) private readonly kpis: KpiService) {}

  @Post("kpis")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.kpi_engine")
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createKpiSchema.parse(body);
    return envelope(
      renderKpi(
        await this.kpis.createKpi({
          key: input.key,
          name: input.name,
          nameAr: input.nameAr ?? null,
          datasetId: input.datasetId,
          measureId: input.measureId,
          filters: input.filters ?? {},
          windowFromFilter: input.windowFromFilter ?? null,
          windowToFilter: input.windowToFilter ?? null,
          targetValue: input.targetValue ?? null,
          direction: input.direction ?? "HIGHER_IS_BETTER",
          periodGrain: input.periodGrain ?? "MONTH",
          active: input.active ?? true,
          actorId: identity.userId,
        }),
      ),
    );
  }

  @Get("kpis")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.kpi_engine")
  async list(@Query() query: unknown) {
    const input = listKpisQuerySchema.parse(query);
    return envelope({ kpis: (await this.kpis.listKpis({ limit: input.limit ?? 200 })).map(renderKpi) });
  }

  @Get("kpis/:id")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.kpi_engine")
  async get(@Param("id") id: string) {
    return envelope(renderKpi(await this.kpis.getKpi(UUID.parse(id))));
  }

  @Patch("kpis/:id")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.kpi_engine")
  async update(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = updateKpiSchema.parse(body);
    return envelope(
      renderKpi(
        await this.kpis.updateKpi(UUID.parse(id), {
          name: input.name,
          nameAr: input.nameAr,
          filters: input.filters,
          windowFromFilter: input.windowFromFilter,
          windowToFilter: input.windowToFilter,
          targetValue: input.targetValue,
          direction: input.direction,
          periodGrain: input.periodGrain,
          active: input.active,
          actorId: identity.userId,
        }),
      ),
    );
  }

  @Delete("kpis/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.kpi_engine")
  async remove(@Param("id") id: string) {
    await this.kpis.deleteKpi(UUID.parse(id));
  }

  @Post("kpis/:id/materialize")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.kpi_engine")
  async materialize(@Param("id") id: string) {
    const kpi = await this.kpis.getKpi(UUID.parse(id));
    return envelope(await this.kpis.materializeKpiSnapshot(kpi));
  }

  @Get("kpis/:id/series")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.kpi_engine")
  async series(@Param("id") id: string, @Query() query: unknown) {
    const input = seriesQuerySchema.parse(query);
    return envelope(await this.kpis.kpiSeries(UUID.parse(id), input.limit ?? 120));
  }
}
