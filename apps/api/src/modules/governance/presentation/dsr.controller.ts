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
import { DsrService } from "../application/dsr-service";

/**
 * PHASE-058 (W-140 — T-08, CR-28/G-01, dated 2026-12-09): the GDPR/CCPA
 * data-subject-request register's session-plane routes — the governance
 * board's own family (`/governance/dsr`, the W-147 web plane's backend):
 *
 * - GET    /api/v1/governance/dsr — the register read (the SLA clocks
 *   render on every row — received · verified · due · fulfilled);
 * - POST   /api/v1/governance/dsr — the intake (the subject must resolve
 *   in this tenant; the due clock starts at receipt — the GDPR Article
 *   12 statutory window);
 * - GET    /api/v1/governance/dsr/:id — the detail (the export artifact +
 *   the anonymization evidence render verbatim — the request's own
 *   recorded evidence);
 * - GET    /api/v1/governance/dsr/:id/export — the export DELIVERABLE
 *   (the per-subject JSON artifact rendered verbatim from the row);
 * - POST   /api/v1/governance/dsr/:id/verify — the identity verification
 *   (the fulfillment's own floor);
 * - POST   /api/v1/governance/dsr/:id/start — the operator takes the
 *   verified request;
 * - POST   /api/v1/governance/dsr/:id/reject — the honest terminal with
 *   the recorded reason;
 * - POST   /api/v1/governance/dsr/:id/withdraw — the subject's own
 *   withdrawal;
 * - POST   /api/v1/governance/dsr/:id/fulfill — THE FULFILLMENT SEAM (the
 *   request's own type decides: the export · the INV-042 anonymization
 *   erase · the rectification record);
 * - POST   /api/v1/governance/dsr/:id/legal-hold — the subject-level hold
 *   (INV-042's supremacy — the reason recorded);
 * - POST   /api/v1/governance/dsr/:id/legal-hold/clear — the hold's
 *   release (the reason recorded).
 *
 * Every route is permission-guarded (`governance.dsr` — the 0187-seeded
 * key, matrix §3.34) and feature-gated (`governance.suite` — the
 * entitlement plane, business/enterprise per 0187 §2).
 */

const createSchema = z.object({
  subjectType: z.enum(["PARTNER_CONTACT", "EMPLOYEE", "USER"]),
  subjectRef: z.string().uuid(),
  subjectEmail: z.string().email().max(254).nullable().optional(),
  requestType: z.enum(["ACCESS", "ERASE", "PORTABILITY", "RECTIFICATION"]),
  slaDays: z.number().int().min(1).max(90).optional(),
  notes: z.string().max(4_000).nullable().optional(),
});

const rejectSchema = z.object({
  reason: z.string().min(1).max(4_000),
});

const fulfillSchema = z.object({
  rectificationDetail: z.string().max(4_000).optional(),
});

const legalHoldSchema = z.object({
  reason: z.string().min(1).max(4_000),
});

const listQuerySchema = z.object({
  status: z
    .enum(["INTAKE", "VERIFIED", "IN_PROGRESS", "FULFILLED", "REJECTED", "WITHDRAWN"])
    .optional(),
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

@Controller("api/v1/governance/dsr")
export class DsrController {
  constructor(@Inject(DsrService) private readonly dsr: DsrService) {}

  @Get()
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.dsr")
  async list(
    @Req() request: Request,
    @Query() query: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const filter = listQuerySchema.parse(query);
    return envelope(
      await this.dsr.list(identity.activeTenantId, { status: filter.status }),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.dsr")
  async create(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = createSchema.parse(body);
    const row = await this.dsr.create(identity.userId, identity.activeTenantId, {
      subjectType: input.subjectType,
      subjectRef: input.subjectRef,
      subjectEmail: input.subjectEmail ?? null,
      requestType: input.requestType,
      slaDays: input.slaDays,
      notes: input.notes ?? null,
    });
    return envelope(row);
  }

  @Get(":id")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.dsr")
  async get(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(await this.dsr.get(identity.activeTenantId, UUID.parse(id)));
  }

  @Get(":id/export")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.dsr")
  async export(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(await this.dsr.getExportArtifact(identity.activeTenantId, UUID.parse(id)));
  }

  @Post(":id/verify")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.dsr")
  async verify(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await this.dsr.verify(identity.userId, identity.activeTenantId, UUID.parse(id)),
    );
  }

  @Post(":id/start")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.dsr")
  async start(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await this.dsr.start(identity.userId, identity.activeTenantId, UUID.parse(id)),
    );
  }

  @Post(":id/reject")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.dsr")
  async reject(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = rejectSchema.parse(body);
    return envelope(
      await this.dsr.reject(
        identity.userId,
        identity.activeTenantId,
        UUID.parse(id),
        input.reason,
      ),
    );
  }

  @Post(":id/withdraw")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.dsr")
  async withdraw(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = rejectSchema.parse(body);
    return envelope(
      await this.dsr.withdraw(
        identity.userId,
        identity.activeTenantId,
        UUID.parse(id),
        input.reason,
      ),
    );
  }

  @Post(":id/fulfill")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.dsr")
  async fulfill(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = fulfillSchema.parse(body ?? {});
    return envelope(
      await this.dsr.fulfill(identity.userId, identity.activeTenantId, UUID.parse(id), {
        rectificationDetail: input.rectificationDetail,
      }),
    );
  }

  @Post(":id/legal-hold")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.dsr")
  async setLegalHold(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = legalHoldSchema.parse(body);
    return envelope(
      await this.dsr.setLegalHold(
        identity.userId,
        identity.activeTenantId,
        UUID.parse(id),
        input.reason,
      ),
    );
  }

  @Post(":id/legal-hold/clear")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.dsr")
  async clearLegalHold(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = legalHoldSchema.parse(body);
    return envelope(
      await this.dsr.clearLegalHold(
        identity.userId,
        identity.activeTenantId,
        UUID.parse(id),
        input.reason,
      ),
    );
  }
}
