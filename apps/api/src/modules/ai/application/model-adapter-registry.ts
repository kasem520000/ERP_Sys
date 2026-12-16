/**
 * PHASE-064 (T-02) — the model-adapter registry: the code-side closed
 * catalog of provider adapters (provider config as DATA resolves
 * through here; the features import the PORT only — never an adapter).
 */
import type {
  ExtractionAdapterPort,
  ModelAdapterDescriptor,
  ModelAdapterPort,
  SpeechToTextAdapterPort,
} from "../domain/model-adapter";
import { AiProviderMisconfiguredError } from "../domain/ai-errors";
import {
  HttpOpenAiAdapter,
  HttpOpenAiExtractionAdapter,
  HttpOpenAiSttAdapter,
  type OpenAiAdapterConfig,
} from "./model-adapters/http-openai-adapter";
import {
  ScriptedExtractionAdapter,
  ScriptedModelAdapter,
  ScriptedSttAdapter,
} from "./model-adapters/scripted-adapter";
import { openSecret } from "../../identity/infrastructure/secret-envelope";

/** The shipped provider catalog (the settings surface renders it; the
 * no-training clause ack is required for the live adapter). */
export const MODEL_ADAPTER_REGISTRY: readonly ModelAdapterDescriptor[] = Object.freeze([
  {
    id: "scripted",
    label: "Scripted (deterministic — tests + the degraded default)",
    labelAr: "المبرمَج (حتمي — الاختبارات والوضع المتدهور الافتراضي)",
    requiresNoTrainingAck: false,
    requiresBaseUrl: false,
    requiresApiKey: false,
  },
  {
    id: "http-openai",
    label: "OpenAI-compatible HTTP endpoint",
    labelAr: "نقطة HTTP متوافقة مع OpenAI",
    requiresNoTrainingAck: true,
    requiresBaseUrl: true,
    requiresApiKey: true,
  },
] as const);

export function findModelAdapterDescriptor(id: string): ModelAdapterDescriptor | undefined {
  return MODEL_ADAPTER_REGISTRY.find((descriptor) => descriptor.id === id);
}

/** The resolved adapter family a tenant's configuration produces (the
 * same provider id drives the chat/extraction/STT trio — the config
 * is ONE provider, not three). */
export interface ResolvedAdapterFamily {
  readonly chat: ModelAdapterPort;
  readonly extraction: ExtractionAdapterPort;
  readonly speech: SpeechToTextAdapterPort;
}

/**
 * Resolve the adapter family from the tenant's provider config (DATA).
 * The scripted default degrades to the typed unconfigured refusal
 * (never a fabricated answer); the http-openai path resolves the
 * sealed key envelope through the 041 openSecret law (a plaintext key
 * never persists).
 */
export function resolveAdapterFamily(input: {
  readonly providerId: string;
  readonly model: string;
  readonly baseUrl?: string;
  readonly apiKeyEnvelope?: string;
  readonly secretOpener?: (envelope: string) => string;
}): ResolvedAdapterFamily {
  if (input.providerId === "scripted") {
    // The degraded default: no fixtures — every arm fails CLOSED with
    // the typed unconfigured refusal (the adapter contract clause 2).
    return {
      chat: new ScriptedModelAdapter([], input.model || "scripted-default"),
      extraction: new ScriptedExtractionAdapter({}, input.model || "scripted-ocr-default"),
      speech: new ScriptedSttAdapter({}, input.model || "scripted-stt-default"),
    };
  }
  if (input.providerId === "http-openai") {
    if (input.baseUrl === undefined || input.baseUrl === "" || input.model === "") {
      throw new AiProviderMisconfiguredError(
        "the http-openai provider requires model + baseUrl",
      );
    }
    if (input.apiKeyEnvelope === undefined || input.apiKeyEnvelope === "") {
      throw new AiProviderMisconfiguredError(
        "the http-openai provider requires the sealed apiKey envelope",
      );
    }
    const opener = input.secretOpener ?? openSecret;
    const config: OpenAiAdapterConfig = {
      model: input.model,
      baseUrl: input.baseUrl,
      apiKey: opener(input.apiKeyEnvelope),
    };
    return {
      chat: new HttpOpenAiAdapter(config),
      extraction: new HttpOpenAiExtractionAdapter(config),
      speech: new HttpOpenAiSttAdapter(config),
    };
  }
  throw new AiProviderMisconfiguredError(`unknown provider id '${input.providerId}'`);
}
