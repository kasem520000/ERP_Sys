/**
 * PHASE-057 (W-118 — T-03, CR-27): the analytics session-plane routes —
 * the report-builder surface (the builder board lands at W-122):
 *
 * - GET  /api/v1/analytics/datasets — the governed registry catalog read
 *   (the dataset/dimension/measure/filter picker — read-only, no secrets);
 * - POST /api/v1/analytics/query — the ad-hoc live preview (the SAME
 *   structured picks + the SAME whitelist validation + the SAME OA-06
 *   budget — never raw SQL; the acceptance #1 law at the API boundary);
 * - POST /api/v1/analytics/reports — create a definition;
 * - GET  /api/v1/analytics/reports — the register read;
 * - GET  /api/v1/analytics/reports/:id — the definition detail;
 * - PATCH /api/v1/analytics/reports/:id — the update (re-validated picks);
 * - DELETE /api/v1/analytics/reports/:id — the delete (RESTRICTed by the
 *   shares/schedules dependents);
 * - POST /api/v1/analytics/reports/:id/run — the executed run (the run
 *   ledger row + the result envelope; parameter overrides ride the SAME
 *   structured filter shape);
 * - GET  /api/v1/analytics/reports/:id/runs — the run history.
 *
 * Every route is permission-guarded (analytics.report_builder — the 0179
 * seeded key) and feature-gated (analytics.self_service — the 0179 seeded
 * flag, business+enterprise); POSTs ride the global Idempotency-Key guard.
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
  BuilderService,
  chartTypes,
  createDefinitionSchema,
  runDefinitionSchema,
  updateDefinitionSchema,
} from "../application/builder-service";
import { MAX_LIMIT } from "../application/query-assembler";
import type { ReportDefinitionRow } from "../infrastructure/analytics.store";

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const UUID = z.string().uuid();

/** The ad-hoc preview shape — the structured picks ONLY (the raw-SQL ban
 * at the API boundary: there is no field that accepts SQL text). */
const previewQuerySchema = z
  .object({
    datasetId: z.string().min(1).max(64),
    dimensionIds: z.array(z.string().min(1).max(64)).max(12),
    measureIds: z.array(z.string().min(1).max(64)).max(12),
    filters: z
      .array(
        z.object({
          filterId: z.string().min(1).max(64),
          operator: z.enum([
            "eq",
            "neq",
            "in",
            "gt",
            "gte",
            "lt",
            "lte",
            "between",
            "is_null",
            "not_null",
          ]),
          values: z
            .array(z.union([z.string().max(254), z.number(), z.boolean(), z.null()]))
            .max(100),
        }),
      )
      .max(24),
    orderBy: z
      .array(
        z.object({
          fieldId: z.string().min(1).max(64),
          direction: z.enum(["asc", "desc"]),
        }),
      )
      .max(6)
      .optional(),
    limit: z.number().int().min(1).max(MAX_LIMIT),
  })
  .strict();

const listReportsQuerySchema = z.object({
  datasetId: z.string().min(1).max(64).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

const listRunsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

function renderDefinition(row: ReportDefinitionRow): Record<string, unknown> {
  return {
    id: row.id,
    definitionNo: row.definitionNo,
    name: row.name,
    nameAr: row.nameAr,
    datasetId: row.datasetId,
    picks: row.picks,
    paramDefaults: row.paramDefaults,
    chartType: row.chartType,
    annotations: row.annotations,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    version: row.version,
  };
}

@Controller("/api/v1/analytics")
export class AnalyticsController {
  constructor(
    @Inject(BuilderService) private readonly builder: BuilderService,
  ) {}

  @Get("datasets")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.report_builder")
  async listDatasets() {
    return envelope({ datasets: this.builder.listDatasets() });
  }

  @Post("query")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.report_builder")
  async preview(@Body() body: unknown) {
    const query = previewQuerySchema.parse(body);
    return envelope(await this.builder.previewQuery(query));
  }

  @Post("reports")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.report_builder")
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createDefinitionSchema.parse(body);
    return envelope(
      renderDefinition(
        await this.builder.createDefinition({
          name: input.name,
          nameAr: input.nameAr ?? null,
          datasetId: input.datasetId,
          picks: input.picks,
          paramDefaults: input.paramDefaults ?? {},
          chartType: input.chartType ?? "table",
          actorId: identity.userId,
        }),
      ),
    );
  }

  @Get("reports")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.report_builder")
  async list(@Query() query: unknown) {
    const input = listReportsQuerySchema.parse(query);
    const rows = await this.builder.listDefinitions({
      datasetId: input.datasetId,
      limit: input.limit ?? 100,
    });
    return envelope({ reports: rows.map(renderDefinition) });
  }

  @Get("reports/:id")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.report_builder")
  async get(@Param("id") id: string) {
    return envelope(renderDefinition(await this.builder.getDefinition(UUID.parse(id))));
  }

  @Patch("reports/:id")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.report_builder")
  async update(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = updateDefinitionSchema.parse(body);
    return envelope(
      renderDefinition(
        await this.builder.updateDefinition(UUID.parse(id), {
          name: input.name,
          nameAr: input.nameAr,
          picks: input.picks,
          paramDefaults: input.paramDefaults,
          chartType: input.chartType,
          annotations: input.annotations,
          actorId: identity.userId,
        }),
      ),
    );
  }

  @Delete("reports/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.report_builder")
  async remove(@Param("id") id: string) {
    await this.builder.deleteDefinition(UUID.parse(id));
  }

  @Post("reports/:id/run")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.report_builder")
  async run(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = runDefinitionSchema.parse(body ?? {});
    return envelope(
      await this.builder.runDefinition(UUID.parse(id), {
        filters: input.filters,
        limit: input.limit,
        requestedBy: identity.userId,
      }),
    );
  }

  @Get("reports/:id/runs")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.report_builder")
  async runs(@Param("id") id: string, @Query() query: unknown) {
    const input = listRunsQuerySchema.parse(query);
    return envelope({
      runs: await this.builder.listRuns(UUID.parse(id), input.limit ?? 50),
    });
  }
}

/** The chart-type set export (the web board's picker). */
export { chartTypes };
