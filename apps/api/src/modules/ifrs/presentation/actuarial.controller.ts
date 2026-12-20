/**
 * PHASE-067 (W-308 — T-07, CR-43, L2-09/IAS 19) — THE ACTUARIAL-ASSUMPTIONS
 * ROUTES (the db-plans.controller register + ladder precedent — the
 * family's own plane, never a literal route under the DB-plans controller):
 *
 * - POST /api/v1/ifrs/actuarial/plans/:planId/assumptions — **THE
 *   AUTHORING ACT** (the discount rate · the salary growth · the
 *   mortality-table citation · the turnover — every rate SOURCED, D-05;
 *   lands DRAFT)
 * - GET  /api/v1/ifrs/actuarial/plans/:planId/assumptions — **THE
 *   VERSION-WALK BOARD** (the plan's assumption history, time-ordered —
 *   the superseded versions stay visible with their RETIRED terminals,
 *   never deleted)
 * - GET  /api/v1/ifrs/actuarial/plans/:planId/assumptions/active — the
 *   plan's ACTIVE version read (null — the honest not-yet state)
 * - POST /api/v1/ifrs/actuarial/assumptions/:id/activate — **THE ONE-ACTIVE
 *   SUPERSEDE ACT** (the currently-ACTIVE version RETIRES as an UPDATE,
 *   never a delete; the DRAFT activates on the same ambient transaction —
 *   ONE active version per plan, the 0262 §2 partial unique index the
 *   law's own final belt; a superseding version carries a strictly later
 *   effective_from)
 * - POST /api/v1/ifrs/actuarial/assumptions/:id/retire — the RETIRED
 *   terminal (an UPDATE, never a delete; the plan left honestly
 *   assumption-less refuses its valuation runs typed — never a guessed
 *   rate)
 * - GET  /api/v1/ifrs/actuarial/plans/:planId/runs — **THE APPEND-ONLY
 *   RUN-HISTORY BOARD** (D-03 — a run row is a fact, re-runs are NEW
 *   rows; every row with its frozen assumptions snapshot + its persisted
 *   ±sensitivity disclosure; the board NEVER writes)
 * - GET  /api/v1/ifrs/actuarial/runs/:runId — the single run read (the
 *   persisted ±sensitivity disclosure's own source)
 *
 * The ±sensitivity WRITE itself rides the W-307 valuation run act's own
 * route (POST /api/v1/ifrs/db-plans/plans/:id/runs — its input gains the
 * optional actuary's ±shift block, every shift carrying the measured
 * closing DBO under the shifted assumption; the disclosure is computed via
 * the W-307 computation surface and persisted with the run row at the
 * fact's own birth — the append-only ledger is INSERT + SELECT only).
 *
 * THE GATES: every route rides the 0265-seeded family flag ifrs.ownership
 * (the ownership family's closed-catalog flag — ENTERPRISE, consumed
 * never re-registered) + the 0265-seeded key ifrs.actuarial.manage (matrix
 * §3.43: OWNER + ACCOUNTANT — the D-12 tenant-plane accountant-work law;
 * the matrix binds the versioned register + the append-only run history +
 * the ±sensitivity disclosure to this key). Foreign/unknown ids are
 * 404-shaped (A7 — RLS makes them indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,942 → 1,949 (+7 — this wave's family, the dated note
 * at the rows; the standing pin sites re-anchored in the SAME increment).
 */
import {
  Body,
  Controller,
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
import { envelope } from "../../../infra/http/envelope";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { UnauthenticatedError } from "../../identity/api/identity";
import { IFRS_OWNERSHIP_FEATURE_FLAG } from "./combination.controller";
import { ActuarialService } from "../application/actuarial-service";

/** The 0265-seeded family key (matrix §3.43; CONSUMED never re-registered —
 * the drift 503 stays). */
export const IFRS_ACTUARIAL_MANAGE_KEY = "ifrs.actuarial.manage";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");
/** The canonical rate shape's loose wire form (the service floor holds the
 * real validation — the 0262 §2 numeric(9,6) band). */
const RATE = z.string().min(1).max(24);

/** The authoring act's wire shape (the loose form — the service floor
 * holds the real validation incl. **THE D-05 SOURCED-RATE LAW**: every
 * rate carries its cited source). */
const createAssumptionSchema = z.object({
  code: z.string().min(1).max(40),
  effectiveFrom: ISO_DATE,
  discountRate: RATE,
  salaryGrowthRate: RATE,
  mortalityTable: z.string().min(1).max(160),
  turnoverRate: RATE,
  sourceEvidence: z.string().min(1).max(2_000),
});

@Controller("api/v1/ifrs/actuarial")
export class ActuarialController {
  constructor(
    @Inject(ActuarialService) private readonly actuarial: ActuarialService,
  ) {}

  /** **THE AUTHORING ACT** — the versioned sourced register: the discount
   * rate · the salary growth · the mortality-table citation · the
   * turnover, every rate SOURCED (D-05); lands DRAFT (the one-active law
   * is reached only through the superseding act). */
  @Post("plans/:planId/assumptions")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_ACTUARIAL_MANAGE_KEY)
  async createAssumptionVersion(
    @Req() request: Request,
    @Param("planId") planId: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.actuarial.createAssumptionVersion(
        UUID.parse(planId),
        createAssumptionSchema.parse(body),
        identity.userId,
      ),
    );
  }

  /** **THE VERSION-WALK BOARD** — the plan's assumption history,
   * time-ordered (the superseded versions stay visible, never deleted). */
  @Get("plans/:planId/assumptions")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_ACTUARIAL_MANAGE_KEY)
  async assumptionBoard(@Param("planId") planId: unknown) {
    return envelope(await this.actuarial.assumptionBoard(UUID.parse(planId)));
  }

  /** The plan's ACTIVE version read (null — the honest not-yet state). */
  @Get("plans/:planId/assumptions/active")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_ACTUARIAL_MANAGE_KEY)
  async activeAssumption(@Param("planId") planId: unknown) {
    return envelope(await this.actuarial.activeAssumption(UUID.parse(planId)));
  }

  /** **THE ONE-ACTIVE SUPERSEDE ACT** — the currently-ACTIVE version
   * RETIRES (an UPDATE, never a delete) and this DRAFT activates; a
   * superseding version carries a strictly later effective_from. */
  @Post("assumptions/:id/activate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_ACTUARIAL_MANAGE_KEY)
  async activateAssumptionVersion(
    @Req() request: Request,
    @Param("id") assumptionId: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.actuarial.activateAssumptionVersion(UUID.parse(assumptionId), identity.userId),
    );
  }

  /** The guarded RETIRED terminal (an UPDATE, never a delete). */
  @Post("assumptions/:id/retire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_ACTUARIAL_MANAGE_KEY)
  async retireAssumptionVersion(
    @Req() request: Request,
    @Param("id") assumptionId: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.actuarial.retireAssumptionVersion(UUID.parse(assumptionId), identity.userId),
    );
  }

  /** **THE APPEND-ONLY RUN-HISTORY BOARD** (D-03 — a run row is a fact,
   * re-runs are NEW rows; the board NEVER writes: the frozen snapshot +
   * the persisted ±sensitivity disclosure on every row). */
  @Get("plans/:planId/runs")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_ACTUARIAL_MANAGE_KEY)
  async runBoard(@Param("planId") planId: unknown) {
    return envelope(await this.actuarial.runBoard(UUID.parse(planId)));
  }

  /** The single run read (the persisted ±sensitivity disclosure's own
   * source; A7: unknown and foreign render identically under RLS). */
  @Get("runs/:runId")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_ACTUARIAL_MANAGE_KEY)
  async run(@Param("runId") runId: unknown) {
    return envelope(await this.actuarial.run(UUID.parse(runId)));
  }
}
