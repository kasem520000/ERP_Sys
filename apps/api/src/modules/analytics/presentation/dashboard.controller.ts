/**
 * PHASE-057 (W-124 — T-09, CR-27): the self-service dashboards'
 * session-plane routes:
 *
 * - GET    /api/v1/analytics/dashboards/catalog — the palette read (the
 *   saved report definitions + the KPI definitions — the dashboards'
 *   OWN viewer-tier read, never the builder/kpi admin keys);
 * - GET    /api/v1/analytics/dashboards/layout — the RESOLVED layout
 *   (the user's own, else the role template's, else the EMPTY grid —
 *   the axis names the source);
 * - PUT    /api/v1/analytics/dashboards/layout — save the user's OWN
 *   layout (the closed-catalog law at the seam);
 * - DELETE /api/v1/analytics/dashboards/layout — clear the own (the
 *   resolution falls back to the role template);
 * - GET    /api/v1/analytics/dashboards/role-layouts/:roleKey — the
 *   role template read;
 * - PUT    /api/v1/analytics/dashboards/role-layouts/:roleKey — author
 *   the role template (the new users' resolution source);
 * - DELETE /api/v1/analytics/dashboards/role-layouts/:roleKey — clear
 *   the role template;
 * - GET    /api/v1/analytics/dashboards/tiles/:kpiId — the KPI tile's
 *   honest read (the latest materialized snapshot + the trend);
 * - POST   /api/v1/analytics/dashboards/widgets/:reportId/run — the
 *   report widget's run (the SAME runDefinition the builder rides).
 *
 * Every route is permission-guarded (analytics.dashboards — the 0179
 * seeded key) and feature-gated (analytics.self_service).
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
  Post,
  Put,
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
  DashboardService,
  saveLayoutSchema,
  ROLE_KEY_SHAPE,
} from "../application/dashboard-service";

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const UUID = z.string().uuid();
const ROLE_KEY = z.string().regex(ROLE_KEY_SHAPE);

function renderLayout(row: {
  id: string;
  name: string;
  ownerUserId: string | null;
  ownerRoleKey: string | null;
  widgets: unknown[];
  isDefault: boolean;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
}): Record<string, unknown> {
  return {
    id: row.id,
    name: row.name,
    ownerUserId: row.ownerUserId,
    ownerRoleKey: row.ownerRoleKey,
    widgets: row.widgets,
    isDefault: row.isDefault,
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    version: row.version,
  };
}

@Controller("/api/v1/analytics/dashboards")
export class DashboardController {
  constructor(
    @Inject(DashboardService) private readonly dashboards: DashboardService,
  ) {}

  @Get("catalog")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.dashboards")
  async catalog() {
    return envelope(await this.dashboards.catalog());
  }

  @Get("layout")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.dashboards")
  async layout(@Req() request: Request) {
    const identity = requireIdentity(request);
    const roleKey = identity.activeTenant?.roleKey ?? null;
    return envelope(
      await this.dashboards.resolveLayout(identity.userId, roleKey),
    );
  }

  @Put("layout")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.dashboards")
  async saveLayout(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = saveLayoutSchema.parse(body);
    return envelope(
      renderLayout(
        await this.dashboards.saveUserLayout({
          userId: identity.userId,
          name: input.name,
          widgets: input.widgets,
          actorId: identity.userId,
        }),
      ),
    );
  }

  @Delete("layout")
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.dashboards")
  async clearLayout(@Req() request: Request) {
    const identity = requireIdentity(request);
    await this.dashboards.clearUserLayout(identity.userId);
  }

  @Get("role-layouts/:roleKey")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.dashboards")
  async getRoleLayout(@Param("roleKey") roleKey: string) {
    return envelope({
      layout: await this.dashboards.getRoleLayout(ROLE_KEY.parse(roleKey)),
    });
  }

  @Put("role-layouts/:roleKey")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.dashboards")
  async saveRoleLayout(
    @Req() request: Request,
    @Param("roleKey") roleKey: string,
    @Body() body: unknown,
  ) {
    const identity = requireIdentity(request);
    const input = saveLayoutSchema.parse(body);
    return envelope(
      renderLayout(
        await this.dashboards.saveRoleLayout({
          roleKey: ROLE_KEY.parse(roleKey),
          name: input.name,
          widgets: input.widgets,
          actorId: identity.userId,
        }),
      ),
    );
  }

  @Delete("role-layouts/:roleKey")
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.dashboards")
  async clearRoleLayout(@Param("roleKey") roleKey: string) {
    await this.dashboards.clearRoleLayout(ROLE_KEY.parse(roleKey));
  }

  @Get("tiles/:kpiId")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.dashboards")
  async tile(@Param("kpiId") kpiId: string) {
    return envelope(await this.dashboards.kpiTile(UUID.parse(kpiId)));
  }

  @Post("widgets/:reportId/run")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.dashboards")
  async runWidget(@Req() request: Request, @Param("reportId") reportId: string) {
    const identity = requireIdentity(request);
    return envelope(
      await this.dashboards.runWidgetReport(UUID.parse(reportId), identity.userId),
    );
  }
}
