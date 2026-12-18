/**
 * PHASE-066 (W-287 — T-02, CR-42, L2-01/IAS 24) — THE RELATED-PARTY
 * ROUTES: the IAS 24 relation register's own tenant plane + THE
 * DISCLOSURE DERIVATION READ (the family's FIRST route family — the
 * growth/islamic-finance tenant-controller precedents verbatim):
 *
 * - POST   /api/v1/ifrs/related-parties — THE AUTHORING ACT (the typed
 *   taxonomy + the D-05 evidence law; the row lands DRAFT)
 * - GET    /api/v1/ifrs/related-parties?status=&partyType=&relatedType=
 *   — the register board (the filters' own vocabulary floors)
 * - PATCH  /api/v1/ifrs/related-parties/:id — the DRAFT-only metadata
 *   edit (an approved row's facts are frozen)
 * - POST   /api/v1/ifrs/related-parties/:id/approve — THE APPROVAL ACT
 *   (the SoD register floor: the author never approves what they
 *   authored — the typed refusal with ZERO residue)
 * - POST   /api/v1/ifrs/related-parties/:id/retire — the terminal
 *   (ACTIVE → RETIRED, an UPDATE never a delete — the D-03 register law)
 * - GET    /api/v1/ifrs/related-parties/disclosure?fromDate=&toDate=
 *   — THE RP TRANSACTION/BALANCE DERIVATION (the IAS 24 disclosure
 *   data per counterparty over the 054 TP extract feed — the W-295
 *   report contract's own data shape)
 *
 * THE GATES: every route rides the family flag ifrs.measurements (the
 * 0253-seeded closed catalog — business + enterprise, CONSUMED never
 * re-registered) + the 0253-seeded keys split by the surface's own
 * plane: the REGISTER family (create/approve/patch/retire/board) rides
 * ifrs.related-parties.manage (OWNER + ACCOUNTANT — the D-10 law); the
 * DISCLOSURE read rides ifrs.disclosures.read (the read-only surface —
 * the VIEWER template too, the 0142 §1 viewer law). Foreign/unknown ids
 * are 404-shaped (A7 — RLS makes them indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,822 → 1,828 (+6 — this wave's family, the
 * referral-console route-registration precedent verbatim).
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
import { RelatedPartyService } from "../application/related-party-service";

/** The 0253-seeded family keys (matrix §3.42; CONSUMED never
 * re-registered — the drift 494 stays). */
export const IFRS_RELATED_PARTIES_MANAGE_KEY = "ifrs.related-parties.manage";
export const IFRS_DISCLOSURES_READ_KEY = "ifrs.disclosures.read";
/** The 0253-seeded family flag (the closed catalog — the measurement
 * family: related parties · grants · HFS/IP · goodwill · impairment ·
 * provisions · going concern · ECL). */
export const IFRS_MEASUREMENTS_FEATURE_FLAG = "ifrs.measurements";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
const CODE = z.string().min(2).max(40);
const TEXT = z.string().min(1).max(2_000).nullable().optional();
/** The share band's loose wire shape (the service floor holds the real
 * 0..100 ≤2dp validation — never a guessed default). */
const SHARE = z.string().max(24).nullable().optional();
const PARTY_TYPE = z.enum(["PARTNER", "EMPLOYEE", "GROUP_ENTITY"]);
const RELATED_TYPE = z.enum(["OWNERSHIP", "CONTROL", "KMP", "FAMILY"]);
const STATUS = z.enum(["DRAFT", "ACTIVE", "RETIRED"]);
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");

const createRelationSchema = z.object({
  code: CODE,
  partyType: PARTY_TYPE,
  partyRef: UUID,
  relatedType: RELATED_TYPE,
  relatedPartyRef: UUID.nullable().optional(),
  relationDetails: TEXT,
  sharePct: SHARE,
  /** THE D-05 LAW: the evidence citation is required (the service floor
   * refuses typed without it — this is the loose wire shape). */
  evidence: z.string().min(1).max(2_000),
});

const updateRelationSchema = z.object({
  relatedPartyRef: UUID.nullable().optional(),
  relationDetails: TEXT,
  sharePct: SHARE,
  evidence: z.string().min(1).max(2_000).optional(),
});

const disclosureSchema = z
  .object({
    fromDate: ISO_DATE,
    toDate: ISO_DATE,
    book: z.enum(["IFRS", "ZAKAT"]).optional(),
    dimensionCode: z.string().min(1).max(60).optional(),
    valueId: UUID.optional(),
  })
  .refine((value) => (value.dimensionCode === undefined) === (value.valueId === undefined), {
    message: "the segment picker law — dimensionCode and valueId ride together or not at all",
  });

@Controller("api/v1/ifrs/related-parties")
export class RelatedPartyController {
  constructor(
    @Inject(RelatedPartyService)
    private readonly relatedParties: RelatedPartyService,
  ) {}

  /** THE AUTHORING ACT — the typed taxonomy + the D-05 evidence law; the
   * row lands DRAFT (the SoD approval is a different actor's act). */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_RELATED_PARTIES_MANAGE_KEY)
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = createRelationSchema.parse(body);
    return envelope(
      await this.relatedParties.createRelation(
        {
          ...input,
          relatedPartyRef: input.relatedPartyRef ?? null,
          relationDetails: input.relationDetails ?? null,
          sharePct: input.sharePct ?? null,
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
  @RequirePermissions(IFRS_RELATED_PARTIES_MANAGE_KEY)
  async list(
    @Query("status") status?: string,
    @Query("partyType") partyType?: string,
    @Query("relatedType") relatedType?: string,
  ) {
    return envelope(
      await this.relatedParties.listRelations({
        ...(status === undefined || status === "" ? {} : { status: STATUS.parse(status) }),
        ...(partyType === undefined || partyType === ""
          ? {}
          : { partyType: PARTY_TYPE.parse(partyType) }),
        ...(relatedType === undefined || relatedType === ""
          ? {}
          : { relatedType: RELATED_TYPE.parse(relatedType) }),
      }),
    );
  }

  /** The DRAFT-only metadata edit (an approved row's facts are frozen —
   * corrections are new relations). */
  @Patch(":id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_RELATED_PARTIES_MANAGE_KEY)
  async update(
    @Req() request: Request,
    @Param("id") id: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    const input = updateRelationSchema.parse(body);
    return envelope(
      await this.relatedParties.updateRelation(UUID.parse(id), {
        relatedPartyRef: input.relatedPartyRef,
        relationDetails: input.relationDetails ?? null,
        sharePct: input.sharePct,
        evidence: input.evidence,
      }, identity.userId),
    );
  }

  /** THE APPROVAL ACT — the SoD register floor (the author never approves
   * what they authored; the typed refusal with ZERO residue, the row
   * stays DRAFT). */
  @Post(":id/approve")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_RELATED_PARTIES_MANAGE_KEY)
  async approve(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.relatedParties.approveRelation(UUID.parse(id), identity.userId),
    );
  }

  /** The terminal move (ACTIVE → RETIRED — an UPDATE, never a delete;
   * a retired relation never re-enters the ladder). */
  @Post(":id/retire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_RELATED_PARTIES_MANAGE_KEY)
  async retire(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.relatedParties.retireRelation(UUID.parse(id), identity.userId),
    );
  }

  /**
   * THE RP TRANSACTION/BALANCE DERIVATION — the IAS 24 disclosure data
   * per counterparty (the relation graph + the transaction totals from
   * the 054 TP extract feed + the balance totals from the standing
   * partner_balances read model — the W-295 report contract's own data
   * shape). On the read-only disclosure key (the VIEWER template too).
   */
  @Get("disclosure")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_DISCLOSURES_READ_KEY)
  async disclosure(
    @Query("fromDate") fromDate: unknown,
    @Query("toDate") toDate: unknown,
    @Query("book") book: unknown,
    @Query("dimensionCode") dimensionCode: unknown,
    @Query("valueId") valueId: unknown,
  ) {
    const input = disclosureSchema.parse({ fromDate, toDate, book, dimensionCode, valueId });
    return envelope(
      await this.relatedParties.disclosure({
        fromDate: input.fromDate,
        toDate: input.toDate,
        ...(input.book === undefined ? {} : { book: input.book }),
        ...(input.dimensionCode === undefined ? {} : { dimensionCode: input.dimensionCode }),
        ...(input.valueId === undefined ? {} : { valueId: input.valueId }),
      }),
    );
  }
}
