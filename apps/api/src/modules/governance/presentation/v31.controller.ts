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
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { V31RegistersService } from "../application/v31-registers-service";

/**
 * PHASE-058 (W-146 — T-13b, CR-46 L1-13, dated 2026-12-09): the
 * consolidated signing-authority matrix's session-plane routes
 * (`/governance/authority` — "who may sign what up to how much"):
 *
 * - GET   /api/v1/governance/authority/rules — the matrix read;
 * - POST  /api/v1/governance/authority/rules — the rule create (role ×
 *   document type × ceiling × currency, effective-dated);
 * - POST  /api/v1/governance/authority/rules/:id/delegation — THE
 *   TIME-BOXED DELEGATION of authority (set/clear);
 * - GET   /api/v1/governance/authority/evaluate — THE EVALUATION (the
 *   effective rule for a role × document type × amount — the
 *   workflow-branching's queryable read, the e-signature seam's own
 *   carrier).
 *
 * Every route is permission-guarded (`governance.authority` — the
 * 0187-seeded key, matrix §3.34) and feature-gated (`governance.suite`).
 */

const createRuleSchema = z.object({
  roleKey: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/),
  documentType: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/),
  amountCeiling: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/)
    .nullable()
    .optional(),
  currency: z.string().length(3).default("SAR"),
  effectiveFrom: z.string().date(),
  effectiveTo: z.string().date().nullable().optional(),
  delegation: z.record(z.string(), z.unknown()).nullable().optional(),
  sourcePolicyRef: z.string().max(200).nullable().optional(),
  notes: z.string().max(4_000).nullable().optional(),
});

const delegationSchema = z.object({
  delegatorRole: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/),
  delegateeRole: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/),
  scope: z.string().regex(/^(\*|[a-z][a-z0-9_]{1,63})$/),
  expiresAt: z.string().datetime(),
});

const evaluateSchema = z.object({
  roleKey: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/),
  documentType: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/),
  amount: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/)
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

@Controller("api/v1/governance/authority")
export class AuthorityController {
  constructor(@Inject(V31RegistersService) private readonly registers: V31RegistersService) {}

  @Get("rules")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.authority")
  async listRules(
    @Req() request: Request,
    @Query("active") active?: string,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await this.registers.listAuthorityRules(identity.activeTenantId, {
        activeOnly: active === "true",
      }),
    );
  }

  @Post("rules")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.authority")
  async createRule(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = createRuleSchema.parse(body);
    return envelope(
      await this.registers.createAuthorityRule(identity.userId, identity.activeTenantId, {
        roleKey: input.roleKey,
        documentType: input.documentType,
        amountCeiling: input.amountCeiling ?? null,
        currency: input.currency.toUpperCase(),
        effectiveFrom: input.effectiveFrom,
        effectiveTo: input.effectiveTo ?? null,
        delegation: (input.delegation as Record<string, unknown> | null) ?? null,
        sourcePolicyRef: input.sourcePolicyRef ?? null,
        notes: input.notes ?? null,
      }),
    );
  }

  @Post("rules/:id/delegation")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.authority")
  async setDelegation(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = delegationSchema.parse(body);
    return envelope(
      await this.registers.setDelegation(identity.userId, identity.activeTenantId, UUID.parse(id), {
        delegatorRole: input.delegatorRole,
        delegateeRole: input.delegateeRole,
        scope: input.scope,
        expiresAt: input.expiresAt,
      }),
    );
  }

  @Get("evaluate")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.authority")
  async evaluate(
    @Req() request: Request,
    @Query("roleKey") roleKey?: string,
    @Query("documentType") documentType?: string,
    @Query("amount") amount?: string,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = evaluateSchema.parse({
      roleKey,
      documentType,
      amount: amount ?? null,
    });
    return envelope(
      await this.registers.resolveAuthority(
        identity.activeTenantId,
        input.roleKey,
        input.documentType,
        input.amount ?? null,
      ),
    );
  }
}

/**
 * PHASE-058 (W-146 — T-13b, CR-46 L1-17): the board-resolutions
 * register's session-plane routes (`/governance/resolutions`):
 *
 * - GET  /api/v1/governance/resolutions — the register read;
 * - POST /api/v1/governance/resolutions — the create (DRAFT — the
 *   bilingual text + the ordered dates);
 * - POST /api/v1/governance/resolutions/:id/amend — THE APPEND-ONLY
 *   AMENDMENT ACT (an amendment adds its entry, never a rewrite);
 * - POST /api/v1/governance/resolutions/:id/status — the ladder
 *   (DRAFT → ADOPTED | RESIDED; ADOPTED → RESIDED).
 *
 * Every route is permission-guarded (`governance.resolutions` — the
 * 0187-seeded key) and feature-gated (`governance.suite`).
 */
const createResolutionSchema = z.object({
  meetingDate: z.string().date(),
  title: z.string().min(1).max(300),
  titleAr: z.string().max(300).nullable().optional(),
  resolutionText: z.string().min(1).max(20_000),
  resolutionTextAr: z.string().max(20_000).nullable().optional(),
  effectiveDate: z.string().date(),
  notes: z.string().max(4_000).nullable().optional(),
});

const amendSchema = z.object({ text: z.string().min(1).max(4_000) });
const resolutionStatusSchema = z.object({
  status: z.enum(["DRAFT", "ADOPTED", "RESIDED"]),
});

@Controller("api/v1/governance/resolutions")
export class ResolutionController {
  constructor(@Inject(V31RegistersService) private readonly registers: V31RegistersService) {}

  @Get()
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.resolutions")
  async list(
    @Req() request: Request,
    @Query("status") status?: string,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await this.registers.listResolutions(identity.activeTenantId, {
        status:
          status === undefined
            ? undefined
            : z.enum(["DRAFT", "ADOPTED", "RESIDED"]).parse(status),
      }),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.resolutions")
  async create(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = createResolutionSchema.parse(body);
    return envelope(
      await this.registers.createResolution(identity.userId, identity.activeTenantId, {
        meetingDate: input.meetingDate,
        title: input.title,
        titleAr: input.titleAr ?? null,
        resolutionText: input.resolutionText,
        resolutionTextAr: input.resolutionTextAr ?? null,
        effectiveDate: input.effectiveDate,
        notes: input.notes ?? null,
      }),
    );
  }

  @Post(":id/amend")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.resolutions")
  async amend(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = amendSchema.parse(body);
    return envelope(
      await this.registers.amendResolution(
        identity.userId,
        identity.activeTenantId,
        UUID.parse(id),
        input.text,
      ),
    );
  }

  @Post(":id/status")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.resolutions")
  async transition(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = resolutionStatusSchema.parse(body);
    return envelope(
      await this.registers.transitionResolution(
        identity.userId,
        identity.activeTenantId,
        UUID.parse(id),
        input.status,
      ),
    );
  }
}

/**
 * PHASE-058 (W-146 — T-13b, CR-46 L1-19): the contractual-compliance
 * register's session-plane routes (`/governance/contracts`):
 *
 * - GET  /api/v1/governance/contracts — the register read (the status +
 *   due-within filters — the compliance posture surface);
 * - POST /api/v1/governance/contracts — the create (the family + the
 *   due/recurrence closed shape + the penalty pair);
 * - POST /api/v1/governance/contracts/:id/status — the ladder (ACTIVE →
 *   FULFILLED | BREACHED | TERMINATED | EXPIRED).
 *
 * Every route is permission-guarded (`governance.contracts` — the
 * 0187-seeded key) and feature-gated (`governance.suite`). The
 * renewal/expiry alerts ride the daily sweep (the 'governance'
 * notification category).
 */
const createObligationSchema = z.object({
  contractFamily: z.enum(["SERVICE", "PURCHASING", "SUBCONTRACTOR"]),
  contractRef: z.string().uuid(),
  counterpartyRef: z.string().uuid(),
  duty: z.string().min(1).max(1000),
  dutyAr: z.string().max(1000).nullable().optional(),
  dueRule: z.record(z.string(), z.unknown()),
  penaltyExposure: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/)
    .nullable()
    .optional(),
  penaltyCurrency: z.string().length(3).nullable().optional(),
  evidenceRef: z.string().max(500).nullable().optional(),
  notes: z.string().max(4_000).nullable().optional(),
});

const obligationStatusSchema = z.object({
  status: z.enum(["ACTIVE", "FULFILLED", "BREACHED", "TERMINATED", "EXPIRED"]),
});

@Controller("api/v1/governance/contracts")
export class ObligationController {
  constructor(@Inject(V31RegistersService) private readonly registers: V31RegistersService) {}

  @Get()
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.contracts")
  async list(
    @Req() request: Request,
    @Query("status") status?: string,
    @Query("dueWithinDays") dueWithinDays?: string,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await this.registers.listObligations(identity.activeTenantId, {
        status:
          status === undefined
            ? undefined
            : z
                .enum(["ACTIVE", "FULFILLED", "BREACHED", "TERMINATED", "EXPIRED"])
                .parse(status),
        dueWithinDays:
          dueWithinDays === undefined ? undefined : z.coerce.number().int().min(0).max(3650).parse(dueWithinDays),
      }),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.contracts")
  async create(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = createObligationSchema.parse(body);
    return envelope(
      await this.registers.createObligation(identity.userId, identity.activeTenantId, {
        contractFamily: input.contractFamily,
        contractRef: input.contractRef,
        counterpartyRef: input.counterpartyRef,
        duty: input.duty,
        dutyAr: input.dutyAr ?? null,
        dueRule: input.dueRule,
        penaltyExposure: input.penaltyExposure ?? null,
        penaltyCurrency:
          input.penaltyCurrency === undefined || input.penaltyCurrency === null
            ? null
            : input.penaltyCurrency.toUpperCase(),
        evidenceRef: input.evidenceRef ?? null,
        notes: input.notes ?? null,
      }),
    );
  }

  @Post(":id/status")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.contracts")
  async transition(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = obligationStatusSchema.parse(body);
    return envelope(
      await this.registers.transitionObligation(
        identity.userId,
        identity.activeTenantId,
        UUID.parse(id),
        input.status,
      ),
    );
  }
}
