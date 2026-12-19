/**
 * PHASE-066 (W-289 — T-04, CR-42, L2-03/IFRS 5 + L2-04/IAS 40) — THE
 * ASSET-EXTENSIONS ROUTES: the held-for-sale + investment-property
 * surfaces over the 0250 §4 additive column family on the EXISTING
 * asset register (the family's THIRD route family — the
 * grants.controller precedent verbatim):
 *
 * - GET    /api/v1/ifrs/assets/held-for-sale — THE HFS BOARD (the
 *   tenant's held-for-sale fleet: the live classifications + the
 *   withdrawn history, each row with the register carrying + the net
 *   write-down from the engine's own journals)
 * - POST   /api/v1/ifrs/assets/:id/hfs/classify — THE CLASSIFICATION
 *   ACT (the IFRS 5.7–5.8 criteria checklist gate — every criterion of
 *   the closed vocabulary present AND met or the typed refusal, zero
 *   writes; the costs-to-sell estimate + the D-05 evidence law; the
 *   row stamps HELD_FOR_SALE and depreciation ceases, IFRS 5.25)
 * - POST   /api/v1/ifrs/assets/:id/hfs/remeasure — THE LOWER-OF
 *   MEASUREMENT (the evidenced fair value − the re-measured costs to
 *   sell vs the carrying: the WRITE-DOWN posts through the standing
 *   engine — DR HFS_WRITE_DOWN_LOSS · CR HFS_VALUATION_ADJUSTMENT, the
 *   0255 purpose pair, never the category FA/ACCUM accounts)
 * - POST   /api/v1/ifrs/assets/:id/hfs/reverse — THE BR-112 CAPPED
 *   REVERSAL (the recovery limited to the prior write-down — the
 *   above-cap recovery REFUSES typed, never a silent clamp)
 * - POST   /api/v1/ifrs/assets/:id/hfs/declassify — the criteria-failed
 *   act (HELD_FOR_SALE → WITHDRAWN, back to held-and-used; the net
 *   write-down stays — the W-290 impairment family owns the recovery)
 * - GET    /api/v1/ifrs/assets/investment-property — THE IP BOARD (the
 *   tenant's investment-property fleet with the carrying + the last
 *   posted fair-value basis)
 * - POST   /api/v1/ifrs/assets/:id/investment-property/elect — THE
 *   MODEL ELECTION (fair_value or cost, once per property — a
 *   re-election refuses typed, IAS 40.30's own law)
 * - POST   /api/v1/ifrs/assets/:id/investment-property/fair-value —
 *   THE FV UPDATE RIDING THE 026 REVALUATION MACHINERY (the standing
 *   service's own draft + post in one act — never a second
 *   revaluation path)
 * - GET    /api/v1/ifrs/assets/investment-property/disclosure — THE
 *   IAS 40 DISCLOSURE DATA (the additions/transfers/rental-income
 *   pack the W-295 contract renders)
 *
 * THE GATES: every route rides the family flag ifrs.measurements (the
 * 0253-seeded closed catalog — CONSUMED never re-registered) + the
 * 0253-seeded keys split by the surface's own plane: the HFS family
 * (board/classify/remeasure/reverse/declassify) rides
 * ifrs.held-for-sale.manage (OWNER + ACCOUNTANT — the D-10 law); the IP
 * family (board/elect/fair-value) rides ifrs.investment-property.manage
 * (OWNER + ACCOUNTANT — the same law); THE DISCLOSURE READ — GET
 * /api/v1/ifrs/assets/investment-property/disclosure (the IAS 40
 * pack: the properties + the additions + the transfers + the rental
 * income) rides ifrs.disclosures.read (the read-only disclosure
 * surface — the VIEWER template too, the 0142 §1 viewer law).
 * Foreign/unknown ids are 404-shaped (A7 — RLS makes them
 * indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,836 → 1,845 (+9 — this wave's family, the
 * W-288 route-registration precedent verbatim).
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
import { AssetExtensionsService } from "../application/asset-extensions-service";
import {
  IFRS_DISCLOSURES_READ_KEY,
  IFRS_MEASUREMENTS_FEATURE_FLAG,
} from "./related-party.controller";

/** The 0253-seeded family keys (matrix §3.42; CONSUMED never
 * re-registered — the drift 494 stays). */
export const IFRS_HELD_FOR_SALE_MANAGE_KEY = "ifrs.held-for-sale.manage";
export const IFRS_INVESTMENT_PROPERTY_MANAGE_KEY = "ifrs.investment-property.manage";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
/** The amount's loose wire shape (the service floor holds the real
 * ≤4dp validation — never a guessed default). */
const AMOUNT = z.string().min(1).max(24);
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");
const EVIDENCE = z.string().min(1).max(2_000);

const CRITERION_CODE = z.enum([
  "AVAILABLE_IMMEDIATELY",
  "COMMITTED_TO_SELL",
  "ACTIVE_BUYER_SEARCH",
  "MARKETED_REASONABLY",
  "EXPECTED_WITHIN_ONE_YEAR",
  "UNLIKELY_PLAN_CHANGE",
]);
const CRITERIA = z.object({ items: z.array(z.object({ code: CRITERION_CODE, met: z.boolean() })) });

const classifySchema = z.object({
  /** THE IFRS 5 CHECKLIST (the service floor holds the completeness
   * gate — this is the loose wire shape). */
  criteria: CRITERIA,
  costsToSell: AMOUNT,
  /** THE D-05 LAW: the evidence citation is required (the service
   * floor refuses typed without it). */
  evidence: EVIDENCE,
});

const measureSchema = z.object({
  fairValue: AMOUNT,
  costsToSell: AMOUNT,
  actDate: ISO_DATE.optional(),
  evidence: EVIDENCE,
});

const declassifySchema = z.object({
  reason: z.string().min(1).max(2_000),
});

const electSchema = z.object({
  model: z.enum(["fair_value", "cost"]),
  evidence: z.string().max(2_000).nullable().optional(),
});

const fairValueSchema = z.object({
  revaluationDate: ISO_DATE,
  newGrossValue: AMOUNT,
  newAccumulated: AMOUNT,
  /** Mandatory at the standing machinery (BR-044 audited). */
  reason: z.string().min(1).max(500),
});

const disclosureSchema = z.object({
  fromDate: ISO_DATE,
  toDate: ISO_DATE,
});

@Controller("api/v1/ifrs/assets")
export class AssetExtensionsController {
  constructor(
    @Inject(AssetExtensionsService)
    private readonly extensions: AssetExtensionsService,
  ) {}

  /** THE HFS BOARD — the tenant's held-for-sale fleet (the live
   * classifications + the withdrawn history, the per-asset carrying
   * fold over the engine's own journals). */
  @Get("held-for-sale")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_HELD_FOR_SALE_MANAGE_KEY)
  async hfsBoard() {
    return envelope(await this.extensions.listHeldForSale());
  }

  /** THE CLASSIFICATION ACT — the IFRS 5 criteria checklist gate (the
   * typed refusal unless every criterion of the closed vocabulary is
   * present AND met; the row stamps HELD_FOR_SALE and depreciation
   * ceases, IFRS 5.25). */
  @Post(":id/hfs/classify")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_HELD_FOR_SALE_MANAGE_KEY)
  async classify(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = classifySchema.parse(body);
    return envelope(
      await this.extensions.classifyHeldForSale(
        UUID.parse(id),
        {
          criteria: input.criteria,
          costsToSell: input.costsToSell,
          evidence: input.evidence,
        },
        identity.userId,
      ),
    );
  }

  /** THE LOWER-OF MEASUREMENT — the evidenced FVLCTS vs the carrying:
   * the write-down posts through the standing engine (the 0255 purpose
   * pair; never the category FA/ACCUM accounts). */
  @Post(":id/hfs/remeasure")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_HELD_FOR_SALE_MANAGE_KEY)
  async remeasure(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = measureSchema.parse(body);
    return envelope(
      await this.extensions.remeasureHeldForSale(
        UUID.parse(id),
        {
          fairValue: input.fairValue,
          costsToSell: input.costsToSell,
          actDate: input.actDate,
          evidence: input.evidence,
        },
        identity.userId,
      ),
    );
  }

  /** THE BR-112 CAPPED REVERSAL — the recovery limited to the prior
   * write-down (the above-cap recovery refuses typed, never a silent
   * clamp). */
  @Post(":id/hfs/reverse")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_HELD_FOR_SALE_MANAGE_KEY)
  async reverse(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = measureSchema.parse(body);
    return envelope(
      await this.extensions.reverseHeldForSale(
        UUID.parse(id),
        {
          fairValue: input.fairValue,
          costsToSell: input.costsToSell,
          actDate: input.actDate,
          evidence: input.evidence,
        },
        identity.userId,
      ),
    );
  }

  /** The criteria-failed act (HELD_FOR_SALE → WITHDRAWN, back to
   * held-and-used; the net write-down stays — the W-290 impairment
   * family owns the recovery). */
  @Post(":id/hfs/declassify")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_HELD_FOR_SALE_MANAGE_KEY)
  async declassify(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = declassifySchema.parse(body);
    return envelope(
      await this.extensions.declassifyHeldForSale(UUID.parse(id), { reason: input.reason }, identity.userId),
    );
  }

  /** THE IP BOARD — the tenant's investment-property fleet (the
   * carrying + the last posted fair-value basis). */
  @Get("investment-property")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_INVESTMENT_PROPERTY_MANAGE_KEY)
  async ipBoard() {
    return envelope(await this.extensions.listInvestmentProperty());
  }

  /** THE MODEL ELECTION — the per-property IAS 40 model (fair_value or
   * cost), ONCE (a re-election refuses typed — the standard's own
   * extremely-rare presentation-change law). */
  @Post(":id/investment-property/elect")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_INVESTMENT_PROPERTY_MANAGE_KEY)
  async elect(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = electSchema.parse(body);
    return envelope(
      await this.extensions.electInvestmentProperty(
        UUID.parse(id),
        { model: input.model, evidence: input.evidence ?? null },
        identity.userId,
      ),
    );
  }

  /** THE FV UPDATE — riding the EXISTING 026 revaluation machinery
   * (the standing service's own draft + post in one act — never a
   * second revaluation path). */
  @Post(":id/investment-property/fair-value")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_INVESTMENT_PROPERTY_MANAGE_KEY)
  async fairValue(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = fairValueSchema.parse(body);
    return envelope(
      await this.extensions.updateInvestmentPropertyFairValue(
        UUID.parse(id),
        {
          revaluationDate: input.revaluationDate,
          newGrossValue: input.newGrossValue,
          newAccumulated: input.newAccumulated,
          reason: input.reason,
        },
        identity.userId,
      ),
    );
  }

  /**
   * THE IAS 40 DISCLOSURE DATA (the disclosures-read plane): the
   * additions/transfers/rental-income pack the W-295 contract renders —
   * the per-property fleet, the window's additions, the transfer-in
   * events (the audit trail's own election rows), and the rental income
   * (the RENTAL_INCOME purpose account's posted lines, the engine's own
   * journals).
   */
  @Get("investment-property/disclosure")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_DISCLOSURES_READ_KEY)
  async disclosure(@Query() query: unknown) {
    const input = disclosureSchema.parse(query);
    return envelope(
      await this.extensions.ipDisclosurePack({ fromDate: input.fromDate, toDate: input.toDate }),
    );
  }
}
