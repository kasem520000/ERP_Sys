/**
 * PHASE-066 (W-292 — T-07, CR-42, L2-11/IAS 37) — THE PROVISIONS +
 * CONTINGENCIES ROUTES (the family's seventh route family — the grants
 * + goodwill controller precedents verbatim; the register + the
 * append-only movements + the D-06 manual-fallback schedule + the D-14
 * warranty derivation + the disclosure-only contingency register, the
 * work order's deliverable C):
 *
 * THE PROVISIONS REGISTER —
 * - POST   /api/v1/ifrs/provisions — THE AUTHORING ACT (the closed IAS
 *   37 taxonomy + the documented measurement basis + the recognition
 *   trio + **THE D-05 EVIDENCE LAW** [the typed refusal without the
 *   cited source, zero writes] + the D-14 warranty link [a
 *   WARRANTY-type row only, and it must resolve on the 039 register];
 *   the row lands DRAFT with ZERO journals behind it)
 * - GET    /api/v1/ifrs/provisions?status=&type= — the register board
 * - GET    /api/v1/ifrs/provisions/:id — the register row
 * - PATCH  /api/v1/ifrs/provisions/:id — the DRAFT-only metadata edit
 *   (the trio may be COMPLETED here so the BR-110 gate opens at the
 *   recognition act)
 * - POST   /api/v1/ifrs/provisions/:id/recognize — **THE BR-110
 *   RECOGNITION ACT** (the present-obligation checklist gate: the act
 *   REFUSES typed unless the [present obligation / probable outflow /
 *   reliable estimate] trio is complete — zero journals, the row stays
 *   DRAFT; the green act posts the ADDITION through the engine + lands
 *   the first append-only movement fact + flips DRAFT → ACTIVE in ONE
 *   ambient transaction)
 * - POST   /api/v1/ifrs/provisions/:id/movements — **THE D-03
 *   APPEND-ONLY MOVEMENT ACT** (ADDITION/USE/RELEASE/REVERSAL — every
 *   movement posts through the engine; the REVERSAL carries its
 *   reversed row's id, the negation COMPUTED never entered; the balance
 *   floor never below zero)
 * - POST   /api/v1/ifrs/provisions/:id/release — **THE D-06 MANUAL
 *   SCHEDULE STEP** (computeProvisionReleaseSchedule's straight-line
 *   monthly rows, ONE row at a time through the SAME journal shape —
 *   the documented 068-engine seam, the grants wave's own precedent)
 * - POST   /api/v1/ifrs/provisions/:id/complete — **THE HONEST
 *   COMPLETION TERMINAL** (ACTIVE → RELEASED only when the folded
 *   balance is EXACTLY zero — an outstanding balance refuses typed,
 *   never a silent truncation; the terminal posts NOTHING itself)
 * - POST   /api/v1/ifrs/provisions/:id/retire — the DRAFT-only
 *   close-out terminal (an UPDATE never a delete — a never-recognized
 *   provision leaves ZERO journals behind)
 *
 * THE DISCLOSURE-READ PLANES (ifrs.disclosures.read — the VIEWER
 * template too, the 0142 §1 viewer law) —
 * - GET    /api/v1/ifrs/provisions/:id/movements — the movement ledger
 *   walk + the folded balance (the movement schedule's own feed)
 * - GET    /api/v1/ifrs/provisions/:id/schedule?releaseMonths= — the
 *   D-06 schedule view (the posted/pending rows with the engine's own
 *   entry nos + the released/remaining totals)
 * - GET    /api/v1/ifrs/provisions/warranty-view — **THE D-14 WARRANTY
 *   DERIVATION** (the 039 warranty rows surfaced as the register's
 *   WARRANTY-type read model — derived, NEVER re-posted; the read-only
 *   tie check: a divergence surfaces, never auto-repaired)
 *
 * THE CONTINGENCIES REGISTER (the disclosure-only family — possible
 * obligations WITHOUT recognition) —
 * - POST   /api/v1/ifrs/contingencies — the authoring act (nature +
 *   the possible-outflow ladder + the nullable amount estimate + the
 *   D-05 evidence citation; the row lands DRAFT)
 * - GET    /api/v1/ifrs/contingencies?possibleOutflow=&status= — the
 *   disclosure board (ifrs.disclosures.read — the disclosure register's
 *   own read plane)
 * - GET    /api/v1/ifrs/contingencies/:id — the disclosure row
 *   (ifrs.disclosures.read)
 * - PATCH  /api/v1/ifrs/contingencies/:id — the DRAFT-only metadata
 *   edit (ifrs.provisions.manage)
 * - POST   /api/v1/ifrs/contingencies/:id/activate — the
 *   disclosure-activation move (DRAFT → ACTIVE; NO journal ever rides
 *   it)
 * - POST   /api/v1/ifrs/contingencies/:id/resolve — the RESOLVED
 *   terminal (the possible obligation resolved without recognition)
 * - POST   /api/v1/ifrs/contingencies/:id/retire — the DRAFT-only
 *   close-out terminal
 *
 * THE GATES: every route rides the family flag ifrs.measurements (the
 * 0253-seeded closed catalog — CONSUMED never re-registered) + the
 * 0253-seeded keys split by the surface's own plane: the register
 * family (create/board/patch/recognize/movements/release/complete/
 * retire + the contingencies write family) rides ifrs.provisions.manage
 * (OWNER + ACCOUNTANT — the D-10 tenant-plane accountant-work law);
 * the disclosure-read planes (the movements walk, the schedule view,
 * the warranty derivation, the contingencies board + row) ride
 * ifrs.disclosures.read (the read-only disclosure surface — the VIEWER
 * template too). Foreign/unknown ids are 404-shaped (A7 — RLS makes
 * them indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,871 → 1,890 (+19 — this wave's family).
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
import { ProvisionsService } from "../application/provisions-service";
import { ProvisionScheduleInvalidError } from "../domain/ifrs-errors";
import { IFRS_DISCLOSURES_READ_KEY, IFRS_MEASUREMENTS_FEATURE_FLAG } from "./related-party.controller";

/** The 0253-seeded family key (matrix §3.42; CONSUMED never
 * re-registered — the drift 494 stays). */
export const IFRS_PROVISIONS_MANAGE_KEY = "ifrs.provisions.manage";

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
const CURRENCY = z.string().length(3);
const AMOUNT = z.string().min(1).max(24);
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");
const PROVISION_STATUS = z.enum(["DRAFT", "ACTIVE", "RELEASED", "RETIRED"]);
const PROVISION_TYPE = z.enum(["WARRANTY", "LITIGATION", "ONEROUS_CONTRACT", "RESTRUCTURING", "OTHER"]);
const CONTINGENCY_OUTFLOW = z.enum(["REMOTE", "POSSIBLE", "PROBABLE"]);
const CONTINGENCY_STATUS = z.enum(["DRAFT", "ACTIVE", "RESOLVED", "RETIRED"]);

/** The recognition trio's loose wire shape (the service floor holds the
 * real boolean validation — the trio is COMPLETED on the DRAFT plane,
 * the BR-110 gate checks completeness at the recognition act). */
const CHECKLIST = z
  .object({
    presentObligation: z.boolean(),
    probableOutflow: z.boolean(),
    reliableEstimate: z.boolean(),
  })
  .optional();

const createProvisionSchema = z.object({
  code: CODE,
  type: PROVISION_TYPE,
  description: DESCRIPTION,
  measurementBasis: DESCRIPTION,
  amount: AMOUNT,
  currencyCode: CURRENCY,
  recognitionChecklist: CHECKLIST,
  /** THE D-05 LAW: the evidence citation is required (the service
   * floor refuses typed without it — never a fabricated provision). */
  evidence: z.string().min(1).max(2_000),
  /** THE D-14 WARRANTY LINK (a WARRANTY-type row only; must resolve on
   * the 039 register at authoring — the service floor). */
  warrantyLink: UUID.nullable().optional(),
});

const updateProvisionSchema = z.object({
  description: DESCRIPTION.optional(),
  measurementBasis: DESCRIPTION.optional(),
  amount: AMOUNT.optional(),
  recognitionChecklist: CHECKLIST,
  evidence: z.string().min(1).max(2_000).optional(),
});

const recognizeSchema = z.object({
  recognitionDate: ISO_DATE.optional(),
});

const movementSchema = z.object({
  kind: z.enum(["ADDITION", "USE", "RELEASE", "REVERSAL"]),
  amount: AMOUNT.nullable().optional(),
  reversesMovementId: UUID.nullable().optional(),
  note: z.string().min(1).max(200).nullable().optional(),
  movedAt: ISO_DATE.optional(),
});

const releaseSchema = z.object({
  releaseMonths: z.number().int().min(1).max(600),
  seq: z.number().int().min(1).optional(),
  releaseDate: ISO_DATE.optional(),
});

const createContingencySchema = z.object({
  code: CODE,
  nature: z.string().min(1).max(120),
  description: DESCRIPTION,
  possibleOutflow: CONTINGENCY_OUTFLOW,
  amountEstimate: AMOUNT.nullable().optional(),
  currencyCode: CURRENCY,
  /** THE D-05 LAW: the evidence citation is required. */
  evidence: z.string().min(1).max(2_000),
});

const updateContingencySchema = z.object({
  nature: z.string().min(1).max(120).optional(),
  description: DESCRIPTION.optional(),
  possibleOutflow: CONTINGENCY_OUTFLOW.optional(),
  amountEstimate: AMOUNT.nullable().optional(),
  evidence: z.string().min(1).max(2_000).optional(),
});

@Controller("api/v1/ifrs/provisions")
export class ProvisionsController {
  constructor(@Inject(ProvisionsService) private readonly provisions: ProvisionsService) {}

  /** THE AUTHORING ACT — the row lands DRAFT with ZERO journals behind
   * it (the recognition is the BR-110-gated posting act's, never the
   * insert's). */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_PROVISIONS_MANAGE_KEY)
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = createProvisionSchema.parse(body);
    return envelope(
      await this.provisions.createProvision(
        {
          code: input.code,
          type: input.type,
          description: input.description,
          measurementBasis: input.measurementBasis,
          amount: input.amount,
          currencyCode: input.currencyCode,
          recognitionChecklist: input.recognitionChecklist,
          evidence: input.evidence,
          warrantyLink: input.warrantyLink ?? null,
        },
        identity.userId,
      ),
    );
  }

  /** The register board (the status/type filters' own vocabulary
   * floors). */
  @Get()
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_PROVISIONS_MANAGE_KEY)
  async list(@Query("status") status?: string, @Query("type") type?: string) {
    return envelope(
      await this.provisions.listProvisions({
        ...(status === undefined || status === "" ? {} : { status: PROVISION_STATUS.parse(status) }),
        ...(type === undefined || type === "" ? {} : { type: PROVISION_TYPE.parse(type) }),
      }),
    );
  }

  /**
   * **THE D-14 WARRANTY DERIVATION VIEW** (the disclosures-read plane):
   * the 039 warranty rows surfaced as the register's WARRANTY-type read
   * model — derived, NEVER re-posted (the derivation writes nothing,
   * posts nothing; the 039 register's own state is the source of
   * truth) + the read-only tie check (a divergence surfaces, never
   * auto-repaired).
   */
  @Get("warranty-view")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_DISCLOSURES_READ_KEY)
  async warrantyView() {
    return envelope(await this.provisions.warrantyView());
  }

  /** The register row. */
  @Get(":id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_PROVISIONS_MANAGE_KEY)
  async detail(@Param("id") id: unknown) {
    return envelope(await this.provisions.getProvision(UUID.parse(id)));
  }

  /** The DRAFT-only metadata edit (an ACTIVE row's facts are frozen
   * behind its posted journals; the recognition trio may be COMPLETED
   * here so the BR-110 gate opens at the recognition act). */
  @Patch(":id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_PROVISIONS_MANAGE_KEY)
  async update(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = updateProvisionSchema.parse(body);
    return envelope(
      await this.provisions.updateProvision(
        UUID.parse(id),
        {
          ...(input.description === undefined ? {} : { description: input.description }),
          ...(input.measurementBasis === undefined
            ? {}
            : { measurementBasis: input.measurementBasis }),
          ...(input.amount === undefined ? {} : { amount: input.amount }),
          ...(input.recognitionChecklist === undefined
            ? {}
            : { recognitionChecklist: input.recognitionChecklist }),
          ...(input.evidence === undefined ? {} : { evidence: input.evidence }),
        },
        identity.userId,
      ),
    );
  }

  /** **THE BR-110 RECOGNITION ACT** — the present-obligation checklist
   * gate (the act REFUSES typed unless the trio is complete — zero
   * journals, the row stays DRAFT; the green act posts the ADDITION
   * through the engine + lands the first append-only movement fact +
   * flips DRAFT → ACTIVE in ONE ambient transaction). */
  @Post(":id/recognize")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_PROVISIONS_MANAGE_KEY)
  async recognize(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = recognizeSchema.parse(body ?? {});
    return envelope(
      await this.provisions.recognizeProvision(
        UUID.parse(id),
        {
          ...(input.recognitionDate === undefined ? {} : { recognitionDate: input.recognitionDate }),
        },
        identity.userId,
      ),
    );
  }

  /** **THE D-03 APPEND-ONLY MOVEMENT ACT** — every movement posts
   * through the engine (the D-04 monopoly); corrections are reversing
   * movements, never edits; the balance floor never below zero. */
  @Post(":id/movements")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_PROVISIONS_MANAGE_KEY)
  async postMovement(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = movementSchema.parse(body);
    return envelope(
      await this.provisions.postProvisionMovement(
        UUID.parse(id),
        {
          kind: input.kind,
          amount: input.amount ?? undefined,
          reversesMovementId: input.reversesMovementId ?? undefined,
          note: input.note ?? undefined,
          movedAt: input.movedAt,
        },
        identity.userId,
      ),
    );
  }

  /** **THE D-06 MANUAL SCHEDULE STEP** — the time-release ladder over
   * the computed schedule, ONE row at a time through the SAME journal
   * shape (the documented 068-engine seam; the release span rides the
   * act's own input — never a stored default). */
  @Post(":id/release")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_PROVISIONS_MANAGE_KEY)
  async releaseScheduleRow(
    @Req() request: Request,
    @Param("id") id: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    const input = releaseSchema.parse(body);
    return envelope(
      await this.provisions.releaseProvisionScheduleRow(
        UUID.parse(id),
        {
          releaseMonths: input.releaseMonths,
          ...(input.seq === undefined ? {} : { seq: input.seq }),
          ...(input.releaseDate === undefined ? {} : { releaseDate: input.releaseDate }),
        },
        identity.userId,
      ),
    );
  }

  /** **THE HONEST COMPLETION TERMINAL** (ACTIVE → RELEASED only when
   * the folded balance is EXACTLY zero — the terminal posts NOTHING
   * itself; the movements own every posting). */
  @Post(":id/complete")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_PROVISIONS_MANAGE_KEY)
  async complete(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.provisions.completeProvision(UUID.parse(id), identity.userId));
  }

  /** The DRAFT-only close-out terminal (an UPDATE never a delete — a
   * never-recognized provision leaves ZERO journals behind). */
  @Post(":id/retire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_PROVISIONS_MANAGE_KEY)
  async retire(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.provisions.retireProvision(UUID.parse(id), identity.userId));
  }

  /** The movement ledger walk + the folded balance (the disclosures
   * plane — the movement schedule's own feed). */
  @Get(":id/movements")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_DISCLOSURES_READ_KEY)
  async movements(@Param("id") id: unknown) {
    return envelope(await this.provisions.provisionMovements(UUID.parse(id)));
  }

  /** THE D-06 SCHEDULE VIEW (the disclosures plane): the
   * computeProvisionReleaseSchedule rows with their posted/pending
   * flags + the released/remaining totals — every posted flag derived
   * from the engine's own journals. The release span rides the
   * query's own input (the 0249 register carries NO schedule column
   * by design — never a stored default). */
  @Get(":id/schedule")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_DISCLOSURES_READ_KEY)
  async schedule(@Param("id") id: unknown, @Query("releaseMonths") releaseMonths?: string) {
    if (releaseMonths === undefined || releaseMonths === "") {
      throw new ProvisionScheduleInvalidError(
        "the schedule view carries the release span at its own query (releaseMonths — the 0249 register stores no schedule column by design, never a guessed default)",
      );
    }
    const months = z.coerce.number().int().min(1).max(600).parse(releaseMonths);
    return envelope(await this.provisions.provisionSchedule(UUID.parse(id), months));
  }
}

@Controller("api/v1/ifrs/contingencies")
export class ContingenciesController {
  constructor(@Inject(ProvisionsService) private readonly provisions: ProvisionsService) {}

  /** THE AUTHORING ACT — the possible-obligation disclosure row (the
   * row lands DRAFT; NO journal ever rides this register —
   * disclosure-only by construction). */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_PROVISIONS_MANAGE_KEY)
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = createContingencySchema.parse(body);
    return envelope(
      await this.provisions.createContingency(
        {
          code: input.code,
          nature: input.nature,
          description: input.description,
          possibleOutflow: input.possibleOutflow,
          amountEstimate: input.amountEstimate ?? null,
          currencyCode: input.currencyCode,
          evidence: input.evidence,
        },
        identity.userId,
      ),
    );
  }

  /** The disclosure board (the possible-outflow/status axes the
   * disclosure pack groups by — the disclosure register's own read
   * plane). */
  @Get()
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_DISCLOSURES_READ_KEY)
  async list(
    @Query("possibleOutflow") possibleOutflow?: string,
    @Query("status") status?: string,
  ) {
    return envelope(
      await this.provisions.listContingencies({
        ...(possibleOutflow === undefined || possibleOutflow === ""
          ? {}
          : { possibleOutflow: CONTINGENCY_OUTFLOW.parse(possibleOutflow) }),
        ...(status === undefined || status === ""
          ? {}
          : { status: CONTINGENCY_STATUS.parse(status) }),
      }),
    );
  }

  /** The disclosure row (the disclosures plane). */
  @Get(":id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_DISCLOSURES_READ_KEY)
  async detail(@Param("id") id: unknown) {
    return envelope(await this.provisions.getContingency(UUID.parse(id)));
  }

  /** The DRAFT-only metadata edit (an ACTIVE row's disclosure facts
   * are frozen behind the register's own review; a re-assessed
   * contingency is a new row). */
  @Patch(":id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_PROVISIONS_MANAGE_KEY)
  async update(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = updateContingencySchema.parse(body);
    return envelope(
      await this.provisions.updateContingency(
        UUID.parse(id),
        {
          ...(input.nature === undefined ? {} : { nature: input.nature }),
          ...(input.description === undefined ? {} : { description: input.description }),
          ...(input.possibleOutflow === undefined
            ? {}
            : { possibleOutflow: input.possibleOutflow }),
          ...(input.amountEstimate === undefined ? {} : { amountEstimate: input.amountEstimate }),
          ...(input.evidence === undefined ? {} : { evidence: input.evidence }),
        },
        identity.userId,
      ),
    );
  }

  /** The disclosure-activation move (DRAFT → ACTIVE — the row enters
   * the disclosed population; NO journal ever rides it). */
  @Post(":id/activate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_PROVISIONS_MANAGE_KEY)
  async activate(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.provisions.activateContingency(UUID.parse(id), identity.userId));
  }

  /** The RESOLVED terminal (the possible obligation resolved without
   * recognition — the disclosure history stands). */
  @Post(":id/resolve")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_PROVISIONS_MANAGE_KEY)
  async resolve(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.provisions.resolveContingency(UUID.parse(id), identity.userId));
  }

  /** The DRAFT-only close-out terminal (an UPDATE never a delete). */
  @Post(":id/retire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_PROVISIONS_MANAGE_KEY)
  async retire(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.provisions.retireContingency(UUID.parse(id), identity.userId));
  }
}
