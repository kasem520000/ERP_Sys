/**
 * PHASE-064 (T-02) — the scripted provider: the DETERMINISTIC
 * fixture-driven adapter (the tests' provider AND the default degraded
 * provider when no live provider is configured — the adapter contract
 * clause 2: without a script the adapter degrades to the typed
 * unconfigured refusal, NEVER a fabricated answer).
 *
 * The two-provider acceptance arm (#8): scripted-A and scripted-B are
 * the SAME class constructed from DIFFERENT fixture scripts — the
 * feature code never changes between them (the provider id is data).
 */
import type {
  AssistantToolCall,
  CompletionRequest,
  CompletionResponse,
  ExtractionAdapterPort,
  ExtractionRequest,
  InvoiceExtraction,
  ModelAdapterPort,
  SpeechToTextAdapterPort,
  TranscriptionRequest,
  TranscriptionResponse,
} from "../../domain/model-adapter";
import { AiProviderUnavailableError } from "../../domain/ai-errors";

/** One scripted turn: matches the request at this depth (the script
 * advances by one turn per complete() call — deterministic by
 * construction). */
export interface ScriptedTurn {
  readonly content?: string;
  readonly toolCalls?: readonly AssistantToolCall[];
  readonly finishReason?: "stop" | "tool_calls" | "length";
  readonly usage?: { readonly promptTokens: number; readonly completionTokens: number };
}

/** A deterministic script extraction fixture (the OCR tests' golden
 * set: the same dataBase64 always extracts the same invoice). */
export type ScriptedExtraction = Readonly<Record<string, InvoiceExtraction>>;

/** The scripted chat adapter (the default: an empty script degrades to
 * the typed unconfigured refusal — the JoFotara GATE class). */
export class ScriptedModelAdapter implements ModelAdapterPort {
  readonly id = "scripted";
  readonly model: string;
  private readonly script: readonly ScriptedTurn[];
  private cursor = 0;

  constructor(script: readonly ScriptedTurn[] = [], model = "scripted-default") {
    this.script = script;
    this.model = model;
  }

  async complete(request: CompletionRequest): Promise<CompletionResponse> {
    const turn = this.script[this.cursor];
    this.cursor += 1;
    if (turn === undefined) {
      // The degraded floor: no script (or an exhausted one) NEVER
      // fabricates — the typed unconfigured refusal (the adapter
      // contract clause 2).
      throw new AiProviderUnavailableError(
        "scripted",
        "no scripted turn is configured (the tenant has no live provider — configure one in the AI settings)",
      );
    }
    const promptTokens =
      turn.usage?.promptTokens ?? request.messages.reduce((sum, m) => sum + m.content.length, 0);
    const completionTokens = turn.usage?.completionTokens ?? (turn.content?.length ?? 0) + 24;
    return {
      content: turn.content ?? "",
      toolCalls: turn.toolCalls ?? [],
      usage: { promptTokens, completionTokens },
      finishReason: turn.finishReason ?? (turn.toolCalls !== undefined ? "tool_calls" : "stop"),
    };
  }
}

/** The scripted extraction adapter (the OCR tests' deterministic
 * provider; the default without fixtures fails CLOSED — a guessed
 * draft is worse than no draft). */
export class ScriptedExtractionAdapter implements ExtractionAdapterPort {
  readonly id = "scripted";
  readonly model: string;
  private readonly fixtures: ScriptedExtraction;

  constructor(fixtures: ScriptedExtraction = {}, model = "scripted-ocr-default") {
    this.fixtures = fixtures;
    this.model = model;
  }

  async extractInvoice(request: ExtractionRequest): Promise<InvoiceExtraction> {
    const fixture = this.fixtures[request.dataBase64];
    if (fixture === undefined) {
      throw new AiProviderUnavailableError(
        "scripted",
        "no scripted extraction fixture is configured for this document",
      );
    }
    return fixture;
  }
}

/** The scripted STT adapter (the voice tests' deterministic provider;
 * the default fails CLOSED — never a guessed transcript). */
export class ScriptedSttAdapter implements SpeechToTextAdapterPort {
  readonly id = "scripted";
  readonly model: string;
  private readonly fixtures: Readonly<Record<string, TranscriptionResponse>>;

  constructor(
    fixtures: Readonly<Record<string, TranscriptionResponse>> = {},
    model = "scripted-stt-default",
  ) {
    this.fixtures = fixtures;
    this.model = model;
  }

  async transcribe(request: TranscriptionRequest): Promise<TranscriptionResponse> {
    const fixture = this.fixtures[request.audioBase64];
    if (fixture === undefined) {
      throw new AiProviderUnavailableError(
        "scripted",
        "no scripted transcription fixture is configured for this audio",
      );
    }
    return fixture;
  }
}
