/**
 * PHASE-064 (W-256 — T-08): THE SUGGESTIONS ROUTES — the GL
 * classification proposal + the family's SHARED review plane (the
 * phase doc §2 item 3 + acceptance #6):
 *
 * - POST /api/v1/ai/suggestions/classification — the proposal API on a
 *   document line ({partnerId?, itemId?, memo?, memoAr?}) → the
 *   deterministic ranking over the tenant's own posting history + the
 *   recorded accept/reject ledger → the STAGED ai_suggestions row
 *   (type gl_account, status pending) + the proposal back. The
 *   proposal NEVER bypasses the account validation rules (INV-045
 *   clause (1) — the accepting act applies the account at the document
 *   surface, which posts through the existing flows).
 * - POST /api/v1/ai/suggestions/:id/resolve — THE SHARED review
 *   endpoint (any suggestion type): {status: accepted|rejected|
 *   dismissed, note?} under the reviewing user's identity — the
 *   review-pair law (only pending rows transition); the recorded row
 *   IS the learning loop.
 * - GET  /api/v1/ai/suggestions?type=&status= — the review board's
 *   queue (W-263's board consumes this read).
 *
 * PHASE-064 (W-257 — T-09, dated 2026-12-18): THE BANK-MATCH FUZZY
 * SUGGESTIONS (the phase doc §2 item 3's second arm + acceptance #6):
 *
 * - GET  /api/v1/ai/suggestions/bank-match/:statementId — the
 *   reconciliation screen's EPHEMERAL read: the unmatched statement
 *   lines × the account's unmatched movements → the scored pairings
 *   (top 3 per line, min score 0.3, the ±7-day window wider than
 *   autoMatch's 3) — computed on demand, NOTHING staged (the
 *   disclosed reading at the service header).
 * - POST /api/v1/ai/suggestions/bank-match/accept — {lineId,
 *   movementId} → the EXISTING BankRecService.manualMatch UNCHANGED
 *   under the user's identity (never a second match engine) + ONE
 *   ai_suggestions row of type bank_match recorded AT THE ACCEPT SITE
 *   (status accepted, created-as-reviewed, reviewed_by the user — the
 *   recorded ledger feeding the deterministic loop).
 *
 * THE TRIPLE GATE'S first two legs ride these routes (the OCR
 * precedent): the family flag `ai.suggest` (the W-248-registered
 * closed-catalog flag, default OFF) + the permission
 * `ai.suggestions.review` (the 0234-seeded surface key). The third leg
 * (the opt-in/cap pre-call gate) DOES NOT APPLY — the deterministic
 * substrate makes no model call (D-06: no ai_interactions row, no cost
 * row; the staged suggestion itself is the record), so there is
 * nothing to spend against the cap.
 */
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { ClassificationService } from "../application/classification-service";
// PHASE-064 (W-257 — T-09): the bank-match fuzzy-suggestions service.
import { BankMatchService } from "../application/bank-match-service";
// PHASE-064 (W-258 — T-10): the smart reorder recommendations service
// (the 063 season profiles layered on the 043 engine).
import { ReorderRecommendationService } from "../application/reorder-recommendation-service";
// PHASE-064 (W-259 — T-11): the cash-flow prediction service (the
// history-calibrated advisory projection).
import { CashFlowPredictionService } from "../application/cash-flow-prediction-service";
// PHASE-064 (W-260 — T-12): the anomaly detection service (the
// four-axis outlier scoring feeding the 058 fraud queue).
import { AnomalyService } from "../application/anomaly-service";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const UUID = z.string().uuid();

/** The proposal target: the NEW document line's own context — the
 * partner/item as typed on the line + the bilingual memo. At least one
 * member is required (an empty target has nothing to rank). */
const classificationSchema = z
  .object({
    partnerId: UUID.optional(),
    itemId: UUID.optional(),
    memo: z.string().min(1).max(1000).optional(),
    memoAr: z.string().min(1).max(1000).optional(),
  })
  .refine(
    (value) =>
      value.partnerId !== undefined ||
      value.itemId !== undefined ||
      value.memo !== undefined ||
      value.memoAr !== undefined,
    { message: "at least one of partnerId/itemId/memo/memoAr is required" },
  );

/** The shared resolve: the review states the 0233 CHECK owns (the
 * review-pair law — only pending rows transition). */
const resolveSchema = z.object({
  status: z.enum(["accepted", "rejected", "dismissed"]),
  note: z.string().min(1).max(500).nullable().optional(),
});

/** PHASE-064 (W-257 — T-09): the bank-match accept — the pairing ids
 * carried to the EXISTING manualMatch flow (every floor it owns
 * stands: the exact amount, the direction, the account, the period
 * lock, the double-match refusal). */
const bankMatchAcceptSchema = z.object({
  lineId: UUID,
  movementId: UUID,
});

const QUEUE_STATUSES = new Set(["pending", "accepted", "rejected", "dismissed"]);

/** PHASE-064 (W-259 — T-11): the prediction query — the window's two
 * ISO dates (the forecast assembly's own validation shape: the as-of
 * date + the horizon end, the horizon-end-later law). */
const predictionQuerySchema = z
  .object({
    asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    horizonEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .refine((value) => value.horizonEnd >= value.asOf, {
    message: "horizonEnd must not precede asOf (the horizon law)",
  });

@Controller("api/v1/ai")
export class SuggestionsController {
  constructor(
    private readonly classification: ClassificationService,
    private readonly bankMatch: BankMatchService,
    private readonly reorderRecommendations: ReorderRecommendationService,
    private readonly cashFlowPrediction: CashFlowPredictionService,
    private readonly anomaly: AnomalyService,
  ) {}

  @Post("suggestions/classification")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("ai.suggest")
  @RequirePermissions("ai.suggestions.review")
  async propose(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = classificationSchema.parse(body);
    return envelope(
      await this.classification.suggest({
        actorId: identity.userId,
        target: input,
      }),
    );
  }

  @Post("suggestions/:id/resolve")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("ai.suggest")
  @RequirePermissions("ai.suggestions.review")
  async resolve(@Req() request: Request, @Param("id") id: string, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = resolveSchema.parse(body ?? {});
    return envelope(
      await this.classification.resolve({
        suggestionId: id,
        status: input.status,
        actorId: identity.userId,
        note: input.note ?? null,
      }),
    );
  }

  @Get("suggestions")
  @RequireFeature("ai.suggest")
  @RequirePermissions("ai.suggestions.review")
  async queue(
    @Req() request: Request,
    @Query("status") status?: string,
    @Query("type") type?: string,
  ) {
    requireTenantIdentity(request);
    const filter =
      status !== undefined && QUEUE_STATUSES.has(status)
        ? { status, type }
        : { status: undefined, type };
    return envelope(await this.classification.queue(filter));
  }

  // ---------------------------------------------------------------------
  // PHASE-064 (W-257 — T-09, dated 2026-12-18): the bank-match fuzzy
  // suggestions (the reconciliation screen's own seam).
  // ---------------------------------------------------------------------

  @Get("suggestions/bank-match/:statementId")
  @RequireFeature("ai.suggest")
  @RequirePermissions("ai.suggestions.review")
  async bankMatchSuggestions(
    @Req() request: Request,
    @Param("statementId") statementId: string,
  ) {
    requireTenantIdentity(request);
    return envelope(await this.bankMatch.suggestionsForStatement(statementId));
  }

  @Post("suggestions/bank-match/accept")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("ai.suggest")
  @RequirePermissions("ai.suggestions.review")
  async bankMatchAccept(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = bankMatchAcceptSchema.parse(body);
    return envelope(
      await this.bankMatch.accept({
        actorId: identity.userId,
        lineId: input.lineId,
        movementId: input.movementId,
      }),
    );
  }

  // ---------------------------------------------------------------------
  // PHASE-064 (W-258 — T-10, dated 2026-12-18): the smart reorder
  // recommendations (the MRP suggestions board's adjacency — the 063
  // season profiles layered on the 043 engine, surfaced as reviewable
  // rows; the review rides the SHARED resolve above, the queue read
  // rides the SHARED GET above with the type filter).
  // ---------------------------------------------------------------------

  @Post("suggestions/reorder-recommendations/generate")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("ai.suggest")
  @RequirePermissions("ai.suggestions.review")
  async generateReorderRecommendations(@Req() request: Request) {
    requireTenantIdentity(request);
    return envelope(await this.reorderRecommendations.generate());
  }

  // ---------------------------------------------------------------------
  // PHASE-064 (W-259 — T-11, dated 2026-12-18): the cash-flow prediction
  // (the treasury forecasts adjacency's advisory panel — the
  // history-calibrated three-scenario projection; ADVISORY ONLY: never
  // a posting, never a commitment, never a staged row — a computed
  // ephemeral read).
  // ---------------------------------------------------------------------

  @Get("cash-flow/prediction")
  @RequireFeature("ai.suggest")
  @RequirePermissions("treasury.forecasts.manage")
  async predictCashFlow(
    @Req() request: Request,
    @Query("asOf") asOf?: string,
    @Query("horizonEnd") horizonEnd?: string,
  ) {
    requireTenantIdentity(request);
    const input = predictionQuerySchema.parse({ asOf, horizonEnd });
    return envelope(
      await this.cashFlowPrediction.predict({
        asOf: input.asOf,
        horizonEnd: input.horizonEnd,
      }),
    );
  }

  // ---------------------------------------------------------------------
  // PHASE-064 (W-260 — T-12, dated 2026-12-18): the anomaly detection
  // run (the four-axis outlier scoring — amounts · accounts · timing ·
  // partners vs the tenant's own history — feeding the 058 fraud queue
  // through its OWN case substrate; ADVISORY ONLY: the run reads the
  // posted ledger and opens cases, it NEVER blocks a posting, never
  // writes the GL; the cases render on the EXISTING governance fraud
  // board — the one-owner-per-surface law).
  // ---------------------------------------------------------------------

  @Post("anomaly/run")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("ai.suggest")
  @RequirePermissions("governance.fraud")
  async runAnomalyDetection(@Req() request: Request) {
    const identity = requireTenantIdentity(request);
    return envelope(await this.anomaly.run({ actorId: identity.userId }));
  }
}
