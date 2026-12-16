import { beforeEach, describe, expect, it, vi } from "vitest";

import { AiSettingsService } from "../application/ai-settings-service";
import { AiUsageService } from "../application/ai-usage-service";
import { VOICE_FEATURE, VoiceService } from "../application/voice-service";
import { ScriptedSttAdapter } from "../application/model-adapters/scripted-adapter";
import {
  AiNotOptedInError,
  AiProviderUnavailableError,
  AiTranscriptEmptyError,
} from "../domain/ai-errors";

/**
 * PHASE-064 (W-262 — T-14) · `voice-service.spec` — THE VOICE ENTRY
 * ASSIST over the SCRIPTED STT adapter (the tests' provider — the
 * D-03 law), the pre-call gate + the recorded-call seam faked at the
 * usage plane:
 *
 * - (i) THE TRANSCRIBE ACT: the audio in → the transcript SUGGESTION
 *   out (the text + the provider's own confidence) + ONE recorded
 *   call (feature "voice", disposition "answered", the outcome's
 *   locale + mimeType + textLength — NEVER the audio bytes; the D-19
 *   cost = the transcriptionPerCall floor).
 * - (ii) THE AUDIO-BYTES LAW (D-13): the recorded outcome carries no
 *   audio member (the transcript is the record).
 * - (iii) THE FAIL-CLOSED FLOORS: the opt-in refusal propagates; the
 *   unconfigured scripted adapter refuses; an EMPTY transcript is the
 *   typed refusal (never an empty suggestion wearing the
 *   confirmation chip).
 */

interface RecordedCall {
  actorUserId: string | null;
  feature: string;
  providerId: string;
  model: string;
  promptTokens: number | null;
  completionTokens: number | null;
  toolCalls: unknown;
  outcome: Record<string, unknown>;
  disposition: string;
  durationMs?: number;
  costAmount: string;
  currencyCode: string;
}

function buildService(input: {
  readonly optIn: boolean;
  readonly adapter: ScriptedSttAdapter;
}) {
  const recorded: RecordedCall[] = [];
  const settings = {
    guardrails: async () => ({
      optIn: input.optIn,
      cap: "100.0000",
      thresholdPct: "80.00",
      currency: "USD",
    }),
    resolveAdapters: async () => ({ speech: input.adapter }),
    costFloors: async () => ({
      inputPer1k: "0.0015",
      outputPer1k: "0.006",
      extractionPerCall: "0",
      transcriptionPerCall: "0.0025",
    }),
  } as unknown as AiSettingsService;
  const usage = {
    assertCanSpend: async () => {
      if (!input.optIn) {
        throw new AiNotOptedInError();
      }
      return { allowed: true as const };
    },
    recordCall: async (call: RecordedCall) => {
      recorded.push(call);
      return "640d0000-0000-4000-8000-000000000099";
    },
  } as unknown as AiUsageService;
  return { service: new VoiceService(settings, usage), recorded };
}

const AUDIO_B64 = "ZmFrZS1hdWRpby1ieXRlcy0xMjM0";

describe("PHASE-064 W-262 — the voice service (the transcribe act)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("(i) THE TRANSCRIBE ACT: the transcript SUGGESTION + ONE recorded call (feature voice, the D-19 transcriptionPerCall cost)", async () => {
    const adapter = new ScriptedSttAdapter(
      { [AUDIO_B64]: { text: "دفعة مستهدفة للمورد شركة الوحدة", confidence: 0.92, usageTokens: 42 } },
      "scripted-voice",
    );
    const { service, recorded } = buildService({ optIn: true, adapter });

    const transcript = await service.transcribe({
      actorId: "640d0000-0000-4000-8000-000000000064",
      mimeType: "audio/webm",
      audioBase64: AUDIO_B64,
      locale: "ar",
    });

    expect(transcript.text).toBe("دفعة مستهدفة للمورد شركة الوحدة");
    expect(transcript.confidence).toBe(0.92);

    expect(recorded).toHaveLength(1);
    const call = recorded[0]!;
    expect(call.feature).toBe(VOICE_FEATURE);
    expect(call.feature).toBe("voice");
    expect(call.disposition).toBe("answered");
    expect(call.providerId).toBe("scripted");
    expect(call.model).toBe("scripted-voice");
    expect(call.promptTokens).toBeNull();
    expect(call.completionTokens).toBe(42);
    expect(call.outcome).toEqual({
      locale: "ar",
      mimeType: "audio/webm",
      textLength: "دفعة مستهدفة للمورد شركة الوحدة".length,
    });
    expect(call.costAmount).toBe("0.0025");
    expect(call.currencyCode).toBe("USD");
  });

  it("(ii) THE AUDIO-BYTES LAW (D-13): the recorded outcome carries NO audio member — the transcript is the record", async () => {
    const adapter = new ScriptedSttAdapter(
      { [AUDIO_B64]: { text: "ملاحظة سريعة", confidence: 0.9, usageTokens: 10 } },
      "scripted-voice",
    );
    const { service, recorded } = buildService({ optIn: true, adapter });

    await service.transcribe({
      actorId: null,
      mimeType: "audio/wav",
      audioBase64: AUDIO_B64,
      locale: "ar",
    });

    // THE MEMBER LAW: the outcome's members are the transcript's own
    // shape — locale/mimeType/textLength — NONE is an audio member,
    // and the serialization carries neither the bytes (AUDIO_B64) nor
    // the request envelope's audioBase64 member name (the mimeType
    // names the FORMAT, never the audio data — D-13's own letter).
    expect(Object.keys(recorded[0]!.outcome)).toEqual(["locale", "mimeType", "textLength"]);
    expect(Object.keys(recorded[0]!.outcome).some((key) => key.toLowerCase().includes("audio"))).toBe(
      false,
    );
    const outcome = JSON.stringify(recorded[0]!.outcome);
    expect(outcome).not.toContain(AUDIO_B64);
    expect(outcome).not.toContain("audioBase64");
  });

  it("(iii) THE FAIL-CLOSED FLOORS: the opt-in refusal propagates; the unconfigured adapter refuses; an EMPTY transcript is the typed refusal", async () => {
    const unconfigured = new ScriptedSttAdapter({}, "scripted-voice");
    const optedOut = buildService({ optIn: false, adapter: unconfigured });
    await expect(
      optedOut.service.transcribe({
        actorId: null,
        mimeType: "audio/webm",
        audioBase64: AUDIO_B64,
        locale: "ar",
      }),
    ).rejects.toBeInstanceOf(AiNotOptedInError);
    expect(optedOut.recorded).toHaveLength(0);

    const noFixture = buildService({ optIn: true, adapter: unconfigured });
    await expect(
      noFixture.service.transcribe({
        actorId: null,
        mimeType: "audio/webm",
        audioBase64: AUDIO_B64,
        locale: "ar",
      }),
    ).rejects.toBeInstanceOf(AiProviderUnavailableError);
    expect(noFixture.recorded).toHaveLength(0);

    const emptyAdapter = new ScriptedSttAdapter(
      { [AUDIO_B64]: { text: "   ", confidence: 0.5, usageTokens: 5 } },
      "scripted-voice",
    );
    const empty = buildService({ optIn: true, adapter: emptyAdapter });
    await expect(
      empty.service.transcribe({
        actorId: null,
        mimeType: "audio/webm",
        audioBase64: AUDIO_B64,
        locale: "ar",
      }),
    ).rejects.toBeInstanceOf(AiTranscriptEmptyError);
    expect(empty.recorded).toHaveLength(0);
  });
});
