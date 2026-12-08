/**
 * PHASE-057 (W-126 — T-11, CR-27; PP-26): the report export's session-
 * plane route:
 *
 * - POST /api/v1/analytics/reports/:id/export — the artifact export
 *   (CSV/XLSX via the reporting module's existing renderers; PDF via the
 *   `@erp/ui/print` + Chromium pipeline — the W-120 scheduled-artifact
 *   pipeline verbatim): the run rides the SAME runDefinition the builder
 *   board rides (the run ledger row + the OA-06 budget), the artifact's
 *   sha256 + bytes + the SIGNED download URL ride the response verbatim.
 *
 * The route is permission-guarded (analytics.report_builder — the 0179
 * seeded key) and feature-gated (analytics.self_service).
 */
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { ReportExportService } from "../application/report-export-service";

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const UUID = z.string().uuid();

/** The export request — the structured parameter overrides ride the SAME
 * filter shape runDefinition rides (the raw-SQL ban holds at the seam). */
const exportRequestSchema = z
  .object({
    format: z.enum(["csv", "xlsx", "pdf"]),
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
      .max(24)
      .optional(),
    limit: z.number().int().min(1).max(10000).optional(),
    locale: z.enum(["ar", "en"]).optional(),
  })
  .strict();

@Controller("/api/v1/analytics/reports")
export class ExportController {
  constructor(
    @Inject(ReportExportService) private readonly exports: ReportExportService,
  ) {}

  @Post(":id/export")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.report_builder")
  async export(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const identity = requireIdentity(request);
    const input = exportRequestSchema.parse(body ?? {});
    return envelope(
      await this.exports.exportDefinition({
        definitionId: UUID.parse(id),
        format: input.format,
        filters: input.filters,
        limit: input.limit,
        locale: input.locale ?? "ar",
        requestedBy: identity.userId,
      }),
    );
  }
}
