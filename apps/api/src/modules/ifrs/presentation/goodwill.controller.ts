/**
 * PHASE-066 (W-291 — T-06, CR-42, L2-05/IFRS 3) — THE GOODWILL REGISTER
 * ROUTES (the family's sixth route family — the impairment controller
 * precedent verbatim; the register + the annual-test scheduling, the
 * work order's deliverable B):
 *
 * - POST   /api/v1/ifrs/goodwill — THE AUTHORING ACT (the code + the
 *   description + the gross figure + the CGU + the REQUIRED documented
 *   rationale of the initial allocation; the row lands DRAFT — NEVER a
 *   fabricated opening balance: an input carrying the accumulated
 *   figure refuses typed)
 * - GET    /api/v1/ifrs/goodwill?status=&cguId= — the register board
 *   (the D-07 empty-capable register: an empty list is the honest
 *   no-balances state)
 * - GET    /api/v1/ifrs/goodwill/annual-test/due?asOf=&cguId= — the
 *   due-date register view (the discipline board)
 * - POST   /api/v1/ifrs/goodwill/annual-test/run — **THE HONEST
 *   NO-BALANCES SWEEP** (the annual test over zero goodwill completes
 *   with the explicit EMPTY result — never a fabricated balance, never
 *   a fabricated measurement; the sweep posts NOTHING)
 * - GET    /api/v1/ifrs/goodwill/reconciliation — **THE READ-ONLY TIE
 *   CHECK** with the W-290 machinery (the register's accumulated
 *   impairment vs the engine's posted impairment journals on goodwill
 *   sources — a divergence surfaces, never auto-repaired)
 * - GET    /api/v1/ifrs/goodwill/:id — the register row
 * - PATCH  /api/v1/ifrs/goodwill/:id — the DRAFT-only metadata edit
 * - POST   /api/v1/ifrs/goodwill/:id/activate — the DRAFT → ACTIVE move
 *   (the row enters the tested population)
 * - POST   /api/v1/ifrs/goodwill/:id/retire — the terminal (the approve
 *   authority — the balance leaves the tested population)
 * - POST   /api/v1/ifrs/goodwill/:id/allocate — **THE D-15 REALLOCATION
 *   ACT** (the approve authority + the REQUIRED documented rationale;
 *   the window model appends — the prior window closes exactly once)
 * - POST   /api/v1/ifrs/goodwill/:id/annual-test/schedule — **THE
 *   SCHEDULING ACT** (the tenant sets the cadence — the due date is
 *   never a default)
 * - GET    /api/v1/ifrs/goodwill/:id/allocations — the movement-history
 *   walk (the D-15 audit trail — every window, never edited)
 *
 * THE GATES: every route rides the family flag ifrs.measurements (the
 * 0253-seeded closed catalog — CONSUMED never re-registered) + the
 * 0253-seeded keys split by the surface's own plane: the register +
 * the annual-test scheduling family rides ifrs.goodwill.manage (OWNER
 * + ACCOUNTANT — the D-10 tenant-plane accountant-work law); the
 * membership family — the reallocation + the retirement, every
 * tested-population change — rides ifrs.impairment.approve (the D-15
 * membership-change law, OWNER ONLY: a CGU's membership IS its
 * definition). Foreign/unknown ids are 404-shaped (A7 — RLS makes them
 * indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,859 → 1,871 (+12 — this wave's family).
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
import { GoodwillService } from "../application/goodwill-service";
import { IFRS_MEASUREMENTS_FEATURE_FLAG } from "./related-party.controller";
import { IFRS_IMPAIRMENT_APPROVE_KEY } from "./impairment.controller";

/** The 0253-seeded family key (matrix §3.42; CONSUMED never
 * re-registered — the drift 494 stays). */
export const IFRS_GOODWILL_MANAGE_KEY = "ifrs.goodwill.manage";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
const CODE = z.string().min(2).max(40);
const DESCRIPTION = z.string().min(1).max(2_000);
const REASON = z.string().min(1).max(2_000);
const STATUS = z.enum(["DRAFT", "ACTIVE", "RETIRED"]);
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");

/** The amount's loose wire shape (the service floor holds the real
 * non-negative ≤4dp validation — never a guessed default). */
const AMOUNT = z.string().min(1).max(24);

const createSchema = z.object({
  code: CODE,
  description: DESCRIPTION,
  cguId: UUID,
  grossAmount: AMOUNT,
  reason: REASON,
  /** **THE READ-ONLY FOLD FLOOR**: the wire accepts the key only so
   * the service can refuse it typed with ZERO writes — the fold moves
   * only through the W-290 postings, never a direct edit. */
  accumulatedImpairment: z.unknown().optional(),
});

const updateSchema = z.object({
  description: DESCRIPTION.optional(),
  accumulatedImpairment: z.unknown().optional(),
});

const allocateSchema = z.object({
  cguId: UUID,
  reason: REASON,
});

const scheduleSchema = z.object({
  nextAnnualTestAt: ISO_DATE,
});

const sweepSchema = z.object({
  asOf: ISO_DATE.optional(),
  cguId: UUID.nullable().optional(),
});

@Controller("api/v1/ifrs/goodwill")
export class GoodwillController {
  constructor(@Inject(GoodwillService) private readonly goodwill: GoodwillService) {}

  /** THE AUTHORING ACT — the tenant's own recorded row (the 067
   * landing zone; the balances populate via combinations at 067 —
   * until then the register accepts the tenant's figure, NEVER a
   * fabricated opening balance). */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GOODWILL_MANAGE_KEY)
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = createSchema.parse(body);
    return envelope(
      await this.goodwill.createGoodwill(
        {
          code: input.code,
          description: input.description,
          cguId: input.cguId,
          grossAmount: input.grossAmount,
          reason: input.reason,
          accumulatedImpairment: input.accumulatedImpairment,
        },
        identity.userId,
      ),
    );
  }

  /** The register board (the status/cgu filters' own vocabulary
   * floors; the D-07 empty-capable register reads honestly). */
  @Get()
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GOODWILL_MANAGE_KEY)
  async list(@Query("status") status?: string, @Query("cguId") cguId?: string) {
    return envelope(
      await this.goodwill.listGoodwill({
        ...(status === undefined || status === "" ? {} : { status: STATUS.parse(status) }),
        ...(cguId === undefined || cguId === "" ? {} : { cguId: UUID.parse(cguId) }),
      }),
    );
  }

  /** The due-date register view (the annual-test discipline board —
   * the ACTIVE rows due at asOf, empty honestly when nothing is
   * due). */
  @Get("annual-test/due")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GOODWILL_MANAGE_KEY)
  async due(@Query("asOf") asOf?: string, @Query("cguId") cguId?: string) {
    return envelope(
      await this.goodwill.annualTestDue({
        ...(asOf === undefined || asOf === "" ? {} : { asOf: ISO_DATE.parse(asOf) }),
        ...(cguId === undefined || cguId === "" ? {} : { cguId: UUID.parse(cguId) }),
      }),
    );
  }

  /** **THE HONEST NO-BALANCES SWEEP (D-07's own proof)** — the annual
   * test over zero goodwill completes with the explicit EMPTY result
   * (never a fabricated balance; the DUE rows surface for the
   * tenant's own W-290 worksheet acts — the sweep posts NOTHING). */
  @Post("annual-test/run")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GOODWILL_MANAGE_KEY)
  async runSweep(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = sweepSchema.parse(body ?? {});
    return envelope(
      await this.goodwill.runAnnualSweep(
        {
          ...(input.asOf === undefined ? {} : { asOf: input.asOf }),
          ...(input.cguId === undefined || input.cguId === null ? {} : { cguId: input.cguId }),
        },
        identity.userId,
      ),
    );
  }

  /** **THE READ-ONLY TIE CHECK** with the W-290 machinery (the
   * register's accumulated impairment vs the engine's posted
   * impairment journals on goodwill sources — a divergence surfaces,
   * never auto-repaired). */
  @Get("reconciliation")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GOODWILL_MANAGE_KEY)
  async reconciliation() {
    return envelope(await this.goodwill.reconcileImpairmentEngine());
  }

  /** The register row. */
  @Get(":id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GOODWILL_MANAGE_KEY)
  async detail(@Param("id") id: unknown) {
    return envelope(await this.goodwill.getGoodwill(UUID.parse(id)));
  }

  /** The DRAFT-only metadata edit (an ACTIVE row's facts are frozen —
   * it stands in the tested population; an input carrying the
   * accumulated figure refuses typed, ZERO writes). */
  @Patch(":id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GOODWILL_MANAGE_KEY)
  async update(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = updateSchema.parse(body);
    return envelope(
      await this.goodwill.updateGoodwill(
        UUID.parse(id),
        {
          ...(input.description === undefined ? {} : { description: input.description }),
          ...(input.accumulatedImpairment === undefined
            ? {}
            : { accumulatedImpairment: input.accumulatedImpairment }),
        },
        identity.userId,
      ),
    );
  }

  /** The DRAFT → ACTIVE move (the row enters the tested population —
   * the W-290 impairment machinery and the annual-test discipline
   * read the ACTIVE register). */
  @Post(":id/activate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GOODWILL_MANAGE_KEY)
  async activate(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.goodwill.activateGoodwill(UUID.parse(id), identity.userId));
  }

  /** The terminal (ACTIVE → RETIRED — the D-03 register law: an
   * UPDATE never a delete; the approve authority — the balance leaves
   * the tested population, its history intact). */
  @Post(":id/retire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_IMPAIRMENT_APPROVE_KEY)
  async retire(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.goodwill.retireGoodwill(UUID.parse(id), identity.userId));
  }

  /** **THE D-15 REALLOCATION ACT** (a membership change IS a
   * definition change: the approve authority + the REQUIRED
   * documented rationale; the window model appends — the prior window
   * closes exactly once, the identity facts never rewritten). */
  @Post(":id/allocate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_IMPAIRMENT_APPROVE_KEY)
  async allocate(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = allocateSchema.parse(body);
    return envelope(
      await this.goodwill.allocateGoodwillToCgu(
        UUID.parse(id),
        { cguId: input.cguId, reason: input.reason },
        identity.userId,
      ),
    );
  }

  /** **THE SCHEDULING ACT** — the tenant sets the cadence (the due
   * date is never a default; NULL is the honest unscheduled record
   * until the tenant acts). */
  @Post(":id/annual-test/schedule")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GOODWILL_MANAGE_KEY)
  async schedule(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = scheduleSchema.parse(body);
    return envelope(
      await this.goodwill.scheduleAnnualTest(
        UUID.parse(id),
        input.nextAnnualTestAt,
        identity.userId,
      ),
    );
  }

  /** The movement-history walk (the D-15 audit trail — every window,
   * never edited). */
  @Get(":id/allocations")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GOODWILL_MANAGE_KEY)
  async allocationHistory(@Param("id") id: unknown) {
    return envelope(await this.goodwill.listAllocationHistory(UUID.parse(id)));
  }
}
