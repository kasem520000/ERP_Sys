/**
 * PHASE-064 (T-02/T-03) — the AI family's typed errors (the module
 * error law: every failure a typed DomainError, never a string — the
 * localization-errors precedent).
 */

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
