import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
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
import { FinopsService } from "../application/finops-service";

/**
 * PHASE-059 (W-167 — T-15, CR-29/PL-12, dated 2026-12-11): THE FINOPS
 * CONSOLE FAMILY — the platform-OPERATOR plane's session routes on the
 * 0195-seeded `platform.finops` key (matrix §3.35; the 0060 law: the
 * key grants to the platform_admin ROLE TEMPLATE ONLY — a tenant user
 * is 403 on every route here, by design). ROUTE_PERMISSIONS
 * 1,597 → 1,600 in the same increment (the keys-seed-first discipline;
 * the 0195-seeded key, the routes land with the service wave).
 *
 * THE ROUTES: the billing-export ingestion act (the documented CSV
 * shape — validation-first, idempotent on the natural key, audited) ·
 * the allocation board (the per-tenant/module views — the shared pool
 * split by the documented four-axis-mean formula) · the evidence page
 * (the register read, keyset-paginated, the caller's chosen scope).
 *
 * THE DATASET LAW (D-17): the tenant-facing allocation analytics ride
 * the governed `ops_finops` dataset in the 057 registry (structured
 * picks, never raw SQL at the builder surface); THIS console is the
 * operator plane's own board (platform-scope reads through the
 * per-operation scoping — the §3.10 pattern, never a blanket GUC).
 */

const ingestSchema = z.object({
  source: z.string().trim().min(1).max(40),
  csv: z.string().min(1).max(2_000_000),
});

const allocationSchema = z.object({
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
});

const recordsSchema = z
  .object({
    period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    tenantId: z.string().uuid().optional(),
    cursor: z.string().optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
  })
  .refine((input) => input.cursor === undefined || input.tenantId === undefined, {
    message: "the cursor belongs to ONE scope — pass it with the same tenantId as the page it came from",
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
export class PlatformFinopsController {
  constructor(
    @Inject(FinopsService) private readonly finops: FinopsService,
  ) {}

  /**
   * THE INGESTION ACT (the console's operator act — audited): the
   * documented CSV shape; the whole import refuses typed BEFORE any row
   * lands on a bad line (never a half-import).
   */
  @Post("finops/ingest")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("platform.finops")
  async ingest(
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const input = ingestSchema.parse(body);
    return envelope(
      await this.finops.ingest(identity.userId, {
        source: input.source,
        csv: input.csv,
      }),
    );
  }

  /** The allocation board: the per-tenant/module views for the period
   * (the shared pool's documented-formula split). */
  @Get("finops/allocation")
  @RequirePermissions("platform.finops")
  async allocation(
    @Query() query: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const { period } = allocationSchema.parse(query);
    return envelope(await this.finops.allocationBoard(period));
  }

  /** The evidence page: the period's register rows (a tenantId reads
   * that tenant's lines; absent reads the platform-shared lines). */
  @Get("finops/records")
  @RequirePermissions("platform.finops")
  async records(
    @Query() query: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const input = recordsSchema.parse(query);
    return envelope(
      await this.finops.records({
        period: input.period,
        tenantId: input.tenantId,
        cursor:
          input.cursor === undefined
            ? undefined
            : (JSON.parse(input.cursor) as { ingestedAt: string; id: string }),
        limit: input.limit,
      }),
    );
  }
}
