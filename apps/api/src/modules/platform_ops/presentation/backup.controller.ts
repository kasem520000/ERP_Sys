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

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { PlatformScope } from "../../../infra/auth/platform-scope.decorator";
import { UnauthenticatedError } from "../../identity/api/identity";
import { BackupService } from "../application/backup-service";

/**
 * PHASE-059 (W-154 — T-02, CR-29/H-19, dated 2026-12-09): THE BACKUP
 * CONSOLE FAMILY — the platform-OPERATOR plane's session routes on the
 * 0195-seeded `platform.backups` key (matrix §3.35; the 0060 law: the
 * key grants to the platform_admin ROLE TEMPLATE ONLY — a tenant user
 * is 403 on every route here, by design). ROUTE_PERMISSIONS 1,562 →
 * 1,567 (the keys-seed-first discipline: the keys landed at W-153, the
 * rows bind them here — every future platform.* family carries its own
 * dated note).
 *
 * The tenant-scoped rows are reached through the service's
 * per-operation tenant scoping (withTenantOnTx on the platform UoW —
 * the §3.10 precedent): every route names its tenant (the query/body
 * parameter), never a blanket GUC. The feature-entitlements guard
 * SKIPS platform-scoped routes (the platform plane is
 * permission-gated, not feature-gated — the guard's own law).
 */

const createSchema = z.object({
  tenantId: z.string().uuid(),
  kind: z.enum(["FULL", "ENTITY_SCOPED"]).optional(),
  scopeClasses: z.array(z.string().min(1).max(64)).max(32).optional(),
});

const tenantOnlySchema = z.object({ tenantId: z.string().uuid() });

const listQuerySchema = z.object({
  tenantId: z.string().uuid(),
  isDrill: z.enum(["true", "false"]).optional(),
  cursor: z.string().min(2).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

@PlatformScope()
@Controller("api/v1/platform")
export class PlatformBackupController {
  constructor(@Inject(BackupService) private readonly backups: BackupService) {}

  /** Create a snapshot job (full or entity-scoped) — QUEUED + enqueued. */
  @Post("backups")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("platform.backups")
  async create(
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const input = createSchema.parse(body);
    const job = await this.backups.create(identity.userId, input);
    return envelope(job);
  }

  /** The tenant's job register page (the console board). */
  @Get("backups")
  @RequirePermissions("platform.backups")
  async list(
    @Req() request: Request,
    @Query() query: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const input = listQuerySchema.parse(query);
    const page = await this.backups.list(identity.userId, {
      tenantId: input.tenantId,
      isDrill: input.isDrill === undefined ? undefined : input.isDrill === "true",
      cursor:
        input.cursor === undefined
          ? undefined
          : (JSON.parse(input.cursor) as { createdAt: string; id: string }),
      limit: input.limit,
    });
    return envelope({
      rows: page.rows,
      hasMore: page.hasMore,
      nextCursor: page.nextCursor,
    });
  }

  /** One job row (the console detail — the timings + the drift record). */
  @Get("backups/:id")
  @RequirePermissions("platform.backups")
  async get(
    @Req() request: Request,
    @Param("id") id: string,
    @Query("tenantId") tenantId: string,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const tenant = z.string().uuid().parse(tenantId);
    const job = await this.backups.get(identity.userId, tenant, id);
    return envelope(job);
  }

  /** Cancel a QUEUED job (the operator's stop act). */
  @Post("backups/:id/cancel")
  @RequirePermissions("platform.backups")
  async cancel(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const { tenantId } = tenantOnlySchema.parse(body);
    const job = await this.backups.cancel(identity.userId, tenantId, id);
    return envelope(job);
  }

  /**
   * THE RECORDED DRILL LAUNCH: provisions the disposable drill tenant +
   * the drill's own QUEUED row; the worker executes the restore + the
   * verify reconciliation and the row carries the drift record + the
   * end-to-end timings (H-19's evidence, never a configuration claim).
   */
  @Post("backups/:id/drill")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("platform.backups")
  async drill(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const { tenantId } = tenantOnlySchema.parse(body);
    const drill = await this.backups.launchDrill(identity.userId, tenantId, id);
    return envelope({
      job: drill.job,
      drillTenantId: drill.drillTenantId,
      drillTenantName: drill.drillTenantName,
    });
  }
}
