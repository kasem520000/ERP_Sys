/**
 * PHASE-067 (W-307 — T-06, CR-43, L2-08/IAS 19) — THE DB-PLANS ROUTES
 * (the sbp.controller register + ladder precedent — the family's own
 * plane, never a literal route under the combinations controller):
 *
 * - POST /api/v1/ifrs/db-plans/plans — **THE PLAN AUTHORING ACT** (the
 *   benefit formula per plan — the register computes, it never advises;
 *   the presentation currency; lands DRAFT)
 * - GET  /api/v1/ifrs/db-plans/plans — **THE PLANS BOARD** (the register
 *   + the run counts — the closed-plan watch list)
 * - GET  /api/v1/ifrs/db-plans/plans/:id — the plan read
 * - POST /api/v1/ifrs/db-plans/plans/:id/activate — the guarded DRAFT →
 *   ACTIVE flip (the valuation runs compute only on the ACTIVE register)
 * - POST /api/v1/ifrs/db-plans/plans/:id/close — the ACTIVE → CLOSED
 *   terminal (the no-new-runs wind-down)
 * - POST /api/v1/ifrs/db-plans/plans/:id/retire — the RETIRED terminal
 *   (the full wind-down ladder — an ACTIVE plan closes first)
 * - POST /api/v1/ifrs/db-plans/plans/:id/runs — **THE VALUATION RUN ACT**
 *   (**THE NET-DB-LIABILITY COMPUTATION + THE G-87 SHAPE**: the service
 *   cost + the net interest → P&L [ONE journal per run, the single-use
 *   run_{seq} ladder — DR the service/interest expense legs / CR the DB
 *   liability]; the remeasurement → **THE EQUITY RESERVE, NEVER P&L**
 *   [the OCI-style reserve account — DR the reserve on the loss arm / CR
 *   it on the gain arm, the single-use remeasure_{seq} ladder]; the
 *   append-only run row with the frozen assumptions snapshot; the D-05
 *   evidence law — every run cites its actuarial valuation report;
 *   PHASE-067 [W-308 — T-07]: the OPTIONAL ±sensitivity block — the
 *   disclosure computed via the W-307 computation surface + persisted
 *   with the run row at the fact's own birth)
 * - GET  /api/v1/ifrs/db-plans/plans/:id/position — **THE POSITION VIEW**
 *   (the net-DB-liability fold over the engine's OWN journals + **THE
 *   READ-ONLY PAYROLL EOS RECONCILIATION** — D-16: the 029/046 feed,
 *   never a duplication)
 *
 * THE GATES: every route rides the 0265-seeded family flag ifrs.ownership
 * (the ownership family's closed-catalog flag — ENTERPRISE, consumed
 * never re-registered) + the 0265-seeded key ifrs.db-plans.manage (matrix
 * §3.43: OWNER + ACCOUNTANT — the D-12 tenant-plane accountant-work law;
 * the DB-plans family carries NO SoD approval floor — the valuation
 * discipline is the D-05 evidence law at the run plane, every run citing
 * its actuarial valuation report). Foreign/unknown ids are 404-shaped
 * (A7 — RLS makes them indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,934 → 1,942 (+8 — this wave's family, the dated
 * note at the rows; the standing pin sites re-anchored in the SAME
 * increment).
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
import { DbPlansService } from "../application/db-plans-service";

/** The 0265-seeded family key (matrix §3.43; CONSUMED never re-registered
 * — the drift 503 stays). */
export const IFRS_DB_PLANS_MANAGE_KEY = "ifrs.db-plans.manage";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
/** The canonical money shape's loose wire form (the service floor holds
 * the real validation — never a guessed default). */
const AMOUNT = z.string().min(1).max(24);
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");

/** The plan authoring act's wire shape (the loose form — the service
 * floor holds the real validation incl. the benefit-formula band + the
 * 3-letter presentation-currency shape). */
const createDbPlanSchema = z.object({
  code: z.string().min(1).max(40),
  name: z.string().min(1).max(160),
  nameAr: z.string().max(160).nullish(),
  description: z.string().min(1).max(2_000),
  benefitFormula: z.string().min(1).max(2_000),
  currencyCode: z.string().min(3).max(3),
});

/** The ±sensitivity arm's loose wire form (the W-308 pure fold holds the
 * real validation — the kind × direction vocabulary, the canonical shapes,
 * the symmetric ±pair law). */
const SENSITIVITY_ARM = z.object({
  kind: z.enum(["DISCOUNT_RATE", "SALARY_GROWTH", "MORTALITY", "TURNOVER"]),
  direction: z.enum(["UP", "DOWN"]),
  shiftedValue: z.string().min(1).max(160),
  measuredDbO: AMOUNT,
});

/** The valuation run act's wire shape (the loose form — the service
 * floor holds the real validation incl. **THE D-05 EVIDENCE LAW**: the
 * actuary's sourced service cost + measured closing DBO, every run
 * citing its valuation report). PHASE-067 (W-308 — T-07): the run act
 * gains the OPTIONAL ±sensitivity block (the actuary's shifted table —
 * every shift carrying the measured closing DBO under the shifted
 * assumption; the disclosure is computed via the W-307 computation
 * surface + persisted with the run row at the fact's own birth). */
const runDbPlanValuationSchema = z.object({
  code: z.string().min(1).max(40),
  asOf: ISO_DATE,
  serviceCost: AMOUNT,
  closingDbO: AMOUNT,
  /** THE D-05 LAW: the run's own valuation-report citation is required. */
  evidence: z.string().min(1).max(2_000),
  /** **THE ±SENSITIVITY DISCLOSURE (W-308's own plane)** — optional; the
   * actuary's cited ±shift basis + the D-05 sensitivity-table citation
   * carry the measured-DBO table. */
  sensitivity: z
    .object({
      basis: z.string().min(1).max(2_000),
      evidence: z.string().min(1).max(2_000),
      arms: z.array(SENSITIVITY_ARM).min(2).max(8),
    })
    .optional(),
});

@Controller("api/v1/ifrs/db-plans")
export class DbPlansController {
  constructor(
    @Inject(DbPlansService) private readonly dbPlans: DbPlansService,
  ) {}

  /** THE PLAN AUTHORING ACT — the benefit formula per plan (the register
   * computes, it never advises) + the presentation currency; lands
   * DRAFT. */
  @Post("plans")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_DB_PLANS_MANAGE_KEY)
  async createPlan(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.dbPlans.createPlan(createDbPlanSchema.parse(body), identity.userId));
  }

  /** THE PLANS BOARD — the register + the run counts. */
  @Get("plans")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_DB_PLANS_MANAGE_KEY)
  async listPlans() {
    return envelope(await this.dbPlans.listPlans());
  }

  /** The plan read (A7: unknown and foreign ids render identically under
   * RLS). */
  @Get("plans/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_DB_PLANS_MANAGE_KEY)
  async plan(@Param("id") planId: unknown) {
    return envelope(await this.dbPlans.plan(UUID.parse(planId)));
  }

  /** The guarded DRAFT → ACTIVE flip. */
  @Post("plans/:id/activate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_DB_PLANS_MANAGE_KEY)
  async activatePlan(@Req() request: Request, @Param("id") planId: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.dbPlans.activatePlan(UUID.parse(planId), identity.userId));
  }

  /** The guarded ACTIVE → CLOSED terminal (the no-new-runs wind-down). */
  @Post("plans/:id/close")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_DB_PLANS_MANAGE_KEY)
  async closePlan(@Req() request: Request, @Param("id") planId: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.dbPlans.closePlan(UUID.parse(planId), identity.userId));
  }

  /** The guarded RETIRED terminal (the full wind-down ladder — an ACTIVE
   * plan closes first). */
  @Post("plans/:id/retire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_DB_PLANS_MANAGE_KEY)
  async retirePlan(@Req() request: Request, @Param("id") planId: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.dbPlans.retirePlan(UUID.parse(planId), identity.userId));
  }

  /** **THE VALUATION RUN ACT** — the net-DB-liability computation (the
   * G-87 shape: the service cost + the net interest in P&L, the
   * remeasurement in the EQUITY RESERVE, never P&L) + the append-only
   * run row with the frozen assumptions snapshot. */
  @Post("plans/:id/runs")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_DB_PLANS_MANAGE_KEY)
  async runValuation(
    @Req() request: Request,
    @Param("id") planId: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.dbPlans.runValuation(
        UUID.parse(planId),
        runDbPlanValuationSchema.parse(body),
        identity.userId,
      ),
    );
  }

  /** **THE POSITION VIEW** — the net-DB-liability fold over the engine's
   * OWN journals + the read-only payroll EOS reconciliation (D-16 — the
   * feed, never a duplication). */
  @Get("plans/:id/position")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_DB_PLANS_MANAGE_KEY)
  async planPosition(@Param("id") planId: unknown) {
    return envelope(await this.dbPlans.planPosition(UUID.parse(planId)));
  }
}
