/**
 * PHASE-068 (W-324 — T-06, CR-44) — THE ACCRUAL AUTO-REVERSAL ENGINE'S
 * ROUTES (the W-320 allocation-controller pattern verbatim — the
 * recurring_journals machinery extended with the auto-reversal pair,
 * the master plan's W-324 row: «the `recurring_journals` extension (the
 * auto-reversal pair — accrue at close, reverse first day of the next
 * period, D-06/BR-119) + the period-close checklist integration + the
 * approval path from DRAFT (the existing approval machinery) + the API
 * + the specs»):
 *
 * - POST   /api/v1/accounting/accruals — **THE ACCRUAL-TEMPLATE
 *   AUTHORING ACT** (a standing recurring_journals row carrying the
 *   0267 §3 auto-reversal pair columns: reversal_mode AT_CLOSE +
 *   accrual_kind + the MONTHLY cadence + the balanced template lines —
 *   Σ DR = Σ CR, the mirror law's own floor)
 * - GET    /api/v1/accounting/accruals?status= — **THE ACCRUAL
 *   REGISTER BOARD** (the AT_CLOSE template walk + the pair state —
 *   the close checklist's own register feed)
 * - GET    /api/v1/accounting/accruals/close-checklist?periodKey= —
 *   **THE CLOSE-CHECKLIST SECTION READ** (§2.9's «what released, what
 *   remains, what reverses tomorrow» fold: the pending templates · the
 *   generated accruals [DRAFT · awaiting approval · posted] · the
 *   reversals scheduled for tomorrow's period + the overdue catch-up)
 * - POST   /api/v1/accounting/accruals/:id/generate — **THE
 *   PER-TEMPLATE ACCRUE-AT-CLOSE ACT** (the accrual DRAFT through the
 *   standing recurring machinery — it then rides the EXISTING approval
 *   path from DRAFT: the standing submit → approve → post lifecycle;
 *   the replay is the typed BR-119 rejection)
 * - POST   /api/v1/accounting/accrual-runs — **THE CLOSE-RUN SWEEP**
 *   (the tenant + period: every ACTIVE AT_CLOSE template due in the
 *   period generates its accrual DRAFT exactly once; the concurrent
 *   double-fire the graceful skip — the contract_invoices pattern)
 * - POST   /api/v1/accounting/accruals/:id/reverse — **THE
 *   PER-TEMPLATE PERIOD-START REVERSAL ACT** (the exact mirror of the
 *   template's prior-period accrual — debits ↔ credits, Σ DR = Σ CR —
 *   posted at the first day of the run period through the standing
 *   engine, D-04; the replay + the orphan are the typed BR-119
 *   rejections)
 * - POST   /api/v1/accounting/accrual-reversal-runs — **THE
 *   PERIOD-START REVERSAL RUN** (every owed reversal posts exactly
 *   once paired with its POSTED accrual; the fresh orphans are listed
 *   blocked — the reversal NEVER posts without its accrual)
 *
 * THE APPROVAL PATH (§2.5's own letter): the accrual DRAFT rides the
 * EXISTING machinery — POST /journal-entries/:id/submit → /approve →
 * /post (the standing lifecycle + the BR-034 policies), carried
 * byte-identically, never re-implemented here.
 *
 * THE GATES: every route rides the 0270-seeded family flag
 * accounting.accrual_engine (the accrual/deferral family's
 * closed-catalog flag — business + enterprise, consumed never
 * re-registered) + the 0270-seeded keys split by the surface's own
 * plane (matrix §3.44): the authoring on accounting.accruals.manage ·
 * the runs (the accrue-at-close act + the sweep + the reversal act +
 * the reversal sweep) on accounting.schedules.post · the reads (the
 * board + the checklist section) on accounting.allocation.read.
 * Foreign/unknown ids are 404-shaped (A7 — RLS makes them
 * indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,987 → 1,994 (+7 — this wave's family, the dated
 * note at the rows; the standing count pin re-anchored in the SAME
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
// PHASE-068 (W-324 — T-06): the accrual auto-reversal engine's own
// service (the recurring_journals machinery extended, never
// re-implemented).
import { AccrualService } from "../application/accrual-service";

/** The 0270-seeded family keys (matrix §3.44; CONSUMED never
 * re-registered — the drift 512 stays). */
const ACCOUNTING_ACCRUALS_MANAGE_KEY = "accounting.accruals.manage";
const ACCOUNTING_SCHEDULES_POST_KEY = "accounting.schedules.post";
const ACCOUNTING_ALLOCATION_READ_KEY = "accounting.allocation.read";
/** The 0270-seeded accrual-family flag (the closed catalog — business +
 * enterprise). */
const ACCOUNTING_ACCRUAL_ENGINE_FLAG = "accounting.accrual_engine";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");
const PERIOD_KEY = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "a monthly period key (YYYY-MM)");
const AMOUNT = z.string().regex(/^\d{1,15}(\.\d{1,4})?$/, "decimal string");

/** The standing recurring-journal template line shape (carried
 * verbatim — never re-shaped). */
const lineSchema = z.object({
  accountId: z.string().uuid(),
  direction: z.enum(["DEBIT", "CREDIT"]),
  amount: AMOUNT,
  partnerId: z.string().uuid().nullish(),
  itemId: z.string().uuid().nullish(),
  costCenterId: z.string().uuid().nullish(),
  projectId: z.string().uuid().nullish(),
  taxCodeId: z.string().uuid().nullish(),
  memo: z.string().min(1).max(500).nullish(),
  memoAr: z.string().min(1).max(500).nullish(),
});

const authorAccrualSchema = z.object({
  name: z.string().min(1).max(200),
  // The monthly accrual cadence (L1-05's own convention — the pair's
  // close/period machinery is the monthly calendar grid).
  schedule: z.literal("MONTHLY"),
  accrualKind: z.enum(["EXPENSE_ACCRUAL", "REVENUE_ACCRUAL", "OTHER"]),
  startDate: ISO_DATE,
  endDate: ISO_DATE.nullish(),
  nextRunDate: ISO_DATE,
  amountPolicy: z.enum(["FIXED", "RE_ENTER"]),
  lines: z.array(lineSchema).min(2),
});

const periodRunSchema = z.object({ periodKey: PERIOD_KEY });
const actPeriodSchema = z.object({ periodKey: PERIOD_KEY });

@Controller("api/v1/accounting")
export class AccrualController {
  constructor(
    @Inject(AccrualService) private readonly accruals: AccrualService,
  ) {}

  /** **THE ACCRUAL-TEMPLATE AUTHORING ACT** — a standing
   * recurring_journals row carrying the auto-reversal pair columns
   * (reversal_mode AT_CLOSE + accrual_kind + the balanced monthly
   * template — the mirror law's own floor). */
  @Post("accruals")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_ACCRUALS_MANAGE_KEY)
  async author(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = authorAccrualSchema.parse(body);
    return envelope(
      await this.accruals.author(identity.userId, {
        name: input.name,
        schedule: input.schedule,
        accrualKind: input.accrualKind,
        startDate: input.startDate,
        endDate: input.endDate ?? null,
        nextRunDate: input.nextRunDate,
        amountPolicy: input.amountPolicy,
        lines: input.lines.map((line) => ({
          accountId: line.accountId,
          direction: line.direction,
          amount: line.amount,
          partnerId: line.partnerId ?? null,
          itemId: line.itemId ?? null,
          costCenterId: line.costCenterId ?? null,
          projectId: line.projectId ?? null,
          taxCodeId: line.taxCodeId ?? null,
          memo: line.memo ?? null,
          memoAr: line.memoAr ?? null,
        })),
      }),
    );
  }

  /** **THE ACCRUAL REGISTER BOARD** — the AT_CLOSE template walk + the
   * pair state (the close checklist's own register feed). */
  @Get("accruals")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_ALLOCATION_READ_KEY)
  async board(@Query("status") status?: string) {
    return envelope(
      await this.accruals.board({
        ...(status === undefined || status === "" ? {} : { status }),
      }),
    );
  }

  /** **THE CLOSE-CHECKLIST SECTION READ** — the accrual/deferral close
   * section's own data plane (§2.9's «what released, what remains, what
   * reverses tomorrow»): the pending templates · the generated accruals
   * (DRAFT · awaiting approval · posted) · the reversals scheduled for
   * tomorrow's period + the overdue catch-up board. */
  @Get("accruals/close-checklist")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_ALLOCATION_READ_KEY)
  async closeChecklist(@Query("periodKey") periodKey?: string) {
    return envelope(await this.accruals.closeChecklistSection(PERIOD_KEY.parse(periodKey)));
  }

  /** **THE PER-TEMPLATE ACCRUE-AT-CLOSE ACT** — the accrual DRAFT
   * through the standing recurring machinery; it then rides the
   * EXISTING approval path from DRAFT (the standing lifecycle). The
   * replay is the typed BR-119 rejection naming the standing draft. */
  @Post("accruals/:id/generate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_SCHEDULES_POST_KEY)
  async generate(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = actPeriodSchema.parse(body ?? {});
    return envelope(
      await this.accruals.generateAccrualForPeriod(identity.userId, UUID.parse(id), input.periodKey),
    );
  }

  /** **THE CLOSE-RUN SWEEP (accrue at close)** — the tenant + period
   * run: every ACTIVE AT_CLOSE template due in the period generates
   * its accrual DRAFT exactly once; the concurrent double-fire the
   * graceful skip. */
  @Post("accrual-runs")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_SCHEDULES_POST_KEY)
  async runClose(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = periodRunSchema.parse(body ?? {});
    return envelope(
      await this.accruals.runAccrualClose({ periodKey: input.periodKey, actorId: identity.userId }),
    );
  }

  /** **THE PER-TEMPLATE PERIOD-START REVERSAL ACT** — the exact mirror
   * of the template's prior-period accrual, posted at the first day of
   * the run period through the standing engine (D-04); the replay +
   * the orphan are the typed BR-119 rejections. */
  @Post("accruals/:id/reverse")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_SCHEDULES_POST_KEY)
  async reverse(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = actPeriodSchema.parse(body ?? {});
    return envelope(
      await this.accruals.reverseAccrualForPeriod(identity.userId, UUID.parse(id), input.periodKey),
    );
  }

  /** **THE PERIOD-START REVERSAL RUN** — every owed reversal posts
   * exactly once paired with its POSTED accrual (the through-history
   * scan keeps the missed pairs caught, never stranded); the fresh
   * orphans are listed blocked — the reversal NEVER posts without its
   * accrual. */
  @Post("accrual-reversal-runs")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(ACCOUNTING_ACCRUAL_ENGINE_FLAG)
  @RequirePermissions(ACCOUNTING_SCHEDULES_POST_KEY)
  async runReversals(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = periodRunSchema.parse(body ?? {});
    return envelope(
      await this.accruals.runAccrualReversals({ periodKey: input.periodKey, actorId: identity.userId }),
    );
  }
}
