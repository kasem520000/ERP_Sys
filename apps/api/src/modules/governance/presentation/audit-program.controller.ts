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
import { AuditProgramService } from "../application/audit-program-service";

/**
 * PHASE-058 (W-143 — T-11, CR-28/G-05, dated 2026-12-09): the internal
 * audit register's session-plane routes — the governance board's own
 * family (`/governance/audit`, the W-147 web plane's backend):
 *
 * - GET   /api/v1/governance/audit — the register read (kind + parent
 *   filters: the programs, their engagements, the engagements' findings);
 * - GET   /api/v1/governance/audit/:id — the record read;
 * - POST  /api/v1/governance/audit — the kind-discriminated create (the
 *   depth-ladder seam: PROGRAM → ENGAGEMENT → FINDING);
 * - PATCH /api/v1/governance/audit/:id — the mutable fields' own PATCH;
 * - POST  /api/v1/governance/audit/:id/status — the ladders (the program
 *   ladder PLANNED → ACTIVE → COMPLETED | CANCELLED; the finding ladder
 *   OPEN → IN_PROGRESS → CLOSED — CLOSED stamps closed_at).
 *
 * Every route is permission-guarded (`governance.audit` — the
 * 0187-seeded key, matrix §3.34) and feature-gated (`governance.suite`).
 */

const createSchema = z
  .object({
    kind: z.enum(["PROGRAM", "ENGAGEMENT", "FINDING"]),
    parentId: z.string().uuid().nullable().optional(),
    title: z.string().min(1).max(300),
    titleAr: z.string().max(300).nullable().optional(),
    description: z.string().max(4_000).nullable().optional(),
    periodStart: z.string().date().nullable().optional(),
    periodEnd: z.string().date().nullable().optional(),
    severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).nullable().optional(),
    capaRef: z.string().max(120).nullable().optional(),
    targetDate: z.string().date().nullable().optional(),
    ownerId: z.string().uuid().nullable().optional(),
  })
  .refine((value) => value.periodStart === undefined || value.periodEnd !== undefined, {
    message: "the program period is an ordered pair (periodStart requires periodEnd)",
    path: ["periodEnd"],
  });

const patchSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  titleAr: z.string().max(300).nullable().optional(),
  description: z.string().max(4_000).nullable().optional(),
  severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional(),
  capaRef: z.string().max(120).nullable().optional(),
  targetDate: z.string().date().nullable().optional(),
  ownerId: z.string().uuid().nullable().optional(),
});

const statusSchema = z.object({
  status: z.enum([
    "PLANNED",
    "ACTIVE",
    "COMPLETED",
    "CANCELLED",
    "OPEN",
    "IN_PROGRESS",
    "CLOSED",
  ]),
});

const kindQuery = z.enum(["PROGRAM", "ENGAGEMENT", "FINDING"]).optional();
const UUID = z.string().uuid();

/** The active-tenant-narrowed session (the module's own pattern). */
function sessionOf(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

@Controller("api/v1/governance/audit")
export class AuditProgramController {
  constructor(@Inject(AuditProgramService) private readonly auditProgram: AuditProgramService) {}

  @Get()
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.audit")
  async list(
    @Req() request: Request,
    @Query("kind") kind?: string,
    @Query("parentId") parentId?: string,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(
      await this.auditProgram.list(identity.activeTenantId, {
        kind: kindQuery.parse(kind),
        parentId: parentId === undefined ? undefined : UUID.parse(parentId),
      }),
    );
  }

  @Get(":id")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.audit")
  async get(@Req() request: Request, @Param("id") id: string): Promise<unknown> {
    const identity = sessionOf(request);
    return envelope(await this.auditProgram.get(identity.activeTenantId, UUID.parse(id)));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.audit")
  async create(@Req() request: Request, @Body() body: unknown): Promise<unknown> {
    const identity = sessionOf(request);
    const input = createSchema.parse(body);
    const row = await this.auditProgram.create(identity.userId, identity.activeTenantId, {
      kind: input.kind,
      parentId: input.parentId ?? null,
      title: input.title,
      titleAr: input.titleAr ?? null,
      description: input.description ?? null,
      periodStart: input.periodStart ?? null,
      periodEnd: input.periodEnd ?? null,
      severity: input.severity ?? null,
      capaRef: input.capaRef ?? null,
      targetDate: input.targetDate ?? null,
      ownerId: input.ownerId ?? null,
    });
    return envelope(row);
  }

  @Patch(":id")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.audit")
  async update(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = patchSchema.parse(body);
    return envelope(
      await this.auditProgram.update(identity.userId, identity.activeTenantId, UUID.parse(id), {
        title: input.title,
        titleAr: input.titleAr,
        description: input.description,
        severity: input.severity,
        capaRef: input.capaRef,
        targetDate: input.targetDate,
        ownerId: input.ownerId,
      }),
    );
  }

  @Post(":id/status")
  @RequireFeature("governance.suite")
  @RequirePermissions("governance.audit")
  async transition(
    @Req() request: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<unknown> {
    const identity = sessionOf(request);
    const input = statusSchema.parse(body);
    return envelope(
      await this.auditProgram.transition(
        identity.userId,
        identity.activeTenantId,
        UUID.parse(id),
        input.status,
      ),
    );
  }
}
