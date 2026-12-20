/**
 * PHASE-067 (W-309 — T-08, CR-43, L2-10/IAS 29) — THE HYPERINFLATION
 * ROUTES (the actuarial/db-plans controller register + run precedents —
 * the family's own plane):
 *
 * - POST /api/v1/ifrs/hyperinflation/indices — **THE AUTHORING ACT** (the
 *   per-economy price-index series: the observations map + the cited
 *   OFFICIAL designation [D-08 — IAS 29's own precondition] + the cited
 *   official-statistics source [D-05]; lands DRAFT)
 * - GET  /api/v1/ifrs/hyperinflation/indices — **THE INDEX BOARD** (the
 *   register's own listing — the superseded series stay visible with
 *   their RETIRED terminals, never deleted)
 * - GET  /api/v1/ifrs/hyperinflation/indices/:id — the single series read
 * - POST /api/v1/ifrs/hyperinflation/indices/:id/activate — **THE
 *   DESIGNATION ACT** (the one-active-per-currency supersede ladder: the
 *   currency's ACTIVE series RETIRES as an UPDATE, never a delete, and
 *   this DRAFT activates — the ACTIVE series IS the economy's verified
 *   designation, the restatement run's own precondition)
 * - POST /api/v1/ifrs/hyperinflation/indices/:id/retire — the RETIRED
 *   terminal (an UPDATE, never a delete; the economy left honestly
 *   un-designated refuses its restatement runs typed)
 * - POST /api/v1/ifrs/hyperinflation/entities/:entityId/runs — **THE
 *   BOUNDED RESTATEMENT RUN ACT** (the historical-cost monetary items
 *   restated by the index from transaction date to reporting date + the
 *   net-monetary gain/loss posted through the engine [the G-88 shape, one
 *   journal per run on the single-use release_{seq} ladder] + the
 *   append-only run row with its frozen series snapshot + persisted
 *   restated figures; **THE DESIGNATION GATE — D-08/BR-115**: a run on an
 *   entity whose functional-currency economy carries NO verified
 *   designation is the typed refusal with ZERO residue)
 * - GET  /api/v1/ifrs/hyperinflation/entities/:entityId/runs — **THE
 *   RUN-HISTORY BOARD** (D-03 — a run row is a fact, re-runs are NEW
 *   rows; the board NEVER writes)
 * - GET  /api/v1/ifrs/hyperinflation/runs/:runId — the single run read
 *
 * THE GATES: every route rides the 0265-seeded family flag ifrs.ownership
 * (the ownership family's closed-catalog flag — ENTERPRISE, consumed
 * never re-registered) + the 0265-seeded key ifrs.hyperinflation.manage
 * (matrix §3.43: OWNER + ACCOUNTANT — the D-12 tenant-plane
 * accountant-work law; the matrix binds the index series register + the
 * designation gate + the restatement run mode + the net-monetary
 * gain/loss posting to this key). Foreign/unknown ids are 404-shaped
 * (A7 — RLS makes them indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,949 → 1,957 (+8 — this wave's family, the dated note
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
import { HyperinflationService } from "../application/hyperinflation-service";

/** The 0265-seeded family key (matrix §3.43; CONSUMED never re-registered —
 * the drift 503 stays). */
export const IFRS_HYPERINFLATION_MANAGE_KEY = "ifrs.hyperinflation.manage";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();

/** The authoring act's wire shape (the loose form — the service floor
 * holds the real validation incl. **THE D-08 DESIGNATION LAW** [the cited
 * official designation of the hyperinflationary economy] + **THE D-05
 * SOURCE LAW** [the cited official-statistics source for every
 * observation] + the observations map's own band law). */
const createIndexSchema = z.object({
  code: z.string().min(1).max(40),
  name: z.string().min(1).max(160),
  nameAr: z.string().min(1).max(160).nullable().optional(),
  currencyCode: z.string().length(3),
  basis: z.string().min(1).max(160),
  observations: z.record(z.string(), z.string().min(1).max(24)),
  designationEvidence: z.string().min(1).max(2_000),
  sourceEvidence: z.string().min(1).max(2_000),
});

/** The restatement run act's wire shape (the loose form — the service
 * floor holds the real validation incl. **THE D-05 EVIDENCE LAW** + the
 * bounded-run law; the index series optional — absent, the run resolves
 * the base currency's own ACTIVE designated series). */
const runRestatementSchema = z.object({
  code: z.string().min(1).max(40),
  asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)"),
  evidence: z.string().min(1).max(2_000),
  indexId: z.string().uuid().optional(),
});

@Controller("api/v1/ifrs/hyperinflation")
export class HyperinflationController {
  constructor(
    @Inject(HyperinflationService) private readonly hyperinflation: HyperinflationService,
  ) {}

  /** **THE AUTHORING ACT** — the index series register: the observations
   * map + the cited official designation (D-08 — IAS 29's own
   * precondition) + the cited official-statistics source (D-05); lands
   * DRAFT (the designation itself is the activation act). */
  @Post("indices")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_HYPERINFLATION_MANAGE_KEY)
  async createIndexSeries(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.hyperinflation.createIndexSeries(
        createIndexSchema.parse(body),
        identity.userId,
      ),
    );
  }

  /** **THE INDEX BOARD** — the register's own listing (the superseded
   * series stay visible with their RETIRED terminals, never deleted). */
  @Get("indices")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_HYPERINFLATION_MANAGE_KEY)
  async indexBoard() {
    return envelope(await this.hyperinflation.indexBoard());
  }

  /** The single series read (A7: unknown and foreign render identically
   * under RLS). */
  @Get("indices/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_HYPERINFLATION_MANAGE_KEY)
  async indexSeries(@Param("id") indexId: unknown) {
    return envelope(await this.hyperinflation.indexSeries(UUID.parse(indexId)));
  }

  /** **THE DESIGNATION ACT** — the one-active-per-currency supersede
   * ladder: the currency's currently-ACTIVE series RETIRES as an UPDATE,
   * never a delete, and this DRAFT activates. */
  @Post("indices/:id/activate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_HYPERINFLATION_MANAGE_KEY)
  async activateIndexSeries(@Req() request: Request, @Param("id") indexId: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.hyperinflation.activateIndexSeries(UUID.parse(indexId), identity.userId),
    );
  }

  /** The guarded RETIRED terminal (an UPDATE, never a delete). */
  @Post("indices/:id/retire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_HYPERINFLATION_MANAGE_KEY)
  async retireIndexSeries(@Req() request: Request, @Param("id") indexId: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.hyperinflation.retireIndexSeries(UUID.parse(indexId), identity.userId),
    );
  }

  /** **THE BOUNDED RESTATEMENT RUN ACT** — the historical-cost monetary
   * items restated by the index (transaction date → reporting date) + the
   * net-monetary gain/loss posted through the engine (the G-88 shape) +
   * the append-only run row (the frozen series snapshot + the persisted
   * restated figures). **THE DESIGNATION GATE (D-08/BR-115)**: no
   * verified designation → the typed refusal with ZERO residue. */
  @Post("entities/:entityId/runs")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_HYPERINFLATION_MANAGE_KEY)
  async runRestatement(
    @Req() request: Request,
    @Param("entityId") entityId: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.hyperinflation.runRestatement(
        UUID.parse(entityId),
        runRestatementSchema.parse(body),
        identity.userId,
      ),
    );
  }

  /** **THE RUN-HISTORY BOARD** (D-03 — a run row is a fact, re-runs are
   * NEW rows; the board NEVER writes: the frozen index snapshot + the
   * persisted restated figures on every row). */
  @Get("entities/:entityId/runs")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_HYPERINFLATION_MANAGE_KEY)
  async runBoard(@Param("entityId") entityId: unknown) {
    return envelope(await this.hyperinflation.runBoard(UUID.parse(entityId)));
  }

  /** The single run read (the persisted restated figures' own source; A7:
   * unknown and foreign render identically under RLS). */
  @Get("runs/:runId")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_HYPERINFLATION_MANAGE_KEY)
  async run(@Param("runId") runId: unknown) {
    return envelope(await this.hyperinflation.run(UUID.parse(runId)));
  }
}
