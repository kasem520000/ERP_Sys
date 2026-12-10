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
import { StatusService } from "../application/status-service";

/**
 * PHASE-059 (W-162 — T-10, CR-29/PL-19, D-10, dated 2026-12-10): THE
 * STATUS OPS CONSOLE — the platform-OPERATOR surface over the 0193
 * trust registers: the components board (the uptime components + the
 * SLA publication rows) and the incidents feed's MANUAL ENTRY + the
 * lifecycle ladder (the acceptance #5's own act arm: «the incident
 * feed accepts manual entry» — the 055 event/webhook feed joins when
 * the event plane carries incident automation, the §3 soft edge
 * disclosed; this console is the standing honest source either way).
 *
 * Every route on the 0195-seeded `platform.status` key (matrix §3.35;
 * the 0060 law: platform_admin ONLY — a tenant user is 403 on every
 * route here, by design). ROUTE_PERMISSIONS 1,582 → 1,589 (the
 * keys-seed-first discipline; zero new keys this wave). Reads carry no
 * audit row (the SLO precedent); every ACT does (the platform ledger
 * — `platform.status.*`, the jobs-console law verbatim).
 *
 * THE FEATURE GATE (the W-159 precedent's documented divergence): the
 * API plane is permission-gated (FeatureEntitlementsGuard returns
 * true early on @PlatformScope routes); the ENTITLEMENT key bites at
 * the WEB plane — the NAV_ITEMS row carries BOTH gates (featureKey
 * platform.ops_console + permission platform.status).
 */

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const componentParamSchema = z.object({ id: z.string().uuid() });

const incidentParamSchema = z.object({ id: z.string().uuid() });

const createComponentSchema = z.object({
  key: z.string().min(2).max(40),
  name: z.string().min(1).max(80),
  nameAr: z.string().min(1).max(80),
  description: z.string().max(500).nullish(),
  descriptionAr: z.string().max(500).nullish(),
  status: z.enum(["OPERATIONAL", "DEGRADED", "PARTIAL_OUTAGE", "OUTAGE", "MAINTENANCE"]),
  slaTargetPct: z
    .union([z.string().regex(/^\d+(\.\d{1,2})?$/), z.number().finite().positive().max(100)])
    .nullish(),
  showPublicly: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(10000).default(0),
});

const updateComponentSchema = z
  .object({
    name: z.string().min(1).max(80).optional(),
    nameAr: z.string().min(1).max(80).optional(),
    description: z.string().max(500).nullish(),
    descriptionAr: z.string().max(500).nullish(),
    status: z.enum(["OPERATIONAL", "DEGRADED", "PARTIAL_OUTAGE", "OUTAGE", "MAINTENANCE"]).optional(),
    slaTargetPct: z
      .union([z.string().regex(/^\d+(\.\d{1,2})?$/), z.number().finite().positive().max(100)])
      .nullish(),
    uptime90d: z
      .union([z.string().regex(/^\d+(\.\d{1,2})?$/), z.number().finite().min(0).max(100)])
      .nullish(),
    showPublicly: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(10000).optional(),
  })
  .refine((patch) => Object.keys(patch).length > 0, { message: "empty component patch" });

const createIncidentSchema = z.object({
  componentId: z.string().uuid(),
  severity: z.enum(["MINOR", "MAJOR", "CRITICAL"]),
  title: z.string().min(3).max(200),
  titleAr: z.string().max(200).nullish(),
  impact: z.string().max(2000).nullish(),
  impactAr: z.string().max(2000).nullish(),
  showPublicly: z.boolean().default(true),
  startedAt: z.string().datetime().optional(),
});

const transitionIncidentSchema = z.object({
  status: z.enum(["INVESTIGATING", "IDENTIFIED", "MONITORING", "RESOLVED"]),
  note: z.string().max(2000).optional(),
});

const appendUpdateSchema = z.object({
  body: z.string().min(1).max(2000),
});

@Controller("api/v1/platform")
@PlatformScope()
export class PlatformStatusController {
  constructor(@Inject(StatusService) private readonly status: StatusService) {}

  // -- The reads (no audit row — the SLO precedent) -----------------------

  /** The components board: the full axis set + the active-incident count. */
  @Get("status/components")
  @RequirePermissions("platform.status")
  async components(): Promise<{ data: unknown; meta: { requestId: string } }> {
    return envelope(await this.status.listComponents());
  }

  /** The incidents board: every incident (the dark ones too — the operator's plane). */
  @Get("status/incidents")
  @RequirePermissions("platform.status")
  async incidents(): Promise<{ data: unknown; meta: { requestId: string } }> {
    return envelope(await this.status.listIncidents());
  }

  // -- The acts (every act audited on the platform ledger) ----------------

  /** THE COMPONENT CREATE ACT — the register's own shape, the typed refusals first. */
  @Post("status/components")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("platform.status")
  async createComponent(
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const input = createComponentSchema.parse(body);
    return envelope(
      await this.status.createComponent(identity.userId, {
        key: input.key,
        name: input.name,
        nameAr: input.nameAr,
        description: input.description ?? null,
        descriptionAr: input.descriptionAr ?? null,
        status: input.status,
        slaTargetPct: input.slaTargetPct === null || input.slaTargetPct === undefined ? null : String(input.slaTargetPct),
        showPublicly: input.showPublicly,
        sortOrder: input.sortOrder,
      }),
    );
  }

  /** THE COMPONENT UPDATE ACT — the status/SLA/visibility axes (the publication lever). */
  @Patch("status/components/:id")
  @RequirePermissions("platform.status")
  async updateComponent(
    @Req() request: Request,
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const { id } = componentParamSchema.parse(params);
    const patch = updateComponentSchema.parse(body);
    return envelope(
      await this.status.updateComponent(identity.userId, id, {
        name: patch.name,
        nameAr: patch.nameAr,
        description: patch.description ?? null,
        descriptionAr: patch.descriptionAr ?? null,
        status: patch.status,
        slaTargetPct:
          patch.slaTargetPct === null || patch.slaTargetPct === undefined
            ? undefined
            : String(patch.slaTargetPct),
        uptime90d:
          patch.uptime90d === null || patch.uptime90d === undefined ? undefined : String(patch.uptime90d),
        showPublicly: patch.showPublicly,
        sortOrder: patch.sortOrder,
      }),
    );
  }

  /** THE INCIDENT CREATE ACT (D-10's «manual entry») — the ladder's first rung. */
  @Post("status/incidents")
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions("platform.status")
  async createIncident(
    @Req() request: Request,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const input = createIncidentSchema.parse(body);
    return envelope(
      await this.status.createIncident(identity.userId, {
        componentId: input.componentId,
        severity: input.severity,
        title: input.title,
        titleAr: input.titleAr ?? null,
        impact: input.impact ?? null,
        impactAr: input.impactAr ?? null,
        showPublicly: input.showPublicly,
        startedAt: input.startedAt,
      }),
    );
  }

  /** THE TRANSITION ACT — the forward-only ladder, RESOLVED terminal. */
  @Patch("status/incidents/:id")
  @RequirePermissions("platform.status")
  async transitionIncident(
    @Req() request: Request,
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const { id } = incidentParamSchema.parse(params);
    const input = transitionIncidentSchema.parse(body);
    return envelope(await this.status.transitionIncident(identity.userId, id, input.status, input.note));
  }

  /** THE APPEND ACT — one more timeline entry (append-with-stamp only). */
  @Post("status/incidents/:id/updates")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("platform.status")
  async appendUpdate(
    @Req() request: Request,
    @Param() params: unknown,
    @Body() body: unknown,
  ): Promise<{ data: unknown; meta: { requestId: string } }> {
    const identity = requireIdentity(request);
    const { id } = incidentParamSchema.parse(params);
    const input = appendUpdateSchema.parse(body);
    return envelope(await this.status.appendIncidentUpdate(identity.userId, id, input.body));
  }
}
