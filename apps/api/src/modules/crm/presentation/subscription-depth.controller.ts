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
// PHASE-068 (W-327 — T-09, CR-44): the subscription-depth family's own
// services — the metered-usage engine (D-07) + the escalation-clause
// engine, and the RENEWED contract-copy flow EXTENDED with the
// repricing input (ContractService.renew — ONE renewal path, never a
// second).
import { UsageService } from "../application/usage-service";
import { EscalationService } from "../application/escalation-service";
import { ContractService } from "../application/contract-service";

/**
 * PHASE-068 (W-327 — T-09, CR-44) — THE SUBSCRIPTION-DEPTH ROUTES (the
 * W-187 credit-scoring placement precedent verbatim: the family lives
 * in the CRM module — the service-contract cluster it extends — while
 * the routes ride the SALES family prefix on the 0270-seeded keys; the
 * graph stays acyclic, crm already imports sales):
 *
 * - POST /api/v1/sales/usage-events — **THE INGESTION ACT** (an UNRATED
 *   metered-usage event lands: contract + the metered fee item + the
 *   event timestamp + the quantity/unit pair; NO price ever rides the
 *   event — the register's own shape, an event can never self-rate)
 * - GET /api/v1/sales/usage-events?contractId=&ratedStatus= — **THE
 *   REGISTER BOARD + THE UNRATED QUEUE** (every UNRATED row carries
 *   its honest reason: awaiting the covering period's billing run ·
 *   the covering plan line is UNPRICED [the HOURLY amount-NULL shape]
 *   · no plan line covers the event · the covering line is already
 *   INVOICED — late usage never re-rates a posted period)
 * - GET /api/v1/sales/usage-events/:id — **THE EVENT READ** (the rated
 *   shape — the rated-line link + rated_at — or its queue reason)
 * - POST /api/v1/sales/contracts/:id/escalation — **THE ESCALATION
 *   AUTHORING** (one effective-dated clause per contract — FIXED_STEP
 *   a % or absolute step at each ANNUAL anniversary or PERIOD boundary
 *   · INDEXED the sourced user-supplied factor, never a fabricated
 *   index number; the act re-prices the PLANNED tail future-only —
 *   posted INVOICED history never rewritten, the D-05 law)
 * - GET /api/v1/sales/contracts/:id/escalation — **THE CLAUSE READ**
 *   (the stored clause + the priced tail fold with each period's landed
 *   ladder step)
 * - POST /api/v1/sales/contracts/:id/renew-with-repricing — **THE
 *   RENEWAL WITH REPRICING** (the shipped RENEWED contract-copy flow
 *   EXTENDED: the copy's prices = the old term's × the escalation
 *   ladder at the new term's start; the original's posted history
 *   untouched; a typed refusal when the contract carries no clause —
 *   never a guessed factor)
 *
 * THE RATING ACT rides the scheduled invoice's billing run (the plan's
 * own binding — usage events → rated lines ON the scheduled invoice):
 * the run's due PLANNED schedule entry IS the priced plan line, its
 * `amount` the unit price, the rated amount = quantity × the line's
 * unit price through the standard invoice arithmetic.
 *
 * THE GATES: every route rides the 0270-seeded family flag
 * sales.subscriptions_depth (the subscription-depth family's
 * closed-catalog flag — business + enterprise, consumed never
 * re-registered) + the 0270-seeded family keys sales.usage.manage /
 * sales.subscriptions.manage (the keys CONSUMED, never re-registered,
 * the drift 512 stays). Foreign/unknown ids are 404-shaped (A7 — RLS
 * makes them indistinguishable).
 *
 * ROUTE_PERMISSIONS 2,014 → 2,020 (+6 — this wave's family band, the
 * dated note at the rows; the standing pin sites re-anchored in the
 * SAME increment).
 */
function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();
const ISO_DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "an ISO date (YYYY-MM-DD)");
const ISO_TIMESTAMP = z.string().regex(
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/,
  "an ISO timestamp (YYYY-MM-DDTHH:mm:ss.sssZ)",
);
const DECIMAL6 = z.string().regex(/^\d+(\.\d{1,6})?$/, "a positive decimal string (≤ 6dp)");
const DECIMAL4 = z.string().regex(/^\d+(\.\d{1,4})?$/, "a positive decimal string (≤ 4dp)");

const ingestSchema = z.object({
  contractId: UUID,
  feeItemId: UUID,
  occurredAt: ISO_TIMESTAMP,
  quantity: DECIMAL6,
  unit: z.string().min(1).max(20),
});

const escalationSchema = z
  .object({
    kind: z.enum(["FIXED_STEP", "INDEXED"]),
    effectiveDate: ISO_DATE,
    cadence: z.enum(["ANNUAL", "PERIOD"]).nullable().optional(),
    stepPercent: DECIMAL6.nullable().optional(),
    stepAmount: DECIMAL4.nullable().optional(),
    indexFactor: DECIMAL6.nullable().optional(),
    indexSource: z.string().min(1).max(200).nullable().optional(),
  })
  .refine(
    (body) => body.kind !== "INDEXED" || (body.indexFactor !== undefined && body.indexSource !== undefined),
    { message: "an INDEXED clause requires its indexFactor + indexSource (the sourced factor — never fabricated)" },
  )
  .refine((body) => body.kind !== "FIXED_STEP" || body.cadence !== undefined, {
    message: "a FIXED_STEP clause requires its cadence (ANNUAL | PERIOD)",
  });

const renewRepriceSchema = z.object({
  startDate: ISO_DATE.nullable().optional(),
  endDate: ISO_DATE.nullable().optional(),
  note: z.string().min(1).max(2000).nullable().optional(),
});

@Controller("api/v1/sales")
export class SubscriptionDepthController {
  constructor(
    @Inject(UsageService) private readonly usage: UsageService,
    @Inject(EscalationService) private readonly escalations: EscalationService,
    @Inject(ContractService) private readonly contracts: ContractService,
  ) {}

  /** **THE INGESTION ACT** — an UNRATED metered-usage event lands. */
  @Post("usage-events")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("sales.subscriptions_depth")
  @RequirePermissions("sales.usage.manage")
  async ingest(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = ingestSchema.parse(body);
    return envelope(
      await this.usage.ingest(identity.userId, {
        contractId: input.contractId,
        feeItemId: input.feeItemId,
        occurredAt: input.occurredAt,
        quantity: input.quantity,
        unit: input.unit,
      }),
    );
  }

  /** **THE REGISTER BOARD + THE UNRATED QUEUE** — the console walk with
   * the honest per-event reason (never a guessed rate — D-07/BR-120). */
  @Get("usage-events")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("sales.subscriptions_depth")
  @RequirePermissions("sales.usage.manage")
  async board(
    @Query("contractId") contractId?: string,
    @Query("ratedStatus") ratedStatus?: string,
    @Query("limit") limit?: string,
  ) {
    const parsedLimit = limit === undefined || limit === "" ? 200 : Number(limit);
    return envelope(
      await this.usage.board({
        ...(contractId === undefined || contractId === "" ? {} : { contractId }),
        ...(ratedStatus === undefined || ratedStatus === "" ? {} : { ratedStatus }),
        limit: Number.isNaN(parsedLimit) ? 200 : Math.min(Math.max(parsedLimit, 1), 500),
      }),
    );
  }

  /** **THE EVENT READ** — the rated shape (the rated-line link +
   * rated_at) or the queue reason. */
  @Get("usage-events/:id")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("sales.subscriptions_depth")
  @RequirePermissions("sales.usage.manage")
  async find(@Param("id") id: unknown) {
    return envelope(await this.usage.find(UUID.parse(id)));
  }

  /** **THE ESCALATION AUTHORING** — the clause lands + the PLANNED tail
   * re-prices from its effective date (future-only; posted history
   * never rewritten). */
  @Post("contracts/:id/escalation")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("sales.subscriptions_depth")
  @RequirePermissions("sales.subscriptions.manage")
  async authorEscalation(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = escalationSchema.parse(body);
    return envelope(
      await this.escalations.author(identity.userId, UUID.parse(id), {
        kind: input.kind,
        effectiveDate: input.effectiveDate,
        cadence: input.cadence ?? null,
        stepPercent: input.stepPercent ?? null,
        stepAmount: input.stepAmount ?? null,
        indexFactor: input.indexFactor ?? null,
        indexSource: input.indexSource ?? null,
      }),
    );
  }

  /** **THE CLAUSE READ** — the stored clause + the priced tail fold. */
  @Get("contracts/:id/escalation")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("sales.subscriptions_depth")
  @RequirePermissions("sales.subscriptions.manage")
  async readEscalation(@Param("id") id: unknown) {
    return envelope(await this.escalations.read(UUID.parse(id)));
  }

  /** **THE RENEWAL WITH REPRICING** — the shipped RENEWED copy flow
   * extended (the copy's prices = the old term's × the escalation
   * ladder at the new term's start; the original untouched). */
  @Post("contracts/:id/renew-with-repricing")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("sales.subscriptions_depth")
  @RequirePermissions("sales.subscriptions.manage")
  async renewWithRepricing(@Req() request: Request, @Param("id") id: unknown, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = renewRepriceSchema.parse(body ?? {});
    return envelope(
      await this.contracts.renew(UUID.parse(id), {
        startDate: input.startDate ?? undefined,
        endDate: input.endDate ?? undefined,
        note: input.note ?? null,
        actorId: identity.userId,
        reprice: true,
      }),
    );
  }
}
