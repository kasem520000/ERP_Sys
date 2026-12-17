/**
 * PHASE-065 (W-269 — T-02) — the growth family's typed errors (the
 * module error law: every failure a typed DomainError, never a string —
 * the ai-errors + tenancy-errors precedents). The two attribution
 * refusals are the work order's own named pair; the invoice-not-found
 * refusal reuses the tenancy subscription domain's own class (the
 * pos-external-order-service cross-module domain-error precedent).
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
