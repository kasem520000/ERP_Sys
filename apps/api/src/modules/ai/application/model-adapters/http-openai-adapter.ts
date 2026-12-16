/**
 * PHASE-064 (T-02) — the OpenAI-compatible HTTP adapter (the production
 * wire shape: baseUrl + model + the sealed key — provider config as
 * DATA, the port law's shipped live adapter). Speaks HTTP EXCLUSIVELY
 * through the 041 provider transport seam (BR-067's testability half —
 * fakes assert the exact wire shape; production binds the global
 * fetch; no adapter imports fetch directly).
 *
 * The no-training clause: this adapter is admissible only against
 * OpenAI-compatible endpoints whose service terms exclude training on
 * the tenant's data (the adapter contract clause 1 — the tenant
 * acknowledges the clause at the settings plane).
 */
import type {
  ChatMessage,
  CompletionRequest,
  CompletionResponse,
  CompletionUsage,
  ExtractionAdapterPort,
  ExtractionRequest,
  InvoiceExtraction,
  ModelAdapterPort,
  SpeechToTextAdapterPort,
  TranscriptionRequest,
  TranscriptionResponse,
} from "../../domain/model-adapter";
import {
  AiProviderMisconfiguredError,
  AiProviderUnavailableError,
} from "../../domain/ai-errors";
import {
  fetchProviderTransport,
  type HttpProviderResponse,
  type ProviderHttpTransport,
} from "../../../communication/application/providers/provider-http";

/** The resolved (unsealed) adapter config — the caller resolves the
 * sealed envelope BEFORE constructing (the 041 openSecret law; a
 * plaintext key never persists). */
export interface OpenAiAdapterConfig {
  readonly model: string;
  readonly baseUrl: string;
  readonly apiKey: string;
  readonly id?: string;
}

/** The port-normalized message → the OpenAI wire shape. */
function toWireMessages(messages: readonly ChatMessage[]): unknown[] {
  return messages.map((message) => {
    if (message.role === "assistant" && message.toolCalls !== undefined) {
      return {
        role: "assistant",
        content: message.content || null,
        tool_calls: message.toolCalls.map((call) => ({
          id: call.id,
          type: "function",
          function: { name: call.name, arguments: call.argumentsJson },
        })),
      };
    }
    if (message.role === "tool") {
      return {
        role: "tool",
        tool_call_id: message.toolCallId,
        content: message.content,
      };
    }
    return { role: message.role, content: message.content };
  });
}

/** The OpenAI wire response → the port-normalized completion. */
function fromWireCompletion(payload: {
  choices?: { message?: { content?: string | null; tool_calls?: unknown }; finish_reason?: string }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}): CompletionResponse {
  const choice = payload.choices?.[0];
  const wireToolCalls = (choice?.message?.tool_calls ?? []) as {
    id?: string;
    function?: { name?: string; arguments?: string };
  }[];
  const toolCalls = wireToolCalls
    .filter((call) => call.id !== undefined && call.function?.name !== undefined)
    .map((call) => ({
      id: call.id as string,
      name: call.function?.name as string,
      argumentsJson: call.function?.arguments ?? "{}",
    }));
  const usage: CompletionUsage = {
    promptTokens: payload.usage?.prompt_tokens ?? 0,
    completionTokens: payload.usage?.completion_tokens ?? 0,
  };
  return {
    content: choice?.message?.content ?? "",
    toolCalls,
    usage,
    finishReason:
      toolCalls.length > 0 ? "tool_calls" : choice?.finish_reason === "length" ? "length" : "stop",
  };
}

async function postJson(
  transport: ProviderHttpTransport,
  config: OpenAiAdapterConfig,
  path: string,
  body: unknown,
): Promise<Record<string, unknown>> {
  let response: HttpProviderResponse;
  try {
    response = await transport({
      url: `${config.baseUrl.replace(/\/$/, "")}${path}`,
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(body),
      timeoutMs: 30_000,
    });
  } catch (error) {
    throw new AiProviderUnavailableError(
      config.id ?? "http-openai",
      `network: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (response.status < 200 || response.status >= 300) {
    throw new AiProviderUnavailableError(
      config.id ?? "http-openai",
      `the endpoint answered HTTP ${response.status}: ${response.body.slice(0, 300)}`,
    );
  }
  try {
    return JSON.parse(response.body) as Record<string, unknown>;
  } catch {
    throw new AiProviderUnavailableError(
      config.id ?? "http-openai",
      "the endpoint answered a non-JSON body",
    );
  }
}

/** THE OpenAI-compatible chat adapter (the port law's shipped live
 * adapter — the copilot/narration surfaces consume the PORT only). */
export class HttpOpenAiAdapter implements ModelAdapterPort {
  readonly id: string;
  readonly model: string;
  private readonly config: OpenAiAdapterConfig;
  private readonly transport: ProviderHttpTransport;

  constructor(config: OpenAiAdapterConfig, transport: ProviderHttpTransport = fetchProviderTransport) {
    if (config.baseUrl === "" || config.apiKey === "" || config.model === "") {
      throw new AiProviderMisconfiguredError(
        "the http-openai adapter requires model + baseUrl + apiKey (the sealed envelope must resolve)",
      );
    }
    this.id = config.id ?? "http-openai";
    this.model = config.model;
    this.config = config;
    this.transport = transport;
  }

  async complete(request: CompletionRequest): Promise<CompletionResponse> {
    const body: Record<string, unknown> = {
      model: this.model,
      messages: toWireMessages(request.messages),
    };
    if (request.tools !== undefined && request.tools.length > 0) {
      body.tools = request.tools.map((tool) => ({
        type: "function",
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.parameters,
        },
      }));
      body.tool_choice = request.toolChoice ?? "auto";
    }
    if (request.maxTokens !== undefined) {
      body.max_tokens = request.maxTokens;
    }
    if (request.temperature !== undefined) {
      body.temperature = request.temperature;
    }
    const payload = await postJson(this.transport, this.config, "/chat/completions", body);
    return fromWireCompletion(payload as Parameters<typeof fromWireCompletion>[0]);
  }
}

/** The OpenAI-compatible vision extraction adapter (the OCR pipeline's
 * live provider — the structured extraction prompt is the adapter's
 * OWN; the pipeline stages whatever comes back as a DRAFT with the
 * per-field confidences, never a write). */
export class HttpOpenAiExtractionAdapter implements ExtractionAdapterPort {
  readonly id = "http-openai";
  readonly model: string;
  private readonly config: OpenAiAdapterConfig;
  private readonly transport: ProviderHttpTransport;

  constructor(config: OpenAiAdapterConfig, transport: ProviderHttpTransport = fetchProviderTransport) {
    this.model = config.model;
    this.config = config;
    this.transport = transport;
  }

  async extractInvoice(request: ExtractionRequest): Promise<InvoiceExtraction> {
    const payload = (await postJson(this.transport, this.config, "/chat/completions", {
      model: this.model,
      messages: [
        {
          role: "system",
          content:
            "You extract supplier-invoice fields. Answer with a STRICT JSON object only. " +
            "Every numeric field is a string. Every field carries a confidence score between 0 and 1. " +
            "Never guess a field you cannot read — use an empty string and a low confidence.",
        },
        {
          role: "user",
          content: [
            { type: "text", text: "Extract the supplier invoice: supplierName, supplierTaxId, invoiceNo, invoiceDate, dueDate, currencyCode, lines[{description, qty, unitPrice}], vatTotal, netTotal, grossTotal — with a confidence per field." },
            {
              type: "image_url",
              image_url: { url: `data:${request.mimeType};base64,${request.dataBase64}` },
            },
          ],
        },
      ],
      response_format: { type: "json_object" },
    })) as {
      choices?: { message?: { content?: string } }[];
      usage?: { total_tokens?: number };
    };
    const raw = payload.choices?.[0]?.message?.content ?? "";
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      throw new AiProviderUnavailableError(
        "http-openai",
        "the extraction answer was not valid JSON — the pipeline stages nothing (a guessed draft is worse than no draft)",
      );
    }
    const conf = (key: string): number => {
      const value = parsed[`${key}Confidence`];
      return typeof value === "number" && value >= 0 && value <= 1 ? value : 0;
    };
    const str = (key: string): string => {
      const value = parsed[key];
      return typeof value === "number" ? String(value) : typeof value === "string" ? value : "";
    };
    const lines = Array.isArray(parsed.lines)
      ? (parsed.lines as Record<string, unknown>[])
      : [];
    return {
      supplierName: str("supplierName"),
      supplierNameConfidence: conf("supplierName"),
      supplierTaxId: str("supplierTaxId") || null,
      supplierTaxIdConfidence: conf("supplierTaxId"),
      invoiceNo: str("invoiceNo"),
      invoiceNoConfidence: conf("invoiceNo"),
      invoiceDate: str("invoiceDate"),
      invoiceDateConfidence: conf("invoiceDate"),
      dueDate: str("dueDate") || null,
      dueDateConfidence: conf("dueDate"),
      currencyCode: str("currencyCode") || "SAR",
      currencyCodeConfidence: conf("currencyCode"),
      lines: lines.map((line) => ({
        description: typeof line.description === "string" ? line.description : "",
        descriptionConfidence:
          typeof line.descriptionConfidence === "number" ? line.descriptionConfidence : 0,
        qty: typeof line.qty === "number" ? String(line.qty) : typeof line.qty === "string" ? line.qty : "0",
        qtyConfidence: typeof line.qtyConfidence === "number" ? line.qtyConfidence : 0,
        unitPrice:
          typeof line.unitPrice === "number" ? String(line.unitPrice) : typeof line.unitPrice === "string" ? line.unitPrice : "0",
        unitPriceConfidence:
          typeof line.unitPriceConfidence === "number" ? line.unitPriceConfidence : 0,
      })),
      vatTotal: str("vatTotal") || "0",
      vatTotalConfidence: conf("vatTotal"),
      netTotal: str("netTotal") || "0",
      netTotalConfidence: conf("netTotal"),
      grossTotal: str("grossTotal") || "0",
      grossTotalConfidence: conf("grossTotal"),
      usageTokens: payload.usage?.total_tokens ?? 0,
    };
  }
}

/** The OpenAI-compatible transcription adapter (the voice assist's
 * live provider — the audio/multipart endpoint shape). */
export class HttpOpenAiSttAdapter implements SpeechToTextAdapterPort {
  readonly id = "http-openai";
  readonly model: string;
  private readonly config: OpenAiAdapterConfig;
  private readonly transport: ProviderHttpTransport;

  constructor(config: OpenAiAdapterConfig, transport: ProviderHttpTransport = fetchProviderTransport) {
    this.model = config.model;
    this.config = config;
    this.transport = transport;
  }

  async transcribe(request: TranscriptionRequest): Promise<TranscriptionResponse> {
    const payload = (await postJson(this.transport, this.config, "/chat/completions", {
      model: this.model,
      messages: [
        {
          role: "system",
          content:
            "You transcribe short Arabic/English voice notes from delivery drivers and " +
            "clerks into quick-form field text. Answer with a STRICT JSON object: " +
            '{"text": "...", "confidence": 0.0-1.0}. Never add commentary.',
        },
        {
          role: "user",
          content: [
            { type: "text", text: `Transcribe this ${request.locale} voice note.` },
            {
              type: "image_url",
              image_url: { url: `data:${request.mimeType};base64,${request.audioBase64}` },
            },
          ],
        },
      ],
      response_format: { type: "json_object" },
    })) as { choices?: { message?: { content?: string } }[]; usage?: { total_tokens?: number } };
    let parsed: { text?: unknown; confidence?: unknown };
    try {
      parsed = JSON.parse(payload.choices?.[0]?.message?.content ?? "{}") as {
        text?: unknown;
        confidence?: unknown;
      };
    } catch {
      throw new AiProviderUnavailableError("http-openai", "the transcription answer was not valid JSON");
    }
    return {
      text: typeof parsed.text === "string" ? parsed.text : "",
      confidence: typeof parsed.confidence === "number" ? parsed.confidence : 0,
      usageTokens: payload.usage?.total_tokens ?? 0,
    };
  }
}
