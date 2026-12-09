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
  Query,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { envelope } from "../../../infra/http/envelope";
import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { FraudService } from "../application/fraud-service";

/**
 * PHASE-058 (W-143 — T-11, CR-28/G-07, dated 2026-12-09): the fraud
 * engine's session-plane routes — the governance board's own family
 * (`/governance/fraud`, the W-147 web plane's backend):
 *
 * - GET   /api/v1/governance/fraud/rules — the rules register read;
 * - GET   /api/v1/governance/fraud/rules/:id — the rule read;
 * - POST  /api/v1/governance/fraud/rules — the rule create (the params'
 *   closed shape at this seam; deterministic only);
 * - PATCH /api/v1/governance/fraud/rules/:id — the rule PATCH (params ·
 *   schedule · severity · the active flag);
 * - POST  /api/v1/governance/fraud/rules/:id/evaluate — THE EVALUATION
 *   (the run-now button — the scheduled sweep rides the SAME
 *   implementation);
 * - GET   /api/v1/governance/fraud/cases — the case queue read (the
 *   status + rule filters);
 * - GET   /api/v1/governance/fraud/cases/:id — the case read;
 * - POST  /api/v1/governance/fraud/cases/:id/assign — the investigation
 *   assignment;
 * - POST  /api/v1/governance/fraud/cases/:id/status — the case ladder
 *   (the disposition floor at the DISPOSED terminal).
 *
 * Every route is permission-guarded (`governance.fraud` — the
 * 0187-seeded key, matrix §3.34) and feature-gated (`governance.suite`).
 */

const paramsSchema = z.record(z.string(), z.unknown());

const createRuleSchema = z.object({
  name: z.string().min(1).max(200),
  nameAr: z.string().max(200).nullable().optional(),
  kind: z.enum(["THRESHOLD", "DEVIATION"]),
  target: z.enum(["GL", "USER_BEHAVIOR"]),
  params: paramsSchema,
  scheduleCron: z.string().min(9).max(64).default("0 */4 * * *"),
  severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).default("MEDIUM"),
});

const patchRuleSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  nameAr: z.string().max(200).nullable().optional(),
  params: paramsSchema.optional(),
  scheduleCron: z.string().min(9).max(64).optional(),
  severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
  active: z.boolean().optional(),
});

const assignSchema = z.object({
  assignedTo: z.string().uuid(),
});

const caseStatusSchema = z.object({
  status: z.enum(["OPEN", "INVESTIGATING", "ESCALATED", "DISPOSED"]),
  disposition: z
    .enum(["SUBSTANTIATED", "UNSUBSTANTIATED", "POLICY_ACTION", "ESCALATED_EXTERNAL"])
    .nullable()
    .optional(),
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

@Controller("api/v1/governance/fraud")
export class FraudController {
  constructor(@Inject(FraudService) private readonly fraud: FraudService) {}

  // -- the rules register ------------------------------------------------

  @Get("rules")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.fraud")
  async listRules(
    @Req() request: Request,
    @Query("active") active?: string,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await this.fraud.listRules(identity.activeTenantId, {
        activeOnly: active === "true",
      }),
    );
  }

  @Get("rules/:id")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.fraud")
  async getRule(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(await this.fraud.getRule(identity.activeTenantId, UUID.parse(id)));
  }

  @Post("rules")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.fraud")
  async createRule(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = createRuleSchema.parse(body);
    const row = await this.fraud.createRule(identity.userId, identity.activeTenantId, {
      name: input.name,
      nameAr: input.nameAr ?? null,
      kind: input.kind,
      target: input.target,
      params: input.params,
      scheduleCron: input.scheduleCron,
      severity: input.severity,
    });
    return envelope(row);
  }

  @Patch("rules/:id")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.fraud")
  async updateRule(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = patchRuleSchema.parse(body);
    return envelope(
      await this.fraud.updateRule(identity.userId, identity.activeTenantId, UUID.parse(id), {
        name: input.name,
        nameAr: input.nameAr,
        params: input.params,
        scheduleCron: input.scheduleCron,
        severity: input.severity,
        active: input.active,
      }),
    );
  }

  @Post("rules/:id/evaluate")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.fraud")
  async evaluateRule(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await this.fraud.evaluateRule(
        identity.userId,
        identity.activeTenantId,
        UUID.parse(id),
      ),
    );
  }

  // -- the case queue ----------------------------------------------------

  @Get("cases")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.fraud")
  async listCases(
    @Req() request: Request,
    @Query("status") status?: string,
    @Query("ruleId") ruleId?: string,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await this.fraud.listCases(identity.activeTenantId, {
        status:
          status === undefined
            ? undefined
            : z.enum(["OPEN", "INVESTIGATING", "ESCALATED", "DISPOSED"]).parse(status),
        ruleId: ruleId === undefined ? undefined : UUID.parse(ruleId),
      }),
    );
  }

  @Get("cases/:id")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.fraud")
  async getCase(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(await this.fraud.getCase(identity.activeTenantId, UUID.parse(id)));
  }

  @Post("cases/:id/assign")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.fraud")
  async assignCase(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = assignSchema.parse(body);
    return envelope(
      await this.fraud.assignCase(
        identity.userId,
        identity.activeTenantId,
        UUID.parse(id),
        input.assignedTo,
      ),
    );
  }

  @Post("cases/:id/status")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.fraud")
  async transitionCase(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = caseStatusSchema.parse(body);
    return envelope(
      await this.fraud.transitionCase(
        identity.userId,
        identity.activeTenantId,
        UUID.parse(id),
        input.status,
        input.disposition ?? null,
      ),
    );
  }
}
