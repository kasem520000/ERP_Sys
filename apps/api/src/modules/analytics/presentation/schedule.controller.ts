/**
 * PHASE-057 (W-120 — T-05, CR-27): the scheduled delivery's session-plane
 * routes (THE F-7 CLOSURE's own surface):
 *
 * - POST   /api/v1/analytics/schedules — create a schedule (the cron axis
 *   validated by cron-parser at the seam — a malformed expression is
 *   refused, never stored);
 * - GET    /api/v1/analytics/schedules — the register read;
 * - GET    /api/v1/analytics/schedules/:id — the schedule detail;
 * - PATCH  /api/v1/analytics/schedules/:id — the update (the cron axis
 *   re-arms from now on any expression/timezone change);
 * - DELETE /api/v1/analytics/schedules/:id — the delete;
 * - POST   /api/v1/analytics/schedules/:id/fire — the manual trigger (the
 *   demo-of-record's own seam: the schedule fires on demand through the
 *   SAME path the sweep rides — run → artifact → the 041 dispatch).
 *
 * Every route is permission-guarded (analytics.schedules — the 0179 seeded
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
  createScheduleSchema,
  ScheduleService,
  updateScheduleSchema,
} from "../application/schedule-service";
import type { ScheduleRow } from "../infrastructure/analytics.store";

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const UUID = z.string().uuid();

const listSchedulesQuerySchema = z.object({
  definitionId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

function renderSchedule(row: ScheduleRow): Record<string, unknown> {
  return {
    id: row.id,
    scheduleNo: row.scheduleNo,
    name: row.name,
    nameAr: row.nameAr,
    definitionId: row.definitionId,
    cronExpr: row.cronExpr,
    timezone: row.timezone,
    channels: row.channels,
    emailBodyUrl: row.emailBodyUrl,
    whatsappBodyUrl: row.whatsappBodyUrl,
    recipients: row.recipients,
    paramSnapshot: row.paramSnapshot,
    format: row.format,
    locale: row.locale,
    active: row.active,
    nextRunAt: row.nextRunAt,
    lastRunAt: row.lastRunAt,
    lastStatus: row.lastStatus,
    lastError: row.lastError,
    createdAt: row.createdAt,
  };
}

@Controller("/api/v1/analytics")
export class ScheduleController {
  constructor(@Inject(ScheduleService) private readonly schedules: ScheduleService) {}

  @Post("schedules")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.schedules")
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = createScheduleSchema.parse(body);
    return envelope(
      renderSchedule(
        await this.schedules.createSchedule({
          name: input.name,
          nameAr: input.nameAr ?? null,
          definitionId: input.definitionId,
          cronExpr: input.cronExpr,
          timezone: input.timezone ?? "UTC",
          channels: input.channels,
          emailBodyUrl: input.emailBodyUrl ?? true,
          whatsappBodyUrl: input.whatsappBodyUrl ?? true,
          recipients: input.recipients,
          paramSnapshot: (input.paramSnapshot ?? {}) as Record<string, unknown>,
          format: input.format ?? "csv",
          locale: input.locale ?? "ar",
          active: input.active ?? true,
          actorId: identity.userId,
        }),
      ),
    );
  }

  @Get("schedules")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.schedules")
  async list(@Query() query: unknown) {
    const input = listSchedulesQuerySchema.parse(query);
    return envelope({
      schedules: (
        await this.schedules.listSchedules({
          definitionId: input.definitionId,
          limit: input.limit ?? 200,
        })
      ).map(renderSchedule),
    });
  }

  @Get("schedules/:id")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.schedules")
  async get(@Param("id") id: string) {
    return envelope(renderSchedule(await this.schedules.getSchedule(UUID.parse(id))));
  }

  @Patch("schedules/:id")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.schedules")
  async update(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = updateScheduleSchema.parse(body);
    return envelope(
      renderSchedule(
        await this.schedules.updateSchedule(UUID.parse(id), {
          name: input.name,
          nameAr: input.nameAr,
          cronExpr: input.cronExpr,
          timezone: input.timezone,
          channels: input.channels,
          emailBodyUrl: input.emailBodyUrl,
          whatsappBodyUrl: input.whatsappBodyUrl,
          recipients: input.recipients,
          paramSnapshot: input.paramSnapshot as Record<string, unknown> | undefined,
          format: input.format,
          locale: input.locale,
          active: input.active,
          actorId: identity.userId,
        }),
      ),
    );
  }

  @Delete("schedules/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.schedules")
  async remove(@Param("id") id: string) {
    await this.schedules.deleteSchedule(UUID.parse(id));
  }

  @Post("schedules/:id/fire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.schedules")
  async fire(@Param("id") id: string) {
    // The manual trigger: the SAME fire path the sweep rides (run →
    // artifact → the 041 dispatch → the delivery evidence ledger).
    const schedule = await this.schedules.getSchedule(UUID.parse(id));
    return envelope(await this.schedules.fireSchedule(schedule));
  }
}
