/**
 * PHASE-066 (W-293 — T-08, CR-42, L2-19/IAS 1) — THE GOING-CONCERN
 * ASSESSMENT ROUTES (the IFRS family's register — the provisions +
 * goodwill controller precedents verbatim; the assessment template at
 * period close + the D-16 drafting surface + the risk-register
 * linkage + the close board probe, the work order's deliverable C):
 *
 * THE ASSESSMENT REGISTER (ifrs.going-concern.manage) —
 * - POST   /api/v1/ifrs/going-concern/assessments — **THE AUTHORING
 *   ACT** (the indicator checklist over the closed IAS 1 vocabulary +
 *   the management evaluation record + the typed evidence
 *   attachments [**the D-16 cash-flow-forecast link — a CASH_FLOW_
 *   FORECAST source MUST resolve on the PHASE-053 register**] + the
 *   conclusion ladder + **THE MATERIAL-UNCERTAINTY DRAFT LAW** [a
 *   MATERIAL_UNCERTAINTY conclusion carries its bilingual
 *   disclosure draft]; the fiscal-period link MUST resolve on the
 *   tenant's calendar; ONE assessment per period; the row lands
 *   DRAFT — ZERO journals exist on this register ever)
 * - GET    /api/v1/ifrs/going-concern/assessments?status= — the
 *   register board
 * - GET    /api/v1/ifrs/going-concern/assessments/:id — the
 *   assessment row
 * - PATCH  /api/v1/ifrs/going-concern/assessments/:id — the
 *   DRAFT-plane template edit (the checklist may be completed here
 *   so the completion gate opens)
 * - POST   /api/v1/ifrs/going-concern/assessments/:id/complete —
 *   **THE COMPLETION GATE** (every indicator recorded + the
 *   evaluation present + the evidence law at the act's own moment +
 *   the material-uncertainty draft law; the act posts NOTHING — the
 *   conclusion is a disclosure input, never a posting)
 * - POST   /api/v1/ifrs/going-concern/assessments/:id/retire — the
 *   DRAFT-only close-out terminal (an UPDATE never a delete)
 *
 * THE DISCLOSURE-READ PLANES (ifrs.disclosures.read — the VIEWER
 * template too, the 0142 §1 viewer law) —
 * - GET    /api/v1/ifrs/going-concern/assessments/:id/disclosure —
 *   **THE D-16 DRAFTING SURFACE** (the conclusion + the bilingual
 *   disclosure draft + the fired indicator codes + the evidence +
 *   the risk citations — the W-295 disclosure contract's own feed;
 *   authored content, never an auto-generated number)
 * - GET    /api/v1/ifrs/going-concern/period/:periodId — **THE CLOSE
 *   BOARD PROBE** (the period's own assessment + its derived state —
 *   0251's own index comment: the period-close checklist's own
 *   surface; the W-293 close-integration read; a READ, never a gate)
 *
 * THE GATES: every route rides the family flag ifrs.measurements
 * (the 0253-seeded closed catalog — CONSUMED never re-registered) +
 * the 0253-seeded keys split by the surface's own plane: the
 * assessment family (create/board/row/patch/complete/retire) rides
 * ifrs.going-concern.manage (matrix §3.42: OWNER + ACCOUNTANT — the
 * D-10 tenant-plane accountant-work law); the disclosure-read planes
 * (the D-16 drafting surface + the close board probe) ride
 * ifrs.disclosures.read (the read-only disclosure surface — the
 * VIEWER template too). Foreign/unknown ids are 404-shaped (A7 —
 * RLS makes them indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,890 → 1,898 (+8 — this wave's family).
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
import { GoingConcernService } from "../application/going-concern-service";
import {
  IFRS_DISCLOSURES_READ_KEY,
  IFRS_MEASUREMENTS_FEATURE_FLAG,
} from "./related-party.controller";

/** The 0253-seeded family key (matrix §3.42; CONSUMED never
 * re-registered — the drift 494 stays). */
export const IFRS_GOING_CONCERN_MANAGE_KEY = "ifrs.going-concern.manage";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
const CODE = z.string().min(2).max(40);
const LONG_TEXT = z.string().min(1).max(8_000);
const GC_STATUS = z.enum(["DRAFT", "COMPLETED", "RETIRED"]);
const GC_CONCLUSION = z.enum(["GOING_CONCERN", "MATERIAL_UNCERTAINTY"]);

/** The indicator row's loose wire shape (the service floor holds the
 * closed-vocabulary + the shape validation — the checklist may land
 * partial at DRAFT, the completion gate checks completeness). */
const INDICATOR_ITEM = z.object({
  code: z.string().min(1),
  present: z.boolean(),
  note: z.string().min(1).max(2_000).nullable().optional(),
  riskRegisterId: UUID.nullable().optional(),
});

const CHECKLIST = z
  .object({ items: z.array(INDICATOR_ITEM) })
  .optional();

/** The evidence attachment's loose wire shape (the service floor
 * holds the D-05/D-16 link laws — the typed sources + the
 * cash-flow-forecast resolution). */
const EVIDENCE_ATTACHMENT = z.object({
  kind: z.enum(["CASH_FLOW_FORECAST", "BOARD_MINUTE", "MANAGEMENT_REPORT", "EXTERNAL_DOCUMENT", "OTHER"]),
  ref: z.string().min(1).max(2_000).nullable().optional(),
  forecastId: UUID.nullable().optional(),
  note: z.string().min(1).max(2_000).nullable().optional(),
});

const EVIDENCE = z.object({ attachments: z.array(EVIDENCE_ATTACHMENT) }).optional();

const createAssessmentSchema = z.object({
  code: CODE,
  periodId: UUID,
  indicatorChecklist: CHECKLIST,
  managementEvaluation: LONG_TEXT.nullable().optional(),
  evidence: EVIDENCE,
  conclusion: GC_CONCLUSION,
  disclosureDraft: LONG_TEXT.nullable().optional(),
  riskRegisterLink: UUID.nullable().optional(),
});

const updateAssessmentSchema = z.object({
  indicatorChecklist: CHECKLIST,
  managementEvaluation: LONG_TEXT.nullable().optional(),
  evidence: EVIDENCE,
  conclusion: GC_CONCLUSION.optional(),
  disclosureDraft: LONG_TEXT.nullable().optional(),
  riskRegisterLink: UUID.nullable().optional(),
});

@Controller("api/v1/ifrs/going-concern")
export class GoingConcernController {
  constructor(@Inject(GoingConcernService) private readonly goingConcern: GoingConcernService) {}

  /** **THE AUTHORING ACT** — the template at period close: the row
   * lands DRAFT; ZERO journals exist on this register ever (the
   * conclusion is a disclosure input, never a posting). */
  @Post("assessments")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GOING_CONCERN_MANAGE_KEY)
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = createAssessmentSchema.parse(body);
    return envelope(
      await this.goingConcern.createAssessment(identity.userId, {
        code: input.code,
        periodId: input.periodId,
        indicatorChecklist: input.indicatorChecklist,
        managementEvaluation: input.managementEvaluation ?? null,
        evidence: input.evidence,
        conclusion: input.conclusion,
        disclosureDraft: input.disclosureDraft ?? null,
        riskRegisterLink: input.riskRegisterLink ?? null,
      }),
    );
  }

  /** The register board (the status filter's own vocabulary floor). */
  @Get("assessments")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GOING_CONCERN_MANAGE_KEY)
  async list(@Query("status") status?: string) {
    return envelope(
      await this.goingConcern.listAssessments({
        ...(status === undefined || status === "" ? {} : { status: GC_STATUS.parse(status) }),
      }),
    );
  }

  /** The register row. */
  @Get("assessments/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GOING_CONCERN_MANAGE_KEY)
  async detail(@Param("id") id: unknown) {
    return envelope(await this.goingConcern.getAssessment(UUID.parse(id)));
  }

  /** The DRAFT-plane template edit (the checklist may be completed
   * here so the completion gate opens; the D-16 link laws re-fire at
   * every edit's own moment). */
  @Patch("assessments/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GOING_CONCERN_MANAGE_KEY)
  async update(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = updateAssessmentSchema.parse(body);
    return envelope(
      await this.goingConcern.updateAssessment(identity.userId, UUID.parse(id), {
        ...(input.indicatorChecklist === undefined ? {} : { indicatorChecklist: input.indicatorChecklist }),
        ...(input.managementEvaluation === undefined ? {} : { managementEvaluation: input.managementEvaluation }),
        ...(input.evidence === undefined ? {} : { evidence: input.evidence }),
        ...(input.conclusion === undefined ? {} : { conclusion: input.conclusion }),
        ...(input.disclosureDraft === undefined ? {} : { disclosureDraft: input.disclosureDraft }),
        ...(input.riskRegisterLink === undefined ? {} : { riskRegisterLink: input.riskRegisterLink }),
      }),
    );
  }

  /** **THE COMPLETION GATE** — every indicator recorded + the
   * evaluation present + the evidence law at the act's own moment +
   * the material-uncertainty draft law; the act posts NOTHING. */
  @Post("assessments/:id/complete")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GOING_CONCERN_MANAGE_KEY)
  async complete(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.goingConcern.completeAssessment(identity.userId, UUID.parse(id)));
  }

  /** The DRAFT-only close-out terminal (an UPDATE never a delete —
   * the record stands). */
  @Post("assessments/:id/retire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_GOING_CONCERN_MANAGE_KEY)
  async retire(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.goingConcern.retireAssessment(identity.userId, UUID.parse(id)));
  }

  /**
   * **THE D-16 DRAFTING SURFACE** (the disclosures-read plane): the
   * conclusion + the bilingual disclosure draft + the fired indicator
   * codes + the evidence citations + the risk citations — the W-295
   * disclosure contract's own feed (authored content, never an
   * auto-generated number).
   */
  @Get("assessments/:id/disclosure")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_DISCLOSURES_READ_KEY)
  async disclosure(@Param("id") id: unknown) {
    return envelope(await this.goingConcern.disclosureView(UUID.parse(id)));
  }

  /**
   * **THE CLOSE BOARD PROBE** (the disclosures-read plane): the
   * period's own assessment + its derived state — the period-close
   * checklist's own surface (0251's own index comment; the W-293
   * close-integration read; a READ, never a gate).
   */
  @Get("period/:periodId")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_DISCLOSURES_READ_KEY)
  async periodProbe(@Param("periodId") periodId: unknown) {
    return envelope(await this.goingConcern.periodAssessment(UUID.parse(periodId)));
  }
}
