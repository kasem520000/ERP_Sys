/**
 * PHASE-057 (W-125 — T-10, CR-27): the comparison surface's session-plane
 * routes:
 *
 * - POST   /api/v1/analytics/comparisons/run — THE SIDE-BY-SIDE RE-RUN:
 *   the same saved report run twice (the baseline + the alternate
 *   parameter sets — two periods, two same-tenant companies/branches, or
 *   a named WHAT-IF scenario) with the variance table (absolute +
 *   percentage, PP-25 — decimal-safe, the honest nulls);
 * - GET    /api/v1/analytics/comparisons/:definitionId/annotations — the
 *   pinned annotations read (PP-23);
 * - POST   /api/v1/analytics/comparisons/:definitionId/annotations — pin
 *   a note to a comparison side's row (the append rides the definition's
 *   own annotations register — the version bump + the tenant scoping);
 * - DELETE /api/v1/analytics/comparisons/:definitionId/annotations/:annotationId
 *   — remove a pinned annotation.
 *
 * Every route is permission-guarded (analytics.report_builder — the
 * 0179-seeded key; the comparison surface is the builder's own family)
 * and feature-gated (analytics.self_service).
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import {
  ComparisonService,
  pinAnnotationSchema,
  runComparisonSchema,
} from "../application/comparison-service";

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const UUID = z.string().uuid();

@Controller("/api/v1/analytics/comparisons")
export class ComparisonController {
  constructor(
    @Inject(ComparisonService) private readonly comparisons: ComparisonService,
  ) {}

  @Post("run")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.report_builder")
  async run(@Req() request: Request, @Body() body: unknown) {
    const identity = requireIdentity(request);
    const input = runComparisonSchema.parse(body);
    return envelope(
      await this.comparisons.compareSides({
        definitionId: UUID.parse(input.definitionId),
        baseline: input.baseline,
        alternate: input.alternate,
        requestedBy: identity.userId,
      }),
    );
  }

  @Get(":definitionId/annotations")
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.report_builder")
  async list(@Param("definitionId") definitionId: string) {
    return envelope({
      annotations: await this.comparisons.listAnnotations(UUID.parse(definitionId)),
    });
  }

  @Post(":definitionId/annotations")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.report_builder")
  async pin(
    @Req() request: Request,
    @Param("definitionId") definitionId: string,
    @Body() body: unknown,
  ) {
    const identity = requireIdentity(request);
    const input = pinAnnotationSchema.parse(body);
    return envelope(
      await this.comparisons.pinAnnotation({
        definitionId: UUID.parse(definitionId),
        side: input.side,
        rowKey: input.rowKey,
        note: input.note,
        actorId: identity.userId,
      }),
    );
  }

  @Delete(":definitionId/annotations/:annotationId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireFeature("analytics.self_service")
  @RequirePermissions("analytics.report_builder")
  async remove(
    @Param("definitionId") definitionId: string,
    @Param("annotationId") annotationId: string,
  ) {
    await this.comparisons.removeAnnotation(
      UUID.parse(definitionId),
      UUID.parse(annotationId),
    );
  }
}
