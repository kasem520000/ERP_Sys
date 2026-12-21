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
// PHASE-068 (W-328 — T-10, CR-44): the IFRS-15 contract-balance
// derivation engine — the recognized-vs-billed fold + the append-only
// computation stamps (D-03) + the RPO disclosure fold + the D-15 048
// certificate hook (the W-322 surfaces consumed read-only).
import { ContractBalancesService } from "../application/contract-balances-service";

/**
 * PHASE-068 (W-328 — T-10, CR-44) — THE CONTRACT-BALANCES ROUTES (the
 * W-327 subscription-depth placement precedent verbatim: the family
 * lives in the CRM module — the service-contract cluster it derives
 * over — while the routes ride the SALES family prefix on the
 * 0270-seeded keys; the credit-scoring mixed-family precedent too):
 *
 * - POST /api/v1/sales/contract-balance-runs — **THE DERIVATION RUN**
 *   (the bounded per-tenant computation at an as-of date: per contract,
 *   recognized = Σ the obligation schedules' POSTED slices through the
 *   as-of period [the W-322 recognition grids + the W-321 deferred
 *   release grids — the L2-17 substrate] · billed = Σ the contract's
 *   POSTED invoices' net through the as-of date [the crm cluster's own
 *   fold, consumed read-only] · the classification: CONTRACT_ASSET when
 *   recognized > billed [L2-14] · CONTRACT_LIABILITY when billed >
 *   recognized [L2-17] · the zero case stamps NOTHING — the nil
 *   position disclosed honestly; THE APPEND-ONLY COMPUTATION STAMPS
 *   [D-03]: a new stamped row per run, a re-computation for the same
 *   (contract, as-of) a FRESH stamp — the register IS the history, the
 *   reads idempotent per (contract, as-of) with the latest stamp
 *   deterministically winning] + the D-15 048 progress certificates
 *   honored through the W-322 hook — the output-method consistency
 *   [L2-15]: a tie renders the honored certificate into the stamp's
 *   computation jsonb, a disagreement the typed
 *   PROGRESS_CERTIFICATE_MISMATCH refusal, fail-closed, zero stamps)
 * - GET /api/v1/sales/contract-balances?asOf=&contractId=&balanceKind=
 *   — **THE BALANCE REGISTER BOARD** (the latest stamp per contract —
 *   at the requested as-of the historical position, else the latest
 *   computed; the contract-asset/liability console walk)
 * - GET /api/v1/sales/contract-balances/:contractId — **THE DERIVATION
 *   HISTORY WALK** (one contract's stamps, as_of and computed_at
 *   ordered — the register's own audit trail; A7-shaped not-found for a
 *   contract with no stamps)
 * - GET /api/v1/sales/rpo-disclosure?contractId= — **THE RPO DISCLOSURE
 *   READ** (the transaction price allocated to UNSATISFIED obligations
 *   with the expected timing — the pending grid's own remaining ladder;
 *   the sales.rpo-disclosure report contract's + the W-330 web board's
 *   own data plane)
 *
 * THE GATES: every route rides the 0270-seeded family flag
 * accounting.accrual_engine (the accrual/deferral family's closed-
 * catalog flag — the derivation consumes that family's allocation
 * registers, consumed never re-registered) + the 0270-seeded keys
 * split by the surface's own plane: the reads (the board + the history
 * walk + the RPO disclosure) on sales.contract-balances.read — the
 * 0270-seeded disclosure pure-read key's FIRST consumers (matrix
 * §3.44: OWNER + ACCOUNTANT + VIEWER) · the run on
 * accounting.schedules.post (the family's runs plane — the W-320
 * period-run + the W-324 accrue/reversal runs' own key, the W-324
 * run-route precedent). Foreign/unknown ids are 404-shaped (A7 — RLS
 * makes them indistinguishable).
 *
 * ROUTE_PERMISSIONS 2,020 → 2,024 (+4 — this wave's family band, the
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
const PERIOD_KEY = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "a monthly period key (YYYY-MM)");
const PROGRESS_MEASURED = z.string().regex(
  /^\d{1}(\.\d{1,6})?$/,
  "a canonical decimal progress in [0, 1]",
);
const BALANCE_KIND = z.enum(["CONTRACT_ASSET", "CONTRACT_LIABILITY"]);

/** The D-15 048 progress-certificate wire (the W-322 interface's own
 * shape — the certificate names ITS contract + obligation schedule +
 * period + measured progress). */
const certificateSchema = z.object({
  contractId: UUID,
  obligationScheduleId: UUID,
  periodKey: PERIOD_KEY,
  measuredProgress: PROGRESS_MEASURED,
});

const runSchema = z.object({
  asOf: ISO_DATE,
  certificates: z.array(certificateSchema).optional(),
});

@Controller("api/v1/sales")
export class ContractBalancesController {
  constructor(
    @Inject(ContractBalancesService)
    private readonly contractBalances: ContractBalancesService,
  ) {}

  /** **THE DERIVATION RUN** — the bounded computation + the append-only
   * stamps + the honored 048 certificates (the output-method
   * consistency, fail-closed on a mismatch). */
  @Post("contract-balance-runs")
  @HttpCode(HttpStatus.CREATED)
  @RequireFeature("accounting.accrual_engine")
  @RequirePermissions("accounting.schedules.post")
  async run(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = runSchema.parse(body);
    return envelope(
      await this.contractBalances.run(identity.userId, {
        asOf: input.asOf,
        ...(input.certificates === undefined ? {} : { certificates: input.certificates }),
      }),
    );
  }

  /** **THE BALANCE REGISTER BOARD** — the latest stamp per contract (the
   * historical position at the requested as-of, else the latest
   * computed). */
  @Get("contract-balances")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("accounting.accrual_engine")
  @RequirePermissions("sales.contract-balances.read")
  async board(
    @Query("asOf") asOf?: string,
    @Query("contractId") contractId?: string,
    @Query("balanceKind") balanceKind?: string,
    @Query("limit") limit?: string,
  ) {
    const parsedLimit = limit === undefined || limit === "" ? 200 : Number(limit);
    return envelope(
      await this.contractBalances.board({
        ...(asOf === undefined || asOf === "" ? {} : { asOf }),
        ...(contractId === undefined || contractId === "" ? {} : { contractId }),
        ...(balanceKind === undefined || balanceKind === ""
          ? {}
          : { balanceKind: BALANCE_KIND.parse(balanceKind) }),
        limit: Number.isNaN(parsedLimit) ? 200 : parsedLimit,
      }),
    );
  }

  /** **THE DERIVATION HISTORY WALK** — one contract's stamps, as_of and
   * computed_at ordered (the register IS the audit). */
  @Get("contract-balances/:contractId")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("accounting.accrual_engine")
  @RequirePermissions("sales.contract-balances.read")
  async history(@Param("contractId") contractId: unknown) {
    return envelope(await this.contractBalances.history(UUID.parse(contractId)));
  }

  /** **THE RPO DISCLOSURE READ** — the transaction price allocated to
   * unsatisfied obligations with the expected timing (the live
   * remaining grid — the pending ladder). */
  @Get("rpo-disclosure")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("accounting.accrual_engine")
  @RequirePermissions("sales.contract-balances.read")
  async rpo(
    @Query("contractId") contractId?: string,
    @Query("limit") limit?: string,
  ) {
    const parsedLimit = limit === undefined || limit === "" ? 200 : Number(limit);
    return envelope(
      await this.contractBalances.rpo({
        ...(contractId === undefined || contractId === "" ? {} : { contractId }),
        limit: Number.isNaN(parsedLimit) ? 200 : parsedLimit,
      }),
    );
  }
}
