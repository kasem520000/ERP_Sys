/**
 * PHASE-068 (W-325 — T-07, CR-44) — THE GENERIC RECURRING SALES-INVOICE
 * ENGINE'S ROUTES (the W-324 accrual-controller pattern verbatim — the
 * master plan's W-325 row: «the generic recurring sales-invoice
 * templates (customer, lines, cycle, validity — not tied to a service
 * contract) + the generation runs idempotent per period key (the
 * `contract_invoices` precedent generalized; concurrent double-fire a
 * graceful skip) + the API + the specs»):
 *
 * - POST   /api/v1/sales/recurring-invoices — **THE AUTHORING ACT**
 *   (the register lands DRAFT: customer, lines payload [the same line
 *   shape the invoice authoring consumes, minus the one-shot links],
 *   cycle [DAILY/WEEKLY/MONTHLY/QUARTERLY/YEARLY], validity, currency;
 *   the next_run cursor through the house calendar law)
 * - GET    /api/v1/sales/recurring-invoices?status=&customerId= —
 *   **THE REGISTER BOARD** (the console walk + the customer probe)
 * - GET    /api/v1/sales/recurring-invoices/:id — the template + its
 *   own run history (the register row's board)
 * - POST   /api/v1/sales/recurring-invoices/:id/activate — **THE
 *   DRAFT → ACTIVE GATE** (the sweep's scan plane opens)
 * - POST   /api/v1/sales/recurring-invoices/:id/pause — **THE PAUSE**
 *   (stops FUTURE generations, never the standing ledger)
 * - POST   /api/v1/sales/recurring-invoices/:id/resume — the pause's
 *   counterpart (the missed periods catch up on the next sweep)
 * - POST   /api/v1/sales/recurring-invoices/:id/retire — **THE RETIRED
 *   TERMINAL** (an UPDATE never a delete, D-03)
 * - POST   /api/v1/sales/recurring-invoices/:id/run — **THE
 *   SINGLE-TEMPLATE RUN** (the template's due periods fired through the
 *   standard authoring path, each exactly once; the replay's standing
 *   rows surface as the graceful SKIPPED verdicts naming their invoices)
 * - POST   /api/v1/sales/recurring-invoice-runs — **THE TENANT SWEEP**
 *   (every ACTIVE template due at asOf — the catch-up loop fires every
 *   missed period in order; the concurrent double-fire the graceful
 *   skip, the `contract_invoices` pattern generalized on the runs
 *   ledger)
 * - GET    /api/v1/sales/recurring-invoice-runs?templateId=&outcome= —
 *   **THE RUNS BOARD** (the append-only ledger walk — the generation
 *   history + the failure watch)
 *
 * THE GENERATION LAW: every generated invoice rides the STANDARD
 * authoring service (`SalesInvoiceService.create`) — a DRAFT, which
 * then follows the normal posting/approval chain (the engine monopoly
 * untouched); the runs ledger's unique floor (one row per
 * (template, period_key) EVER) is the exactly-once gate.
 *
 * THE GATES: every route rides the 0270-seeded family flag
 * sales.recurring_billing (the recurring-commerce family's closed-
 * catalog flag — business + enterprise, consumed never re-registered)
 * + the 0270-seeded family key sales.recurring.manage (the sales
 * namespace's own convention: the register's reads and acts ride the
 * family key — matrix §3.44; the keys CONSUMED, never re-registered,
 * the drift 512 stays). Foreign/unknown ids are 404-shaped (A7 — RLS
 * makes them indistinguishable).
 *
 * ROUTE_PERMISSIONS 1,994 → 2,004 (+10 — this wave's family, the dated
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
// PHASE-068 (W-325 — T-07, CR-44): the generic recurring sales-invoice
// engine's own service (the register + the generation runs — the
// `contract_invoices` idempotency precedent generalized over the 0268
// registers, never duplicated).
import { RecurringInvoiceService } from "../application/recurring-invoice-service";

/** The 0270-seeded family key (matrix §3.44; CONSUMED never
 * re-registered — the drift 512 stays). */
const SALES_RECURRING_MANAGE_KEY = "sales.recurring.manage";
/** The 0270-seeded recurring-commerce family flag (the closed catalog —
 * business + enterprise). */
const SALES_RECURRING_BILLING_FLAG = "sales.recurring_billing";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
const CODE = z.string().min(1).max(40);
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");

/** The template line — **the same line shape the invoice authoring
 * consumes**, minus the one-shot links (the copy-document floor's own
 * law: a recurring line is the durable charge — the fresh document
 * re-runs every authoring floor at generation). */
const lineSchema = z.object({
  itemId: UUID.nullable(),
  accountId: UUID.nullable(),
  description: z.string().min(1).max(500).nullable(),
  descriptionAr: z.string().min(1).max(500).nullable(),
  qty: z.string().regex(/^\d+(\.\d{1,6})?$/, "a positive decimal string (≤ 6dp)"),
  unitPrice: z.string().regex(/^\d+(\.\d{1,6})?$/, "a non-negative decimal string (≤ 6dp)"),
  discountAmount: z.string().min(1).max(24).nullable(),
  taxCodeId: UUID.nullable(),
  note: z.string().min(1).max(1000).nullable(),
});

const authorTemplateSchema = z.object({
  code: CODE,
  name: z.string().min(1).max(160),
  nameAr: z.string().min(1).max(160).nullable().optional(),
  customerId: UUID,
  cycle: z.enum(["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"]),
  startDate: ISO_DATE,
  endDate: ISO_DATE.nullable().optional(),
  nextRunDate: ISO_DATE.nullable().optional(),
  currencyCode: z.string().length(3),
  lines: z.array(lineSchema).min(1),
});

const runSchema = z.object({ asOf: ISO_DATE.nullable().optional() });

@Controller("api/v1/sales")
export class RecurringInvoicesController {
  constructor(
    @Inject(RecurringInvoiceService) private readonly recurring: RecurringInvoiceService,
  ) {}

  /** **THE AUTHORING ACT** — the register lands DRAFT (customer, lines,
   * cycle, validity, currency; the next_run cursor through the house
   * calendar law). */
  @Post("recurring-invoices")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_RECURRING_MANAGE_KEY)
  async author(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = authorTemplateSchema.parse(body);
    return envelope(
      await this.recurring.author(identity.userId, {
        code: input.code,
        name: input.name,
        nameAr: input.nameAr ?? null,
        customerId: input.customerId,
        cycle: input.cycle,
        startDate: input.startDate,
        endDate: input.endDate ?? null,
        nextRunDate: input.nextRunDate ?? null,
        lines: input.lines.map((line) => ({
          itemId: line.itemId,
          accountId: line.accountId,
          description: line.description,
          descriptionAr: line.descriptionAr,
          qty: line.qty,
          unitPrice: line.unitPrice,
          discountAmount: line.discountAmount,
          taxCodeId: line.taxCodeId,
          note: line.note,
        })),
        currencyCode: input.currencyCode,
      }),
    );
  }

  /** **THE REGISTER BOARD** — the console walk (the status + customer
   * filters riding the register's own vocabulary). */
  @Get("recurring-invoices")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_RECURRING_MANAGE_KEY)
  async board(@Query("status") status?: string, @Query("customerId") customerId?: string) {
    return envelope(
      await this.recurring.board({
        ...(status === undefined || status === "" ? {} : { status }),
        ...(customerId === undefined || customerId === "" ? {} : { customerId }),
      }),
    );
  }

  /** **THE TEMPLATE READ** — the register row + its own run history. */
  @Get("recurring-invoices/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_RECURRING_MANAGE_KEY)
  async find(@Param("id") id: unknown) {
    return envelope(await this.recurring.findWithRuns(UUID.parse(id)));
  }

  /** **THE DRAFT → ACTIVE GATE** — the sweep's scan plane opens. */
  @Post("recurring-invoices/:id/activate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_RECURRING_MANAGE_KEY)
  async activate(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.recurring.activate(identity.userId, UUID.parse(id)));
  }

  /** **THE PAUSE** — stops FUTURE generations (never the standing
   * ledger; the due cursor keeps its place). */
  @Post("recurring-invoices/:id/pause")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_RECURRING_MANAGE_KEY)
  async pause(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.recurring.pause(identity.userId, UUID.parse(id)));
  }

  /** **THE RESUME** — the paused template's due cursor re-enters the
   * scan plane (the missed periods catch up on the next sweep). */
  @Post("recurring-invoices/:id/resume")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_RECURRING_MANAGE_KEY)
  async resume(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.recurring.resume(identity.userId, UUID.parse(id)));
  }

  /** **THE RETIRED TERMINAL** — an UPDATE, never a delete (D-03). */
  @Post("recurring-invoices/:id/retire")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_RECURRING_MANAGE_KEY)
  async retire(@Req() request: Request, @Param("id") id: unknown) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.recurring.retire(identity.userId, UUID.parse(id)));
  }

  /** **THE SINGLE-TEMPLATE RUN** — the template's due periods fired
   * through the standard authoring path, each exactly once (the
   * replay's standing rows surface as the graceful SKIPPED verdicts
   * naming their invoices — never a duplicate document). */
  @Post("recurring-invoices/:id/run")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_RECURRING_MANAGE_KEY)
  async run(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = runSchema.parse(body ?? {});
    return envelope(
      await this.recurring.runTemplate(identity.userId, UUID.parse(id), input.asOf ?? undefined),
    );
  }

  /** **THE TENANT SWEEP** — every ACTIVE template due at asOf (the
   * catch-up loop fires every missed period in order; the concurrent
   * double-fire the graceful skip on the runs ledger — the
   * `contract_invoices` pattern generalized). */
  @Post("recurring-invoice-runs")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_RECURRING_MANAGE_KEY)
  async sweep(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = runSchema.parse(body ?? {});
    return envelope(
      await this.recurring.runSweep({ asOf: input.asOf ?? undefined, actorId: identity.userId }),
    );
  }

  /** **THE RUNS BOARD** — the append-only ledger walk (the generation
   * history + the failure watch; the outcome + template filters riding
   * the 0268 CHECK vocabulary). */
  @Get("recurring-invoice-runs")
  @HttpCode(HttpStatus.OK)
  @RequireFeature(SALES_RECURRING_BILLING_FLAG)
  @RequirePermissions(SALES_RECURRING_MANAGE_KEY)
  async runs(
    @Query("templateId") templateId?: string,
    @Query("outcome") outcome?: string,
    @Query("limit") limit?: string,
  ) {
    const parsedLimit = limit === undefined || limit === "" ? undefined : Number(limit);
    return envelope(
      await this.recurring.runsBoard({
        ...(templateId === undefined || templateId === "" ? {} : { templateId }),
        ...(outcome === undefined || outcome === "" ? {} : { outcome }),
        ...(parsedLimit === undefined || Number.isNaN(parsedLimit) ? {} : { limit: parsedLimit }),
      }),
    );
  }
}
