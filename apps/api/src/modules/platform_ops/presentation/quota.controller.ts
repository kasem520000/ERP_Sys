import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { PlatformScope } from "../../../infra/auth/platform-scope.decorator";
import { UnauthenticatedError } from "../../identity/api/identity";
import type { RunContext } from "../../reporting/application/contract";
import { RunService } from "../../reporting/application/run-service";
import { ExportService } from "../../reporting/application/export/export-service";
import { withTenant } from "../../../infra/db/tenant-context";
import { ownTenantBaseCurrency } from "../../../infra/settings/setting-reader";
import { QuotaService } from "../application/quota-service";

/**
 * PHASE-059 (W-157 — T-05, CR-29/PL-13, dated 2026-12-10): THE QUOTA
 * CONSOLE FAMILY — the platform-OPERATOR plane's session routes on the
 * 0195-seeded `platform.quotas` key (matrix §3.35; the 0060 law: the
 * key grants to the platform_admin ROLE TEMPLATE ONLY — a tenant user
 * is 403 on every route here, by design). ROUTE_PERMISSIONS
 * 1,572 → 1,577 (the keys-seed-first discipline; the backup export
 * route binds `platform.backups`).
 *
 * THE ROUTES: the tenant's quota detail (the row + the utilization
 * bands) · the operator's config update (limits/enabled/policy/
 * threshold — audited on the platform ledger; the counters NEVER
 * touched) · the usage sweep run-now (the same implementation the
 * scheduled job rides — the F-7 law) · THE EVIDENCE EXPORTS (the two
 * `platform.*` report contracts driven through the reporting engine
 * with the OPERATOR's own session permission set + the platformDriven
 * exemption — the operator plane is never blocked by the tenant's
 * budget and never consumes it; the run's row lands in the operated
 * tenant's register, RLS-scoped, the per-operation scoping verbatim).
 */

const tenantParamSchema = z.object({ tenantId: z.string().uuid() });

const updateSchema = z.object({
  storageBytesLimit: z.number().int().min(0).optional(),
  documentCountLimit: z.number().int().min(0).optional(),
  apiCallsMonthlyLimit: z.number().int().min(0).optional(),
  reportRunsMonthlyLimit: z.number().int().min(0).optional(),
  storageEnabled: z.boolean().optional(),
  documentsEnabled: z.boolean().optional(),
  apiCallsEnabled: z.boolean().optional(),
  reportRunsEnabled: z.boolean().optional(),
  warningThresholdPct: z.number().int().min(1).max(100).optional(),
  overagePolicy: z.enum(["BLOCK", "WARN"]).optional(),
});

const exportSchema = z.object({
  format: z.enum(["pdf", "xlsx", "csv"]),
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
export class PlatformQuotaController {
  constructor(
    @Inject(QuotaService) private readonly quotas: QuotaService,
    @Inject(RunService) private readonly runs: RunService,
    @Inject(ExportService) private readonly exports: ExportService,
  ) {}

  /** The tenant's quota detail: the register row + the utilization bands. */
  @Get("quotas/:tenantId")
  @RequirePermissions("platform.quotas")
  async detail(@Param() params: unknown): Promise<{ data: unknown; meta: { requestId: string } }> {
    const { tenantId } = tenantParamSchema.parse(params);
    return envelope(await this.quotas.detail(tenantId));
  }

  /** The operator's config act (audited; the counters never touched). */
  @Patch("quotas/:tenantId")
  @RequirePermissions("platform.quotas")
  async update(
    @Req() request: Request,
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const { tenantId } = tenantParamSchema.parse(params);
    const input = updateSchema.parse(body);
    return envelope(await this.quotas.updateConfig(identity.userId, tenantId, input));
  }

  /** The usage sweep run-now (the SAME implementation the scheduled job
   * rides — the F-7 law; the per-tenant isolation inside). */
  @Post("quotas/sweep")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("platform.quotas")
  async sweep(): Promise<{ data: unknown; meta: { requestId: string } }> {
    await this.quotas.runUsageSweep();
    return envelope({ swept: true });
  }

  /**
   * THE EVIDENCE EXPORT — `platform.quota-usage` driven through the
   * reporting engine for the operated tenant (the operator's own
   * session permission set; platformDriven — never blocked by the
   * tenant's budget, never consuming it). Returns the presigned URL.
   */
  @Post("quotas/:tenantId/export")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("platform.quotas")
  async exportQuotaUsage(
    @Req() request: Request,
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const { tenantId } = tenantParamSchema.parse(params);
    const { format } = exportSchema.parse(body);
    const outcome = await withTenant(tenantId, async () =>
      this.runs.run({
        reportKey: "platform.quota-usage",
        params: {},
        ctx: await platformRunContext(tenantId, identity),
      }),
    );
    const exported = await this.exports.exportRun({
      runId: outcome.runId,
      format,
      actorId: identity.userId,
    });
    return envelope(exported);
  }

  /**
   * THE EVIDENCE EXPORT — `platform.backup-history` for the operated
   * tenant (the platform.backups key; the same operator plane).
   */
  @Post("backups/:tenantId/export")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("platform.backups")
  async exportBackupHistory(
    @Req() request: Request,
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const { tenantId } = tenantParamSchema.parse(params);
    const { format } = exportSchema.parse(body);
    const now = new Date();
    const dateTo = now.toISOString().slice(0, 10);
    const dateFrom = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const outcome = await withTenant(tenantId, async () =>
      this.runs.run({
        reportKey: "platform.backup-history",
        params: { dateFrom, dateTo },
        ctx: await platformRunContext(tenantId, identity),
      }),
    );
    const exported = await this.exports.exportRun({
      runId: outcome.runId,
      format,
      actorId: identity.userId,
    });
    return envelope(exported);
  }
}

/**
 * The platform console's own RunContext (the operator plane): the
 * operated tenant + the ADMIN's own session permission set (the route's
 * guard already proved platform.quotas/platform.backups) + the
 * platformDriven exemption marker (the run-service's quota seam reads
 * it — the operator's acts are not tenant usage). The base currency
 * reads the operated tenant's OWN row inside the tenant UoW (the
 * per-operation scoping; never a fabricated literal — the run's caller
 * is inside the tenant scope when this resolves).
 */
async function platformRunContext(
  tenantId: string,
  identity: SessionContext,
): Promise<RunContext> {
  return {
    tenantId,
    userId: identity.userId,
    effectiveBranchIds: null,
    baseCurrency: await ownTenantBaseCurrency(),
    permissions: identity.permissions ?? new Set<string>(),
    platformDriven: true,
  };
}
