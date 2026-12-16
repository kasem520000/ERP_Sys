/**
 * PHASE-064 (W-261 — T-13): THE NARRATION ROUTES (the master plan's
 * D-08 THE NARRATION LAW; the phase doc §2 item 4 + DF-32 + PP-16 +
 * acceptance #9):
 *
 * - POST /api/v1/ai/narration/report — one model-generated Arabic
 *   narration over a COMPLETED report run's own stored envelope,
 *   rendered on the web seam BENEATH the numbers with the bilingual
 *   label «سرد مولَّد / Generated narration» (the numbers stay the
 *   contract output — DF-32's own letter).
 * - POST /api/v1/ai/narration/journal/:entryId — the PP-16
 *   journal-entry narrative («why this entry exists») composed from
 *   the SOURCE DOCUMENTS (the entry's own sourceType/sourceId over
 *   the closed core-financial set); the 062 PP-08 deterministic
 *   narrative stays the floor beneath (the AI-assisted EXTENSION,
 *   never a replacement).
 *
 * THE TRIPLE GATE (the OCR precedent's three legs): the family flag
 * `ai.suggest` (the W-248-registered closed-catalog flag, default
 * OFF — D-10: narration rides the suggest family) + the SURFACE's
 * OWN permission key (the one-owner-per-surface law: the reports
 * workspace's own reporting.reports.run · the journal detail's own
 * accounting.journal_entries.view) + the opt-in/cap pre-call gate
 * INSIDE the service (the typed AI_NOT_OPTED_IN / AI_COST_CAP_EXCEEDED
 * refusals — a narration IS a model call, D-08: unlike the W-256…W-260
 * deterministic substrate, the cost plane applies). READ-ONLY: the
 * routes write nothing but the audited interaction + cost rows.
 */
import { Body, Controller, HttpCode, HttpStatus, Param, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { NarrationService } from "../application/narration-service";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

const reportNarrationSchema = z.object({
  runId: z.string().uuid(),
  locale: z.enum(["ar", "en"]).optional(),
});

const entryNarrationSchema = z.object({
  locale: z.enum(["ar", "en"]).optional(),
});

@Controller("api/v1/ai")
export class NarrationController {
  constructor(private readonly narration: NarrationService) {}

  /** THE REPORT NARRATION (DF-32) — the reports workspace's own seam
   * (the result card's narration act beneath the numbers). */
  @Post("narration/report")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("ai.suggest")
  @RequirePermissions("reporting.reports.run")
  async narrateReport(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = reportNarrationSchema.parse(body);
    return envelope(
      await this.narration.narrateReport({
        actorId: identity.userId,
        runId: input.runId,
        locale: input.locale ?? "ar",
      }),
    );
  }

  /** THE PP-16 ENTRY NARRATIVE — the journal detail's own seam (the
   * block beneath the PP-08 deterministic floor; posted entries — the
   * source chain rides the posted ledger entry). */
  @Post("narration/journal/:entryId")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("ai.suggest")
  @RequirePermissions("accounting.journal_entries.view")
  async narrateJournalEntry(
    @Req() request: Request,
    @Param("entryId") entryId: string,
    @Body() body: unknown,
  ) {
    const identity = requireTenantIdentity(request);
    const input = entryNarrationSchema.parse(body ?? {});
    return envelope(
      await this.narration.narrateEntry({
        actorId: identity.userId,
        entryId,
        locale: input.locale ?? "ar",
      }),
    );
  }
}
