import {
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
import {
  identityOf,
  type SessionContext,
} from "../../../infra/context/session-context";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { PlatformScope } from "../../../infra/auth/platform-scope.decorator";
import { UnauthenticatedError } from "../../identity/api/identity";
import { JobsConsoleService, MAX_FAILED_LIST } from "../application/jobs-console-service";

/**
 * PHASE-059 (W-159 — T-07, CR-29/PL-05, dated 2026-12-10): THE JOBS
 * CONSOLE — the platform-OPERATOR plane over pg-boss (the queue of
 * record; the engine itself NEVER modified — the phase doc §2's fence).
 * Every route on the 0195-seeded `platform.jobs` key (matrix §3.35; the
 * 0060 law: platform_admin ONLY — a tenant user is 403 on every route
 * here, by design). ROUTE_PERMISSIONS 1,577 → 1,581 (the
 * keys-seed-first discipline; no new keys this wave).
 *
 * THE ROUTES (D-07): the queue board (the catalog + the live per-state
 * counts — reads walk the boss schema's own tables) · the dead-letter
 * inspection list (the queue's FAILED rows — the engine's own failure
 * record) · the single-job inspection · THE RETRY ACT (pg-boss's own
 * API surface — never a raw UPDATE on boss tables; every act audited
 * on the platform ledger). Reads carry no audit row (the SLO
 * precedent); the one state-changing act does.
 *
 * THE FEATURE GATE (D-07's `platform.ops_console`): the API plane is
 * permission-gated (FeatureEntitlementsGuard returns true early on
 * @PlatformScope routes — the entitlement key resolves at the WEB
 * plane: the NAV_ITEMS row + the board's own gate; matrix §3.35's
 * documented entitlement/authorization divergence, disclosed in this
 * wave's notes).
 */

const queueParamSchema = z.object({ name: z.string().min(1).max(200) });

const jobParamSchema = z.object({ name: z.string().min(1).max(200), id: z.string().uuid() });

const failedQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(MAX_FAILED_LIST).default(50),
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
export class PlatformJobsController {
  constructor(
    @Inject(JobsConsoleService) private readonly consoleJobs: JobsConsoleService,
  ) {}

  /** The queue board: every catalog queue + its live per-state counts. */
  @Get("jobs/queues")
  @RequirePermissions("platform.jobs")
  async overview(): Promise<{ data: unknown; meta: { requestId: string } }> {
    return envelope(await this.consoleJobs.overview());
  }

  /** The dead-letter inspection: the queue's FAILED rows. */
  @Get("jobs/queues/:name/failed")
  @RequirePermissions("platform.jobs")
  async failed(
    @Param() params: unknown,
    @Query() query: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const { name } = queueParamSchema.parse(params);
    const { limit } = failedQuerySchema.parse(query);
    return envelope(await this.consoleJobs.failedJobs(name, limit));
  }

  /** One job's inspection row (the failure evidence + the contract axes). */
  @Get("jobs/queues/:name/jobs/:id")
  @RequirePermissions("platform.jobs")
  async detail(
    @Param() params: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const { name, id } = jobParamSchema.parse(params);
    return envelope(await this.consoleJobs.jobDetail(name, id));
  }

  /** THE RETRY ACT — pg-boss's own retry plan, audited on the platform ledger. */
  @Post("jobs/queues/:name/jobs/:id/retry")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("platform.jobs")
  async retry(
    @Req() request: Request,
    @Param() params: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const { name, id } = jobParamSchema.parse(params);
    return envelope(await this.consoleJobs.retryJob(identity.userId, name, id));
  }
}
