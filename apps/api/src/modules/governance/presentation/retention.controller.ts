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
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { RetentionService } from "../application/retention-service";

/**
 * PHASE-058 (W-142 — T-10, CR-28/G-03, dated 2026-12-09): the retention
 * register's session-plane routes — the governance board's own family
 * (`/governance/retention`, the W-147 web plane's backend):
 *
 * - GET   /api/v1/governance/retention — the register read (the periods,
 *   the actions, the legal-hold flags, the last dry-run + run counts);
 * - POST  /api/v1/governance/retention — the policy create (the INV-042
 *   validation seam: the journal-bearing classes pinned to ANONYMIZE —
 *   PURGE refuses typed);
 * - PATCH /api/v1/governance/retention/:id — the period + notes update
 *   (the class/action immutable — the INV-042 floor never re-opens);
 * - POST  /api/v1/governance/retention/:id/suspend — the honest
 *   terminal (a policy is suspended, never dropped);
 * - POST  /api/v1/governance/retention/:id/resume — the re-entry;
 * - POST  /api/v1/governance/retention/:id/dry-run — THE PREVIEW (the
 *   counts recorded on the policy row + audited — the phase doc §7's
 *   own mitigation: the tenant sees what would happen BEFORE any
 *   automation runs);
 * - POST  /api/v1/governance/retention/:id/run — THE EXECUTION (the
 *   run-now button; the scheduled sweep rides the SAME implementation);
 * - POST  /api/v1/governance/retention/:id/legal-hold — the override
 *   (INV-042's supremacy — the reason recorded);
 * - POST  /api/v1/governance/retention/:id/legal-hold/clear — the
 *   release (the reason recorded).
 *
 * Every route is permission-guarded (`governance.retention` — the
 * 0187-seeded key, matrix §3.34) and feature-gated (`governance.suite` —
 * the entitlement plane, business/enterprise per 0187 §2).
 */

const createSchema = z.object({
  entityClass: z.enum(["partner_contact", "employee"]),
  periodMonths: z.number().int().min(1).max(1200),
  action: z.enum(["ANONYMIZE", "PURGE"]),
  notes: z.string().max(4_000).nullable().optional(),
});

const patchSchema = z.object({
  periodMonths: z.number().int().min(1).max(1200).optional(),
  notes: z.string().max(4_000).nullable().optional(),
});

const legalHoldSchema = z.object({
  reason: z.string().min(1).max(4_000),
});

const UUID = z.string().uuid();

/** The active-tenant-narrowed session (the UnauthenticatedError floor for
 * the anonymous + the tenant-less shapes — the module's own pattern). */
function sessionOf(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

@Controller("api/v1/governance/retention")
export class RetentionController {
  constructor(@Inject(RetentionService) private readonly retention: RetentionService) {}

  @Get()
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.retention")
  async list(@Req() request: Request): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(await this.retention.list(identity.activeTenantId));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.retention")
  async create(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = createSchema.parse(body);
    const row = await this.retention.create(identity.userId, identity.activeTenantId, {
      entityClass: input.entityClass,
      periodMonths: input.periodMonths,
      action: input.action,
      notes: input.notes ?? null,
    });
    return envelope(row);
  }

  @Patch(":id")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.retention")
  async update(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = patchSchema.parse(body);
    return envelope(
      await this.retention.update(identity.userId, identity.activeTenantId, UUID.parse(id), {
        periodMonths: input.periodMonths,
        notes: input.notes,
      }),
    );
  }

  @Post(":id/suspend")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.retention")
  async suspend(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await this.retention.setActive(
        identity.userId,
        identity.activeTenantId,
        UUID.parse(id),
        false,
      ),
    );
  }

  @Post(":id/resume")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.retention")
  async resume(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await this.retention.setActive(
        identity.userId,
        identity.activeTenantId,
        UUID.parse(id),
        true,
      ),
    );
  }

  @Post(":id/dry-run")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.retention")
  async dryRun(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await this.retention.dryRun(identity.userId, identity.activeTenantId, UUID.parse(id)),
    );
  }

  @Post(":id/run")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.retention")
  async run(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await this.retention.run(identity.userId, identity.activeTenantId, UUID.parse(id)),
    );
  }

  @Post(":id/legal-hold")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.retention")
  async setLegalHold(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = legalHoldSchema.parse(body);
    return envelope(
      await this.retention.setLegalHold(
        identity.userId,
        identity.activeTenantId,
        UUID.parse(id),
        input.reason,
      ),
    );
  }

  @Post(":id/legal-hold/clear")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.retention")
  async clearLegalHold(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = legalHoldSchema.parse(body);
    return envelope(
      await this.retention.clearLegalHold(
        identity.userId,
        identity.activeTenantId,
        UUID.parse(id),
        input.reason,
      ),
    );
  }
}
