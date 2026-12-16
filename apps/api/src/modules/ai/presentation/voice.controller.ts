/**
 * PHASE-064 (W-262 — T-14): THE VOICE TRANSCRIBE ROUTE (the master
 * plan's D-13 THE VOICE LAW; the phase doc §2 item 4's own letter +
 * DF-33 + acceptance #9):
 *
 * - POST /api/v1/ai/voice/transcribe — one audio capture in, ONE
 *   transcript SUGGESTION out (the text + the provider's own
 *   confidence). THE TRANSCRIPT IS A SUGGESTION (D-13's first clause:
 *   "voice fills fields, the user confirms") — the CONSUMING form
 *   fills its field only through the user's own confirmation act,
 *   never auto-applied. NO AUDIO BYTES PERSIST (the audio rides the
 *   request envelope to the adapter and dies there — the transcript
 *   is the record).
 *
 * THE TRIPLE GATE (the OCR/narration precedent's three legs): the
 * family flag `ai.suggest` (D-10: the voice assist rides the suggest
 * family — the suggestion-producing surface) + the quick-form
 * surface's OWN permission key (the one-owner-per-surface law: the
 * quick payment form's own purchasing.payments.create — the W-262
 * consumer surface) + the opt-in/cap pre-call gate INSIDE the
 * service (a transcription IS a model call, D-13: the typed
 * AI_NOT_OPTED_IN / AI_COST_CAP_EXCEEDED refusals apply).
 */
import { Body, Controller, HttpCode, HttpStatus, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";

import { identityOf, type SessionContext } from "../../../infra/context/session-context";
import { UnauthenticatedError } from "../../identity/api/identity";
import { RequirePermissions } from "../../../infra/auth/require-permissions.decorator";
import { RequireFeature } from "../../../infra/auth/require-feature.decorator";
import { envelope } from "../../../infra/http/envelope";
import { VoiceService } from "../application/voice-service";

function requireTenantIdentity(request: Request): SessionContext & { activeTenantId: string } {
  const identity = identityOf(request);
  if (identity === undefined || identity.activeTenantId === null) {
    throw new UnauthenticatedError();
  }
  return identity as SessionContext & { activeTenantId: string };
}

/** The capture's own bounded shape (the MediaRecorder webm default +
 * the mpeg/wav alternates; the base64 ceiling keeps the request
 * envelope bounded — a 2 MiB audio payload covers ~2 minutes of
 * speech at the quick-form cadence). */
const transcribeSchema = z.object({
  mimeType: z.enum(["audio/webm", "audio/mpeg", "audio/wav"]),
  audioBase64: z.string().min(1).max(2_800_000),
  locale: z.enum(["ar", "en"]).optional(),
});

@Controller("api/v1/ai")
export class VoiceController {
  constructor(private readonly voice: VoiceService) {}

  @Post("voice/transcribe")
  @HttpCode(HttpStatus.OK)
  @RequireFeature("ai.suggest")
  @RequirePermissions("purchasing.payments.create")
  async transcribe(@Req() request: Request, @Body() body: unknown) {
    const identity = requireTenantIdentity(request);
    const input = transcribeSchema.parse(body);
    return envelope(
      await this.voice.transcribe({
        actorId: identity.userId,
        mimeType: input.mimeType,
        audioBase64: input.audioBase64,
        locale: input.locale ?? "ar",
      }),
    );
  }
}
