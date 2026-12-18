/**
 * PHASE-065 (W-269 — T-02) — the growth family's typed errors (the
 * module error law: every failure a typed DomainError, never a string —
 * the ai-errors + tenancy-errors precedents). The two attribution
 * refusals are the work order's own named pair; the invoice-not-found
 * refusal reuses the tenancy subscription domain's own class (the
 * pos-external-order-service cross-module domain-error precedent).
 *
 * PHASE-065 (W-270 — T-03) extension: THE PARTNER PROGRAM's typed
 * family — the create/update input floors (PartnerCodeInvalidError ·
 * PartnerCodeConflictError · PartnerMarginInvalidError), the status
 * ladder's guard (PartnerStatusInvalidError), the console plane's
 * honest not-founds (PartnerNotFoundError · PartnerLinkNotFoundError ·
 * StatementNotFoundError — A7 parity), the sealed-statement guard
 * (StatementFinalizedError), and the portal credential plane's
 * shape-uniform refusal (PartnerLoginError — the 060
 * PortalLoginInvalidError class: malformed, unknown, and
 * retired/suspended render IDENTICALLY, no existence oracle).
 *
 * PHASE-065 (W-271 — T-04) extension: THE PARTNER PORTAL's typed pair
 * — the session plane's shape-uniform refusal (PartnerSessionInvalidError
 * — the 060 PortalSessionInvalidError class) + the white-label brand's
 * input floor (PartnerBrandInvalidError — the 062 tenant_branding shape
 * precedent: the HEX color + the "a color or a logo" enabled floor).
 *
 * PHASE-065 (W-272 — T-05) extension: THE TELEMETRY's typed vocabulary
 * guard (TelemetryEventKeyError — the closed usage_events event-key set
 * mirrored at the service BEFORE the insert, belt + braces over the 0237
 * CHECK constraint; the same law as every closed-vocabulary family: the
 * typed refusal at the seam, the constraint as the final floor).
 *
 * PHASE-065 (W-273 — T-06) extension: THE HEALTH SCORING's typed
 * not-found (HealthTenantNotFoundError — the manual recompute act's
 * honest refusal when the tenant id resolves to no register row; the
 * advisory register never fabricates a score for a tenant that does
 * not exist, never surfaces the FK violation raw).
 *
 * PHASE-065 (W-276 — T-09, D-16) extension: THE CAMPAIGN family's
 * typed floors — the authoring input floor (CampaignContentInvalidError:
 * the bilingual pair + the caps + the segment arms), the status
 * ladder's guards (CampaignStatusInvalidError: the typed refusal for
 * every illegal move on the DRAFT → SCHEDULED → ACTIVE → COMPLETED |
 * RETIRED ladder, the published-shape CHECK's own runtime arm), and
 * the honest not-found (CampaignNotFoundError — A7 parity).
 */
import { DomainError } from "@erp/domain-core";

/** The presented referral code does not resolve to an ACTIVE register
 * row (unknown, retired, or malformed-at-the-service — A7 parity: the
 * three render identically to the anonymous signup surface; 404). */
export class ReferralCodeNotFoundError extends DomainError {
  constructor(referralCode: string) {
    super(
      "REFERRAL_CODE_NOT_FOUND",
      `The referral code '${referralCode}' does not resolve to an active register row / لا يُعرِّف رمز الإحالة صفًا نشطًا في السجل`,
      { referralCode },
    );
  }
}

/** The code resolved, but its redemption cap is exhausted (max reached —
 * the registration-time best-effort caller logs + continues; the direct
 * service call surfaces the typed refusal; 409). */
export class ReferralCodeExhaustedError extends DomainError {
  readonly maxRedemptions: number | null;
  readonly redemptionCount: number;
  constructor(referralCode: string, maxRedemptions: number | null, redemptionCount: number) {
    super(
      "REFERRAL_CODE_EXHAUSTED",
      `The referral code '${referralCode}' has exhausted its redemption cap (${redemptionCount}${
        maxRedemptions === null ? "" : ` of ${maxRedemptions}`
      }) / استُهلك سقف الاستبدال لرمز الإحالة`,
      { referralCode, maxRedemptions, redemptionCount },
    );
    this.maxRedemptions = maxRedemptions;
    this.redemptionCount = redemptionCount;
  }
}

/** The reward-credit ledger is APPEND-ONLY: an existing line can never be
 * edited or reversed by the growth surfaces (the D-07 law's typed guard —
 * 409). */
export class RewardCreditLedgerReadOnlyError extends DomainError {
  constructor(detail: string) {
    super(
      "REWARD_CREDIT_LEDGER_READ_ONLY",
      `The reward-credit ledger is append-only (grants positive, applications negative; the balance is a SUM — never a mutated column): ${detail} / سجل أرصدة المكافآت ملحق فقط: المنح موجبة والاستخدام سالبة والمجموع هو الرصيد`,
      { detail },
    );
  }
}

/** The console act's input floor refused its own typed shape (the
 * max-redemption cap must be a whole number >= 1 or null = unlimited;
 * 422 — the input floor, never a guessed default). */
export class InvalidReferralCodeConfigError extends DomainError {
  constructor(detail: string) {
    super(
      "REFERRAL_CODE_CONFIG_INVALID",
      `The referral-code configuration input is invalid: ${detail} / إعداد رمز الإحالة غير صالح`,
      { detail },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-065 (W-270 — T-03): the partner program's typed family (D-09 —
// the reseller channel; the work order's own named pair + the console
// plane's honest floors).
// ---------------------------------------------------------------------------

/** An explicitly-supplied partner code missed the register's own shape
 * floor ^[A-Z0-9]{4,20}$ (0236's CHECK mirrored at the service — the
 * input floor, never a DB error surfaced raw; 422). */
export class PartnerCodeInvalidError extends DomainError {
  constructor(code: string) {
    super(
      "PARTNER_CODE_INVALID",
      `The partner code '${code}' does not match the ^[A-Z0-9]{4,20}$ shape / رمز الشريك لا يطابق الشكل المطلوب`,
      { code },
    );
  }
}

/** The create act's explicit partner code is already taken (the uq
 * register — the honest conflict, never a silent overwrite; 409). */
export class PartnerCodeConflictError extends DomainError {
  constructor(code: string) {
    super(
      "PARTNER_CODE_CONFLICT",
      `A partner account already exists with the code '${code}' / يوجد حساب شريك بهذا الرمز بالفعل`,
      { code },
    );
  }
}

/** The margin percent missed the 0..100 band or the numeric(5,2) scale
 * floor (0236's CHECK mirrored at the service; 422). */
export class PartnerMarginInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "PARTNER_MARGIN_INVALID",
      `The partner margin percent is invalid: ${detail} (the band is 0..100 with at most two decimals) / نسبة هامش الشريك غير صالحة: النطاق من ٠ إلى ١٠٠ بمنزلتين عشريتين على الأكثر`,
      { detail },
    );
  }
}

/** The console act's partner id does not resolve (A7 parity: unknown
 * and foreign render identically — no existence oracle; 404). */
export class PartnerNotFoundError extends DomainError {
  constructor(partnerId: string) {
    super(
      "PARTNER_NOT_FOUND",
      `No partner account resolves for '${partnerId}' / لا يوجد حساب شريك بهذا المعرف`,
      { partnerId },
    );
  }
}

/** An illegal status-ladder move (the 060 portal-account ladder class:
 * RETIRED is terminal — a retired partner never re-enters the ladder;
 * the legal moves are the documented map at the service; 409). */
export class PartnerStatusInvalidError extends DomainError {
  constructor(from: string, to: string) {
    super(
      "PARTNER_STATUS_INVALID",
      `A ${from} partner cannot move to ${to} (the ladder: ACTIVE ⇄ SUSPENDED, either → RETIRED terminal; a retired partner never re-enters) / لا يمكن لشريك بحالة ${from} الانتقال إلى ${to}: التقاعد نهائي`,
      { from, to },
    );
  }
}

/** The consent/attribution act's tenant link does not exist for the
 * pair (the record-consent act requires the attribution first — the
 * honest order, typed; 404). */
export class PartnerLinkNotFoundError extends DomainError {
  constructor(partnerId: string, tenantId: string) {
    super(
      "PARTNER_LINK_NOT_FOUND",
      `No attribution link exists between the partner and the tenant (consent records ride an existing link) / لا يوجد ربط إسناد بين الشريك والمستأجر — تسجيل الموافقة يتطلب ربطًا قائمًا`,
      { partnerId, tenantId },
    );
  }
}

/** The consent input floor (the review-pair law's service-side mirror:
 * a consent requires a non-empty attested identity and a scope from the
 * closed STATUS_ONLY vocabulary; 422). */
export class PartnerConsentInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "PARTNER_CONSENT_INVALID",
      `The recorded consent is invalid: ${detail} (the review-pair law — a non-empty granted-by identity and a closed-vocabulary scope) / الموافقة المسجلة غير صالحة: هوية موثقة غير فارغة ونطاق من المفردات المغلقة`,
      { detail },
    );
  }
}

/** A FINAL statement is sealed: it never recomputes and never
 * re-finalizes (the CR-29 statements-are-statements discipline's own
 * typed guard — the compute act refuses, the ladder's terminal state;
 * 409). */
export class StatementFinalizedError extends DomainError {
  constructor(partnerId: string, periodStart: string, periodEnd: string) {
    super(
      "PARTNER_STATEMENT_FINALIZED",
      `The commission statement for the period ${periodStart}..${periodEnd} is FINAL — a finalized statement never recomputes / كشف العمولة لهذه الفترة نهائي ولا يُعاد حسابه`,
      { partnerId, periodStart, periodEnd },
    );
  }
}

/** The statement id does not resolve on the partner's own register
 * (A7 parity; 404). */
export class StatementNotFoundError extends DomainError {
  constructor(statementId: string) {
    super(
      "PARTNER_STATEMENT_NOT_FOUND",
      `No commission statement resolves for '${statementId}' / لا يوجد كشف عمولات بهذا المعرف`,
      { statementId },
    );
  }
}

/** The partner portal credential refusal — SHAPE-UNIFORM by
 * construction (the 060 PortalLoginInvalidError class): a malformed
 * credential, an unknown hash, and a retired/suspended partner render
 * the IDENTICAL typed refusal (no oracle — an attacker learns nothing
 * about which floor fired; W-271's login consumes it; 401). */
export class PartnerLoginError extends DomainError {
  constructor() {
    super(
      "PARTNER_LOGIN_INVALID",
      "The partner credential is invalid or the partner is not active / بيانات دخول الشريك غير صالحة أو الشريك غير نشط",
    );
  }
}

/** The partner portal session refusal — SHAPE-UNIFORM by construction
 * (the 060 PortalSessionInvalidError class, the SCIM bearer family):
 * a missing, malformed, tampered, expired, or post-issuance-suspended
 * partner session renders the IDENTICAL typed refusal on EVERY
 * partner-plane route (the per-request re-read is the revocation
 * floor — a suspended/retired partner's live session dies at its next
 * request, never at the 12h lapse; no oracle; 401). */
export class PartnerSessionInvalidError extends DomainError {
  constructor() {
    super(
      "PARTNER_SESSION_INVALID",
      "The partner portal session token is missing, invalid, or expired / جلسة بوابة الشريك مفقودة أو غير صالحة أو منتهية",
    );
  }
}

/** The partner brand input floor (D-10 — the 062 tenant_branding shape
 * precedent mirrored at the service): the primaryColor must be a
 * 6-digit HEX (#RRGGBB) when present, the logoUrl a non-empty
 * reference (≤ 300 chars), the tagline ≤ 200 chars, and the enabled
 * floor "a color or a logo" holds — one of primaryColor/logoUrl must
 * be present when a brand is set (422). */
export class PartnerBrandInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "PARTNER_BRAND_INVALID",
      `The partner brand is invalid: ${detail} (the shape is {primaryColor (HEX #RRGGBB), logoUrl, tagline} and a brand requires a color or a logo) / علامة الشريك غير صالحة: الشكل لون بترميز سداسي أو شعار على الأقل`,
      { detail },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-065 (W-272 — T-05, D-11): the telemetry family's typed guard.
// ---------------------------------------------------------------------------

/**
 * The emit act's event key is not a member of the CLOSED usage_events
 * vocabulary (module.activity · report.run · entity.created ·
 * feature.adopted — 0237's CHECK constraint mirrored at the service BEFORE
 * the insert: the typed refusal at the seam, the constraint as the final
 * floor; the caller's bug surfaces typed, never as a raw DB error; 422 by
 * shape — the direct service consumer's typed verdict).
 */
export class TelemetryEventKeyError extends DomainError {
  constructor(eventKey: string) {
    super(
      "TELEMETRY_EVENT_KEY_INVALID",
      `The telemetry event key '${eventKey}' is not a member of the closed usage_events vocabulary (module.activity · report.run · entity.created · feature.adopted) / مفتاح حدث القياس ليس من المفردات المغلقة لأحداث الاستخدام`,
      { eventKey },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-065 (W-273 — T-06, D-13): the customer-health family's typed
// guard.
// ---------------------------------------------------------------------------

/**
 * The manual recompute act's tenant id resolves to no tenants register
 * row (the honest not-found — the advisory health register never
 * fabricates a score for a tenant that does not exist; the upsert's
 * tenant FK would refuse, and this typed refusal fires BEFORE the
 * compute, never as a raw DB error; 404).
 */
export class HealthTenantNotFoundError extends DomainError {
  constructor(tenantId: string) {
    super(
      "HEALTH_TENANT_NOT_FOUND",
      `No tenant resolves for the health recompute ('${tenantId}') / لا يوجد مستأجر بهذا المعرف لإعادة حساب الصحة`,
      { tenantId },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-065 (W-276 — T-09, D-16): the announcement campaign family's
// typed guards (the authoring floor + the status ladder + the honest
// not-found).
// ---------------------------------------------------------------------------

/**
 * The campaign authoring input floor (the bilingual pair + the caps +
 * the segment arms — the zod-validated shape's own typed refusal: a
 * missing locale, an over-cap member, or an unknown segment arm is
 * refused typed at the service, never a raw zod error at the wire or a
 * DB CHECK surfaced raw; 422).
 */
export class CampaignContentInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "CAMPAIGN_CONTENT_INVALID",
      `The campaign content is invalid: ${detail} (the bilingual {ar,en} title/body pair is required in full, both locales, within the caps; the segment carries only the known arms) / محتوى الحملة غير صالح: الزوج الثنائي للعنوان والمتن مطلوب كاملًا بلغتيه ضمن الحدود المسموحة",`,
      { detail },
    );
  }
}

/**
 * The status ladder's typed guard (0237's own DRAFT → SCHEDULED →
 * ACTIVE → COMPLETED | RETIRED ladder + the published-shape CHECK's
 * runtime arm: activate lands published_at exactly when the status
 * lands ACTIVE/COMPLETED, retire/completed never clear it; every
 * illegal move — authoring a non-DRAFT row, retiring a DRAFT,
 * activating a RETIRED row — is refused typed, never a silent
 * no-op; 409).
 */
export class CampaignStatusInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "CAMPAIGN_STATUS_INVALID",
      `The campaign status transition is invalid: ${detail} (the ladder is DRAFT → SCHEDULED → ACTIVE → COMPLETED | RETIRED; published campaigns never re-enter the authoring plane) / انتقال حالة الحملة غير صالح: السلم مسودة فمجدولة فنشطة فمكتملة أو متقاعدة",`,
      { detail },
    );
  }
}

/**
 * The campaign id does not resolve on the 0237 register (A7 parity —
 * the console's every act probes the row first; 404).
 */
export class CampaignNotFoundError extends DomainError {
  constructor(campaignId: string) {
    super(
      "CAMPAIGN_NOT_FOUND",
      `No announcement campaign resolves for '${campaignId}' / لا توجد حملة إعلانات بهذا المعرف`,
      { campaignId },
    );
  }
}

// ---------------------------------------------------------------------------
// PHASE-065 (W-281 — T-14): the referrals console family's typed guards
// (the W-269 referral engine's own deferred console wave).
// ---------------------------------------------------------------------------

/**
 * The console plane's input floor (the register read's limit law — 1..100
 * whole, the 50 default when absent — + the generate act's label cap, the
 * 0236 varchar(120) register floor mirrored at the service seam BEFORE
 * the insert: the typed refusal at the seam, the constraint as the final
 * floor; 422 — never a guessed default, never a raw DB error).
 */
export class ReferralConsoleInvalidError extends DomainError {
  constructor(detail: string) {
    super(
      "REFERRAL_CONSOLE_INVALID",
      `The referrals console input is invalid: ${detail} / مدخل وحدة تحكم الإحالات غير صالح`,
      { detail },
    );
  }
}

/**
 * The console generate act's tenant id resolves to no tenants register row
 * (the honest typed not-found — the register never fabricates a code for a
 * tenant that does not exist; the referral_codes tenant FK would refuse,
 * and this typed refusal fires BEFORE the insert, never as a raw DB error;
 * the HealthTenantNotFoundError precedent class; 404).
 */
export class ReferralTenantNotFoundError extends DomainError {
  constructor(tenantId: string) {
    super(
      "REFERRAL_TENANT_NOT_FOUND",
      `No tenant resolves for the referral code generation ('${tenantId}') / لا يوجد مستأجر بهذا المعرف لإنشاء رمز الإحالة`,
      { tenantId },
    );
  }
}
