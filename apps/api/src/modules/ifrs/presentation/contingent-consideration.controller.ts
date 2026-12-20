/**
 * PHASE-067 (W-305 — T-04, CR-43, L2-06/IFRS 3) — THE CONTINGENT-
 * CONSIDERATION ROUTES (the ecl.controller console-plane precedent — the
 * family's own path, never a literal route under the combinations
 * controller's :id plane):
 *
 * - GET  /api/v1/ifrs/contingent-consideration — **THE REGISTER BOARD**
 *   (every contingent consideration on the tenant's own combinations:
 *   the initial recognition at the acquisition-date fair value with
 *   its cited evidence [D-05] + the IFRS 3.32 instrument class +
 *   the carrying fold + the runs count + the REQUIRES_VERIFICATION
 *   posture — the PPA worksheet's own pattern)
 * - GET  /api/v1/ifrs/contingent-consideration/:combinationId — **THE
 *   INSTRUMENT READ** (the single row + the remeasurement runs ledger
 *   over the engine's OWN journals)
 * - POST /api/v1/ifrs/contingent-consideration/:combinationId/remeasure
 *   — **THE REMEASUREMENT ACT** (the liability-class instrument
 *   remeasured to its new fair value with the movement through P&L via
 *   the STANDING engine — ONE journal per run, the source key
 *   contingent_consideration:{id}:remeasure_{seq}; **THE IFRS 3.32
 *   LAW**: an equity-classified instrument NEVER remeasures — the typed
 *   ContingentConsiderationEquityClassError with ZERO residue; the D-05
 *   evidence law at the remeasurement plane; the no-op refusal)
 *
 * THE GATES: every route rides the 0265-seeded family flag ifrs.ownership
 * (the ownership family's closed-catalog flag — ENTERPRISE, consumed
 * never re-registered) + the 0265-seeded key ifrs.combinations.manage
 * (matrix §3.43: OWNER + ACCOUNTANT — the D-12 tenant-plane
 * accountant-work law; the SoD approval floor already separated the
 * author from the approver at the W-303 approval act, and the
 * remeasurement adjusts a POSTED combination's leg — the accountant's
 * own periodic act, never a new authoring plane). Foreign/unknown ids
 * are 404-shaped (A7 — RLS makes them indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,917 → 1,920 (+3 — this wave's family, the dated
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
import { ContingentConsiderationService } from "../application/contingent-consideration-service";
import {
  IFRS_COMBINATIONS_MANAGE_KEY,
  IFRS_OWNERSHIP_FEATURE_FLAG,
} from "./combination.controller";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
/** The canonical money shape's loose wire form (the service floor holds
 * the real nonnegative ≤4dp validation — never a guessed default). */
const AMOUNT = z.string().min(1).max(24);
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");

/** The remeasurement act's own wire shape (the loose form — the service
 * floor holds the real validation incl. **THE D-05 EVIDENCE LAW**). */
const remeasureContingentSchema = z.object({
  measurementDate: ISO_DATE,
  newFairValue: AMOUNT,
  /** THE D-05 LAW: the new fair value's citation is required. */
  evidence: z.string().min(1).max(2_000),
});

@Controller("api/v1/ifrs/contingent-consideration")
export class ContingentConsiderationController {
  constructor(
    @Inject(ContingentConsiderationService)
    private readonly contingent: ContingentConsiderationService,
  ) {}

  /** THE REGISTER BOARD — every contingent consideration on the
   * tenant's own combinations (the initial recognition at the
   * acquisition-date fair value + the IFRS 3.32 class + the carrying
   * fold + the runs count + the REQUIRES_VERIFICATION posture). */
  @Get()
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_COMBINATIONS_MANAGE_KEY)
  async board() {
    return envelope(await this.contingent.listContingentConsiderations());
  }

  /** THE INSTRUMENT READ — the 0260 contingent fields + the carrying
   * fold + the runs ledger (A7: unknown and foreign ids render
   * identically under RLS; a combination without a contingent
   * consideration is the honest absent-instrument refusal). */
  @Get(":combinationId")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_COMBINATIONS_MANAGE_KEY)
  async instrument(@Param("combinationId") combinationId: unknown) {
    return envelope(
      await this.contingent.contingentConsideration(UUID.parse(combinationId)),
    );
  }

  /** **THE REMEASUREMENT ACT** — the liability-class instrument
   * remeasured to its new fair value with the movement through P&L via
   * the STANDING engine (ONE journal per run); **THE IFRS 3.32 LAW** —
   * an equity-classified instrument NEVER remeasures (the typed refusal
   * with ZERO residue); the D-05 evidence law + the no-op refusal at
   * the service floor. On ifrs.combinations.manage (the D-12
   * tenant-plane accountant-work law — the act adjusts a POSTED
   * combination's leg). */
  @Post(":combinationId/remeasure")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_COMBINATIONS_MANAGE_KEY)
  async remeasure(
    @Req() request: Request,
    @Param("combinationId") combinationId: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    const input = remeasureContingentSchema.parse(body);
    return envelope(
      await this.contingent.remeasure(UUID.parse(combinationId), input, identity.userId),
    );
  }
}
