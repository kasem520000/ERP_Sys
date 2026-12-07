/**
 * PHASE-057 (W-121 — T-06, CR-27): the report alerts' session-plane routes:
 *
 * - POST   /api/v1/analytics/alerts — create an alert (the closed-catalog
 *   dataset/measure/filter validation at the seam);
 * - GET    /api/v1/analytics/alerts — the register read;
 * - GET    /api/v1/analytics/alerts/:id — the alert detail;
 * - PATCH  /api/v1/analytics/alerts/:id — the update (the closed-catalog
 *   law holds at the update seam);
 * - DELETE /api/v1/analytics/alerts/:id — the delete;
 * - POST   /api/v1/analytics/alerts/:id/evaluate — the manual evaluation
 *   trigger (the SAME eval path the sweep rides).
 *
 * Every route is permission-guarded (analytics.alerts — the 0179 seeded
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
  AlertService,
  createAlertSchema,
  updateAlertSchema,
} from "../application/alert-service";
import type { ReportAlertRow } from "../infrastructure/analytics.store";

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const UUID = z.string().uuid();

const listAlertsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

function renderAlert(row: ReportAlertRow): Record<string, unknown> {
  return {
    id: row.id,
    alertNo: row.alertNo,
    name: row.name,
    nameAr: row.nameAr,
    datasetId: row.datasetId,
    measureId: row.measureId,
    filters: row.filters,
    operator: row.operator,
    threshold: row.threshold,
    channels: row.channels,
    recipients: row.recipients,
    dedupeWindowMinutes: row.dedupeWindowMinutes,
    active: row.active,
    lastFiredAt: row.lastFiredAt,
    lastValue: row.lastValue,
    createdAt: row.createdAt,
  };
}

@Controller("/api/v1/analytics")
export class AlertController {
  constructor(@Inject(AlertService) private readonly alerts: AlertService) {}

  @Post("alerts")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.alerts")
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createAlertSchema.parse(body);
    return envelope(
      renderAlert(
        await this.alerts.createAlert({
          name: input.name,
          nameAr: input.nameAr ?? null,
          datasetId: input.datasetId,
          measureId: input.measureId,
          filters: (input.filters ?? {}) as Record<string, unknown>,
          operator: input.operator,
          threshold: input.threshold,
          channels: input.channels,
          recipients: input.recipients,
          dedupeWindowMinutes: input.dedupeWindowMinutes ?? 240,
          active: input.active ?? true,
          actorId: identity.userId,
        }),
      ),
    );
  }

  @Get("alerts")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.alerts")
  async list(@Query() query: unknown) {
    const input = listAlertsQuerySchema.parse(query);
    return envelope({
      alerts: (await this.alerts.listAlerts({ limit: input.limit ?? 200 })).map(
        renderAlert,
      ),
    });
  }

  @Get("alerts/:id")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.alerts")
  async get(@Param("id") id: string) {
    return envelope(renderAlert(await this.alerts.getAlert(UUID.parse(id))));
  }

  @Patch("alerts/:id")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.alerts")
  async update(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = updateAlertSchema.parse(body);
    return envelope(
      renderAlert(
        await this.alerts.updateAlert(UUID.parse(id), {
          name: input.name,
          nameAr: input.nameAr,
          datasetId: input.datasetId,
          measureId: input.measureId,
          filters: input.filters as Record<string, unknown> | undefined,
          operator: input.operator,
          threshold: input.threshold,
          channels: input.channels,
          recipients: input.recipients,
          dedupeWindowMinutes: input.dedupeWindowMinutes,
          active: input.active,
          actorId: identity.userId,
        }),
      ),
    );
  }

  @Delete("alerts/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.alerts")
  async remove(@Param("id") id: string) {
    await this.alerts.deleteAlert(UUID.parse(id));
  }

  @Post("alerts/:id/evaluate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.alerts")
  async evaluate(@Param("id") id: string) {
    // The manual trigger: the SAME evaluation path the sweep rides (the
    // dataset's own aggregation → the breach test → the dedupe window →
    // the inbox entry + the channel notifications).
    const alert = await this.alerts.getAlert(UUID.parse(id));
    return envelope(await this.alerts.evaluateAlert(alert));
  }
}
