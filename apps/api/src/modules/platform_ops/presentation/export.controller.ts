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
import { ExportService } from "../application/export-service";

/**
 * PHASE-059 (W-155 — T-03, CR-29/TB-32, dated 2026-12-09): THE EXPORT
 * CONSOLE FAMILY — the portability plane's session routes on the
 * 0195-seeded `platform.exports` key (matrix §3.35; the 0060 law: the
 * key grants to the platform_admin ROLE TEMPLATE ONLY). ROUTE_PERMISSIONS
 * 1,567 → 1,572 (the keys-seed-first discipline; the W-154 dated note's
 * own class). The tenant-scoped rows ride the per-operation tenant
 * scoping (withTenantOnTx on the platform UoW — the §3.10 precedent);
 * the download route presigns through the files module's A11
 * tenant-prefix law (never another tenant's object).
 */

const createSchema = z.object({
  tenantId: z.string().uuid(),
  format: z.enum(["JSON", "CSV", "BOTH"]).optional(),
});

const tenantOnlySchema = z.object({ tenantId: z.string().uuid() });

const listQuerySchema = z.object({
  tenantId: z.string().uuid(),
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
export class PlatformExportController {
  constructor(@Inject(ExportService) private readonly exports: ExportService) {}

  /** Create an export bundle job (JSON | CSV | BOTH) — QUEUED + enqueued. */
  @Post("exports")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("platform.exports")
  async create(
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const input = createSchema.parse(body);
    const job = await this.exports.create(identity.userId, input);
    return envelope(job);
  }

  /** The tenant's export register page (the console board). */
  @Get("exports")
  @RequirePermissions("platform.exports")
  async list(
    @Req() request: Request,
    @Query() query: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const input = listQuerySchema.parse(query);
    const page = await this.exports.list(identity.userId, {
      tenantId: input.tenantId,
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

  /** One job row (the console detail — the entity-counts evidence). */
  @Get("exports/:id")
  @RequirePermissions("platform.exports")
  async get(
    @Req() request: Request,
    @Param("id") id: string,
    @Query("tenantId") tenantId: string,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const tenant = z.string().uuid().parse(tenantId);
    const job = await this.exports.get(identity.userId, tenant, id);
    return envelope(job);
  }

  /** Cancel a QUEUED job (the operator's stop act). */
  @Post("exports/:id/cancel")
  @RequirePermissions("platform.exports")
  async cancel(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const { tenantId } = tenantOnlySchema.parse(body);
    const job = await this.exports.cancel(identity.userId, tenantId, id);
    return envelope(job);
  }

  /**
   * THE DOWNLOAD: the presigned GET for the bundle artifact (the A11
   * tenant-prefix law; the signed-URL lifetime is the standing env
   * contract).
   */
  @Get("exports/:id/download")
  @RequirePermissions("platform.exports")
  async download(
    @Req() request: Request,
    @Param("id") id: string,
    @Query("tenantId") tenantId: string,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const tenant = z.string().uuid().parse(tenantId);
    const issued = await this.exports.download(identity.userId, tenant, id);
    return envelope({
      url: issued.url,
      expiresInSeconds: issued.expiresInSeconds,
      jobNo: issued.job.jobNo,
      format: issued.job.format,
      artifactBytes: issued.job.artifactBytes,
      checksumSha256: issued.job.checksumSha256,
    });
  }
}
