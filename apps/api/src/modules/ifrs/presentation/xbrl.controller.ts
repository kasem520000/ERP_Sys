/**
 * PHASE-067 (W-311 — T-10, CR-43, L2-18) — THE XBRL ROUTES (the
 * NCI/hyperinflation controller precedents — the family's own plane):
 *
 * - POST  /api/v1/ifrs/xbrl/mappings — **THE AUTHORING ACT** (the
 *   statement line → taxonomy concept mapping over the 0264 §1 columns;
 *   **THE ONE-CONCEPT-PER-STATEMENT-LINE LAW** — the duplicate refuses
 *   typed; lands DRAFT)
 * - GET   /api/v1/ifrs/xbrl/mappings — **THE MAPPING BOARD** (the
 *   coverage board by statement + status — the unmapped-line watch's
 *   own register side)
 * - GET   /api/v1/ifrs/xbrl/mappings/:id — the single register row read
 * - PATCH /api/v1/ifrs/xbrl/mappings/:id — the DRAFT-only content
 *   correction (the same row's honest correction path)
 * - POST  /api/v1/ifrs/xbrl/mappings/:id/activate — **THE ACTIVE GATE**
 *   (the tagging run consumes only ACTIVE mappings)
 * - POST  /api/v1/ifrs/xbrl/mappings/:id/retire — **THE RETIRED
 *   TERMINAL** (an UPDATE, never a delete)
 * - POST  /api/v1/ifrs/xbrl/statements/:statementKey/periods/:periodId/
 *   tagging-runs — **THE TAGGED-FACT GENERATION RUN** (the shipped
 *   statement engine run READ-ONLY over the fiscal period's own window
 *   → the tagged facts + the validation report frozen into the
 *   append-only run row: COMPLETED ⇔ zero unmapped + zero failing; the
 *   unmapped lines are RECORDED, they never block generation)
 * - GET   /api/v1/ifrs/xbrl/tagging-runs — **THE RUN-HISTORY BOARD**
 *   (the validation-report board)
 * - GET   /api/v1/ifrs/xbrl/tagging-runs/:id — the single run read with
 *   its validation report
 * - POST  /api/v1/ifrs/xbrl/periods/:periodId/exports — **THE EXPORT
 *   ACT** (the export wizard's own pipeline — the 054 SAF-T precedent:
 *   the file + the signed URL + the sha256 + the audited issuance;
 *   **THE D-09/BR-116 EXPORT LAW** — refuses typed with the report's
 *   own counts when ANY unmapped/failing fact sits in scope, ZERO
 *   residue)
 *
 * THE GATES: every route rides the 0265-seeded family flag
 * ifrs.structured_reporting (the structured-reporting family's
 * closed-catalog flag — ENTERPRISE, consumed never re-registered) + the
 * 0265-seeded keys ifrs.xbrl.manage (the mapping + the generation +
 * the boards) and ifrs.xbrl.export (the export act alone — the least
 * surface that can produce the artifact). Foreign/unknown ids are
 * 404-shaped (A7 — RLS makes them indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,963 → 1,973 (+10 — this wave's family, the dated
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
import { XbrlService } from "../application/xbrl-service";

/** The 0265-seeded family keys (CONSUMED never re-registered — the
 * drift 503 stays). */
export const IFRS_STRUCTURED_REPORTING_FEATURE_FLAG = "ifrs.structured_reporting";
// (the 0266 key-shape correction — the 0265 hyphen renamed at the W-315
// full sweep, the FOURTH F1 instance [the 0232 precedent]: the entitlements
// key-shape floor admits underscore segments only)
export const IFRS_XBRL_MANAGE_KEY = "ifrs.xbrl.manage";
export const IFRS_XBRL_EXPORT_KEY = "ifrs.xbrl.export";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();

/** The authoring act's wire shape (the loose form — the service floor
 * holds the real validation incl. the closed statement set + the
 * one-per-line law). */
const createMappingSchema = z.object({
  code: z.string().min(1).max(40),
  statementKey: z.string().min(1).max(60),
  lineKey: z.string().min(1).max(120),
  taxonomy: z.string().min(1).max(120),
  concept: z.string().min(1).max(200),
  label: z.string().max(300).nullable().optional(),
  labelAr: z.string().max(300).nullable().optional(),
});

const updateMappingSchema = z.object({
  taxonomy: z.string().min(1).max(120),
  concept: z.string().min(1).max(200),
  label: z.string().max(300).nullable().optional(),
  labelAr: z.string().max(300).nullable().optional(),
});

/** The generation run's wire shape (the tenant's own run code + the
 * taxonomy version the run tags under). */
const runTaggingSchema = z.object({
  code: z.string().min(1).max(40),
  taxonomy: z.string().min(1).max(120),
});

/** The export act's wire shape (the optional in-scope statement keys —
 * absent, the export covers every statement that carries a run in the
 * period). */
const exportSchema = z.object({
  statementKeys: z.array(z.string().min(1).max(60)).max(10).nullable().optional(),
});

@Controller("api/v1/ifrs/xbrl")
export class XbrlController {
  constructor(@Inject(XbrlService) private readonly xbrl: XbrlService) {}

  /** **THE AUTHORING ACT** — the statement line → taxonomy concept
   * mapping (the one-concept-per-line law + the closed statement set at
   * the service floor; lands DRAFT). */
  @Post("mappings")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_STRUCTURED_REPORTING_FEATURE_FLAG)
  @RequirePermissions(IFRS_XBRL_MANAGE_KEY)
  async createMapping(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.xbrl.createMapping(createMappingSchema.parse(body), identity.userId),
    );
  }

  /** **THE MAPPING BOARD** — the coverage board by statement + status
   * (the unmapped-line watch's own register side; the board NEVER
   * writes). */
  @Get("mappings")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_STRUCTURED_REPORTING_FEATURE_FLAG)
  @RequirePermissions(IFRS_XBRL_MANAGE_KEY)
  async mappingBoard(@Query("statement") statement?: string) {
    // The board reads the tenant's mappings; the optional statement
    // axis narrows it (the ?statement=financial.income-statement form).
    return envelope(await this.xbrl.mappingBoard(statement === "" ? undefined : statement));
  }

  /** The single register row read (A7: unknown and foreign render
   * identically under RLS). */
  @Get("mappings/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_STRUCTURED_REPORTING_FEATURE_FLAG)
  @RequirePermissions(IFRS_XBRL_MANAGE_KEY)
  async mappingRow(@Param("id") mappingId: unknown) {
    return envelope(await this.xbrl.mappingRow(UUID.parse(mappingId)));
  }

  /** **THE DRAFT-ONLY CONTENT CORRECTION** — the same row's honest
   * correction path (the one-per-line law means a line never carries a
   * second row). */
  @Patch("mappings/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_STRUCTURED_REPORTING_FEATURE_FLAG)
  @RequirePermissions(IFRS_XBRL_MANAGE_KEY)
  async updateMapping(@Req() request: Request, @Param("id") mappingId: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(
      await this.xbrl.updateMapping(
        UUID.parse(mappingId),
        updateMappingSchema.parse(body),
        identity.userId,
      ),
    );
  }

  /** **THE ACTIVE GATE** — the tagging run consumes only ACTIVE
   * mappings. */
  @Post("mappings/:id/activate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_STRUCTURED_REPORTING_FEATURE_FLAG)
  @RequirePermissions(IFRS_XBRL_MANAGE_KEY)
  async activateMapping(@Req() request: Request, @Param("id") mappingId: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.xbrl.activateMapping(UUID.parse(mappingId), identity.userId));
  }

  /** **THE RETIRED TERMINAL** — an UPDATE, never a delete (the line's
   * honest permanent unmapped state). */
  @Post("mappings/:id/retire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_STRUCTURED_REPORTING_FEATURE_FLAG)
  @RequirePermissions(IFRS_XBRL_MANAGE_KEY)
  async retireMapping(@Req() request: Request, @Param("id") mappingId: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.xbrl.retireMapping(UUID.parse(mappingId), identity.userId));
  }

  /** **THE TAGGED-FACT GENERATION RUN** — the shipped statement engine
   * run read-only over the fiscal period's own window → the tagged
   * facts + the validation report frozen into the append-only run row
   * (the unmapped lines are RECORDED, they never block generation). */
  @Post("statements/:statementKey/periods/:periodId/tagging-runs")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_STRUCTURED_REPORTING_FEATURE_FLAG)
  @RequirePermissions(IFRS_XBRL_MANAGE_KEY)
  async runTagging(
    @Req() request: Request,
    @Param("statementKey") statementKey: unknown,
    @Param("periodId") periodId: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    const parsed = runTaggingSchema.parse(body);
    return envelope(
      await this.xbrl.runTagging(
        z.string().min(1).max(60).parse(statementKey),
        UUID.parse(periodId),
        parsed,
        identity.userId,
      ),
    );
  }

  /** **THE RUN-HISTORY BOARD** — the append-only ledger read
   * chronologically (the validation-report board; this plane NEVER
   * writes). */
  @Get("tagging-runs")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_STRUCTURED_REPORTING_FEATURE_FLAG)
  @RequirePermissions(IFRS_XBRL_MANAGE_KEY)
  async runBoard(@Query("periodId") periodId?: string) {
    const axis = periodId === undefined || periodId === "" ? undefined : UUID.parse(periodId);
    return envelope(await this.xbrl.runBoard(axis));
  }

  /** The single run read with its validation report (A7 parity). */
  @Get("tagging-runs/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_STRUCTURED_REPORTING_FEATURE_FLAG)
  @RequirePermissions(IFRS_XBRL_MANAGE_KEY)
  async runRow(@Param("id") runId: unknown) {
    return envelope(await this.xbrl.runRow(UUID.parse(runId)));
  }

  /** **THE EXPORT ACT** (D-09/BR-116) — the structured-reporting export
   * through the export wizard's own pipeline (the 054 SAF-T
   * precedent); refuses typed when ANY unmapped/failing fact sits in
   * scope — ZERO residue on refusal. */
  @Post("periods/:periodId/exports")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_STRUCTURED_REPORTING_FEATURE_FLAG)
  @RequirePermissions(IFRS_XBRL_EXPORT_KEY)
  async exportStatements(
    @Req() request: Request,
    @Param("periodId") periodId: unknown,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    const parsed =
      body === undefined || body === null || Object.keys(body as object).length === 0
        ? { statementKeys: undefined }
        : exportSchema.parse(body);
    return envelope(
      await this.xbrl.exportStatements(
        UUID.parse(periodId),
        parsed.statementKeys ?? undefined,
        identity.userId,
      ),
    );
  }
}
