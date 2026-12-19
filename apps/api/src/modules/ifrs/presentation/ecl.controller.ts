/**
 * PHASE-066 (W-294 — T-13, CR-42/R-01, IFRS 9 — the plan-own wave, D-00's
 * own disclosure) — THE ECL ENGINE ROUTES (the IFRS family's console
 * plane; the provisions + going-concern controller precedents verbatim;
 * the phase doc §2.10's own letter: the provision matrix over the
 * ar.aging machinery + the periodic runs posting the AR allowance
 * through the engine as ONE journal per run):
 *
 * THE EVIDENCED-RATE REGISTER (ifrs.ecl.manage) —
 * - POST   /api/v1/ifrs/ecl/rates — **THE AUTHORING ACT** (the closed
 *   ar.aging bucket vocabulary VERBATIM [the D-13 DATA-SLOT law —
 *   never a second aging derivation] × the loss-rate band 0..100 at
 *   six decimals × **THE D-05/BR-113 EVIDENCE LAW** [no rate without
 *   its cited source — the typed refusal, zero writes] × the
 *   effective window [a revised rate is a NEW effective date, never
 *   an overwrite])
 * - GET    /api/v1/ifrs/ecl/rates?bucket= — the register board
 * - GET    /api/v1/ifrs/ecl/rates/:id — the evidenced-rate row
 * - PATCH  /api/v1/ifrs/ecl/rates/:id — the register's own edit act
 *   (the D-05 evidence law re-fires at the edit's own moment; the
 *   effective window never edits — a revised window is a NEW row)
 *
 * THE WORKSHEET + THE RUN LEDGER (ifrs.ecl.manage) —
 * - GET    /api/v1/ifrs/ecl/preview?asOf= — **THE BR-113 WORKSHEET
 *   READ** (the SQL-side aging fold × the effective evidenced rates →
 *   the per-bucket allowances + the standing allowance + the
 *   projected delta + the missing-evidence list; a READ, zero
 *   journals, zero rows — the tenant's own honest worksheet)
 * - POST   /api/v1/ifrs/ecl/runs — **THE RUN ACT (the engine)** (the
 *   ar.aging feed [D-13] × the evidenced rates → the AR ECL
 *   allowance; **ONE journal per run** through the standing engine —
 *   the charge OR the release vs the standing allowance, never both
 *   [the G-84 shape]; **the BR-113 refusal**: a bucket carrying
 *   exposure without its evidenced rate refuses typed with ZERO
 *   journals; the zero-delta no-op refuses typed — a zero journal
 *   never posts)
 * - GET    /api/v1/ifrs/ecl/runs?status= — the run board (the
 *   append-only ledger's own listing)
 * - GET    /api/v1/ifrs/ecl/runs/:id — the run row (with the matrix
 *   snapshot — the evidenced rate matrix as consumed at run time)
 *
 * THE PROVISIONS-FAMILY MOVEMENT SCHEDULE FEED (ifrs.ecl.manage) —
 * - GET    /api/v1/ifrs/ecl/movements — **THE §2.10 DISCLOSURE
 *   LINKAGE** (the ECL charge/release lines — one per completed run,
 *   with the engine's own journal entry nos; the W-295
 *   ifrs.provision-movements contract renders THIS feed beside the
 *   provision_movements walk; never a second provisions ledger,
 *   never a re-post)
 *
 * THE GATES: every route rides the family flag ifrs.measurements (the
 * 0253-seeded closed catalog — CONSUMED never re-registered) + the
 * 0253-seeded key ifrs.ecl.manage (matrix §3.42: OWNER + ACCOUNTANT —
 * the D-10 tenant-plane accountant-work law; this wave's routes are
 * the key's FIRST consumers). Foreign/unknown ids are 404-shaped
 * (A7 — RLS makes them indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,898 → 1,907 (+9 — this wave's family).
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
import { EclService } from "../application/ecl-service";
import { IFRS_MEASUREMENTS_FEATURE_FLAG } from "./related-party.controller";

/** The 0253-seeded family key (matrix §3.42; CONSUMED never
 * re-registered — the drift 494 stays; this wave's routes are its
 * first consumers). */
export const IFRS_ECL_MANAGE_KEY = "ifrs.ecl.manage";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
const ECL_BUCKET = z.enum(["not_due", "1_30", "31_60", "61_90", "90_plus"]);
const ECL_RUN_STATUS = z.enum(["DRAFT", "COMPLETED", "REFUSED"]);
const ISO_DATE = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO calendar date (YYYY-MM-DD)");
const LOSS_RATE = z.string().regex(/^\d+(\.\d{1,6})?$/, "a decimal 0..100 with at most six decimals");
const EVIDENCE = z.string().trim().min(1).max(2_000);

const createRateSchema = z.object({
  bucket: ECL_BUCKET,
  lossRate: LOSS_RATE,
  sourceEvidence: EVIDENCE,
  effectiveFrom: ISO_DATE,
});

const updateRateSchema = z
  .object({
    lossRate: LOSS_RATE.optional(),
    sourceEvidence: EVIDENCE.optional(),
  })
  .refine((value) => value.lossRate !== undefined || value.sourceEvidence !== undefined, {
    message: "the edit carries its rate and/or its evidence (the effective window never edits)",
  });

const runEclSchema = z.object({
  code: z.string().min(2).max(40),
  asOf: ISO_DATE,
  postingDate: ISO_DATE.optional(),
});

@Controller("api/v1/ifrs/ecl")
export class EclController {
  constructor(@Inject(EclService) private readonly ecl: EclService) {}

  /** **THE AUTHORING ACT** — the evidenced rate lands on the register
   * (the D-05/BR-113 evidence law at the seam; the closed ar.aging
   * bucket vocabulary the D-13 DATA-SLOT law). */
  @Post("rates")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_ECL_MANAGE_KEY)
  async createRate(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = createRateSchema.parse(body);
    return envelope(
      await this.ecl.createRate(identity.userId, {
        bucket: input.bucket,
        lossRate: input.lossRate,
        sourceEvidence: input.sourceEvidence,
        effectiveFrom: input.effectiveFrom,
      }),
    );
  }

  /** The evidenced-rate register board (the bucket filter's own
   * vocabulary floor). */
  @Get("rates")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_ECL_MANAGE_KEY)
  async listRates(@Query("bucket") bucket?: string) {
    return envelope(
      await this.ecl.listRates(
        bucket === undefined || bucket === "" ? undefined : ECL_BUCKET.parse(bucket),
      ),
    );
  }

  /** **THE WORKSHEET READ** (the BR-113 preview — the fold × the
   * rates + the missing-evidence list; zero journals, zero rows). */
  @Get("preview")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_ECL_MANAGE_KEY)
  async preview(@Query("asOf") asOf?: string) {
    return envelope(await this.ecl.previewMatrix(ISO_DATE.parse(asOf ?? "")));
  }

  /** **THE RUN ACT (the engine)** — ONE journal per run (the G-84
   * shape; the charge OR the release, never both); the BR-113 refusal
   * + the zero-delta no-op refuse typed with zero writes. */
  @Post("runs")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_ECL_MANAGE_KEY)
  async run(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = runEclSchema.parse(body);
    return envelope(
      await this.ecl.runEcl(identity.userId, {
        code: input.code,
        asOf: input.asOf,
        ...(input.postingDate === undefined ? {} : { postingDate: input.postingDate }),
      }),
    );
  }

  /** The run board (the status filter's own vocabulary floor). */
  @Get("runs")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_ECL_MANAGE_KEY)
  async listRuns(@Query("status") status?: string) {
    return envelope(
      await this.ecl.listRuns(
        status === undefined || status === "" ? undefined : ECL_RUN_STATUS.parse(status),
      ),
    );
  }

  /** The run row (with the matrix snapshot — the evidenced rate
   * matrix as consumed at run time, every rate's citation riding the
   * snapshot: the BR-113 trail). */
  @Get("runs/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_ECL_MANAGE_KEY)
  async runDetail(@Param("id") id: unknown) {
    return envelope(await this.ecl.getRun(UUID.parse(id)));
  }

  /** The evidenced-rate row. */
  @Get("rates/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_ECL_MANAGE_KEY)
  async rateDetail(@Param("id") id: unknown) {
    return envelope(await this.ecl.getRate(UUID.parse(id)));
  }

  /** The register's own edit act (the D-05 evidence law re-fires at
   * the edit's own moment; the effective window never edits). */
  @Patch("rates/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_ECL_MANAGE_KEY)
  async updateRate(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = updateRateSchema.parse(body);
    return envelope(
      await this.ecl.updateRate(identity.userId, UUID.parse(id), {
        ...(input.lossRate === undefined ? {} : { lossRate: input.lossRate }),
        ...(input.sourceEvidence === undefined ? {} : { sourceEvidence: input.sourceEvidence }),
      }),
    );
  }

  /** **THE PROVISIONS-FAMILY MOVEMENT SCHEDULE FEED** (the §2.10
   * disclosure linkage): the ECL charge/release lines with the
   * engine's own journal entry nos — the W-295
   * ifrs.provision-movements contract's own feed; never a second
   * provisions ledger, never a re-post. */
  @Get("movements")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(IFRS_MEASUREMENTS_FEATURE_FLAG)
  @RequirePermissions(IFRS_ECL_MANAGE_KEY)
  async movements() {
    return envelope(await this.ecl.movementSchedule());
  }
}
