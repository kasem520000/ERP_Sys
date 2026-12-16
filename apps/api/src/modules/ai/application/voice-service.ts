/**
 * PHASE-064 (W-262 — T-14, D-13 THE VOICE LAW): THE VOICE ENTRY
 * ASSIST — Arabic speech-to-text into the quick forms (the phase doc
 * §2 item 4's own letter + DF-33 + acceptance #9):
 *
 * 1. THE TRANSCRIPT IS A SUGGESTION — the transcribe API returns the
 *    text; the CONSUMING FORM fills its field ONLY through the user's
 *    own confirmation act (never auto-applied — the D-13 law's first
 *    clause: "voice fills fields, the user confirms").
 * 2. THE AUDIT + COST LAW (INV-045 clauses (3)+(4)): every
 *    transcription is a MODEL CALL — the pre-call gate (the opt-in
 *    floor + the cost hard stop) then ONE audited ai_interactions row
 *    (feature "voice", the disposition, the locale) + ONE
 *    ai_cost_ledgers row (the transcriptionPerCall floor — D-19: the
 *    accounting is real even under the scripted provider).
 * 3. NO AUDIO BYTES PERSISTED UN-AUDITED (D-13's own letter): the
 *    service records NO audio — the audio rides the request envelope
 *    to the adapter and dies there; THE TRANSCRIPT IS THE RECORD (the
 *    interaction row's outcome carries the text's shape, never the
 *    bytes).
 * 4. FAIL CLOSED: an opted-out tenant gets the typed refusal; an
 *    empty transcript is the typed refusal — never an empty
 *    suggestion wearing the confirmation chip.
 */
import { Injectable } from "@nestjs/common";

import type { SpeechToTextAdapterPort } from "../domain/model-adapter";
import { AiTranscriptEmptyError } from "../domain/ai-errors";
import { AiSettingsService } from "./ai-settings-service";
import { AiUsageService } from "./ai-usage-service";

/** The voice family's own ledger feature key (ai_interactions.feature
 * + ai_cost_ledgers.feature — the audit plane's own axis). */
export const VOICE_FEATURE = "voice";

/** The transcription's own shape — the SUGGESTION the consuming form
 * renders (the text + the provider's own confidence; the user
 * confirms, the form applies). */
export interface VoiceTranscript {
  readonly text: string;
  readonly confidence: number;
}

@Injectable()
export class VoiceService {
  constructor(
    private readonly settings: AiSettingsService,
    private readonly usage: AiUsageService,
  ) {}

  /**
   * THE TRANSCRIBE ACT: the pre-call gate → the speech adapter → ONE
   * audited + cost-accounted record → the transcript SUGGESTION (the
   * user confirms at the form — D-13's own law). The optional
   * `adapterOverride` is the TESTS' injection seam (the D-03
   * two-provider law: the provider is data); production calls resolve
   * the tenant's adapter family through the settings plane.
   */
  async transcribe(
    input: {
      readonly actorId: string | null;
      readonly mimeType: "audio/webm" | "audio/mpeg" | "audio/wav";
      readonly audioBase64: string;
      readonly locale: "ar" | "en";
    },
    adapterOverride?: SpeechToTextAdapterPort,
  ): Promise<VoiceTranscript> {
    const startedAt = Date.now();
    // (a) THE PRE-CALL GATE: the opt-in floor + the cost hard stop
    // (the typed refusals propagate — INV-045's floors; a
    // transcription IS a model call, D-13).
    const guardrails = await this.settings.guardrails();
    await this.usage.assertCanSpend();
    // (b) THE ADAPTER (the port law — the scripted default fails
    // CLOSED with the typed unavailability, never a guessed
    // transcript).
    const adapter =
      adapterOverride !== undefined ? adapterOverride : (await this.settings.resolveAdapters()).speech;
    // (c) THE TRANSCRIPTION (the audio rides the request envelope to
    // the adapter and dies there — NO audio bytes persist; the
    // transcript is the record).
    const transcription = await adapter.transcribe({
      mimeType: input.mimeType,
      audioBase64: input.audioBase64,
      locale: input.locale,
    });
    const text = transcription.text.trim();
    if (text === "") {
      // FAIL CLOSED: never an empty suggestion wearing the
      // confirmation chip (the typed refusal — the family's own law).
      throw new AiTranscriptEmptyError();
    }
    // (d) ONE RECORDED CALL: the audit row + the cost row (the
    // transcriptionPerCall floor — D-19). The outcome carries the
    // transcript's OWN shape (the locale + the length — the record's
    // own facts, never the audio bytes).
    const floors = await this.settings.costFloors();
    await this.usage.recordCall({
      actorUserId: input.actorId,
      feature: VOICE_FEATURE,
      providerId: adapter.id,
      model: adapter.model,
      promptTokens: null,
      completionTokens: transcription.usageTokens,
      outcome: {
        locale: input.locale,
        mimeType: input.mimeType,
        textLength: text.length,
      },
      disposition: "answered",
      durationMs: Date.now() - startedAt,
      costAmount: floors.transcriptionPerCall,
      currencyCode: guardrails.currency,
    });
    // (e) THE SUGGESTION (the user confirms at the form).
    return { text, confidence: transcription.confidence };
  }
}
