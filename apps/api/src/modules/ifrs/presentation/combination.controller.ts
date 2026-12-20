/**
 * PHASE-067 (W-303 — T-02, CR-43, L2-06/IFRS 3) — THE COMBINATION
 * ROUTES: the IFRS 3 acquisition register's own tenant plane + THE PPA
 * ALLOCATION WORKSHEET + THE SoD APPROVAL ACT (the W-287 related-party
 * tenant-controller precedent verbatim — the family's first 067 route
 * family):
 *
 * - POST   /api/v1/ifrs/combinations — THE AUTHORING ACT (the IFRS 3
 *   header: the acquirer + the acquiree group entities, the acquisition
 *   date, the consideration breakdown with the contingent-consideration
 *   fields; the D-05 evidence law; the row lands DRAFT)
 * - GET    /api/v1/ifrs/combinations?status= — the register board (the
 *   console listing + the approval watch list)
 * - GET    /api/v1/ifrs/combinations/:id — the combination row
 * - PATCH  /api/v1/ifrs/combinations/:id — the DRAFT-only header edit
 *   (an approved row's facts are frozen)
 * - POST   /api/v1/ifrs/combinations/:id/approve — THE SoD APPROVAL
 *   ACT (the author never approves what they authored — the typed
 *   rejection with ZERO residue; on the 0265-seeded
 *   ifrs.combinations.approve key — OWNER ONLY, the D-12 SoD split:
 *   the approver ≠ the author class)
 * - POST   /api/v1/ifrs/combinations/:id/retire — the terminal
 *   (DRAFT/APPROVED → RETIRED, an UPDATE never a delete — the D-03
 *   register law)
 * - POST   /api/v1/ifrs/combinations/:id/allocations — THE PPA WORKSHEET
 *   LINE (the identifiable asset/liability at fair value with its
 *   NOT-NULL source evidence — the D-05 worksheet law at the line plane)
 * - POST   /api/v1/ifrs/combinations/:id/allocations/:lineId/reverse —
 *   THE CORRECTION MODEL (a REVERSAL row referencing the negated line —
 *   never an edit, never a delete; the D-03 append-only ledger law)
 * - GET    /api/v1/ifrs/combinations/:id/worksheet — THE WORKSHEET READ
 *   (the lines + the citations + the net-identifiable-assets fold + the
 *   consideration total + the REQUIRES_VERIFICATION posture — the
 *   W-304 posting engine's own feed)
 * - POST   /api/v1/ifrs/combinations/:id/post — **THE POSTING ENGINE
 *   ACT** (W-304 — the APPROVED → COMPLETED flip: the G-85 acquisition
 *   journal through the standing engine + the goodwill into the 066
 *   register [D-07] + the acquisition-time consolidation entry into
 *   the 034 machinery [D-10 additive] + **THE BR-114 COMPLETENESS
 *   REFUSAL** — the typed PPA_ALLOCATION_INCOMPLETE with ZERO residue
 *   over an incomplete allocation; the idempotence law: a COMPLETED
 *   combination never re-posts); on ifrs.combinations.manage — the
 *   D-12 tenant-plane accountant-work law, the SoD approval floor
 *   already separated the author from the approver at the approval
 *   act)
 *
 * THE GATES: every route rides the 0265-seeded family flag
 * ifrs.ownership (the ownership family's closed-catalog flag —
 * ENTERPRISE, consumed never re-registered) + the 0265-seeded keys split
 * by the surface's own plane: the authoring family (create/board/row/
 * patch/retire/allocations/reversals/worksheet) rides
 * ifrs.combinations.manage (OWNER + ACCOUNTANT — the D-12 tenant-plane
 * accountant-work law); THE APPROVAL ACT rides
 * ifrs.combinations.approve (OWNER ONLY — the SoD split: the approver
 * ≠ the author). Foreign/unknown ids are 404-shaped (A7 — RLS makes
 * them indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,907 → 1,916 (+9 — W-303's family, the
 * referral-console route-registration precedent verbatim; the standing
 * count pin re-anchored in the SAME increment) · 1,916 → 1,917 (+1 —
 * the W-304 posting act, the dated note at the row).
 */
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

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { envelope } from "../../../infra/http/envelope";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { UnauthenticatedError } from "../../identity/api/identity";
import { CombinationService } from "../application/combination-service";
import { CombinationPostingService } from "../application/combination-posting-service";

/** The 0265-seeded family keys (matrix §3.43; CONSUMED never
 * re-registered — the drift 503 stays). */
export const IFRS_COMBINATIONS_MANAGE_KEY = "ifrs.combinations.manage";
export const IFRS_COMBINATIONS_APPROVE_KEY = "ifrs.combinations.approve";
/** The 0265-seeded ownership-family flag (the closed catalog — the
 * ownership family: combinations · SBP · DB plans · actuarial ·
 * hyperinflation · NCI; ENTERPRISE only). */
export const IFRS_OWNERSHIP_FEATURE_FLAG = "ifrs.ownership";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
const CODE = z.string().min(2).max(40);
const TEXT = z.string().max(2_000).nullable().optional();
/** The canonical money shape's loose wire form (the service floor holds
 * the real nonnegative ≤4dp validation — never a guessed default). */
const AMOUNT = z.string().min(1).max(24);
const PERCENT = z.string().max(24);
const STATUS = z.enum(["DRAFT", "APPROVED", "COMPLETED", "RETIRED"]);
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");

const createCombinationSchema = z.object({
  code: CODE,
  acquirerEntityId: UUID,
  acquireeEntityId: UUID,
  acquisitionDate: ISO_DATE,
  description: z.string().min(1).max(2_000),
  cashConsideration: AMOUNT,
  equityConsideration: AMOUNT,
  otherConsideration: AMOUNT,
  /** THE IFRS 3.32 CONTINGENT CONSIDERATION: the acquisition-date fair
   * value with its liability/equity class + its evidence when nonzero
   * (the equity class never remeasured after acquisition). */
  contingentConsiderationFv: AMOUNT,
  contingentClass: z.enum(["LIABILITY", "EQUITY"]).nullable().optional(),
  contingentEvidence: z.string().min(1).max(2_000).nullable().optional(),
  currencyCode: z.string().length(3),
  nciPercentageAtAcquisition: PERCENT.nullable().optional(),
  goodwillMethod: z.enum(["PARTIAL", "FULL"]).nullable().optional(),
  /** THE D-05 LAW: the acquisition agreement citation is required (the
   * service floor refuses typed without it — this is the loose wire
   * shape). */
  sourceEvidence: z.string().min(1).max(2_000),
});

const updateCombinationSchema = z.object({
  acquisitionDate: ISO_DATE.optional(),
  description: z.string().min(1).max(2_000).optional(),
  cashConsideration: AMOUNT.optional(),
  equityConsideration: AMOUNT.optional(),
  otherConsideration: AMOUNT.optional(),
  contingentConsiderationFv: AMOUNT.optional(),
  contingentClass: z.enum(["LIABILITY", "EQUITY"]).nullable().optional(),
  contingentEvidence: z.string().min(1).max(2_000).nullable().optional(),
  currencyCode: z.string().length(3).optional(),
  nciPercentageAtAcquisition: PERCENT.nullable().optional(),
  goodwillMethod: z.enum(["PARTIAL", "FULL"]).nullable().optional(),
  sourceEvidence: z.string().min(1).max(2_000).optional(),
});

const addAllocationSchema = z.object({
  assetLiabilityType: z.enum(["ASSET", "LIABILITY"]),
  description: z.string().min(1).max(2_000),
  carryingAmount: AMOUNT,
  fairValue: AMOUNT,
  /** THE D-05 WORKSHEET LAW: the fair value's citation is required. */
  sourceEvidence: z.string().min(1).max(2_000),
});

const reverseAllocationSchema = z.object({
  evidence: z.string().min(1).max(2_000),
  description: TEXT,
});

/** The posting act's own wire shape (W-304): the acquiring CGU the
 * D-07 goodwill landing requires + the optional goodwill code (the
 * derived default GW-{combination code} when the caller supplies none —
 * the service floor holds the real validation, never a guessed
 * default). */
const postCombinationSchema = z.object({
  cguId: UUID.nullable().optional(),
  goodwillCode: CODE.nullable().optional(),
});

@Controller("api/v1/ifrs/combinations")
export class CombinationController {
  constructor(
    @Inject(CombinationService)
    private readonly combinations: CombinationService,
    @Inject(CombinationPostingService)
    private readonly postingEngine: CombinationPostingService,
  ) {}

  /** THE AUTHORING ACT — the IFRS 3 header lands DRAFT with created_by
   * = the author (the SoD anchor; the approval is a different actor's
   * act on a different key). */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_COMBINATIONS_MANAGE_KEY)
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = createCombinationSchema.parse(body);
    return envelope(
      await this.combinations.createCombination(
        {
          ...input,
          contingentClass: input.contingentClass ?? null,
          contingentEvidence: input.contingentEvidence ?? null,
          nciPercentageAtAcquisition: input.nciPercentageAtAcquisition ?? null,
          goodwillMethod: input.goodwillMethod ?? null,
        },
        identity.userId,
      ),
    );
  }

  /** The register board (the status filter's own vocabulary floor — a
   * bad filter refuses typed, never an empty-board silent pass). */
  @Get()
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_COMBINATIONS_MANAGE_KEY)
  async list(@Query("status") status?: string) {
    return envelope(
      await this.combinations.listCombinations({
        ...(status === undefined || status === "" ? {} : { status: STATUS.parse(status) }),
      }),
    );
  }

  /** The combination row (A7: unknown and foreign ids render
   * identically under RLS). */
  @Get(":id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_COMBINATIONS_MANAGE_KEY)
  async get(@Param("id") id: unknown) {
    return envelope(await this.combinations.getCombination(UUID.parse(id)));
  }

  /** The DRAFT-only header edit (an approved row's facts are frozen —
   * corrections are new combinations). */
  @Patch(":id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_COMBINATIONS_MANAGE_KEY)
  async update(
    @Req() request: Request,
    @Param("id") id: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    const input = updateCombinationSchema.parse(body);
    return envelope(
      await this.combinations.updateCombination(UUID.parse(id), input, identity.userId),
    );
  }

  /** THE SoD APPROVAL ACT — on the OWNER-ONLY 0265-seeded
   * ifrs.combinations.approve key (the D-12 SoD split: the approver ≠
   * the author class — the author's own act is the typed rejection
   * with ZERO residue, the row stays DRAFT). */
  @Post(":id/approve")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_COMBINATIONS_APPROVE_KEY)
  async approve(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.combinations.approveCombination(UUID.parse(id), identity.userId),
    );
  }

  /** The terminal move (DRAFT/APPROVED → RETIRED — an UPDATE, never a
   * delete; a retired combination never re-enters the ladder). */
  @Post(":id/retire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_COMBINATIONS_MANAGE_KEY)
  async retire(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.combinations.retireCombination(UUID.parse(id), identity.userId),
    );
  }

  /** THE PPA WORKSHEET LINE — the identifiable asset/liability at fair
   * value with its NOT-NULL source evidence (the D-05 worksheet law at
   * the line plane; lines append while DRAFT or APPROVED — the IFRS 3
   * measurement-period posture). */
  @Post(":id/allocations")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_COMBINATIONS_MANAGE_KEY)
  async addAllocation(
    @Req() request: Request,
    @Param("id") id: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    const input = addAllocationSchema.parse(body);
    return envelope(
      await this.combinations.addAllocation(UUID.parse(id), input, identity.userId),
    );
  }

  /** THE CORRECTION MODEL — a REVERSAL row referencing the negated
   * line (never an edit, never a delete; one reversal per line; the
   * corrected value rides a new ORIGINAL line). */
  @Post(":id/allocations/:lineId/reverse")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_COMBINATIONS_MANAGE_KEY)
  async reverseAllocation(
    @Req() request: Request,
    @Param("id") id: unknown,
    @Param("lineId") lineId: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    const input = reverseAllocationSchema.parse(body);
    return envelope(
      await this.combinations.reverseAllocation(
        UUID.parse(id),
        UUID.parse(lineId),
        {
          evidence: input.evidence,
          ...(input.description === undefined || input.description === null
            ? {}
            : { description: input.description }),
        },
        identity.userId,
      ),
    );
  }

  /** THE WORKSHEET READ — the lines with their citations + the
   * net-identifiable-assets fold + the consideration total + the
   * REQUIRES_VERIFICATION posture (the W-304 posting engine's own
   * feed, the BR-114 completeness gate's source). */
  @Get(":id/worksheet")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_COMBINATIONS_MANAGE_KEY)
  async worksheet(@Param("id") id: unknown) {
    return envelope(await this.combinations.worksheet(UUID.parse(id)));
  }

  /** **THE POSTING ENGINE ACT** (W-304 — T-03): the APPROVED →
   * COMPLETED flip — ONE acquisition journal through the standing
   * engine (the G-85 shape) + the goodwill into the 066 register (D-07)
   * + the acquisition-time consolidation entry into the 034 machinery
   * (D-10 additive) · **THE BR-114 COMPLETENESS REFUSAL** — the typed
   * PPA_ALLOCATION_INCOMPLETE with ZERO residue over an incomplete
   * allocation · the idempotence law — a COMPLETED combination never
   * re-posts. On ifrs.combinations.manage (the D-12 tenant-plane
   * accountant-work law: the SoD approval floor already separated the
   * author from the approver at the W-303 approval act). */
  @Post(":id/post")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_OWNERSHIP_FEATURE_FLAG)
  @RequirePermissions(IFRS_COMBINATIONS_MANAGE_KEY)
  async post(
    @Req() request: Request,
    @Param("id") id: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    const input = postCombinationSchema.parse(body ?? {});
    return envelope(
      await this.postingEngine.postCombination(
        UUID.parse(id),
        {
          cguId: input.cguId ?? null,
          goodwillCode: input.goodwillCode ?? null,
        },
        identity.userId,
      ),
    );
  }
}
