/**
 * PHASE-067 (W-306 — T-05, CR-43, L2-07/IFRS 2) — THE SBP ROUTES (the
 * grants.controller register + ladder precedent — the family's own
 * plane, never a literal route under the combinations controller):
 *
 * - POST /api/v1/ifrs/sbp/plans — **THE PLAN AUTHORING ACT** (the
 *   settlement class [EQUITY_SETTLED freezes the grant-date fair value,
 *   IFRS 2.13; CASH_SETTLED remeasures through the engine] + the
 *   vesting period + the conditions ladder; lands DRAFT)
 * - GET  /api/v1/ifrs/sbp/plans — **THE PLANS BOARD** (the register +
 *   the grant counts — the in-flight count gates the retire act)
 * - GET  /api/v1/ifrs/sbp/plans/:id — the plan read
 * - POST /api/v1/ifrs/sbp/plans/:id/activate — the guarded DRAFT →
 *   ACTIVE flip
 * - POST /api/v1/ifrs/sbp/plans/:id/retire — the RETIRED terminal (the
 *   in-flight floor — a plan never strands live grants)
 * - POST /api/v1/ifrs/sbp/grants — **THE GRANT ISSUANCE ACT** (**THE
 *   D-05 WORKSHEET LAW**: the grant-date fair value from sourced model
 *   inputs — every input carries its cited evidence; an un-evidenced
 *   input is the typed refusal, no fabricated prices ever post)
 * - GET  /api/v1/ifrs/sbp/grants — **THE GRANTS BOARD** (the register +
 *   the posted-slice progress fold over the engine's OWN journals)
 * - GET  /api/v1/ifrs/sbp/grants/:id/schedule — **THE SCHEDULE VIEW**
 *   (the D-06 contract's own rows + the posted/pending flags + the
 *   conditions tracking + the cash-settled liability fold)
 * - POST /api/v1/ifrs/sbp/grants/:id/recognize — **THE D-06
 *   MANUAL-FALLBACK VESTING LADDER STEP** (**THE G-86 LINE SHAPE**: DR
 *   SBP_EXPENSE / CR SBP_EQUITY_RESERVE [equity-settled] · CR
 *   SBP_LIABILITY [cash-settled]; one single-use recognize_{seq} key
 *   per row; the 068 engine will drive the SAME rows through the SAME
 *   seam — the same journals both paths)
 * - POST /api/v1/ifrs/sbp/grants/:id/conditions/met — **THE
 *   VESTING-CONDITION TRACKING ACT** (the append-only conditions_met
 *   ladder)
 * - POST /api/v1/ifrs/sbp/grants/:id/vest — **THE VESTING ACT** (the
 *   ACTIVE → VESTED terminal: the complete schedule + every condition
 *   met)
 * - POST /api/v1/ifrs/sbp/grants/:id/forfeit — **THE FORFEITURE ACT**
 *   (the reversal of the remaining schedule: the unvested posted
 *   slices reverse through the engine, the VESTED slices NEVER
 *   reverse — zero residue; the unposted rows close)
 * - POST /api/v1/ifrs/sbp/grants/:id/remeasure — **THE CASH-SETTLED
 *   REMEASUREMENT ACT** (the liability through P&L, the remeasure_{seq}
 *   ladder; **THE IFRS 2.13 LAW**: the equity-settled class NEVER
 *   remeasured after the grant date — the typed refusal with ZERO
 *   residue)
 * - POST /api/v1/ifrs/sbp/grants/:id/retire — the DRAFT-only close-out
 *
 * THE GATES: every route rides the 0265-seeded family flag ifrs.ownership
 * (the ownership family's closed-catalog flag — ENTERPRISE, consumed
 * never re-registered) + the 0265-seeded key ifrs.sbp.manage (matrix
 * §3.43: OWNER + ACCOUNTANT — the D-12 tenant-plane accountant-work
 * law; the SBP family carries NO SoD approval floor — the grant's
 * fair-value discipline is the D-05 evidence law at the issuance and
 * remeasurement planes, the PPA worksheet's own class). Foreign/unknown
 * ids are 404-shaped (A7 — RLS makes them indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,920 → 1,934 (+14 — this wave's family, the dated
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
import { SbpService } from "../application/sbp-service";

/** The 0265-seeded family key (matrix §3.43; CONSUMED never re-registered
 * — the drift 503 stays). */
export const IFRS_SBP_MANAGE_KEY = "ifrs.sbp.manage";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
/** The canonical money shapes' loose wire forms (the service floors hold
 * the real validation — never a guessed default). */
const UNITS = z.string().min(1).max(24);
const FAIR_VALUE = z.string().min(1).max(24);
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");

/** The plan authoring act's wire shape (the loose form — the service
 * floor holds the real validation incl. the conditions ladder). */
const createSbpPlanSchema = z.object({
  code: z.string().min(1).max(40),
  name: z.string().min(1).max(160),
  nameAr: z.string().max(160).nullish(),
  description: z.string().min(1).max(2_000),
  settlementType: z.string().min(1).max(30),
  vestingMonths: z.number().int(),
  vestingConditions: z
    .array(
      z.object({
        type: z.string().min(1).max(30),
        description: z.string().min(1).max(300),
      }),
    )
    .min(1),
});

/** The grant issuance act's wire shape (the loose form — the service
 * floor holds the real validation incl. **THE D-05 MODEL-INPUTS LAW**). */
const issueSbpGrantSchema = z.object({
  code: z.string().min(1).max(40),
  planId: UUID,
  employeeId: UUID,
  grantDate: ISO_DATE,
  units: UNITS,
  fairValuePerUnit: FAIR_VALUE,
  modelInputs: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        value: z.string().min(1).max(24),
        evidence: z.string().min(1).max(2_000),
      }),
    )
    .min(1),
  /** THE D-05 LAW: the grant's own source evidence is required. */
  evidence: z.string().min(1).max(2_000),
});

/** The manual ladder's step (the seq optional — the next pending row by
 * default; the explicit date optional — the row's own vesting date by
 * default). */
const recognizeSbpGrantSchema = z.object({
  seq: z.number().int().positive().optional(),
  date: ISO_DATE.optional(),
});

/** The vesting-condition tracking act. */
const meetSbpConditionSchema = z.object({
  condition: z.string().min(1).max(300),
  metAt: ISO_DATE.optional(),
});

/** The forfeiture / vesting / remeasurement acts. */
const forfeitSbpGrantSchema = z.object({ forfeitDate: ISO_DATE.optional() });
const vestSbpGrantSchema = z.object({ vestDate: ISO_DATE.optional() });
const remeasureSbpGrantSchema = z.object({
  measurementDate: ISO_DATE,
  newFairValue: UNITS,
  /** THE D-05 LAW: the new fair value's citation is required. */
  evidence: z.string().min(1).max(2_000),
});

@Controller("api/v1/ifrs/sbp")
export class SbpController {
  constructor(
    @Inject(SbpService) private readonly sbp: SbpService,
  ) {}

  // -- the plan register -----------------------------------------------------

  /** THE PLAN AUTHORING ACT — the settlement class + the vesting terms
   * + the conditions ladder; the row lands DRAFT. */
  @Post("plans")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_SBP_MANAGE_KEY)
  async createPlan(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.sbp.createPlan(createSbpPlanSchema.parse(body), identity.userId));
  }

  /** THE PLANS BOARD — the register + the grant counts. */
  @Get("plans")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_SBP_MANAGE_KEY)
  async listPlans() {
    return envelope(await this.sbp.listPlans());
  }

  /** The plan read (A7: unknown and foreign ids render identically under
   * RLS). */
  @Get("plans/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_SBP_MANAGE_KEY)
  async plan(@Param("id") planId: unknown) {
    return envelope(await this.sbp.plan(UUID.parse(planId)));
  }

  /** The guarded DRAFT → ACTIVE flip. */
  @Post("plans/:id/activate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_SBP_MANAGE_KEY)
  async activatePlan(@Req() request: Request, @Param("id") planId: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.sbp.activatePlan(UUID.parse(planId), identity.userId));
  }

  /** The RETIRED terminal (the in-flight floor). */
  @Post("plans/:id/retire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_SBP_MANAGE_KEY)
  async retirePlan(@Req() request: Request, @Param("id") planId: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.sbp.retirePlan(UUID.parse(planId), identity.userId));
  }

  // -- the grant register ----------------------------------------------------

  /** **THE GRANT ISSUANCE ACT** — the grant-date fair value from sourced
   * model inputs (the D-05 law: an un-evidenced input is the typed
   * refusal). */
  @Post("grants")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_SBP_MANAGE_KEY)
  async issueGrant(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.sbp.issueGrant(issueSbpGrantSchema.parse(body), identity.userId));
  }

  /** THE GRANTS BOARD — the register + the posted-slice progress fold. */
  @Get("grants")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_SBP_MANAGE_KEY)
  async listGrants() {
    return envelope(await this.sbp.listGrants());
  }

  /** **THE SCHEDULE VIEW** — the D-06 contract's own rows + the
   * posted/pending flags + the conditions tracking + the cash-settled
   * liability fold. */
  @Get("grants/:id/schedule")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_SBP_MANAGE_KEY)
  async grantSchedule(@Param("id") grantId: unknown) {
    return envelope(await this.sbp.grantSchedule(UUID.parse(grantId)));
  }

  /** **THE D-06 MANUAL-FALLBACK VESTING LADDER STEP** — one vesting slice
   * through the standing engine (THE G-86 LINE SHAPE; the single-use
   * recognize_{seq} key; the same journals the 068 engine will drive
   * through the same seam). */
  @Post("grants/:id/recognize")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_SBP_MANAGE_KEY)
  async recognizeGrant(
    @Req() request: Request,
    @Param("id") grantId: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.sbp.recognizeGrant(
        UUID.parse(grantId),
        recognizeSbpGrantSchema.parse(body),
        identity.userId,
      ),
    );
  }

  /** **THE VESTING-CONDITION TRACKING ACT** — the append-only
   * conditions_met ladder (the plan's own conditions only). */
  @Post("grants/:id/conditions/met")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_SBP_MANAGE_KEY)
  async meetGrantCondition(
    @Req() request: Request,
    @Param("id") grantId: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.sbp.meetGrantCondition(
        UUID.parse(grantId),
        meetSbpConditionSchema.parse(body),
        identity.userId,
      ),
    );
  }

  /** **THE VESTING ACT** — the ACTIVE → VESTED terminal (the complete
   * schedule + every condition met). */
  @Post("grants/:id/vest")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_SBP_MANAGE_KEY)
  async vestGrant(
    @Req() request: Request,
    @Param("id") grantId: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.sbp.vestGrant(UUID.parse(grantId), vestSbpGrantSchema.parse(body), identity.userId),
    );
  }

  /** **THE FORFEITURE ACT** — the reversal of the remaining schedule (the
   * unvested posted slices reverse through the engine; the VESTED
   * slices NEVER reverse — zero residue). */
  @Post("grants/:id/forfeit")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_SBP_MANAGE_KEY)
  async forfeitGrant(
    @Req() request: Request,
    @Param("id") grantId: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.sbp.forfeitGrant(
        UUID.parse(grantId),
        forfeitSbpGrantSchema.parse(body),
        identity.userId,
      ),
    );
  }

  /** **THE CASH-SETTLED REMEASUREMENT ACT** — the liability through P&L
   * (the remeasure_{seq} ladder); **THE IFRS 2.13 LAW** — the
   * equity-settled class NEVER remeasured (the typed refusal with ZERO
   * residue). */
  @Post("grants/:id/remeasure")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_SBP_MANAGE_KEY)
  async remeasureGrant(
    @Req() request: Request,
    @Param("id") grantId: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.sbp.remeasureGrant(
        UUID.parse(grantId),
        remeasureSbpGrantSchema.parse(body),
        identity.userId,
      ),
    );
  }

  /** The DRAFT-only close-out terminal (a never-recognized grant leaves
   * ZERO journals behind). */
  @Post("grants/:id/retire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_SBP_MANAGE_KEY)
  async retireGrant(@Req() request: Request, @Param("id") grantId: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.sbp.retireGrant(UUID.parse(grantId), identity.userId));
  }
}
