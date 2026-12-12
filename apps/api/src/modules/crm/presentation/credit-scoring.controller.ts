import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { CreditScoringService } from "../application/credit-scoring-service";

/**
 * Credit-scoring routes (PHASE-060 W-187 — T-14; matrix §3.36 — the
 * 0206-seeded `partners.credit_scoring` key): the score register (the
 * latest score per partner + the 039 credit-risk profile), the append-only
 * per-partner history, the compute act (the factor fold → the derivation →
 * the trigger laws), and the bounded sweep. Every route is
 * permission-guarded, feature-gated on `crm.depth` (the sales & CRM depth
 * family's own flag), Idempotency-Key'd by the global POST guard, and
 * returns the success envelope. Foreign or unknown ids are 404-shaped
 * (A7 — no existence disclosure).
 *
 * THE PATH SETTLEMENT (the W-185 forecast precedent, verbatim): the
 * credit-scoring plane lives in the CRM module (the review tasks ride the
 * SAME module's TaskService substrate — never a cross-module task write;
 * crm already imports sales so DunningService.recordReview — the 039
 * class-flip path — is in-module-injectable, the graph stays acyclic)
 * while its routes ride the SALES family prefix on the
 * `partners.credit_scoring` key — the surface belongs to the credit
 * office beside the dunning console, the engine to the relationship
 * register.
 */

function requireIdentity(request: Request): SessionContext {
  const identity = identityOf(request);
  if (identity === undefined) {
    throw new UnauthenticatedError();
  }
  return identity;
}

const LIMIT = z.coerce.number().int().min(1).max(500);
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const NOTE = z.string().min(1).max(2000).nullable().optional();

const computeSchema = z.object({
  asOf: DATE.optional(),
  note: NOTE,
});

const sweepSchema = z
  .object({
    asOf: DATE.optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
  })
  .optional();

@Controller("api/v1/sales")
export class CreditScoringController {
  constructor(@Inject(CreditScoringService) private readonly scoring: CreditScoringService) {}

  /** The score register: the LATEST score row per scored partner joined
   * with the 039 credit-risk profile — the /partners/credit console's
   * primary read. */
  @Get("credit-scores")
  @RequirePermissions("partners.credit_scoring")
  @RequireFeature("crm.depth")
  async register(@Query("limit") limit?: string) {
    return envelope(await this.scoring.register(LIMIT.parse(limit ?? 200)));
  }

  /** The bounded sweep act (the nightly job's own pass, on demand — the
   * admin op). */
  @Post("credit-scores/sweep")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("partners.credit_scoring")
  @RequireFeature("crm.depth")
  async sweep(@Req() request: Request, @Body() body?: unknown) {
    const identity = requireIdentity(request);
    const input = sweepSchema.parse(body ?? {});
    return envelope(await this.scoring.sweep({ ...input, actorId: identity.userId }));
  }

  /** The append-only per-partner history — the score register's own
   * record (declared BEFORE the :partnerId compute route so the static
   * segment never rides the :id pipe — the nest route-order law). */
  @Get("credit-scores/:partnerId/history")
  @RequirePermissions("partners.credit_scoring")
  @RequireFeature("crm.depth")
  async history(
    @Param("partnerId", ParseUUIDPipe) partnerId: string,
    @Query("limit") limit?: string,
  ) {
    return envelope(await this.scoring.history(partnerId, LIMIT.parse(limit ?? 50)));
  }

  /** The compute act: the factor fold → the derivation → the append-only
   * score row → the trigger laws (the review task through the crm_tasks
   * substrate; the class flip through the 039 review path). */
  @Post("credit-scores/:partnerId/compute")
  @HttpCode(HttpStatus.OK)
  @RequirePermissions("partners.credit_scoring")
  @RequireFeature("crm.depth")
  async compute(
    @Req() request: Request,
    @Param("partnerId", ParseUUIDPipe) partnerId: string,
    @Body() body?: unknown,
  ) {
    const identity = requireIdentity(request);
    const input = computeSchema.parse(body ?? {});
    return envelope(
      await this.scoring.compute({
        partnerId,
        asOf: input.asOf,
        actorId: identity.userId,
        note: input.note ?? null,
      }),
    );
  }
}
