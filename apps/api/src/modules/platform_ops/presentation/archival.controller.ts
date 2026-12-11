import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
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
import { ArchivalService } from "../application/archival-service";

/**
 * PHASE-059 (W-167 — T-15, CR-29/PL-17/TB-33, dated 2026-12-11): THE
 * ARCHIVAL CONSOLE FAMILY — the platform-OPERATOR plane's session
 * routes on the 0195-seeded `platform.archival` key (matrix §3.35; the
 * 0060 law: the key grants to the platform_admin ROLE TEMPLATE ONLY —
 * a tenant user is 403 on every route here, by design).
 * ROUTE_PERMISSIONS 1,600 → 1,605 in the same increment.
 *
 * THE ROUTES: the policy create (the entity class from the documented
 * export catalog + the retention years — the cutoff derived at the
 * DB's own clock) · the register board (the tenant's job page) · the
 * cancel act (a QUEUED row only) · the artifact download (COMPLETED
 * rows only — the restore path's first leg) · the restore-note act
 * (recorded against a BYTE-VERIFIED artifact only).
 *
 * THE ARCHIVAL LAW (the 0194 §2 comment, carried): the cold archive is
 * an ADDITIONAL copy — NO route here deletes anything; the live rows
 * stay untouched (the INV-042 discipline; the retention substrate's
 * own classes stay the retention job's).
 */

const createSchema = z.object({
  tenantId: z.string().uuid(),
  entityClass: z.string().min(1).max(60),
  retentionYears: z.number().int().min(1).max(100),
});

const listSchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

const restoreNoteSchema = z.object({
  note: z.string().trim().min(1).max(500),
});

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

@Controller("api/v1/platform")
@PlatformScope()
export class PlatformArchivalController {
  constructor(
    @Inject(ArchivalService) private readonly archival: ArchivalService,
  ) {}

  /** THE POLICY ACT (the create — audited; the class validated against
   * the documented catalog; the cutoff derived at the DB's clock). */
  @Post("archival/jobs")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("platform.archival")
  async create(
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const input = createSchema.parse(body);
    return envelope(
      await this.archival.create(identity.userId, {
        tenantId: input.tenantId,
        entityClass: input.entityClass,
        retentionYears: input.retentionYears,
      }),
    );
  }

  /** The register board: the tenant's archival job page. */
  @Get("archival/jobs/:tenantId")
  @RequirePermissions("platform.archival")
  async list(
    @Req() request: Request,
    @Param("tenantId", ParseUUIDPipe) tenantId: string,
    @Query() query: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const input = listSchema.parse(query);
    return envelope(
      await this.archival.list(identity.userId, {
        tenantId,
        cursor:
          input.cursor === undefined
            ? undefined
            : (JSON.parse(input.cursor) as { createdAt: string; id: string }),
        limit: input.limit,
      }),
    );
  }

  /** The operator's stop act (a QUEUED row only — typed refusal on any
   * other state). */
  @Post("archival/jobs/:tenantId/:jobId/cancel")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("platform.archival")
  async cancel(
    @Req() request: Request,
    @Param("tenantId", ParseUUIDPipe) tenantId: string,
    @Param("jobId", ParseUUIDPipe) jobId: string,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    return envelope(await this.archival.cancel(identity.userId, tenantId, jobId));
  }

  /** THE ARTIFACT DOWNLOAD (the restore path's first leg — the
   * presigned read of the sealed cold bundle; COMPLETED rows only). */
  @Post("archival/jobs/:tenantId/:jobId/download")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("platform.archival")
  async download(
    @Req() request: Request,
    @Param("tenantId", ParseUUIDPipe) tenantId: string,
    @Param("jobId", ParseUUIDPipe) jobId: string,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    return envelope(await this.archival.download(identity.userId, tenantId, jobId));
  }

  /**
   * THE RESTORE-NOTE ACT (the restore evidence — the documented
   * runbook path's own record; the artifact byte-verified before the
   * note lands, audited on the platform ledger).
   */
  @Post("archival/jobs/:tenantId/:jobId/restore-note")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("platform.archival")
  async restoreNote(
    @Req() request: Request,
    @Param("tenantId", ParseUUIDPipe) tenantId: string,
    @Param("jobId", ParseUUIDPipe) jobId: string,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const { note } = restoreNoteSchema.parse(body);
    return envelope(
      await this.archival.recordRestoreNote(identity.userId, tenantId, jobId, note),
    );
  }
}
