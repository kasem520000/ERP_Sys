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
import { SodService } from "../application/sod-service";

/**
 * PHASE-058 (W-144 — T-12, CR-28/G-10, dated 2026-12-09): the
 * segregation-of-duties matrix's session-plane routes — the governance
 * board's own family (`/governance/sod`, the W-147 web plane's backend —
 * the real SoD matrix beyond SELF_APPROVAL_BLOCKED, G-10):
 *
 * - GET   /api/v1/governance/sod/rules — the matrix read (the pairs, the
 *   severities, the compensating controls, the exceptions with their
 *   lapses);
 * - POST  /api/v1/governance/sod/rules — the rule create (the pair floor
 *   — one rule per pair per tenant; the shape; the severity ladder);
 * - PATCH /api/v1/governance/sod/rules/:id — the rule PATCH (name ·
 *   severity · the compensating control · the active flag — the pair is
 *   IMMUTABLE, a different pair is a different rule);
 * - POST  /api/v1/governance/sod/rules/:id/exceptions — THE EXCEPTION
 *   APPROVAL PATH (the approver + the reason + the strictly-future
 *   expiry — an expired entry never counts at evaluation);
 * - POST  /api/v1/governance/sod/assignments/:membershipId — THE
 *   ASSIGNMENT ACT at the users-service seam (the role change, evaluated
 *   against the ACTIVE matrix BEFORE the grant lands: a BLOCKING pair
 *   with no unexpired exception refuses typed WITH THE READABLE
 *   EXPLANATION — the acceptance #7 law).
 *
 * Every route is permission-guarded (`governance.sod` — the 0187-seeded
 * key, matrix §3.34) and feature-gated (`governance.suite`).
 */

const createRuleSchema = z.object({
  name: z.string().min(1).max(200),
  nameAr: z.string().max(200).nullable().optional(),
  roleA: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/),
  roleB: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/),
  severity: z.enum(["BLOCKING", "WARNING"]),
  description: z.string().max(4_000).nullable().optional(),
  compensatingControl: z.string().max(4_000).nullable().optional(),
});

const patchRuleSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  nameAr: z.string().max(200).nullable().optional(),
  description: z.string().max(4_000).nullable().optional(),
  compensatingControl: z.string().max(4_000).nullable().optional(),
  severity: z.enum(["BLOCKING", "WARNING"]).optional(),
  active: z.boolean().optional(),
});

const exceptionSchema = z.object({
  approverId: z.string().uuid(),
  reason: z.string().min(1).max(4_000),
  expiresAt: z.string().min(10).max(40),
});

const assignmentSchema = z.object({
  roleId: z.string().uuid(),
});

const UUID = z.string().uuid();

/** The active-tenant-narrowed session (the module's own pattern). */
function sessionOf(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

@Controller("api/v1/governance/sod")
export class SodController {
  constructor(@Inject(SodService) private readonly sod: SodService) {}

  @Get("rules")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.sod")
  async listRules(@Req() request: Request): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(await this.sod.listRules(identity.activeTenantId));
  }

  @Post("rules")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.sod")
  async createRule(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = createRuleSchema.parse(body);
    const row = await this.sod.createRule(identity.userId, identity.activeTenantId, {
      name: input.name,
      nameAr: input.nameAr ?? null,
      roleA: input.roleA,
      roleB: input.roleB,
      severity: input.severity,
      description: input.description ?? null,
      compensatingControl: input.compensatingControl ?? null,
    });
    return envelope(row);
  }

  @Patch("rules/:id")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.sod")
  async updateRule(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = patchRuleSchema.parse(body);
    return envelope(
      await this.sod.updateRule(identity.userId, identity.activeTenantId, UUID.parse(id), {
        name: input.name,
        nameAr: input.nameAr,
        description: input.description,
        compensatingControl: input.compensatingControl,
        severity: input.severity,
        active: input.active,
      }),
    );
  }

  @Post("rules/:id/exceptions")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.sod")
  async addException(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = exceptionSchema.parse(body);
    return envelope(
      await this.sod.addException(identity.userId, identity.activeTenantId, UUID.parse(id), {
        approverId: input.approverId,
        reason: input.reason,
        expiresAt: input.expiresAt,
      }),
    );
  }

  /**
   * THE ASSIGNMENT ACT — the users-service seam's own role change,
   * evaluated against the ACTIVE matrix before the grant lands (the
   * readable explanation on the BLOCKING refusal — the acceptance #7
   * law).
   */
  @Post("assignments/:membershipId")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.sod")
  async changeMemberRole(
    @Req() request: Request,
    @Param("membershipId") membershipId: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = assignmentSchema.parse(body);
    return envelope(
      await this.sod.changeMemberRole(
        identity.userId,
        identity.activeTenantId,
        UUID.parse(membershipId),
        input.roleId,
      ),
    );
  }
}
