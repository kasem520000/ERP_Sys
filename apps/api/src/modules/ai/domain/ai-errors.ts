/**
 * PHASE-064 (T-02/T-03) — the AI family's typed errors (the module
 * error law: every failure a typed DomainError, never a string — the
 * localization-errors precedent).
 */
import { DomainError } from "@erp/domain-core";

/** The tenant has not opted in (INV-045's opt-in floor — default OFF). */
export class AiNotOptedInError extends Error {
  constructor() {
    super("AI is not enabled for this tenant (the opt-in is OFF by default — the owner enables it in the AI settings) / الذكاء الاصطناعي غير مفعّل لهذا المستأجر — الاشتراك معطل افتراضياً");
    this.name = "AiNotOptedInError";
  }
}

/** The tenant's monthly cost cap is exhausted — the HARD stop (INV-045
 * clause (4); typed + surfaced with the operator notice already sent). */
export class AiCostCapExceededError extends Error {
  readonly spent: string;
  readonly cap: string;
  constructor(spent: string, cap: string) {
    super(
      `The tenant's monthly AI cost cap is exhausted (${spent} of ${cap}) — every billable call hard-stops until the owner raises the cap / استُهلك السقف الشهري لتكلفة الذكاء الاصطناعي للمستأجر — كل نداء خاضع للفاتورة يتوقف حتى يرفعه المالك`,
    );
    this.name = "AiCostCapExceededError";
    this.spent = spent;
    this.cap = cap;
  }
}

/** No provider is configured (or the configured one is unavailable) —
 * the degraded floor FAILS CLOSED (never a fabricated answer). */
export class AiProviderUnavailableError extends Error {
  readonly providerId: string;
  readonly detail: string;
  constructor(providerId: string, detail: string) {
    super(
      `The AI provider '${providerId}' is unavailable: ${detail} (the surface degrades — it never fabricates an answer) / مزوّد الذكاء الاصطناعي غير متاح: تتعطل الميزة ولا تُختلق إجابة أبداً`,
    );
    this.name = "AiProviderUnavailableError";
    this.providerId = providerId;
    this.detail = detail;
  }
}

/** The provider configuration is invalid (unknown id / missing fields /
 * a sealed key that does not open). */
export class AiProviderMisconfiguredError extends Error {
  readonly detail: string;
  constructor(detail: string) {
    super(`The AI provider configuration is invalid: ${detail} / إعداد مزوّد الذكاء الاصطناعي غير صالح`);
    this.name = "AiProviderMisconfiguredError";
    this.detail = detail;
  }
}

/** The question is outside the closed tool whitelist — the copilot
 * refuses rather than improvises (acceptance #4's own refusal
 * contract). */
export class AiOutOfCoverageError extends Error {
  constructor() {
    super(
      "The question is outside the copilot's tool coverage — it refuses rather than improvises / السؤال خارج نطاق أدوات المساعد — يعتذر بدل التخمين",
    );
    this.name = "AiOutOfCoverageError";
  }
}

/** The acting user lacks the underlying data permission — the tool
 * call is refused, audited, and no data leaks through the answer text
 * (INV-045 clause (3), acceptance #2). */
export class AiToolPermissionRefusedError extends Error {
  readonly toolName: string;
  readonly requiredPermission: string;
  constructor(toolName: string, requiredPermission: string) {
    super(
      `The tool '${toolName}' requires the permission '${requiredPermission}' — the call is refused and audited / تتطلب الأداة صلاحية لا يملكها المستخدم — يُرفض النداء ويُدوَّن`,
    );
    this.name = "AiToolPermissionRefusedError";
    this.toolName = toolName;
    this.requiredPermission = requiredPermission;
  }
}

/**
 * PHASE-064 (W-253 — T-06, dated 2026-12-17): the staged-suggestion
 * review refusals — the OCR confirmation gate's own typed errors. Two
 * lifecycle classes (the PurchasingDocumentStateError precedent — the
 * platform's code-carrying DomainError family, mapped 404/409 at the
 * error model with the dated note; the six guardrail refusals above
 * stay the plain-Error stable-code family — their own W-252 design).
 */
// PHASE-064 (W-255 — the plan-own R-15 wave, dated 2026-12-17): the
// invoice-by-email intake's OWN typed refusal classes (the plain-Error
// stable-code family this file's W-252 head established; mapped at the
// error filter's AI family — a signature refusal NEVER surfaces as a
// 500, and an unconfigured platform NEVER accepts an unsigned intake).
/** The webhook signature is absent or does not match the HMAC over the
 * raw body (401 — the presented signature IS the authentication, the
 * billing-webhook precedent; no payload is processed). */
export class AiIntakeSignatureInvalidError extends Error {
  constructor() {
    super(
      "The intake webhook signature is invalid (HMAC-SHA256 over the raw body with the platform intake secret) — the delivery is refused / توقيع استلام الفواتير بالبريد غير صالح — يُرفض التسليم",
    );
    this.name = "AiIntakeSignatureInvalidError";
  }
}

/** The platform intake secret is not configured (AI_INTAKE_WEBHOOK_SECRET
 * unset) — FAIL CLOSED: the surface refuses every delivery rather than
 * accepting one unsigned (503 — the JoFotara GATE class; the operator
 * sets the env, never the repo). */
export class AiIntakeNotConfiguredError extends Error {
  constructor() {
    super(
      "The invoice-by-email intake is not configured (AI_INTAKE_WEBHOOK_SECRET unset) — the webhook refuses every delivery until the platform secret is set / بوابة استلام الفواتير بالبريد غير مُعدَّة — ترفض كل تسليم حتى يُعيَّن المفتاح",
    );
    this.name = "AiIntakeNotConfiguredError";
  }
}

/** The staged suggestion id is unknown in this tenant (404; A7 parity). */
export class AiSuggestionNotFoundError extends DomainError {
  constructor(suggestionId: string) {
    super(
      "AI_SUGGESTION_NOT_FOUND",
      `The staged AI suggestion '${suggestionId}' does not exist in this tenant / لا يوجد اقتراح ذكاء اصطناعي بهذا المعرّف في هذا المستأجر`,
      { suggestionId },
    );
  }
}

/** The staged suggestion is not in the pending review state — the
 * review-pair law: ONLY pending rows transition to
 * accepted/rejected/dismissed (409, the lifecycle-conflict class). */
export class AiSuggestionStateError extends DomainError {
  constructor(suggestionId: string, status: string, detail?: string) {
    super(
      "AI_SUGGESTION_STATE",
      detail ??
        `The staged AI suggestion '${suggestionId}' is '${status}' — only pending suggestions can be reviewed / الاقتراح المُخزَّن ليس في حالة الانتظار — لا تُراجَع إلا الاقتراحات المنتظرة`,
      { suggestionId, status },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-064 (W-261 — T-13, D-08 THE NARRATION LAW): the narration
// family's typed refusals (the same plain-Error family the filter maps —
// a refusal is the honest verdict, never a server fault).
// ---------------------------------------------------------------------------

/** The report run a narration asks for is unknown, or not a completed
 * SUCCESS (a QUEUED/RUNNING/FAILED run carries no contract numbers to
 * narrate — 404/409-shaped as 422: the honest refusal, never a guessed
 * paragraph over a half-computed envelope). */
export class AiNarrationRunUnavailableError extends Error {
  constructor(detail: string) {
    super(
      `The report run cannot be narrated (${detail}) — narration is available only over a completed successful run whose numbers are the contract output / لا يمكن سرد هذا التقرير — السرد متاح فقط على تشغيل مكتمل ناجح تُعدّ أرقامه هي المخرج التعاقدي`,
    );
    this.name = "AiNarrationRunUnavailableError";
  }
}

/** The entry's source type carries no supported source-document
 * narration (the closed NARRATION_SOURCE_TYPES set — the typed refusal;
 * the 062 PP-08 deterministic floor stays beneath, never replaced by a
 * guessed narrative). */
export class AiNarrationSourceUnsupportedError extends Error {
  constructor(sourceType: string) {
    super(
      `This entry's source type '${sourceType}' has no source-document narration — the supported set is the core financial documents, and the deterministic PP-08 narrative stays the floor beneath / لا يوجد سرد للمستند المصدر لهذا النوع — تبقى القصة الحتمية (PP-08) هي الأساس`,
    );
    this.name = "AiNarrationSourceUnsupportedError";
  }
}

/** The adapter returned an empty narration text (the degraded floor —
 * fail closed: NO narration renders, never an empty paragraph wearing
 * the label). */
export class AiNarrationEmptyError extends Error {
  constructor() {
    super(
      "The narration provider returned no text — the narration is refused rather than rendered empty / لم يُرجع مزوّد السرد نصاً — يُرفض السرد بدلاً من عرض فقرة فارغة",
    );
    this.name = "AiNarrationEmptyError";
  }
}

/** PHASE-064 (W-262 — T-14, D-13): the transcription provider
 * returned no text — the voice suggestion is refused rather than
 * rendered empty (fail closed: never an empty suggestion wearing the
 * confirmation chip). */
export class AiTranscriptEmptyError extends Error {
  constructor() {
    super(
      "The transcription provider returned no text — the voice suggestion is refused rather than rendered empty / لم يُرجع مزوّد التفريغ نصاً — يُرفض الاقتراح الصوتي بدلاً من عرضه فارغاً",
    );
    this.name = "AiTranscriptEmptyError";
  }
}
