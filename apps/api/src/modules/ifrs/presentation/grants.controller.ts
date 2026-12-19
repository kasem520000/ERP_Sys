/**
 * PHASE-066 (W-288 — T-03, CR-42, L2-02/IAS 20) — THE GOVERNMENT-GRANTS
 * ROUTES: the IAS 20 register's own tenant plane + THE MANUAL-FALLBACK
 * RELEASE LADDER + THE BR-111 FORFEITURE FLIP (the family's second
 * route family — the related-party controller precedent verbatim):
 *
 * - POST   /api/v1/ifrs/grants — THE AUTHORING ACT (the per-grant
 *   recognition-method election DEFERRED_INCOME/DEDUCTION_FROM_ASSET +
 *   the vesting-span law + the conditions jsonb tracking + the D-05
 *   evidence law; the row lands DRAFT)
 * - GET    /api/v1/ifrs/grants?status=&recognitionMethod=&conditionStatus=
 *   — the register board (the filters' own vocabulary floors)
 * - PATCH  /api/v1/ifrs/grants/:id — the DRAFT-only metadata edit (a
 *   recognized row's facts are frozen behind its posted journals)
 * - POST   /api/v1/ifrs/grants/:id/recognize — THE RECOGNITION ACT
 *   (both methods round-trip through the posting engine: the grant as
 *   the deferred-income liability, or the netting at the asset link —
 *   the DEDUCTION election carries its assetAccountId at this act)
 * - POST   /api/v1/ifrs/grants/:id/release — THE MANUAL SCHEDULE STEP
 *   (D-06: the deferred-income release ladder, ONE computeSchedule row
 *   at a time through the SAME journal shape — the 068 engine's
 *   documented seam; the optional seq/releaseDate inputs)
 * - POST   /api/v1/ifrs/grants/:id/forfeit — THE BR-111 FORFEITURE FLIP
 *   (the posted pattern reversed through the engine — never a silent
 *   status move)
 * - POST   /api/v1/ifrs/grants/:id/retire — the DRAFT-only close-out
 *   terminal (an UPDATE never a delete — the D-03 register law; the
 *   recognized grant's undo is the forfeiture reversal, never a silent
 *   retire)
 *
 * THE GATES: every route rides the family flag ifrs.measurements (the
 * 0253-seeded closed catalog — CONSUMED never re-registered) + the
 * 0253-seeded keys split by the surface's own plane: the REGISTER family
 * (create/board/patch/recognize/release/forfeit/retire) rides
 * ifrs.grants.manage (OWNER + ACCOUNTANT — the D-10 law); THE SCHEDULE
 * VIEW — GET /api/v1/ifrs/grants/:id/schedule (the release-schedule
 * read: the 068 interface's own plane, the posted/pending rows with
 * the engine's own entry nos) rides ifrs.disclosures.read (the
 * read-only disclosure surface — the VIEWER template too, the 0142 §1
 * viewer law). Foreign/unknown ids are 404-shaped (A7 — RLS makes
 * them indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,828 → 1,836 (+8 — this wave's family, the
 * W-287 referral-console route-registration precedent verbatim).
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
import { GrantsService } from "../application/grants-service";
import {
  IFRS_DISCLOSURES_READ_KEY,
  IFRS_MEASUREMENTS_FEATURE_FLAG,
} from "./related-party.controller";

/** The 0253-seeded family key (matrix §3.42; CONSUMED never
 * re-registered — the drift 494 stays). */
export const IFRS_GRANTS_MANAGE_KEY = "ifrs.grants.manage";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
const CODE = z.string().min(2).max(40);
const GRANTOR = z.string().min(1).max(200);
const DESCRIPTION = z.string().min(1).max(2_000);
/** The amount's loose wire shape (the service floor holds the real
 * positive ≤4dp validation — never a guessed default). */
const AMOUNT = z.string().min(1).max(24);
const CURRENCY = z.string().length(3);
const METHOD = z.enum(["DEFERRED_INCOME", "DEDUCTION_FROM_ASSET"]);
const VESTING = z.number().int().min(1).max(600).nullable().optional();
const CONDITION_ITEM = z.object({
  code: z.string().min(1).max(40),
  description: z.string().min(1).max(500),
  met: z.boolean(),
});
const CONDITIONS = z.object({ items: z.array(CONDITION_ITEM) }).optional();
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");
const STATUS = z.enum(["DRAFT", "ACTIVE", "FORFEITED", "RETIRED"]);
const CONDITION_STATUS = z.enum(["PENDING", "MET", "BREACHED"]);

const createGrantSchema = z.object({
  code: CODE,
  grantor: GRANTOR,
  description: DESCRIPTION,
  amount: AMOUNT,
  currencyCode: CURRENCY,
  recognitionMethod: METHOD,
  vestingMonths: VESTING,
  conditions: CONDITIONS,
  forfeitureRisk: z.boolean().optional(),
  /** THE D-05 LAW: the evidence citation is required (the service floor
   * refuses typed without it — this is the loose wire shape). */
  evidence: z.string().min(1).max(2_000),
});

const updateGrantSchema = z.object({
  grantor: GRANTOR.optional(),
  description: DESCRIPTION.optional(),
  conditions: CONDITIONS,
  forfeitureRisk: z.boolean().optional(),
  evidence: z.string().min(1).max(2_000).optional(),
  vestingMonths: VESTING,
});

const recognizeSchema = z.object({
  recognitionDate: ISO_DATE.optional(),
  /** THE ASSET LINK (the DEDUCTION_FROM_ASSET election's netting
   * target — the related asset's own carrying account). */
  assetAccountId: UUID.nullable().optional(),
});

const releaseSchema = z.object({
  seq: z.number().int().min(1).optional(),
  releaseDate: ISO_DATE.optional(),
});

const forfeitSchema = z.object({
  forfeitDate: ISO_DATE.optional(),
});

@Controller("api/v1/ifrs/grants")
export class GrantsController {
  constructor(
    @Inject(GrantsService)
    private readonly grants: GrantsService,
  ) {}

  /** THE AUTHORING ACT — the per-grant method election + the vesting
   * span + the conditions tracking + the D-05 evidence law; the row
   * lands DRAFT (the recognition is the posting act's, never the
   * insert's). */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GRANTS_MANAGE_KEY)
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = createGrantSchema.parse(body);
    return envelope(
      await this.grants.createGrant(
        {
          ...input,
          vestingMonths: input.vestingMonths ?? null,
          conditions: input.conditions ?? { items: [] },
          forfeitureRisk: input.forfeitureRisk ?? false,
          evidence: input.evidence,
        },
        identity.userId,
      ),
    );
  }

  /** The register board (the filters' own vocabulary floors — a bad
   * filter refuses typed, never an empty-board silent pass). */
  @Get()
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GRANTS_MANAGE_KEY)
  async list(
    @Query("status") status?: string,
    @Query("recognitionMethod") recognitionMethod?: string,
    @Query("conditionStatus") conditionStatus?: string,
  ) {
    return envelope(
      await this.grants.listGrants({
        ...(status === undefined || status === "" ? {} : { status: STATUS.parse(status) }),
        ...(recognitionMethod === undefined || recognitionMethod === ""
          ? {}
          : { recognitionMethod: METHOD.parse(recognitionMethod) }),
        ...(conditionStatus === undefined || conditionStatus === ""
          ? {}
          : { conditionStatus: CONDITION_STATUS.parse(conditionStatus) }),
      }),
    );
  }

  /** The DRAFT-only metadata edit (a recognized row's facts are frozen
   * behind its posted journals — corrections are new grants). */
  @Patch(":id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GRANTS_MANAGE_KEY)
  async update(
    @Req() request: Request,
    @Param("id") id: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    const input = updateGrantSchema.parse(body);
    return envelope(
      await this.grants.updateGrant(
        UUID.parse(id),
        {
          grantor: input.grantor,
          description: input.description,
          conditions: input.conditions,
          forfeitureRisk: input.forfeitureRisk,
          evidence: input.evidence,
          vestingMonths: input.vestingMonths,
        },
        identity.userId,
      ),
    );
  }

  /** THE RECOGNITION ACT — both methods round-trip through the posting
   * engine: DEFERRED_INCOME (the grant as the deferred-income
   * liability) or DEDUCTION_FROM_ASSET (the netting at the asset link —
   * the assetAccountId input). */
  @Post(":id/recognize")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GRANTS_MANAGE_KEY)
  async recognize(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = recognizeSchema.parse(body ?? {});
    return envelope(
      await this.grants.recognizeGrant(
        UUID.parse(id),
        {
          recognitionDate: input.recognitionDate,
          assetAccountId: input.assetAccountId ?? null,
        },
        identity.userId,
      ),
    );
  }

  /** THE MANUAL SCHEDULE STEP (D-06) — the deferred-income release
   * ladder: one computeSchedule row at a time through the SAME journal
   * shape (the 068 engine's documented seam; the optional seq pins the
   * row — INV-013 replays it — and the optional releaseDate overrides
   * the row's due date for the open-period law). */
  @Post(":id/release")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GRANTS_MANAGE_KEY)
  async release(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = releaseSchema.parse(body ?? {});
    return envelope(
      await this.grants.releaseGrant(
        UUID.parse(id),
        {
          seq: input.seq,
          releaseDate: input.releaseDate,
        },
        identity.userId,
      ),
    );
  }

  /** THE BR-111 FORFEITURE FLIP — the posted pattern reversed through
   * the engine (never a silent status move; the typed refusal when
   * there is no posted pattern to reverse). */
  @Post(":id/forfeit")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GRANTS_MANAGE_KEY)
  async forfeit(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = forfeitSchema.parse(body ?? {});
    return envelope(
      await this.grants.forfeitGrant(
        UUID.parse(id),
        { forfeitDate: input.forfeitDate },
        identity.userId,
      ),
    );
  }

  /** The DRAFT-only close-out terminal (an UPDATE, never a delete; the
   * recognized grant's undo is the forfeiture reversal, never a silent
   * retire). */
  @Post(":id/retire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GRANTS_MANAGE_KEY)
  async retire(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.grants.retireGrant(UUID.parse(id), identity.userId));
  }

  /**
   * THE RELEASE-SCHEDULE VIEW (the disclosures-read plane): the
   * computeGrantReleaseSchedule rows with their posted/pending flags +
   * the released/remaining totals — every posted flag derived from the
   * engine's own journals (the 068 interface's own read plane, D-06).
   */
  @Get(":id/schedule")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_DISCLOSURES_READ_KEY)
  async schedule(@Param("id") id: unknown) {
    return envelope(await this.grants.grantSchedule(UUID.parse(id)));
  }
}
