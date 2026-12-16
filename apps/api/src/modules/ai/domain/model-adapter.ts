/**
 * PHASE-064 (T-02 — the model-adapter port; the phase doc §2/§4's own
 * law, the master plan's D-02/D-03): pluggable provider config, NO
 * vendor-specific code paths in the features, no-training data terms in
 * the adapter contract.
 *
 * THE ADAPTER CONTRACT (binding on every provider implementation — the
 * settings surface surfaces this text verbatim at the provider notes):
 *
 * 1. THE NO-TRAINING CLAUSE — a provider is admissible only if its
 *    service terms exclude training on the tenant's data (the phase
 *    doc §2's own out-of-scope law: "public/model training on tenant
 *    data (contract term in the adapter port, not a feature)"). The
 *    http-openai adapter carries the clause in its provider notes and
 *    the tenant acknowledges it at the settings plane.
 * 2. THE DEGRADED FLOOR — a provider that is not configured (or a
 *    tenant that has not opted in) NEVER fabricates an answer: the
 *    scripted default degrades to the typed unconfigured refusal and
 *    the extraction/STT ports fail closed with the typed error (a
 *    guessed draft is worse than no draft — the JoFotara GATE class).
 * 3. THE COST HONESTY — every adapter reports its usage tokens so the
 *    cost plane can account per call (INV-045 clause (4)); a provider
 *    that cannot report usage is not admissible.
 * 4. THE PORT LAW — features import THIS file only, never an adapter
 *    (the depcruise-bound boundary; the two-provider acceptance #8
 *    proves the law: the same golden conversation and extraction set
 *    passes under two different provider configurations with ZERO
 *    feature-code changes).
 */

/** The chat roles (the OpenAI-compatible shape the port normalizes). */
export type ChatRole = "system" | "user" | "assistant" | "tool";

/** A tool call the assistant requested (the orchestrator executes it
 * against the whitelist — never the adapter). */
export interface AssistantToolCall {
  readonly id: string;
  readonly name: string;
  /** The raw arguments JSON — the orchestrator parses with a typed
   * refusal on any malformed payload (never a guessed execution). */
  readonly argumentsJson: string;
}

/** One message in the conversation (the port-normalized shape). */
export interface ChatMessage {
  readonly role: ChatRole;
  readonly content: string;
  /** The tool name (role "tool"). */
  readonly name?: string;
  /** Present when role "tool" — the tool call id this answers. */
  readonly toolCallId?: string;
  /** The tool calls the assistant requested (role "assistant"). */
  readonly toolCalls?: readonly AssistantToolCall[];
}

/** A whitelisted tool declaration the adapter receives as DATA (the
 * registry's own bilingual descriptions — the port never hardcodes a
 * tool). */
export interface ToolDefinition {
  readonly name: string;
  readonly description: string;
  /** The JSON-schema-ish parameters object (data, never executed). */
  readonly parameters: Readonly<Record<string, unknown>>;
}

export interface CompletionUsage {
  readonly promptTokens: number;
  readonly completionTokens: number;
}

export interface CompletionRequest {
  readonly messages: readonly ChatMessage[];
  readonly tools?: readonly ToolDefinition[];
  readonly toolChoice?: "auto" | "none" | "required";
  readonly maxTokens?: number;
  readonly temperature?: number;
}

export interface CompletionResponse {
  /** The assistant text (may be empty when tool calls were requested). */
  readonly content: string;
  readonly toolCalls: readonly AssistantToolCall[];
  readonly usage: CompletionUsage;
  readonly finishReason: "stop" | "tool_calls" | "length";
}

/** THE model-adapter port — the copilot and the narration surfaces
 * consume this interface only (D-02: pluggable providers, no vendor
 * lock; the adapter contract above binds every implementation). */
export interface ModelAdapterPort {
  /** The registry id ('scripted' | 'http-openai' | …) — recorded in
   * every ai_interactions row. */
  readonly id: string;
  /** The model id — recorded in every audit + cost row. */
  readonly model: string;
  complete(request: CompletionRequest): Promise<CompletionResponse>;
}

// ---------------------------------------------------------------------------
// The extraction port (the supplier-invoice OCR — T-06 consumes it).
// ---------------------------------------------------------------------------

/** One extracted line item with its per-field confidences. */
export interface ExtractedInvoiceLine {
  readonly description: string;
  readonly descriptionConfidence: number;
  readonly qty: string;
  readonly qtyConfidence: number;
  readonly unitPrice: string;
  readonly unitPriceConfidence: number;
}

/** The structured extraction with PER-FIELD confidence scores (the
 * phase doc §2 item 2's own letter; every numeric a canonical decimal
 * STRING — the money-decimals law, never a float). */
export interface InvoiceExtraction {
  readonly supplierName: string;
  readonly supplierNameConfidence: number;
  readonly supplierTaxId: string | null;
  readonly supplierTaxIdConfidence: number;
  readonly invoiceNo: string;
  readonly invoiceNoConfidence: number;
  readonly invoiceDate: string;
  readonly invoiceDateConfidence: number;
  readonly dueDate: string | null;
  readonly dueDateConfidence: number;
  readonly currencyCode: string;
  readonly currencyCodeConfidence: number;
  readonly lines: readonly ExtractedInvoiceLine[];
  readonly vatTotal: string;
  readonly vatTotalConfidence: number;
  readonly netTotal: string;
  readonly netTotalConfidence: number;
  readonly grossTotal: string;
  readonly grossTotalConfidence: number;
  readonly usageTokens: number;
}

export interface ExtractionRequest {
  readonly mimeType: "image/png" | "image/jpeg" | "application/pdf";
  readonly dataBase64: string;
}

/** The extraction port — the OCR pipeline consumes this interface
 * only; every extraction lands a staged ai_suggestions row (D-05 —
 * never a write). */
export interface ExtractionAdapterPort {
  readonly id: string;
  readonly model: string;
  extractInvoice(request: ExtractionRequest): Promise<InvoiceExtraction>;
}

// ---------------------------------------------------------------------------
// The speech-to-text port (the Arabic voice entry assist — T-14
// consumes it).
// ---------------------------------------------------------------------------

export interface TranscriptionRequest {
  readonly mimeType: "audio/webm" | "audio/mpeg" | "audio/wav";
  readonly audioBase64: string;
  readonly locale: "ar" | "en";
}

export interface TranscriptionResponse {
  readonly text: string;
  readonly confidence: number;
  readonly usageTokens: number;
}

/** The STT port — the voice assist consumes this interface only; the
 * transcript fills the field as a SUGGESTION, the user confirms
 * (D-13's own law). */
export interface SpeechToTextAdapterPort {
  readonly id: string;
  readonly model: string;
  transcribe(request: TranscriptionRequest): Promise<TranscriptionResponse>;
}

// ---------------------------------------------------------------------------
// The provider configuration — DATA, never code (the port law's own
// resolution shape; the ai_settings.provider_config jsonb carries this
// with the SECRET fields sealed per the 041 envelope discipline).
// ---------------------------------------------------------------------------

export interface ModelProviderConfig {
  readonly providerId: string;
  readonly model: string;
  /** The http-openai base URL (e.g. an OpenAI-compatible endpoint). */
  readonly baseUrl?: string;
  /** The sealed credential envelope (the `v1:…` 041 shape) — a
   * plaintext key NEVER lives in this shape. */
  readonly apiKeyEnvelope?: string;
  /** The cost floors (canonical decimal strings in the tenant's cost
   * currency — the D-19 accounting inputs). */
  readonly inputCostPer1kTokens?: string;
  readonly outputCostPer1kTokens?: string;
  readonly extractionCostPerCall?: string;
  readonly transcriptionCostPerCall?: string;
  readonly notes?: string;
}

/** The provider registry entry shape (the code-side closed catalog —
 * feature modules never read this directly; they resolve through the
 * registry). */
export interface ModelAdapterDescriptor {
  readonly id: string;
  readonly label: string;
  readonly labelAr: string;
  /** The no-training clause ack required at the settings plane. */
  readonly requiresNoTrainingAck: boolean;
  readonly requiresBaseUrl: boolean;
  readonly requiresApiKey: boolean;
}
