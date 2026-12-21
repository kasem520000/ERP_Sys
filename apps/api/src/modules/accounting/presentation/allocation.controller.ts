/**
 * PHASE-068 (W-320 — T-02, CR-44) — THE ALLOCATION-SCHEDULE ENGINE'S
 * ROUTES (the W-303 combination-controller pattern verbatim — the
 * family's first 068 route family over the 0267 registers):
 *
 * - POST   /api/v1/accounting/allocation-schedules — **THE AUTHORING
 *   ACT** (the register row + the generated period grid land DRAFT +
 *   PENDING in one transaction; the completeness law Σ grid = amount
 *   EXACTLY — the typed refusal otherwise)
 * - GET    /api/v1/accounting/allocation-schedules?status=&sourceDocType=
 *   &sourceDocId= — **THE SCHEDULE BOARD** (the console listing + the
 *   close checklist's own register walk)
 * - GET    /api/v1/accounting/allocation-schedules/:id — the register
 *   row + its period grid (the lines)
 * - GET    /api/v1/accounting/allocation-schedules/:id/progress — the
 *   folded released-vs-remaining read (the balance reports' own feed)
 * - POST   /api/v1/accounting/allocation-schedules/:id/activate — THE
 *   DRAFT → ACTIVE gate (the period-run's scan plane)
 * - POST   /api/v1/accounting/allocation-schedules/:id/retire — THE
 *   RETIRED TERMINAL (an UPDATE never a delete, D-03)
 * - POST   /api/v1/accounting/allocation-schedules/:id/amend — **THE
 *   FUTURE-ONLY AMENDMENT** (BR-118/D-05: the effective period must sit
 *   strictly after the posted-through cursor — the posted grid is
 *   immutable history; the unposted tail re-grids, the amendment posts
 *   nothing itself)
 * - POST   /api/v1/accounting/allocation-schedules/:id/run — **THE
 *   PER-SCHEDULE PERIOD ACT** (the slice posts through the standing
 *   engine, D-04; the replayed period is the typed
 *   SCHEDULE_PERIOD_ALREADY_POSTED rejection, BR-117)
 * - POST   /api/v1/accounting/allocation-runs — **THE PERIOD-RUN
 *   TRIGGER** (the tenant + period sweep: every ACTIVE schedule's
 *   PENDING lines due in the period post exactly once; the concurrent
 *   double-fire is the graceful skip — the billing-run pattern)
 *
 * PHASE-068 (W-322 — T-04, CR-44) — THE REVENUE-RECOGNITION FAMILY
 * (the IFRS-15 five-step operational layer's three routes over the
 * standing engine):
 *
 * - POST   /api/v1/accounting/revenue-recognition — **THE FIVE-STEP
 *   AUTHORING ACT** (one REVENUE_RECOGNITION schedule per act over a
 *   real service contract: step 1 the contract link · step 2 the
 *   obligation-labeled grid lines [the over-time window itself on the
 *   ratably rule] · step 3 the transaction price · step 4 the weights
 *   — Σ the slices = the price EXACTLY · step 5 the standing period-run
 *   posts DR the contract position / CR revenue per slice — the act
 *   computes and never posts, D-04)
 * - GET    /api/v1/accounting/revenue-recognition — **THE RECOGNITION
 *   BOARD** (the REVENUE_RECOGNITION register rows + the per-schedule
 *   step-5 fold — recognized-to-date vs remaining, the tie re-proven
 *   per row)
 * - GET    /api/v1/accounting/revenue-recognition/:id — **THE
 *   FIVE-STEP READ** (the IFRS-15 alignment view + the D-15 048
 *   progress-certificate reconciliation hook — the output-method
 *   consistency, parallel-safe)
 *
 * PHASE-068 (W-323 — T-05, CR-44) — THE PREPAID-EXPENSE FAMILY (the
 * W-321 deferred twin's supplier-side mirror over the standing
 * engine):
 *
 * - GET    /api/v1/accounting/prepaid-balances — **THE COVERAGE
 *   BALANCES READ** (the per-supplier coverage fold: the prepaid
 *   balance Σ scheduled − Σ amortized · the amortized-to-date · the
 *   remaining grid — what amortizes when; the §6.4 acceptance's own
 *   «the coverage balance report tying to the schedule grid» — the
 *   W-330 web board's + the W-331
 *   accounting.deferred-prepaid-balances report contract's own data
 *   plane); the prepaid AUTHORING rides the standing supplier-invoice
 *   line fields (POST /api/v1/purchasing/supplier-invoices —
 *   `lines[].isPrepaid` + `lines[].prepaid`), no new authoring route;
 *   the amortization slices are the W-320 period-run's own act.
 *
 * THE GATES: every route rides the 0270-seeded family flag
 * accounting.accrual_engine (the accrual/deferral family's closed-
 * catalog flag — business + enterprise, consumed never re-registered)
 * + the 0270-seeded keys split by the surface's own plane (matrix
 * §3.44): the authoring family (create/activate/retire/amend) on
 * accounting.schedules.manage · the runs (the per-schedule act + the
 * sweep) on accounting.schedules.post · the reads (the board/row/grid/
 * progress) on accounting.allocation.read. Foreign/unknown ids are
 * 404-shaped (A7 — RLS makes them indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,973 → 1,982 (+9 — this wave's family, the dated
 * note at the rows; the standing count pin re-anchored in the SAME
 * increment) → 1,983 (W-321) → 1,986 (W-322 — the recognition
 * family's three routes, the dated note at the rows; the standing
 * count pin re-anchored in the SAME increment) → 1,987 (W-323 — the
 * prepaid coverage balances read, the dated note at the row; the
 * standing count pin re-anchored in the SAME increment) → 1,994
 * (W-324 — the accrual auto-reversal family's seven routes, the dated
 * note at the rows in route-permissions.ts; the standing count pin
 * re-anchored in the SAME increment).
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
import { AllocationScheduleService } from "../application/allocation-schedule-service";
import { AllocationAmendmentService } from "../application/allocation-amendment-service";
import { AllocationPeriodRunService } from "../application/allocation-period-run-service";
// PHASE-068 (W-321 — T-03, CR-44): the deferred-revenue liability
// balances read service (the §2.2 balance report's own data plane).
import { DeferredBalancesService } from "../application/deferred-balances-service";
// PHASE-068 (W-323 — T-05, CR-44): the prepaid-expense coverage
// balances read service (the coverage balance report's own data plane
// — the deferred twin's supplier-side mirror).
import { PrepaidBalancesService } from "../application/prepaid-balances-service";
// PHASE-068 (W-322 — T-04, CR-44): the revenue-recognition service —
// the IFRS-15 five-step operational layer over the standing engine
// (the performance-obligation model + the recognition authoring + the
// five-step read + the D-15 048 interface hook).
import { RevenueRecognitionService } from "../application/revenue-recognition-service";

/** The 0270-seeded family keys (matrix §3.44; CONSUMED never
 * re-registered — the drift 512 stays). */
export const ACCOUNTING_SCHEDULES_MANAGE_KEY = "accounting.schedules.manage";
export const ACCOUNTING_SCHEDULES_POST_KEY = "accounting.schedules.post";
export const ACCOUNTING_ALLOCATION_READ_KEY = "accounting.allocation.read";
/** The 0270-seeded accrual-family flag (the closed catalog — business +
 * enterprise). */
export const ACCOUNTING_ACCRUAL_ENGINE_FLAG = "accounting.accrual_engine";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
const CODE = z.string().min(2).max(40);
const AMOUNT = z.string().min(1).max(24);
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");
const PERIOD_KEY = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "a monthly period key (YYYY-MM)");

const lineSchema = z.object({
  label: z.string().min(1).max(200),
  labelAr: z.string().min(1).max(200).nullable().optional(),
  weight: z.string().min(1).max(24).optional(),
  units: z.string().min(1).max(24).optional(),
  dueDate: ISO_DATE,
});

const createScheduleSchema = z.object({
  code: CODE,
  name: z.string().min(1).max(160),
  nameAr: z.string().min(1).max(160).nullable().optional(),
  description: z.string().min(1),
  sourceDocType: z.enum([
    "SALES_INVOICE_LINE",
    "SUPPLIER_INVOICE_LINE",
    "SBP_GRANT",
    "GOVERNMENT_GRANT",
    "PROVISION",
    "SERVICE_CONTRACT",
  ]),
  sourceDocId: UUID,
  scheduleKind: z.enum([
    "DEFERRED_REVENUE",
    "REVENUE_RECOGNITION",
    "PREPAID_EXPENSE",
    "SBP_VESTING",
    "GRANT_TIME_RELEASE",
    "PROVISION_TIME_RELEASE",
  ]),
  rule: z.enum([
    "RATABLY_OVER_PERIODS",
    "BY_MILESTONES",
    "BY_DELIVERABLES",
    "STRAIGHT_LINE_UNITS",
  ]),
  amount: AMOUNT,
  startDate: ISO_DATE,
  endDate: ISO_DATE,
  currencyCode: z.string().length(3),
  debitAccountId: UUID,
  creditAccountId: UUID,
  lines: z.array(lineSchema).optional(),
});

const amendScheduleSchema = z.object({
  effectivePeriod: PERIOD_KEY,
  amount: AMOUNT.optional(),
  rule: z
    .enum(["RATABLY_OVER_PERIODS", "BY_MILESTONES", "BY_DELIVERABLES", "STRAIGHT_LINE_UNITS"])
    .optional(),
  lines: z.array(lineSchema).optional(),
});

const runPeriodSchema = z.object({ periodKey: PERIOD_KEY });
const runScheduleSchema = z.object({ periodKey: PERIOD_KEY });

// PHASE-068 (W-322 — T-04, CR-44): the five-step authoring body — the
// contract (step 1) + the obligations (step 2) + the transaction price
// (step 3) + the weights (step 4) + the recognition pattern + the
// posting account pair (the step-5 entry's own routing).
const recognitionObligationSchema = z.object({
  label: z.string().min(1).max(200),
  labelAr: z.string().min(1).max(200).nullable().optional(),
  weight: z.string().min(1).max(24).optional(),
  dueDate: ISO_DATE.optional(),
});
const authorRecognitionSchema = z.object({
  code: CODE,
  name: z.string().min(1).max(160),
  nameAr: z.string().min(1).max(160).nullable().optional(),
  description: z.string().min(1),
  contractId: UUID,
  rule: z.enum(["RATABLY_OVER_PERIODS", "BY_MILESTONES", "BY_DELIVERABLES"]),
  transactionPrice: AMOUNT,
  obligations: z.array(recognitionObligationSchema),
  startDate: ISO_DATE,
  endDate: ISO_DATE,
  currencyCode: z.string().length(3),
  contractAssetAccountId: UUID,
  revenueAccountId: UUID.optional(),
  revenuePurpose: z.enum(["SERVICE_REVENUE", "SALES_REVENUE"]).optional(),
});
const PROGRESS_MEASURED = z.string().regex(/^\d{1}(\.\d{1,6})?$/, "a canonical decimal progress in [0, 1]");

@Controller("api/v1/accounting")
export class AllocationController {
  constructor(
    @Inject(AllocationScheduleService)
    private readonly schedules: AllocationScheduleService,
    @Inject(AllocationAmendmentService)
    private readonly amendments: AllocationAmendmentService,
    @Inject(AllocationPeriodRunService)
    private readonly runs: AllocationPeriodRunService,
    // PHASE-068 (W-321 — T-03): the liability balances fold's own read
    // service (a pure fold over the W-320 register — never a mutated
    // column).
    @Inject(DeferredBalancesService)
    private readonly deferredBalanceService: DeferredBalancesService,
    // PHASE-068 (W-323 — T-05): the coverage balances fold's own read
    // service (a pure fold over the W-320 register — never a mutated
    // column; the deferred twin's supplier-side mirror).
    @Inject(PrepaidBalancesService)
    private readonly prepaidBalanceService: PrepaidBalancesService,
    // PHASE-068 (W-322 — T-04): the IFRS-15 five-step layer's own
    // service (the authoring + the five-step read + the board over the
    // standing engine — never a second authoring or posting path).
    @Inject(RevenueRecognitionService)
    private readonly recognition: RevenueRecognitionService,
  ) {}

  /** **THE AUTHORING ACT** — the register row + the generated period
   * grid (the completeness law at the floor). */
  @Post("allocation-schedules")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_SCHEDULES_MANAGE_KEY)
  async create(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = createScheduleSchema.parse(body);
    return envelope(
      await this.schedules.create(identity.userId, {
        ...input,
        nameAr: input.nameAr ?? null,
        lines: input.lines ?? [],
      }),
    );
  }

  /** **THE SCHEDULE BOARD** (the status + source-document filters ride
   * the register's own vocabulary). */
  @Get("allocation-schedules")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_ALLOCATION_READ_KEY)
  async list(
    @Query("status") status?: string,
    @Query("sourceDocType") sourceDocType?: string,
    @Query("sourceDocId") sourceDocId?: string,
    @Query("limit") limit?: string,
  ) {
    const parsedLimit = z.coerce.number().int().min(1).max(200).optional().parse(limit);
    return envelope(
      await this.schedules.list({
        ...(status === undefined || status === "" ? {} : { status }),
        ...(sourceDocType === undefined || sourceDocType === "" ? {} : { sourceDocType }),
        ...(sourceDocId === undefined || sourceDocId === "" ? {} : { sourceDocId }),
        ...(parsedLimit === undefined ? {} : { limit: parsedLimit }),
      }),
    );
  }

  /** The register row + its period grid (A7: unknown and foreign ids
   * render identically under RLS). */
  @Get("allocation-schedules/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_ALLOCATION_READ_KEY)
  async get(@Param("id") id: unknown) {
    return envelope(await this.schedules.get(UUID.parse(id)));
  }

  /** The folded released-vs-remaining read (the balance reports' + the
   * close checklist's own feed — never a mutated column). */
  @Get("allocation-schedules/:id/progress")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_ALLOCATION_READ_KEY)
  async progress(@Param("id") id: unknown) {
    return envelope(await this.schedules.progress(UUID.parse(id)));
  }

  /** THE DRAFT → ACTIVE GATE (the period-run's scan plane; the
   * completeness law re-proven over the LIVE grid). */
  @Post("allocation-schedules/:id/activate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_SCHEDULES_MANAGE_KEY)
  async activate(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.schedules.activate(identity.userId, UUID.parse(id)));
  }

  /** THE RETIRED TERMINAL (an UPDATE never a delete, D-03). */
  @Post("allocation-schedules/:id/retire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_SCHEDULES_MANAGE_KEY)
  async retire(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.schedules.retire(identity.userId, UUID.parse(id)));
  }

  /** **THE FUTURE-ONLY AMENDMENT (BR-118/D-05)** — the unposted tail
   * re-grids from the effective period; the posted grid is immutable
   * history; the amendment posts nothing itself. */
  @Post("allocation-schedules/:id/amend")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_SCHEDULES_MANAGE_KEY)
  async amend(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = amendScheduleSchema.parse(body);
    return envelope(
      await this.amendments.amend(identity.userId, UUID.parse(id), {
        effectivePeriod: input.effectivePeriod,
        ...(input.amount === undefined ? {} : { amount: input.amount }),
        ...(input.rule === undefined ? {} : { rule: input.rule }),
        ...(input.lines === undefined ? {} : { lines: input.lines }),
      }),
    );
  }

  /** **THE PER-SCHEDULE PERIOD ACT** — the slice posts through the
   * standing engine (D-04); the replayed period is the BR-117 typed
   * rejection. */
  @Post("allocation-schedules/:id/run")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_SCHEDULES_POST_KEY)
  async runSchedule(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = runScheduleSchema.parse(body ?? {});
    return envelope(
      await this.runs.runSchedulePeriod(identity.userId, UUID.parse(id), input.periodKey),
    );
  }

  /** **THE PERIOD-RUN TRIGGER** — the tenant + period sweep (each due
   * slice posts exactly once; the concurrent double-fire the graceful
   * skip — the billing-run pattern). */
  @Post("allocation-runs")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_SCHEDULES_POST_KEY)
  async runPeriod(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = runPeriodSchema.parse(body ?? {});
    return envelope(
      await this.runs.runPeriod({ periodKey: input.periodKey, actorId: identity.userId }),
    );
  }

  /** PHASE-068 (W-321 — T-03, CR-44): **THE LIABILITY BALANCES READ** —
   * the §2.2 deferred-revenue balance report's own data plane: the
   * per-customer/contract fold (the deferred balance Σ scheduled −
   * Σ released · the released-to-date · the remaining grid — what
   * releases when) over the POSTED deferred invoice lines' linked
   * DEFERRED_REVENUE schedules. The tie Σ released + Σ remaining =
   * the schedule amount EXACTLY is re-proven per schedule at the read
   * (the W-320 completeness law; an anomaly is the typed integrity
   * refusal, never a fabricated balance). The W-330 web board + the
   * W-331 `accounting.deferred-prepaid-balances` report contract
   * consume this same projection. ROUTE_PERMISSIONS 1,982 → 1,983
   * (this wave's one route, the dated note at the row; the standing
   * count pin re-anchored in the SAME increment). */
  @Get("deferred-balances")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_ALLOCATION_READ_KEY)
  async deferredBalances(
    @Query("customerId") customerId?: string,
    @Query("contractId") contractId?: string,
    @Query("limit") limit?: string,
  ) {
    const parsedLimit = z.coerce.number().int().min(1).max(500).optional().parse(limit);
    return envelope(
      await this.deferredBalanceService.balances({
        ...(customerId === undefined || customerId === ""
          ? {}
          : { customerId: UUID.parse(customerId) }),
        ...(contractId === undefined || contractId === ""
          ? {}
          : { contractId: UUID.parse(contractId) }),
        ...(parsedLimit === undefined ? {} : { limit: parsedLimit }),
      }),
    );
  }

  /** PHASE-068 (W-323 — T-05, CR-44): **THE COVERAGE BALANCES READ** —
   * the prepaid-expense coverage balance report's own data plane: the
   * per-supplier fold (the prepaid balance Σ scheduled − Σ amortized ·
   * the amortized-to-date · the remaining grid — what amortizes when)
   * over the POSTED prepaid supplier-invoice lines' linked
   * PREPAID_EXPENSE schedules (each row carrying its own coverage
   * window). The tie Σ amortized + Σ remaining = the schedule amount
   * EXACTLY is re-proven per schedule at the read (the W-320
   * completeness law; an anomaly is the typed integrity refusal, never
   * a fabricated balance). The W-330 web board + the W-331
   * accounting.deferred-prepaid-balances report contract consume this
   * same projection. The prepaid authoring rides the standing
   * supplier-invoice line fields (the W-321 precedent — no new
   * authoring route); the amortization slices are the W-320
   * period-run's own act. ROUTE_PERMISSIONS 1,986 → 1,987 (this wave's
   * one route, the dated note at the row; the standing count pin
   * re-anchored in the SAME increment). */
  @Get("prepaid-balances")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_ALLOCATION_READ_KEY)
  async prepaidBalances(
    @Query("supplierId") supplierId?: string,
    @Query("limit") limit?: string,
  ) {
    const parsedLimit = z.coerce.number().int().min(1).max(500).optional().parse(limit);
    return envelope(
      await this.prepaidBalanceService.balances({
        ...(supplierId === undefined || supplierId === ""
          ? {}
          : { supplierId: UUID.parse(supplierId) }),
        ...(parsedLimit === undefined ? {} : { limit: parsedLimit }),
      }),
    );
  }

  // -- PHASE-068 (W-322 — T-04, CR-44): THE REVENUE-RECOGNITION FAMILY -
  //    the IFRS-15 five-step operational layer's three routes over the
  //    standing engine.

  /** **THE FIVE-STEP AUTHORING ACT** — one REVENUE_RECOGNITION schedule
   * per act over a real service contract: step 1 the contract (the
   * source link, floored REAL) · step 2 the obligations (the
   * obligation-labeled grid lines; the over-time window itself on the
   * ratably rule) · step 3 the transaction price (the amount) · step 4
   * the allocation (the weights — Σ the slices = the price EXACTLY,
   * the completeness law) · step 5 the recognition (the standing
   * period-run posts DR the contract position / CR revenue per slice,
   * D-04 — this act computes and never posts). */
  @Post("revenue-recognition")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_SCHEDULES_MANAGE_KEY)
  async authorRecognition(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = authorRecognitionSchema.parse(body);
    return envelope(
      await this.recognition.author(identity.userId, {
        ...input,
        nameAr: input.nameAr ?? null,
        ...(input.revenueAccountId === undefined ? {} : { revenueAccountId: input.revenueAccountId }),
      }),
    );
  }

  /** **THE RECOGNITION BOARD** — the REVENUE_RECOGNITION register rows
   * (the status + contract filters) + the per-schedule step-5 fold
   * (the recognized-to-date vs the remaining, the tie re-proven per
   * row) — the W-330 web board's own data plane. */
  @Get("revenue-recognition")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_ALLOCATION_READ_KEY)
  async recognitionBoard(
    @Query("status") status?: string,
    @Query("contractId") contractId?: string,
    @Query("limit") limit?: string,
  ) {
    const parsedLimit = z.coerce.number().int().min(1).max(200).optional().parse(limit);
    return envelope(
      await this.recognition.board({
        ...(status === undefined || status === "" ? {} : { status }),
        ...(contractId === undefined || contractId === ""
          ? {}
          : { contractId: UUID.parse(contractId) }),
        ...(parsedLimit === undefined ? {} : { limit: parsedLimit }),
      }),
    );
  }

  /** **THE FIVE-STEP READ** — the IFRS-15 alignment view (the contract ·
   * the obligations · the transaction price · the allocation tie · the
   * recognition fold) + the D-15 048 interface hook: the optional
   * `progressPeriodKey` + `progressMeasured` query pair carries a
   * PHASE-048 progress-certificate measurement, reconciled against the
   * schedule's own recognized-to-date (the output-method consistency —
   * a tie renders the reconciled view, a disagreement the typed
   * refusal; absent, the schedule's own grid stands — parallel-safe,
   * never a blocker). */
  @Get("revenue-recognition/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_ALLOCATION_READ_KEY)
  async recognitionFiveStep(
    @Param("id") id: unknown,
    @Query("progressPeriodKey") progressPeriodKey?: string,
    @Query("progressMeasured") progressMeasured?: string,
  ) {
    const certificate =
      progressPeriodKey === undefined && progressMeasured === undefined
        ? undefined
        : {
            periodKey: PERIOD_KEY.parse(progressPeriodKey),
            measuredProgress: PROGRESS_MEASURED.parse(progressMeasured),
          };
    return envelope(await this.recognition.fiveStep(UUID.parse(id), certificate));
  }
}
