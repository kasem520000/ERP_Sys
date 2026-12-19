/**
 * PHASE-066 (W-290 — T-05, CR-42, L2-13/IAS 36) — THE CGU + IMPAIRMENT
 * ROUTES (the family's fourth + fifth route families — the grants +
 * asset-extensions controller precedents verbatim; TWO controller
 * classes in the one file, the two path prefixes the work order's own
 * letter):
 *
 * THE CGU REGISTER (/api/v1/ifrs/cgus):
 * - POST   /api/v1/ifrs/cgus — THE AUTHORING ACT (the bilingual name
 *   pair + the description; the row lands DRAFT — the D-15 approval
 *   gate's own anchor, created_by = the author)
 * - GET    /api/v1/ifrs/cgus?status= — the register board
 * - GET    /api/v1/ifrs/cgus/:id — the definition detail: the row +
 *   the CURRENT membership with the per-member test carrying fold
 * - PATCH  /api/v1/ifrs/cgus/:id — the DRAFT-only metadata edit (an
 *   ACTIVE row's definition facts are frozen behind the gate)
 * - POST   /api/v1/ifrs/cgus/:id/approve — **THE D-15 APPROVAL GATE**
 *   (the SoD floor: the author never approves what they authored; the
 *   review pair approved_by/approved_at stamps the act)
 * - POST   /api/v1/ifrs/cgus/:id/retire — the terminal (a definition
 *   change: the approval authority's own act)
 * - POST   /api/v1/ifrs/cgus/:id/allocate — **THE ALLOCATION ACT** (a
 *   membership change IS a definition change: the approve authority +
 *   the REQUIRED documented rationale; the window model appends)
 * - POST   /api/v1/ifrs/cgus/:id/deallocate — the window close (the
 *   same authority + the same rationale law)
 * - GET    /api/v1/ifrs/cgus/:id/allocations — the movement-history
 *   walk (the D-15 audit trail — every window, never edited)
 *
 * THE TEST WORKFLOW (/api/v1/ifrs/impairment-tests):
 * - POST   /api/v1/ifrs/impairment-tests — THE WORKSHEET ACT (the
 *   complete IAS 36 indicator checklist + the target + the evidenced
 *   recoverable legs → the DRAFT row; NO posting — the D-05 worksheet
 *   mode)
 * - GET    /api/v1/ifrs/impairment-tests?testType=&status=&assetId=&cguId=
 *   — the test board
 * - GET    /api/v1/ifrs/impairment-tests/:id — the test row
 * - POST   /api/v1/ifrs/impairment-tests/:id/post — **THE COMPLETION
 *   ACT** (the SoD floor + the loss posting through the engine + the
 *   COMPLETED fact row in ONE transaction — zero partial writes)
 * - POST   /api/v1/ifrs/impairment-tests/:id/reverse — **THE BR-109
 *   CAPPED REVERSAL** (the fresh re-measurement against the prior
 *   posted test; the above-cap recovery refuses typed)
 *
 * THE GATES: every route rides the family flag ifrs.measurements (the
 * 0253-seeded closed catalog — CONSUMED never re-registered) + the
 * 0253-seeded keys split by the surface's own plane: the AUTHORING
 * family (the CGU create/board/patch + the test worksheet/board/row)
 * rides ifrs.impairment.manage (OWNER + ACCOUNTANT — the D-10 law);
 * the APPROVAL/COMPLETION family (the CGU approve/retire/allocate/
 * deallocate + the test post/reverse — every definition change and
 * every measurement posting) rides ifrs.impairment.approve (the D-10
 * SoD split: OWNER ONLY — the approver ≠ the author class). Foreign/
 * unknown ids are 404-shaped (A7 — RLS makes them indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,845 → 1,859 (+14 — this wave's two families).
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
import { CguService } from "../application/cgu-service";
import { ImpairmentService } from "../application/impairment-service";
import { IFRS_MEASUREMENTS_FEATURE_FLAG } from "./related-party.controller";

/** The 0253-seeded family keys (matrix §3.42; CONSUMED never
 * re-registered — the drift 494 stays). The D-10 SoD split:
 * ifrs.impairment.approve rides the OWNER template only — the approver
 * ≠ the author class. */
export const IFRS_IMPAIRMENT_MANAGE_KEY = "ifrs.impairment.manage";
export const IFRS_IMPAIRMENT_APPROVE_KEY = "ifrs.impairment.approve";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
const CODE = z.string().min(2).max(40);
const NAME = z.string().min(1).max(160);
const NAME_AR = z.string().max(160).nullable().optional();
const DESCRIPTION = z.string().max(2_000).nullable().optional();
const REASON = z.string().min(1).max(2_000);
const STATUS = z.enum(["DRAFT", "ACTIVE", "RETIRED"]);
const TEST_TYPE = z.enum(["ASSET", "CGU", "GOODWILL"]);
const TEST_STATUS = z.enum(["DRAFT", "IN_PROGRESS", "COMPLETED"]);
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");

/** The amount's loose wire shape (the service floor holds the real
 * non-negative ≤4dp validation — never a guessed default). */
const AMOUNT = z.string().min(1).max(24);
const EVIDENCE = z.string().min(1).max(2_000);
const INDICATOR_ITEM = z.object({
  code: z.string().min(1).max(40),
  present: z.boolean(),
});
const CHECKLIST = z.object({ items: z.array(INDICATOR_ITEM) });
const FVLCTS_LEG = z.object({ amount: AMOUNT, evidence: EVIDENCE });
const VIU_PROJECTION = z.object({
  period: z.number().int().min(1).max(50),
  netCashFlow: z.string().min(1).max(24),
});
const VIU_LEG = z.object({
  projections: z.array(VIU_PROJECTION).min(1),
  discountRate: z.string().min(1).max(16),
  evidence: EVIDENCE,
  forecastRef: z.string().max(200).nullable().optional(),
});

const createCguSchema = z.object({
  code: CODE,
  name: NAME,
  nameAr: NAME_AR,
  description: DESCRIPTION,
});

const updateCguSchema = z.object({
  name: NAME.optional(),
  nameAr: NAME_AR,
  description: DESCRIPTION,
});

const allocateSchema = z.object({
  assetId: UUID,
  reason: REASON,
});

const createTestSchema = z.object({
  code: CODE,
  testType: TEST_TYPE,
  assetId: UUID.nullable().optional(),
  cguId: UUID.nullable().optional(),
  checklist: CHECKLIST.optional(),
  fvlcts: FVLCTS_LEG.nullable().optional(),
  viu: VIU_LEG.nullable().optional(),
});

const reverseSchema = z.object({
  actDate: ISO_DATE.optional(),
  fvlcts: FVLCTS_LEG.nullable().optional(),
  viu: VIU_LEG.nullable().optional(),
});

@Controller("api/v1/ifrs/cgus")
export class CgusController {
  constructor(@Inject(CguService) private readonly cgus: CguService) {}

  /** THE AUTHORING ACT — the row lands DRAFT (the approval gate's own
   * anchor; the D-15 approval is the approver's act, never the
   * insert's). */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_IMPAIRMENT_MANAGE_KEY)
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = createCguSchema.parse(body);
    return envelope(
      await this.cgus.createCgu(
        {
          code: input.code,
          name: input.name,
          nameAr: input.nameAr ?? null,
          description: input.description ?? null,
        },
        identity.userId,
      ),
    );
  }

  /** The register board (the status filter's own vocabulary floor). */
  @Get()
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_IMPAIRMENT_MANAGE_KEY)
  async list(@Query("status") status?: string) {
    return envelope(
      await this.cgus.listCgus({
        ...(status === undefined || status === "" ? {} : { status: STATUS.parse(status) }),
      }),
    );
  }

  /** The definition detail: the row + the CURRENT membership with the
   * per-member test carrying fold (the impairment test's allocation
   * step reads this view). */
  @Get(":id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_IMPAIRMENT_MANAGE_KEY)
  async detail(@Param("id") id: unknown) {
    return envelope(await this.cgus.getCgu(UUID.parse(id)));
  }

  /** The DRAFT-only metadata edit (an ACTIVE row's definition facts are
   * frozen behind the D-15 gate — the definition change is a new CGU). */
  @Patch(":id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_IMPAIRMENT_MANAGE_KEY)
  async update(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = updateCguSchema.parse(body);
    return envelope(
      await this.cgus.updateCgu(
        UUID.parse(id),
        {
          name: input.name,
          nameAr: input.nameAr === undefined ? undefined : input.nameAr,
          description: input.description === undefined ? undefined : input.description,
        },
        identity.userId,
      ),
    );
  }

  /** **THE D-15 APPROVAL GATE** — the SoD floor (the author never
   * approves what they authored) + the review-pair stamps. */
  @Post(":id/approve")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_IMPAIRMENT_APPROVE_KEY)
  async approve(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.cgus.approveCgu(UUID.parse(id), identity.userId));
  }

  /** The terminal (ACTIVE → RETIRED — a definition change: the approval
   * authority's own act). */
  @Post(":id/retire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_IMPAIRMENT_APPROVE_KEY)
  async retire(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.cgus.retireCgu(UUID.parse(id), identity.userId));
  }

  /** **THE ALLOCATION ACT** (a membership change IS a definition change:
   * the approve authority + the REQUIRED documented rationale; the
   * window model appends — the prior window closes exactly once). */
  @Post(":id/allocate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_IMPAIRMENT_APPROVE_KEY)
  async allocate(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = allocateSchema.parse(body);
    return envelope(
      await this.cgus.allocateAsset(UUID.parse(id), { assetId: input.assetId, reason: input.reason }, identity.userId),
    );
  }

  /** The window close (the same authority + the same rationale law —
   * the movement history keeps the membership exactly as it was). */
  @Post(":id/deallocate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_IMPAIRMENT_APPROVE_KEY)
  async deallocate(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = allocateSchema.parse(body);
    return envelope(
      await this.cgus.deallocateAsset(UUID.parse(id), { assetId: input.assetId, reason: input.reason }, identity.userId),
    );
  }

  /** The movement-history walk (the D-15 audit trail — every window,
   * never edited). */
  @Get(":id/allocations")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_IMPAIRMENT_MANAGE_KEY)
  async allocationHistory(@Param("id") id: unknown) {
    return envelope(await this.cgus.listAllocations(UUID.parse(id)));
  }
}

@Controller("api/v1/ifrs/impairment-tests")
export class ImpairmentTestsController {
  constructor(@Inject(ImpairmentService) private readonly tests: ImpairmentService) {}

  /** THE WORKSHEET ACT — the complete indicator checklist + the target
   * + the evidenced recoverable legs → the DRAFT row (NO posting — the
   * D-05 worksheet mode; the completion is the approver's own act). */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_IMPAIRMENT_MANAGE_KEY)
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = createTestSchema.parse(body);
    return envelope(
      await this.tests.createTest(
        {
          code: input.code,
          testType: input.testType,
          assetId: input.assetId ?? null,
          cguId: input.cguId ?? null,
          checklist: input.checklist ?? { items: [] },
          fvlcts: input.fvlcts ?? null,
          viu: input.viu ?? null,
        },
        identity.userId,
      ),
    );
  }

  /** The test board (the type/status filters' own vocabulary floors). */
  @Get()
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_IMPAIRMENT_MANAGE_KEY)
  async list(
    @Query("testType") testType?: string,
    @Query("status") status?: string,
    @Query("assetId") assetId?: string,
    @Query("cguId") cguId?: string,
  ) {
    return envelope(
      await this.tests.listTests({
        ...(testType === undefined || testType === ""
          ? {}
          : { testType: TEST_TYPE.parse(testType) }),
        ...(status === undefined || status === "" ? {} : { status: TEST_STATUS.parse(status) }),
        ...(assetId === undefined || assetId === "" ? {} : { assetId: UUID.parse(assetId) }),
        ...(cguId === undefined || cguId === "" ? {} : { cguId: UUID.parse(cguId) }),
      }),
    );
  }

  /** The test row (the worksheet or the posted fact — the append-only
   * ledger's own read). */
  @Get(":id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_IMPAIRMENT_MANAGE_KEY)
  async detail(@Param("id") id: unknown) {
    return envelope(await this.tests.getTest(UUID.parse(id)));
  }

  /** **THE COMPLETION ACT** — the SoD floor (the worksheet's author
   * never posts it) + the loss posting through the engine + the
   * COMPLETED fact row in ONE transaction (zero partial writes; the
   * unmapped purposes are the engine's own typed refusal). */
  @Post(":id/post")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_IMPAIRMENT_APPROVE_KEY)
  async post(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.tests.postTest(UUID.parse(id), identity.userId));
  }

  /** **THE BR-109 CAPPED REVERSAL** — the fresh re-measurement against
   * the prior posted test (the recoverable legs re-entered with their
   * D-05 evidence); the above-cap recovery refuses typed, never a
   * silent clamp. */
  @Post(":id/reverse")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_IMPAIRMENT_APPROVE_KEY)
  async reverse(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = reverseSchema.parse(body ?? {});
    return envelope(
      await this.tests.reverseTest(
        UUID.parse(id),
        {
          actDate: input.actDate,
          fvlcts: input.fvlcts ?? null,
          viu: input.viu ?? null,
        },
        identity.userId,
      ),
    );
  }
}
